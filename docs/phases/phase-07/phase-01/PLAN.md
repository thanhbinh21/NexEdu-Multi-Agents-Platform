# Phase 7.1 Plan — Role-complete Pilot LMS

> **HISTORICAL — 2026-09-06:** Phase 7.1 plan and its exit evidence are retained for provenance. Current execution authority is [`../../../roadmap/ROADMAP.md`](../../../roadmap/ROADMAP.md); current capability status is [`../../../status/CAPABILITIES.md`](../../../status/CAPABILITIES.md). Do not open new Phase 7.1 work from this file.

**Trạng thái:** `IMPLEMENTED — EXIT GATE BLOCKED` (2026-09-04)
**Ngày audit:** 2026-08-30
**Verification note:** Core code, contract tests, full test/build/lint/architecture/smoke gates đã pass. Exit gate chưa đóng vì môi trường local hiện thiếu Playwright binary, Web/service stack và database target được phê duyệt; do đó E2E, a11y và migration status chưa thể chạy. Không đánh dấu `PASS/CLOSED`; Phase 7.2 vẫn dependency-locked.
**Planning baseline:** Phase 0 — Product Truth & Acceptance Recovery đã `CLOSED/PASS`
**Historical strategic authority at the time:** [`../../../discovery/00-strategic-master-plan.md`](../../../discovery/00-strategic-master-plan.md)
**Phase authority:** [`../PLAN.md`](../PLAN.md)
**Phạm vi tài liệu:** một kế hoạch Phase 7.1 duy nhất; mọi thay đổi implementation phải bám scope và exit gate tại tài liệu này.

## 1. Quyền tài liệu và source of truth

- [`../../../discovery/00-strategic-master-plan.md`](../../../discovery/00-strategic-master-plan.md) là strategic master plan lịch sử tại thời điểm Phase 7.1.
- [`../PLAN.md`](../PLAN.md) là source of truth lịch sử cho boundary, thứ tự và lifecycle bên trong Phase 7.
- Tài liệu này là source of truth lịch sử duy nhất cho scope, implementation order và exit gate của Phase 7.1.
- [`../../phase-01/README.md`](../../phase-01/README.md) và [`../../phase-01/walkthrought.md`](../../phase-01/walkthrought.md) là record lịch sử của Phase 1 cũ, không phải source của Phase 7.1.
- Nội dung plan từng nằm ở `tasks/plan.md` đã được chuyển vào đây; không giữ bản sao cạnh tranh trong `tasks/`.
- Không tạo hoặc copy `PLAN.md` ở repository root. Cấu trúc tài liệu lịch sử tại thời điểm đó là project strategic master → Phase 7 master → Phase 7.1 plan.

## 2. Assumptions được khóa cho plan

1. Pilot đầu tiên nhỏ và có kiểm soát: khoảng 10–30 Student, 2–5 Instructor và 1–2 Admin. Nếu cohort lớn hơn đáng kể, pagination, support capacity và metric thresholds phải được review lại.
2. Neon hiện hữu tiếp tục là database của môi trường development/pilot; không tạo database hoặc service mới cho Phase 7.1.
3. Kong vẫn là entry point duy nhất của browser tới backend. Internal API tiếp tục yêu cầu `x-internal-secret`.
4. Payout creation vẫn safe-off cho tới khi có data-readiness approval riêng. Phase 7.1 không biến payout thành pilot-critical workflow.
5. Email delivery và notification preferences chưa có evidence vận hành. Phase 7.1 mặc định in-app notification là channel được hỗ trợ.
6. AI/ML, recommendation engine, community/social, coding sandbox và adaptive learning không cần thiết để đạt outcome của Phase 7.1.
7. Mọi API response mới hoặc thay đổi vẫn giữ `ApiResponse<T>` gồm `success`, `code`, `message`, `data`, `trace_id`.

Nếu một assumption trên không đúng, phải update plan trước implementation; không âm thầm mở rộng scope.

## 3. Current-state audit sau Phase 0

### 3.1 Capability matrix

| Capability | Trạng thái từ source | Evidence chính | Kết luận cho Phase 7.1 |
|---|---|---|---|
| Student enrollment, learning, progress | **SHIPPED** | `learning.controller.ts`, `enrollment.controller.ts`, dashboard/courses và lesson player | Không xây lại; chuẩn hóa state và browser evidence |
| Assessment lifecycle | **SHIPPED nhưng UX mỏng** | versioned assessment schema/controller, `assessment-panel.tsx` | Harden resume/retry/error/feedback và E2E |
| Completion/certificate | **SHIPPED** | `CompletionDecision`, `Certificate`, certificate list/public verify | Giữ canonical truth; kiểm tra consistency trên UI |
| Orders/payment retry | **SHIPPED** | `/payment/api/orders/my`, `/:id/continue`, dashboard order history | Không thêm payment method; hoàn thiện state/copy |
| Lesson Q&A | **PARTIAL** | `QaPanel` và Instructor inbox hoạt động; `/qa/:questionId` và `/dashboard/qa` đang redirect sang support | Cần Student Q&A continuity thực sự |
| In-app notifications | **SHIPPED** | notification bell/profile panel, event routes cho payment/enrollment/certificate/Q&A | Giữ; bỏ claim email/preferences chưa có backend |
| Student support | **SHIPPED nhưng thiếu context** | Auth support tickets, dashboard support | Thêm structured context để Admin không nhập ID thủ công |
| Instructor author/publish | **SHIPPED nhưng có hai truth** | backend publish guard; Instructor dashboard tự suy diễn readiness từ thumbnail + lesson count | Dùng duy nhất backend publish guard |
| Instructor learners/gradebook | **SHIPPED nhưng read-only** | learner report, canonical progress, CSV | Thêm deterministic filters/attention states; không predictive ML |
| Instructor Q&A triage | **SHIPPED** | course selector, unanswered filter, reply | Giữ và đưa vào E2E Student ↔ Instructor |
| Instructor earnings | **SHIPPED read-only** | earnings summary/analytics | Giữ read-only trong pilot |
| Instructor/Admin payout | **SAFE-OFF nhưng UI quảng bá như active** | payout backend flag và payout pages/nav | Ẩn hoặc hiển thị capability-unavailable; không là Phase 7.1 workflow |
| Admin order/refund | **SHIPPED** | order list/detail/events/refund | Kết nối vào support context và acceptance |
| Admin support reconciliation | **PARTIAL UX** | bounded commands có audit/idempotency nhưng yêu cầu nhập `userId`, `courseId`, `orderId`, `courseVersionId` thủ công | Chuyển thành context-driven workflow |
| Admin content moderation | **PARTIAL** | status mutation hoạt động nhưng không lưu reason/decision record trong Course ownership | Thêm moderation reason và immutable audit record |
| Admin dashboard | **PARTIAL** | nhiều system/DLQ/payout cards; chưa ưu tiên pilot work queue | Thu gọn thành việc cần xử lý cho learner/content/payment |
| Responsive/a11y | **PARTIAL evidence** | responsive classes và một số accessible names; chưa có committed browser/a11y suite | Bắt buộc E2E + axe + manual keyboard/viewport checks |
| Product analytics | **MISSING as a reliable gate** | không có direct analytics dependency hoặc committed event/metric contract cho Phase 7.1 | Thêm first-party minimal measurement, không thêm analytics service |
| Browser E2E trong repository/CI | **MISSING** | CI chạy build/test/smoke nhưng không có `test:e2e`; Playwright chưa là direct dependency | Thêm browser acceptance suite qua Kong |

### 3.2 Product-truth defects phải xử lý

- `/qa/:questionId` đang redirect sang support dù Q&A notification có thể deep-link tới route này.
- `/dashboard/qa` đang redirect sang support; learner không có nơi xem lại toàn bộ câu hỏi đã đặt.
- Public support FAQ nói learner có thể vào Dashboard Q&A và hứa email/response time trong khi capability tương ứng chưa được chứng minh.
- `/settings` hiển thị notification preferences dạng checkbox không persistence và password form chưa có backend; `/profile` lại có notification history thật.
- Student dashboard action còn hard-code `activeDiscussions: 1` và rating recommendation `4.8`, dù UI hiện không sử dụng các field này.
- Instructor dashboard tự tính “sẵn sàng xuất bản” khác với canonical backend publish guard.
- Instructor/Admin navigation quảng bá payout như active dù payout creation có thể safe-off.
- Admin support repair panel đòi copy UUID thủ công, tăng lỗi vận hành và phụ thuộc developer knowledge.
- CI job vẫn mang tên containment và chạy research commands trên critical path, không phản ánh pilot gate hiện tại.

## 4. Product problem và outcomes

### 4.1 Problem statement

Phase 0 đã làm cho core journey đúng về dữ liệu và runtime. Vấn đề Phase 7.1 không còn là “có endpoint hay chưa”, mà là người dùng có hoàn thành công việc qua UI một cách dễ hiểu, nhất quán và có thể hỗ trợ vận hành hay không.

Hiện tại NexEdu có nhiều capability riêng lẻ nhưng còn ba khoảng trống:

1. **Journey discontinuity:** learner học, làm assessment, hỏi đáp, nhận notification, xem order và xin support ở các bề mặt chưa nối liền nhau.
2. **Operational ambiguity:** Instructor/Admin thấy dữ liệu nhưng chưa luôn biết việc nào cần làm tiếp; một số UI suy diễn khác canonical backend hoặc cần UUID thủ công.
3. **Missing pilot evidence:** chưa có committed browser E2E, accessibility/responsive gate và metric contract để chứng minh hệ thống sẵn sàng cho pilot thật.

### 4.2 Phase outcomes

Phase 7.1 đạt mục tiêu khi:

- Student có thể đi từ enrollment → learning → practice/assessment → Q&A → completion/certificate và tự xử lý order/support qua UI.
- Instructor có thể publish một course đúng contract, thấy learner nào cần chú ý và trả lời Q&A mà không dùng API/DB.
- Admin có thể xử lý order/refund, support evidence/reconciliation và content moderation từ context có sẵn, không copy ID từ database.
- UI chỉ quảng bá capability thực sự active; unavailable feature có trạng thái trung thực.
- Pilot có browser/a11y/responsive evidence và baseline metrics định nghĩa rõ, tái tạo được.

### 4.3 North-star cho Phase 7.1

**Activated Learner Completing a Meaningful Learning Action:** learner đã enroll và trong 24 giờ có ít nhất một canonical learning action: resume/progress được ghi nhận, lesson evidence được tạo hoặc assessment attempt được bắt đầu.

North-star này chỉ dùng cho pilot-readiness. Nó không thay thế north-star dài hạn trong strategic roadmap.

## 5. Scope và feature decisions

### 5.1 MUST HAVE

#### A. Student journey continuity

- Một “My Learning” flow nhất quán từ dashboard/course card tới đúng lesson gần nhất.
- Assessment thể hiện rõ các state: chưa bắt đầu, đang làm, đang lưu, nộp, đạt, chưa đạt, hết lượt, phải chờ retry và lỗi có thể thử lại.
- Student Q&A inbox tại `/dashboard/qa`, có pagination/filter `all|unanswered|answered`, course/lesson context và link tới thread.
- Question detail `/qa/:questionId` hoạt động với authorization đúng; notification Q&A mở đúng thread thay vì support.
- Order, revoked access, completion pending, certificate issued/revoked và support states dùng cùng ngôn ngữ/call-to-action.
- Loại bỏ fake metrics, dead promises và duplicate settings surface.

#### B. Instructor daily workflow

- Instructor dashboard và course wizard dùng canonical publish guard từ Course Service; không tự suy diễn readiness.
- Publish checklist chỉ có một source of truth, chỉ rõ blocker và link tới bước sửa tương ứng.
- Learner report có server-side search/filter tối thiểu: `all`, `in-progress`, `stalled`, `assessment-needed`, `completed`, `revoked`.
- `stalled` là rule giải thích được dựa trên `lastActivityAt` và threshold cấu hình; không dùng predictive score.
- Q&A inbox giữ course/unanswered filter, bổ sung clear empty/error state và deep-link đúng lesson/thread.
- Earnings chỉ read-only trong pilot. Payout action phụ thuộc capability flag; nếu disabled thì form/action không được quảng bá như khả dụng.

#### C. Admin context-driven operations

- Support ticket nhận optional context chuẩn: `courseId`, `orderId`, `sourceRoute`; reference không phải cross-service foreign key.
- Khi mở ticket, Admin thấy user/course/order context và có thể tải canonical evidence mà không nhập UUID thủ công.
- Bounded reconciliation vẫn yêu cầu preview, reason, idempotency key và audit; không thêm arbitrary status editing.
- Order detail/event history/refund liên kết hai chiều với support ticket liên quan.
- Course moderation bắt buộc reason và tạo immutable `CourseModerationAction` trong Course DB gồm actor, from/to status, reason, trace, timestamp.
- Admin dashboard ưu tiên work queue: open support, completed orders cần refund/support, courses/reviews cần moderation. DLQ/anomaly/research UI không là pilot-critical navigation.

#### D. Pilot evidence và quality gate

- Committed Playwright E2E chạy browser thật qua Web + Kong + existing services.
- Automated accessibility scan bằng axe trên critical states, kết hợp manual keyboard/focus/zoom review.
- Responsive acceptance trên mobile/tablet/desktop viewport.
- Minimal first-party product metrics với event definition, cohort window và numerator/denominator rõ ràng.
- CI có một pilot quality job dễ hiểu; research/ops-evidence không là dependency của critical learner journey.

### 5.2 SHOULD HAVE nếu không đe dọa exit gate

- CSV learner export tôn trọng active filters và spreadsheet-safe escaping.
- Admin/Instructor dashboard hiển thị “last refreshed” và partial-failure state khi một owner service unavailable.
- Notification deep-link resolver có contract tests cho tất cả event type đang active.
- Course moderation filter theo status/reason/date để phục vụ pilot review.

### 5.3 REMOVE/MERGE trong Phase 7.1

- Merge `/settings` vào `/profile` hoặc redirect tới profile tab thật; bỏ checkbox preferences không persistence và form password không có backend.
- Bỏ copy email/SLA/support/Q&A không được capability hoặc operator policy xác nhận.
- Giữ legacy community routes dưới dạng redirect có copy trung thực; không đưa Community trở lại navigation.
- Bỏ hard-coded dashboard metrics/recommendation values.
- Ẩn payout CTA khi capability disabled; không dùng lỗi 503 sau submit làm cách giải thích product state.
- Tách core service smoke khỏi optional `ops-evidence` smoke.

### 5.4 Explicit non-goals

- AI tutor, AI grading, AI authoring, recommendation ML hoặc adaptive path.
- New microservice, analytics platform, event bus topic hoặc database.
- Community/social feed, leaderboard, gamification system.
- Email marketing/automation hoặc notification preference center hoàn chỉnh.
- Payout production enablement.
- New payment provider.
- Redesign toàn bộ visual brand hoặc xây design system mới.
- Thay đổi canonical CourseVersion, Enrollment, CompletionDecision hoặc Certificate ownership đã đóng ở Phase 0.

## 6. Target journeys

### 6.1 Student

1. Đăng nhập và thấy dashboard phản ánh đúng enrollment/current progress.
2. Với free course: enroll qua UI, vào đúng lesson đầu/lesson gần nhất và ghi canonical activity.
3. Với paid course: tạo order, thấy QR/pending state, nhận payment confirmation, vào học; expired order có thể continue.
4. Hoàn thành lesson theo rule, bắt đầu/resume/submit assessment và hiểu vì sao đạt/chưa đạt.
5. Đặt câu hỏi trong lesson; thấy câu hỏi trong My Q&A; mở notification để vào đúng thread sau khi Instructor trả lời.
6. Khi đủ policy, thấy completion và certificate nhất quán ở learner workspace, dashboard và public verify.
7. Nếu access revoked/payment/support issue xảy ra, UI giải thích trạng thái và mở ticket với context đã điền sẵn.

### 6.2 Instructor

1. Mở Studio và thấy việc cần làm dựa trên API thật.
2. Tạo/chỉnh course, chapter, lesson, assessment; preview và xem canonical publish checklist.
3. Publish chỉ khi backend guard pass; lỗi chỉ rõ field/bước cần sửa.
4. Mở learner report, lọc stalled/assessment-needed/completed và xuất đúng tập đang xem.
5. Mở Q&A inbox, lọc unanswered, trả lời và deep-link về đúng lesson/thread.
6. Xem earnings thật; nếu payout safe-off thì thấy trạng thái unavailable rõ ràng, không có CTA giả.

### 6.3 Admin

1. Mở dashboard và thấy work queue pilot thay vì danh sách system metrics dàn trải.
2. Từ support ticket, mở ngay learner/course/order evidence; preview và chạy bounded reconciliation khi cần.
3. Từ order, xem event history, refund với reason và quay lại ticket liên quan.
4. Duyệt/archive/reopen course với reason; mỗi mutation có immutable moderation record.
5. Không cần gọi API, nhập DB hoặc copy UUID từ tool developer để hoàn thành workflow.

## 7. UX direction

### 7.1 Information architecture

- **Student:** Dashboard, My Courses, Q&A, Certificates, Orders, Support.
- **Instructor:** Today/Overview, Courses & Publish, Learners, Q&A, Earnings read-only, Profile.
- **Admin:** Work Queue, Users/Instructor requests, Content Quality, Orders, Support, Audit/advanced operations.
- Advanced reliability screens chỉ hiển thị khi capability được bật và không đứng trên primary navigation path của pilot.

### 7.2 Shared state language

Mỗi critical surface phải có explicit state:

- `loading`: skeleton hoặc progress có accessible label;
- `empty`: giải thích vì sao trống và CTA hợp lệ;
- `error`: message hữu ích, retry và `trace_id` khi cần support;
- `pending`: nói rõ hệ thống đang chờ actor/event nào;
- `blocked`: chỉ rõ điều kiện mở khóa;
- `revoked`: không dùng wording “chưa enroll” cho entitlement đã bị thu hồi;
- `success`: cho biết kết quả và next action.

Không dùng toast làm nơi duy nhất chứa thông tin quan trọng. Mutation quan trọng phải có inline result và giữ context sau refresh.

### 7.3 Accessibility/responsive target

- Target WCAG 2.2 AA trên critical journeys, không claim full-site conformance chỉ dựa vào automated scan.
- Keyboard-only: navigation, dialog, form, assessment radio groups, tables/filter và mobile drawers.
- Focus visible, focus không bị sticky header/modal che, target size phù hợp, error gắn với field, status dùng live region hợp lý.
- Viewport acceptance: `360x800`, `768x1024`, `1440x900`; không horizontal overflow ở primary page. Data table có responsive strategy thay vì ép desktop table xuống mobile.

## 8. Architecture và technical direction

### 8.1 Boundary decisions

```text
Browser / Next.js Server Actions
              |
              v
             Kong
    +---------+----------+----------+-------------+
    |         |          |          |             |
   Auth     Course    Learning    Payment    Notification
 identity  content    learning    orders      in-app
 support   publish    Q&A/cert    refund      delivery
```

- Không service nào đọc database của service khác.
- Web composition được phép gọi nhiều owner API qua Kong và phải hiển thị partial-failure state.
- Không thêm synchronous cross-service call vào write path nếu event/owner data hiện có đã đủ.
- Phase 7.1 metrics không dùng `ops-evidence-service` làm startup dependency.

### 8.2 API direction

Các contract dự kiến, tên cuối cùng được freeze trước code:

- Learning:
  - `GET /learning/api/qa/my?page=&limit=&status=`
  - `GET /learning/api/qa/:questionId`
  - mở rộng `GET /learning/api/instructor/courses/:courseId/learners` với `search`, `status`, `attention`, `inactiveDays`;
  - `GET /learning/api/admin/pilot-metrics?from=&to=&cohort=` cho aggregate không PII.
- Auth:
  - support ticket create/read trả optional `courseId`, `orderId`, `sourceRoute`;
  - `GET /auth/admin/pilot-metrics/support?from=&to=`.
- Course:
  - admin status mutation yêu cầu `{ status, reason }`;
  - read moderation history trên course detail hoặc admin course view.
- Payment/Notification:
  - không thêm core product endpoint nếu contract hiện có đủ;
  - chỉ bổ sung read/capability/deep-link contract khi evidence test cho thấy cần.

Mọi protected route dùng Gateway identity; mọi owner check vẫn nằm trong service sở hữu resource.

### 8.3 Data/domain direction

#### Auth DB

Mở rộng `SupportTicket` bằng reference optional, không tạo relation cross-DB:

- `courseId?`
- `orderId?`
- `sourceRoute?`
- `traceId?` của failure ban đầu nếu learner có.

Input phải allowlist route nội bộ và validate độ dài/format. Admin evidence resolver dùng owner APIs, không tin reference như authorization source.

#### Course DB

Thêm `CourseModerationAction`:

- `id`, `courseId`, `actorId`, `actorRole`;
- `fromStatus`, `toStatus`, `reason`;
- `traceId`, `createdAt`.

Status update và moderation action phải cùng transaction. Không lưu PII hoặc full request payload không cần thiết.

#### Learning DB

- Tái sử dụng canonical Enrollment, resume/progress/evidence, AssessmentAttempt, CompletionDecision, Certificate và Q&A.
- `LearningJourneyEvent` chỉ được ghi từ server-owned business boundaries; không mở endpoint nhận arbitrary event type từ browser cho Phase 7.1 metrics.
- Nếu cần idempotency, thêm `dedupeKey` unique và các reference optional như `courseId`, `enrollmentId`; không tạo analytics database.
- Metric event dictionary tối thiểu: `ENROLLMENT_ACTIVATED`, `PRACTICE_STARTED`, `PRACTICE_SUBMITTED`, `COURSE_COMPLETED`, `LEARNING_DAY_ACTIVE`.

#### Metric definitions

| Metric | Definition | Source |
|---|---|---|
| Activation rate | Enrollment có canonical learning action trong 24 giờ / eligible enrollments | Learning DB |
| Time-to-first-practice | Median từ `enrolledAt` tới first AssessmentAttempt start, chỉ với version có required assessment | Learning DB |
| Completion rate | Latest canonical `COMPLETED` / eligible enrollments trong cohort đã đủ observation window | Learning DB |
| 7-day retention | Activated learner có `LEARNING_DAY_ACTIVE` trong ngày 7–13 sau activation / activated learners đủ window | Learning DB |
| Support incident rate | PAYMENT/COURSE/SYSTEM tickets trên 100 enrollments; kèm first-response/resolution time | Auth aggregate + denominator từ Learning aggregate |

Snapshot phải ghi `capturedAt`, cohort window, observation rule, numerator, denominator và `NOT_AVAILABLE` khi chưa đủ window. Không suy diễn cải thiện khi baseline không comparable.

### 8.4 Dependency decision

- Không thêm runtime dependency mặc định.
- Direct dev dependencies có justification rõ cho exit gate: `@playwright/test` và `@axe-core/playwright` nếu chưa được khai báo trực tiếp lúc implementation.
- Không dựa vào package chỉ đang tồn tại transitively trong lockfile.

## 9. Implementation order — một plan, các vertical slices

Các mục dưới đây là thứ tự thực thi trong cùng Phase 7.1 Plan, không phải sub-plan riêng. Chỉ tách sâu thêm khi implementation chứng minh một slice vượt quá một focused session hoặc có migration/cutover độc lập.

### 1. Freeze contract, acceptance fixtures và product-truth inventory

**Work:** khóa route/DTO/state vocabulary, event dictionary, capability flags và idempotent pilot fixtures trên Neon; đánh dấu UI claim phải remove/replace.

**Acceptance:**

- Fixture có Student/Instructor/Admin, free/paid course, versioned assessment, pending/completed/refunded order, Q&A và support ticket.
- Seed idempotent; không cần sửa DB thủ công sau seed.
- Không chứa real secret; webhook test ký bằng secret của test environment.

### 2. Student continuity vertical slice

**Work:** chuẩn hóa My Learning/assessment state; triển khai My Q&A + question detail; sửa notification deep link; prefill support context; merge/remove fake settings/copy.

**Acceptance:**

- Student đi từ lesson Q&A → Instructor answer → notification → đúng thread.
- Assessment refresh/resume/retry/error không làm mất answer hoặc hiển thị state sai.
- Order/access/completion/certificate/support copy khớp canonical API.
- Không còn dashboard/community/Q&A/email/password claim giả trên active surfaces.

### 3. Instructor publish và learner-action slice

**Work:** dùng backend publish guard ở dashboard/wizard; actionable blocker links; thêm learner filters/attention rules; giữ Q&A triage; capability-aware payout UX.

**Acceptance:**

- Chỉ có một publish readiness result và backend là source of truth.
- Stalled/assessment-needed filters có rule hiển thị được và API test.
- CSV khớp active filter, không formula-injection khi mở spreadsheet.
- Payout disabled không có active submit CTA.

### 4. Admin context-driven operations slice

**Work:** structured support context, evidence auto-resolution, order/support cross-link, moderation reason/history, pilot work queue.

**Acceptance:**

- Admin xử lý một payment/enrollment support case không nhập UUID thủ công.
- Reconcile/refund/regrade vẫn preview + reason + idempotency + audit.
- Course status mutation không có reason bị từ chối; successful mutation có immutable history.
- Core Admin dashboard không phụ thuộc `ops-evidence` hoặc payout-enabled state.

### 5. Pilot metrics slice

**Work:** server-owned metric events/aggregates, metric endpoints và reproducible snapshot command/report.

**Acceptance:**

- Metric definitions trong code/docs giống bảng ở mục 8.3.
- Duplicate request không double-count.
- Snapshot không chứa email/name và trả `NOT_AVAILABLE` cho cohort chưa đủ window.
- Baseline activation, first-practice, completion, retention và support được ghi với numerator/denominator.

### 6. Browser, accessibility, responsive và CI gate

**Work:** Playwright journeys, axe scans, manual checklist, core smoke separation và CI pilot job.

**Acceptance:**

- E2E chạy qua Web + Kong + real services/current Neon path; không mock owner service.
- Payment provider callback là external-boundary setup duy nhất và vẫn đi qua signed webhook route.
- Core pilot gate không cần `ops-evidence-service` hoặc research commands.
- CI luôn cleanup browser/process/container khi pass hoặc fail.

## 10. Browser acceptance matrix

| ID | Role | Journey | Required evidence |
|---|---|---|---|
| S1 | Student | Login → free enroll → learn/resume → complete lesson | URL/DOM state, canonical progress, refresh persistence |
| S2 | Student | Paid order → pending/continue → signed confirmation → learn | Order UI, webhook outcome, enrollment/access |
| S3 | Student + Instructor | Ask Q&A → Instructor unanswered inbox → answer → notification → thread | Both role UIs, deep link, answered state |
| S4 | Student | Required assessment → fail/retry/pass → completion → certificate → public verify | attempt states, canonical decision/certificate |
| S5 | Student + Admin | Contextual support ticket → Admin evidence/reply → Student sees resolution | no manual IDs, audit/trace evidence |
| I1 | Instructor | Draft course → author assessment/content → canonical guard → preview → publish | guard blocker/pass, public course visible |
| I2 | Instructor | Learner filters → inspect canonical state → export filtered CSV | API/UI consistency and safe CSV |
| A1 | Admin | Order events → refund with reason → learner revoked | event/refund/audit/access consistency |
| A2 | Admin | Course archive/reopen with reason → moderation history | immutable action record and catalog state |
| N1 | Negative auth | Student attempts Instructor/Admin routes; anonymous protected access | 401/403 via Kong and safe redirect |

Browser tests phải dùng accessible locators (`getByRole`, label, visible name), không phụ thuộc CSS selector dễ vỡ trừ khi không có semantic alternative.

## 11. Verification strategy

### Narrow-first

- Unit/contract test cho schema validation, ownership, filter rules, event dedupe, moderation audit và support context.
- Service-level tests ở `test/` tree hiện có.
- Frontend component/action tests chỉ cho logic state phức tạp; browser E2E là bằng chứng chính cho journey.

### Required commands cuối Phase 7.1

```text
pnpm prisma:generate:all
pnpm prisma:migrate:status:all
pnpm test:architecture
pnpm test
pnpm build
pnpm lint
pnpm test:smoke
pnpm test:e2e
pnpm test:a11y
```

Tên script E2E/a11y được thêm trong implementation. Lint phải có 0 errors và không tăng warning baseline; warning hiện hữu không được che lỗi mới.

### Manual checks bắt buộc

- Keyboard-only trên S1, S3, S4, I1, A1.
- 200% zoom trên learning player, assessment, Q&A và Admin support.
- Viewport `360x800`, `768x1024`, `1440x900`.
- Screen-reader spot-check cho form errors, dialogs, assessment result, notification unread state và table/filter labels.

## 12. Phase 7.1 exit gate

Phase 7.1 chỉ được đánh dấu `PASS/CLOSED` khi tất cả điều kiện sau đạt:

### Product/role completion

- S1–S5, I1–I2, A1–A2 và N1 trong browser matrix đều PASS qua Kong.
- Student, Instructor và Admin không cần API client, Prisma Studio hoặc sửa DB để hoàn thành critical workflow.
- Không còn active UI claim về email preferences, password mutation, community, payout availability hoặc SLA nếu capability/policy chưa active.
- Q&A notification luôn dẫn tới một authorized, usable destination.

### Integrity/operations

- Dashboard, owner API, completion/certificate, order/refund và entitlement state nhất quán.
- Support repair và moderation mutation có reason, actor, trace/idempotency phù hợp và audit evidence.
- Safe-off capability không là startup dependency hoặc primary navigation action.

### Accessibility/responsive

- Không có automated `critical` hoặc `serious` axe violation trên critical states.
- Không còn blocker từ manual keyboard, focus, zoom và viewport checklist.
- Known moderate/minor issue phải có owner, rationale và không chặn task completion.

### Measurement

- Có baseline snapshot cho activation, time-to-first-practice, completion, 7-day retention và support incidents.
- Mỗi metric có cohort, observation window, numerator, denominator và timestamp; chưa đủ dữ liệu phải ghi `NOT_AVAILABLE`, không gán 0 hoặc claim improvement.

### Engineering gate

- Migrations/backfill idempotent trên target đã xác nhận; không sửa migration history.
- Unit/service/architecture/build/lint/smoke/E2E/a11y commands pass.
- Core pilot CI không phụ thuộc optional research/ops stack.
- Rollback/capability flag tồn tại cho schema/UI behavior có risk cao.

## 13. Trade-offs và rủi ro

| Quyết định | Lợi ích | Trade-off/rủi ro | Mitigation/kill criterion |
|---|---|---|---|
| My Q&A thay redirect support | Đóng learner support loop, tận dụng model/API hiện có | Thêm list/detail UI và authorization cases | Chỉ list/detail/filter; không social/community |
| Deterministic stalled rule | Giải thích được, ít data, không ML | Có false positive theo loại course | Hiển thị rule/threshold; Instructor filter được, không auto-contact |
| First-party metric events | Không vendor/service mới, privacy tốt | Ít realtime/dashboard sophistication | Chỉ baseline/gate metrics; không xây analytics platform |
| Structured support context | Giảm UUID/manual error | Reference có thể stale hoặc sai | Treat as hint; resolve/authorize qua owner API |
| Moderation record trong Course DB | Ownership đúng, audit được | Thêm migration/model | Additive migration, transaction cùng status update |
| Playwright + axe | Reproducible browser/a11y evidence | Test runtime và maintenance tăng | Chỉ critical journeys/states; semantic locators; deterministic fixture |
| In-app only notification | Trung thực với runtime hiện có | Không re-engage qua email | Không hứa email; đánh giá lại sau pilot signal |
| Payout safe-off trong pilot | Giảm financial/compliance risk | Instructor không hoàn tất withdrawal | Read-only earnings; explicit unavailable state |
| Không tạo root PLAN hoặc bản sao cạnh tranh | Giữ hierarchy Phase 7 → Phase 7.1 rõ ràng | Người đọc phải đi qua `docs/phases/phase-07/` | Dùng master plan và relative links canonical |

### Stop conditions

Dừng slice và quay lại plan review nếu:

- cần service/database/topic/framework mới;
- cần service đọc database service khác;
- phải breaking public/event contract mà không có compatibility path;
- browser acceptance chỉ pass bằng phase-specific fake server hoặc manual DB edit;
- payout/email/AI/community trở thành dependency để đóng gate;
- metric không thể định nghĩa với cohort và denominator đáng tin;
- implementation mở rộng sang feature không gắn trực tiếp với journey/exit gate ở tài liệu này.

## 14. Research decisions

- WCAG 2.2 là target phù hợp cho critical journeys; W3C nhấn mạnh accessibility cần testable criteria và không phải mọi nhu cầu đều được giải quyết chỉ bằng conformance: <https://www.w3.org/TR/WCAG22/>.
- Playwright khuyến nghị kết hợp automated axe scan với manual/inclusive testing vì automation không phát hiện được mọi accessibility issue: <https://playwright.dev/docs/accessibility-testing>.
- Playwright isolated tests và user-facing locators phù hợp với browser acceptance ổn định: <https://playwright.dev/docs/best-practices> và <https://playwright.dev/docs/locators>.
- IES practice guide hỗ trợ ưu tiên meaningful practice, spacing và learner self-judgment thay vì vanity engagement: <https://ies.ed.gov/ncee/wwc/PracticeGuide/1>.
- HEART framework cung cấp cách map product goals → signals → metrics; Phase 7.1 chỉ lấy nguyên tắc đó để định nghĩa activation/retention/task success, không xây analytics platform: <https://research.google/pubs/measuring-the-user-experience-on-a-large-scale-user-centered-metrics-for-web-applications/>.

## 15. Approval boundary

Tài liệu này hoàn tất planning nhưng **chưa cho phép implementation**. Khi được approve, Agent bắt đầu từ mục 9.1 và thực hiện tuần tự. Chỉ yêu cầu tách thêm plan nếu một slice thực tế có migration/cutover/risk độc lập đủ lớn; không tạo sẵn nhiều sub-plan.

Không mở hoặc triển khai sub-phase khác từ tài liệu này.
