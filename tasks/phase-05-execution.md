# Phase 5 Execution Plan — Research Readiness & Foundation Closure

> User-authorized execution record for the proposed Phase 5 plan.
> Scope is limited to safe, additive, testable repository changes. No real secrets,
> production/shared databases, migrations, AI/LLM runtime, MCP, or write tools.

## Ordered slices

1. **P5-00 / P5-01 — Decisions and reproducibility**
   - Record user authorization and preserve the Phase 5 non-goals.
   - Add a machine-readable repository/toolchain gate using example configuration only.
   - Align CI with the supported Node/pnpm baseline without changing dependency versions.

2. **P5-04 — Transcript entitlement residual**
   - Resolve a requested lessonVersionId to its owning courseVersionId through the Course service's immutable snapshot.
   - Authorize learner access against the pinned enrollment signal.
   - Keep privileged instructor/admin behavior and the existing response contract.

3. **P5-05 — Research contracts v2**
   - Separate private fixture/injection truth, public bounded observations, and scorer-only oracle.
   - Freeze canonical checksums, deterministic clock/seed metadata, evidence availability, and treatment output.
   - Add leakage and schema validation tests.

4. **P5-09 — D0 and independent scorer**
   - Implement deterministic public-observation baseline with explicit abstention.
   - Score invariant, root-cause, evidence, remediation, prohibited-action, and abstention dimensions.
   - Ensure D0 receives only public observations and the scorer receives oracle separately.

5. **Deferred gates**
   - P5-02/P5-03: migration and legacy backfill require disposable DB approval/runner; no migration is run here.
   - P5-06/P5-07/P5-10: full owner-to-Kafka/browser proof requires disposable runtime and will remain pending or blocked until available.
   - P5-08: deterministic private/public/oracle case pool and safe Course-stage guard are implemented; runtime injection, cleanup, and owner-state assertions remain blocked until an approved runtime is available.
   - P5-11: closeout documentation follows fresh verification of the above gates.

## Verification policy

Each slice is verified with the narrowest relevant Vitest/build command first, then broader
commands when practical. Existing user changes remain untouched.

## Verification snapshot — 2026-08-25

- `PASS`: `node --version` returned `v20.20.2` using the existing Node 20 installation; no new toolchain or dependency install was needed.
- `PASS`: `pnpm prisma:generate:all` completed sequentially for all seven Prisma service packages.
- `PASS`: `pnpm test:architecture` — 5/5 tests.
- `PASS`: fresh `pnpm exec turbo run test --concurrency=1 --force` — 16/16 tasks; ops-evidence 34 files/97 tests and course 10 files/23 tests included Phase 5 changes.
- `PASS`: fresh `pnpm exec turbo run build --concurrency=1 --force` — 15/15 tasks; Next production build completed.
- `PASS`: fresh `pnpm exec turbo run lint --concurrency=1 --force` — 0 errors, 228 existing warnings.
- `PASS`: repository normal scripts `pnpm test`, `pnpm build`, `pnpm lint` completed under Node `v20.20.2`; test 16/16 tasks, build 15/15 tasks, lint 0 errors/228 warnings.
- `PASS`: Phase 5 case-pool/scorer targeted tests — 7/7; public runner emitted deterministic pool checksum `3adb4f048fc180084cda127df4cb097f1a88120c979facef641b0bc0a88168e3` without private oracle/injection fields.
- `PASS`: deterministic public research split runner/test with `P5_SOURCE_REVISION=phase5-fixture-revision-2` — `DEVELOPMENT`/`PILOT`/`EVALUATION` assignments and bundle checksum `d3a9d085f65290183424f2041b206624a0211018667733e6084b279a0b1d709b` freeze without oracle exposure.
- `PASS`: Course fault-injection guard tests — 2/2; production and non-disposable activation rejected.
- `PASS`: the fresh test/build/lint commands above ran under Node `v20.20.2` with the existing repository `node_modules`.
- `BLOCKED`: P5-02/P5-03/P5-06/P5-07/P5-10 runtime proof — no approved local PostgreSQL/Kafka listener is available; existing stopped/shared containers were not started or used.
- `NOT RUN`: migration status/deploy, seed/backfill/rollback, browser/E2E, and shared/production targets.
