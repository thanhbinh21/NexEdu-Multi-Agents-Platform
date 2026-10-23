# Agent 1 — kiến trúc implementation hiện tại

**Đối chiếu source ngày 2026-10-23.** Tài liệu này thay vai trò mô tả hiện hành của bộ proposal 20/10; [bản proposal đầy đủ](archive/TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md) giữ nguyên để truy vết. [Master](../roadmap/MASTER-PRODUCT-PLAN.md) giữ product authority; [final plan](IMPLEMENTATION-PLAN-AGENT-1.md) giữ mọi open finding, trạng thái acceptance và điều kiện closeout. Không suy triển khai/PASS chỉ từ mô tả kiến trúc.

## 1. Chức năng thực sự có trong slice

Learner đã đăng nhập nhập mục tiêu học công nghệ, review disclosure và consent, Agent khám phá **1–3 whole public Skill roadmaps trong manifest**, chuẩn bị native SKILLS composition rồi trình preview. Learner có thể trả lời clarification, sửa title/Skill selection, xác nhận đúng proposal, cancel hoặc resume. Sau confirm, deterministic lane tạo một My Roadmap PRIVATE qua owner hiện hữu và đọc lại receipt/proof/current state.

Agent không tự tạo canonical Item, không cắt/gộp nội dung Skill bằng text do model sinh. Giữ source refs, PREVIEW/SUPPORTED status từ catalog, gaps và provenance. Nội dung thiếu trả ask/stop/gap; không yêu cầu model đúng 100% cho mọi cách diễn đạt.

Backend còn có `ARCHIVE_CREATED_PLAN`: chỉ archive plan được source task của cùng owner tạo, có current-state preview/grant mới. Đây là recovery hẹp, không generic undo hoặc quyền archive arbitrary plan. Restore/hard-delete, general save/notes/branch/progress mutation, CV/JD/private-history planning, external research/practice và Agent 2 không thuộc slice.

## 2. Topology và quyền sở hữu

Luồng request: **Web → same-origin Next BFF → Kong /learning → Learning Operator → native PersonalRoadmap owner**. Learning đọc public Course catalog qua owner API; không đọc Course database. Gemini adapter nằm trong Learning, gọi Google API bên ngoài. Không thêm deployable, queue, agent framework, vector database hoặc MCP.

| Thành phần | Source và trách nhiệm |
|---|---|
| Shared contract | [learning-operator.ts](../../packages/types/src/learning-operator.ts), [career-catalog-search.ts](../../packages/types/src/career-catalog-search.ts), [career-skill-composition.ts](../../packages/types/src/career-skill-composition.ts): strict Zod decisions/commands, search và whole-Skill composition. |
| Web UI/state | [panel](../../apps/web-client/src/components/roadmap/personal/learning-operator-panel.tsx), [state](../../apps/web-client/src/components/roadmap/personal/learning-operator-state.ts), [page](../../apps/web-client/src/app/my-roadmaps/operator/page.tsx): consent, task recovery, preview/correction/confirm, outcome và manual fallback. |
| BFF/Gateway | [Operator BFF](../../apps/web-client/src/lib/learning-operator-bff.ts), [personal BFF](../../apps/web-client/src/lib/personal-roadmap-bff.ts), [API client](../../apps/web-client/src/lib/api-client.ts), [Kong](../../kong.yml): same-origin/body/JSON limits, forwarded identity, private no-store. |
| Controller/module | [controller](../../services/learning-service/src/learning-operator/operator.controller.ts), [module](../../services/learning-service/src/learning-operator/operator.module.ts), [active account](../../services/learning-service/src/auth/active-account.guard.ts): learner-only API, server actor, active-account checks và sanitized TaskView. |
| Task/runner | [task service](../../services/learning-service/src/learning-operator/operator-task.service.ts), [runner](../../services/learning-service/src/learning-operator/operator-runner.service.ts): durable state, admission, leases, checkpoint, typed decision loop, confirmation/recovery. |
| Tools/provider | [tools](../../services/learning-service/src/learning-operator/operator-tools.ts), [Gemini adapter](../../services/learning-service/src/learning-operator/gemini-operator-provider.ts), [shared provider projection](../../services/learning-service/src/learning-operator/operator-provider.ts): discovery/prepare and bounded provider input/output. Groq adapter còn source lịch sử, không là closeout benchmark target. |
| Policy/budget | [policy](../../services/learning-service/src/learning-operator/operator-policy.ts), [budget](../../services/learning-service/src/learning-operator/operator-budget.service.ts): configuration/consent fingerprint, allowlists, usage reservations/settlement. |
| Native write/readback | [write boundary / verifyOperatorSnapshot](../../services/learning-service/src/learning-operator/operator-write-boundary.ts), [owner service](../../services/learning-service/src/roadmap/personal-roadmap.service.ts), [owner preparation](../../services/learning-service/src/roadmap/personal-roadmap-skills.ts), [command transaction](../../services/learning-service/src/roadmap/personal-roadmap-command.ts). |
| Persistence | [Learning schema](../../services/learning-service/prisma/schema.prisma), [additive migration](../../services/learning-service/prisma/migrations/20261020160000_learning_operator_foundation/migration.sql): four Operator tables plus existing native owner plans/receipts. |

ADR-001/002 giữ service/read ownership; ADR-003 không bắt Kafka cho CRUD này. ADR-006–011 tiếp tục bảo vệ Course versions, evidence, grading, certificates/media, payment và OAuth. ADR-014/015 giữ deterministic retrieval/knowledge; roadmap self-report không thành mastery. ADR-018 giữ AI proposal/explicit apply principle trong phạm vi owner tương ứng, không cho Operator mượn quyền Creator. [ADR index](../decisions/) và Master §11 là authority map; không cần đọc lại mọi ADR để execute một fix hẹp.

## 3. Tools, context và clarification

Model chọn một trong bốn read/prepare tools: `search_skills`, `read_skill`, `read_item`, `preview_skills`; hoặc control decision `ask_user`, `present_candidate`, `stop_operator`. Output phải đúng typed union; không raw URL/fetch/SQL/save tool, không arbitrary actor/resource/command ID do model cấp.

Tools chỉ dùng public manifest, observed Skill/Item/source refs và current source fingerprint. Preview reuse owner preparation; source drift yêu cầu re-read/reselect/review. Model chỉ được present một candidate đã tồn tại và reasonClaims trỏ observed refs/locators. Backend validation và current source revalidation tiếp tục có hiệu lực dù model trả tool arguments hợp lệ.

Checkpoint lưu trusted tool context/candidates/observations, pending question, paired conversation, repetition/retry counters và Gemini project/model/failover metadata. Runner đưa **hai observations gần nhất** và **tối đa ba cặp question/answer gần nhất** vào compact provider input; backend vẫn giữ đầy đủ observed refs/candidates cần cho validation. Đây là bounded context, không long-term conversational memory hoặc quyền đọc CV/notes/private learning history.

Clarification: task dừng ở WAITING_INPUT, browser gửi answer cùng expected task revision/requestId, runner ghép question+answer vào checkpoint trước decision kế tiếp. Ghép/transport được kiểm bằng scripted DB và UI fixtures. Hiểu đúng câu trả lời bằng Gemini chưa được chứng minh bởi SQL happy-path; kết quả false refusal G037 ngày 22/10 vẫn được giữ.

## 4. State, confirm và consistency

Task status hiện có: `QUEUED → RUNNING → WAITING_INPUT / WAITING_CONFIRMATION → APPLY_QUEUED → VERIFYING → COMPLETED`; các nhánh terminal gồm PARTIAL/FAILED/CANCELLED/EXPIRED. Operation có DRAFT/CONFIRMED/APPLYING/COMMITTED/UNKNOWN/REJECTED/REVOKED. Status không tự chứng minh owner effect; receipt/proof/readback mới quyết định outcome.

1. `prepareSkillsCreate()` dựng frozen recipe, sourceFingerprint và effective/document/init-state hashes bằng cùng native composition/validators mà manual path dùng.
2. `present` lưu proposal; **chưa tạo PersonalRoadmap**. Correction tạo projection/hash mới, revoke grant cũ.
3. Confirm chỉ nhận operation/revision/hash binding, không nhận arbitrary document để ghi. Ownership, consent/profile, task/proposal revision, TTL, source và fences phải còn hợp lệ.
4. `OperatorWriteBoundary.execute()` đi qua `runPersonalCommand()`: receipt lookup/replay, grant/fence authorization, native mutation, owner receipt và Operator commit proof cùng một **Serializable transaction**. Proof callback fail phải rollback cả effect và receipt.
5. Retry/restart resolve durable committed proof trước model/source action mới. Lost ACK không mint command mới; cùng owner+command/payload replay trả cùng plan.
6. Readback phân biệt COMPLETE, APPLIED_THEN_CHANGED, APPLIED_THEN_LEARNING_CHANGED, APPLIED_UNVERIFIED, UNKNOWN và INTEGRITY_FAILURE. Document revision khác local learning/progress epoch; shared Item completion có trước không bị reset hoặc tính thành create effect.
7. Cancel trước commit revoke/fence action; sau commit báo truth đã ghi, không âm thầm undo. Archive recovery cần request/preview/confirm mới, không xoá lịch sử học.

Không có distributed transaction với Course/Auth. Remote source/account checks và local commit fences là các lớp riêng; không tuyên bố khóa được mọi thay đổi ở owner khác trong cùng PostgreSQL transaction.

## 5. Gemini-first và multi-project

Route cấu hình hiện tại cố định:
`gemini-3.5-flash-lite → gemini-3.1-flash-lite → gemini-3.8-flash`.
Adapter đặt MINIMAL/temperature0 cho 3.5, MINIMAL/temperature1 cho 3.1, LOW/temperature0 cho 3.8. Đây là configured profile được ghi nhận, không cam kết availability/latency hoặc Free quota chung cho mọi tài khoản.

`NEXEDU_OPERATOR_GEMINI_PROJECTS_JSON` là danh sách project ID, tên ENV chứa key, flags enabled/verified/authorized/freeTier và rpm/tpm/rpd cho từng model. Loader kiểm schema, duplicate project/key fingerprint và lấy các project đủ điều kiện. Không serialize raw key vào route/checkpoint. Route fingerprint tham gia profileVersion; đổi route/model/key/terms/limits phải invalid consent cũ.

Source hiện làm:
- Chọn project còn local capacity, ưu tiên checkpoint.projectId; thử các model của project đó trong cùng decision.
- Failover trong adapter cho HTTP 429/503/404 hoặc skip khi local availability/cooldown chặn. 429 mặc định cooldown60s, 50330s; Retry-After có thể override.
- Giữ cùng task/goal/clarification/tool context khi đổi model; kết quả thành công checkpoint projectId/activeModel/lastFailoverChain.
- Các lỗi 400/401/403, invalid decision, timeout/network không làm adapter hop model. **Runner có outer bounded retry riêng** cho một số lỗi timeout/network/response/decision; không đồng nhất “không hop trong adapter” với “không dispatch lại”.
- Chuyển project khi project ưu tiên đã hết local capacity ngay lúc chọn. Chưa thử ngay Project B trong cùng decision sau khi cả chain Project A trả 429; [plan A1–A4](IMPLEMENTATION-PLAN-AGENT-1.md#runtime-fixes) ghi các khoảng trống hiện hữu.

Quota/cooldown route hiện nằm trong memory của một provider instance, chỉ count usage sau successful decision. TPM chưa được enforce, daily counter dùng UTC và concurrent calls chưa reserve trước dispatch. Không mô tả nó là durable/distributed quota limiter. Google quy định rate limits theo **project**, TPM input và reset RPD lúc nửa đêm Pacific; active limits/headroom phải kiểm theo account, không suy từ số API keys. [Official rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)

Money reservation riêng trong Learning dùng integer micro-USD, task/actor/global/eval scopes theo UTC financial day, idempotent settlement và giữ UNKNOWN reserve. USD0 Free pricing không thay token/request limits. Hiện runner vẫn có thể retry sau UNKNOWN; đó là bug cần sửa, không là policy cho phép. Deadline Gemini/runner hiện25s trong source, lệch agreed15s cho mỗi provider decision, bao gồm countTokens/generation/mọi hop. Safe outer retry là decision/usage attempt mới và vẫn tính vào8decisions/120s active/task; active-time ceiling không thay per-decision bound.

## 6. API, UI và privacy

Protected Learning prefix: `/learning/api/learning-operator`; Web BFF prefix: `/api/learning-operator`.

| Method/path sau prefix | Contract chính |
|---|---|
| GET `/capabilities` | Flags/profile/terms/disclosure/manifest/bounds; không key hoặc raw internal policy. |
| POST `/tasks` | UUID requestId, kind, goal/sourceTaskId và consent; response202 taskId/revision/status. |
| GET `/tasks?requestId=…`; GET `/tasks/:taskId` | Owner-filtered lookup/resume và actor-safe TaskView. |
| POST `/tasks/:taskId/input`, `/proposal`, `/confirm`, `/cancel` | Strict schemas, UUID requestId, expected revisions/hash bindings phù hợp từng action; response202. |

ApiResponse giữ `success/code/message/data/trace_id`; numeric code theo HTTP, business reason trong data.reason. Kong xác minh JWT/inject identity; service kiểm active learner, owner và không dùng body/model actor. Internal owner/Auth calls giữ secret boundary. Cùng owner sai request hash bị reject; foreign task/resource không leak dữ liệu.

UI dùng NexEdu components/tokens và readonly preview, không tạo design system riêng. Manual creation luôn có link. Error/correction/lost-ACK/polling backoff được xử lý qua cùng requestId/pending body. Confirm disabled nếu allowApply=false hoặc proposal/catalog/hash/state không đủ. Thành công dựa trên owner outcome, không chỉ provider HTTP200.

Session storage chỉ chứa actor-scoped task/request UUID hints; goal/title/answer/token không được persist ở browser storage. Session identity đổi sẽ abort requests và clear private UI. Goal được bounded/masked theo policy, nhưng regex không bảo đảm loại hết PII. Fixture-hash free-provider lane không phải generic private-input serving approval.

## 7. Config, retention và operational limits

Normal development path vẫn Web/Kong/six owner services/Neon hiện có; provider dispatch và apply cần explicit flags, NODE_ENV=development, actor/Skill allowlists, đủ terms/profile/token/protocol/budget config. Thiếu config fail closed; không lấy credential tồn tại làm consent. [operator-development.env.example](../../services/learning-service/operator-development.env.example) là **D-mode/provider-OFF fixture profile**, không phải Gemini UAT configuration; không bật hoặc sửa ENV trong audit này.

Bounded fixture defaults đã được ghi nhận: **1 Learning replica, 2 slots, 1 live task/actor, 20 live tasks; 8 decisions/12 tools/120s active; live24h/working payload7d/minimal metadata30d**. Owner receipts có lifecycle riêng; retention không tự xóa shared progress/receipt. Cleanup vẫn hoạt động khi feature off. Đây không là production capacity/privacy/retention approval.

Feature off không rollback commit đã linearize. Dừng admissions/provider/pump, revoke pending grants/fence và resolve unknown/receipt truth; giữ status/recovery/owner data. Không drop tables/reset DB/đổi frozen evidence để “rollback”.

Acceptance hiện tại, các thiếu sót và command/test phải đạt được ghi **một lần tại [final plan](IMPLEMENTATION-PLAN-AGENT-1.md)**. Đọc [ledger Part15](WP00-EXECUTION-LEDGER.md#part-15--gemini-live-integration--in-task-failover-acceptance--2026-10-23) cho live checkpoint, [historical audit](archive/AGENT-1-END-TO-END-AUDIT.md) cho thất bại/corrections trước đó, [ADR-016](../decisions/ADR-016-engineering-evaluation-phase-19.md) cho technical-versus-human boundary.

