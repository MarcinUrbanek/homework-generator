import type { APIRoute } from "astro";
import { SIGNUP_ENABLED } from "astro:env/server";
import { z } from "zod";
import { invitationSignupStatus } from "@/lib/auth/invitation-signup";
import { returnDestination } from "@/lib/auth/return-destination";
import { logError } from "@/lib/observability/log-error";
import { createClient, createServiceClient } from "@/lib/supabase";

export interface SignUpHandlerDependencies {
  createSupabaseClient?: typeof createClient;
  createAdminClient?: typeof createServiceClient;
  resolveInvitationStatus?: typeof invitationSignupStatus;
  signupEnabled?: boolean;
}

const MIN_PASSWORD_LENGTH = 6;
const invitedSignupSchema = z.object({ email: z.email(), password: z.string().min(MIN_PASSWORD_LENGTH) });

function signupPageUrl(error: string, returnTo: string): string {
  return `/auth/signup?${new URLSearchParams({ error, return_to: returnTo })}`;
}

export function createSignUpHandler(dependencies: SignUpHandlerDependencies = {}): APIRoute {
  const createSupabaseClient = dependencies.createSupabaseClient ?? createClient;
  const createAdminClient = dependencies.createAdminClient ?? createServiceClient;
  const resolveInvitationStatus = dependencies.resolveInvitationStatus ?? invitationSignupStatus;
  const signupEnabled = dependencies.signupEnabled ?? SIGNUP_ENABLED;

  return async (context) => {
    const form = await context.request.formData();
    const email = form.get("email") as string;
    const password = form.get("password") as string;
    const returnTo = returnDestination(form.get("return_to"));

    if (!signupEnabled) {
      // Invite-only mode: an invitation link proves ownership of the invited inbox, so the
      // account is created pre-confirmed with the service role and signed in right away.
      const invitation = await resolveInvitationStatus(returnTo, typeof email === "string" ? email : null);
      if (invitation === null) {
        return new Response(null, { status: 404 });
      }
      if (invitation === "email-mismatch") {
        return context.redirect(signupPageUrl("Użyj adresu e-mail, na który otrzymano zaproszenie.", returnTo));
      }
      if (invitation !== "valid") {
        return context.redirect(returnTo);
      }

      const input = invitedSignupSchema.safeParse({ email: email.trim(), password });
      if (!input.success) {
        return context.redirect(signupPageUrl(`Hasło musi mieć co najmniej ${MIN_PASSWORD_LENGTH} znaków.`, returnTo));
      }

      const admin = createAdminClient();
      const supabase = createSupabaseClient(context.request.headers, context.cookies);
      if (!admin || !supabase) {
        return context.redirect(signupPageUrl("Supabase is not configured", returnTo));
      }

      const { error: createError } = await admin.auth.admin.createUser({
        email: input.data.email,
        password: input.data.password,
        email_confirm: true,
        // Read by the handle_new_user trigger so invited accounts start as students, not teachers.
        app_metadata: { invited_role: "student" },
      });
      if (createError) {
        if (createError.code !== "email_exists") {
          logError({ event: "invited_signup_failed", route: "/api/auth/signup" }, createError);
        }
        return context.redirect(signupPageUrl(createError.message, returnTo));
      }

      const { error: signInError } = await supabase.auth.signInWithPassword(input.data);
      if (signInError) {
        logError({ event: "invited_signup_signin_failed", route: "/api/auth/signup" }, signInError);
        return context.redirect(`/auth/signin?${new URLSearchParams({ return_to: returnTo })}`);
      }

      return context.redirect(returnTo);
    }

    const supabase = createSupabaseClient(context.request.headers, context.cookies);
    if (!supabase) {
      return context.redirect(signupPageUrl("Supabase is not configured", returnTo));
    }
    const { error } = await supabase.auth.signUp({ email, password });

    if (error) {
      return context.redirect(signupPageUrl(error.message, returnTo));
    }

    return context.redirect(`/auth/confirm-email?${new URLSearchParams({ return_to: returnTo })}`);
  };
}

export const POST = createSignUpHandler();
