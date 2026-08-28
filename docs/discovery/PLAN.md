# Strategic audit và roadmap mới cho NexEdu

## 1. Kết luận điều hành

NexEdu hiện là một **Education MVP có kiến trúc và domain model tương đối mạnh**, nhưng **chưa đạt mức một LMS thực tế, hoàn chỉnh và sẵn sàng cho người dùng**.

Hệ thống đã có phần lớn lát cắt nghiệp vụ quan trọng trong source: authentication, course authoring, versioned publishing, payment, enrollment, learning, assessment, completion, certificate, Q&A và notification. Tuy nhiên, chưa thể gọi là hoàn chỉnh vì:

- Chưa có bằng chứng runtime xuyên suốt qua Kong, PostgreSQL, Kafka và các service.
- Một số business journey có thể tạo trạng thái không thể hoàn thành.
- UI, API và tài liệu đang mô tả khác nhau về cùng một capability.
- Progress còn hai nguồn sự thật legacy/versioned.
- Instructor có sales analytics nhưng thiếu learning analytics/gradebook.
- Nhiều thành phần research/ops đã phát triển sâu hơn mức hoàn thiện của LMS core.

Mức đánh giá dùng trong audit:

- `S4`: đã chứng minh end-to-end trên migrated runtime.
- `S3`: source và automated test mạnh, chưa có runtime proof.
- `S2`: có implementation nhưng business outcome còn hở.
- `S1`: shell, compatibility path hoặc UI gây hiểu nhầm.
- `S0`: chưa có.

Không capability cốt lõi nào hiện được xếp `S4`.

Bằng chứng kiểm tra mới:

- Architecture: 6/6 test pass.
- Auth: 21/21; Course: 23/23; Learning: 50/50; Payment: 24/24; Notification: 7/7.
- Web production build thành công với 57 route.
- Docker/Kafka/Kong và các app port đều không chạy.
- Database của các service đang cấu hình tới target non-local, nên audit không khởi động runtime hoặc chạy migration.
- Lint trước đó pass nhưng còn 228 warning; chưa có browser E2E hay accessibility gate.
- Worktree vẫn sạch, không có file nào bị thay đổi.

Nguồn sự thật roadmap hiện tại là [master roadmap](/F:/khoaluan_final/nexedu/docs/discovery/06-master-roadmap.md); Phase 5–6 hiện được mô tả tại [Phase 5](/F:/khoaluan_final/nexedu/docs/phases/phase-05/README.md) và [Phase 6](/F:/khoaluan_final/nexedu/docs/phases/phase-06/README.md).

## 2. Capability map theo ba role thực tế

Role chính được khóa theo source và lựa chọn audit: `STUDENT`, `INSTRUCTOR`, `ADMIN`.

| Capability | Role | Implementation và runtime behavior hiện tại | Mức | Blocker/dependency | Ưu tiên |
|---|---|---|---:|---|---|
| Authentication và session | Cả ba | Email/password, Google OAuth PKCE/state/nonce, refresh rotation, logout, recover/reset; cookie web là `httpOnly` | S3 | Chưa browser-test qua Kong; refresh token persist dạng bearer token; logging còn nguy cơ PII | MUST |
| Authorization | Cả ba | Kong inject user headers; service guards và `/internal/*` secret; instructor ownership/admin guard tồn tại | S3 | Chưa có runtime negative matrix qua Gateway; cần kiểm tra service không bị expose trực tiếp | MUST |
| Catalog, search và course detail | Student/Admin | Public discovery, category/filter, instructor profile, curriculum, price, review | S3 | Chưa browser/runtime proof; accessibility và empty/error state chưa đủ bằng chứng | MUST |
| Course authoring | Instructor/Admin | CRUD course/chapter/lesson, reorder, optimistic revision, autosave recovery, media upload/Youtube, transcript workflow | S3 | Wizard quá lớn, usability và recovery chưa được browser-test | MUST |
| Course publishing/versioning | Instructor/Admin | Immutable `CourseVersion`, snapshot curriculum/promise/completion policy, retire version cũ, idempotent fingerprint | S2 | `requiredAssessmentKeys` do client gửi nhưng Course không xác thực với Learning; publish guard UI yếu hơn validation thật; có thể publish course không thể complete | MUST |
| Media và transcript | Instructor/Student | Authorized upload/delivery, Youtube, transcript manual/ASR, review và learner entitlement theo lesson version | S3 | Runtime storage/worker chưa chứng minh; transcript readiness làm publish fail muộn | MUST |
| Purchase/payment | Student/Admin/Instructor | SePay QR, HMAC/provider verification, exact amount, replay protection, transactional order/event/earning/outbox | S3 | Chưa chạy webhook→outbox→Kafka thực; chưa có refund workflow thực tế | MUST |
| Free enrollment | Student | Kiểm tra course published, active version và giá bằng 0; tạo enrollment/outbox transactionally | S3 | Chưa runtime proof qua Kong và DB đã migrate | MUST |
| Paid enrollment | Student/Admin | Consumer idempotent tạo enrollment được pin vào `CourseVersion` từ payment event | S3 | Owner→outbox→Kafka→consumer chưa chạy thực; Kafka/downstream recovery chưa chứng minh | MUST |
| Learning/lesson delivery | Student; Instructor/Admin preview | Curriculum theo pinned version, signed media, article/video, transcript, resume và preview có ownership | S3 | Video completion dựa trên progress do client khai báo; phù hợp MVP nhưng không phải strong learning evidence | MUST |
| Progress tracking | Student/Instructor | Learn page dùng `LessonResumeState` và `LessonCompletionEvidence` versioned | S2 | Dashboard/my-enrollments vẫn tính từ legacy `LessonProgress` và course hiện tại; có thể lệch với pinned version/completion | MUST |
| Assessment/quiz | Student/Instructor/Admin | Versioned single-choice assessment, attempts, autosave, retry/time/pass policy, deterministic grading, regrade support | S2 | Publish binding hở; authoring chỉ phù hợp final quiz đơn giản; thiếu edit/reporting; legacy `/quiz` và `/ai/api/quiz` còn tồn tại nhưng không có creation journey tương ứng | MUST |
| Completion | Student/Admin support | Deterministic policy evaluator, decision fingerprint, lesson/assessment requirements, reconcile idempotent | S3 | Phụ thuộc assessment binding và progress truth; chưa chạy full runtime | MUST |
| Certificate | Student/Admin | Backend tự động cấp, supersede/revoke, public verification che tên, printable UI | S2 | UI vẫn báo “cấp mới tạm dừng”; template được quản lý ở Course nhưng không đi vào certificate; “sắp hoàn thành” bỏ qua assessment | MUST |
| Learner Q&A | Student/Instructor/Admin | Q&A nhúng trong lesson, answer, moderation, outbox notification | S2 | Các hub Q&A/community chỉ redirect; `lessonId` chưa được xác thực thuộc pinned course version; test rất mỏng | SHOULD, lỗi integrity là MUST |
| Notification | Cả ba | In-app inbox/read state; consumer tạo email/in-app từ payment, enrollment, completion, certificate và Q&A | S2 | Chỉ có controller tests; chưa có consumer/E2E delivery proof; chưa có preference/reminder | MUST cho transactional, SHOULD cho preference |
| Review và moderation | Student/Admin | Learner đã complete có thể review; admin flag/delete | S3 | Phụ thuộc completion truth và runtime service call | SHOULD |
| Support và bounded repair | Student/Admin | Ticket/reply, order timeline, enrollment/completion reconciliation, assessment regrade, audit reason/idempotency | S3 | Ops UI rộng, một số write path safe-off; chưa có runtime authorization/audit proof | MUST cho support cơ bản |
| Instructor learning analytics | Instructor/Admin | Chỉ có tổng enrollment, order, earnings và revenue chart | S1 | Không xem learner progress, assessment result, completion, learner-at-risk hoặc export; đây là khoảng trống LMS rõ ràng | MUST |
| Accessibility/responsive usability | Cả ba | Responsive component và semantic UI có từng phần | S1 | Không có browser test, keyboard/screen-reader/a11y gate; wizard và learning page chưa được kiểm chứng | MUST trước pilot |

## 3. Business journey audit

| Journey | Business outcome hiện tại | Verdict và blocker |
|---|---|---|
| Register/login → session restore → role access | Logic khá đầy đủ, bao gồm Google OAuth và password reset | `SOURCE-READY`; cần chạy browser qua Kong, negative authorization và session expiry |
| Student → instructor request → admin approval → authoring | Request/approval và role UI/API đã có | `SOURCE-READY`; cần chứng minh token/role refresh và ownership sau approval |
| Create course → curriculum/media/transcript → assessment → publish → catalog | Authoring rộng và CourseVersion tốt | `BLOCKED`: assessment version không được xác thực khi bind; publish guard không phản ánh toàn bộ blocker |
| Free course → enroll → learn | Contract hợp lý và pin version | `RUNTIME-UNPROVEN`; cần DB/Kong E2E |
| Paid course → QR → webhook → order completed → enrollment | Payment integrity ở source mạnh | `RUNTIME-UNPROVEN`: chưa có owner→outbox→Kafka→Learning trace và retry/restart proof |
| Resume lesson → complete evidence → progress | Learn page dùng versioned state | `PARTIAL`: dashboard vẫn dùng legacy truth; client có thể gửi trực tiếp watched position |
| Assessment → grade → completion → certificate → public verify | Deterministic flow và public verify đã có | `BLOCKED`: publish binding; UI certificate sai trạng thái; template là capability rỗng |
| Question → instructor answer → learner notification | Embedded Q&A thực sự tồn tại | `PARTIAL`: lesson integrity hở, instructor không có Q&A inbox thực, notification consumer chưa chứng minh |
| Admin điều tra paid-no-access / eligible-no-cert | Evidence timeline và bounded reconcile tồn tại | `SOURCE-READY`; chỉ giữ scope hỗ trợ cụ thể, không mở rộng thành operations platform |
| Refund/payment dispute | Ticket và order inspection có | `INCOMPLETE`: chưa có bounded refund record/earning reversal journey |

Verdict cuối: NexEdu chỉ được xem là **LMS usable-ready** khi các journey publish, paid/free enrollment, learn, assessment, completion, certificate và Q&A/notification đều chạy qua production path hiện hữu trên một local disposable runtime và không còn nguồn sự thật mâu thuẫn.

## 4. Research findings và missing-feature analysis

Các LMS thực tế không được đánh giá bằng số lượng service/API mà bằng learning loop và khả năng quan sát outcome:

- Moodle tách activity completion và course completion, với điều kiện dựa trên view, pass grade, attempt, submission và dependency; đây là lý do NexEdu phải có một completion truth duy nhất. [Moodle activity completion](https://docs.moodle.org/402/en/Activity_completion_settings), [Moodle course completion](https://docs.moodle.org/502/en/Course_completion)
- Open edX coi build–preview–publish, learner progress và grade report là capability vận hành cốt lõi của educator. [Unit publish workflow](https://docs.openedx.org/en/latest/educators/references/course_development/unit_workflow_and_status.html), [progress page](https://docs.openedx.org/en/latest/educators/references/data/progress_page.html), [grade report](https://docs.openedx.org/en/latest/educators/references/data/grade_report.html)
- Course discussion là interaction gắn với course/content, không cần biến thành social network tổng quát. [Open edX course discussions](https://docs.openedx.org/en/latest/educators/concepts/communication/about_course_discussions.html)
- Notification có giá trị khi gắn với quiz, grading, forum và course completion; chỉ có inbox CRUD chưa đủ. [Moodle notifications](https://docs.moodle.org/501/en/Notifications)
- Accessibility phải là acceptance criterion của learner journey theo WCAG 2.2, không phải polish hậu kỳ. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- QTI, LTI và Open Badges là chuẩn hệ sinh thái hợp lệ, nhưng không cần cho một thesis LMS chưa có interoperability requirement. [1EdTech standards](https://build.1edtech.org/standards), [QTI](https://www.1edtech.org/standards/qti/index)

### Chức năng mới phù hợp NexEdu

| Đề xuất | Vấn đề/giá trị | Cần thiết | Quyết định |
|---|---|---:|---|
| Instructor learner report/gradebook tối thiểu | Instructor hiện chỉ thấy doanh thu; không thể biết ai đang học, pass/fail hay complete | MUST | Implement |
| Course publish checklist thống nhất | UI báo ready nhưng backend có thể từ chối hoặc publish course không thể complete | MUST | Implement |
| Instructor Q&A inbox theo course | Q&A chỉ nhúng từng lesson nên instructor khó phản hồi | SHOULD | Implement trong usability phase |
| Course announcement một chiều | Cần kênh thông báo thay đổi nội dung/lịch học cho learner đã enroll | SHOULD | Implement sau core gate nếu pilot xác nhận |
| Bounded refund record | Payment thật cần cách ghi nhận dispute/refund và đảo earning an toàn | SHOULD | Implement admin-assisted; không tự động chuyển tiền |
| Notification preference cơ bản | Tránh email không mong muốn nhưng vẫn giữ transactional notification | SHOULD | Implement sau delivery correctness |
| Learner bookmark/note | Tăng khả năng quay lại nội dung và tự học | OPTIONAL | Chỉ làm từ feedback pilot |
| Transcript search | Hữu ích cho video dài nhưng không đóng core learning loop | OPTIONAL | Defer đến khi transcript runtime ổn định |
| Multi-question type, essay/manual grading, question bank lớn | Mở rộng assessment đáng kể | DEFER | Single-choice đủ scope hiện tại |
| General community/social feed/chat | Chi phí moderation cao, ít giá trị hơn course Q&A | DEFER | Không xây |
| Gamification, recommendation, subscription, coupon, affiliate | Không cần để chứng minh LMS core | DEFER | Không xây |
| SCORM/LTI/QTI/Open Badges | Chỉ có giá trị khi có yêu cầu tích hợp bên ngoài | DEFER | Không nằm thesis scope |
| Mobile app/offline/live class/proctoring | Tăng mạnh platform scope | DEFER | Không xây |
| MCP, autonomous agent, multi-agent operations | Không giải quyết trực tiếp learner/admin outcome | DEFER | Không tạo phase bắt buộc |

## 5. Over-engineering và review Phase 5–9

### Over-engineering hiện tại

- `ops-evidence-service` có 117 test và hệ thống case/scorer/custody/split/freeze trong khi core chưa có browser E2E và migrated-stack journey. Dừng mở rộng; chỉ giữ evidence/support trực tiếp phục vụ paid-no-access, eligible-no-cert và regrade.
- Phase 5 trộn hai mục tiêu khác nhau: đóng runtime foundation và chuẩn bị benchmark AI. Chỉ phần foundation phục vụ LMS được giữ trên critical path.
- Phase 6 là một treatment/evaluation plan rất lớn dù product chưa usable-ready.
- Legacy assessment APIs, duplicate progress models, compatibility routes và nhiều page redirect làm tăng surface nhưng không tăng business outcome.
- Certificate template là feature shell: CRUD/link có thật nhưng không ảnh hưởng certificate được cấp.
- Payout/replay/repair UI tồn tại khi write-side bị safe-off; không nên tiếp tục mở rộng trước core LMS.
- Canonical và historical roadmap cùng nằm trong một file dài, dễ khiến phase cũ được hiểu nhầm là còn hiệu lực.

### Quyết định Phase 5–9

| Phase hiện tại | Quyết định | Phần giữ lại |
|---|---|---|
| Phase 5 — Research readiness | `TÁCH VÀ THAY SCOPE` | Giữ migration/runtime reproducibility và hai hero journey; defer scorer, custody, held-out split và benchmark freeze |
| Phase 6 — AI/Agent treatments | `BỎ KHỎI CRITICAL PATH` | Chuyển thành optional research backlog sau LMS-ready |
| Phase 7 — Thesis experiment | `KHÔNG CÒN PHASE BẮT BUỘC` | Chỉ khôi phục nếu sau này có research question và deliverable được phê duyệt riêng |
| Phase 8 | `LOẠI BỎ` | Không có canonical implementation plan hiện hữu |
| Phase 9 | `LOẠI BỎ` | Không có canonical implementation plan hiện hữu |

Theo quyết định đã khóa, AI/Agent experiment không phải deliverable bắt buộc của khóa luận. Roadmap mới chỉ có ba phase bắt buộc tiếp theo: Phase 5–7. Không tạo Phase 8–9 để chứa backlog giả.

## 6. Roadmap thay thế

### Phase 5 mới — Core LMS Correctness & Runtime Closure

**Mục tiêu:** đóng vòng lặp author → publish → enroll → learn → assess → complete → certify bằng một nguồn sự thật versioned.

**Vấn đề cần giải quyết:** core implementation đã rộng nhưng assessment binding, progress, certificate và event runtime còn không nhất quán.

**Phạm vi:**

- Course gọi internal Learning contract để xác thực mọi `requiredAssessmentKey` là published assessment version, thuộc đúng course và có policy hợp lệ trước khi publish.
- Dùng `CourseVersion`, `LessonCompletionEvidence`, assessment attempts và `CompletionDecision` làm nguồn duy nhất cho dashboard, progress và certificate eligibility.
- Giữ generic NexEdu certificate; ẩn/deprecate certificate-template UI và giữ API/schema tương thích cho tới khi có value case thật.
- Sửa toàn bộ copy/UI để phản ánh certificate đang auto-issue; public verify vẫn hoạt động không cần đăng nhập.
- Xác thực Q&A `lessonId` thuộc pinned course version.
- Chuẩn hóa các response còn thiếu `ApiResponse<T>` fields.
- Chạy migration/status/generate trên target local disposable; không dùng các database non-local hiện tại.
- Chứng minh free journey và paid SePay journey qua Kong, owner outbox, Kafka, consumer, pinned enrollment và notification.
- Thêm consumer/integration tests cho Notification, duplicate event, restart và retry/DLQ.
- Giữ ops/evidence read-only và safe-off; không phát triển thêm research benchmark.

**Outcome:** course đã publish không thể chứa assessment binding vô hiệu; mọi màn hình hiển thị cùng progress/completion truth; certificate có lifecycle trung thực; hai enrollment path chạy thực.

**Điều kiện chuyển phase:**

- Publish bị từ chối khi assessment thiếu/sai course/chưa published.
- Free và paid hero journey pass qua Kong trên migrated disposable stack.
- Duplicate webhook/event và consumer restart không tạo order, enrollment, decision hay certificate trùng.
- Lesson + assessment đủ điều kiện tạo đúng một active certificate và public verify thành công.
- Dashboard, learn page và certificate page trả cùng completion state.
- Không còn blocker P0 về authorization, payment, enrollment hoặc completion.

### Phase 6 mới — Role-complete LMS Usability

**Mục tiêu:** biến core đúng về dữ liệu thành sản phẩm thực sự dùng được cho Student, Instructor và Admin.

**Vấn đề cần giải quyết:** instructor thiếu learning operations; nhiều page là shell/redirect; authoring và error recovery chưa được kiểm chứng trong browser.

**Phạm vi:**

- Thêm instructor learner report theo course: learner, pinned version, required lesson progress, assessment result, completion outcome và last activity.
- Cho phép export CSV từ chính report data, không tạo reporting service/database.
- Thay instructor Q&A redirect bằng inbox course-scoped với unanswered filter và deep link về lesson.
- Hợp nhất publish guard và backend validation thành cùng một checklist; hỗ trợ preview trước publish.
- Hoàn thiện pending/error/retry states cho payment, enrollment propagation, media/transcript và notification.
- Xóa khỏi navigation các route shell không có outcome; không khôi phục general community.
- Kiểm tra learner, instructor và admin journey trên desktop/mobile, keyboard navigation, focus/error semantics và WCAG 2.2 mức AA cho các flow cốt lõi.
- Giảm warning liên quan hook, accessibility và dead UI; không yêu cầu redesign toàn bộ giao diện.

**Outcome:** cả ba role có thể hoàn thành công việc chính mà không cần gọi API thủ công hoặc hiểu kiến trúc service.

**Điều kiện chuyển phase:**

- Browser E2E pass cho auth, course creation/publish, free/paid enrollment, learning/assessment/certificate, Q&A và admin support.
- Instructor nhìn thấy learning outcome thực của learner, không chỉ doanh thu.
- Publish checklist và publish result không mâu thuẫn.
- Không còn dead-end navigation trên critical journeys.
- Critical screens pass keyboard, responsive và automated accessibility checks.

### Phase 7 mới — Reliability, Security & Pilot Readiness

**Mục tiêu:** chuẩn bị một pilot LMS an toàn, có thể vận hành và phục hồi mà không mở rộng thành production platform quá mức.

**Vấn đề cần giải quyết:** source tests chưa chứng minh fault recovery, security boundary và data lifecycle trên runtime thực.

**Phạm vi:**

- Hash refresh token khi persist, giữ rotation/revocation semantics; loại PII không cần thiết khỏi auth log.
- Chứng minh service protected routes chỉ được truy cập qua trusted Gateway boundary và internal secret.
- Fault rehearsal tối thiểu cho Kafka unavailable, duplicate/delayed event, notification failure và downstream restart.
- Hoàn thiện admin-assisted refund record: external refund reference, idempotent order transition, earning reversal và audit reason; không tự động chuyển tiền.
- Xác minh backup/restore, migration rollback/application rollback và secret/config validation trên môi trường disposable.
- Biến CI thành quality gate sạch cho generate, architecture, unit/integration, web build, migrated smoke và browser hero journeys.
- Chạy pilot có kiểm soát, thu thập task completion, lỗi support, publish failures và learner drop-off; không thêm feature trước khi phân tích pilot.

**Outcome:** NexEdu đạt mức credible practical LMS cho scope đề tài, với evidence về correctness, usability, security và recovery.

**Điều kiện hoàn tất:**

- CI chạy mới, không dựa vào cache để đưa ra release verdict.
- Fault injection không làm mất entitlement, cấp trùng certificate hoặc sai order state.
- Authorization matrix pass qua Kong cho cả ba role và internal API.
- Refund/support action có audit trail và không sửa trực tiếp database.
- Pilot không còn blocker khiến learner không thể mua/enroll/học/complete hoặc instructor không thể publish/hỗ trợ course.

## 7. Interface changes bắt buộc

Giữ toàn bộ response theo `ApiResponse<T>` và ưu tiên additive compatibility.

- Thêm `GET /learning/internal/assessment-versions/:id`, bắt buộc `x-internal-secret`; trả assessment version ID, course ID, published status và pass policy để Course validate trước publish.
- Mở rộng `GET /learning/api/my-enrollments` bằng các field optional: `courseVersionId`, `requiredLessonCount`, `completedRequiredLessonCount`, `completionOutcome`, `missingRequirements`. Giữ field cũ nhưng tính lại từ versioned truth.
- Thêm `GET /learning/api/instructor/courses/:courseId/learners?page=&pageSize=`, chỉ course owner hoặc Admin; trả paginated learning outcome, không trả raw answers hoặc dữ liệu không cần thiết.
- Giữ `GET /learning/public/certificates/:certificateNumber/verify` là public verification contract; chuẩn hóa lỗi và `trace_id`, không expose full learner identity.
- Đánh dấu legacy `/api/quiz` và `/ai/api/quiz` deprecated; không xóa cho tới khi inventory xác nhận không còn consumer.
- Không thêm service, database, Kafka topic hoặc dependency mới cho các interface trên.

## 8. Test plan và ưu tiên backlog

### MUST HAVE

- Contract test cho assessment binding, ownership và publish rejection.
- Integration test thật cho SePay webhook → outbox → Kafka → enrollment.
- Versioned progress/completion/certificate consistency tests.
- Notification consumer idempotency và delivery-state tests.
- Q&A lesson/version entitlement và role matrix.
- Browser E2E qua Kong cho ba role.
- Accessibility và responsive gates cho critical journeys.
- Instructor learner report và admin support journey.
- Security tests cho refresh rotation, internal secret và direct-service boundary.

### SHOULD HAVE

- Instructor Q&A inbox.
- Course announcement một chiều.
- Notification preference cơ bản.
- Admin-assisted refund record.
- CSV learning report.
- Review/moderation runtime proof.

### OPTIONAL

- Learner bookmark/note.
- Transcript search.
- Reminder học tập đơn giản dựa trên inactivity.
- Limited content scheduling nếu pilot cho thấy nhu cầu.

### DEFER

- Product AI, reliability agent và multi-agent evaluation.
- MCP hoặc agent write/recovery.
- General community/social network.
- Advanced assessment types, proctoring và adaptive learning.
- SCORM/LTI/QTI/Open Badges.
- Recommendation, gamification, subscription/coupon/affiliate.
- Mobile native/offline/live classroom.
- Full observability/on-call platform và payout automation.

## 9. Assumptions đã khóa

- Capability map dùng đủ ba role `STUDENT`, `INSTRUCTOR`, `ADMIN`.
- AI/Agent không phải deliverable bắt buộc và không nằm trên critical path.
- Không tạo service, database, infrastructure stack hoặc dependency mới.
- Certificate dùng một generic template trong scope hiện tại; custom template được giữ tương thích nhưng rút khỏi product surface.
- Single-choice deterministic assessment đủ cho thesis LMS; không mở rộng question type trước pilot.
- Mọi runtime/migration test chỉ chạy trên target đã xác nhận local và disposable; không chạm database non-local hiện đang cấu hình.
- Không gọi NexEdu là LMS hoàn chỉnh cho tới khi Phase 5–7 exit gate có bằng chứng runtime và browser thực.
