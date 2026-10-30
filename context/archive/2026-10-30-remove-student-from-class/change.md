---
change_id: remove-student-from-class
title: Teacher removes a student from a class
status: archived
created: 2026-10-30
updated: 2026-10-30
archived_at: 2026-10-30T20:19:42Z
---

## Notes

Adds the missing Delete in the app's CRUD (certification requirement): a real, user-visible delete where a
teacher who owns a class removes one enrolled student from that class roster.

### Decisions (given up front by the owner; recorded here as the source of truth)

1. **Who:** only an authenticated teacher who OWNS the class may remove a member. Students, other teachers and
   anonymous users get the project's established generic denial (401 unauthenticated, 403 generic message, no
   work done), same style as the existing teacher-only handlers.
2. **What is deleted:** only the `class_memberships` row (`class_id`, `student_id`). Never the user, profile,
   `homework_recipients`, submissions, answers or feedback. Teacher-side history stays intact.
3. **Effect on the student:** they no longer see the class or its homework and cannot open or submit its
   homework. Verify against membership revalidation in `list_student_homework`, `get_student_homework`,
   `submit_student_homework` and joined classes; fix and test any path that does not re-check membership.
4. **Pending homework** for a removed student is simply no longer accessible. Already-submitted results stay
   visible to the teacher.
5. **Re-joining** is allowed (class code or new invitation). Documented as a known limitation; no blocking.
6. **Idempotency:** removing a non-member returns a non-disclosing 404; a double click must not cause a 500.
7. **Pattern:** new migration `YYYYMMDDHHmmss_remove_class_member.sql` with SECURITY DEFINER
   `public.remove_class_member(p_class_id uuid, p_student_id uuid)` checking the caller owns the class; revoke
   from public/anon, grant execute to authenticated; RLS stays enabled; no broad delete grant.
8. **API:** `DELETE /api/classes/[classId]/members/[studentId]` (REST path params preferred), `prerender = false`,
   zod validation, typed JSON errors, errors logged via `src/lib/observability/log-error.ts` before mapping.
9. **UI:** "Usuń z klasy" button per student on the teacher roster with a shadcn AlertDialog confirmation; the
   student disappears without a full reload; Polish error text on failure; `cn()` + semantic tokens.

Work mode: agent works alone; skill questions are answered from these decisions and recorded in this folder.
Commits are local only (never pushed).

### Verification evidence for manual Progress rows (agent-verified; owner to re-check by hand)

- 3.3 and 4.4 were verified by `tests/e2e/remove-student-from-class.spec.ts` (teacher confirms the dialog, row
  disappears without reload, the signed-in student loses the class and gets "Zadanie domowe jest niedostępne")
  plus `ClassRoster.test.tsx` (Cancel keeps the row and sends nothing). Green twice in a full Playwright run;
  red when the DELETE handler skipped the RPC. A human click-through is still recommended.

### Archive note

Archived with one warning accepted by the agent: review coverage misses Phase 4 (E2E spec + docs), which was
verified by two green full Playwright runs, a deliberate break (red) and a passing smoke run.
