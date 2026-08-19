# Domain Model & Business Rules Audit

## 1. Domain ownership hiện tại

| Service | Aggregate/model owner | Boundary assessment |
|---|---|---|
| Auth | User, RefreshToken, InstructorRequest, SupportTicket, AuditLog, SystemConfig | Hợp lý, nhưng role/status transition chưa thống nhất |
| Course | Course, Category, Chapter, Lesson, Review, Transcript, CertificateTemplate, InstructorProfile | Quá nhiều mutable learning-definition state; thiếu version boundary |
| Learning | Enrollment, LessonProgress, Certificate, AssessmentSession, Outbox, FailedEvent | Đúng nơi cho learner state và assessment; model evidence chưa đủ |
| Payment | Order, provider transaction, OrderEvent, Earning, Payout, PayoutProfile, Outbox | Payment ownership hợp lý; payout-to-earning allocation thiếu |
| Media | MediaAsset | Boundary nhỏ, nhưng entitlement phụ thuộc Course/Learning chưa được thiết kế |
| Notification | Notification | Hợp lý cho delivery/read model; event semantics còn hẹp |

Không phát hiện service đọc database của service khác. Internal HTTP và Kafka đang là cross-service mechanism chính.

## 2. Lifecycle hiện tại và invariant bị thiếu

### 2.1 User/account/instructor

```text
User.role: STUDENT → INSTRUCTOR → ADMIN
User.status: ACTIVE | SUSPENDED | BANNED
InstructorRequest: PENDING → APPROVED | REJECTED
```

Vấn đề:

- Login và refresh không enforce `User.status`.
- `POST /become-educator` cho STUDENT tự đổi role thành INSTRUCTOR, trong khi InstructorRequest đòi admin duyệt.
- Role và request state có thể mâu thuẫn; không có invariant “INSTRUCTOR iff approved/currently authorized”.
- Register active ngay; không có email ownership/recovery lifecycle.

Target rules:

- Chỉ một command cấp quyền instructor, xuất phát từ APPROVED request hoặc admin override có audit reason.
- Mọi token mint/refresh phải kiểm tra account status.
- Role transition là explicit state machine; không nhận role/userId từ client.
- Recovery/email verification là capability độc lập, không để UI giả lập.

### 2.2 Course/curriculum

Current:

```text
Course: DRAFT | PUBLISHED | ARCHIVED
Chapter/Lesson: mutable isPublished boolean
Lesson.sourceType: UPLOAD | YOUTUBE
```

Invariants thiếu hoặc bị phá:

- Generic update có thể set `PUBLISHED`, khác semantics dedicated publish.
- Publish guard đếm lesson nhưng publish chỉ bật lesson có `videoUrl`; text-only course có thể pass guard rồi không có lesson visible.
- Chapter delete cascade lessons nhưng không cập nhật `totalLessons/totalDuration`.
- Lesson create/delete và counter update không cùng transaction.
- Published content vẫn mutable/deleteable; ARCHIVED course có thể bị delete dù Learning còn enrollment/progress/certificate.
- Không có `required`, prerequisite, completion policy, release policy hay content revision.
- `totalLessons` mutable được dùng như nguồn sự thật cho completion.

Target aggregate:

```text
Course (stable identity, owner, commercial metadata)
  ├─ CourseVersion (DRAFT → PUBLISHED → RETIRED; immutable after publish)
  │    ├─ SectionVersion (order)
  │    └─ LessonVersion (type, required, completionPolicy, order, contentRef)
  └─ nextDraftVersion
```

Rules:

- Một Course có tối đa một working draft và một active published version.
- CourseVersion chứa learner-facing outcomes/requirements; LessonVersion có type, required/optional và completionPolicy explicit.
- Publish là một command duy nhất, transactionally validates a complete snapshot.
- Published version immutable; edits tạo draft mới.
- Enrollment pin `courseVersionId`; migration sang version mới là explicit policy.
- Counter chỉ là projection; completion dùng set required lesson IDs của pinned version.
- Không hard-delete course/version có learner evidence; archive/retire và retention policy.

### 2.3 Media

Current `MediaAsset` đi qua `PENDING → UPLOADED`, còn `PROCESSED/FAILED` gần như không có worker lifecycle. Asset giữ `courseId/lessonId` nhưng upload không xác minh owner; read endpoint không xác minh enrollment. S3 private URL được sinh lúc confirm và lưu như URL lâu dài dù chữ ký hết hạn.

Target rules:

- `MediaAsset` sở hữu immutable storage key; delivery URL được mint on demand sau authorization, không persist signed URL.
- Upload intent phải chứa resource owner/purpose và authorization evidence.
- `PENDING → UPLOADED → VERIFIED → READY | FAILED | QUARANTINED` với checksum, actual size/MIME và processing metadata.
- Course/Lesson chỉ tham chiếu asset `READY`; delete là detach/retention flow, không xóa vật lý trước khi reference được xử lý.
- Transcript phân biệt `VERBATIM_TRANSCRIPT`/caption với `AI_CONTEXT`; source, language, timed segments, confidence, review status và provenance là part of readiness. `AI_CONTEXT` không được hiển thị như lời nói thật trong video.
- Prerecorded instructional video phải có approved caption hoặc documented equivalent-media exception trước accessible pilot; learner delivery phải qua cùng entitlement boundary.
- Video strategy cần chọn rõ: YouTube-only, managed object + progressive download, hay HLS/transcode. Không hứa large-video experience trước quyết định này.

### 2.4 Enrollment/payment

Paid happy path hiện có nền tảng đúng:

```text
Order PENDING
  → verified SePay webhook
  → Order COMPLETED + OrderEvent + Outbox (same transaction)
  → payment.order.completed
  → Learning Enrollment + Outbox (same transaction)
  → learning.enrollment.created
```

Đã có unique constraints/order idempotency và consumer retry/DLQ. Các gap còn lại:

- Không có reconciliation state xác nhận Order COMPLETED đã dẫn đến Enrollment/Earning/Notification.
- `Course.enrollmentCount` là eventual projection; không dùng làm financial/entitlement truth.
- Refund enum tồn tại nhưng không có command/lifecycle và effect lên enrollment/earning.
- Free enrollment precheck + create có race có thể thành generic conflict/500.

Target invariants:

- `Order COMPLETED` là immutable payment fact; correction/refund là event/state mới, không rewrite history.
- Mỗi paid order tạo tối đa một enrollment và một earning allocation.
- Reconciliation phát hiện missing/duplicate/orphan, không tự ý sửa nếu policy chưa duyệt.
- Entitlement source of truth thuộc Learning Enrollment, không thuộc Course counters hay Media metadata.

### 2.5 Earnings/payout

Current flow reserve earnings bằng đổi mọi selected row `AVAILABLE → PENDING`, nhưng `Payout` không lưu relation tới các row đó. Khi có nhiều payout đang mở, admin transition một payout có thể consume/release earnings thuộc payout khác.

Target model:

```text
InstructorEarning (immutable earning fact)
PayoutRequest (REQUESTED → APPROVED → PROCESSING → PAID | REJECTED | FAILED)
PayoutAllocation (payoutId, earningId, allocatedAmount, unique constraints)
PayoutSettlement (provider/bank reference, evidence, timestamps)
```

Rules:

- Allocation và request cùng transaction.
- Một earning amount không được allocate vượt available balance.
- Transition matrix enforced server-side; terminal states immutable.
- PAID cần settlement reference và audit actor.
- Bank account là sensitive data: encrypt/tokenize, redact logs/API, retention/access audit.

### 2.6 Assessment

Current `AssessmentSession` lưu `questions JSON`, `correctData JSON`, status và aggregate score. Không có API create session, item answer persistence, immutable assessment version hay grading evidence.

Target minimal model:

```text
Assessment (stable identity, course/lesson scope)
  └─ AssessmentVersion (immutable rubric, pass rule, item snapshots)
       └─ AssessmentAttempt (learner, version, status, timing)
            ├─ AttemptAnswer (item snapshot id, submitted value)
            └─ GradingDecision (rule/model version, score, evidence, supersedes?)
```

Không bắt buộc xây question bank ở phase đầu. Item snapshot trong version đủ để:

- tái hiện attempt lịch sử;
- giải thích score;
- regrade có kiểm soát;
- so sánh deterministic/single-agent/multi-agent trên cùng ground truth.

Assessment là optional ở course level. Practice assessment có thể không tham gia completion; final assessment chỉ required khi immutable CourseVersion completion policy khai báo. Rule phải nêu attempt limit, review/feedback timing, retry và pass score; không hard-code một final quiz cho mọi course.

Attempt state:

```text
CREATED → IN_PROGRESS → SUBMITTED → GRADED
   └──────────────────────────────→ EXPIRED
GRADED → REGRADED (append-only decision; không ghi đè evidence cũ)
```

Submit phải dùng conditional transition/idempotency key để ngăn double-submit race.

### 2.7 Progress/completion/certificate

Current:

- `LessonProgress` unique theo `(userId, lessonId)` và chứa denormalized `courseId`.
- Completion đếm completed progress so với mutable `Course.totalLessons`.
- Final assessment luôn required.
- Certificate chỉ được xét trong command complete lesson.

Target policy:

```text
Enrollment(courseVersionId)
  + required LessonCompletion evidence
  + required AssessmentOutcome evidence
  → CompletionDecision(policyVersion, evidence snapshot)
  → Certificate(completionDecisionId, status)
```

Rules:

- Lesson progress phải thuộc enrollment + pinned version + published lesson.
- Input clamp/validate; completion event có policy theo lesson type (video threshold, article acknowledgement, assessment pass...).
- Completion evaluator chỉ dùng assessment outcome khi published course policy yêu cầu; course không có assessment vẫn có thể complete nếu thỏa các evidence required khác.
- Completion evaluator được gọi từ mọi relevant event: lesson completed, assessment graded/regraded, enrollment reconciled, version migration.
- Evaluator idempotent và có scheduled reconciliation.
- Certificate `ISSUED | REVOKED | SUPERSEDED`; certificate number public-verifiable nhưng response tối thiểu PII.
- Certificate issuance không phụ thuộc thứ tự “lesson cuối” hay “quiz cuối”.

## 3. Failure-mode matrix

| Failure | Current reaction | Rủi ro | Target behavior |
|---|---|---|---|
| Kafka unavailable sau payment | Outbox retry | Tốt, nhưng failed row cứ retry dài hạn, thiếu alert/reconcile | Alert + bounded operational state + replay command |
| Duplicate payment event | Unique enrollment/earning | Phần lớn idempotent | Contract test + reconciliation |
| Course service unavailable khi enroll | Free/paid paths có behavior khác | User có thể trả tiền dựa snapshot đã cũ hoặc free enroll fail | Explicit availability/price snapshot policy |
| Learning unavailable sau paid callback | Outbox giữ event | Entitlement delayed, user không biết | Pending entitlement UI + SLO + reconcile |
| Assessment unavailable | Certificate blocked | Error reason string mismatch làm mất explanation | Typed reason, retryable/non-retryable distinction |
| Curriculum đổi sau enrollment | Denominator thay đổi | Progress/completion lịch sử không ổn định | Pin version + migration policy |
| Media upload confirm trước object tồn tại | Remote có thể mark UPLOADED | Broken content | Verify object/checksum before READY |
| Signed media URL hết hạn | URL stored trong DB chết | Playback failure | Mint delivery URL on demand |
| Concurrent payout | PENDING earnings không gắn payout | Sai tiền | Allocation relation + transaction lock |
| Concurrent assessment submit | Read-then-update | Divergent responses/history | Conditional state transition |
| Certificate create race | Unique conflict thành 500 | User sees failure despite possible issuance | Idempotent upsert + read-after-conflict |
| Service runtime chưa bật | Gateway 502 | UI generic/service-name errors | Readiness, graceful capability state, runbook |

## 4. Data migration principles cho target state

Đây là planning, không phải lệnh migration:

1. Additive schema trước; backfill deterministic; dual-read có thời hạn; cutover; mới retire fields cũ.
2. Snapshot published curriculum hiện tại thành `CourseVersion v1`; enrollment hiện hữu pin v1.
3. Legacy AssessmentSession chỉ migrate khi đủ evidence; session aggregate-only phải gắn `evidenceQuality=LEGACY_PARTIAL`, không giả tạo answers.
4. Recompute projection (`totalLessons`, enrollmentCount) từ owner facts; không dùng projection làm backfill truth.
5. Payout đang PENDING cần freeze/manual reconcile trước khi thêm allocation.
6. Mọi migration cần dry run, counts/checksums, rollback path và không chạy nếu chưa được user phê duyệt.
