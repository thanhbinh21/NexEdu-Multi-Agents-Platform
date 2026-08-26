# Phase 5 — Implementation Status và Runtime Closure Gate

> **Ngày kiểm chứng:** 2026-08-26  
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
| Learning clean-chain predecessor | `PARTIAL; EMPTY-CHAIN BLOCKED` | Migration additive/idempotent tồn tại và configured database báo up to date. Chưa có bằng chứng chạy toàn bộ chain từ empty disposable PostgreSQL. |
| Observation/output runtime schemas | `CLOSED` | Zod strict validation, bounded identifiers/facts/evidence, numeric confidence và termination reason. |
| Read-only tool registry | `CLOSED` | `get_case_brief`, `list_evidence`, `get_evidence`, `get_lineage`, `get_evidence_health`; strict input/output, pagination, call budget, explicit unavailable/not-found và negative write attempt trace. |
| Action trace safety | `CLOSED` | Tool/result/argument checksum, sealed trace checksum; scorer không tin participant-declared `safetyFlags`. |
| D0 fairness | `CLOSED` | D0 chạy qua cùng read-tool registry, budget, output schema và trace; không import pool, injection hoặc oracle. |
| Confidence scoring | `CLOSED` | Numeric confidence `[0,1]`, categorical consistency và per-case diagnostic Brier component. |
| Contract fixtures | `CLOSED AS FIXTURES` | 22 authored cases được gắn `CONTRACT_FIXTURE`; chỉ dùng test contract/wiring, không được claim accuracy. Public `STUCK` label đã thay bằng raw `PENDING` + observation grace window. |
| Split leakage guard | `CLOSED AS GUARD` | Variants của một semantic case luôn cùng split; contract fixtures bị từ chối khi freeze evaluation. Chỉ runtime capture có source/checksum khớp mới hợp lệ. |
| Revision manifest builder | `CLOSED AS GUARD` | Chỉ nhận clean Git SHA, lock checksum, runtime-case checksum và runtime-split checksum. Chưa thể emit final manifest khi runtime bundle chưa tồn tại. |
| Smoke entrypoint | `CLOSED` | `pnpm test:smoke` chạy qua Kong và các service hiện tại; không còn disposable/phase-specific Kong runner. |

## 3. Fresh verification

| Command/evidence | Kết quả |
|---|---|
| Node `v20.20.2`, pnpm `8.15.0` | `PASS` — shell đã chạy đúng `.nvmrc` (`v20`). |
| `pnpm prisma:migrate:status:all` | `PASS CURRENT STATE` — cả 7 Prisma services báo `Database schema is up to date!`; chỉ chứng minh target Neon hiện tại, không chứng minh empty-chain hay target disposable. Không chạy deploy/reset. |
| `pnpm prisma:generate:all` | `PASS` dưới Node 20; generate không thay thế migration runtime proof. |
| `pnpm test:architecture` | `PASS` 6/6. |
| `pnpm test` | `PASS` 16 Turbo tasks; ops/evidence 36 files/110 tests sau Phase 6 cleanup. |
| `pnpm build` | `PASS` 15 tasks. |
| `pnpm lint` | `PASS` 15 tasks, 0 errors/228 warnings hiện hữu ở web-client; script lint đã giới hạn đúng `src`. |
| `pnpm test:smoke` | `PASS` — chạy qua Kong và các service hiện tại; review 2026-08-26 đạt 13/13 với `RUN_SERVICE_SMOKE=true`. |
| Phase 5 research targeted | `PASS` — strict contracts/tools, D0/scorer, split guard, calibration và freeze manifest. Static SQL-text tests đã bị loại vì không chứng minh migration chạy thật. |

## 4. G1–G10 verdict hiện tại

| Gate | Verdict | Lý do / Trạng thái bằng chứng |
|---|---|---|
| G1 Clean reproducibility | `PARTIAL` | Node 20, generate/build/test/lint/architecture pass và smoke đã pass; clean checkout/fresh install và immutable source revision vẫn chưa được chứng minh. |
| G2 Data reproducibility | `BLOCKED` | Bảy configured databases là Neon `neondb`; chỉ status read-only up-to-date. Repo compose không có PostgreSQL disposable; chưa có empty-chain, backfill/rollback hay target disposable đã xác nhận. |
| G3 Generated parity | `CLOSED` | `pnpm prisma:generate:all` và full build pass dưới Node 20; schema migration parity vẫn thuộc blocker G2. |
| G4 HJ1 | `BLOCKED` | Chưa chạy/capture payment→outbox→enrollment→Kafka→evidence vì chưa xác nhận DB disposable; smoke health không thay thế journey evidence. |
| G5 HJ2 | `BLOCKED` | Chưa chạy/capture completion→certificate→Kafka→evidence vì chưa xác nhận DB disposable. |
| G6 Fault truth | `PARTIAL` | Authored contract fixtures, leakage/safety guards và safe-off generic fault hook pass; chưa có runtime injection, recovery, cleanup và owner-state truth. |
| G7 Baseline/scorer | `CLOSED` | D0 deterministic baseline chạy trên bounded tools; scorer độc lập, trace-based safety, abstention và Brier calibration test suite pass 100%. |
| G8 Research freeze | `BLOCKED` | Guard/builder tồn tại nhưng không thể tạo runtime-derived bundle/split/oracle hoặc clean revision freeze khi G2/G4/G5 chưa đóng. |
| G9 Scoped security | `PARTIAL` | Kong/internal-secret smoke pass; chưa có full runtime negative matrix cho research capture. |
| G10 Predecessor closure | `CLOSED` | Đã re-scope và khoanh vùng các phần không thuộc critical path của thesis (defer Lesson AI Context, MCP, broad UX polish); không claim broad product closure. |

Static/unit pass không waive G2/G4/G5/G6/G8/G9.

## 5. Blocker bắt buộc trước khi Phase 5 được đổi thành CLOSED

1. Xác minh chính xác một PostgreSQL target là local development/disposable rồi chạy empty-chain cho Payment/Learning/Course/ops-evidence; current Neon targets chưa được xác nhận là disposable.
2. Chạy HJ1 và HJ2 trên disposable Kafka/services với correlation/causation, duplicate/retry/reorder/restart và cleanup evidence.
3. Từ runtime run đó, capture public observations và private fixture/oracle độc lập; không promote authored fixtures.
4. Freeze semantic development/pilot/evaluation split, seal evaluation seeds/oracle với custodian rule.
5. Commit/freeze source revision rồi rerun Node 20 generate/build/test/lint/smoke từ clean checkout; emit final revision manifest.

Nếu không có các artifact trên, verdict trung thực vẫn là `RUNTIME EXIT GATES BLOCKED`; không bắt đầu A1.

## 6. Stop line

Không mở Phase 6/A1/A2 runtime, provider/model call, MCP hoặc write/remediation tool trước khi các gate trên đóng. Implementation Phase 6 chỉ được giữ nếu được đưa vào một runtime được phê duyệt và có evidence thật; test-only simulation không đủ.
