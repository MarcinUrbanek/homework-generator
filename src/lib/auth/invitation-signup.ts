import { resolveClassInvitationStatus, type ClassInvitationStatus } from "@/lib/services/class-invitation-status";

const JOIN_PATHNAME = "/classes/join";

export function invitationTokenFromReturnTo(returnTo: string): string | null {
  const destination = new URL(returnTo, "https://homework-generator.invalid");
  if (destination.pathname !== JOIN_PATHNAME) return null;
  return destination.searchParams.get("token");
}

/**
 * Resolves the class invitation that a sign-up `return_to` points at. Returns null when the
 * destination is not an invitation link. With an email, "valid" also means the email matches
 * the invited address.
 */
export async function invitationSignupStatus(
  returnTo: string,
  email: string | null = null,
): Promise<ClassInvitationStatus | null> {
  const token = invitationTokenFromReturnTo(returnTo);
  if (token === null) return null;
  return resolveClassInvitationStatus(token, email);
}
