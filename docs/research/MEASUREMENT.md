# NexEdu Measurement Definitions & Source Map (Phase 17)

**Status:** `MEASUREMENT CONTRACT v1 — FIXTURE EVIDENCE, NOT HUMAN EFFECTIVENESS`
**Version:** `1.0.0`
**Effective Date:** 2026-09-09

Contract đo lường riêng cho thesis/instrumentation; không là product roadmap. [Master Roadmap](../roadmap/MASTER-PRODUCT-ROADMAP.md) và M-registers giữ current product authority. Phase identifiers dưới đây là provenance của baseline; human study chưa activate.

---

## 1. Đơn vị phân tích chính (Primary Unit of Analysis)

Đơn vị phân tích cốt lõi trong đo lường kết quả học tập (learning-outcome measurement) của NexEdu là:
$$\text{Unit of Analysis} = \text{Learner (pseudonymous)} \times \text{Goal Plan} \times \text{Pinned Requirements}$$

- **Learner:** Định danh qua pseudonymized `subjectId`, không dùng trực tiếp email hoặc tên thật. Phân loại population minh bạch: `FIXTURE`, `FORMATIVE`, `MAIN_STUDY`, `UNCLASSIFIED`.
- **Goal Plan:** Kế hoạch học tập cụ thể (`goalPlanId`), gắn với target goal (`FOUNDATION`, `INTERVIEW`, `TECHNOLOGY_UPDATE`) và thời điểm kích hoạt.
- **Pinned Requirements:** Snapshot các yêu cầu kiến thức/kỹ năng (`packVersionId`, `requirementVersion`, `requirementHash`), đảm bảo không bị trôi khi pack được cập nhật phiên bản mới.
- **Không dùng:** Course completion, số lượng enrollment, hay % video đã xem để thay thế cho goal achievement.

---

## 2. Phân loại đối tượng (Population Classification)

Mỗi `subjectId` phải được chỉ định rõ ràng trong `MeasurementPopulationManifest`:

| Phân loại | Mục đích | Vào Outcome Denominator? |
|---|---|---|
| `FIXTURE` | Dữ liệu thử nghiệm kỹ thuật (synthetic test, seed, automated runner) | **KHÔNG** (báo cáo riêng cho technical sanity check) |
| `FORMATIVE` | Học viên tham gia giai đoạn usability testing, tìm lỗi giao diện (Phase 17-U) | **KHÔNG** (báo cáo riêng) |
| `MAIN_STUDY` | Học viên chính thức theo protocol nghiên cứu được freeze (Phase 18-19) | **CÓ** (nếu đạt eligibility criteria) |
| `UNCLASSIFIED` | Người dùng không xác định được nguồn gốc hoặc thiếu consent | **KHÔNG** (được ghi nhận riêng vào excluded count) |

---

## 3. Bản đồ nguồn dữ liệu (Source Producer & Event Map)

Tất cả các metric phải truy xuất từ các producer và table có lineage xác thực trong `learning-service`:

| Nhóm dữ liệu | Bảng nguồn | Producer | Event / Mutation | Mục đích hợp lệ |
|---|---|---|---|---|
| **Journey Coverage** | `learning_journey_events` | Goal Journey Engine | `GOAL_ACTIVATED`, `NEXT_ACTION_DISPATCHED`, `GOAL_ACHIEVED` | Theo dõi các bước trong loop |
| **Objective Check** | `objective_assessment_evidence` | Assessment Engine | `SUBMIT_ASSESSMENT` → `GradingDecision` | `DIAGNOSTIC`, `TRAINING` |
| **Practical Task** | `practical_submissions`, `practical_reviews` | Human / Peer Reviewer | `SUBMIT_PRACTICAL`, `REVIEW_PRACTICAL` | `TRAINING` |
| **Delayed Retrieval** | `spaced_review_attempts`, `spaced_review_items` | Spaced Retrieval Engine | `SUBMIT_RETRIEVAL` (có due snapshot & server grading) | `DELAYED_RECALL` |
| **Held-out Outcome** | `spaced_review_attempts` | Evaluation Protocol Engine | `SUBMIT_RETRIEVAL` (với `purpose=OUTCOME`, `outcomeItem=true`) | `OUTCOME` |
| **Effort / Active Time** | `learning_journey_events` (metadata heartbeat) | Client Visibility Tracker qua Kong | Heartbeat mỗi 30s khi trang visible & tương tác | `EFFORT_ESTIMATE` |

---

## 4. Phân tách ranh giới các mục đích (Purpose Separation)

Tuyệt đối không trộn lẫn hoặc hoán đổi purpose để "vớt" số liệu cho collector:
1. `TRAINING`: Các bài tập, quiz, practice hàng ngày nhằm hỗ trợ hình thành kiến thức. Không được tính vào held-out transfer.
2. `PERSONAL`: Các mục review do người học tự tạo riêng, không tham gia vào mastery projection hoặc research outcomes.
3. `DELAYED_RECALL`: Các câu hỏi kiểm tra lại sau khoảng thời gian trì hoãn đã khai báo (e.g., 7 ngày, 14 ngày, 28 ngày) nhằm đo mức độ duy trì (retention). Phải có snapshot `dueAt` và kiểm tra eligibility window.
4. `OUTCOME`: Các bài toán chuyển giao (transfer/held-out tasks) độc lập, chưa từng xuất hiện trong quá trình training, được đánh giá bằng rubric độc lập.

---

## 5. Quy tắc xử lý dữ liệu khuyết thiếu (Missingness & State Rules)

Mỗi observation dự kiến trong outcome window được phân loại vào đúng 1 trạng thái:

- `OBSERVED_VALID`: Có kết quả hợp lệ trong window được định nghĩa, lineage và provenance đầy đủ.
- `WINDOW_NOT_OPEN`: Thời gian bắt đầu window chưa tới (chưa đủ độ trễ theo protocol).
- `WINDOW_INCOMPLETE`: Window đang diễn ra nhưng chưa kết thúc và người học chưa hoàn thành.
- `MISSING_AFTER_WINDOW`: Window đã đóng nhưng không ghi nhận được submission nào từ người học (attrition / drop-out).
- `INVALID_PROVENANCE`: Có dữ liệu nhưng thiếu lineage, thiếu snapshot phiên bản, hoặc grader version không hợp lệ.
- `CONTAMINATED`: Dữ liệu bị vi phạm điều kiện thử nghiệm (ví dụ: truy cập đáp án trước, trùng lặp tài khoản giữa hai nhóm).
- `NOT_INSTRUMENTED`: Dữ liệu lịch sử hoặc giai đoạn cũ chưa có cơ chế thu thập context/heartbeat.

---

## 6. Danh mục chỉ số ban đầu (Metrics v1)

| Mã chỉ số | Tên chỉ số | Denominator | Numerator | Missing / Excluded Rule | Diễn giải & Giới hạn |
|---|---|---|---|---|---|
| `METRIC_JOURNEY_COVERAGE` | Tỷ lệ hoàn thành các bước trong learning loop | Tổng số goal plans thuộc population | Số goal plans có đầy đủ các bước (Active → Gap → Unit → Practice → Verification) | Các step chưa thực hiện được báo riêng; không coi no-action là achieved | Đo lường độ trơn tru của hành trình học |
| `METRIC_LEARNING_WORKLOAD` | Khối lượng tương tác học tập | Số goal plans | Tổng số units viewed, attempts, reviews, và ước lượng giờ hoạt động | Thiếu heartbeat báo `NOT_INSTRUMENTED` | Đo nỗ lực thực tế, không lấy tổng thời gian mở tab |
| `METRIC_TIME_TO_ACTION` | Thời gian từ kích hoạt mục tiêu đến hành động đầu tiên | Số goal plans kích hoạt | Thời gian (phút/giờ) từ `GOAL_ACTIVATED` đến first practice attempt | Goal chưa có practice rơi vào `INCOMPLETE` | Phân biệt rõ elapsed time với active time |
| `METRIC_VERIFICATION_RATE` | Tỷ lệ xác thực duy trì kiến thức (Delayed Retention) | Số delayed items đã đến hạn (`WINDOW_PASSED`) | Số items đạt chuẩn kiểm tra trong window | Zero denominator trả `null` | Không suy ra retention lift hay kết luận hiệu quả khi mẫu nhỏ |
| `METRIC_HELDOUT_TRANSFER` | Điểm số các bài held-out transfer | Số held-out outcome tasks đủ điều kiện | Điểm số thực tế theo rubric độc lập | Không lấy training score bù vào | Đánh giá năng lực giải quyết vấn đề mới |
| `METRIC_REVIEWER_EFFORT` | Thời gian và nỗ lực của Reviewer | Số submissions được review | Tổng thời gian review ước lượng + số lần yêu cầu revision | Queue latency báo riêng biệt | Phản ánh chi phí vận hành đánh giá con người |

---

## 7. Ranh giới khẳng định (Claim Boundaries)

- Báo cáo từ hệ thống đo lường Phase 17 chỉ cung cấp số liệu mô tả kỹ thuật (descriptive technical metrics) và phân tích tính khả thi (feasibility).
- **Tuyệt đối KHÔNG** đưa ra các kết luận khẳng định về "tính ưu việt" (superiority), "hiệu quả học tập" (learning effectiveness), hay "đạt chỉ tiêu retention lift" dựa trên dữ liệu fixture hoặc tập mẫu chưa được freeze theo protocol nghiên cứu chính thức (Phase 18-19).
