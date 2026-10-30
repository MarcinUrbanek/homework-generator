# Teacher removes a student from a class — Plan Brief

> Full plan: `context/changes/remove-student-from-class/plan.md`
> Research: `context/changes/remove-student-from-class/research.md`

## What & Why

The app has Create/Read/Update for classes but no Delete; certification requires a real, user-visible delete.
A teacher who owns a class can remove one enrolled student from its roster.

## Starting Point

Memberships are written only by SECURITY DEFINER join RPCs; students' homework/class reads already re-check
current membership (no gap). Teachers see students only in the assignment checkbox list; `/classes` cards show
no roster.

## Desired End State

Each class card on `/classes` shows its students with a "Usuń z klasy" button and a confirmation dialog. After
confirming, the row disappears; the student no longer sees the class or its homework, and old homework URLs show
"unavailable". The teacher still sees that student's submitted results.

## Key Decisions Made

| Decision | Choice | Why | Source |
| -------- | ------ | --- | ------ |
| Who may remove | Owning teacher only; 401/403 generic otherwise | Same as other teacher-only handlers | Owner (change.md #1) |
| What is deleted | Only the `class_memberships` row | Teacher history must survive | Owner #2 / Research |
| Student access fixes | None needed — all four paths re-check membership | Verified in latest migrations | Research |
| Non-member | 404 non-disclosing (`P0002`) | Double click must not 500 | Owner #6 |
| Re-join | Allowed (code or new invitation) | Known limitation | Owner #5 |
| DB pattern | `remove_class_member` SECURITY DEFINER, execute to authenticated only | Project convention | Owner #7 |
| Route | `DELETE /api/classes/[classId]/members/[studentId]` | REST path params | Owner #8 / Plan |
| Non-owner 403 w/o RPC | RLS `classes` ownership pre-check in service | Required test; RPC still authoritative | Plan |
| Success body | `200 { removed: { classId, studentId } }` | Typed JSON contract | Plan |
| UI placement | `ClassRoster` in each `ClassWorkspace` card | Keeps destructive action out of assignment form | Plan |
| UI on 404 | Remove row + neutral status | Desired state already holds | Plan |

## Scope

**In scope:** migration + RPC + pgTAP; service + DELETE route + handler tests; AlertDialog + roster UI +
component tests; E2E spec; roadmap/test-plan/README notes.

**Out of scope:** deleting users/history, blocking re-join, student "leave", bulk/undo, notifications.

## Architecture / Approach

`ClassRoster` → `DELETE /api/classes/{c}/members/{s}` → handler (zod ids, `authorizeTeacher`, ownership
pre-check) → `remove_class_member` RPC (auth + ownership + advisory lock + delete, `P0002` if no row) →
existing student RPCs deny on missing membership.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. RPC + pgTAP | Authoritative delete, history retention + denial proofs | Certified-exercise fixtures are verbose |
| 2. Service + API | Typed DELETE contract with logging | Status mapping drift vs decision 1 |
| 3. Roster UI | Button + AlertDialog, optimistic-free row removal | ClassWorkspace test fetch mock changes |
| 4. E2E + docs | Browser proof of the click path; docs | Local Supabase/Docker availability |

**Prerequisites:** Docker + local Supabase; Node 24.
**Estimated effort:** ~1 session across 4 phases.

## Open Risks & Assumptions

- Re-join after removal is possible by class code — accepted limitation.
- Unknown class id returns 403 (same as non-owner) — non-disclosing by design.

## Success Criteria (Summary)

- Teacher removes a student from `/classes` in two clicks, no reload.
- Removed student cannot see or open the class's homework; teacher still sees their results.
- All gates (vitest, lint, astro check, build, pgTAP, Playwright ×2, smoke) green.
