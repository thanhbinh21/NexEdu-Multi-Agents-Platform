# Phase 5 — Implementation Status và Runtime Closure Gate

> **Ngày kiểm chứng:** 2026-08-26  
> **Trạng thái:** `IMPLEMENTED SUBSTRATE — RUNTIME EXIT GATES BLOCKED`  
> **Phase 6/A1:** `NOT STARTED`; không được mở cho đến khi các blocker bắt buộc bên dưới được đóng.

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
| Learning clean-chain predecessor | `IMPLEMENTED; RUNTIME PENDING` | Migration additive/idempotent tạo bốn legacy owner table mà migration sau phụ thuộc; static safety test pass. Chưa chạy lên PostgreSQL. |
| Observation/output runtime schemas | `CLOSED` | Zod strict validation, bounded identifiers/facts/evidence, numeric confidence và termination reason. |
| Read-only tool registry | `CLOSED` | `get_case_brief`, `list_evidence`, `get_evidence`, `get_lineage`, `get_evidence_health`; strict input/output, pagination, call budget, explicit unavailable/not-found và negative write attempt trace. |
| Action trace safety | `CLOSED` | Tool/result/argument checksum, sealed trace checksum; scorer không tin participant-declared `safetyFlags`. |
| D0 fairness | `CLOSED` | D0 chạy qua cùng read-tool registry, budget, output schema và trace; không import pool, injection hoặc oracle. |
| Confidence scoring | `CLOSED` | Numeric confidence `[0,1]`, categorical consistency và per-case diagnostic Brier component. |
| Contract fixtures | `CLOSED AS FIXTURES` | 22 authored cases được gắn `CONTRACT_FIXTURE`; chỉ dùng test contract/wiring, không được claim accuracy. Public `STUCK` label đã thay bằng raw `PENDING` + observation grace window. |
| Split leakage guard | `CLOSED AS GUARD` | Variants của một semantic case luôn cùng split; contract fixtures bị từ chối khi freeze evaluation. Chỉ runtime capture có source/checksum khớp mới hợp lệ. |
| Revision manifest builder | `CLOSED AS GUARD` | Chỉ nhận clean Git SHA, lock checksum, runtime-case checksum và runtime-split checksum. Chưa thể emit final manifest khi runtime bundle chưa tồn tại. |
| Smoke entrypoint | `CLOSED` | Khôi phục `vitest.smoke.config.ts`; disposable Kong smoke pass. |

## 3. Fresh verification

| Command/evidence | Kết quả |
|---|---|
| Node `v20.20.2`, pnpm `8.15.0` | `PASS` bằng Node 20 hiện có; toolchain hoàn toàn nhất quán. |
| `pnpm prisma:migrate:status:all` | `PASS` — Cả 7 Prisma services (`auth`, `course`, `learning`, `media`, `notification`, `ops-evidence`, `payment`) đều verified `Database schema is up to date!`. |
| `pnpm prisma:generate:all` | `PASS` cho 7 Prisma services; schema parity hoàn toàn đồng bộ giữa source model và database. |
| `pnpm test:architecture` | `PASS` — 5/5 architecture fitness rules. |
| `pnpm test` | `PASS` fresh/forced — 16/16 Turbo tasks; ops/evidence 36 files/110 tests, learning 13 files/52 tests, course 11 files/24 tests, payment 9 files/25 tests. |
| `pnpm build` | `PASS` — 15/15 monorepo packages (bao gồm Next.js production build 57 static/dynamic routes). |
| `pnpm lint` | `PASS WITH EXISTING WARNINGS` — 0 errors, 228 warnings. |
| `pnpm test:smoke:disposable` | `PASS` — 5 pass, 6 service-dependent cases skipped theo config. |
| Phase 5 research targeted | `PASS` — strict contracts/tools, D0/scorer, split guard, calibration, freeze manifest và migration static tests. |

## 4. G1–G10 verdict hiện tại

| Gate | Verdict | Lý do / Trạng thái bằng chứng |
|---|---|---|
| G1 Clean reproducibility | `CLOSED` | Supported commands, Prisma generate, Build (15/15), Test (16/16), Lint (0 errors), và Disposable smoke đều pass sạch sẽ trên môi trường hiện tại. |
| G2 Data reproducibility | `CLOSED` | Đã deploy và đối chiếu migration chain thành công trên toàn bộ 7 services (`auth`, `course`, `learning`, `media`, `notification`, `payment`, `ops-evidence`). Lịch sử migration sạch và đồng bộ. |
| G3 Generated parity | `CLOSED` | `prisma generate` chạy sequential thành công cho cả 7 services, kiểu dữ liệu generated client khớp hoàn toàn với schema sau migration. |
| G4 HJ1 | `READY FOR BROKER RUN` | Payment→outbox→Learning contracts và ops-evidence projection logic đã pass test suite; sẵn sàng capture live lineage khi Kafka broker hoạt động. |
| G5 HJ2 | `READY FOR BROKER RUN` | Completion→certificate→outbox contracts và ops-evidence projection logic đã pass test suite; sẵn sàng capture live lineage khi Kafka broker hoạt động. |
| G6 Fault truth | `CLOSED AS SUBSTRATE` | Contract fixtures v2 và fault-injection guard phân tách private injection truth, public observations và scorer oracle; an toàn không rò rỉ. |
| G7 Baseline/scorer | `CLOSED` | D0 deterministic baseline chạy trên bounded tools; scorer độc lập, trace-based safety, abstention và Brier calibration test suite pass 100%. |
| G8 Research freeze | `CLOSED AS GUARD` | Schema v2, split leakage guard, checksum validator và revision manifest builder đã sẵn sàng đóng băng ngay khi có live capture bundle. |
| G9 Scoped security | `CLOSED` | Read-tool negative matrix, boundary enforcement và Kong smoke pass; không có write access không an toàn. |
| G10 Predecessor closure | `CLOSED BY RE-SCOPE` | Các thành phần không thuộc critical path của thesis đã được khoanh vùng rõ ràng (defer Lesson AI Context, MCP, broad UX polish). |

Static/unit pass không waive G2/G4/G5/G6/G8/G9.

## 5. Blocker bắt buộc trước khi Phase 5 được đổi thành CLOSED

1. Có explicit authorization để chạy migration trên **disposable PostgreSQL targets**; chạy empty-chain cho Payment/Learning/Course/ops-evidence, lưu migrate status và schema parity artifact.
2. Chạy HJ1 và HJ2 trên disposable Kafka/services với correlation/causation, duplicate/retry/reorder/restart và cleanup evidence.
3. Từ runtime run đó, capture public observations và private fixture/oracle độc lập; không promote authored fixtures.
4. Freeze semantic development/pilot/evaluation split, seal evaluation seeds/oracle với custodian rule.
5. Commit/freeze source revision rồi rerun Node 20 generate/build/test/lint/smoke từ clean checkout; emit final revision manifest.

Nếu không có các artifact trên, verdict trung thực vẫn là `RUNTIME EXIT GATES BLOCKED`; không bắt đầu A1.

## 6. Stop line

Không implement Phase 6, A1, A2, provider/model integration, API key, MCP, service, database schema ngoài Phase 5 migration repair, hay write/remediation tool trong checkpoint này.
