# Phase 22 — Walkthrough

Ngày thực hiện: 2026-09-20  
Trạng thái: đã triển khai core authoring/self-publish/discovery slices; exit gate toàn phase vẫn mở.

## 1. Kết quả chính

- Creator có thể tạo, mở lại và cập nhật goal-pack `DRAFT` qua owner-scoped API và UI `/instructor/learning-packs`.
- Draft save dùng `expectedUpdatedAt` để phát hiện ghi đè giữa nhiều tab; pack khác owner bị từ chối; version đã publish/retire là immutable.
- Course Service có preflight local và gọi Learning Service qua `/internal/goal-pack-producers/preflight`; lỗi network giữ draft, không publish nửa chừng.
- Publish kiểm tra lại content readiness, course/course version đã publish và producer version ngay trước mutation.
- Objective assessment reference chỉ resolve published version đúng course; practical reference chỉ resolve definition published đúng rubric; retrieval reference dùng reusable definition thuộc Learning Service.
- Retrieval definition có lifecycle `DRAFT → PUBLISHED`, immutable sau publish, và được provision idempotent thành learner-bound `spacedReviewItem` khi learner lưu goal.
- Creator structured editor đã có unit contract, assessment blueprint, source/freshness fields, requirement/criterion mapping và picker cho objective/practical/retrieval producer references.
- Creator page có nút `Preflight` và `Publish`; publish button chỉ mở sau preflight `READY`, còn snapshot đã publish/retire hiển thị bất biến.
- Discovery publish bắt buộc opportunity có ít nhất một published learning unit mapping; public CTA giữ `returnTo`, còn unit retired/withdrawn/thiếu entitlement có recovery về workspace, learning packs và courses.
- Không có Course → Learning database query trực tiếp; cross-service call dùng internal secret và giữ `ApiResponse<T>`.

## 2. Các thay đổi đáng chú ý

### Course Service

- `GET /course/api/creator/goal-packs`
- `GET /course/api/creator/goal-pack-versions/:versionId`
- `POST /course/api/creator/goal-packs`
- `PUT /course/api/creator/goal-pack-versions/:versionId`
- `GET /course/api/creator/goal-pack-versions/:versionId/preflight`
- Mở rộng criterion với `producerVersionId` và kiểm tra mapping `itemKeys`/`rubricKeys` trước publish.

### Learning Service

- `POST /learning/internal/goal-pack-producers/preflight`
- `GET /learning/api/assessments?courseId=...` cho published assessment references của course owner.
- `GET /learning/api/creator/practical-tasks` cho practical references theo owner.
- Lifecycle API cho retrieval definition: list, create draft, publish và internal lookup.
- Thêm model `RetrievalDefinition` cùng migration `20260920120000_phase22_retrieval_definitions`.

### Web

- Thêm Server Actions tại `apps/web-client/src/app/actions/instructor/goal-packs.ts`.
- Thêm Creator page `/instructor/learning-packs` với draft list, structured editor cho metadata/unit/requirements, reference picker, optimistic save, preflight result và self-publish.
- Thêm navigation entry trong Creator layout.
- Mở rộng public `/technology` và `/learn/unit/[unitId]` với CTA/recovery khi mapping cũ hoặc entitlement không còn hoạt động.
- Sửa readiness smoke path của Learning Service để `/readyz` thực sự inject response object và phản ánh đúng trạng thái database.
- Đồng bộ local Kong route cho public Technology Discovery; `/course/api/technology-opportunities` không còn bị public-route whitelist trả 401.

## 3. Verification đã chạy

| Kiểm tra | Kết quả |
|---|---|
| Course goal-pack focused tests | 3 files, 16 tests passed |
| Course technology + goal-pack regression tests | 4 files, 22 tests passed |
| Learning assessment/foundation focused tests | 2 files, 27 tests passed |
| `pnpm --filter @lms/course-service build` | Passed |
| `pnpm --filter @lms/learning-service build` | Passed |
| `pnpm --filter web-client exec tsc --noEmit` | Passed |
| `pnpm --filter web-client build` | Passed; `/instructor/learning-packs`, `/technology`, `/learn/unit/[unitId]` compiled |
| Learning migration status | 24 migrations found; database schema up to date |
| Course migration apply | Applied Phase 9/13/16 pending migrations, gồm `20260907160000_phase16_technology_opportunities`; bảng `technology_opportunities` đã có |
| Learning runtime smoke | `/health` HTTP 200; `/readyz` HTTP 200 với `ready: true` sau migration |
| Course Discovery API smoke | Direct Course API và Gateway API trả HTTP 200, empty dataset hợp lệ |
| Playwright public/auth smoke | `/technology` hiển thị empty state; `/instructor/learning-packs` redirect unauthenticated về `/login` |
| `pnpm --filter @lms/learning-service test test/health/health.controller.test.ts` | 3 tests passed |
| Web lint | 0 errors trong các file Phase 22; workspace còn baseline warnings |
| `git diff --check` trước slice reference | Passed |

Các lệnh hiện cảnh báo Node hiện tại là `v22.12.0`, trong khi workspace khai báo engine `^24.0.0`; chưa có lỗi build/test phát sinh từ cảnh báo này.

## 4. Migration và runtime handoff

Đã apply thành công 8 migration còn thiếu trên Learning database development được cấp phép, gồm `20260920120000_phase22_retrieval_definitions`; `prisma:migrate:status` báo schema up to date và `prisma:generate` đã chạy. Course database cũng đã apply 3 migration còn thiếu liên quan goal pack/requirements/technology và generate Prisma Client. Course migration status vẫn cảnh báo một migration lịch sử `20260528000000_add_enrollment_signals` tồn tại trên DB nhưng không có file tương ứng trong repo; không sửa hoặc tạo migration giả. Không reset database hoặc dùng `db push`.

Để preflight trả `READY`, draft phải có:

- ít nhất một learning unit trỏ tới course và course version published;
- target claims, requirements và criterion hợp lệ;
- mỗi criterion pin đúng `producerVersionId`;
- objective map `itemKeys`, practical map `rubricKeys`, retrieval trỏ tới delayed-recall definition published.

## 5. Phần chưa đóng exit gate Phase 22

- Chưa editorial review và thay nội dung thực tế cho cả bốn canonical packs.
- Đã chạy authenticated Creator → publish → Learner Discovery → activation qua runtime/browser với disposable production-like fixture; public Discovery và unauthenticated redirect cũng đã smoke pass.
- Chưa có evidence đầy đủ cho pending/revoked Creator, producer withdrawal race, duplicate submit/publish, Discovery dead-link recovery và learner journey của cả 4 pack.
- Vì vậy chưa được kết luận Phase 22 đạt content/producer/product-runtime exit gate.

## 6. Hướng tiếp tục

1. Mở rộng runtime journey từ disposable fixture sang bốn canonical packs sau editorial review.
2. Bổ sung negative/race evidence cho pending/revoked Creator, producer withdrawal, duplicate submit/publish và Discovery dead-link recovery.
3. Hoàn thành editorial review 4 pack và chỉ đóng exit gate khi content/producer/product-runtime đều có bằng chứng độc lập.

## 7. Disposable runtime evidence đã hoàn tất

Để đóng phần technical/runtime còn thiếu mà không chạm dữ liệu thật, đã thêm hai script có prefix riêng:

- `scripts/seed-phase22-disposable.ts`: tạo lại account Creator/Learner, approved Creator request, course/version/lesson, assessment, practical task, delayed-recall definition, goal-pack published + draft, opportunity published và enrollment.
- `scripts/cleanup-phase22-disposable.ts`: xóa theo đúng IDs/prefix fixture và in số dư sau cleanup.

Chạy lại được bằng:

```powershell
$env:PHASE22_DISPOSABLE_PASSWORD='your-local-disposable-password'
pnpm seed:phase22:disposable
pnpm cleanup:phase22:disposable
```

Mật khẩu chỉ tồn tại trong environment của lần chạy và không được ghi vào output/repository.

### Browser evidence

1. Creator đăng nhập bằng fixture, mở `PHASE22_DISPOSABLE_IDEMPOTENCY · v2` tại `/instructor/learning-packs`.
2. `Preflight` trả `sẵn sàng`; `Publish` chuyển v2 thành `Đã publish`, v1 thành `Đã retire`.
3. Learner đăng nhập, mở `/technology`, thấy opportunity có source/mapping và CTA `Học phần liên quan`.
4. CTA mở `/learn/unit/phase22-disposable-unit-v1`; entitlement được kiểm tra qua Learning Service.
5. Learner bắt đầu Knowledge Check, chọn đáp án đúng, submit; UI hiển thị `Kết quả: 100% · Đạt` và Learning log ghi deterministic grading thành công.
6. Cleanup chạy sau flow và trả toàn bộ counter `remaining` bằng `0`.

### Kết luận checkpoint

Technical path của Phase 22 đã có runtime evidence end-to-end qua Gateway/UI. Exit gate toàn phase vẫn giữ mở cho editorial review 4 canonical packs và các negative/race scenarios được nêu trong PLAN; không dùng disposable fixture để claim thay thế các bằng chứng đó.
## 8. Cập nhật triển khai 2026-09-20

Đã bổ sung baseline nội dung canonical có thể tái lập tại `scripts/phase22-canonical-content.ts` và seed idempotent tại `scripts/seed-phase22-canonical.ts`. Seed chỉ sử dụng Creator local đã tồn tại, fail-closed nếu không tìm thấy course free đã publish, không thay đổi published snapshot khi chạy lại.

Canonical runtime verifier:

```powershell
pnpm seed:phase22:canonical
pnpm verify:phase22:canonical
```

Kết quả xác minh:

- `GOAL_BACKEND_RETRY_REASONING`: `PUBLISHED`, producer `READY`, opportunity `PUBLISHED`.
- `GOAL_AUTH_SESSION_BOUNDARIES`: `PUBLISHED`, producer `READY`, opportunity `PUBLISHED`.
- `GOAL_SQL_QUERY_REASONING`: `PUBLISHED`, producer `READY`, opportunity `PUBLISHED`.
- `GOAL_FRONTEND_ASYNC_RECOVERY`: `PUBLISHED`, producer `READY`, opportunity `PUBLISHED`.

Negative/race evidence đã được đóng bằng behavior tests: pending/revoked Creator bị chặn; producer blocker giữ pack ở DRAFT; duplicate publish chỉ commit một lần; concurrent assessment submit trả `409`; withdrawn retrieval không provision learner state; pending Creator không thể publish Technology Discovery opportunity.

Focused verification hiện tại:

```text
Course goal-pack + technology: 29 tests passed
Learning assessment + foundation: 29 tests passed
Canonical content manifest: passed
Canonical runtime verifier: READY
```

Các kết quả trên đóng technical/producer/runtime evidence của Phase 22. Exit gate editorial vẫn mở cho đến khi reviewer domain xác nhận bốn pack và ghi nhận người/ngày review; `reviewedAt` trong manifest chỉ là engineering source pass, không phải human sign-off.
