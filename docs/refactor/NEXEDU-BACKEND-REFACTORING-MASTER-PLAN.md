# NEXEDU — BACKEND REFACTORING MASTER PLAN

> **Trạng thái:** PROPOSED EXECUTION PLAN — baseline kiến trúc đã được Product Owner chốt ngày 2026-11-08; chưa phải ủy quyền tự động chỉnh sửa repository, chạy migration hoặc deploy.
>
> **Căn cứ:** `AS-IS-STRUCTURAL-ARCHITECTURE-AUDIT.md` (2026-11-08), `MASTER-PRODUCT-PLAN.md`, `NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md`, ADR-002/003/004/006/007/008/009/010/011/014/015/018 và architecture/service docs hiện hành. Khi tên/đường dẫn ADR trong audit khác với file accepted hiện hành, ưu tiên **nội dung quyết định accepted mới nhất**, không suy từ tên đường dẫn lịch sử.
>
> **Revision 2026-11-08:** Tên service đích là **`catalog-service`** (thay cho tên nguồn `course-service`); đổi tên bằng thao tác move/ref update, giữ nguyên **Course domain**, data, route và event contracts. Ưu tiên *move/extract/import-fix*; không rebuild/rewrite toàn bộ codebase.
>
> **Giới hạn:** Đây là kế hoạch thiết kế/thi hành, **không phải một kết quả refactor đã được thực hiện**. Các finding và số LOC theo báo cáo Agent; trước khi thay đổi một module chỉ kiểm tra đúng dependency/caller/contract liên quan, **không mở thêm vòng audit tổng thể**.

## A. Bảy quyết định nền tảng — FIXED

1. **Giữ 7 backend microservices**, với tên đích **`catalog-service`** thay `course-service`: `catalog-service`, `learning-service`, `ai-service`, `payment-service`, `auth-service`, `media-service`, `notification-service`. Không tạo service mới chỉ để chia thư mục.
2. Chuẩn hóa **NestJS feature-first modular architecture**, phân tầng theo trách nhiệm: transport/API → application/use cases → domain policies → infrastructure/adapters. Dùng mức abstraction đủ cần; không bắt buộc mỗi feature có đủ bốn thư mục.
3. Ưu tiên structural refactor sâu **Catalog (Course domain)** và **Learning**; các lỗi correctness/security/payment có thể được xử lý sớm độc lập với thứ tự này.
4. Cho phép **aggressive legacy culling** với code/endpoint/worker/test không còn phục vụ sản phẩm; **không xóa historical obligations** (payment, learner entitlement, published versions, certificates, audit, migration provenance).
5. Ưu tiên `git mv` / move / extract / reuse, giữ algorithm, data semantics và API contracts. Không viết lại nghiệp vụ từ đầu.
6. Duy trì **lean risk-based tests**: bỏ test obsolete/trùng lặp; giữ và bổ sung kiểm chứng tối thiểu cho invariants quan trọng.
7. Ban hành architecture rules và **CI guardrails** để code mới không phá cấu trúc vừa chuẩn hóa.

### A1. Quyết định bổ sung — đổi tên `course-service` → `catalog-service` (FIXED)

- **AS-IS:** thư mục, workspace/package/service name hiện tại có thể vẫn là `course-service` (theo báo cáo audit). **TO-BE:** `services/catalog-service/` là owner duy nhất của Course, Curriculum, Publishing, Creator Paths, Public/Canonical Roadmap, Discovery và Catalog-related APIs. Số lượng microservice vẫn là **7**; không tạo thêm một service Catalog chạy song song.
- **Chỉ đổi định danh kỹ thuật, KHÔNG đổi domain:** giữ nguyên các entity/model `Course`, `CourseVersion`, `LessonVersion`, nội dung/IDs, Prisma database/schema ownership, routes hiện hành như `/api/courses`, Kafka topic/event name, payload fields, Redis keys và behavior trừ khi đã có contract change được duyệt riêng. Không đổi hàng loạt chữ `course` thành `catalog` trong business code.
- **Đổi đường dẫn an toàn:** dùng `git mv services/course-service services/catalog-service` hoặc thao tác tương đương, giữ toàn bộ lịch sử/nội dung. Sau đó cập nhật có chọn lọc đường dẫn trong workspace/package manifest, root scripts, TypeScript paths, imports/exports, NestJS DI/module registration, Prisma generator output/paths nếu thực sự phụ thuộc vị trí, Docker/Compose, Kong, CI, deployment manifests, service discovery, environment template, local scripts, tests và developer docs. Không sửa tay generated code.
- **Runtime/contract compatibility:** kiểm tra `COURSE_SERVICE_URL`, upstream/container names và mọi caller (Web, Learning, AI, Payment, Media, Gateway); chỉ đổi giá trị cấu hình/định tuyến ở nơi cần. Giữ aliases/config cũ nếu rollout không thể đồng bộ, nhưng tuyệt đối không khởi động hai owner processes cho cùng DB/consumer một cách vô ý. Database name, secret keys, endpoints và event contracts không đổi chỉ vì đổi tên thư mục.
- **Acceptance tên mới:** repository chỉ có một source tree active `services/catalog-service`; toàn bộ build/test/dev scripts được trỏ đúng, không còn đường dẫn source `services/course-service` đang được tham chiếu bởi code/config active; caller vẫn gọi đúng routes/service endpoint; rollback bằng revert commit/move-back. Đường dẫn cũ được phép xuất hiện trong audit/history/ADR và migration map để truy nguyên.
- **Phạm vi build:** không yêu cầu build lại toàn repo chỉ vì đổi tên. Sử dụng kiểm tra tĩnh, import resolution, `git diff --check`, `git grep`, typecheck hoặc smoke **có chọn lọc** khi cần tại gate; không tạo lại source code, database hay generated artifacts trừ khi dependency thực sự đòi hỏi và được duyệt.

### Mục tiêu đo được

- Các luồng **KEEP** duy trì request/response, status, authorization, observable state, idempotency, event contract và transaction invariants; thay đổi intentional phải được liệt kê/duyệt.
- Module ownership rõ, không còn core business workflow chứa trong God Controller và không còn active code phụ thuộc vào thư mục runtime đã retired.
- Prisma ownership/lifecycle rõ cho HTTP và worker; không còn parallel client/pool không có chủ đích trong cùng owner process.
- Reduced legacy footprint **theo danh sách removal được duyệt**, không dùng số LOC giảm làm thước đo chất lượng.
- Tất cả service có entry-point/module map, developer rules và kiểm tra boundaries tự động.

## B. Target Architecture Standard (áp dụng xuyên 7 service)

```text
services/<name>/
├── prisma/                         # Schema/migrations thuộc DB owner
├── src/
│   ├── main.ts                      # Bootstrap only
│   ├── app.module.ts                # Composition root
│   ├── modules/
│   │   └── <bounded-feature>/
│   │       ├── <feature>.module.ts
│   │       ├── api/                 # Controller, DTO, HTTP mapping
│   │       ├── application/         # Commands, queries, orchestration, Tx boundary
│   │       ├── domain/              # Pure policies, invariants, transitions
│   │       └── infrastructure/      # Repository/adapters only if feature-specific
│   ├── infrastructure/
│   │   ├── database/               # Owner-managed Prisma provider
│   │   ├── messaging/              # Outbox, consumers, retry/DLQ
│   │   ├── clients/                # External service adapters
│   │   └── jobs/                   # Worker/bootstrap/lifecycle
│   └── common/                      # Local small shared primitives only
├── test/                            # Focused risk-based tests
└── ARCHITECTURE.md                  # Service map + extension guide
```

**Binding rules:** Controller: xác thực request/response, không SQL/domain orchestration lớn. Application: một workflow/use-case, gọi domain policy và ports, transaction đúng boundary. Domain: deterministic business decisions, không NestJS Request/Response. Infrastructure: Prisma, Redis, Kafka, HTTP/SMTP/provider implementation. Worker/consumer chỉ tiếp nhận delivery rồi gọi owner command qua DI; không sinh duplicate rules. Cross-service: API/events, không truy cập DB service khác. Không tạo `src/lib` như túi code chung.

**Ngoại lệ:** `@Req`/`@Res` có thể giữ ở webhook raw-body, streaming/download hoặc response đặc biệt, với lý do và guardrails rõ; không ép thay đổi API behavior để đạt “100% idiomatic NestJS”. Không bắt buộc Repository Pattern nơi PrismaService injected trực tiếp trong application service đủ rõ và testable. Một service có thể có kết nối DB chuyên biệt nếu có bằng chứng kỹ thuật và lifecycle rõ.

## C. Runtime/Business Invariants tuyệt đối không phá

| Chủ sở hữu | Invariant bắt buộc |
|---|---|
| Course | `CourseVersion`/`LessonVersion` PUBLISHED bất biến; publish chỉ qua command idempotent; Creator Course/Skill/Creator Path phân biệt canonical roadmap; đúng authorization và media readiness (transcript video **optional** theo amendment ADR-009). |
| Course catalog | Canonical `RoadmapCatalogState` + shared Item IDs/coverage; public chỉ đọc published; reviewer/editor separation; Postgres authoritative + Redis cache-aside, không tái tạo self-Kafka read model (ADR-002). |
| Learning | `Enrollment.courseVersionId` pin; `LessonResumeState` tách append-only completion evidence; assessment version/attempt/grading deterministic, grading history append-only; `CompletionDecision` deterministic; Certificate state/verification privacy; personal-roadmap progress không tự biến thành mastery. |
| Knowledge | Retrieval fixed policy/attempt snapshots và knowledge state claim-level deterministic; AI không cấp mastery/grading authority (ADR-014/015). |
| Payment | `Order` operational aggregate, `OrderEvent` append-only audit; SePay raw-body verification, exact amount, receipt uniqueness, webhook-only completion; idempotent outbox và reconciliation với Learning (ADR-004/011). |
| AI | AI Service sở hữu provider/conversation/task/lease/budget; Learning sở hữu native command/receipt; confirmation/fencing/idempotency/readback không thay đổi; G1 partial không được tuyên bố đóng chỉ vì refactor. |
| Auth/Media | OAuth state/PKCE/nonce/handoff; inactive account denial; asset access và entitlement checks; signed URLs short-lived; `AUTO_CONTEXT` không được xuất hiện như transcript/caption (ADR-009/010/011). |
| Messaging | Kafka chỉ khi có owned event/task scope; outbox/DLQ/requeue theo từng owner (ADR-003 amendment); không gom tất cả recovery vào một global engine. |

## D0. Phương thức triển khai tối giản — Move First, No Rewrite

1. Trước mỗi WP tạo Git branch/checkpoint (working tree sạch; mọi file đã có thay đổi phải được bảo toàn). Ghi lại `git status`, mapping cũ → mới và những callers liên quan; không xóa hoặc ghi đè file không thuộc phạm vi.
2. **Di chuyển nguyên file trước:** ưu tiên `git mv`/rename, giữ nguyên logic, comments, schemas, IDs, tests có giá trị và lịch sử file. Chỉ extract code khi file lớn chứa nhiều trách nhiệm thực sự; không tự viết lại từ đầu, không đổi format toàn bộ file hoặc tối ưu nghiệp vụ ngoài scope.
3. **Sửa dây nối sau move:** cập nhật relative/absolute imports, barrel exports, NestJS `imports/providers/exports`, injection tokens, TS path aliases, `package.json`, ESM `.js` import specifiers, runtime dynamic imports, Prisma imports/generator paths, worker bootstrap, Kafka/HTTP clients, Kong/Compose/CI/scripts và test fixtures nếu chúng phụ thuộc đường dẫn. Giữ nguyên route, DTO, HTTP response, event topic và data contract.
4. **Xác nhận ở mức nhỏ:** `git diff --stat`/`--summary`/`--check`, grep đường dẫn cũ, type/import resolution và focused smoke/tests của module liên quan. **Không chạy full workspace rebuild/reinstall hoặc sinh lại toàn bộ code ở mỗi WP**. Full build chỉ được dùng tại milestone/gate khi cần chứng minh runtime hợp lệ hoặc khi release; nếu người thực thi yêu cầu `NO_BUILD`, ghi rõ phần chưa xác thực và không tuyên bố build PASS.
5. Mỗi nhóm move/extract thành commit nhỏ, có thể rollback. Culling code/tests sau khi hoàn thành chuyển callers; database/schema drops/deploy tuyệt đối không nằm trong thao tác đổi tên hoặc refactor source-only.
6. Nếu không thể bảo đảm giữ nguyên behavior, dừng **WP đó**, báo dependency/blocker và phương án ít xâm lấn nhất; không chuyển sang viết mới hoặc xóa phần đang chạy.

## D. Cơ chế quản trị Work Package (áp dụng mọi phase)

**Chu trình mỗi WP:** `Scope → caller/invariant check tại chỗ → contract baseline → git mv/move → update paths/imports/DI/config → extract tối thiểu nếu cần → focused verification → culling gate → review → merge`. Mỗi WP chỉ một boundary/lifecycle quan trọng, tránh “big-bang”.

**Hồ sơ WP bắt buộc** (`WP-ID.md` hoặc PR template): phạm vi file/feature; finding IDs; before→after map; API/events/DB invariant; dependency/caller map giới hạn; KEEP/MOVE/MERGE/REMOVE decision; code movement plan; verification evidence; rollback steps; owner/reviewer; trạng thái approval.

**Bắt buộc xem trước mọi lần xóa:** route/endpoint registry, gateway/Web callers, internal HTTP clients, Kafka/queues/outbox topics, workers/crons, tests, data dependencies, deep links/historical access và operator runbooks. Không cần audit repo lại từ đầu; chỉ trace đúng ứng viên xóa.

**Điều kiện merged WP:** kiểm tra phù hợp phạm vi (static path/import check, typecheck hoặc build có chọn lọc tại gate nếu cần) PASS hoặc ghi rõ phần chưa chạy; focused tests/smoke và invariant checks PASS; không tăng số cyclic deps/violation import mới; API/event/schema delta được duyệt; không orphan worker/module/provider; `git diff` cho thấy code được extract/move và bảo toàn semantics; rollback thực hiện được ở cấp code/config; handoff cập nhật.

## E. Roadmap chi tiết

### PHASE 0 — Architecture Contract & Scope Lock

**Mục tiêu:** Chốt kiến trúc và phạm vi culling mà không phân tích lại toàn hệ thống.

**Dependencies:** Baseline 7 quyết định ở mục A; báo cáo AS-IS.

**Work packages:**
- **P0.1** Chốt `SERVICE-OWNERSHIP.md` (Course/Learning/AI/Payment/Auth/Media/Notification) và target module map tại mục B; naming + DI + exceptions.
- **P0.2** Đặt `FEATURE-DISPOSITION-REGISTER.md`: KEEP / REFACTOR / MERGE / RETIRE-COMPAT / REMOVE / DATA-RETAIN; định danh domain legacy: Community, GoalPack, Foundation, old catalog/Knowledge, G0 AI, career/trend modules.
- **P0.3** Lập contract baseline dạng ngắn cho các active journeys: auth & creator credential; create/edit/publish Course/Skill; public roadmap & My Roadmap; enrollment/progress/assessment/certificate; payment webhook/refund; media delivery; Agent owner action; notifications/admin.
- **P0.4** Chốt migration/rollback policy: source-only vs API contract vs data/schema vs provider. Chốt protected history. Lập baseline CI inventory, không ép sửa mọi lint lịch sử cùng lúc.
- **P0.5** Viết `AGENTS.md` amendments + `BACKEND-ARCHITECTURE-STANDARDS.md` v0.1, chỉ những rule đã chốt.
- **P0.6** Chốt mapping rename và danh sách callers/config của `course-service` → `catalog-service` theo A1; phê duyệt phạm vi source-only trước khi move.

**Deliverables:** D0-1 ownership matrix, D0-2 target module maps, D0-3 disposition register, D0-4 critical contract matrix, D0-5 architecture rules v0.1, D0-6 risk/rollback register, D0-7 service rename reference map.

**Acceptance:** Mọi active/culling feature có classification và approver; mọi domain sở hữu được xác định; các exception về product scope (như Career) được ghi nhận rõ; không có quyết định tự động drop table.

**Culling:** Chỉ lựa chọn ứng viên, chưa xóa code hay dữ liệu.

### PHASE 1 — NestJS Foundation & Protective Guardrails

**Mục tiêu:** Tạo conventions, sự bảo vệ tối thiểu và patterns để Catalog(Course)/Learning có thể refactor liên tục.

**Dependencies:** Phase 0.

**Work packages:**
- **P1.0 Rename Catalog service (PR nhỏ, source-first):** sau P0.6, thực hiện `git mv services/course-service services/catalog-service`, cập nhật mọi đường dẫn active liên quan đến thư mục/workspace/deployment và import/DI/config; giữ mọi domain name/route/event/DB; xác minh dependency và rollback theo A1 + D0. Không chuyển thành code rewrite hay release migration.
- **P1.1** Thống nhất Controller/API pattern (`ApiResponse`, error mapping, DTO validation, guards, request context). Giữ exceptions cho raw webhook/streaming.
- **P1.2** Thiết kế owner-managed Prisma DI/Lifecycle: đổi worker và `src/lib` procedural callers sang injected owner client/context từng bước; transaction được truyền rõ; không đóng pool khi worker đang dùng. Đặc biệt Catalog (Course domain), Learning, Payment.
- **P1.3** Chuẩn hóa worker boot/shutdown/signal handling, retry, idempotency, Kafka and outbox boundaries. Không tự bật provider/background jobs mới.
- **P1.4** Chuẩn hóa logging/tracing, structured exceptions, env validation và HTTP timeout client ở shared packages **sau khi** chứng minh API compatibility của helper dùng chung.
- **P1.5** Thiết lập baseline-first CI: TS/typecheck, Prisma validate, scoped ESLint, import-boundaries/cycle detection, targeted tests; error budget cho legacy cũ, hard-fail khi thay đổi tạo violation mới.
- **P1.6** Chủ động ưu tiên độc lập các lỗi high-risk: cache invalidation mismatch, global lock ảnh companion, production test-fixture reconciliation heuristic, authorization/mailer discrepancy — mỗi lỗi một WP riêng nếu source thực tế chứng minh ảnh hưởng.

**Deliverables:** D1-1 NestJS migration playbook, D1-2 Prisma/worker reference pattern, D1-3 shared technical conventions, D1-4 CI policies, D1-5 smoke/invariant harness, D1-6 catalog rename map + path/reference verification.

**Acceptance:** Catalog rename đã cập nhật path/callers theo gate P1.0; những luồng kiểm tra có thể chạy trong môi trường development cho phép được xác nhận; worker lifecycle deterministic; giữ existing API envelopes; rule CI chặn code mới sai boundary; không thay đổi DB schema/transaction behavior ngầm.

**Culling:** Chỉ xóa helper duplicate khi đã chuyển toàn bộ caller; chưa xóa schema.

### PHASE 2 — Deep Refactor `catalog-service` — Course Domain (PRIMARY)

**Dependencies:** P0/P1, bao gồm P1.0 đổi tên source tree; baseline Catalog/Course API, CourseVersion/publish, Web+Learning consumers. Các WP nhỏ được merge tuần tự.

- **P2.1 Course & Curriculum boundary:** extract `CourseController` methods sang application operations `CourseManagement`, `Chapter`, `Lesson`, `DraftEditing` tương ứng; giữ route/status/body và lock semantics. `CourseController` chỉ transport.
- **P2.2 Canonical Publishing:** tách canonical publish command, policy/preflight, course-version snapshot, skill snapshot; giữ idempotency, atomicity, immutable published versions, CreatorCredential ACTIVE checks. Không đổi lesson media/transcript readiness policy.
- **P2.3 Creator Skill/Creator Path:** nhóm đúng các nghiệp vụ Creator Course/Skill và CreatorLearningPath; giữ entitlement độc lập, references và snapshot/version semantics; không biến Creator Skill thành canonical Skill.
- **P2.4 Canonical Roadmap/Knowledge Mapping:** làm rõ ownership catalog/editorial, mapping, revision/CAS/review/publish; giảm coupling với Gen 4 nhưng không đổi published dataset hay IDs. Mapping compatibility nào còn dùng phải có adapter riêng.
- **P2.5 Discovery & Cache:** đặt canonical vs compatibility queries rõ ràng, loại N+1/in-memory bottlenecks có bằng chứng; chuẩn hóa cache keys/invalidation và fallback behavior. Bảo toàn public discovery routes.
- **P2.6 Internal API/Transcript/Jobs:** tách API internal và authenticated/public transcript; extract transcription and technology scheduler lifecycle vào job adapters; giữ transcript provenance/delivery policy và worker opt-in semantics.
- **P2.7 Catalog/Course Legacy Retirement:** candidate `foundation`, `goal-pack`, old `catalog`/`knowledge`, unused DLQ, old producer, disabled assistance: từng feature áp dụng culling register; **không xóa một cách máy móc `DraftAssistanceProposal` và `CourseMetadataProposal`** vì ADR-018 xác định hai workflow khác phạm vi; không xóa bảng lịch sử trong phase này.

**Deliverables:** D2-1 Catalog/Course module tree; D2-2 publish/Creator path use-case map; D2-3 canonical roadmap/discovery map; D2-4 worker & Prisma DI map; D2-5 retired route/module register; D2-6 Catalog `ARCHITECTURE.md`, D2-7 reference map từ tên service cũ sang tên mới (không đổi public API).

**Acceptance:** Create/edit/publish Course/Skill vẫn đúng contract; old published version không bị mutate; Creator permissions/cross-owner denial PASS; canonical Roadmap dataset và public reads giữ đúng; media/transcripts đúng provenance; cache invalidation đúng; Catalog→Learning published contract backward-compatible; no active import from retired modules.

**Culling:** Bỏ route/controller/worker/code legacy sau proof. Giữ `410 Gone`, historical reads hoặc explicit compatibility where required. Drop DB chỉ thực hiện ở migration window được duyệt sau riêng.

### PHASE 3 — Deep Refactor `learning-service` (PRIMARY)

**Dependencies:** P0/P1; cần có hoặc freeze contract CourseVersion/Roadmap/CreatorPath từ P2; agent-owner contract với AI phải được đóng băng trước khi move.

- **P3.1 Split `LearningController`:** tách Progress/Resume, Completion Evidence, Creator practice, Certificates, learner Q&A/FAQ, Creator reports và internal restoration/refund eligibility. Giữ routes và request/response; không gộp certificate authority vào Course.
- **P3.2 Enrollment as single owner command:** Enrollment HTTP và Kafka Consumer gọi cùng application commands `Grant/Revoke/RestoreEntitlement`, idempotency/transaction/outbox một nơi; retain pinned CourseVersion, async compensation/reconciliation.
- **P3.3 Assessment & Completion:** assessment version/attempt/graded decision và deterministic CompletionDecision reconciler thành bounded features; không đưa grading vào AI; certificate issuance/revocation/public verification tách nhưng dùng completion authority.
- **P3.4 Roadmap & Knowledge:** cô lập PersonalRoadmap/ItemProgress/Cursor, knowledge state, retrieval practice, history; phân biệt learner self-report và verified mastery; preserve stable IDs, CAS, archive/restore, undo.
- **P3.5 Agent G0 detachment:** move/extract `AgentOwnerService` helpers còn thực sự dùng (`CompanionContextResolver`, operator proof/error/types) vào active owner contracts/policies; sửa imports, giữ public/native command protocol. Sau đó loại bỏ các thư mục `learning-companion/`, `learning-operator/`, `ai/`, `measurement/` retired theo register; lưu historical data khi có obligations.
- **P3.6 Ops, DLQ, Reconciliation:** chuyển `src/lib/kafka-consumer.ts` business logic về owner commands; giữ DLQ integration ownership theo ADR-003, phân biệt Payment requeue và AI owned job recovery.
- **P3.7 Community/Career disposition:** Community/feed/social modules được phép REMOVE khỏi active product; check Q&A/FAQ còn dùng (không lẫn với Community), historical moderation/appeal; Career workflows người dùng xác nhận đang active giữ lại, các CV/JD/radar/trend chỉ retire sau product-scope signoff rõ.

**Deliverables:** D3-1 Learning module tree; D3-2 enrollment/event unified command map; D3-3 evidence/assessment/completion/certificate contract sheet; D3-4 roadmap/knowledge boundary; D3-5 G0 cleanup register; D3-6 Learning `ARCHITECTURE.md`.

**Acceptance:** Paid/free enrollment & duplicate/replay đúng; grant/revoke/restore idempotent; progress không đổi historical pinned version; grading/CompletionDecision independent of event order; certificate valid/revoked verification; roadmap CAS/undo không xóa shared history; AI owner command confirmation/receipt/idempotency không đổi; no active import into G0 retired tree.

**Culling:** Aggressive delete unused learning community/old Agent runtime/legacy modules sau caller check; không hard-delete learner data, assessment/grading evidence, enrollment ledger hay certificate history.

### PHASE 4 — `ai-service` Internal Decomposition

**Dependencies:** P0/P1; frozen owner contracts từ P3.5 (có thể song song với P3 khác sau khi freeze interface).

- **P4.1** Preserve existing `agent-core`, `capabilities`, `integrations`, `infrastructure`; không tạo service khác, không quay lại G0 Learning runtime.
- **P4.2** Extract `CompanionService` thành conversation lifecycle/leases, read orchestration, budget journal/recovery, composition, attachment, practice, grounding. Giữ top-level orchestrator gọn.
- **P4.3** Tách Operator task, runner, tool protocol, owner write boundary, jobs; không thay đổi prepare/confirm/execute/fencing/receipt/readback semantics.
- **P4.4** Thống nhất logging/exception/DTO/Prisma conventions; schema legacy chỉ được deprecate khi không có owner/event/historical dependency.

**Deliverables:** D4-1 AI service internal map; D4-2 state machine/lease invariant matrix; D4-3 operator owner contract tests; D4-4 `ARCHITECTURE.md` update.

**Acceptance:** Conversation resume, lease and token budgets, retry/unknown outcome, citation grounding, preview/confirm/cancel/replay, provider usage tracking không drift; AI still cannot directly write Learning/Payment/Course truth. **G1 remains its independently recorded project status**, not automatically PASS.

**Culling:** Xóa unused legacy tables/code/config sau approved retention; không xóa checkpoint/journal/receipt có tác dụng recover.

### PHASE 5 — `payment-service` Safety-Critical Modularization

**Dependencies:** P0/P1; Learning entitlement contract freeze ở P3.2; có thể bắt đầu sớm các lỗi correctness/transaction độc lập.

- **P5.1** Extract Order/Checkout/Refund application commands từ `OrderController`, giữ exact money arithmetic and idempotency; `OrderEvent` append-only.
- **P5.2** Extract SePay webhook verification, receipt, audit, complete-order transaction; chỉ verified server webhook hoàn tất order; không đổi signature/raw-body/timestamp/account/amount checks.
- **P5.3** Isolate Earnings/Payout locking/settlement and reconciliation; giữ replay/requeue owner của Payment, rõ ranh giới với Learning DLQ.
- **P5.4** Inject single lifecycle-managed Prisma boundary across HTTP and workers; bỏ default second client sau khi đã kiểm worker shutdown/transaction propagation; loại bỏ production fixture heuristic nếu không thuộc policy được duyệt.

**Deliverables:** D5-1 Payment modular tree; D5-2 money transaction diagram; D5-3 event/receipt ownership matrix; D5-4 reconciliation and recovery acceptance report.

**Acceptance:** Exact-VND amount, duplicate webhook, wrong signature, refund/earnings/reconciliation, paid-but-not-enrolled divergence, idempotent outbox; không double charge/entitlement/notification. No schema destructive changes.

**Culling:** Only orphan helpers, legacy aliases and worker code with no audit obligation; **never truncate/delete** orders, receipts, ledger/events as cleanup.

### PHASE 6 — `auth-service` / `media-service` / `notification-service` (Parallel Streams)

**Dependencies:** P0/P1; stable shared technical contracts; chạy song song theo nhóm review độc lập.

**P6-A Auth:**
- Split identity, authentication/session, Google OAuth, account security, Creator access/application, Admin, Support, notification outbox.
- Resolve duplicate `CreatorAccessService` provider registrations/manual `new`, map onboarding states; eliminate duplicate support logic; unify OTP/reset/invitation delivery contracts while preserving fail-closed.
- **Acceptance:** login/refresh/logout, inactive denial, OAuth PKCE/state/handoff, CreatorCredential authorization, Admin/Support flows, email delivery/retry PASS.

**P6-B Media:**
- Split asset, upload, private companion attachment, delivery/access, Mux/video, storage adapters and legacy remediation.
- Keep media authorization and transcript access independent of expiring URLs. Replace broad advisory lock only with correct row/key-scoped concurrency control supported by tests; do not guess semantics.
- **Acceptance:** authorized/unauthorized media, upload stream limits and mime validation, signed delivery, Mux, private attachment isolation, concurrent allocate/cleanup PASS.

**P6-C Notification:**
- Split notification CRUD/state, broadcasts, email delivery policies, Kafka event handlers and SMTP adapter.
- Standardize transport connection/config/timeouts, retain separate auth-security vs product email policies; remove N+1 recovery when verified.
- **Acceptance:** OTP/reset/invitation and event-driven emails follow correct redirect/mock/SMTP modes, deliver/broadcast retries idempotent, no missing or duplicate recipients on replay.

**Deliverables:** D6-A/B/C service trees, `ARCHITECTURE.md` each, service-specific contract/error/worker mapping, cleanup findings register.

**Culling:** Dead guards/helpers/tests only after all caller migrations; security audit records and notifications that require retention are preserved.

### PHASE 7 — Cross-Service Consolidation & Aggressive Culling

**Dependencies:** P2–P6 relevant contract cutovers complete. Schema/data destructive work **separate release and explicit authorization**.

- **P7.1** Consolidate technical primitives into `@lms/*` where they really have identical semantics; remove duplicate `load-env`, bounded HTTP, exception mapping, auth client wrappers, DB retry helpers only after consumers migrate.
- **P7.2** Retire or 410 obsolete public legacy endpoints using Product-approved compatibility map; update Web/Kong/internal callers and docs.
- **P7.3** Remove unreferenced feature modules, old Kafka producer/consumer paths, dead workers, unused generated artifacts, obsolete tests, duplicated fixtures and unneeded dev scripts after scoped verification; full build chỉ ở gate cần thiết.
- **P7.4** Dataset/history classification for schema residue: **RETAIN**, **ARCHIVE**, **SOFT-RETIRE**, **ELIGIBLE-FOR-DROP**; a drop requires backup/recovery proof, owner signoff, data provenance checks, separate migration and rollback/recovery strategy.
- **P7.5** Simplify import graph and dependency list, remove unnecessary packages without deleting runtime-required transitive dependencies.

**Deliverables:** D7-1 culling ledger with reasons and commit refs, D7-2 before/after module/caller map, D7-3 retained historical obligation register, D7-4 technical package consolidation report, D7-5 DB retirement proposals (not implicit drop).

**Acceptance:** Every removed entry has approval+evidence; no active broken route/worker/event subscriber; historical data remains accessible per contract; scoped verification/critical integration tests clean; no dead imports or phantom background loops.

### PHASE 8 — Integrated Verification & Long-Term Architecture Governance

**Dependencies:** P2–P7; Phase 1 guards already operational.

- **P8.1** Run end-to-end critical journey suite: Creator Credential→Course publish→free/paid enrollment→resume/progress→assessment→completion→certificate; Roadmap→My Roadmap→AI preview/confirm/native action; payment webhook duplicate/failure→reconciliation; media/transcript authorization; OAuth and security email.
- **P8.2** Verify restart/shutdown and failure recovery for Prisma, Kafka/outbox, Redis, provider outages in development/test; no production provider calls or payment operations without explicit permission.
- **P8.3** Finalize `BACKEND-ARCHITECTURE-STANDARDS.md`, service `ARCHITECTURE.md`, `AGENTS.md`, examples, ADR amendment(s), ownership inventory and extension cookbook. Incorporate architecture review into PR template.
- **P8.4** Harden CI from legacy-baseline mode to enforced boundaries; check import cycles, dependency directions, forbidden `new PrismaClient` outside composition root, raw `@Res` exceptions, no business SQL in Controller, no new unowned `lib`, worker startup ownership, schema owner boundaries.
- **P8.5** Publish final structural delta: old vs new service tree, risk resolved, removed features, retained historical obligations, critical tests status, residual debt and signed closeout.

**Deliverables:** D8-1 integrated acceptance evidence, D8-2 official architecture standards, D8-3 final per-service maps, D8-4 enforced CI checks, D8-5 closeout and residual-risk register.

**Acceptance:** Critical journeys PASS in declared environment; no unapproved behavior drift, data loss, authorization bypass or duplicate side effect; architecture checks enforced on new changes; future developer/Agent can identify **where to add a feature** without guessing.

## F. Dependency Matrix / Execution Strategy

| Phase | Depends on | Parallelism / note |
|---|---|---|
| P0 Scope Lock | 7 baseline decisions + AS-IS audit | First; no second global audit |
| P1 Foundations | P0 | Foundation CI + safety controls; small independent high-risk fixes possible |
| P2 Catalog (Course domain) | P0 + P1 (P1.0 rename) | Priority-1; freeze Catalog/Course publish and roadmap contracts before Learning cutover |
| P3 Learning | P0 + P1 + P2 contract freeze | Priority-1; Enrollment/Evidence/AgentOwner local sub-WPs can overlap Course independent slices |
| P4 AI | P1 + P3 owner contract freeze | Parallel to late P3 after protocol freeze |
| P5 Payment | P1 + P3 entitlement contract freeze | Payment safety WPs may start immediately; full integration after entitlement freeze |
| P6 Auth/Media/Notification | P1 + applicable shared contracts | Three parallel streams |
| P7 Cleanup | Relevant P2–P6 completed | Removal gated by caller/history evidence |
| P8 Closeout | P2–P7 | Integrated review and formal documentation |

**Suggested delivery waves:** **Wave A** P0–P1 (ưu tiên P1.0 rename); **Wave B** P2 Catalog/Course + P3 Learning; **Wave C** P4 AI + P5 Payment + P6 other services (critical Payment fixes need not wait); **Wave D** P7–P8. Dừng một WP fail gate, không dừng toàn bộ repo nếu những workstreams độc lập khác an toàn.

## G. Detailed Culling Policy

### G1. Disposition classes

| Code | Decision | Điều kiện |
|---|---|---|
| KEEP | Chức năng active | API/UI/job/event/owner contract còn dùng hoặc có obligation |
| REFACTOR | Active, tổ chức kém | Move/extract, giữ behavior |
| MERGE | Duplicate hoặc overlap thực sự | Có một owner, callers chuyển về owner đó, deterministic equivalence |
| RETIRE-COMPAT | Legacy còn deep-link/historical caller | Chặn new writes, giữ read/410/adapter theo policy |
| REMOVE | Không caller, không nghĩa vụ | Xóa code/routes/worker/tests sau gate |
| DATA-RETAIN | Dữ liệu lịch sử/tính toàn vẹn | Không drop bằng culling code; retention/archival quyết định riêng |

### G2. Required removal gate (per candidate)

1. **Product authority:** owner đánh dấu obsolete/retired và PO chấp thuận; không suy từ tên `legacy`.
2. **Caller trace:** check Web/Kong routes, interservice HTTP, pub/sub consumer, cron/background, Admin scripts, external callbacks, deep links, config flags; unknown external clients phải có deprecation/compatibility policy.
3. **Data/rights:** đã kiểm payment, enrollment, media assets, certificate, user history, audit, moderation, migration dependencies.
4. **Replacement:** if replaced, active version chạy PASS và historical routes có answer đúng (hoặc truthful unavailable), không silent redirect có nghĩa khác.
5. **Reversibility:** source/git revert + flag/route rollback khi khả thi; với dữ liệu cần backup/restore plan và migration authorization riêng.
6. **Verification:** focused regressions + relevant static/typecheck/smoke gates PASS; full build chỉ tại milestone nếu cần và được phép.
7. **Ledger:** ghi old paths, removed symbols/routes/topics/schema disposition, approver, PR/commit, proof and rollback.

**Culling trực tiếp được định hướng:** Community/feed/ranking/social discovery khỏi active direction; retired Goal/Pack/old Knowledge catalog write paths; stale G0 AI implementation; dead DLQ/producers/workers; redundant helpers/tests. **Không culling mặc định:** Creator Course/Skill/Path, canonical/public/personal roadmap, enrollment/evidence, assessment/certificate, AI owner commands, Admin, Payment/SePay, Media, Q&A/FAQ còn dùng. **Career**: người dùng đã yêu cầu giữ các workflow đang phát triển; các nhánh CV/JD/trend/radar trong Master Plan cũ có disposition khác, nên cần một **Product Scope Amendment** chỉ rõ những career features KEEP/REMOVE, không xóa hàng loạt.

### G3. Code culling ≠ Database dropping

- Giai đoạn 1: stop-new-write/deprecate UI, giữ read/audit.
- Giai đoạn 2: switch consumers, remove active code sau compatibility gate.
- Giai đoạn 3: optional archive/DB contract only after explicit data-retention/legal/product/backups/recovery and migration approval. No silent schema rewrite.

## H. Testing Strategy — Lean, Risk-Based

- **Giữ bắt buộc:** authentication/permission, publish immutability, enrollment pinning, assessment grading/append-only decisions, completion/certificate, payment amount/signature/replay/refund, AI action confirmation/receipt/fencing, private media and outbox DLQ idempotency.
- **Giữ nhỏ gọn:** HTTP contract snapshot/smokes cho routes active; import/module boot smoke cho NestJS; focused integration tests cho transaction and event replay.
- **Xóa/hợp nhất:** stale tests cho feature removed, tests lặp mock implementation, snapshot tests chỉ kiểm hình thức không có contract value; cập nhật tests gắn với đường dẫn/class cũ nếu feature vẫn sống.
- **Không yêu cầu:** blanket coverage percentages, hàng loạt unit tests cho trivial getters, full production-provider E2E trong refactor.
- **Mỗi WP:** baseline trước, targeted tests sau, lỗi được ghi vào issue. Dùng runtime dev/test có kiểm soát; không reset database production hoặc tạo synthetic customer orders trong production.

## I. Governance / Files / CI final

```text
repo/
├── AGENTS.md
├── docs/architecture/
│   ├── NEXEDU-BACKEND-REFACTORING-MASTER-PLAN.md
│   ├── BACKEND-ARCHITECTURE-STANDARDS.md
│   ├── SERVICE-OWNERSHIP.md
│   ├── NESTJS-MODULE-CONVENTIONS.md
│   ├── DATABASE-AND-PRISMA-RULES.md
│   ├── MESSAGING-AND-WORKER-RULES.md
│   ├── FEATURE-DISPOSITION-REGISTER.md
│   ├── HISTORICAL-OBLIGATION-REGISTER.md
│   └── REFACTORING-EXECUTION-LEDGER.md
├── services/<each-service>/ARCHITECTURE.md
└── .github/workflows/architecture-quality.yml
```

**Enforceable rules:** service-owned schema/DB; module imports không cycle; no cross-service DB; `PrismaClient` construction only approved infrastructure; controller không chứa direct business transaction mới; provider registration scoped; worker owner bootstrap and cleanup; route/event contract changes require declaration; new files follow feature-first placement; exception list có lý do, reviewer và expiry/revisit condition. CI cần rollout dần từ prevent-new violations đến eliminate-existing violations, không đóng băng development vì legacy chưa xử lý.

## J. Milestones & Team Sign-Off

| Gate | Evidence required | Approver đề xuất |
|---|---|---|
| G0 Plan accepted | Baseline, ownership, culling classes, critical journeys | PO + Tech Lead |
| G1 Foundation ready | v0.1 rules, CI baseline, reference patterns, rollback template | Tech Lead + Infra/QA |
| G2 Catalog/Course structurally accepted | D2 artifacts + publish/discovery/Creator regression | Course owner + QA |
| G3 Learning structurally accepted | D3 artifacts + entitlement/evidence/roadmap/agent owner regression | Learning owner + QA |
| G4 AI/Payment/Supporting services accepted | D4/D5/D6 + owner-specific safety/regression evidence | Relevant service owners + QA/Security |
| G5 Culling accepted | Ledger, caller proof, historical retention, rollback | PO + Data/Service owners |
| G6 Project closed | Integrated critical journeys, enforced CI, final docs, residual risks | PO + Tech Lead + QA |

**Definition of Done của toàn chương trình:** Seven services retain their ownership; active journeys verified; stale Express-style business layering replaced with modular NestJS at core, not merely file moves; obsolete code/routes/tests culled by policy; historical obligations preserved; codebase has an enforceable architecture guide for future work. Feature improvements/provider rollout, human product validation, production migration/deploy and G1 stage closure remain **separate authorization**.

## K. Initial Work Package Backlog (ready for detailed scoping, not auto-execution)

1. `RF-P0-01` — Architecture/ownership and feature disposition register.
2. `RF-NAME-01` — **Rename** `services/course-service` → `services/catalog-service` via `git mv`; update active paths, workspace/runtime configs, imports and callers; no business code rewrite.
3. `RF-P1-01` — CI baseline + NestJS conventions v0.1.
4. `RF-P1-02` — Prisma client/lifecycle and worker DI reference pattern.
5. `RF-C-01` — Extract Course Controller by domain, preserve route contracts.
6. `RF-C-02` — Publish command, Creator Course/Skill/Path and canonical boundaries.
7. `RF-C-03` — Discovery/cache/internal API/technology jobs clean split.
8. `RF-C-04` — Legacy GoalPack/Foundation/Catalog culling wave (after caller gates).
9. `RF-L-01` — Split Learning Controller; isolation of certificate/Q&A/report.
10. `RF-L-02` — Enrollment HTTP+Kafka unified commands and DB lifecycle.
11. `RF-L-03` — Assessment/completion/roadmap knowledge modularization.
12. `RF-L-04` — G0 Agent import detachment and cleanup; Community/Career disposition.
13. `RF-AI-01` — CompanionService behavior-preserving decomposition.
14. `RF-PAY-01` — Order/SePay/earnings/refund transaction safe extraction.
15. `RF-AUTH-01`, `RF-MEDIA-01`, `RF-NOTIF-01` — Three targeted modularization streams.
16. `RF-CC-01` — Shared infra consolidation + approved culling ledger.
17. `RF-CLOSE-01` — Integrated acceptance + enforceable standards and sign-off.

> **Next operational step:** Team duyệt Gate G0, giao owner/reviewer cho từng workstream, sau đó thực hiện `RF-NAME-01`, rồi tách `RF-C-01` và `RF-L-01` thành các PR-sized implementation work packages theo checklist ở phần D. Không chạy sửa code/migration/deploy chỉ vì Master Plan đã được soạn.
