# W3 Thesis Experiment Protocol — Fixed Curated Path vs Adaptive Gap-Pruned Path

**Date:** 2026-09-21  
**Workstream:** W3 — Formative study rồi freeze thesis experiment  
**Status:** HANDOFF PREPARED; RECRUITMENT CLOSED; HUMAN STUDY NOT READY
**Study Domain:** Backend Retry & Reliability Reasoning (`GOAL_BACKEND_RETRY_REASONING`)  
**Target Population:** Software engineering students and early-career backend developers  

---

## 1. Mục tiêu và Giả thuyết Nghiên cứu (Research Objective & Hypotheses)

Nghiên cứu thực nghiệm so sánh hai cơ chế điều phối lộ trình học tập hướng mục tiêu (Goal-Oriented Learning):
- **Nhóm đối chứng (Control Arm):** Lộ trình giám tuyển cố định (`study-control-fixed` / `fixed-curated-v1`), người học đi qua tuần tự 100% các unit theo thứ tự tiên quyết sư phạm chuẩn, không có cơ chế cắt giảm thích ứng.
- **Nhóm can thiệp (Treatment Arm):** Lộ trình thích ứng cắt giảm khoảng trống tri thức (`goal-path-v1` / `GAP_PRUNED`), hệ thống tự động nhận diện các claims đã được chứng minh (`DEMONSTRATED` / `VERIFIED` với bằng chứng hiện thời và đầy đủ) để bỏ qua (`SKIP`) các unit tương ứng, giúp người học tập trung thời gian vào khoảng trống tri thức thực tế mà vẫn bảo đảm các ràng buộc tiên quyết (prerequisite integrity).

### Giả thuyết Chính (Primary Hypothesis - H1)
Primary H1: the Treatment arm is expected to outperform the Control arm on unassisted held-out transfer score in a two-sided exploratory superiority test. Effort reduction is a secondary outcome; no non-inferiority claim is made by this protocol.

### Giả thuyết Phụ (Secondary Hypotheses - H2 - H5)
- **H2 (Hiệu quả thời gian):** Tổng thời gian hoàn thành mục tiêu của nhóm Treatment giảm ít nhất 25% so với Control đối với người học đã có kiến thức nền tảng một phần.
- **H3 (Độ bền tri thức):** Tỷ lệ duy trì tri thức sau quãng trễ (Delayed Retention at D+7) của hai nhóm tương đương nhau khi cả hai đều hoàn thành các bài kiểm tra truy xuất giãn cách (Spaced Retrieval).
- **H4 (Tỷ lệ False-Ready):** Tỷ lệ người học đạt trạng thái "Ready" trên môi trường luyện tập nhưng thất bại trên bài toán chuyển giao ẩn (`score < 70`) không vượt quá 10% ở cả hai nhóm.
- **H5 (Tải lượng Reviewer):** Khối lượng chấm bài của Creator trên nhóm Treatment giảm tỷ lệ thuận với số unit được cắt giảm mà không làm tăng số vòng sửa đổi bài tập (`NEEDS_REVISION`).

---

## 2. Thiết kế Can thiệp và Ranh giới Thực nghiệm (Experimental Arms & Boundary)

| Đặc tính | Nhóm Đối chứng (Control Arm) | Nhóm Can thiệp (Treatment Arm) |
|---|---|---|
| **Mã Policy Plan** | `study-control-fixed` | `goal-path-v1` |
| **Path Policy Version** | `fixed-curated-v1` | `goal-path-v1` |
| **Cơ chế Lộ trình** | `FIXED_CURATED` (Toàn bộ units đều `KEEP`) | `GAP_PRUNED` (Units đã đạt chuyển thành `SKIP`) |
| **Action Policy** | `goal-action-v1` | `goal-action-v1` |
| **Gói nội dung (Pack)** | `GOAL_BACKEND_RETRY_REASONING` (v1) | `GOAL_BACKEND_RETRY_REASONING` (v1) |
| **Số Units trong Pack** | 3 units (Retry Budget, Idempotency, DLQ) | 3 units (Retry Budget, Idempotency, DLQ) |
| **Học liệu & Bài tập thực hành** | Đồng nhất 100% | Đồng nhất 100% |
| **Rubric chấm điểm** | Đồng nhất 100% | Đồng nhất 100% |
| **Hỗ trợ & Reviewer Queue** | Đồng nhất 100% | Đồng nhất 100% |
| **Bài đánh giá Chuyển giao (Outcome)**| Đồng nhất 100% (`purpose: 'OUTCOME'`) | Đồng nhất 100% (`purpose: 'OUTCOME'`) |
| **Trạng thái AI Assistant** | Mặc định TẮT (`default-off`) | Mặc định TẮT (`default-off`) |

### Bất biến Cốt lõi (Core Invariants)
1. **Phân bổ nhánh thuộc quyền Server (Server-Owned Assignment):** Người học không thể tự chọn hoặc hoán đổi arm từ phía client/browser.
2. **Cách ly tuyệt đối Held-out Outcome:** Các tác vụ kiểm tra đánh giá đầu ra (`purpose: 'OUTCOME'`) được bảo mật, hoàn toàn cách ly khỏi lộ trình học tập thường nhật, không xuất hiện trong gợi ý next action và không được dùng làm bài tập huấn luyện.
3. **Độ trung thực chính sách (Policy Version Reflection):** `GoalJourneyService.getCurrent()` phản ánh chính xác `effectivePathPolicy` (`'fixed-curated-v1'` cho Control và `'goal-path-v1'` cho Treatment) ở cả cấp độ path và top-level DTO metadata.

---

## 3. Hệ thống Chỉ số Đánh giá (Outcome Metrics)

### 3.1. Chỉ số Chính (Primary Outcome)
- **Unassisted Held-Out Transfer & Debugging Score ($Y_{\text{transfer}}$):**
  - Thang điểm 0–100 chuẩn hóa.
  - Đo lường năng lực phân tích lỗi phân tán, thiết kế retry budget và xử lý race condition trên tập kịch bản held-out mới mẻ mà người học chưa từng gặp trong quá trình học.
  - Thực hiện độc lập, không có gợi ý hỗ trợ từ hệ thống.

### 3.2. Chỉ số Phụ (Secondary Outcomes)
1. **Learner Effort & Time to Completion ($T_{\text{effort}}$):**
   - Tổng số phút thực tế ghi nhận qua chuỗi sự kiện `learningJourneyEvent` từ `GOAL_SELECTED` đến khi đạt `GOAL_ACHIEVED` hoặc nộp bài outcome.
2. **Delayed Retention Rate ($R_{\text{delayed}}$):**
   - Tỷ lệ trả lời chính xác bài kiểm tra truy xuất sau 7 ngày ($D+7$) đối với các concept cốt lõi (`purpose: 'DELAYED_RECALL'`).
3. **False-Ready Rate ($F_{\text{ready}}$):**
   - Tỷ lệ người học có knowledge state đạt `DEMONSTRATED`/`VERIFIED` trên training unit nhưng đạt điểm dưới ngưỡng đạt chuẩn ($< 70/100$) ở bài transfer outcome.
4. **Missingness & Attrition Rate ($A_{\text{drop}}$):**
   - Tỷ lệ người học dừng bước tại các chặng: sau khi chọn goal, sau bài thực hành 1, sau khi nhận phản hồi `NEEDS_REVISION`, và trước bài kiểm tra outcome.
5. **Reviewer Workload ($W_{\text{rev}}$):**
   - Số lượt review trung bình và tổng thời gian chấm bài thực tế của Creator trên mỗi người học hoàn thành.

---

## 4. Tính toán Cỡ mẫu và Năng lực Thống kê (Statistical Power & Sample Size)

Nhằm đảm bảo tính chặt chẽ học thuật và tránh hiện tượng "đặt số người tùy ý để hợp thức hóa kết luận" (theo yêu cầu tại `PLAN.md`), cỡ mẫu được xác định dựa trên kiểm định thống kê chính thức:

### 4.1. Tham số Kiểm định

This is a pre-registration target, not observed study evidence. Recruitment, assignment logs, outcome scoring, and human sessions remain OPEN.
- **Loại kiểm định:** Independent two-sample t-test (2-tailed) so sánh trung bình điểm Transfer Score giữa 2 nhóm.
- **Mức ý nghĩa ($\alpha$):** $0.05$ (độ tin cậy 95%).
- **Năng lực thống kê ($1 - \beta$):** $0.80$ (xác suất 80% phát hiện được effect nếu effect thực sự tồn tại).
- **Kích thước hiệu ứng kỳ vọng (Effect Size):** Giả định kích thước hiệu ứng trung bình $d = 0.60$ (Cohen's $d$), tương đương với mức chênh lệch khoảng 6–8 điểm trên thang đo 100 với độ lệch chuẩn gộp $s_p \approx 12$.

### 4.2. Công thức Cỡ mẫu
$$n_{\text{per arm}} = \frac{2 \cdot \left(z_{1 - \alpha/2} + z_{1 - \beta}\right)^2}{d^2} = \frac{2 \cdot (1.96 + 0.84)^2}{0.60^2} = \frac{2 \cdot 7.84}{0.36} \approx 43.56 \implies 44 \text{ người/nhóm}$$

### 4.3. Hiệu chỉnh Hao hụt (Attrition / Missingness Buffer)
Dự phòng tỷ lệ người học không hoàn thành bài kiểm tra cuối kỳ (attrition/dropout rate) trong bối cảnh học tập trực tuyến là $15\%$:
$$N_{\text{total}} = \frac{2 \times 44}{1 - 0.15} = \frac{88}{0.85} \approx 103.5 \implies 104 \text{ người học (52 người/nhóm)}$$

### 4.4. Tiêu chí Dừng và Tiền đăng ký (Pre-registered Stopping Rule)
- If recruitment starts, collect data until 44 valid completers per arm (88 complete records); the 104-person target includes the stated attrition buffer.
- Nghiêm cấm dừng sớm khi p-value tạm thời đạt mức có ý nghĩa (Optional Stopping / P-hacking avoidance).
- Phân tích Intent-to-Treat (ITT) kết hợp Per-Protocol (PP) được định nghĩa sẵn trước khi mở tuyển.

---

## 5. Kết quả Rehearsal Thực chứng Ba Vai trò (Formative Tri-Role Verification)

Synthetic formative rehearsal test exists; it is not a human formative study and does not establish user behavior.

1. **Người học (Learner):**
   - Chọn mục tiêu `GOAL_BACKEND_RETRY_REASONING` $\to$ nhận event `GOAL_SELECTED`.
   - Lộ trình gợi ý hành động `START_PRACTICE` khi có bài thực hành cần làm.
   - Gửi bài tập (`linkUrl`, `textContent`, `x-idempotency-key`) $\to$ nhận event `FIRST_PRACTICE_SUBMITTED`.
   - Nhận phản hồi `NEEDS_REVISION` $\to$ hệ thống tự động chuyển next action thành `REVISE_PRACTICE`.
   - Nộp bài sửa đổi (attempt 2) $\to$ hệ thống cập nhật tiến độ.

2. **Người hướng dẫn/Tác giả (Creator):**
   - Quản lý danh sách task thuộc quyền sở hữu của mình (`listCreatorTasks`), ngăn chặn rò rỉ dữ liệu giữa các Creator.
   - Vòng 1: Chấm bài không đạt ($55/100 < 70$) kèm rubric chi tiết và ghi chú $\to$ trạng thái `NEEDS_REVISION`, không cấp bằng chứng năng lực.
   - Vòng 2: Chấm bài sửa đạt chuẩn ($90/100 \ge 70$) $\to$ trạng thái `APPROVED`, tự động sinh `masteryEvidence` cho skill `retry_budget_model`.

3. **Quản trị viên (Admin Support & Dispute Resolution):**
   - Hỗ trợ học viên khi Creator vắng mặt hoặc có khiếu nại: Admin có thẩm quyền review bất kỳ bài nộp nào mà không bị chặn 403.
   - Xử lý bất đồng (Conflict Mediation): Khi hai bài chấm có độ lệch lớn ($> 20$ điểm), hệ thống tự động gắn nhãn `REVIEW_CONFLICT` để Admin can thiệp đưa ra phán quyết cuối cùng.

---

## 6. Handoff và Khóa Thực nghiệm

- **Trạng thái W3:** Protocol và handoff đã chuẩn bị; chưa có recruitment/human study, chưa có independent editorial sign-off và chưa freeze candidate.
- **Toàn vẹn mã nguồn:**
  - Sửa lỗi phản ánh metadata policy tại `services/learning-service/src/foundation/goal-journey.service.ts` line 300.
  - Targeted tests cited in this protocol are implementation evidence; full foundation/measurement suite and runtime traces are not claimed in this audit.
- **Bước tiếp theo:** Hoàn tất baseline manifest và editorial review thật; sau đó study owner mới quyết định có mở formative/human study hay không. Handoff hiện tại chỉ là `PREPARED_NOT_AUTHORIZED_TO_START`.

### Runtime gate update — 2026-09-21

The full workspace test suite passed outside the sandbox and all service health checks returned 200. The canonical producer verifier is `READY`, and the real development journey reached `GOAL_ACHIEVED` with three verified claims and a final `NO_ACTION` recommendation for the backend baseline. This does not open recruitment: source remains uncommitted, independent editorial sign-off is absent, and no human sessions have been collected. The executable handoff is [`backend-study-handoff.md`](./backend-study-handoff.md); runtime details are recorded in [`phase-24-runtime-gate-2026-09-21.md`](../../phase-24/phase-24-runtime-gate-2026-09-21.md).
