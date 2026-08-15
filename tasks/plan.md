# Task Plan — NexEdu Live-Code Readiness and Improvement

> Source of Truth: [plan/03-live-code-readiness-and-improvement-plan.md](plan/03-live-code-readiness-and-improvement-plan.md)  
> Managed via `/plan` and `/build` with `/incremental-implementation` and `/test-driven-development`.

## Goal

Restore working tree baseline to a buildable, testable state adhering to architecture rules before starting thesis implementation.

## Vertical Slices

### Wave 0 — Restore a trustworthy build baseline

#### Slice 1: IMP-001 — Fix Course Compile Blocker
- **Outcome:** Fix Kafka consumer Prisma JSON serialization type error in course-service without unsafe casts. Pass unit serialization tests and allow `course-service` to build cleanly.
- **Files touched:**
  - `services/course-service/src/lib/kafka-consumer.ts`
  - `services/course-service/src/lib/kafka-consumer.test.ts`
- **Tests:** Serialization and DLQ payload formatting unit tests.

#### Slice 2: IMP-002 — Restore smoke-test discovery and CI contract
- **Outcome:** Restore `vitest.smoke.config.ts`, ensure `pnpm test:smoke -- --list` discovers integration suites cleanly.
- **Files touched:**
  - `vitest.smoke.config.ts`
  - `.github/workflows/ci.yml`
  - `package.json`

#### Slice 3: IMP-003 — Synchronize dependency metadata
- **Outcome:** Ensure `pnpm-lock.yaml` has `zod` for `@lms/learning-service` and `--frozen-lockfile` succeeds.
- **Files touched:**
  - `pnpm-lock.yaml`

#### Slice 4: IMP-004 — Split and categorize dirty working tree
- **Outcome:** Categorize changed files into allowlists (cleanup, architecture, thesis-doc, user-owned deletion).

---

### Wave 1 — Restore repository truth and enforceable checks
- **IMP-010:** Complete machine-readable inventory generator.
- **IMP-011:** Reconcile current-state documentation and stale references.
- **IMP-012:** Add architecture fitness checks (`tests/architecture/*`).
- **IMP-013:** Convert lint warnings into managed budget.

### Wave 2 — Complete AI-to-Learning cutover safely
- **IMP-020:** Harden assessment compatibility contracts and Zod DTOs.
- **IMP-021:** Add Learning assessment additive migration.
- **IMP-022:** Audited one-off data copy & parity tool.
- **IMP-023:** Shadow, cut over, and observe telemetry.
- **IMP-024:** Retire AI deployable and database ownership safely.

### Wave 3 — Course & DLQ Simplification
- **IMP-030:** Enforce single DLQ ownership model.
- **IMP-031:** Complete Course cache-aside cleanup.
- **IMP-032:** Course performance baseline and verification.

### Wave 4 — Reliability, Reconciliation & Failure Drills
- **IMP-040:** Freeze minimal event catalog.
- **IMP-041:** Implement Payment-Learning reconciliation.
- **IMP-042:** Architecture failure drills.

---

## Definition of Done

- [ ] All slices implemented incrementally with failing tests first
- [ ] `pnpm build` succeeds across all workspaces
- [ ] `pnpm test` succeeds across all workspaces
- [ ] `pnpm lint` passes
- [ ] Code reviewed according to skill guidelines
