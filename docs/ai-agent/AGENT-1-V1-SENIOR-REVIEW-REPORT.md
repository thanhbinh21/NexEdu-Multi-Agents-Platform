# Agent 1 v1 — Independent Senior Technical Review

**Ngày review: 18/11/2026 · Development · AUDIT ONLY.** Đối tượng là working tree tại `F:/khoaluan_final/nexedu`, HEAD `163d2b9917fe6da30bcb0b85555af85056253906` **cộng 89 tracked modifications và 17 untracked files trước báo cáo**. Không đánh giá HEAD riêng lẻ. PO đã duyệt **Development V1 Feature Freeze**; **PO usability acceptance PENDING**; **Production / Expanded Serving SAFE-OFF**. Báo cáo này không thu hồi freeze, mở implementation, cấp LIVE allowance hoặc cấp quyền Owner Apply.

## 1. Executive Summary & Senior Verdict

**Verdict: giữ Development V1 Frozen; chưa ký Bounded Stable MVP usability acceptance. Chuyển sang một gói Planning nhỏ cho continuity/refinement và khả năng tiếp tục từ UI, sau đó VERIFY đúng các boundary bị tác động. Không cần viết lại Agent.**

Agent 1 đã có các hành trình hoạt động thực sự. Checkpoint mới nhất ngày 18/11 ghi nhận General Q&A hai lượt, Public SQL grounding/citation, Operator SQL/Python discovery và chỉnh thứ tự proposal qua reload, cùng exact CREATE Node.js có một Owner receipt và readback revision 1. Audit đọc lại các artifact hiện có và source liên quan, giữ các kết quả đó trong **phạm vi mẫu Development đã chạy**. Không còn cơ sở nói “CREATE chưa từng hoạt động”, “Public grounding chưa có evidence mới” hoặc “chỉ có unit tests”.

Tuy nhiên, **đọc được transcript không đồng nghĩa model nhận đủ context để sửa proposal**. Hai defect source-backed còn tồn tại ở refinement:

1. Khi nhận feedback, `reviewedGoal` bị thay bằng tin nhắn mới nhất; đường GOAL_TO_SKILLS không truyền mục tiêu gốc và đầy đủ ràng buộc vào quyết định tiếp theo. Learner không nhắc lại nền tảng/thời gian/mục đích thì các dữ kiện này có thể biến mất khỏi model input.
2. Khi chỉ đổi tên sang một từ khớp Skill khác, search mới có kết quả sẽ ngăn đọc lại Skill của proposal cũ. Proposal cũ bị loại khỏi tập lựa chọn trước khi model quyết định. Một yêu cầu đổi tên có thể trở thành đề xuất thay Skill hoặc thất bại ngoài ý muốn.

Hai vấn đề được tái hiện offline bằng **method source hiện tại**, với DB/Catalog/provider/Owner boundaries được stub và assertions trên input thực gửi tới provider. Đây là bằng chứng lỗi context/selection tại orchestration, **không phải bằng chứng fresh model output hoặc native mutation sai**. Exact confirmation vẫn là hàng rào trước effect.

Hai vấn đề UX bổ sung ảnh hưởng core journey: điểm vào mặc định mở Companion nhưng không có chuyển chế độ thông thường sang Operator; và Operator chỉ giữ một recovery locator trong `sessionStorage`, không có danh sách/lookup active task theo actor cho cửa sổ mới. Người dùng mất tab có thể gặp BUSY mà không tìm được draft đang chặn admission. Proposal draft trước submit đã được bảo toàn trong tab, nhưng text composer và handoff hai chế độ chưa có cùng mức bảo toàn.

**Không xác nhận P0 mới** trong phạm vi source, contracts và focused offline checks. Không suy ra zero security risk, reliability toàn hệ thống hoặc production readiness. Các giả thuyết về lost ACK khi chỉnh proposal, grounded conversational referents và effective serving ingress giữ đúng loại RISK / EVIDENCE GAP.

### 1.1 Những gì không phải blocker mới

- Gemini 503 là provider failure đã được ghi nhận; giữ UNKNOWN sau SENT là hành vi bảo vệ, không phải success giả hoặc lý do tự replay/refund.
- Finite LIVE session hết hạn làm gửi mới bị khóa là authorization gate. `browser-live-session.ts` đã hỗ trợ browser-generated request trong phiên hữu hạn; không còn đúng khi nói “chưa có cơ chế browser LIVE nào”. Phiên mới vẫn cần bind hợp lệ.
- CLONE native, APPEND và A5 có contracts/evidence lịch sử riêng. Chúng **không được expose trong current Operator MVP**; thiếu wiring không tự trở thành defect của frozen CREATE-only profile.
- OpenRouter backup là optional, đang SAFE-OFF theo checkpoint; không bắt buộc bật để chấp nhận Development MVP.
- S1/S2/S3, broad crash qualification, R8/R9 và production gates giữ riêng. Không dùng chúng để ép rewrite hoặc mở lại mọi phần đã PASS.

### 1.2 Phương pháp và authority

Đã đọc root `AGENTS.md`, toàn bộ `AGENT-POLICY.md`, skill review NexEdu/UI, Ponytail, systematic debugging và verification-before-completion. Inventory instruction bằng `rg --files --hidden`: không có scoped `AGENTS.md`/override bổ sung ở các đường app/service/docs được review; file trong thư mục React skill là tài liệu skill. Áp dụng giới hạn audit cụ thể của task trên standing permissions.

Authority theo checkpoint mới nhất: [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md), [Agent Architecture Standards](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md), [Agent Audit Master Plan](NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md), [Unified Plan §21.4](AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#214-rs-1--rs-2--rs-3-completion-checkpoint--codex-handoff--2026-11-18--pending-codex-review), [Stabilization §17.11](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#1711-rs-1--rs-2--rs-3-completion--verification-ledger--2026-11-18--pending-codex-review), và đặc biệt phần **Functional completion** trên đầu [Final Handoff](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md). Đã đối chiếu [Senior Handoff](AGENT-1-V1-SENIOR-REVIEW-HANDOFF.md) và [Manual Acceptance](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md); phần thân lịch sử trong chính các file này không ghi đè checkpoint mới hơn.

ADR liên quan: [ADR-001 và G1 amendment](../decisions/ADR-001-consolidate-ai-into-learning-service.md), [ADR-003](../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md), [ADR-014](../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-016](../decisions/ADR-016-engineering-evaluation-phase-19.md). Source giữ Owner authority; AI không quyết grading/mastery/publish/entitlement. Không dùng tài liệu cũ “retired AI Quiz” để phủ nhận AI Service hiện tại.

Review bao gồm dirty diff, untracked provider/session modules, shared contracts, route/module reachability, runner/tools, context/history projection, provider governance, worker/outbox/recovery và native Owner boundary. Không claim đã exhaustively chứng minh mọi interleaving hoặc đọc mọi dòng test toàn repo. Không chạy browser/runtime/API/DB trong lượt này: một số GET hiện có có thể đi vào expiry/reconciliation; source và artifact được dùng để giữ audit không có runtime side effect.

## 2. Architecture & UX Decision

### 2.1 So sánh hai phương án trên capability hiện tại

| Tiêu chí | A — Unified Intelligent Chat | B — Unified Page, Two Modes |
|---|---|---|
| Usability | Một ô nhập thuận tiện nếu router đáng tin; hiện Companion gặp yêu cầu CREATE/CLONE sẽ chỉ hướng sang Operator bằng lời. | Người học chọn Hỏi đáp hoặc Lập lộ trình; mục đích và bước confirm dễ nhìn thấy. Cần mode controls thật và handoff bảo toàn context. |
| Intent accuracy | Phải phân loại giải thích, discovery, đổi draft và business action trong cùng conversation; heuristic hiện tại và hai execution lanes chưa đủ evidence. | Giảm một lớp phân loại. Trong mỗi mode vẫn cần clarification và entity resolution; không coi mode là authorization. |
| Context continuity | Cần hợp nhất/ánh xạ conversation, task, selected refs và pending actions; không chỉ gắn một input lên hai APIs. | Giữ conversation/task IDs độc lập, trao đúng mục tiêu/ref đã chọn khi người dùng chủ động chuyển. Sửa R01/R02 vẫn bắt buộc. |
| Implementation complexity | Cao hơn: router, consent transitions, cross-lane recovery, lịch sử hỗn hợp và regression matrix mới. | Thấp hơn: dùng route hiện có, hai panel, recovery helpers và native Owner commands. |
| Maintainability | Dễ thêm coupling nếu merge vào orchestration class lớn; “unified chat” không tự giảm state machines. | Ranh giới hỏi đáp và chuẩn bị mutation rõ; có thể chia sẻ presentation/locator bằng code hiện có. |
| Safety | Phải chứng minh router không biến assent/chat thành confirmation; surface kiểm thử rộng hơn. | Bước preview/confirm nổi rõ. Exact actor/target/revision/hash/expiry/fence vẫn do Owner quyết định. |
| Mở rộng | Hợp lý về sau khi có corpus cho cross-lane routing và measurable benefit. | Đủ cho frozen v1; có thể nối thêm capability đã duyệt mà không đổi domain authority. |

**Khuyến nghị B cho v1.** Đây là hoàn thiện điểm vào cho hai lane đã có, không là yêu cầu merge backend hoặc thêm generic planner. Route [`page.tsx:8`](../../apps/web-client/src/app/(learning)/my-roadmaps/operator/page.tsx#L8) hiện chọn một panel theo `task`/`view=tasks`; chưa có shared mode navigation. `CompanionService.capabilities()` công bố `READ_ONLY`, `actions=false`; `OperatorController.capabilities()` chỉ công bố `GOAL_TO_SKILLS`.

### 2.2 Luồng người học và mức thay đổi tối thiểu để Planning

1. Mở **Trợ lý AI**; thấy hai lựa chọn Hỏi đáp / Lập lộ trình, trạng thái khả dụng đúng capability. Mỗi mode có draft riêng và locator hiện hành, gắn theo actor.
2. Trong Hỏi đáp, hỏi kiến thức chung hoặc chọn public context. Hiển thị rõ nguồn hỗ trợ, GENERAL và thiếu evidence. Đổi/bỏ nguồn phải cập nhật chip, context generation và citations.
3. Muốn lập lộ trình thì chọn CTA **Lập lộ trình từ nội dung này**. Cho người học xem lại goal và canonical refs sẽ chuyển; không chuyển toàn transcript/private content hoặc tự cấp lại consent. Nếu đang có active task, mở task đó trước khi tạo task khác.
4. Operator giữ mục tiêu gốc, các constraints còn hiệu lực, lựa chọn hiện hành và feedback mới. “Đổi tên” giữ Skill; “thay SQL bằng Python” thay đúng Skill; “rút ngắn” hỏi rõ ở cấp whole-Skill nếu yêu cầu vượt recipe. CREATE không hứa lịch học theo tuần hoặc chỉnh từng Item.
5. Preview mới có revision mới; draft cũ không confirm được. Manual edits phải được cập nhật hoặc bỏ rõ ràng trước khi gửi feedback. Chuyển mode rồi quay lại vẫn thấy cùng conversation/task và bản đang soạn theo retention policy đã chọn.
6. Chỉ exact UI confirmation mới dẫn tới Owner execute; hiển thị thành công sau receipt/readback. Reload chỉ đọc trạng thái gốc. UNKNOWN có readback/reconcile an toàn và manual fallback; không có nút thay thế để né uncertainty.

Mức thay đổi: controls/links cho hai mode, explicit bounded handoff, khôi phục owned active task, và sửa context packet của refinement. Reuse BFF/contracts/owner checks; không thêm service, dependency, long-term memory, vector store hoặc model auto-confirm. Cách lưu text draft phải chốt trong Planning với Standards §9: hiện browser recovery hints chủ yếu là IDs; không âm thầm đưa transcript/private goals vào persistent storage.

## 3. Findings Register

Priority: **P0** safety/data integrity nghiêm trọng; **P1** cản core journey/nghiệm thu; **P2** giới hạn hẹp hoặc kiểm chứng bổ sung. `CONFIRMED BUG` nói về behavior đã chứng minh tại boundary ghi rõ; `DESIGN ISSUE` nói về hạn chế thiết kế quan sát được; `RISK` có failure mechanism nhưng chưa tái hiện end-to-end; `EVIDENCE GAP` không phải bug. Effort trong §5 là tương đối, không phải implementation authorization.

### R01 · P1 · CONFIRMED BUG · MUST FIX — Refinement bỏ mục tiêu và constraints gốc khỏi model input

- **Symptom/case:** tạo proposal từ “SQL để phân tích bán hàng, mới bắt đầu, 5 giờ/tuần”; sau đó “đổi tên thành My plan”. Quyết định mới không còn nhận đầy đủ mục tiêu, nền tảng và thời gian nếu learner không lặp lại chúng.
- **Anchors:** [`OperatorTaskService.control():1022`](../../services/ai-service/src/learning-operator/operator-task.service.ts#L1022) đặt `reviewedGoal: acceptedMessage.text`; [`run():417`](../../services/ai-service/src/learning-operator/operator-runner.service.ts#L417) và phần xử lý conversation ngay sau đó; [`runEvaluationBaseline():634`](../../services/ai-service/src/learning-operator/operator-runner.service.ts#L634), đặc biệt `goal` tại 639 và `provider.decide` tại 820. Đường vòng lặp khác có `storedMessages.slice(-16)` tại 487, nhưng GOAL_TO_SKILLS return vào baseline trước vòng này.
- **Evidence:** source-method offline assert qua `pnpm exec tsx --tsconfig services/ai-service/tsconfig.json` nhận `captured.reviewedGoal === 'Rename it to My plan'`, và không có `five hours weekly`/`sales analysis` trong toàn provider input. Catalog/provider/DB stubbed; zero native effects. Existing helper tests PASS không assert việc giữ goal gốc này.
- **Root cause đã xác minh:** đang dùng tin nhắn delta như mục tiêu thay thế. Transcript UI đầy đủ hơn packet của model; `conversation` chỉ giữ tối đa ba cặp hỏi/đáp, không mặc nhiên chứa initial goal hoặc mọi user constraint. `currentProposal` chỉ mang title/Skill IDs.
- **Impact:** model có thể tạo proposal không còn đúng nhu cầu; phản hồi nhiều lượt phụ thuộc learner lặp context. Không xác nhận business mutation trái phép.
- **Recommendation:** giữ goal gốc và các delta/constraints còn hiệu lực trong cùng checkpoint/input hiện có; truyền latest feedback riêng. Explicit change chỉ thay trường được yêu cầu. Không cần memory subsystem hoặc semantic profile mới.
- **Acceptance:** regression trên initial goal + clarification + hai lượt feedback độc lập; input model vẫn chứa constraints còn hiệu lực, đổi công nghệ có chủ đích thắng công nghệ cũ; output giữ constraints qua reload. Một fresh Development real-provider journey sau sửa, với refs/preview/receipt chỉ khi được cấp quyền, để chốt usability của đường này.

### R02 · P1 · CONFIRMED BUG · MUST FIX — Đổi tên có thể làm mất chính Skill đang sửa

- **Symptom/case:** proposal đang chọn SQL; learner nói “chỉ đổi tên lộ trình thành Python”. Search mới tìm thấy Python. Model không được nhận SQL/current proposal để thực hiện rename-only; nó chỉ có thể chọn trong tập mới, hỏi lại hoặc dừng.
- **Anchors:** [`control():1027`](../../services/ai-service/src/learning-operator/operator-task.service.ts#L1027) xóa observed sets; [`runEvaluationBaseline():645`](../../services/ai-service/src/learning-operator/operator-runner.service.ts#L645) search theo feedback; đọc lại `priorLabels` tại 655 chỉ chạy khi `observedSkills` rỗng; giới hạn `roadmapIds` tại 700 và lọc `priorSelectedIds` tại 816. [`OperatorTools.search():466`](../../services/ai-service/src/learning-operator/operator-tools.ts#L466) có fallback `mentionsWholeTitle`, nên từ Python trong tên có thể tạo match thật.
- **Evidence:** offline source-method assert với synthetic Catalog trả Python cho query đổi tên: chỉ một search, provider input không chứa `ROADMAP:roadmap.sql`, `checkpoint.currentProposal` bị omit. Case này khác test “rename-only” tại [`operator-task.helpers.test.ts:394`](../../services/ai-service/test/learning-operator/operator-task.helpers.test.ts#L394): test hiện dùng query không có match để kích hoạt fallback đọc JavaScript cũ. Suite đó vẫn PASS.
- **Root cause đã xác minh:** revalidation của lựa chọn cũ bị điều kiện hóa theo search rỗng; candidate discovery mới và identity của object đang sửa bị trộn. Lọc source refs sau đó bảo vệ xuất dữ liệu nhưng không bảo toàn ý định rename.
- **Impact:** thay Skill trong proposal hoặc dead-end khi chỉ cần đổi title; exact confirm bảo vệ effect nhưng learner phải phát hiện proposal lệch.
- **Recommendation:** đọc lại exact prior selected IDs theo quyền/freshness, độc lập với search mới; chỉ loại chúng khi learner yêu cầu thay/bỏ hoặc source thực sự không còn hợp lệ. Tách rename khỏi discovery trong existing refinement flow.
- **Acceptance:** SQL proposal → title chứa Python → vẫn SQL, title mới đúng; replace SQL→Python → chỉ thay theo yêu cầu; stale/withdrawn/foreign source → báo thiếu quyền/nguồn hoặc clarify, không giữ cached facts trái quyền. Kiểm thứ tự và canonical refs trên preview revision mới.

### R03 · P1 · DESIGN ISSUE · MUST FIX — Điểm vào thống nhất chưa có chuyển mode và handoff bình thường

- **Symptom/case:** từ navbar/đường `/my-roadmaps/operator`, người học mở Companion rồi yêu cầu tạo lộ trình. Hệ thống hướng dẫn “dùng Agent Operator”, nhưng không có general CREATE handoff CTA hay mode switch thông thường. URL `?view=tasks` phải biết trước. Chuyển route cũng unmount composer đang soạn.
- **Anchors:** [`page.tsx:18`](../../apps/web-client/src/app/(learning)/my-roadmaps/operator/page.tsx#L18); [`resolveCompanionIntent():1110`](../../services/ai-service/src/learning-companion/companion.service.ts#L1110); [`Companion header:3089`](../../apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx#L3089), `draft` tại 1225; [`Operator panel:137`](../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-panel.tsx#L137). Search toàn `apps/web-client/src` cho `view=tasks` ngoài tests chỉ thấy Operator tự điều hướng và special unsupported-edit handoff.
- **Evidence:** source/route reachability, không phải fresh browser test. Link task từ historical action có tồn tại; nó không cung cấp lối vào CREATE từ cuộc trò chuyện mới trong current `actions=false` profile.
- **Root cause:** một route phục vụ hai panel tách rời nhưng thiếu navigation/handoff dùng chung; text hướng dẫn đang giả định người học biết tên và URL lane khác.
- **Impact:** capability có source/E2E bằng deep link vẫn khó reach qua hành trình tự nhiên. Không có cross-actor leak được chứng minh từ issue này.
- **Recommendation:** triển khai phương án B trong §2 sau PO duyệt Planning; lưu locator từng mode theo actor, bảo toàn bản soạn theo policy và handoff bằng explicit review. Không bật lại CLONE/APPEND/A5 để chữa discoverability của CREATE.
- **Acceptance:** từ entry mặc định, keyboard/mobile learner đến được Operator và quay lại đúng conversation/task; text chưa gửi và proposal draft không biến mất ngoài thao tác bỏ rõ ràng; context/private data không tự chuyển sang provider hoặc đổi consent purpose.

### R04 · P1 · DESIGN ISSUE · MUST FIX — Mất tab có thể mất đường tìm active task đang gây BUSY

- **Symptom/case:** có task WAITING_INPUT/WAITING_CONFIRMATION trong phiên đang được phép; đóng tab, mở một cửa sổ độc lập không có sessionStorage và không giữ task URL. Người học thử goal mới, nhận BUSY nhưng không được đưa tới task đang chiếm slot.
- **Anchors:** [`operatorStorageKey/readOperatorRecovery`](../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-state.ts#L53), [`capability recovery:250`](../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-panel.tsx#L250); [`BFF GET tasks:4`](../../apps/web-client/src/app/api/learning-operator/tasks/route.ts#L4) yêu cầu đúng một `requestId`; [`AI getTasks:239`](../../services/ai-service/src/learning-operator/operator.controller.ts#L239) lookup theo requestId. [`admission counts:412`](../../services/ai-service/src/learning-operator/operator-task.service.ts#L412) và [`AI_POLICY:40`](../../services/ai-service/src/agent-core/policies/ai-policy.ts#L40): maxActorTasks=1, task lifetime tối đa 24h.
- **Evidence:** source của cả persistence hint, API lookup và admission; chưa chạy ca browser đóng/mở cửa sổ thật. Same-tab reload giữ locator đang có **không bị kết luận hỏng**. Browser-session exception chỉ loại draft trước cửa sổ đã nhả lease; không giúp tìm current-session active draft.
- **Root cause:** server giữ durable task nhưng UI discovery phụ thuộc một locator của tab. BUSY không mang đường tiếp tục owned task, trong khi không có active-task index cho UI.
- **Impact:** chặn tiếp tục công việc đã nhận; phải tìm browser history/URL hoặc nhờ người vận hành. Không được chữa bằng xóa draft cũ, tăng cap hoặc bỏ UNKNOWN check.
- **Recommendation:** thêm đường lookup/list tối thiểu cho active task của chính actor, hoặc safe continuation locator từ admission rejection; UI mở đúng task trước khi tạo mới. Reuse existing authorization/owner filter và task view.
- **Acceptance:** hai cửa sổ cùng actor tìm lại cùng task; actor khác không thấy locator/payload; current draft tiếp tục/cancel đúng contract; UNKNOWN chỉ được đọc/reconcile, không bị thay bằng task mới. Kiểm cả profile thường và scoped Development, không chỉ draft trước session.

### R05 · P1 · RISK · MUST VERIFY — Manual proposal prepare không đi qua cùng durable pending marker

- **Symptom/case cần fault check:** chỉnh title/order/Skill thủ công; Owner nhận prepare nhưng ACK mất hoặc process dừng trước AI persist. Catalog thay đổi trước resume. AI có thể không tái tạo đúng recipe/hash của operation đã chuẩn bị.
- **Anchors:** [`prepareRevision():972`](../../services/ai-service/src/learning-operator/operator-runner.service.ts#L972) gọi [`prepareSkills():439`](../../services/ai-service/src/learning-operator/operator-tools.ts#L439) trực tiếp; đối chiếu [`preview():608`](../../services/ai-service/src/learning-operator/operator-tools.ts#L608) persist `PendingOwnerPrepare` trước Owner call. [`RemoteOwnerClient.request():190`](../../services/ai-service/src/integrations/learning/remote-owner.client.ts#L190) maps lost fetch thành UNAVAILABLE; [`recover():1255`](../../services/ai-service/src/learning-operator/operator-task.service.ts#L1255) có exact pending-prepare branch và generic resume khác nhau. Owner [`prepare():299`](../../services/learning-service/src/modules/agent-owner/agent-owner.service.ts#L299) giữ command/hash idempotency, từ chối mismatched replay.
- **Evidence/root cause:** xác minh được manual path thiếu cùng pending marker và snapshot-binding như tool preview. **Chưa tái hiện fault trên Owner thật**, chưa chứng minh orphan operation hoặc native effect; command ID vẫn stable và Owner giữ guard. Do đó không gắn CONFIRMED BUG hoặc unauthorized-write claim.
- **Recommendation:** kiểm lost ACK/crash + source change trước. Nếu failure được xác nhận, reuse pending-prepare journal và exact reconciliation hiện có cho manual path; không thêm recovery engine, không replay recipe mới lên command cũ.
- **Acceptance:** same exact command/recipe được tìm lại sau lost ACK; thay source thì explicit stale/re-preview hoặc safe unresolved, không success giả. Không native write trước confirmation, không duplicate, không blind retry/replacement. Fault check chỉ chạy ở task sau với fixture/authorization phù hợp.

### R06 · P2 · RISK · MUST VERIFY — Grounded assistant wording không được giữ trong ordinary Gemini history

- **Symptom/case cần xác minh:** public answer tự trình bày hai phương án/thứ tự giải thích; learner hỏi “giải thích cách thứ hai” mà không nhắc tên. Context source có thể vẫn đủ facts, nhưng model không nhất thiết biết thứ tự do chính answer trước tạo ra.
- **Anchors:** [`generalHistoryText():441`](../../services/ai-service/src/learning-companion/companion.service.ts#L441) chỉ nhận GENERAL không passage/citation; [`processTurn():5119`](../../services/ai-service/src/learning-companion/companion.service.ts#L5119) dùng `undefined` cho grounded assistant text khi mode GEMINI. Có read continuity riêng tại `continuePriorReadFollowup`, nên không suy mọi follow-up mất context.
- **Evidence/root cause:** input omission là code fact. SQL JOIN follow-up trong artifact 18/11 vẫn COMPLETED/GROUNDED; đó không chứng minh mọi pronoun/ordinal, cũng không phải thất bại của case trên. Privacy/freshness giải thích vì sao không thể copy raw lịch sử bất kỳ vào provider.
- **Recommendation:** kiểm referent theo response-generated order và intervening turn/context switch. Chỉ khi fail mới thêm bounded, reauthorized public assistant projection hoặc stable displayed refs; không đưa MY_ROADMAP/private/premium history trở lại model vô điều kiện.
- **Acceptance:** “cách thứ hai/cái đó” resolve đúng object đã hiển thị hoặc hỏi rõ; đổi SQL→Python/bỏ context không dùng source cũ; revoked/foreign source không export qua history. Không nâng unit input checks thành semantic output PASS.

### R07 · P1 · EVIDENCE GAP · MUST VERIFY — Latest refinement và natural multi-turn chưa có đủ acceptance trên source này

- **Symptom:** checklist cũ có nhiều PASS, nhưng latest handoff nói rõ patch đọc lại previous Skill sau feedback chưa được đưa vào một lượt LIVE mới. R01/R02 cho thấy regression PASS hiện tại bỏ lọt case cốt lõi.
- **Anchors/evidence:** [Final Handoff — Functional completion](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md#functional-completion--lượt-codex-và-po-ngày-2026-11-18), [Senior Handoff — evidence cần giữ](AGENT-1-V1-SENIOR-REVIEW-HANDOFF.md#evidence-cần-giữ-cho-review-sau-po-test), [Manual M05/M11](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md). Runtime text quality/constraints/source-choice sau latest patch **NOT VERIFIED** trong audit này.
- **Root cause:** delta source sau mẫu real E2E và thiếu test sequence giao nhau, không phải “không có provider”.
- **Impact:** chưa đủ ký usability cho chuỗi goal→clarify→manual edit→conversational feedback→preview/reload, dù từng ingredient đã hoạt động.
- **Recommendation/acceptance:** sau sửa R01/R02 và chốt R03/R04, chạy một bộ hữu hạn gồm explicit rename, explicit replace, time constraint, ambiguous feedback, manual→chat, source switch/remove, reload và session change. Record exact actor/source versions/tool args/proposal refs/revision, actual outcome, failed/stopped cases và accounting. Mẫu CREATE 18/11 được tái sử dụng; chỉ cần fresh Apply tại boundary thay đổi hoặc khi final preview/effect mapping cần xác minh, với exact grant riêng. Không rerun mọi historical campaign.

### R08 · P1 · EVIDENCE GAP · MUST VERIFY — Chưa đủ bằng chứng gọi là “Stable” ngoài các mẫu đã đạt

- **Symptom:** 16/11 có settled successes lẫn hai GENERATE 503 để lại UNKNOWN; 18/11 có successful samples và một GET chạm timeout 22 giây rồi readback original turn COMPLETED. Chưa có mẫu đủ rộng về time-to-useful-result và recovery trong topology định nghiệm thu.
- **Anchors:** [Unified §21.1–21.2](AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#212-final-verification-and-real-provider-disposition--2026-11-16), [Stabilization §17.11](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#1711-rs-1--rs-2--rs-3-completion--verification-ledger--2026-11-18--pending-codex-review), latest [Final Handoff](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md). Source worker/recovery fresh offline tests PASS, nhưng source tests không phải real provider reliability.
- **Root cause/hypothesis:** provider availability và nhiều timing windows tác động end-to-end completion. Chưa chứng minh 503 do Free Tier, quota, model incompatibility, thiếu project hay need paid tier. Không suy từ 503 rằng central routing hỏng.
- **Impact:** có thể giữ safe uncertainty nhưng learner vẫn không hoàn tất mục tiêu trong phiên. Không đủ evidence để công bố availability/SLO hoặc infer statistical success rate từ selected successes.
- **Recommendation/acceptance:** finite representative Development run với denominator và failures giữ nguyên; đo submit→first useful output/proposal, final receipt/readback, timeout/UNKNOWN/BUSY và khả năng tiếp tục original ID. Focus crash/lost ACK windows cần cho topology sẽ dùng; broad multi-PID/rebalance campaign là serving gate nếu Development chỉ dùng isolated combined runtime. UNKNOWN/reservation không được clear, refund hoặc redispatch để lấy PASS. Gemini-only MVP có thể được chấp nhận với giới hạn PO biết; OpenRouter không là prerequisite.

### R09 · P1 · RISK / EVIDENCE GAP · SERVING GATE — Effective ingress và S1/S2/S3 chưa closed

- **Symptom:** source Agent guard đã cứng hơn snapshot RS-3 đầu ngày, nhưng network reachability, credential disposition/old-generation rejection và deployment thực chưa được qualification trong lượt này.
- **Anchors:** [`AgentAccountGuard:115`](../../services/learning-service/src/common/auth/active-account.guard.ts#L115) kiểm bearer qua Auth; [`AuthSessionService.getSession():417`](../../services/auth-service/src/auth/session.service.ts#L417) verify token/session; [`AgentFacade controllers`](../../services/learning-service/src/modules/agent-owner/facade/agent-facade.controller.ts#L133) dùng guard; [`kong.yml`](../../kong.yml), [`docker-compose.production.yml`](../../docker-compose.production.yml), [Standards §9–10](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#9-invariants-hợp-nhất-từ-agent-1-và-companion).
- **Evidence:** fresh Learning offline suites 68/68 gồm bearer/actor/eligibility checks với mocked Auth. RS-3 direct forged-header 200 là snapshot **trước guard mới**, không dùng làm current confirmed Agent-route bypass. Không chạy network probe, rotation, credentials hoặc deployment.
- **Root cause/impact:** source hardening không chứng minh effective perimeter và all consumers trên target. Expanded serving có thể phơi trust assumptions còn lại nếu mở raw listeners hoặc dùng credential generation chưa xử lý.
- **Recommendation/acceptance:** owner-controlled S1 Redis/ACL/TLS/disposition, S2 JWT/Gateway/header normalization/effective ingress, S3 audience/scope/purpose/body/path/time/actor và generation rejection; test unauthenticated, forged header, cross-actor, wrong purpose và revoked session trên target định phục vụ. Không authorize từ audit. Development cô lập vẫn cần chứng minh isolation/config phù hợp trước run; không bắt mọi production gate trở thành bugfix của MVP.

### 3.1 Historical / Already Fixed / Không được nâng thành finding mới

| Claim/suspicion cũ | Kết luận review hiện tại |
|---|---|
| CREATE chưa có receipt, public grounding/GENERAL multi-turn chưa chạy được | **HISTORICAL.** Latest 18/11 có mẫu mới; §4 liệt kê IDs/artifact và giới hạn. Không phủ nhận historical UNKNOWN của lần CREATE trước. |
| Không thể mở browser prompt dưới finite budget vì runner chỉ bind trước request IDs | **ALREADY ADDRESSED ở source/sample.** [`browser-live-session.ts`](../../services/ai-service/src/qualification/browser-live-session.ts) + dispatcher/worker/session hooks. Phiên cụ thể đã hết hạn không phải thiếu implementation. |
| Tám outbox terminal target vẫn CLAIMED nên không thể dùng consumer | Latest Final Handoff ghi exact terminalization hoàn tất, giữ provider UNKNOWN=7; recovery có exact-ID closure path. **Không ghi là current stuck rows** khi chưa đọc DB mới. DB hiện tại NOT VERIFIED. Delivery COMPLETE không settle UNKNOWN. |
| Forged header trực tiếp Learning Agent route luôn bypass được | **HISTORICAL / SOURCE FIXED** bởi AgentAccountGuard bearer verification; perimeter serving vẫn R09. Không mở rộng kết luận sang mọi non-Agent Learning route. |
| Concurrent confirm 40001, fresh pre-checkpoint crash HOLD, claim transaction timeout | Source có bounded serialization retry, untouched-initial recovery và transaction options; fresh focused offline checks tương thích. Giữ real DB/Kafka/Redis evidence ngày 18/11 ở đúng scope synthetic-provider. Không reopen vì finding lịch sử. |
| Manual correction thành công luôn chặn feedback tiếp theo | **RULED OUT cho normal successful path.** `present(..., true)` tại prepareRevision xóa title/Skill correction khỏi payload trong cùng transaction (`present():922`). Một probe stub dừng trước bước consume từng gợi ý lỗi này; đó là fixture không đủ lifecycle, không là bug evidence. R05 là câu hỏi fault-path khác. |
| Literal escaped newline trong saved public answer chắc chắn hiển thị sai | **RULED OUT ở renderer source:** `normalizeProseChunk` trong [`companion-markdown.tsx`](../../apps/web-client/src/components/roadmap/personal/operator/companion-markdown.tsx) normalize prose, giữ literal trong code. Không kết luận UI defect chỉ từ JSON encoding. |
| UUID/citation membership PASS chứng minh mọi câu đều grounded | **Không đúng.** Link/ID/freshness checks bảo vệ provenance; semantic entailment vẫn cần chấm output đối với source. Không phát hiện fabricated source cụ thể trong artifact đã đọc. |

## 4. Capability & Acceptance Matrix

`PASS` luôn giới hạn theo cột; `PARTIAL` có implementation nhưng giới hạn/defect/gap; `FAIL` là behavior đã chứng minh sai yêu cầu; `NOT VERIFIED` là chưa có kiểm chứng phù hợp. Runtime trong bảng là **evidence lịch sử được review**, không phải runtime mới chạy trong audit. Tất cả PO acceptance vẫn **PENDING**; không tính Codex tests hoặc scripted technical scenarios là human usefulness PASS.

| Journey/capability | Source và reachability hiện tại | Fresh offline audit | Real Development evidence được giữ | PO / kết luận functional |
|---|---|---|---|---|
| General Q&A + follow-up | PASS: Companion, bounded history, GENERAL origin; route mặc định | PASS trong focused suite; không semantic model acceptance | PASS mẫu 18/11 SQL hai lượt; latest handoff thêm conversation `68ffbbee-79e7-46a4-bb9a-a5faeb5ca22f` | PENDING; mẫu dùng được, general quality rộng PARTIAL |
| Public context/grounding/citation | PASS implementation; owner resolve/export, context citations, current-access projection | PASS selected intent/read checks | PASS 18/11 SQL context hai lượt, `/roadmaps/sql` supporting sources; saved artifact read trong audit | PENDING; semantic entailment rộng PARTIAL |
| Context switch/remove, pronouns/ordinal | PARTIAL: context matching, re-resolution, read-continuity; R06 risk | PASS existing assertions; chưa đủ response-order case | NOT VERIFIED cho switch SQL→Python→GENERAL và grounded answer-generated ordinal trên latest source | PENDING / MUST VERIFY |
| Companion history/reload/error recovery | PASS persisted conversations/turns, history error/retry, same-ID readback | PASS continuity/render helpers | PASS bounded history/reload mẫu 18/11; UNKNOWN readback được ghi; active retry safety không là output success | PENDING; không chứng minh mọi session/mobile path |
| Operator clear goal→search/read→preview | PASS implementation/reach qua direct `?view=tasks`; general entry thiếu R03 | PASS helper/tools; deterministic search/read + bounded model decision | PASS SQL/Python task `97d4dec5-e73d-8614-baf8-c7d8da9333f2`, SQL task `db3d3da2-13c3-8546-bc14-30a8ead162a0` theo latest handoff | PENDING; natural discovery có giới hạn candidate/tool budget |
| Clarification, goal/constraints continuity | PARTIAL; initial no-match clarification đã sửa; R01/R02 FAIL ở input boundary | Existing tests PASS; hai source-method asserts chứng minh mất context/selection | PARTIAL lịch sử; latest no-Skill-name feedback patch chưa LIVE verified | PENDING / MUST FIX R01/R02 + VERIFY |
| Manual title/add/remove/reorder whole Skills trước CREATE | PASS normal preview revision + tab-scoped draft; R05 fault risk | PASS draft/state tests | PASS SQL/Python đổi thứ tự, reload, update preview được ghi 18/11 | PENDING; lost ACK/source change NOT VERIFIED |
| Manual edit→conversational feedback | PARTIAL; normal correction consume có source; refinement vẫn R01/R02 | Không có full sequence acceptance trong suites đã chạy | NOT VERIFIED latest source | PENDING / MUST VERIFY |
| Exact CREATE confirm→execute→receipt/readback | PASS native owner/fence/hash/revision, command idempotency; UI apply phụ thuộc grant | PASS selected contract/owner context checks; không DB write | PASS exact Node.js 18/11, một receipt, revision 1; §4.1 | PENDING; không thay proof bằng 202 hoặc `COMPLETED` đơn lẻ |
| CLONE native My Roadmap | PASS native command flow khác Operator | Không rerun native DB/browser | PASS mẫu 18/11 SQL, command `39cac83e-b205-4a14-a432-cdd829c5dc69`, same-command replay theo handoff | PENDING; native PASS không là current Companion-origin PASS |
| Companion-origin discovery/compare/select→CLONE | PARTIAL ingredient/history; current actions=false, normal intent redirects by text | Source/unit hỗ trợ historical states; không reopen disabled lane | PASS bounded campaign 06/11; current browser profile selection-to-Apply NOT VERIFIED / disabled | DEFER trong CREATE-only v1, hoặc PO đổi scope trước wiring |
| APPEND / ADD_SKILL qua Agent | Native contract có; `assertMvpTask` reject append, không exposed current Operator | Không claim current end-to-end PASS | Historical A3 APPEND PASS giữ scope gốc | DEFER / UNSUPPORTED current profile |
| A5 REMOVE_PLACEMENTS / RENAME_TITLE / REORDER_PLACEMENTS | Native contracts và legacy/assisted surfaces có; current `supportedKinds` chỉ GOAL_TO_SKILLS | Source/tests không chứng minh UI admission được phép | Historical A5 W5.0–W5.3 scoped technical PASS | DEFER; khác manual chỉnh draft CREATE |
| Archive/delete qua Agent, per-Item draft editing, weekly schedule | Không công bố trong current Operator; không generic CRUD | Không kiểm feature deferred | NOT VERIFIED/ngoài current scope | DEFER; dùng native editor đúng quyền |
| Session change, actor isolation, ingress | PASS selected source contracts; R09 effective target gate | PASS 68 Learning checks; Web helpers PASS | Bounded 18/11 401/409/cross-actor/stale negatives theo checkpoint; không bao phủ mọi protected route | PENDING; serving NOT VERIFIED |
| Durable worker/outbox/Redis/Kafka, recovery | PASS selected implementation; pending/UNKNOWN giữ proof; R05 exception cần kiểm | PASS worker/recovery selected suites | PASS Set D 4/4 real dependencies với provider synthetic; không real-provider crash qualification | PARTIAL theo topology; no new runtime run |
| Busy/quota/provider uncertainty | Source có technical caps, project pinning/cooldown, shared authority; không Learner daily quota; R04 discovery gap | PASS focused safety checks, không rate/SLO qualification | Có actual BUSY/503/UNKNOWN và retained journals; successful samples sau đó | PARTIAL usefulness; uncertainty giữ đúng không là failure safety đã closed toàn diện |
| OpenRouter backup, images/practice, long-term memory | Backup source tồn tại; qualified/enabled OFF; others disabled/deferred | Không suy LIVE PASS từ fallback unit tests | NOT VERIFIED / SAFE-OFF | DEFER; không là điều kiện bắt buộc của frozen Development v1 |

### 4.1 Evidence provenance và tính tương thích

| Ref | Evidence được đọc/đối chiếu | Có thể kết luận | Giới hạn |
|---|---|---|---|
| E18-G | `.tmp/agent1-rs/v1-parity/turn-0.json`, `turn-1.json`; [Final Handoff](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md) real GENERAL run `dd2b1bc7-3681-40ba-8789-d3c885d2833c` | Hai saved turns COMPLETED, answerOrigin GEMINI; handoff ghi 2 COUNT + 2 GENERATE settled, Web/Kong/Learning/AI/Kafka/Redis | Đọc artifact offline ngày audit, không xác thực lại DB/provider hoặc session hiện tại |
| E18-P | `.tmp/agent1-rs/v1-stabilization-c2/turn-0.json`, `turn-1.json`; run `f9fad05b-e996-4229-ae06-cb1bd725f327` | Hai saved turns COMPLETED/GROUNDED; sourceId `roadmap.sql`, href `/roadmaps/sql`, citationRefs khớp supportingSources; SQL basics/JOIN answers tồn tại | Chưa đối chiếu current canonical publication qua API; không 100% entailment benchmark |
| E18-O | Latest Final Handoff task `97d4dec5-e73d-8614-baf8-c7d8da9333f2` và maintained [`learning-operator.spec.ts`](../../tests/e2e/roadmap/learning-operator.spec.ts) | Historical real SQL/Python proposal, order/draft/reload proof được ghi; source draft helpers còn tương thích | Không rerun browser. Source refinement sau mẫu này có delta, không kế thừa PASS cho R01/R02 |
| E18-C | `.tmp/agent1-rs/v1-final-create/result.json`, cùng `run.mjs` được đọc nhưng **không execute** | Artifact event `CREATE_COMMITTED_AND_VERIFIED`, task `8c0eb4e5-cac1-80b4-a925-0cb2bbb37768`, job `f1ba6823-1775-4516-bf87-010a35bbc9aa`, command/receipt `0527fa2b-7022-8e82-815f-d801689b47cf`, plan `648263cd-dd3e-40ba-9075-db9ae9d7d598`, revision 1. Producer assert task COMPLETED, Owner COMMITTED, một native receipt và plan revision trước khi ghi artifact | Artifact là summary, không signed independent receipt. 5 canonical refs/title equality và browser reload theo latest handoff; DB hiện tại NOT VERIFIED. Không khẳng định all crash/replay windows PASS |
| E18-D | Stabilization §17.11 + latest closure | Real AI DB/Redis/Kafka Set D, synthetic provider; bounded Owner DB concurrency/idempotency evidence được giữ | Không đổi thành real model output hoặc full SIGKILL/rebalance qualification |
| E06-C/A5 | Final Handoff lịch sử 06/11 + A3/A5 inventory | Tái sử dụng native command/safety contracts nếu không đổi; giữ PASS cũ đúng scope | Không chứng minh current UI exposes CLONE/APPEND/A5; không replay historical commands |

Một GET timeout sau submit không chứng minh turn thất bại; latest 18/11 đã đọc lại original turn COMPLETED. Ngược lại, một proposal/202 không chứng minh native effect. Historical 7 provider UNKNOWN và các reservations vẫn được giữ theo các ledger; audit **không query DB để xác nhận con số hiện tại**.

### 4.2 Fresh verification trong lượt audit

Mọi suite dưới đây đã đọc setup trước khi chạy: unit/helper/contract hoặc static only; I/O dependency dùng stubs/mocks. Không set opt-in DB/runtime flags, không chạy acceptance runner, không connect owner database, không gọi provider. **545 tests PASS, 0 skipped trong 16 selected files**, cộng hai source-method input probes hợp lệ. Không claim full repository suite PASS.

| CWD và command | Kết quả fresh | Chứng minh / không chứng minh |
|---|---|---|
| `services/ai-service`: `pnpm exec vitest run test/learning-operator/operator-task.helpers.test.ts test/learning-operator/operator-tools.test.ts test/learning-companion/companion-read.test.ts test/learning-companion/companion-intent-grounding.test.ts test/learning-operator/jobs/background-job-worker.service.test.ts test/learning-operator/jobs/background-job-recovery.service.test.ts test/qualification/browser-live-session.test.ts test/infrastructure/llm/inference-fallback.test.ts --exclude "dist/**"` | exit 0; 8 files, **396/396** | Focused source behavior/invariants; mock boundaries, không real queue/provider/Owner effects |
| `apps/web-client`: `pnpm exec vitest run src/components/roadmap/personal/operator/learning-operator-state.test.ts src/components/roadmap/personal/operator/learning-companion-panel.continuity.test.tsx` | exit 0; 2 files, **41/41** | State/render/continuity helpers; không browser input/focus/E2E |
| `packages/types`: `pnpm exec vitest run test/learning-companion.test.ts test/learning-operator.test.ts test/ai-service.test.ts` | exit 0; 3 files, **40/40** | Selected DTO validation, không runtime integration |
| `services/learning-service`: `pnpm exec vitest run test/auth/active-account.guard.test.ts test/agent-owner/agent-owner.context.test.ts test/agent-owner/qualification-guard.test.ts` | exit 0; 3 files, **68/68** | Source auth/Owner/facade context guards với mocked dependencies; không effective network security |
| `services/ai-service` và `apps/web-client`: mỗi nơi `pnpm exec tsc --noEmit --incremental false` | cả hai exit 0 | Static typecheck; không build mới hoặc đổi running runtime |
| Root: inline stdin `pnpm exec tsx --tsconfig services/ai-service/tsconfig.json`; gọi actual `runEvaluationBaseline` với stubbed boundaries | hai probes exit 0 | Assert input mất original constraints (R01); assert rename nonempty search làm mất prior SQL/currentProposal (R02). Không ghi test file hoặc sửa source |

Probe ban đầu về stale manual correction không đủ lifecycle và đã bị loại khi đọc `present(..., true)`; không tính nó là test chứng minh defect. Một lần setup probe thiếu Prisma-count stub cũng không phải product failure. Không sửa test để lấy PASS. Các failures toàn Learning/types đã ghi trong ledger cũ không được kết luận còn tồn tại hoặc đã hết từ focused run này.

Snapshot 19:56 ICT (`2026-11-18T12:56:17.325Z`): aggregate SHA-256 của `(path, SHA-256(file bytes))` cho 106 dirty/untracked files trước report, theo `git status --porcelain`, là `5cbd80f868ef72941369bf8b903af8718ca834581aab02bfb8eb1182287d3dff`. HEAD đơn lẻ không tái tạo snapshot. Báo cáo là artifact mới duy nhất của task; đối chiếu lại hashes và report links/format trước bàn giao.

## 5. Prioritized Remediation Roadmap — một thứ tự FIX → VERIFY → DEFER

Đây là **gói đề nghị để PO quyết định Planning**, không thêm ledger/plan song song và không authorize thực thi. Mỗi bước dùng source/contracts hiện có; giữ tests bắt buộc, exact confirmation và no-replay. Có thể đưa task vào một plan hiện hành sau PO duyệt, không coi mọi mục DEFER là backlog đã mở.

| Thứ tự | Nhóm / findings | Dependency | Effort / risk tương đối | Tiêu chí ra khỏi bước |
|---|---|---|---|---|
| 1 | **FIX R01/R02** — refinement input, giữ original constraints và prior selected identity | Chốt semantics: rename giữ IDs; explicit replace đổi đúng scope; reauthorize source | S–M / vừa: thay ít code nhưng đụng context/export/source revisions | Regression failing→passing đúng hai case đã chứng minh, thêm clarification + explicit switch; no raw private history export; proposal/title/order đúng |
| 2 | **FIX R03/R04** — phương án B, mode/handoff và owned active-task recovery | Bước 1 là baseline behavior; draft retention/locator scope cần chốt | M / vừa: UI và small authenticated lookup, không backend merge | Đi từ entry mặc định đến cả hai lanes; trở lại đúng state, reload/cửa sổ mới tìm active task; actor isolation; BUSY có continuation; không tăng cap hoặc bỏ uncertainty guard |
| 3 | **VERIFY R05/R06** — manual prepare lost ACK và grounded referents | Source ổn định; offline fault fixtures trước, real dependencies khi được phép | S–M / vừa, giữ dữ liệu run-owned | Exact command recovery/source-change behavior và ordinal/context switch được chứng minh. Nếu fail, sửa tại shared existing boundary, không framework mới |
| 4 | **VERIFY R07/R08** — bounded real functional acceptance | Steps 1–3 hoặc disposition giới hạn rõ; finite provider session mới; separate exact Owner grant nếu cần | M / vận hành phụ thuộc provider | Có fixed case set, failed/stopped denominator, typed safe errors, persisted output/tool args/refs, same-ID recovery, receipt/readback đúng. Source/runtime version tương ứng; không dùng quota dư của run cũ |
| 5 | **PO acceptance decision** — usable isolated Development v1 với giới hạn công bố | Technical evidence bước 4; PO tự đánh giá thao tác/nội dung | S / quyết định sản phẩm | PO PASS hoặc danh sách lỗi cụ thể; không tự coi Codex fixture là human PASS; freeze vẫn giữ scope |
| Riêng, trước expanded serving | **SERVING GATE R09**, scope-specific R8/R9 và deployment reliability | Security owners, actual target/topology/rights/profile | Owner-dependent / cao nếu chưa có effective isolation | Network/credential/rejection proofs, production operations, retention/accounting/capacity gates theo authority. Development acceptance không tự đóng gate |
| **DEFER**, chỉ mở khi PO đổi scope | Agent CLONE wiring/current APPEND/A5/archive, per-Item draft, images/practice/memory, OpenRouter qualification, framework/SDK/Zod migration, wholesale class split | Chứng minh lợi ích và quyền riêng | Không dành effort trong minimum v1 fix | Unsupported/disabled được nói rõ; native LMS fallback hoạt động; không quảng bá source-only capability |

## 6. Final Decision Package cho PO

**Minimum trước khi ký usable Agent 1 v1:** sửa R01/R02 vì đây là input/selection defects của core refinement; hoàn thiện đường vào/tiếp tục R03/R04 để learner dùng được mà không cần biết deep link; chốt R05/R06 bằng kiểm chứng hoặc giới hạn phạm vi minh bạch; hoàn thành R07/R08 trên build/source đã chốt trong một lượt Development hữu hạn được cấp quyền. Nếu PO chỉ nhận subset Q&A + CREATE bằng direct link, có thể nhận **bounded handoff với limitation** riêng; không ghi thành full v1 usability PASS.

**Giữ nguyên:** Web/BFF → Kong → Learning facade/Owner → AI Service; Catalog canonical; central provider governance; task/turn IDs và journal bền vững; exact preview/confirmation; actor/target/revision/hash/epoch/expiry/fence; native command idempotency; receipt/readback; uncertainty accounting; shared technical resource caps; manual LMS khi AI off. Hai bản state ở AI và Learning có authority khác nhau: AI orchestration khác Owner permission/effect. Không xóa một lớp chỉ vì cùng có revision/status.

**Refactor có giá trị hẹp:** sau regression của R01/R02, gom semantics của refinement và manual/AI prepare vào existing shared contract/path nơi cần bảo vệ cùng invariant. R05 là lý do kiểm sự lệch pending-prepare, không là bằng chứng phải tách toàn bộ `CompanionService`/runner. File lớn hoặc nhiều guard tự nó không chứng minh over-engineering. Không có evidence biện minh dependency/tech stack mới.

**Defer hợp lệ trong freeze:** Companion-origin CLONE trên profile mới, Agent APPEND/A5/archive, per-Item CREATE editing và weekly scheduling, advanced practice/images, long-term memory, backup-provider rollout và broad framework migration. Handoff cũ gợi ý “nối lại từng operation” là lựa chọn sản phẩm tương lai, **không phải việc bắt buộc để sửa CREATE-only MVP**. Nếu PO chọn scope rộng hơn, cần operation-specific preview/consent/grant/E2E riêng trước khi công bố.

**Security/production quyết định riêng:** R09, S1/S2/S3 và effective deployment proofs vẫn mở. Không claim fresh runtime PASS, production-ready hoặc source-only security closed từ audit này. Finite session hết hạn không là defect và không cấp quyền tự mở lại dispatch.

**Thứ tự đề nghị cho Codex sau khi PO duyệt:** một plan duy nhất theo §5; viết regression cho hai context defects trước, sửa nhỏ ở input/selection boundary, hoàn thiện navigation/recovery, kiểm fault/continuity còn nghi vấn, rồi finite real E2E và PO manual acceptance. Không replay historical UNKNOWN, không reset quota, không sửa ledger để làm đẹp kết quả.

**Senior verdict cuối:** nền tảng kiến trúc và các mẫu native execution đủ giá trị để tiếp tục hoàn thiện tại chỗ. Bằng chứng hiện tại chưa đủ ký **Stable MVP usable toàn v1** do refinement còn sai context/identity và đường dùng/tiếp tục chưa hoàn chỉnh. PO có thể duyệt bước Planning nhỏ có tiêu chí rõ nêu trên, giữ Feature Freeze và SAFE-OFF cho production/expanded serving.

**Không kiểm trong lượt này:** LIVE Gemini/OpenRouter, browser/API runtime mới, DB/broker/Redis readback mới, Owner Apply, fault/crash thật, deployment/credential operations, toàn repo tests và human usefulness. Rủi ro còn lại: historical runtime evidence có giới hạn thời điểm/build; uncertainty, serving-security và PO acceptance vẫn mở.
