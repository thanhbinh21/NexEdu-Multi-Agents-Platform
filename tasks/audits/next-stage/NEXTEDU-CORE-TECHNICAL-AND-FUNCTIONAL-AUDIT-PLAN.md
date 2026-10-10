# NexEdu Core Technical and Functional Audit Plan

> **STATUS: SUPERSEDED FOR PRODUCT DIRECTION (2026-10-10)**  
> **Lưu ý:** Kế hoạch audit kỹ thuật cũ, đã được thay thế bởi **Roadmap-Centric Product Direction**. Giữ lại làm **HISTORICAL EVIDENCE**.

> **Forward reconciliation — 2026-10-08:** [M6 register](M6-product-optimization-register.md) và M6-1–M6-6 là bộ implementation plans hiện hành. Checkpoint audit bên dưới không mandate audit/inventory mới hoặc exactly five lanes. Findings/value/invariants carry-forward ở register §§3–5; original audit gate PENDING/evidence giữ nguyên. **M6 planning authorized; implementation NOT AUTHORIZED / NOT STARTED; STOP AFTER PLANS.**

Ngày lập: **2026-10-07**. Trạng thái: **AUDIT PLAN ONLY — NO IMPLEMENTATION**.

Đây là kế hoạch thu thập và đối chiếu bằng chứng trước khi tối ưu codebase, không phải kết quả audit, implementation roadmap, authorization mở stage hoặc production qualification. Lượt tạo plan chỉ ghi file này; không sửa source/schema/ENV/data/runtime, chạy migration/seed, gọi provider hoặc commit.

**Chưa chốt problem lanes.** Chỉ sau khi audit hoàn tất mới gom findings thực tế thành **chính xác 5 problem lanes**. Không kế thừa tên, ranh giới hoặc disposition của các lanes trước như quyết định đã duyệt. Kết quả audit trước là input có nguồn/ngày để kiểm chứng, không thay inventory test cases và evidence hiện tại.

## 1. Audit objectives và product target

Mục tiêu: xác định core nhỏ nhất nhưng đầy đủ cho Learner, approved Creator và Admin; tối ưu capability có giá trị, hoàn thiện flow dở, merge duplication, remove complexity không cần và safe-off capability chưa đủ đúng. Audit không nhằm tăng feature, số content hoặc số service.

Product target dùng để đối chiếu:

- Mọi user mới bắt đầu là **Learner**; không tự chọn Creator khi signup, kể cả credentials, OAuth hoặc gọi API trực tiếp.
- Creator xuất phát từ cùng user identity, cung cấp kinh nghiệm/chuyên môn/bằng chứng phù hợp qua application; Admin review và approve/reject. Chỉ sau approval mới có Creator profile/workspace/capability. Current credential, account status và resource ownership phải được enforce tại owner APIs.
- Creator giữ learning history, enrollment, orders và quyền Learner trên cùng identity; revoke Creator không đồng nghĩa suspend toàn account.
- NexEdu tập trung vào knowledge learning theo Learning Path do platform quản lý, phục vụ **học/ôn kiến thức** và **luyện kiến thức theo role/phỏng vấn**. Không suy job-readiness hoặc mastery từ practice.
- Admin vận hành topic, role nghề nghiệp, path, module, quiz, source, review, publish, update/version và lifecycle bằng normal product flow. Role nghề nghiệp trong taxonomy khác Auth role/capability.
- Creator content mới tập trung vào **một video chính + kinh nghiệm/tips + resources/files/links**, Free hoặc Paid. Không bắt Creator dựng curriculum/chapter LMS lớn khi product không cần.
- Dedicated support chỉ có khi exact offer/version policy thực sự cấp support; price hoặc enrollment đơn thuần không tự tạo nghĩa vụ. Giữ obligations/threads đã cấp theo legacy policy.
- Giữ version/history/permission/entitlement/payment/evidence cần thiết. Complexity tồn tại trong source không tự chứng minh cần KEEP.
- Chuẩn bị domain contracts sạch để automation tương lai tiêu thụ; **không redesign hoặc implement AI/Agent/RAG, service/framework mới**.

Audit phải trả lời chức năng nào đúng, sai, thiếu, trùng, over-engineered, chỉ còn compatibility, có thể remove/safe-off; test nào bảo vệ đúng behavior hoặc bảo vệ direction cũ; data/seed nào đang thay product operation.

## 2. Authority và cách đọc tài liệu

Đọc theo thứ tự và phạm vi, tránh coi tất cả records là current specification:

1. [AGENTS.md](../../../AGENTS.md): ownership, runtime/development rules, secrets và technical/human acceptance.
2. [Master Product Roadmap](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md): current direction/status và authority map. Roadmap không tự authorize stage mới.
3. M1–M5 records: [M1](M1-product-commitment-and-platform-responsibility.md), [M2](M2-knowledge-foundation.md), [M3](M3-continuous-learning-journey-and-grounded-personalization.md), [M4](M4-creator-ecosystem-with-additive-value.md), [M5](M5-ai-capability-platform.md). Đọc current closure/disposition trước baseline lịch sử.
4. [Pre-M6 audit/plan](PRE-M6-PRODUCT-AUDIT-AND-RECONCILIATION-PLAN.md), [Pre-M6 implementation checkpoint](../../../docs/testing/PRE-M6-IMPLEMENTATION-CHECKPOINT.md), [Simplification Plan](NEXTEDU-PRODUCT-SIMPLIFICATION-AND-RECONCILIATION-PLAN.md): phân biệt proposal, implementation đã có, partial, historical STOP và evidence có ngày.
5. Active ADR theo authority map: 001–004, 006–011, 014–016, 018; đối chiếu đúng owner/source cho boundary liên quan. Nếu roadmap hiện hành thay danh sách, ghi rõ delta thay vì dùng list này như authority độc lập.
6. Source/config/schema và fresh runtime/data quyết định behavior hiện tại. Nếu lệch ADR hoặc target, ghi conflict và hệ quả; không âm thầm đổi contract trong audit.

Lập reconciliation cho từng yêu cầu trong plans: `PLANNED / IMPLEMENTED-SOURCE / TESTED / RUNTIME-VERIFIED / PARTIAL / SUPERSEDED / UNKNOWN`, kèm source/evidence. Không đưa defect đã sửa trong source trở lại backlog chỉ vì checkpoint cũ còn ghi FAIL. Không rewrite historical acceptance để khớp target mới.

## 3. Audit scope toàn hệ thống

| Domain/capability | Nội dung bắt buộc khảo sát |
|---|---|
| Web/public shell | Routes/layouts/navigation, Home/search/discovery, BFF/server actions, role/capability gates, return intent, cache/revalidation, loading/empty/error/retry, mobile/keyboard/accessibility ở core flows |
| Auth/identity | Credentials/OAuth signup/login/link/refresh/logout/reset; identity continuity; canonical role/aliases; account status, current Creator credential; internal/public projections |
| Creator application/approval | Eligibility inputs, evidence/provenance/privacy, application/evidence-update states, duplicate submissions, Admin review/approve/reject/revoke/reinstate, session refresh, workspace/direct API access |
| Course/Knowledge/Catalog | Knowledge/Pack/Unit, topic/role/skill representations, platform và legacy paths, module composition, quiz/source/guide, rights, review, publish/update/withdraw/retire/replacement |
| Creator content | Single-video và legacy curriculum/contribution authoring, profile, Free/Paid offer, resources/media/transcript, update/version/retire, ownership và support disclosure |
| Learning/Goal | Catalog selection, GoalPlan/pins, one-active/history behavior, prerequisites/next action, save/resume/replacement, standalone learning và Course enrollment |
| Practice/assessment/evidence | Quiz/self-check, formal assessment authoring/publish/attempt/grading, practical submission/review/revision, retrieval/knowledge projections, completion/certificate distinction |
| Q&A/support | Offer-bound dedicated Q&A, legacy threads, Creator mutation permissions, platform tickets, Admin recovery, concurrency/stale acknowledgement, notifications và privacy |
| Admin operations | Normal UI/API cho content/taxonomy/lifecycle, users/Creator decisions, moderation, access/entitlement, order/reconciliation/media recovery, audit logs, configuration thực sự có effect |
| Payment/entitlement | Offer/version/order pinning, checkout/return, webhook signatures, idempotency, refund/revocation/reconciliation, payouts/activation flags, historical provider compatibility |
| Media | Upload/external registration/private delivery, asset ownership/references, deletion/detach/retention, publish races, transcript/caption provenance, storage provider dispatch |
| Notification | Producer intents/outboxes, delivery/read state, recipient/privacy, duplicate/retry behavior, owner policy và inert notification settings |
| Community/Technology | Core support/discovery value, privacy/moderation, relation với knowledge/evidence, optional feed jobs/source configuration, retention/reference preservation, duplicate surfaces |
| Schema/migrations | Prisma definitions, migration chronology, deployed shape, indexes/constraints/FKs, physical ghost tables, JSON snapshots, immutable và mutable fields, owner boundaries |
| API/shared contracts | Kong routes/identity, DTO/validation, ApiResponse, internal-secret/scope, shared types/aliases/dispatch, callers, backward compatibility và unused exports |
| Jobs/cache/events | Cron/startup tasks, cache readers/writers/invalidation/TLS, Kafka producers/consumers, transactional outbox/retry/DLQ/replay, environment activation và owner recovery |
| Scripts/seed/fixtures/packages | Root/service commands, bootstrap/reset/population/backfill/recovery, direct DB writes, fixture IDs/exclusions, hard-code, frozen artifacts, dependencies/build/generated code |
| Maintained tests | Từng unit/integration/architecture/smoke/E2E/browser-related case, setup/teardown, parameterized variants, assertions, mocks, skip conditions, mutations và normal test-path coverage |

Theo dõi mỗi capability xuyên suốt: **Web/caller → Kong → owner API/service → schema → events/read consumers → tests → runtime/data → target**. UI hoặc backend tồn tại riêng lẻ không đủ chứng minh flow hoàn chỉnh.

## 4. Phương pháp và thứ tự audit

### A. Snapshot và inventory ban đầu

- Ghi revision, working-tree state và thời điểm; giữ mọi thay đổi có sẵn. Phân biệt authored source với generated/dist/cache artifacts.
- Inventory workspace/service/package, module registrations, routes, schema/models, jobs, root/service commands và test configs. Chưa nhóm thành lanes.
- Lập capability register theo behavior/product journey và authority reconciliation theo §2.
- Lập service ownership map thực tế; tracing producer/consumer không chỉ dựa tên folder hoặc ADR.

### B. Inventory test cases trước khi chạy suites

- Thực hiện strategy tại §5; xác định maintained test universe, mutation/setup risks và normal discovery path.
- Đọc assertions/setup của từng case; nối case với behavior/source/caller. Test title không đủ.
- Các tests frozen/historical được inventory nhưng không tự chạy hoặc dùng qualify current product.

### C. Source/schema/API/caller audit

- Trace toàn capability register; tìm duplicate representations, missing owner guards, implicit defaults, hard-code, writes ở sai owner và non-product maintenance obligations.
- Kiểm tra cả normal UI/API lẫn direct/internal entry points, stale token/revision, retry/concurrency và unavailable dependencies.
- Với proposed REMOVE, tìm callers qua imports/exports, routes, Web actions, jobs, events, scripts/tests và records/version references; không kết luận từ một lần text search.

### D. Data/runtime và test execution

- Thu thập dữ liệu read-only trước, theo §6; kiểm tra config presence/target mà không xuất secrets.
- Chạy maintained suites theo normal commands, narrow tests trước rồi toàn maintained scope đã inventory. Ghi actual discovery/skip và đối chiếu expected inventory.
- Thực thi persona journeys và negative/recovery scenarios trên existing development runtime khi audit execution được authorize. Phân biệt development evidence với human/production evidence.
- Không mở generative provider, real-money operation, production data hoặc stage chỉ để audit. Runtime unavailable là evidence gap, không tự là product FAIL.

### E. Reconciliation và disposition

- Hoàn thành matrix §7 cho mọi important behavior; phân loại theo §8 với confidence/evidence/compatibility obligations.
- Kiểm tra missing core journeys, tests bảo vệ direction cũ, seed-only PASS và removal proofs.
- Chỉ sau các gate §12 mới tổng hợp findings thành chính xác 5 end-to-end problem lanes. Audit findings quyết định lanes, không có lane template định trước.

## 5. Test-case audit strategy

### 5.1 Inventory đầy đủ maintained universe

Đọc root/service/Web/package manifests, workspace/Turbo configuration, Vitest/Playwright configs, includes/excludes và setup/teardown. Inventory cả co-located tests không được normal commands discover, tests có trong source nhưng bị skip và stale compiled duplicates.

- Enumerate từng `test/it`, nested suites, `each`/parameterized variants, generated/data-driven cases; dùng static reading kết hợp runner list/collection khi phù hợp.
- Collection có thể chạy module-level side effects/setup: kiểm tra trước, không mặc định coi `--list` là read-only an toàn.
- Đối chiếu số cases discovered/executed/skipped với inventory. Với variants chỉ resolve ở runtime, ghi generator/input domain và resolved count; không lấy số test titles làm số cases.
- Mỗi case gắn stable audit ID, file/line, full title/variant, suite/command, maintained status, owner và behavior ID. Không cần đổi test code để thêm audit IDs.
- Đọc assertion, mocks, fixture origin và cleanup; chỉ rõ nó chứng minh domain behavior, transport/API contract, database invariant, UI flow hay helper output.

Inventory tối thiểu:

| Trường | Nội dung |
|---|---|
| Test identity | Audit ID, file/line, title/variant, owning package/suite |
| Discovery | Normal command/include/exclude, executed/skipped/conditional/not-discovered/frozen |
| Behavior | Capability/behavior ID, source/function/API, caller/journey |
| Assertion | Điều thật sự được assert; điều title claim nhưng không assert |
| Setup | Mock/provider/development DB/seed/manifest, preconditions, reset/cleanup và mutation risk |
| Product alignment | Current target invariant, legacy obligation hoặc out-of-scope purpose |
| Result/evidence | Lần chạy/ngày/command/exit, actual result, limitation; chưa chạy ghi NOT RUN |
| Proposed test action | KEEP / UPDATE / MERGE / REMOVE / LEGACY-ONLY / MISSING COVERAGE; lý do và dependency |

### 5.2 Đối chiếu behavior, không chỉ test status

Với từng important behavior, kiểm tra:

1. **PASS nhưng bảo vệ sai direction:** ví dụ cho self-selected Creator hoặc role-only/preapproval draft nếu source còn behavior đó. Ghi assertion xung đột target; không coi suite xanh là acceptance.
2. **PASS nhờ fixture:** account/credential/content/projection được seed thẳng, bỏ qua application/review/publish hoặc normal Admin operation. Tách fixture contract test khỏi product journey acceptance.
3. **Code có nhưng thiếu caller/test:** đường API/job đăng ký nhưng không có consumer/coverage; kiểm tra external/history trước disposition.
4. **Test có nhưng không còn product value:** duplicate helper tests, dead endpoints, obsolete experiments/benchmarks. Test không tự tạo lý do KEEP feature.
5. **Critical missing coverage:** approval/revocation, stale publish, exact pins, payment retry, media/history deletion, policy outage, access isolation và support entitlement.
6. **Legacy coverage phải giữ:** absent metadata dispatch, aliases/deep links, existing promises/threads, pinned versions/attempts/orders/certificates. Không update expected values để viết lại history.
7. **False confidence:** weak assertions, swallowed errors, broad skip, mock-only service integration, coverage chỉ đọc một happy path, architecture regex không chứng minh ownership toàn diện.

Audit stage ghi missing/incorrect tests và scenario cần kiểm; không sửa hoặc viết test implementation trong lượt tạo plan. Khi chạy audit, không tạo ad-hoc browser harness hoặc sửa tests chỉ để ra PASS.

### 5.3 Execution coverage và evidence limits

- Bao phủ toàn maintained unit, integration, architecture, smoke và E2E cases; duplicate generated tests không được tính như coverage mới.
- Case không thể chạy phải có lý do/config/dependency rõ và phương án xác minh; không chuyển SKIP thành PASS.
- Database tests và E2E có mutations phải qua development target gate và coordinated scenarios. Không gọi root test command trước khi biết global setup có reset dữ liệu nào.
- Dùng Playwright MCP cho fresh UI/API runtime, giữ maintained Playwright regression journeys. Console/network và actual owner responses là bằng chứng, screenshot đơn thuần không đủ.
- API behavior quan trọng cần kiểm trực tiếp dù UI giấu nút; UI đúng không chứng minh permission policy đúng.

## 6. Data/seed/runtime/legacy audit strategy

### 6.1 Owner data và schema

- Dùng existing development target protection; read-only transactions, bounded queries/timeouts và sanitized aggregates. Không in connection strings, tokens, passwords, personal evidence hoặc provider secrets.
- Inventory table/model/status counts, relations, JSON/version snapshots, lifecycle/references và migration state. Phân biệt empty, unreferenced, seed-only, active historical và live runtime data.
- So deployed shape với Prisma/migrations: ghost tables, obsolete indexes/constraints, drift, duplicate storage. Empty table không tự đồng nghĩa có thể drop.
- Kiểm tra nguồn tạo record: owner commands, ingestion, backfill, seed trực tiếp hoặc fixture. Counts không chứng minh public/API availability.
- Đọc nhiều owner DB cho audit không authorize cross-DB runtime access trong architecture.

### 6.2 Seed/script/hard-code

- Trace từng maintained command, seed family, fixture namespace, reset/global setup, content manifests, role/credential grants, fabricated projection/evidence và visibility exclusion.
- Phân biệt **development bootstrap/test fixture**, **historical evidence**, **safety allowlist**, **intentional accepted coverage pin** với **runtime product policy/operation hard-code**.
- Xác định Admin cần thực hiện operation nào nhưng hiện phải sửa code/manifest/SQL, chạy seed/backfill/export script hoặc restart job.
- Kiểm tra idempotency, target scope, ownership, historical record rewrites, side effects khi import/startup, cleanup và normal execution reachability.
- Không đề xuất xóa target allowlists hoặc exact accepted coverage pins để đạt mục tiêu “không hard-code”. Không biến seed-generated evidence thành mastery/human validation.

### 6.3 Runtime/persona scenarios

Audit execution ưu tiên existing services/Docker/Kong/Neon. Kiểm tra owner health và upstream readiness, không chỉ Gateway 200. Kiểm tra config hiện có trước khi kết luận thiếu ENV/provider config; chỉ hỏi giá trị bên ngoài khi thật sự thiếu và integration nằm trong authorized scope.

Định nghĩa bounded technical scenarios trước khi chạy:

- Learner mới: signup/return intent → chọn knowledge hoặc role path → đọc/source/quiz → save/reload/resume/history → version/lifecycle recovery.
- Cùng Learner: application/evidence → Admin review/approve/reject → refresh/workspace → single-video/resources Free/Paid → update/retire → credential revoke/reinstate; learning/history vẫn cùng ID.
- Admin: topic/role/path/module/quiz/source CRUD/review/publish/lifecycle; user/Creator decision; content/moderation; access/order/media/platform-support recovery.
- Negative/recovery: direct API, stale tokens/revisions, two tabs/concurrent commands, duplicate retry, owner outage, withdrawn/unavailable content, refund/revocation, private media, NONE support và legacy obligations.

Trong lượt tạo plan không chạy scenarios hoặc start/stop runtime. Khi audit execution được authorize, scenarios dùng development rules/accounts; chỉ task-owned data, tránh reset historical state. Phân loại mutation trước, serialize shared runtime/reset/migration, cleanup scenario users/data qua owners theo reference/history policy. Không tạo DB/stack mới nếu environment hiện tại đủ. Real provider-money và human study không được suy từ audit request.

### 6.4 History và compatibility

- Inventory legacy API callers, role/URL/DTO aliases, version dispatch, event schemas/storage prefixes và records đang pin vào content/offer/evidence cũ.
- Baseline/hash comparison phải phân biệt additive schema fields, authorized mutable lifecycle metadata và immutable semantic content. Không sửa baseline, normalize timestamp hoặc ignore JSON rộng để biến FAIL thành PASS.
- Record GoalPlan `5ee279f7-4981-4a95-852b-7f9586d9c086` từng có unexplained drift: xem như known residual cần xác minh từ existing evidence, không kết luận corruption hoặc timestamp-only, không sửa record. Fresh audit kiểm tra có drift mới hay không.
- Historical M5 fixtures/runners/source snapshots giữ bytes/path và disposition đã chốt; không chạy lại provider experiments hoặc dùng chúng qualify current core.
- Compatibility phải có named consumer/record obligation, owner và điều kiện kết thúc; không giữ dead writes vô thời hạn chỉ vì route từng tồn tại.

## 7. Các câu hỏi bắt buộc và behavior evidence matrix

Với **mỗi capability**, trả lời:

1. Người dùng nào cần nó, ở bước nào trong ba persona journeys? Có product value hiện tại hay chỉ historical obligation?
2. Entry point/caller thực tế nào dùng nó? Public/internal/job/script/test-only? Còn registered nhưng unreachable không?
3. Source đang làm gì; owner API/schema/event nào authoritative? Có service đọc DB hoặc quyết policy của owner khác không?
4. Permission/eligibility/resource ownership dựa current authority hay token role/seed/UI? Outage/stale state có fail-closed không?
5. Admin/Creator/Learner có làm operation qua normal UI/API không? Field nào mất khi round-trip; flow nào chỉ work qua seed/SQL/script?
6. Test cases nào assert behavior này; assertions/setup thật sự chứng minh gì; có cases bảo vệ direction cũ hoặc skip critical paths không?
7. Runtime/data hiện tại xác nhận behavior nào, từ ngày/command/scenario nào? Phần nào chưa quan sát được?
8. Nó dùng version/pins/history/evidence/support/entitlement ra sao? Thay đổi/removal ảnh hưởng records nào?
9. Có model/API/flow khác làm cùng việc không? Authority/read model/source draft/immutable snapshot là distinct purpose hay duplication?
10. Complexity nào cần vì invariant; phần nào chỉ tồn tại để duy trì experiment/fixture/legacy authoring?
11. Khoảng thiếu tối thiểu là sửa existing flow, nối consumer hay capability thật sự chưa có? Reuse nhỏ nhất ở đâu?
12. Disposition nào hợp lý, evidence đủ chưa, compatibility/cleanup gate và acceptance cần gì?

Matrix bắt buộc cho mọi important behavior:

| Behavior ID/journey | Source behavior/owner/API/schema | Tests đang bảo vệ + assertions/setup | Runtime/data hiện tại | Product target/legacy obligation | Gap/conflict | Disposition + proof/limit |
|---|---|---|---|---|---|---|
| Điền trong audit execution | File/line/symbol/caller | Case IDs; pass/skip/not-run riêng | Fresh evidence có ngày hoặc UNKNOWN | Target và authority refs | Correct/incomplete/wrong/duplicate/unneeded/unknown | Không suy từ PASS đơn thuần |

Đối chiếu hai chiều: capability → tests và test → capability/caller/value. Mỗi critical flow thiếu test phải có finding; mỗi orphan test/code/data phải có compatibility/value check, không tự động delete.

## 8. Classification và finding record

| Disposition | Điều kiện sử dụng |
|---|---|
| **KEEP** | Phục vụ target/invariant hoặc named historical obligation; behavior đúng có evidence phù hợp. Thiếu runtime evidence phải ghi limit, không gọi toàn flow PASS |
| **FIX** | Capability cần nhưng sai/incomplete; minimal correction bảo toàn authority/history |
| **SIMPLIFY** | Value còn nhưng UX/model/operation có bước hoặc abstraction thừa; giảm complexity không mất invariant |
| **MERGE** | Nhiều flow/model/API cùng purpose; chọn một authority và chuyển callers, giữ distinct snapshots/owners cần thiết |
| **REMOVE** | Không còn target value, consumer/operation/reference/history obligation; replacement/cutoff/cleanup proof đã đủ |
| **LEGACY-ONLY** | Còn obligations/records/callers lịch sử; giữ read/dispatch/lifecycle cần thiết, không mở rộng new product default. Named consumers và exit condition rõ |
| **SAFE-OFF** | Capability chưa đủ đúng/qualified hoặc ngoài target; chặn initiation/activation tại owner, vẫn xử lý historical obligations/recovery cần thiết |

Một capability có thể KEEP historical reads nhưng SAFE-OFF new writes; ghi rõ behavior boundary. **UNKNOWN/EVIDENCE GAP** là trạng thái bằng chứng, không ép thành KEEP/REMOVE hoặc technical blocker.

Mỗi finding cần: ID, severity/impact, affected persona/behavior, observed source/test/runtime/data, target/ADR conflict, confidence/limit, root cause, smallest disposition, producer/consumer files/services, compatibility/invariant, acceptance và dependency. Phân biệt root cause với triệu chứng UI/API/test trùng của cùng vấn đề.

## 9. Evidence phải có trước kết luận

- **Source:** exact file/line/symbol và traced callers/side effects; registration/config path nếu behavior conditional.
- **Schema/API:** owner models/migrations/constraints, request/response/error/version contracts, Kong/internal boundary và consumers.
- **Tests:** case-level inventory, assertion/setup, executed command/date/result, skips/discovery gaps; không chỉ suite totals hoặc coverage percentage.
- **Runtime:** actual request/browser steps, sanitized response/state, owner readiness, negative/recovery observation; không dùng mock UI làm integrated PASS.
- **Data:** owner-scoped read-only counts/status/reference/provenance, schema drift và history comparison có interpretation rõ.
- **Authority:** current target/roadmap/ADR và relevant historical obligation; nêu conflict nếu source khác.
- **Removal:** consumer/reference/value proof, replacement/cutoff và migration/rollback/history constraints.

Các nhãn evidence: `SOURCE-CONFIRMED`, `TEST-ASSERTION`, `FRESH-RUNTIME`, `DATA-OBSERVED`, `HISTORICAL-ACCEPTANCE`, `INFERRED`, `UNKNOWN`. Ghi ngày/revision và phạm vi cho mỗi kết luận. Không có kết luận “toàn hệ PASS” từ unit tests, table counts hoặc historical reports.

## 10. Invariants tuyệt đối không được phá

- Same user identity; learning/enrollment/order history không mất khi approve/revoke Creator. Account suspension là policy khác credential restriction.
- Immutable published content/assessment/catalog/offer snapshots, stable keys/content hashes và sole publish authority; update bằng version mới, không sửa version cũ tại chỗ.
- Exact enrollment/selection pins, version-bound attempts/grading/producer/requirement hashes; không auto-repin/regrade/transfer evidence theo title hoặc concept giống nhau.
- Self-check, consumption/completion, mastery/VERIFIED và certificate là các kết luận khác nhau theo owner policy.
- Entitlement/price/support từ exact offer/enrolled version; absent legacy metadata khác malformed explicit metadata; không tước nghĩa vụ/threads đã cấp.
- Payment signature/idempotency/order snapshots, transactional outbox/consumer retry/DLQ/reconciliation; tắt new checkout không được bỏ xử lý existing receipts.
- Published/retired referenced media/resource bytes và transcript/caption provenance; không xóa/detach phá history, không rehost khi thiếu rights.
- Kong JWT identity injection, owner resource checks, internal-secret/scope, input validation, fail-closed authority; UI hide không thay API enforcement.
- Per-service database ownership; Kafka consumers idempotent, owner-specific replay. Outboxes không được gộp chỉ vì tên giống.
- Source/rights/editorial review và truthful coverage; seed/title/publish không tự promote exploration thành supported-live.
- M1–M5 acceptance/raw evidence/frozen artifacts giữ đúng ngày/phạm vi; không mở stage hoặc generative AI/real operations bằng audit.
- Không log/commit/document secrets hoặc private professional evidence. Giữ development target protections.

## 11. Quyết định feature không còn cần và capability còn thiếu

### 11.1 Proof cho REMOVE/over-engineering

Không dùng “ít user”, “ít rows”, “nhiều code”, “không có menu” hoặc “test không chạy” làm proof đơn độc. Kiểm tra:

- Có value trong target journeys/mandatory operations không?
- Có live/internal/external callers, jobs/events/scripts hoặc deep links cần giữ không?
- Có records/pins/FKs/resources/payment/evidence/history phụ thuộc không?
- Có replacement thực sự cover invariants, recovery và owner boundaries không?
- Complexity là authoritative state/versioned snapshot/cache projection khác purpose, hay thật sự duplicate authority/flow?
- Remove có giảm operation/test/dependency cost mà không tạo subsystem/compatibility bridge lớn hơn không?

Chỉ REMOVE khi proof đủ. Nếu chỉ new initiation không còn value nhưng history còn cần, LEGACY-ONLY/SAFE-OFF. Với external caller không xác minh được, ghi UNKNOWN và concrete deprecation verification; không giữ compatibility mơ hồ vô thời hạn hoặc xóa ngay.

### 11.2 Proof cho missing capability

Lập journey completeness matrix cho Learner, approved Creator và Admin, gồm normal, direct API, negative và recovery. Ở mỗi bước đánh dấu `NORMAL FLOW VERIFIED / BACKEND-ONLY / UI-ONLY / SEED-SCRIPT-ONLY / PARTIAL / MISSING / UNKNOWN`.

Capability thiếu khi một bước bắt buộc của target không có normal owner operation hoặc không thể nối end-to-end. Phân biệt thiếu product operation với thiếu content breadth/human evidence/provider qualification. Trước đề xuất thêm entity/API, kiểm tra reuse owner command/model/UI hiện có; chỉ thêm minimal capability cần hoàn thành bước bị thiếu.

Không tự thêm reputation scoring, curriculum engine, mastery engine, SLA/capacity engine, marketplace expansion, topology rewrite hoặc AI để giải quyết missing evidence. Thiếu human participants không chặn technical acceptance; criteria thật sự cần human giữ **HUMAN VALIDATION PENDING**.

## 12. Audit completion gate và suy ra đúng 5 problem lanes

Chỉ tổng hợp lanes sau khi:

- Mọi domain §3 có inventory/tracing và verdict hoặc evidence gap được chỉ rõ.
- Toàn maintained test universe có case/variant inventory, behavior/assertion/setup mapping, discovery/result/skip disposition; không chỉ tổng PASS.
- Important behaviors có đủ matrix §7; critical untested flow, orphan code/test/data và seed-only PASS đều được nêu.
- Three-persona completeness matrix, normal Admin operation gaps và cross-service policy conflicts đã reconcile.
- KEEP/REMOVE/legacy/safe-off candidates có consumer/history proof tương ứng; current và historical evidence không bị trộn.
- Runtime unavailable/config/test chưa chạy được ghi đúng giới hạn. Nếu gap có thể đổi lane boundary/disposition, phải giải quyết hoặc ghi cụ thể phần grouping còn provisional; không claim audit acceptance toàn hệ khi chưa đủ evidence.

Sau gate, thực hiện:

1. Deduplicate findings theo root cause, authoritative owner và journey bị ảnh hưởng.
2. Tạo **chính xác 5 problem lanes từ findings**, mỗi lane đủ lớn để hoàn thành một problem cluster end-to-end, không chia máy móc theo UI/backend/test hoặc theo số service.
3. Mỗi finding có một primary lane; dependencies/consumer changes được ghi riêng, không assign đồng ownership.
4. Kiểm tra độ lớn, critical-path dependencies và khả năng parallel implementation; shared schema/type/module/route/file có một owner duy nhất.
5. Cross-lane contract nêu write ownership, producer/consumer order, migration/runtime serialization, compatibility cutoff và final integration order.
6. Mỗi lane có current problems/root cause, target capability, disposition, minimal change units, dependencies, invariants, E2E acceptance, cleanup và STOP condition.

**Không có tên hoặc phạm vi của 5 lanes trong plan này.** Findings phải quyết định cấu trúc; không ép evidence vào 5 nhóm có sẵn.

## 13. Deliverables và STOP của audit

Audit execution phải bàn giao:

- Diagnosis ngắn và authority/plan-to-source reconciliation.
- Capability/behavior register và source → test cases → runtime/data → target → disposition matrix.
- Test-case inventory cùng wrong-direction PASS, fixture-only PASS, orphan tests/code, missing coverage và executed/skipped/not-run limits.
- Data/seed/hard-code/legacy/ownership inventory; KEEP/REMOVE/LEGACY-ONLY/SAFE-OFF candidates với proof.
- Three-persona missing-capability matrix; technical contracts cần ổn định để automation tương lai dùng an toàn.
- Chính xác 5 findings-derived lanes, conflict/dependency/shared-owner contract và implementation priorities/acceptance/STOP.

Giữ outputs ở mức cần review/implementation; không tạo recap/evidence/architecture documents hàng loạt. Không sửa source/tests/schema/data để “hoàn thành audit”; findings không phải authorization implementation. Scenarios trong audit execution chỉ tạo technical/development evidence theo §6, không human/production claims.

**STOP của audit:** đủ inventory và evidence để quyết định core/disposition/5 lanes, hoặc limitations còn lại được nêu rõ không bị che bằng PASS. Không triển khai fixes, mở stage, gọi AI/provider experiments hoặc kéo thêm feature. Nếu blocker còn ảnh hưởng kết luận, báo pending concrete evidence; không gọi plan hoặc partial source scan là completed whole-system audit.

**AUDIT PLAN ONLY — NO IMPLEMENTATION.** M1–M5 historical evidence và immutable history giữ nguyên; stage status tiếp tục theo Master Roadmap.
