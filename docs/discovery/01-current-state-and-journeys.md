# Current State, Capability & User Journey Audit

**Baseline:** 2026-08-19 · `HEAD e68ec45`

> **Historical snapshot notice:** tài liệu này mô tả pre-Phase-1 state. Phase 1 đã `CLOSED` tại `HEAD 0f40953`; các claim về role escalation, entitlement/media bypass, fake/dead product surfaces, CI/Kong contract và certificate issuance trigger phải được đối chiếu với [Phase 1 closeout](../phases/phase-01/README.md#144-closeout-evidence-và-finding-registry). Live Phase 2/3 reconciliation nằm trong [Phase 2 plan](../phases/phase-02/README.md) và [Phase 3 plan](../phases/phase-03/README.md).

## 1. System map thực tế

```text
Browser
  └─ Next.js web-client (64 page routes, 30 server-action modules)
       └─ Kong :8000 — JWT + x-user-id/x-user-role
            ├─ Auth :3001          auth_db
            ├─ Course :3002        course_db
            ├─ Payment :3003       payment_db
            ├─ Media :3004         media_db
            ├─ Notification :3005  notification_db
            └─ Learning :3006      learning_db + Assessment module

Payment DB ─outbox─> payment.order.completed
  ├─ Learning consumer ─transaction─> Enrollment + outbox
  │    └─ learning.enrollment.created
  │         ├─ Course consumer -> enrollmentCount projection
  │         └─ Notification consumer -> notification/email
  └─ Payment consumer -> InstructorEarning
```

Không còn `community-service` hoặc `ai-service` độc lập trong workspace. Kong vẫn giữ compatibility route `/ai` trỏ tới Learning. Kong không có `/community` hay `/qa`.

## 2. Capability map

| Domain | Intended | Implemented từ source | Observed | Mức sẵn sàng | Quyết định |
|---|---|---|---|---|---|
| Authentication | Credentials, account/session management | Register/login/refresh/logout; admin role/status/password; support | Build/test pass; auth runtime không chạy | PARTIAL | IMPROVE |
| OAuth, OTP, email verification, password reset | UI/product copy gợi ý account recovery | Không có model/route/provider; forgot-password form không submit | Page build được | MISSING | REMOVE UI promise trước, thiết kế lại sau |
| Instructor onboarding | Student nộp hồ sơ, admin duyệt | Full request flow tồn tại; đồng thời có `become-educator` tự nâng role | Chưa quan sát runtime | CONTRADICTED | REPLACE dual path bằng một state machine |
| Course discovery | Public catalog/category/detail/review | Có public routes, pagination/search/cache | Gateway 502 vì upstream không chạy | IMPLEMENTED, NOT OBSERVED | KEEP/IMPROVE |
| Course authoring | Course/chapter/lesson/media/publish | CRUD rộng; hai đường set PUBLISHED; lesson chỉ `UPLOAD/YOUTUBE` + optional content | Build pass | PARTIAL | REPLACE lifecycle |
| Media | Direct upload, YouTube, reads | Local/S3/Cloudinary abstraction; presign/confirm/read/delete | Unit tests pass; provider runtime chưa quan sát | PARTIAL / unsafe boundary | IMPROVE |
| Free enrollment | Idempotent enrollment | Sync create + enrollment outbox | Unit/integration logic tests pass; DB runtime chưa quan sát | IMPLEMENTED | KEEP/IMPROVE race handling |
| Paid enrollment | VNPay → order → event → enrollment | Amount/checksum/state checks, transactional outbox, retry/DLQ | Unit tests pass; sandbox flow chưa quan sát | IMPLEMENTED, NOT E2E OBSERVED | KEEP |
| Learning/player | Enrolled learner đọc curriculum, resume/progress | Curriculum fetch, progress upsert, complete lesson | Source có access/lifecycle gaps | PARTIAL | REPLACE critical policies |
| Assessment | Session, submit, history, pass status | Submit/history/status cho session có sẵn; không có creator; chỉ lưu aggregate | 19 unit tests pass; không có UI | PARTIAL / unreachable | REPLACE data model/lifecycle |
| Completion/certificate | Deterministic course completion | Certificate issue trong completeLesson, final quiz hard gate | Source chứng minh trigger thiếu; runtime chưa quan sát | BROKEN CORE | REPLACE |
| Reviews | Enrolled-completed learner review | Create/list/admin flag/delete | Chưa quan sát runtime | PARTIAL | KEEP after completion fix |
| Q&A theo course/lesson | Student hỏi, instructor trả lời/accept/upvote | UI + server actions đầy đủ; backend/gateway đã xóa | Gateway 404 | BROKEN | PRODUCT_CORE; re-scope và restore |
| Community feed | Social feed, comments/reactions/moderation | UI + actions còn; backend/gateway đã xóa | Gateway 404 | BROKEN / non-core | REMOVE khỏi core navigation; defer |
| Notification | In-app/email payment/enrollment/system | Event consumer, list/read/admin/internal endpoints | Unit tests pass; SMTP/Kafka runtime chưa quan sát | PARTIAL | KEEP/IMPROVE delivery evidence |
| Earnings/payout | Revenue share và instructor payout | Earning/payout/profile/admin transitions | Unit tests pass; reservation model sai boundary | UNSAFE | REPLACE payout allocation |
| Admin operations | Users/courses/reviews/orders/audit/DLQ/config/support | Nhiều endpoint/UI tồn tại | Build pass; runtime chưa quan sát | PARTIAL | KEEP only operational essentials |
| Observability | Trace, audit, health, failure ops | `trace_id`, logger, audit models, DLQ UIs rời rạc | Static evidence only | PARTIAL | IMPROVE |

## 3. Actor journeys

### 3.1 Visitor

| Journey | Hiện tại | Failure/ambiguity | Target outcome |
|---|---|---|---|
| Discover → course detail | Route/UI/API tồn tại | Runtime upstream chưa được xác minh; public page copy rộng hơn capability | Catalog usable, accurate availability, no dead CTA |
| Register | Credentials-only, cấp token ngay | Không verify email; account status lifecycle mỏng | Clear active/pending status và recovery path |
| Forgot password | Form tĩnh | Nút tạo cảm giác thành công nhưng không có action | Hoặc flow thật, hoặc bỏ CTA |
| Certificate verification | Route page đòi action auth-context | Không có public verification contract rõ | Verify by certificate number without exposing PII |

### 3.2 Student

Core journey intended:

```text
Login → Enroll/Pay → Access curriculum → Learn/resume
      → Complete required lessons → Submit assessment
      → Completion decision → Certificate → Review/Q&A
```

Current breakpoints:

1. Status `BANNED/SUSPENDED` không được kiểm tra trong login/refresh.
2. `getLearnData` không dừng khi enrollment check false; paid curriculum/content có thể trả về.
3. Public media read by lesson/id không liên kết entitlement.
4. Progress chấp nhận time/progress thiếu giới hạn và có thể complete không cần evidence threshold.
5. Assessment session không có creator; UI assessment không tồn tại.
6. Certificate chỉ được xét khi lesson vừa complete; pass assessment sau cùng không kích hoạt cấp.
7. Q&A pages/action gọi route 404.

Kết luận: **không có student golden path hoàn chỉnh** ở current state.

### 3.3 Instructor

| Stage | Current behavior | Blocker/risk |
|---|---|---|
| Apply | Hồ sơ + admin approve/reject tồn tại | Bị vô hiệu hóa về policy bởi direct self-upgrade endpoint |
| Create course | Course draft/category/certificate template UI rộng | Authoring page rất lớn; autosave variables không hoạt động; lifecycle không rõ |
| Build curriculum | Chapter/lesson CRUD | Không lesson type/domain completion policy; no lesson reorder contract; counters dễ drift |
| Upload | Presigned/local/YouTube | Không verify ownership của course/lesson; 100 MB cap, không resumable/transcode |
| Publish | Dedicated publish + generic update status | Hai semantics khác nhau; text-only lesson có thể biến mất khỏi published catalog |
| Support learner | Q&A UI | Backend/gateway 404 |
| Revenue | Earnings/payout UI/API | Payout không sở hữu tập earning được reserve |

### 3.4 Admin/operator

Admin có breadth lớn nhưng operational depth chưa đủ: user/status, instructor request, categories, courses, reviews, orders, payouts, audit log, configs, support và DLQ đều có UI/endpoint ở mức khác nhau. Những thiếu sót chính là reconciliation payment-enrollment-certificate, state transition enforcement, metrics/alerting, runbook, CI và runtime smoke environment.

## 4. Journey consistency và UX

### 4.1 Dead or misleading surfaces

- `/community`, `/dashboard/qa`, `/qa/[id]`, `/instructor/qa`, `/admin/community` build thành page nhưng gateway trả 404.
- `/forgot-password`, `/settings` và Profile Security mô phỏng save/change password bằng local state hoặc timer.
- Hai surface `/settings` và `/profile` chồng chéo, semantics khác nhau.
- Navigation vẫn quảng bá Community như capability chính.
- Frontend có 90 Client Components và không có test; 238 lint warnings cho thấy state/action surface đang vượt quality capacity.

### 4.2 Error/loading/empty states

Global và một số route có loading/error boundary tốt. Tuy nhiên error copy thường nhắc trực tiếp “service đang chạy”, lộ kiến trúc nội bộ cho end user; optimistic notification read không rollback; dead services thường biến thành empty/error generic thay vì capability-disabled state.

### 4.3 Accessibility và responsive

Không có browser/a11y runtime audit nên không claim WCAG. Static evidence cho thấy nhiều semantic buttons/labels và responsive grids, nhưng còn labels không `htmlFor`, `<img>` thay `next/image`, large client pages, hook dependency warnings và copy mojibake xuất hiện trong PowerShell rendering cần xác minh encoding/browser trước khi kết luận UI thực tế.

## 5. Scope recommendation

### PRODUCT_CORE

- Auth/session/recovery tối thiểu an toàn.
- Catalog và course detail.
- Instructor approval + versioned course authoring.
- Media ingest/playback có entitlement.
- Free/paid enrollment.
- Learning progress, assessment, completion, certificate.
- Course/lesson Q&A tối giản.
- Payment, earning/payout integrity, support và reconciliation ops.

### PRODUCT_SUPPORTING

- Reviews, categories, notification, instructor public profile, audit/DLQ UI.

### DEFER

- General community feed, gamification, recommendation/personalization, advanced analytics, multiple AI assistants, MCP exposure.

### REMOVE/OUT_OF_SCOPE từ current surface

- UI giả lập save/change-password/forgot-password.
- General Community navigation cho tới khi scope được phê duyệt.
- OAuth/OTP/GitHub sign-in claims nếu chưa có product requirement và threat model.

## 6. Product/Edu delta audit — evidence và kết luận

Delta pass này không mở lại technical audit. Nó kiểm tra từng capability theo chuỗi `UI → server action → Gateway/API → source → schema → tests → runtime`, sau đó mới so với product expectation và external research.

| Loại kết luận | Ý nghĩa trong tài liệu này | Ví dụ |
|---|---|---|
| **Repository-confirmed problem** | Có evidence từ source/schema/test/runtime; được phép tạo finding | Assessment không có creator/UI; player không render transcript/caption |
| **Research-derived opportunity** | Có user problem hợp lý nhưng repository chưa chứng minh nhu cầu/tần suất | Notes/bookmark, course clone, spaced reminders |
| **Inference / validation needed** | Cần analytics, interview, browser/runtime hoặc support data | Learner bỏ học ở bước nào; video upload fail bao nhiêu; instructor mất bao lâu để author |

Kết luận chính:

1. Student có thể discover, enroll và resume ở mức source, nhưng **không thể hoàn tất golden path đáng tin cậy** vì assessment không khởi tạo được, completion/certificate sai trigger và Q&A chết.
2. Instructor có thể tạo một course video/text đơn giản và bấm publish, nhưng workflow chưa đủ an toàn/hiệu quả để duy trì course: autosave/reorder/transcript UI/upload recovery/versioning/assessment authoring còn thiếu hoặc không nối end-to-end.
3. Admin có nhiều màn hình theo service, nhưng chưa có support case view và bounded command cho paid-without-access, completion/certificate, refund hay regrade.
4. Product đang quảng bá AI chat/quiz/personalization trước khi có user-facing AI flow; trong khi transcript pipeline có thật lại chưa tạo value cho learner.

## 7. Student journey delta

| Bước | User goal | Current capability | Gap/blocker và recovery | Mobile/accessibility/notification | AI opportunity | Decision |
|---|---|---|---|---|---|---|
| Discover | Tìm course phù hợp | Search, category, price, rating, level, sort, pagination có UI/API | Chưa có measurement về zero-result/query quality; recommendation chưa có evidence cần thiết | Responsive grid tĩnh; chưa browser/a11y audit | Không cần AI; cải thiện search telemetry trước | **KEEP/MEASURE** |
| Course Detail | Biết học gì, cho ai, điều kiện hoàn thành | Curriculum, instructor, level, duration, price, review | Không có learning outcomes, prerequisites/completion policy, language/caption availability; copy hứa certificate/Q&A dù flow hỏng | Không công bố accessibility của media | AI có thể draft metadata/outcomes cho instructor, không tự xác nhận quality | **IMPROVE P2** |
| Login/Register | Vào hệ thống rồi tiếp tục intent cũ | Credentials flow hoạt động ở source | Enroll CTA đẩy `/login`; login/register luôn về dashboard/home, làm mất course intent; recovery giả | Error có; email ownership/recovery thiếu | Không dùng AI | **IMPROVE P2** |
| Enroll/Pay | Nhận access rõ ràng | Free enroll; VNPay order/continue/retry/history | Paid return luôn về order list; completed order có link Learn, nhưng pending entitlement không có trạng thái/SLO giải thích rõ | Notification có payment/enrollment, delivery evidence còn thiếu | Incident summary chỉ cho support sau deterministic correlate | **KEEP/IMPROVE** |
| Start | Mở bài phù hợp đầu tiên | `/learn/:courseId` chọn lesson đầu/last lesson | Entitlement bypass P0; empty/published curriculum state chưa đáng tin | Loading/error có nhưng có copy lộ service | Không dùng AI | **FIX CORE** |
| Learn | Xem video/text và lưu vị trí | Native video, YouTube embed, speed, 15s progress sync, text content | Manual complete bypass policy; YouTube không có watched evidence; no resource/download model | Không có caption `<track>`, transcript panel hoặc audio description contract | Lesson summary chỉ sau content grounding | **FIX CORE** |
| Resume/Navigate | Tiếp tục đúng nơi, thấy tiến độ | My Courses, last accessed, in-progress/first-incomplete heuristic, previous/next, chapter progress | Resume heuristic có nhưng version/history không ổn định khi curriculum đổi | Keyboard/help tồn tại; chưa có focus/browser validation | Progress explanation có thể assist later | **KEEP + VERSION** |
| Interact | Hỏi đúng lesson/course | Full Q&A UI/action | Gateway/backend 404; dead end ngay trong player | Notification Q&A không có | Draft/summarize sau khi Q&A thật và consent/moderation có | **RESTORE MINIMAL** |
| Practice | Tự kiểm tra và luyện tập | Không có learner UI/action tạo quiz | `AssessmentSession` chỉ là residue có submit/history/status; không có creator/definition | Không có autosave/offline/timeout recovery UI | Grounded practice generation là value cao sau AssessmentVersion | **BUILD CORE** |
| Assessment | Làm bài theo rule đã biết | Submit service chấm MCQ session sẵn có | Instructor không author/configure/preview; student không start; final quiz hard-required; answer evidence không persist | Không có accessible assessment UI | Draft câu hỏi/explanation, human approve; không AI-own score | **REPLACE CORE** |
| Result/Review | Hiểu đúng/sai và cải thiện | Submit response trả transient per-answer result/explanation | History chỉ summary; refresh mất item review; không có review policy, retry limit, regrade/appeal | Notification result không có | Wrong-answer explanation grounded, clearly labelled, after deterministic grading | **BUILD CORE** |
| Complete | Biết còn thiếu gì | Progress percent theo lesson count | Mutable denominator; final quiz bắt buộc; evaluator chỉ chạy từ completeLesson | Không có completion checklist/remediation state | AI có thể diễn giải evidence, không quyết định completion | **REPLACE CORE** |
| Certificate | Nhận/chia sẻ/verify credential | My certificates + printable page | Trigger thiếu; certificate read cần auth; name lấy từ viewer state; no revoke/supersede/public verify | Printable nhưng chưa accessibility/identity verification audit | Không dùng AI | **REPLACE CORE** |
| Learning History | Xem course/order/certificate đã học | Courses, orders, certificates tách page | Không có unified timeline/attempt history; completion label có thể sai | Notification link tồn tại một phần | Study suggestion later, dựa trên consent + valid evidence | **SIMPLIFY/IMPROVE** |

### Cross-cutting learner states

- Loading/error/empty state có breadth khá tốt, nhưng core command chưa có deterministic pending/retry/remediation language.
- Notification nên ưu tiên payment→entitlement, assessment result và completion/certificate; không build campaign/reminder engine trước khi delivery evidence đúng.
- Notes, bookmark, wishlist, social recommendation và gamification là **research-derived opportunities**, không phải MVP blocker. Chỉ reconsider sau usage interviews/analytics.
- Course transcript search là opportunity hợp lý vì source đã có transcript segments, nhưng chỉ sau khi transcript/caption learner delivery đúng và access-controlled.

## 8. Instructor journey delta

| Bước | Current capability | Gap/manual work | Recovery/feedback | Decision |
|---|---|---|---|---|
| Become Instructor | Application + admin approve/reject | Direct self-upgrade phá lifecycle | Hai state machine mâu thuẫn | **REPLACE P0** |
| Create Course | Hai route create/new, tạo title rồi vào wizard | Duplicate entry; chưa có audience/outcome/template/clone | Draft record có, nhưng form recovery yếu | **CONSOLIDATE** |
| Metadata | Title/category/level/description/price/thumbnail/certificate template | Không có learning outcomes, target learner, prerequisites, language/accessibility disclosure | Manual save; login/session loss có thể mất form edits | **IMPROVE PRODUCT CORE** |
| Curriculum | Chapter/lesson CRUD; backend có chapter reorder endpoint | Wizard không gọi reorder; không có lesson reorder, multi-select/bulk edit/copy | Delete có confirm nhưng published-history safety thiếu | **BUILD MINIMUM REORDER; DEFER BULK/CLONE** |
| Lesson types | Video upload, YouTube, text field | `sourceType` chỉ mô tả video source; không có typed Video/Article/Resource/Assessment và required/optional policy | Text/video coexist semantics mơ hồ | **MODEL IN PHASE 2** |
| Media | Presign/confirm/external; direct upload | Single `fetch`, no progress/resume/retry; 100 MB; provider state khác nhau | Error toast, không có persisted upload/processing queue UI | **DECIDE STRATEGY; BUILD BOUNDED RECOVERY** |
| Transcript/subtitle | Model, jobs, multi-provider STT worker, manual/retry actions | Các actions không có consumer UI; learner không thấy caption/transcript; `AUTO_CONTEXT` không phải verbatim transcript | Worker state có nhưng product recovery/QA không có | **INTEGRATE; DO NOT REBUILD PIPELINE** |
| Assessment | Không có authoring surface/definition model | Không cấu hình optional/required, pass rule, attempts, feedback; không preview | Không có publish blocker cụ thể cho assessment | **BUILD AFTER VERSION MODEL** |
| Preview | Instructor detail preview video/text tồn tại | Không preview assessment/caption/completion; preview không chứng minh learner entitlement state | Không có preview-as-learner contract | **IMPROVE** |
| Publish | Guard + dedicated command + generic status mutation | Semantics mâu thuẫn; checks chỉ lesson/thumbnail/price | Blocker message có một phần | **ONE ATOMIC COMMAND** |
| Manage learners | Dashboard count/earnings aggregates | Không có learner roster/progress detail, announcements hoặc safe intervention | Không thấy “stuck learner” evidence | **MINIMAL PROGRESS VIEW P3; announcements DEFER** |
| Q&A | Instructor Q&A UI | Backend 404 | Không thể trả lời learner | **RESTORE MINIMAL** |
| Analytics | Earnings/order/enrollment aggregates | Không có lesson engagement, completion funnel, assessment item quality | Không có metric definitions/sample size | **DEFER ADVANCED; DEFINE CORE FUNNEL IN PHASE 3** |
| Update/Maintain/Archive | Mutable update/delete/status | Không version, no change impact/diff, no maintenance queue | Existing learners có thể bị đổi lịch sử | **VERSION BEFORE SCALE** |

`autoSaveTimerRef`, `pendingAutoSave`, `updateCurriculumOrderAction` và transcript actions chỉ xuất hiện ở declaration/action modules, không được nối vào wizard UI. Vì vậy không được mô tả authoring là “autosave/reorder/transcript-ready”.

## 9. Admin/support delta

| Case | Evidence hiện có | Điều operator chưa làm được an toàn | MVP support capability |
|---|---|---|---|
| User/account/instructor | User status/role, request, Auth audit | Một canonical approve/override lifecycle; revoke active session có policy | Search + reasoned transition + audit |
| Course moderation | Course status/list/reviews | Xem publish validation/evidence snapshot; reasoned reject/unpublish without rewriting history | Moderation decision + reason + version |
| Payment/enrollment | Order detail/events, Learning DLQ retry | Một case view chứng minh paid→enrolled; retry từ known fact; refund policy | Correlated read model + bounded reconcile command |
| Completion/certificate | Certificate list phía learner; internal completion reads | Tìm “eligible but missing”, re-evaluate idempotently, revoke/supersede | Completion case view + deterministic evaluate/reissue policy |
| Assessment dispute | Aggregate session history | Xem answer/grading evidence, regrade append-only, apply accommodation | Attempt evidence + audited regrade/override policy |
| Support ticket | Ticket/reply/status | Link ticket với user/order/course/enrollment/certificate evidence | Case links, SLA/owner, no raw DB guessing |
| Incident investigation | Per-service audit/order/DLQ pages | Correlate một journey và biết action nào safe | Evidence timeline + authorized commands + audit |

Admin không cần arbitrary “edit database” hoặc unrestricted impersonation. Manual override chỉ hợp lệ khi command typed, reason bắt buộc, precondition rõ, idempotent khi cần và tạo audit evidence.

## 10. Course/media/assessment product policy đề xuất

### Course hierarchy và lesson policy

```text
Course
  └─ CourseVersion
       ├─ Sections (ordered)
       │    └─ Lessons (ordered, typed, required/optional, completionPolicy)
       ├─ Resources (course/lesson scoped, access class)
       ├─ Assessments (optional by default; explicitly required by completion policy)
       └─ Outcomes + completion rule
```

- MVP lesson types: **VIDEO**, **ARTICLE/TEXT**, **RESOURCE/LINK**, **ASSESSMENT**. YouTube là source của VIDEO, không phải lesson type.
- Assessment là optional. Final assessment chỉ bắt buộc khi published CourseVersion khai báo như vậy; không hard-code cho mọi course.
- Question Bank không bắt buộc cho MVP. AssessmentVersion có item snapshots đủ cho authoring/replay ban đầu; bank/reuse/QTI import để **DEFER**.
- Required/optional phải explicit ở LessonVersion. Completion không đếm mọi row một cách mặc định.
- Prerequisite nâng cao/conditional path để **DEFER**; Phase 2 chỉ cần ordered navigation và optional simple sequential gate nếu product owner chứng minh use case.
- Publish yêu cầu: metadata tối thiểu + outcomes, ít nhất một required learner-visible lesson, valid content/resource references, completion rule satisfiable, assessment/version hợp lệ nếu required, accessibility readiness theo media policy.
- Published version immutable. Update tạo draft/diff; learner enrollment pin version; archive không xóa evidence.

### Media lifecycle

```text
upload intent → transfer progress → verify → process → READY
                                      └→ FAILED → retry/replace
READY → attach to draft lesson → authorized playback
```

- Không mặc định build video platform/HLS. Trước hết đo file size, upload failure và playback QoE; chọn YouTube-only, managed progressive download hoặc HLS theo evidence/cost.
- Dù chọn strategy nào, prerecorded video có lời nói phải có caption đồng bộ hoặc equivalent media policy trước pilot; transcript text không tự động thay thế caption.
- `AUTO_CONTEXT` phải luôn được gắn nhãn AI context, không được đưa cho learner như transcript verbatim.

### Assessment lifecycle

```text
author draft → configure → preview → publish immutable version
learner start → autosave answer → submit idempotently → grade deterministically
→ review/feedback → retry (policy) → append-only regrade/appeal
```

- MVP ưu tiên objective MCQ/short deterministic type nhỏ; không cần full question bank hay AI free-text grading.
- Wrong-answer feedback và review timing là policy của AssessmentVersion; answer/evidence phải persist.
- Practice quiz có thể không ảnh hưởng completion; final assessment chỉ ảnh hưởng khi course policy yêu cầu.

## 11. Capability decisions sau research

| Candidate | User problem | Evidence class | Decision |
|---|---|---|---|
| Resume/progress/completion checklist | Learner không biết tiếp tục/thiếu gì | Repo-confirmed partial + official LMS pattern | **BUILD/IMPROVE CORE** |
| Assessment review/feedback/retry | Learner không thể học từ sai lầm | Repo-confirmed missing + learning research | **BUILD CORE** |
| Transcript/caption | Video inaccessible, khó tra cứu | Repo-confirmed integration gap + WCAG | **BUILD CORE from existing pipeline** |
| Minimal Q&A | Learner bị block theo lesson | Repo-confirmed dead surface | **RESTORE CORE, small scope** |
| Learning outcomes | Visitor/instructor thiếu contract “học được gì” | Repo-confirmed model/UI gap + instructional-design guidance | **BUILD in version foundation** |
| Notes/bookmark | Giảm friction tự học | Research-derived; no usage evidence | **DEFER** |
| Wishlist/recommendation/personalization | Discovery/retention | No NexEdu evidence; current AI marketing only | **DEFER/REMOVE PROMISE** |
| Question Bank/QTI | Reuse/import assessment | Valuable at scale, not needed for first deterministic assessment | **DEFER** |
| Course clone/content library | Authoring reuse | No frequency/time-on-task evidence | **DEFER; reconsider after analytics/interviews** |
| General Community | Social engagement | Dead surface; high moderation/privacy scope | **REMOVE/DEFER** |
| LTI/SCORM/standards integration | External ecosystem | No institutional integration requirement | **REJECT for MVP; revisit on customer evidence** |
| Open Badges/portable credential | Credential portability | Certificate truth itself not ready | **DEFER; keep public verify/revoke minimal** |

Research anchors: [Moodle activity completion](https://docs.moodle.org/405/en/Activity_completion), [Moodle quiz review/attempt settings](https://docs.moodle.org/500/en/Quiz_settings), [Open edX course building blocks](https://docs.openedx.org/en/latest/educators/references/course_content_development.html), [Open edX instructional design/outcomes](https://docs.openedx.org/en/open-release-redwood.master/educators/concepts/instructional_design/id_instructional_design_overview.html), [WCAG prerecorded captions](https://www.w3.org/WAI/WCAG22/Understanding/captions-prerecorded), [1EdTech QTI](https://www.1edtech.org/standards/qti/index), [LTI](https://standards.1edtech.org/lti/specifications/core/lti-spec1p3p1) và [Open Badges verification](https://standards.1edtech.org/open-badges/specifications/standards/v3p0/cert).

## 12. Remaining unknowns và validation plan

Repository không thể trả lời:

- activation/funnel: search→detail→login→enroll→first lesson;
- learner dropout point, weekly return, completion time, assessment retry behavior;
- upload size distribution, failure rate, processing latency, playback QoE/device mix;
- time-on-task của instructor cho một course và frequency của clone/bulk edit;
- support volume theo paid-without-access, certificate, account recovery, refund;
- accessibility conformance qua keyboard/screen reader/browser thật;
- AI willingness-to-pay, accepted proposal rate, edit distance và actual learning lift.

Validation trước khi nâng các inference thành backlog:

1. Instrument golden funnel và core failure reasons, không thu thập content/PII thừa.
2. 5–8 task-based interviews mỗi actor; đo task completion/time/error thay vì hỏi feature wishlist.
3. Browser/mobile/a11y audit với seeded course có video, text, transcript và assessment.
4. Pilot deterministic practice/feedback trước; AI variant chỉ A/B/offline evaluate sau khi có baseline.
5. Review support tickets và incident cases để chọn bounded admin commands; không mở generic DB override.

### Stop-condition answers

- **Student hoàn thành core journey?** Không, do assessment/completion/certificate và Q&A.
- **Instructor tạo/publish/manage end-to-end?** Chỉ course video/text đơn giản; không có assessment và safe update/maintenance lifecycle.
- **Credible Edu MVP cần gì?** Truthful catalog; versioned typed course; accessible media; enroll/learn/resume; practice/assessment feedback; deterministic completion/certificate; minimal Q&A; support casework.
- **AI tạo value thật ở đâu?** Draft/restructure authoring artifacts, transcript/caption cleanup, grounded practice/explanation và evidence summarization—sau deterministic substrate.
- **AI không dùng ở đâu?** Authorization, payment/enrollment, score, completion, certificate eligibility, finance và historical evidence.
- **Roadmap cũ còn đúng?** Reliability-first đúng, nhưng cần đưa Product Core contract/accessibility/assessment usability vào Phase 1–3 rõ hơn và xếp AI product theo user value, tách khỏi thesis agent.
