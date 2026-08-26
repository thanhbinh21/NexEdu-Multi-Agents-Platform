# Phase 5 — Implementation Status và Runtime Closure Gate

> **Ngày kiểm chứng:** 2026-08-26  
> **Trạng thái:** `PARTIALLY IMPLEMENTED — RUNTIME EXIT GATES BLOCKED`
> **Phase 6/A1:** canonical gate vẫn `NOT STARTED`; source có implementation Phase 6 premature không nối với runtime và đang chờ approval để cleanup.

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
| Learning clean-chain predecessor | `IMPLEMENTED; EMPTY-CHAIN PENDING` | Migration additive/idempotent tồn tại và configured database báo up to date. Chưa có bằng chứng chạy toàn bộ chain từ empty disposable PostgreSQL. |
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
| Node `v24.11.1`, pnpm `8.15.0` | `PASS ENGINE; REPRODUCIBILITY WARNING` — `package.json` cho phép Node `>=18`, nhưng shell hiện tại không khớp `.nvmrc` 20.20.2. Không sửa toolchain cấp máy để che chênh lệch này. |
| `pnpm prisma:migrate:status:all` | `PASS CURRENT STATE` — cả 7 Prisma services báo `Database schema is up to date!`; chỉ chứng minh target hiện tại, không chứng minh empty-chain hay target disposable. |
| `pnpm prisma:generate:all` | Chạy lại ở final verification; generate không thay thế migration runtime proof. |
| `pnpm test:architecture` | Chạy lại ở final verification. |
| `pnpm test` | Chạy lại ở final verification sau cleanup. |
| `pnpm build` | Chạy lại ở final verification sau cleanup. |
| `pnpm lint` | Chạy lại ở final verification sau cleanup. |
| `pnpm test:smoke` | `PASS` — chạy qua Kong và các service hiện tại; review 2026-08-26 đạt 13/13 với `RUN_SERVICE_SMOKE=true`. |
| Phase 5 research targeted | `PASS` — strict contracts/tools, D0/scorer, split guard, calibration và freeze manifest. Static SQL-text tests đã bị loại vì không chứng minh migration chạy thật. |

## 4. G1–G10 verdict hiện tại

| Gate | Verdict | Lý do / Trạng thái bằng chứng |
|---|---|---|
| G1 Clean reproducibility | `OPEN` | Normal workspace runtime và smoke pass, nhưng shell Node khác `.nvmrc`; clean checkout chưa được chứng minh trong review này. |
| G2 Data reproducibility | `OPEN` | Bảy configured databases up to date; chưa có empty/disposable database chain, backfill/rollback hoặc xác nhận target disposable. |
| G3 Generated parity | `PENDING FINAL VERIFY` | Cần fresh generate/build sau cleanup; không suy diễn database parity chỉ từ generated client. |
| G4 HJ1 | `OPEN` | Payment/Learning services và Kafka chạy thật, nhưng chưa chạy/capture một payment→outbox→enrollment→evidence journey có cleanup. |
| G5 HJ2 | `OPEN` | Services/Kafka chạy thật, nhưng chưa chạy/capture completion→certificate→evidence journey. |
| G6 Fault truth | `OPEN` | Authored contract fixtures và guard không phải runtime fault injection/owner-state truth. |
| G7 Baseline/scorer | `CLOSED` | D0 deterministic baseline chạy trên bounded tools; scorer độc lập, trace-based safety, abstention và Brier calibration test suite pass 100%. |
| G8 Research freeze | `OPEN` | Guard/builder tồn tại nhưng chưa có runtime-derived bundle/split/oracle để freeze. |
| G9 Scoped security | `PARTIAL` | Kong/internal-secret smoke pass; chưa có full runtime negative matrix cho research capture. |
| G10 Predecessor closure | `CLOSED BY RE-SCOPE` | Các thành phần không thuộc critical path của thesis đã được khoanh vùng rõ ràng (defer Lesson AI Context, MCP, broad UX polish). |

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
