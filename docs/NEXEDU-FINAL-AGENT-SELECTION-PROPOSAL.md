# NexEdu — Đề xuất lựa chọn Agent cuối cùng

**Ngày rà soát:** 2026-10-19.

**Trạng thái:** PROPOSAL FOR PRODUCT OWNER REVIEW — chưa phải quyết định chính thức.

**Mục tiêu duy nhất:** chọn Agent đáng xây và xác định mỗi Agent làm gì.

## 1. Phương án khuyến nghị để chốt

**NexEdu nên chọn một Agent: Learning Companion — Đồng hành học tập cá nhân. Chưa chọn xây Practice Designer thành Agent riêng.**

Learning Companion giúp người học **hiểu chỗ đang vướng → thử vận dụng → biết bước tiếp theo → điều chỉnh My Roadmap nếu cần**. Agent giữ một mục tiêu học và ngữ cảnh xuyên suốt; tự chọn bước trong nhiệm vụ hữu hạn người học giao. Các tác vụ hẹp vẫn dùng AI Feature hoặc Workflow và có thể được sử dụng trực tiếp.

Hai phần cần khả năng Agent rõ nhất là:

1. **Điều chỉnh kế hoạch thích ứng:** tự tìm phương án, hỏi ràng buộc còn thiếu, kiểm tra và sửa đề xuất khi kết quả đọc/tìm/validation làm thay đổi hướng xử lý.
2. **Điều phối phiên học/ôn thích ứng:** từ câu trả lời thực tế, quyết định giải thích lại, kiểm tra một giả thuyết hiểu lầm, quay về nền tảng, chọn bài khác hoặc kết thúc.

Đây là **hai chế độ của cùng Agent**, kế thừa A1/A2 trong Vision; không phải hai Agent. Navigator, Coach và Researcher cũng là vai trò bên trong Companion, không có vòng điều phối độc lập cho từng tên.

**Practice Designer là ứng viên thứ hai duy nhất được giữ để xem xét sau**, chuyên chuẩn bị gói luyện từ bài, rubric và biến thể đã được thẩm định. Chỉ tách khi đáp ứng toàn bộ điều kiện ở §10. NexEdu có thể dừng lâu dài ở một Agent; không có nghĩa vụ phát triển đủ hai.

Đây là khuyến nghị mới theo yêu cầu hiện tại, thay cho giả định “phải đi đến hai Agent” trong proposal ngày 16/10. Tài liệu này **không sửa hoặc thay thế** [Master Product Plan](roadmap/MASTER-PRODUCT-PLAN.md), không mở R8/R9, không authorize implementation, provider experiment hoặc rollout. Từ “cuối cùng” trong tên file chỉ phương án được khuyến nghị sau rà soát, không có nghĩa Product Owner đã phê duyệt.

## 2. Nguồn rà soát và các điểm phải phân biệt

### 2.1 Hồ sơ chính

| Nguồn | Nội dung liên quan đến lựa chọn Agent | Cách sử dụng trong đề xuất này |
|---|---|---|
| **S01 — [Master Product Plan](roadmap/MASTER-PRODUCT-PLAN.md), §0, §1, §8, §10–11** | Roadmap-centric; R8 Grounded AI Learning Help, R9 Personal Roadmap Agent đều DEFERRED; learner quyết định cấu trúc/thứ tự; AI không sở hữu domain decisions | Authority sản phẩm hiện hành; proposal mở rộng phải chờ phê duyệt riêng |
| **S02 — [AI & Agent Vision Proposal](research/AI-AGENT-VISION-PROPOSAL.md), 15/10, §4–6** | 12 capability C01–C12; một Personal Learning Companion với bounded coordinator; A1 planning và A2 learning/review là task modes | Kế thừa lời hứa sản phẩm, phân loại Feature/Workflow/Agent và ranh giới Actions |
| **S03 — [AI & Agent Detailed Implementation Plan](superpowers/plans/2026-10-15-nexedu-ai-agent-master-plan.md), 15/10, §2, §4.2, §5, §9–10** | Một coordinator, A1/A2 xét riêng; catalog read/answer/practice/proposal/confirm/apply; workflows là baseline có giá trị độc lập | Chỉ lấy phạm vi chức năng, Actions, alternatives và giới hạn; không adopt work packages, schema/API hay lựa chọn kỹ thuật |
| **S04 — [AI Agent Master Plan Proposal](research/NEXEDU-AI-AGENT-MASTER-PLAN.md), 16/10, §1, §4–9** | Đích hai Agent do yêu cầu lúc đó: Companion ba chế độ + Practice Designer; các ứng viên Researcher, Career, Memory/Review, Verifier | Đánh giá lại giả định số lượng; giữ phân tích ranh giới và dependency, không kế thừa yêu cầu đủ hai |
| **S05 — [CV/JD Intelligence & Personalized My Roadmap Plan](superpowers/plans/2026-10-16-cv-jd-intelligence-personalized-my-roadmap.md), §0–3** | Nhập → review extraction → xác nhận kỹ năng → match → chọn nền → customize là workflow; không cần Agent | CV/JD là công cụ đầu vào tùy chọn; không tạo Career Agent để lặp lại workflow này |
| **S06 — [M5 AI Capability Platform](../tasks/audits/next-stage/M5-ai-capability-platform.md), §5, đặc biệt C20–C22** | Adaptive Learning Assistance, Creator Investigation, Admin/Ops Triage; draft/search/support và historical coach có classification riêng | Chỉ dùng như inventory lịch sử, không tiếp tục M-stage hoặc phục hồi product direction cũ |
| **S07 — [Sơ đồ ba Agent ngày 16/10](../.archify/architecture-nexedu-ai-20261016-130000/nexedu-ai.html)** | Navigator Agent + Coach Agent + Researcher Agent; Learning Companion là trải nghiệm chung | Alternative lịch sử để loại/ghép vai; S04 cũng đã xác định sơ đồ này không phải kiến trúc đích |
| **S08 — ADR và research contracts** | [ADR-001](decisions/ADR-001-consolidate-ai-into-learning-service.md), [008](decisions/ADR-008-assessment-lifecycle-and-grading-engine.md), [010](decisions/ADR-010-lesson-ai-context-boundary.md), [014](decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [015](decisions/ADR-015-unified-claim-level-knowledge-state.md), [016](decisions/ADR-016-engineering-evaluation-phase-19.md), [018](decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md); [CHARTER](research/CHARTER.md), [PROTOCOL](research/PROTOCOL.md), [MEASUREMENT](research/MEASUREMENT.md) | Giữ authority, provenance, formative/evidence separation và giới hạn claims; không biến proposal thành quyết định domain mới |

**Về tên “AI Actions Implementation Plan”:** chưa tìm thấy tệp hoặc tiêu đề đúng tên này trong checkout và phạm vi lịch sử Git đã tra cứu. Nguồn sát nhất là S03, đặc biệt §4.2 và S5/A1/A2, cùng workflow S05. Bảng Actions ở §7 đối chiếu các nguồn đó; không khẳng định S03 chính là một tài liệu đính kèm khác chưa có trong repository. Nếu PO cung cấp bản riêng, cần kiểm tra delta trước khi phê duyệt; việc thiếu đúng tên không ngăn đánh giá những đề xuất hiện có.

### 2.2 Hồ sơ cũ đã bị xóa khỏi checkout

Để tránh bỏ sót các phương án trước Companion, đã đọc lịch sử Git tại commit **`b57bccc4f4fbac2ff8789df45278f9fff9dece04`**, trước đợt xóa tài liệu `810bad7`:

- `docs/discovery/05-ai-agent-thesis-opportunities.md`: incident multi-agent với coordinator/domain investigators/verifier; Course Composer, practice, transcript/caption, curriculum gap, Q&A và study suggestions.
- `ideas/DETAI_reliable_assessment_and_incident_mas_thesis.md`: Investigator + optional Challenger, bên cạnh deterministic simulator/executor/verifier; so sánh fixed workflow, single Agent và nhiều Agent.
- `docs/decisions/ADR-013-goal-oriented-learning-and-staged-agent-direction.md`: từng loại incident multi-agent khỏi critical path để ưu tiên learner loop; Agent là hướng có điều kiện.
- `docs/evidence/workstreams/w4/w4-ai-experiment-plan.md`: `BOUNDED_AGENT` là nhánh diagnosis → hint hai bước cố định, không phải autonomous Agent.

Các hồ sơ này **chỉ có giá trị lịch sử**, có thể đọc bằng `git show <commit>:<path>`; không phục hồi file, phase cũ hoặc authority cũ. A1/A2 của thí nghiệm incident cũng không đồng nghĩa A1/A2 planning/coaching của Vision.

Đã đối chiếu thêm bản đề tài sớm hơn tại **`4f8731d8a2097eacee98f3cbd9f0f0d603f356c0:ideas/reliable_assessment_and_incident_mas_thesis.md`**, §6: **Assessment Engineering/Author, Quality Challenger, Incident Investigator, Recovery Coordinator và Independent Verifier**. Bản này từng đề xuất quyền review/recovery rộng hơn; đó là phương án lịch sử để đánh giá lại, không là quyền của Agent hiện tại. Không đồng nhất Quality Challenger chuyên assessment với Challenger điều tra causal evidence của bản sau.

### 2.3 Cập nhật từ source hiện tại

Rà soát source có chọn lọc để không dùng phát biểu tháng trước như hiện trạng:

| Quan sát source trong lượt này | Hệ quả đối với lựa chọn Agent |
|---|---|
| [Career Intelligence controller](../services/learning-service/src/career-intelligence/career-intelligence.controller.ts) và [service](../services/learning-service/src/career-intelligence/career-intelligence.service.ts) đã có capabilities/import/analyze/match, extraction với consent và fallback; [shared contract](../packages/types/src/career-intelligence.ts) tách claim/requirement/goal và mapping uncertainty | Phát biểu “chưa có CV/JD ingestion/mapping” ở S02 là lịch sử. Có đường tái sử dụng source; không cần Career Agent để tạo lại nó. Chưa kiểm runtime/provider trong lượt này |
| [Personal roadmap command](../services/learning-service/src/roadmap/personal-roadmap-command.ts) có owner-scoped receipt, payload hash, transaction, revision/lock; [service](../services/learning-service/src/roadmap/personal-roadmap.service.ts) có integration với career composition | Có nền để áp dụng thay đổi an toàn. Không suy từ CRUD hiện có rằng Agent proposal, exact confirmation và durable undo đã hoàn tất |
| [Practice Coach](../services/learning-service/src/coach/practice-coach.service.ts), `generateBoundedAgent()` vẫn diagnosis rồi hint cố định, có mock branch | Không tính đây là một Agent đã tồn tại, không dùng mock/strategy name làm bằng chứng agentic value |
| Corpus có key content/review questions; số liệu S02/S03 về việc thiếu `content.practice` là checkpoint cũ | Chưa xác nhận được ngân hàng bài/biến thể/rubric đủ cho Practice Designer. Không suy “có câu hỏi” thành “đủ task chuyển giao đã thẩm định” hoặc “không có bài nào trong mọi owner” |

Master §8 còn ghi loại CV/JD/interview-first khỏi active direction, trong khi §0 có authorization bảo trì CV/JD và source đã có workflow. **Giữ khả năng hiện có, không suy authorization bảo trì thành quyền mở Career Agent hoặc toàn bộ career proposal.** Nếu adopt phạm vi career mới, PO phải reconcile authority trong task khác. Tương tự, A2 coaching mở rộng và Practice Designer chưa tự nằm trong scope R8/R9 chỉ vì hữu ích.

Lượt này là **document/source research**, không phải runtime acceptance, kiểm chất lượng corpus toàn bộ hay benchmark AI. Không gọi provider, chạy DB mutation hoặc khảo sát người thật; không kế thừa các số test/corpus cũ thành fresh PASS.

## 3. Tiêu chí quyết định: khi nào thật sự cần Agent?

| Cơ chế | Vai trò phù hợp tại NexEdu | Điều không đủ để gọi là Agent |
|---|---|---|
| **Deterministic feature** | IDs, permissions, coverage, progress, cursor, due queue, confirmation, apply/retry/undo | Có scheduler hoặc tự động chạy |
| **AI Feature** | Giải thích, diễn đạt lại, phân tích một câu trả lời trong context đã chọn | Có LLM hoặc giao diện chat |
| **AI Workflow** | Các bước/nhánh do ứng dụng định trước: extract → review → map; retrieve → explain; chọn bài → hint → recap | Có nhiều model calls, follow-up, tools, memory, validation hay action ghi |
| **AI Agent** | Nhận mục tiêu; model chọn bước/tool từ quan sát; tự đổi hướng, hỏi lại hoặc dừng trong phạm vi đã giao | Chỉ gắn tên persona hoặc chạy generate → verify lặp cố định |
| **Hai Agent** | Hai nhiệm vụ có vòng xử lý/trạng thái riêng và bàn giao đầu ra có ích | Hai prompts, hai model hoặc một generator cộng một reviewer cố định |

Định nghĩa này kế thừa S02/S03 và phù hợp với phân biệt workflow/Agent trong [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents), kiểm lại ngày 19/10/2026. Đó là cách phân loại cơ chế; **lợi ích đo được mới quyết định cơ chế nào đáng giữ**.

Đánh giá mỗi ứng viên bằng sáu câu hỏi:

1. Nó giúp giải quyết trở ngại nào trong hành trình Role/Skill → Item → học/luyện → tiếp tục?
2. Đầu ra có sử dụng được ngoài một đoạn tư vấn chung chung không?
3. Có phải tự chọn bước theo kết quả mới, hay workflow đã hoàn thành công việc?
4. Có trách nhiệm riêng hay đang chia nhỏ cùng một learner state?
5. Lợi ích có bù context loss, độ trễ, chi phí, sai nguồn và recovery không?
6. Khi thiếu nguồn, dữ liệu hoặc quyền, nó có thể dừng/fallback mà không làm sai learning state không?

Không gán điểm số giả định để tạo vẻ định lượng. Các đánh giá dưới đây là lập luận lựa chọn sản phẩm, không phải kết quả thử nghiệm NexEdu.

## 4. Inventory và đánh giá lại mọi nhóm Agent tìm được

Tên khác nhau có thể chỉ cùng một vai; bảng ghi cả ứng viên, mode và các phương án từng được gọi là Agent để tránh đếm trùng. “Không chọn” nghĩa là không thuộc kiến trúc Agent khuyến nghị này, không phải xóa capability hoặc dữ liệu hiện hữu.

| Ứng viên/tên từng dùng — nguồn | Vai trò và giá trị thực tế | Tự chủ có ý nghĩa ở đâu? | Đánh giá mức cần thiết và disposition |
|---|---|---|---|
| **Personal Learning Companion / Learning Companion / adaptive Learning Assistance** — S02–04; M5 C20 | Nối mục tiêu, khó khăn, hoạt động và bước tiếp theo; giảm việc learner tự chuyển qua nhiều công cụ | Chọn hỏi/đọc/giải thích/luyện/replan theo phản hồi và kết quả tool | **Chọn một Agent.** Giá trị ở sự liên tục và action có kiểm soát; không phải mọi chức năng đều chạy Agent |
| **Personal Roadmap Agent / Goal-oriented Agent / Planner / Navigator / A1** — S01–04, S07 | Biến mục tiêu và thời gian thành thay đổi My Roadmap cụ thể | Tìm alternative, làm rõ constraint, sửa đề xuất khi dữ kiện đổi | Cần năng lực, **gộp vào Companion**. Goal rõ/template đủ thì workflow; không có Planner Agent riêng |
| **Coach / Misconception & Teach-back / Transfer-Debugging / A2** — S02–04, S07 | Giúp learner hiểu và tự vận dụng, điều chỉnh hỗ trợ trong buổi học | Chuyển hoạt động/prerequisite/hint từ kết quả learner vừa trả lời | Cần năng lực; **mode của Companion**. Một câu feedback hoặc một bài theo hint ladder chỉ cần workflow |
| **Practice Designer** — S04 | Chuẩn bị gói luyện phù hợp mục tiêu, nền tảng, thời lượng và bài đã gặp | Tự tìm/so sánh/loại ứng viên, chọn biến thể đã duyệt, tìm tiếp/hỏi lại khi chưa phù hợp | Giá trị tiềm năng rõ, **chưa cần Agent riêng**. Workflow chuẩn bị bài trước; chỉ tách theo §10 |
| **Researcher / source/version/bridge researcher** — S02–04, S07 | Giải quyết câu hỏi thiếu nguồn, khác phiên bản hoặc chuyển stack | Tự chọn nguồn/nhánh tra cứu và xử lý mâu thuẫn khi kết quả mới xuất hiện | **Giữ trong Companion** với quyền đọc hẹp. Retrieval thông thường không cần Agent; chưa có workload độc lập đủ để ưu tiên slot thứ hai |
| **Career Advisor / CV Agent / CV–JD Gap / Interview Coach** — S02–05 | Hiểu yêu cầu nghề nghiệp, xác định điều muốn học/ôn | Planning mở có thể động; extraction/mapping và interview có policy thường đủ bằng workflow | **Không tách.** Workflow độc lập, kết quả được learner chọn chuyển sang Companion; không readiness/hiring score |
| **Return & Review / Memory Agent** — S02–04 | Giúp quay lại đúng chỗ, giữ mục tiêu và note được phép | Chỉ phần điều phối buổi ôn thích ứng cần quyết định động | Resume/lịch/lưu-xóa là deterministic, recap là AI feature/workflow; **gộp coaching vào Companion**, không Memory Agent |
| **Contextual Mentor / Learning Help / Q&A Assistant** — S01–03 | Giải thích đúng Item và nguồn ngay khi đọc | Câu hỏi hẹp thường không cần lựa chọn chuỗi hành động | **Giữ AI Feature/Workflow**, dùng trực tiếp hoặc được Companion gọi. Không tính thành Agent thứ hai |
| **Verifier / Critic / Reviewer Agent** — S04 và incident history | Rà soát claim, nguồn, giả định hoặc phản ví dụ | Có thể điều tra phản chứng độc lập trong nghiên cứu khó; review output thông thường là workflow | **Không tách cho learner architecture.** Validators, reference/rubric checks và AI critique có giới hạn; hai AI đồng ý không cấp authority |
| **Historical Practice Coach `BOUNDED_AGENT`** — S06, W4, source | Sinh diagnosis/hint cho một practical task | Source hiện tại không có model-selected action loop | **Phân loại lại là workflow**, không tính là Agent sẵn có hoặc lợi thế đã được chứng minh |
| **Creator Investigation / adaptive source maintenance** — M5 C21 | Điều tra nguồn mâu thuẫn/thiếu/cũ để cải thiện học liệu gián tiếp | Next source/search thay đổi theo kết quả | Có thể là Agent thật, nhưng phục vụ Creator và editorial problem; **không chọn trong giới hạn learner Agent**, không giao publish/review approval |
| **Admin/Ops Triage / Reliability Agent** — M5 C22, incident history | Chẩn đoán enrollment/certificate/payment-delivery incidents bằng evidence | Tự chọn evidence liên owner và đối chiếu causal hypotheses | Có lý do nghiên cứu riêng, **loại khỏi lựa chọn cho hành trình học hiện tại**. Không dùng slot thứ hai cho một sản phẩm vận hành |
| **Incident Coordinator / domain investigators / Challenger** — incident history | Phân nhánh điều tra và tìm bằng chứng phủ định | Các investigator có thể có vòng đọc/đổi giả thuyết độc lập | **Không chọn hệ này.** Không giải trực tiếp hiểu–luyện–tiếp tục; nhiều vai còn vượt trần hai. Challenger không trở thành quality gate bắt buộc của Companion |
| **Assessment Engineering Agent / Author Agent** — đề tài 09/08, §6.1 | Phân tích outcome, lập blueprint, chọn/tạo/sửa assessment items rồi gửi review | Lựa chọn nội dung/điều chỉnh draft theo phản biện có thể động; một draft có input rõ chỉ cần feature/workflow | **Không chọn.** Đây là assessment authoring/governance, không phải Practice Designer; validity/coverage/review cần scope riêng, không tự publish |
| **Quality Challenger Agent / Quality Agent** — đề tài 09/08, §6.2 | Tìm ambiguity, lỗi kiến thức, answer leakage và lệch outcome; đề nghị sửa/escalate | Có thể chủ động tìm phản ví dụ; kiểm checklist cố định vẫn là workflow | **Không chọn Agent riêng.** Giữ review/rubric độc lập khi cần, nhưng không kế thừa quyền AI accept/reject thành official editorial/assessment approval |
| **Incident Investigator Agent** — đề tài 09/08, §6.3; Investigator ở bản sau | Nhận signal, xác định severity/phạm vi ảnh hưởng, lập và cập nhật giả thuyết nguyên nhân; bàn giao sang recovery planning | Tự chọn evidence/read tools và đổi giả thuyết từ observations; nhiệm vụ là chẩn đoán, khác chọn recovery action | **Ngoài learner scope.** Hợp nhất hướng nghiên cứu vào nhóm Ops khi cần, không thêm Investigator cho phiên học hoặc giao quyền recovery |
| **Recovery Coordinator Agent** — đề tài 09/08, §6.4 | So sánh retry/compensate/freeze/regrade/escalate và chuẩn bị recovery plan | Chọn bước điều tra/phương án theo evidence/preconditions | **Ngoài learner scope.** Không giao remediation quyền cao cho Companion; domain commands và quyết định hợp lệ tiếp tục ở owners |
| **Independent Verifier Agent** — đề tài 09/08, §6.5 | Xác minh assessment đạt yêu cầu trước publish; đọc lại evidence/end state sau recovery, tìm side effects và đề nghị mở lại incident | Điều tra phản chứng mở có thể agentic; kiểm expected invariant đơn thuần là deterministic | **Không chọn trong cấu hình learner.** Historical role chồng quality verification với Challenger; không kế thừa hai AI review thành approval. Model verdict không thay oracle, grading hoặc publish decision |
| **Simulator / Recovery Executor** — incident history | Dry-run, thực hiện command đã duyệt, kiểm invariant | Những bước này có thể và nên xác định bằng code | **Không mặc nhiên là Agent.** Giữ domain owner/validators; không chuyển tiền, cấp certificate hoặc replay quyền cao qua learner Agent |
| **Course Composer / Content Authoring Assistant / Curriculum Alignment-Gap Checker** — historical discovery; M5 C01–04/C19 | Hỗ trợ outline, rewrite, source digest hoặc chỉ ra nội dung thiếu | Chỉ điều tra nguồn mở mới có thể cần Agent; tạo draft/diff thường là feature/workflow | **Ngoài learner Agent scope.** Không sinh/publish canonical content để lấp chỗ Agent chưa biết; Creator investigation đã là ứng viên riêng ở trên |
| **Assessment/Quiz Generator; transcript/caption/chapter assistant** — historical discovery; M5 C05 | Chuẩn bị học liệu/khả năng tiếp cận, không điều phối học trực tiếp | ASR, draft và review pipeline không đòi Agent | **Không tách Agent.** Assessment validity, answer keys và transcript provenance cần authority riêng; không giao cho Practice Designer |
| **Q&A reply/Community bot, support summarizer, news/recommendation/change brief** — historical discovery; M5 C15–19; S02 C11 | Tóm tắt, tìm kiếm, hỗ trợ hoặc cập nhật thông tin | Phần lớn tác vụ có input/output và thứ tự rõ | **Feature/workflow hoặc deterministic; không Agent riêng.** Không phục hồi Community/feed/trend làm trục sản phẩm |

**Kết luận từ inventory:** những tên phục vụ learner phần lớn hội tụ vào một nhiệm vụ điều phối chung. Practice Designer có ranh giới artifact tốt hơn việc tách Navigator/Coach/Researcher, nhưng “có thể tách” chưa chứng minh “nên tách ngay”. Creator/Ops là bài toán khác, không phải phần còn thiếu để đủ hai Agent.

## 5. Phân loại đầy đủ 12 capability và tránh chồng chéo

Mã C01–C12 trong bảng này theo **Vision S02**, không theo số C của M5.

| Capability | Cơ chế nhỏ nhất đủ dùng | Phần giao Learning Companion | Quyết định về Agent riêng |
|---|---|---|---|
| **C01 Contextual Roadmap Mentor** | AI Feature với context/nguồn đúng Item; RAG cố định là workflow | Gọi giải thích khi cần trong nhiệm vụ đang học | Không |
| **C02 Misconception & Teach-back** | Workflow phân tích câu trả lời → phản hồi/counterexample theo rubric | Chọn khi nào hỏi phân biệt, đổi cách giải thích hoặc quay về nền tảng | Không; A2 là mode |
| **C03 Transfer/Debugging Coach** | Workflow lấy bài đã duyệt → hint/feedback; không chạy code | Chọn/đổi bài và hỗ trợ theo kết quả; gọi workflow chuẩn bị bài | Chưa; Practice Designer chỉ tách phần chuẩn bị sau gate |
| **C04 Return & Review** | Resume/due queue deterministic; recap AI tùy chọn | Điều phối buổi ôn được learner giao; không tự đổi formal review policy | Không |
| **C05 Goal-to-My-Roadmap Planner** | Workflow proposal → preview/edit/confirm → apply/undo | A1 khi phải khám phá, hỏi và sửa phương án theo observations | Không; thuộc Companion |
| **C06 CV-to-Knowledge Mapping** | Extraction, source spans, user review và mapping workflow | Chỉ dùng mapping learner đã chọn/xác nhận làm ngữ cảnh mục tiêu | Không CV Agent |
| **C07 CV + JD Gap Explorer** | Workflow so sánh yêu cầu/claims/UNKNOWN, không suy mastery | Hỏi điều learner muốn học/ôn rồi lập plan khi được yêu cầu | Không Career Agent |
| **C08 Interview & Knowledge Coach** | Interview text workflow với topic/time policy và rubric | Tùy chọn nhận điểm vướng để mở buổi học/ôn hoặc đề xuất plan | Không Interview Agent; chưa thuộc scope Agent đầu tiên |
| **C09 Cross-roadmap Bridge** | Shared-ID/level mapping deterministic, AI giải thích khác biệt | Dùng kết quả khi tìm phương án học/chuyển stack | Không Bridge Agent |
| **C10 Learning Troubleshooter** | Redact snippet/log → giả thuyết/gợi ý kiểm tra → learner trả kết quả | Chọn đọc nguồn, hỏi kết quả hoặc hoạt động học khác trong phiên | Không Coding Agent; không shell/repo/code execution |
| **C11 Knowledge Change Brief** | Watch/filter deterministic + synthesis workflow có nguồn/date/version | Có thể giải thích tác động tới mục tiêu khi learner yêu cầu | Defer chức năng; không autonomous news/research Agent |
| **C12 Multi-perspective Design Rehearsal** | Workflow với nhiều rubric/góc nhìn và nguồn | Điều phối thảo luận trade-offs khi phạm vi đã đủ tài liệu/bài | Không Agent theo từng góc nhìn; không multi-agent mặc định |

**Tách trách nhiệm theo động từ:** workflow **trích xuất/giải thích/chuẩn bị** một đầu ra; Companion **quyết định dùng công cụ hoặc hoạt động nào tiếp theo**; learner **quyết định lưu/thay đổi kế hoạch**; domain owners **kiểm tra và áp dụng**. Cùng capability được gọi trực tiếp và qua Companion không có nghĩa tồn tại hai hệ thống chức năng.

## 6. So sánh các phương án kiến trúc

| Phương án | Ưu điểm | Chi phí hoặc khoảng thiếu | Kết luận |
|---|---|---|---|
| **0 Agent: AI Features + Workflows** | Đủ Q&A, teach-back hẹp, chọn bài, CV/JD, recap, plan draft; dễ kiểm soát | Workflow cố định có thể buộc learner tự chọn công cụ khi khó khăn/ràng buộc đổi | Baseline bắt buộc và fallback lâu dài. Có thể dừng ở đây nếu Agent không tạo gain; không gọi workflow là Agent |
| **1 Learning Companion + Features/Workflows** | Giữ mục tiêu/ngữ cảnh liền mạch; nối coaching với next action và plan; không handoff learner state giữa Agent | Cần giới hạn context/tools theo nhiệm vụ; một prompt ôm mọi việc sẽ khó đánh giá | **Khuyến nghị chọn.** Modes riêng trong một Agent, chỉ dùng vòng động ở nơi cần |
| **2: Companion + Practice Designer** | Bàn giao gói luyện rõ; chuẩn bị bài có thể độc lập với tương tác đang diễn ra | Cần ngân hàng bài/rubric thật; có thể mất constraint qua brief, bài về muộn hoặc bị bỏ; thêm calls/recovery | **Giữ làm phương án mở rộng có điều kiện**, chưa chọn xây |
| **2: Companion + Researcher** | Tách công việc đọc nhiều nguồn, tra cứu dài | Nhiều câu hỏi chỉ cần retrieval; thêm vòng tìm nguồn chưa giải được thiếu bài luyện; trùng Researcher mode | Không chọn mặc định. Chỉ xem lại lựa chọn slot thứ hai nếu sau này bottleneck thật là nghiên cứu nguồn thay vì chuẩn bị bài |
| **2: Navigator + Coach** | Chuyên hóa planning và tương tác sư phạm | Hai bên đều cần mục tiêu, mức gợi ý, khó khăn, thời gian và bước tiếp theo; handoff thường xuyên, dễ hai chủ sở hữu learner intent | Không chọn; gộp thành modes của Companion |
| **2: Companion + Career/Memory/Verifier/Creator/Ops** | Có thể chuyên một nhóm công việc | Workflow đủ ở nhiều nhóm; Creator/Ops đổi đối tượng phục vụ; Memory/Verifier không có authority độc lập | Không chọn cho mục tiêu này |
| **3+: Navigator + Coach + Researcher hoặc incident ecosystem** | Nhiều context riêng, có thể nghiên cứu song song | Vượt ràng buộc; chia nhỏ công việc nối tiếp; chưa có lợi ích NexEdu được chứng minh | Loại |

Việc chỉ nạp tools/context phù hợp cho từng mode là ranh giới nhiệm vụ, không tạo supervisor hay worker Agent ẩn. Một Agent vẫn dùng được retrieval, rule validators và workflow chuẩn bị bài. **Nếu workflow chạy song song đã giải quyết latency, điều đó không phải lý do tạo Agent thứ hai.**

## 7. Agent được chọn: Learning Companion

### 7.1 Mục tiêu, người dùng và kết quả cuối cùng

**Mục tiêu:** giúp learner tự thực hiện bước học phù hợp với vấn đề và mục tiêu hiện tại, có nguồn và có quyền tự quyết.

**Người dùng chính:** người tự học công nghệ bằng tiếng Việt theo Role/Skill roadmaps, đặc biệt sinh viên/junior và developer bổ sung kỹ năng. Entry từ Item, Continue hoặc My Roadmap; không bắt CV, assessment đầu vào hoặc mua Premium.

**Kết quả mong đợi của một nhiệm vụ:** learner nhận được lời giải thích/hoạt động cụ thể, đã có cơ hội tự thử, biết điều còn chưa rõ và có bước tiếp theo. Nếu nhiệm vụ là đổi kế hoạch, kết quả là một diff hợp lệ và, khi learner duyệt, My Roadmap được cập nhật đúng diff. Đây là đầu ra sản phẩm dự kiến, chưa phải bằng chứng learner hiểu tốt hơn.

### 7.2 Danh sách chức năng cụ thể

1. **Hiểu yêu cầu học:** làm rõ mục tiêu, phần đang vướng, thời gian và phạm vi trợ giúp; chỉ hỏi dữ kiện ảnh hưởng quyết định.
2. **Đọc ngữ cảnh đúng quyền:** exact Item/placement, nội dung/nguồn, My Roadmap và self-report được phép; giữ rõ thông tin chưa biết. Chỉ đọc official evidence khi có mapping/lineage hợp lệ, không đòi dựng mastery engine mới.
3. **Giải thích có căn cứ:** gọi contextual help, đưa ví dụ/counterexample trong phạm vi nguồn; đối chiếu phiên bản khi cần và có quyền tra cứu; thiếu căn cứ thì nói rõ.
4. **Kiểm tra hiểu bằng tương tác:** mời teach-back, hỏi phân biệt, chỉ ra chi tiết trong câu trả lời và nêu giả thuyết hiểu lầm có thể bác bỏ; không buộc mọi learner theo Socratic flow.
5. **Điều phối thực hành nhỏ:** chọn bài/tình huống/biến thể đã được thẩm định, trình gợi ý từng mức, nhận câu trả lời và đổi hoạt động khi cần. Chuẩn bị bài ban đầu là workflow; không tự tạo bài và đáp án rồi tự xác nhận đúng.
6. **Troubleshooting phục vụ học:** phân tích snippet/log đã được learner chọn và giảm dữ liệu nhạy cảm; đề xuất điều learner tự kiểm tra, chờ kết quả, nối về Item cần học. Không sửa repo hoặc thực thi code.
7. **Đề xuất bước tiếp theo/kế hoạch:** dùng mục tiêu, khó khăn quan sát được và coverage để đưa lựa chọn, lý do và plan diff; tự tìm/sửa phương án khi constraint đổi. Prerequisite là lời khuyên học, không khóa thứ tự người dùng được phép chọn.
8. **Khép phiên và tiếp tục:** recap việc đã thử, mức trợ giúp và điểm còn chưa rõ; đưa một next action. Lưu note/mục ôn/preferences chỉ khi learner duyệt; lần sau đọc lại trạng thái hiện tại, không dùng giả thuyết cũ như sự thật.
9. **Dùng công cụ career/bridge khi learner chọn:** nhận mapping CV/JD đã review hoặc kết quả so sánh roadmap; phục vụ mục tiêu học của phiên. Không tự tải CV, phỏng vấn hoặc suy khả năng tuyển dụng.

Chức năng 1–8 xác định vai Companion; mức hỗ trợ từng chủ đề phải theo content readiness. Career/interview, live research và design rehearsal mở rộng có điều kiện, không phải dependency để Agent đầu tiên hữu ích.

### 7.3 AI Actions được phép

Đây là **danh mục hành động sản phẩm đề xuất**, không là thiết kế endpoint, API mới hoặc lời khẳng định các tool đã được triển khai. Action có thể do workflow thực hiện; Agent chỉ khác ở chỗ lựa chọn action tiếp theo dựa trên observations.

| Action | Hiệu lực/đầu ra | Phạm vi tự chủ và điểm xác nhận |
|---|---|---|
| **Đọc context học/Item/My Roadmap** | Context tối thiểu đúng actor, IDs, nguồn và trạng thái hiện tại | Tự chọn đọc trong scope learner đã giao; quyền đọc và quyền gửi provider được kiểm riêng |
| **Tìm Item/nhánh/tài nguyên phù hợp** | Candidates có IDs, lý do, coverage/access và giới hạn | Tự tìm trong nguồn được phép; không unlock Premium hoặc mở rộng sang nguồn ngoài tùy ý |
| **Tra cứu/đối chiếu nguồn** | Căn cứ có locator/version/date hoặc kết luận thiếu | Tự chọn nguồn/bước tìm khi capability đã được authorize; ban đầu ưu tiên nguồn reviewed; live web không mặc nhiên mở |
| **Hỏi làm rõ / teach-back / câu phân biệt** | Câu hỏi và trạng thái chờ phản hồi | Tự chọn trong phiên; không giả câu trả lời learner hoặc tự submit assessment |
| **Gọi giải thích / counterexample** | Nội dung hỗ trợ có nguồn và giới hạn | Tự gọi feature trong task; thiếu nguồn không được bịa citation |
| **Chọn và trình bài / gợi ý / feedback** | Một hoạt động TRAINING và phản hồi formative | Tự chọn/đổi trong phiên; hint/lời giải theo chế độ learner chọn, không đọc/lộ held-out hoặc official answer keys |
| **Đề nghị kiểm tra snippet/log** | Giả thuyết và bước learner tự làm để quan sát | Chỉ tư vấn, chờ learner trả kết quả; không shell/network/repo tool tự do |
| **Chuẩn bị và kiểm plan diff** | Thay đổi cụ thể: Item/placement, thứ tự, nhóm/lựa chọn trong My Roadmap; lý do, alternatives, phần chưa đáp ứng | Tự soạn/sửa bản đề xuất; server kiểm references/ownership/structure; chưa sửa plan đang lưu |
| **Trình diff để learner sửa/chấp nhận/từ chối** | Quyết định trên đúng nội dung thay đổi | Agent không tự xác nhận; “đồng ý” mơ hồ trong chat không thay review đúng diff |
| **Yêu cầu áp dụng diff đã xác nhận** | Owner command cập nhật đúng plan, trả kết quả thật | Chỉ sau xác nhận đúng actor/nội dung/revision; stale phải review lại; apply do deterministic owner thực thi |
| **Đọc lại kết quả / khôi phục sau lỗi ACK** | Biết đã áp dụng hay chưa; không ghi trùng | Receipt/retry do owner policy; Agent không đoán thất bại rồi tạo mutation mới |
| **Đề nghị hoàn tác thay đổi của Agent** | Reverse change được kiểm soát, bảo toàn lịch sử học | Learner yêu cầu/xác nhận; nếu có edit mới phải review diff mới, không ghi đè toàn plan |
| **Chuẩn bị recap/note/mục ôn/mục tiêu đã nêu** | Bản nháp cá nhân ngắn, có thể sửa | Tự soạn trong phiên; inference về điểm yếu không mặc nhiên thành memory bền vững |
| **Lưu/cập nhật/xóa dữ liệu cá nhân được duyệt** | Note/review intent/preferences đúng nội dung learner chọn | Theo xác nhận hoặc yêu cầu rõ của learner qua owner; không xóa official evidence; không tự ghi inferred weakness |
| **Dừng / hủy / từ chối / về workflow** | Kết thúc task hoặc tiếp tục bằng phương án đủ nguồn | Tự dừng khi đủ kết quả, hết budget, không tiến triển, thiếu quyền/nguồn; learner hủy bất kỳ lúc nào |

**Không đưa vào Actions:** tự tick COMPLETED/SKIPPED, ghi official grade/mastery, nộp bài hộ, cấp certificate, mua/hoàn tiền/cấp entitlement, publish/sửa canonical content, thay policy formal review, sửa credentials hoặc chạy command hệ thống. Nếu learner muốn tick tiến độ, dùng thao tác progress hiện hữu của chính learner.

### 7.4 Tự chủ và giới hạn trách nhiệm

- **Tự chủ trong nhiệm vụ, không tự chủ về mục tiêu:** tự chọn bước đọc/hỏi/luyện/tìm, nhưng không tự đặt nghề nghiệp hoặc chương trình học thay learner.
- **Tác động trong phiên:** được chọn hoạt động/cập nhật working state sau khi learner giao buổi học; không xin xác nhận cho từng câu hỏi hay retrieval.
- **Thay đổi bền vững:** plan và memory theo nội dung learner duyệt; không coi consent xử lý câu hỏi là consent lưu hồ sơ hay gửi CV.
- **Không chạy nền mặc định:** scheduler/resume vẫn deterministic. Bounded preparation theo opt-in chỉ là mở rộng tương lai, không phần phải xây đầu tiên.
- **Giới hạn hữu hạn:** thời gian, số bước, chi phí, không-progress và cancel do hệ thống giữ. Context/tools được giới hạn theo nhiệm vụ; không có prompt toàn quyền.
- **Dừng an toàn:** nguồn sai/thiếu, quyền đổi hoặc plan stale thì hỏi/thu hẹp/fallback; không sáng tác bài, Item hoặc mastery để hoàn tất task.

## 8. Ứng viên thứ hai: Practice Designer — chỉ khi đủ điều kiện

### 8.1 Mục tiêu và chức năng nếu được tách

**Mục tiêu:** chuẩn bị một gói luyện phù hợp với khó khăn cụ thể để Companion sử dụng; không trực tiếp điều phối hành trình hoặc chấm learner.

Các chức năng được giữ từ S04:

1. Nhận brief gồm mục tiêu/outcome, kiến thức đầu vào được khai báo, giả thuyết chỗ vướng, thời lượng dự kiến, bài đã thấy và điều cần tránh.
2. Tự tìm và so sánh bài/tình huống đã được thẩm định; loại bài sai prerequisite, không đủ giả định hoặc không phù hợp mục tiêu.
3. Chọn biến thể/điều chỉnh tham số hoặc cách trình bày **trong phạm vi đã được duyệt**; không tự ghép/sáng tác bài mới để lấp thiếu coverage.
4. Đối chiếu đề, điều kiện, hints, rubric và nguồn; quyết định tìm tiếp, chọn bài khác, xin làm rõ hoặc trả chưa đáp ứng.
5. Trả gói luyện có mục tiêu, đề, điều kiện, hints, rubric formative, nguồn, giới hạn và lý do phù hợp. Tách phần learner thấy với phần hỗ trợ hướng dẫn được phép.

**AI Actions riêng:** đọc brief → tìm/đọc candidates → so sánh/loại/chọn biến thể → yêu cầu Companion làm rõ → trả/sửa gói → dừng/hủy. Chuỗi thực tế do Agent chọn theo kết quả; nếu chỉ lọc metadata hoặc điền template cố định thì giữ tên **workflow chuẩn bị bài**, không nâng thành Agent.

**Đầu ra learner nhận gián tiếp:** một bài có thể thử, phù hợp chỗ vướng và có căn cứ, thay vì bài chung chung. Đầu ra chưa chứng minh có learning gain và không trở thành tài nguyên canonical đã publish.

### 8.2 Ranh giới không chồng với Companion

| Quyết định/công việc | Learning Companion | Practice Designer nếu có |
|---|---|---|
| Mục tiêu học và điều gì cần xử lý tiếp | Chịu trách nhiệm điều phối cùng learner | Nhận mục tiêu luyện hẹp; không tự đổi mục tiêu |
| Chọn cần giải thích, luyện, ôn hay đổi plan | Quyết định theo phiên | Không quyết định |
| Chuẩn bị gói luyện cần tìm/đối chiếu nhiều ứng viên | Gọi workflow; khi đã tách thì giao Designer | Chịu trách nhiệm nhiệm vụ chuẩn bị |
| Đưa bài nào cho learner vào lúc nào | Companion đối chiếu lại mục tiêu hiện tại rồi trình | Chỉ khuyến nghị gói phù hợp brief |
| Hỏi learner, đưa hint và phản hồi bài làm | Companion giữ tương tác và mức hỗ trợ | Không có hội thoại learner độc lập; không chấm |
| Plan, recap, note, review intent, memory | Companion đề xuất; learner xác nhận; owner áp dụng | Không quyền ghi hoặc đề xuất trực tiếp vào learner state |
| Canonical content, publication, official evidence | Domain owners quyết định; Companion không sở hữu | Không sở hữu |

Designer chỉ nhận context tối thiểu cần cho brief, không toàn CV/chat/hồ sơ, không toàn quyền đọc Premium, không official answer keys, không thực thi code. Nguồn và rubric do editorial/domain policy quyết định đủ điều kiện; Designer không tự cấp chứng nhận chất lượng cho gói của mình.

**Tại sao chưa chọn ngay:** khó khăn nguồn/bài/rubric không biến mất khi thêm Agent; cùng tools và ngân hàng bài có thể được workflow hoặc Companion dùng trực tiếp. Tách trước khi có nhu cầu độc lập sẽ thêm một vòng brief–kiểm–sửa mà chưa thêm kết quả học có bằng chứng.

## 9. Kiến trúc trách nhiệm và phối hợp cuối cùng được đề xuất

### 9.1 Cấu hình khuyến nghị: một Agent

**Learner ↔ Learning Companion ↔ các Features/Workflows và domain capabilities có kiểm soát.**

Learner có thể gọi thẳng Q&A, CV/JD workflow, review hoặc composer. Companion chỉ điều phối khi có nhiệm vụ cần bước động; không là gateway bắt buộc cho mọi thao tác. Workflow chuẩn bị bài trả gói cho Companion, không phải Agent thứ hai ẩn.

Ở cấp trách nhiệm, Learning giữ learner assistance/personal state; Course giữ canonical content/nguồn/publication; owners khác giữ access/commerce/media/identity. Đây là bảo toàn boundary, không đề xuất schema, endpoint, deployable hay framework. Không suy “một Agent logic” thành chỉ một session/process cho mọi người dùng.

### 9.2 Nếu sau này tách Designer

1. Companion xác định nhu cầu luyện và gửi brief tối thiểu, không giao toàn bộ learner intent.
2. Designer tự tìm/đối chiếu candidates trong phạm vi được phép; trả gói đủ căn cứ hoặc phần thiếu.
3. Companion đối chiếu với mục tiêu/thời gian hiện tại; dùng, yêu cầu sửa có giới hạn hoặc bỏ gói. Designer không tự trình bài/lưu kết quả vào plan.
4. Khi learner đổi mục tiêu hoặc hủy, bỏ nhiệm vụ/kết quả cũ; không có action trễ vào learner state. Khi Designer lỗi/chậm/thiếu nguồn, Companion dùng bài sẵn có hoặc báo giới hạn.

Chỉ chuẩn bị song song khi learner có hoạt động độc lập để tiếp tục. Nếu bài phụ thuộc câu trả lời tiếp theo thì phải chờ; không mặc định hai Agent nhanh hơn. Không có supervisor, Memory, Researcher hoặc Verifier Agent thứ ba.

### 9.3 Ví dụ kiểm tra ranh giới

**Kịch bản thiết kế, không phải test hoặc human evidence:** learner đang nhầm atomicity với isolation, muốn hiểu và thử một tình huống trong 30 phút; tuần sau thời gian học giảm.

| Thời điểm | Cấu hình một Companion làm gì? | Chỉ khác khi đã có Designer |
|---|---|---|
| Hỏi trong Item | Gọi explanation có nguồn; nếu cần, hỏi learner giải thích lại | Không gọi Designer |
| Phản hồi cho thấy có thể nhầm hai khái niệm | Chọn câu hỏi phân biệt/counterexample, chờ trả lời rồi đổi hoạt động | Companion vẫn giữ quyết định |
| Cần bài khác tránh dùng locking chưa học | Workflow lấy bài/biến thể đã duyệt; không có thì báo thiếu và chọn hoạt động khác | Có thể giao Designer tìm/so sánh nhiều candidates theo brief; nhận gói hoặc báo thiếu |
| Làm bài và kết phiên | Companion đưa hint theo nhu cầu, feedback formative, recap và đề nghị một mục ôn | Designer không nhận quyền chấm hoặc lưu memory |
| Learner yêu cầu giảm tải kế hoạch tuần sau | Companion đọc plan, hỏi constraint nếu thiếu, tìm alternatives, kiểm diff và trình duyệt | Không giao planning cho Designer; apply sau learner xác nhận |

Điểm cần Agent là **quyết định đổi hoạt động/phương án từ thông tin vừa xuất hiện**. Việc soạn một lời giải thích, lấy một bài hay lưu đúng note đã duyệt tự nó không cần Agent.

## 10. Xây trước, xây sau và điều kiện cần Agent thứ hai

Đây là thứ tự ưu tiên sản phẩm, **không là implementation plan hoặc authorization phase**.

### 10.1 Companion trước

1. **Nền hữu ích trước vòng Agent:** grounded help tại Item, teach-back/luyện hẹp có nguồn, thao tác manual và workflow plan có review. Không cần CV, memory dài hạn, live web hoặc Designer để bắt đầu.
2. **Agent đầu tiên là Learning Companion:** ưu tiên mode planning A1 trước vì có đầu ra plan diff kiểm tra được và owner commands đã có nền; sau đó mở mode coaching thích ứng A2 trong cùng Agent khi activity/rubric đủ. Chức năng giải thích và teach-back workflow có thể phục vụ learner trước cả A1.
3. **Không xây Designer như hạng mục tiếp theo mặc định:** cải thiện workflow chọn/chuẩn bị bài trước; xem xét tách chỉ khi có bằng chứng bottleneck và lợi ích riêng.

Với mỗi mode, nếu workflow cùng công cụ đã đáp ứng tốt hoặc Agent không tạo gain, giữ workflow cho mode đó. **Phương án mục tiêu vẫn là một Companion; không cam kết dùng Agent ở mọi nhánh hoặc ship một Agent chưa vượt baseline.** R8/R9 và mọi scope mở rộng vẫn theo Master/PO; không tự đổi tên hoặc số phase.

### 10.2 Sáu điều kiện đồng thời để thực sự cần Practice Designer

| Điều kiện | Bằng chứng cần có để quyết định tách | Khi chưa đạt |
|---|---|---|
| **1. Nhu cầu chuẩn bị bài riêng, lặp lại** | Các nhiệm vụ học cho thấy phải tìm/đối chiếu nhiều bài theo ràng buộc; không chỉ truy hồi top-k/đổi tham số. Ghi được chỗ workflow hoặc Companion mất công/không đáp ứng | Giữ workflow; không dùng số lượng tính năng hay mục tiêu khóa luận làm lý do |
| **2. Nội dung đủ điều kiện** | Tập bài/biến thể/rubric được thẩm định và map đúng Item/outcome, prerequisite/giả định/nguồn/quyền; có cách xác định thiếu coverage | Đầu tư nội dung trong scope được duyệt; thêm Agent không thay được ngân hàng bài |
| **3. Nhiệm vụ có thể tách** | Brief gọn đủ điều kiện; gói có thể review riêng; Companion không phải chuyển mọi chi tiết hội thoại hoặc hỏi learner liên tục hộ Designer | Giữ trong một Companion để tránh handoff liên tục |
| **4. Có vòng thích ứng thật** | Trace cho thấy Designer tự chọn tìm tiếp, loại bài, hỏi lại, chọn biến thể hoặc dừng từ observations | Nếu luồng cố định đủ thì tiếp tục gọi là workflow, kể cả chạy background/song song |
| **5. Vượt phương án đơn giản hơn** | So cùng task set với: Companion + workflow chuẩn bị bài; Companion tự điều phối với cùng tools; Companion + Designer. Cùng nguồn, quyền, model access và tổng budget; tính retry/hủy/merge/failure | Không tách nếu chỉ tăng token/calls hoặc cải thiện nhỏ không bù overhead |
| **6. An toàn và quyền sở hữu không suy giảm** | Không ghi learner/canonical/official state; không lộ key/private context; xử lý stale brief/cancel/timeout/fallback; không thêm coordinator thứ ba | Chặn promotion; không “bù” chất lượng bằng nới quyền |

**Ngưỡng quyết định đề xuất để PO phản biện:** trước comparative evaluation, freeze rubric “gói luyện dùng được” gồm đúng mục tiêu, phù hợp kiến thức đầu vào, đủ điều kiện/rubric/nguồn và không lỗi nội dung nghiêm trọng. Chỉ cân nhắc tách nếu tỷ lệ hoàn thành task đạt rubric tăng **ít nhất 10 điểm phần trăm so với baseline tốt nhất**, chi phí mỗi task thành công **không quá 1,5 lần**, không giảm safety và thời gian chờ learner vẫn trong budget được duyệt. Đây là mốc tham khảo kế thừa tinh thần gate X02 của S03, **đề xuất mới cho quyết định Designer, chưa được duyệt hoặc đo**; không lấy gate Q&A làm gate bài luyện.

Nhu cầu/bottleneck có thể được kiểm kỹ thuật bằng bounded development scenarios ghi nhãn rõ, không yêu cầu PO tìm người đóng vai learner. Tuy nhiên, **mức độ nhu cầu sử dụng, usefulness và learning effectiveness thực tế vẫn HUMAN VALIDATION PENDING**. Không dùng technical gain để tự authorize public rollout.

Ngay cả khi sáu điều kiện cho thấy kỹ thuật khả thi, việc mở Agent thứ hai vẫn cần PO phê duyệt scope riêng. Nếu comparative gate không đạt, **kết luận là giữ một Agent**, không tự chọn ứng viên khác để lấp slot. Chỉ mở lại lựa chọn thứ hai khi một vấn đề khác có bằng chứng mới.

## 11. Mức bằng chứng, rủi ro và quyết định đề nghị phê duyệt

### 11.1 Nghiên cứu bên ngoài hỗ trợ điều gì?

Nguồn primary được kiểm lại ngày 19/10/2026; dùng để phản biện kiến trúc, không chọn framework/model:

- [Anthropic — Building effective agents](https://www.anthropic.com/engineering/building-effective-agents): phân biệt code-controlled workflows với model-controlled action selection; khuyến nghị tăng complexity khi có lợi ích. Áp dụng ở đây là chọn cơ chế nhỏ nhất theo nhiệm vụ, không suy một vendor pattern chứng minh NexEdu cần Agent.
- [Anthropic — Multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system): mô tả lợi ích ở nghiên cứu có nhiều nhánh độc lập, đồng thời chỉ ra coordination và token overhead. **Suy luận cho NexEdu:** tutoring phụ thuộc phản hồi nối tiếp chưa có cùng điều kiện; không chuyển tỷ lệ gain/cost của nghiên cứu này thành dự toán NexEdu.
- [Sarsa và cộng sự — Automatic Generation of Programming Exercises and Code Explanations](https://arxiv.org/html/2206.11861v2): ghi nhận bài sinh có thể thiếu/sai điều kiện, sample hoặc test/solution không khớp. Điều này biện minh nhu cầu kiểm bài và rubric, không chứng minh một Practice Designer Agent tốt hơn workflow. Nghiên cứu dùng model/bối cảnh cũ, không là tỷ lệ lỗi của NexEdu hiện tại.
- [Kestin và cộng sự — AI tutoring RCT, Scientific Reports](https://www.nature.com/articles/s41598-025-97652-6): nghiên cứu 194 sinh viên trong học phần vật lý, tutor có scaffold và lời giải chuẩn bị trước. Củng cố ưu tiên thiết kế hoạt động/nguồn đáng tin; **không kiểm định** cặp Companion–Designer hoặc hiệu quả học công nghệ ở NexEdu. Trang direct open có lỗi trong lượt này, nội dung được đối chiếu qua bản primary được search index trả về.

Chưa có nguồn trên chứng minh hai Agent tốt hơn một Agent trên NexEdu. Không dùng số persona, self-critique hoặc “hai Agent cùng đồng ý” làm bằng chứng correctness.

### 11.2 Rủi ro còn lại và cách quyết định

| Rủi ro | Ảnh hưởng | Ranh giới giảm rủi ro |
|---|---|---|
| Companion quá rộng, trả lời tự tin khi thiếu nội dung | Learner học sai hoặc đi sai hướng | Scope theo Item/nguồn/task, tách mode/tool access; abstain/fallback, không ép đủ capability |
| AI hiểu nhầm self-report/CV/feedback thành năng lực | Bỏ nền tảng hoặc gán nhãn điểm yếu sai | UNKNOWN/missingness rõ; observation formative có thể bác bỏ; không mastery write |
| Đề xuất plan làm mất lựa chọn/lịch sử | Mất công học và dữ liệu cá nhân | Review đúng diff, learner quyết định order; owner revision/receipt/recovery, undo không xóa progress |
| Bài luyện trông hợp lý nhưng sai hoặc thiếu rubric | Luyện sai, feedback sai | Bài/biến thể đã thẩm định; Designer không tự sáng tác/certify; thiếu thì báo thiếu |
| Agent chạy dài hoặc hai Agent bàn giao lỗi | Tăng thời gian chờ, chi phí và stale output | Bounded task, cancel/fallback; đo toàn nhiệm vụ và chỉ tách Designer sau comparative gate |
| Proposal bị dùng làm authorization | Mở scope/provider/phase ngoài ý PO | Giữ DRAFT; Master không đổi; phê duyệt lựa chọn không tự phê duyệt triển khai |

### 11.3 Nội dung đề nghị Product Owner phê duyệt hoặc phản biện

1. **Chọn đúng một Agent làm phương án mục tiêu hiện tại:** Learning Companion.
2. **Giao Companion trách nhiệm điều phối học và personal planning:** Navigator/Coach/Researcher là modes; A1/A2 không là hai Agent. Phạm vi và Actions theo §7.
3. **Giữ Feature/Workflow cho tác vụ hẹp:** đủ C01–C12 theo §5; không xây Career, Memory, Verifier, Creator hoặc Ops Agent trong đề xuất này.
4. **Chưa cam kết Agent thứ hai:** Practice Designer là ứng viên có phạm vi §8; chỉ xét sau sáu điều kiện và comparative gate §10. Không đạt thì giữ một Agent.
5. **Thứ tự:** nền grounded/workflows → Learning Companion, ưu tiên planning A1 rồi coaching thích ứng A2 → chỉ xem xét Designer khi cần. Không yêu cầu đi hết chuỗi để sản phẩm có giá trị.

Các mục trên là lựa chọn kiến trúc/chức năng để phản biện, **chưa phải quyết định chính thức**. Sau phê duyệt mới có thể mở task reconcile Master và audit/plan triển khai với authorization riêng. Tài liệu này không thiết kế database/API, chọn framework, viết code, triển khai, sửa Master hoặc thay frozen research protocol.

**Giới hạn xác minh:** đã rà tài liệu hiện có, các hồ sơ lịch sử được nêu và source liên quan có chọn lọc; chưa benchmark Agent, kiểm runtime/provider hoặc đánh giá chất lượng toàn bộ học liệu. **HUMAN VALIDATION PENDING:** usefulness, learning effectiveness, retention và willingness-to-pay. Đây là đề xuất lựa chọn có căn cứ, không là claim các giá trị đó đã được chứng minh.
