# NexEdu Backend Implementation Master Plan — historical deep-work design

> **Current disposition — 2026-11-10:** The reduced structural source refactor is CLOSED in commits `7517229` and `0975d92`; deep P3–P8 WPs below are **DEFERRED**, not the next authorized work. The plans and commands below are historical implementation design only. They do not authorize new source work, migration, production, provider operation, or full qualification. Runtime/integration gates keep their actual PARTIAL/BLOCKED status in [EXECUTION-STATE.md](EXECUTION-STATE.md). The bounded real UI E2E result and its limits are recorded there.


> **For agentic workers:** dùng `executing-plans` để thực hiện từng WP; dùng `subagent-driven-development` khi phương thức đó được authorize. Không cần plan riêng cho từng phase.

**Baseline:** 2026-11-09. The phase/WP baselines below describe the earlier plan and are superseded for current sequencing by the disposition above and [EXECUTION-STATE.md](EXECUTION-STATE.md).

**Historical goal:** hoàn tất structural refactoring trên bảy backend owners từ RF-P1-02B WIP đến technical acceptance P8, giữ business semantics và working contracts. This goal was replaced by the reduced source closeout; P3–P8 deep qualification is deferred.

**Architecture:** MOVE → EXTRACT → REWIRE → VERIFY → CLEANUP. NestJS feature-first, application giữ workflow/transaction, domain giữ deterministic policy, infrastructure giữ I/O. Không bắt buộc bốn layer cho feature nhỏ; không thêm generic repository/command bus hoặc service mới. Stack giữ NestJS 11, TypeScript/ESM, Prisma/PostgreSQL, Redis, Kafka, pnpm/Vitest/Playwright hiện có.

## 1. Authority và baseline kế thừa

Đọc root `AGENTS.md`, đặc biệt Development Runtime và Testing Environment & Evidence Policy, rồi instruction kế thừa tại phạm vi làm việc. Authority sản phẩm duy nhất là `docs/roadmap/MASTER-PRODUCT-PLAN.md`; refactor theo `docs/refactor/NEXEDU-BACKEND-REFACTORING-MASTER-PLAN.md`. Trạng thái thực thi theo `docs/refactoring/EXECUTION-STATE.md`; findings lịch sử theo `docs/architecture/AS-IS-STRUCTURAL-ARCHITECTURE-AUDIT.md`, không dùng LOC/finding lịch sử như fresh defect.

Chuẩn hiện hành trong `docs/architecture/`: `BACKEND-ARCHITECTURE-STANDARDS.md`, `NESTJS-MODULE-CONVENTIONS.md`, `SERVICE-OWNERSHIP.md`, `FEATURE-DISPOSITION-REGISTER.md`. Không lặp lại P0 hoặc dựng authority song song.

ADR cần giữ trong `docs/decisions/` (tất cả đuôi `.md`):

| Boundary | File / quyết định áp dụng |
|---|---|
| Owners | ADR-001-consolidate-ai-into-learning-service, đọc amendment G1: bảy service, assessment vẫn Learning, AI hiện tại không phải AI Quiz cũ |
| Catalog reads | ADR-002-simplify-course-read-architecture: Postgres authoritative, Redis cache-aside, không self-Kafka read model |
| Messaging | ADR-003-narrow-kafka-scope-and-outbox-dlq: ba attempts, hai durable retries 30s; Learning integration DLQ, Payment outbox/requeue; AI recovery riêng |
| Finance | ADR-004-payment-model-reframing-reconciliation, ADR-011-sepay-and-google-oauth-boundaries: Order operational + append-only events, verified receipt/earning/outbox atomic; current manual payout amendment |
| Publishing | ADR-006-course-versioning-and-publish-command: sole publish, immutable published snapshots |
| Learning | ADR-007-enrollment-pinning-and-learner-evidence, ADR-008-assessment-lifecycle-and-grading-engine: version pin, resume khác evidence, deterministic append-only grading |
| Completion/media | ADR-009-completion-decision-certificate-media-contracts, ADR-010-lesson-ai-context-boundary: deterministic completion, Path certificate manifest, minimal PII, transcript optional, same-asset sibling caption overlay, AUTO_CONTEXT excluded |
| Knowledge | ADR-014-retrieval-purpose-and-fixed-policy, ADR-015-unified-claim-level-knowledge-state: fixed snapshots, claim-level deterministic authority |
| Assistance | ADR-018-phase-23-safe-draft-assistance-foundation: hai proposal workflows khác phạm vi, không auto-publish |

ADR-016 chỉ áp dụng khi có evaluation/thesis claim, không tự mở research campaign. Audit có tên ADR cũ: filenames trên và accepted amendments mới nhất ưu tiên. Agent theo `docs/ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md` cùng finalization banner Master Plan: không mở A6/A7/A8/G stages hoặc capacity remediation qua structural refactor. UNKNOWN không redispatch project khác; không learner daily quota; giữ security/provider/human partials.

| WP đã có | State / xử lý tiếp |
|---|---|
| RF-P0-01 | DONE/ACCEPTED: reuse ownership/disposition/contracts/standards |
| RF-P0-02 | DONE/ACCEPTED: frozen rename inventory, không rewrite history/hashes |
| RF-P1-01A | DONE/ACCEPTED: parser-based DB isolation guard, không tạo matcher khác |
| RF-NAME-01 | DONE/ACCEPTED ae8fa2c: sole active catalog tree, giữ logical DB owner `course`, routes/topics/security identities |
| RF-P1-01B | DONE/ACCEPTED 2d3589b: module-cycle guard, architecture CI/conventions |
| RF-P1-02A | DONE/ACCEPTED 5844569: Catalog owner lifecycle và bounded runtime evidence |
| RF-P1-02B | WIP, source review approved, NOT ACCEPTED/NOT COMMITTED; real grant BLOCKED schema drift |

Baseline branch `refactor/nexedu-backend-modularization-20261108`, HEAD `5844569` theo checkpoint. Khi execute kiểm HEAD/status thực tế, không checkout/reset về hash này. WIP Learning phải giữ nguyên: `src/main.ts`, `src/prisma/prisma.service.ts`, `src/dlq/dlq.controller.ts`, `src/lib/{kafka-consumer,dlq-processor,outbox}.ts`, deletion `src/lib/prisma.ts`, bốn existing tests, ba lifecycle tests mới và EXECUTION-STATE. Bảo toàn unrelated AI deletion, `.claude/settings.local.json`, untracked audit và `docs/refactor/`; không stash/clean, không sửa Claude hooks/config, không auto-commit.

RF-P1-02B lịch sử: 7 files/33 tests, configured typecheck và approved source review; build/runtime trước final cleanup correction không phải final runtime PASS. Grant P2021 thiếu `enrollment_entitlement_sources`; fixture đã cleanup, temporary harness đã xóa. Không giả định harness vẫn tồn tại. Không redo accepted foundations.

## 2. Quy trình bắt buộc cho từng WP

Mọi WP dưới đây kế thừa toàn bộ các bước này; ghi ngay tại EXECUTION-STATE, không tạo file WP/phase plan/evidence mới.

- [ ] **Scope/checkpoint:** ghi HEAD, dirty paths, exact symbols/routes/events, import/DI/config/test callers bằng `rg`; chỉ đọc boundary đang đổi, không audit repo lại.
- [ ] **Baseline:** reuse existing characterization/contract tests. Behavior/security bug cần regression RED → GREEN; move thuần dùng existing focused checks, không tạo test chỉ assert đường dẫn mới.
- [ ] **MOVE:** di chuyển nguyên file trước bằng `git mv` khi phù hợp, giữ code/history/comments. **EXTRACT:** chuyển nguyên workflow/policy bodies, không viết lại algorithm hay transaction.
- [ ] **REWIRE:** cập nhật ESM `.js` paths, relative imports/barrels, module imports/providers/exports, injection tokens, worker entrypoints, scripts, fixtures và clients liên quan. Không `forwardRef` để che cycle; một provider owner export, consumers import một chiều. Không duplicate active implementation.
- [ ] **VERIFY:** profile §3 và assertions riêng WP; giữ failure status/retry/idempotency, safe error policy và security/resource ownership. Source review không thay real runtime acceptance.
- [ ] **CLEANUP:** chỉ xóa old implementation khi callers đã chuyển, history/recovery gate đạt. Existing tests chỉ xóa khi obsolete/trùng và coverage còn nguyên. Independent technical review khi hoàn tất implementation theo requesting-code-review; không cần người thật đóng vai learner.
- [ ] **Handoff:** `WP-ID | state | HEAD + dirty paths | symbol/route map | commands/exit/count/skips | nonsecret target/source version | fixture IDs/cleanup | review | next exact action | rollback`. Nếu ngắt giữa chừng ghi registration/provider nào còn active. Phiên sau đọc entry này và diff, không restart phase.

**Interfaces:** application service names bên dưới là internal TO-BE. Parameters/return types lấy từ DTO/shared types và method nguồn; controller map actor/input/default/null/status/body và Request/Response ra khỏi application. Giữ exported method names khi move; không phát minh wire contracts. Dùng existing Prisma transaction type, truyền context rõ, không cross-owner client. Controller giữ request guards; application giữ resource authorization.

**TO-BE:** Catalog/Learning dùng `src/modules/<feature>/{api,application,domain,infrastructure}` chỉ tạo layer thực sự cần; owner database/messaging/clients/jobs ở `src/infrastructure/`. P4–P6 giữ module tốt hiện hữu, chỉ thêm application services cần thiết, không di chuyển toàn bộ để đồng nhất hình thức.

**Rollback R (mọi WP):** scoped revert task-owned code/import/DI/config, hoặc scoped commit revert nếu commit đã được authorize riêng. Không restore toàn file chứa mixed WIP, không reset/stash/clean. Drain workers trước đổi code, không dual-run owners. Giữ schema/history/receipts/evidence; rollback source không tự undo financial/learning effects. Cleanup chỉ run-owned fixtures. Các WP nêu ngoại lệ recovery riêng.

## 3. Verification profiles và data safety

Các commands là cho implementation tương lai; **không chạy trong planning**. Root cwd trừ khi ghi khác. Windows dùng `pnpm.cmd`.

**S(owner, selectors):** `pnpm.cmd exec vitest run <exact paths>`; `pnpm.cmd exec tsc -p services/<owner>-service/tsconfig.json --noEmit`; `pnpm.cmd exec vitest run tests/architecture`; `git diff --check`. Các `test/<area>` dưới đây là area hiện có trong owner, phải expand thành selectors thực tế trong checkpoint trước chạy, không ngầm chạy workspace. Missing suite thì mở rộng regression suite gần nhất, không tạo hàng loạt test files.

**B(owner):** `pnpm.cmd --filter @lms/<owner>-service build` tại lifecycle/phase gate, không full rebuild mỗi move. Learning TS hiện exclude `src/assessment/**/*`; RF-P1-04 phải khôi phục coverage, không gọi current configured typecheck là toàn Learning PASS.

**D(owner):** trước mutation `node scripts/assert-development-env.mjs --service <logical-owner> --connect`. Chính process dùng `node scripts/with-development-database.mjs --service <logical-owner> -- <command>`; Catalog logical owner vẫn `course`. Multi-owner tests verify từng target trong process/service thật. Không in URLs/credentials. Guard, DB name hay readyz đơn lẻ không đủ acceptance.

**I:** real HTTP/Kong, đúng Development DB/service/Kafka/Redis thuộc boundary, bounded fixture IDs ghi trước mutation, cleanup owner API/lifecycle chỉ dữ liệu run tạo. Không SQLite/in-memory/mock/new container DB/new stack để lấy integration PASS. Unit mocks hợp lệ nhưng phải ghi unit-only. Reuse stable development identities, `pnpm.cmd dev:seed:accounts` chỉ khi cần và sau target guard, không whole-DB reseed/reset. Không provider/real-money call implicit.

**E:** existing Playwright specs qua `pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts <spec paths>`; creator specs dùng `tests/e2e/playwright.creator.config.ts` theo fixture/config hiện hữu. Đọc setup/mutation scope trước chạy. Playwright MCP cho UI/network/console smoke, không ad-hoc browser runner. Provider-dispatching journeys phải tách khỏi default structural run khi frozen/chưa có authority.

**Review focus chung:** wrong actor/inactive credential/internal scope; duplicate/reordered delivery và uncertain shutdown; immutable/pinned versions/caption provenance/certificate PII; mixed-source entitlement/refund/payout; raw error/secret disclosure. Bổ sung assertion ở owner suite tương ứng, không log raw payload/request/OTP/provider exceptions. Human usefulness/workload/WTP không suy từ synthetic scenarios.

## 4. P1 còn lại — unblock và foundations

### RF-P1-02M — Learning Development migration gate

**Depends:** RF-P1-02A accepted. **State:** PLANNED, được user cho phép ở implementation. **Files:** `services/learning-service/prisma/migrations/20261027102000_creator_path_entitlement_sources/migration.sql`, `prisma/schema.prisma` để đối chiếu, không sửa SQL.

- [ ] D(learning), kiểm privately target hiện tại, migration history/checksums/pending list và dependencies của `enrollments`. Nếu có pending migration ngoài đúng migration này hoặc partial objects: stop, báo dependency, không deploy-all.
- [ ] Read-only before counts/schema: `enrollments`, historical/outbox state; hai tables mới chưa tồn tại hoặc state được giải thích. SQL giữ `order_id` nullable, tạo `enrollment_entitlement_sources`, `creator_path_enrollment_manifests`, FK/indexes; không backfill/drop dữ liệu.
- [ ] Từ `services/learning-service`, chạy guarded `pnpm.cmd exec prisma migrate status`, rồi existing `pnpm.cmd run prisma:migrate:deploy` chỉ sau kiểm wrapper đúng target và pending list chỉ migration được authorize. Không `db push`, reset, fake resolve, migrate Production.
- [ ] Verify migration record applied, nullability, hai tables/FK/unique indexes và before/after historical counts. Record nonsecret identity, exit codes; nếu fail/lock/partial DDL inspect exact state trước recovery, không retry mù.

**Acceptance:** correct approved target, no existing data loss, exact migration applied, schema prerequisites cho grant đạt. **Rollback:** giữ additive schema, rollback code nếu cần; không drop new tables hoặc SET NOT NULL sau grants. Partial migration repair cần bounded recovery riêng được duyệt, không tự mark applied.

### RF-P1-02B — Resume approved Learning WIP

**Depends:** RF-P1-02M. **State:** WIP/BLOCKED chờ schema. **Files:** WIP liệt kê §1, không implement lại.

- [ ] Giữ correction retain consumer/producer handles đến khi cleanup confirmed; stop tiếp theo retry consumer trước producer, không replacement start khi chưa drain.
- [ ] S với `services/learning-service/test/lib/{outbox-worker.lifecycle,kafka-consumer.lifecycle,dlq-processor.lifecycle,kafka-consumer,creator-path-kafka-consumer,outbox}.test.ts` và `test/dlq/dlq.controller.test.ts`; B final source sau correction.
- [ ] D + I real grant/duplicate/refund/restore, HTTP/process startup/drain, failed-startup cleanup/retry và rejected outbox batch. Reuse persistent suites, thêm bounded real-process case vào existing integration ownership thay tạo hạ tầng/harness song song.
- [ ] Chứng minh same owner client, outbox/fixture cleanup, no orphan worker/pool; record OS-delivered signal riêng nếu platform chưa verify. Review final evidence rồi mới accept.

**Acceptance:** không thay domain/transaction bodies, real handler gate đạt, fresh counts không thay bằng historical 33. **Rollback:** R; giữ schema mới, không khôi phục singleton chỉ để vượt test.

### RF-P1-02C — Payment lifecycle

**Depends:** RF-P1-02B. **Files:** `services/payment-service/src/{main.ts,prisma/,lib/prisma.ts,lib/kafka-consumer.ts,lib/outbox.ts,lib/notification-outbox.ts,lib/earnings-service.ts}` cùng actual worker callers.

- [ ] Inject owner Prisma client/context theo accepted Catalog/Learning pattern, move messaging khi cần; giữ transaction bodies, stop intake → drain handler/retry → disconnect.
- [ ] Rewire HTTP/worker/DLQ/reconciliation callers, chỉ xóa procedural singleton sau zero caller scan; không tạo second client vì test.
- [ ] S existing Payment `test/lib`/worker suites, thêm failed disconnect/retry regression vào suite hiện có; B + D(payment) + I bounded duplicate outbox/requeue/start-stop, không provider call.

**Acceptance:** một managed lifecycle/process, pending operation không bị đóng pool, no duplicate event effect. **Rollback:** R, drain trước rollback.

### RF-P1-03 — API/error/log/env conventions có compatibility

**Depends:** RF-P1-02B/C. **Files:** `packages/{nestjs-common,logger,env-validator}/src`, seven owner `src/main.ts`, existing `common/filters` và request guards.

- [ ] Reuse shared envelope/guard/filter/env loader; ghi exact raw-body webhook/stream/download exceptions tại checkpoint. Chỉ unify helper khi semantics giống, không ép protocol-specific response thành envelope.
- [ ] Bổ sung missing safe logging/filter wiring bằng existing components, allowlist/redact metadata, giữ failure status/correlation, không bật jobs/providers mới.
- [ ] Existing package/owner filter tests: malicious/raw provider error không ra API/browser logs, missing internal secret/inactive actor denied, existing response/status unchanged; compile affected owners.

**Acceptance:** consistent boundary, no disclosure, không đổi API semantics. **Rollback:** R từng consumer.

### RF-P1-04 — Type/Prisma/lint/architecture CI foundation

**Depends:** RF-P1-03. **Files:** owner `tsconfig.json`, existing ESLint config/package scripts, `.github/workflows/backend-architecture.yml`, `tests/architecture/`.

- [ ] Khôi phục Learning assessment compiler coverage bằng narrow typed fixes, không remove tests/skip/exclude để PASS. Không sửa behavior để hết type error.
- [ ] Reuse TypeScript parser guards hiện có cho imports/cycles, thêm baseline-first checks cần thiết; Prisma validate bảy schemas, scoped ESLint bằng installed tools. Narrow existing exceptions có owner/revisit, chặn new violations.
- [ ] Verify exact CI commands typecheck bảy owner, assessment included, schema validation và architecture suite. Baseline failure ghi riêng path/gate, không gọi whole backend green khi coverage thiếu.

**Acceptance:** foundations bảo vệ P2/P3 thật, không broad allowlist hoặc install framework. **Rollback:** R config/guard delta.

## 5. P2 — Catalog deep modular refactor

Mọi path dưới đây tương đối `services/catalog-service/src/`; tests tương đối `services/catalog-service/test/`. Mỗi WP áp dụng §2, S và R. Mỗi bước route move phải chỉ có một controller registration active.

### RF-C-01A — Course management/read boundary

**Depends:** RF-P1-04. **Files/TO-BE:** `course/` → `modules/course/{api,application,domain}`; `category/`, `instructor/` → modules tương ứng. Create `application/course-query.service.ts`, `course-management.service.ts`.

- [ ] Move module files nguyên; extract list/detail/create/update/archive bodies khỏi `course.controller.ts`, reuse `course-authoring-command.ts` và `public-course-visibility.ts`. Controller giữ actor/DTO/status/envelope.
- [ ] Rewire `app.module.ts` và category/instructor imports; không để business SQL/Tx trong các methods đã chuyển.
- [ ] Existing course/category/instructor suites + I bounded read/draft mutation: cross-owner/inactive deny, generic status=PUBLISHED reject, public visibility/count/pagination unchanged.

**Acceptance:** course read/management chỉ một application implementation, exact contracts giữ nguyên. **Rollback:** R.

### RF-C-01B — Curriculum draft operations

**Depends:** RF-C-01A. **Files/TO-BE:** `chapter/`, `lesson/`, `course/course-authoring-command.ts`, `course/course-version.validator.ts` → `modules/curriculum/{api,application,domain}` theo actual policy ownership; create ChapterService/LessonService cho controller bodies.

- [ ] Move chapter/lesson, extract create/update/reorder/delete cùng lock/transaction bodies. Shared authoring policy export từ owner đúng, không controller-to-controller hay circular Course↔Curriculum.
- [ ] Rewire Course draft callers/fixtures. Test existing chapter/lesson/authoring suites: DRAFT edit được, published child immutable, stale revision conflict, chapter order và media refs giữ nguyên.

**Acceptance:** controller transport only, no new cycle, atomic draft semantics. **Rollback:** R.

### RF-C-02A — Sole publish/preflight/snapshot

**Depends:** RF-C-01B. **Files/TO-BE:** `course/{course-version.service,creator-review.service}.ts`, publish/preflight methods `course.controller.ts` → `modules/course/application/course-publish.service.ts`, deterministic policies ở domain.

- [ ] Extract nguyên readiness/credential/transaction/snapshot bodies, reuse CourseVersionService. External/internal publish cùng owner command, không copy policy sang review.
- [ ] Existing publish/version suites + E `creator/creator-published-price-version.spec.ts`, `creator-course-isolation.spec.ts`; I duplicate publish, inactive/revoked credential deny, old version immutable.
- [ ] Assert VIDEO không transcript vẫn publish khi other requirements đủ; chỉ approved verbatim được snapshot, không biến AUTO_CONTEXT thành transcript.

**Acceptance:** sole idempotent publish, exact snapshot/price/permission. **Rollback:** R; published data không edit/delete để rollback.

### RF-C-02B — Creator Skill/Path separation

**Depends:** RF-C-02A. **Files/TO-BE:** `course/creator-learning-path.*`, `creator-skill-composition.ts`, `creator-workflow-command.ts` → `modules/creator-path` và Course domain policies.

- [ ] Move Path controller/service/module, giữ review Path tách Creator self-publish Course/Skill; giữ provenance/revision/fingerprint/pricing snapshots.
- [ ] Existing Path/Skill suites, E `creator/creator-learning-path-workflow.spec.ts`, `creator-version-access.spec.ts`: entitlement độc lập, paid Skill không nhập free Course trái rule, historical revision reads đúng.

**Acceptance:** không biến Creator Skill/Path thành canonical model, không đổi access rights. **Rollback:** R, giữ revisions/manifests.

### RF-C-02C — Assistance workflows

**Depends:** RF-C-02A. **Files/TO-BE:** `draft-assistance/`, `course/creator-metadata-assistance*`, `creator-metadata-generation.ts` → `modules/creator-assistance`, hai workflow/export boundaries riêng.

- [ ] Move nguyên proposal code, không gộp DraftAssistanceProposal/CourseMetadataProposal, không autoapply/publish. Giữ disabled/provider flags.
- [ ] Frozen schema/M5 runner imports dùng exact-importer resolver đã có nếu move đụng paths; không edit frozen runners/fixtures/hashes.
- [ ] `test/draft-assistance`, metadata suites, root `tests/tooling/m5-benchmark.test.ts`, `m5-recovery.test.ts`: explicit review/apply/CAS, disabled failure safe. Không provider call.

**Acceptance:** proposals/history và frozen artifacts giữ nguyên, no hidden publish effect. **Rollback:** R.

### RF-C-03A — Canonical roadmap catalog

**Depends:** RF-C-02B. **Files/TO-BE:** `roadmap/roadmap.*`, canonical readers trong `catalog/` → `modules/roadmap-catalog/{api,application,domain}`.

- [ ] Move canonical state/revision/publish operations trước readers; isolate legacy adapter, không republish dataset để đổi cấu trúc.
- [ ] `test/roadmap/roadmap.service.test.ts`, `roadmap.controller.test.ts`, relevant catalog suites; I public published-only, stale CAS conflict, reviewer/editor separation, stable IDs/fingerprint unchanged.

**Acceptance:** canonical authority một nơi, no legacy model promotion. **Rollback:** R.

### RF-C-03B — Editorial/resource mapping

**Depends:** RF-C-03A. **Files/TO-BE:** `roadmap/creator-item-mapping.*`, `creator-resource*`, `knowledge/resource-mapping*` → `modules/editorial-mapping`.

- [ ] Move resolver/contracts/service, export typed query tới roadmap/discovery; KnowledgeResourceMapping compatibility adapter giữ historical reads, không drop table.
- [ ] `test/roadmap/{creator-item-mapping,creator-resource-resolution,premium-resource-resolution}.test.ts`; root `tests/integration/{knowledge-resource-mapping-runtime,creator-resource-runtime}.test.ts`; ownership/review/CAS và paid access denial.

**Acceptance:** mapping decision owner giữ nguyên, canonical/Creator separation. **Rollback:** R.

### RF-C-03C — Discovery/cache

**Depends:** RF-C-03B. **Files/TO-BE:** `discovery/` → `modules/discovery`; cache helper vào `infrastructure/cache` nếu thực sự dùng chung owner.

- [ ] Move nguyên PublicDiscovery services; tách canonical query và legacy published compatibility trong V2. Giữ ranking/pagination/count; N+1 chỉ optimize khi có evidence, không viết lại query pipeline.
- [ ] Chốt existing key builder/invalidation; mismatch chỉ sửa sau regression RED. `test/discovery` + I real Redis mutation→read đúng invalidation, outage fallback Postgres, legacy result không mất trước culling.

**Acceptance:** cache-aside đúng, không self-Kafka rebuild. **Rollback:** R; không flush toàn Redis.

### RF-C-03D — Internal Course/manifests

**Depends:** RF-C-03C. **Files/TO-BE:** course/curriculum/manifest/media-binding methods `internal/internal.controller.ts` → `modules/internal/api`, `application/internal-course-query.service.ts`.

- [ ] Extract `getCourseByIdInternal`, `getCourseVersionInternal`, `getCourseCurriculumInternal`, `getCourseVersionResourceManifest`, `getCreatorResourceManifest` và asset binding queries; keep scopes/status/null payload.
- [ ] Internal imports Course/Curriculum exports, không reverse cycle. Existing internal suites + I Learning/Payment/Media consumers nhận same version/manifest; wrong internal secret/scope/binding denied.

**Acceptance:** internal controller không SQL/orchestration, backward-compatible wire payload. **Rollback:** R.

### RF-C-03E — Transcript/preview/jobs

**Depends:** RF-C-03D. **Files/TO-BE:** transcript/context/preview methods trong internal controller, `transcription/`, `technology/` → `modules/transcription`, `modules/technology`, job bootstrap ở `infrastructure/jobs`.

- [ ] Extract TranscriptQueryService/TranscriptCommandService/PreviewAccessService, reuse `lib/lesson-ai-context.ts`, `transcript-context.ts`; internal và authenticated transport riêng.
- [ ] Move jobs nguyên opt-in/lifecycle, preserve provider intent/quota/journal cleanup, không bật STT/ingestion mới.
- [ ] Existing internal/transcription suites, technology startup tests; I same stable lesson+same non-null media asset sibling overlay only, exact-version precedence, AUTO_CONTEXT excluded, private binding denied; B and stop/drain không provider dispatch.

**Acceptance:** captions provenance/language/access và optional transcript policy giữ nguyên. **Rollback:** R; không replay UNKNOWN job.

### RF-C-03F — Admin/reconciliation/infrastructure closure

**Depends:** RF-C-03E, RF-C-02C. **Files/TO-BE:** `admin/`, `reconciliation/` → modules; `prisma/`, `notification-outbox/`, `workers/`, actual `lib` clients → `infrastructure/{database,messaging,jobs,clients}`.

- [ ] Move accepted P1 lifecycle cuối, không rewrite; update standalone worker entrypoint/scripts. Extract remaining Admin controller transactions vào application service, guards giữ nguyên.
- [ ] Existing admin/reconciliation/lib tests, S+B; I Kong compatibility và single active catalog runtime/process/consumer sau rename, replay ownership/denial, clean drain.

**Acceptance:** rename runtime gate không chỉ source-only, no duplicate owner/pool/job. **Rollback:** R, không dual-run Course/Catalog.

### RF-C-04A — Dead messaging culling

**Depends:** RF-C-03F. **Files:** `dlq/`, `lib/kafka-producer.ts`, retired read-model references, app registration/config/scripts.

- [ ] Trace internal replay callers và FailedEvent/history readers; remove proven zero-caller producer/worker. Legacy DLQ còn obligation giữ bounded compat, không redirect writes sai owner.
- [ ] Root `tests/architecture/kafka-contracts.test.ts`, relevant replay suites+B; I integration replay vẫn Learning, no phantom jobs/topics; retain FailedEvent schema/rows/migrations.

**Acceptance:** mỗi removed symbol/topic có caller proof trong disposition/checkpoint. **Rollback:** R restore registrations, không recreate data.

### RF-C-04B — Catalog legacy retirement/phase gate

**Depends:** RF-C-04A. **Files:** `foundation/`, `goal-pack/`, old `catalog/knowledge` segments; retain `modules/legacy-compat` chỉ khi cần.

- [ ] Per candidate dùng approved disposition và route/caller/history gate: Web/Kong/internal/scripts/seeds/deep links/workers/historical access. Stop new writes chỉ khi approval cho behavior đó; switch readers bằng exact semantic adapter trước deletion.
- [ ] Remove implementation/obsolete tests sau replacement verify; candidate chưa approval hoặc external caller unknown giữ explicit compat. Không xóa hai proposal workflows ADR-018, không drop schema.
- [ ] Foundation/catalog/knowledge/discovery/manifest regressions, B + I publish/Creator Path/roadmap contracts; ghi map implemented, culling proofs và exceptions trong existing docs/checkpoint.

**Acceptance:** P2 deep boundaries đạt, freeze Catalog contract cho P3; culling chưa được duyệt ghi pending, không claim retired hết. **Rollback:** R.

## 6. P3 — Learning deep modular refactor

Paths tương đối `services/learning-service/src/`, tests dưới owner. Tất cả dùng §2/S/R. Thứ tự dưới đây là mặc định, không song song edits cùng LearningController.

### RF-L-01A — Resume/progress/evidence - DEFERRED (deep implementation)

**Depends:** RF-C-04B. **Files/TO-BE:** `learning/learning.controller.ts`, `lesson-evidence.ts`, `lesson-context-access.ts` → `modules/progress-evidence/{api,application,domain}`; create ResumeService/CompletionEvidenceService.

- [ ] Move policies, extract nguyên operation bodies/Tx; controller chỉ transport, resource checks vẫn application. Resume state không biến thành evidence.
- [ ] Existing learning/evidence suites, E `core-learning-journey.spec.ts`; I client completed=true không cấp evidence, duplicate evidence idempotent, pinned denominator unchanged, wrong learner/lesson denied.

**Acceptance:** no SQL/Tx ở converted controller, append-only evidence. **Rollback:** R.

### RF-L-01B — Completion/certificates - DEFERRED (deep implementation)

**Depends:** RF-L-01A. **Files/TO-BE:** `learning/completion*`, certificate methods LearningController → `modules/completion-certificates`; reuse CompletionService/evaluator, create CertificateService.

- [ ] Move evaluator/service nguyên, all triggers qua same evaluator export; extract Course/Path issue/revoke/verify/list workflows, không Course/AI sở hữu decision.
- [ ] Existing completion/certificate suites + I real DB: quiz/lesson event order cùng fingerprint, reconcile idempotent, revoked/public minimal PII, Path exact immutable manifest decisions, no percentage/self-check certificate.

**Acceptance:** deterministic authority/history giữ nguyên. **Rollback:** R, không delete decisions/certificates.

### RF-L-01C — Q&A/FAQ/practice/reports - DEFERRED (deep implementation)

**Depends:** RF-L-01B. **Files/TO-BE:** QA/report/practice methods LearningController, `learner-report.ts`, `coach/` → `modules/qa-faq`, `modules/creator-reporting`, `modules/practice`.

- [ ] Extract QaService/FaqService/CreatorReportQueryService, move coach intact, reuse enrichment helpers. Q&A không đi theo Community removal.
- [ ] Existing QA/practice/report tests; E `creator/creator-qa-faq-workflow.spec.ts`; paid support terms/free opt-out preserved, wrong actor denied, no invented SLA or human workload claim.

**Acceptance:** LearningController chỉ còn chưa chuyển methods, từng extracted route contract unchanged. **Rollback:** R.

### RF-L-02A — Grant entitlement single owner command - DEFERRED (deep implementation)

**Depends:** RF-L-01C. **Files/TO-BE:** `enrollment/`, grant paths `lib/kafka-consumer.ts` → `modules/enrollment/application/grant-entitlement.service.ts`.

- [ ] Extract current HTTP/Kafka grant bodies sang command dùng explicit Prisma/transaction context; published version/manifest validation và source uniqueness giữ nguyên, adapters không duplicate business rules.
- [ ] `test/enrollment`, `test/lib/{kafka-consumer,creator-path-kafka-consumer}.test.ts`; D+I free/paid/path grant/duplicate, same key different hash conflict, pinned version, atomic outbox/source records.

**Acceptance:** single grant workflow, no distributed transaction hoặc cross-owner SQL. **Rollback:** R; không repin existing enrollment.

### RF-L-02B — Revoke/restore/refund eligibility - DEFERRED (deep implementation)

**Depends:** RF-L-02A. **Files/TO-BE:** consumer revoke/restore và internal LearningController methods → enrollment application `{revoke-entitlement,restore-entitlement,refund-eligibility}.service.ts`.

- [ ] Move current native bodies, HTTP/Kafka call same command; preserve receipts/manifest/version and multiple entitlement sources.
- [ ] Same enrollment/Kafka/reconciliation suites + I duplicate refund/restore, unrelated active source giữ access, restore exact pin, delayed/reordered event, rollback failure không orphan outbox.

**Acceptance:** financial fact không trực tiếp thay owner authority, no fake success/bypass missing source. **Rollback:** R.

### RF-L-03A — Assessment lifecycle/grading - DEFERRED (deep implementation)

**Depends:** RF-L-02B, RF-P1-04. **Files/TO-BE:** `assessment/` → `modules/assessment/{api,application,domain}`.

- [ ] Move authoring/attempt/deterministic-grading services intact, extract controller orchestration còn lại; export grading outcome tới completion, không reverse controller dependency.
- [ ] `test/assessment/{assessment.service,assessment-attempt.service,deterministic-grading,assessment-authoring-http}.test.ts`, S+B includes assessment; autosave CAS/submit once, no early answer-key leak, append-only superseding regrade, completion converges.

**Acceptance:** grading native deterministic Learning, complete compiler coverage. **Rollback:** R, retain attempts/decisions.

### RF-L-03B — PersonalRoadmap/CAS/history - DEFERRED (deep implementation)

**Depends:** RF-L-03A. **Files/TO-BE:** `roadmap/` → `modules/roadmap-progress`.

- [ ] Move command/policy/progress/structure services intact; extract controller orchestration, export owner operations for AgentOwner. Preserve owner locks/CAS/normalized-name conflict/archive/restore/undo/shared IDs.
- [ ] Existing roadmap suites; root `tests/integration/{personal-roadmap-runtime,roadmap-learner-runtime}.test.ts`: stale CAS/name conflict, undo retains history, cross-owner denied, progress không mastery.

**Acceptance:** no new duplicate native write command. **Rollback:** R.

### RF-L-03C — Knowledge/retrieval merge - DEFERRED (deep implementation)

**Depends:** RF-L-03B. **Files/TO-BE:** `foundation/`, `knowledge/`, coach dependencies → `modules/knowledge-retrieval`, legacy goal/path compatibility riêng khi cần.

- [ ] Move knowledge-state/retrieval-policy/definition/practice snapshots trước consumers; roadmap/coach import active exports, bỏ duplicate glue sau rewire.
- [ ] Existing knowledge/foundation suites; root `tests/integration/{knowledge-foundation-runtime,knowledge-learning-runtime}.test.ts`: fixed attempt snapshots, reproducible retrieval/claim history, no AI/self-report mastery. Existing corpus/timeouts ghi named limitations, không skip để PASS.

**Acceptance:** authority/history preserved, no wholesale evaluation rerun nếu không đổi policy. **Rollback:** R, không rewrite old snapshots.

### RF-L-04A — AgentOwner G0 detachment - DEFERRED (deep implementation)

**Depends:** RF-L-03B. **Files/TO-BE:** `agent-owner/`, `agent-facade/`; actual imported context/proof/error/types từ `learning-companion/`, `learning-operator/` → `modules/agent-owner/{application,domain}`, `modules/agent-facade`.

- [ ] Follow actual imports, move only live helpers (context resolver/proof/error/types/policies), giữ names/signatures. Rewire toàn owner/facade imports trước xóa G0.
- [ ] `test/agent-owner`, `test/agent-facade`; I real native command: wrong confirmation/fence denied, duplicate receipt same effect, unknown readback no redispatch; no provider call.

**Acceptance:** active owner không import retired tree, façade/scopes unchanged. **Rollback:** R, retain receipts/proofs/task histories.

### RF-L-04B — G0 runtime culling - DEFERRED (deep implementation)

**Depends:** RF-L-04A, RF-L-03C. **Files:** `learning-companion/`, `learning-operator/`, `ai/`, `measurement/` nếu thực sự tồn tại.

- [ ] Trace scripts/tests/dynamic imports, remove proven unwired controllers/providers/runtime/helpers sau detachment; move valuable regression tests sang owner active, obsolete tests removal cần coverage proof.
- [ ] B + agent suites + static no import into removed tree; current remote facade/recovery giữ nguyên. Missing directory là N/A, không tạo lại. Không schema cleanup AI residue, không rewrite frozen artifacts.

**Acceptance:** no active G0 dependency, protected history DATA-RETAIN. **Rollback:** R exact removed source.

### RF-L-04C — Community removal gate, Career KEEP - DEFERRED (deep implementation)

**Depends:** RF-L-04B, RF-L-01C. **Files/TO-BE:** `community/`, `career-intelligence/`, app registration, related Web/Kong callers khi authorized → `modules/career-intelligence`, bounded community compat/removal.

- [ ] Move Career intact, không retire CV/JD/trend/radar theo suy luận. Community per-route trace Q&A/moderation/appeals/deep links/history; approval pending giữ truthful retirement/compat contract, không coi candidate là approval.
- [ ] Existing community policy/retirement + career suites; root `tests/integration/career-intelligence-runtime.test.ts`; Q&A còn hoạt động, current career behavior retained.

**Acceptance:** structural work không blocked bởi Career product decision; chưa approved removal ghi pending. **Rollback:** R, no history deletion.

### RF-L-05 — Messaging/DLQ/ops and Learning gate - DEFERRED (deep implementation)

**Depends:** RF-L-04C, RF-L-02B. **Files/TO-BE:** `dlq/`, `reconciliation/`, `lib/{dlq-processor,kafka-consumer,outbox}.ts`, `prisma/`, metrics/observability, actual clients → infrastructure và `modules/integration-recovery`/observability.

- [ ] Transport delivery/replay delegates owner commands; move lifecycle nguyên accepted P1 corrections. Metrics/research scripts paths rewired, không mở evaluation campaign.
- [ ] Existing DLQ/reconciliation/lifecycle suites+B; D+I real three attempts/two durable 30s delays, persisted handoff trước commit offset, owner-scoped replay once, restart leaves pending retry, no extra pool.

**Acceptance:** P3 deep controller/service boundaries và history contracts đạt, freeze entitlement + AgentOwner protocol cho P4/P5. **Rollback:** R, no queue purge/offset reset.

## 7. P4 — AI simple decomposition, giữ runtime đã hoạt động

Paths tương đối `services/ai-service/src/`; giữ `agent-core`, `capabilities`, `integrations`, `infrastructure` hiện có, không ép rebuild module tree.

### RF-AI-01A — Companion lifecycle/read orchestration - DEFERRED (deep implementation)

**Depends:** RF-L-04A, RF-L-05. **Files:** `learning-companion/companion.service.ts`, existing `companion-read-journal.ts`, `companion-read-continuity.ts`, `companion-composition.ts`; create conversation lifecycle/read application services trong module hiện có.

- [ ] Extract nguyên lifecycle/lease/read orchestration, reuse journal/composition helpers; top-level CompanionService delegates, không parser/provider rewrite hay abstraction framework.
- [ ] Existing AI Companion tests, S+B: resume/lease/fence/cancel/read continuity/citations, usage intent trước dispatch; mocked provider chỉ unit evidence. No live probe dưới Agent freeze.

**Acceptance:** same state machine/journal semantics, orchestration dễ đọc; provider PARTIAL giữ nguyên. **Rollback:** R, no replay UNKNOWN.

### RF-AI-01B — Practice/attachment/Operator boundaries - DEFERRED (deep implementation)

**Depends:** RF-AI-01A. **Files:** current practice/grounding helpers, `integrations/media/`, `learning-operator/`, `agent-core/`.

- [ ] Extract remaining mixed attachment/practice workflows nếu còn trong God service; reuse remote owner boundary, runner/task view/protocol. Remove duplicate glue chỉ sau caller migration, không tạo recovery engine khác hoặc đổi budgets/provider selection.
- [ ] Existing Companion/Operator/agent-core suites: exact preview/confirm/cancel/native proof/readback, duplicate execution/lease expiry/UNKNOWN recovery; no provider calls.

**Acceptance:** AI không viết owner DB/grade/publish, no double effect/dispatch. **Rollback:** R.

### RF-AI-02 — AI technical convention gate - DEFERRED (deep implementation)

**Depends:** RF-AI-01B, RF-P1-03. **Files:** `main.ts`, config/health/controllers, existing infrastructure/prisma and filter wiring.

- [ ] Apply existing safe diagnostics/DTO boundary nơi thiếu; preserve current enabled modes/provider registry/quota/project-pinned journals. Không schema/key/capacity changes.
- [ ] S+B, local owner-contract HTTP safe-unavailable, no cross-owner DB imports/unowned pool/consumer; frozen provider acceptance ghi NOT VERIFIED/PARTIAL, không test đó để auto-open Agent stages.

**Acceptance:** bounded structural AI acceptance, independent provider/security status unchanged. **Rollback:** R.

## 8. P5 — Payment vừa đủ, ưu tiên transaction safety

Paths tương đối `services/payment-service/src/`; reuse modules hiện có, không dựng ledger/event-sourcing framework.

### RF-PAY-01A — Order/quote/checkout/refund service - DEFERRED (deep implementation)

**Depends:** RF-L-05, RF-P1-02C. **Files:** `order/order.controller.ts`, `lib/commercial-policy.ts`, course client → `order/order.service.ts` application workflow.

- [ ] Extract quote/create/read/refund bodies unchanged; module injects service, không command-per-endpoint boilerplate. Preserve exact VND/quote freshness/version-price snapshot/ownership/idempotency.
- [ ] Existing order/lib/refund suites + D/I bounded synthetic fixtures: stale quote/wrong owner denied, same-key payload mismatch conflict, repeated refund consistent, no provider money.

**Acceptance:** OrderEvent append-only, no controller transaction. **Rollback:** R, retain financial facts.

### RF-PAY-01B — SePay verified completion - DEFERRED (deep implementation)

**Depends:** RF-PAY-01A. **Files:** `sepay/`, related order webhook helpers → `sepay/sepay-webhook.service.ts`.

- [ ] Raw bytes remain transport, extract signature/receipt/audit/complete transaction unchanged. Receipt+Order+earning hold+OrderEvent+outbox atomic trong Payment, minimal webhook acknowledgement giữ nguyên.
- [ ] Existing webhook/config suites + root `tests/architecture/sepay-gateway-contract.test.ts`; wrong signature/account/amount/mode fail closed, duplicate receipt one effect, Tx failure rollback. Synthetic Test Mode không real-provider evidence.

**Acceptance:** webhook-only verified completion; no weakening timestamp/raw-body checks. **Rollback:** R; không delete receipt để retry.

### RF-PAY-01C — Earnings/payout/reconciliation/recovery gate - DEFERRED (deep implementation)

**Depends:** RF-PAY-01B. **Files:** `earnings/`, `payout/`, `reconciliation/`, `dlq-replay/`, `event-history/`, `lib/earnings-service.ts` → application services trong existing modules.

- [ ] Reuse algorithms, inject thay hollow/manual wiring, extract controller bodies. Seven-day hold/FIFO partial allocations/bank snapshot/current manual approval attestation/legacy reference confirmation giữ nguyên.
- [ ] Existing Payment suites một lần phase gate+B; I concurrent payout conflict, rejection own reservation only, repeated settlement idempotent, absent earning repair versus mismatch investigation, Payment requeue không Learning replay. Finance E2E ở P8.

**Acceptance:** transaction/audit/receipt ownership rõ, no duplicate payout/notification. **Rollback:** R; synthetic settlement flags không lưu normal ENV.

## 9. P6 — Auth / Media / Notification targeted streams

Các streams độc lập có thể xen kẽ nhưng không tự authorize parallel agents. Auth email phụ thuộc Notification mail boundary; thực thi Notification trước Auth email nếu cần.

### RF-AUTH-01A — Creator DI/Support duplication - DEFERRED (deep implementation)

**Depends:** RF-P1-03. **Files:** `services/auth-service/src/auth/{auth.module,creator-access.service}.ts`, `instructor-request/`, `admin/admin.service.ts`, `support/`.

- [ ] Export một CreatorAccessService từ AuthModule, consumer imports thay redeclare/manual new. Reuse SupportService workflows cho Admin thay copy query/enrichment/reply logic.
- [ ] Existing creator/application/support/guard suites; module boot one provider, inactive denial, credential transitions, admin/user reply authorization; giữ instructor-request/creator-applications compatibility routes.

**Acceptance:** no duplicated singleton/policy, no FK/schema migration chỉ để refactor. **Rollback:** R.

### RF-AUTH-01B — AuthService split workflows - DEFERRED (deep implementation)

**Depends:** RF-AUTH-01A. **Files:** auth service/email verification/Admin service → `auth/{session,google-oauth,account-profile}.service.ts` trong same module.

- [ ] Extract nguyên OAuth/session/profile bodies, AuthService giữ facade compatibility; preserve state/PKCE/nonce/handoff/refresh family revoke/media avatar binding.
- [ ] Existing Auth suites, E `authentication-lifecycle.spec.ts`: replay handoff fail, reused refresh revokes family, inactive denied, cross-owner avatar denied; Admin hỗ trợ shared workflow ở WP trước.

**Acceptance:** simple focused services, no rewrite authentication algorithm. **Rollback:** R, retain session/security audit.

### RF-AUTH-01C — OTP/reset/invitation delivery boundary - DEFERRED (deep implementation)

**Depends:** RF-AUTH-01B, RF-NOTIF-01B. **Files:** email verification/reset dispatch, creator-invitation-outbox, notification-outbox của Auth.

- [ ] Reuse current durable delivery where compatible. Loại loss-risk fire-and-forget chỉ sau focused RED và existing persistence support; không ngầm đổi OTP expiry/response success semantics hoặc tự tạo migration. Nếu cần schema mới, dừng phần đó nêu approval/dependency cụ thể.
- [ ] Hai outboxes có thể giữ nếu state semantics khác, không universal engine. Existing OTP/reset/invitation/outbox tests + I real Notification boundary với approved sink: timeout/retry, no duplicate OTP/intents, no secrets/log leaks, drain an toàn.

**Acceptance:** delivery contract/fail-closed preserved; SMTP mock không delivery PASS. **Rollback:** R, không blindly resend security intents.

### RF-MEDIA-01A — Upload/media services - DEFERRED (deep implementation)

**Depends:** RF-P1-03. **Files:** `services/media-service/src/upload/upload.controller.ts`, `media/media.controller.ts` → `upload/upload.service.ts`, `media/media.service.ts`.

- [ ] Extract validation/DB/orchestration, giữ streams/raw responses transport; preserve ensureUploadRole tới khi guard behavior được verify. Không đổi byte/MIME limits/temp cleanup.
- [ ] Existing upload/media suites: role/owner deny, magic bytes/size reject, aborted stream cleanup, private asset không public; S+B, no provider migration.

**Acceptance:** no controller business transactions, transport exceptions documented. **Rollback:** R.

### RF-MEDIA-01B — Attachment concurrency/storage DI - DEFERRED (deep implementation)

**Depends:** RF-MEDIA-01A. **Files:** companion-attachment service, `storage/index.ts`, local provider, `upload/companion-image-file.ts`; extract Cloudinary class → `storage/cloudinary-storage.provider.ts`.

- [ ] Trace global lock invariant trước đổi lock: giữ any global quota control, serialize đúng owner/conversation quota key, không đoán semantics. Inject existing storage provider thay manual new, không provider rewrite.
- [ ] RED same-owner quota limit/different-owner progress/purge-allocation race; D(media) + I real concurrent DB transactions, lock-string unit test không đủ. Remove image helpers chỉ khi no runtime/valuable test caller.

**Acceptance:** không mất quota/security khi bỏ global bottleneck; adapter DI đúng. **Rollback:** R lock strategy trước, giữ assets/expiry history.

### RF-MEDIA-01C — Delivery/remediation/Mux gate - DEFERRED (deep implementation)

**Depends:** RF-MEDIA-01B. **Files:** media controller delivery/remediatePrivateDelivery, existing Mux adapter → `media/private-delivery.service.ts`.

- [ ] Extract state machine nguyên, explicit invocation only; signed playback mint sau entitlement/binding, không persist expiring URL làm truth. Không chạy live remediation tự động.
- [ ] Existing delivery/caption/security suites+B: private Companion isolation mọi endpoint, exact-version/media binding, caption provenance, signed expiry; real provider-dependent checks pending nếu chưa authorize/config.

**Acceptance:** asset rights/lifecycle không đổi. **Rollback:** R, không reverse provider visibility migration tự động.

### RF-NOTIF-01A — Notification application boundary - DEFERRED (deep implementation)

**Depends:** RF-P1-03. **Files:** `services/notification-service/src/notification/{notification.controller,notification-events.service,notification-broadcast.service}.ts` → create `notification.service.ts`, `auth-security-email.service.ts`.

- [ ] Extract CRUD/read/retention/security-email workflows; events/broadcast services giữ implementation tốt, controller transport only, originating owner vẫn quyết định audience/business truth.
- [ ] Existing Notification suites: internal secret/ownership deny, recipient snapshots unchanged, duplicate delivery one notification, retention đúng scope; safe errors/logs.

**Acceptance:** không đổi inbox/security delivery contracts. **Rollback:** R, retain audience/delivery history.

### RF-NOTIF-01B — SMTP transport/policy equivalence - DEFERRED (deep implementation)

**Depends:** RF-NOTIF-01A. **Files:** `lib/mailer.ts`, Notification consumers → `notification/email-delivery.service.ts`, local SMTP adapter.

- [ ] Reuse transporter theo actual config identity, bounded timeouts/dispose; characterize env load/mode/redirect trước unify. Auth-security và product email policy vẫn riêng, không silently áp redirect/mock cho toàn bộ hoặc bỏ protection.
- [ ] Existing mailer/events/auth-email tests: mock no SMTP, approved redirect đúng recipient, transient retry/idempotency, env after load, no OTP/raw error logs. Correctness discrepancy chỉ fix sau RED và explicit expected policy.

**Acceptance:** connection reuse không đổi approved delivery behavior; SMTP thật chỉ approved dev sink/config, không từ mock. **Rollback:** R config/policy delta, no resend delivered intents.

### RF-NOTIF-01C — Broadcast recovery/lifecycle - DEFERRED (deep implementation)

**Depends:** RF-NOTIF-01B. **Files:** broadcast/events services, main lifecycle.

- [ ] Replace sequential recovery updates bằng conditional grouped updateMany cho FAILED/PENDING chỉ khi equivalence giữ attempts/claim token; không batching framework.
- [ ] Existing broadcast/event suites+B, D+I mixed exhaustion, concurrent claims/restart, no missing/duplicate recipients, stop/drain đúng. SMTP mock ghi unit-only.

**Acceptance:** batch state/recipient history giữ nguyên. **Rollback:** R.

## 10. P7 — Consolidation và cleanup có proof

### RF-CC-01A — Technical primitive consolidation - DEFERRED (deep implementation)

**Depends:** RF-AI-02, RF-PAY-01C, RF-AUTH-01C, RF-MEDIA-01C, RF-NOTIF-01C. **Files:** `packages/{nestjs-common,logger,env-validator,kafka-client,cache}/src` và actual service consumers.

- [ ] Chỉ consolidate identical timeout/env/filter/auth-client technical primitives sau equivalence tests, switch từng consumer rồi delete duplicate; owner business policies ở local, không shared universal client/framework.
- [ ] Package suites + changed consumer suites/S; failure status/retry/redaction và raw stream/webhook exceptions giữ nguyên, no new unowned lib/cycle.

**Acceptance:** mỗi deletion có replacement/caller proof. **Rollback:** R theo consumer, không big-bang.

### RF-CC-01B — Final active culling/routes/tests - DEFERRED (deep implementation)

**Depends:** RF-CC-01A, RF-C-04B, RF-L-04C. **Files:** existing disposition register, retired modules/config/scripts/tests, relevant Web BFF/Kong clients.

- [ ] Close từng candidate bằng route/event/cron/admin/seed/deep-link/history trace; approved compat/410 policy cho known/unknown external callers. Entire feature removal pending PO không làm mặc định.
- [ ] Remove proven dead code/obsolete tests/fixtures/scripts; không xóa tests chỉ vì nằm ngoài normal path. Verify retained coverage, no dangling imports/dead worker subscriptions; I real Kong routes/replay/restore historical reads.

**Acceptance:** removal ledger trong disposition/checkpoint có path/symbol/topic/approver/proof/rollback, pending compat ghi rõ. **Rollback:** R routes/code/config, no data drop.

### RF-CC-01C — Schema residue/dependency closure - DEFERRED (deep implementation)

**Depends:** RF-CC-01B. **Files:** seven owner Prisma schemas/migrations (classify only), owner manifests và lockfile, existing disposition/checkpoint.

- [ ] Classify legacy models RETAIN/ARCHIVE/SOFT-RETIRE/ELIGIBLE-FOR-DROP, readers/obligations rõ. Không destructive migration trong program này; drop cần owner signoff/backup/recovery và authorization riêng.
- [ ] Remove dependency chỉ sau source/runtime/tool/build proof, controlled lockfile update, không blanket upgrade. Prisma validate seven schemas, build resolution, frozen M5 hashes unchanged, migration provenance và obligated records accessible.

**Acceptance:** cleanup triệt để phần active được duyệt; retained schema không bị gọi dead data để xóa. **Rollback:** R manifests/lockfile cùng nhau.

## 11. P8 — Integrated acceptance và governance

### RF-CLOSE-01A — Core integrated journeys - DEFERRED (deep implementation)

**Depends:** RF-CC-01C. **Files:** existing `tests/integration/`, `tests/e2e/` core/auth/Creator/roadmap suites.

- [ ] D từng owner và existing Kong/Kafka/Redis; run credential→publish Course/Skill→free/paid Course/Path enrollment→resume/evidence→assessment→completion→Course/Path certificate; canonical/MyRoadmap/Q&A flows.
- [ ] E selectors: `authentication-lifecycle.spec.ts`, `core-learning-journey.spec.ts`, `creator/creator-qa-faq-workflow.spec.ts`, `creator/creator-version-access.spec.ts`, `roadmap/personal-roadmap.spec.ts`; audit setup scope trước chạy. Extend missing important assertion trong existing owner suite, không campaign mới.
- [ ] Record actual counts/skips/target/version/fixture cleanup; unit/build không integration PASS.

**Acceptance:** required journeys đạt trên real boundaries, no unauthorized behavior drift/data loss. **Rollback:** R last failing WP, cleanup chỉ run-owned fixtures.

### RF-CLOSE-01B — Finance/retry/restart/failure recovery - DEFERRED (deep implementation)

**Depends:** RF-CLOSE-01A. **Files:** existing E2E `admin/admin-payment-dlq-replay.spec.ts`, `creator/{creator-wallet-payout-admin,creator-wallet-reconciliation,creator-path-bundle-checkout}.spec.ts`, owner lifecycle suites.

- [ ] Duplicate webhook, paid-not-fulfilled, durable retries/DLQ/replay, refund/earning/payout; controlled existing process outages/restart sau quiesce unrelated work. Không broad kill ports/new stack/purge offsets.
- [ ] I real retry handoff/commit offsets, DB drain/close/restart, Redis/Kafka failure safely recover, Payment outbox khác Learning DLQ. Verify OS signal khi platform support; limitation ghi riêng.
- [ ] Synthetic settlement flags chỉ process scope, cleanup và normal restart rejects synthetic settlement; no real money/provider operations.

**Acceptance:** no duplicate financial/entitlement/notification effect, recovery preserves uncertainty/history. **Rollback:** restore normal runtime/config, giữ unresolved IDs, owner recovery only.

### RF-CLOSE-01C — Agent/media/OAuth integration boundary - DEFERRED (deep implementation)

**Depends:** RF-CLOSE-01B. **Files:** existing owner/facade/media/OAuth suites và `roadmap/learning-companion.spec.ts`, `learning-operator.spec.ts` chỉ khi không dispatch provider trái freeze.

- [ ] Real native Learning confirm/receipt/idempotent readback, preview/cancel, local HTTP media access/caption binding, OAuth handoff và security-email boundary.
- [ ] Không chạy provider-dispatching specs dưới freeze; ghi provider branch NOT VERIFIED/PARTIAL thay claim mock PASS. Nếu required acceptance phụ thuộc external config, privately inspect rồi hỏi đúng input/authority; không bỏ gate hoặc mở provider stage.

**Acceptance:** structural owner contracts đạt; provider/security/human acceptance giữ đúng giới hạn độc lập. **Rollback:** R, no redispatch uncertain journal.

### RF-CLOSE-02A — Enforced architecture CI - DEFERRED (deep implementation)

**Depends:** RF-CLOSE-01C. **Files:** existing `tests/architecture/`, `.github/workflows/backend-architecture.yml`, TS/lint owner configs.

- [ ] Extend parser guards hiện có: no cross-owner DB/private imports, no module cycles, Prisma construction chỉ approved owner infrastructure, no controller business SQL/Tx, @Res exception allowlist cho raw/stream, no new unowned lib, worker owner bootstrap rõ.
- [ ] RED forbidden syntax/import/DI fixtures rồi GREEN allowed examples/current source; không regex-only, không LOC threshold thay architecture. Remove resolved baseline exceptions, retain narrow justified ones có owner/revisit.
- [ ] CI exact seven-owner typecheck gồm assessment, Prisma validate, scoped ESLint/architecture/targeted unit suites. Credential-free PR job không chạy production; real integration lane chỉ đúng Development target, skipped lane không acceptance PASS.

**Acceptance:** rules enforced tự động, không broad allowlist hoặc downgrade security để xanh. **Rollback:** R guard/config delta, giữ existing protective guards.

### RF-CLOSE-02B — Standards/maps/closeout - DEFERRED (deep implementation)

**Depends:** RF-CLOSE-02A. **Files:** existing architecture standards/ownership/disposition/conventions, `services/*/ARCHITECTURE.md`, `AGENTS.md`, existing PR template (tạo một template tối thiểu nếu chưa có), EXECUTION-STATE.

- [ ] Update implemented module maps và where-to-add-feature guide, DI/workers/transport exceptions, retained obligations và residual debt. Service ARCHITECTURE tạo một lần nếu thiếu; không thêm evidence/recap/phase documents.
- [ ] Standards mở scope đến implemented seven-service rules thay v0.1 Stage1-only, giữ product authority; source map/phases/final CI commands thống nhất. Không sửa Claude config; general CLAUDE rule sync chỉ khi task sau yêu cầu rõ.
- [ ] Independent whole-program technical review: D0–D8 coverage, actual evidence/limits, approved removals, history access, no active retired imports/unowned worker/pool, no God controller business Tx trong deep scope. PO signoff mới closure, không tự mark production/provider/security/human PASS.

**Acceptance:** future agent tìm đúng owner/module, checklist PR có contracts/security/history/verification, exact residual blockers recorded. **Rollback:** R documentation only, không rewrite historical acceptance.

## 12. Coverage, sequencing và blockers

**Tổng: 53 WP còn lại**, bao gồm RF-P1-02B WIP và RF-P1-02M migration gate; **6 WP DONE kế thừa**, tổng **59 WP** trong chương trình. Parent IDs từ master cũ là grouping, không tạo thêm task/plan con.

Default: migration → Learning WIP → Payment lifecycle/foundations → P2 → P3 → P4/P5/P6 theo dependencies → P7 → P8. Auth email chờ Notification mail boundary, không cycle. Một blocked external gate không chặn workstream độc lập đã authorize. Không tự mở P4–P8 implementation từ plan.

| Deliverables master | WP chịu trách nhiệm / nơi lưu |
|---|---|
| D0-1…7 | Accepted P0 và rename inventory/checkpoint, reuse |
| D1-1…6 | P1 còn lại + accepted rename/lifecycle/guards; conventions và EXECUTION-STATE |
| D2-1…7 | RF-C-*; implemented Catalog map, publishing/canonical/jobs/reference map trong service ARCHITECTURE và existing docs |
| D3-1…6 | RF-L-*; entitlement/evidence/assessment/roadmap/AgentOwner/retirement maps trong service ARCHITECTURE/checkpoint |
| D4-1…4 | AI WPs; existing state/lease/journal/native protocol và simple module map |
| D5-1…4 | Payment WPs; transaction/event/receipt/recovery map trong Payment ARCHITECTURE/checkpoint, không diagram/report document riêng |
| D6-A/B/C | Auth/Media/Notification targeted WPs và từng service map |
| D7-1…5 | RF-CC-*; culling ledger, retained obligations/schema disposition và dependency delta trong existing disposition/checkpoint |
| D8-1…5 | RF-CLOSE-*; integrated evidence, final standards/maps, enforced CI và signed closeout trong EXECUTION-STATE |

**B1 — Technical blocker hiện hữu:** Learning Development schema drift. User đã cho phép đúng migration ở implementation, nên không còn thiếu scope authorization cho migration này; vẫn phải qua RF-P1-02M guard/dependency/safety gate. Historical identity: project `purple-silence-92746698`, branch `br-cool-wave-aomwg864`, endpoint `ep-delicate-recipe-aofisngl`, `neondb/public`; không dùng lịch sử thay fresh target verification. Không connect/query DB trong planning. Pending list khác dự kiến hoặc partial migration là stop condition cần bounded resolution, không deploy-all.

**B2 — Culling decisions pending:** Foundation/GoalPack/old Catalog/Knowledge/Community/G0 candidates chưa blanket approval. Zero-caller dead code có thể cull theo scope và obligations gate; toàn feature/endpoint còn clients/history hoặc unknown external caller cần concise PO compatibility/removal decision. Career KEEP không blocker structural. Giữ named compat exceptions khi cần; không claim cleanup toàn candidate nếu approval thiếu.

**B3 — Implementation authority:** task hiện tại planning-only; chưa source edits/P4–P8 execution. File plan không mở stage. Development runtime permission không override scope này. No push/merge/deploy/reset/auto-commit.

**B4 — Evidence chưa chạy:** RF-P1-02B final build/real grant sau correction, assessment full compiler coverage và các phase integration/CI gates là outstanding work, không tự kết luận defect trước khi chạy. Corpus/policy/timeouts chỉ block acceptance tương ứng nếu ảnh hưởng boundary; không skip để đổi nhãn.

**B5 — External/provider/security/human:** Agent finalization vẫn PARTIAL/NOT VERIFIED và security pending theo authority; STT/provider qualifications không được nâng bằng refactor. Provider probes không implicit trong P8. Nếu required boundary thiếu credentials, kiểm config privately rồi hỏi input/authority đúng phạm vi. Synthetic finance không real settlement. Human usefulness/workload/WTP là HUMAN VALIDATION PENDING, không yêu cầu PO đóng vai learner/reviewer để hoàn tất technical scope.

**Definition of completion:** required assertions chạy trên đúng boundaries, no unapproved behavior drift/data loss/auth bypass/duplicate effect; Catalog/Learning thin transport + modular application thật; no active dependencies vào retired tree/unowned pools/workers; approved culling có proof; history/replay/restore accessible; CI enforce structure; implemented maps thống nhất. Narrow compatibility exception phải có owner/lý do/revisit. Full program closure cần signoff; production rollout, destructive DB retirement và human/provider qualification là authorization riêng.

## 13. Verification của plan

Documentation-only: kiểm ID/dependency consistency, D0–D8 coverage, source/target map và working-tree preservation. TO-BE paths/service names không claim tồn tại hiện tại. Không test/build/runtime/DB/migration/provider call trong planning, không tạo tài liệu bổ sung. Historical evidence chỉ được kế thừa trong đúng scope, không đổi thành fresh PASS.

## Reduced closeout result - 2026-11-10

**CLOSED (structural source scope).** Catalog P2 stays accepted; Learning coarse groups and path rewiring are implemented, caller synchronization checked, and proven dead Web helper removed. Independent review and targeted compilation/unit results are recorded in EXECUTION-STATE.md. Deep P3-P8 WPs remain DEFERRED; historical runtime/integration PARTIAL/BLOCKED gates retain their actual status. This closes the current refactor only, with no production/full integration qualification claim.

### Final Learning consolidation (2026-11-10)

Follow-up to 7517229: source root reduced to six directories (`modules`, `infrastructure`, `common`, stable `prisma`, `generated`, `scripts`). Shallow feature groups replace scattered roots; practice/completion register in LearningModule, operational DLQ/reconciliation share recovery registration. Legacy config/evaluation/history consumers retained, empty folders and redundant module wrappers removed. Focused compilation/unit/module checks and independent review are recorded in EXECUTION-STATE.md. Deep P3-P8 and historical runtime gates remain unchanged.
