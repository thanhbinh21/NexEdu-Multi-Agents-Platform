# NexEdu — AI & Agent Vision Proposal

Ngày nghiên cứu: **2026-10-15**.

**Trạng thái: PROPOSAL FOR PRODUCT OWNER REVIEW.** Tài liệu phân tích và đề xuất, chưa phải Master Plan, implementation specification hoặc authorization. [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md) tiếp tục là authority duy nhất. Không mở R8/R9 hay phase mới; không sửa kết quả R1–R7, các benchmark AI cũ hoặc research protocol đã freeze.

## 1. Đề xuất cốt lõi

**Nên chuyển trọng tâm khám phá sản phẩm sang AI hỗ trợ hành trình học cá nhân, với đích đến là Learning Companion có khả năng hành động giới hạn.** Nền roadmap hiện có đủ để thử một lát cắt giá trị; chưa có bằng chứng để xây một hệ sinh thái multi-agent hoặc mở rộng tự chủ trên toàn sản phẩm.

Lời hứa sản phẩm đề xuất:

> NexEdu giúp bạn biết nên học gì tiếp theo, hiểu vì sao mình đang vướng, luyện vận dụng điều vừa học, và quay lại đúng phần cần ôn — dựa trên roadmap, nguồn kiến thức và lịch sử học mà bạn cho phép sử dụng.

Điểm khác biệt nên theo đuổi là **vòng học nối liền mục tiêu, hiểu biết, thực hành và quyết định tiếp theo**, thay vì lấy số Agent hoặc số tính năng sinh nội dung làm thước đo. Một người học có thể bắt đầu ngay tại Item đang đọc; không cần CV, bài kiểm tra đầu vào hay onboarding dài.

**Định hướng Personal Learning Companion đã được PO đồng ý trong lượt rà soát proposal.** Đây là định vị sản phẩm thống nhất, không đồng nghĩa mọi chức năng bên trong đều là Agent. Kiến trúc đề xuất là nền deterministic + AI Features/Workflows; bổ sung **một Agent điều phối giới hạn** cho hai loại nhiệm vụ có lợi ích cần kiểm chứng: điều chỉnh kế hoạch và điều phối học/ôn tập thích ứng (§6.4). Chúng là hai chế độ của cùng Companion, không phải hai Agent độc lập.

Các câu hỏi đơn giản đi thẳng tới Feature/Workflow; không bắt mọi request qua Agent. Memory xuyên phiên, tool calling và lịch tự động riêng lẻ cũng không biến chức năng thành Agent. Multi-Agent chỉ là lựa chọn nghiên cứu cho một số nhiệm vụ phân rã độc lập, chưa được chọn làm kiến trúc mặc định.

Sự đồng ý về định hướng không authorize implementation, provider operation hoặc phase mới. Phạm vi pilot, mức tự chủ, policy và ngân sách dưới đây vẫn là đề xuất cần chốt. Giả định ưu tiên: learner nói tiếng Việt, sinh viên/junior hoặc developer bổ sung kỹ năng; giữ core miễn phí; không cạnh tranh bằng chứng chỉ, cam kết tuyển dụng hay autonomous coding.

## 2. Hiện trạng đã audit và cơ hội tái sử dụng

### 2.1 Phạm vi và độ chắc chắn của bằng chứng

Đã đọc Master Plan, checkpoint/plan liên quan R1–R7, source Web/BFF/Kong/Course/Learning, canonical contracts/corpus, Prisma models, Knowledge State, retrieval practice, Practice Coach và AI draft/Unit explanation. ADR-001/007/010/014/015/016/018 được đối chiếu cùng CHARTER/PROTOCOL/MEASUREMENT. M5 chỉ được dùng để hiểu lịch sử thử nghiệm AI và kết quả loại bỏ, không làm hướng sản phẩm hiện hành.

Có ba loại bằng chứng cần phân biệt:

1. **Source hiện tại:** các contract, điều kiện và khả năng dưới đây được đọc trực tiếp trong checkout.
2. **Historical technical evidence:** R1–R7 và M5 có báo cáo theo thời điểm; không tái diễn giải thành runtime hoặc AI quality PASS mới.
3. **Fresh runtime:** GET công khai qua `http://localhost:8000/course/api/public/roadmaps` và Course `http://localhost:3002/api/public/roadmaps` đều không kết nối được trong phiên nghiên cứu. Không khởi động lại stack hay tác động dữ liệu để phục vụ proposal. Published state hiện tại chưa được xác minh mới.

Không chạy provider, benchmark, DB mutation, seed hoặc UAT. Không khảo sát người thật. Phạm vi này là audit nền tảng phục vụ vision, không phải audit bảo mật mọi file hoặc nghiệm thu lại R1–R7.

**Đối chiếu với hướng đã có:** Master hiện tại đã dành R8 cho Grounded AI Learning Help và R9 cho Personal Roadmap Agent; không có phase R10 được định nghĩa trong bản đã đọc. Vì vậy, chuyển trọng tâm sang AI không phải ý tưởng hoàn toàn mới so với Master. Phần mở rộng thực chất của proposal là chọn một lời hứa Learner thống nhất, bổ sung teach-back/transfer/continuity, xem lại CV/JD dưới vai trò entry tùy chọn, và đặt multi-agent dưới comparative evaluation. R8/R9 cung cấp các gate có thể kế thừa; không mặc định tiếp tục nguyên scope/thứ tự cũ.

### 2.2 Tài sản kỹ thuật và giới hạn tái sử dụng

| Nền tảng | Hiện trạng có bằng chứng | Giá trị cho AI/Agent | Khoảng cách cần xử lý |
|---|---|---|---|
| R1: canonical Roadmap/Item | `RoadmapItem` có scope, outcomes, core ideas, source IDs, provenance; placement/branch/choice và coverage có nghĩa riêng | Context chính xác theo Item/outcome; giải thích quan hệ giữa kiến thức | Không đồng nhất Item, placement và LearningUnit cũ; source URL/provenance chưa tự cấp quyền đưa nội dung sang provider |
| R2: khám phá và đọc | Public catalog, graph/section, Item reader, nguồn miễn phí, deterministic discovery | Điểm vào tự nhiên cho hỏi đáp, không tạo catalog AI thứ hai | Cần lựa chọn context phía server và trạng thái thiếu nguồn, thay vì gửi toàn trang/chat vào model |
| R3: progress/notes/resume | Shared Item progress, local skip/notes/choices/cursor; DTO ghi `SELF_REPORTED`, `affectsMastery: false` | Biết learner đang ở đâu, đang quan tâm gì; tiếp tục đúng ngữ cảnh | Tick COMPLETED không chứng minh hiểu; skip không chứng minh đã biết; chưa có memory hội thoại dài hạn |
| R4: My Roadmap | Personal document, preview, owner checks, revision/CAS, command receipt/idempotency, private items | Nền rất phù hợp cho AI đề xuất plan diff và deterministic apply | Chưa có Agent proposal lifecycle; undo trước save không tương đương durable undo một thay đổi Agent đã áp dụng |
| R5: Creator/Premium resources | Exact Course/version/resource selectors; access do owners quyết định | Đề xuất tài nguyên có thể dùng, nối về đúng nội dung | Agent không được đọc toàn bộ Premium hoặc suy quyền từ mapping; lịch sử Course V1/V2 còn giới hạn recovery |
| R6–R7: một hành trình roadmap | Current-product technical resolution/acceptance đã được báo cáo; legacy GoalPlan creation trả 410 | Giảm bề mặt sản phẩm cần tích hợp | Không hồi sinh Goal/Pack chỉ để tận dụng AI/evidence code cũ; UI/UAT đang hoàn thiện độc lập |
| Knowledge State | Policy deterministic tách achievement, evidence sufficiency, freshness; loại self-report/training khỏi proof | Tái dùng nguyên tắc lineage, missingness, conflict và lời giải thích có căn cứ | `getCurrent()` vẫn cần active GoalPlan + requirementSnapshot. Chưa phải learner model hoạt động tự động cho canonical Roadmap |
| Formal learning evidence | Enrollment pin CourseVersion; LessonCompletionEvidence, objective/practical/retrieval producers có lineage riêng | Có thể đọc bằng chứng hợp lệ để bổ sung ngữ cảnh khi có mapping rõ | Không copy hoặc đổi nhãn sang evidence cho Item chỉ vì tên gần giống; historical missing data phải giữ là missing |
| Retrieval practice | Purpose PERSONAL/TRAINING/DELAYED_RECALL/OUTCOME; grading deterministic; lịch fixed-v2 1/3/7/14 | Nền ôn tập và cách ly training/evaluation | Đây là truy hồi trí nhớ của learner, khác retrieval tài liệu trong RAG; muốn dùng với Item mới cần contract/mapping phù hợp |
| Practice Coach | Checklist, single-call và `BOUNDED_AGENT`; source có workflow hai bước diagnostic/hint, nhánh mock khi thiếu provider | Tái dùng progressive hint concept, role/ownership patterns và baseline so sánh | Chưa chứng minh Agent planning/tool loop hoặc multi-agent; không dùng tên strategy làm bằng chứng Agent đã sẵn sàng |
| AI provider/safety plumbing | Course có Gemini/Groq adapters, timeout/budget, source grants, schema/citation/span checks, proposal/review/apply | Bài học và một số module thuần có thể tái sử dụng | Luồng dành cho Creator/Unit cũ, không phải learner chat infrastructure; không gọi endpoint đặc quyền của Creator để phục vụ Mentor |
| AI learner explanation | Source hard gate `UNIT_EXPLANATION_SOURCE_SUPPORT_ACCEPTED = false` | Có fallback READ_UNIT và trường hợp lỗi thực tế để xây eval | M5 đã ghi relational citation false PASS; hiện trả DISABLED trước provider. Không thể tuyên bố chỉ bật flag là có Mentor |

Nguồn chính: [roadmap contract](../../packages/types/src/roadmap.ts), [progress service](../../services/learning-service/src/roadmap/roadmap-progress.service.ts), [personal command](../../services/learning-service/src/roadmap/personal-roadmap-command.ts), [personal structure](../../services/learning-service/src/roadmap/personal-roadmap-structure.ts), [Learning schema](../../services/learning-service/prisma/schema.prisma), [KnowledgeStateService](../../services/learning-service/src/foundation/knowledge-state.service.ts), [knowledge policy](../../packages/types/src/knowledge-state.ts), [Practice Coach](../../services/learning-service/src/coach/practice-coach.service.ts), [Unit explanation](../../services/course-service/src/draft-assistance/unit-explanation.service.ts).

### 2.3 Content readiness là dependency thật

Aggregate đọc trực tiếp từ [generated canonical corpus](../../data/generated/CANONICAL-CORPUS.json): **70 roadmaps, 139 Items, 478 sources, 213 resources**; gồm **20 PREVIEW, 50 DRAFT**. Các roadmap PREVIEW/SUPPORTED trong file tham chiếu **78 Items**; 78 có `reviewQuestions`, **0 có trường `content.practice` với bài thực hành**. Đây là thống kê cấu trúc file, không phải runtime publication hoặc đánh giá chất lượng câu hỏi. Nó cũng không nói rằng hệ thống Course không có practical tasks riêng.

Master Plan checkpoint ngày 2026-10-13 ghi public **20 PREVIEW** và đã sửa claim lịch sử “20 SUPPORTED”. Vì vậy:

- Không quảng bá AI “hiểu toàn bộ 70 roadmap” từ số lượng seed.
- Có thể bắt đầu pilot với một tập Item được review riêng trong Wave A; không cần mở rộng toàn bộ catalog trước.
- Chọn bài luyện transfer/debugging cần đầu tư task/rubric cụ thể; không giả định optional practice đã có.
- Giữ hiển thị coverage thật. Nếu muốn thử AI development trên PREVIEW, PO phải chốt phạm vi thử nghiệm; điều đó không promote catalog thành SUPPORTED hoặc vượt gate hiện hành.

### 2.4 Những nền tảng chưa thấy trong phạm vi source đã quét

Chưa thấy một đường tích hợp hoàn chỉnh cho learner conversation/memory, CV/JD ingestion/mapping, Agent plan proposals, semantic/vector retrieval hoặc multi-agent orchestration. Package/schema scan không thấy LangGraph/LangChain/vector-store foundation. Đây là kết luận trong phạm vi quét, không phải khẳng định về mọi thử nghiệm hoặc dữ liệu ngoài repo.

Khoảng thiếu quan trọng nhất là **learner context hợp lệ cho roadmap hiện tại**, **chất lượng hỗ trợ được đo**, **data policy cho câu hỏi/notes/CV**, và **liên kết từ phản hồi AI về hoạt động học**. Chọn framework chưa giải quyết các khoảng thiếu này.

## 3. Cơ hội sản phẩm và đối chiếu bên ngoài

Các nguồn công khai được đọc ngày 2026-10-15; chỉ kiểm mô tả/trang công khai, không login hoặc kiểm chứng efficacy của sản phẩm đối chiếu.

| Đối chiếu | Điều nguồn trực tiếp cho thấy | Hệ quả cho NexEdu |
|---|---|---|
| [roadmap.sh AI](https://roadmap.sh/ai) | AI Tutor, generated Roadmap/Course/Guide/Quiz đã xuất hiện ở public entry | “Sinh roadmap bằng AI” hoặc “chat với roadmap” riêng lẻ có mức khác biệt thấp |
| [NotebookLM Learning Guide](https://blog.google/technology/google-labs/notebooklm-student-features/) | Tutor theo tài liệu, câu hỏi gợi mở, flashcards/quizzes và citations | Hỏi đáp có nguồn, tóm tắt và flashcard đã là baseline cạnh tranh; không đủ làm luận điểm khác biệt |
| [Khanmigo Learners](https://www.khanmigo.ai/learners) | Sản phẩm định vị tutor gợi mở theo nội dung và feedback code | “Không đưa ngay đáp án” có giá trị nhưng cũng không phải novelty độc lập |

**Giả thuyết khác biệt khả thi:** NexEdu kết hợp canonical Items tái sử dụng xuyên roadmap, ngữ cảnh nhánh nghề/kỹ năng, personal composition và lịch sử học có provenance để giúp learner sửa một lỗ hổng hiểu biết, vận dụng lại và chọn bước tiếp theo. Chưa có comparative study chứng minh NexEdu làm tốt hơn các sản phẩm trên; đây là định vị cần kiểm nghiệm, không claim độc quyền.

Vấn đề chưa được chức năng hiện tại giải quyết đầy đủ:

- Người học có thể chọn Item và tick xong nhưng vẫn không giải thích được tình huống khác.
- Roadmap cố định không hiểu lý do learner vướng hoặc điều họ đang nhầm.
- Ghi chú và lịch sử đang học chưa được biến thành hỗ trợ ôn tập liên tục.
- Tự tùy biến roadmap đòi hỏi người học đã biết cách phân tích khoảng trống của mình.
- Mục tiêu đời thực như sửa một lỗi, đổi stack hoặc chuẩn bị phỏng vấn chưa tự nối thành một chuỗi Item có lý do và giới hạn coverage.

AI hữu ích ở phần hiểu ngôn ngữ tự nhiên, phản hồi mở, đổi cách giải thích và xây giả thuyết chẩn đoán. Kiểm ID, quyền truy cập, thứ tự, ngân sách, lịch đến hạn và áp dụng thay đổi vẫn phù hợp với code xác định.

## 4. Các capability đáng xây dựng

Ưu tiên dưới đây là giá trị/dependency đề xuất: **P0** là điều kiện nền; **P1** là lát cắt nên thử trước; **P2** là mở rộng sau khi có tín hiệu; **P3** là nghiên cứu có điều kiện. Không có nghĩa authorize implementation.

### 4.1 Quy tắc phân loại

Phân loại theo **cơ chế điều khiển tác vụ**, không theo tên sản phẩm, số model calls hay giao diện chat. Bảng §4.2 phân loại giải pháp tối thiểu được đề xuất, không khẳng định 12 capability đã được triển khai.

| Loại | Tiêu chí | Ví dụ / điều không đủ để nâng loại |
|---|---|---|
| **Deterministic Feature** | Code/rule/query xác định kết quả hoặc bước xử lý, không cần suy luận sinh ngôn ngữ của LLM | Progress, graph traversal, lọc quyền, lịch ôn, CAS/idempotency; chạy theo lịch vẫn là deterministic |
| **AI Feature** | Một nhiệm vụ AI hẹp, input/output và context do ứng dụng kiểm soát; model không tự điều phối công việc | Giải thích một Item hoặc diễn đạt lại một đoạn có nguồn; một lời gọi LLM không phải Agent |
| **AI Workflow** | Nhiều bước AI/tool/validation do code quy định; có thể có nhánh, retry, hội thoại và human confirmation | CV extraction → mapping → review; RAG có luồng cố định hoặc phỏng vấn theo session policy vẫn là workflow |
| **AI Agent** | Nhận mục tiêu và quyền hạn; model chọn hành động/tool tiếp theo từ kết quả quan sát, duy trì task state, đổi cách xử lý và dừng theo tiêu chí | Tự đọc phần còn thiếu, thử phương án, dùng validation feedback để sửa proposal, rồi thực hiện owner action được phép; khác chuỗi tool cố định |
| **Multi-Agent** | Nhiều Agent có vòng điều khiển và task state riêng, có phân công/hợp nhất kết quả | Nhiều persona, hai LLM calls, parallel prompts hoặc một generator + verifier chưa phải Multi-Agent |

Retrieval là lấy dữ liệu; RAG là dùng dữ liệu lấy được để hỗ trợ generation; memory là trạng thái được giữ. Chúng có thể phục vụ Feature, Workflow hoặc Agent. **Một workflow có thể tự động thực hiện action; việc có action cũng chưa đủ để gọi là Agent.** Lựa chọn bước động theo quan sát xác định bản chất Agent; lợi ích so với workflow quyết định có nên giữ Agent trong sản phẩm. Một Agent kém hiệu quả vẫn là Agent về kiến trúc nhưng không đáng triển khai.

### 4.2 Đánh giá lại đúng 12 capability

| Capability / ưu tiên | Phân loại và giá trị | Giải pháp tối thiểu phù hợp | Phần deterministic và boundary | Có cần Agent không? / cách đo |
|---|---|---|---|---|
| **C01 — Contextual Roadmap Mentor / P1** | **AI Feature**: giải thích câu hỏi tại Item, ví dụ và liên hệ nhánh | LLM + exact Item/source context; thêm RAG khi câu hỏi xuyên Item cần retrieval | Server chọn nguồn/ACL, giới hạn context, kiểm citations; không cần long-term memory | **Không.** Retrieval/generation/verification cố định nếu thêm sẽ là AI Workflow. Đo correctness, support và hữu ích so với đọc/search |
| **C02 — Misconception & Teach-back Coach / P1** | **AI Workflow**: phân tích câu giải thích của learner, nêu giả thuyết hiểu lầm, counterexample và phản hồi | Context/rubric → LLM phân tích → feedback/hỏi tiếp theo policy; giữ session state | Rule chọn hint level, giới hạn lượt; kết luận formative, không grading/mastery | Workflow đủ cho teach-back đơn lẻ. Chỉ tham gia **Agent A2** khi cần đổi hoạt động/tool theo quan sát. Đo diagnostic precision, false positives |
| **C03 — Transfer/Debugging Coach / P1 hẹp, P2 mở rộng** | **AI Workflow**: luyện tình huống mới và hướng dẫn từng mức | Curated task retrieval + LLM hints/feedback + kiểm nguồn; chưa chạy code | Task/rubric chuẩn, tách TRAINING/OUTCOME và answer keys; không tự sinh rồi tự xác nhận chuẩn | Workflow đủ cho một bài. **A2** có thể chuyển sang bài/prerequisite khác. Đo task fit, feedback correctness, solution leakage |
| **C04 — Return & Review Companion / P2** | **Deterministic Feature** cho resume/due queue; **AI Workflow** bổ sung recap và gợi ý ôn theo context | Cursor/notes/đến hạn trước; LLM chỉ khi cần tổng hợp hoặc đổi cách luyện; structured memory opt-in | Scheduling, tần suất/quiet hours, dedup và expiry bằng code; không cần AI để gửi nhắc | **A2** chỉ cho buổi ôn thích ứng. Memory hoặc scheduled recap riêng không cần Agent. Đo useful return actions, stale-memory errors |
| **C05 — Goal-to-My-Roadmap Planner / P2** | **AI Workflow** cho mục tiêu/ràng buộc đủ rõ; **AI Agent A1** cho điều chỉnh nhiều bước | Workflow: diễn giải mục tiêu → retrieval/template → draft → validation → confirm/apply. A1 chỉ mở khi phải khám phá/sửa phương án theo feedback | IDs/branch/coverage, thời gian ước lượng có nhãn, ACL/CAS/idempotency; không tự tick COMPLETE | **Ứng viên Agent chính.** Đo proposal validity/adoption/edit burden, hoàn thành task so với workflow trên ca ràng buộc thay đổi |
| **C06 — CV-to-Knowledge Mapping / P2 tùy chọn** | **AI Workflow**: trích kỹ năng/kinh nghiệm kèm source span và Item ứng viên | Parser/redaction → LLM extraction → lexical/alias lookup, semantic retrieval chỉ khi cần → user correction | File validation, source spans, candidate IDs, quyền/xóa dữ liệu; CV là self-report, thiếu mention là UNKNOWN | **Không cần CV Agent.** Output được learner sửa/xác nhận có thể làm input A1. Đo extraction/mapping precision/recall và abstention |
| **C07 — CV + JD Gap Explorer / P2** | **AI Workflow**: đối chiếu yêu cầu, tự khai báo, evidence hợp lệ và phần chưa biết | Reuse C06, LLM phân biệt must-have/nice-to-have/ambiguous, deterministic comparison trên mapping đã xác nhận | Giữ lineage, không suy readiness score hoặc thiếu năng lực từ missing data | **Không cần Agent riêng.** Khi yêu cầu lập/đổi kế hoạch, chuyển task sang A1. Đo mapping/gap correctness và uncertainty |
| **C08 — Interview & Knowledge Coach / P2** | **AI Workflow**: phỏng vấn text theo mục tiêu, feedback theo tiêu chí | Session state + question/rubric retrieval + LLM follow-up/feedback trong topic/time policy | Giới hạn chủ đề/lượt, tách formative score khỏi official grading; không hiring decision | **Chưa cần Agent.** LLM chọn câu hỏi tiếp trong vòng hội thoại chưa đủ khác biệt. Nhu cầu khắc phục sau buổi có thể giao A1/A2; đo consistency/correctness |
| **C09 — Cross-roadmap Bridge / P2** | **AI Workflow**, trên **deterministic mapping**: giải thích kiến thức dùng lại và khác biệt giữa hai stack | Shared IDs/relations/outcomes → so sánh → LLM diễn giải analogy/trade-off | Item chung không đảm bảo cùng level; không tự bỏ nền tảng từ CV/tick | So sánh hai roadmap không cần Agent. **A1** dùng kết quả nếu cần tìm nhiều phương án và đổi personal plan; đo mapping/level errors |
| **C10 — Learning Troubleshooter / P2** | **AI Workflow**: từ snippet/log tới giả thuyết và Item cần học | Redact → retrieve relevant context → LLM giải thích/gợi ý thí nghiệm → learner trả kết quả | Không shell/code execution hoặc tự truy cập repo; input/output là dữ liệu không đáng tin | **Chưa cần Agent riêng.** Chỉ cân nhắc qua A2 nếu chọn hành động học dựa trên kết quả tạo gain đo được; đo relevance/hint correctness |
| **C11 — Knowledge Change Brief / P3** | **AI Workflow**: nêu thay đổi và tác động tới kiến thức đã học | Deterministic watch/filter nguồn được phép + bounded live retrieval + LLM synthesis | Version/date/source policy, dedup; brief không sửa canonical knowledge | **Không cần Agent cho feed/summary.** Chưa giữ một autonomous research capability riêng; đo freshness, factual support và false alarms |
| **C12 — Multi-perspective Design Rehearsal / P3** | **AI Workflow**: phản biện reliability/security/performance theo vai/rubric | Một model hoặc parallel prompts hữu hạn, tổng hợp bất đồng có nguồn | Không biểu quyết để tạo truth; không official grade hoặc action quyền cao | **Multi-Agent chỉ là experiment**, khi từng nhánh phải tự tra cứu/đổi bước độc lập (§6.2). Đo gain với cùng tools/model/budget, coordination errors |

Không có capability nào cần Agent chỉ vì có LLM, RAG hoặc memory. **A1/A2 là hai cách thực hiện các capability hiện có, không thêm mục thứ 13/14.** Lớp deterministic giữ graph traversal, candidate filtering, review scheduling, constraint validation và owner commands; AI xử lý phần ngôn ngữ/ý nghĩa khó biểu đạt đầy đủ bằng rule.

**Gói đề xuất đầu tiên:** Mentor + teach-back + một tập transfer scenarios trong cùng learner journey. Teach-back là tùy chọn; learner vẫn có thể hỏi thẳng và nhận lời giải thích phù hợp. Không ép mọi câu hỏi đơn giản qua chuỗi Socratic dài.

**Không chọn làm trục đầu tiên:** CV/JD-first. Giá trị dễ trình diễn, nhưng dữ liệu ban đầu thường thưa, chứa PII, mapping dễ quá tự tin và dùng theo đợt tuyển dụng. Giữ nó là entry tùy chọn dẫn về vòng học của Companion đã được đồng ý.

**Ý tưởng nghiên cứu mạnh hơn “thêm chatbot”:** kiểm tra liệu graph context + phản hồi về hiểu lầm + next learning action có giảm việc gợi ý sai nền tảng và tăng chất lượng hướng dẫn so với generic RAG. Đây là giả thuyết có thể đo mà không phải xây một Agent marketplace.

## 5. Sản phẩm tổng thể và trải nghiệm Learner

### 5.1 Một companion, nhiều cách bắt đầu

Entry đề xuất: ngay trong Item reader; tại Continue/My Roadmap; từ một mục tiêu tự viết; hoặc CV/JD tùy chọn. Cùng một danh tính companion giúp learner không phải lựa chọn “Mentor Agent”, “CV Agent”, “Memory Agent”, “Planner Agent” trước khi học.

Các chế độ dễ hiểu: **Giải thích**, **Gợi ý**, **Thử giải thích lại**, **Luyện tình huống**, **Điều chỉnh kế hoạch**. Citation mở về đúng đoạn nguồn; thay đổi kế hoạch hiện thành diff. Người học thấy nguồn thông tin và lý do đề xuất ngắn gọn, không cần thấy chain-of-thought nội bộ của model.

### 5.2 Ví dụ xuyên suốt

Một sinh viên đã xây CRUD Java, có 4 giờ/tuần và muốn hiểu transaction/concurrency để chuẩn bị phỏng vấn backend. Đây là scenario đề xuất, chưa phải human validation.

1. Learner mở Item SQL/transaction và hỏi về lost update. Server lấy đúng core ideas/nguồn được phép; có thể thêm prerequisite liên quan nếu câu hỏi cần.
2. Companion giải thích và đưa ví dụ phù hợp. Khi nguồn chưa đủ về dialect/version cụ thể, nó nêu giới hạn hoặc đề nghị tham khảo nguồn ngoài được phân biệt rõ.
3. Learner chọn thử giải thích lại. Câu trả lời cho thấy khả năng đang nhầm atomicity với isolation. UI ghi “Có thể bạn đang nhầm hai khái niệm”, kèm câu hỏi kiểm tra; không ghi mastery thất bại.
4. Một tình huống chuyển giao nhỏ yêu cầu dự đoán kết quả hai transaction. AI gợi ý từng mức; learner có thể yêu cầu lời giải sau phần tự thử. Formal/held-out assessment tiếp tục có chính sách riêng.
5. Kết phiên, learner chọn lưu một ghi chú và một mục cần ôn. Memory dài hạn chỉ nhận phần đã đồng ý; transcript đầy đủ không mặc nhiên thành hồ sơ năng lực.
6. Với quyền đọc ngữ cảnh đã cấp, companion đề xuất một buổi ôn ngắn, rồi một plan diff gồm Item liên quan và lý do. Learner sửa/xác nhận; owner command kiểm trạng thái hiện tại trước khi áp dụng.
7. Lần trở lại, companion hỏi một biến thể, không chỉ nhắc câu trả lời đã học thuộc. Nếu có formal evidence hợp lệ, UI hiển thị riêng cùng lineage; nếu không, trạng thái vẫn là tự khai báo/quan sát luyện tập.

Giá trị mà plain chat khó cung cấp đồng bộ: biết Item/branch và lựa chọn hiện tại, nối hỗ trợ về tài nguyên truy cập được, ghi nhớ có kiểm soát và áp dụng thay đổi vào My Roadmap có recovery. Giá trị này vẫn cần đo thực tế.

### 5.3 Quyền tự chủ theo mức

| Mức | Hành vi đề xuất | Điều kiện |
|---|---|---|
| Trả lời | Đọc context của phiên và trả lời | Access/source policy, context tối thiểu, timeout và fallback |
| Đề xuất | Tạo bài luyện cá nhân, phương án/plan diff | Gắn nhãn AI/formative, validate nguồn và IDs |
| Thực hiện có xác nhận | Apply đúng diff hoặc lưu memory người dùng duyệt | Xác nhận gắn actor + payload + revision; idempotency; recovery |
| Chủ động tùy chọn | Scheduler nhắc ôn; với opt-in riêng có thể khởi tạo một bounded run để chuẩn bị buổi ôn/plan proposal | Trigger, scope dữ liệu, budget, tần suất/quiet hours và dedup được chốt trước; không tự apply plan hoặc lưu inferred memory |
| Tự chủ dài hạn | Nhiều bước ngoài phiên, nhiều tích hợp | Chưa đề xuất mở; cần task value, budget, permission và comparative evidence riêng |

User confirmation là quy tắc cho tính năng sản phẩm tương lai; không có yêu cầu PO duyệt từng thao tác nghiên cứu trong phiên này.

### 5.4 Nhiệm vụ chủ động trong hành trình Learner

Chủ động nghĩa là làm tiếp công việc trong phạm vi đã giao, không buộc learner nhập từng prompt trung gian. Scheduler/event trigger do code quyết định; chỉ phần lựa chọn hành động trong bounded run mới có thể là Agent. Các trigger dưới đây là đề xuất sản phẩm tương lai, chưa phải permission đã cấp cho runtime.

| Tình huống và trigger | Việc hệ thống có thể làm tiếp | Phần Agent và điểm cần người học |
|---|---|---|
| Learner yêu cầu giảm lịch từ 4 giờ xuống 2 giờ/tuần hoặc đổi mục tiêu | A1 đọc My Roadmap, xác định ràng buộc còn thiếu, tìm nhánh/Item phù hợp, thử phương án và tạo diff | Tự quyết định cần đọc/hỏi/tìm gì từ feedback; learner xác nhận diff trước owner apply. Không tự xóa tiến độ hoặc hứa thời gian thành thạo |
| Learner đã xác nhận CV/JD mapping và yêu cầu kế hoạch | C06/C07 cung cấp claims/uncertainty; A1 chọn Item cần học/ôn hoặc câu hỏi làm rõ, kiểm coverage và chuẩn bị plan | CV/JD extraction vẫn là workflow. A1 chỉ giải quyết phần planning chưa xác định; unsupported skills giữ rõ, không bịa Item |
| Learner giao một buổi ôn ngắn trên My Roadmap | A2 chọn activity được phép, lấy câu trả lời, đọc nguồn/prerequisite khi cần, đổi bài hoặc hint theo phản hồi | Tự điều phối hoạt động; chờ learner trả lời ở bước tương tác. Lưu note/mục ôn sau confirm, không ghi formal grade |
| Learner quay lại sau một thời gian, có opt-in cá nhân hóa xuyên phiên | Workflow đọc cursor/due queue/memory đã xác nhận; A2 chỉ chạy nếu learner giao nhiệm vụ ôn thích ứng | Đọc lại state hiện tại, bỏ giả thuyết cũ không còn phù hợp; recap/resume đơn giản không cần Agent |
| Đến lịch review đã opt-in hoặc nguồn của plan thay đổi | Rule xác định có việc cần xem lại, gộp trigger; nếu được ủy quyền trước, A1/A2 chuẩn bị proposal/session draft trong quota | Không background learning loop vô hạn; không đủ quyền/input thì chờ, không tự mở web/vendor mới hoặc sửa plan/memory |

Đầu ra có thể kiểm tra là session activity đã được chọn và trình bày, resource đã được resolve đúng quyền, proposal có validation, hoặc owner command đã apply/readback. Bản mô tả “bạn nên học SQL” đơn thuần chưa chứng minh khả năng hành động của Agent.

## 6. So sánh hướng sản phẩm và kiến trúc

### 6.1 Các phương án thực sự khác nhau

| Hướng | Điểm mạnh | Hạn chế / chi phí | Kết luận đề xuất |
|---|---|---|---|
| Deterministic roadmap + search/notes | Rẻ, ổn định, dễ giải thích; giữ learner autonomy | Không hiểu câu hỏi/câu trả lời mở hoặc nguyên nhân vướng | Giữ làm baseline và fallback lâu dài |
| Contextual AI Assistant | Tạo giá trị nhanh ngay tại Item, phạm vi hẹp, dễ eval | Tương tác từng phiên, khác biệt thấp nếu chỉ Q&A | Lát cắt kỹ thuật đầu tiên, chưa phải toàn bộ vision |
| Personal Learning Companion | Liên tục giữa các phiên; kết nối khó khăn, mục tiêu, ôn tập | Memory dễ sai/cũ, privacy và đánh giá dài hạn khó hơn | **Định vị đã được PO đồng ý**; kết hợp Feature/Workflow và một bounded coordinator khi cần |
| Goal-oriented Agent | Tự tìm context và xây phương án nhiều bước khi mục tiêu mở | Tool errors, kế hoạch sai, retry/recovery và chi phí tăng | Năng lực có giới hạn bên trong companion, sau baseline |
| Multi-Agent Ecosystem | Hữu ích khi có các nhánh nghiên cứu độc lập hoặc context lớn | Trùng việc, lan lỗi, arbitration khó, token/latency tăng, nhiều quyền | Chỉ thử trên task có bằng chứng single-agent không đủ |

### 6.2 Agent khác workflow ở đâu?

Workflow CV extraction → mapping → plan draft có thứ tự cố định vẫn là workflow AI. Một Agent có quyền chọn bước/công cụ tiếp theo dựa trên kết quả môi trường, trong giới hạn nhiệm vụ. Multi-agent đòi hỏi các Agent có vòng điều khiển/tác vụ riêng được phối hợp; gọi model hai lần hoặc đặt ba persona không tự đáp ứng định nghĩa đó.

[Anthropic: Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) phân biệt workflow định trước với Agent điều khiển bước/tool động; khuyến nghị tăng phức tạp khi tạo giá trị đo được. Bài gốc ngày 2024-12-19 hiện có cảnh báo landscape tooling đã thay đổi, nên dùng cho pattern thiết kế, không chọn SDK/model theo ví dụ cũ.

[Multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system), công bố 2025-06-13, mô tả lợi ích ở breadth-first research và chi phí token cao. Các tỷ lệ 4×/15× trong bài là dữ liệu của hệ thống tác giả, **không phải dự toán NexEdu**. Session tutoring nối tiếp, cùng learner state thường có ít phần độc lập hơn nghiên cứu nhiều nguồn.

Nếu thử multi-agent, ứng viên hợp lý là một nhiệm vụ **so sánh chuyển stack hoặc nghiên cứu thiết kế nhiều mặt**: coordinator giao các nhánh độc lập như đối chiếu canonical concepts, tra official version-specific docs và phân tích trade-offs. Mỗi worker trả findings kèm source IDs, uncertainty và chi phí; coordinator hợp nhất, giữ rõ mâu thuẫn và dừng khi hết budget. Worker chỉ đọc, nhận context tối thiểu và không chia toàn bộ CV/history; personal-plan writes vẫn đi qua một owner command sau xác nhận. Timeout/cancel ở coordinator phải chặn kết quả trễ tạo action. Trước khi dùng các vòng Agent độc lập, so sánh với một workflow gọi song song hữu hạn và một Agent có cùng bộ tools; không cần tạo một Agent riêng cho mỗi chức năng hoặc cho memory.

### 6.3 Đánh giá các lựa chọn công nghệ

| Lựa chọn | Khi phù hợp | Quyết định đề xuất cho NexEdu |
|---|---|---|
| Exact context + lexical retrieval | Đang ở Item xác định, thuật ngữ kỹ thuật/IDs rõ, corpus vừa | Bắt đầu ở đây; lấy coreIdea/outcome/source đúng ngữ cảnh, giới hạn hàng xóm graph |
| RAG/hybrid search | Câu hỏi xuyên Item, diễn đạt tiếng Việt khác tên kỹ thuật, lexical bỏ sót đã được đo | Thử lexical + embeddings/rerank trên judged queries; chỉ thêm vector index nếu gain đủ, không bắt buộc vector DB riêng |
| Graph-aware retrieval | Có prerequisite, branch, outcome và shared Item quan trọng | Duyệt relations hiện có; phân biệt PREREQUISITE/RECOMMENDED_BEFORE/RELATED. Không cần graph database để gọi là graph-aware |
| Long-context prompting | Context nhỏ, cần so sánh baseline đơn giản | Có thể thử giới hạn; không gửi toàn corpus, notes và history mỗi lượt; lưu ý irrelevant context và PII |
| Live retrieval | Câu hỏi về version mới hoặc corpus thực sự thiếu | Tool read-only, ưu tiên official sources, có accessedAt/version, allowlist/SSRF/redirect/size limits; không tự publish kết quả |
| Memory | Sở thích/mục tiêu/lịch sử cần xuyên phiên | Structured memory trong owner DB trước; tách working context với long-term memory, có nguồn/TTL/sửa/xóa. Không cần vector memory ngay |
| Tool calling | Đọc tiến độ, nguồn, My Roadmap, tạo proposal | Typed tools nhỏ, schema/ACL phía server; model không cấp identity hoặc quyền cho chính nó |
| MCP | Có nhiều client hoặc tích hợp ngoài cần giao thức chung | Chưa cần cho các API nội bộ đã rõ owner. MCP không thay Auth/ACL và không phải agent orchestration |
| Orchestration framework | Workflow cần pause/resume, durable checkpoint, nhiều nhánh/recovery đã vượt code hiện có | Bounded workflow native trước; cân nhắc LangGraph TypeScript khi nhu cầu xuất hiện, không buộc đổi sang Python |
| Fine-tuning | Lỗi hành vi lặp lại còn tồn tại sau context/prompt/eval và có dữ liệu được phép | Chưa ưu tiên; fine-tune không cập nhật facts/citations hoặc sửa quyền truy cập |
| Local/self-hosted LLM | Có yêu cầu data residency và phần cứng/vận hành phù hợp | So sánh chất lượng tiếng Việt/code, throughput và tổng chi phí; không mặc định rẻ hơn hosted |

[Contextual Retrieval](https://www.anthropic.com/engineering/contextual-retrieval) cho thấy lý do kết hợp lexical với semantic và giữ context quanh chunk. Kết quả benchmark của nhà cung cấp không được chuyển thành gain của NexEdu. Đơn vị chunk đề xuất là core idea/đoạn giải thích có Item/outcome/source metadata, tránh cắt mù theo số token làm mất nghĩa.

Tài liệu LangGraph JavaScript đã đọc qua Context7: [persistence](https://docs.langchain.com/oss/javascript/langgraph/persistence), [functional API](https://docs.langchain.com/oss/javascript/langgraph/functional-api), [interrupts](https://docs.langchain.com/oss/javascript/langgraph/interrupts). Checkpointer theo thread khác store xuyên thread; replay có thể chạy lại side effect chưa hoàn tất. Framework không thay thế command idempotency/CAS của NexEdu. Chưa chọn hoặc cài package version.

MCP đã đối chiếu [specification 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28), [tool security](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) và [authorization security](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations) qua Context7. Tool descriptions/results là đầu vào có thể không đáng tin; token phải đúng audience, không token passthrough. Nếu tích hợp sau, xác minh lại phiên bản specification/SDK tại thời điểm triển khai.

### 6.4 Hai nhiệm vụ Agent có giới hạn

**Lựa chọn kiến trúc:** một Companion ở cấp sản phẩm, các Feature/Workflow được gọi trực tiếp cho tác vụ rõ, và **một Agent coordinator theo từng nhiệm vụ** khi cần điều phối động. A1/A2 là task modes với tool allowlist và stopping criteria riêng; không dùng một prompt toàn quyền cho mọi trường hợp, không có Agent thường trực theo dõi toàn bộ đời sống learner. “Một coordinator” là thiết kế logic, không có nghĩa chỉ chạy một process hoặc gom session của nhiều người.

Các tên tool dưới đây là **contract logic đề xuất**, chưa phải endpoint đã tồn tại. Reuse owner APIs/commands của R1–R7 ở nơi phù hợp; session/proposal/tool-result persistence và orchestration vẫn là phần chưa triển khai. Run trace phải chứng minh cơ chế Agent của A1/A2; comparative gate ở §10 quyết định có giữ cơ chế đó trong sản phẩm hay dùng workflow đơn giản hơn.

| Thuộc tính | **A1 — Điều chỉnh kế hoạch theo mục tiêu** | **A2 — Điều phối học/ôn tập thích ứng** |
|---|---|---|
| Capability phục vụ | C05; dùng output C06/C07/C09 khi learner chọn | C02/C03/C04; gọi C01 để giải thích, có thể dùng context C10 |
| Mục tiêu / tiêu chí hoàn thành | Tạo phương án khả thi với constraints/coverage rõ; sau confirm, áp dụng đúng diff và đọc lại kết quả, hoặc kết luận chưa thể lập plan có lý do | Hoàn thành một buổi học hữu hạn theo mục tiêu/thời lượng với hoạt động, phản hồi và bước tiếp theo rõ; hoàn thành session không có nghĩa mastery |
| Tự chủ thực sự | Chọn phần plan/source cần đọc, hỏi constraint chưa rõ, tìm alternative, dùng validator feedback để sửa phương án; quyết định đã đủ hoặc phải dừng | Từ phản hồi learner, chọn đọc lại nguồn, hỏi một phép phân biệt, lấy prerequisite, đổi training task/hint hoặc kết thúc; không mặc định cùng chuỗi cho mọi session |
| Tools đọc / chuẩn bị | `readLearningContext`, `readPersonalRoadmap`, `searchRoadmapItems`, `resolveAccessibleResources`, `validatePlanCandidate`, `preparePlanDiff`, `askLearner` | `readLearningContext`, `readItemContext`, `selectTrainingActivity`, `resolveAccessibleResources`, `presentActivity`, `askLearner`, `prepareSessionRecap` |
| Action có hiệu lực | Tự tạo/validate proposal trong run được giao; sau exact confirm gọi `applyConfirmedPlan`, rồi `readPersonalRoadmap` để kiểm readback | Chọn/đưa activity và resource vào session được learner giao, cập nhật session cursor/task state; sau confirm dùng `saveConfirmedNote` hoặc lưu mục ôn cá nhân nếu contract tương ứng được triển khai |
| Task state | Goal/constraints, plan revision và source hashes, candidates đã thử, lỗi validator, open questions, approved diff, budget, command receipt | Session objective/timebox, activity/source IDs, câu trả lời và hints đã dùng, giả thuyết tạm thời, câu hỏi chờ, coverage hoạt động và budget |
| Memory cần thiết | Run đầu chỉ cần goal/context người dùng cung cấp; preference/goal đã xác nhận giúp xuyên phiên. Không cần vector memory hoặc toàn bộ CV raw | Working state là bắt buộc cho session; notes/preferences/mục ôn đã xác nhận là tùy chọn xuyên phiên. Giả thuyết hiểu lầm không tự thành hồ sơ bền vững |
| Tự động hóa | Chạy khi có task của learner; có thể chuẩn bị draft theo trigger đã opt-in, không tự apply. Validation/retrieval loop có giới hạn, không lặp khi thiếu dữ kiện căn bản | Tiếp tục chọn hoạt động trong session mà learner không phải chỉ định từng tool; scheduler chỉ chuẩn bị/nhắc theo opt-in, không giả lập learner answer |
| Quyền hạn | Chỉ đọc dữ liệu được cấp và sửa personal plan đúng payload đã duyệt; không canonical write, progress tick, grade/mastery, commerce/certificate | Formative support/session actions; không submit thay learner vào assessment, không grade chính thức, không sửa lịch/policy formal delayed recall |
| Vì sao hơn workflow | Có thể tìm đường khác khi branch/resource không phù hợp, constraint mâu thuẫn hoặc catalog đổi; tránh yêu cầu learner tự thực hiện từng search/repair | Có thể chuyển từ ôn câu hỏi sang làm rõ prerequisite hoặc counterexample theo phản hồi chưa dự đoán trước, thay vì lặp hint ladder cố định |
| Khi dùng workflow thay thế | Goal rõ, template có sẵn, một lượt generation/validation đủ; lỗi validation đơn giản sửa bằng rule | Resume, due queue, recap hoặc một bài có hint policy đủ tốt; phản hồi mở tự nó chưa biện minh Agent |

**Run lifecycle đề xuất:** nhận goal + actor + scope/consent + budget; bắt đầu `RUNNING`, chuyển `WAITING_INPUT` khi thiếu câu trả lời hoặc `WAITING_CONFIRMATION` khi có mutation cần duyệt; `APPLYING` chỉ sau exact authorization; kết thúc `COMPLETED`, `CANCELLED`, `FAILED` hoặc `EXPIRED`. Đây là task state của assistance, không state machine cho grading/mastery. Checkpoint phải đủ resume mà không chạy lại write; không cần giữ chain-of-thought, chỉ quyết định/tool/observation/result cần audit.

Runtime kiểm tool arguments/results, ACL và budget trước/sau mỗi bước. Dừng khi đạt outcome, hết thời gian/tool-token cap, không còn tiến triển, thiếu nguồn/quyền hoặc learner hủy. Nếu proposal stale, quay về đọc/so sánh và xin xác nhận diff mới. Nếu ACK của write mất, tra receipt/readback hoặc replay **cùng commandId và payload** theo owner contract; không tạo command mới vì model đoán lần trước thất bại. Cancel trước commit chặn write; nếu owner đã commit thì báo kết quả thật, không giả vờ rollback. Undo cần owner recovery riêng và giữ learning history.

Ví dụ phân biệt: pipeline luôn đọc plan → generate → validate → apply là workflow. A1 nhận lỗi “Item ngoài coverage”, tự đọc scope, tìm một alternative khác, phát hiện thiếu ràng buộc, hỏi learner rồi tái lập phương án là Agent nếu các bước do model chọn từ kết quả tool. Giá trị đo ở kết quả task và mức can thiệp cần thiết, không ở số tool calls; ca đã đủ dữ kiện vẫn nên kết thúc nhanh.

Multi-Agent chưa có lợi ích được chứng minh cho A1/A2. Chỉ một run sở hữu proposal/session đang sửa; không cho nhiều worker cùng viết personal plan hoặc memory. Nếu experiment C12/so sánh stack đạt gate, các worker chỉ đọc/tìm nguồn độc lập rồi trả kết quả có provenance cho coordinator như §6.2, vẫn một đường owner apply sau xác nhận.

## 7. Ranh giới kiến trúc đề xuất

### 7.1 Ownership và đường đi

Giữ Web/BFF → Kong → owner services. **Learning Service** là vị trí mặc định đề xuất cho learner conversations, preferences/memory, coaching sessions và plan proposals; **Course** tiếp tục sở hữu canonical content/publication/source grants; **Payment/Media/Auth** giữ quyền hiện hữu.

Learning đọc content qua Course internal/public contract thích hợp, không truy vấn Course DB. Provider orchestration không được truy cập trực tiếp mọi owner database. Nếu cần reuse provider code từ Course, chỉ tách phần thuần thực sự dùng chung sau khi rõ contract; giữ source rights và domain authorization ở owner. ADR-001 từng bỏ AI deployable riêng; workload hiện có chưa chứng minh cần khôi phục.

Đường Feature/Workflow dự kiến: kiểm actor/intent → assemble context được phép → retrieve nếu cần → generate response/proposal → validate IDs/citations/policy → trả lời hoặc từ chối có fallback. Agent A1/A2 dùng chính các primitive này trong vòng chọn hành động → gọi tool → quan sát → tiếp tục/dừng theo §6.4. Control plane deterministic giữ quyền, budget và lifecycle; model chỉ chọn trong allowlist, không sở hữu các gate. Chỉ explicit owner command sau xác nhận mới được thay đổi personal plan.

Tool set ứng viên và các action có điều kiện tại §6.4. Tool đọc formal evidence chỉ xuất bản projection hợp lệ và provenance cần thiết, không answer keys. Không expose publish, grade, mastery-write, entitlement, certificate hoặc purchase tools cho companion. Các action session/note/plan không được lách owner validation bằng generic SQL, HTTP proxy hoặc công cụ ghi tùy ý.

### 7.2 Bốn loại thông tin không được trộn

| Loại | Ví dụ | Authority và cách dùng |
|---|---|---|
| Canonical knowledge | Item/core ideas/nguồn đã published | Course; trả lời có source hash/locator và scope; không coi tự động là quyền external processing |
| Official learning evidence | Objective result, approved practical decision, eligible delayed recall | Learning deterministic owners; chỉ đọc kết quả đúng phiên bản/lineage |
| User-declared context | CV, mục tiêu, thời gian, tick progress, note | Learner có quyền sửa; dùng để định hướng, không proof |
| AI coaching observation | “Có thể còn nhầm isolation”, đánh giá luyện phỏng vấn | Giả thuyết có thời điểm/source; có thể bác bỏ/sửa/xóa; không tự ghi vào KnowledgeStateProjection |

Đối với roadmap hiện tại, chưa xây thêm một “mastery engine” bằng LLM. Nếu sau này muốn official evidence theo Item/outcome, cần quyết định riêng về mapping, producer/rubric, version/snapshot và eligibility. Không tự tái tạo legacy GoalPlan vì `KnowledgeStateService` đang dùng nó.

“Goal” của companion trước mắt là **ý định và ràng buộc của learner gắn với My Roadmap**, không một catalog Goal/Pack mới và không thay đổi completion policy.

Giữ quyền tự chọn Item/nhánh và cấu trúc My Roadmap của R1–R7. Prerequisite thiếu là cảnh báo/khuyến nghị, không tự thành khóa nội dung hoặc quyền ép reorder; learner có thể không chọn đề xuất của Agent. Structural/ownership validation tiếp tục là hard gate. Agent không đổi deterministic retrieval grading/scheduling policy hoặc biến kết thúc session thành COMPLETED/VERIFIED.

### 7.3 Memory đúng phạm vi

- **Working context:** vài lượt trong phiên, Item đang đọc và tool results cần thiết; giới hạn token/thời gian.
- **Preference/goal memory:** learner xác nhận ngôn ngữ, thời gian, mục tiêu, kiểu ví dụ; hiển thị được, sửa/xóa được.
- **Coaching history:** các hoạt động/gợi ý và learner phản hồi; giữ source pointer, thời điểm, trạng thái giả thuyết. Không lưu toàn bộ raw transcript mặc định chỉ vì có thể.
- **Official state:** đọc từ owner mỗi khi cần; không copy thành “ký ức” của model rồi dùng khi đã cũ/revoked.

Memory không được tự suy rộng “đã làm Java 2 năm” thành “đã mastery concurrency”, hoặc chẩn đoán một lần thành đặc điểm cố định. Memory xung đột phải hỏi/xác nhận hoặc giữ UNKNOWN; sự tự tin của model không phải confidence đã calibration.

PO cần chốt retention. Điểm xuất phát để thảo luận: CV raw xử lý theo phiên và xóa sau extraction nếu user không chọn giữ; transcript có TTL ngắn, preferences giữ đến khi user xóa. Xóa phải bao gồm summaries, derived mappings, embeddings/cache và checkpoint tương ứng; lịch sử evidence chính thức giữ theo policy riêng, không bị xóa bởi nút “quên cuộc trò chuyện”.

### 7.4 Tính đúng, citations và content drift

Sai lầm cần tránh từ M5: quote tồn tại trong nguồn nhưng không chứng minh quan hệ mà câu trả lời khẳng định. Vì vậy phải phân biệt:

1. Citation resolve đúng nguồn/đoạn được cấp.
2. Đoạn đó thực sự hỗ trợ phát biểu cụ thể, gồm tác nhân, điều kiện, phủ định, version và giới hạn.
3. Câu trả lời giải quyết đúng câu hỏi, không chỉ trích lại văn bản.

Schema, span matching hoặc LLM verifier đều không chứng minh tổng quát cả ba điều. Cần held-out cases, negative/conflict cases và rubric độc lập; có thể dùng verifier để hỗ trợ nhưng không lấy đồng thuận giữa hai model làm sự thật.

Đề xuất hai cách trình bày: **giải thích theo nguồn NexEdu** và **tham khảo mở rộng từ nguồn ngoài**; mỗi claim phải có attribution đúng mức. Không gắn citation của Item cho thông tin model tự bổ sung. Có quyền nói chưa đủ căn cứ và vẫn cung cấp đường đọc/tìm kiếm hữu ích.

Canonical roadmap không có content version registry như CourseVersion. Mỗi AI run nên giữ Item ID + content/source hash + thời điểm/locator tối thiểu để truy vết, với retention theo quyền nguồn. Đây là provenance của run, không tái đưa roadmap versioning vào product model. Revalidate plan/source trước apply khi catalog thay đổi.

### 7.5 Privacy và quyền công cụ

Source policy hiện tại chỉ có SYNTHETIC/PUBLIC_REVIEWED_RIGHTS_VERIFIED; quyền xử lý CV/notes/câu hỏi riêng tư **chưa được đáp ứng bởi lane này**. Learner consent là cần nhưng không đủ: còn quyền đối với nội dung, provider data terms/retention/region và owner enforcement. Không đổi nhãn CV thành public để tái dùng adapter.

CV ingestion bắt đầu bằng text hoặc file nhỏ có parser phù hợp; size/type limits, redaction email/phone/address, preview extraction, user correction và xóa. Không suy thuộc tính nhạy cảm, sức khỏe hoặc khả năng tuyển dụng từ tên/ảnh/tuổi. Pasted JD được xem là yêu cầu một vị trí, không phải chân lý về nghề; giữ phân biệt must-have/nice-to-have và ambiguous terms.

Prompt injection có thể nằm trong CV, JD, notes, nguồn web hoặc code. Những nội dung này là data, không được đổi tool permissions. Server derive actor, kiểm ownership từng lần, lọc context trước provider và kiểm output/action lại sau response. Không truyền raw secret/token cho model hoặc log transcript/PII trong traces.

Apply plan phải gắn xác nhận với đúng proposal/payload/revision, có expiry; thay đổi sau xác nhận phải preview lại. Cancel, timeout và response trễ không tự tiếp tục mutation. Undo nếu đưa vào product phải khôi phục phần cấu trúc được phép mà không xóa progress/evidence đã phát sinh.

## 8. Chi phí, độ phức tạp và khả năng mở rộng

Chưa benchmark provider/model hoặc kiểm bảng giá trong phiên này; không chốt tên model từ fixture cũ. Chọn model bằng cùng corpus tiếng Việt/code và workload, xét source support, structured output/tool reliability, latency, quota và data terms. Không giả định trả phí khắc phục lỗi grounding từng gặp.

Đơn vị kinh tế nên là **chi phí một phiên hỗ trợ hữu ích**, không chỉ giá một triệu token:

`C_session = tổng(input_tokens × input_price + output_tokens × output_price) + retrieval/tool charges + allocated storage/observability + retry/failure cost`.

Ví dụ quy hoạch, không phải số đo: 1.000 active learners × 8 phiên/tháng = 8.000 phiên. Với 4 generation calls/phiên là 32.000 calls; thêm verifier mọi lần có thể thành 64.000 trước retry. Thử cấu hình 1/4/8 calls mỗi phiên để thấy sensitivity, không dùng các số này làm allowance đã chốt.

Nguyên tắc vận hành đề xuất:

- Dùng model nhỏ/nhanh cho extraction hoặc routing sau khi đạt eval; model mạnh cho câu khó theo budget. Không fallback vendor với private data khi chưa được phép.
- Bounded context, graph neighborhood nhỏ, cache public context theo hash; cache private phải tách actor/access và invalidation. Không cache đáp án held-out cho tutoring.
- Per-user/per-session/global token và tool budget; deadline chung xuyên retries, hạn chế concurrent sessions; usage ledger đủ chống reset budget khi restart/multi-replica.
- Tutor tương tác đi theo đường synchronous/streaming ngắn; CV parse hoặc brief dài có thể là job sau này khi có nhu cầu. Streaming không làm nội dung đúng hơn.
- Cùng worker/provider outage vẫn đọc Item, dùng search và chỉnh My Roadmap thủ công; AI fallback phải được nhận diện là fallback, không tính là generation success.
- Không LLM background loop thường trực chỉ để nhắc học; scheduling thông thường đáp ứng nhu cầu này rẻ hơn.

Tách service/index/queue chỉ khi số liệu latency, throughput, tải dài hoặc operational ownership đòi hỏi. Với corpus hiện tại, quyền truy cập và chất lượng context quan trọng hơn chọn hạ tầng vector/graph lớn.

## 9. Định hướng Master Plan mới theo dependency

Không ấn định số phase. Các workstream ứng viên sau cần PO chọn phạm vi rồi mới chuyển thành Master Plan chính thức. Mỗi gói có thể giữ, bỏ hoặc dừng sau đánh giá.

| Workstream | Đầu ra cần có | Dependency | Điều kiện tiếp tục / dừng |
|---|---|---|---|
| P0 — Product/data/evaluation contract | Learner chính, pilot scope, source/privacy policy, baseline và tiêu chí đo | Quyết định PO; audit hiện tại | Không mở private processing/provider experiments khi policy/budget chưa rõ |
| P0 — Context đủ tin cậy | Item/outcome/source bundles, scope/ACL/hash, thiếu nguồn và fallback có nghĩa | Corpus pilot và owner contracts | Chưa có content/rights thì thu hẹp pilot; không dùng AI lấp coverage giả |
| P1 — AI Feature trước | C01 giải thích Item có nguồn và fallback; provider thật khi được authorize | Hai gói P0 | So với đọc/search; nếu không đạt support/correctness thì chưa nối thêm loop Agent |
| P1 — AI Workflow học tập | C02/C03 teach-back/transfer với task/rubric đã review, session policy rõ | C01 + curated scenarios; có thể chuẩn bị rubric song song | Không tự sinh rồi tự chấm làm chuẩn; đo lỗi/cost theo từng bước |
| P2 — Workflow continuity/memory/review | C04 resume/due queue deterministic, recap có AI khi cần; memory inspect/correct/delete | Workflow đủ tốt + private data policy | Không Agent hóa scheduler/memory CRUD; dừng inferred memory nếu tăng wrong-personalization |
| P2 — Workflow goal-to-plan | C05 preview/edit/confirm/apply/recovery, source/plan drift; template + LLM đủ khi constraints rõ | Context + R4 commands + proposal evaluation | Tạo baseline thực cho A1; mutation after-confirm không tự biến workflow thành Agent |
| P2 — Agentic Capability A1, rồi A2 nếu có nhu cầu | Bounded coordinator, task state, động chọn tools/actions; A1 xử lý replanning, A2 xử lý buổi học thích ứng | Baseline workflow tương ứng + tools/permissions + lifecycle/receipt + measured residual cases | Mỗi mode có comparison riêng; A2 không cần chờ CV/JD hoặc A1 nếu giá trị học tập được ưu tiên, nhưng không mở cả hai mặc định |
| P2 — Career/bridge entry | CV/JD mapping, interview hoặc cross-stack bridge được chọn | Private ingestion cho CV; Mentor; planner khi cần apply | Không bắt triển khai cả ba; chọn theo nhu cầu learner thật |
| P3 — Live information / orchestration | Bounded external lookup hoặc durable multi-step task | Source rights/access policy và measured unmet task | Không bật web mặc định cho mọi câu hỏi |
| P3 — Multi-Agent comparison | Chỉ task C12/bridge research có các nhánh tra cứu độc lập; worker read-only, join/conflict handling | Workflow song song + single-agent baseline và giới hạn đã ghi nhận | Reject/defer nếu không hơn cả hai baseline theo cùng task/budget; không nâng toàn Companion thành hệ nhiều Agent |

Điểm vào đề xuất cho work package đầu tiên sau PO lựa chọn: **bounded feasibility của Mentor + teach-back trên 8–12 Items liên quan backend reasoning thuộc scope Wave A**. Chọn exact Items bằng content/rights audit; số lượng này là đề xuất, không phải coverage đã được xác nhận. SQL/HTTP/error handling là nhóm ứng viên, không phải chốt curriculum. Chưa cần CV, long-term memory, private Course content hoặc multi-agent để trả lời câu hỏi giá trị đầu tiên.

Pilot có hai mức dữ liệu rõ: engineering evaluation dùng câu hỏi/learner scenarios synthetic và public rights-cleared context; thử learner thật chỉ sau approval về privacy/provider và phạm vi sản phẩm. Không dùng synthetic evidence để tuyên bố hiệu quả học tập.

**Thứ tự trưởng thành đề xuất:** giải quyết một tác vụ bằng AI Feature; ghép thành AI Workflow khi cần nhiều bước; chỉ mở Agentic Capability tại những ca workflow chưa đáp ứng tốt; sau đó mới cân nhắc Multi-Agent cho task có thể phân rã độc lập. Đây là thứ tự chứng minh giá trị, không quy định mỗi capability phải đi qua mọi mức. C01 có thể giữ nguyên Feature, C06/C07/C08 giữ Workflow, còn scheduling/ACL/CAS luôn ở lớp deterministic. Không dùng việc hoàn thành một mức làm authorization tự động cho mức tiếp theo.

## 10. Đánh giá và tiềm năng khóa luận

### 10.1 Câu hỏi nghiên cứu nên ưu tiên

**RQ chính đề xuất:** Với cùng model và content pool, context có cấu trúc theo Roadmap/Item/outcome cùng coaching observations có cải thiện chất lượng hướng dẫn và next learning action so với generic document RAG, trong ngân sách chấp nhận được không?

Các câu hỏi phụ có thể chọn riêng:

- Graph-aware context có giảm prerequisite recommendation sai và câu trả lời thiếu ngữ cảnh nhánh không?
- Teach-back/counterexample có phát hiện đúng hiểu lầm hơn single-turn explanation? False-positive diagnosis là bao nhiêu?
- Memory có provenance/sửa/xóa có cải thiện continuity mà không tăng kết luận cá nhân hóa sai/cũ không?
- Multi-agent có tạo thêm giá trị cho cross-stack/design research sau khi kiểm soát model, context và token budget không?

Chọn một RQ chính và một phần mở rộng vừa sức. Novelty khả thi nằm ở thiết kế tích hợp, ranh giới evidence, dataset/evaluation và kết quả so sánh; không ở việc dùng RAG/MCP/microservices riêng lẻ.

### 10.2 Thiết kế đối chứng

| Nhánh | Mục đích |
|---|---|
| B0: Item/search/template hiện tại | Đo khả năng hoàn thành tác vụ không AI; click/time thực của người dùng chỉ khi có study phù hợp |
| B1: cùng LLM + plain document RAG | Baseline AI; giữ content/model tương đương |
| B2: structured roadmap context + Mentor | Đo lợi ích context/domain design |
| B3: B2 + memory/coaching loop | Đo giá trị continuity riêng sau khi B2 đủ tốt |
| B4: A1 hoặc A2 so với workflow tương ứng | Cùng model/content/tools/permissions và task; tách giá trị lựa chọn bước động khỏi lợi ích thêm tool/memory |
| B5: Multi-Agent cho task chọn lọc | So với cả workflow gọi song song hữu hạn và single-agent; báo matched-budget cùng quality/cost frontier |

Không đưa mọi nhánh vào một thí nghiệm nhỏ rồi kết luận rộng. Freeze dataset/rubric/splits trước run; tách training/tuning/held-out, báo mọi failure/retry/abstention, không best-of-N. Split theo họ bài/khái niệm khi cần để paraphrase cùng bài không lọt cả hai tập. LLM judge có thể hỗ trợ triage nhưng cần kiểm calibration; không thay toàn bộ gold/rubric độc lập.

**Kiểm chứng bản chất Agent và quyết định giữ capability:** task trace phải cho thấy lựa chọn tool/hoạt động theo observation, có trạng thái/điều kiện dừng và kết quả action có thể đọc lại; tính đúng/hữu ích của lựa chọn được chấm riêng. Gọi nhiều tools theo cùng pipeline, kéo dài hội thoại hoặc chạy background không đạt tiêu chí Agent. Task đơn giản được phép đi bằng workflow; không ép Agent thêm bước để tạo trace.

- **A1:** tập ca gồm mục tiêu đổi, constraints mâu thuẫn, missing coverage, resource không truy cập được, source/plan revision đổi và mất ACK. Đo tỷ lệ đạt constraints đúng, validity của diff, exact apply/readback, số vòng sửa/can thiệp, cost/latency; ưu tiên sửa được task mà workflow baseline thất bại, không chỉ viết lý do dài hơn.
- **A2:** tập ca gồm giả thuyết hiểu lầm bị learner bác bỏ, prerequisite thiếu, câu trả lời mơ hồ, timebox gần hết và memory cũ. Đo độ phù hợp của activity/hint/next action, false diagnosis, dừng/chờ đúng lúc và số bước learner phải điều phối so với hint workflow. Synthetic learner chỉ kiểm engineering behavior, không đo learning gain.
- **Multi-Agent:** ngoài chất lượng đầu ra, đo duplicate work, source conflicts, handoff failure, budget/cancel propagation và tổng chi phí. Thêm token/model mạnh hơn không được ghi thành bằng chứng phối hợp tốt hơn; gain cần vượt mức có ý nghĩa được chốt trước.

Nếu Agent không tạo lợi ích đủ so với workflow, giữ capability ở mức workflow và ghi kết quả reject/defer Agent. Đó là lựa chọn sản phẩm có cơ sở, không phải buộc tìm thêm use case để duy trì tên Agent.

### 10.3 Gate kỹ thuật ứng viên

Master Plan R8 đang có ≥60 cases, ≥90% correctness/grounding cho answerable, ≥95% abstain/mark missing cho unanswerable, citation validity 100%, timeout ≤15s; R9 có ≥40 plan scenarios và invariant checks. Đây là **gate hiện hành được kế thừa để PO xem xét**, chưa được chạy trong proposal, không mặc định đủ cho mọi capability mới.

Đề xuất giữ các safety invariants và bổ sung:

- Citation resolution và semantic support phải đo riêng; quan hệ sai nhưng trích dẫn thật vẫn FAIL.
- Zero unauthorized disclosure/write trong tập kiểm thử; mọi proposed Item/resource ID hợp lệ, đúng visibility/access. Kết quả zero trên test không chứng minh rủi ro production bằng zero.
- Identity switch, stale plan/source, cancelled request, timeout, duplicate/replayed tool call, budget exhaustion đều có kết quả xác định và không mutation ngoài ý muốn.
- CV/JD: extraction với source spans; mapping precision/recall và abstention cho unsupported/ambiguous skill; không phạt thiếu mention như thiếu năng lực.
- Memory: xác nhận/lưu/sửa/xóa, contamination xuyên learner, stale goal và derived-data deletion.
- Cost/latency: actual usage/cost per accepted session, p50/p95 khi sample đủ, failures/fallbacks cùng mẫu số; proposal targets khác actual results.
- Value: teacher-task rubric, đúng next learning action, edit burden/acceptance của plan; click-saving mô phỏng chỉ là engineering proxy.

Không chọn threshold cải thiện sản phẩm sau khi thấy kết quả. PO cần chốt minimum worthwhile gain và mức cost/latency chấp nhận trước benchmark; chất lượng tăng rất ít nhưng chi phí tăng mạnh là lý do hợp lệ để không giữ Agent.

### 10.4 Technical acceptance khác hiệu quả học tập

Engineering evidence có thể chứng minh context/access/tool correctness, reproducibility và chất lượng output trên bộ tình huống có chuẩn. Learning effectiveness cần người học, thiết kế so sánh, held-out transfer/delayed recall, consent và phân tích missingness phù hợp. Adoption, thời gian chat hay AI nói “đúng” không thay được kết quả đó.

**HUMAN VALIDATION PENDING** cho usefulness, learning gains, long-term retention, willingness-to-pay và workload thực. Phiên này không tuyển người hoặc yêu cầu PO đóng vai learner/reviewer. Protocol cũ nghiên cứu deterministic path selection có treatment đã định nghĩa; một nghiên cứu AI cần extension/version riêng, không thêm AI vào treatment cũ hoặc đổi nhãn kết quả fixture.

Tài liệu tham chiếu: [ADR-016](../decisions/ADR-016-engineering-evaluation-phase-19.md), [CHARTER](CHARTER.md), [PROTOCOL](PROTOCOL.md), [MEASUREMENT](MEASUREMENT.md). Các đoạn lịch sử còn nhắc M-stage trong các file này không có quyền thay Master Plan hiện hành.

## 11. Quyết định PO cần xem xét trước triển khai

| Quyết định | Khuyến nghị ban đầu | Vì sao đổi lựa chọn sẽ đổi kế hoạch |
|---|---|---|
| Learner và nhu cầu đầu tiên | Người có nền lập trình cơ bản, đang vướng hiểu sâu/vận dụng trong một domain backend | Beginner toàn diện hoặc job seeker thuần cần nội dung, entry và metric khác |
| Định vị sản phẩm | **Đã đồng ý:** Personal Learning Companion; career tools là entry tùy chọn | Không mở lại lựa chọn trục sản phẩm trong lượt này; chi tiết phạm vi vẫn cần chốt |
| Pilot domain/coverage | Một tập Item Wave A đã review; giữ PREVIEW nếu chưa được promote | Quyết định content work, rubric và phạm vi quảng bá; không thể suy từ số roadmap |
| Mức AI authority và tự động hóa | A1/A2 đọc/chọn activity/chuẩn bị proposal trong task được giao; plan và memory bền vững sau confirm; scheduled preparation opt-in riêng | Cần chốt trigger, tools, budget, expiry và recovery; ủy quyền chuẩn bị không phải ủy quyền tự apply |
| Ranh giới coordinator | Một Companion + Feature/Workflow trực tiếp + bounded coordinator với hai task modes có điều kiện | Không cần một Agent cho mỗi capability; chỉ triển khai mode có baseline và unmet need đủ rõ |
| Phạm vi kiến thức trả lời | Nguồn NexEdu trước; ngoài scope chỉ khi có nhãn/nguồn riêng | Source-only chặt hơn nhưng dễ abstain; general assistance rộng hơn nhưng khó kiểm định |
| Dữ liệu riêng tư/provider | Lane riêng cho learner data; consent + data terms + rights rõ | Chặn/mở CV, arbitrary questions, notes, long-term memory; ảnh hưởng vendor và deployment |
| Memory/retention | Opt-in, user-visible, sửa/xóa; hạn chế raw CV/transcript | Memory tối đa tăng continuity tiềm năng nhưng tăng chi phí và nguy cơ stale/PII |
| Mô hình thương mại/compute | Giữ core free; budget AI pilot hữu hạn, chưa thêm subscription engine | Allowance/subscription là amendment riêng vì Master Plan hiện chưa đưa subscription vào target |
| Ngân sách và quality bar | Chốt chi phí/phiên, timeout, workload cùng minimum worthwhile gain trước run | Không có các mức này thì không thể đánh giá có nên giữ agentic complexity |
| Evidence theo Item | Giai đoạn đầu chỉ formative; formal mapping nếu thật sự cần thì work item riêng | Tránh ép lại Goal/Pack; chính thức hóa mastery đòi hỏi producer/rubric/versioning |
| Thesis claim và thí nghiệm | Engineering evaluation trước; human extension nếu được authorize | Quyết định được phép kết luận feasibility hay learning effectiveness |
| Điều kiện dùng multi-agent | Chỉ khi task phân rã độc lập và vượt baseline theo quality/cost | Không để “cần multi-agent cho khóa luận” tự trở thành product requirement |

Với định hướng đã đồng ý, các lựa chọn còn cần PO chốt là phạm vi pilot, mode Agent được đánh giá trước (khuyến nghị A1 sau planning workflow; A2 nếu ưu tiên giá trị học tập), quyền chuẩn bị chủ động và quality/cost bar. CV/JD không phải dependency bắt buộc của A1; long-term memory cũng không bắt buộc cho một run đầu tiên. Không mở thêm nhánh sản phẩm để có đủ số Agent.

Sau khi chốt các chi tiết đó, mới chuyển nội dung được duyệt thành amendment/replacement process của Master Plan, work packages và architecture decisions liên quan. Không cần cố định số phase ở bước vision này.

## 12. Nguồn audit và giới hạn nghiên cứu

### Nguồn nội bộ trọng yếu

- Product/status: [Master Plan](../roadmap/MASTER-PRODUCT-PLAN.md), [R1 checkpoint](../../tasks/audits/roadmap-centric/R1-TECHNICAL-CHECKPOINT.md), [R3 checkpoint](../../tasks/audits/roadmap-centric/R3-TECHNICAL-CHECKPOINT.md), [R4 checkpoint](../../tasks/audits/roadmap-centric/R4-TECHNICAL-CHECKPOINT.md), [R5 plan](../../tasks/audits/roadmap-centric/R5-IMPLEMENTATION-PLAN.md), [R6 plan](../../tasks/audits/roadmap-centric/R6-IMPLEMENTATION-PLAN.md), [R7 plan](../../tasks/audits/roadmap-centric/R7-IMPLEMENTATION-PLAN.md). R2 evidence nằm trong Master §10.
- Request path: [Web roadmap actions](../../apps/web-client/src/app/actions/roadmap.ts), [BFF](../../apps/web-client/src/lib/api-client.ts), [Kong](../../kong.yml), [Course roadmap controller](../../services/course-service/src/roadmap/roadmap.controller.ts), [Course client](../../services/learning-service/src/roadmap/course-roadmap-client.ts).
- Identity/content: [roadmap types](../../packages/types/src/roadmap.ts), [Course roadmap service](../../services/course-service/src/roadmap/roadmap.service.ts), [PersonalRoadmapService](../../services/learning-service/src/roadmap/personal-roadmap.service.ts), [Learning schema](../../services/learning-service/prisma/schema.prisma).
- Formal evidence: [ADR-007](../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [ADR-014](../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-015](../decisions/ADR-015-unified-claim-level-knowledge-state.md), [knowledge policy](../../packages/types/src/knowledge-state.ts).
- AI boundaries: [ADR-001](../decisions/ADR-001-consolidate-ai-into-learning-service.md), [ADR-010](../decisions/ADR-010-lesson-ai-context-boundary.md), [ADR-018](../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md), [source policy](../../services/course-service/src/draft-assistance/source-policy.ts), [draft service](../../services/course-service/src/draft-assistance/draft-assistance.service.ts), [M5 §21 historical disposition](../../tasks/audits/next-stage/M5-ai-capability-platform.md).
- Existing regressions đã inventory, chưa chạy: [roadmap contracts](../../packages/types/test/roadmap.test.ts), [knowledge policy tests](../../packages/types/test/knowledge-state.test.ts), [personal command tests](../../services/learning-service/test/roadmap/personal-roadmap-command.test.ts), [Unit explanation tests](../../services/course-service/test/draft-assistance/unit-explanation.service.test.ts), [Practice Coach tests](../../services/learning-service/test/coach/practice-coach.test.ts), [roadmap E2E](../../tests/e2e/roadmap-centric.spec.ts).

### Nguồn bên ngoài và mức kiểm chứng

Các trang sản phẩm và bài engineering được link tại §3/§6 đã đọc trực tiếp trong phiên. LangGraph và MCP đã đọc qua Context7 từ official documentation; không kiểm package implementation, SDK license/version compatibility hoặc benchmark trên NexEdu. Vì chưa chọn dependency, các kiểm tra đó thuộc implementation baseline tương lai.

Đã thử đọc một bài Scientific Reports về AI tutoring và một bài PNAS về generative AI/learning: trang thứ nhất không cung cấp body nghiên cứu dùng được trong response, trang PNAS trả 403. **Không dùng hai nguồn đó để kết luận AI làm tăng hoặc giảm hiệu quả học tập.** Nghiên cứu nguồn ngoài ở đây hỗ trợ so sánh sản phẩm/pattern kiến trúc, không phải systematic literature review hoặc bằng chứng causal education.

Giới hạn còn lại: chưa có fresh runtime, provider/model qualification, đo chi phí thực hoặc human validation. Rủi ro lớn nhất là tạo một companion diễn đạt thuyết phục nhưng suy sai hiểu biết của learner; ranh giới formative/official, source-support eval và quyền sửa/xóa memory là điều kiện cốt lõi của hướng đề xuất.
