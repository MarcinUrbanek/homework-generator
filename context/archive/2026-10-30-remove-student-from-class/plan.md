# Teacher removes a student from a class — Implementation Plan

## Overview

Add the missing Delete to the class CRUD: a teacher who owns a class removes one enrolled student from the
class roster. Only the `class_memberships` row is deleted; homework history stays. The removed student loses the
class and its homework through the membership re-checks that already exist in the student RPCs.

## Current State Analysis

- `class_memberships` (PK `class_id, student_id`) is written only by SECURITY DEFINER join RPCs;
  `authenticated` has `select` only (research §Summary, `20261005120000_…sql:11-28`).
- No table references `class_memberships`, so deleting one row removes nothing else (research §Summary).
- Student paths `list_student_homework`, `get_student_homework`, `submit_student_homework` and
  `list_my_class_memberships` all re-check current membership in their latest definitions — **no access gap**
  (research §Summary; existing raw-delete proofs at `supabase/tests/database/homework_submissions.sql:1011-1041`).
- Teacher review keeps recipients/submissions/feedback after departure and already shows `isMember=false`
  (`src/pages/classes/[classId]/homework/[assignmentId].astro:85`).
- The only teacher member list is the checkbox list in `HomeworkAssignmentForm`; `ClassWorkspace` cards on
  `/classes` show no students (research §Detailed Findings).
- No shadcn `alert-dialog` in `src/components/ui/`.

## Desired End State

On `/classes`, each class card shows a "Uczniowie" roster. Each student row has a "Usuń z klasy" button that
opens a confirmation dialog. Confirming sends `DELETE /api/classes/{classId}/members/{studentId}`; on success
the row disappears without reload. That student, signed in, no longer sees the class on `/classes/joined`, no
longer sees its homework on `/homework`, and `/homework/{assignmentId}` shows the unavailable state. The teacher
still sees the student's submitted results on the homework review pages (marked as no longer a member).

### Key Discoveries:

- Mutation convention: SECURITY DEFINER + `set search_path = ''`, `revoke all … from public, anon`,
  `grant execute … to authenticated`, `42501` auth/ownership, `P0002` non-disclosing unavailable.
- Membership writes take `pg_advisory_xact_lock(hashtextextended(class_id || ':' || user_id, 0))`
  (`20261005120000_…sql:113-115`); the removal reuses the same key to serialise with a concurrent re-join.
- `save_homework_submission_feedback` locks the membership row `for key share` (`20261029120000_…sql:351-360`);
  a `DELETE` conflicts with that lock, so removal and in-flight submit/feedback serialise.
- Handler pattern: `src/pages/api/homework/[assignmentId]/students/[studentId]/feedback.ts` (DI factory, zod
  path params, `authorizeTeacher`, `private, no-store`). `logError` before mapping as in
  `src/pages/api/classes/list.ts:87`.
- `public.classes` is readable by its owning teacher via RLS (`20261001130000_…sql:12-22`) — usable for an
  ownership pre-check without new SQL.

## What We're NOT Doing

- No deletion of users, profiles, roles, `homework_recipients`, submissions, answers or feedback.
- No blocking of re-joining: a removed student can re-join by class code or a **new** invitation
  (known limitation, decision 5). An invitation they already redeemed stays unusable.
- No student-initiated "leave class", no bulk removal, no undo, no audit table.
- No changes to student homework RPCs — research found no membership re-check gap (decision 3 confirmed).
- No roster UI on the assignment form; the destructive action lives only in the class roster on `/classes`.
- No email notification to the removed student.

## Implementation Approach

DB first (authority + pgTAP), then a thin service + REST handler with DI tests, then the React roster with a
confirmation dialog, then end-to-end verification and docs. The RPC is the authority for ownership; the handler
adds an RLS-scoped ownership pre-check so a non-owner gets 403 without the remove RPC being called (decision 1
and required test), and maps an RPC `42501` (race/defence in depth) to the same 403.

### Decisions made during planning (agent, owner unavailable)

| # | Decision | Choice | Why |
| - | -------- | ------ | --- |
| P1 | Route shape | `DELETE /api/classes/[classId]/members/[studentId]` in a new file `members/[studentId].ts` | REST path params preferred by decision 8; coexists with `members.ts` GET. |
| P2 | Non-owner 403 without RPC | Service `isOwnedClass` reads `classes` under RLS before calling the RPC | Required test "RPC not called on denial"; RPC keeps its own check. Unknown class ids also get 403 (non-disclosing). |
| P3 | Success contract | `200 { removed: { classId, studentId } }` JSON | Typed JSON like other handlers; a 204 has no body to validate. |
| P4 | RPC return | `returns void`; non-member → `P0002 'Class member is unavailable'` | Matches existing `P0002` non-disclosing style; double click → 404, never 500. |
| P5 | UI placement | New `ClassRoster` component inside each `ClassWorkspace` card | Only class-level place a teacher manages a class; keeps destructive action out of the assignment form. |
| P6 | UI on 404 | Row removed + neutral status "Ten uczeń nie należy już do tej klasy." | The desired state already holds; avoids a stuck row after a double submit from two tabs. Other errors keep the row and show the API message. |
| P7 | Logging | `logError` only for unexpected failures (persistence, DB unavailable, malformed output); expected 401/403/404 are not logged | Same split as `classes/list.ts`; ids only, no emails. |
| P8 | Re-join lock | RPC takes the same advisory lock key as `accept_class_by_code` | Serialises remove vs re-join of the same pair. |

## Phase 1: Removal RPC and database proofs

### Overview

Add the authoritative SECURITY DEFINER function and pgTAP coverage. Asserts: only the owning teacher can delete
exactly one membership row; denial leaves the row; non-member is a non-disclosing `P0002`; history rows remain;
the removed student is denied by every student membership path; re-join still works.

### Changes Required:

#### 1. Migration

**File**: `supabase/migrations/20261030120000_remove_class_member.sql`

**Intent**: Create `public.remove_class_member` that verifies caller is an authenticated teacher who owns the
class, takes the membership advisory lock, deletes the single row, and raises `P0002` when no row was deleted.

**Contract**: `public.remove_class_member(p_class_id uuid, p_student_id uuid) returns void`, `language plpgsql
security definer set search_path = ''`. Errors: `42501 'Teacher authentication is required'` (no uid / not
teacher), `42501 'Class ownership is required'` (not owner or unknown class), `P0002 'Class member is
unavailable'` (null student id or no row). `revoke all … from public, anon; grant execute … to authenticated`.
No table grant changes; RLS untouched.

#### 2. pgTAP suite

**File**: `supabase/tests/database/class_member_removal.sql`

**Intent**: Fixture with owner teacher, second teacher, removed student, staying classmate, one class, two
assignments for the removed student (one submitted with feedback, one pending) built with a certified
exercise (helper pattern from `homework_submissions.sql:90-170`).

**Contract**: Assertions (each a named test):
- privileges: `anon` and `public` cannot execute; `authenticated` can; function is SECURITY DEFINER.
- student caller → `42501`, row stays; non-owner teacher → `42501`, row stays; anon → permission denied.
- owner removal → membership row gone; classmate row intact.
- second call (now non-member) and unknown student id → `P0002 'Class member is unavailable'`.
- `homework_recipients`, `homework_recipient_exercises`, `homework_submissions`, `homework_submission_answers`,
  `homework_submission_feedback` counts unchanged.
- removed student: `list_my_class_memberships` excludes the class; `list_student_homework` returns no rows for
  the class; `get_student_homework` (pending and submitted) and `submit_student_homework` (pending) → `P0002`.
- teacher: `get_teacher_homework_submission` still returns the submission with `is_member = false`.
- re-join by class code creates a fresh membership (documents decision 5).

### Success Criteria:

#### Automated Verification:

- Migration applies on a fresh local DB: `npx.cmd supabase db reset`
- pgTAP suite passes including the new file: `npm.cmd run db:test`

#### Manual Verification:

- Migration reviewed: no `delete` grant to `authenticated`, RLS still enabled on `class_memberships`

---

## Phase 2: Service and DELETE API route

### Overview

Thin service + handler. Asserts the HTTP contract: 400 invalid ids, 401 unauthenticated, 403 student / non-owner
(RPC not called), 404 non-member, 200 success, unexpected error logged and mapped to typed 500.

### Changes Required:

#### 1. Types and schemas

**File**: `src/types.ts`, `src/lib/classes/schemas.ts`

**Intent**: Add the removal error code union, error body and success DTO; zod schemas for the path params
(uuid), the error body and the success body.

**Contract**: `ClassMemberRemovalApiErrorCode = "INVALID_REQUEST" | "UNAUTHENTICATED" | "FORBIDDEN" |
"MEMBER_NOT_FOUND" | "DATABASE_UNAVAILABLE" | "PERSISTENCE_FAILURE"`; `ClassMemberRemovalSuccess =
{ removed: { classId: string; studentId: string } }`; `ClassMemberRemovalApiError = { error: { code, message } }`.

#### 2. Service

**File**: `src/lib/services/class-members.ts` (+ `class-members.test.ts`)

**Intent**: `isOwnedClass(client, classId)` (RLS `classes` select by id, `maybeSingle`) and
`removeClassMember(client, classId, studentId)` (rpc `remove_class_member`), translating DB codes to a typed
`ClassMemberServiceError` that keeps the original error as `cause`.

**Contract**: codes `FORBIDDEN` (42501), `MEMBER_NOT_FOUND` (P0002), `DATABASE_UNAVAILABLE` (08*, PGRST000-002,
TypeError), `PERSISTENCE_FAILURE` (other / malformed response).

#### 3. Handler

**File**: `src/pages/api/classes/[classId]/members/[studentId].ts` (+ `[studentId].test.ts`)

**Intent**: `createRemoveClassMemberHandler(deps)` with `export const prerender = false` and `DELETE`. Order:
validate both ids → 401 without user → `authorizeTeacher` (401/403) → 503 no client → ownership pre-check (403)
→ RPC → map. Unexpected failures go through `logError({ event, route, userId, code }, error)` before mapping.
Polish messages; `Cache-Control: private, no-store`.

**Contract**: statuses 200/400/401/403/404/500/503 with bodies parsed through the zod schemas; error bodies
never contain ids, emails or raw DB messages.

### Success Criteria:

#### Automated Verification:

- Handler + service tests pass: `npm.cmd test`
- Lint, types, build: `npm.cmd run lint`, `npx.cmd astro check`, `npm.cmd run build`

#### Manual Verification:

- `curl -X DELETE` against the dev server without a session returns 401 JSON

---

## Phase 3: Roster UI with confirmation

### Overview

Asserts: teacher sees the roster per class; the confirm dialog appears on "Usuń z klasy"; on confirm the exact
DELETE request is sent and the row disappears; on error the Polish message shows and the row stays.

### Changes Required:

#### 1. AlertDialog primitive

**File**: `src/components/ui/alert-dialog.tsx`

**Intent**: Install via `npx.cmd shadcn@latest add alert-dialog` (new-york, radix-ui umbrella).

**Contract**: standard shadcn exports (`AlertDialog`, `…Trigger`, `…Content`, `…Title`, `…Description`,
`…Action`, `…Cancel`, `…Footer`, `…Header`).

#### 2. ClassRoster component

**File**: `src/components/classes/ClassRoster.tsx` (+ `ClassRoster.test.tsx`)

**Intent**: Load `GET /api/classes/{id}/members`, render a "Uczniowie" list (email + join date), per row a
destructive-outline "Usuń z klasy" button opening an AlertDialog ("Usunąć ucznia z klasy?", description naming
the email and that results stay visible to the teacher). Confirm → DELETE; pending state disables the action;
success/404 removes the row and announces a status; other failures show `role="alert"` with the API message.
Uses `cn()` and semantic tokens (`text-destructive`, `text-muted-foreground`, `bg-card`).

**Contract**: props `{ classId: string; className: string }`; request
`DELETE /api/classes/${encodeURIComponent(classId)}/members/${encodeURIComponent(studentId)}`.

#### 3. ClassWorkspace integration

**File**: `src/components/classes/ClassWorkspace.tsx` (+ existing test kept green)

**Intent**: Render `<ClassRoster>` inside each class card, below the invite form.

**Contract**: no change to existing assertions in `ClassWorkspace.test.tsx`. Its fetch stubs return the same
body for every call, so (plan-review F1) `ClassRoster` must treat any non-schema or failed response as a roster
error without throwing, and the existing tests switch to a URL-routing fetch mock that answers `/members` with
`{ members: [] }`.

### Success Criteria:

#### Automated Verification:

- Component tests pass: `npm.cmd test`
- Lint, types, build: `npm.cmd run lint`, `npx.cmd astro check`, `npm.cmd run build`

#### Manual Verification:

- On `/classes` as teacher: dialog opens, Cancel keeps the row, Confirm removes it without reload

---

## Phase 4: End-to-end verification and docs

### Overview

Asserts the click path end to end: teacher removes a student → that student no longer sees the class and is
denied on its homework page. Research found no revalidation gaps, so no access fixes are expected here; if the
E2E or manual check finds one, fix it in this phase with a test.

### Changes Required:

#### 1. E2E spec (via /10x-e2e)

**File**: `tests/e2e/remove-student-from-class.spec.ts`

**Intent**: Teacher removes a seeded student via the roster dialog; student session sees no class on
`/classes/joined` and the unavailable state on `/homework/{assignmentId}`. Unique ids, cleanup, role locators,
no `waitForTimeout`; proven red with a deliberate break, then restored.

**Contract**: follows `context/foundation/test-stack.md` and `tests/e2e/helpers/local-accounts.ts`. Fixtures
(plan-review F2): class, membership and a homework assignment/recipient for the student are seeded with the
localhost-guarded service-role client (no AI provider), and deleted in cleanup.

#### 2. Docs

**File**: `context/foundation/roadmap.md`, `context/foundation/test-plan.md` (§6 only if a new pattern), `README.md`
(only if it lists features)

**Intent**: Record the slice as done and the re-join limitation.

### Success Criteria:

#### Automated Verification:

- Full gate green: `npm.cmd test`, `npm.cmd run lint`, `npx.cmd astro check`, `npm.cmd run build`, `npm.cmd run db:test`
- `npx.cmd playwright test` passes twice in a row
- `npm.cmd run smoke` passes against `npm.cmd run preview`

#### Manual Verification:

- Click path by hand: teacher removes a student on `/classes`; that student signed in no longer sees the class and gets the unavailable page for its homework

---

## Testing Strategy

### Unit Tests:

- Service: code translation (42501/P0002/08xxx/TypeError/other), ownership pre-check true/false/error.
- Handler: 400 (each id), 401, 403 student, 403 non-owner (RPC not called), 403 on RPC 42501, 404, 200,
  500 logged + typed body unchanged, 503 when client missing.
- Component: dialog appears; confirm sends DELETE to the right URL and removes row; error keeps row + message;
  404 removes row with status; cancel sends nothing.

### Integration Tests:

- pgTAP suite in Phase 1 (authority, history retention, student denial, re-join).

### Manual Testing Steps:

1. `npx.cmd supabase start`, `npm.cmd run dev`, sign in as a teacher with a class and a joined student.
2. On `/classes`, click "Usuń z klasy" for the student, confirm; the row disappears.
3. Sign in as that student: `/classes/joined` no longer lists the class; `/homework` no longer lists its homework;
   opening an old `/homework/{id}` URL shows the unavailable message.
4. As teacher, open the class homework review: the submission is still visible, marked as no longer a member.

## Performance Considerations

One RPC plus one indexed `classes` lookup per removal. The roster adds one GET per class card on `/classes`
(teachers have few classes in the MVP).

## Migration Notes

Additive migration (new function only); rollback = `drop function public.remove_class_member(uuid, uuid)`.

## References

- Research: `context/changes/remove-student-from-class/research.md`
- Similar handler: `src/pages/api/homework/[assignmentId]/students/[studentId]/feedback.ts`
- Similar RPC: `accept_class_by_code` in `supabase/migrations/20261005120000_add_class_memberships_and_teacher_display_names.sql:78-141`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Removal RPC and database proofs

#### Automated

- [x] 1.1 Migration applies on a fresh local DB — 9df3689
- [x] 1.2 pgTAP suite passes including the new file — 9df3689

#### Manual

- [x] 1.3 Migration reviewed: no delete grant to authenticated, RLS still enabled — 9df3689

### Phase 2: Service and DELETE API route

#### Automated

- [x] 2.1 Handler and service tests pass — 132b104
- [x] 2.2 Lint, types, build pass — 132b104

#### Manual

- [x] 2.3 Unauthenticated DELETE returns 401 JSON — 132b104

### Phase 3: Roster UI with confirmation

#### Automated

- [x] 3.1 Component tests pass — cb06f5f
- [x] 3.2 Lint, types, build pass — cb06f5f

#### Manual

- [x] 3.3 Dialog opens, Cancel keeps the row, Confirm removes it without reload — f7d244a

### Phase 4: End-to-end verification and docs

#### Automated

- [x] 4.1 Full gate green (test, lint, astro check, build, db:test) — f7d244a
- [x] 4.2 Playwright passes twice in a row — f7d244a
- [x] 4.3 Smoke passes against preview — f7d244a

#### Manual

- [x] 4.4 Click path by hand: teacher removes student, student is denied — f7d244a
