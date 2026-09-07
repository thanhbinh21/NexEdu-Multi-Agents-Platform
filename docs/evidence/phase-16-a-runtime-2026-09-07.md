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
