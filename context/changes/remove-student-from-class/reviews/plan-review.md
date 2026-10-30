<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Teacher removes a student from a class

- **Plan**: context/changes/remove-student-from-class/plan.md
- **Mode**: Deep (claims verified directly by the primary agent; owner unavailable)
- **Date**: 2026-10-30
- **Verdict**: SOUND
- **Findings**: 0 critical, 2 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Grounding: 6/6 paths ✓ (`ClassWorkspace.tsx`, `ClassWorkspace.test.tsx`, `members.ts`, `feedback.ts`,
`log-error.ts`, `class_memberships.sql`), 4/4 symbols ✓ (`authorizeTeacher`, `logError`,
`list_class_homework_roster`, policy "Teachers can read their own classes" uses `is_teacher() and teacher_id =
auth.uid()` at `20261001130000_…sql:12-19`), brief↔plan ✓. `/api/*` is not in `PROTECTED_ROUTES`
(`src/middleware.ts:4`), so the handler owns auth — consistent with the plan.

## Findings

### F1 — Existing ClassWorkspace tests share one fetch mock for every call

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 — ClassWorkspace integration
- **Detail**: `ClassWorkspace.test.tsx` stubs `fetch` with a single `mockResolvedValue` (test 1) or a two-step
  `mockResolvedValueOnce` chain (test 2). A roster fetch per card would receive the class-list body or
  `undefined`, so the roster must tolerate malformed/absent responses without throwing, and the tests should
  route by URL so their behaviour stays meaningful. Existing assertions must not change.
- **Fix**: Plan states ClassRoster treats any non-schema response as a roster error (no throw), and the existing
  tests get a URL-routing fetch mock answering `/members` with an empty roster; assertions untouched.
- **Decision**: FIXED

### F2 — E2E homework fixture source unspecified

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 — E2E spec
- **Detail**: The spec must open "its homework page", which needs an assignment for the removed student. The plan
  did not say how that is seeded; creating it through the UI would need the AI provider.
- **Fix**: Seed class, membership and assignment with the local service-role client (same guard as
  `tests/e2e/helpers/local-accounts.ts`: localhost only), and clean everything up after the test.
- **Decision**: FIXED

### F3 — "Click path by hand" cannot be performed by the solo agent

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 — Manual Verification
- **Detail**: The agent runs alone; manual rows are approximated by the Playwright spec and reported as
  owner-to-confirm in the final report.
- **Fix**: Keep the row; report it as owner-to-confirm.
- **Decision**: ACCEPTED
