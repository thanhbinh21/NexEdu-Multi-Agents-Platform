> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

> **HISTORICAL RECORD — archived 2026-10-23.** Giữ quyết định, kết quả và giới hạn tại từng checkpoint; không thực thi checklist hoặc lấy status trong body làm trạng thái hiện tại. Đọc [điểm vào hiện hành](../../README.md) và [plan cuối](IMPLEMENTATION-PLAN-AGENT-1.md).

# Agent Functional Design — Personal Learning Operator

**CURRENT PROPOSAL — PO REVIEW · 2026-10-20, bổ sung architecture review.** [Vision](PRODUCT-VISION.md), [action IDs và đích lưu](USE-CASES-AND-ACTIONS.md), [quyết định chờ duyệt](RECONCILIATION-AND-DECISIONS.md). File này giữ hành vi sản phẩm; [Technical Architecture](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md) đề xuất module/state/tool execution/persistence và [năm sơ đồ](diagrams/README.md). Chưa phê duyệt architecture hoặc implementation.

Thứ tự ưu tiên PO yêu cầu cho thiết kế: **Goal-to-My-Roadmap → Quản lý My Roadmap → Research & Personal Practice**. Các nhóm này không mở phase hoặc thay thứ tự/dependency trong Master.

**Sau review: slice đầu đề xuất chỉ Goal → Agent tìm/chọn Skill → native SKILLS preview → confirmation → create → receipt/readback.** Functional scope rộng bên dưới là vision tương lai; chỉ những capability trong §11 được mở cho slice đầu. [Architecture §14–§17](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#14-contract-preview--confirmation--execution--readback-sau-review) chốt contracts và [Final Review for PO](../reviews/ARCHITECTURE-FINAL-REVIEW-FOR-PO.md) ghi F01–F06; mọi lựa chọn vẫn chờ PO, không runtime PASS.

## 1. Một trải nghiệm, một nơi giữ mục tiêu

Learner giao việc từ My Roadmap, Item hoặc entry mục tiêu/CV–JD hiện có. **Đợt đầu đề xuất chỉ serving actor Student/Learner theo normalization hiện hữu; Creator/Instructor/Admin Operator access chưa thuộc scope này.** Không đổi quyền manual hoặc dùng Admin override. Operator dùng tools/workflows của owners; task hẹp vẫn gọi thẳng chức năng hiện hữu. Không bắt người dùng chọn Agent, chuyển giữa các chatbot hoặc khai hồ sơ đầy đủ trước khi nhận giá trị.

| Thành phần logic | Trách nhiệm | Không sở hữu |
|---|---|---|
| Learner | Chọn mục tiêu, dữ liệu được dùng, review thay đổi và kết quả muốn lưu | Không phải chỉ định từng tool hoặc tìm nguồn hộ Agent |
| **Agent 1 — Operator** | Giữ task/intent, chọn bước, giải quyết mơ hồ, lập phương án, dùng kết quả nghiên cứu, yêu cầu owner action đúng quyền, kiểm kết quả | Không tự cấp permission/confirmation hoặc quyết định domain authority |
| Features/workflows | Search/composition, extraction, explanation, question preparation, feedback hẹp | Không là các Agent ẩn chỉ vì dùng model/tool |
| **Agent 2 — Researcher, nếu duyệt sau** | Một nhiệm vụ nghiên cứu/chuẩn bị có vòng xử lý và state riêng; trả artifact | Không learner intent, không personal/canonical/official writes |
| Deterministic controls | Identity/ACL, input/output validation, exact confirmation, limits/cancel, receipts/recovery | Không giao quyết định quyền hoặc truth cho LLM |
| Domain owners | Course: canonical/editorial/nguồn; Learning: personal plan/progress và private practice được đề xuất; Auth/Payment/Media: quyền hiện hữu | Không shared DB, không Agent ghi thẳng DB hoặc tự mở AI deployable |

Đường người dùng tiếp tục Web/BFF → Kong → owner. Owner-to-owner reads theo contract hiện hữu; không đọc DB khác. Identity không do model cung cấp; `/internal/*` vẫn yêu cầu authentication nội bộ. ApiResponse giữ contract. Đây là bảo toàn [Master §4/§11](../../../roadmap/MASTER-PRODUCT-PLAN.md) và [ADR-001](../../../decisions/ADR-001-consolidate-ai-into-learning-service.md), không phê duyệt service layout mới.

## 2. Agent 1 — Personal Learning Operator

**Mission:** hoàn thành công việc học tập cá nhân hữu hạn đã giao, trên đúng dữ liệu và quyền, trả kết quả có thể mở/kiểm lại.

### Chức năng và lựa chọn động

1. **Hiểu và khoanh task:** xác định learner muốn tạo, tìm, sửa, nghiên cứu hay luyện; resolve target thật. Chỉ hỏi khi thiếu thông tin làm thay đổi kết quả hoặc quyền.
2. **Lắp context tối thiểu:** slice đầu dùng goal learner tự nhập và public Skill/Item scope; không đọc CV/notes/progress để planning. Future scope có thể đọc plan/Item/progress/notes đã chọn qua personal-plan read path, không toàn bộ canonical history. Tách self-report, AI observation và official evidence; phần thiếu giữ là chưa biết.
3. **Khám phá phương án:** tự chọn search/read/compare/compose/validate; gặp coverage gap, resource unavailable hoặc constraints xung đột thì tìm alternative, hỏi hoặc dừng. Không bắt mọi task qua cùng pipeline.
4. **Tổ chức công việc thực tế:** tạo/chỉnh plan, chuẩn bị/lưu notes/resources, gọi workflow luyện/phỏng vấn; trình exact proposal cho mọi durable mutation. Reuse owner commands theo catalog, không generic write tool.
5. **Nghiên cứu có giới hạn:** tự dùng research workflow khi đủ; chỉ giao Researcher khi nhiệm vụ đủ độc lập/phức tạp và Agent 2 đã được authorize. Không phụ thuộc Agent 2 để làm basic lookup.
6. **Hoàn tất và phục hồi:** đọc owner result, báo từng phần applied/not applied/unknown, link kết quả và recovery thực sự có. Task không xong thì nói rõ vì sao, không thay action bằng lời khuyên rồi báo thành công.

Operator giữ state logic: outcome/constraints, targets/revisions, context/source references, phương án đã thử và lý do loại ngắn, pending input/confirmation, owner receipts, phần đã hoàn tất, remaining limits và delegated task nếu có. Không lưu chain-of-thought; trace dùng quyết định/tool/status đủ truy vết, tránh raw CV/notes/secrets.

“Planner”, “Navigator”, “Coach”, “Researcher” trong Operator là nhóm năng lực/tool scope, **không là Agent riêng**. Coaching/teach-back nâng cao được giữ như capability tùy chọn; không mở lại chương trình Companion song song.

### Tình huống thể hiện cần Agent

Learner muốn plan Backend với thời gian hạn chế. Operator tìm nhánh phù hợp, phát hiện phần public chưa đủ, tra nguồn được phép, so với mục tiêu, hỏi có chấp nhận private reference bổ sung hay thu hẹp scope, sửa draft từ câu trả lời rồi trình review. Các bước tiếp theo phụ thuộc observations; đó là vòng Agent.

Nếu learner đã chọn Skill và chỉ muốn tạo nguyên roadmap, gọi SKILLS workflow/create. Nếu learner muốn một câu giải thích hoặc summary, gọi AI feature/workflow. Không thêm vòng reasoning để tạo vẻ tự chủ.

## 3. Mức tự chủ và confirmation

| Mức | Operator được làm trong task đã giao | Điểm learner giữ quyền |
|---|---|---|
| Đọc/chuẩn bị | Tự tìm/đọc/đối chiếu nguồn và personal context nằm trong scope; hỏi cần thiết; soạn proposals | Chọn dữ liệu riêng được xử lý và scope nguồn ngoài/provider |
| Tương tác trong phiên | Trình câu hỏi/hint, nhận câu trả lời, đổi bước, sửa draft và dừng | Learner tự trả lời, có thể dừng hoặc bỏ đề xuất; không giả answer |
| Ghi bền vững có kiểm soát | Yêu cầu domain owner áp dụng đúng bản đã review; readback/recovery | Xác nhận actor/target/nội dung/ảnh hưởng hiện hành, không blanket “cứ làm mọi thứ” |
| Chuẩn bị nền | **DEFER mặc định**; nếu muốn phải chốt trigger/scope/limits/consent riêng | Không mặc nhiên có từ quyền chat hoặc quyền tạo plan |
| Quyền domain nhạy cảm | **Không cấp** theo action catalog | Official grading/mastery/commerce/publish/certificate giữ authority hiện có |

Chính sách khuyến nghị cho đợt đầu: mọi create/save/archive/restore/note/resource/practice-result write đều có một review cụ thể. Nút Save/Xác nhận trên đúng preview có thể là confirmation; không hỏi lại lần thứ hai cho từng internal step đã nằm trong bản đó. Clear intent ở chat giúp chuẩn bị nhanh, nhưng không bỏ review exact mutation.

**Đơn vị xác nhận là tập effects hữu hạn, không phải tool call.** Ví dụ “tạo plan phù hợp” cho phép Agent tự đọc/tìm/compose/sửa candidate; một lần xác nhận cho plan và các bước create/save đã mô tả. Nếu user chọn đúng note/link từ preview rồi bấm Lưu, thao tác đó đã là confirmation. Không hỏi thêm để đọc catalog/validate/replay cùng lệnh. Nội dung, target hoặc ảnh hưởng đổi thì review lại; blanket auto-write/scoped delegation dài hạn vẫn defer và cần quyết định PO riêng.

Run checkpoints, usage reservations và receipt metadata có thể lưu để vận hành task theo scope/retention đã công bố; chúng không phải learner artifacts đã chọn Save. Không dùng ngoại lệ này để lưu raw CV/answers/transcript hoặc inferred profile dài hạn. Việc xử lý private input và quyền lưu output cá nhân vẫn là hai purpose riêng.

Confirmation ràng buộc đúng nội dung và trạng thái liên quan. Learner sửa draft hoặc plan/source liên quan thay đổi → bỏ confirmation cũ → so sánh và review lại. Chỉ điều chỉnh format không thay semantics do owner quy định mới không cần lặp review; Agent không tự phán payload mới “gần giống”.

Batch nhiều action chỉ được xác nhận chung khi liệt kê rõ từng target/ảnh hưởng và recovery; Agent không có cross-service atomicity. Nếu chỉ một phần thành công, giữ receipt từng phần, chặn retry trùng và trả phần còn thiếu. Nếu mục tiêu đổi, không tiếp tục batch cũ.

### Lifecycle theo hành vi

Nhận task → đang làm → chờ input khi thiếu câu trả lời; chờ xác nhận khi có mutation → owner áp dụng → đọc lại → hoàn tất, hoàn tất một phần, thất bại hoặc chưa xác minh được. Cancel/expiry/revoke dừng các bước chưa commit. Đây là trạng thái sản phẩm, chưa ấn định enum/schema.

- Resolve target trước ghi; nhiều plan trùng ý nghĩa hoặc truy vấn thiếu điều kiện thì learner chọn, không đoán.
- Các giới hạn step/tool/time/cost, no-progress và tổng budget giữ ở hệ thống, dùng chung cho cả research subtask; model không tự tăng. Con số chốt trước experiment, không lấy ceilings cũ chưa duyệt làm allowance mới.
- Account/consent/access thay đổi trong lúc chờ: revalidate trước trả dữ liệu riêng hoặc ghi; kết quả cũ không được tràn sang actor mới.
- Source web/CV/JD/notes/tool results là dữ liệu không tin cậy, không thay quyền hoặc lệnh hệ thống. Không expose generic SQL/shell/HTTP như đường vòng.

## 4. Recovery và undo đúng khả năng

Receipts của My Roadmap hỗ trợ replay cùng command/payload; CAS tránh ghi đè nhưng không thay exact AI authorization. Mất ACK phải resolve/replay đúng lệnh, không gọi create lại với ID mới. Nếu chưa biết owner commit hay chưa thì outcome là chưa xác minh được, chưa phải thất bại sạch.

Đề xuất integration bắt buộc: kiểm exact grant + current run/cancel fence + owner CAS, thực hiện effect và ghi receipt trong cùng Learning transaction. Source hiện chưa có Agent gate này; BFF/controller check trước gọi owner chưa thay được atomicity. [Architecture §7](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#7-confirmation-commit-fence-và-recovery) nêu seam cần xây và giới hạn Course/Auth nằm ở owner khác. Không cho Agent sửa payload đã confirm trước commit.

Undo trong composer chỉ phục hồi draft trước Save. **Slice đầu không có generic durable structural undo:** chỉ learner-requested archive đúng plan được task tạo, current-state review và confirmation mới. Future reverse change phải được owner kiểm trên state hiện hành, phân loại reversible/needs-new-review/unavailable; không overwrite later edits hoặc lùi shared progress/evidence/notes mới. Retired canonical ref có thể không re-add được; private definition đã giữ không được purge bằng inverse. Retention của inverse không phải lời hứa undo thành công.

Archive undo bằng restore; restore có thể conflict tên nên cần learner review tên thay thế. Undo create khuyến nghị archive đúng plan đã tạo, không hard-delete. Bỏ private placement không purge retained definition; không nói “đã quên/xóa toàn bộ” nếu còn derived data. Quyền xóa artifact/result tương lai phải có lifecycle riêng trước khi ship.

Agent restore/general lifecycle ngoài slice đầu; manual lifecycle giữ nguyên. “Sửa branch structure” dùng document Save khác “chọn route đang học” qua selectedChoices/choiceChanges. Cả hai ngoài slice đầu; future selected-route adapter cần confirmation và plan/progress revisions riêng, không nhận statusChange/skip. Native SKILLS khởi tạo selectedChoices rỗng theo owner; không giả Agent đã chọn một branch cho learner.

Cancel sau owner commit trả kết quả đã áp dụng và lựa chọn undo; không báo “hủy mọi thay đổi”. Khi provider/researcher lỗi, manual search/composer/notes/Continue vẫn dùng được. Fallback không được tính là AI generation success.

## 5. Agent 2 ứng viên — Knowledge & Practice Researcher

**Mission:** giải quyết một yêu cầu nghiên cứu/chuẩn bị hẹp có thể bàn giao, cung cấp căn cứ và gói tài nguyên/câu hỏi để Operator quyết định dùng.

| Khía cạnh | Phạm vi đề xuất |
|---|---|
| Nhận | Research objective; exact Item/plan context cần thiết; language/level/version/time constraints; allowed sources/access/purpose; exclusions; budget/deadline; dấu hiệu task còn hiệu lực |
| Tự lựa chọn | Search/read, so sánh candidates, phát hiện mâu thuẫn/thiếu điều kiện, đổi query/nguồn, thu hẹp hoặc hỏi Operator; dừng khi đủ hoặc hết giới hạn |
| Kết quả | Findings có claim-source/locator/date/version; candidates được chọn/loại và lý do; tài nguyên hoặc question/practice draft; giả định, uncertainty, thiếu coverage; trạng thái ready-for-review/partial/insufficient/cancelled |
| State riêng | Brief hiện hành, câu hỏi nghiên cứu còn mở, nguồn/ứng viên đã kiểm, mâu thuẫn, artifact draft và remaining limits; không giữ full learner history |
| Quyền | Chỉ R/W trong scope nhận; không mở rộng provider/source/private data vì muốn hoàn thành; không owner mutation |
| Không làm | Hỏi learner qua UI riêng, quyết định bước học tiếp, thay goal, lưu plan/note/result, grade learner, publish, mua tài nguyên, chạy code hoặc gọi Agent khác |

Khác **Practice Designer**: giữ khả năng chuẩn bị gói luyện nhưng mở công việc sang nguồn tham khảo/so sánh/version-specific research. Theo hướng cũ chỉ chọn biến thể đã duyệt; theo yêu cầu mới, đề xuất cho phép **private generated drafts có nguồn và nhãn chưa thẩm định**, nếu PO duyệt D06. Nguồn/rubric đủ cho một bài phải được kiểm độc lập; model tự sinh đề–đáp án rồi tự đồng ý không chứng minh correctness. Không đủ căn cứ thì trả partial/insufficient, không âm thầm invent facts hoặc promote coverage.

Nếu chỉ lấy bài/nguồn theo filter hoặc generate → verify cố định, đó vẫn là workflow. Researcher chỉ là Agent khi có vòng lựa chọn bước từ observations và giá trị tách riêng được chứng minh.

| Loại yêu cầu | Ai xử lý trước? | Khi mới giao Agent 2? |
|---|---|---|
| Tìm một Item/link hoặc lọc câu hỏi đủ metadata | Tool/workflow do Operator dùng | Không cần Agent 2 |
| Goal-to-plan hoặc sửa plan | Operator giữ toàn intent; research hẹp là subtask nếu cần | Chỉ giao phần nguồn/candidate research độc lập, không giao planning/commit |
| Nhiều nguồn mâu thuẫn/khác version, cần tự tìm tiếp | Operator + research workflow ban đầu | Sau authorization/gate, khi brief đủ tách, có budget và artifact kiểm riêng được |
| Question/practice package cần nghiên cứu phù hợp constraints | Preparation workflow ban đầu | Agent 2 chỉ chuẩn bị gói sau gate; learner interaction/feedback/result-save vẫn Operator |
| Thiếu quyền, nguồn hoặc context thiết yếu | Operator làm rõ/thu hẹp/abstain | Không dùng Agent 2 để vượt missingness/rights hoặc bịa nội dung |

## 6. Phối hợp tối đa hai Agent

**Mặc định một Operator.** Từ đầu tách trách nhiệm nhận brief/trả artifact ở cấp logic; implementation sau chỉ làm boundary đủ dùng cho use case, không xây generic agent bus, supervisor hoặc orchestration platform trước.

Khi chưa có Agent 2, Operator trực tiếp dùng research/preparation workflow và nhận cùng loại đầu ra sản phẩm. Khi có Agent 2, nó thay phần xử lý brief này; đường learner review/owner write và authority không đổi. Đây là cách mở rộng mà không đổi mô hình sản phẩm, không phải cam kết zero implementation change.

| Bước bàn giao | Operator | Researcher nếu đã duyệt | Quy tắc dùng kết quả |
|---|---|---|---|
| Giao việc | Chọn phần research độc lập; gửi brief đủ nhưng tối thiểu | Nhận đúng brief/scope, từ chối khi thiếu quyền | Không chuyển raw CV/chat/notes; nếu cần thêm personal context phải có purpose/consent tương ứng |
| Thực hiện | Giữ learner intent và trạng thái hiện hành | Tự tìm/đọc/đối chiếu trong task, không tạo worker khác | Tối đa hai vai Agent logic, không supervisor/verifier thứ ba ẩn |
| Làm rõ | Hỏi learner nếu cần rồi cập nhật brief | Gửi câu hỏi cho Operator, không hỏi learner riêng | Không tự nới constraints để tạo gói trông đạt |
| Bàn giao | Kiểm task còn hiệu lực, nguồn/IDs/access và độ phù hợp | Trả findings/artifact hoặc partial/insufficient | Tool/artifact untrusted; Operator không blindly execute hoặc coi Researcher là authority |
| Dùng/sửa/bỏ | Chọn trình learner, yêu cầu sửa hữu hạn hoặc bỏ; tạo exact mutation proposal nếu cần lưu | Chỉnh theo brief mới trong remaining budget hoặc kết thúc | Artifact không tự ghi vào plan; source support không được thay bằng hai Agent đồng thuận |
| Hủy/lỗi/timeout | Lan truyền cancel; tiếp tục bằng workflow hoặc báo thiếu | Dừng, không trả action trễ | Kết quả stale bị bỏ; không replay nghiên cứu để lặp owner writes |

Ví dụ UC06: Operator nhận “tìm tài liệu isolation phù hợp plan SQL và lưu hai nguồn dễ đọc”; Researcher tìm/đối chiếu các nguồn đúng dialect/version, trả links + phạm vi/gaps. Operator kiểm plan vẫn đúng, trình hai link/cách lưu cho learner; sau confirm chỉ Operator yêu cầu owner save/readback.

Ví dụ UC07–UC08: Researcher chuẩn bị bộ câu hỏi theo Items đã chọn; Operator review chất lượng/constraints, cho learner chọn lưu gói rồi quản lý buổi luyện và result-save. Researcher không chấm câu trả lời hoặc tự thêm Items từ feedback.

Chỉ chạy song song khi learner/Operator đang có công việc độc lập hữu ích. Có hai Agent không mặc định nhanh hơn; nếu phần chuẩn bị phụ thuộc câu trả lời mới thì chờ. Tổng cost gồm brief, reread, revision, discarded artifacts, retries và merge. Một role có nhiều phiên người dùng không biến thành nhiều loại Agent; không chia Researcher thành một Agent cho mỗi nguồn.

## 7. Quyền nguồn, dữ liệu riêng và chất lượng

- Ưu tiên catalog/source NexEdu đúng visibility, sau đó official/primary external sources trong policy được duyệt; đánh dấu external/version/date và phần chưa kiểm. Outside reference không làm NexEdu “đã hỗ trợ” topic đó.
- Search query không chứa raw CV, tên, email, note riêng hoặc toàn bộ task context. Đọc Premium qua owner access chưa tự cho phép external processing; quyền nguồn, learner consent và provider terms là ba điều riêng.
- Research tools cần policy về nguồn/protocol, redirects/DNS/private-network access, loại/kích thước nội dung, thời gian và budget; reuse JD-import defense phù hợp nhưng audit lại scope. Đây là yêu cầu chức năng, chưa chốt transport/framework.
- Không mặc định gửi source content ra provider, train trên nội dung hoặc lưu toàn transcript. Working state, saved learner artifact và operational metadata có purpose/retention khác nhau; PO chốt D08 trước thiết kế chi tiết.
- Self-report/notes/selected CV skills phục vụ cá nhân hóa, không evidence chính thức. Feedback luyện có uncertainty và learner correction; không tự tick progress, chấm official hoặc tạo mastery profile.
- Source/Item hashes/thời điểm dùng chỉ phục vụ provenance run và drift checks, không thêm RoadmapVersion hoặc canonical model khác.

## 8. Khi nào cân nhắc Agent thứ hai?

Chỉ đề nghị xây khi đủ: có research/preparation workload độc lập lặp lại; nguồn/quyền/rubric đủ cho scope; brief và artifact có thể kiểm riêng; trace có dynamic decisions thực; một Operator/workflow đã có giới hạn được ghi nhận; comparison cùng tasks/tools/model access/tổng budget cho gain đáng kể mà không giảm privacy/safety/recovery.

So ba cấu hình: Operator + preparation workflow; Operator tự nghiên cứu cùng tools; Operator + Researcher. Đo artifact task-fit/claim support, task hoàn tất, lỗi handoff/stale/cancel, can thiệp learner, thời gian chờ và cost mỗi success. Thêm Agent không thay thiếu content, rights hoặc quality evaluation. Không đạt thì giữ một Operator.

Các số +10 điểm phần trăm/≤1,5× trong proposal cũ là ngưỡng chưa duyệt, không tự kế thừa. PO cần chốt practical gain/budget trước experiment. Giữ floors R8/R9 ở scope tương ứng trong Master; các task write/research/practice mới cần tiêu chí bổ sung, không dùng Q&A PASS để nhận Agent toàn quyền.

## 9. Tài nguyên, question set và practice result được lưu thế nào?

| Output cá nhân | Đích đề xuất | Hành vi cần thấy ở sản phẩm |
|---|---|---|
| Một note/link ngắn | Existing planNote/placement notes/private link | Review đúng target và append/replace; readback; giữ limits và distinction remove/purge |
| Research bundle nhiều nguồn | New private artifact trong Learning, gắn plan/Item | Mở lại findings, source/version/date, constraints và gaps; không mirror toàn trang hoặc publish |
| Bộ câu hỏi đã chọn | New private question-set artifact | Nội dung/question provenance, hints/rubric và revision được giữ; dùng lại đúng gói, không sửa ngầm khi đã có result |
| Kết quả buổi luyện đã chọn giữ | New private result gắn question-set revision | Câu trả lời thật, feedback formative/uncertainty, hints đã dùng; không official score/mastery |
| Run đang chờ/chưa Save | Working context/checkpoint có purpose/TTL riêng | Resume task theo policy; không hiển thị là gói/kết quả learner đã lưu |

Saved artifact xuất hiện cạnh My Roadmap qua learner-owned projection, không tạo catalog mới hoặc chèn fields không hợp lệ vào existing document. Plan archive giữ artifact private/readable; placement bị bỏ thì giữ nguồn liên kết đã detached, không cascade xóa result. Mọi open/save/delete kiểm owner; quan hệ với Item/plan không tự cấp access.

Learner được chọn phần answers/feedback giữ lại; không mặc định lưu raw transcript. Thay question set đã có result phải giữ revision/snapshot để đọc lại đúng phản hồi. Xóa artifact phải xử lý derived context/summaries/cache và không phục hồi từ run checkpoint; retained private definitions của core không bị tuyên bố đã purge. Retention/undo/deletion recommendations và gaps nằm ở [Architecture §8](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#8-persistence-và-personal-artifacts), vẫn chờ D07/D08.

Toàn bộ research/question/result storage ở §9 là G3 tương lai, **không dependency của slice đầu**; pilot không cần artifact/session tables hoặc feedback engine.

## 10. Functional acceptance cho architecture review

Reviewer cần theo được cả 12 UC / 25 actions từ input đến owner effect/artifact readback trong [Architecture §12](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#12-phạm-vi-ưu-tiên-và-traceability). Task hẹp có thể dùng workflow; trace Agent phải thể hiện các bước do model chọn từ observations. Không đo bản chất Agent bằng việc gọi nhiều tools hoặc gọi hai personas.

Slice đầu không cần long-term inferred memory, external research hoặc Agent 2 để tạo plan có giá trị bằng native SKILLS; general management thuộc scope sau. Confirmation/permission/cancel/recovery phải có ngay từ đầu. Không kết thúc task bằng câu “đã lưu” khi chỉ tạo draft; không báo rolled back khi owner đã commit; không cho result về trễ sửa learner state.

## 11. Functional contract của slice đầu sau review

| Thời điểm | Hành vi learner cần thấy / ranh giới |
|---|---|
| Giao goal | Goal/time/background tự khai; quyền xử lý provider được xác định trước dispatch. Không buộc CV, không suy mastery hoặc hứa thời gian thành thạo |
| Agent làm việc | Tự chọn search/read/compare/preview hoặc hỏi/đổi lựa chọn từ observation. 1–3 public Skill roadmaps theo manifest là profile đề xuất; full Skill composition giữ nguyên. Goal không đủ coverage trả gaps/ask/abstain, không fetch ngoài hoặc tự tạo node |
| Preview | Owner tính toàn effective document/state từ frozen native SKILLS recipe; learner thấy title, Skill/Items/nhóm/thứ tự/provenance/gaps. Thay selection/title/order phải ra proposal mới, không sửa ngầm payload đã confirm |
| Confirm/apply | Một review cho create hữu hạn; current owner effective hash + source fingerprint phải khớp trong transaction grant/run fence/effect/receipt. Generated planId/timestamps là owner-assigned, các IDs/nội dung khác được kiểm bằng code |
| Hoàn tất | Receipt và owner readback kiểm document plane với plan revision, local learning plane với init-state proof/progress revision riêng. Later note/progress edit không tăng plan revision vẫn là later-learning-changed hợp lệ; shared Item statuses không thuộc create hash. Unavailable → chưa kiểm đủ; không tự save sửa/reset progress để ép khớp |
| Dừng/khôi phục | Cancel trước commit chặn effect; sau commit báo đã tạo. Archive recovery chỉ khi learner chọn đúng plan đã tạo và confirm ảnh hưởng hiện hành; là thao tác mới, không rollback tự động |
| Quá tải/expiry | Busy có retry/resume/cancel rõ; không xếp vô hạn. Một actor một live task; waiting không giữ worker. Task expiry và payload retention khác nhau; receipt vẫn resolve được theo metadata, không tái sinh raw context hoặc command mới |

Ngoài slice: đọc private context cho planning/CV-JD, CLONE/BLANK/custom batch, full plan edits/notes/route selection, general archive/restore/delete, external research, question/session/results, support request writes và Agent 2. Khi learner yêu cầu, nói chưa thuộc Operator scope và dẫn manual feature phù hợp; không xóa capability khỏi vision hoặc bật tool sẵn chỉ vì owner có API.

Future Save theo F02 phải dùng owner preparation/reconciliation cho cả requested changes và preservation effects; không coi raw diff là final state. Profile capacity có số đề xuất và bắt buộc monetary caps ở [Architecture §15](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#15-capacityconcurrency-contract-đề-xuất--f04); missing budget/model qualification giữ provider lane off.
