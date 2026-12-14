# NexEdu | Review thanh toán và rút tiền thủ công

> PO decision of 2026-12-15 supersedes earlier refund and seven-day hold instructions. New confirmed purchases credit the Creator immediately as AVAILABLE using the order snapshot (70% Creator and 30% platform under the current policy). Only the availability notification is emitted. Payment has no refund command, event consumer, hold timer or release job. Historical refunds, statuses, provider evidence, policy snapshots and audit events remain read-only for reconciliation. An internal historical status alone does not prove bank settlement. See [ADR-004](../decisions/ADR-004-payment-model-reframing-reconciliation.md).

**12/12/2026 · binhdevk4 · b72e78d0e8805d13f64b630c12087ca60c12a339 · IMPLEMENT**

Các mục 1–4 ghi nhận baseline trước khi sửa. Mục 5 mô tả lỗi ở baseline và tiêu chí kiểm tra. Kết quả triển khai nằm ở mục 7.

## 1. Quyết định

Giữ SePay/VietQR chiều vào, sổ thu nhập của Payment và Admin chuyển khoản ngoài hệ thống. **Cần sửa có mục tiêu trước khi kết luận an toàn toàn luồng.** Ưu tiên ngăn ghi sai tiền và tất toán nhầm. Chưa thấy bằng chứng rút trùng hay mất tiền trong mẫu Development.

| Câu hỏi | Kết luận theo bằng chứng hiện có |
|---|---|
| Tiền đã được ghi nhận đúng chưa? | **Đúng trong mẫu đã đối chiếu.** Ba đơn Course có receipt khớp 81.000 đ = 56.700 đ Creator + 24.300 đ phí. Cả ba có quyền học đúng phiên bản. Hàm chia tiền vẫn sai 1 đ ở một số giá hợp lệ, đã tái hiện độc lập. Hai mã đơn cùng khóa học có thể cùng được ghi nhận nếu thanh toán cũ tới chậm. |
| Creator thấy đúng số dư chưa? | **Công thức tổng đúng trên dữ liệu hiện có.** Dòng thu nhập có thể gắn “Khả dụng” cho cả khoản đã giữ rút. Số còn lại cũng có thể chưa rút được khi có yêu cầu mở. Chưa đối chứng màn hình đang chạy. |
| Duyệt và chuyển thủ công có an toàn không? | **Chưa đủ.** Duyệt chỉ thành APPROVED. Có khóa, phân quyền, xác thực lại và đối soát UNKNOWN. Tuy vậy Admin có thể ghi PAID ở lượt thông thường khi thiếu mã chuyển, lệnh xác nhận chưa ràng buộc đúng lượt và màn hình có thể báo đã chi ngay sau khi bắt đầu. |
| Sau hoàn tất hai bên đồng bộ chính xác không? | **Có cơ chế nhất quán trong một giao dịch Payment. Chưa đủ bằng chứng hai UI đồng bộ.** Snapshot không có PAID. UI lấy dữ liệu riêng, có thể cũ sau mất ACK. Nhật ký quản trị có thể thiếu nếu Auth lỗi. |

### Phạm vi và mốc đối chiếu

- HEAD cục bộ đi trước 3 commit so với `origin/binhdevk4` tại `9925eca1`, đã kiểm tra bằng `git ls-remote`. Giữ nguyên thay đổi ngoài phạm vi. Mốc dòng dưới đây ứng với HEAD này.
- Không tìm thấy tệp riêng tên **Payment Master Plan** trong checkout hoặc lịch sử tên tệp `*PAYMENT*PLAN*` đã tra. Dùng [Master Product Plan](MASTER-PRODUCT-PLAN.md#L62), [Creator Experience & Commerce Master Plan](NEXEDU-CREATOR-EXPERIENCE-AND-COMMERCE-MASTER-PLAN.md#L747) dòng 39–45, 747–760, 907, 1004–1017, 1052–1053, [Admin Master Plan](NEXEDU-ADMIN-DASHBOARD-MASTER-IMPLEMENTATION-PLAN.md#L715) và [Payment Flow](../architecture/NEXEDU-PAYMENT-FLOW.md).
- [ADR-004](../decisions/ADR-004-payment-model-reframing-reconciliation.md) ngày 07/11 mô tả duyệt sau chuyển. Checkpoint Commerce và source hiện tại tách xét duyệt, khởi tạo và tất toán. [ADR-011](../decisions/ADR-011-sepay-and-google-oauth-boundaries.md) và [ADR-003](../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md) quy định webhook, outbox, retry. Amendment 12/12 giữ lịch sử refund, không mở lại quy trình hoàn tiền. Giữ nguyên các sự kiện cũ và rủi ro đã ghi nhận của PATH_FIXED.
- **Lịch sử** — [C10](../evidence/creator-commerce/payout-proof-contract.md) và Commerce dòng 760 ghi 3/3 ca hai Admin với bằng chứng mô phỏng. [Review 30/11, cập nhật 01/12](../evidence/payment-review-2026-11-30.md) có callback Test Mode cho Path và cảnh báo suite payout cũ. Đây là bằng chứng theo phiên bản lúc đó. Không suy ra tiền thật, tình trạng hiện tại hay quyền replay.

## 2. Đối chiếu chỉ đọc

Ngày 12/12, chạy `node scripts/assert-development-env.mjs --service payment --connect` và tương tự với `learning`. Node/pg dùng `resolveDevelopmentTarget` và `verifyDevelopmentTarget` của repo với từng owner, kiểm tra database/schema trong phiên, `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`, SELECT rồi ROLLBACK. Đích Development `nexedu_payment`, `nexedu_learning`, `nexedu_auth`, schema public. Các lượt truy vấn kết thúc mã 0. So khớp kết quả Payment và Learning trong bộ nhớ, không ghi ID, thông tin ngân hàng hay payload. Các phiên đọc khác thời điểm, không có snapshot phân tán.

| Phép kiểm | Kết quả |
|---|---|
| Order COMPLETED ↔ earning theo orderId | 25 Course + 15 Creator Path, 40 earning. 0 lệch Creator, gross, net làm tròn bằng numeric theo tỷ lệ của đơn hoặc tổng net + phí. 0 nhóm Course COMPLETED trùng user/course. |
| Receipt ↔ order ↔ Learning | 3 Course và 15 Path có receipt. Không thấy lệch tiền hoặc mã giao dịch ở phép so sánh. 3/3 Course có enrollment chưa thu hồi, khớp order hoặc nguồn LEGACY_ORDER, user, course và version. Hai earning AVAILABLE, một HELD. Không đối chiếu từng entitlement Path. |
| Tách dữ liệu demo | 22 Course còn lại mang tiền tố seed DEV-DEMO-ADMIN, không có mã giao dịch hay receipt, 22/22 khớp enrollment. Xem `scripts/seed/admin-demo-refinement.mjs:421–438,491–492`. Tổng Admin có thể bao gồm demo. Receipt Development cũng chưa chứng minh tiền thật. |
| Chính sách | Một policy đang hiệu lực 70/30, giữ 168 giờ, mỗi yêu cầu 50.000–10.000.000 đ. 18/18 đơn có receipt lưu 168 giờ và availableAt = paidAt + 168 giờ. Không thấy HELD quá hạn trên đơn hoàn tất. |
| Phân bổ | Một PENDING và một APPROVED đều RESERVED đúng số, một REJECTED có RELEASED đúng số. Cả ba trỏ về đơn demo cùng Creator tương ứng, thiếu số tài khoản trong snapshot. Không có attempt hoặc PAID. Không có earning bị phân bổ vượt net. Index một yêu cầu mở tồn tại. |
| Cấu hình | Không có dòng Auth `payout_auto_approve_enabled`, fallback code false. File Development Payment có bật xác nhận thủ công, không thấy `PAYOUT_CREATION_ENABLED=true` trong file thực và shell đã kiểm tra. Không suy ra biến của process đang chạy. Nếu thiếu cờ, capability trả disabled và POST trả 503. Không bật cờ. |

**Đối chiếu tổng theo công thức UI**, gộp tất cả Creator và cả demo để kiểm tra số học, đơn vị đồng. 35 dòng AVAILABLE có net 1.376.200, trong đó 124.600 đã giữ rút. Còn 1.251.600 khả dụng theo ledger. Cộng 124.600 đã phân bổ, 870.100 HELD (4 dòng), 20.300 PENDING cũ (1 dòng), 0 đã chi = **2.266.600 net**. Sáu dòng REFUNDED 113.400 net nằm ngoài tổng. Không dùng tổng này làm số dư của một Creator hoặc doanh thu thực thu.

**Giới hạn** — Không đăng nhập, gọi API nghiệp vụ, chạy worker, E2E, webhook hay chuyển tiền. Một số GET có thể ghi trạng thái hết hạn, ví dụ `earnings/earnings.controller.ts:85–109`. UI bên dưới là review source. Chỉ chạy một phép tái hiện hàm thuần ngoài các truy vấn đọc. Không chỉnh source, DB, lịch sử, cấu hình hay chính sách.

## 3. Luồng và trạng thái thực

```mermaid
flowchart TD
    L["Learner · đơn PENDING, VietQR"] --> B["Ghi có tài khoản NexEdu"]
    B --> H{"Webhook SePay hợp lệ và khớp đơn?"}
    H -->|Sai hoặc bất định| X["Từ chối, audit hoặc đối soát"]
    H -->|Hợp lệ lần đầu| O["Payment · receipt + COMPLETED + sự kiện + earning + outbox"]
    O --> K["Kafka → Learning → quyền học đúng phiên bản"]
    O --> F["Phí NexEdu = gross trừ net"]
    O --> A["Net Creator · AVAILABLE"]
    A -->|Gửi yêu cầu, giữ phần rút| P["PENDING · RESERVED"]
    P -->|Duyệt| D["APPROVED · vẫn RESERVED"]
    P --> R["REJECTED · RELEASED"]
    D -->|Chưa có lượt chặn, API từ chối| R
    R --> A
    D --> I["IN_PROGRESS · Admin bắt đầu lượt"]
    I --> T["Admin chuyển ngoài NexEdu, kiểm tra chứng từ"]
    T -->|Xác nhận thủ công| S["PAID · SETTLED · thông báo"]
    T -->|Chưa chắc| U["UNKNOWN · giữ nguyên tiền"]
    U -->|Đã ghi nợ| V["VERIFIED_SENT · giữ lượt gốc"]
    V -->|Tất toán đúng tham chiếu| S
    U -->|Chắc chắn chưa thực hiện và hết chờ| N["FAILED · vẫn RESERVED"]
    N --> D
```

Sơ đồ thể hiện quy trình mong đợi với cấu hình hiện thấy. Hành động ngân hàng nằm ngoài hệ thống. Việc đối chiếu chứng từ trước khi ghi PAID phụ thuộc Admin, xem P0-2. Nếu cấu hình tự duyệt có giá trị true, yêu cầu đi thẳng APPROVED, tiền vẫn phải chuyển thủ công.

### 3.1. Thu tiền và cấp quyền

Quy ước đường dẫn bên dưới dùng [Payment src](../../services/payment-service/src/), [Web src](../../apps/web-client/src/) và [schema Payment](../../services/payment-service/prisma/schema.prisma). Các tệp test Payment tính từ `services/payment-service/test/`.

1. Web `app/actions/payment.ts:79–81,216–239` → `lib/server/api-client.ts:196` (no-store) → `kong.yml:590–711` kiểm JWT, bỏ header giả, gắn actor. Webhook POST công khai có xác thực riêng. Payment `order/order.controller.ts:240–315,810–889,997–1048` lấy giá Catalog, kiểm quyền Learning và đơn đã trả, khóa user/course, tái sử dụng đơn đúng phiên bản và giá nếu còn hạn. Đơn mới pin phiên bản, Creator, tỷ lệ, policy, mã và QR 15 phút.
2. `lib/sepay.ts:178–230`, `sepay/sepay.controller.ts:313–399` kiểm HMAC raw body, timestamp ±300 giây, chiều vào, mã, VND nguyên dương và tài khoản nhận. Thiếu cấu hình 503, sai chữ ký 401, payload lỗi 400. Sai tài khoản, không khớp mã, số tiền sai hoặc quá hạn có thể ACK 200 kèm audit/đối soát. Redirect, ACK và polling không cấp quyền.
3. `sepay/sepay.controller.ts:123–308` khóa, đọc lại đơn. Đơn EXPIRED có thể nhận callback mới ký nếu giờ chuyển nằm trong hạn. Giờ chuyển hợp lệ làm paidAt, nếu đơn còn trong hạn mà không có giờ hợp lệ thì dùng giờ xử lý. Cùng receipt đã hoàn tất chỉ audit. Mã giao dịch khác trên đơn đã trả hoặc receipt xung đột đưa đi đối soát. Unique provider/transaction, earning/order và outbox dedupe bảo vệ từng thao tác (schema dòng 165,238,301,462). Lỗi trong transaction rollback cả nhóm.
4. `lib/outbox.ts`, `packages/kafka-client/src/index.ts:329–331,556`, [consumer Learning](../../services/learning-service/src/infrastructure/messaging/kafka-consumer.ts#L104) kiểm source, pin và xử lý lặp. Kafka chậm hoặc lỗi có thể để COMPLETED nhưng quyền chưa ACTIVE. Xem outbox, retry/DLQ và readback enrollment. `reconciliation/reconciliation.service.ts:252–319` kiểm thiếu/sai earning. Không ghi đè chênh lệch, không dựa vào ACK để mua lại.
5. Web `components/payment/PaymentStatusPanel.tsx:114–115,289–315` tách chờ quyền. `CourseCheckoutModal.tsx:115–167,214–238,316–317` đóng khi COMPLETED, tiếp tục dò quyền. Xem P1-3 về toast khi chỉ có ACTIVE.

### 3.2. Chia tiền, giữ và giải phóng

- `lib/commercial-policy.ts:33–90`, `lib/revenue-share.ts:16–28`, `lib/earnings-service.ts:10–57,135–163`. Gross = số VND của đơn. Net theo hợp đồng = làm tròn nửa lên gross × tỷ lệ Creator đã chốt (4 chữ số thập phân). Phí = gross − net. Tỷ lệ hiện hành không tính lại đơn cũ. Consumer lặp kiểm đơn và earning hiện hữu.
- Khi xác nhận thanh toán, Payment ghi AVAILABLE và sự kiện thông báo trong cùng giao dịch. TTL của payload outbox không ảnh hưởng đến quyền rút tiền.
- `earnings/earnings.controller.ts:128–191,317–332` và `earnings/earnings-summary.ts:36–76` loại refund khỏi doanh số/net, giữ thông tin đã chi. Trên mỗi AVAILABLE, khả dụng = net − RESERVED − SETTLED. RELEASED không tiêu tiền. Đã chi gồm net WITHDRAWN và phần SETTLED của dòng còn AVAILABLE, có xử lý riêng lịch sử hoàn sau chi. PENDING cũ có payout mở tính vào phân bổ, phần chờ khác nằm ở pendingBalance.

| Ví dụ một earning net 140.000 đ | Khả dụng | Đã giữ rút | Đã chi |
|---|---:|---:|---:|
| Mới thu 200.000, phí 60.000 | 140.000 | 0 | 0 |
| Xin rút 50.000, duyệt, bắt đầu hoặc UNKNOWN | 90.000 | 50.000 | 0 |
| Nhánh từ chối hợp lệ | 140.000 | 0 | 0 |
| Nhánh tất toán 50.000 | 90.000 | 0 | 50.000 |
| Sau khi rút hết 90.000 còn lại | 0 | 0 | 140.000 |

### 3.3. Rút tiền và quyền thao tác

Các dòng sau thuộc [payout.controller.ts](../../services/payment-service/src/payout/payout.controller.ts).

| Bước | Điều kiện và hiệu ứng |
|---|---|
| Creator | Dòng 229–385. Auth + Creator + active, lấy chủ từ phiên, kiểm eligibility, profile, capability, mức rút, khóa idempotency theo actor và số tiền. Profile che số chỉ còn 4 số cuối. |
| Tạo | 350–435. Advisory lock theo Creator, chặn PENDING/APPROVED, khóa earning và chọn FIFO có thể lấy một phần. Ghi snapshot tài khoản, allocations RESERVED và outbox cùng transaction. Index riêng tại `prisma/migrations/0_baseline/migration.sql:593–595`. Dù còn dư vẫn phải chờ yêu cầu mở kết thúc. |
| Duyệt hoặc từ chối | 611–735. Admin active và `finance.payout.review`, khóa payout và kiểm trạng thái. PATCH chỉ nhận APPROVED/REJECTED. Từ chối cần lý do, kiểm tổng và số dòng trước khi RELEASED. Không đổi khi có IN_PROGRESS, UNKNOWN, VERIFIED_SENT hoặc đã kết thúc. |
| Thông tin chuyển | 763–904. Danh sách và chi tiết che số. Reveal cần `finance.payout.reveal_bank`, lý do, proof PAYOUT_REVEAL_BANK đúng mục tiêu. Profile và snapshot lưu số đầy đủ, không có bằng chứng mã hóa ở tầng ứng dụng. Không đưa vào log, UI thường hoặc test report. |
| Khởi tạo và chuyển thực tế | 907–965. Admin có `finance.payout.settle`, khóa payout APPROVED, một lượt hoạt động, lưu actor, số tiền và snapshot. IN_PROGRESS chỉ cho biết đã bắt đầu. Admin kiểm đúng người nhận, tiền và chuyển tại ngân hàng. Không có tín hiệu tự động xác nhận ghi nợ. |
| Chưa rõ | 971–1068. Giữ APPROVED và RESERVED. Đối soát đúng lượt UNKNOWN bởi Admin khác người khởi tạo, proof dùng một lần, mã lệnh, hash tài liệu, thời điểm, số tiền, fingerprint đích và kết quả cuối. SENT khóa tham chiếu, chờ settle. NOT_SENT chỉ khi không còn lệnh chờ, đánh FAILED, không tự trả tiền về khả dụng hoặc tự chuyển lại. Chứng cứ do người kiểm tra xác nhận. |
| Hoàn tất | 1073–1229. Chặn người đã duyệt nếu có approvedBy cá nhân, kiểm reauth, khóa, tổng RESERVED và trạng thái attempt. Một transaction ghi SETTLED, PAID, settledAt, outbox và WITHDRAWN nếu đã chi đủ. Retry khớp trả kết quả cũ. Creator không có route xác nhận. |

## 4. Đối chiếu giao diện

Đường dẫn Web dùng chung `apps/web-client/src/`. Gọi **A** là [Admin payouts](../../apps/web-client/src/app/%28admin%29/admin/%28finance%29/payouts/page.tsx), **S** là [Creator settings](../../apps/web-client/src/app/%28creator%29/creator/%28workspace%29/studio/%28account%29/settings/page.tsx), **C** là [Creator analytics](../../apps/web-client/src/app/%28creator%29/creator/%28workspace%29/studio/%28operations%29/analytics/page.tsx).

| Màn hình | Nguồn và giới hạn |
|---|---|
| Creator orders, analytics | `app/actions/instructor/earnings.ts`, Payment `earnings/earnings.controller.ts:80–121`. Đơn bán lọc theo createdAt. C:254,320–341,456–482,676–678 dùng thời gian tạo earning cho biểu đồ, summary cho tổng và chi tiết giữ tiền. Không so trực tiếp tháng với paidAt nếu webhook sang kỳ. |
| Creator settings | S:112–189,290–330,521–563. Tải 5 API riêng, khóa gửi khi thiếu dữ liệu, có lỗi riêng cho lịch sử. `/payouts/my` chỉ lấy 50 bản mới nhất. Lịch sử hiển thị ngày tạo và trạng thái cấp payout, chưa thể hiện lần chuyển bất định hay ngày tất toán. |
| Admin orders, revenue, transactions | `order/order.controller.ts:1500–1620` tính GMV đơn hoàn tất theo paidAt, phí và net theo earning, cảnh báo thiếu/chênh. `app/(admin)/admin/(finance)/revenue/page.tsx:242–264`. `reconciliation/admin-transactions.controller.ts:137–199,379–437` suy providerVerified từ mã giao dịch, MANUAL_RECORDED từ PAID hoặc có tham chiếu. Đây là nhãn projection, tham chiếu có thể đã tồn tại ở VERIFIED_SENT trước PAID. Luôn kiểm receipt, status và attempt. |
| Admin payouts | A:142–208,271–278,401–405,544–695. Thống kê theo kỳ tạo yêu cầu. Danh sách tự tải 30 giây, có chặn phản hồi cũ. Đổi mục xóa tài khoản đã reveal và form reauth. Drawer đang mở có trạng thái riêng. |
| Quyền và audit | `services/auth-service/src/admin/admin-grants.service.ts:335–390` ràng buộc proof với actor, operation, target và payloadHash. Snapshot tài khoản khác với hồ sơ mới. Ghi chú Admin xuất hiện tại S:552, không dùng làm nơi lưu chứng từ hay lý do nội bộ. |

## 5. Implementation Plan · triển khai

Danh sách dưới đây giữ phạm vi kiểm tra ban đầu. Trạng thái FIXED ở mục 7 áp dụng cho thay đổi source. Các ca kiểm tra chưa chạy hết ở tầng tích hợp được ghi DEFERRED.

**Mục tiêu** — sửa sai số, ngăn ghi nhận sai và làm cho hai bên đọc lại được kết quả chính xác. Giữ NestJS, Prisma/PostgreSQL, outbox/Kafka, Auth, Next.js và các API hiện hữu. Dùng `superpowers:executing-plans` sau phê duyệt. Đặc tả là §§1–4 và yêu cầu review của PO.

**Giới hạn chung** — Không đổi tỷ lệ, kỳ giữ, ngưỡng, chính sách hay dữ liệu lịch sử. Không thêm provider, API chuyển tiền, hạ tầng hoặc refactor diện rộng. Không replay UNKNOWN. Không chạy lại suite cũ có cleanup tài chính. Không dùng Production, tiền thật, commit/push. PO đã duyệt triển khai ràng buộc xác nhận theo từng lượt.

**Trọng tâm kiểm tra** — nửa đồng, webhook cũ sau khi có đơn mới, xác nhận từ tab cũ, mất ACK khi đang đổi tài khoản và sai nhãn khi rút một phần. Với mỗi task, thêm ca thất bại trước, chạy đúng nhóm để xác nhận lỗi, sửa nhỏ nhất, chạy lại và review độc lập. Các số dòng ở mục phát hiện cũng là vị trí sửa.

### P0-1 · Chia đúng VND và chặn giá không hợp lệ trước QR

**Đính chính spec.** `lib/revenue-share.ts:24–27` nhân số thực trước khi làm tròn. Node 24.11.1 chạy trực tiếp hàm thuần, exit 0, trả net 8.999 và phí 3.856 đúng vì 12.855 × 70% = 8.998,5. Ca lỗi thực tế là 45 × 70% cho 31 thay vì 32 đồng do tích số thực 31,499999999999996. Tổng vẫn bằng gross, reconciliation cũng gọi cùng hàm nên cả hai kiểm tra có thể bỏ sót.

```sh
node --experimental-strip-types --input-type=module -e "import {calculateRevenueSplit} from './services/payment-service/src/lib/revenue-share.ts'; console.log(calculateRevenueSplit(12855,0.7))"
```

**Rủi ro khác ở đầu vào.** `lib/course-client.ts:55–65` chấp nhận số hữu hạn có phần lẻ. `order/order.controller.ts:246,297` làm tròn QR nhưng lưu giá gốc. Nếu giá lẻ tới được đây, earning từ chối sau khi tiền có thể đã vào. Catalog `modules/course/course.controller.ts:41,84,170` và `application/course-publish.service.ts:108` chưa tự bảo đảm VND nguyên. Chưa thấy ca thực tế.

- Thêm vào `lib/revenue-share.test.ts` ca `expect(calculateRevenueSplit(12855, .7)).toMatchObject({netAmount: 8999, platformFee: 3856})`. Trong `order/order.sepay.contract.test.ts` yêu cầu giá 12855.5 không phát hành QR/đơn. Kiểm cả giá chẵn, 0%, 100%, tỷ lệ bốn chữ số, giá lớn.
- Giữ chữ ký hàm, chuyển tỷ lệ bốn chữ số sang phần vạn, dùng số nguyên chính xác cho phép nhân và làm tròn nửa lên, phí là phần dư. Từ chối giá VND không nguyên trước tạo đơn ở Payment. Không sửa hồi tố.
- Đạt khi từng phần khớp kết quả decimal độc lập, gross luôn bảo toàn. Chạy nhóm 1 bên dưới, kiểm luồng ghi earning và reconciliation chỉ báo sai khác.

### P0-2 · Ràng buộc PAID vào bằng chứng của đúng lượt

**Lỗi điều kiện xác nhận.** A:678–688,758–766, `app/actions/admin/payouts.ts:174–189`, controller:85–97,1104–1164 cho phép mã rỗng, dùng giá trị dự phòng `manual`. Test `payout/payout.controller.test.ts:592–617` còn kỳ vọng PAID với reference null. Unique nullable không loại các bản ghi thiếu mã. Proof chỉ gắn payout và reference, server tự chọn lượt hiện tại. Khi lượt cũ đã xác minh NOT_SENT và mở lượt mới, xác nhận cũ còn hiệu lực có thể nhắm nhầm lượt. Đây là rủi ro từ source, chưa quan sát chi trùng.

- Sửa test trên, thêm ca thiếu/trắng, mã trùng khác payout, sai lượt, cùng người duyệt, thiếu dấu vết người duyệt, Creator, proof cũ và double submit. Kỳ vọng lỗi 4xx, 0 chuyển trạng thái, giữ RESERVED. Giữ test lặp hợp lệ.
- Tại A, action và `settlePayout`, yêu cầu reference đã trim 3–200 ký tự, xác nhận đã đối chiếu ghi nợ, hiển thị tiền và đích che số. Gửi attemptId, ràng buộc proof và khóa lặp với đúng lượt và mã. Kiểm dưới khóa cùng số tiền, snapshot, người duyệt và trạng thái. Áp dụng kiểm lượt cho cả dạng lệnh cũ, giữ các cờ và quy tắc VERIFIED_SENT. Bản cũ thiếu bằng chứng cho xem và đối soát, không tự bổ sung. Không đổi dữ liệu đã PAID.
- Chạy nhóm 2. Chỉ một PAID, SETTLED và sự kiện dù gửi đồng thời hoặc mất ACK. Xác nhận cùng nội dung đọc được kết quả gốc, sai nội dung bị chặn. Không coi mã do Admin nhập là xác nhận độc lập từ ngân hàng.

### P0-3 · Ngăn ghi doanh thu hai lần cho cùng quyền học

**Rủi ro theo trình tự source.** `order/order.controller.ts:847–886` cho tạo B khi A hết hạn. B đã thanh toán, sau đó webhook A tới với giờ chuyển trong hạn. `sepay/sepay.controller.ts:123–168,233–307` kiểm chính A, không kiểm đơn khác đã hoàn tất cùng user/course. Hai giao dịch thực khác mã có thể tạo hai earning dù Learning chỉ có một enrollment. Khóa tạo Course và khóa webhook còn dùng hai chuỗi khác nhau. Không thấy cặp trùng trong DB.

- Thêm vào `sepay/sepay.controller.test.ts` và `order/order.routes.test.ts` hai thứ tự A/B, hai callback đồng thời, tạo B đua callback A, callback trùng đúng receipt. Kỳ vọng một earning được phép rút cho một lần mua, cả hai khoản tiền đều truy vết được.
- Dùng chung khóa user/course theo thứ tự khóa nhất quán trước khóa order. Đọc lại quyền mua đã trả, chặn tiếp tục QR thay thế khi đã trả. Nếu có khoản thu thứ hai, giữ bằng chứng giao dịch và audit, dùng `lib/payment-reconciliation.ts` với MANUAL_REVIEW, tránh cấp quyền/earning lần hai. Không tự hoàn, bỏ qua tiền vào hoặc sửa lịch sử.
- Chạy nhóm 3 và kiểm cạnh tranh trên Development sau phê duyệt. Callback chậm hợp lệ khi chưa có đơn khác vẫn hoàn tất. Khoản xung đột hiện rõ trong đối soát, retry không nhân bản.

### P0-4 · Tránh chuyển đến hồ sơ khác với tài khoản vừa xác nhận

**Rủi ro đồng thời.** S:145–151,204–215,232–243,636 hiện tài khoản đã tải, `app/actions/instructor/earnings.ts:110–114` chỉ gửi amount. Controller:349–417 chụp profile mới nhất khi tạo. Nếu tab khác đổi hồ sơ giữa hai bước, người dùng có thể xác nhận tài khoản A nhưng payout lưu B. Sau khi đã tạo, snapshot bảo vệ đúng đích.

- Thêm ca hai tab trong `app/actions/instructor/earnings.test.ts` và test controller. Dùng phiên bản hồ sơ từ owner (updatedAt hoặc dấu phiên bản opaque) trong xác nhận, kiểm trong transaction trước giữ tiền. Retry lệnh cũ trả đúng snapshot cũ. Không gửi lại số tài khoản đầy đủ để so.
- Chạy nhóm 2. Đổi hồ sơ kể cả trùng 4 số cuối phải yêu cầu xem lại, 0 reservation mới. Chặn gửi trong khi lưu. Đổi sau khi tạo không thay đổi người nhận.

### P1-1 · Lưu dấu vết quyết định và bảo vệ thông tin nội bộ

**Audit và quyền riêng tư.** Controller:453–469,696–730,881–890,1186–1226 gọi `lib/audit.ts:6–41` qua HTTP, thất bại chỉ cảnh báo. Khi settle, transferStartedBy bị xóa và adminNote có thể bị thay bằng lý do reauth mà Creator đọc được. Người khởi tạo chưa chắc là người tất toán. Không có bằng chứng lịch sử thực tế đã mất.

- Test Auth audit lỗi, tiến trình dừng sau commit và retry. Gắn actor quyết định, proofId, thời điểm, attemptId, tham chiếu và lý do nội bộ vào bản ghi bền vững của Payment trong transaction, ưu tiên cấu trúc hiện hữu sau khi rà schema. Giữ nguyên bằng chứng C10. Tách ghi chú công khai, chỉ trả trường được phép cho Creator, kể cả response idempotent.
- Với reveal, xác minh có audit bền vững trước khi trả số đầy đủ. Chạy nhóm 2 với lỗi Auth. Đạt khi truy được người duyệt, bắt đầu, đối soát và tất toán, không lộ lý do nội bộ, token hay số đầy đủ qua danh sách, toast, console hoặc notification.

### P1-2 · Đồng bộ Admin và Creator sau thao tác, reload hoặc mất ACK

**Lỗi UI và phục hồi.** Controller:823,950,1194–1195 ánh xạ processedBy từ transferStartedBy. A:556–558 báo “Đã chi” ngay ở IN_PROGRESS rồi mất nhãn sau PAID. A:198–209,271–278,609–632 có thể giữ trạng thái danh sách cũ dù details mới hơn. Retry start sinh khóa theo Date.now() ở action:133. S:237–255 giữ khóa trong ref đến khi thành công, báo thất bại dù có thể đã commit. Reload làm mất khóa.

- Kiểm thử hai Admin, một Creator, phản hồi đảo thứ tự, rớt ACK create/start/settle/reject và tải chi tiết lỗi. Dùng status từ details đúng mục và phiên tải mới nhất, chỉ hiện đã chi khi PAID. Khi chưa xác minh, khóa hành động chuyển tiếp, đọc lại yêu cầu/lượt gốc và số dư trước khi cho thử lại. Dùng khóa ổn định theo ý định, không lưu số tài khoản hoặc proof trong trình duyệt. Không phát lệnh chuyển lần hai vì timeout.
- Sửa S và C:66–87,804–829 hiển thị net gốc, đã giữ, đã chi và còn khả dụng từng dòng. C hiện dùng payout gần nhất để ghi “Đã chuyển tiền” cả khi mới chi một phần. S:588–598 dùng nguyên net + AVAILABLE kể cả khi bị giữ toàn bộ. `app/actions/instructor/types.ts:478–491` bổ sung trạng thái lượt tối thiểu đã có từ API để diễn giải đang xử lý/chờ đối soát. Giữ báo lỗi riêng khi lịch sử hoặc summary lỗi. Đọc lại sau khi quay lại tab và sau thao tác.
- Chạy nhóm 2 và kiểm bảng ví dụ §3.2 qua API, hai UI, reload. Sau từ chối chỉ giải phóng một lần. Sau PAID hai bên trùng payout, số tiền, trạng thái, ngày chi, số dư và lịch sử. Sau UNKNOWN giữ nguyên số tiền và không đề nghị chuyển lại. Không hiển thị thành công khi chưa đọc lại được kết quả.

### P1-3 · Tách thông báo thanh toán khỏi quyền học

**Lỗi hiển thị.** `CourseCheckoutModal.tsx:115–119,127–155,247–259` có thể thông báo “Thanh toán thành công” chỉ từ ACTIVE khi đọc đơn lỗi hoặc đơn chưa hoàn tất.

- Thêm ca ACTIVE + order lỗi/PENDING, COMPLETED + chưa ACTIVE và hai kết quả đến lệch nhau. Chỉ báo thành công thanh toán khi đúng đơn COMPLETED. Nếu chỉ có ACTIVE, cho vào học với thông báo về quyền học. Nếu đã thu nhưng chờ cấp quyền, hiện trạng thái chờ và kiểm tra lại, không mời mua lại.
- Kiểm tra nhóm 3 và luồng Web qua Kong bằng phản hồi chậm. Reload và redirect không tự thay đổi trạng thái.

### P2 · Hai cải thiện nhỏ, sau P0/P1

- S:521–563 ghi rõ “50 yêu cầu gần nhất” khi đủ 50, phân biệt ngày tạo và ngày chi. C:254 ghi rõ kỳ theo ngày tạo thu nhập, Admin theo ngày thanh toán. Kiểm tra 51 bản ghi và ngày sát cuối tháng. Không thay công thức hay xóa lịch sử.
- A:609–675 chỉ có nút từ chối ở PENDING dù API hỗ trợ APPROVED chưa có lượt chặn. Cho Admin có quyền review từ chối kèm lý do khi đã xác định chưa chuyển, kể cả sau NOT_SENT dứt khoát. Ẩn khi chưa rõ và giữ guard server. Test race reject/start, đúng một kết quả thắng, không giải phóng tiền của lệnh đang xử lý.

## 6. Kế hoạch kiểm chứng

Các lệnh sau là nhóm kiểm tra dự kiến. Xem mục 7 để biết phạm vi đã chạy. Chạy lại đúng nhóm trước và sau sửa. Kỳ vọng ban đầu ca mới thất bại đúng lý do, sau sửa 0 lỗi và không skip ca mục tiêu.

1. `pnpm --filter @lms/payment-service test test/lib/revenue-share.test.ts test/lib/earnings-service.test.ts test/order/order.sepay.contract.test.ts test/reconciliation/reconciliation.service.test.ts`
2. `pnpm --filter @lms/payment-service test test/payout/payout.controller.test.ts test/earnings/earnings.controller.test.ts test/reconciliation/admin-transactions.controller.test.ts` và `pnpm --filter web-client test src/app/actions/instructor/earnings.test.ts`
3. `pnpm --filter @lms/payment-service test test/sepay/sepay.controller.test.ts test/order/order.routes.test.ts test/lib/order-expiry.test.ts test/lib/outbox.test.ts` và `pnpm --filter web-client test src/app/actions/payment.test.ts`

**Kiểm chứng tích hợp riêng.** Xác minh target Development của từng owner/process bằng guard repo và quyền fixture. Kiểm capability thực tế trước khi đánh giá tạo mới. Dùng Playwright MCP desktop và API qua Kong trên stack hiện hữu, hai Admin, Creator chủ sở hữu, Creator khác và Learner. Kiểm từ chối actor sai/không active, reveal sai mục, lỗi dependency, double click, hai request khác key, biên 49.999/50.000/10.000.000/10.000.001, ngay trước và sau 168 giờ, trễ outbox và event lặp. So order, receipt, event, earning, allocation, attempt, payout, thông báo, audit và quyền học theo cùng định danh trước/sau reload.

Rà điều kiện và cleanup trước khi dùng lại `test/payout/payout-uncertainty.database.test.ts`, `tests/e2e/admin/admin-payout-reconciliation-acceptance.spec.ts`, `tests/e2e/creator/creator-earnings-statement.spec.ts` và `tests/e2e/creator/creator-wallet-payout-admin.spec.ts`. Chỉ dùng fixture mới được phép, bằng chứng ngân hàng mô phỏng ghi nhãn rõ, không tác động UNKNOWN hay accounting lịch sử. Không lấy unit hoặc callback mô phỏng thay cho nghiệm thu ngân hàng. Nếu thiếu cấu hình hoặc quyền thì báo phần chưa kiểm chứng, giữ chức năng độc lập.

## 7. Nhật ký triển khai · 12–13/12/2026

Checkout `binhdevk4`, HEAD `b72e78d0`, remote `9925eca1`. Thay đổi trong working tree. PO yêu cầu giữ nguyên giá trị rút nếu chuyển được chính xác. Tất cả lệnh rút đã dùng VND nguyên nên Admin chuyển đúng số tiền yêu cầu.

| Task | Trạng thái | Kết quả và giới hạn |
|---|---|---|
| P0-1 | FIXED | Sửa spec 12.855 → 8.999 + 3.856. Tái hiện sai ở 45 × 70% và 45.000 × 66,67%. Nhân phần vạn bằng BigInt và làm tròn nửa lên. Chặn giá lẻ trước khi tạo QR. |
| P0-2 | FIXED | Cả hai dạng lệnh cần attemptId, debitConfirmed và mã 3–200 ký tự sau trim. Proof gắn payout, lượt, số tiền, dấu nhận diện đích và mã. Xác minh người duyệt, người khởi tạo, trạng thái và phân bổ dưới khóa. Bản ghi thiếu dữ kiện dừng để đối soát. Retry cùng nội dung và actor không chi hay phát sự kiện lần hai. |
| P0-3 | FIXED | Checkout và SePay dùng chung khóa theo người mua và Course. Callback đầu hợp lệ hoàn tất đơn, đóng QR PENDING cùng khóa học. Khoản thu hợp lệ thứ hai vẫn có receipt, audit và MANUAL_REVIEW, không tạo earning hoặc outbox cấp quyền lần hai. Giữ nguyên cửa sổ giờ chuyển và xử lý retry. |
| P0-4 | FIXED | Payment trả HMAC theo chủ, phiên bản và đầy đủ đích. Khóa dòng hồ sơ và so trước khi giữ tiền. Cùng 4 số cuối vẫn phát hiện đổi tài khoản. Kiểm tra khóa lặp trước kiểm tra hồ sơ hiện tại. |
| P1-1 | FIXED | Lưu duyệt, từ chối và xác nhận trong snapshot Payment. Lượt chuyển lưu người khởi tạo, báo bất định và bằng chứng đối soát. Không ghi lý do tái xác thực đè lên adminNote. Creator chỉ nhận trường cho phép, cả khi retry. Reveal phải có proofId và Auth ghi audit thành công. |
| P1-2 | FIXED | Admin đọc lại chi tiết theo ID và lượt, kiểm tra người bắt đầu, tách người tất toán. Creator lưu khóa yêu cầu theo tài khoản và kiểm tra lại lịch sử, số dư. Phân biệt đang giữ, đã chi, còn khả dụng trên từng dòng. |
| P1-3 | FIXED | Đối chiếu ID đơn và Course. ACTIVE chỉ xác nhận quyền học. COMPLETED khi chưa có quyền hiển thị chờ cấp quyền và cho kiểm tra lại. |
| P2-1 | FIXED / KEPT | Creator ghi phạm vi 50 yêu cầu, ngày tạo và ngày chi, kỳ thu nhập theo ngày ghi nhận. Admin revenue đã nêu ngày thanh toán nên KEEP CURRENT. |
| P2-2 | FIXED | Cho từ chối sau duyệt có lý do nếu không có lượt chặn. Payment kiểm tra dưới khóa, không giải phóng tiền của lượt đang xử lý. |
| Nghiệm thu ghi và ngân hàng | DEFERRED | Chưa xác minh cạnh tranh cuối luồng trên DB, trình duyệt, mốc 51 yêu cầu và giao tháng. Không sử dụng giao dịch thực. |
| Chính sách | KEPT | 70/30, 168 giờ, 50.000–10.000.000 đồng. Giữ Auth, outbox, chuyển khoản thủ công, đối soát và các cờ hiện hữu. Không migration hoặc cập nhật lịch sử. |

### Xác minh

- PASS Payment, exit 0. Trong services/payment-service chạy `pnpm exec tsc --noEmit --pretty false`, `pnpm build` và `pnpm exec vitest run --exclude "dist/**" --exclude "**/*.database.test.ts" --maxWorkers 3`. 354 test, 33 tệp. Hai tệp *.database.test.ts ngoài lượt unit. Dữ liệu giả lập dùng trong unit không chứng minh đã chi tiền. Ví dụ 140.000 net, giữ 50.000 còn 90.000 khả dụng, từ chối về 140.000 hoặc tất toán còn 90.000 và 50.000 đã chi.
- PASS Web, exit 0. Chạy `pnpm --filter web-client exec tsc --noEmit --pretty false`, `pnpm --filter web-client build` và `pnpm --filter web-client test` cho 6 tệp thuộc src gồm app/actions/instructor/earnings.test.ts, app/actions/admin/payouts.test.ts, app/actions/payment.test.ts, lib/creator/creator-earnings.test.ts, lib/creator/creator-payout-intent.test.ts và components/payment/CourseCheckoutModal.test.ts. 25 test. Kiểm tra nhãn 49/50 bằng unit. Nếu trình duyệt không cho ghi sessionStorage, khóa thử lại chỉ còn trong bộ nhớ của trang, cần đọc lại lịch sử trước khi gửi lại sau reload.
- Review độc lập đọc source chiều thu, rút, UI và xử lý mất ACK. Không phát hiện lỗi Critical hoặc Important trong phạm vi đã xem. Đã bổ sung xác minh Admin khởi tạo lượt và loại bỏ thông báo tạo thành công trước khi đọc lại lịch sử. Chưa đánh giá thao tác người thật.
- PASS đối chứng 80.040 kết quả của bản build với Prisma.Decimal ROUND_HALF_UP, exit 0. Giá 0–10.000, 12.855, 45.000, 9.999.999.999 và MAX_SAFE_INTEGER trên tám tỷ lệ từ 0 đến 1. Có 146 sai khác với cách cũ chỉ riêng dải 0–10.000 tại 70%. Gross luôn bằng net cộng phí.
- PASS kiểm tra khóa với hai phiên Prisma READ ONLY trên Development Payment, exit 0. Dùng cặp UUID ngẫu nhiên, phiên thứ hai không lấy được cùng khóa khi phiên đầu còn giữ, lấy được sau khi kết thúc. Đây là kiểm tra khóa, chưa phải hai callback đồng thời qua HTTP.
- PASS đọc Development. Guard `node scripts/assert-development-env.mjs --service <owner> --connect` cho Payment và Learning, exit 0. Node kiểm lại bằng resolveAndVerifyDevelopmentTargets, xác minh database/schema và read-only trong từng transaction Repeatable Read rồi rollback. Dùng Payment controller đã build qua Prisma và truy vấn Learning riêng bằng pg. 40/40 đơn COMPLETED khớp gross/net/phí/Creator theo numeric, 25 Course không trùng người mua và khóa, 18 có receipt khớp tiền và 168 giờ. 3/3 Course có receipt khớp enrollment đúng phiên bản. 3 payout của 2 Creator khớp phân bổ, lịch sử và tổng số dư. Capability của tiến trình kiểm tra trả disabled. Hai snapshot khác thời điểm, không xác nhận mọi entitlement Path.
- SKIPPED kiểm thử ghi dữ liệu tài chính. Các suite cũ có bước tạo chứng từ mô phỏng, ghi PAID, replay hoặc xóa dữ liệu kế toán. Không bật cờ tạo rút, không khởi động worker để tác động lịch sử, không chạy lại UNKNOWN. Suite creator-wallet-payout-admin còn giả định một Admin duyệt là đã chi và tham chiếu null, không dùng làm tiêu chí nghiệm thu.
- NOT VERIFIED chuyển tiền ngân hàng thật, webhook thật, đối soát thực tế và hành trình ghi qua Kong/Kafka/hai Admin/Creator/Learner. Quyền học đã kiểm là dữ liệu hiện hữu.
