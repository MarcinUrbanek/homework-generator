import { describe, expect, it, vi } from "vitest";

import { ClassMemberServiceError, isOwnedClass, removeClassMember } from "./class-members";

vi.mock("astro:env/server", () => ({ SUPABASE_KEY: undefined, SUPABASE_URL: undefined }));

const classId = "00000000-0000-4000-8000-000000000001";
const studentId = "00000000-0000-4000-8000-000000000002";

function rpcClient(result: unknown) {
  const rpc = vi
    .fn()
    .mockImplementation(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)));
  return { client: { rpc } as never, rpc };
}

function classesClient(result: unknown) {
  const maybeSingle = vi
    .fn()
    .mockImplementation(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)));
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return { client: { from } as never, from, select, eq };
}

async function failureCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ClassMemberServiceError) return error.code;
    throw error;
  }
  throw new Error("Expected a ClassMemberServiceError");
}

describe("removeClassMember", () => {
  it("calls the removal RPC with the class and student ids", async () => {
    const { client, rpc } = rpcClient({ data: null, error: null });

    await removeClassMember(client, classId, studentId);

    expect(rpc).toHaveBeenCalledWith("remove_class_member", { p_class_id: classId, p_student_id: studentId });
  });

  it.each([
    [{ code: "42501", message: "Class ownership is required" }, "FORBIDDEN"],
    [{ code: "P0002", message: "Class member is unavailable" }, "MEMBER_NOT_FOUND"],
    [{ code: "08006", message: "connection failure" }, "DATABASE_UNAVAILABLE"],
    [{ code: "PGRST001", message: "no connection" }, "DATABASE_UNAVAILABLE"],
    [{ code: "XX000", message: "internal" }, "PERSISTENCE_FAILURE"],
  ])("translates database error %o to %s and keeps it as the cause", async (dbError, code) => {
    const { client } = rpcClient({ data: null, error: dbError });

    const error = await removeClassMember(client, classId, studentId).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ClassMemberServiceError);
    expect((error as ClassMemberServiceError).code).toBe(code);
    expect((error as ClassMemberServiceError).cause).toBe(dbError);
  });

  it("treats a network TypeError as an unavailable database", async () => {
    const { client } = rpcClient(new TypeError("fetch failed"));

    expect(await failureCode(removeClassMember(client, classId, studentId))).toBe("DATABASE_UNAVAILABLE");
  });

  it("rejects a malformed client response as a persistence failure", async () => {
    const { client } = rpcClient("unexpected");

    const error = await removeClassMember(client, classId, studentId).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ClassMemberServiceError);
    expect((error as ClassMemberServiceError).code).toBe("PERSISTENCE_FAILURE");
    expect((error as ClassMemberServiceError).cause).toBeDefined();
  });
});

describe("isOwnedClass", () => {
  it("returns true only when RLS returns the requested class", async () => {
    const { client, from, select, eq } = classesClient({ data: { id: classId }, error: null });

    expect(await isOwnedClass(client, classId)).toBe(true);
    expect(from).toHaveBeenCalledWith("classes");
    expect(select).toHaveBeenCalledWith("id");
    expect(eq).toHaveBeenCalledWith("id", classId);
  });

  it("returns false when RLS hides the class (not owned or unknown)", async () => {
    const { client } = classesClient({ data: null, error: null });

    expect(await isOwnedClass(client, classId)).toBe(false);
  });

  it("translates lookup failures instead of reporting ownership", async () => {
    expect(
      await failureCode(isOwnedClass(classesClient({ data: null, error: { code: "08006" } }).client, classId)),
    ).toBe("DATABASE_UNAVAILABLE");
    expect(
      await failureCode(isOwnedClass(classesClient({ data: [{ id: classId }], error: null }).client, classId)),
    ).toBe("PERSISTENCE_FAILURE");
  });
});
