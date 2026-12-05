---
date: 2026-12-05T15:20:46+01:00
researcher: Copilot SDK assistant
git_commit: 3a1c0a1d4c1a60062882b6fbdab6b4d694d65518
branch: master
repository: homework-generator
topic: "Phase 4 critical-flow CI gates"
tags: [research, codebase, CI, Playwright, Supabase]
status: complete
last_updated: 2026-12-05
last_updated_by: Copilot SDK assistant
---

# Research: Phase 4 critical-flow CI gates

**Date**: 2026-12-05T15:20:46+01:00
**Researcher**: Copilot SDK assistant
**Git Commit**: 3a1c0a1d4c1a60062882b6fbdab6b4d694d65518
**Branch**: master
**Repository**: homework-generator

## Research Question

What is required to complete Phase 4 of `context/foundation/test-plan.md` by enforcing the existing risk coverage and a minimal full-flow smoke/E2E signal, while preserving local Supabase data?

## Summary

- At the inspected workflow revision, `.github/workflows/ci.yml` defines two jobs: `ci` runs Vitest, lint, Astro check, and build; `smoke` starts local Supabase and runs the production-preview smoke. Neither job invokes Playwright or `npm run db:test` (`.github/workflows/ci.yml:10-65`).
- The configured Playwright seed depends on `E2E_USERNAME` and `E2E_PASSWORD`, and its setup expects a teacher account. The workflow currently writes only the local Supabase URL and anon key to `.env` and `.dev.vars`; it does not provision that E2E account (`tests/e2e/auth.setup.ts:5-27`, `tests/e2e/seed.spec.ts:10-36`, `.github/workflows/ci.yml:44-48`).
- The observed local DB run found four verification rows where `exercise_verification_approval.sql` expects a zero-row baseline. That test snapshots counts before its fixture transaction; the source of those existing rows is unresolved (`supabase/tests/database/exercise_verification_approval.sql:1-4,273-286`).
- Recommended implementation: use the smoke job's disposable local Supabase, run the DB suite before creating the E2E teacher, provision a unique local teacher with the service-role key, then install Chromium and run the seed and teacher-page role-gate specs. The Playwright config starts its own production-like preview in CI (`playwright.config.ts:34-40`).

## Detailed Findings

### CI jobs and local Supabase lifecycle

- In `.github/workflows/ci.yml`, the `ci` job runs `npm test`, `npm run lint`, `npx astro check`, and `npm run build` (`.github/workflows/ci.yml:10-26`).
- In the same workflow, the `smoke` job starts local Supabase, writes the API URL and anon key to `.env` and `.dev.vars`, builds, runs the server-backed smoke, and stops Supabase with `--no-backup` (`.github/workflows/ci.yml:28-65`).
- The workflow does not invoke `npm run db:test` or a Playwright command in either inspected job (`.github/workflows/ci.yml:10-65`). The package script for the database suite is `supabase test db --local supabase/tests/database` (`package.json:5-18`).
- A fresh Supabase instance in CI is the safe boundary for the DB gate: this adds a CI-only run against disposable state and does not require resetting the developer's local instance.

### Playwright authentication and CI prerequisites

- The Playwright config targets localhost port 4321, runs a `setup` project before Chromium tests, and configures a build-plus-preview `webServer`. When `CI` is set, the config does not reuse an existing server (`playwright.config.ts:11-12,17-19,24-40`).
- The auth setup and the seed test both require `E2E_USERNAME` and `E2E_PASSWORD`; the setup verifies the signed-in teacher panel and saves browser state (`tests/e2e/auth.setup.ts:5-27`, `tests/e2e/seed.spec.ts:10-36`).
- The CI workflow's current `.env`/`.dev.vars` setup does not supply those E2E variables or create the teacher account (`.github/workflows/ci.yml:44-48`). The configured seed path is `./seed.sql`, but no `supabase/seed.sql` file was found in the inspected workspace (`supabase/config.toml:60-65`).
- The existing E2E helper creates a teacher through Supabase Admin and checks the teacher role, while refusing non-local Supabase URLs (`tests/e2e/helpers/local-accounts.ts:5-17,44-57`). A CI fixture step can follow that local-only boundary and supply unique credentials through the workflow environment.
- The seed spec exercises the anonymous protected-page redirect and return to the same path and query; the teacher-page role-gate spec creates and cleans up its own student account (`tests/e2e/seed.spec.ts:10-39`, `tests/e2e/role-gate-teacher-pages.spec.ts:6-25`).
- `@playwright/test` is already a dev dependency, while `package.json` has no Playwright script (`package.json:5-18,39-55`). Chromium installation is therefore the missing runner setup rather than a missing npm dependency.

### Full database-suite baseline

- The test snapshots `public.exercises` and `public.exercise_verifications` before the first fixture transaction, then asserts both counts are zero (`supabase/tests/database/exercise_verification_approval.sql:1-4,13,273-286`).
- The prior local `npm run db:test` execution observed four verification rows at that baseline. The test does not reset or clear those rows before taking the snapshot; the exact origin of the rows was not established.
- `supabase/config.toml` enables seeding on database reset and names `./seed.sql`; the configured seed file was not present in the inspected workspace (`supabase/config.toml:60-65`). This does not establish that the seed caused the four rows.
- The test later runs fixtures within transactions and has explicit cleanup for its fixed test accounts and owned rows, but those steps occur after the initial zero-row assertions (`supabase/tests/database/exercise_verification_approval.sql:13,273-286` and final cleanup block). Running the suite against a fresh CI Supabase instance avoids deleting or overwriting local user data.

## Code References

- `.github/workflows/ci.yml:10-65` - Current unit/build and local-Supabase smoke jobs; no Playwright or database-suite command.
- `package.json:5-18` - Existing npm scripts, including `db:test`; no E2E script.
- `playwright.config.ts:11-40` - CI worker settings, setup dependency, and managed build/preview server.
- `tests/e2e/auth.setup.ts:5-27` - Required E2E credentials and teacher sign-in setup.
- `tests/e2e/seed.spec.ts:10-39` - Minimal auth-gate round-trip E2E flow.
- `tests/e2e/role-gate-teacher-pages.spec.ts:6-25` - Teacher-page access denial coverage for a student.
- `tests/e2e/helpers/local-accounts.ts:5-17,44-57` - Local Supabase guard and teacher fixture creation.
- `supabase/tests/database/exercise_verification_approval.sql:1-4,273-286` - Clean-baseline snapshot and zero-row assertions.
- `supabase/config.toml:60-65` - Local database seed configuration.
- `context/foundation/test-stack.md:1-16` - Existing E2E setup and local teacher-account convention.
- `context/foundation/test-plan.md:74,111-113,144-156` - Phase 4 status, existing quality-gate expectations, and current cookbook placeholder.

## Architecture Insights

- The existing smoke job already owns the disposable Supabase lifecycle. Running `npm run db:test` before E2E account provisioning keeps the zero-row baseline assertion meaningful and avoids a second Supabase startup.
- The Playwright config owns its preview server in CI, so the E2E command can run after the separate smoke step's manually started preview exits.
- CI E2E needs three explicit inputs beyond Chromium: local Supabase URL, service-role key for account fixtures, and generated `E2E_USERNAME` / `E2E_PASSWORD` values for the auth setup.
- The `seed` and `role-gate-teacher-pages` specs align with the Phase 4 minimal full-flow signal and the existing §5 gate description; unrelated specs need not be added to satisfy this CI gate.

## Historical Context (from prior changes)

- A targeted search of `context/changes/` and `context/archive/` for Playwright CI wiring and the seed spec found no prior CI-integration artifact beyond the current change. The existing local E2E setup is documented in `context/foundation/test-stack.md:1-16`.

## Related Research

- No related research artifact was found in the targeted change/archive search.

## Open Questions

- The source of the four verification rows in the developer's local Supabase remains unknown. This does not block implementing a fresh-database CI gate, but local `npm run db:test` cannot be described as green until that environment is separately reconciled.
- The actual GitHub Actions result for the new DB and Playwright steps remains to be observed after the workflow change.
