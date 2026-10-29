# Plan 08 — Báo giá và thanh toán Lộ trình một lần

**Trạng thái:** IMPLEMENTED · TECHNICAL ACCEPTANCE PASS · **Dependency:** 07

## Checklist implementation

- [x] Payment lấy Path snapshot/price từ Course và owned Content từ Learning server-side.
- [x] Quote hiển thị giá gross, đã sở hữu, tổng còn lại và expiration; client không đặt giá.
- [x] Additive Order product type + line items + immutable manifest/pricing/commercial policy snapshot.
- [x] Không tạo Course giả; order legacy DTO, event và consumer tiếp tục xử lý.
- [x] Kiểm tra quote staleness/expiry trước tạo order; giữ snapshot khi order đã tạo.
- [x] Versioned multi-line completion event qua outbox, retry và DLQ.
- [x] UI chờ Learning xác nhận toàn bộ entitlement; reconciliation khi paid nhưng cấp quyền lỗi.
- [x] Full refund v1 thu hồi theo source order; earning đúng một lần trên actual collected amount.

## Acceptance

- Một sandbox checkout mở đủ Content; duplicate webhook/retry hội tụ; không duplicate earning.
- Expired/stale quote được tính lại và yêu cầu xác nhận; pending order giữ contract legacy.
- Refund không ảnh hưởng entitlement của nguồn khác.

## Verification

- Payment quote/order/event/refund tests, Learning consumer tests, Kong API contract.
- Sandbox development only; không gửi tiền thật hoặc gọi provider settlement.

## Runtime evidence

- 2026-10-28 initial checkpoint: quote Path server-side cho một Content trả phí là 1.000đ; order `CREATOR_PATH` chuyển `PENDING`, Order History giữ đúng loại sản phẩm và Content chưa mở quyền. Không có chuyển tiền/provider call.
- 2026-10-28 maintained E2E development: hai Content ARTICLE trả phí 1.000đ + 2.000đ được ghép vào một Path; lặp một Content trong Path vẫn cho quote/order đúng 2 dòng duy nhất, tổng 3.000đ và đúng hai CourseVersion snapshot. Một callback SePay giả lập, ký bằng cấu hình sandbox local, hoàn tất order qua Kong; callback lặp trả `ALREADY_CONFIRMED`. Payment outbox được publish, Learning tạo manifest và hai enrollment ghim đúng version, Content mở được, Creator earnings có đúng một dòng. Test không gọi SePay API hoặc chuyển tiền. Path/Content đã archive và các scenario account đã suspend; order/earning/enrollment được giữ như lịch sử technical development.
- Payment `creator-path-order.test.ts`: 7/7 PASS. Stale Path revision/giá và quote hết hạn đều trả conflict kèm quote mới, không tạo order từ quote cũ; retry cùng quote còn hiệu lực trả lại cùng pending order thay vì tạo order thứ hai. `creator-path-reconciliation.test.ts`: 3/3 PASS, gồm tạo finding khi Learning chưa có manifest và tự clear sau khi owner snapshot xác nhận quyền đã phục hồi.
- Maintained Playwright E2E development 2026-10-28: 1/1 PASS (1.3m), hai request checkout cùng quote được gửi đồng thời; chỉ có một order, request còn lại nhận cùng order hoặc quote mới rồi retry về chính order đó. Cùng journey kiểm tra callback lặp, đủ entitlement/earning và post-purchase Path update.
- Refund E2E development 2026-10-28: cùng scenario checkout xác nhận refund toàn bộ qua Payment admin API, xác nhận synthetic được cảnh báo rõ provider settlement chưa xác minh, xác nhận lặp idempotent; order/earning chuyển REFUNDED và Learning thu hồi entitlement từ order. Một Content miễn phí thuộc nguồn riêng vẫn đọc được. Không gọi provider hoặc chuyển tiền. `PAYMENT_DEVELOPMENT_REFUND_CONFIRM_ENABLED` đã được trả về `false` sau kiểm tra.
- Checkout, quote freshness/expiry, concurrent order creation, duplicate callback, pending-order retry, source-scoped refund và reconciliation post-condition đều được bảo vệ bởi owner tests/runtime. Plan 08 đạt TECHNICAL ACCEPTANCE PASS trong development; provider settlement thật và HUMAN VALIDATION nằm ngoài acceptance này.
