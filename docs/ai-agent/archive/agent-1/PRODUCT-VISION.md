> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

> **HISTORICAL RECORD — archived 2026-10-23.** Giữ quyết định, kết quả và giới hạn tại từng checkpoint; không thực thi checklist hoặc lấy status trong body làm trạng thái hiện tại. Đọc [điểm vào hiện hành](../../README.md) và [plan cuối](IMPLEMENTATION-PLAN-AGENT-1.md).

# Personal Learning Operator — Product Vision

**CURRENT PROPOSAL — PO REVIEW · 2026-10-20.** Đọc [README](../../README.md) về authority; [Master](../../../roadmap/MASTER-PRODUCT-PLAN.md) chưa đổi. Đây là thiết kế sản phẩm, chưa là implementation roadmap.

## 1. Lời hứa sản phẩm

> Bạn giao một mục tiêu hoặc công việc học tập. NexEdu dùng ngữ cảnh bạn cho phép, dữ liệu thật và nguồn phù hợp để tìm phương án, thực hiện các bước hợp lệ, rồi trả kết quả đã lưu hoặc nêu chính xác phần chưa hoàn tất. Bạn quyết định những thay đổi vào không gian cá nhân.

**Agent 1: Personal Learning Operator** là đầu mối hiểu mục tiêu, tự chọn công cụ và hoàn thành công việc trên NexEdu. Hội thoại giúp giao việc, làm rõ và review kết quả. Sản phẩm phải có đầu ra dùng được: My Roadmap đã tạo/cập nhật, tài nguyên hoặc ghi chú đã lưu, bộ câu hỏi và kết quả luyện tập cá nhân có thể mở lại.

Điểm khác biệt PO xác định là **ngữ cảnh người học + dữ liệu NexEdu + hành động thực tế**. Việc kết hợp này là định vị sản phẩm; chưa phải bằng chứng độc quyền, hiệu quả học tập hoặc lợi thế cạnh tranh đã đo.

Người dùng đầu tiên đề xuất: learner tự học công nghệ bằng tiếng Việt, sinh viên/junior hoặc developer cần bổ sung kỹ năng. **Phạm vi serving đợt đầu được người thiết kế đề xuất là Student/Learner theo role normalization hiện có; Operator cho Creator/Instructor/Admin DEFER để xét riêng.** Không tạo auth enum/capability mới hoặc thay quyền của các flow manual hiện tại. Agent không được mượn quyền editorial/admin để thực hiện công việc cá nhân; từng tool vẫn phải qua permission/ownership của owner.

## 2. Công việc đầu tiên nên làm tốt

**Khuyến nghị của người thiết kế, theo yêu cầu PO “bạn đề xuất”: goal → My Roadmap được tạo thật.**

Ví dụ: “Tôi muốn học Backend Java để chuẩn bị ứng tuyển, có khoảng bốn giờ mỗi tuần và đã làm CRUD.”

1. Operator làm rõ đầu ra và constraint còn thiếu có ảnh hưởng; không bắt nộp CV hoặc làm assessment đầu vào.
2. Tìm catalog Role/Skill/Items công khai; đọc scope, nguồn, nhánh và progress/notes được cấp quyền. “Đã làm CRUD” là self-report, chưa đủ để bỏ nền tảng.
3. Trong slice đầu chỉ chọn 1–3 public Skill roadmaps theo manifest và gọi native SKILLS composition hiện hữu. Agent có thể đọc thêm/đổi lựa chọn/hỏi learner; thiếu coverage thì báo thiếu, không nghiên cứu ngoài hoặc cắt syllabus. CLONE/custom composition là scope tương lai. Giữ PREVIEW/coverage gaps thật.
4. Trình bản xem trước với tên, Items/nhóm/thứ tự, nguồn, giới hạn và thay đổi cần lưu. Learner sửa rồi xác nhận đúng bản.
5. Owner tạo/lưu; Operator đọc lại và trả link My Roadmap, trạng thái, phần đã làm/chưa làm và cách khôi phục được hỗ trợ. Một đoạn “nên học Java rồi SQL” chưa hoàn tất task.

Tại sao chọn trước: đầu ra rõ, có nền preview/create/save/receipt và deterministic baseline; kiểm được từ yêu cầu đến kết quả bền vững. Đây là ưu tiên sản phẩm đề xuất, **không đảo R8/R9 hoặc bỏ gate grounding trong Master**. Phần đổi scope/dependency phải được PO quyết định riêng.

Nhóm giá trị tiếp theo đề xuất: quản lý plan đã có; tìm/đối chiếu và lưu tài nguyên cá nhân; chuẩn bị/lưu luyện phỏng vấn từ My Roadmap. Không yêu cầu phải có Agent 2 mới cung cấp được những nhóm này.

**Cập nhật yêu cầu PO cho lượt architecture:** thứ tự ưu tiên đã được chỉ định là **Goal-to-My-Roadmap → Quản lý My Roadmap → Research & Personal Practice**. [Kiến trúc khuyến nghị](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md) dùng module trong Learning + typed owner tools, durable task/proposal/confirmation và readback; [sơ đồ](diagrams/README.md) phân biệt phần reuse/build/future. Thứ tự thiết kế không authorize implementation hoặc sửa Master; kiến trúc vẫn chờ reviewer/PO chốt.

**Đề xuất sau independent review:** chốt slice đầu là goal→Agent tìm/chọn Skill→native SKILLS preview→confirm→create/receipt/readback. Không đưa CV/JD, đọc private history, general management, research/practice hoặc Agent 2 vào dependency đầu. Archive đúng plan vừa tạo khi learner yêu cầu là recovery hẹp; không hứa generic undo. [Final Review for PO](../reviews/ARCHITECTURE-FINAL-REVIEW-FOR-PO.md) tổng hợp F01–F06 và những approval còn thiếu; design closure không là runtime PASS.

## 3. Phạm vi và đầu ra

| Nhóm | Công việc cần hoàn tất | Đích sản phẩm |
|---|---|---|
| Xây hành trình | Mục tiêu/CV/JD–SKILLS được rà soát → chọn nội dung → compose → xác nhận → tạo | My Roadmap PRIVATE của learner |
| Quản lý hành trình | Tìm, đổi tên, thêm/bỏ placement, chỉnh nhóm/thứ tự/nhánh, archive/restore | Chính My Roadmap hiện có; giữ shared progress/notes/resources |
| Bổ sung không gian học | Tìm nguồn, đối chiếu, đề nghị và lưu link/note/nội dung riêng | Private item/link hoặc note có chủ sở hữu; không canonical publication |
| Luyện phỏng vấn | Chọn chủ đề trong plan, chuẩn bị câu hỏi, learner trả lời, feedback và lưu kết quả | Gói luyện/kết quả riêng gắn plan/Items; **capability lưu trọn gói cần BUILD** |
| Tiếp tục công việc | Đọc trạng thái thật, resume, recap, đề nghị chỉnh tiếp | Cursor/notes hiện có và artifact cá nhân đã được duyệt |

“Xóa roadmap” phải phân biệt bỏ Item khỏi plan, archive plan và xóa vĩnh viễn. Source hiện có hai loại đầu; hard-delete là lựa chọn cần PO quyết định, khuyến nghị **DEFER**. Không báo đã xóa khi chỉ archive. Xem [catalog](USE-CASES-AND-ACTIONS.md).

## 4. Chọn cơ chế theo công việc

| Phương án | Đáp ứng được | Giới hạn và lựa chọn |
|---|---|---|
| Features/workflows, 0 Agent | Clone/SKILLS/save, search, một summary, bộ câu hỏi theo template, review/apply | Baseline và fallback bắt buộc; đủ cho task rõ, không đổi nhãn để đạt quota Agent |
| **Một Operator + tools/workflows** | Nhận mục tiêu mở; tự tìm, hỏi, sửa phương án theo observations; hoàn tất bằng owner actions | **Khuyến nghị đầu tư Agent 1**; cần chứng minh giá trị so workflow cùng công cụ |
| Operator + Knowledge & Practice Researcher | Nghiên cứu nhiều nguồn/ứng viên với trạng thái riêng; trả artifact để Operator dùng | Chỉ mở Agent 2 sau bằng chứng bottleneck/gain; một Agent là cấu hình lâu dài hợp lệ |
| Companion + Practice Designer như hướng cũ | Hiểu–luyện–tiếp tục, chọn bài đã duyệt | Giữ capabilities phù hợp, đổi trọng tâm sang công việc và kết quả; không tiếp tục hai vai này như chương trình song song |

Một Agent có vòng chọn bước động; một workflow có các bước/nhánh do code định trước. Tool calling, RAG, memory hoặc quyền lưu sau confirm đều có thể thuộc cả hai. [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) hỗ trợ cách phân biệt này, không chứng minh NexEdu cần nhiều Agent (đọc 20/10/2026).

## 5. Agent 2 là lựa chọn có điều kiện

**Knowledge & Practice Researcher** nhận brief hẹp từ Operator; tự tìm/đọc/đối chiếu nguồn được phép, xử lý mâu thuẫn và chuẩn bị gói tài nguyên/câu hỏi/bài luyện có nguồn và giới hạn. Nó trả kết quả có cấu trúc, không sở hữu learner intent, không tự ghi plan/notes/progress, không hỏi learner qua hội thoại thứ hai.

Lý do xem lại ứng viên cũ: yêu cầu mới làm research nội bộ/bên ngoài và tài nguyên cá nhân thành công việc trọng tâm, rộng hơn chuẩn bị bài từ bank đã duyệt. Đây là **suy luận thiết kế từ nhu cầu mới**, chưa phải evidence rằng Researcher riêng tốt hơn Operator dùng cùng tools.

Không xây ngay vì thiếu nội dung hoặc vì thesis cần multi-agent. Bài engineering về [multi-agent research](https://www.anthropic.com/engineering/multi-agent-research-system) chỉ cho thấy tiềm năng ở nhiệm vụ phân nhánh và overhead phối hợp; không chuyển benchmark của tác giả thành gain NexEdu. Gate xem xét ở [Functional Design](FUNCTIONAL-DESIGN.md).

## 6. Thành công, giới hạn và anti-goals

Đánh giá task bằng kết quả owner đọc lại, độ khớp yêu cầu/constraints, nguồn hỗ trợ, số thao tác/can thiệp và tổng cost/latency/failure. Phải tính cả retry, partial completion và kết quả bị bỏ; không lấy độ dài câu trả lời hoặc số tool calls làm thành công. Các ngưỡng mới chưa được PO duyệt.

Không hứa roadmap tối ưu, job-ready, điểm tuyển dụng, mastery hoặc thời gian thành thạo. Progress/CV/note là khai báo cá nhân; AI feedback là formative. Agent không quyết định grading, mastery, completion/certificate, payment, entitlement hoặc publish.

Không mở canonical authoring, Creator/Ops Agent, autonomous coding, shell/SQL, mua hàng, recruitment, calendar/email, background rewriting, marketplace Agent hoặc memory toàn bộ đời sống learner. Không tạo catalog/knowledge model/service thứ hai. Core vẫn dùng được khi AI off.

Không chấp nhận hoàn tất giả: bịa Item/citation, save sai plan, mất note/lịch sử, ghi trước confirm, biến training thành evidence, hoặc gắn nguồn ngoài chưa kiểm thành canonical/SUPPORTED. Generated private questions được đề xuất với nhãn nháp/formative và kiểm nguồn; **không tự trở thành học liệu chính thức**.

Human usefulness, learning effectiveness, retention, reviewer workload và WTP: **HUMAN VALIDATION PENDING**. Thiết kế và technical fixtures không thay thế các bằng chứng đó.
