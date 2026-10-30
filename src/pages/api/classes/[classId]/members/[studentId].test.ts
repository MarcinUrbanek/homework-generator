import type { APIContext } from "astro";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ClassMemberServiceError } from "@/lib/services/class-members";
import type { TeacherAuthorizationResult } from "@/lib/services/teacher-authorization";
import type { ClassMemberRemovalApiError, ClassMemberRemovalSuccess } from "@/types";

import { createRemoveClassMemberHandler } from "./[studentId]";

vi.mock("astro:env/server", () => ({ SUPABASE_KEY: undefined, SUPABASE_URL: undefined }));

const ROUTE = "/api/classes/[classId]/members/[studentId]";
const classId = "00000000-0000-4000-8000-000000000001";
const studentId = "00000000-0000-4000-8000-000000000002";
const teacherId = "00000000-0000-4000-8000-000000000009";

function context(pathClassId = classId, pathStudentId = studentId, userId: string | null = teacherId): APIContext {
  return {
    params: { classId: pathClassId, studentId: pathStudentId },
    request: new Request(`http://localhost/api/classes/${pathClassId}/members/${pathStudentId}`, { method: "DELETE" }),
    locals: { user: userId ? { id: userId } : null },
    cookies: {},
  } as unknown as APIContext;
}

async function errorBody(response: Response): Promise<ClassMemberRemovalApiError> {
  return (await response.json()) as ClassMemberRemovalApiError;
}

function handlerFor(
  options: {
    authorization?: TeacherAuthorizationResult;
    owner?: boolean;
    removalError?: unknown;
    clientAvailable?: boolean;
  } = {},
) {
  const authorize = vi.fn().mockResolvedValue(options.authorization ?? { status: "authorized-teacher" });
  const isOwner = vi.fn().mockResolvedValue(options.owner ?? true);
  const remove =
    options.removalError === undefined
      ? vi.fn().mockResolvedValue(undefined)
      : vi.fn().mockRejectedValue(options.removalError);
  const createSupabaseClient = vi.fn(() => (options.clientAvailable === false ? null : ({} as never)));
  const handler = createRemoveClassMemberHandler({ authorize, createSupabaseClient, isOwner, remove });
  return { handler, authorize, isOwner, remove, createSupabaseClient };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DELETE /api/classes/[classId]/members/[studentId]", () => {
  it("removes the member for the owning teacher and returns the removed pair", async () => {
    const { handler, isOwner, remove } = handlerFor();

    const response = await handler(context());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect((await response.json()) as ClassMemberRemovalSuccess).toEqual({ removed: { classId, studentId } });
    expect(isOwner).toHaveBeenCalledWith(expect.anything(), classId);
    expect(remove).toHaveBeenCalledWith(expect.anything(), classId, studentId);
  });

  it.each([
    ["class id", "not-a-uuid", studentId],
    ["student id", classId, "not-a-uuid"],
  ])("rejects an invalid %s before authorization or removal", async (_label, pathClassId, pathStudentId) => {
    const { handler, authorize, remove } = handlerFor();

    const response = await handler(context(pathClassId, pathStudentId));

    expect(response.status).toBe(400);
    expect((await errorBody(response)).error.code).toBe("INVALID_REQUEST");
    expect(authorize).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it("returns 401 for an anonymous request without creating a client or removing anything", async () => {
    const { handler, createSupabaseClient, remove } = handlerFor();

    const response = await handler(context(classId, studentId, null));

    expect(response.status).toBe(401);
    expect((await errorBody(response)).error).toEqual({
      code: "UNAUTHENTICATED",
      message: "Zaloguj się, aby zarządzać uczniami klasy.",
    });
    expect(createSupabaseClient).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it.each([
    { authorization: { status: "non-teacher" } as const, label: "a student" },
    { authorization: { status: "profile-unavailable" } as const, label: "an unverifiable profile" },
  ])("returns the generic 403 for $label without checking ownership or removing", async ({ authorization }) => {
    const { handler, isOwner, remove } = handlerFor({ authorization });

    const response = await handler(context());

    expect(response.status).toBe(403);
    expect((await errorBody(response)).error).toEqual({
      code: "FORBIDDEN",
      message: "Uczniów może usuwać tylko nauczyciel prowadzący tę klasę.",
    });
    expect(isOwner).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it("returns the same generic 403 for a teacher who does not own the class and never calls the removal RPC", async () => {
    const { handler, isOwner, remove } = handlerFor({ owner: false });

    const response = await handler(context());

    expect(response.status).toBe(403);
    expect((await errorBody(response)).error.code).toBe("FORBIDDEN");
    expect(isOwner).toHaveBeenCalledWith(expect.anything(), classId);
    expect(remove).not.toHaveBeenCalled();
  });

  it("maps an ownership denial raised by the database to the same 403", async () => {
    const { handler } = handlerFor({ removalError: new ClassMemberServiceError("FORBIDDEN") });

    const response = await handler(context());

    expect(response.status).toBe(403);
    expect((await errorBody(response)).error.code).toBe("FORBIDDEN");
  });

  it("returns a non-disclosing 404 for a student who is not (or no longer) a member, without logging", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { handler } = handlerFor({ removalError: new ClassMemberServiceError("MEMBER_NOT_FOUND") });

    const response = await handler(context());
    const body = await errorBody(response);

    expect(response.status).toBe(404);
    expect(body.error).toEqual({ code: "MEMBER_NOT_FOUND", message: "Ten uczeń nie należy już do tej klasy." });
    expect(JSON.stringify(body)).not.toContain(studentId);
    expect(log).not.toHaveBeenCalled();
  });

  it("returns 404 again on a repeated removal instead of a server error", async () => {
    const remove = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new ClassMemberServiceError("MEMBER_NOT_FOUND"));
    const handler = createRemoveClassMemberHandler({
      authorize: vi.fn().mockResolvedValue({ status: "authorized-teacher" }),
      createSupabaseClient: vi.fn(() => ({}) as never),
      isOwner: vi.fn().mockResolvedValue(true),
      remove,
    });

    expect((await handler(context())).status).toBe(200);
    expect((await handler(context())).status).toBe(404);
  });

  it("logs an unexpected failure with its cause before mapping it to the typed 500 contract", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failure = new Error("private database detail for student@example.test");
    const { handler } = handlerFor({ removalError: failure });

    const response = await handler(context());
    const body = await errorBody(response);

    expect(response.status).toBe(500);
    expect(body).toEqual({
      error: {
        code: "PERSISTENCE_FAILURE",
        message: "Nie udało się usunąć ucznia z klasy. Spróbuj ponownie później.",
      },
    });
    expect(JSON.stringify(body)).not.toContain("private");
    expect(log).toHaveBeenCalledWith(
      { event: "class_member_removal_failed", route: ROUTE, userId: teacherId, code: "PERSISTENCE_FAILURE" },
      failure,
    );
  });

  it("logs and maps an unavailable database during the ownership check to 503", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failure = new ClassMemberServiceError("DATABASE_UNAVAILABLE", { cause: new TypeError("fetch failed") });
    const isOwner = vi.fn().mockRejectedValue(failure);
    const remove = vi.fn();
    const handler = createRemoveClassMemberHandler({
      authorize: vi.fn().mockResolvedValue({ status: "authorized-teacher" }),
      createSupabaseClient: vi.fn(() => ({}) as never),
      isOwner,
      remove,
    });

    const response = await handler(context());

    expect(response.status).toBe(503);
    expect((await errorBody(response)).error.code).toBe("DATABASE_UNAVAILABLE");
    expect(remove).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      { event: "class_member_removal_failed", route: ROUTE, userId: teacherId, code: "DATABASE_UNAVAILABLE" },
      failure,
    );
  });

  it("returns 503 without removing when no database client is available", async () => {
    const { handler, remove } = handlerFor({ clientAvailable: false });

    const response = await handler(context());

    expect(response.status).toBe(503);
    expect(remove).not.toHaveBeenCalled();
  });
});
