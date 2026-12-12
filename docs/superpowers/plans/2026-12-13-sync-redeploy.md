# Sync binhdevk4 to deploy and redeploy

Goal: release the completed Engineering, CV/JD and Payment changes through existing GHCR and VPS Compose deployment.
Architecture: preserve branch history; fast-forward deploy after verifying the complete binhdevk4 tree, including its dirty changes. Reuse immutable image workflow and existing production configuration.
Spec: PO release request in this session.

- [x] Fetch and inventory refs, dirty files, existing deployment and independent review.
- [ ] Fix release manifest omissions proven by schema-release regression; verify package and all builds.
- [ ] Run workspace-aware regression, type checks and independent Payment/AI review; resolve blockers.
- [ ] Commit completed changes on binhdevk4 and fast-forward deploy; push deploy without rewriting history.
- [ ] Wait for image/schema CI, backup current VPS configuration, migrate only compatible approved schema changes, update pinned image digests using existing Compose.
- [ ] Verify service readiness and public read-only smoke, record final SHAs and limits. Roll back images/config if safely required; never restore stale data.

Constraints: no real financial transactions, Owner Apply, UNKNOWN replay, provider/config/security/credential changes, destructive migration, new infrastructure or financial feature unlock. Financial E2E and AI LIVE fallback retain their known limitations.
Review focus: payment idempotency and reconciliation; ownership and bank snapshot validation; AI memory schema/ACL compatibility; shared types and callers; existing Production config and recovery.

Initial evidence: binhdevk4 b72e78d0; deploy 0bfc0c99; deploy is ancestor, 14 commits behind. Dirty tree has completed CV/JD and payout changes. Schema package and existing regression fail because three learner-memory migrations are absent from release allowlist. VPS accessible, 14 existing business/infra containers running.

Verification before sync: pnpm build 14/14 successful; Web selected 78/78; Learning/assessment62/62; AI selected65/65; shared types484/484; schema artifact18/18; architecture/tooling251/251 (rerun after transient Windows process timeout); Payment354 passed/2 skipped with testTimeout30000 after initial lifecycle import timeout; isolated lifecycle passed1/1. Guarded Development DB payout reconciliation1/1 (outbox lease skipped), AI memory3/3. Web/AI/Learning/Payment tsc --noEmit exit0. Package and verify schema manifest2fa37cf596d0f764fe2cbb2bc677b4e3f0b311bf2c81ca4364861633a741162e. No lockfile/Compose/Kong changes relative to deploy.
Independent review completed: no critical/important release blockers in focused Payment, CV/JD, assessment or migrations. Generic rejection recovery added without exposing private adminNote; regression RED to7/7 GREEN, Web rebuild exit0. AI memory guarded DB3/3 PASS. Ready for history-preserving sync and existing pipeline.

Release outcome: source release48cbc0d2e3a84c1bad32df52dd7486c17189630e committed on binhdevk4 and fast-forwarded/pushed deploy (no force/rewrite). Production image workflow49003174050 SUCCESS: schema plus all7 immutable images; Backend architecture49003173928 SUCCESS.

CUTOVER BLOCKED: read-only Production preflight verified database nexedu_ai/runtime nexedu_ai_runtime, PostgreSQL ssl=off and to_regclass('public.ai_learner_memories') IS NULL. New AI image requires pending additive memory migrations. Existing migrate-production.mjs enforces TLS and distinct migrator identity. Production runtime DIRECT_URL_AI aliases runtime identity by design; existing isolated local migrator credentials are present, but TLS remains unavailable. No guard was bypassed, no migration/image/config was applied, and no new infrastructure/credentials were created. PO task excludes infrastructure/config changes outside release; explicit scope-extension question was presented for TLS setup. No reply/approval inferred.

Current-version smoke only: nexedu.click / /login /roadmaps HTTP200; gateway auth/course/learning/payment/media health HTTP200; unauthenticated /ai/health401 (not an AI health PASS). Compose inspection:14 services running; AI/auth/catalog/learning/payment/platform/Web/Kong/Kafka/PostgreSQL healthy;4 workers/dispatcher running without Docker healthcheck. These observations do not validate the new release. No rollback needed because cutover never started. Financial E2E remains incomplete, AI LIVE fallback unchanged; no real-money/Owner Apply/UNKNOWN replay.
