# Task Plan — NexEdu Roadmap (Phase 5, 6, 7)

> Dựa trên Strategic Audit và Canonical Roadmap tại `docs/discovery/PLAN.md` và `docs/discovery/06-master-roadmap.md`.
> Hệ thống chuyển trọng tâm về việc đóng hoàn chỉnh Core LMS thực tế theo 3 Phase bắt buộc: Phase 5 (Core Correctness), Phase 6 (Role Usability), Phase 7 (Reliability & Security).

## Tổng quan lộ trình các Phase

| Phase | Mục tiêu chính | Trọng tâm kỹ thuật | Trạng thái |
|---|---|---|---|
| **Phase 5** | **Core LMS Correctness & Runtime Closure** | Assessment binding contract, unified progress/completion truth, certificate fix, Q&A integrity, notification verification, hero journeys pass | **CLOSED** |
| **Phase 6** | **Role-complete LMS Usability** | Instructor learner report/gradebook, Q&A inbox, unified publish checklist, responsive/a11y gate, clean shell routes | **CLOSED** |
| **Phase 7** | **Reliability, Security & Pilot Readiness** | Hashed refresh token, gateway isolation verification, fault rehearsal/recovery, admin-assisted refund, CI quality gate | **CLOSED** |

---

## Chi tiết Phase 5: Core LMS Correctness & Runtime Closure

- **Phase 5.1 (Assessment Binding)**:
  - `learning-service`: Thêm internal endpoint `GET /learning/internal/assessment-versions/:id` (bảo vệ bằng `x-internal-secret`).
  - `course-service`: Tích hợp kiểm tra validation trước khi publish `CourseVersion`: mọi `requiredAssessmentKey` phải tồn tại, thuộc đúng courseId và đang có trạng thái `PUBLISHED`.
- **Phase 5.2 (Unified Progress & Completion Truth)**:
  - `learning-service`: Cập nhật `GET /learning/api/my-enrollments` trả về dữ liệu tiến độ chuẩn xác tính theo `LessonCompletionEvidence` và `CourseVersion` đã pin.
- **Phase 5.3 (Certificate State & Public Verify Fix)**:
  - Chuẩn hóa endpoint `GET /learning/public/certificates/:certificateNumber/verify`, che danh tính người học (PII), trả chuẩn `ApiResponse<T>`.
  - Cập nhật frontend `web-client` thể hiện đúng trạng thái certificate đang tự động cấp (auto-issue), loại bỏ các cảnh báo tĩnh "tạm dừng".
- **Phase 5.4 (Q&A Lesson Pinned-Version Integrity)**:
  - `learning-service`: Xác thực `lessonId` trong tạo Q&A question bắt buộc phải thuộc `CourseVersion` đang active/pinned của learner.
- **Phase 5.5 (Notification Consumer & Suite Verification)**:
  - Bổ sung unit/integration tests cho notification consumer, kiểm tra idempotency event và chạy full test suite cho các services.

---

## Chi tiết Phase 6: Role-complete LMS Usability (Kế hoạch tiếp theo)
- Instructor Learner Report: API `GET /learning/api/instructor/courses/:courseId/learners` + Export CSV.
- Instructor Q&A Course-scoped Inbox.
- Unified Publish Checklist & Preview.
- Dọn dẹp navigation shell/dead-end routes.
- Accessibility (WCAG 2.2 AA) & Responsive Usability.

---

## Chi tiết Phase 7: Reliability, Security & Pilot Readiness (Kế hoạch kết thúc)
- Hash refresh token khi lưu DB + Auth log PII sanitization.
- Gateway-only boundary enforcement + Internal secret verification.
- Fault rehearsal (Kafka delay/down, duplicate events, DLQ).
- Admin-assisted refund record & earning reversal.
- CI quality gate & Pilot readiness report.

## Verification addendum (2026-08-29)

- Đã chạy migration sạch trên PostgreSQL disposable cho 7 service; phát hiện và sửa migration Auth không idempotent trước khi tiếp tục.
- Đã chạy smoke qua Kong: 13/13 tests PASS.
- Đã chạy business E2E thật: register/login, instructor tạo chapter/lesson và publish, learner free enrollment, lesson acknowledgement, progress, auto-certificate + public verify, Q&A/answer + notification, paid order, HMAC SePay webhook, outbox/Kafka enrollment và admin refund.
- Đã bổ sung resume-state khi acknowledge article để `GET /progress` không còn trả rỗng sau khi lesson đã hoàn thành; refresh token legacy plaintext được chấp nhận một lần và rotate sang hash.
- Refund giữ lại `InstructorEarning` với trạng thái `REFUNDED` để bảo toàn ledger/audit trail (không xoá dữ liệu tài chính).
