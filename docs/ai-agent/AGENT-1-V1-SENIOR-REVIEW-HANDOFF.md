# Agent 1 v1 — Senior technical review handoff

**HOLD · chờ PO trực tiếp nghiệm thu.** Dùng [capability matrix và lượt LIVE mới](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md#functional-completion--lượt-codex-và-po-ngày-2026-11-18) cho trạng thái hiện hành. Các snapshot phía dưới giữ bối cảnh từng đợt stabilization.

### Evidence cần giữ cho review sau PO test

- SQL/Python qua real Gemini → Catalog → Owner preview; cập nhật thứ tự được ghi ở revision mới, giữ bản chỉnh trước khi gửi qua reload. Đối chiếu [Operator UI](../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-panel.tsx), [draft state](../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-state.ts), [browser regression](../../tests/e2e/roadmap/learning-operator.spec.ts).
- Node.js exact CREATE `8c0eb4e5-cac1-80b4-a925-0cb2bbb37768`, revision 1, command/receipt `0527fa2b-7022-8e82-815f-d801689b47cf`; job `f1ba6823-1775-4516-bf87-010a35bbc9aa`. [My Roadmap](http://localhost:3000/my-roadmaps/648263cd-dd3e-40ba-9075-db9ae9d7d598) có 5 canonical refs như preview. Giữ grant và journal gốc.
- [Operator admission](../../services/ai-service/src/learning-operator/operator-task.service.ts) đếm draft trước cửa sổ ở global cap, giữ UNKNOWN và chỉ loại draft đã nhả lease/slot ở actor-scoped admission. Kiểm riêng stale/active task ở hai phiên. [Operator runner](../../services/ai-service/src/learning-operator/operator-runner.service.ts) hỏi một lần sau search rỗng và giữ title trong tool args. Ca backend LIVE cũ dẫn đến NO_MATCHING_SKILL trước provider. PO runtime chứa hai sửa đổi này. Bản kế tiếp tra lại Skill từ preview trước khi feedback không chứa tên Skill. Checkpoint mới chỉ gửi IDs nằm trong tập đã đọc lại. Source có RED/GREEN và build. Fresh LIVE của bản kế tiếp còn mở.
- Outstanding gồm đường trong Agent cho APPEND/A5 và Companion-origin CLONE trên browser profile hiện hành, cùng cách cấp exact grant cho PO trong phiên mở. Hiện xác minh CREATE bằng hai pha inference và exact Apply, có journal riêng. Bước tiếp theo là nối lại từng allowlist operation/target qua `ADD_SKILL`, `REMOVE_PLACEMENTS`, `RENAME_TITLE`, `REORDER_PLACEMENTS` và CLONE proposal hiện có, với grant đúng revision/hash và E2E riêng cho từng effect. Chỉnh Item trong draft CREATE trước lần lưu đầu cần quyết định riêng về shape của SKILLS recipe.

**Baseline trước functional completion · 2026-11-18 · Development.** Các mục A–E giữ kết quả và câu hỏi tại checkpoint trước. Baseline source là `163d2b99` cùng working tree chưa commit. Dùng `git diff HEAD --` trên các đường dẫn bên dưới và đọc thêm [Final Closure Report](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md), [Architecture Standards](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) và [Manual suite](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md).

## A. Architecture & Design

| Boundary | Quyền sở hữu và điểm review |
|---|---|
| Web và Kong | Web giữ session và expected actor trong BFF, Kong xác minh JWT và chuyển request đến owner facade. Đọc [Web API client](../../apps/web-client/src/lib/server/api-client.ts), [Companion BFF](../../apps/web-client/src/lib/server/learning-companion-bff.ts), [Operator BFF](../../apps/web-client/src/lib/server/learning-operator-bff.ts) và [Kong routes](../../kong.yml). |
| Auth, Catalog, Learning | Auth xác minh bearer và session hiện hành. Catalog sở hữu public canonical resources. Learning resolve context, kiểm read/export rights, giữ native command, proposal revision, grant/fence, receipt và readback. [Auth session](../../services/auth-service/src/auth/session.service.ts#L417) · [Learning facade](../../services/learning-service/src/modules/agent-owner/facade/agent-facade.controller.ts) · [Learning Owner](../../services/learning-service/src/modules/agent-owner/agent-owner.service.ts) |
| AI và provider | AI sở hữu conversation/task state, orchestration, tool allowlist, request ledger và outbox. Model hướng dẫn và đề xuất qua tool contract. Business mutation chạy qua Learning Owner. [Companion](../../services/ai-service/src/learning-companion/companion.service.ts) · [Operator runner](../../services/ai-service/src/learning-operator/operator-runner.service.ts) · [Operator tools](../../services/ai-service/src/learning-operator/operator-tools.ts) · [Central provider](../../services/ai-service/src/capabilities/ai-capability.service.ts) |

Coupling chính là control epoch và proposal revision xuyên Web, AI và Learning. Khu vực cần review maintainability là state logic trong hai orchestration service lớn, propagation profile/terms và kiểm tra giao thoa giữa worker recovery với Owner receipt recovery. Qualification có admission/budget scope riêng rồi vào cùng dispatcher, Kafka và worker claim/execute. Kiểm tra xem các điểm nối có giữ semantics khi chuyển sang session của PO không. [Qualification runner](../../services/ai-service/src/qualification/runner.ts) · [Kafka delivery](../../services/ai-service/src/qualification/kafka-delivery.ts)

## B. Security & Data Integrity

- **Agent ingress.** BFF → Kong → facade vẫn là public route. AgentAccountGuard yêu cầu Auth xác minh bearer khớp actor/role trước khi kiểm verified Learner. Source nay dùng cùng guard trong mọi môi trường. Loopback chỉ giảm exposure của Development. Các route Learning ngoài Agent và topology serving cần xác minh mạng riêng. [Agent account guard](../../services/learning-service/src/common/auth/active-account.guard.ts) · [Guard tests](../../services/learning-service/test/auth/active-account.guard.test.ts) · [Production Compose](../../docker-compose.production.yml)
- **RBAC và quyền dữ liệu.** Current ACTIVE verified Learner, expected-actor shell và owner filter phải cùng đúng. GENERAL/PUBLIC binding và quyền read/export là hai điều kiện riêng. Kiểm tra dữ liệu private/premium trong context, history và tool output bị loại trước provider dispatch. [Context policy](../../services/learning-service/src/modules/agent-owner/companion/companion-context.ts) · [Qualification guard](../../services/learning-service/src/modules/agent-owner/facade/qualification-guard.ts)
- **S1/S2/S3 production gates.** S1 Redis least privilege/ACL/TLS và disposition của credential exposure. S2 Auth/Gateway signer và effective ingress/header normalization. S3 issuer/audience/scope/purpose, signature, user intent/body/path/time binding và proof loại credential generation cũ. Security owner phải đối chiếu trên target định phục vụ. [RS-3 security gates](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#rs-3--p1-serving-gate-effective-security-routing-and-stop-boundary-05-day--owner-wait)
- **Native effects.** Confirm bằng UI phải bind exact target, revision, hash, epoch, actor, expiry và quyền hiện hành. CAS/fence và idempotency bảo vệ native command; receipt/readback phân biệt COMMITTED, APPLIED_UNVERIFIED và UNKNOWN. So sánh các đường CREATE, CLONE và edit vì chúng có các owner contracts khác nhau. [Owner service](../../services/learning-service/src/modules/agent-owner/agent-owner.service.ts) · [Personal roadmap commands](../../services/learning-service/src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.ts)

## C. Reliability & Runtime

### Phân loại tám outbox lịch sử

Snapshot chỉ đọc trên AI owner Development DB. Cả tám đều v2 `RUN_COMPANION`, `CLAIMED`, generation 5, delivery revision 1, executionAttempts=1, publishAttempts=0, không có active target slot/lease. Cột job ghi đủ UUID cho truy vấn nội bộ.

| Outbox job | Target/provider evidence | Disposition |
|---|---|---|
| `95f1f8fe-9a2f-49cd-94ff-a637dc35f030` | Turn UNKNOWN, request `7b449822-4b5f-80fe-8811-b0bc4ef6cf85` UNKNOWN, GENERATE UNKNOWN | Retain, giữ reservation và fence |
| `ade397e0-5a84-479c-8b0b-fc39c896b787` | Turn COMPLETED, request `db986fd5-957c-81a2-ac48-121e97132694` SETTLED | Retain, evidence thực thi và accounting |
| `b0bfc8fc-8475-4714-bf0d-0585aefc0f2f` | Turn COMPLETED, request `f2bfd241-4554-893d-96ed-3882062be182` SETTLED | Retain, evidence thực thi và accounting |
| `fcfe233d-e3f4-4d8a-8acc-1717ca09f3aa` | Turn COMPLETED, request `73188d23-78a2-878b-a39a-1b77c67877e4` SETTLED | Retain, evidence thực thi và accounting |
| `78b1a949-acf0-41d0-9221-ccac4779bac0` | Turn UNKNOWN, request `de7698e9-21d1-8acb-9630-d3a30f139edf` UNKNOWN, hai attempt SETTLED | Retain, cần giải thích request/attempt mismatch |
| `5e864b37-9423-42df-8d95-d88a3f37c6c5` | Turn UNKNOWN, request `e4c94cf2-6e7b-8d49-96f8-f0affd23a6d0` UNKNOWN, GENERATE UNKNOWN | Retain, giữ reservation và fence |
| `7d6e3156-e5c0-446c-b81e-7e0b45153907` | Turn UNKNOWN, request `0c87705a-5534-8763-b34a-f3ac20b4ea3b` UNKNOWN, GENERATE UNKNOWN | Retain, giữ reservation và fence |
| `b182157e-9d85-45c3-8b79-a18205eb7bbe` | Turn UNKNOWN, request `fc8bf4da-a416-8eff-83ac-b84f87b31c20` FAILED, COUNT SETTLED | Retain certainty/accounting, không suy GENERATE an toàn để replay |

**Cleanup và cách ly:** 0 xóa, 0 rewrite, 0 replay. Tổng historical provider UNKNOWN vẫn 7. Kafka main topic có 3 partitions, các AI consumer group quan sát được đều không có active member, Redis global worker permit không có member. Broker metadata/permit snapshot chỉ chứng minh trạng thái tại lúc kiểm. Job lịch sử được cách ly vận hành bằng việc giữ consumer/dispatcher chung dừng và dùng exact stage khi chạy scoped LIVE. Phân tích khả năng đóng outbox terminal trong tương lai cần proof bảo toàn evidence và chỉ tác động exact row, không chạy recovery sweep trên toàn queue để làm sạch báo cáo.

### Đường kiểm chứng

- **Real Gemini E2E có trước, giữ nguyên kết quả.** Run `dd2b1bc7-3681-40ba-8789-d3c885d2833c`, [conversation](http://localhost:3000/my-roadmaps/operator?conversation=d8cfa563-3d16-4420-8278-fbcbfadcf8cd), provider request `fce0afb7-82c1-8cb0-a633-42daa979c211` và `bec68cd0-be12-806e-adca-d6c908b70f03`. Hai v2 outbox jobs `05c78778-3218-4bc2-9e92-6c8203f9d687` và `3dcc2d12-5145-4010-92ac-ac5f4b272074`. 2 COUNT/2 GENERATE SETTLED, observed 5 µUSD, mỗi job publish và execute một lần. Authenticated Playwright reload đã đạt. Batch này đã đóng.
- **Real dependencies, synthetic provider.** [Bound job regression](../../services/ai-service/test/learning-operator/jobs/background-worker-delivery.runtime.test.ts) xác minh dispatcher/Kafka/Redis/DB và outbox fixture ngoài scope giữ nguyên. Không dùng cho chất lượng model, native effect hoặc recovery restart nhiều process.
- **Chưa verified fresh.** C2 grounding, O1/O2, native operations và recovery dưới topology serving. Historical evidence về Operator/CREATE/CLONE ở [FC §16](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#16-final-closure-execution-fc-w1--fc-w2--development-verified-ready-for-po-acceptance--2026-11-16) và [Final Handoff](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md). Đối chiếu transaction/receipt/grant, không lấy screenshot làm proof duy nhất.
- **Historical receipt pointers.** FC CREATE task `a2919aee-480d-8bf2-8799-d209427f3f14`, Owner receipt `114bddd8-d3e7-893e-97fc-3352033f5221`, readback revision 1. CLONE campaign ngày 06/11 ghi command `d96a69f9-c996-4728-99bd-f9843e2e7505` và plan `0185e2d3-607b-48d8-9c1a-6cd52a4d5077`. Chỉ sử dụng để truy evidence lịch sử.
- **Fresh ingress/session.** Learning build exit 0. Hai suite Learning guard 48/48, gồm trường hợp thiếu session proof ở cả Development và Production configuration. Browser Development qua Web/Kong đọc conversation của Student 200, không session 401, expected actor lệch 409 với payload rỗng. Negative test actor/role được kiểm ở tầng guard; chưa có campaign cross-actor A/B hoặc production network mới.
- **Critical source/diffs:** [Outbox](../../services/ai-service/src/learning-operator/jobs/background-job-outbox.ts), [Dispatcher](../../services/ai-service/src/learning-operator/jobs/background-job-dispatcher.service.ts), [Worker](../../services/ai-service/src/learning-operator/jobs/background-job-worker.service.ts), [Recovery](../../services/ai-service/src/learning-operator/jobs/background-job-recovery.service.ts), [Redis permit](../../services/ai-service/src/learning-operator/jobs/background-worker-permit.store.ts), [Call budget](../../services/ai-service/src/capabilities/qualification-call-budget.ts), [Operator claim](../../services/ai-service/src/learning-operator/operator-task.service.ts). Chạy `git diff HEAD -- services/ai-service/src/qualification services/ai-service/src/learning-operator/jobs services/learning-service/src/common/auth`, và mở file untracked được liên kết riêng.

## D. Quality & Functional Correctness

Mẫu SQL JOIN đã đạt factual correctness và continuity. Cần đọc transcript/citations đối chiếu canonical publication và exact selected resource cho C2. Dùng M04/M05 để xác minh tool search/read thuộc đúng goal, prompt clarification có ích và proposal giữ learner constraints. Đánh giá kết quả đủ dùng theo dữ kiện thật và target đúng. Câu trả lời ngắn hay proposal ít tối ưu có thể chấp nhận. Đánh dấu FAIL khi nguồn bịa, mất scope, state success giả hoặc sai actor. Kiểm trực tiếp loading/poll states, safe errors tiếng Việt và retrieval degraded path. Dùng correlation/attempt IDs trong kênh kỹ thuật bảo vệ, tránh raw prompt và raw exception logging.

## E. Findings và quyết định cần Senior phản biện

| Mức | Finding và cách đối chiếu | Disposition |
|---|---|---|
| P0 | Chưa xác nhận P0 mới trong scope thực thi. Wrong-actor, wrong-target, duplicate hoặc effect thiếu grant là tiêu chí dừng. Dùng M06/M10 và exact receipts cho negative evidence được phép. | MUST FIX BEFORE USABLE nếu phát hiện |
| P1 | Manual LIVE còn khóa do lượt finite đã đóng, staged runner hiện bind trước request IDs. Quan sát capability flags và nút gửi ở URL Development. | MUST FIX BEFORE USABLE. Cần brokered bounded PO session, giữ authority/meter ở backend. |
| P1 | Public grounding và Operator chưa có fresh real provider evidence trên current wiring. Dùng M02–M05 khi allowance hợp lệ. | MUST VERIFY BEFORE USABLE |
| P1 | Tám outbox lịch sử có target terminal nhưng delivery `CLAIMED`. So sánh exact rows và request states ở bảng trên trước khi cho consumer chung chạy. | Isolated Development chấp nhận. Review exact readback-only terminalization trước khi mở consumer chung. |
| P1 | S1/S2/S3 và effective serving ingress chưa closed. Source Agent hardening và loopback evidence chưa thay target qualification. | PRODUCTION GATE |
| P2 | AI and Learning giữ idempotency, phase state, revisions và leases ở nhiều lớp. Kiểm khả năng giảm trùng lặp telemetry và ranh giới state ownership sau baseline, giữ contract. | DEFER |
| P2 | APPEND/A5/edit/archive có native contracts theo lịch sử nhưng không exposed trong Operator MVP hiện tại. Kiểm `assertMvpTask` và capabilities trước khi mở test. | DEFER theo frozen scope |
| P3 | Chất lượng câu chữ và tối ưu proposal có thể khác nhau theo model/case. Chấm theo nguồn, nội dung cơ bản đúng và hành động an toàn. | ACCEPT WITH LIMITATION |

### Câu hỏi review độc lập

1. BFF → Kong → Auth/Agent guard có bind đúng bearer, actor và effective role trên tất cả Agent routes, kể cả deep link, upload và action routes không?
2. Deployment nào bảo đảm raw Learning, Auth, Catalog và AI listeners không tới được từ trust zones ngoài dự kiến?
3. Có thể bind browser admission ID và quota cho một PO session hữu hạn, giữ cùng handler/worker và không cho request ngoài allowlist, bằng cơ chế nào ít thay đổi nhất?
4. Với tám historical jobs, có đường terminalization exact-CAS bảo toàn journal, offsets, receipts, leases và UNKNOWN mà không phát sinh provider call không?
5. Budget/lease/offset commit có còn an toàn sau crash trước publish ACK, sau provider SENT và trước Owner receipt readback hay không?
6. Có coupling nào giữa control epoch, proposal revision và projection khiến retry hoặc tab cũ đổi target/ghi trùng không?
7. Các source snippets, citations, learner constraints và tool outputs có giữ đúng quyền export, source revision và relevance qua follow-up không?
8. Ops nào thật sự thuộc published v1, và còn gate nào phải đóng theo từng operation trước khi bật Apply cho PO?

### Runtime và quyền còn thiếu

Local [Companion](http://localhost:3000/my-roadmaps/operator) và [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks) đang mở cho readback. AI API chạy với dispatch, fallback, qualification OpenRouter và Apply OFF; AI/Learning DB session read-only. Để bind lượt PO cần approval record mới ghi verified actor, project/model/profile/terms, GENERAL/PUBLIC và source rights, exact prompts/actions & request scope, absolute UTC window, limits cho COUNT/GENERATE/token/USD/concurrency, no retry và stop rules. Đề xuất tách inference/proposal khỏi grant Owner theo operation. Chưa có cơ chế mở prompt tự do dưới giới hạn của staged runner. Giữ manual suite readback ngay, ghi phạm vi LIVE đúng lúc rollout. PO quyết định usability acceptance cuối cùng.

**Gói duyệt đề xuất, chưa bind:** M02 Public SQL grounding và M04/M05 Operator preview/clarification, mỗi case theo input và source trong manual suite, dùng verified Development Student hiện có. Gemini Primary, pin từng project/model/profile đã verified tại lúc bind. Tối đa 24 physical calls chia 12 COUNT + 12 GENERATE, một inference tại một thời điểm, 45 phút từ absolute UTC bind, USD 0,002 và token caps theo profile (Companion 12.000 input/3.000 output, Operator 5.000 input/1.000 output mỗi decision hoặc cấu hình chặt hơn). Bind trước allocation token tổng theo từng case. Dừng khi gặp 429/503, uncertainty, lệch actor/scope, accounting gap hoặc cap. Apply, fallback và private export OFF. Nếu PO cần gửi tự do trong UI, Senior cần chốt phương thức server bind các request ID sinh từ browser và mức ngân sách trước khi mở.
