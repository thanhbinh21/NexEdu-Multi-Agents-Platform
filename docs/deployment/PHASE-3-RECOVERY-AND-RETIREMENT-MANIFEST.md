# Phase 3 Independent Recovery Archive & Retirement Manifest

**Status:** Development verification tracked separately · external backup and dependent irreversible retirements `DEFERRED BY PO` (2026-11-28)
**Date:** 2026-11-27 / 2026-11-28 ICT  
**Security Boundary:** Secret-free specification. Never commit `.env*` credentials, database connection strings, logical database dumps, or `secrets/` artifacts into Git.

**Latest PO direction — 2026-11-28:** Keep the verified recovery artifacts at `secrets/phase3-recovery/` and the other recovery sets listed below. Do not establish or upload to an external vault in this task. Defer irreversible retirements that depend on external backup; this does not block Development fixes, tests or safe repository cleanup. The earlier Final Cleanup permission is conditional and is not an execution receipt. No database, Neon project, external Media key or historical migration archive has been retired by this continuation.

---

## 1. Active Official Development Topology (KEEP)

All six owning services remain isolated per [NEXEDU-SYSTEM-ARCHITECTURE.md](../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md) and [SERVICE-OWNERSHIP.md](../architecture/SERVICE-OWNERSHIP.md):

| Owner Service | Active Serving Database | Engine / Hosting | Baseline + Active Migrations | Disposition |
| --- | --- | --- | --- | --- |
| `@lms/auth-service` | `nexedu_auth` | Neon project `square-violet-23854542` (`ep-odd-dew-a1dd5hjf`) | `0_baseline` (1) | **KEEP SERVING** |
| `@lms/catalog-service` | `nexedu_catalog` | Docker PG 16.15 (`127.0.0.1:5433`, volume `olms-microservices_postgres-course-data`) | `0_baseline` (1) | **KEEP SERVING** |
| `@lms/learning-service` | `nexedu_learning` | Neon project `purple-silence-92746698` (`ep-delicate-recipe-aofisngl`) | `0_baseline` + `20261127233000_drop_legacy_career_ai_usage` (2) | **KEEP SERVING** |
| `@lms/payment-service` | `nexedu_payment` | Neon project `twilight-silence-40516889` (`ep-wandering-voice-a1z3qqaq`) | `0_baseline` (1) | **KEEP SERVING** |
| `@lms/platform-service` | `nexedu_platform` | Neon project `spring-night-94402267` (`ep-winter-frost-a1bhgaxo`, PG 17.12) | `0_baseline` (1) | **KEEP SERVING** |
| `@lms/ai-service` | `nexedu_ai` | Existing Neon AI project (`ep-red-resonance-a1s78pyx`) | `0_baseline` (1) | **KEEP SERVING** |

Current canonical schema/ACL release bundle:
- Directory: `artifacts/release/nexedu-schema-v1-57d7db5e642bd12df9693fd6682123213d0dabc374260152406de2ad551d9835`
- `manifest_sha256`: `57d7db5e642bd12df9693fd6682123213d0dabc374260152406de2ad551d9835`
- Verification command: `node scripts/operations/package-schema-release.mjs --verify --allow-forward=learning-service/20261127233000_drop_legacy_career_ai_usage` (or `pnpm schema:release:verify`)
- Includes all six `0_baseline` migrations, `learning-service/20261127233000_drop_legacy_career_ai_usage`, all six `schema.prisma` + `migration_lock.toml` files, and `runtime-role-grants.sql` (`sha256: 2c8570078fb3718ff835c7f1363b41982fadccf0a19873e5c3c4587a722e7bab`).
- Note: `archive/prisma-migrations-phase1-lineage/MANIFEST.json`'s `phase2Baselines.learning` field reflects the frozen Phase 2 cutover snapshot prior to the Phase 3 forward migration `20261127233000_drop_legacy_career_ai_usage`.

---

## 2. Independent External Storage Plan — Historical Phase 1/2 Migration Lineage

The working repository still holds `archive/prisma-migrations-phase1-lineage/` containing **193 historical Phase 1/2 SQL migrations** (`auth: 33`, `catalog: 56`, `learning: 55`, `payment: 21`, `ai: 12`, `media: 6`, `notification: 10`), `migration_lock.toml` files, and `MANIFEST.json`.

### Verified Archive Package & Provenance

| Artifact | Purpose | Exact Verification |
| --- | --- | --- |
| Working archive tree | `archive/prisma-migrations-phase1-lineage/` (`193` SQL migrations + `MANIFEST.json`) | Verified 193/193 hashes in `MANIFEST.json` (`202` total files extracted & matched) |
| Verified offline ZIP bundle | `secrets/phase3-recovery/prisma-migrations-phase1-lineage.zip` | SHA-256: `f3df4df3cc29edb65e302a671d8cd540ee1e172526369fda29d9f88e9a11cf51` |
| SHA-256 sidecar | `secrets/phase3-recovery/prisma-migrations-phase1-lineage.zip.sha256` | Verified by `Get-FileHash -Algorithm SHA256` |
| Pre-hygiene & Phase 3 recovery bundles | `secrets/phase3-recovery/` (dumps, restore proofs, hygiene backups/proofs) | Offline recovery bundle; never commit to Git |

### External Archive Topology & Retention Policy (Out-of-Repo)

1. **Primary Vault (Encrypted Offline / Private Object Bucket):** Store `prisma-migrations-phase1-lineage.zip`, `prisma-migrations-phase1-lineage.zip.sha256`, `source-backup-manifest.json`, and `secrets/phase3-recovery/*.dump` in an immutable, access-controlled archive vault outside the Git working tree (e.g., encrypted private S3/B2/institutional storage with versioning and MFA-delete or encrypted offline team vault), with a secondary air-gapped checksummed copy held by the release owner.
2. **Retention Gate Before Removing Working Tree `archive/`:**
   - Upload `prisma-migrations-phase1-lineage.zip` + `.sha256` + `pre-hygiene-20261127/` backups to the independent external archive location.
   - Download/re-verify SHA-256 `f3df4df3cc29edb65e302a671d8cd540ee1e172526369fda29d9f88e9a11cf51` on an independent host after upload.
   - Retain all historical dumps (`source-backup-manifest.json`, `pre-hygiene-20261127/`) through the agreed Phase 3 rollback window, then delete `archive/prisma-migrations-phase1-lineage/` and recovery dumps only after explicit PO sign-off.

### Recovery Runbook (Restore / Audit)

1. Verify archive integrity before extraction:
   ```powershell
   Get-FileHash prisma-migrations-phase1-lineage.zip -Algorithm SHA256
   # Expected: F3DF4DF3CC29EDB65E302A671D8CD540EE1E172526369FDA29D9F88E9A11CF51
   ```
2. Extract to an isolated non-repo directory (`Expand-Archive` / `unzip`) and compare extracted SQL SHA-256 values against `MANIFEST.json`.
3. For schema/data disaster recovery on isolated targets (never against live Development without dedicated change control): restore the desired logical `.dump` from `secrets/phase3-recovery/` using `pg_restore` into an isolated PostgreSQL 16/17/18 instance, then apply the exact role/ACL template separately.
4. For Phase 3 Data Hygiene rollback (if needed before retention expiration): replay specific removed rows from `secrets/phase3-recovery/pre-hygiene-20261127/{auth,catalog,platform}-before-hygiene.json` or `secrets/phase3-recovery/learning-career-ai-usage-before-drop.json` (`sha256: b68cec9f34f7dbeb4a3deeed1042b5abdb2a8cd9c2bea38bccb8f52b34a5bfec`).

---

## 3. Exact Cleanup & Retirement Manifest (`DEFERRED BY PO`)

Nothing in this section has been destructively retired against external storage providers, Neon control planes, or preserved historical backup sets. The latest PO direction defers external backup and dependent retirement. Reopen the exact-target, dependency, retention, recovery and custody checks when that work is scheduled; preserve active resources and the last recovery set.

| Category | Exact Resource Identifier | Location / Owner | Current State | Proposed Retirement Action (Needs PO Approval) | Safety Guard / Notes |
| --- | --- | --- | --- | --- | --- |
| **External Physical Media Objects** | `46` orphaned Cloudinary / development keys listed in `secrets/phase3-recovery/external-media-retirement-manifest.json` (`sha256: 086d56f742dec1de0764050ea7517390dfd46254fd7ebc26ab5a84593cc2bb67`) | External Cloudinary / dev storage (`nexedu-canonical-media-{1..3}`, `0fe5d5d1` historical, `39` legacy `COURSE_CONTENT`, etc.) | **RETAINED PHYSICALLY** (`media_assets` metadata rows deleted after zero active usage verified) | Batch-delete the 46 external keys via Cloudinary Admin API after retention verification | Zero of the 34 active L2 `PUBLIC_CATALOG` media assets are in this list |
| **Legacy Auth Source DB** | `neondb` inside Neon project `square-violet-23854542` | Auth Neon project (co-located with active `nexedu_auth`) | **RETAINED READ-ONLY/ISOLATED** (runtime ACL revoked `42501`) | `DROP DATABASE neondb` via migration-owner only after archive upload & rollback expiry | **NEVER** delete Neon project `square-violet-23854542` — hosts active `nexedu_auth` |
| **Legacy Learning Source DB** | `neondb` inside Neon project `purple-silence-92746698` | Learning Neon project (co-located with active `nexedu_learning`) | **RETAINED ISOLATED** (`42501` runtime revoked) | `DROP DATABASE neondb` after rollback expiry | **NEVER** delete Neon project `purple-silence-92746698` — hosts active `nexedu_learning` |
| **Legacy Payment Source DB** | `neondb` inside Neon project `twilight-silence-40516889` | Payment Neon project (co-located with active `nexedu_payment`) | **RETAINED ISOLATED** (`42501` runtime revoked) | `DROP DATABASE neondb` after rollback expiry | **NEVER** delete Neon project `twilight-silence-40516889` — hosts active `nexedu_payment` |
| **Legacy Notification Source DB** | `neondb` inside Neon project `spring-night-94402267` | Notification/Platform Neon project (co-located with active `nexedu_platform`) | **RETAINED ISOLATED** (`42501` runtime revoked) | `DROP DATABASE neondb` after rollback expiry | **NEVER** delete Neon project `spring-night-94402267` — hosts active `nexedu_platform` |
| **Legacy AI Source DB** | `neondb` on `ep-red-resonance-a1s78pyx` | AI Neon project (co-located with active `nexedu_ai`) | **RETAINED ISOLATED** (runtime privileges explicitly revoked) | `DROP DATABASE neondb` after rollback expiry | **NEVER** delete active AI Neon project — hosts active `nexedu_ai` |
| **Standalone Media Source DB & Project** | `falling-king-59735451` / `ep-crimson-cake-a1f3018y` / `neondb` | Standalone Neon Media project (no active serving DB) | **RETAINED** (`media-source.dump` captured) | Archive verify → `DROP` / delete Neon project `falling-king-59735451` | Confirm `external-media-retirement-manifest.json` reconciliation first |
| **Legacy Catalog Source DB (Local)** | `course_db` on `nexedu-catalog-postgres-1` (`127.0.0.1:5433`) | Local Docker volume `olms-microservices_postgres-course-data` (shared with active `nexedu_catalog`) | **RETAINED** (`course-source.dump` captured) | `DROP DATABASE course_db` (SQL only) | **NEVER** remove volume `olms-microservices_postgres-course-data` |
| **Catalog Legacy Neon Recovery Constants** | `dawn-tooth-70396865` / `ep-nameless-star-a1z0mm2l` and `ep-quiet-smoke-b3mectpw` | Legacy historical Neon constants (unverified external Neon control plane state) | **UNBOUND** in active Development runtime | Inspect Neon control plane directly, capture dump if still active, then retire | Not bound in active `.env` / `development-targets.mjs` |
| **Cold Rehearsal Databases & Roles** | `p3_20261127_2135_{auth,catalog,learning,payment,platform,ai,catalog_restore}` and `12` `p3acl_20261127_*` roles | Local Docker PG 16.15 (`127.0.0.1:5433`) | **RETAINED** from Codex Phase 3 cold proof (`p3_20261127_2358_learning_verify` was already auto-dropped) | `DROP DATABASE` + `DROP ROLE` for `p3_20261127_2135_*` and `p3acl_20261127_*` | Zero effect on active `nexedu_catalog` |
| **Working Repo Migration Archive Dir** | `archive/prisma-migrations-phase1-lineage/` (`193` SQLs + `MANIFEST.json`) | Tracked in Git repo | **RETAINED** pending external archive upload verification | Remove via `git rm -r archive/prisma-migrations-phase1-lineage` after off-repo ZIP upload check passes | Verified ZIP (`f3df4df3...`) matches 193/193 hashes |
| **Local Recovery & Backup Directories** | `secrets/phase1-env-backup/`, `secrets/phase2-recovery-set/`, `secrets/phase3-env-backup/`, `secrets/phase3-recovery/` (including `platform-env-before-resend.bak` & `pre-hygiene-20261127/`) | Ignored local `secrets/` workspace dirs | **RETAINED** offline | Relocate encrypted backup to external vault; purge local `secrets/` recovery copies post-retention | Contains credentials and backups; never commit |
| **Superseded Schema Release Bundles** | `artifacts/release/nexedu-schema-v1-1953631b...` and `artifacts/release/nexedu-schema-v1-367936f1...` | Ignored `artifacts/release/` | **RETAINED** as provenance | Remove superseded packages, keeping `nexedu-schema-v1-57d7db5e...` | Only delete superseded hashes |

## 4. Production Launch Readiness — future deployment checklist

These checks are **NOT EXECUTED / NOT PASS** in the Development continuation. They do not block the separately recorded Development fixes.

- [ ] Bind and guard exact production owner databases, least-privilege runtime/migration roles and release digest. Rehearse the six-owner schema/ACL package and restore on approved fresh managed PostgreSQL 17/18 targets; retain the valid local PG16 proof without relabeling it managed-engine evidence.
- [ ] Configure a verified Resend sending domain and production sender, DNS and delivery readback. Prove redirect/sandbox rejection in production config; synthetic fetch tests do not establish actual delivery.
- [ ] Approve exact LIVE provider scope/allowance and run required AI, email/storage/payment qualification. Preserve configured providers, consent, accounting, UNKNOWN and receipt fencing; no allowance is renewed by Development unit tests.
- [ ] Measure production HTTP/Kong workload, object-provider timeouts, DB-pool/queue/CPU/memory saturation and OTP/inbox/private delivery SLOs at the production load profile. Development component tests use real Neon inbox persistence and synthetic adapter faults; they do not measure provider throughput or end-to-end production capacity.
- [ ] Complete the deployment window, domain/TLS, runtime secret injection, migration/L1-only bootstrap, observability and rollback/recovery handoff on the chosen production target. No production deployment was performed here.
- [ ] Schedule external backup/custody/retention and exact retirement from §3 separately when PO reopens that work. Keep all active resources and at least one verified recovery set.
