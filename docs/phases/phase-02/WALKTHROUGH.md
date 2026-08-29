# Phase 2 — Implementation walkthrough

> **Trạng thái walkthrough:** `IMPLEMENTED — migration/runtime Exit Gate pending`
> **Code baseline kiểm tra:** 2026-08-20 · `HEAD 2328cdd` + working tree hiện tại
> **Plan gốc:** [README.md](./README.md)

## 1. Kết quả đã xây dựng

Phase 2 đã chuyển domain học tập từ dữ liệu mutable sang definition và evidence có version:

```text
Course identity
  └─ CourseVersion (immutable published snapshot)
       ├─ SectionVersion → LessonVersion
       ├─ CoursePromise
       └─ CompletionPolicy

Order/Enrollment ──pin──> CourseVersion
Enrollment + LessonVersion ──> resume state + completion evidence
Enrollment + AssessmentVersion ──> attempt + answer + grading decision
Policy + evidence ──> CompletionDecision ──> Certificate
```

Các contract chính nằm tại:

- `packages/types/src/phase2.ts`: Course Promise, completion policy và event payload dùng chung.
- `services/course-service/src/course/course-version.service.ts`: sole publish command, fingerprint và immutable snapshot.
- `services/learning-service/src/learning/completion.service.ts`: evaluator/reconciler và certificate issuance.
- `services/learning-service/src/assessment/assessment-attempt.service.ts`: attempt lifecycle có version.
- ADR-006 đến ADR-009 trong `docs/decisions/`.

## 2. Publish và versioned read

Instructor publish bằng một command. Command này:

1. validate Course Promise và completion policy;
2. yêu cầu video có transcript verbatim `READY + APPROVED`;
3. tạo fingerprint deterministic;
4. trả lại version cũ nếu retry cùng snapshot;
5. retire active version cũ và tạo `CourseVersion` mới trong transaction serializable;
6. copy transcript đã duyệt sang đúng `LessonVersion`;
7. public/internal read trả active immutable version, không lấy curriculum mutable làm learner truth.

Generic course update không thể đổi trực tiếp sang `PUBLISHED`. Public course detail hiển thị outcomes, target learner, workload, prerequisites, completion và accessibility summary từ active version.

## 3. Enrollment pinning

- Free enrollment lấy `activeVersionId` từ Course service và ghi `Enrollment.courseVersionId`.
- Payment order pin version ngay lúc tạo order; payment-completed event bắt buộc có `course_version_id`.
- Learning consumer từ chối event thiếu version thay vì tự gán `v1` hoặc active version mới.
- `learning.enrollment.created` mang version sang projection `EnrollmentSignal` của Course service để transcript entitlement không đọc nhầm version.
- Instructor/admin preview có thể dùng active version; learner chỉ đọc version đã pin.

## 4. Learning evidence và completion

Resume và completion đã được tách:

- `LessonResumeState` là mutable cursor phục vụ tiếp tục xem.
- `LessonCompletionEvidence` là append-only evidence, bind enrollment và lesson version.
- VIDEO upload dùng watch threshold; ARTICLE/YouTube dùng explicit acknowledgement.
- Client không còn quyền gửi boolean để tự quyết định completion.
- `CompletionDecision` snapshot policy, evidence, missing requirements và evaluator version.
- Mỗi thay đổi lesson/assessment evidence đều gọi reconciler; cùng fingerprint không sinh quyết định hoặc certificate trùng.

UI learner dùng version DTO, hiển thị checklist/missing requirements và không dùng phần trăm làm certificate truth.

## 5. Assessment lifecycle

Assessment mới có definition/version/item, attempt, persisted answer revision và grading decision:

- owner/admin author và publish immutable assessment version;
- learner chỉ start assessment đã bind vào pinned CourseVersion;
- answer autosave dùng optimistic revision;
- submit transition có compare-and-set, deterministic grading và idempotent reread;
- refresh khôi phục attempt đang làm và answers;
- retry tuân thủ attempt limit/retry delay;
- regrade tạo grading evidence mới, không sửa quyết định cũ.

Legacy `AssessmentSession` không được nối lại làm canonical runtime.

## 6. Certificate, media và transcript

- Certificate bind duy nhất với `CompletionDecision`, có `ISSUED`, `REVOKED`, `SUPERSEDED`.
- Recipient name được lấy qua Auth internal API; public verify chỉ trả tên đã mask và không trả email/userId/raw evidence.
- Upload lesson lưu canonical `mediaAssetId`; delivery URL chỉ mint sau authorization.
- S3 dùng presigned URL. Local development dùng HMAC-signed URL có expiry để `<video>` phát được mà không cần Bearer header.
- Learner transcript query bắt buộc đúng `lessonVersionId`, đúng enrollment projection và chỉ chọn approved verbatim artifact; `AUTO_CONTEXT` không bao giờ được learner-deliverable.

## 7. Migration và backfill artifacts

Đã tạo additive migrations cho Course, Learning, Payment, Auth và Notification. Ba backfill script mặc định chạy `DRY_RUN`:

```powershell
pnpm --filter @lms/course-service backfill:phase2
pnpm --filter @lms/learning-service backfill:phase2
pnpm --filter @lms/payment-service backfill:phase2
```

Chỉ khi đã chọn disposable/shared target và có approval riêng mới dùng `--apply`. Course backfill:

- tạo `LEGACY_PARTIAL` CourseVersion khi dữ liệu đủ điều kiện;
- quarantine course không có required lesson hoặc video chưa có transcript approved;
- pin legacy `EnrollmentSignal` vào published version khả dụng;
- xuất counts, quarantine reasons và checksum.

Learning backfill pin enrollment theo version read, chuyển legacy progress thành `LEGACY_PARTIAL` evidence và xuất checksum. Payment backfill không đoán historical version từ active version hiện tại: nó thống kê/checksum mọi order chưa pin và, khi được duyệt `--apply`, expire các order `PENDING` không thể chứng minh version để người dùng checkout lại an toàn; order lịch sử được quarantine để audit. Migrations/backfills chưa được chạy trong lần thực hiện này theo quy tắc repository.

## 8. Evidence hiện có

Quality gate toàn repository đã chạy lại trên working tree ngày 2026-08-20 và pass: `pnpm test`, `pnpm build`, `pnpm test:architecture`, `pnpm lint`, `pnpm prisma:generate:all`, `git diff --check`. Lint có `0 errors`; 227 warnings hiện hữu vẫn là technical debt, không được tính là bằng chứng browser/runtime.

## 9. Điều kiện còn thiếu để Phase 2 được `CLOSED`

Phase 2 chưa được phép đóng chỉ bằng compile/unit test. Còn bắt buộc:

1. approve disposable database target;
2. chạy migrations theo thứ tự và lưu migration status;
3. chạy dry-run, review quarantine, sau đó approve/apply backfill;
4. đối chiếu counts/checksums và historical pinned-version replay;
5. dọn process/container cũ; chạy `pnpm docker:up` để start Kafka KRaft và Kong, rồi `pnpm docker:health` để xác nhận healthy;
6. start tuần tự từng service thật sự cần cho scenario, chạy API/Kafka smoke qua Kong trên stack đã migrate;
7. cleanup bằng `pnpm docker:down` và `pnpm dev:kill-ports` trước bước tiếp theo;
8. diễn tập rollback application + additive-schema compatibility;
9. ghi reviewer sign-off và cập nhật finding registry.

Cho đến khi các bước trên có evidence, trạng thái đúng là `IMPLEMENTED — EXIT GATE PENDING`, không phải `CLOSED`. Không dùng lại ZooKeeper/Kafka UI hoặc workflow start toàn bộ process; mọi verification phải theo Global Working Rule và không chạy đồng thời workload nặng.
