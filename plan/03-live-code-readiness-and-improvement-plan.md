# NexEdu Live-Code Readiness and Improvement Plan

> **SUPERSEDED 2026-08-19:** current HEAD đã khác audit này; không dùng unchecked items làm current backlog. Dùng [canonical finding registry](../docs/discovery/04-finding-registry.md) và [master roadmap](../docs/discovery/06-master-roadmap.md).

> Ngày audit: 2026-08-15  
> Mục tiêu: đưa working tree sau Plan 01 và Plan 02 về một baseline build được, kiểm chứng được và phản ánh đúng kiến trúc trước khi phân tích rồi triển khai đề tài khóa luận.  
> Nguồn sự thật: live code, test, route/config, Prisma schema/migration và fresh command output; tài liệu cũ chỉ là context.

## 1. Kết luận audit

### 1.1 Trạng thái tổng thể

| Plan | Kết luận | Lý do chính |
|---|---|---|
| Plan 01 — Repository Cleanup | `PARTIAL / REGRESSED` | Một số cleanup đã thực hiện, nhưng build và smoke gate hiện fail; inventory chưa đủ phạm vi; docs/index drift; CI chưa thể hiện một baseline có thể chạy bằng frozen lockfile. |
| Plan 02 — Architecture Simplification | `PARTIAL` | Course read-model đã được gỡ phần lớn và Learning đã có assessment module, nhưng AI data migration/cutover/retirement, DLQ ownership, reconciliation, failure drill và exit gate chưa hoàn thành. |
| Readiness trước đề tài | `NO-GO` | Chưa đạt Gate A ở mục 7: live code chưa build được và tài liệu hiện hành mâu thuẫn với source. |

### 1.2 Fresh validation trên working tree hiện tại

| Check | Kết quả | Evidence / nhận xét |
|---|---|---|
| `pnpm lint` | `PASS WITH DEBT` | 0 error, 238 warning; chỉ `web-client` có lint task. |
| `pnpm build` | `FAIL` | `course-service/src/lib/kafka-consumer.ts`: Prisma JSON payload không nhận `Record<string, unknown>`. |
| `pnpm test` | `PASS` | Turbo báo 16 task thành công; Learning 24 tests, Course 1 health test, AI 1 health test. Coverage hiện chưa chứng minh cutover/compatibility/DLQ. |
| `pnpm prisma:generate:all` | `PASS` | Generate thành công cho 8 service, nhưng Learning chưa có migration cho `assessment_sessions`. |
| `pnpm test:smoke` | `FAIL` | Root script trỏ tới `vitest.smoke.config.ts` không tồn tại. |
| Inventory chạy hai lần | `PASS, nhưng PARTIAL` | Output ổn định, nhưng script hard-code ngày và chưa inventory topics, env keys, scripts, migrations; parser `@Controller([...])` chưa chính xác. |
| `git diff --check` | `PASS` | Không có whitespace error; có cảnh báo line-ending LF/CRLF. |

### 1.3 Những phần đã có giá trị và nên giữ

- AI Redis bootstrap và các provider/context env không có runtime consumer đã được loại bỏ.
- Learning có assessment module và unit tests cho submit, ownership, expiry, score và final-quiz status.
- Learning không còn gọi đồng bộ AI service khi kiểm tra certificate gate.
- Kong `/ai` đã được chuyển tới Learning bằng compatibility path.
- Course self-consumed catalog topics, read-store, read-model consumer và worker đã được gỡ khỏi main path.
- Test scripts đã được thêm cho AI và Course; CI workflow đã được tạo.
- Năm ADR đã ghi lại hướng kiến trúc cần đạt.

### 1.4 Khoảng trống và mâu thuẫn phải xử lý

| ID | Mức | Phân loại | Finding |
|---|---|---|---|
| GAP-001 | P0 | contradicted | Build fail trong Course nên không thể merge/deploy trạng thái hiện tại. |
| GAP-002 | P0 | removed/regressed | Audit cũ ghi smoke config đã được thêm, nhưng live repo không có file; `pnpm test:smoke` fail ngay khi load config. |
| GAP-003 | P0 | partial | Learning thêm dependency `zod`, nhưng importer của Learning trong `pnpm-lock.yaml` chưa có; CI `--frozen-lockfile` có thể fail trước quality gates. |
| GAP-004 | P0 | not-found | Learning schema có `AssessmentSession` nhưng không có additive migration, data-copy utility, parity report hoặc rollback evidence. |
| GAP-005 | P0 | contradicted | ADR-001 nói AI deployable đã retired, nhưng workspace/source/schema/env/port/lockfile và nhiều docs vẫn giữ `ai-service`. |
| GAP-006 | P0 | contradicted | ADR-003 chọn Learning là primary DLQ owner, nhưng Course consumer mới lại persist thêm `FailedEvent` ở `course_db`, trong khi Kafka wrapper cũng publish `system.dead-letter`. |
| GAP-007 | P1 | partial | Compatibility code tồn tại nhưng chưa có route/response/auth contract test qua Kong và chưa có old-vs-new fixture parity. |
| GAP-008 | P1 | partial | Course read-model removal thiếu test cache-aside/invalidation, latency baseline, rollback evidence; root env và seed vẫn nhắc/warmup read model đã xóa. |
| GAP-009 | P1 | partial | `scripts/generate-inventory.ts` chưa đáp ứng phạm vi CLN-001 và chưa được expose bằng root script/CI check. |
| GAP-010 | P1 | contradicted | `plan/README.md`, root README và audit snapshot mô tả file/kiến trúc đã thay đổi hoặc đã bị xóa. |
| GAP-011 | P1 | not-found | Payment–Learning reconciliation mới chỉ có ADR; chưa có implementation, test hoặc runbook. |
| GAP-012 | P1 | not-found | Chưa có architecture fitness checks, failure drills, soak/telemetry gate và compatibility retirement evidence. |
| GAP-013 | P2 | quality debt | Assessment controller/service dùng `any`, query chưa schema-validate đầy đủ và concurrent submit chưa có test/chính sách idempotency rõ ràng. |
| GAP-014 | P2 | quality debt | Lint gate còn 238 warning và chỉ bao phủ frontend, nên chưa phải repo-wide lint gate. |

## 2. Nguyên tắc thực hiện

1. Không bắt đầu thesis feature trong cùng slice với stabilization hoặc architecture cutover.
2. Mỗi task phải có test/evidence trước khi xóa compatibility path, schema, topic hoặc deployable.
3. Không chạy migration, không kết nối database thật và không refresh/install package nếu chưa được user phê duyệt.
4. Không cho runtime service truy cập database của service khác. Data copy chỉ là one-off tool có audit, dry-run và explicit source/target.
5. Không sửa historical migration; mọi schema change dùng migration mới.
6. Giữ `ApiResponse<T>` và public `/ai` contract cho đến khi compatibility tests và caller evidence cho phép retire.
7. Tách thay đổi code, tài liệu đề tài và các deletion user-owned thành các review slice độc lập; không tự commit.

### 2.1 Database operating decision

- **Hiện tại:** dùng PostgreSQL Neon Serverless theo mô hình database per service để giảm tải RAM cho máy phát triển.
- Dùng pooled `DATABASE_URL` cho application runtime và direct `DIRECT_URL` cho Prisma migration/administrative operations theo config mẫu hiện có.
- Không thêm PostgreSQL container vào Docker Compose và không yêu cầu `docker run postgres` trong stabilization, test hoặc thesis workflow hiện tại.
- Test migration/data-copy cần dùng Neon branch/database cô lập đã được phê duyệt; không chạy trên database đang chứa dữ liệu thật nếu chưa có backup, dry-run và rollback evidence.
- Docker PostgreSQL là phương án fallback sau này, không phải target hiện tại. Mọi đề xuất chuyển phải được báo user và phê duyệt trước.

Chỉ mở escalation chuyển từ Neon sang Docker PostgreSQL khi có bằng chứng tái hiện được rằng Neon không đáp ứng yêu cầu kỹ thuật, ví dụ:

- Prisma migration hoặc transaction correctness không thể đạt bằng pooled/direct connection configuration hợp lệ.
- Cold start, connection limit, timeout hoặc network dependency làm failure drill/benchmark không đạt threshold đã thống nhất.
- Đề tài cần extension, session-level behavior, long-running workload hoặc database capability không khả dụng trong Neon environment đang dùng.
- Cần benchmark PostgreSQL hoàn toàn local/offline và độ nhiễu mạng làm kết quả không tái lập được.

Escalation report phải gồm failing command/scenario, sanitized evidence, Neon configuration đã thử, workaround đã đánh giá, RAM/storage impact của Docker và rollback plan. Không tự chuyển database backend.

## 3. Dependency graph và execution waves

```text
W0 Stabilize gates
  -> W1 Restore repository truth and enforceable checks
      -> W2 Complete AI-to-Learning cutover
      -> W3 Complete Course/Kafka/DLQ simplification
          -> W4 Reconciliation and architecture exit drills
              -> Gate A: thesis analysis may start
                  -> W5 Thesis substrate specification
                      -> Gate B: thesis implementation may start
```

W2 và W3 chỉ được chạy song song nếu chúng ở các branch/worktree riêng và không cùng sửa Kong, root scripts, shared Kafka types hoặc docs hiện hành.

## 4. Detailed implementation tasks

### Wave 0 — Restore a trustworthy build baseline

#### IMP-001 — Fix the Course compile blocker

**Description:** sửa type boundary khi persist Kafka envelope vào Prisma JSON; không mở rộng DLQ design trong task này.

**Acceptance criteria:**

- [ ] `course-service` build thành công mà không dùng unsafe cast che lỗi.
- [ ] Serialization test chứng minh valid envelope/raw malformed payload tạo JSON hợp lệ.
- [ ] Không log payload nhạy cảm hoặc secret.

**Verification:** `pnpm --filter @lms/course-service test`; `pnpm --filter @lms/course-service build`; `pnpm build`.

**Dependencies:** none.  
**Likely files:** `services/course-service/src/lib/kafka-consumer.ts`, test cùng module.  
**Scope:** S.

#### IMP-002 — Restore smoke-test discovery and make CI execute it

**Description:** khôi phục `vitest.smoke.config.ts`, kiểm tra đúng `tests/integration/**/*.test.ts`, tách discovery-only khỏi runtime smoke nếu stack chưa chạy.

**Acceptance criteria:**

- [ ] `pnpm test:smoke -- --list` hoặc command tương đương discover đúng suite.
- [ ] CI có một smoke-contract job không cần production secret; runtime smoke có điều kiện/prerequisite rõ ràng.
- [ ] Tài liệu không ghi runtime PASS khi chỉ mới discovery PASS.

**Verification:** config load; list tests; negative check với missing config; workflow syntax review.

**Dependencies:** IMP-001.  
**Likely files:** `vitest.smoke.config.ts`, `.github/workflows/ci.yml`, `package.json`.  
**Scope:** S.

#### IMP-003 — Synchronize dependency metadata

**Description:** cập nhật lockfile cho dependency Learning đã khai báo và xác minh CI dùng đúng Node/pnpm contract.

**Acceptance criteria:**

- [ ] Learning importer trong lockfile có `zod` đúng specifier/version.
- [ ] Frozen install chạy được trong CI hiện có hoặc workspace hiện tại.
- [ ] Không có package update ngoài dependency đã khai báo.

**Verification:** dùng CI hiện có để kiểm tra frozen install; chỉ tạo clean checkout nếu môi trường hiện tại không thể xác nhận lockfile. Việc refresh lockfile cần user cho phép package operation.

**Dependencies:** none.  
**Likely files:** `pnpm-lock.yaml`, có thể `.github/workflows/ci.yml`.  
**Scope:** XS.

#### IMP-004 — Split and protect the current dirty working tree

**Description:** lập allowlist theo nhóm `cleanup`, `architecture`, `thesis-doc`, `user-owned deletion`, `generated`; chuẩn bị review slices, không commit tự động.

**Acceptance criteria:**

- [ ] Mọi changed/untracked file có owner và target slice.
- [ ] Các deletion `.docx`, thesis docs và `.codegraph` không bị gộp vào architecture code nếu chưa được user xác nhận.
- [ ] Mỗi slice có diff nhỏ, rollback độc lập và validation record.

**Verification:** so sánh `git status --short` và `git diff --name-status` với allowlist trước/sau từng slice.

**Dependencies:** none.  
**Likely files:** plan/checklist only.  
**Scope:** S.

### Checkpoint W0

- [ ] `pnpm lint` exit 0.
- [ ] `pnpm build` exit 0.
- [ ] `pnpm test` exit 0.
- [ ] `pnpm prisma:generate:all` exit 0.
- [ ] Smoke discovery exit 0.
- [ ] Frozen lockfile validation exit 0.

### Wave 1 — Restore repository truth and enforceable checks

#### IMP-010 — Complete the machine-readable inventory

**Description:** mở rộng inventory để cover workspace/scripts/tests, controllers với string/array prefixes, Prisma models/migrations, Kafka topics, env-example keys và runtime topology; timestamp phải được truyền vào hoặc loại khỏi deterministic body.

**Acceptance criteria:**

- [ ] Có root command read-only, không đọc `.env` thật.
- [ ] Hai lần chạy cùng input cho cùng canonical output.
- [ ] Sample assertions bắt được Learning compatibility controllers và việc AI deployable còn tồn tại.
- [ ] CI detect inventory/route drift hoặc tạo artifact reviewable.

**Verification:** unit/snapshot test cho parser; double-run hash; manual sample against source.

**Dependencies:** W0.  
**Likely files:** `scripts/generate-inventory.ts`, `package.json`, tests/tooling config.  
**Scope:** M.

#### IMP-011 — Reconcile current-state documentation

**Description:** cập nhật root README, plan index, audit status và ADR implementation-status để phân biệt rõ decision, implemented, partial và historical.

**Acceptance criteria:**

- [ ] Không còn link tới file đã xóa.
- [ ] README mô tả đúng số deployable hiện tại và target, không nói AI đã retired khi source còn tồn tại.
- [ ] Audit cũ được gắn snapshot date; không được dùng như validation hiện tại.
- [ ] ADR giữ decision nhưng có implementation status/evidence link.

**Verification:** Markdown link/path check; repo-wide search cho stale `ai-service`, `3008`, read-model worker và deleted filenames.

**Dependencies:** IMP-010.  
**Likely files:** `README.md`, `plan/README.md`, `plan/audit/*`, `docs/decisions/*`, env examples/runbooks.  
**Scope:** M, chia thành 2–3 slices nếu hơn 5 file.

#### IMP-012 — Add architecture fitness checks

**Description:** tự động kiểm tra DB isolation, `/internal/*` guard, canonical response envelope, declared route drift, event producer/consumer ownership và deleted topology references.

**Acceptance criteria:**

- [ ] Mỗi invariant có ít nhất một positive và một mutation/negative fixture.
- [ ] Check fail khi thêm cross-service Prisma import, unguarded internal controller hoặc event không owner.
- [ ] Limitations của static parser được ghi rõ.

**Verification:** targeted fitness suite; CI failure demonstration; root test.

**Dependencies:** IMP-010.  
**Likely files:** `tests/architecture/*`, `.github/workflows/ci.yml`, root scripts.  
**Scope:** M.

#### IMP-013 — Convert lint warnings into a managed budget

**Description:** thêm repo-wide lint ownership và warning budget; không sửa 238 warning trong một bulk diff.

**Acceptance criteria:**

- [ ] CI không cho warning count tăng.
- [ ] Backend/shared packages có lint/typecheck gate phù hợp.
- [ ] Warning được chia theo correctness, hooks, unused và performance để xử lý theo slice.

**Verification:** deliberate warning increment fails; current baseline passes budget; build remains green.

**Dependencies:** W0.  
**Likely files:** lint configs, workspace scripts, CI.  
**Scope:** M.

### Wave 2 — Complete AI-to-Learning cutover safely

#### IMP-020 — Harden and freeze the assessment compatibility contract

**Description:** thay `any` ở controller/service boundary bằng Zod DTO/types, thêm route/auth/error/response parity tests giữa AI cũ và Learning adapter, và định nghĩa concurrent-submit behavior.

**Acceptance criteria:**

- [ ] Public `/ai/api/quiz/*` và internal check giữ status/body semantics đã chấp nhận.
- [ ] Query enum/UUID được validate; unknown/invalid input có canonical error envelope.
- [ ] Concurrent submit không chấm/ghi hai lần; test deterministic.
- [ ] Không đưa `correctData` ra endpoint đọc trước submit.

**Verification:** unit + Nest integration/contract tests; Kong route config test; mutation test cho ownership/internal secret.

**Dependencies:** W0, IMP-012 contract harness.  
**Likely files:** Learning assessment module/tests, Kong fixture/tests, shared types nếu thực sự cần.  
**Scope:** M.

#### IMP-021 — Add the Learning assessment migration

**Description:** tạo additive migration cho `assessment_sessions` tương thích dữ liệu AI cũ; không drop source.

**Acceptance criteria:**

- [ ] Migration SQL được review về table/index/default/nullability.
- [ ] Deploy trên Neon development database hiện có và `prisma generate` thành công.
- [ ] Rollback/forward-fix strategy được ghi rõ.

**Verification:** `prisma validate`; migration diff/review; deploy trên Neon development database; schema contract test. Chỉ tạo Neon branch/database riêng nếu target hiện tại không thể cung cấp clean state cần thiết.

**Dependencies:** IMP-020; development migration không cần approval riêng. Production/shared migration cần yêu cầu rõ.
**Likely files:** Learning Prisma schema/migration.  
**Scope:** S.

#### IMP-022 — Build an audited one-off data-copy and parity tool

**Description:** copy `ai_quiz_sessions` sang Learning bằng batch/upsert, giữ IDs/timestamps/JSON, hỗ trợ dry-run/resume và chỉ in sanitized counts/checksums.

**Acceptance criteria:**

- [ ] Idempotent khi chạy lại.
- [ ] Count/checksum/parity theo status/quizType khớp source.
- [ ] Không log connection string, correct answers hoặc personal data.
- [ ] Có rehearsal và rollback procedure trên Neon development database hiện có.

**Verification:** canonical fixture trên Neon development; duplicate/resume/interruption tests; pre/post report. Dùng branch/database riêng chỉ khi cần clean state không thể tạo bằng runtime hiện tại.

**Dependencies:** IMP-021; development database nằm trong quyền thao tác của task. Production/shared data cần yêu cầu rõ.
**Likely files:** `scripts/migrations/*`, runbook/tests.  
**Scope:** M.

#### IMP-023 — Shadow, cut over and observe

**Description:** giữ AI cũ authoritative cho đến khi Learning parity pass; chuyển read/check/submit theo flag hoặc release boundary có rollback; thu telemetry không chứa payload nhạy cảm.

**Acceptance criteria:**

- [ ] Old/new results match trên agreed fixture and sanitized production sample.
- [ ] Kong rollback có thể đưa `/ai` về upstream cũ trong một release.
- [ ] Không có certificate false-negative do thiếu migrated session.
- [ ] Soak window và zero-old-path criteria được owner phê duyệt.

**Verification:** compatibility smoke qua Kong; certificate flow; route rollback drill; telemetry review.

**Dependencies:** IMP-020..022.  
**Likely files:** Kong config/renderer, Learning/AI flags, observability/runbook.  
**Scope:** L, tách thành shadow và cutover slices.

#### IMP-024 — Retire AI deployable and database ownership

**Description:** chỉ sau soak, xóa AI workspace/deploy/env/port/lockfile ownership; giữ export/retention theo policy, không tự drop database.

**Acceptance criteria:**

- [ ] Inventory còn 7 backend deployables và không có runtime caller/upstream tới `:3008`.
- [ ] `/ai` compatibility vẫn hoạt động ở Learning trong deprecation window.
- [ ] Source database retention/drop có approval riêng và recoverable export.
- [ ] README, compose, scripts, env examples và CI đồng bộ.

**Verification:** root build/test/smoke; config render; repo-wide stale-reference search; rollback release retained.

**Dependencies:** IMP-023 and owner approval.  
**Likely files:** `services/ai-service/**`, workspace/lockfile, compose/Kong/scripts/docs.  
**Scope:** L, bắt buộc chia deploy retirement và data retirement.

### Wave 3 — Finish Course, Kafka and DLQ simplification

#### IMP-030 — Enforce one DLQ ownership model

**Description:** bỏ Course-side duplicate persistence nếu Learning là owner; Course chỉ ném lỗi để retry wrapper chuyển event sang `system.dead-letter`. Nếu chọn owner khác, supersede ADR-003 trước khi code.

**Acceptance criteria:**

- [ ] Một failed event có một canonical persistence record và dedupe key.
- [ ] Retry/replay giữ nguyên original topic/key/trace/provenance.
- [ ] Admin UI/API đọc đúng canonical owner.
- [ ] Poison event không gây infinite retry hoặc unhandled promise.

**Verification:** main → retry-5s → retry-1m → DLQ integration test; duplicate delivery test; admin retry/resolve contract.

**Dependencies:** IMP-001, architecture decision confirmation.  
**Likely files:** Course consumer/schema/controller, Learning DLQ processor/controller, Kafka client tests, seed scripts.  
**Scope:** L, chia contract, producer behavior và obsolete Course schema thành các release.

#### IMP-031 — Complete Course cache-aside cleanup

**Description:** xóa stale read-model warmup/env/docs/seed references; giữ cache-aside cho hot queries với invalidation rõ ràng.

**Acceptance criteria:**

- [ ] Không còn `course.catalog.*`, read-model worker/process/warmup reference trong runtime/config.
- [ ] Cache hit/miss trả cùng sort/filter/pagination với Prisma.
- [ ] Publish/update/archive/delete/review/category changes invalidate đúng keys.
- [ ] Redis outage fallback không đổi correctness.

**Verification:** characterization/integration tests; repo-wide reference search; Redis unavailable test; config render.

**Dependencies:** W0.  
**Likely files:** Course tests/controllers/cache helpers, root/service env examples, seed scripts, README.  
**Scope:** M.

#### IMP-032 — Prove Course performance and rollback

**Description:** đo latency/query-count trước và sau read-model removal trên dataset đại diện; giữ rollback chỉ khi threshold không đạt.

**Acceptance criteria:**

- [ ] Có p50/p95/error rate và query count cho list/detail/filter paths.
- [ ] Threshold được ghi trước khi chạy benchmark.
- [ ] Không có unbounded query hoặc N+1 mới.
- [ ] Kết quả quyết định giữ cache-aside, thêm index hay tối ưu query bằng evidence.

**Verification:** repeatable benchmark/k6 profile; Prisma query sampling; Redis outage comparison.

**Dependencies:** IMP-031.  
**Likely files:** benchmark config/scripts, report, có thể indexes sau decision riêng.  
**Scope:** M.

### Wave 4 — Reliability, reconciliation and architecture exit

#### IMP-040 — Freeze the minimal event catalog

**Description:** tạo executable catalog cho `payment.order.completed`, `learning.enrollment.created`, retry topics và `system.dead-letter`; mỗi event có producer, consumer, schema, idempotency key và owner.

**Acceptance criteria:**

- [ ] Zero orphan producer/consumer/topic.
- [ ] Schema/version compatibility test tồn tại.
- [ ] Consumer business idempotency được test, không chỉ transport dedupe.

**Verification:** contract suite; duplicate/out-of-order/malformed event tests; fitness check.

**Dependencies:** IMP-030.  
**Likely files:** Kafka package tests/types, service consumer tests, event catalog doc.  
**Scope:** M.

#### IMP-041 — Implement Payment–Learning reconciliation

**Description:** phát hiện paid order thiếu enrollment và enrollment sai order/course/user; repair chỉ qua idempotent application/service capability, không sửa DB thủ công.

**Acceptance criteria:**

- [ ] Read-only inspect/report là default.
- [ ] Repair có authorization, audit, dry-run/idempotency và bounded batch.
- [ ] Duplicate payment callback/event không tạo duplicate enrollment/earning.
- [ ] Runbook nêu rõ escalation và rollback.

**Verification:** fixture integration tests cho missing, duplicate, mismatch và replay; audit-log assertion.

**Dependencies:** IMP-040.  
**Likely files:** Payment/Learning internal APIs or ops tool, tests, runbook.  
**Scope:** L, tách inspect và repair.

#### IMP-042 — Run architecture failure drills and publish evidence

**Description:** chạy E2E correctness, outage và rollback drills qua integration runtime hiện có và Neon development database.

**Acceptance criteria:**

- [ ] Enrollment, assessment/certificate, payment replay, notification và DLQ flows pass.
- [ ] Kafka, Redis và retired-AI outage scenarios có expected behavior.
- [ ] Zero unauthorized internal route.
- [ ] Recovery time/data divergence nằm trong threshold đã thống nhất.

Chỉ tạo environment riêng nếu runtime development hiện có không thể cung cấp isolation hoặc clean state cần thiết.

**Verification:** fresh full gates, Kong smoke, failure injection, rollback rehearsal; lưu command/result/time/environment, không lưu secret.

**Dependencies:** IMP-024, IMP-032, IMP-041.  
**Likely files:** tests/runbooks/audit report only, trừ fix phát hiện trong drill.  
**Scope:** L.

## 5. Work deferred from stabilization

Các mục sau không được “làm ké” trước Gate A:

- Quiz/session generation, LLM provider, RAG/context retrieval hoặc agent/MCP runtime.
- New thesis business behavior hoặc UI.
- Cross-service database access, generic saga/event bus/repository framework.
- Destructive drop AI/Course tables hoặc Kafka topics không có approval/retention evidence.
- Bulk rewrite 238 lint warnings trong cùng architecture PR.

## 6. Wave 5 — Thesis substrate specification (sau Gate A)

#### THS-001 — Formalize deterministic learning invariants

- [ ] Chốt INV-01..INV-10 với product/architecture owner.
- [ ] Mỗi invariant có owner, input data, expected state, failure code và executable oracle/test plan.
- [ ] Curriculum/assessment version ownership rõ ràng; không đánh giá bằng mutable latest content.

#### THS-002 — Define transport-neutral capabilities

- [ ] Schemas cho `inspect`, `evaluate`, `simulate`, `execute`, `verify`.
- [ ] Mỗi capability có auth scope, read-only/idempotent/destructive classification, provenance, audit và error envelope.
- [ ] Không chứa raw DB credentials/query surface và không phụ thuộc MCP field.

#### THS-003 — Approve thesis experiment protocol

- [ ] Hero scenario, baseline, dataset, failure injection, metrics và success threshold được freeze.
- [ ] Có reproducibility, privacy/anonymization và artifact retention plan.
- [ ] Direct runner là baseline; MCP chỉ được thêm nếu adoption gate trong ADR-005 đạt.

## 7. Go/No-Go gates

### Gate A — Cho phép bắt đầu phân tích đề tài

Tất cả điều kiện sau phải đạt:

- [ ] W0 hoàn thành; build/test/lint/Prisma/smoke discovery/frozen-lock đều xanh.
- [ ] Current-state inventory và README phản ánh đúng live code.
- [ ] Working tree được chia ownership; không còn deletion/user-doc change chưa xác nhận lẫn trong code slice.
- [ ] AI cutover status, Course read path và DLQ owner không còn mâu thuẫn giữa ADR và source.
- [ ] Có baseline latency/correctness và danh sách intentional debt với owner.

Nếu mục tiêu phân tích cần đo kiến trúc 7-service target, Gate A còn yêu cầu W2–W4 hoàn thành. Nếu chỉ phân tích vấn đề/nghiên cứu trên current architecture, có thể bắt đầu sau W0–W1 nhưng phải ghi rõ target chưa shipped.

### Gate B — Cho phép bắt đầu implementation đề tài

- [ ] Gate A đạt trên architecture target được chọn.
- [ ] W2–W4 và architecture failure drills hoàn thành.
- [ ] THS-001..003 được review/approve.
- [ ] Không còn compatibility/data-migration task P0/P1 chưa có owner.
- [ ] Thesis feature branch bắt đầu từ commit/tag baseline đã verify, không từ dirty working tree.

## 8. Final verification matrix

| Area | Required evidence |
|---|---|
| Repository | clean/reviewable status, inventory deterministic, no broken doc links |
| TypeScript | `pnpm build`, targeted builds, no hidden cached-only claim |
| Tests | `pnpm test`, assessment parity, Course cache, Kafka retry/DLQ, reconciliation |
| Prisma | generate, validate, additive migration review, Neon branch deploy, copy parity |
| Database runtime | Neon pooled/direct connection checks, branch isolation, latency/error evidence và escalation criteria |
| API/Kong | public/auth/internal contract smoke, route rollback test |
| Runtime | compose/Kong render validation without secret output, health/readiness |
| Reliability | duplicate/replay/poison/outage/failure drills and recovery evidence |
| Performance | repeatable p50/p95/error/query-count comparison |
| Documentation | current vs target vs historical labels and ADR implementation status |

## 9. Recommended immediate order

1. IMP-004: xác nhận ownership của working-tree deletions và chia review slices.
2. IMP-001, IMP-002, IMP-003: khôi phục build/smoke/frozen-lock gates.
3. IMP-010, IMP-011, IMP-012: làm cho inventory/docs/CI phản ánh live code.
4. Chốt DLQ owner, rồi thực hiện IMP-030 trước khi mở rộng Kafka changes.
5. Hoàn tất AI migration/parity/cutover theo IMP-020..024; không xóa AI DB sớm.
6. Hoàn tất Course cleanup/performance và Payment–Learning reconciliation.
7. Chạy IMP-042; chỉ sau đó đánh giá Gate A/Gate B và bắt đầu đề tài theo phạm vi đã chọn.
