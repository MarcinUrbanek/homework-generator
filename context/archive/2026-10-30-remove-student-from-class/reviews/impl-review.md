<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Teacher removes a student from a class

- **Plan**: context/changes/remove-student-from-class/plan.md
- **Scope**: Phases 1-3 of 4 (Phase 4 = E2E + docs, not yet implemented)
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-10-30
- **Verdict**: APPROVED (2 warnings, fixed below)
- **Findings**: 0 critical, 2 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

Evidence: drift agent — every planned change MATCH, all required tests present, no `ClassWorkspace.test.tsx`
assertion changed (diff only adds the `/members` fetch router). Safety agent — no critical security or
reliability issue; lock order (classes `for key share` → advisory lock → delete) matches the join RPCs; error
bodies and logs carry no emails. Automated gates at cb06f5f: vitest 706/706, lint, astro check, build, db:test
(11 files / 522 + removal suite) all green. Manual row 3.3 pending (verified via Playwright in Phase 4).

Accepted without a finding: naming drift (`ClassMemberRemovalErrorCode`, prop `classTitle` instead of
`className` to avoid clashing with React's styling prop); immediate re-join by code or open invitation
(decision 5, documented limitation, covered by pgTAP); one roster GET per class card (plan "Performance
Considerations"); 403 for unknown class ids (decision P2, non-disclosing).

## Findings

### F1 — Focus is lost when the confirmation dialog closes

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality (accessibility)
- **Location**: src/components/classes/ClassRoster.tsx:168
- **Detail**: The dialog is opened from state, not from an `AlertDialogTrigger`, so on Cancel/Esc Radix has no
  trigger to return focus to and focus drops to `<body>`; after a successful removal the trigger row is gone.
- **Fix**: Keep a ref to the clicked row button and restore focus in `onCloseAutoFocus`; after a removal move
  focus to the roster heading.
- **Decision**: FIXED

### F2 — Non-JSON error replies show the "no connection" message

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality (error handling)
- **Location**: src/components/classes/ClassRoster.tsx:86
- **Detail**: `response.json()` throws on an HTML 502 page, so the user sees "Nie udało się połączyć z
  serwerem" although the server answered.
- **Fix**: Parse the body in its own try; a received response with an unreadable body uses the removal fallback message.
- **Decision**: FIXED

### F3 — pgTAP does not assert `public` lacks execute

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: supabase/tests/database/class_member_removal.sql:102
- **Detail**: Plan lists "anon and public cannot execute"; only `anon` is asserted.
- **Fix**: Add a `public` privilege assertion (plan 31 → 32).
- **Decision**: FIXED

### F4 — Dialog text loses the email during the close animation

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality (UI)
- **Location**: src/components/classes/ClassRoster.tsx:174
- **Detail**: `confirmTarget` is cleared when closing starts, so the closing dialog renders without the email.
- **Fix**: Track `open` separately from the last selected member.
- **Decision**: FIXED

### F5 — Remove button touch target smaller than siblings

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/classes/ClassRoster.tsx:152
- **Detail**: `min-h-9` vs `min-h-11` used by `ClassWorkspace` / `InviteStudentsForm` buttons.
- **Fix**: Use `min-h-11`.
- **Decision**: FIXED

### F6 — Malformed Supabase responses lose their cause

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality (observability)
- **Location**: src/lib/services/class-members.ts:56,72
- **Detail**: `PERSISTENCE_FAILURE` for a shape mismatch is thrown without `cause`, so the logged error has nothing to diagnose.
- **Fix**: Pass the zod error as `cause`.
- **Decision**: FIXED

### F7 — Double-submit guard reads stale state

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality (reliability)
- **Location**: src/components/classes/ClassRoster.tsx:76
- **Detail**: `pendingStudentId` is captured by the closure; safe today only because buttons disable and the dialog closes.
- **Fix**: Guard with a `useRef` flag (pattern used by `HomeworkAssignmentForm` `submitting` ref).
- **Decision**: FIXED
