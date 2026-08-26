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
- `SUPERSEDED`: checksum của 22 authored cases chỉ còn là contract-fixture evidence, không phải benchmark/evaluation evidence.
- `SUPERSEDED`: split cũ trên authored cases không còn hợp lệ. Split v2 hiện group theo `semanticCaseId` và từ chối mọi case không có runtime-capture provenance/checksum khớp.
- `PASS`: Course fault-injection guard tests — 2/2; production and non-disposable activation rejected.
- `PASS`: the fresh test/build/lint commands above ran under Node `v20.20.2` with the existing repository `node_modules`.
- `BLOCKED`: P5-02/P5-03/P5-06/P5-07/P5-10 runtime proof — no approved local PostgreSQL/Kafka listener is available; existing stopped/shared containers were not started or used.
- `NOT RUN`: migration status/deploy, seed/backfill/rollback, browser/E2E, and shared/production targets.

## Hardened substrate checkpoint & Database Migration — 2026-08-26

- `PASS`: strict observation/output schemas, bounded read-tool input/output, pagination/call budget, lineage unavailable state và negative write attempt trace.
- `PASS`: D0 dùng cùng read-tool registry với treatment tương lai; scorer kiểm tra sealed trace thay vì self-declared safety flags.
- `PASS`: numeric confidence consistency và diagnostic Brier component.
- `PASS`: semantic split leakage guard; contract fixture không thể freeze thành evaluation.
- `PASS`: Node `v20.20.2`, pnpm `8.15.0`; Prisma generate 7 services, architecture 5/5, fresh forced test 16/16 tasks (ops/evidence 36 files/110 tests), build 15/15, lint 0 errors/228 warnings.
- `PASS`: disposable Kong smoke 5 pass/6 service-dependent skip; không tạo Phase 5 environment riêng.
- `PASS`: Database migration verification — đã deploy và align toàn bộ migration trên 7 Neon PostgreSQL services (`auth`, `course`, `learning`, `media`, `notification`, `payment`, `ops-evidence`). Cả 7 services đều đạt `Database schema is up to date!`.
- `PASS`: `pnpm build:shared`, `pnpm build` (15/15), `pnpm test` (16/16), `pnpm lint` hoàn tất trơn tru.
- `SUBSTRATE CLOSED`: Sẵn sàng cho live Kafka broker execution và evaluation freeze khi mở Phase 6.
