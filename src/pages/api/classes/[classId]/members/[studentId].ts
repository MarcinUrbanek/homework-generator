import type { APIRoute } from "astro";

import {
  classMemberIdSchema,
  classMemberRemovalApiErrorSchema,
  classMemberRemovalSuccessSchema,
} from "@/lib/classes/schemas";
import { logError } from "@/lib/observability/log-error";
import { ClassMemberServiceError, isOwnedClass, removeClassMember } from "@/lib/services/class-members";
import { authorizeTeacher } from "@/lib/services/teacher-authorization";
import { createClient } from "@/lib/supabase";
import type { ClassMemberRemovalApiError, ClassMemberRemovalErrorCode, ClassMemberRemovalSuccess } from "@/types";

export const prerender = false;

const ROUTE = "/api/classes/[classId]/members/[studentId]";

const ERROR_MESSAGES: Record<ClassMemberRemovalErrorCode, string> = {
  INVALID_REQUEST: "Nieprawidłowe dane żądania.",
  UNAUTHENTICATED: "Zaloguj się, aby zarządzać uczniami klasy.",
  FORBIDDEN: "Uczniów może usuwać tylko nauczyciel prowadzący tę klasę.",
  MEMBER_NOT_FOUND: "Ten uczeń nie należy już do tej klasy.",
  DATABASE_UNAVAILABLE: "Baza danych jest chwilowo niedostępna. Spróbuj ponownie później.",
  PERSISTENCE_FAILURE: "Nie udało się usunąć ucznia z klasy. Spróbuj ponownie później.",
};

const STATUS: Record<ClassMemberRemovalErrorCode, number> = {
  INVALID_REQUEST: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  MEMBER_NOT_FOUND: 404,
  DATABASE_UNAVAILABLE: 503,
  PERSISTENCE_FAILURE: 500,
};

type RequestClient = NonNullable<ReturnType<typeof createClient>>;

export interface RemoveClassMemberHandlerDependencies {
  authorize?: typeof authorizeTeacher;
  createSupabaseClient?: typeof createClient;
  isOwner?: (client: RequestClient, classId: string) => Promise<boolean>;
  remove?: (client: RequestClient, classId: string, studentId: string) => Promise<unknown>;
}

function jsonResponse(body: ClassMemberRemovalApiError | ClassMemberRemovalSuccess, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}

function errorResponse(code: ClassMemberRemovalErrorCode): Response {
  return jsonResponse(
    classMemberRemovalApiErrorSchema.parse({ error: { code, message: ERROR_MESSAGES[code] } }),
    STATUS[code],
  );
}

export function createRemoveClassMemberHandler(dependencies: RemoveClassMemberHandlerDependencies = {}): APIRoute {
  const authorize = dependencies.authorize ?? authorizeTeacher;
  const createSupabaseClient = dependencies.createSupabaseClient ?? createClient;
  const isOwner = dependencies.isOwner ?? isOwnedClass;
  const remove = dependencies.remove ?? removeClassMember;

  return async (context) => {
    const classId = classMemberIdSchema.safeParse(context.params.classId);
    const studentId = classMemberIdSchema.safeParse(context.params.studentId);
    if (!classId.success || !studentId.success) return errorResponse("INVALID_REQUEST");

    if (!context.locals.user) return errorResponse("UNAUTHENTICATED");
    const userId = context.locals.user.id;
    const supabase = createSupabaseClient(context.request.headers, context.cookies);

    let authorization: Awaited<ReturnType<typeof authorize>>;
    try {
      authorization = await authorize(context.locals, supabase);
    } catch (error) {
      logError({ event: "class_member_removal_authorization_failed", route: ROUTE, userId }, error);
      return errorResponse("DATABASE_UNAVAILABLE");
    }
    if (authorization.status === "unauthenticated") return errorResponse("UNAUTHENTICATED");
    if (authorization.status !== "authorized-teacher") return errorResponse("FORBIDDEN");
    if (!supabase) return errorResponse("DATABASE_UNAVAILABLE");

    try {
      if (!(await isOwner(supabase, classId.data))) return errorResponse("FORBIDDEN");
      await remove(supabase, classId.data, studentId.data);
    } catch (error) {
      const code = error instanceof ClassMemberServiceError ? error.code : "PERSISTENCE_FAILURE";
      if (code === "DATABASE_UNAVAILABLE" || code === "PERSISTENCE_FAILURE") {
        logError({ event: "class_member_removal_failed", route: ROUTE, userId, code }, error);
      }
      return errorResponse(code);
    }

    const body = classMemberRemovalSuccessSchema.parse({
      removed: { classId: classId.data, studentId: studentId.data },
    });
    return jsonResponse(body, 200);
  };
}

export const DELETE = createRemoveClassMemberHandler();
