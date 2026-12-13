# NexEdu Engineering Techniques — Verification & Optimization Plan

**Ngày 12/12/2026 · IMPLEMENT → VERIFY · Kết quả và giới hạn kiểm chứng tại §7**

**Mục tiêu.** Xác định kết quả nào NexEdu có thể xác nhận sau một lần ghi, một lần giao lại hoặc một lần mất kết nối. Chỉ sửa khi có đường thực thi làm sai kết quả hoặc có lợi ích vận hành cụ thể.

**Mốc đối chiếu.** `binhdevk4@d1bd1ef45452` cùng toàn bộ thay đổi tại checkout, kể cả file chưa track. Nhánh local đi trước ref origin tại máy 2 commit. Không fetch hoặc đồng bộ. Ở bước lập kế hoạch ban đầu, chỉ đọc source, test, cấu hình khai báo và checkpoint. Không chạy ứng dụng, test, probe, DB, Kafka, Redis, provider hay tác vụ nền. Không có kết quả runtime mới.

## 1. Phạm vi và mức ưu tiên ban đầu

| Thứ tự | Loại | Hậu quả cần ngăn | Phạm vi đề nghị |
|---|---|---|---|
| P0 · V1a | Defect xác nhận qua source | Email bị bỏ qua vẫn thành `SENT` và có thể làm xác minh DLQ thành công | Platform giữ kết quả adapter đến bước ghi cuối |
| P0 · V1b | Defect phục hồi email broadcast | Lệnh thử lại cả đợt có thể gửi lại cho người nhận có kết quả bất định | Platform giữ và đối chiếu kết quả từng người trước khi xếp lại |
| P0 · V2 | Defect khi có giao trùng hoặc gián đoạn | Mất số lần xử lý DLQ, trùng khóa audit hoặc ghi `REPLAYED` thiếu audit | Learning giữ nguyên bằng chứng khi nhận lại, ghi kết quả và audit nguyên tử |
| P0 · V3 | Defect ở nhánh cạnh tranh | Consumer báo đã xử lý mua Course khi enrollment thắng cuộc chưa mang nguồn quyền của đơn | Learning dùng lại quy tắc đọc và đối chiếu sau xung đột unique |
| P1 · V4 | Defect khi mất phản hồi hoặc gửi đồng thời | Gửi thông báo trực tiếp nhiều lần hoặc chỉ lưu một kênh của lệnh BOTH | Web giữ mã lệnh, Platform ghi ý định một lần và phân biệt kết quả chưa rõ |
| P1 · V5 | Defect về phạm vi xác minh | Admin có thể thấy kết luận khớp cho đơn chưa được quét lại | Payment đối chiếu đúng mục, Web hiển thị phạm vi quét |
| P1 · V6 | Tối ưu có căn cứ | Worker giữ thêm một khóa cho từng event email ngay cả khi tắt mô phỏng lỗi | Platform chỉ đếm khi thực sự cần mô phỏng |
| P2 · V7 | Khoảng trống bằng chứng | Chưa đủ cơ sở cam kết phục hồi qua restart, tranh chấp thật hoặc tính mới tức thì | Chỉ kiểm chứng khi cần ra quyết định tương ứng ở §5 |

P0 phản ánh mức ảnh hưởng nếu đi vào nhánh đã chỉ ra. Chưa có số liệu tần suất, số đơn bị ảnh hưởng hay bằng chứng sự cố tại Production. V6 loại bỏ việc giữ dữ liệu không cần thiết có thể chỉ ra trực tiếp từ source. Chưa có căn cứ đổi hạ tầng hay thông số tải. Ưu tiên V1a, V1b, V2 và V3 theo từng owner. Có thể duyệt riêng từng mục.

### Nguồn quyết định và bằng chứng kế thừa

- [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md), [Product Completion](../roadmap/NEXEDU-PRODUCT-COMPLETION-MASTER-PLAN.md) §§11–12, [policy](../../AGENT-POLICY.md), [Backend Standards](../architecture/BACKEND-ARCHITECTURE-STANDARDS.md), [owner map](../architecture/SERVICE-OWNERSHIP.md), [ADR-019](../decisions/ADR-019-platform-service-ownership.md). Tính **sáu owner** theo composition root hiện tại. Catalog giữ một số định danh kỹ thuật `course-service`. Platform sở hữu Media và Notification. Mô tả bảy service cũ và [ADR-001](../decisions/ADR-001-consolidate-ai-into-learning-service.md) không mô tả topology AI hiện hành.
- [ADR-002](../decisions/ADR-002-simplify-course-read-architecture.md), [003](../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md), [004](../decisions/ADR-004-payment-model-reframing-reconciliation.md), [011](../decisions/ADR-011-sepay-and-google-oauth-boundaries.md) quy định nguồn dữ liệu, retry, đối soát, SePay và OAuth. [006](../decisions/ADR-006-course-versioning-and-publish-command.md), [007](../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [008](../decisions/ADR-008-assessment-lifecycle-and-grading-engine.md), [009](../decisions/ADR-009-completion-decision-certificate-media-contracts.md), [010](../decisions/ADR-010-lesson-ai-context-boundary.md), [014](../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [015](../decisions/ADR-015-unified-claim-level-knowledge-state.md) phân biệt snapshot, đáp án, điểm, bằng chứng học tập và nguồn AI.
- **E** = [Engineering Master Plan §5](NEXEDU-ENGINEERING-REVIEW-OPTIMIZATION-MASTER-PLAN.md#5-kết-quả-triển-khai-development-ngày-12122026) và [Engineering Techniques Report](NEXEDU-ENGINEERING-TECHNIQUES-REPORT.md). Ưu tiên kết quả sau sửa. Không tái sử dụng các nhãn NEEDS FIX trước sửa ở §2.
- **R1** = [Creator Path Pricing](../development/CREATOR-PATH-PRICING.md) ngày 06/12, hai hành trình Web/Kong/DB/Kafka và ca trial. **R2** = [Observability §§10.5–10.7](../roadmap/NEXEDU-OBSERVABILITY-AND-TECHNICAL-MONITORING-MASTER-PLAN.md), smoke 14 endpoint, monitoring và giới hạn nối trace. **R3** = [Creator video](../development/CREATOR-VIDEO-TRANSCRIPTION.md) phần upload, review và phát nội dung đã xuất bản.
- **AI** = [AI Functional Completion](../roadmap/NEXEDU-AI-FUNCTIONAL-COMPLETION-PLAN.md) AI-01 stabilization và AI-02 ngày 12/12. Đối chiếu [Agent Standards §§5, 9–11](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md), [Unified MVP §24.3](../ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md) và [Unified AI](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md). Giữ nguyên nghiệm thu chức năng, P5 LIVE STOP và nghĩa vụ UNKNOWN. Bằng chứng Operator cũ chỉ cho hành trình đã ghi.

| Kết quả giữ nguyên | Bằng chứng đã có | Giới hạn khi dùng lại |
|---|---|---|
| E1 · mua và cấp quyền | Payment 141/141, Learning 41/41, R1 có webhook ký và giao trùng | R1 trước diff hiện tại. Không suy ra mọi xen kẽ ghi đồng thời, thanh toán thật hay mọi thứ tự event lịch sử |
| E2–E3 · assessment | Learning 57/57, Web 4/4, một giao dịch PostgreSQL rollback giữ B revision 2, chặn A cũ, trả cùng ID grade | Một transaction chưa đo hai session cạnh tranh hoặc ngắt thật sau grade |
| E4 · publication | Payment 21/21 và Learning 9/9, mỗi owner một ca PostgreSQL từ chối claim cũ | Chỉ chứng minh quyền ghi cuối. Kafka vẫn có thể giao lại |
| E5 · bàn giao | 138/138 trên ba suite, gồm mất callback, Coach còn claim và Analyst độc lập | Fixture trong process, chưa chứng minh restart qua DB/Kafka/Redis |
| E6 · ACK intent | Auth 21/21, Payment 6/6, Catalog 3/3, Platform controller 60/60 | `DELIVERED` ở sender xác nhận Platform nhận intent. V1a xét email Kafka riêng |
| E7 · cache | 21/21 cho Category, Admin, Creator review | Xác nhận key ở writer, chưa đo race reader ghi muộn |
| AI-01 và AI-02 | Có lượt LIVE đại diện về nguồn. AI-02 có 398 ca AI, 232 Web, 13 common và Playwright desktop lặp hai lần | Không suy ra mọi prompt sau sửa đã LIVE, hiệu năng tải cao, Owner Apply mới hay hiệu quả học tập |

Các nhóm test có giao nhau. Không cộng số ca. Không thay đổi kế hoạch cũ, báo cáo, quyền vận hành hoặc trạng thái qualification.

## 2. Cách đọc inventory

Mỗi dòng ghi một thuộc tính ở workflow cụ thể. **A** = ACTIVE & VERIFIED trong giới hạn được nêu. **F** = ACTIVE — NEEDS FIX, đã lần được nhánh vi phạm. **L** = PARTIAL / LIMITED, có giới hạn hoặc thiếu quan sát ở boundary liên quan. **I** = INACTIVE / UNUSED trong luồng nêu tên. **N** = NOT IMPLEMENTED / NOT APPLICABLE. **S** là đọc source và caller, **T** là đọc assertion có sẵn, chưa chạy lại. E, R và AI là checkpoint trên. Nhãn A cần bằng chứng ngoài việc file có tồn tại. Không suy rộng từ một endpoint ra toàn hệ thống.

Đường dẫn từ repo root. `W/` = `apps/web-client/src/`, `P/`, `L/`, `C/`, `U/`, `F/`, `A/` lần lượt là `services/{payment,learning,catalog,auth,platform,ai}-service/src/`. Thay dấu `/` bằng `#` sau mã owner để tra dưới `test/` cùng service. `K/` = `packages/kafka-client/src/`, `N/` = `packages/nestjs-common/src/`. Dòng và tên hàm là mốc tra cứu trên working tree.

### A. Communication & Integration

| Mã · kỹ thuật | Đường gọi và giá trị thực tế | Trạng thái · bằng chứng và ranh giới |
|---|---|---|
| A1 · Web BFF và API Gateway | `W/app/actions/assessment.ts` → `W/lib/server/api-client.ts:168–210` → `kong.yml` → `L/modules/assessment/assessment.controller.ts:35–92`. Server action lấy phiên, chuyển tiếp qua gateway, trả trạng thái cho Web | A · E2, R1, AI-02. BFF xử lý phiên và định dạng, Kong xác minh danh tính |
| A2 · API nội bộ | `L/infrastructure/clients/payment-client.ts:10–39` → `P/order/order.controller.ts:1243–1264`. Khi thêm Content, Learning hỏi Payment bằng đơn, người mua và Path | A · E1, `L/modules/learning/creator-path-purchase-updates.test.ts`. Lỗi đọc không đủ căn cứ cấp thêm hay thu hồi |
| A3 · adapter bên ngoài | `F/notification/email-delivery.service.ts` → `F/notification/resend.adapter.ts:109–240` kiểm message ID, truyền idempotency key và phân loại bất định | F · T `F#notification/resend.adapter.test.ts`. Nhánh email giao dịch mất kết quả skip ở lớp gọi, V1a. Không suy từ provider nhận sang hộp thư đích |
| A4 · webhook | `kong.yml:674–711` → `P/lib/sepay.ts:180–194` → `P/sepay/sepay.controller.ts:312`. HMAC trên raw body, cửa sổ 300 giây, chiều tiền, tài khoản, mã và số tiền nguyên | A · E1, R1, `tests/architecture/sepay-gateway-contract.test.ts`. Redirect trình duyệt không cấp quyền |
| A5 · OAuth callback và handoff | `U/auth/auth.controller.ts:148–206` → `U/auth/google-oauth.service.ts:43–119,189–230,341`. State một lần, PKCE, nonce và handoff tách chuyển hướng khỏi phiên | A · T `U#auth/google-auth.service.test.ts:117–200` kiểm state trùng, tài khoản inactive, hash. Chưa xác nhận Google LIVE hiện tại |
| A6 · hợp đồng và stream | `packages/types/src/index.ts` và `W/lib/server/api-client.ts:42–95`. JSON dùng envelope, media chuyển stream. `F/media/media.controller.ts:81–185` kiểm Range, chiều dài và quyền trước khi trả byte | A · T `F#media/media.controller.test.ts:93–156`, R3. Giữ ngoại lệ webhook/stream, không ép JSON hay cache byte riêng tư |

### B. Data & Performance

| Mã · kỹ thuật | Đường gọi và giá trị thực tế | Trạng thái · bằng chứng và ranh giới |
|---|---|---|
| B1 · DB per service | Sáu `services/*-service/src/app.module.ts` và schema riêng. Payment đọc snapshot Learning/Catalog qua `P/reconciliation/reconciliation.service.ts:129–176`, giữ quyền ghi tại owner | A · T `tests/architecture/service-database-isolation.test.ts`, R1 và AI-02. Giới hạn ở đường đã trace, không chứng nhận phân quyền DB vật lý |
| B2 · pooling và vòng đời | `L/prisma/prisma.service.ts` → `L/infrastructure/runtime/prisma-adapter.ts:15–35`. `C/lib/prisma-adapter.ts`, `U/lib/prisma-adapter.ts` đặt max. `A/infrastructure/prisma/prisma.service.ts` dùng PrismaPg. `P/main.ts:54–82` truyền chung client cho worker | L · S. Cấu hình theo owner/process, chưa đo chờ pool, số kết nối thực hay bão hòa. Giữ giới hạn |
| B3 · cache-aside | `C/modules/course/application/course-query.service.ts:349–377` → `packages/cache/src/index.ts:86–119`. Hit bỏ truy vấn tương ứng, miss/lỗi đọc dùng loader, giới hạn payload ghi | A · T `packages/cache/test/index.test.ts`, E7. Không có số đo hit rate hoặc latency tiết kiệm |
| B4 · TTL và invalidation | List 180 giây, category/price 600 giây. `C/modules/course/application/course-cache.ts` xóa theo pattern và khóa public-v2 sau publish, đổi trạng thái, category | A · E7 cho tập khóa. L · `setEx` bất đồng bộ cho phép reader cũ ghi sau invalidation. TTL tính từ lúc ghi. Chưa có bằng chứng vượt chính sách |
| B5 · batch và giới hạn truy vấn | `L/infrastructure/messaging/kafka-consumer.ts:369–386` chia nhóm đọc phiên bản Path theo 4 để tránh chiếm hết slot Catalog | A · `L#lib/creator-path-kafka-consumer.test.ts:272`, R1. Không suy ra throughput nhiều replica |
| B6 · snapshot phiên bản và lớp cập nhật | `C/modules/course/application/course-publish.service.ts:214–283` → bản publish. `L/modules/learning/creator-practice-source.ts` và `L/modules/learning/creator-practice-submission/creator-practice-submission.service.ts:372–406` chọn practice đã xuất bản đúng lesson, giữ pin của enrollment | A · T `L/modules/learning/creator-practice-submission/creator-practice-submission.service.test.ts:175–222`, R3. Không áp quy tắc latest cho bài thi hay điểm cũ |
| B7 · lưu giữ có giới hạn | `P/lib/outbox.ts:139–155` dọn payload PUBLISHED đủ điều kiện, giữ bằng chứng xử lý theo chính sách | A · E4 và `P#lib/outbox.test.ts`. Không mở rộng sang receipt, audit hay trạng thái bất định |
| B8 · self-Kafka read model | ADR-002 đã bỏ worker Catalog tự publish để dựng read model. Reader B3 đi thẳng cache/DB. `C/lib/kafka-consumer.ts` vẫn nhận tín hiệu enrollment | I · S. Không phục hồi worker cũ |
| B9 · bộ đếm mô phỏng lỗi | `F/notification/notification-events.service.ts:74,205–211` giữ eventId trong Map suốt vòng đời service, kể cả khi số lần cần mô phỏng bằng 0 | F · S, V6. Có chi phí giữ khóa theo số ID khác nhau, chưa có số đo RAM |

### C. Concurrency & Consistency

| Mã · kỹ thuật | Đường gọi và giá trị thực tế | Trạng thái · bằng chứng và ranh giới |
|---|---|---|
| C1 · transaction và khóa ghi | `P/sepay/sepay.controller.ts:116–308` đối chiếu receipt, khóa checkout/order và ghi order, audit, earning, outbox trong transaction. `P/lib/order-expiry.ts:21–46` dùng cùng khóa order | A · E1, R1. Order là aggregate vận hành, `OrderEvent` lưu lịch sử. Commit chỉ bảo đảm phần Payment |
| C2 · khóa dòng và revision | `L/modules/assessment/assessment-attempt-lock.ts` → `assessment-attempt.service.ts` khóa enrollment rồi attempt, đọc lại quyền, hạn và revision. `W/components/learning/lesson/assessment-panel.tsx` đọc lại khi mất ACK | A · E2. Revision cũ nhận 409, đọc lại lỗi thì chặn ghi. V7 nếu cần cam kết hai kết nối |
| C3 · idempotent command | `L/modules/roadmap-knowledge/roadmap/personal-roadmap.service.ts:759,1567,1632` → `personal-roadmap-command.ts:35–87`. Receipt theo owner và command, hash bao gồm thao tác, đích, payload. Khóa trong transaction | A · T `L#roadmap/personal-roadmap-command.test.ts:15–50`. Lệnh cũ trả ACK gốc, key khác nghĩa bị từ chối |
| C4 · Serializable và CAS | `L/modules/learning/creator-practice-submission/creator-practice-submission.service.ts:150–212,338–370,441`. Chỉ mở lần nộp mới sau yêu cầu sửa, review kiểm SUBMITTED và updatedAt | A · T suite cùng thư mục. Feedback Creator không sinh điểm thi |
| C5 · lease và fencing | `P/lib/outbox.ts`, `L/infrastructure/messaging/outbox.ts`. Status cùng updatedAt tăng theo claim chặn worker cũ sau reclaim. Ba sender thông báo dùng attemptCount | A · E4, E6. Phiên bản claim bảo vệ ghi DB, không ngăn tuyệt đối hai lần gửi ra mạng |
| C6 · nhiều nguồn quyền và pin | `L/infrastructure/messaging/kafka-consumer.ts:356–479` kiểm requestKey/hash, giữ pin Content đã sở hữu và thêm PATH_ORDER. `services/learning-service/prisma/schema.prisma:69–115` | A · R1, E1, `L#lib/creator-path-kafka-consumer.test.ts:126–164,339`. Manifest và nguồn quyền khác enrollment |
| C7 · xử lý xung đột unique Course | Cùng consumer dòng 103–206 và 256–269. Nhánh P2002 chỉ thấy một enrollment đã kết luận trùng, bỏ kiểm chứng nguồn đơn | F · T `L#lib/kafka-consumer.test.ts:216–231` chỉ cho winner cùng đơn. V3 |
| C8 · chống gửi lại lệnh Admin | `W/app/actions/admin/ops.ts:275–294` sinh UUID mỗi lần. `F/notification/notification.service.ts:515–705` tra trước rồi upsert theo kênh | F · V4. Đã chống một số replay cùng ID, chưa bảo vệ lần gửi bị mất phản hồi hoặc hai yêu cầu cùng lúc |

### D. Async Messaging

| Mã · kỹ thuật | Đường gọi và giá trị thực tế | Trạng thái · bằng chứng và ranh giới |
|---|---|---|
| D1 · event-driven, fan-out | `P/main.ts:54–65` → `P/lib/outbox.ts` → `K/index.ts:919–955` → Learning cấp quyền, `P/lib/kafka-consumer.ts:41–82` bảo đảm earning, `F/notification/notification-events.service.ts:354–450` xử lý thông báo | A · R1, E1. Phụ thuộc cấu hình worker/broker. Mỗi consumer có kết quả độc lập |
| D2 · transactional outbox | C1 và `L/infrastructure/messaging/kafka-consumer.ts:210–250` lưu thay đổi cùng bản ghi cần publish. Unique dedupeKey, ID bền, retry và requeue thuộc producer | A · E4 và R1. DB và Kafka không commit trong cùng transaction |
| D3 · consumer idempotent và offset | `K/index.ts:1108–1248` kiểm envelope/schema, xử lý hoặc chuyển retry/DLQ trước commit offset. `C/lib/kafka-consumer.ts` xử lý enrollment signal | A · R1 cho Path/trial. Lỗi commit sau khi handler thành công vẫn có thể giao lại. C7 và D5 là ngoại lệ cần sửa |
| D4 · background job và drain | `P/main.ts:54–82` khởi động, dừng expiry, release, outbox và consumer. `F/notification/notification-events.service.ts:120–156` ngừng nhận và đợi consumer trước disconnect | A · E4/E6, T `P#lib/outbox-drain.test.ts`. Dừng có kiểm soát khác với process bị ngắt |
| D5 · lưu DLQ và command recovery | `L/infrastructure/messaging/dlq-processor.ts:66–117` upsert theo topic, consumer, event. `L/infrastructure/recovery/dlq.controller.ts:394–573` claim, gọi owner rồi verify | F · V2. Unique chống thêm dòng nhưng chưa giữ nguyên số lần xử lý. `L#lib/dlq-processor.lifecycle.test.ts` chỉ kiểm drain |
| D6 · ACK HTTP của notification outbox | `U/notification-outbox/notification-outbox.ts`, `P/lib/notification-outbox.ts`, `C/infrastructure/messaging/notification-outbox/notification-outbox.ts` → `F/notification/notification.controller.ts`. Cần HTTP hợp lệ và `success === true` | A · E6. Giữ sender và fence. Cần phân biệt bước gửi email D7 |
| D7 · kết quả giao email sự kiện | `F/notification/notification-events.service.ts:186–233,339–351,354–450,597–638`. Ghi dấu bất định trước gửi, chỉ retry lỗi xác định. Có bỏ qua hợp lệ cho trial và Content thuộc Path | F · V1a. Cả log và readback phải phản ánh đúng trường hợp bỏ qua |
| D8 · thông báo nhiều người nhận | `F/notification/notification-events.service.ts:525–552`, upsert theo event và từng Admin. `verifyDeadLetter` đếm SENT theo prefix | L · T `F#notification/notification-events.service.test.ts:421–479`. Có ít nhất một dòng không chứng minh đủ mọi Admin. Handler đợi toàn bộ Promise trước khi trả thành công. Chưa có yêu cầu snapshot thành viên hay bằng chứng mất thông báo, giữ nguyên |
| D9 · hàng đợi broadcast theo người nhận | `F/notification/notification-broadcast.service.ts:93–143,179–244,337–399` chụp danh sách, claim theo batch và tạo ID từng kênh. Bảng recipient và Notification lưu hai phần của kết quả | F · T `F#notification/notification-broadcast.service.test.ts:93–158,188–233`. Claim ngăn ghi nhầm recipient, nhưng retry cả đợt làm mất phân biệt lỗi chưa rõ kết quả. V1b |

### E. Resilience & Recovery

| Mã · kỹ thuật | Đường gọi và giá trị thực tế | Trạng thái · bằng chứng và ranh giới |
|---|---|---|
| E.a · deadline, abort và giới hạn đồng thời | `P/lib/course-client.ts:33,96` → `P/lib/http.ts` → `N/http/dependency-policy.ts:67–105`. Deadline con, abort, giới hạn theo dependency/capability và process, 8 read, 4 write | A · T `packages/nestjs-common/test/http/dependency-policy.test.ts`. Khi bị chặn trước gửi giữ NOT_SENT. Không quy đổi thành công suất cụm |
| E.b · circuit breaker | Cùng policy dòng 44–182, lưu trạng thái trong Map, mở sau chuỗi lỗi transient đủ ngưỡng, half-open cho một probe | A · T suite trên. Wrapper Payment không tạo breaker riêng. Không có nhu cầu đồng bộ breaker toàn cụm |
| E.c · retry, backoff và DLQ | HTTP đọc hoặc write có bằng chứng idempotency được retry tối đa một lần trong deadline, xét Retry-After. `U/notification-outbox/notification-outbox.ts:109` tăng theo lũy thừa có trần. `P/lib/outbox.ts:331–334` đợi cố định. `K/index.ts:1306–1386` có hai retry 30 giây cho các topic nghiệp vụ được khai báo | A · ADR-003, E4/E6, T policy. Không gắn nhãn exponential cho Kafka hay áp retry nội bộ cho webhook hoặc inference bất định |
| E.d · khôi phục điểm và completion | `L/modules/assessment/deterministic-grading.service.ts` chấm đáp án đã commit, phân biệt system decision và regrade. `L/modules/learning/completion.service.ts:16–104` khóa enrollment, dùng fingerprint evidence để tái sử dụng quyết định | A · E3, T `L#learning/completion.service.test.ts:106–172`. Chưa có crash thật giữa chấm và cấp chứng chỉ |
| E.e · đối soát giữa owner | `P/reconciliation/reconciliation.service.ts:110–176,505–656` so đơn, nguồn quyền, signal và earning. Scan có giới hạn và giữ sai lệch ngoài tập đã đối chiếu | F · T `P#reconciliation/reconciliation.service.test.ts:45–118` xác nhận giới hạn. V5 cho thao tác xác minh mục cụ thể |
| E.f · job có checkpoint trước dispatch | `C/modules/transcription/transcription.worker.ts:74–110,147–204` claim, heartbeat, reserve giây, đánh dấu dispatchedAt. Hết lease trước gửi được xếp lại, sau mốc gửi ghi DISPATCH_OUTCOME_UNKNOWN | L · S, R3 chỉ cho journey upload/review. Bảo toàn quota, không lặp provider khi thiếu kết quả |
| E.g · khôi phục tác vụ AI | `A/learning-operator/jobs/background-job-recovery.service.ts:62–106` đối chiếu deliveryRevision và lease. `A/agent-core/unified-run.ts:14–75` tách NOT_SENT và UNKNOWN khi hủy | A · T `A#learning-operator/jobs/background-job-recovery.service.test.ts`, `A#unified-ai/unified-run.test.ts`. Thiếu bằng chứng gửi không đủ để kết luận chi phí bằng 0 |
| E.h · readback sau mất kết nối Web | `W/components/roadmap/personal/operator/unified-workspace-focus.tsx:396`. Khi còn pendingTurnId, đợi GET xong rồi hẹn lần sau, giữ phiên bản mới hơn và đọc lại sau timeout | A · AI-02 có GET chậm 2 giây, reload và chặn bấm đôi. Không gửi lại lệnh phân tích ngầm |

### F. Security & Access Control

| Mã · kỹ thuật | Đường gọi và giá trị thực tế | Trạng thái · bằng chứng và ranh giới |
|---|---|---|
| F1 · JWT, RBAC và capability | `kong.yml:599–674,1008–1080` loại header identity của client, kiểm JWT, gắn danh tính. `N/guards/auth.guard.ts`, `N/guards/roles.guard.ts`, `P/auth/active-account.guard.ts` và `L/infrastructure/recovery/dlq.controller.ts:394–421` kiểm actor/capability hiện hành | A · T `packages/nestjs-common/test/guards/guards.test.ts`, `L#measurement/admin-dlq-capability.test.ts`, E1. Quyền Admin chung chưa đủ cho ops.recovery |
| F2 · authorization theo đối tượng | A2 kiểm user, Path, order, trạng thái và proof. `F/media/course-attachment-authorization.service.ts` phối hợp kiểm tài khoản và quyền trên asset trước stream | A · T `F#media/course-attachment-authorization.service.test.ts`, E1. Không dùng URL tạm làm quyền vĩnh viễn |
| F3 · xác thực nội bộ | `N/guards/internal.guard.ts:29–69` kiểm caller, secret, scope và token theo cấu hình. `L/modules/agent-owner/agent-owner.controller.ts:31,137–207` còn dùng `N/guards/service-token.guard.ts` + `N/http/service-auth.ts:135–217` ràng buộc purpose, issuer/audience, request, thời gian và intent khi yêu cầu | A · T `packages/nestjs-common/test/http/service-auth.test.ts`, `packages/nestjs-common/test/guards/service-token.guard.test.ts`. Không khẳng định mọi route dùng cùng lớp token hay đã kiểm cấu hình bí mật |
| F4 · validation và chống lộ thông tin | `L/modules/assessment/assessment.controller.ts:40–85` parse input unknown, `K/index.ts:1130–1184` kiểm envelope và payload có schema. `N/filters/api-exception.filter.ts` và Web BFF có mapping lỗi | A · E2/E3, AI-02 cho các contract cụ thể. L · chưa kiểm toàn bộ message fallback và mọi handler |
| F5 · phiên và refresh rotation | `U/auth/auth.controller.ts:29` → `U/auth/session.service.ts:179–260` nhận diện refresh đã xoay, kiểm phiên và ghi trong giao dịch | A · T `U#auth/auth.service.test.ts:276–336` cho hash và giới hạn Admin. Chưa xác nhận tranh chấp nhiều tab ở runtime |
| F6 · giới hạn tải tại biên | `kong.yml:608,1017` có rate limiting. `F/media/media.controller.ts` giới hạn số lượt đọc đồng thời và giải phóng slot khi đóng | L · S cho cấu hình gateway, T `F#media/media.controller.test.ts:93,156` cho slot. Chưa đo giới hạn hiệu dụng nhiều process, không tăng trần |

### G. AI Engineering

| Mã · kỹ thuật | Đường gọi và giá trị thực tế | Trạng thái · bằng chứng và ranh giới |
|---|---|---|
| G1 · chọn engine và ủy quyền | `W/components/roadmap/personal/operator/agent-workspace.tsx:692` → `W/lib/server/learning-companion-bff.ts:72–97,149–177` → `A/learning-companion/companion.service.ts:3134–3143,6583–6604`. Main chọn trả lời hoặc tạo child với packet, quyền và giới hạn | A · AI-01, E5. `packages/types/src/learning-companion.ts:131–141` còn hỗ trợ thiếu engineVersion. Giữ compatibility, không gán mọi kết quả Unified cho Legacy |
| G2 · JOIN và handoff | `A/agent-core/child-task.service.ts:436–560` giữ claim JOIN_CHILD v4 trong khi chờ Coach, đọc artifact sau mất callback. `A/learning-companion/study-session.service.ts:806–918,976–985` kiểm binding, lease, consent, epoch và expiry | A · E5 cho mô phỏng, L · V7 cho restart. Không tạo Coach cho Analyst độc lập hoặc suy luận lại khi đã có reservation bất định |
| G3 · grounding, provenance và giới hạn nguồn | `A/learning-companion/unified-companion.service.ts:193–310,832–835` và `unified-context.ts` chọn đoạn theo nguồn, lưu hash, ref, revision, hạn chế đề xuất khi owner-read thiếu. Web gửi lựa chọn qua `companionResolveContexts` | A · AI-01 có lượt thật, AI-02 kiểm observation thiếu và quyền. L · chưa chứng minh câu chữ mọi biến thể sau sửa. Không dùng kiến thức model thay dữ liệu riêng |
| G4 · CPM, routing và budget | `A/capabilities/ai-capability.service.ts:970` trả route set theo task, `A/learning-companion/unified-companion.service.ts:529–547,1059–1098` kiểm profile/terms, reserve trước submit và settle qua `A/agent-core/unified-run.ts` | A · AI-01/02, T `A#unified-ai/unified-run.test.ts`. Tách cấu hình, sức khỏe và kết quả. Không suy model đang chạy, chi phí hay quyền gọi từ thứ tự route lịch sử |
| G5 · admission phân tán | `A/learning-operator/jobs/background-job-worker.service.ts` → `background-worker-permit.store.ts:11–29` dùng Redis TIME, Lua và sorted set có hạn để giới hạn đồng thời toàn cục và theo owner | L · T `A#learning-operator/jobs/background-worker-permit.store.test.ts`. Permit bảo vệ công suất, claim DB bảo vệ quyền ghi. Không tái chạy qualification Redis |
| G6 · HITL, receipt và readback | `W/lib/server/learning-companion-bff.ts:84–97` và `L/modules/agent-owner/agent-owner.controller.ts` tách prepare, confirm, execute, receipt và readback. Owner kiểm quyền, revision, đích và fence. Consent CHAT_ONLY không cấp quyền ghi | A · Unified MVP §24.3 cho CREATE lịch sử, AI-02 cho chặn PREPARE thiếu nguồn. L · chưa nghiệm thu Apply mới. Không coi chat đồng ý hay HTTP 202 là kết quả đã ghi |
| G7 · bộ nhớ có phạm vi | `A/learning-companion/conversation-memory.ts:24–70`, `study-memory.ts` và `unified-companion.service.ts` lọc theo owner, trạng thái và thời gian, chỉ chiếu phần có thể dùng | A · AI-02, T `A#unified-ai/conversation-memory.test.ts` và `study-memory.test.ts`. Memory không cấp quyền đọc nguồn mới |
| G8 · chấm tất định trong Coach | `A/learning-companion/study-session.service.ts` nhánh RESPOND của BATCH_MCQ_V1 kiểm revision/hash và chấm correctIndex trên server, trả projection sau commit | A · AI-02 có ghi, đọc lại và kiểm reload bằng desktop. Không suy ra điểm assessment, mastery hoặc SLA |
| G9 · phân biệt loại bằng chứng | `C/modules/transcription/transcription.worker.ts:189–204`, `C/lib/transcript-context.ts` phân biệt bản dịch, verbatim và AI context. `L/modules/roadmap-knowledge/foundation/foundation.controller.ts:543–626` dùng `L/modules/roadmap-knowledge/knowledge/retrieval-policy.ts` cho lịch ôn fixed-v2 | L · R3, T `L#foundation/retrieval-policy.test.ts`. Lịch luyện nhớ và truy xuất nguồn cho model là hai mục đích riêng. Không dùng bản dịch thay verbatim hoặc suy mastery từ một đáp án |

### H. Observability

| Mã · kỹ thuật | Đường gọi và giá trị thực tế | Trạng thái · bằng chứng và ranh giới |
|---|---|---|
| H1 · log và redaction | `packages/logger/src/index.ts:5–33` lọc trace ID, che key nhạy cảm. `N/middleware/logging.middleware.ts:12–56` giảm log nhận GET livez trong Development, giữ cảnh báo | A · T `packages/logger/test/index.test.ts`, AI-02 đo 12 dòng xuống 0 trong 12 giây. Không chứng minh giảm CPU hoặc che được mọi chuỗi tự do |
| H2 · correlation và distributed tracing | `N/observability/trace-context.ts`, `N/http/service-auth.ts:319–331`, `K/index.ts:363–381,1279–1293` nối ngữ cảnh HTTP/Kafka. `packages/logger/src/telemetry.ts:38–82` xuất OTLP theo điều kiện và sampling | L · R2. trace_id hỗ trợ tra cứu khi không có span. Chưa có trace đầy đủ cho mọi consumer hoặc tự động bao Prisma/Redis |
| H3 · metrics và monitoring | `K/index.ts:92–110`, `P/observability/outbox-metrics.ts`, `L/infrastructure/observability/outbox-metrics.ts` và `N/observability/owner-outbox-metrics.ts` đo lag, backlog, tuổi event và readiness khi probe | A · R2 và T `packages/nestjs-common/test/observability/owner-outbox-metrics.test.ts` cho tín hiệu. E8 deferred, chưa có số đo overhead |
| H4 · liveness, readiness và phục hồi tiến trình | `scripts/development/auth-supervisor.mjs` → `scripts/development/auth-process-runtime.mjs` → `U/health/health.controller.ts`. `P/health/health.controller.ts:12–45` kiểm DB ở readyz, `F/health/health.controller.ts:32–84` xét thêm trạng thái module, `A/health/health.controller.ts:30–68` có kiểm authority | A · R2 và AI-02. Liveness chứng minh tiến trình phản hồi, readiness từng owner có giới hạn, không xác nhận inference hay toàn bộ worker khỏe |

### Kết luận kiến trúc ngoài danh sách ban đầu

| Nhận định | Trạng thái và căn cứ |
|---|---|
| Full event sourcing cho Payment | N · ADR-004, C1. Không tái dựng Order bằng phát lại lịch sử |
| Exactly-once xuyên PostgreSQL, Kafka và nhà cung cấp | N · D1–D5. Giữ at-least-once với hiệu ứng nghiệp vụ idempotent và xác minh tại owner |
| Cache làm bằng chứng cấp quyền, breaker phân tán toàn cụm hoặc vector DB bắt buộc cho grounding | N · A2, B3, E.b, G3. Không có nhu cầu đã chứng minh để thêm các cơ chế này |
| Kafka riêng cho CRUD Catalog, token chat hay một engine recovery mới | I cho read model Catalog đã nghỉ, N cho phần còn lại. ADR-002/003, B8, G2. Dùng lại command, outbox, job và receipt hiện có |

## 3. Kế hoạch kiểm chứng từng lỗi

Các bước dưới đây mô tả kế hoạch ban đầu. §7 ghi kết quả thực chạy, kể cả các phần chưa kiểm chứng. Thứ tự trong từng mục là tái hiện bằng test hẹp, sửa ở nơi sở hữu dữ liệu, kiểm lại rồi review độc lập. Nếu không tái hiện được vì đã có guard khác, ghi phản chứng và đóng phần sửa. Không dùng kết quả test giả lập để thay kiểm chứng owner DB, trình duyệt hoặc broker.

### V1a · P0 · Ghi đúng kết quả email giao dịch

**Lỗi.** [Adapter](../../services/platform-service/src/notification/resend.adapter.ts#L151) trả `skippedByConfig: true` khi tắt gửi hoặc dùng mock hợp lệ. `sendEmail` dòng 209–216 bỏ giá trị này. [EmailDeliveryService](../../services/platform-service/src/notification/email-delivery.service.ts#L24) trả void. [Consumer](../../services/platform-service/src/notification/notification-events.service.ts#L186) coi promise resolve là đủ để ghi SENT, sentAt và xóa lỗi. `verifyDeadLetter` dòng 339–351 đếm SENT, [Learning](../../services/learning-service/src/infrastructure/recovery/dlq.controller.ts#L821) có thể xác nhận nhầm. Cùng file Platform dòng 321 còn tạo kết quả SENT khi đọc lại không có bản ghi. Các nhánh Admin và Auth có hợp đồng riêng.

- **Tái hiện.** Mở rộng `F#notification/resend.adapter.test.ts`, `F#notification/email-delivery.service.test.ts` và `F#notification/notification-events.service.test.ts` cho flag tắt, mock, có message ID, 2xx thiếu ID, mất ACK, mất bản ghi readback. Test hiện tại ở dòng 169–232 và 464–480 dùng kết quả mailer/count dựng sẵn. Kiểm cả Course, Path và enrollment, không gửi ra ngoài.
- **Sửa tối thiểu.** Truyền kết quả có kiểu qua hai lớp, phân biệt tắt gửi và mô phỏng tại adapter. Chỉ ghi SENT sau receipt hợp lệ và đúng claim. Giữ proof tối thiểu trong metadata hiện có theo quy tắc redaction. Dùng trạng thái sẵn có trong `services/platform-service/prisma/schema.prisma:140–166`. Đề nghị FAILED với lý do `EMAIL_DISABLED_BY_CONFIG` không tự retry cho cấu hình tắt, MOCKED cho mô phỏng, sentAt trống ở cả hai. Không ném lỗi để gây Kafka retry khi chủ động bỏ qua. Log theo kết quả, bỏ success dự phòng. Giữ UNCERTAIN sau dispatch chưa rõ, kể cả khi gửi xong nhưng ghi DB thất bại.
- **Nghiệm thu.** Không có lệnh gửi thật khi tắt/mock, không log thành công, không xác minh DLQ là đã gửi. Receipt hợp lệ chỉ tạo một kết quả cho cùng event. Đọc lại thiếu bằng chứng phải trả chưa xác nhận. Giữ hành vi retry lỗi xác định và E6. Với SENT cũ thiếu proof, không khẳng định giao thật hoặc tự sửa lịch sử. Tách kết quả xác minh theo channel, giữ IN_APP.
- **Phụ thuộc và hoàn nguyên.** Chốt mapping trạng thái với Platform và caller admin trước sửa. Cần đồng bộ adapter, worker và mock. Nếu giao trùng hoặc DLQ xác nhận sai, chặn phát hành thay đổi, giữ bằng chứng và hoàn nguyên nhóm code tương thích. Không gửi bù hoặc gắn receipt giả.

### V1b · P0 · Không gửi lại email broadcast khi kết quả chưa rõ

**Lỗi.** Nút “Thử lại phần lỗi” ở `W/components/admin/admin-notification-broadcast-panel.tsx:408` → `W/app/actions/admin/ops.ts:313` → `F/notification/notification.controller.ts:501–515` → [retry](../../services/platform-service/src/notification/notification-broadcast.service.ts#L179). Nhánh gửi dòng 337–399 ghi EMAIL_DELIVERY_UNCERTAIN trên Notification nhưng gộp lastErrorCode của recipient thành lỗi chung. Lệnh batch đưa mọi FAILED về PENDING. Worker gửi theo danh sách claim trước khi upsert kết quả. Guard ở `F/notification/notification-events.service.ts:252–257` chỉ bảo vệ lệnh đơn. Cùng eventId làm khóa nhà cung cấp giúp giảm trùng nhưng không phải bằng chứng cho phép gửi lại.

- **Tái hiện.** Mở rộng `F#notification/notification-broadcast.service.test.ts` tại các ca retry và stale claim. Batch gồm một lỗi chắc chắn trước gửi, một UNCERTAIN, một đã có receipt và một IN_APP. Dựng lỗi lưu DB sau khi mailer trả receipt. Không dùng email thật hoặc yêu cầu cũ.
- **Sửa tối thiểu.** Giữ mã bất định trên recipient. Chỉ requeue lỗi đã biết an toàn. Đối chiếu Notification theo eventId cho hàng cũ có mã chung, chặn khi bằng chứng không đủ. Dùng claimToken hiện hữu và dấu đã bắt đầu gửi bền vững trước dispatch như D7 để `recoverStaleClaims` dòng 711–725 phân biệt trước và sau gửi. Không ghi đè receipt bằng lỗi tạm nếu mất ACK ghi DB. Không gọi mạng trong transaction. Không cho retry đơn và batch cùng gửi một recipient.
- **Nghiệm thu.** Không có lượt gửi thứ hai cho UNCERTAIN, SENT hay MOCKED. Lỗi xác định trước gửi vẫn khôi phục được, giữ IN_APP và quyền Admin. Batch chỉ có mục chưa rõ phải trả trạng thái không thể thử lại hoặc cần đối chiếu. Khi còn mục chưa rõ, UI không khẳng định đã xử lý hết.
- **Phụ thuộc và hoàn nguyên.** Kiểm cùng V1a về ý nghĩa kết quả nhưng tách worker, không sửa contract Auth. Nếu không đủ dữ liệu phân biệt claim cũ, giữ nguyên nghĩa vụ và chuyển owner xem xét. Nếu cần migration, dừng phần đó. Khi chặn sai retry hợp lệ, hoàn nguyên diff xử lý batch sau khi cô lập đường gửi bất định, không requeue hàng lịch sử.

### V2 · P0 · Bảo toàn recovery và audit DLQ

**Lỗi.** [DLQ processor](../../services/learning-service/src/infrastructure/messaging/dlq-processor.ts#L77) ghi lại `retryCount`, payload và lỗi từ Kafka cả khi key đã tồn tại. [Controller](../../services/learning-service/src/infrastructure/recovery/dlq.controller.ts#L444) lấy `retryCount + 1` cho khóa attempt. [Schema](../../services/learning-service/prisma/schema.prisma#L474) có unique trên bộ ba của event và `SupportActionAudit.idempotencyKey`. Ví dụ header 2 → claim lần 3, owner lỗi → FAILED_AGAIN với count 3 → giao lại header 2 → lần kế tiếp cố tạo lại audit lần 3. `K/index.ts:1071–1086` publish DLQ trước commit offset, nên giao trùng có thể xảy ra. Khóa unique có thể chặn phục hồi, dù upsert không tự mở lại event đã đóng. Nhánh thành công dòng 548–570 và xử lý thủ công 648–670 còn tách ghi trạng thái khỏi audit. Crash sau claim có thể để lại CLAIMED, không có bằng chứng cho phép tự tái thực hiện.

- **Tái hiện.** `L#lib/dlq-processor.lifecycle.test.ts` và `L#dlq/dlq.controller.test.ts` dùng đúng chuỗi trên, bản trùng khi đang CLAIMED và đã REPLAYED, sự kiện khác consumer, hai Admin cùng claim, audit write lỗi. Kiểm cả payload xung đột cùng định danh. Dùng fixture mới, không replay queue đã có.
- **Sửa tối thiểu.** Chốt giá trị header đầu tiên làm mốc ban đầu. Sau khi tạo, bộ đếm này do lệnh phục hồi Learning quản lý. Kiểm cả bản trùng có header cao hơn để tránh nhảy số lần xử lý. Bản trùng không được ghi lùi hoặc thay payload đang xử lý. Giữ khóa hiện tại, claim so thêm retryCount đã đọc. Hoàn tất bằng update có điều kiện theo claim hiện hành cùng audit trong một transaction ngắn như nhánh FAILED_AGAIN. Áp cùng nguyên tắc cho resolve/ignore. Giữ network ngoài transaction. Chỉ ghi success khi đúng một dòng thay đổi và hậu điều kiện owner hợp lệ, kiểm boolean thật ở phản hồi verify. Bản trùng khác nội dung giữ nguyên bản gốc và báo mã sai lệch an toàn.
- **Nghiệm thu.** Sau chuỗi trên, lần hợp lệ kế là 4. Không mất audit, không chấp nhận hai người thắng. Lỗi ghi audit rollback trạng thái tương ứng. Kiểm trên PostgreSQL Development bằng hai session với fixture cô lập nếu sửa predicate. Owner đã nhận nhưng kết quả không rõ thì giữ claim và bằng chứng để đối chiếu. Không đưa CLAIMED trở về PENDING theo thời gian.
- **Phụ thuộc và hoàn nguyên.** Learning sở hữu FailedEvent, các owner khác xác minh kết quả. Dùng V1a khi kiểm contract email. Không cần migration. Nếu còn stale write hoặc lệnh thứ hai được phát, dừng nghiệm thu, hoàn nguyên thay đổi controller và processor cùng nhau. Với claim mồ côi cần quyết định recovery riêng dựa trên readback, không tự giải phóng hoặc xử lý dữ liệu cũ.

### V3 · P0 · Đối chiếu nguồn quyền sau tranh chấp tạo enrollment

**Lỗi.** [Learning consumer](../../services/learning-service/src/infrastructure/messaging/kafka-consumer.ts#L103) tra theo order hoặc cặp user/Course. Nhánh thông thường kiểm owner, pin và upsert LEGACY_ORDER khi có sẵn quyền active. [Nhánh P2002](../../services/learning-service/src/infrastructure/messaging/kafka-consumer.ts#L256) chỉ cần đọc được một dòng. Bảng Enrollment có cả unique orderId và unique userId/courseId. Nếu một nguồn độc lập tạo trước sau lần đọc đầu, transaction thua bị rollback, consumer có thể ACK khi thiếu nguồn cho đơn đã trả. Cùng đơn thắng đủ dữ liệu là trường hợp hợp lệ. `P/order/order.controller.ts:484–505` đối chiếu đơn Course cũ khi báo giá Path. Hai topic Course và Path đi qua `L/infrastructure/messaging/kafka-consumer.ts:574–598`. Path có thể tạo enrollment với orderId trống và nguồn PATH_ORDER ở dòng 420–448 trước khi Course insert. Chưa có bằng chứng đơn nào ở Development bị mất quyền.

- **Tái hiện.** Bổ sung vào `L#lib/kafka-consumer.test.ts:216–231` trường hợp winner active nguồn khác, cùng đơn đúng/sai version, khác owner, revoked và không tìm được winner. So trạng thái cuối với trường hợp chính winner đó đã có từ lần đọc đầu. Xác định bằng fixture hợp lệ liệu các luồng mua và cấp nguồn có thể giao nhau cho cùng Content. Nếu sản phẩm loại trừ tổ hợp cụ thể, giữ kiểm tra nhánh hợp lệ và loại tổ hợp đó khỏi kết luận.
- **Sửa tối thiểu.** Sau rollback, dùng lại xử lý enrollment đã tồn tại trên bản đọc mới hoặc chuyển sang retry có giới hạn sẵn có nếu chưa đủ bằng chứng. Chỉ coi xung đột liên quan là duplicate. Kiểm owner và trạng thái, giữ pin của quyền độc lập, kiểm source đúng đơn và đích. Không tự kích hoạt lại quyền đã thu hồi bằng event cũ. Không đệ quy hoặc sinh thêm event vì một lần giao lại.
- **Nghiệm thu.** Hai kết nối có thứ tự điều khiển được. Một enrollment, đúng một nguồn cho mỗi quyền hợp lệ, giữ tiến độ và version, số signal theo đúng nhánh tuần tự. Cùng đơn giao lại không tạo thêm hiệu ứng. Mismatch không được trả thành công. Kiểm thêm `L#lib/creator-path-kafka-consumer.test.ts`. Đối chiếu `L/infrastructure/recovery/dlq.controller.ts:751–755` khi chỉ có nguồn phụ, phân biệt đã từng xử lý và quyền hiện tại. Không sửa orderId chính để làm verify xanh.
- **Phụ thuộc và hoàn nguyên.** Dùng contract Payment đã ký, guard Learning và fixture mới. Không tác động producer hoặc logic tài chính. Nếu thay đổi pin, tăng số signal hoặc ảnh hưởng trial, dừng phát hành và hoàn nguyên riêng nhánh xử lý, giữ audit và quyền đã ghi để owner đối chiếu.

### V4 · P1 · Giữ định danh lệnh thông báo trực tiếp

**Lỗi.** Hai caller `W/components/admin/AdminUserDetailDrawer.tsx:268` và `W/components/admin/admin-notification-broadcast-panel.tsx:304` gọi [server action](../../apps/web-client/src/app/actions/admin/ops.ts#L275) tạo UUID mới mỗi lần. Khi server đã ghi mà Web mất ACK, gửi lại cùng ý định tạo event khác. [Platform](../../services/platform-service/src/notification/notification.service.ts#L515) đọc trước rồi upsert IN_APP và EMAIL riêng, hai caller cùng key có thể cùng vào bước gửi. Nếu ngắt giữa hai lần ghi BOTH, lặp cùng key thấy thiếu kênh sẽ nhận 409. Khóa nhà cung cấp giúp giảm trùng cùng ID, không bao phủ ID mới. Ngoài ra, lỗi lưu receipt sau gửi đang bị bắt chung với lỗi gửi.

- **Tái hiện.** `F#notification/notification.controller.test.ts:1304–1390` và `F#notification/notification-events.service.test.ts`. Giả lập mất response sau commit, hai request trùng, lỗi ở kênh thứ hai, receipt đã nhận nhưng ghi lỗi, đổi người nhận hoặc nội dung. Kiểm hai caller Web và chức năng gửi mới có chủ đích.
- **Sửa tối thiểu.** Áp dụng cách giữ `pendingCommand` theo fingerprint của broadcast ở cùng panel dòng 141–167 cho từng lần gửi trực tiếp. Chuyển commandId qua action, giữ kiểm quyền và DTO server. Ghi intent các kênh trong một transaction ngắn, dựa vào unique eventId để chỉ caller tạo mới được gửi sau commit. Caller khác đọc lại và so actor, payload, kênh. Phân biệt pending, lỗi trước gửi và bất định sau gửi. Dùng mã uncertainty đã có và không cho retry mù. Không tạo thêm worker.
- **Nghiệm thu.** Một command có tối đa một dòng mỗi kênh và một lượt dispatch khởi tạo. Sai nội dung cùng key trả 409. Cùng thao tác sau mất ACK dùng lại key trong phiên, gửi mới sau kết quả xác định có key mới. EMAIL-only bị tắt không được báo đã gửi IN_APP. Không gửi LIVE. Kiểm lỗi, reload và phản hồi an toàn ở cả hai màn hình. Nếu mất key sau reload, yêu cầu đối chiếu lịch sử, không tự gửi lại.
- **Phụ thuộc và hoàn nguyên.** Chốt kết quả pending/uncertain qua `F/notification/notification.controller.ts:459–500`, action và UI. Giữ API tương thích trong lúc chuyển đổi, giữ DEV_SINK. Nếu trùng hoặc làm hỏng một kênh, hoàn nguyên đồng bộ Web và Platform. Không xóa các hàng dở dang hay tự hoàn thiện chúng.

### V5 · P1 · Giới hạn kết luận theo phạm vi quét đối soát

**Lỗi.** [Payment](../../services/payment-service/src/reconciliation/reconciliation.service.ts#L110) scan theo createdAt tăng dần, mặc định 1.000 đơn, có `truncated`. Có đọc thêm earning gần đây, không đồng nghĩa đã kiểm entitlement mọi đơn. `verifyFinding` đọc trạng thái cũ sau scan, có thể nâng CLEARED/RESOLVED ngoài tập vừa kiểm thành VERIFIED hoặc trả VERIFIED cũ. `resolveFinding` dòng 692–702 cũng suy kết quả từ trạng thái sau scan. [Web](../../apps/web-client/src/app/actions/admin/reconciliation.ts#L46) bỏ trường giới hạn khỏi DTO và luôn gửi 1.000. `W/components/admin/admin-payment-reconciliation-panel.tsx:133–143,198–218` có thể báo khớp hoàn toàn. Ngoài ra, `L/infrastructure/recovery/reconciliation.controller.ts:42–77` lọc theo Enrollment.orderId nên có thể không thấy LEGACY_ORDER là nguồn phụ của V3. `P/reconciliation/reconciliation.service.ts:397–448` có thể diễn giải thành thiếu enrollment hoặc signal.

- **Tái hiện.** Mở rộng `P#reconciliation/reconciliation.service.test.ts:45–118` với limit 1 và hai đơn, finding cũ nằm ngoài cửa sổ, verify mục nằm trong cửa sổ, lỗi owner và thay đổi evidence giữa lúc đọc và ghi. Kiểm danh sách, verify và readback sau xử lý riêng.
- **Sửa tối thiểu.** Tái sử dụng tập invariantKey đã thực sự đối chiếu trong lần scan. Chỉ kết luận khi có bằng chứng cho đúng key và trạng thái chưa đổi. Nếu thiếu, trả kết quả chưa xác minh rõ ràng, không nâng trạng thái. Truyền truncated/effectiveLimit cho Web và giới hạn diễn giải các số đếm vào lần quét. Nếu cần kiểm đơn nằm ngoài cửa sổ, ưu tiên đọc đích theo ID qua API owner sẵn có. Với nguồn phụ, kiểm đúng sourceId, trạng thái nguồn, user, Content và version mua tách khỏi pin đang học. Không tự tạo signal của lần đăng ký mới khi chỉ thêm nguồn. Nếu hợp đồng snapshot hiện tại không biểu đạt được, dừng ở kết luận chưa xác minh, trình owner quyết định trước khi đổi DTO. Không tăng limit hoặc quét toàn DB.
- **Nghiệm thu.** Ngoài tập không có thông báo xác minh thành công. Phân biệt nguồn phụ hợp lệ, nguồn thiếu và lệch owner, không kích hoạt repair từ dữ liệu thiếu. Đúng mục có bằng chứng mới được xác nhận. Mất owner không làm sạch finding. UI cho biết phạm vi bị cắt. Giữ kiểm khả năng quản trị và các ca `P#reconciliation/creator-path-reconciliation.test.ts`.
- **Phụ thuộc và hoàn nguyên.** Payment và Web thống nhất kết quả chưa kiểm, giữ khả năng đọc DTO cũ. Nếu phát sinh xác nhận sai, hoàn nguyên phần hiển thị và predicate theo cặp, giữ chặn xác nhận thiếu proof. Không chạy repair, ghi ledger hay sửa finding lịch sử.

### V6 · P1 · Bỏ chi phí đếm lượt demo khi không mô phỏng

**Căn cứ.** [NotificationEventsService](../../services/platform-service/src/notification/notification-events.service.ts#L205) gọi get và set trên `demoEmailAttempts` cho mọi email đã claim trước khi xét `DEMO_NOTIFICATION_FAIL_ATTEMPTS`. Không có delete hoặc clear trong vòng đời instance. Với N eventId khác nhau đi qua nhánh này, map giữ N khóa dù cấu hình mặc định bằng 0. Không cần suy diễn mức RAM hay thời điểm cạn bộ nhớ.

- **Kiểm chứng và sửa.** Trong `F#notification/notification-events.service.test.ts`, cho nhiều ID khác nhau qua đường gửi giả lập. Với cờ mặc định hoặc 0, không giữ khóa nào. Chỉ truy cập bộ đếm khi số lần mô phỏng dương. Giữ hành vi cũ khi bật, không đổi cách claim, retry, phân loại bất định hoặc cấu hình.
- **Nghiệm thu và rollback.** Kiểm cả cờ dương bằng fixture, bảo đảm lỗi mô phỏng còn được kích hoạt như trước. Làm sau V1a vì chung hàm, dùng cùng suite. Nếu thay đổi kết quả dispatch hoặc demo, hoàn nguyên riêng điều kiện đếm. Không thêm TTL, cache hay benchmark.

## 4. Thứ tự triển khai và cổng kiểm chứng

| Phase sau phê duyệt | Điều kiện vào và thứ tự | Điều kiện ra |
|---|---|---|
| 0 · Chốt lát cắt | Đọc lại diff hiện hành và quyết định PO theo V. Dùng `superpowers:executing-plans` hoặc `superpowers:subagent-driven-development`. Xác nhận owner, caller, fixture và rollback trước thay đổi | Ghi baseline hẹp và ca RED cho từng defect. Dừng phần không tái hiện được, không mở rộng tự động |
| 1 · P0 | V1a và V3 độc lập. V1b sau khi thống nhất cách biểu diễn kết quả V1a. V2 có thể làm song song phần Learning DLQ, sau đó ghép readback V1a và V3. Không để hai người sửa chung controller | Kiểm đúng trạng thái gửi, không mất audit/nguồn quyền và không phát hiệu ứng lần hai. Review độc lập các nhánh lỗi và bằng chứng DB |
| 2 · P1 | V4 và V6 sau V1a. V5 sau khi xác định được nguồn phụ V3. Không cần chờ phần UI của nhau | Test service, typecheck các owner liên quan và Web. Kiểm desktop hai màn gửi trực tiếp và màn đối soát với fixture Development được duyệt |
| 3 · Chốt | Đối chiếu acceptance theo từng task, liệt kê ca chạy, bỏ qua, chưa xác minh, rủi ro và điều kiện rollback | PO xem evidence và quyết định tiếp theo. Không tự cập nhật báo cáo kỹ thuật, mở qualification hoặc phát hành |

**Lệnh dự kiến sau duyệt**, chạy từ root và chỉ chọn nhóm liên quan. Dùng test hiện có và thêm assertion tại đó. Không chạy các lệnh dưới đây trong lượt PLAN.

```powershell
pnpm --filter @lms/platform-service test -- test/notification/resend.adapter.test.ts test/notification/email-delivery.service.test.ts test/notification/notification-events.service.test.ts test/notification/notification.controller.test.ts test/notification/notification-broadcast.service.test.ts
pnpm --filter @lms/learning-service test -- test/lib/dlq-processor.lifecycle.test.ts test/dlq/dlq.controller.test.ts test/measurement/admin-dlq-capability.test.ts
pnpm --filter @lms/learning-service test -- test/lib/kafka-consumer.test.ts test/lib/creator-path-kafka-consumer.test.ts
pnpm --filter @lms/payment-service test -- test/reconciliation/reconciliation.service.test.ts test/reconciliation/creator-path-reconciliation.test.ts
pnpm --filter web-client exec tsc --noEmit
```

- **Gate 1 · Test đúng ranh giới.** Unit fault injection cho rollback/lỗi transport. Typecheck từng package thay đổi. Không gọi filter không có ca thực chạy là PASS. Khi cần DB, xác minh đúng owner bằng `scripts/assert-development-env.mjs --service <owner> --connect`, dùng wrapper Development của repo, kiểm identity của tiến trình test. Kiểm script test trước khi opt-in vì một số package loại `*.database.test.ts`. Ghi exit code, test thực chạy, skip, phiên bản, fixture ID an toàn và giới hạn.
- **Gate 2 · Kiểm tích hợp có mục đích.** V1a kiểm adapter → worker → trạng thái DB → owner verify bằng kênh bỏ qua đã cô lập, không dùng email thật. V1b kiểm danh sách hỗn hợp và kết quả đã lưu khi nhận lại claim, không phát email thật. V2/V3 kiểm ràng buộc unique và transaction bằng PostgreSQL thật. V4 kiểm hai yêu cầu cạnh tranh và mất ACK bằng Web/BFF/Kong trên Development với chế độ không gửi thật đã xác minh. V5 kiểm bằng owner snapshot đúng target, chỉ khi có thể giới hạn vào fixture. Không chạy scan ghi diện rộng trên dữ liệu chung. Không gọi DB giả hay mock broker là tích hợp.
- **Gate 3 · Điều kiện dừng.** Không cô lập được worker, phát hiện dispatch ngoài fixture, tác động lịch sử, mất audit/receipt, quyền sai, thiếu guard, uncertainty hoặc cần đổi schema/contract vượt duyệt thì dừng tại boundary đó. Giữ trạng thái và báo owner. Hoàn nguyên code theo phạm vi V, không reset checkout, không ghi đè diff có trước. Bảo toàn UNKNOWN, accounting, khóa idempotency, số lần xử lý và lịch sử. Không tự động chạy lại.
- **Gate 4 · Biên bản sau triển khai.** Với từng V ghi bằng chứng trước/sau, source và test thay đổi, kết quả tại boundary thật, phần chưa kiểm, review độc lập, quyết định giữ/hoàn nguyên. Phân biệt technical PASS với human validation và settlement. Chỉ cập nhật kết quả khi có phê duyệt và bằng chứng tương ứng.

## 5. V7 · P2 · Chỉ kiểm thêm khi có quyết định cần bằng chứng

| Khi nào cần kiểm | Cách kiểm hẹp nhất, sau phê duyệt | Chấp nhận và xử lý khi không đạt |
|---|---|---|
| Cần cam kết autosave hai tab hoặc có lỗi ghi đồng thời mới | Dùng `L/modules/assessment/assessment-save.database.test.ts` làm mốc. Hai connection đến cùng owner, chặn tại ranh giới save/save rồi save/submit, không dựa vào sleep | Một revision thắng, bên stale đọc lại hoặc nhận 409, grade từ đáp án đã commit, một quyết định ban đầu. Chỉ mở sửa nếu khác invariant |
| Cần nghiệm thu E5 qua restart | Tái dùng `A#unified-ai/child-lifecycle.runtime.test.ts:412–542` làm kịch bản. Chỉ dùng fixture mới và worker cô lập trên DB/Kafka/Redis thật, ngắt sau commit trước callback, dừng trước provider. Không chạy nếu không bảo đảm cách ly | Sau reclaim chỉ một Coach hợp lệ hoặc trạng thái chặn có lý do, giữ artifact, owner, epoch và ledger. Không có dispatch mới khi bất định. Không tuyên bố đã hoàn tất suy luận |
| Có bằng chứng Catalog stale hoặc cần cam kết TTL | So key list và bộ lọc thực với owner sau mutation rồi sau TTL, có reader bắt đầu trước commit. Kiểm lỗi invalidation và thời điểm setEx | Xác định key, lần ghi, TTL và nội dung đã công bố. Chỉ sửa writer/reader khi vượt chính sách. Không thêm khóa phân tán hoặc flush Redis |
| Cần xác nhận thay đổi transport hoặc worker | Dựa vào R1 và E4. Chỉ nếu V3 thay đổi contract giao nhận, dùng event fixture hợp lệ trên broker Development, kiểm order → outbox → nguồn quyền → signal. Không dùng giao dịch tài chính thật | Cùng event giao lại không nhân hiệu ứng, stale claim không ghi đè. Nếu chưa cô lập được broker, giữ kết quả ở mức DB và service |

V7 chỉ thu bằng chứng. Mỗi phép kiểm phụ thuộc đúng fixture và quyền tương ứng ở Gate 1–3. Khi dừng, giữ dữ liệu thuộc nghĩa vụ, chỉ hoàn tác fixture riêng theo policy. Không có code sản phẩm cần rollback cho V7.

## 6. Điều giữ nguyên và phản biện

- **E8 Metrics tiếp tục deferred.** Không có baseline mới về tần suất query gây nghẽn, thời gian chờ pool, latency hay tải DB. Việc Auth giảm số dòng log ở AI-02 không phải bằng chứng cho E8. Không đổi nhịp probe, sampling, max pool, index, TTL, số worker hoặc retry.
- **Giữ ranh giới đã duyệt.** Không mở lại Refund, SSRC, qualification hay thay đổi chính sách tài chính. Không dùng event lịch sử để tái hiện, không replay UNKNOWN, không LIVE, Owner Apply, thay credentials, accounting, migration, commit/push, branch/worktree, deploy hay Production. Bảo toàn Product Completion, Homepage, AI-01/02 và E1–E7.
- **Phản biện tĩnh GPT-6 Luna High/xhigh.** Reviewer Platform xác nhận việc mất kết quả skip ở V1a và khác biệt giữa retry đơn và retry cả đợt ở V1b. Reviewer consistency xác nhận đường trùng khóa audit V2 và cửa sổ race V3, đánh giá xác suất thấp hơn vì phải có giao lại đúng thời điểm hoặc hai nguồn cùng ghi. Ưu tiên ở §1 xét hậu quả mất nguồn quyền, mất bằng chứng recovery hoặc gửi lại khi chưa chắc chắn, không suy ra tần suất. Reviewer AI không thấy lý do đổi routing hay E5, chỉ rõ test fixture chưa chứng minh restart và Legacy còn đường gọi. Mọi kết luận là theo source hiện có và checkpoint được trích.
- **Phạm vi được duyệt.** PO đã yêu cầu sửa có mục tiêu V1a–V6 trực tiếp trên `binhdevk4`. V7 và E8 tiếp tục hoãn.

## 7. Kết quả triển khai ngày 12/12/2026

Kiểm trên `binhdevk4@d1bd1ef4` cùng thay đổi tại checkout, Node 24.11.1, Vitest 4.1.12. §1–§3 mô tả hiện trạng trước sửa. PASS bên dưới chỉ áp dụng cho phạm vi từng phép kiểm. Không sửa dữ liệu lịch sử.

### V1a · FIX · Xác nhận email

Ca DB Platform dưới V4 đã tái hiện `AUTH_EMAIL_MODE=mock` ghi SENT và thời điểm gửi thật. Sau sửa, adapter → EmailDeliveryService → worker giữ kết quả, DB ghi MOCKED, `sentAt=null`, kiểm tra DLQ trả `verified=false`. Dùng sự kiện mới và transaction rollback, mô phỏng tra người nhận và cờ cấu hình. Không khởi động consumer Kafka hoặc liên hệ nhà cung cấp. Không nâng bằng chứng SENT cũ thiếu mã xác nhận.

### V1b · FIX · Retry broadcast

Trước sửa, retry cả đợt đưa mọi recipient FAILED về PENDING. Cờ trên recipient giờ phân biệt đã nhận việc và đã bắt đầu gửi. Khi thu hồi claim cũ, chỉ xếp lại email có bằng chứng chưa dispatch. Retry cả đợt đối chiếu thêm Notification, bỏ qua lỗi không rõ nguyên nhân. Retry đơn và batch cùng tranh quyền ghi PENDING theo eventId. Lỗi lưu receipt không ghi đè xác nhận bằng lỗi có thể gửi lại. Web không báo thành công khi retry trả FAILED/PENDING.

Ca DB Platform dưới V4 tạo ba recipient trong transaction. Một email có receipt, một email bất định và một email mới. Chỉ email mới gọi mailer mô phỏng. Đã kiểm trạng thái recipient và rollback. Trường hợp một lần gửi khác vẫn đang chờ khi batch kiểm tra có thể cần đối chiếu thủ công.

### V2 và V3 · FIX · Recovery và nguồn quyền

Hai test đỏ trên PostgreSQL trước sửa, sau sửa đạt 2/2, exit 0. Đã kiểm guard `--service learning --connect` và target trong test trên `nexedu_learning.public`. Từ `services/learning-service` đặt `RUN_DATABASE_TESTS=true` và chạy `node ../../scripts/with-development-database.mjs --service learning -- pnpm.cmd exec vitest run src/infrastructure/recovery/recovery.database.test.ts`. Fixture UUID riêng, dùng savepoint và rollback toàn bộ.

- V2 giữ payload và retryCount ban đầu khi Kafka giao trùng, ghi mã sai lệch nếu nội dung xung đột. Claim kiểm retryCount, cập nhật cuối kiểm đúng người và thời điểm claim trong cùng transaction với audit. Phản hồi mất hoặc lỗi server chưa rõ kết quả giữ CLAIMED và UNKNOWN để đối chiếu. Trước sửa, sự kiện còn IGNORED dù ghi audit lỗi. Sau sửa, khi tiêm lỗi ghi audit lúc xử lý thủ công, trạng thái vẫn PENDING và retryCount vẫn là 3. Quyền quản trị được mô phỏng ở test này.
- V3 xử lý lại bản ghi thắng tranh chấp theo cùng quy tắc với đường tuần tự. Xác minh DLQ dựa vào nguồn đơn, tài khoản, khóa học và phiên bản mua. Trước sửa, consumer ACK ngay sau P2002 khi nguồn đơn chưa tồn tại. Lần giao lại có thể che lỗi. Test kiểm ngay sau mỗi lần xử lý, chỉ có một enrollment và một nguồn LEGACY_ORDER đúng version mua, giữ pin học cũ và orderId chính. Dùng ràng buộc unique thật với thứ tự ghi điều khiển trong một transaction. Chưa thử hai consumer qua broker.

### V4 · FIX · Lệnh Admin trực tiếp

Trước sửa, 5 ca Platform mới thất bại cùng 60 ca cũ đạt. Web tự tạo UUID mới sau khi mất phản hồi. Bổ sung ca đọc lại cho thấy bản ghi SENT thiếu bằng chứng vẫn được xác nhận. Nay cả hai màn Admin dùng chung `lib/notifications/direct-notification.ts`, giữ UUID theo băm nội dung trong cùng tab qua reload, đổi UUID sau kết quả xác định. Action chuyển tiếp UUID. Platform khóa theo lệnh vì EMAIL và IN_APP có hai khóa khác nhau, ghi các kênh trong cùng transaction và chỉ bên tạo mới gửi sau commit. Đổi actor, nội dung hoặc kênh trả 409. Kết quả chưa rõ giữ nguyên mã lệnh để đọc lại.

- PostgreSQL Development `nexedu_platform.public` sau guard `--service platform --connect` và kiểm target trong test. Từ `services/platform-service`, `node ../../scripts/with-development-database.mjs --service platform -- pnpm.cmd exec vitest run test/notification/notification-delivery.database.test.ts` đạt 3/3 gồm V1a, V1b và V4, exit 0. Hai dòng cùng tồn tại trong transaction, kết nối khác không lấy được khóa, rollback còn 0 dòng theo đúng UUID ngẫu nhiên và không gọi mailer.
- Chưa kiểm đường Web → Kong bằng trình duyệt. Mất ACK và gửi đồng thời được mô phỏng ở cấp service. Sau khi đóng tab hoặc mất bộ nhớ phiên, cần đối chiếu lịch sử trước khi gửi lệnh mới. Một lệnh bị ngắt sau commit có thể giữ PENDING, không tự phát lại.

### V5 · FIX trong phạm vi quét · Chưa đủ bằng chứng cho nguồn phụ

Trước sửa, verify và đọc lại sau repair có thể dùng trạng thái cũ của mục ngoài cửa sổ. Một khoản doanh thu được đọc bổ sung cũng có thể làm đóng sai lệch của đơn chưa được kiểm. Payment nay chỉ xác nhận đúng khóa đã đối chiếu, kiểm trạng thái và băm bằng chứng khi ghi, từ chối phản hồi owner sai kiểu. Test giới hạn 1 trên 2 đơn đã kiểm tra cả verify và kết quả sau repair. Test trong phạm vi giữ được đường xác nhận CLEARED và VERIFIED hợp lệ. Web đọc kết luận của lần xác minh hiện tại, hiển thị giới hạn khi bị cắt và không dùng nhãn VERIFIED lịch sử để báo khớp.

Giữ nguyên API snapshot Learning theo §3. API chỉ có orderId và phiên bản ghim của enrollment, chưa biểu đạt được phiên bản mua và trạng thái của nguồn LEGACY_ORDER phụ. Đơn có nguồn phụ có thể vẫn bị báo thiếu ghi danh. Lệnh repair hiện hữu có thể trả đã có enrollment nhưng bước kiểm tra lại vẫn không xác nhận khi chưa thấy nguồn. Cần thống nhất hợp đồng snapshot trước khi kết luận thêm. Không chạy quét ghi trên dữ liệu chung.

### V6 · FIX · Bộ đếm demo

Chỉ đọc và ghi Map khi số lần mô phỏng dương. Ba ID với cờ 0 không để lại khóa. Cờ 1 vẫn gây lỗi lần đầu trong fixture, lần gọi tiếp theo vào mailer mô phỏng. Giữ quy tắc retry của worker. Không đo hiệu năng hoặc thay cấu hình.

### Kiểm chứng cuối và review

Các lệnh chạy với pnpm.cmd tại package tương ứng, exit 0 và 0 skipped. Các bộ Vitest sau dùng `exec vitest run` với các file được liệt kê. Năm test PostgreSQL ở trên chạy riêng qua wrapper, không tính vào các dòng unit.

| Package | Phạm vi | Kết quả |
|---|---|---|
| Platform | `test/notification/` gồm resend.adapter, email-delivery.service, notification-events.service, notification.controller, notification-broadcast.service (.test.ts) | 150/150 |
| Learning | `test/lib/` gồm dlq-processor.lifecycle, kafka-consumer, creator-path-kafka-consumer cùng `test/dlq/dlq.controller.test.ts` và `test/measurement/admin-dlq-capability.test.ts` | 44/44 |
| Payment | `test/reconciliation/reconciliation.service.test.ts`, `test/reconciliation/creator-path-reconciliation.test.ts` | 17/17 |
| Web | `src/lib/notifications/direct-notification.test.ts` | 5/5 |
| Platform, Learning, Payment | `exec tsc --noEmit` và `build` từng service | Đạt |
| Web | `exec tsc --noEmit --incremental false` | Đạt |

GPT-6 Luna High review source độc lập phát hiện hai vấn đề hiển thị V5 và một race ở V1b. Đã sửa Web và bổ sung test tái hiện trường hợp retry đơn hoàn tất trước batch. Batch đọc lại receipt hợp lệ để ghi nhận đúng SENT hoặc MOCKED. Review không bao gồm chạy thử hay xác nhận lại toàn bộ diff cuối.

Giữ nguyên E1–E7, AI-01/02, outbox, Assessment và Multi-agent Recovery trong lượt này. Không có bằng chứng cần mở V7 hoặc E8, cả hai tiếp tục hoãn. Chưa chạy build Next.js, browser/Kong, broker thật, restart, full suite hay stress test. Không gọi provider LIVE, gửi email hoặc giao dịch thật, replay UNKNOWN, xóa dữ liệu, thay credentials, commit, push hay triển khai.
