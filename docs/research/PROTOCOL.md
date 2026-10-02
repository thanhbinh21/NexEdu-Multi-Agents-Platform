# Evaluation Protocol & Feasibility Specification

**Authority:** Thesis study-design draft; product/execution authority là [Master Roadmap](../roadmap/MASTER-PRODUCT-ROADMAP.md).
**Date:** 2026-09-09
**Status:** `DRAFT — TECHNICAL READINESS REASSESSMENT REQUIRED; HUMAN STUDY GATE NOT_STARTED`
**Target Intervention:** Deterministic Gap-based Pruned Unit Path (Treatment) vs. Fixed Curated Unit Path (Control)

> **Boundary 2026-10-02:** Human study chưa activate; effectiveness `NOT_EVALUATED`. Backend versions dưới đây là historical candidate, không phải O1–O4 v6 supported-live. M1–M3 closure không freeze study hoặc cho phép recruitment. Trước thu dữ liệu phải re-freeze source/content/rubric/policy và analysis, có independent reviewer, participants/consent và authorization riêng.

---

## 1. Study Overview & Research Questions

### 1.1 Problem Statement
Các hệ thống học tập thích ứng thường giả định rằng việc tối ưu hóa lộ trình bằng cách tỉa bỏ (prune) các bài học mà người học đã nắm vững dựa trên trạng thái kiến thức (Knowledge State Gap-based Path) sẽ tiết kiệm thời gian mà vẫn duy trì hoặc nâng cao hiệu quả học tập. Tuy nhiên, nếu thiếu quy trình đo lường độc lập, cách ly ranh giới giữa dữ liệu luyện tập (training) và dữ liệu đánh giá chuyển giao độc lập (held-out evaluation), kết luận về hiệu quả học tập dễ bị sai lệch.

### 1.2 Core Research Questions
1. **Primary Question:** Người học theo lộ trình thích ứng tỉa bỏ unit theo lỗ hổng kiến thức (Treatment: Gap-based unit path) có đạt kết quả đánh giá năng lực chuyển giao độc lập (Held-out Transfer Performance) tương đương hoặc vượt trội so với lộ trình cố định (Control: Fixed curated path) mà giảm thiểu được thời lượng học tập không?
2. **Secondary Questions:**
   - Mức độ nỗ lực chủ động ước tính (Estimated Active Learner Effort) giữa hai nhóm khác biệt như thế nào?
   - Tỷ lệ hoàn thành toàn chu trình (Full-Loop Coverage) và tỷ lệ thiếu dữ liệu (Missingness) có đồng đều giữa hai nhóm không?
   - Gánh nặng chấm điểm của người đánh giá (Reviewer Effort) có cân bằng giữa hai nhánh không?

---

## 2. Experimental Design & Interventions

### 2.1 Intervention Arms

| Tiêu chí | Nhánh Đối chứng (Control) | Nhánh Can thiệp (Treatment) |
|---|---|---|
| **Cơ chế lộ trình (Path Selection)** | **Fixed curated unit path**: Người học đi tuần tự qua toàn bộ danh sách unit theo cấu trúc pack cố định. | **Deterministic gap-based path**: Tuyển chọn/tỉa bỏ (prune) các unit dựa trên bằng chứng đã nắm vững, ưu tiên giải quyết lỗ hổng kiến thức trực tiếp và bảo toàn quan hệ tiên quyết (prerequisites). |
| **Content Pool** | Canonical Pack v4 (`RETRY_MENTAL_MODEL`, `EXPONENTIAL_BACKOFF`, `CIRCUIT_BREAKER`) | Cùng Content Pool Pack v4 |
| **Assessment Standard** | Cùng tiêu chuẩn rubric, knowledge checks, và practical tasks | Cùng tiêu chuẩn rubric, knowledge checks, và practical tasks |
| **Held-out Rubric** | Pinned Rubric v1, nhiệm vụ chuyển giao độc lập (`OUTCOME`) | Cùng Pinned Rubric v1, nhiệm vụ chuyển giao độc lập (`OUTCOME`) |
| **Hỗ trợ thực hành** | Spaced retrieval cố định, reviewer review tiêu chuẩn | Cùng spaced retrieval cố định, reviewer review tiêu chuẩn |

> **Ranh giới:** Hai nhánh chỉ khác nhau ở cơ chế **lựa chọn và tỉa bỏ unit (Path Selection & Gap Pruning)**. Tuyệt đối không đưa thêm AI Agent, LLM sinh nội dung, hay các yếu tố cá nhân hóa đa chiều ngoài phạm vi kiểm chứng.

### 2.2 Đơn vị phân tích (Analysis Unit)
$$\text{Analysis Unit} = \text{Subject ID} \times \text{Goal Plan ID} \times \text{Requirement Version}$$

---

## 3. Outcome Measures & Missingness Model

### 3.1 Primary Outcome
- **Held-out Transfer Performance (`METRIC_HELDOUT_TRANSFER`):**
  - Đánh giá bằng bài tập thực hành độc lập với mục đích `OUTCOME`.
  - Không tính điểm từ các bài luyện tập (`TRAINING`) hoặc tự kiểm tra (`DIAGNOSTIC`).
  - Tiêu chí chấm: Rubric độc lập, chuẩn hóa thang điểm 100.
  - Chọn kết quả hợp lệ đầu tiên trong cửa sổ đánh giá (`First Valid Attempt in Window`); không chọn điểm cao nhất qua nhiều lần thi lại.

### 3.2 Secondary Outcomes
- **Estimated Active Learner Effort (`METRIC_LEARNING_WORKLOAD`):**
  - Tính bằng tổng số phút hoạt động thực tế (Active Minutes), giới hạn bởi heartbeat tối đa 30s/khoảng.
  - Yêu cầu xác thực client-reported visibility và tương tác gần nhất trong 60s.
  - Các khoảng thời gian chồng lặp do mở nhiều tab được hợp nhất (`coalesceActiveSeconds`).
- **Goal Journey Full-Loop Coverage (`METRIC_JOURNEY_COVERAGE`):**
  - Tỷ lệ các analysis units hoàn thành đủ 3 giai đoạn: `GOAL_ACTIVATED` $\to$ `FIRST_PRACTICE_SUBMITTED` $\to$ `DELAYED_RECALL`.
- **Delayed Verification Pass Rate (`METRIC_VERIFICATION_RATE`):**
  - Tỷ lệ vượt qua bài ôn tập giãn cách đúng trong cửa sổ `[windowStart, windowEnd]` theo `MeasurementOutcomeSpecification`.
- **Reviewer Effort (`METRIC_REVIEWER_EFFORT`):**
  - Số phút chấm bài trung bình của reviewer trên mỗi bài nộp (`Mean Reviewer Effort per Submission`).

### 3.3 Missingness State Model (7 Trạng thái)
1. `OBSERVED_VALID`: Có kết quả hợp lệ trong đúng cửa sổ quy định.
2. `WINDOW_NOT_OPEN`: Cửa sổ đánh giá chưa mở.
3. `WINDOW_INCOMPLETE`: Cửa sổ đang mở nhưng người học chưa thực hiện trước cutoff.
4. `MISSING_AFTER_WINDOW`: Cửa sổ đã đóng và người học không hoàn thành bài đánh giá (vẫn nằm trong mẫu số kỳ vọng!).
5. `INVALID_PROVENANCE`: Có dữ liệu nhưng thiếu lineage, snapshot version hoặc due date.
6. `CONTAMINATED`: Dữ liệu bị ảnh hưởng do rò rỉ đề hoặc đã luyện tập trước trên task đánh giá.
7. `NOT_INSTRUMENTED`: Thiếu dữ liệu đo lường kỹ thuật từ client.

---

## 4. Human Gate & Feasibility Checklist

```text
[TECHNICAL READY]
        │
        ▼ (Yêu cầu có người tham gia thật)
[Human Gate Check]
  ├── 1. Xác nhận người học & người chấm thực tế, có consent và cam kết thời gian
  ├── 2. Formative usability observation  với task script chuẩn
  ├── 3. Sửa chữa các friction/bugs phát hiện trong usability
  ├── 4. Khóa (Freeze) toàn bộ system, content pack, rubric và analysis spec được chọn
        │
        ├── Đạt đủ điều kiện ──► [RESEARCH READY] (chỉ khi study được authorize)
        └── Không đủ điều kiện ─► [ENGINEERING / FEASIBILITY ONLY]
```

### 4.1 Quy trình Formative Usability
1. **Task 1 (Onboarding & Goal Selection):** Người học chọn mục tiêu, xem learning pack, kích hoạt goal plan.
2. **Task 2 (Learning Unit & Exposure):** Người học đọc nội dung Mental model, kiểm tra knowledge check. Xác nhận heartbeat và exposure được server ghi nhận.
3. **Task 3 (Practical Task & Submission):** Người học thực hiện bài thực hành và nộp bài. Xác minh dữ liệu nộp có provenance đầy đủ.
4. **Task 4 (Reviewer Assessment):** Reviewer mở queue, chấm điểm theo rubric, gửi kết quả. Xác nhận reviewer effort được ghi nhận chính xác.
5. **Task 5 (Delayed Retrieval):** Người học thực hiện ôn tập khi đến hạn.

### 4.2 Tiêu chí quyết định trạng thái (Gate Outcomes)
- **`RESEARCH READY`:** Có đủ tối thiểu mẫu khả thi được cam kết, không còn lỗi chặn tác vụ, protocol và versions đã được đóng băng hoàn toàn.
- **`PROTOCOL REVISION REQUIRED`:** Phát hiện friction lớn hoặc giả định về thời gian cửa sổ đánh giá không phù hợp.
- **`ENGINEERING/FEASIBILITY ONLY`:** Không thể tuyển đủ người học/reviewer thực tế trong khung thời gian cho phép; luận văn sẽ giới hạn phạm vi đóng góp ở mức giải pháp kỹ thuật, hệ thống đo lường tái lập và bằng chứng kỹ thuật (Technical Feasibility).
