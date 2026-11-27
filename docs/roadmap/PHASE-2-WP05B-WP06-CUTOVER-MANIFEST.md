# NexEdu — Phase 2 (WP05b & WP06) Protected Data Allowlist, Baseline Manifest & Coordinated Cutover Gate

**Status:** WP04b COMPLETE · WP02 COMPLETE · WP03 COMPLETE · WP05b COMPLETE · **WP06 COMPLETE (COORDINATED CUTOVER EXECUTED · READY FOR PHASE 3 HANDOFF)**  
**Date:** 2026-11-27 20:55 ICT  
**Lineage Archive:** `archive/prisma-migrations-phase1-lineage/MANIFEST.json` (193 historical `migration.sql` files archived verbatim across 7 source owners)

---

## 1. Before / After Schema & Migration Consolidation (WP04b)

| Owner | AS-IS DBs / Migrations / Tables (incl. ledger) | TO-BE Tables (incl. ledger) | TO-BE Columns | TO-BE Indexes | TO-BE Constraints | Clean Baseline SHA-256 (`0_baseline/migration.sql`, Prisma 6.19.3) | Rehearsal Parity (`rehearsal_<owner>`) |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| `auth-service` | 1 DB · 33 files · 22 tbl | 22 | 288 | 90 | 42 | `2f6d30dbecf476026911dabfaeba2057d5badb75bde42e08f1625ea56df7ab8c` (25,059 B) | PASS · no-op deploy + `up to date` |
| `catalog-service` | 1 DB · 56 files · 70 tbl | 33 | 442 | 122 | 70 | `6aace23ca1b84470bb47d4ee2756ff2ded74e4eb1c2394a69cd027c2bc5e3c7c` (39,444 B) | PASS · no-op deploy + `up to date` |
| `learning-service` | 1 DB · 55 files · 66 tbl | 51 | 630 | 196 | 91 | `946e96032b0e8f4b53252edb87ea3e7844723fbf5ac6e43f2566e60b760557d6` (57,195 B) | PASS · no-op deploy + `up to date` |
| `payment-service` | 1 DB · 21 files · 20 tbl | 19 | 260 | 79 | 30 | `4f4d669c8050a686ba73051b180499ac95f7df7b9009cb323aa1954e6500eac9` (21,142 B) | PASS · no-op deploy + `up to date` |
| `platform-service` | 2 DBs (media 6 + notification 10 = 16 files · 2 + 7 = 9 tbl) | 8 | 90 | 33 | 9 | `8e72dc0328b6a9da675e58e4f90e5338c29d887b32ddef3a01ddd813375f9c14` (9,088 B) | PASS · no-op deploy + `up to date` |
| `ai-service` | 1 DB · 12 files · 19 tbl | 16 | 279 | 71 | 31 | `b1ecb01a26fec521f894184003a578fff3bb3c596c50bb1d6431afa95e1b30c4` (23,081 B) | PASS · no-op deploy + `up to date` |
| **Total** | **7 DBs · 193 files · 206 tbl** | **149** | **1,989** | **611** | **273** | **6 clean `0_baseline` files** | **6/6 PASS (rehearsal DBs dropped)** |

### Preserved Custom Native SQL Invariants per Baseline
- **`auth`**: `instructor_requests_request_type_check` CHECK, `users_normalized_email_key` expression unique index (`lower(btrim("email"))`).
- **`catalog`**: `course_review_submissions_active_course_idx` partial unique index, `transcript_jobs_one_active_lesson` partial unique index, rebound `creator_item_resource_proposals` CHECKs (`_source_check`, `_coverage_check`, `_status_check`, `_revision_check`, `_context_check`), `course_metadata_proposals_status_check` CHECK (`GENERATING`, `FAILED`, `PROPOSED`, `APPLIED`, `REJECTED`), `transcript_quota_usage_seconds_check` CHECK (`seconds > 0`). Retired `protect_published_learning_path_version` trigger/function and legacy `knowledge_resource_mappings` constraints excluded.
- **`learning`**: `personal_roadmaps_status_check` (`ACTIVE`, `ARCHIVED`), `personal_roadmaps_revision_check` (`revision > 0`), `skill_support_requests_status_check` CHECK, `career_ai_usage_receipts_status_check` CHECK. Retired GoalPlan/G0/KnowledgePath checks excluded.
- **`payment`**: `payouts_one_open_request_per_creator_key` partial unique index (`WHERE status IN ('PENDING', 'APPROVED')`).
- **`platform`**: Consolidated 7 business tables (`media_assets`, `notifications`, `creator_learning_reminder_preferences`, `creator_learning_reminder_commands`, `creator_learning_reminder_cooldowns`, `notification_broadcasts`, `notification_broadcast_recipients`) + `_prisma_migrations`.
- **`ai`**: `companion_background_revision_nonnegative`, `operator_background_revision_nonnegative`, `ai_job_version_state` (schema_version 1/2/3), `ai_job_delivery_counters`, `ai_replay_revisions`, `ai_quarantine_counters`, `ai_runtime_authority_background_transport_lane`, `ai_workspace_drafts_{mode,revision,request_hash}_check`, idempotent `FROZEN` `ai_runtime_authorities` singleton seed, and guarded `nexedu_ai_runtime` `GRANT`s.

### Retired & Archived Artifacts
- Archived verbatim: `archive/prisma-migrations-phase1-lineage/{auth,catalog,learning,payment,ai,media,notification}/migrations/` (193 `migration.sql` files + `migration_lock.toml`), plus `media/schema.prisma`, `notification/schema.prisma`, and SHA-256 `MANIFEST.json`.
- Removed active legacy directories: `services/media-service/` and `services/notification-service/` removed after archive verification; legacy `.env` recovery copies retained in gitignored `secrets/phase1-env-backup/`.

---

## 2. Data Layer Readiness (WP02 & WP03)

- **Layer 1 (`data/canonical/` + `data/generated/CANONICAL-CORPUS.json`)**: `pnpm data:verify` exit `0` — hash `28a91a89238ccefc7f0753a0b5e1ae82e372f0e8c8a2c388f580a57d01bc4469` (70 Roadmaps, 142 Items, 491 Sources, 232 Resources, 306 item-resource mappings).
- **Layer 2 (`data/demo/creator-catalog.json` + `scripts/seed/demo-catalog.mjs`)**: `pnpm seed:demo -- --dry-run` exit `0` — 7 Creators, 54 Contents, 17 paths, 17 covers, 4 learners.
- **Seed & Demo Tests**: `vitest run tests/seed/ tests/tooling/development-demo.test.ts tests/tooling/development-demo-premium.test.ts tests/tooling/development-identities.test.ts` → **9/9 files, 66/66 tests PASS**.
- **Layer 3 Separation**: Runtime data belongs strictly to the 6 owner DBs; Admin accounts are bootstrapped from `.env` (`AdminSyncService`), never from JSON seeds; automated test fixtures in `data/fixtures/` remain separate from L1/L2.

---

## 3. Protected Data Allowlist (WP05b)

Per Master Plan §5.5, disposable historical Development demo/test/legacy business rows are NOT migrated (reproduced cleanly from L1/L2 after reconstruction). Only the following protected allowlist records are preserved / transferred during single-pass cutover:

| Owner | Protected Cohort (`KEEP` / Transfer Allowlist) | Explicit Exclusions (`DISPOSABLE` / Reproducible) |
| --- | --- | --- |
| `auth` | Env-bootstrapped dual Admin accounts (`AdminSyncService`) + `admin_capability_grants` (56 active/revoked grants) + active non-demo credentials/creator credentials (`creator_credentials`, `creator_credential_decisions`) + non-expired security/revocation state. | Disposable demo/test sessions, expired OTP challenges (`auth_challenges`), demo actors recreated by L2 `dev:seed:accounts`. |
| `catalog` | Real non-demo creator drafts/publications or active media pins (if any outside L1/L2), `roadmap_catalog_state` seeded cleanly by L1 apply. | Legacy GoalPack rows, disposable demo courses/paths recreated identically by L1 + L2 (`seed:demo -- --apply`). |
| `learning` | `career_ai_usage_receipts` (261 rows) and `career_ai_daily_usage` (16 rows) per Appendix A.3 (immutable AI owner evidence/accounting). Any confirmed non-demo user course enrollments/certificates if explicitly allowlisted at cutoff. | GoalPlan/Foundation/G0 legacy tables (dropped), demo/test enrollments, quiz attempts, and assessments reproduced by L2. |
| `payment` | Active/pending external SePay provider transactions, `payouts` (2 pending + 2 paid records + allocations), `orders` linked to external settlement receipts, immutable audit/event logs for those orders. | Synthetic expired unpaid test orders and demo purchase flows recreated cleanly after cutover. |
| `platform` | Approved object-custody `media_assets` (matching active Storage/Cloudinary objects referenced by kept entities), active Creator reminder opt-out preferences (`creator_learning_reminder_preferences`), pending/queued broadcasts & recipients (`notification_broadcasts`, `notification_broadcast_recipients`), and any pending external email notifications (`notifications`) at cutoff. | Expired/purged media tombstones (`revokedAt`/`purgedAt` set), old read notification history, expired reminder cooldowns (`creator_learning_reminder_cooldowns`), and disposable idempotency records (`creator_learning_reminder_commands`). |
| `ai` | **FULL PRESERVATION OF EXISTING AI LEDGER & QUOTA**: `ai_runtime_authorities`, `ai_provider_requests` (719 rows), `ai_provider_usage_attempts`, `learning_companion_*`, `learning_operator_*`, `research_tasks`, `ai_workspace_drafts`. Never reset quota/accounting or overwrite authority state with default `FROZEN`. | None (AI DB transitions via forward schema/data alignment preserving runtime fences and `nexedu_ai_runtime` least-privilege grants). |

---

## 4. WP06 Coordinated Cutover Results (EXECUTED · 2026-11-27 20:55 ICT)

### All Gates & Live Cutover Verified
- [x] **6-Owner Schema Freeze & Consolidation**: Exactly 6 active services (`auth`, `catalog`, `learning`, `payment`, `platform`, `ai`), old `media-service` & `notification-service` directories removed.
- [x] **193-File Historical Archive**: All 193 `migration.sql` files archived with SHA-256 digests in `archive/prisma-migrations-phase1-lineage/MANIFEST.json`.
- [x] **6 Clean Target DBs Provisioned & Deployed (inside existing projects, zero new billing)**:
  - `auth` → `nexedu_auth` (`ep-odd-dew-a1dd5hjf`, PostgreSQL 17.12)
  - `catalog` (`course`) → `nexedu_catalog` (`127.0.0.1:5433`, PostgreSQL 16.15)
  - `learning` → `nexedu_learning` (`ep-delicate-recipe-aofisngl`, PostgreSQL 17.12)
  - `payment` → `nexedu_payment` (`ep-wandering-voice-a1z3qqaq`, PostgreSQL 17.12)
  - `platform` → `nexedu_platform` (reused Notification Neon project `spring-night-94402267` / `ep-winter-frost-a1bhgaxo`, PostgreSQL 17.12, `rolcreatedb: true`)
  - `ai` → `nexedu_ai` (`ep-red-resonance-a1s78pyx`, PostgreSQL 18.7; `nexedu_ai_runtime` granted active runtime tables, `42501` denied on `_prisma_migrations`)
- [x] **WP05b Protected Allowlist Transfer**: Transferred in FK order with R03 `orders` column rename mapping (`vnp_*` → `payment_code`/`provider_*`) and full 15-table AI quota/ledger preservation (`ai_provider_requests: 719`, `ai_runtime_authorities: ACTIVE`).
- [x] **Cutover Bindings & Bugfixes Applied**: All 6 `.env` files, `services/ai-service/.env.migration.local`, `scripts/lib/development-targets.mjs` (`DEVELOPMENT_SERVICE_TARGETS` + `LEGACY_SOURCE_TARGETS`), `scripts/assert-development-env.mjs`, `scripts/development/dev-services.mjs`, `services/platform-service/package.json`, root `package.json` (`docker:prod:up`, `prisma:migrate:deploy:*`, `setup*`, `dev:seed`), and `kong.local.yml` synced; fixed `NotificationModule` DI `exports` (`notification.module.ts`), `MediaModule` (`CompanionAttachmentService` export in `media.module.ts`), and isolated `test/main.test.ts` from Prisma's `.env` auto-loader (`26/26 files, 344/344 tests PASS`).
- [x] **Admin Bootstrap, L1 & L2 Live Readback**:
  - `pnpm dev:seed:accounts` exit `0` + `node scripts/assert-development-env.mjs --connect` exit `0` (6/6 owners).
  - L1 (`roadmap_catalog_state` `PUBLISHED` rev 1, hash `28a91a89238ccefc7f0753a0b5e1ae82e372f0e8c8a2c388f580a57d01bc4469`) + 8 canonical categories verified.
  - L2 `node scripts/seed/demo-catalog.mjs --apply` through live Kong (`localhost:8000`) + 5 core services exit `0` (`users: 27`, `admin_capability_grants: 56`, `creator_credentials: 18`, `courses: 54`, `course_versions: 54`, `creator_learning_paths: 17`, `enrollments: 65`, `creator_path_enrollment_manifests: 20`, `orders: 22`, `payouts: 4`, `media_assets: 80`, `notifications: 10`, `career_ai_usage_receipts: 261`, `ai_provider_requests: 719`, `_prisma_migrations: 1` per DB).
- [x] **Recovery Set Retained**: All 7 original source DBs (`neondb` / `course_db`) remain untouched alongside `secrets/phase2-recovery-set/{source-snapshot.json,transfer-summary.json}` until Phase 3 acceptance & rollback window expiry.

### Optional PO Follow-Up on Neon Console
- When convenient (no code impact), you may rename the Neon project display name `spring-night-94402267` to `nexedu-platform` on Neon Console (`endpointId` `ep-winter-frost-a1bhgaxo` stays unchanged).
