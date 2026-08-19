# Phase 3 — Golden journeys walkthrough

> **Trạng thái walkthrough:** `IMPLEMENTED — dependency and runtime Exit Gates open`
> **Code baseline kiểm tra:** 2026-08-20 · `HEAD 2328cdd` + working tree hiện tại
> **Plan gốc:** [README.md](./README.md)

Walkthrough này ghi đúng live implementation. Nó không tuyên bố Phase 3 đã `CLOSED`, vì Phase 2 migration gate và runtime/browser/a11y/SLO evidence vẫn còn mở.

## 1. Visitor journey

Đã có credential recovery thật:

- forgot-password luôn trả public response cùng hình dạng để chống email enumeration;
- reset token lưu hash, có expiry, single-use và chống concurrent reuse;
- Auth chuyển token qua internal-secret route tới Notification; Notification chỉ cho phép template reset cố định và gửi qua SMTP đã cấu hình;
- reset thành công revoke refresh/session hiện tại;
- `/forgot-password` và `/reset-password` có loading, validation, invalid/expired/used và success state.

Public course detail đọc active CourseVersion và hiển thị Course Promise, không suy diễn outcomes/completion từ legacy counters.

Phần còn thiếu để close journey: browser test register/recover/login/return-intent và evidence cho delivery failure/redaction trên disposable stack.

## 2. Instructor journey

Workspace hiện hỗ trợ:

- typed VIDEO/ARTICLE authoring;
- chapter và lesson reorder bằng nút keyboard-accessible;
- assessment MCQ author/publish và bind required assessment vào CourseVersion;
- upload progress thật qua XHR, tối đa ba lần retry với re-presign;
- transcript load/manual/retry/review approve/reject;
- publish blocker yêu cầu Course Promise, required content/policy và approved transcript;
- publish retry/double submit idempotent theo source fingerprint.

Metadata draft của instructor hiện có `Course.draftRevision`, optimistic compare-and-set qua `expectedRevision`, autosave debounce 1,5 giây, local unsaved recovery và explicit two-tab/server conflict. Khi revision lệch, UI không ghi đè mà yêu cầu khôi phục local hoặc tải bản server mới nhất. Curriculum/lesson mutation vốn ghi ngay qua command riêng và vẫn giữ explicit save cho nội dung dài; browser two-tab evidence còn nằm ở Exit Gate.

## 3. Student learning journey

Learner flow hiện chạy trên pinned version:

1. load curriculum từ `Enrollment.courseVersionId`;
2. resume theo `LessonVersion`;
3. Media service mint authorized delivery URL;
4. player gửi watched position; server tự kiểm tra threshold;
5. ARTICLE/YouTube yêu cầu acknowledgement;
6. approved transcript của đúng lesson version hiển thị theo timestamp;
7. completion checklist đọc canonical evidence/decision;
8. assessment restore answers, submit deterministic, hiển thị feedback và retry policy;
9. completion reconciler issue certificate idempotently;
10. public certificate verify trả payload tối thiểu và masked identity.

Không có fallback sang current mutable curriculum hoặc client completion boolean.

## 4. Q&A và notification

Minimal Q&A đã được khôi phục trong Learning:

- enrolled learner tạo/list question theo course/lesson;
- question pin `courseVersionId`;
- instructor chỉ answer course do mình sở hữu;
- admin moderation có bounded input;
- Q&A được embed trực tiếp trong lesson page; không phục hồi Community feed/upvote/reputation.

Learning ghi canonical Q&A event vào cùng transaction/outbox với domain mutation: câu hỏi mới thông báo instructor và câu trả lời của instructor thông báo chủ câu hỏi. Notification service consume Q&A/completion/certificate events, dedupe bằng `eventId` và dùng allowlisted deep links. Notification delivery không quyết định hoặc rollback domain fact.

Phần còn thiếu để close: browser actor-matrix/moderation/deep-link evidence trên stack đã migrate.

## 5. Admin/support cases

Owner service đã có ba deterministic command nền tảng:

- reconcile paid-without-enrollment;
- reevaluate eligible-without-certificate;
- regrade assessment dispute trên immutable assessment version.

Command yêu cầu reason, actor, idempotency key, kiểm tra precondition và ghi `SupportActionAudit`. Không có command `mark paid`, `force complete`, arbitrary score/status edit hay raw DB editor.

Admin Support hiện có evidence snapshot/timeline từ Learning, link sang payment evidence và UI `preview → execute → reload evidence` cho cả ba case. Route dùng `AdminGuard`; actor lấy từ trusted gateway context, browser không được gửi/giả `actorId`. Mọi command vẫn yêu cầu reason + idempotency key và ghi `SupportActionAudit`.

P3-11 đã có implementation foundation; closeout vẫn cần actor-matrix/browser proof trên stack đã migrate và xác nhận timeline không lộ answer key/PII ngoài scope.

## 6. Payment pending journey

Order pin CourseVersion; payment-completed event bắt buộc mang version; Learning consumer tạo enrollment idempotently và không fallback. Existing payment return/order pages vẫn cần browser proof cho các state:

- payment confirmed nhưng entitlement pending;
- bounded polling/retry;
- terminal failure/new order;
- escalation kèm correlation ID;
- pilot SLO payment→entitlement.

Do chưa có timing report, PAY-001 mới ở mức containment, chưa close.

## 7. Verification đã có và evidence còn thiếu

Quality gate toàn repository đã pass trên working tree ngày 2026-08-20: test, production build, architecture contracts, lint (`0 errors`, 227 warnings), Prisma generate và diff check. Đây là compile/unit/contract evidence; chưa có quyền cài browser package, chưa có disposable migrated target và chưa chạy production/shared migrations.

Các Exit Gate còn mở:

- Phase 2 migration/backfill/checksum/rollback evidence;
- Playwright hoặc browser runner tương đương được approve và chạy qua Kong;
- bốn actor golden paths với trace/screenshot;
- automated a11y + manual keyboard/screen-reader audit ở 360×800, 768×1024, 1280×800;
- P3-D9 timing report: 99% payment→entitlement và eligible→certificate trong 60 giây;
- browser proof cho instructor autosave/local recovery/two-tab conflict;
- browser actor-matrix và redaction proof cho admin evidence/command workflow.

## 8. Kết luận closeout

Các core foundation và actor workflows trong scope đã được implement, nhưng Phase 3 chưa “done done” vì thiếu migrated runtime/browser/a11y/SLO evidence. Trạng thái đúng là `IMPLEMENTED — EXIT GATES OPEN`. Không được mở Phase 4 implementation cho đến khi các residual trên được xử lý hoặc chính thức re-scope bằng decision record; Phase 4 plan chỉ được lập ở trạng thái dependency-locked.
