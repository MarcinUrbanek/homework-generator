// risk: remove-student-revokes-access — change remove-student-from-class (decisions 3 and 9): after the owning
// teacher removes a student through the class roster, that student no longer sees the class or its homework and is
// denied on the homework page. Lower layers: pgTAP (supabase/tests/database/class_member_removal.sql) proves the RPC
// authority and the student functions' denial; Vitest covers the DELETE contract and the roster dialog. This spec
// protects the cross-boundary click path: React roster → DELETE route → RPC → SSR student pages.
// Patterned on seed.spec.ts and role-gate-teacher-pages.spec.ts.
import { test, expect, type APIRequestContext } from "@playwright/test";
import { z } from "zod";
import {
  createLocalStudent,
  createLocalTeacher,
  deleteLocalAccount,
  localAdminClient,
  type LocalAccount,
} from "./helpers/local-accounts";

// Both accounts are created per test; the shared teacher session is never used or signed out.
test.use({ storageState: { cookies: [], origins: [] } });

interface ClassFixture {
  classId: string;
  className: string;
  assignmentId: string;
  assignmentTitle: string;
}

let teacher: LocalAccount;
let student: LocalAccount;
let fixture: ClassFixture;

function uniqueClassCode(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
}

async function signIn(request: APIRequestContext, account: LocalAccount, origin: string): Promise<void> {
  const response = await request.post("/api/auth/signin", {
    form: { email: account.email, password: account.password, return_to: "/" },
    headers: { Origin: origin },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(302);
}

// Setup: a fresh teacher, a fresh student, a class with the student as a member and one pending assignment for them.
// Seeded with the local service-role client so no AI provider is involved; every value carries a unique suffix.
test.beforeEach(async () => {
  teacher = await createLocalTeacher("remove-teacher");
  student = await createLocalStudent("remove-student");
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const admin = localAdminClient();

  const createdClass = await admin
    .from("classes")
    .insert({ teacher_id: teacher.id, name: `E2E klasa ${suffix}`, class_code: uniqueClassCode() })
    .select("id, name")
    .single();
  if (createdClass.error) throw createdClass.error;

  const membership = await admin
    .from("class_memberships")
    .insert({ class_id: createdClass.data.id, student_id: student.id });
  if (membership.error) throw membership.error;

  const assignmentTitle = `E2E zadanie ${suffix}`;
  const assignment = await admin
    .from("homework_assignments")
    .insert({
      class_id: createdClass.data.id,
      teacher_id: teacher.id,
      title: assignmentTitle,
      grade: "4",
      topic: "addition-subtraction",
      difficulty: "easy",
      exercise_count: 1,
      idempotency_key: crypto.randomUUID(),
      request_fingerprint: crypto.randomUUID().replace(/-/g, ""),
    })
    .select("id")
    .single();
  if (assignment.error) throw assignment.error;

  const recipient = await admin
    .from("homework_recipients")
    .insert({ assignment_id: assignment.data.id, student_id: student.id, set_signature: `e2e-${suffix}` });
  if (recipient.error) throw recipient.error;

  // The service-role client is untyped (no generated Database types in this repo), so parse the rows.
  const classRow = z.object({ id: z.uuid(), name: z.string() }).parse(createdClass.data);
  const assignmentRow = z.object({ id: z.uuid() }).parse(assignment.data);
  fixture = {
    classId: classRow.id,
    className: classRow.name,
    assignmentId: assignmentRow.id,
    assignmentTitle,
  };
  test.info().annotations.push({ type: "test-data", description: `${fixture.className} / ${student.email}` });
});

// Cleanup: delete the class (cascades memberships and homework) and both accounts, and assert nothing is left.
test.afterEach(async () => {
  const admin = localAdminClient();
  const deleted = await admin.from("classes").delete().eq("id", fixture.classId);
  expect(deleted.error).toBeNull();
  const leftovers = await admin.from("homework_assignments").select("id").eq("class_id", fixture.classId);
  expect(leftovers.error).toBeNull();
  expect(leftovers.data).toEqual([]);
  const memberships = await admin.from("class_memberships").select("student_id").eq("class_id", fixture.classId);
  expect(memberships.error).toBeNull();
  expect(memberships.data).toEqual([]);

  await deleteLocalAccount(student.id);
  await deleteLocalAccount(teacher.id);
});

test.describe("Remove student from class", () => {
  test("a student removed by the teacher loses the class and is denied its homework", async ({
    page,
    browser,
    baseURL,
  }) => {
    const origin = new URL(baseURL ?? "").origin;
    const studentContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const studentPage = await studentContext.newPage();

    try {
      // Precondition: while a member, the student sees the class and its homework.
      await signIn(studentPage.request, student, origin);
      await studentPage.goto("/classes/joined");
      await expect(studentPage.getByRole("heading", { name: fixture.className, level: 3 })).toBeVisible();
      await studentPage.goto("/homework");
      await expect(studentPage.getByRole("heading", { name: fixture.assignmentTitle, level: 3 })).toBeVisible();

      // Teacher opens the class roster and removes the student after confirming the dialog.
      await signIn(page.request, teacher, origin);
      await page.goto("/classes");
      const removeButton = page.getByRole("button", { name: `Usuń z klasy ${student.email}` });
      await expect(removeButton).toBeVisible();
      await removeButton.click();

      const dialog = page.getByRole("alertdialog", { name: "Usunąć ucznia z klasy?" });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(student.email);
      await dialog.getByRole("button", { name: "Usuń z klasy", exact: true }).click();

      // The row disappears without a reload and the outcome is announced.
      await expect(page.getByRole("status").filter({ hasText: `Usunięto ${student.email} z klasy.` })).toBeVisible();
      await expect(removeButton).toHaveCount(0);

      // The removed student no longer sees the class or its homework...
      await studentPage.goto("/classes/joined");
      await expect(studentPage.getByRole("heading", { name: "Twoje klasy", level: 1 })).toBeVisible();
      await expect(studentPage.getByText("Nie należysz jeszcze do żadnej klasy.")).toBeVisible();
      await expect(studentPage.getByRole("heading", { name: fixture.className })).toHaveCount(0);

      await studentPage.goto("/homework");
      await expect(studentPage.getByRole("heading", { name: "Twoje zadania domowe", level: 1 })).toBeVisible();
      await expect(studentPage.getByRole("heading", { name: fixture.assignmentTitle })).toHaveCount(0);

      // ...and opening the homework directly is denied.
      const homework = await studentPage.goto(`/homework/${fixture.assignmentId}`);
      expect(homework?.status()).toBe(404);
      await expect(
        studentPage.getByRole("heading", { name: "Zadanie domowe jest niedostępne", level: 1 }),
      ).toBeVisible();
    } finally {
      await studentContext.close();
    }
  });
});
