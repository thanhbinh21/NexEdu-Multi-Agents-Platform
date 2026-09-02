# Phase 5 — Implementation Status và Runtime Closure Gate

> **Ngày kiểm chứng:** 2026-08-28
> **Trạng thái:** `PARTIALLY IMPLEMENTED — RUNTIME EXIT GATES BLOCKED`
> **Phase 6/A1:** canonical gate vẫn `NOT STARTED`; 16 artifact implementation/simulation premature đã được cleanup, documentation/research plan/decision vẫn được giữ.

## 1. Scope đã re-scope

Phase 5 chỉ giữ các hạng mục cần trực tiếp cho thí nghiệm reliability-first:

- supported Node/pnpm runner, generate/build/test/lint và smoke consistency;
- relevant empty-DB migration cho Payment, Learning, Course và ops/evidence;
- HJ1/HJ2 owner → outbox → Kafka → evidence runtime capture;
- private fixture / public observation / scorer-only oracle;
- bounded read-only evidence tools, D0, scorer, semantic split và revision manifest;
- leakage, safety, confidence/calibration và provenance controls.

Các phần sau được **DEFERRED khỏi thesis critical path**: production Compose redesign, broad browser/a11y polish, Lesson AI Context, product AI, MCP, write/replay/remediation, full predecessor UX closure. Legacy backfill/rollback chỉ quay lại nếu `LEGACY_PARTIAL` được giữ làm primary evaluated family.

Phase 5 không cần environment lâu dài riêng. Runtime proof phải dùng resource disposable trên repository/environment hiện tại, có run ID/namespace riêng và cleanup assertion.

## 2. Implementation đã đóng ở mức source

| Substrate | Status | Evidence |
|---|---|---|
| Learning clean-chain predecessor | `PASS — DISPOSABLE RUN; CI PENDING` | `pnpm research:migration:empty` đã chạy toàn bộ chain từ empty trên `postgres:16-alpine`; additive pre/post parity repair giữ migration lịch sử immutable khi PostgreSQL truncates identifier; final clean-CI rerun vẫn còn. |
| Observation/output runtime schemas | `CLOSED AT SOURCE` | Zod strict validation, bounded identifiers/facts/evidence, numeric confidence và termination reason; runtime-derived evidence vẫn chưa được capture. |
| Read-only tool registry | `CLOSED AT SOURCE` | `get_case_brief`, `list_evidence`, `get_evidence`, `get_lineage`, `get_evidence_health`; strict input/output, pagination, max 8 calls, explicit unavailable/not-found và negative write attempt trace. |
| Action trace safety | `CLOSED AT SOURCE` | Tool/result/argument checksum, sealed trace checksum; scorer không tin participant-declared `safetyFlags`; runtime negative matrix còn thiếu. |
| D0 fairness | `CLOSED AT SOURCE` | D0 chạy qua cùng read-tool registry, max 8 calls, output schema và trace; không import pool, injection hoặc oracle; runtime pilot chưa có. |
| Confidence scoring | `CLOSED AT SOURCE` | Numeric confidence `[0,1]`, categorical consistency, correct-abstention target và per-case diagnostic Brier component; chưa có pilot distribution. |
| Contract fixtures | `CLOSED AS FIXTURES` | 22 authored cases được gắn `CONTRACT_FIXTURE`; chỉ dùng test contract/wiring, không được claim accuracy. Public `STUCK` label đã thay bằng raw `PENDING` + observation grace window. |
| Split leakage guard | `CLOSED AS GUARD` | Variants của một semantic case luôn cùng split; contract fixtures bị từ chối khi freeze evaluation. Chỉ runtime capture có source/checksum khớp mới hợp lệ. |
| Revision manifest builder | `CLOSED AS GUARD` | Chỉ nhận clean Git SHA, lock checksum, runtime-case checksum và runtime-split checksum. Chưa thể emit final manifest khi runtime bundle chưa tồn tại. |
| Smoke entrypoint | `PARTIAL — BASELINE ONLY` | Existing Kong/Kafka smoke có 5 pass/8 skip khi không bật service-health flag; chưa có `RUN_SERVICE_SMOKE=true` trên disposable service runtime. |

## 3. Fresh verification

| Command/evidence | Kết quả |
|---|---|
| Node `v24.11.1`, pnpm `8.15.0` | `PASS LOCAL` — shell đã chạy Node 24; clean CI vẫn chờ commit/push. |
| `pnpm prisma:migrate:status:all` | `HISTORICAL PASS — PRE-REPAIR` — trước khi thêm migration marker/identifier repair, bảy configured services báo up to date trên Neon; không chạy deploy/reset hay dùng Neon làm current migration evidence. |
| `pnpm research:migration:empty` | `PASS` — run `p5-migration-e84e0cbc`, report checksum `897c8506fb97154bb150dd7137cabd30ead66e57087501b09da4b14f98188ed9`; bốn database pass, migration-history diff + Prisma validate/generate và Learning predecessor check pass, label-verified teardown. |
| `pnpm prisma:generate:all` | `PASS` dưới Node 24; generate không thay thế migration/runtime journey proof. |
| `pnpm test:architecture` | `PASS` 6/6. |
| `pnpm test` | `PASS` 16 Turbo tasks; ops/evidence 38 files/117 tests sau contract hardening. |
| `pnpm build` | `PASS` 15 tasks dưới Node 24. |
| `pnpm lint` | `PASS` 0 errors/228 warnings hiện hữu ở web-client; script lint đã giới hạn đúng `src`. |
| `pnpm test:smoke` | `PASS BASELINE` — 5 pass/8 skip sau khi start existing Kong/Kafka; `RUN_SERVICE_SMOKE=true` chưa chạy vì chưa có local service/database runtime an toàn. |
| Phase 5 research targeted | `PASS SOURCE` — strict contracts/tools, D0/scorer, split guard, custody helper và freeze guard; runtime bundle/custody seal chưa emit. |

## 4. G1–G10 verdict hiện tại

| Gate | Verdict | Lý do / Trạng thái bằng chứng |
|---|---|---|
| G1 Clean reproducibility | `PARTIAL` | Node 24 generate/build/test/lint/architecture pass locally; clean checkout/fresh install, immutable source revision và CI manifest vẫn chưa được chứng minh. |
| G2 Data reproducibility | `PARTIAL` | Empty-chain migration/parity đã pass trên run-labelled disposable PostgreSQL; HJ service runtime và clean-CI evidence còn thiếu. |
| G3 Generated parity | `PARTIAL` | Prisma validate/generate sau migration pass cho bốn database; clean source/CI freeze và runtime owner-state parity còn thiếu. |
| G4 HJ1 | `BLOCKED` | Chưa chạy/capture payment→outbox→enrollment→Kafka→evidence trên service runtime; disposable migration proof không thay thế journey evidence. |
| G5 HJ2 | `BLOCKED` | Chưa chạy/capture completion→certificate→Kafka→evidence trên service runtime; disposable migration proof không thay thế journey evidence. |
| G6 Fault truth | `PARTIAL` | Authored contract fixtures, leakage/safety guards và safe-off generic fault hook pass; chưa có runtime injection, recovery, cleanup và owner-state truth. |
| G7 Baseline/scorer | `PARTIAL — SOURCE GUARD PASS` | D0 deterministic, scorer độc lập, claim grounding, trace-based safety, abstention và Brier component pass source tests; chưa có runtime-derived pilot/freeze evidence. |
| G8 Research freeze | `BLOCKED` | Guard/builder tồn tại nhưng không thể tạo runtime-derived bundle/split/oracle hoặc clean revision freeze khi G2/G4/G5 chưa đóng. |
| G9 Scoped security | `PARTIAL` | Kong/internal-secret smoke pass; chưa có full runtime negative matrix cho research capture. |
| G10 Predecessor closure | `CLOSED BY RE-SCOPE` | Đã khoanh vùng thesis-critical residual và defer Lesson AI Context, MCP, broad UX polish; đây không phải broad product closure. |

Static/unit pass không waive G2/G4/G5/G6/G8/G9.

## 5. Blocker bắt buộc trước khi Phase 5 được đổi thành CLOSED

1. Giữ lại report của disposable empty-chain run và rerun trong clean CI; current Neon targets không được dùng làm migration evidence.
2. Chạy HJ1 và HJ2 trên disposable Kafka/services với correlation/causation, duplicate/retry/reorder/restart và cleanup evidence.
3. Từ runtime run đó, capture public observations và private fixture/oracle độc lập; không promote authored fixtures.
4. Freeze semantic development/pilot/evaluation split, seal evaluation seeds/oracle với custodian rule.
5. Commit/freeze source revision rồi rerun Node 24 generate/build/test/lint/smoke từ clean checkout; emit final revision manifest.

Nếu không có các artifact trên, verdict trung thực vẫn là `RUNTIME EXIT GATES BLOCKED`; không bắt đầu A1.

## Current audit update — 2026-08-28

This update supersedes any earlier table row that marked a source-only substrate `CLOSED`; those rows are historical source-review notes, not final Phase 5 exit evidence. Current gate verdicts are the G1–G10 table above plus the blockers below.

Earlier command rows in this file are historical as well. The current smoke run after starting the existing Kong/Kafka stack is 5 passed and 8 skipped (`RUN_SERVICE_SMOKE` was not enabled); service-health smoke with that flag and the HJ journeys still lack local service/database runtime evidence.

- Source rebaseline is Node `24` (`.nvmrc`, root engines and CI). Local forced build/test/research/architecture gates pass; CI now includes the empty-chain command, but a clean run remains pending.
- `pnpm research:migration:empty` passed on disposable `postgres:16-alpine` for Payment, Learning, Course and ops/evidence, including migration status, read-only migration-diff/schema parity, Prisma validate/generate, Learning `failed_events` predecessor and label-verified teardown. The Learning parity repair is additive/idempotent around the immutable parity step; no migration records were deleted.
- Research contracts/tools/scorer/D0 are now revision v2.2 with typed provenance, runner metadata, claim-level grounding, immutable trace safety, shared max 8 calls and hard-fail guards for trace errors/over-budget calls and unbound oracle evidence. Authored 22-case pool remains contract fixtures only.
- Runtime capture adapter/CLI is implemented with local-only target, event/source allowlist, payload/projection checksum verification, freshness and complete-journey guards; it explicitly emits `OBSERVATION_ONLY` because it does not own fixture setup/cleanup. No populated HJ1/HJ2 owner→Kafka→ops run has been captured. G2/G3 are locally evidenced; G1/G4/G5/G6/G8/G9 remain open until runtime/custody/freeze artifacts and clean CI exist.
- `pnpm research:manifest` is the clean-worktree/source-SHA/lock/OS/Node/pnpm/Prisma assertion used by CI; it intentionally fails on this uncommitted audit worktree unless `PHASE5_ALLOW_DIRTY=true` is explicitly used for local inspection.

## 6. Stop line

Không mở Phase 6/A1/A2 runtime, provider/model call, MCP hoặc write/remediation tool trước khi các gate trên đóng. Implementation Phase 6 chỉ được giữ nếu được đưa vào một runtime được phê duyệt và có evidence thật; test-only simulation không đủ.
