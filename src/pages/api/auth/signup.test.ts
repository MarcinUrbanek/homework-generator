import type { APIContext, APIRoute } from "astro";
import { describe, expect, it, vi } from "vitest";

import { createSignUpHandler, type SignUpHandlerDependencies } from "./signup";

vi.mock("astro:env/server", () => ({
  SUPABASE_KEY: undefined,
  SUPABASE_SERVICE_ROLE_KEY: undefined,
  SUPABASE_URL: undefined,
  SIGNUP_ENABLED: false,
}));

function contextFor(values: Record<string, string>): APIContext {
  return {
    request: new Request("http://localhost/api/auth/signup", {
      method: "POST",
      body: new URLSearchParams(values),
    }),
    cookies: {} as unknown as APIContext["cookies"],
    redirect: (location: string) => new Response(null, { status: 303, headers: { Location: location } }),
  } as APIContext;
}

function handlerFor(error: { message: string } | null = null, signupEnabled = true) {
  const signUp = vi.fn().mockResolvedValue({ error });
  const createSupabaseClient = vi.fn(() => ({ auth: { signUp } }));
  const handler = createSignUpHandler({ createSupabaseClient: createSupabaseClient as never, signupEnabled });

  return { handler, signUp };
}

async function invoke(handler: APIRoute, returnTo: string): Promise<Response> {
  return handler(contextFor({ email: "student@example.test", password: "password", return_to: returnTo }));
}

describe("POST /api/auth/signup", () => {
  it("rejects sign-up without creating an account when sign-up is disabled", async () => {
    const { handler, signUp } = handlerFor(null, false);

    const response = await invoke(handler, "/");

    expect(response.status).toBe(404);
    expect(signUp).not.toHaveBeenCalled();
  });
  it("carries a complete safe destination to email confirmation", async () => {
    const { handler, signUp } = handlerFor();

    const response = await invoke(handler, "/classes/join?token=example&source=email");
    const location = response.headers.get("Location");
    expect(location).not.toBeNull();
    const redirect = new URL(location ?? "/", "http://localhost");

    expect(redirect.pathname).toBe("/auth/confirm-email");
    expect(redirect.searchParams.get("return_to")).toBe("/classes/join?token=example&source=email");
    expect(signUp).toHaveBeenCalledWith({ email: "student@example.test", password: "password" });
  });

  it.each(["https://attacker.example", "//attacker.example"])(
    "falls back from unsafe return_to: %s",
    async (returnTo) => {
      const { handler } = handlerFor();

      const response = await invoke(handler, returnTo);
      const location = response.headers.get("Location");
      expect(location).not.toBeNull();
      const redirect = new URL(location ?? "/", "http://localhost");

      expect(redirect.searchParams.get("return_to")).toBe("/");
    },
  );

  it("preserves a validated destination when signup fails", async () => {
    const { handler } = handlerFor({ message: "Account exists" });

    const response = await invoke(handler, "/classes/join?token=example");
    const location = response.headers.get("Location");
    expect(location).not.toBeNull();
    const redirect = new URL(location ?? "/", "http://localhost");

    expect(redirect.pathname).toBe("/auth/signup");
    expect(redirect.searchParams.get("error")).toBe("Account exists");
    expect(redirect.searchParams.get("return_to")).toBe("/classes/join?token=example");
  });
});

describe("POST /api/auth/signup with sign-up disabled and an invitation", () => {
  const joinUrl = "/classes/join?token=invite";

  function invitedHandlerFor(
    status: Awaited<ReturnType<NonNullable<SignUpHandlerDependencies["resolveInvitationStatus"]>>>,
  ) {
    const createUser = vi.fn().mockResolvedValue({ error: null });
    const signInWithPassword = vi.fn().mockResolvedValue({ error: null });
    const signUp = vi.fn();
    const resolveInvitationStatus = vi.fn().mockResolvedValue(status);
    const handler = createSignUpHandler({
      signupEnabled: false,
      createSupabaseClient: (() => ({ auth: { signUp, signInWithPassword } })) as never,
      createAdminClient: (() => ({ auth: { admin: { createUser } } })) as never,
      resolveInvitationStatus,
    });
    return { handler, createUser, signInWithPassword, signUp, resolveInvitationStatus };
  }

  it("creates a confirmed account for the invited email, signs in, and returns to the invitation", async () => {
    const { handler, createUser, signInWithPassword, signUp, resolveInvitationStatus } = invitedHandlerFor("valid");

    const response = await invoke(handler, joinUrl);

    expect(resolveInvitationStatus).toHaveBeenCalledWith(joinUrl, "student@example.test");
    expect(createUser).toHaveBeenCalledWith({
      email: "student@example.test",
      password: "password",
      email_confirm: true,
      app_metadata: { invited_role: "student" },
    });
    expect(signInWithPassword).toHaveBeenCalledWith({ email: "student@example.test", password: "password" });
    expect(signUp).not.toHaveBeenCalled();
    expect(response.headers.get("Location")).toBe(joinUrl);
  });

  it("rejects an email other than the invited one without creating an account", async () => {
    const { handler, createUser } = invitedHandlerFor("email-mismatch");

    const response = await invoke(handler, joinUrl);
    const redirect = new URL(response.headers.get("Location") ?? "/", "http://localhost");

    expect(createUser).not.toHaveBeenCalled();
    expect(redirect.pathname).toBe("/auth/signup");
    expect(redirect.searchParams.get("error")).toBe("Użyj adresu e-mail, na który otrzymano zaproszenie.");
    expect(redirect.searchParams.get("return_to")).toBe(joinUrl);
  });

  it.each(["expired", "invalid", "delivery-failed"] as const)(
    "does not create an account for a %s invitation",
    async (status) => {
      const { handler, createUser } = invitedHandlerFor(status);

      const response = await invoke(handler, joinUrl);

      expect(createUser).not.toHaveBeenCalled();
      expect(response.headers.get("Location")).toBe(joinUrl);
    },
  );
});
