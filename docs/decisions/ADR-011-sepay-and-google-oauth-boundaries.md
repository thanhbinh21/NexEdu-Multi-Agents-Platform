# ADR-011: Ranh giới tin cậy SePay và Google OAuth
## Product owner amendment — voluntary Refund removal — 2026-12-12

The voluntary Refund administration workflow is removed from Development. SePay remains an inbound purchase-confirmation integration through its verified webhook; no outbound refund API, provider reversal, or real-money operation is authorized by this amendment. Preserve historical refund records/events and their contracts, along with reconciliation and reversal/chargeback safety consumers. A historical `REFUNDED` record/event is not proof of provider settlement or reversal. Existing queued refund events are not replayed, mutated, or cleaned up; pre-existing `PATH_FIXED` refund events may retain the known completion/refund race. Legal owner confirmation is pending for any future customer-facing refund terms; the current Terms page remains unpublished.


## Status

Accepted — 2026-08-20.

## Quyết định

- Order trả phí mới dùng `SEPAY`, `paymentCode` do server tạo và VietQR. Browser redirect/return chỉ để hiển thị; chỉ `POST /payment/api/sepay/webhook` được phép complete order.
- Webhook kiểm tra raw-body HMAC, timestamp window, chiều tiền vào, tài khoản nhận đã cấu hình, payment code và số tiền VND nguyên chính xác. Nó tạo receipt bền vững `(provider, providerTransactionId)`, order events, completion projection, webhook audit và outbox `payment.order.completed` trong cùng transaction.
- Callback duplicate/replay được audit và xử lý idempotent; không tạo thêm outbox/enrollment.
- Tên cột provider-specific cũ và immutable migration tạm giữ qua Prisma `@map`; runtime API/event mới chỉ dùng tên provider-neutral. Kafka legacy chỉ được normalize để replay lịch sử.
- Google OAuth callback local canonical là `http://localhost:8000/auth/google/callback`; production dùng `${PUBLIC_GATEWAY_URL}/auth/google/callback`.
- OAuth dùng state TTL single-use, nonce, PKCE, Google JWKS ID-token validation và handoff một lần ở server. Redirect URL không có access/refresh token; Web exchange handoff ở server rồi ghi HttpOnly cookie.
- Provider identity là record riêng unique `(provider, providerSubject)`; tài khoản suspended/banned không link hay nhận session.

## Hệ quả

- Dashboard hiển thị QR/payment instructions; payment success chỉ phản ánh sau webhook + outbox.
- SePay API token chỉ dùng cho reconciliation/lookup có giới hạn, không lộ ra browser và không authorize completion.
- Production phải cấu hình callback canonical tại Google Cloud và chỉ đăng public Kong URL tại SePay.

## Phạm vi kiểm chứng

Focused tests bao phủ amount/idempotency/outbox, gateway exposure, OAuth state/token/handoff, identity conflict và inactive-user denial. Sandbox provider thực vẫn là kiểm chứng vận hành phụ thuộc môi trường.
