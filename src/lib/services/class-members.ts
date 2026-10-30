import { z } from "zod";

import { createClient } from "@/lib/supabase";

type RequestClient = NonNullable<ReturnType<typeof createClient>>;

export type ClassMemberServiceErrorCode =
  "FORBIDDEN" | "MEMBER_NOT_FOUND" | "DATABASE_UNAVAILABLE" | "PERSISTENCE_FAILURE";

export class ClassMemberServiceError extends Error {
  constructor(
    readonly code: ClassMemberServiceErrorCode,
    options?: { cause?: unknown },
  ) {
    super(code, options);
    this.name = "ClassMemberServiceError";
  }
}

const supabaseResponseSchema = z.object({ data: z.unknown(), error: z.unknown().nullable() });
const ownedClassRowSchema = z.object({ id: z.uuid() }).nullable();

function databaseErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const { code } = error;
  return typeof code === "string" ? code : undefined;
}

function serviceErrorFor(error: unknown): ClassMemberServiceError {
  const code = databaseErrorCode(error);
  if (code === "42501") return new ClassMemberServiceError("FORBIDDEN", { cause: error });
  if (code === "P0002") return new ClassMemberServiceError("MEMBER_NOT_FOUND", { cause: error });
  if (
    code?.startsWith("08") ||
    ["PGRST000", "PGRST001", "PGRST002"].includes(code ?? "") ||
    error instanceof TypeError
  ) {
    return new ClassMemberServiceError("DATABASE_UNAVAILABLE", { cause: error });
  }
  return new ClassMemberServiceError("PERSISTENCE_FAILURE", { cause: error });
}

/** RLS on public.classes only returns rows the signed-in teacher owns, so a miss means "not yours" or "unknown". */
export async function isOwnedClass(client: RequestClient, classId: string): Promise<boolean> {
  let response: unknown;
  try {
    response = await client.from("classes").select("id").eq("id", classId).maybeSingle();
  } catch (error) {
    throw serviceErrorFor(error);
  }

  const parsed = supabaseResponseSchema.safeParse(response);
  if (!parsed.success) throw new ClassMemberServiceError("PERSISTENCE_FAILURE", { cause: parsed.error });
  if (parsed.data.error !== null) throw serviceErrorFor(parsed.data.error);
  const row = ownedClassRowSchema.safeParse(parsed.data.data ?? null);
  if (!row.success) throw new ClassMemberServiceError("PERSISTENCE_FAILURE", { cause: row.error });
  return row.data?.id === classId;
}

export async function removeClassMember(client: RequestClient, classId: string, studentId: string): Promise<void> {
  let response: unknown;
  try {
    response = await client.rpc("remove_class_member", { p_class_id: classId, p_student_id: studentId });
  } catch (error) {
    throw serviceErrorFor(error);
  }

  const parsed = supabaseResponseSchema.safeParse(response);
  if (!parsed.success) throw new ClassMemberServiceError("PERSISTENCE_FAILURE", { cause: parsed.error });
  if (parsed.data.error !== null) throw serviceErrorFor(parsed.data.error);
}
