# Plan 10 — Navigation và nghiệm thu tích hợp

**Trạng thái:** IMPLEMENTED · TECHNICAL ACCEPTANCE PASS · CLEANUP PASS · **Dependency:** Plans 02–09

## Checklist implementation

- [x] Creator Studio navigation dùng Content + Lộ trình và UI/API ngừng tạo mới Course/Skill; public catalog chính `/creator-paths` chỉ giới thiệu Lộ trình, còn `/courses` chuyển hướng giữ `q`/`returnTo`.
- [x] Public catalog chính `/creator-paths` chỉ giới thiệu Lộ trình Creator; `/courses` chuyển hướng giữ `q`/`returnTo`, còn Course/Skill detail trực tiếp và thư viện đã mua vẫn giữ nguyên.
- [x] Theo yêu cầu mới, Creator Studio không còn nhóm/link Course cũ, Skills cũ hoặc Bài nộp lịch sử và không còn dashboard count bài nộp; dữ liệu và các route lịch sử vẫn giữ nguyên.
- [x] Purchased library, Continue, direct links, order history và pending-order retry tiếp tục đúng nội dung/version.
- [x] Mở purchase additions riêng sau thời điểm manifest; không tự mở khóa nội dung mới.
- [x] Đánh giá permissions cho Creator pending/suspended, cross-author, no entitlement và owned content.
- [x] Kiểm tra compatibility phiên bản event/order bằng contract và consumer regressions.
- [x] Rà soát accessibility/responsive/error/retry trên các journey hiện có; desktop/mobile, bàn phím, player retry và upload retry đã có evidence.
- [x] Chốt thứ tự rollout consumer-producer và rollback/tắt purchase flag cho development feature.
- [x] Dọn fixture/artifact tạm do task tạo; giữ lịch sử test/evidence còn giá trị. Cleanup follow-up 2026-10-29 xóa hai fixture PDF/PNG, helper PDF tạm, snapshot/log MCP và Playwright last-run marker sau khi xác minh đúng từng target; giữ lại artifact Playwright lịch sử. Chi tiết ở Plan 03.

## Acceptance

- Technical journey Content video/text/PDF, practice, Path, free/paid, owned/mixed ownership, retry/refund chạy end-to-end.
- Course/Skill/Path/order/access/progress/certificate lịch sử giữ nguyên.
- Không bật production, provider money operation hoặc claim human validation.

## Rollout và rollback

1. Apply additive migrations và triển khai Course snapshot/catalog APIs trước.
2. Triển khai Learning manifest/grant/reconciliation handlers cùng Payment consumer, outbox, retry/DLQ và earnings handlers. Xác nhận consumer sẵn sàng nhận event version mới trước khi bật Payment producer.
3. Triển khai Creator Web navigation, catalog và checkout trong khi `PAYMENT_CREATOR_PATH_PURCHASE_ENABLED=false`.
4. Chỉ bật `PAYMENT_CREATOR_PATH_PURCHASE_ENABLED=true` sau khi Course, Learning và Payment owner checks cùng reconciliation đã sẵn sàng. Development còn cần `PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED=true` cho thanh toán có giá.

Rollback: đặt `PAYMENT_CREATOR_PATH_PURCHASE_ENABLED=false` và khởi động lại Payment service. Paid quote mới và tạo order mới bị chặn; quote miễn phí, đăng ký Learning, tiếp tục order đã tạo, webhook/outbox và cấp quyền cho giao dịch đã thanh toán tiếp tục hoạt động. Giữ Learning consumer và migration additive tương thích cho tới khi outbox/DLQ đã xử lý và reconciliation sạch; không gỡ consumer hoặc schema đang cần để hoàn tất giao dịch cũ.

Kill switch được đọc trong Payment service; thay đổi ENV cần restart service. Đây là cơ chế development, không phải production rollout authorization.

## Verification

- Chạy focused owner checks rồi regression integration; build/typecheck affected packages.
- Playwright MCP trên runtime development: desktop, 390px, keyboard, deep link, refresh, network errors/retry.
- Final code review đối chiếu Master Plan, API envelope/identity, DB ownership và migration/event compatibility.

## Bằng chứng runtime bổ sung — 2026-10-28

- Sidebar Creator hiển thị Content và Lộ trình Creator trong nhóm nội dung chính; Course cũ, Skills cũ và bài nộp cũ chỉ xuất hiện khi mở “Nội dung cũ”. Mở trực tiếp route Course cũ tự bung nhóm để chỉ ra mục đang dùng.
- Maintained Plan 09 Playwright E2E tiếp tục xác nhận trên `/creator/studio/learning-analytics`: Content và Lộ trình Creator hiện trong menu chính; nhóm “Nội dung cũ” mặc định thu gọn và link Course/Skills cũ không hiện cho đến khi mở nhóm.
- Playwright ở viewport 390px xác nhận menu mở/thu gọn được và không tạo tràn ngang; Web typecheck PASS.
- Playwright development bổ sung: trên `/creator/studio`, “Nội dung cũ” mặc định thu gọn; khi mở nhóm mới hiện ba route lịch sử. Direct route `/creator/studio/courses/create` và `/creator/studio/skills/create` chuyển sang `/creator/studio/contents/create`, không tạo fixture.
- Student chưa có enrollment bị chặn tại `/learn/{courseId}`; public slug của Content video đã archive trả 404 sau refresh. Chưa kiểm tra learner đã mua mở lại lịch sử qua purchased library/deep link.
- Regression checkpoint 2026-10-28: Course versioning/Creator Path 34/34, Learning enrollment/progress/completion/refund 84/84, Payment routes/webhook/refund 46/46 và `my-enrollments.test.ts` 4/4 PASS. Các suite bảo vệ version pinning, quyền truy cập bị thu hồi/không khả dụng, order và certificate lịch sử. Tại checkpoint đó, browser journey cho learner đã mua còn pending; follow-up ngay bên dưới đã xác nhận một tài khoản development.
- Playwright development follow-up tại checkpoint đầu: thư viện đã mua hiển thị 10 enrollment. Link Content đã archive khỏi marketplace vẫn mở reader; Course lịch sử có section SKILL mở đúng lesson, tiến độ 1/1 (100%) và transcript. Trang chứng chỉ trực tiếp của Course trả “Còn hiệu lực”. Pending-order retry, refund, deep link và quyền truy cập khác được kiểm tra trong final E2E bên dưới.
- Plan 10 Creator Path bundle/library follow-up 2026-10-28: maintained Playwright E2E `tests/e2e/creator/creator-path-bundle-checkout.spec.ts` PASS (1/1, 1.4m). Learner resumed the pending order from Order History without creating another order, paid once, navigated the two exact purchased Content versions in the reader, and resumed the first Content from “Khóa học của tôi”. Content added in a later Path revision stayed outside the purchase manifest, Learning returned 403, and the refreshed quote listed it as an additional charge. Shared Content registration did not duplicate enrollment or create a zero-value order. Synthetic full refund revoked only the paid order’s entitlement source; no provider API or real money was used.
- Plan 10 contract follow-up 2026-10-28: Course eligibility/path checks 67/67, Learning Path grant/access checks 71/71, Kafka event contract 8/8, Payment consumer/order checks 30/30, Web TypeScript and `git diff --check` PASS. At that checkpoint rollout ordering/rollback remained unchecked; the final follow-up below closes it. HUMAN VALIDATION PENDING.
- Plan 10 final follow-up 2026-10-28: Creator bundle/library E2E passed again (1/1, 1.8m) after pinning “Vào học ngay” to the enrolled Content version; it covered pending-order retry, one synthetic payment, exact-version forward/back navigation, Continue, later Path additions remaining locked, and refund source isolation. Analytics/FAQ E2E passed (1/1, 58.5s) after restarting the dev runtime to refresh its route manifest; sidebar checks confirmed Content/Lộ trình in the main navigation and legacy Course/Skill under the collapsed archive group. Payment Creator Path tests 9/9 cover the purchase kill switch, free registration while paid purchase is disabled, blocking an already-issued unused paid quote, and retrying an existing pending order after disabling purchases. Payment build and Web TypeScript pass. `PAYMENT_DEVELOPMENT_REFUND_CONFIRM_ENABLED` was restored to `false`; no provider API or real money was used. At this 2026-10-28 checkpoint, repository cleanup remained pending after deletion was blocked by automatic tool review; the 2026-10-29 cleanup follow-up below closes it. HUMAN VALIDATION PENDING.
- Public catalog follow-up 2026-10-29: `/creator-paths` is the canonical public catalog and fetches/renders published Creator Paths only; legacy `/courses` catalog requests redirect while preserving search/return intent. The page no longer calls Course discovery/category APIs or renders the Course/Skill grid and filters. Search, navigation and empty/error states describe Creator Paths. `/courses/{slug}` detail routes and the purchased library remain supported. `DiscoveryLayout.test.tsx` passed 2/2; Web TypeScript and `git diff --check` passed. Maintained Playwright UI E2E passed 1/1 (11.3s): it verified redirect/query preservation, interactive search, no Course/Skill cards or category filters, 390px layout without horizontal overflow, legacy Course and Skill detail URLs, and no page errors. Playwright MCP was unavailable because its shared browser instance was locked; the maintained E2E ran against the development runtime. HUMAN VALIDATION PENDING.
- Creator Studio history navigation amendment 2026-10-29: removed the “Nội dung cũ” sidebar group and all three legacy links; removed the historical submission count/card and its Learning queue request from the Studio home. Content and Path navigation plus current Q&A stay available. Existing legacy route handlers, data, purchased library, access, version and progress remain intact. `pnpm --filter web-client exec tsc --noEmit` passed; maintained Playwright E2E passed 1/1 (58.3s), confirming the history group/links and dashboard card are absent while Content/Path and the current Q&A workflow remain available. HUMAN VALIDATION PENDING.
- Cleanup follow-up 2026-10-29: removed only the identified task-generated PDF/PNG fixtures, empty temporary PDF helper tree, MCP snapshot/log generated during UI verification, and `test-results/.last-run.json`; confirmed those paths no longer exist. Other historical Playwright evidence remains untouched. HUMAN VALIDATION PENDING.
