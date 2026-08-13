# Phase 4 — Cleanup log

## Security hotfix 01 — Kong secret handling và local media boundary

Ngày thực hiện: 2026-08-13  
Findings: `SEC-001`, `SEC-002`, `MED-001`, `BLD-001`

### Before evidence

- Tracked Kong declarative config chứa JWT signing material dạng literal; local Docker mount trực tiếp file tracked.
- Local media wildcard key đi vào filesystem resolution mà không có canonical containment check.
- Public local GET/PUT chỉ kiểm storage mode; PUT raw buffer toàn request và không có cumulative size limit.
- Dependency graph trên máy thiếu link cục bộ nên root build/test dừng trước khi kiểm được source.

### Changes

- Chuyển `kong.yml` thành template, render `kong.local.yml`/`kong.production.yml` bị ignore từ environment; renderer dùng YAML-safe quoting và có `--check` không ghi file.
- Local Docker luôn render config trước khi start; production tiếp tục giữ wrapper script tương thích với deploy flow.
- Production media yêu cầu `MEDIA_STORAGE_PROVIDER` rõ ràng trong compose/example.
- Thêm canonical local storage-key resolver, reject absolute path, traversal, null byte, separator/segment không hợp lệ và bắt buộc resolved path nằm trong upload root.
- Local GET chỉ trả asset có `MediaAsset.status=UPLOADED`.
- Local PUT chỉ nhận key của asset `PENDING`, đúng local presigned state và chưa hết hạn.
- Raw PUT ghi theo stream, giới hạn 100 MB, đóng handle và xóa partial file khi lỗi/quá giới hạn; multipart temp được cleanup ở rejection path.
- Local-route guard dựa trên active provider thực tế thay vì suy luận lại từ environment.
- Thêm regression tests cho valid key, traversal/absolute key, unknown asset, expired target, oversized raw upload và active-provider route gate.
- Chạy `pnpm install --frozen-lockfile`; lockfile không đổi. Lifecycle script generate Prisma Client nhưng không chạy migration.

### Contract impact

- Giữ nguyên route, HTTP method và `ApiResponse<T>` shape.
- Public local upload URL vẫn là bearer capability, nhưng giờ capability phải khớp pending database state và expiry.
- Local file URL chỉ phục vụ asset đã upload; unknown/non-uploaded key trả 404.
- Production deploy phải khai báo `MEDIA_STORAGE_PROVIDER` và cung cấp `KONG_JWT_SECRET` qua environment file.

### Validation

Chi tiết ở `06-validation-report.md`.

### Rollback note

Không nên rollback riêng các containment/state/size checks vì sẽ mở lại P0. Nếu cần rollback ứng dụng khẩn cấp, vô hiệu hóa public local media routes hoặc dùng remote storage trước khi quay về image cũ. Rotation secret và Git-history rewrite là thao tác operations tách riêng, chưa được thực hiện bởi batch này.

### Remaining work

- Rotate JWT secret đồng bộ ở auth/Kong cho mọi environment có thể đã dùng giá trị cũ; xác minh token cũ bị từ chối.
- Quyết định có rewrite Git history hay không.
- Chạy Kong parse và auth-through-Gateway smoke trong deployment environment.

## Build hotfix 02 — Next.js server-action barrel boundary

Ngày thực hiện: 2026-08-13  
Finding: `BLD-002`

### Before evidence

- Sau environment repair, Next/Turbopack báo 177 errors vì `admin.ts` và `instructor.ts` vừa có `'use server'` vừa wildcard-export type và action modules.
- `instructor.ts` còn re-export `callApi`; static search không tìm thấy consumer của compatibility export này.

### Changes

- Bỏ `'use server'` khỏi hai barrel; các action module con vẫn giữ directive và chỉ export async functions.
- Giữ nguyên toàn bộ wildcard exports cho action/type public names đang có consumer.
- Bỏ `callApi` compatibility export không có consumer để không kéo server helper thường vào barrel dùng bởi Client Components.

### Validation và rollback

- Targeted ESLint hai barrel pass.
- Web production build pass, gồm TypeScript và 55 static pages.
- Root build pass 16/16; root test pass 13/13.
- Local `.next/dev/types` từng giữ route quiz đã xóa. Terminal policy không cho recursive delete, nên chỉ obsolete entries trong ignored generated cache được bỏ để mô phỏng clean CI; không có generated file trong diff.
- Có thể rollback hai barrel độc lập, nhưng sẽ tái tạo Next production build failure trên phiên bản hiện tại.

## Low-risk batch 03 — Smoke discovery, health contract và documentation truth

Ngày thực hiện: 2026-08-13  
Findings: `TST-001`, `API-001`, `DOC-001`, `DOC-002`, `DOC-003`

### Changes

- Thêm root `vitest.smoke.config.ts`, chỉ discover `tests/integration/**/*.test.ts`, chạy file tuần tự và đặt timeout rõ ràng.
- Chuẩn hóa learning/community/gateway health response theo `ApiResponse<T>`; giữ nguyên path và HTTP 200, truyền trace header ở hai service.
- Thêm learning health unit test.
- Bỏ screenshot TODO section không có asset.
- Viết lại toàn bộ claim AI quan trọng theo source: `ai-service` hiện chỉ submit/history/status cho session đã tồn tại; không có generator, provider call, context client hoặc frontend consumer.
- Sửa type minh họa `ApiResponse` trong master plan theo shared package (`code: number`, nullable data).

### Contract impact và rollback

- Health payload của learning/community thay từ `{status, service, port}` sang shared response envelope; path/status không đổi. Đây là contract normalization đã được smoke test kỳ vọng từ trước.
- Gateway health bổ sung `data` và `trace_id`; các field cũ vẫn giữ nguyên.
- Có thể rollback smoke/docs độc lập. Rollback health response sẽ làm smoke assertion và architecture rule lệch trở lại.

## Regression batch 04 — Payment trust boundary

Ngày thực hiện: 2026-08-13  
Finding: `TST-003`

### Coverage added

- Order creation bỏ qua `amount`, `price`, `paymentStatus` và `userId` do client gửi; dùng gateway identity và course-service price.
- VNPay checksum nhận bộ tham số nguyên vẹn và từ chối amount bị sửa với signature cũ.
- Payment success yêu cầu đồng thời response code và transaction status thành công.
- Invalid checksum/amount không update order và không enqueue outbox.
- Non-success transaction chuyển pending order sang failed nhưng không phát completed event.
- Duplicate callback trên completed order không update/enqueue lần hai.
- Successful completion update order và enqueue event trong cùng Prisma transaction callback; outbox failure được propagate để transaction rollback.
- Outbox dedupe dùng key theo order và reuse event đã tồn tại.

### Contract impact và rollback

- Không đổi production code hoặc public contract; batch chỉ thêm regression protection cho behavior hiện hữu.
- Có thể rollback test files độc lập, nhưng sẽ làm payment-critical paths mất coverage.

## Low-risk batch 05 — Dependencies, manifests and tracked hygiene

Ngày thực hiện: 2026-08-13  
Findings: `DEP-001`–`DEP-005`, `AST-001`, `HYG-001`, `HYG-002`

### Before evidence

- Notification executed Vitest without declaring it directly.
- Several services declared shared packages or Zod with no source/runtime consumer.
- Media initialized and closed a cache it never read or wrote.
- Six tracked public assets had no source, CSS, config or runtime consumer.

### Changes

- Added direct Vitest declarations/test coverage for notification and community.
- Removed only dependencies proven unused by static search and bootstrap review.
- Removed media's no-op cache lifecycle and its cache-Redis validation requirement.
- Updated the lockfile offline without downloads or lifecycle scripts.
- Deleted six unreferenced public assets.
- Kept version-spec differences whose locked resolutions are compatible.
- Kept local-only artifact cleanup as a workstation action because recursive deletion was rejected by the execution policy.

### Validation and rollback

- Affected services/packages build; community, learning, media and notification tests pass.
- Web production build passes after asset removal.
- Manifest/lock changes can be reverted per importer. Re-adding no-op dependencies is unnecessary unless a real consumer is introduced.

## Cleanup batch 06 — Frontend lint and React lifecycle correctness

Ngày thực hiện: 2026-08-13  
Finding: `WEB-001`

### Changes

- Replaced blocking explicit `any` usage with domain DTOs or `unknown` narrowing in audited admin/student flows.
- Added a small hydration subscription hook based on `useSyncExternalStore`.
- Replaced render-time ref/state and immediate effect-state patterns that violated current React lint rules.
- Added `scheduleTask` for cancellable deferred effect synchronization.
- Lazily initialized the Redux store and corrected watched-time state in the video player.
- Did not disable ESLint rules or alter backend API contracts.

### Validation and rollback

- Web TypeScript check passes.
- Root lint improved from 115 errors/238 warnings to 0 errors/238 warnings and exits 0.
- Web production build passes with all 55 static pages.
- Remaining warnings are non-blocking maintenance debt; rollback should be by feature area because the changes remove concrete lifecycle violations.

## Cleanup batch 07 — Shared exports and repository documentation

Ngày thực hiện: 2026-08-13  
Findings: `DEP-004`, `OPS-001`, documentation/handoff deliverables

### Changes

- Reduced `@lms/db-prisma` to its consumed retry helper.
- Removed unused legacy Express guard/middleware exports from `@lms/types`; retained live response, auth context, order, payment and enrollment contracts.
- Added active/historical document indexes under `plan/` and `ideas/`.
- Added script safety/caller documentation and the final state report.

### Validation and rollback

- Shared packages and direct consumer builds pass; final root build/test/lint pass.
- Static search found no deleted export consumers.
- No schema or migration file changed.
