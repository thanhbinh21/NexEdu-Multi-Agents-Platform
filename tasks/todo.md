# Todo — NexEdu Roadmap Execution

## Phase 5: Core LMS Correctness & Runtime Closure (CLOSED)

- [x] **5.1 Assessment Binding Contract (Course ↔ Learning)**
  - [x] Thêm endpoint `GET /learning/internal/assessment-versions/:id` (InternalGuard, `x-internal-secret`) trong `learning-service`.
  - [x] Thêm validation check trong `course-version.service.ts` / publish flow gọi Learning internal API để verify `requiredAssessmentKeys`.
  - [x] Viết unit/contract test từ chối publish nếu assessment không tồn tại, sai course hoặc chưa `PUBLISHED`.
- [x] **5.2 Unified Progress & Completion Truth**
  - [x] Chuẩn hóa `GET /learning/api/my-enrollments` tính toán % tiến độ và completed count từ `LessonCompletionEvidence` + `CourseVersion`.
  - [x] Thêm test verify tiến độ của enrollment gắn đúng với versioned truth.
- [x] **5.3 Certificate State & Public Verification Fix**
  - [x] Đảm bảo `GET /learning/public/certificates/:certificateNumber/verify` trả đúng chuẩn `ApiResponse<T>`, che PII tên học viên.
  - [x] Cập nhật frontend `web-client` loại bỏ copy "tạm dừng cấp chứng chỉ", phản ánh đúng auto-issue lifecycle.
- [x] **5.4 Q&A Lesson Pinned-Version Integrity**
  - [x] Xác thực `lessonId` trong API tạo câu hỏi Q&A thuộc về `CourseVersion` mà learner đang enroll.
  - [x] Thêm test từ chối câu hỏi với lessonId không thuộc version của khóa học.
- [x] **5.5 Notification Consumer & Phase 5 Test Suite Verification**
  - [x] Viết integration/unit tests cho Notification consumer xử lý idempotent các event payment, enrollment, completion, cert, QA.
  - [x] Chạy kiểm thử toàn bộ services (`course-service`, `learning-service`, `payment-service`, `auth-service`, `notification-service`).

---

## Phase 6: Role-complete LMS Usability (CLOSED)

- [x] **6.1 Instructor Learner Report & Gradebook**
  - [x] API `GET /learning/api/instructor/courses/:courseId/learners` phân trang, tổng hợp tiến độ, quiz đã đạt, chứng chỉ đã cấp.
  - [x] Màn hình UI `instructor/courses/[courseId]/learners` hiển thị Gradebook chi tiết và tính năng xuất dữ liệu ra file CSV.
- [x] **6.2 Instructor Q&A Inbox (Course-scoped)**
  - [x] API hỗ trợ filter câu hỏi chưa trả lời (`unanswered=true`) kèm làm giàu thông tin tên và role người dùng.
  - [x] UI `instructor/qa` cho phép chọn khóa học, lọc câu hỏi chưa trả lời, xem thread và trả lời trực tiếp kèm link tới bài học.
- [x] **6.3 Unified Publish Checklist & Preview**
  - [x] Hợp nhất publish guard và backend snapshot validation, bổ sung nút Preview trực tiếp đến chi tiết khóa học.
- [x] **6.4 Shell Routes Clean-up & Usability/A11y**
  - [x] Cập nhật navigation menu giảng viên (Sidebar studio), đảm bảo các route đều có outcome thực tế và vượt qua toàn bộ build/test gates.

---

## Phase 7: Reliability, Security & Pilot Readiness (CLOSED)

- [x] **7.1 Hashed Refresh Token & PII Sanitization**
  - [x] Áp dụng băm SHA-256 (`hashRefreshToken`) cho `RefreshToken` trước khi lưu database, bảo vệ secret khi bị lộ DB dump.
  - [x] Loại bỏ PII (email, credential details) khỏi application info logs trong `auth-service`.
- [x] **7.2 Gateway Isolation & Security Boundary Matrix**
  - [x] Xác thực kiến trúc fitness checks (`fitness.test.ts`): Cách ly database giữa các service, Kong deny envelope chuẩn `ApiResponse<T>`, media signing check.
- [x] **7.3 Admin-Assisted Refund & Earning Reversal**
  - [x] Thêm endpoint `POST /payment/api/admin/orders/:orderId/refund` xử lý event `ORDER_REFUNDED` an toàn, đảo ngược `InstructorEarning` và lưu audit trail.
  - [x] Viết unit tests kiểm tra tái tạo trạng thái `REFUNDED` từ event sourcing stream.
- [x] **7.4 CI Quality Gate & Full Verification**
  - [x] Chạy full test suite monorepo (16 tasks PASS) và full monorepo build (15 packages PASS).

