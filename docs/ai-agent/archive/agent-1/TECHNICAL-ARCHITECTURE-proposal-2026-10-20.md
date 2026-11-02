> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

> **HISTORICAL RECORD — archived 2026-10-23.** Giữ quyết định, kết quả và giới hạn tại từng checkpoint; không thực thi checklist hoặc lấy status trong body làm trạng thái hiện tại. Đọc [điểm vào hiện hành](../../README.md) và [plan cuối](IMPLEMENTATION-PLAN-AGENT-1.md).

# Personal Learning Operator — kiến trúc kỹ thuật đề xuất

**PROPOSED ARCHITECTURE — INDEPENDENT REVIEW / PO APPROVAL PENDING · 2026-10-20.** Entry: [README](../../README.md). Thiết kế này bổ sung [Functional Design](FUNCTIONAL-DESIGN.md), không thay Master/ADR, không authorize implementation, migration, provider experiment hoặc phase mới. Thứ tự ưu tiên PO yêu cầu: **Goal-to-My-Roadmap → Quản lý My Roadmap → Research & Personal Practice**.

## 1. Kiến trúc khuyến nghị

**Một feature module trong Learning Service, dùng vòng tool-calling hữu hạn do NexEdu kiểm soát; state/proposal/receipts bền vững tại Learning owner; tools gọi lại nghiệp vụ hiện hữu.** Agent 1 chọn bước đọc/tìm/soạn từ observations. Code giữ identity, quyền, budget, xác nhận, commit và kiểm kết quả. Không tạo AI microservice, Roadmap engine, framework orchestration hoặc Agent 2 ở lượt triển khai đầu.

**Sau independent review — đề xuất để PO phê duyệt:** slice đầu chỉ **Goal → tìm/chọn Skill → native SKILLS preview → confirmation → create → receipt/readback → My Roadmap**. §14–§17 chốt identity/effective-effect contract, capacity, scope và authority reconciliation. Các phần G2/G3 bên dưới là target tương lai, không dependency của slice đầu. [Final Review for PO](../reviews/ARCHITECTURE-FINAL-REVIEW-FOR-PO.md) ghi disposition F01–F06; [báo cáo review gốc](../reviews/INDEPENDENT-ARCHITECTURE-REVIEW.md) được giữ nguyên.

Xem [sơ đồ tổng thể](diagrams/01-overview.svg), [request](diagrams/02-request.svg), [tool execution](diagrams/03-tools.svg), [confirmation/recovery](diagrams/04-recovery.svg), [Agent 2 tương lai](diagrams/05-delegation.svg). [Nguồn chỉnh sửa duy nhất của sơ đồ](diagrams/personal-learning-operator.drawio) có năm trang; legend phân biệt **hiện hữu**, **cần xây** và **tương lai/chưa triển khai**. Đây là target architecture có source-backed reuse, không là ảnh chụp runtime.

## 2. Các thành phần và đường tích hợp

Tên dưới đây là trách nhiệm logic, không bắt buộc mỗi dòng thành một class/package hoặc bảng DB.

| Thành phần | Nơi đặt đề xuất | Nhiệm vụ / reuse-gap |
|---|---|---|
| Operator surface | Web client, cạnh My Roadmap/goal entry hiện hữu | Nhận mục tiêu, chọn context; hiện tiến trình/cancel, yêu cầu làm rõ, exact preview, kết quả/readback. Reuse composer/reader/recovery; **BUILD** task surface, không dựng editor thứ hai |
| BFF + Gateway | Next BFF → Kong `/learning` | **REUSE** session/current-account, same-origin/CSRF/body limits, no-store, JWT identity injection và ApiResponse. **BUILD** scoped task/proposal/artifact entry routes khi được duyệt; không tăng global timeout |
| Operator application/module | Learning Service | **BUILD** intent/task routing, run controller, context selection và tool-calling loop. Import existing RoadmapProgressModule và owners thay đăng ký duplicate services |
| Run execution + policy | Cùng Learning module/process | **BUILD** bounded continuation, state machine, one-writer lease/fencing, cancellation, atomic budget reservation, tool allowlist/validation; không dùng LLM để cấp quyền |
| Provider adapter | Learning, dưới source/consent policy learner | Reuse transport primitives nếu phù hợp; **BUILD** tool-call response normalization, timeout/usage/error handling và qualification. Không dùng Creator endpoint/rights cho learner hoặc kế thừa M5/CV quality PASS |
| Tool adapters | Learning, cạnh owner đã có | Read/search/compose/prepare gọi existing capabilities; commit executor gọi đúng owner operation. Tool không nhận actor, DB selector hoặc URL tùy ý từ model |
| Proposal/confirmation + result verification | Learning owner | **BUILD** immutable reviewed effects, scoped grant, current-state checks, commit integration và readback. Reuse CAS/hash/receipt; không coi CAS là user authorization |
| Personal artifacts | Learning owner, nhóm ưu tiên thứ ba | Notes/links đơn giản **REUSE**; **BUILD** persisted research bundle/question set/result và projection gắn My Roadmap. Không sửa canonical hoặc formal attempts |
| Research preparation boundary | Learning function/module boundary | Ban đầu Operator + workflow; nhận brief/trả artifact. Sau gate có thể thay implementation bằng **Agent 2**, không thêm supervisor hoặc service |

[ADR-001](../../../decisions/ADR-001-consolidate-ai-into-learning-service.md) giữ topology sáu owner services; [ADR-003](../../../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md) không yêu cầu Kafka cho mọi action. Agent module là phần mở rộng trong owner, không hệ thống học tập song song.

## 3. Source audit và integration seams

Baseline `82063e0514db9204f2cad6ca9295ab0351a5b9c0`; chỉ source/config audit, không runtime acceptance. Chi tiết nguồn và scope ở [Sources Map](SOURCES-AND-DOCUMENT-MAP.md).

| Source seam đã đọc | Đã có | Còn thiếu / tích hợp tối thiểu đề xuất |
|---|---|---|
| [AppModule](../../../../services/learning-service/src/app.module.ts), [RoadmapProgressModule](../../../../services/learning-service/src/roadmap/roadmap-progress.module.ts) | PersonalRoadmapService và CreatorResourceAccessService đã export; RoadmapProgressService chưa export; Prisma module/guards hiện có | Import owner module; A02 dùng PersonalRoadmapService.get/getProgress theo plan đã chọn, bao gồm shared Item status trong plan. Không tự mở toàn bộ canonical-roadmap history, export thêm service, HTTP self-call hoặc đăng ký lại owner. Broader history integration DEFER |
| [Personal owner](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts), [controller](../../../../services/learning-service/src/roadmap/personal-roadmap.controller.ts) | Preview BLANK/CLONE/SKILLS/LEGACY; create/save/list/get/archive/restore; notes/progress; title uniqueness, ownership và shape validation | Adapters dựng payload từ approved effect. Tạo arbitrary personal draft chưa có single atomic create; ưu tiên native CLONE/SKILLS, custom create+save dùng step journal/partial recovery, không rebuild CRUD |
| [Command transaction](../../../../services/learning-service/src/roadmap/personal-roadmap-command.ts) | Receipt owner+commandId/payload hash, replay trước prepare, Serializable tx, row lock/CAS | **Không có Agent authorization hook trong transaction hiện tại.** Cần owner integration hẹp để kiểm grant/run fence và ghi command receipt cùng commit; check ở controller rồi gọi save là chưa đủ |
| [Personal types](../../../../packages/types/src/personal-roadmap.ts), [reconciliation](../../../../services/learning-service/src/roadmap/personal-roadmap-structure.ts) | Stable IDs, retained private definitions, planNote/notes/private link/resources; save bảo toàn provenance | Không sửa origin/skillSources, không retarget placement; remove khác purge. DTO không nhận arbitrary artifact fields. Adapter phải giữ limits, không truncate nội dung |
| [Course client](../../../../services/learning-service/src/roadmap/course-roadmap-client.ts), [public projection](../../../../packages/types/src/roadmap.ts) | Owner API + public projection; stable Item context | Search/Item-context tool đọc public/allowed projection, không gửi raw internal snapshot. Search utility/UI reuse logic cần server-facing adapter, không mặc định có semantic endpoint |
| [Career UI](../../../../apps/web-client/src/components/roadmap/personal/intelligence/personal-roadmap-intelligence.tsx), [composition](../../../../packages/types/src/career-skill-composition.ts) | `useAi:false`; selected SKILLS preview/create + fingerprint, whole skill/dedup/provenance | Optional input tool giữ current behavior. Goal language interpretation mới; không bật AI extraction hoặc cắt syllabus âm thầm |
| [Career usage reservation](../../../../services/learning-service/src/career-intelligence/career-intelligence.service.ts) | Durable reservation/settlement/quota và cleanup có purpose riêng | Reuse **pattern**, không ghi Agent usage vào career-specific receipts/bucket để qua consent/quota. Agent có budget domain riêng; total cap bao gồm future delegation |
| [JD importer](../../../../services/learning-service/src/career-intelligence/public-jd-import.ts) | HTTPS/DNS pin/redirect/size/time/IP defense | Reuse defense primitives sau audit; cần general research query/fetch/source policy và vendor search qualification. Không gọi JD extraction là đã có browsing Agent |
| [BFF](../../../../apps/web-client/src/lib/server/personal-roadmap-bff.ts), [api-client](../../../../apps/web-client/src/lib/server/api-client.ts), [Kong](../../../../kong.yml) | Mutation guards/private response/current actor; ordinary API timeout 12s; protected Learning route | New task commands ngắn + status/cancel/confirm qua same boundary; bounded run không giữ request 60–120s hoặc nhờ polling GET kích hoạt writes |
| [ActiveAccountGuard](../../../../services/learning-service/src/auth/active-account.guard.ts) | Gọi Auth internal API, kiểm current status/role so Gateway role, unavailable fail-closed | Direct owner service invocation không tự chạy HTTP guards. Runner phải kiểm lại actor/current account/role/consent trước mỗi continuation/provider dispatch và sát commit, không dùng cached JWT headers như quyền vĩnh viễn |
| [Personal recovery UI](../../../../apps/web-client/src/components/roadmap/personal/editor/personal-recovery.tsx), [personal client](../../../../apps/web-client/src/components/roadmap/personal/personal-client.ts) | Command/retry/recovery UI patterns | Reuse UX, giữ Agent durable recovery ở server. Không lưu raw prompt/CV/note/proposal vào browser localStorage để thay server journal |
| [Learning schema](../../../../services/learning-service/prisma/schema.prisma), [Practice Coach](../../../../services/learning-service/src/coach/practice-coach.service.ts) | PersonalRoadmap/Command; legacy practice/evidence models và fixed diagnosis→hint workflow | Chưa có run/proposal/exact grant hoặc My Roadmap interview artifact/result. New owner persistence cần thiết kế/migration **sau authorization**, không nhét LLM feedback vào formal attempts |

## 4. Một user request được thực hiện thế nào?

Ví dụ goal-to-plan, không phải evidence đã chạy:

1. **Accept:** BFF/Kong xác thực, Learning kiểm active actor, scope/consent và request dedup; tạo task ID. Context/private-processing purpose được kiểm trước provider dispatch. Server trả ACK ngắn, chưa báo hoàn tất.
2. **Prepare:** runner nhận lease, đọc constraints/plan/catalog đúng quyền. Router đưa task rõ sang workflow; goal mở đưa vào bounded Agent loop. Đọc và soạn không xin confirm từng bước.
3. **Decide → tool → observe:** model đề xuất tool/arguments; dispatcher kiểm schema/scope/budget, gọi adapter và normalize observations. Model có thể đọc thêm, đổi candidate, hỏi learner hoặc dừng; không điều khiển quyền commit.
4. **Wait for input:** nếu thiếu lựa chọn thật sự, lưu trạng thái chờ, nhả lease và không giữ provider/network call. Learner trả lời mới làm run eligible tiếp.
5. **Prepare effects:** code resolve exact Item/placement IDs, validate candidate và tính bản thay đổi/ảnh hưởng. Proposal binding gồm actor, targets, current revisions, canonical payload/effects hash, relevant source fingerprint, consent/policy và expiry; model không tự phát grant.
6. **Review once:** learner xem đúng plan/diff/notes/artifacts cần ghi và confirm batch hữu hạn. Nếu request ban đầu là “tạo phù hợp”, đó chưa phải approval cho nội dung chưa sinh; nút Save/Xác nhận trên preview là confirmation, không cần prompt đồng ý thứ hai.
7. **Execute:** executor dùng approved operations, không yêu cầu LLM viết lại payload. Owner transaction kiểm authority và state hiện hành, apply và receipt; step có stable commandId, replay không tạo lệnh mới.
8. **Verify:** resolve receipt rồi GET/readback đúng actor; so kết quả với approved effect. Trả link/receipt/revision, phần hoàn tất/thiếu và recovery. Nếu đã commit nhưng readback lỗi thì báo “đã ghi, chưa kiểm tra đầy đủ”, không báo complete hoặc create lại.

Native SKILLS/CLONE có thể tạo một lần. Nếu custom composition cần create rồi save: proposal mô tả cả hai bước; step IDs ràng buộc planId do bước create trả về, không cho model đổi target giữa chừng. Bước save lỗi giữ plan đã tạo và journal; report partial, retry đúng bước hoặc cho learner chọn archive. Không tự tạo compensating delete.

Đoạn trên mô tả capability owner và phương án tương lai, **không mở CLONE/BLANK/custom create→save cho slice đầu**. SKILLS dùng exact effective projection ở §14; CLONE sinh lại local UUID nên không được áp byte-equality với preview hoặc coi source fingerprint là đủ. Chưa có owner ID-mapping contract cho các mode đó thì trả unsupported/manual handoff, không tự chuyển mode.

## 5. Agent, workflow và state machine

**Agent** quyết định tool/bước tiếp từ observations trong task scope; **workflow** có flow/nhánh do code quy định; **state machine** giữ lifecycle và quyền cho cả hai. Không có mâu thuẫn giữa Agent tự chọn bước và hệ thống ép confirmation/cancel/limits.

| Nội dung | Cơ chế nhỏ nhất khuyến nghị |
|---|---|
| “Clone Skill SQL”, rename đã chỉ rõ, archive, lưu exact note | Deterministic owner command + confirmation flow, không bắt LLM loop |
| Extract/review skills, compose nguyên Skill, một summary hoặc bộ câu hỏi từ template | Deterministic/AI workflow; output không tự gọi là Agent |
| Goal/constraints mơ hồ, cần tìm alternative rồi sửa từ validation/availability | Agent 1 dùng tools cùng workflow primitives |
| Tra cứu một nguồn hoặc filter câu hỏi | Workflow dưới Operator; không gọi Agent 2 |
| Nghiên cứu nhiều ứng viên/nguồn, tự đổi hướng, context có thể tách và có gain | Future Agent 2 chỉ sau gate; hiện dùng Operator/workflow |

Run có trạng thái logic: đang thực hiện, chờ input, chờ confirmation, đang apply, đang đối chiếu kết quả, complete/partial/failed/cancelled/expired. **Unknown commit outcome là trạng thái recovery riêng**, không bị gộp thành failed rồi retry mới. Exact enum và endpoint DTO để implementation design sau; các transitions này là yêu cầu cần bảo toàn.

## 6. Tool/action execution và quyền tự động hóa

Đọc [25 actions](USE-CASES-AND-ACTIONS.md). Một action sản phẩm có thể dùng nhiều tool; không cần xây đúng 25 functions. Khuyến nghị một dispatcher tĩnh với typed adapters theo task; không plugin/tool marketplace hoặc generic registry framework.

| Nhóm | Model có thể chọn | Code giữ quyền |
|---|---|---|
| Read | list/read plan/context; search/read Item/resource; allowed external research | Derive actor/scope, bound outputs, access/source checks trước context/provider và trước trả output |
| Prepare | compose/validate candidate, prepare diff/artifact, ask input, recap | Exact IDs và current scope; saved learner data chưa đổi |
| Commit | Model có thể đề nghị trình confirmation; **không giữ callable raw save/create** | Executor chỉ nhận reviewed operation ID; lấy payload từ proposal server, kiểm grant và owner preconditions |
| Recover | Đề nghị stop/resolve/undo | Stable command replay, receipt authority; reverse diff cần confirmation mới |

Tool result phải phân biệt: data/empty/needs-input/unsupported/unavailable/retryable/conflict/denied. Lỗi model không được đổi thành empty success. Server kiểm tool name/args/results, allowed fields, current account/consent và budget; unknown tool/forged actor/malformed response bị từ chối trước side effect. Tool read có thể chạy song song khi độc lập; **commit tuần tự theo plan/approved dependency**, không thực thi song song nhiều writes do model đề nghị.

Tự động hóa đề xuất: tự làm toàn bộ read/research/draft trong task; một exact confirmation cho personal changes; không blanket auto-write hoặc proactive background task. Run continuation sau HTTP ACK là tiếp tục task đã giao, **khác tự khởi tạo nhiệm vụ mới khi user vắng mặt**. Checkpoints/usage receipts có thể được ghi để vận hành task theo policy/TTL đã công bố; không được gọi chúng là learner artifact đã chọn lưu hoặc dùng để lén giữ raw transcript.

## 7. Confirmation, commit fence và recovery

### Atomicity trong Learning

Proposal/confirmation/run state và PersonalRoadmap đều thuộc Learning. Khuyến nghị owner operation nhận Agent execution context đã kiểm, và **trong cùng transaction**: khóa/kiểm run fence + grant còn hiệu lực + actor/target/payload + CAS, apply business change, ghi owner receipt và đánh dấu approved operation đã dùng. Không giữ DB transaction qua provider hoặc Course HTTP calls.

`PersonalRoadmapService` hiện tự mở transaction qua `runPersonalCommand`; không thể bao bên ngoài bằng một transaction khác rồi tuyên bố atomic. Đây là integration gap cần sửa hẹp ở owner khi implementation được authorize: chia sẻ transaction boundary/authorization context với command path hiện hữu, giữ validators/ownership/replay và manual contracts; không copy business logic vào Agent module. Nếu chưa có integration này thì Agent commit lane **chưa đủ điều kiện mở**, dù preview/provider đã hoạt động.

Cancel/revoke cạnh tranh với commit qua cùng run/grant fence, theo thứ tự lock nhất quán. Bên thắng được linearize: cancel trước commit chặn pending operation; commit trước cancel giữ effect thật và cung cấp recovery. Lease token cũ không được commit sau worker mới nhận task. Receipt đã commit được phép resolve để báo sự thật; revoke chặn operation mới, không giả xóa quá khứ.

### Catalog nằm ở owner khác

Course read/fingerprint/access check không atomic với Learning commit. Check relevant refs/scope sát commit, lưu provenance/fingerprint và readback lại; unavailable vẫn fail-closed về quyền đọc, không cấp entitlement từ verdict cũ. Không claim distributed transaction hoặc mọi source thay đổi đều được khóa. Drift liên quan cần proposal/review mới; catalog thay phần không liên quan không tự làm user re-analyze cả plan.

Current account ở Auth cũng là remote check, không atomic với Learning transaction: reuse active-account semantics, recheck sát dispatch/commit, Auth unavailable thì pause/fail-closed. Learning consent/run grant revoke được fence trong local transaction; không tuyên bố ban/role change ở Auth không có bất kỳ TOCTOU nào. Không persist bearer/refresh token trong run để worker impersonate lâu dài; nhận actor/scope từ authenticated entry và kiểm current authorization qua owner contracts.

### Recovery matrix

| Tình huống | Hành vi bắt buộc |
|---|---|
| Provider/read timeout, 429 hoặc unavailable | Retry hữu hạn trong remaining task budget nếu retryable; không đổi vendor/consent ngầm; hết cap trả fallback/partial |
| Model loop không tiến triển/args sai lặp lại | Dừng hoặc hỏi input; không nâng cap hoặc lặp để “đủ Agent” |
| Plan/source/proposal stale hoặc rename conflict | Giữ draft, đọc current state, tạo proposal mới và confirmation mới nếu effects đổi; không silently chọn tên hoặc target khác |
| ACK mất sau commit | Resolve/replay **cùng commandId + payload**; receipt replay trước freshness của new action. Không dùng grant consumed để phủ nhận receipt đã có |
| Process crash, lease hết hạn | Resume từ persisted step; resolve in-flight owner commands trước model/write tiếp. Lease/CAS bảo vệ nhiều replica; không hứa exactly-once provider billing |
| Create đã ghi, Save chưa ghi | Partial với plan link và failed step; cùng command replay/continue; không duplicate plan hoặc tự archive ngoài proposal |
| Cancel khi đang provider/read | Abort và chặn next step/output private đã revoke; call có thể đã tính phí; checkpoint không tái sinh deleted context |
| Cancel sau owner commit | Applied effect vẫn thật, pending steps dừng; undo là thao tác mới có confirmation |
| Readback lỗi hoặc user vừa sửa sau commit | Báo acknowledged-but-unverified hoặc applied-then-changed; không overwrite user edit để ép khớp proposal; không claim final snapshot bằng effect cũ |
| Undo | Theo capability matrix §16: slice đầu chỉ create→archive sau yêu cầu/xác nhận mới; generic structural reverse và Agent restore ngoài slice. Không bảo đảm undo chỉ vì còn inverse data |

Không hứa exactly-once toàn task. Design nhắm **at-most-one committed effect cho cùng approved operation**, nhờ authority/receipt atomic; retries/provider failures và cross-owner freshness vẫn có giới hạn phải đo.

## 8. Persistence và personal artifacts

Đề xuất ba phạm vi lưu, trong database Learning đang sở hữu; **không DDL/migration trong tài liệu này**:

| Phạm vi | Nội dung cần giữ | Authority / vòng đời |
|---|---|---|
| Run state + reviewed operations | Goal/constraints tối thiểu, task status/lease fence, context refs/hashes, immutable proposal/grant, per-step command IDs/outcomes/budget, inverse change khi policy cho phép | BUILD bounded resumable state; không kho chat vĩnh viễn. Không duplicate PersonalRoadmapCommand truth; journal trỏ receipt của owner |
| Dữ liệu cá nhân hiện hữu | Plan/document, short notes, private links và Creator selections | REUSE owner contracts. Notes 5.000 ký tự/document limits/retained private definitions giữ nguyên; không JSON-stringify artifact vào note |
| Saved personal artifacts | Research bundle, practice question set, practice result; owner/private, liên kết plan/Item/placement và source provenance | BUILD khi đến nhóm Research & Personal Practice. Chưa có integrated capability. User review-save, read/update/delete đúng ownership; không canonical publication/formal evidence |

### Chọn đích lưu theo output

- **Một link hoặc note ngắn:** dùng private link/notes hiện hữu. Attribution ngắn nằm trong description/note đúng limit; structured metadata ngoài contract chưa được tự chèn thêm field.
- **Gói nghiên cứu có nhiều nguồn/kết luận/version/gaps:** saved research artifact với source refs/locators/date/use basis và phần trích được phép giữ. Không mặc định lưu toàn trang hoặc mirror nội dung nguồn.
- **Question set:** artifact riêng có selected questions, Item/outcome refs khi có, source support, constraints/assumptions, formative rubric/hints, generated/reused provenance và nhãn private draft. Saved revision được learner chọn; update là revision mới nếu đã có result tham chiếu.
- **Practice result:** liên kết đúng question-set revision/snapshot cần thiết, câu trả lời learner chọn giữ, feedback/uncertainty, hints đã dùng và timestamp. Đang luyện chưa lưu chỉ là working session; không autosave raw answers bền vững nếu chưa có scoped consent. Không có câu trả lời thì result ghi chưa thực hiện, không synthetic answer.

Artifacts được mở qua một learner-owned projection cạnh My Roadmap, không sửa schema `PersonalRoadmapDocument` bằng fields lạ hoặc tạo catalog mới. Links plan/placement chỉ là context, không cấp quyền; mọi read/write kiểm actor và target owner. Plan archive vẫn giữ artifact private và đọc được; placement bị bỏ thì artifact có thể giữ liên kết nguồn đã detached và title snapshot, không cascade xóa kết quả. Muốn gắn lại phải chọn target hợp lệ, không tự theo Item title.

Question/rubric snapshot phục vụ tái đọc feedback, **không là Roadmap content version hoặc official assessment**. Không ghi `AssessmentAttempt`, `SpacedReviewAttempt.isCorrect`, mastery projection hoặc COMPLETED. Nội dung canonical/source đổi thì gắn nhãn stale và đối chiếu khi dùng lại; không sửa kết quả lịch sử âm thầm.

### Retention/delete — khuyến nghị chưa duyệt

Đề xuất để PO chốt D08: working run/context tối đa 7 ngày từ hoạt động cuối; live task tối đa 24h, confirmation expire sớm hơn giữa task expiry và 24h từ lúc review; operational metadata/dedup mapping tối thiểu 30 ngày. Slice đầu không lưu generic inverse hoặc hứa undo 30 ngày; retained undo data tối đa 30 ngày chỉ là ứng viên cho scope sau theo §16. Artifact tương lai learner chọn lưu giữ đến khi sửa/xóa. Đây là **proposed limits**, không kế thừa approval từ plan cũ hoặc hứa provider/backup hard-delete. Owner command receipts không bị cleanup theo TTL của run. Chọn khác làm đổi recovery/UX/storage policy và cần phản ánh trước implementation.

Xóa artifact phải chặn reads ngay và invalidate derived summaries/run contexts/caches có lineage; không phục hồi từ transcript/checkpoint. Audit/receipt metadata tối thiểu có thể giữ theo policy riêng nhưng không raw answers/note payload. Question set đã được result dùng không bị silently sửa/xóa reference: đề xuất giữ permitted minimal snapshot trong result, cho phép user chọn xóa cả dữ liệu phụ thuộc; policy tiết lộ rõ phần còn giữ. Provider/backup retention và deletion propagation phải được kiểm trước private-data release.

## 9. Durable execution vừa đủ

Khuyến nghị **server-owned continuation trong Learning process**, persisted run + bounded work pump + lease/fencing/CAS; start/resume/cancel chỉ chạy task đã được user giao, startup chỉ recover eligible in-flight tasks. Polling GET read-only không tự thực thi; không dựa vào browser tab còn mở hoặc một unawaited promise sau HTTP response.

Learning đã có outbox lease/claim và Career budget lifecycle để tham khảo pattern; chúng **không phải Agent runner có sẵn**, không publish AI steps qua payment-critical topics hoặc reuse outbox tables cho chat. Không giữ một DB connection/transaction qua nhiều model calls. Khi cần chờ learner, nhả worker; khi quota/lease/deadline hết, stop/recover theo state.

Queue/framework chỉ xét khi workload thực cho thấy in-process recovery khó bảo đảm: long jobs ảnh hưởng API, scheduling/throughput vượt khả năng worker hiện có hoặc cần deploy độc lập. Durable state/receipt/cancel correctness vẫn cần dù dùng framework. Không chọn Temporal/LangGraph/BullMQ chỉ vì có nhiều bước; không cài dependency trong task thiết kế.

## 10. Boundary Agent 1 ↔ Agent 2 tương lai

Contract logic của research/preparation dùng ngay cho workflow, không lập distributed agent bus. **Brief** có task/brief revision, objective, Item/source context đã lọc, constraints/exclusions, allowed tools/rights, deadline/cost share và cancellation scope; không full CV/chat hoặc write grant. **Result** có brief revision/status, structured findings + claim-source links/locator/date/version, resource/question draft, quality/gaps/uncertainty và usage.

Agent 1 giao chỉ khi: work độc lập đủ tách context, phải tìm/đối chiếu thích ứng, scope nguồn/quyền đủ, có output kiểm được và Agent 2 đã qua comparative gate/được authorize. Nếu chỉ filter/template/one-source lookup thì workflow. Hiện mọi research do Operator/workflow; **không gọi một worker persona rồi claim đã có Agent 2**.

Researcher chỉ read/prepare, không learner UI riêng, owner writes, official keys, code execution hoặc spawning Agent khác. Operator nhận result, kiểm current task/brief/source/access/constraints rồi dùng/sửa hữu hạn/bỏ; clarification qua Operator, learner intent không chuyển ownership. Stale/cancelled/late result không tạo action. Tổng budget của task gồm mọi subcall; timeout/cancel được propagate. Cùng module boundary có thể dùng một model/provider; chưa chọn service/protocol/framework mới.

Gate sau này so Operator + workflow, Operator cùng tools tự làm, và Operator + Researcher trên cùng tasks/rights/model access/tổng budget; đo artifact correctness/fit, completed owner effect, wait/cost/intervention và handoff/stale/cancel failures. Một Agent là kết quả hợp lệ nếu không có gain đáng kể. Thresholds mới theo D09, không tự dùng 10pp/1,5× của proposal cũ.

## 11. Công nghệ/pattern khuyến nghị

Manifest hiện tại: Learning NestJS `^11`, TypeScript `^5.7.2`, Zod `^3.22.4`, Prisma/client `^6.6.0` cùng pg adapter 6.19.3; Web Next 16.1.4 / React 19.2.3. Đây là **declared dependencies**, không xác nhận tất cả resolved versions/runtime đang chạy.

| Chọn / reuse trước | Vì sao phù hợp | Khi mới nâng cấp |
|---|---|---|
| Nest feature module + DI trong Learning | Tận dụng owner exports/guards và deployment hiện có; [official module contract](https://docs.nestjs.com/modules) hỗ trợ encapsulation/import/export | Không thêm AI service; chỉ tách khi workload/ownership có evidence |
| TypeScript tool contracts + Zod 3 đang dùng | Runtime validation ở trust boundaries, schema nhỏ theo action; không đổi sang Python hoặc ép Zod major mới | SDK/library mới chỉ sau compatibility/need audit |
| Prisma 6/PostgreSQL tx, CAS + stable receipts | Cùng owner atomic grant/effect/receipt và concurrency checks. [Versioned Prisma 6 transactions](https://www.prisma.io/docs/orm/v6/prisma-client/queries/transactions) là reference phù hợp, không áp API của latest 8 vào code 6 | Chỉ refactor owner seam cần thiết; không đổi DB/ORM vì Agent |
| Provider local tool calling do NexEdu execute | Model đề xuất tools, application giữ policy/commit. [Groq local tools](https://console.groq.com/docs/tool-use/overview) mô tả pattern này; provider trong repo chỉ là candidate, chưa chọn model | Không bật vendor built-in browser/remote MCP tự giữ permission loop khi chưa audit source/privacy/cancel |
| Native fetch/AbortSignal, bounded retry/deadline | Đã có trong owner code; [Node globals](https://nodejs.org/api/globals.html#class-abortcontroller) mô tả cancellation primitives; abort không chứng minh DB rollback hoặc provider refund | Không thêm HTTP wrapper library chỉ cho vài call |
| Exact/lexical/alias lookup + existing graph semantics | Reuse public IDs/coverage và composition, dễ kiểm so nguồn/permission | Embeddings/rerank chỉ sau judged-query evidence lexical thiếu; không vector/graph DB mặc định |
| Short ACK + status polling/cancel/confirm | Fit ordinary 12s BFF path và bounded tasks; reuse ApiResponse/current actor | SSE chỉ nếu UX/traffic cần; không tăng timeout toàn app để “hỗ trợ Agent” |
| Native bounded loop + persisted state/lease | Rõ nơi chọn bước động và nơi deterministic guards thực thi; chưa có workflow engine dependency cần dùng | Framework chỉ sau measured complexity/recovery gap, vẫn so baseline đơn giản |

Nguồn chính thức được mở 20/10/2026; pages living chỉ hỗ trợ pattern, không model/cost/quality qualification. Prisma latest URL redirect sang major 8 trong lượt audit nên dùng bản 6 riêng. Không upgrade, cài package hoặc chọn vendor/model bằng tài liệu này.

## 12. Phạm vi ưu tiên và traceability

Các nhóm **G1/G2/G3 là thứ tự scope PO yêu cầu**, không phase mới, sprint hoặc implementation work packages. G1/G2 phải có đủ confirmation/recovery từ đầu, không để security sang G3. A13/A25 được xét nhưng không triển khai hard-delete/Multi-Agent.

| Use case | Nhóm ưu tiên | Thành phần/đầu ra cần đạt |
|---|---|---|
| UC01 Goal → plan | Slice đầu thuộc G1 | Public Skill discovery + Agent loop, native SKILLS preview/create, grant/receipt/readback; không save/custom batch |
| UC02 CV/JD–SKILLS | G1 future optional entry; ngoài slice đầu | Manual deterministic flow giữ nguyên; không dependency extraction/provider lane |
| UC03 Tìm/rename; UC04 edit/reorder | G2 | Read target, bounded diff, owner save/CAS, notes/resources preservation |
| UC05 archive/restore/delete | G2; hard-delete defer | Existing lifecycle, exact impact, readback; A13 truthful unsupported |
| UC06 research/save resources | G3 | Source policy/research workflow, existing private links hoặc research artifact |
| UC07 question set; UC08 result | G3 | Question preparation, saved revision, formative session/result, artifact lifecycle |
| UC09 notes/private content | G2 cho input đã rõ; G3 cho research-derived content | Existing note/link adapter, exact append/replace, limits; provenance artifact khi cần |
| UC10 resume/replan | Ngoài slice đầu; G2/G3 | Current cursor/progress reuse; proposals không mastery inference |
| UC11 unsupported content | G1 honest gap; G3 optional research/request | Không fake Item; support request theo confirmation, không canonical publish |
| UC12 cancel/recovery/undo | Xuyên G1–G3 | Durable state, fence, replay/readback/partial, scoped reverse effects |

| Action IDs | Execution component / scope |
|---|---|
| A01 | Intent/scope + ask-input; Agent hoặc deterministic routing |
| A02 | PersonalRoadmapService context/getProgress theo plan đã chọn, permissions và current revisions; không canonical global history |
| A03 | Public catalog/Item search adapter, no raw internal context |
| A04 | G3 bounded external research tool; source policy/rights |
| A05 | Existing deterministic CV/JD workflow; reviewed input only |
| A06 | Existing preview/composition + candidate adapter |
| A07 | Code-built exact candidate/effects diff, preserve identity/provenance |
| A08 | Validator + reviewed proposal + exact scoped confirmation |
| A09 | Create executor + owner transaction/receipt + readback |
| A10 | Save executor + expected revision/relevant-source check |
| A11 | Archive executor + same owner lifecycle |
| A12 | Restore executor + title collision/review |
| A13 | Unsupported/deferred response; no DELETE tool |
| A14 | Evidence-aware synthesis workflow under Operator |
| A15 | Note/private-link/selection adapters, no arbitrary progress payload |
| A16 | G3 question/practice preparation workflow, sources/rubric/gaps |
| A17 | G3 private question-set artifact save/update/readback |
| A18 | G3 formative interaction/feedback, no official grading |
| A19 | G3 private result save/delete + lineage invalidation |
| A20 | Recap/explanation feature/workflow; save is separate effect |
| A21 | Existing support request/lookup adapter, no Admin triage |
| A22 | System stop/cancel/abstain; lease/grant fencing |
| A23 | Command receipt resolve/replay + readback/outcome classification |
| A24 | Reverse effect/restore + new exact confirmation; durable undo gap |
| A25 | Research brief/result boundary only; Agent 2 deferred |

## 13. Thành phần cần xây, điều kiện trước implementation và reviewer focus

**REUSE:** core catalog/Item, My Roadmap preview/create/save/archive/restore, notes/private links/Creator selections, shared progress/cursor, SKILLS composition, current identity/BFF/Kong, owner validation/CAS/receipt and development test paths.

**BUILD slice đầu:** Operator entry/public discovery/typed tools + bounded loop/provider qualification; durable task/proposal/confirmation/budget/lease state; owner effective-projection + transactional authorization seam; receipt lookup/readback, user-triggered create→archive recovery và UI review/status. **BUILD scope sau nếu được duyệt:** G2 effective Save/notes/management và conditional reverse; G3 research/artifacts/practice. **DEFER:** CLONE/BLANK/custom create→save, full management, generic structural undo, selected-route writes, Agent 2, hard-delete, proactive runs, external MCP, vector/graph store, new service/framework.

Trước khi lập Implementation Plan cho slice đầu, PO cần chốt phần liên quan của D01–D04/D08–D10 ở [register](RECONCILIATION-AND-DECISIONS.md). D05–D07 về external research/generation/artifacts không chặn slice đầu vì capabilities tương ứng chưa mở. Thứ tự G1→G2→G3 đã được yêu cầu cho thiết kế; những lựa chọn kiến trúc và thresholds vẫn là đề xuất.

Reviewer nên phản biện đặc biệt: liệu owner transaction có thể kiểm grant/cancel fence cùng receipt mà không duplicate business logic; custom create+save partial semantics; progress-only note adapters không mở quyền tick; artifact snapshots/deletion không lạm dụng official evidence; worker crash/restart/account revoke; Course TOCTOU; source support/private processing; và việc Agent loop có tạo gain so cùng workflow/tools.

Không có runtime/AI benchmark PASS từ bộ thiết kế. Giữ Master R8/R9 evaluation floors; bổ sung negative cases tương ứng mọi recovery/delegation/artifact rule trước qualification. Human usefulness/learning effectiveness/WTP vẫn **HUMAN VALIDATION PENDING**. User sẽ gửi bộ này cho reviewer độc lập trước khi chốt architecture và lập implementation plan; task hiện tại không đi tiếp sang code.

## 14. Contract preview → confirmation → execution → readback sau review

Đây là **contract logic đề xuất**, không DTO/API/schema mới đã implement. Hai lựa chọn bị loại cho slice đầu: gửi document do Agent tự compose vào generic create (source không hỗ trợ), hoặc chỉ hash raw request rồi coi đó là hash của mọi effect (F02). Chọn **owner-prepared effective projection + frozen native recipe**, dùng lại nghiệp vụ My Roadmap.

### 14.1 Slice đầu và identity của native SKILLS — F01

Agent được tìm/đọc public catalog, làm rõ mục tiêu, so sánh và đổi lựa chọn Skill theo observations. Đầu vào cuối cho owner là danh sách source-free `CareerSkillSelection` hiện hữu, giữ nguyên thứ tự, stable selection ID, label/priority và exact catalogRef do code resolve. Slice đầu đề xuất **1–3 Skill roadmaps `SKILL_BASED` công khai trong pilot manifest**, explicit `ROADMAP` refs; không tự dùng Role roadmap, ITEM_ONLY, unsupported placeholder, raw CV hoặc arbitrary Items để ép đủ goal. Con số 3 là giới hạn pilot đề xuất, không đổi business limit 100 của owner. Time/background giúp chọn scope, không tự cắt syllabus hoặc suy mastery.

| Đối tượng được bind | Quy tắc identity/equality |
|---|---|
| Frozen recipe | Actor server-side, mode SKILLS, exact title, ordered selections/refs, commandId ổn định; không model rewrite sau confirm |
| Source state | Composition fingerprint từ owner + relevant public refs/support/provenance đã trình; fingerprint không thay hash effective output |
| Effective projection | Toàn title/status ACTIVE/revision 1/sourceRoadmapId null/document và learningState khởi tạo do owner tạo: cursor null, selectedChoices rỗng, skips/notes/privateStatuses rỗng. Giữ mọi field owner sinh, gồm groups/placements/origin/skillSources; shared Item progress hiện hữu không bị ghi lại hoặc reset |
| Hash semantics | Canonical object-key ordering; giữ array order, exact strings/IDs/field semantics. Chỉ chuẩn hóa optional absent/default theo owner contract, không theo LLM; không sort arrays hoặc bỏ origin/provenance để cho khớp |
| Owner-assigned metadata | planId/createdAt/updatedAt không có trước create nên được khai rõ là owner-assigned, ngoài effective hash. Bind một lần từ receipt của actor+commandId vào approved operation; revision/status/document không thuộc ngoại lệ này |

SKILLS [preview](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts#L184) và [create](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts#L211) cùng dùng resolveSkills/composeSkills; group ID từ [composition](../../../../packages/types/src/career-skill-composition.ts#L281), placement ID theo canonical Item. **Không suy fingerprint một mình chứng minh toàn document:** owner phải tính full effective projection trong prepare path dùng chung, so với projection đã review. Source hiện chưa có Agent effective-hash gate; cần integration hẹp sau authorization, không thêm composition engine.

CLONE/BLANK/custom create→save **DEFERRED BY SCOPE**. Khi mở lại phải có owner-issued ID map hoặc semantic projection ánh xạ source→local IDs do code định nghĩa, giữ đầy đủ branch/choice/relation semantics, rồi persist actual map trước bước sau. Không dùng UUID preview để ghi vào plan mới; không phép alpha-equivalence tùy ý. Thiếu contract đó thì mode chưa được mở, không fallback ngầm từ SKILLS.

### 14.2 Ba bản bất biến và điểm kiểm

1. **Prepared candidate:** owner read-only preparation gọi chính resolve/compose/validate đang dùng; trả recipe, source fingerprint, full effective projection, user-facing impact/gaps và digest. Không tạo plan hoặc chọn commandId mới khi chỉ preview lại. Proposal có revision riêng; đổi title/selection/order/ảnh hưởng sinh proposal revision mới và hủy grant cũ.
2. **Confirmed proposal:** server bind actor/task/operation/commandId, proposal revision, recipe hash, effective hash, relevant state/source refs, consent/policy và expiry. Learner thấy đúng title, Skill/Items/nhóm/thứ tự/provenance/gaps và những field khởi tạo. Bấm Confirm/Save chính preview này là một lần xác nhận; nút chat “hãy tạo” trước khi có nội dung chưa thay được bước này.
3. **Prepared execution:** executor lấy recipe từ proposal; owner đọc current catalog sát commit và dùng cùng preparation logic để tạo current effective projection. Trong local Learning transaction, owner kiểm run/grant/lease fence, recipe/effective hash và preconditions rồi ghi plan + domain receipt + consumed operation/commit proof. Proof tối thiểu trỏ receipt, bind effective hash/document hash/init-state hash với planId/committed plan revision và snapshot actor-wide progressRevision đọc tại commit; không copy plan thành receipt truth thứ hai. Progress revision ở đây là mốc phân biệt later learning, không expected CAS hoặc yêu cầu reset shared progress của create. Mọi mismatch dừng trước write, trả re-review/unsupported/conflict; không tự sửa recipe. Không gọi Course/provider trong transaction.

`runPersonalCommand` vẫn là owner transaction boundary; cần ghép Agent checks vào cùng boundary, không bọc một outer transaction độc lập. Replay tìm receipt của **cùng actor/commandId/payload hash** trước new-action freshness. Nếu receipt đã có, trả truth đã commit dù grant consumed/expired; nếu chưa có, mọi current grant/cancel/expiry check vẫn bắt buộc trước mutation. Manual commands giữ behavior/validators cũ.

### 14.3 Readback và kết quả thật

Code kiểm ack thuộc đúng actor/command/operation, bind planId và commit proof; readback đúng owner bằng consistent snapshot, tách **document plane** và **learning plane**. `get`/`getProgress` hiện trả derived progress view, không trả đầy đủ persisted learningState. Owner verification seam cần reuse `readSnapshot`/typed state projection nội bộ để kiểm init-state hash; không suy raw state từ UI summary hoặc mở DB cho Agent/model.

| So sánh | Outcome |
|---|---|
| Same plan revision và same document/title/status/sourceRoadmapId; plan-local learningState còn đúng init hash | Complete + link. Actor-wide progressRevision tăng ở plan khác hoặc shared Item statuses đổi không làm create invalid |
| Plan revision cao hơn committed revision hoặc lifecycle đã đổi | Applied-then-changed/current lifecycle; commit proof nói effect trước đã ghi, không claim current snapshot là bản đã confirm |
| Same plan revision/document nhưng raw plan-local learningState đổi, progressRevision cao hơn mốc commit | Applied-then-learning-changed, không integrity failure: learner có thể đổi note/cursor/choice/status qua progress path mà plan revision không tăng |
| Same plan revision nhưng document plane đổi, hoặc local state đổi mà không có progress epoch hợp lệ | Integrity failure/unverified, dừng write lane và điều tra; không cho model bỏ qua hoặc ghi sửa để ép khớp |

[updateProgress](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts#L565) claim actor-wide progress revision nhưng không tăng plan revision; [readSnapshot/makeView](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts#L677) có hai version planes. **Shared canonical Item statuses/summary không thuộc create effect/hash**; plan mới có thể hiển thị progress đã có từ roadmap khác. Actual raw state chỉ dùng ở deterministic verifier; model nhận outcome tối thiểu, không toàn private notes/status payload. Commit proof + later epochs/readback không thay owner receipt authority hoặc chứng minh arbitrary later edits là Agent effect.

ACK/commit outcome unknown: read-only owner receipt lookup theo actor/command/hash hoặc replay cùng frozen recipe. Lookup là seam nhỏ cần xây vì source public hiện chủ yếu resolve qua replay; không để GET status phát mutation. Receipt chưa có không chứng minh not-applied nếu worker/transaction còn in-flight: resolve/claim fence theo state, không phát command mới. Readback unavailable → đã ghi/chưa kiểm đủ hoặc unknown đúng bằng chứng, không report complete.

Task/request idempotency mapping, command IDs và outcome tombstone được giữ theo D08, không xóa theo raw working context. Hết TTL payload vẫn cho resolve ack tối thiểu theo mapping; thiếu dữ liệu để replay thì trả expired/manual recovery, **không regenerate commandId**. New task sau expiry cần explicit user request; không auto-resume context đã xóa. Owner receipts tiếp tục theo owner policy.

### 14.4 Full effective changes của Save tương lai — F02

Agent Save/notes/management **ngoài slice đầu**, nhưng contract được chốt để tránh duplicate logic khi mở G2. Owner cần một preparation seam dùng chung cho preview và commit của chính Save: input + current locked aggregate + selection history + allowed catalog projection → effective document, learningState changes, preservation effects và validation outcomes. Extract/reuse logic ở [save](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts#L431), không tái cài trong dispatcher/model.

Effective diff gồm cả: restored Creator selections từ receipt history; context→notes khi remove; note merge/cursor/skip remap của supported replacement; retained definitions; owner-created origin/provenance; limits/errors. User-requested diff và automatic preservation được trình chung một batch; không hứa raw input là final document. Đọc Learning state nhất quán khi prepare; bind plan revision, progress revision/state fingerprint liên quan và selection-history head/digest. Catalog prepare ngoài transaction; commit lock/re-read local inputs, re-evaluate cùng rules với prepared catalog hiện hành rồi so toàn effective digest trong grant. Relevant drift → re-review; quota/size/ref failure → không apply. Note-only path vẫn claim đúng plan/progress revisions và chỉ cho note field đã duyệt.

Mọi mutation family phải có cùng invariant tại **transaction thật của nó**: PersonalRoadmap command, SkillSupportRequest command và private artifact command tương lai không tự chia sẻ gate chỉ vì cùng service. A21 gửi request/A17/A19 vẫn unavailable cho tới khi seam tương ứng được authorize và kiểm chứng. Researcher không được gọi bất kỳ commit lane nào.

## 15. Capacity/concurrency contract đề xuất — F04

Pilot profile sau là **designer recommendation, PO/capacity approval pending**, không benchmark hoặc runtime setting đã đổi. D09 phải chốt monetary budget/provider profile trước provider experiment; missing configuration thì feature off, không unlimited fallback.

| Phạm vi | Giới hạn pilot đề xuất / hành vi |
|---|---|
| Deployment | Một Learning replica chạy Operator pump; tối đa 2 runs đang thực thi. Nhiều replica phải có shared admission accounting trước khi bật runner trên replica mới; không tự nhân cap theo số replicas |
| Actor và backlog | Tối đa 1 nonterminal task/actor, tối đa 20 nonterminal tasks toàn pilot, tính cả waiting-input/confirmation. Admission atomic trong Learning; duplicate request trả task cũ trước quota check. Hết slot trả busy/retry, không tạo run/provider reservation hoặc backlog ẩn |
| Provider/tool fan-out | Mỗi run tối đa 1 provider call và 1 tool execution in-flight; read tuần tự trong pilot, writes luôn tuần tự. Tổng không vượt 2 active runs; các direct command/receipt reads phải ngắn và không giữ worker khi chờ learner |
| Bounded reasoning | Tối đa 8 model decisions và 12 tool invocations/run, tính cả retries/revisions; 120s tổng active processing, tách thời gian chờ learner. Mỗi provider/read call ≤15s và không vượt remaining active budget; không reset counters khi resume/crash |
| Live task/expiry | Tối đa 24h wall-clock từ accept; confirmation hạn min(task expiry, review+24h). Chờ input/confirmation nhả execution lease nhưng vẫn chiếm actor/admission slot; cancel/expiry giải phóng slot, chưa xóa dedup/outcome metadata |
| Payload/context | Goal ≤4.000 ký tự; tool observation ≤32 KiB; model input ≤12.000 và output ≤2.000 tokens/call theo tokenizer/provider profile được qualify. Oversize phân trang/thu hẹp có báo missingness, không cắt âm thầm. Existing document/body limits vẫn giữ; không gửi cả catalog/private history |
| Cost | Required config cho B_task, B_actor/day, B_global/day; phải reserve conservative worst-case mỗi attempt trong cả ba caps trước dispatch. Missing model pricing/token bound/budget → disabled. Timeout/unknown billing không tự giải phóng reservation; settle/retain/reconcile như conservative Career pattern, không tự retry ngoài budget |
| Fairness/restart | Eligible tasks theo accepted order có giới hạn batch; waiting không spin. Startup recover tối đa capacity còn trống, resolve in-flight commands trước bước mới. Lease/fencing + admission persisted chống double claim/slot leak; stop/expiry không cancel ngược commit đã có |
| Manual service capacity | Không giữ transaction/DB connection qua model/network; bounded requests/preparation; worker off/busy không chặn manual My Roadmap/progress. Before pilot phải đo manual latency/error rate dưới load và chốt baseline regression allowance; chưa có số PASS ở đây |

Đây là cùng module/pump, không platform scheduling mới. Thay cap không cần đổi topology, nhưng không nới cap/model budget hoặc thêm replica tự động trong run. Saturation/cancel/worker-crash/reservation-unknown cần acceptance cases riêng. R8 ≤15s áp call/help scope phù hợp; total multi-step120s không tự thay Master timeout, xem §17.

## 16. Undo và branch capability matrix — F03/F05

| Capability | Slice đầu | Contract khi mở scope sau |
|---|---|---|
| Hủy trước commit | Có | Current grant/run fence chặn new effect; receipt đã có vẫn resolve được |
| Hoàn tác create | Chỉ learner yêu cầu archive **đúng plan do run tạo**, current revision/status/diff + confirmation mới; không auto archive khi cancel | Reuse lifecycle + atomic grant/receipt; đã archive thì báo current state. Later edits phải hiện rõ ảnh hưởng, không undo bằng xóa plan |
| Agent restore archived plan | Ngoài slice; manual restore hiện hữu | Title conflict cần review tên cuối, không silently rename; receipt/readback đúng state |
| Generic structural undo | **DEFERRED BY SCOPE**, không cần inverse store ở pilot | Phân loại reversible / needs-new-review / unavailable. Retired source/new invisible refs không được revive; retained private definition không purge; note/later-edit conflict không bị overwrite. Inverse retention không bảo đảm undo thành công |
| Sửa branch/choice structure | Ngoài slice | A07/A10 sửa groups/branches/choiceSets qua effective Save contract; không đồng nghĩa đã đổi route đang chọn |
| Đổi selected route | **DEFERRED BY SCOPE**, manual hiện hữu | Adapter riêng chỉ `choiceChanges`, bind expectedPlanRevision + expectedProgressRevision; không nhận statusChange/skipped. Readback selectedChoices/Continue/denominator; confirmation không tự thay shared progress |

Native SKILLS trong slice đầu khởi tạo selectedChoices rỗng theo owner, không gọi progress endpoint để tự chọn branch hoặc skip. Nếu learner muốn lọc route/cắt nội dung của full Skill, nói scope chưa hỗ trợ và đưa manual customization sau tạo; không âm thầm xóa syllabus hoặc report đã đổi nhánh. Archive recovery là một operation riêng có limits/confirmation/receipt, không mở Agent quản lý mọi plan.

Archive recovery sau khi create task đã terminal/expired là **yêu cầu mới** với current authentication/admission/grant và stable command riêng, liên kết receipt tạo plan; không hồi sinh run/grant cũ hoặc reset counters của run cũ. Hết metadata recovery scope thì dẫn manual archive, không đoán target từ title. Restore/manual changes sau đó không bị Agent tự đảo lại.

## 17. Slice boundary, R8/R9 reconciliation và điều kiện PO

**Trong slice:** UC01; UC11 chỉ honest coverage gap/abstain; UC12 chỉ cancel, native-create receipt/readback và user-requested create→archive recovery. A01/A03/A06/A08/A09/A22/A23; A02 chỉ resolve/read đúng plan của run để verify, không đọc notes/CV/progress làm planning context; A07 chỉ new-plan effect preview, A20 chỉ recap kết quả; A11/A24 chỉ archive recovery ở §16. Không cần một tool cho mỗi action.

**Ngoài slice, vẫn giữ vision:** UC02/CV-JD A05; UC03/UC04/A10; UC05 general lifecycle/A12/A13; UC06/A04/A14/A15; UC07/UC08/A16–A19; UC09 note/private writes; UC10 resume/replan; UC11 support write/lookup A21; A25 Researcher implementation. External research trong UC01 là future option G3, **không dependency của slice**. Tool allowlist pilot không expose các writes ngoài scope dù owner có API sẵn. Manual features không bị tắt.

Master §10 hiện yêu cầu R8 trước R9 và giữ hai phase deferred. Đề xuất hai phương án để PO chọn, không tự sửa authority:

- **Giữ nguyên Master:** slice nằm trong future R9, chỉ lập implementation scope phù hợp sau khi R8 grounded prerequisites/authorization được đáp ứng. Ưu tiên sản phẩm mới không làm biến mất dependency.
- **Khuyến nghị PO xem xét:** authorize riêng một amendment/reconciliation task trên **chính Master hiện tại**, làm rõ R8 grounded context/tool/source-policy/evaluation là prerequisite acceptance cho slice R9; không bắt xây toàn chatbot UI làm dependency kỹ thuật nếu PO chọn đổi deliverable. Giữ R7/R4 readiness, ≥60 R8/≥40 R9 và mọi safety/holdout/manual-baseline floors; thêm task completion/cancel/identity/effective-effect/capacity criteria. Tách per-call/help latency và end-to-end task budget bằng quyết định explicit; không tự đổi ≤15s thành120s. G2/G3 vẫn cần scope/dependency authorization riêng.

Amendment phải chỉ rõ §8 disposition cho CV/JD/interview còn ngoài active scope; slice không re-enable hai chương trình này. Không dùng proposal hoặc design closure để claim R8 đã PASS. Sau PO chốt scope/architecture + phương án authority + provider/privacy/budget/evaluation/pilot decisions liên quan, mới authorize lập Implementation Plan; plan authorization khác implementation/provider authorization. Nếu prerequisites chưa đạt, plan phải giữ dependency gates rõ, không mở phase để “kiểm thử thiết kế”.
