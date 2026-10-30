---
date: 2026-10-30T19:55:00+01:00
researcher: Copilot (AI assistant, solo run)
git_commit: 861723453aed1116397c2872939964033366aa8f
branch: master
repository: MarcinUrbanek/homework-generator
topic: "What does removing a student from a class touch, and which access paths depend on class membership?"
tags: [research, class_memberships, student-homework, teacher-roster, rpc, rls]
status: complete
last_updated: 2026-10-30
last_updated_by: Copilot (AI assistant, solo run)
---

# Research: removing a student from a class

**Date**: 2026-10-30T19:55:00+01:00
**Researcher**: Copilot (AI assistant, solo run)
**Git Commit**: 861723453aed1116397c2872939964033366aa8f
**Branch**: master
**Repository**: MarcinUrbanek/homework-generator

## Research Question

Trace where class membership is created, read and re-checked (DB functions, services, API routes, pages,
components, tests). Output what a teacher-initiated removal touches and which access paths depend on membership.
Confirm or adjust decision 3 from `change.md` (removed student loses class + homework access).

## Summary

- Membership is a single table `public.class_memberships (class_id, student_id, joined_at)` with PK
  `(class_id, student_id)` and `on delete cascade` FKs to `classes` and `auth.users`
  (`supabase/migrations/20261005120000_add_class_memberships_and_teacher_display_names.sql:11-16`).
  `authenticated` has `select` only (line 27) under the RLS policy "Students can read their own class
  memberships" (line 20); there is no `delete` grant for `authenticated`. Writes happen only inside SECURITY
  DEFINER RPCs `accept_class_by_code` (line 78, insert at 132) and `accept_class_invitation` (line 216, insert at 300).
- No other table has an FK to `class_memberships`. Homework history (`homework_recipients`,
  `homework_recipient_exercises`, `homework_submissions`, `homework_submission_answers`,
  `homework_submission_feedback`) references `homework_assignments`/`auth.users`, not memberships
  (`20261008120000_add_homework_assignments.sql:1-55`, `20261009145925_add_homework_submissions.sql:47-94`).
  **Deleting one membership row therefore deletes nothing else** — decision 2 holds by schema.
- **Decision 3 is confirmed with no gap found.** In the latest definitions, all four student read/write paths
  re-check current membership:
  - `list_student_homework()` inner-joins `class_memberships` on the caller
    (`20261029120000_add_homework_submission_feedback.sql:413-468`, join at 455-457).
  - `get_student_homework(uuid)` latest redefinition checks membership `for key share` and raises
    `P0002 Homework is unavailable` if absent (`20261029120000_add_homework_submission_feedback.sql:472-525`).
  - `submit_student_homework(uuid, jsonb)` latest redefinition does the same
    (`20261016140000_protect_uncertified_homework_consumers.sql:734-806`).
  - Joined classes: `list_my_class_memberships()` reads only the caller's membership rows
    (`20261005120000_...sql:143-179`); API `src/pages/api/classes/joined.ts:47`.
  Existing pgTAP already proves a raw-deleted ("departed") member is denied by these three homework functions
  (`supabase/tests/database/homework_submissions.sql:1011-1041`). The new change must re-prove it through the new
  RPC rather than a raw `delete`.
- Teacher-side history survives removal (decision 4): `get_teacher_homework_assignment` and
  `get_teacher_homework_submission` keep returning recipients and submissions and expose an `is_member` flag
  computed from current membership (`20261029120000_...sql:158-208`, flag at 177-182; `210-300`, flag at 231-236).
  Teacher pages already render a "no longer a member" state when `isMember` is false
  (`src/pages/classes/[classId]/homework/[assignmentId].astro:85`,
  `src/pages/classes/[classId]/homework/[assignmentId]/[studentId].astro:50,116`).
  `save_homework_submission_feedback` refuses feedback for non-members with `P0003` and already locks the
  membership row `for key share` "so a concurrent removal cannot leave feedback for a departed student"
  (`20261029120000_...sql:351-360`). A `DELETE` takes a row lock that conflicts with `FOR KEY SHARE`, so the new
  RPC serialises correctly with in-flight submit/feedback calls on the same row.
- Re-joining (decision 5): after removal, `accept_class_by_code` / `accept_class_invitation` insert a fresh row
  (`on conflict do nothing` is a no-op when no row exists, lines 132/300). An already-redeemed invitation is
  refused for a non-member (`20261005120000_...sql:261-271`), so re-join after removal works by class code or a
  **new** invitation, matching decision 5.
- Assignment creation already excludes non-members (`create_homework_assignment` checks membership,
  `20261016140000_...sql:417`); no change needed.

## Detailed Findings

### Where membership is listed for a teacher (UI placement for decision 9)

- `list_class_homework_roster(p_class_id)` is the only teacher roster read: teacher + ownership check raising
  `42501` (`20261008120000_add_homework_assignments.sql:72-118`). Service `loadHomeworkRoster`
  (`src/lib/services/homework-assignments.ts:114-122`) and `GET /api/classes/[classId]/members`
  (`src/pages/api/classes/[classId]/members.ts`) wrap it; non-owner maps to `404 CLASS_UNAVAILABLE`.
- The only UI consumer is the homework assignment form checkbox list
  (`src/components/homework/HomeworkAssignmentForm.tsx:75`). `ClassWorkspace` (`src/components/classes/ClassWorkspace.tsx`,
  rendered on `/classes` by `src/pages/classes/index.astro:42`) shows one card per class with invite form and
  links, but **no student list**. Placing "Usuń z klasy" inside the assignment checkbox list would mix a
  destructive action into a selection form; a per-class roster section inside each `ClassWorkspace` card reusing
  the existing `GET .../members` endpoint is the natural "class roster" location.

### API conventions to follow

- Newest path-param handler: `src/pages/api/homework/[assignmentId]/students/[studentId]/feedback.ts` — DI factory
  (`authorize`, `createSupabaseClient`, service fn), zod id schema per param, `authorizeTeacher` →
  401/403, `Cache-Control: private, no-store`, typed error body parsed through a zod schema.
- Observability: `logError` (`src/lib/observability/log-error.ts:18`) is called before mapping in classes routes
  (`src/pages/api/classes/list.ts:87`, `join-by-code.ts:68`, `preview-code.ts:84`) and homework list
  (`src/pages/api/homework/list.ts:77,91`).
- `authorizeTeacher` (`src/lib/services/teacher-authorization.ts`) only proves the teacher role. Class
  ownership is only enforced in SQL today. Decision 1 asks for 403 for a non-owner **without calling the
  remove RPC**; this requires a pre-check. `public.classes` grants `select` to `authenticated` under policy
  "Teachers can read their own classes" (`20261001130000_add_classes_and_invitations.sql:12-22`), so an RLS
  scoped `select id from classes where id = $1` returns a row only for the owner.

### UI kit

- `src/components/ui/` has no `alert-dialog` (contents: alert, badge, button, card, field, label, radio-group,
  select, separator). `components.json` is shadcn "new-york"; `radix-ui` umbrella package is already a dependency.

### Test conventions

- pgTAP files open `begin; select plan(n)` / `no_plan()`, insert `auth.users` + `profile_roles` + fixtures as
  the owner role, then `set local role authenticated` + `set_config('request.jwt.claim.sub', …)`; errors via
  `throws_ok(sql, errcode, message, description)` (`supabase/tests/database/class_memberships.sql`).
- Homework fixtures with certified exercises need the `insert_certified_submission_exercise` helper pattern
  (`supabase/tests/database/homework_submissions.sql:90-170`) because exercise authority triggers reject raw inserts.
- Handler tests: `vi.mock("astro:env/server", …)`, fake `APIContext`, DI mocks asserting the service is not
  called on denial (`src/pages/api/classes/[classId]/members.test.ts`).

## Code References

- `supabase/migrations/20261005120000_add_class_memberships_and_teacher_display_names.sql:11-28` — table, RLS, grants
- `…:78-141` `accept_class_by_code`; `…:143-179` `list_my_class_memberships`; `…:216-316` `accept_class_invitation`
- `supabase/migrations/20261008120000_add_homework_assignments.sql:72-118` — `list_class_homework_roster`
- `supabase/migrations/20261029120000_add_homework_submission_feedback.sql:351-360` — feedback membership lock
- `supabase/migrations/20261029120000_add_homework_submission_feedback.sql:413-525` — latest list/get student homework
- `supabase/migrations/20261016140000_protect_uncertified_homework_consumers.sql:734-806` — latest submit
- `supabase/tests/database/homework_submissions.sql:1011-1041` — departed-member denial tests (raw delete)
- `src/pages/api/classes/[classId]/members.ts` — roster GET; `src/components/classes/ClassWorkspace.tsx` — class cards

## Architecture Insights

- Mutations: table writes revoked from `authenticated`; SECURITY DEFINER RPCs with `set search_path = ''`,
  `revoke all … from public, anon` + `grant execute … to authenticated`, `42501` for auth/ownership, `P0002` for
  non-disclosing "unavailable". Membership writes take
  `pg_advisory_xact_lock(hashtextextended(class_id || ':' || user_id, 0))` (`20261005120000_...sql:113-115`);
  the removal RPC should take the same lock to serialise with a concurrent re-join of the same pair.
- Student-side denial is uniform `P0002 Homework is unavailable` → API 404 `HOMEWORK_UNAVAILABLE`
  (`src/pages/api/homework/[assignmentId]/index.ts:20,54`) → page "unavailable" state
  (`src/pages/homework/[assignmentId].astro:33`).

## Historical Context (from prior changes)

- `context/archive/2026-10-05-join-teacher-managed-class/plan-brief.md:36` — "student leave; teacher removal"
  explicitly out of scope then; this change fills it. (supported)
- `context/archive/2026-10-09-submit-and-score-homework/plan.md:81,229` — student functions must enforce current
  membership; departed-member denial was tested with a controlled deletion. (supported by current code)
- `context/archive/2026-10-29-review-submission-feedback/plan.md:49,89,303` — feedback lock against concurrent
  removal; manual test removed a student via SQL. (supported)
- `context/archive/2026-10-08-assign-distinct-homework/plan.md:218,303` — departed students are excluded from new
  assignments. (supported)

## Related Research

- `context/archive/2026-10-10-student-homework-access/` — restored student homework access paths.

## Open Questions

- None blocking. Product choices settled in `change.md` (403 for non-owner, 404 for non-member, re-join allowed).
- Decision recorded for planning: the non-owner 403 "without calling the RPC" needs an RLS-scoped ownership
  pre-check in the service; the RPC keeps its own ownership check as the authority (defence in depth).
