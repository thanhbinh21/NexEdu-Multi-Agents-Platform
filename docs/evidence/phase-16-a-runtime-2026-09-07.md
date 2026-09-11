# Phase 16-A runtime evidence — 2026-09-07

## Target

- Environment: `NODE_ENV=development`.
- Database: Auth Service Neon development target (host and credentials are intentionally omitted).
- Boundary: Auth Service direct development port for smoke verification; no production/shared data.
- Migration: `20260907010000_canonical_account_roles` applied through Prisma migrate deploy; subsequent migrate status reported schema up to date.

## Scenarios

1. `POST /register` with `accountType=CREATOR` returned success and user role `CREATOR`.
2. `POST /creator/application` with the new Creator bearer session returned application status `pending`.
3. Internal `GET /internal/creators/:id/eligibility` with the configured internal secret returned `eligible=false`, `applicationStatus=pending`.
4. An existing development Admin fixture approved a Creator application through `/admin/creator/applications/:id/approve`; the following eligibility read returned `eligible=true`, `applicationStatus=approved`, and `role=CREATOR`.

Tokens, secrets and personal fixture values are not recorded. The development fixture accounts/application may remain as current dev data; no direct SQL edits or destructive reset was used.

## Limitation

Course publish rejection/success and the complete Web → Kong browser journey still require the running Kong/Course stack. This record proves Auth account intent and first-time application eligibility; it does not claim Phase 16 full acceptance.

## Additional runtime evidence — Web/Kong Creator boundary

- Playwright MCP opened `/register/creator`, registered a development-only Creator account, and reached `/studio` without role switching.
- Creator application was submitted from `/creator/apply`; Studio showed draft access while publishing eligibility was pending.
- Admin approved the application through the existing Admin API flow; refresh redirected the same Creator account to Studio and exposed creator workspace actions.
- A pending Creator draft reached `POST /course/api/courses/:id/publish` through Kong and was denied with HTTP 403.
- An approved Creator draft reached the same publish command and returned normal course validation (HTTP 400 for the intentionally incomplete draft), proving the request passed eligibility and was not blocked by the Creator gate.
- The publish command now enforces the same Creator eligibility check as the generic course update path. This is a development runtime boundary check; it is not a claim that a complete course was published.

## Product boundary verification — Creator publishing and Admin operations

- The approved Creator Studio surface uses Creator terminology and exposes content, review, profile and revenue actions without a role-switch control.
- A Learner session redirected from `/instructor` to `/dashboard`; the public discovery surface presents Creator profiles and a separate Creator registration entry point.
- The Admin surface presents Creator applications as the first-time approval queue. Course operations no longer expose publish/reopen actions; they only expose archive/hide actions.
- Course Service admin status mutation now rejects `PUBLISHED` and `DRAFT` with HTTP 403. Only `ARCHIVED` is accepted for operational hiding; Creator publish remains on the canonical owner workflow.

## Remaining limitations

Full successful publish, owner isolation across two creators, payment/earnings, and complete accessibility acceptance remain open for Phase 16 final acceptance. Legacy route/file names remain compatibility aliases only; visible Creator surfaces are covered by the browser checks above.
