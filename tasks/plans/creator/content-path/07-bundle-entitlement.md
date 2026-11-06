# Plan 07 — Manifest và entitlement nhiều Content

**Trạng thái:** IMPLEMENTED · TECHNICAL ACCEPTANCE PASS · **Dependency:** 06

## Checklist implementation

- [x] Learning biểu diễn quyền theo nguồn giao dịch và liên kết mỗi item/Content với source order.
- [x] Thêm learner Path purchase manifest: Path revision, từng Content ID, purchased CourseVersion ID và amount.
- [x] Reuse enrollment/version/progress hiện có nếu learner đã sở hữu Content; unique enrollment không nhân đôi.
- [x] Cấp quyền toàn manifest mới trong một Learning transaction; consumer retry idempotent.
- [x] Thu hồi theo source order; giữ entitlement từ nguồn khác và progress/certificate hợp lệ.
- [x] Không phát sinh free entitlement độc lập cho dòng Content đã được bundle charge.
- [x] Path miễn phí hoặc đã sở hữu hết đăng ký trực tiếp qua Learning, không tạo order 0đ.

## Acceptance

- Shared Content từ nhiều Path chỉ có một enrollment; từng source order được đối soát riêng.
- Retry/refund không mất entitlement hoặc progress đến từ nguồn độc lập.
- Snapshot/version và addition-since-purchase hiển thị đúng.

## Verification

- Learning transaction/consumer tests với duplicate delivery, mixed ownership, retry/refund.
- Additive migration; owner DB tests trên development database, không reset historical data.

## Verification follow-up — 2026-10-28

- Payment focused order, refund và reconciliation suites: 3 files / 20 tests PASS. Learning Creator Path consumer và reconciliation suites: 2 files / 5 tests PASS; Learning build PASS.
- Consumer regressions xác nhận giao lại cùng completion event không tạo thêm enrollment/entitlement source; Path có một Content đã sở hữu và một Content mới giữ nguyên learned version cũ, chỉ cấp source quyền cho dòng mới. Refund regression xác nhận chỉ thu hồi source của Path đó và giữ quyền cấp bởi nguồn độc lập.
- Browser/runtime development follow-up: một Path trả phí gồm hai Content đã mở quyền sau cùng một order. Content lặp trong Path chỉ xuất hiện một lần trong manifest/enrollment; Learning ghim đúng hai CourseVersion đã mua và lưu source order. Duplicate webhook không tạo earning thứ hai. Đây là scenario development dùng callback ký cục bộ, không có chuyển tiền/provider call.
- Follow-up E2E development 2026-10-28: maintained Playwright scenario PASS (1/1, 57.1s). Sau khi mua Path revision đầu, Creator thêm Content trả phí trong revision mới; manifest learner vẫn ghim revision và hai Content đã mua, Content mới chưa được mở, quote mới tính riêng 500 VND. Path thứ hai dùng lại Content đã mua và thêm một Content miễn phí: manifest ghi nguồn đăng ký miễn phí, enrollment Content dùng chung vẫn là một, Content miễn phí được ghi danh đúng một lần và không phát sinh Payment order 0đ.
- Cùng scenario hoàn tiền toàn bộ order Path bằng xác nhận synthetic development. Xác nhận lặp được nhận diện là đã ghi; quyền của hai Content thuộc order bị thu hồi, Content miễn phí từ nguồn độc lập vẫn đọc được và earning của order chuyển REFUNDED. Learning consumer regressions PASS 5/5 chứng minh refund theo source giữ quyền từ một nguồn mua độc lập; không có giao dịch/provider settlement thật.
- Shared Content, manifest/version pinning, Content thêm sau thời điểm mua, đăng ký miễn phí, retry consumer và thu hồi theo nguồn đã có browser/service evidence; Plan 07 đạt TECHNICAL ACCEPTANCE PASS. HUMAN VALIDATION PENDING.
