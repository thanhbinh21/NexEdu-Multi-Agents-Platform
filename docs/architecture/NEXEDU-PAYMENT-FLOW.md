# Nguyên lý hoạt động của luồng thanh toán NexEdu

**Current owner topology.** Platform hosts the Media and Notification modules. Use the [owner map](SERVICE-OWNERSHIP.md) and [Platform ADR](../decisions/ADR-019-platform-service-ownership.md) for release contracts. Historical deployment references identify the pre-cutover release.

*Tài liệu tham khảo kỹ thuật, đối chiếu source ngày 10/11/2026.*

NexEdu ghi nhận hai kết quả riêng. **Payment** xác nhận đơn đã thanh toán và **Learning** xác nhận học viên đã có quyền học. Hai kết quả được ghi vào cơ sở dữ liệu của hai service. Giao diện có thể báo **Đã thanh toán** trong lúc quyền học đang được cấp. [ADR-004 về mô hình Payment](../decisions/ADR-004-payment-model-reframing-reconciliation.md)

## Thông báo ghi danh và thu nhập (source ngày 13/12/2026, chưa triển khai Production)

- Email thanh toán vẫn xuất phát từ Payment. Chỉ Learning xác nhận quyền học. Với đơn lộ trình hoặc đăng ký miễn phí, Learning ghi `learning.path.enrolled.v1` vào Outbox cùng giao dịch với manifest sau khi cấp đủ quyền. Khóa chống trùng là mã đơn hoặc bộ học viên, lộ trình và phiên bản cho đăng ký miễn phí. Học thử, xem trước, cập nhật nội dung và sự kiện của từng bài không tạo thông báo ghi danh lộ trình.
- Platform gửi một thông báo trong ứng dụng và một email cho từng bên. Học viên nhận xác nhận mở lộ trình. Creator nhận thông báo học viên mới từ sự kiện tổng hợp hoặc từ `learning.enrollment.created` của khóa học độc lập. Mỗi địa chỉ được tra theo ID người nhận tại Auth.
- Ngay khi xác nhận thanh toán, Payment ghi doanh thu AVAILABLE theo tỷ lệ trên đơn (hiện tại 70/30) và tạo sự kiện trong cùng giao dịch. Qua `payment.earning.available.v1`, Payment cung cấp tổng giá trị đơn (`gross_amount_vnd`), phí (`platform_fee_vnd`) và thu nhập thực nhận (`amount_vnd`). Tổng bằng phí cộng thực nhận. AVAILABLE có nghĩa là có thể yêu cầu rút tiền. Sự kiện cũ chỉ có số thực nhận giữ phạm vi trong ứng dụng.
- Mỗi người nhận và kênh có khóa riêng. Bản ghi email đi kèm không tăng số thông báo chưa đọc. Chỉ ghi SENT cho email khi Resend chấp nhận và trả mã thư hợp lệ. Việc thư vào hộp thư đến cần bằng chứng riêng. Kafka thử lại hai lần cách nhau 30 giây với lỗi tạm thời. Kết quả không rõ giữ nguyên để đối soát.
- Khi PO phê duyệt triển khai, chuẩn bị topic chính cùng hai topic `learning.path.enrolled.retry-30s` và `learning.path.enrolled.retry-30s-2`. Cập nhật consumer Platform trước khi bật producer Learning và Payment vì schema tài chính cũ kiểm tra nghiêm ngặt. Không phát lại lịch sử.

## 1. Luồng từ checkout đến mở khóa học

```mermaid
sequenceDiagram
    actor L as Học viên
    participant W as Web Next.js
    participant G as Kong
    participant P as Payment
    participant S as SePay
    participant K as Kafka
    participant E as Learning

    L->>W: Bắt đầu checkout
    W->>G: Yêu cầu tạo đơn kèm JWT
    G->>P: Chuyển yêu cầu và danh tính đã xác thực
    P->>P: Đối chiếu giá, phiên bản và quyền sở hữu
    P-->>W: Đơn PENDING và hướng dẫn thanh toán
    Note over L,S: Học viên chuyển khoản theo mã đơn
    S->>G: Webhook giao dịch có chữ ký HMAC
    G->>P: Chuyển callback
    P->>P: Xác minh và commit biên nhận, đơn, earning, outbox
    P-->>S: Xác nhận đã xử lý callback
    P->>K: Outbox worker publish event sau commit
    K->>E: Giao event hoàn tất đơn
    E->>E: Ghi danh theo phiên bản đã chốt trên đơn
    W->>G: Đọc lại trạng thái đơn và quyền học
    W-->>L: Mở nội dung khi quyền học sẵn sàng
```

1. **Tạo đơn.** Next.js Server Action gọi Kong bằng JWT. Kong xác minh token, thay các header danh tính bằng danh tính đã xác thực và chuyển tiếp vào Payment. Controller NestJS kiểm tra tài khoản và quyền sở hữu. Payment lấy giá và phiên bản từ Course, kiểm tra quyền học với Learning, rồi lưu đơn `PENDING` cùng mã thanh toán. Hướng dẫn thanh toán có hiệu lực 15 phút. [Kong](../../kong.yml#L521) · [Tạo đơn](../../services/payment-service/src/order/order.controller.ts#L770)
2. **Chốt nội dung được mua.** Đơn lẻ lưu `courseVersionId`. Đơn Creator Path dùng báo giá 5 phút và lưu revision, fingerprint, thứ tự học cùng phiên bản của từng nội dung. Nội dung đã sở hữu được tính 0 đồng trong báo giá. Payment kiểm tra lại báo giá khi tạo đơn để học viên có thể xem lại nếu giá hoặc quyền sở hữu đã đổi. [Báo giá Creator Path](../../services/payment-service/src/order/order.controller.ts#L489)
3. **Xác minh tiền vào.** SePay gửi HTTP webhook. Payment dùng HMAC-SHA256 trên `timestamp.rawBody` và kiểm tra độ lệch timestamp tối đa 5 phút. Sau khi xác thực chữ ký, Zod kiểm tra payload. Payment đối chiếu chiều tiền vào, tài khoản nhận, mã đơn, số tiền VND và thời điểm giao dịch. Ở development, SePay Test Mode dùng cấu hình sandbox riêng và giao diện chỉ hiển thị mã, số tiền để mô phỏng. [Kiểm tra chữ ký và payload](../../services/payment-service/src/lib/sepay.ts#L163) · [Webhook controller](../../services/payment-service/src/sepay/sepay.controller.ts#L304)
4. **Ghi nhận thanh toán.** Một transaction PostgreSQL qua Prisma lưu biên nhận, cập nhật `Order` thành `COMPLETED`, ghi lịch sử và audit, ghi thu nhập Creator đủ điều kiện và thêm event vào outbox. `Order` phục vụ đọc trạng thái hiện tại. `OrderEvent` lưu lịch sử các bước. [Transaction xác nhận đơn](../../services/payment-service/src/sepay/sepay.controller.ts#L115)
5. **Phát event và cấp quyền.** Sau commit, worker đọc outbox và gửi `payment.order.completed` hoặc `payment.creator-path.order.completed.v1` lên Kafka. Learning cấp quyền theo phiên bản trên đơn và phát `learning.enrollment.created` khi có ghi danh mới. Course dùng sự kiện ghi danh để cập nhật thống kê. Notification có thể xử lý thông báo nhận tiền song song với Learning và xử lý thông báo quyền học từ sự kiện ghi danh. Web kiểm tra trạng thái từ hai service trước khi mở nội dung. [Kafka topics](../../packages/kafka-client/src/index.ts#L82) · [Learning consumer](../../services/learning-service/src/infrastructure/messaging/kafka-consumer.ts#L113) · [Kiểm tra trạng thái trên Web](../../apps/web-client/src/components/payment/PaymentStatusPanel.tsx#L74)

## 2. Các cơ chế bảo đảm xử lý

| Cơ chế | Vấn đề được giải quyết |
|---|---|
| **Transactional Outbox** | Đơn và dữ liệu cần gửi cùng commit. Nếu tiến trình dừng sau commit hoặc Kafka gián đoạn, Payment vẫn còn event trong PostgreSQL để gửi tiếp. |
| **Kafka và KafkaJS** | Kafka lưu và phân phối event. KafkaJS kết nối các producer và consumer của NexEdu. Learning và Notification xử lý độc lập. Course chờ sự kiện ghi danh từ Learning vì thống kê phụ thuộc vào kết quả đó. |
| **Idempotency ở Payment** | Khóa unique `(provider, providerTransactionId)` và khóa transaction bảo vệ lúc nhiều callback đến cùng lúc. Cùng một giao dịch chỉ hoàn tất đơn và ghi thu nhập một lần. |
| **Idempotency khi gửi và nhận event** | Outbox có `dedupeKey` theo loại event và đơn, đồng thời giữ `event_id` khi gửi lại cùng bản ghi. Learning đối chiếu nguồn cấp quyền theo đơn. Notification dùng `event_id` để nhận ra thông báo đã xử lý. |
| **Phân quyền và truy vết** | Kong xác thực người gọi, service kiểm tra chủ sở hữu và Admin role. `trace_id` giúp nối yêu cầu với sự kiện khi tra soát. Thông báo cho học viên diễn giải vấn đề và bước tiếp theo bằng tiếng Việt. |

Ví dụ học viên chuyển 100.000đ một lần nhưng SePay gửi hai callback cùng mã giao dịch. Payment nhận ra lần gửi lặp và giữ kết quả cũ. Nếu học viên chuyển hai lần thật, ngân hàng tạo hai mã giao dịch. Đơn vẫn hoàn tất một lần, còn khoản chuyển thêm được đưa vào đối soát. [Idempotency và đối soát webhook](../../services/payment-service/src/sepay/sepay.controller.ts#L141) · [Các khóa duy nhất của Payment](../../services/payment-service/prisma/schema.prisma#L222)

## 3. Retry, DLQ và thao tác của Admin

| Điểm lỗi | Xử lý tự động | Xử lý của Admin |
|---|---|---|
| **Payment đã commit nhưng Kafka chưa nhận event** | Worker quét mặc định mỗi 5 giây. Lỗi gửi được thử lại sau 30 giây, tối đa 3 lượt tính cả lần đầu. Hết lượt, event chuyển `FAILED` và giữ payload. | Vào **Sự kiện lỗi hệ thống → Sự kiện thanh toán chưa gửi được**, nhập lý do và bấm **Thử lại** sau khi khắc phục nguyên nhân. `Requeue` đưa cùng bản ghi về `PENDING`. |
| **Kafka đã nhận nhưng consumer xử lý lỗi** | Với lỗi có thể thử lại, consumer chạy 1 lần đầu và 2 lần thử lại, mỗi lần chờ 30 giây. Hết lượt, DLQ lưu bản sao event và ID gốc. Learning và Notification có lượt thử riêng. | Replay ở DLQ. Learning quản lý danh sách lỗi và điều phối đến service sở hữu handler, sau đó xác minh kết quả. |
| **Đã publish, consumer chưa nhận hoặc thiếu kết quả và chưa có DLQ** | Consumer có thể đọc tiếp từ Kafka khi hoạt động lại, trong cửa sổ lưu của topic. Đối soát phát hiện đơn đã thanh toán còn thiếu quyền hoặc thiếu thống kê. | Xác minh tình trạng consumer và quét đối soát. Với đơn lẻ thiếu quyền, API Admin có lệnh khôi phục dựa trên đơn và phiên bản đã mua. Bảng đối soát hiện hiển thị sai lệch này, còn nút khôi phục trên bảng dành cho doanh thu Creator. |

**Đã đưa vào hàng đợi** là xác nhận tiếp nhận lệnh thử lại. Kết quả cần kiểm tra sau đó là event `PUBLISHED` và học viên mở được đúng nội dung. Nếu Kafka đã nhận nhưng Payment lỗi trước khi lưu `PUBLISHED`, cùng event có thể được gửi lại. Idempotency ở consumer bảo vệ quyền học và thông báo khỏi bị ghi trùng. Với email, Notification chỉ tự gửi lại khi lỗi thuộc nhóm có thể thử lại. Kết quả gửi qua Resend không rõ đã gửi hay chưa được giữ để kiểm tra, nhằm tránh gửi trùng. [Payment outbox](../../services/payment-service/src/lib/outbox.ts) · [ADR-003 về retry và DLQ](../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md) · [Lệnh đối soát ghi danh](../../services/payment-service/src/reconciliation/reconciliation.service.ts#L576) · [Notification delivery](../../services/platform-service/src/notification/notification-events.service.ts#L108)

## 4. TTL 7 ngày của payload Payment outbox

- **Tính hạn từ `publishedAt` cộng 7 ngày.** Job chạy khi worker khởi động và mỗi giờ, xử lý tối đa 500 bản ghi mỗi lượt, cũ nhất trước.
- **Bật TTL bằng `PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT` theo UTC.** Job chỉ dọn event `PUBLISHED` từ mốc bật trở đi, đã đủ 7 ngày và chưa được dọn. Khi thiếu hoặc sai mốc bật, job ở chế độ tắt.
- **Sau khi dọn, payload thành JSON `null` và có `payloadPrunedAt`.** Bản ghi, ID, `dedupeKey`, topic và `publishedAt` vẫn dùng được để chống trùng và truy vết. Event `PENDING`, `PROCESSING` và `FAILED` giữ payload để gửi lại.
- **Kafka và DLQ quản lý bản sao riêng.** Kafka áp dụng thời hạn lưu topic. Event đã vào DLQ có bản sao để Admin replay. TTL này áp dụng cho payload outbox, còn đơn hàng, biên nhận và lịch sử nghiệp vụ có vòng đời riêng.

Job TTL đã có trong source hiện tại. Đợt kiểm tra tài liệu chạy lại bộ test outbox **12/12**, gồm mốc 7 ngày, bảo vệ event cũ hoặc chưa publish, chạy lặp và lỗi job dọn. Trạng thái bật job của một môi trường cụ thể phụ thuộc cấu hình triển khai. [Worker TTL](../../services/payment-service/src/lib/outbox.ts#L107) · [Test TTL](../../services/payment-service/test/lib/outbox.test.ts#L219)

## 5. Bằng chứng development

Ngày **09/11/2026**, ca test mô phỏng đơn **299.000đ** cho khóa **MySQL: Thiết kế và truy vấn database**. Ban đầu đơn là `COMPLETED`, học viên chưa có ghi danh và outbox ở `FAILED` với 3 lượt lỗi được tạo bằng fixture. Sau khi Admin bấm **Thử lại**, event chuyển `PUBLISHED` lúc **16:43:32 UTC+7**. Kiểm tra dữ liệu ghi nhận một quyền học còn hiệu lực, đúng phiên bản trên đơn, một tín hiệu ghi danh ở Course và hai bản ghi Notification ở trạng thái `SENT`. Ca này kiểm chứng đường khôi phục từ Payment outbox trên runtime development. [Màn hình Admin](../../apps/web-client/src/app/(admin)/admin/(operations)/system/page.tsx)

Master Plan cũng ghi nhận ca **SePay Test Mode** ngày **07/11/2026**, trong đó callback của giao dịch mô phỏng hoàn tất đơn Creator Path và học viên mở được bài đầu. Hai ca có phạm vi riêng. Ca MySQL kiểm chứng Admin gửi lại event. Ca SePay kiểm chứng callback sandbox đến quyền học. Bộ test Notification và Kafka client đã kiểm tra retry ở mức unit, còn ca Notification tự lỗi qua đủ lượt rồi replay DLQ chưa có kiểm chứng runtime trong lượt rà soát này. [Checkpoint sandbox](../roadmap/MASTER-PRODUCT-PLAN.md#L3) · [Test Notification](../../services/platform-service/test/notification/notification-events.service.test.ts#L328)
