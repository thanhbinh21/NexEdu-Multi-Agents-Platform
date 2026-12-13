# NexEdu Engineering Review & Optimization Master Plan

**12/12/2026 · Đã triển khai E1–E7 và kiểm chứng có giới hạn trên Development. E8 hoãn.** §5 là kết quả hiện hành. Các đánh giá ở §1–§3 ghi nhận thời điểm trước sửa. Chưa nghiệm thu toàn bộ hệ thống.

**Mục tiêu.** Xác định kỹ thuật nào đang bảo vệ đúng dữ liệu, chỗ nào có thể hỏng khi hai thao tác xen kẽ hoặc tiến trình dừng, và thay đổi nhỏ nhất đáng làm. Giữ NestJS, Prisma/PostgreSQL theo owner, HTTP qua Kong, Kafka, Redis và bộ giám sát hiện có. Dùng `superpowers:executing-plans` hoặc `superpowers:subagent-driven-development` sau phê duyệt, theo các bước và điều kiện ở §4.

## 1. Phạm vi, nguồn và cách đọc

- Đối chiếu working tree `binhdevk4` tại HEAD `d1bd1ef45452` (local đi trước ref `origin/binhdevk4` 2 commit khi bắt đầu). Có sửa đổi sẵn ở Web, AI, logging, test và hai plan. Số dòng là mốc tra cứu, ưu tiên tên hàm khi source thay đổi. Không đồng bộ nhánh hoặc suy diễn trạng thái remote.
- [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md) ngày 06/12 quy định đơn Path giá cố định bao gồm Content thêm về sau, hoàn tiền gỡ đúng nguồn quyền và giữ quyền độc lập. Đối chiếu [Backend Standards](../architecture/BACKEND-ARCHITECTURE-STANDARDS.md), [owner map](../architecture/SERVICE-OWNERSHIP.md), [ADR-019](../decisions/ADR-019-platform-service-ownership.md) và [policy](../../AGENT-POLICY.md). Dùng tên thực tế Catalog, AI và Platform. Media và Notification thuộc Platform. Không đếm chúng như hai service riêng.
- [Product Completion](../roadmap/NEXEDU-PRODUCT-COMPLETION-MASTER-PLAN.md) §§11.10–12 và [AI Functional Completion](../roadmap/NEXEDU-AI-FUNCTIONAL-COMPLETION-PLAN.md) AI-01/AI-02 là nguồn đối chiếu. Không đổi trạng thái, chuyển backlog, lặp qualification hoặc gộp việc UI, Study Coach RESPOND và giảm log GET vào đây.
- Chưa có bản sơ đồ chi tiết trong yêu cầu và không tìm thấy file khớp các nhãn trong repo. Dùng đúng tám nhóm PO liệt kê. Các hiệu chỉnh bên dưới giới hạn ở những luồng đã truy vết, chưa kết luận nhãn con nào thực sự có hay thiếu trên hình.
- Đã đối chiếu phản biện GPT-6 Luna với producer, consumer, transaction, caller, test và checkpoint. Hai lượt high cho Learning và AI đã hoàn tất. Lượt xhigh cho Payment đã gửi kết luận về refund, DLQ và reconciliation trước khi hết hạn mức. Chỉ đọc tĩnh. Chưa chạy test, kết nối DB/broker/Redis, gọi provider hay tạo dữ liệu. Không suy ra tần suất lỗi, thiệt hại thực tế hay tốc độ từ mã nguồn.

**Quy ước.** VERIFIED xác nhận đúng thuộc tính hẹp ghi trong dòng bằng source và test đối chiếu hoặc checkpoint được dẫn. NEEDS FIX có đường thực thi cụ thể vi phạm invariant. LIMITED có giới hạn hoặc thiếu bằng chứng tại boundary nêu rõ. OPTIMIZATION OPPORTUNITY cần số đo trước khi sửa. NOT APPLICABLE loại khỏi kỳ vọng. Không nhãn nào là PASS runtime mới.

**Phân loại ban đầu của giai đoạn A. Quyết định hiện hành ở §5.**

| Ưu tiên | Quyết định | Lý do |
|---|---|---|
| P0 · E1–E3 | Duyệt trước theo từng luồng | Có thể cấp lại quyền sau refund, mất đáp án hoặc kẹt lượt thi. E2 và E3 dùng chung ranh giới chốt bài |
| P0 · E4–E6 | Duyệt độc lập, tái hiện trước khi sửa | E4 cần hai worker chạy chồng, E5 cần dừng đúng khoảng giao việc, E6 cần ACK bất thường. Xếp theo hậu quả mất tính đúng đắn, chưa có số liệu tần suất |
| P1 · E7 | Có thể làm riêng | Khóa cache sai đã xác định, phạm vi nhỏ, có helper dùng lại |
| P2 · E8 | Hoãn | Chưa có bằng chứng truy vấn metrics ảnh hưởng người dùng |

**Mốc bằng chứng dùng lại**

| Mốc | Đã có | Chưa chứng minh |
|---|---|---|
| H1 · [Creator Path Pricing](../development/CREATOR-PATH-PRICING.md), 06/12, dòng 50–99 | 2/2 hành trình Web/Kong/owner DB/Kafka, webhook ký và trùng, hoàn tiền mô phỏng, giữ trial/quyền độc lập. Ca trial riêng 1/1 kiểm Catalog nhận đúng một tín hiệu và Platform không phát thông báo mở khóa | Refund đến trước grant, worker cũ ghi muộn, chuyển tiền thật |
| H2 · [Observability](../roadmap/NEXEDU-OBSERVABILITY-AND-TECHNICAL-MONITORING-MASTER-PLAN.md) §§10.5–10.7, 06/12 | Có lag/outbox metrics, test liên kết span, smoke 14 endpoint và trang Admin khi bật monitoring | Đường Q&A đến consumer còn thiếu fixture ở §10.5. Smoke không chứng minh trace liền mạch của mọi event hoặc overhead hiện tại |
| H3 · [Unified MVP §24.3](../ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md), [Unified AI WP4 và closure 05/12](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md), AI-01 ngày 12/12 | Có kiểm chứng Web, cô lập hội thoại, reload, tạo roadmap. AI-01 ghi 12 lượt, 13 attempts SETTLED và một nghĩa vụ UNKNOWN riêng, job COMPLETE | P5 bỏ hết nguồn chưa đạt acceptance provider. Không suy từ thiếu dòng CPM ra 0 call. Không có bằng chứng cho cửa sổ dừng E5 |

## 2. Audit tám nhóm trước thay đổi nghiệp vụ và triển khai

Đường dẫn viết gọn theo owner. P, L, A, C, U, F lần lượt là `services/{payment,learning,ai,catalog,auth,platform}-service/src/`. Đường dẫn `test/` của từng owner nằm cạnh `src/`. Các mã E trỏ tới nguyên nhân, đánh đổi và tiêu chí cụ thể ở §3.

| Nhóm và kỹ thuật | Hiện trạng, giá trị và bằng chứng | Kết luận |
|---|---|---|
| 1 · Communication & Integration — BFF, gateway, HTTP | `apps/web-client/src/app/actions/assessment.ts:184–205` → `src/lib/server/api-client.ts` của Web → Kong → L `modules/assessment/assessment.controller.ts:35–92`. Envelope theo `packages/types/src/index.ts:1–18`. Webhook SePay có ACK riêng, stream/download có hợp đồng riêng. H1 xác nhận đường đi Web của checkout | VERIFIED cho mapping. Giữ các ngoại lệ transport |
| 1 · ACK nội bộ | U `notification-outbox/notification-outbox.ts:205–249` gửi HTTP tới F `notification/notification.controller.ts:538–623`. ACK xác nhận Platform ghi nhận, trạng thái gửi email tách riêng | NEEDS FIX E6 |
| 2 · Data & Performance — cache-aside | [ADR-002](../decisions/ADR-002-simplify-course-read-architecture.md), `packages/cache/src/index.ts:86–153` dùng DB khi cache miss/lỗi đọc, TTL và SCAN. C `modules/course/application/course-query.service.ts:349–362` cache bộ lọc 600 giây. Một số đường ghi xóa nhầm tập khóa | NEEDS FIX E7. Chưa đo lợi ích latency |
| 2 · Batch, chỉ mục và retention | L `infrastructure/messaging/kafka-consumer.ts:369–386` đọc phiên bản theo nhóm 4. P/L `prisma/schema.prisma` ở root từng service có unique dedupeKey và index status/nextAttemptAt. P `lib/outbox.ts:139–155` chỉ dọn payload PUBLISHED đủ điều kiện, test `lib/outbox.test.ts:490–586` | LIMITED về chi phí truy vấn. Giữ giới hạn, không thêm index hoặc đổi TTL theo phỏng đoán |
| 3 · Concurrency & Consistency — khóa, receipt, transaction | P `sepay/sepay.controller.ts:122–308` khóa checkout và order, kiểm receipt, ghi order, audit, earning và outbox cùng transaction. [ADR-004](../decisions/ADR-004-payment-model-reframing-reconciliation.md), H1 và P `test/sepay/sepay.controller.test.ts:169–319` | VERIFIED trong Payment. COMPLETED chưa chứng minh Learning đã cấp quyền |
| 3 · Revision, snapshot và chấm điểm | [ADR-007](../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [ADR-008](../decisions/ADR-008-assessment-lifecycle-and-grading-engine.md). L `modules/assessment/assessment-attempt.service.ts:350–425` có kiểm quyền và chuyển trạng thái có điều kiện nhưng đọc đáp án trước khi chốt | NEEDS FIX E2, E3. Phạm vi bài thi versioned, tách khỏi practice tự luyện |
| 3 · Completion, chứng chỉ | [ADR-009](../decisions/ADR-009-completion-decision-certificate-media-contracts.md). L `modules/learning/completion.service.ts:50` khóa enrollment, đọc evidence đã pin, tìm quyết định theo fingerprint. Có thể gọi lại, cần đảm bảo trigger sau grade | LIMITED E3. Không viết lại evaluator |
| 4 · Async Messaging — outbox, retry và consumer | [ADR-003](../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md), `packages/kafka-client/src/index.ts:917–955,1333–1339`. ID ổn định, retry Path refund có hai bước 30 giây. L `infrastructure/messaging/kafka-consumer.ts:356–479,549–598` chống trùng bằng requestKey/hash nhưng completion và refund khác topic | NEEDS FIX E1, E4. Giao lại có thể xảy ra, chỉ được tạo một hiệu ứng nghiệp vụ |
| 4 · DLQ và đối soát | L `infrastructure/messaging/dlq-processor.ts:60–117` lưu theo topic/consumer/event. P `dlq-replay/dlq-replay.controller.ts:51–69` kiểm ops.recovery và audit requeue outbox. P `reconciliation/reconciliation.service.ts:478–501` phát hiện quyền còn active sau refund | LIMITED E1. Phân biệt publish thất bại, consumer thất bại và xử lý thành công sai nghiệp vụ |
| 5 · Resilience & Recovery — deadline, retry, circuit breaker | P `lib/http.ts:3–23` truyền deadline và abort, phân loại write không an toàn. `packages/nestjs-common/src/http/dependency-policy.ts:45–182` giới hạn retry, Retry-After, half-open một probe, trạng thái trong process. Đối chiếu `test/http/dependency-policy.test.ts:58–196` của package | VERIFIED ở policy. Chưa đo outage nhiều replica. Không thêm retry bên ngoài hoặc breaker phân tán |
| 5 · Giới hạn đồng thời và tải lại | Cùng policy dòng 80–100 tách tối đa 8 read, 4 write theo cặp dependency/capability trong từng process. Quá giới hạn trả NOT_SENT. Chỉ cho retry write khi caller khai báo idempotent, có khóa, lưu bền và hash payload. L `modules/learning/creator-path-grant-concurrency.test.ts:54` có ca 12 Content, H1 ghi nhận trong phạm vi đó | LIMITED về tải nhiều instance. Giữ nhóm đọc 4 ở consumer. Không nhân số slot hiện tại thành cam kết throughput toàn cụm |
| 5 · Lease, drain và phục hồi | P `lib/outbox.ts:385–566,614–651`, L `infrastructure/messaging/outbox.ts:279–469` có reclaim, tối đa 3 lần publish theo bộ đếm tự động và drain. P `test/lib/outbox.test.ts:164–457` kiểm retry, disconnect và requeue CAS | NEEDS FIX E4. Drain bình thường không bảo vệ khi mất lease |
| 6 · Security & Access Control — identity, scope, ownership | `kong.yml:599–674` JWT và lọc header, P `auth/active-account.guard.ts:33–59`, P `order/order.controller.ts:1251–1271` InternalGuard, scope và đối chiếu user/Path/order. L `infrastructure/clients/payment-client.ts:10–25` kiểm lại proof. Test L `modules/learning/creator-path-purchase-updates.test.ts:85–138` | VERIFIED cho proof khi thêm Content. 404 gộp nhiều nguyên nhân, không phải bằng chứng đã refund |
| 6 · Webhook | [ADR-011](../decisions/ADR-011-sepay-and-google-oauth-boundaries.md), `kong.yml:674–711`, P `lib/sepay.ts:180–194`, `sepay/sepay.controller.ts:316` trở đi. HMAC raw body, cửa sổ 300 giây, chiều tiền, tài khoản và amount trước completion. H1 có negative cases | VERIFIED cho hợp đồng kiểm tra, giữ nguyên. Không suy ra settlement ngân hàng |
| 7 · AI Engineering — delegation, context, quota và uncertainty | [Agent Standards §§5, 9–10](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md). A `agent-core/child-task.service.ts:39–99,216–384` bind packet, reserve, child và outbox v4, kiểm epoch/lease, phân biệt NOT_SENT/SETTLED/UNKNOWN. A `learning-operator/jobs/background-worker-permit.store.ts` điều phối Redis. A `learning-companion/unified-companion.service.ts:2426–2434` giữ bất định và fence. H3, test `unified-ai/child-lifecycle.runtime.test.ts:157–218` | LIMITED về runtime và accounting lịch sử. Giữ CPM, consent, quyền nguồn và ledger. Không đổi model/budget |
| 7 · Knowledge Analyst → Study Coach | A `agent-core/child-result-join.ts:13–52` lưu artifact và joinedAt. Chuyển việc tiếp theo còn phụ thuộc callback trong process | NEEDS FIX E5, chỉ khi binding yêu cầu ôn tập |
| 8 · Observability — correlation, log, metrics | `packages/nestjs-common/src/middleware/logging.middleware.ts:15–27` lọc trace ID, không đưa URL vào log request này. Kafka mang trace ID và hỗ trợ traceparent. H2 có metrics, chưa chứng minh liên kết tất cả span. Không ghi payload, secret hoặc raw exception khi bổ sung evidence | LIMITED. Giữ nguyên công việc logging AI-02 |
| 8 · Chi phí đo backlog | P `observability/outbox-metrics.ts:6–21` đọc oldest và groupBy trong mỗi lần refresh ngay cả khi rỗng. L có `infrastructure/observability/outbox-metrics.ts`. Chưa có số đo chi phí | OPTIMIZATION OPPORTUNITY E8 |

**Hiệu chỉnh khi dùng sơ đồ.** Nên thể hiện riêng quyền theo nguồn, lease và quyền ghi kết quả, receipt và đối soát, cũng như trạng thái UNKNOWN. Nếu có nhãn full Event Sourcing cho Payment, Kafka tự dựng read model cho Catalog, exactly-once xuyên DB/Kafka hay Redis là nguồn sự thật về quyền học, xếp **NOT APPLICABLE** theo ADR-002/003/004 và các đường đọc/ghi trên. Không cộng thêm kỹ thuật chỉ vì package đã cài, topic cũ còn được subscribe hay tài liệu lịch sử từng đề xuất.

**Chọn đúng cách phục hồi.** Ba trạng thái có tên giống nhau ở các owner không hề bảo đảm cùng kết quả.

| Điểm ngắt | Bằng chứng cần đọc | Quyết định |
|---|---|---|
| Payment đã commit, Kafka chưa xác nhận | Receipt, outbox ID, trạng thái và claim hiện hành | Worker của Payment tiếp tục cùng ID. Không complete lại order |
| Kafka đã nhận, consumer ném lỗi | Retry chain và FailedEvent đúng topic/consumer/event, `packages/kafka-client/src/index.ts:1189–1244` | Retry có giới hạn, sau đó DLQ và owner verify. Không requeue producer để thay phép verify |
| Consumer trả thành công nhưng quyền sai | So đơn với manifest và từng entitlement source qua L `infrastructure/recovery/reconciliation.controller.ts:90–132` | E1. Không kỳ vọng có DLQ. Đối soát báo sai lệch để điều tra, không tự sửa lịch sử |
| Job AI COMPLETE, kết quả provider chưa chắc chắn | Run, step, reservation và journal gốc | Giữ UNKNOWN theo H3. E5 chỉ giải quyết chuyển việc nội bộ có đủ bằng chứng |

## 3. Phạm vi đã duyệt và tiêu chí kiểm tra

Các ô dưới đây là checklist thiết kế ban đầu. Kết quả nghiệm thu theo từng phạm vi nằm ở §5. Mỗi task phải qua §4. Nếu test cho thấy invariant đã được bảo vệ bởi một caller khác, ghi bằng chứng và bỏ phần sửa tương ứng.

### E1 - P0 - Remove voluntary Refund

PO removes requests, approvals, execution and management of voluntary course refunds. This replaces the original E1 repair proposal.

- [ ] Remove Web dashboards, navigation/actions and Payment request/approval/execution routes, unused helpers and capabilities.
- [ ] Preserve schemas, immutable history, financial ledger, audit and existing refund/dispute evidence. Keep reconciliation and guarded historical event handling for reversal anomalies. Do not interpret the product decision as permission to ignore chargebacks.
- [ ] Verify former routes cannot mutate, checkout/SePay/earnings/payout still work, duplicate completion creates one entitlement. Label legal wording OWNER VALIDATION PENDING.
- [ ] Fix historical consistency only where still reachable and evidenced. No replacement refund workflow or destructive migration.
- Dependencies are Payment, Web, Auth capabilities and Learning historical contracts. Roll back only this task's source changes, never financial data.

### E2 · P0 · Không mất đáp án hoặc chấm snapshot cũ

L `modules/assessment/assessment-attempt.service.ts:350–402`. Hai lần save cùng revision có thể cùng qua bước đọc, rồi upsert theo attempt/item mà không so revision khi ghi. Submit cũng có thể chấm mảng answers đã đọc trước một lần save thành công. Nhánh hết hạn update theo ID có thể ghi đè trạng thái mới.

- [ ] Ở L `modules/assessment/assessment-attempt.service.test.ts` (bổ sung), cho hai request cùng tới trước bước ghi, với revision 0 và revision đã tồn tại. Cho save tranh với submit và expiry. Trên PostgreSQL dùng hai transaction, điều khiển thứ tự bằng điểm đồng bộ trong test, tránh phụ thuộc sleep.
- [ ] Trong transaction ngắn, khóa cùng attempt khi save/submit, kiểm lại owner, quyền còn hiệu lực, hạn, trạng thái và revision. Tạo lần đầu dựa trên unique hiện có, từ chối revision cũ bằng 409. Đọc snapshot dùng chấm dưới cùng khóa với transition, chỉ chuyển EXPIRED từ trạng thái còn sửa được. Thống nhất thứ tự khóa với enrollment của grader để tránh deadlock.
- [ ] Đạt khi một revision chỉ có một lần ghi thắng, không sửa sau submit, đáp án lưu trùng khớp đáp án được chấm, hết hạn không lùi GRADED. Kiểm 403 khi sai actor hoặc bị thu hồi, giữ chính sách ẩn đáp án. Phụ thuộc Learning DB và caller Web hiện có, không đổi DTO. Kiểm hai tab vì `busy` trong `apps/web-client/src/components/learning/lesson/assessment-panel.tsx:38–87` chỉ bảo vệ một tab. Sau 409 hoặc mất ACK, dùng `getAssessmentAttemptAction` để lấy lại revision thật nếu giao diện còn giữ bản cũ. Không tự ghi đè lựa chọn mới hơn.

### E3 · P0 · Phục hồi nộp bài khi grading hoặc completion bị ngắt

Sau E2. L `assessment-attempt.service.ts:388–425` commit SUBMITTED trước grade, retry SUBMITTED bị từ chối. Retry GRADED trả ngay dù reconciliation lần trước có thể lỗi. L `modules/assessment/deterministic-grading.service.ts:19–108` kiểm trạng thái trước transaction, sau đó append decision. Mở retry vô điều kiện có thể sinh hai grade. Có đường Admin regrade và reconcile, không dùng regrade để thay lần chấm đầu.

- [ ] Mở rộng test E2 cho lỗi ngay sau SUBMITTED và sau commit grade trước reconcile. Gửi lại đồng thời cùng attempt, kiểm decision, journey event, completion và certificate. Đối chiếu thêm `modules/learning/completion.service.ts`.
- [ ] Giữ transition một lần. Từ SUBMITTED tiếp tục trên snapshot bất biến, kiểm lại trạng thái và decision trong khóa của grader trước khi tạo điểm hệ thống. Từ GRADED dùng lại kết quả và chạy lại các bước idempotent còn thiếu. Giữ `INSTRUCTOR_REGRADE` append-only và ngoại lệ KNOWLEDGE_CHECK.
- [ ] Kiểm cả reload. `startAttempt` dòng 295–319 chỉ lấy lại CREATED/IN_PROGRESS, có thể tạo lượt mới hoặc báo hết lượt khi lần trước còn SUBMITTED. `getAttempt` dòng 448–466 ẩn items khi hết quyền sửa, trong khi panel cần items để nộp. Cho phép lấy lại kết quả hoặc tiếp tục xử lý đúng lần đã nộp từ đường mở lại hiện có. Không trả lại câu hỏi để sửa, không biến thao tác mở bài thành tự nộp bài đang làm.
- [ ] Đạt khi retry không tốn lượt thi, chỉ một quyết định hệ thống, không trùng evidence/chứng chỉ, đọc lại đúng sau lỗi ở cả hai vị trí. Regrade hợp lệ còn liên kết lịch sử. Kiểm cả bài không đạt và knowledge check không làm hoàn thành khóa.

### E4 · P0 · Worker hết quyền không được ghi đè kết quả outbox

P `lib/outbox.ts:395–443,498–524`, L `infrastructure/messaging/outbox.ts:279–324,367–390`. Claim CAS có status và updatedAt. Sau 60 giây worker khác có thể lấy lại việc. Các nhánh kết thúc chỉ lọc ID. A hết lease, B đã PUBLISHED, A nhận lỗi muộn và ghi lại PENDING/FAILED. Đây là lỗi quyền ghi, chưa có bằng chứng nhân đôi giao dịch tiền.

- [ ] Mở rộng P `test/lib/outbox.test.ts`, bổ sung L `infrastructure/messaging/outbox.test.ts`. Giữ kết quả A, chuyển claim sang B, trả cả thành công lẫn lỗi của A khi B đang PROCESSING và khi B đã hoàn tất. Thử mất ACK sau publish.
- [ ] Khi claim, lấy phiên bản chính xác do chính lần ghi trả về. Finalize bằng CAS theo ID, PROCESSING và phiên bản claim ở cả success, invalid payload và retry. Ưu tiên updatedAt hiện có nếu chứng minh phân biệt được hai lease trên DB thật. Không đọc lại tùy ý để lấy phiên bản của B. Nếu không đủ, dừng trước thay đổi schema. CAS thua không đổi retryCount hoặc log thành công.
- [ ] Đạt khi A thay đổi 0 hàng sau reclaim, B kết thúc đúng, retry giữ event ID, đủ 3 lần lỗi thì FAILED, requeue hợp lệ và drain còn hoạt động. Kiểm consumer nhận trùng chỉ sinh một hiệu ứng. Phụ thuộc DB của từng owner và Kafka, không tăng lease để che lỗi.

### E5 · P0 · Không mất bước ôn tập sau khi đã lưu phân tích

A `agent-core/child-task.service.ts:389–523` giữ parent RUNNING khi cần Study Coach. JOIN ghi artifact, joinedAt và COMPLETE job trong transaction, còn `handoffPending` chỉ ở RAM. Dừng sau commit trước callback sẽ mất bước nối. Giao lại JOIN thấy COMPLETE. Test `unified-ai/child-lifecycle.runtime.test.ts:264–390` kiểm callback, chưa kiểm đúng khoảng dừng này.

- [ ] Mở rộng test trên và `test/unified-ai/child-lifecycle.integration.test.ts:410–526`. Mô phỏng mất callback ngay sau commit, khởi tạo lại worker và giao trùng. So với ca chỉ phân tích, không yêu cầu coach.
- [ ] Tận dụng job v4 và binding sẵn có. Đảm bảo transaction JOIN để lại công việc có thể phục hồi theo child/artifact nếu chưa có Study Coach bền vững. Dùng claim có fence trước khi chuyển tiếp, đối chiếu A `learning-companion/study-session.service.ts:800–960` để không tạo session/reservation lần hai. Chỉ lưu tham chiếu, không sao chép nội dung artifact vào Kafka. Không gọi model trong transaction.
- [ ] Đạt khi một artifact và tối đa một session, ca hợp lệ tiếp tục đúng một lần hoặc kết thúc với lý do hợp lệ, không RUNNING vô hạn. Hủy, hết hạn, đổi nguồn/consent/epoch hoặc stale writer không được dispatch. SENT/UNKNOWN giữ ledger, chỉ đối soát theo quyền, không gọi lại. Phụ thuộc AI DB, Redis, Kafka và phối hợp với source AI-02 đang sửa. Kiểm chứng phục hồi kỹ thuật tách khỏi chất lượng provider.

### E6 · P0 · Không báo giao thành công khi thiếu ACK

U `notification-outbox/notification-outbox.ts:215–249` biến lỗi parse JSON thành null rồi chỉ loại success bằng false. 2xx rỗng, HTML hoặc thiếu trường có thể kết thúc DELIVERED và mất cơ hội giao lại cảnh báo. P `lib/notification-outbox.ts:101–114` cùng điều kiện, worker được start ở P `main.ts:55`, chưa tìm thấy caller mới của enqueuePaymentNotificationIntent. Giao dịch tài chính hiện phát qua Kafka riêng. C `infrastructure/messaging/notification-outbox/notification-outbox.ts:94–95` đã kiểm success bằng true.

- [ ] Mở rộng U `test/notification-outbox/notification-outbox.test.ts` và P `test/lib/notification-outbox.test.ts` cho 2xx rỗng, JSON lỗi, thiếu success, sai kiểu, false và true. Dùng hợp đồng F `notification/notification.controller.ts:538–623` và dedupe eventId ở F `notification/notification.service.ts:474`.
- [ ] Chỉ đánh dấu DELIVERED với response.ok và success đúng boolean true. Giữ eventId khi thử lại, giữ trạng thái Auth 400/409/410 chuyên biệt. Dùng attemptCount đã tăng khi claim để chặn kết quả muộn của worker cũ trên U/P và C (test C `test/lib/notification-outbox.worker.test.ts`), cùng nguyên tắc E4. Không kích hoạt producer cũ hoặc gửi email mới để kiểm thử.
- [ ] Đạt khi ACK sai không đóng intent, ACK hợp lệ không bị ghi lùi, nhận trùng không nhân bản inbox. Platform đã ghi nhận email UNKNOWN không phải lý do gửi lại. Kiểm lỗi trả về và log chỉ chứa metadata an toàn. Phụ thuộc contract Platform, không đổi kênh gửi hoặc chính sách retry.

### E7 · P1 · Làm mới bộ lọc Catalog ngay sau mutation

C `modules/category/category.controller.ts:37–40,155,232,307`, `modules/admin/admin.controller.ts:24–28,297` và `modules/course/application/creator-review.service.ts:34–38,1044` xóa khóa cũ, bỏ qua public-v2. Danh sách đã đổi nhưng tên, số lượng hoặc khoảng giá có thể cũ tới 600 giây. Không có bằng chứng tính sai số tiền checkout.

- [ ] Dùng test C `test/course/creator-review-workflow.test.ts`, `test/admin/course-moderation.test.ts` và bổ sung `test/category/category.controller.test.ts` nếu chưa có. Làm ấm cache, sửa category, đổi trạng thái public và duyệt publish rồi đọc lại trước TTL.
- [ ] Dùng `modules/course/application/course-cache.ts:8–20` như `course-publish.service.ts:253,283`. Category bật includeCategories, thay đổi tập public bật thêm includePriceRange. Giữ xóa list, khóa cũ và fallback DB. Không mở rộng xóa toàn Redis.
- [ ] Đạt khi request sau mutation với cache hoạt động đọc đúng count, tên, min/max, không lộ draft. Test mất cache vẫn đọc được DB. Rủi ro tăng cache miss, chỉ xóa nhóm bị tác động. Phụ thuộc Catalog và keyspace Development được phép.

### E8 · P2 · Chi phí refresh metrics, mặc định hoãn

- [ ] Chỉ mở khi có dấu hiệu truy vấn poll gây tải. So số query/phút và p95 thời gian batch cùng độ sâu hàng đợi, cùng khoảng đo rỗng và có tải ở P/L. Đối chiếu oldestAge, failed và độ trễ cập nhật trên monitoring hiện có. Không có tín hiệu đáng kể thì giữ nguyên.
- [ ] Nếu xác nhận chi phí đáng kể, thử giảm tần suất refresh độc lập với publish trong phạm vi PO duyệt. Chỉ nhận khi giảm được query so với baseline, không làm chậm publish hoặc bỏ sót cảnh báo theo chu kỳ giám sát. Rủi ro số liệu cũ. Không thêm hạ tầng, cache hay dashboard.

## 4. Giai đoạn B và các cổng kiểm chứng

1. **B1 — Toàn vẹn dữ liệu.** Đọc lại diff và caller trên `binhdevk4`. E1 trước, E2 → E3. E1 có thể tách duyệt riêng phần recovery nếu schema hoặc contract cần quyết định. Không bỏ dở lỗi thứ tự event bằng cách chỉ sửa DLQ.
2. **B2 — Khôi phục.** E4, E5, E6 có thể duyệt độc lập. Với từng task, ghi test RED đúng nguyên nhân, sửa tối thiểu, chạy lại GREEN và các regression liên quan. Dùng review độc lập kiểm thứ tự xen kẽ, crash, quyền và readback. Nếu thay đổi hành vi không được chứng minh, giữ source và cập nhật phân loại.
3. **B3 — Tối ưu chọn lọc.** E7 đã duyệt, E8 mặc định hoãn. Không buộc hoàn tất P2 để đóng một task P0.
4. **Trước mọi kiểm thử thật**, áp dụng [Testing & Evidence Policy](../../AGENT-POLICY.md#testing-environment--evidence-policy). Kiểm `node scripts/assert-development-env.mjs --service <owner> --connect` và target thực của process, wrapper `scripts/with-development-database.mjs` khi phù hợp (Catalog dùng `course`). Chỉ dùng fixture mới có ID và owner rõ ràng, cô lập consumer khỏi job lịch sử. Không reset, FLUSH, xóa receipt hoặc can thiệp dữ liệu chung. Không dùng thao tác phá hủy để tạo lỗi.
5. **Lệnh mục tiêu dự kiến**, chạy từ root sau duyệt. Chọn file theo task và đường dẫn mới thực sự được tạo. Test integration phải mở đúng gate của suite, bao gồm `RUN_DATABASE_TESTS=true` cho child lifecycle trên target được xác minh. Không bật biến này cho cả repo. Chỉ chấp nhận assertion thực chạy, exit 0 và không skip ca bắt buộc.

```powershell
pnpm --filter @lms/learning-service test -- kafka-consumer.test dlq.controller.test creator-path-purchase-updates.test enrollment.controller.test
pnpm --filter @lms/payment-service test -- test/sepay/sepay.controller.test.ts test/reconciliation/creator-path-reconciliation.test.ts
pnpm --filter @lms/learning-service test -- assessment-attempt.service
pnpm --filter @lms/payment-service test -- test/lib/outbox.test.ts test/lib/outbox-drain.test.ts
pnpm --filter @lms/learning-service test -- test/lib/outbox
pnpm --filter @lms/ai-service test -- test/unified-ai/child-lifecycle.runtime.test.ts
pnpm --filter @lms/auth-service test -- test/notification-outbox/notification-outbox.test.ts
pnpm --filter @lms/payment-service test -- test/lib/notification-outbox.test.ts
pnpm --filter @lms/catalog-service test -- test/lib/notification-outbox.worker.test.ts
pnpm --filter @lms/catalog-service test -- test/course/creator-review-workflow.test.ts test/course/course-offer-price.test.ts test/admin/course-moderation.test.ts test/category/category.controller.test.ts
```

   Review độc lập xác nhận suite integration chưa có ca `JOIN_CHILD handoff`. Không dùng bộ lọc này làm bằng chứng. Trước khi bật integration, kiểm tra riêng cleanup dòng 57–94 của suite. Chỉ chạy khi fixture tách biệt và không xóa bất kỳ reservation, request hay receipt nào còn nghĩa vụ accounting. Không khởi động dispatch provider. Không coi ca bị skip hoặc bộ lọc không khớp là bằng chứng.

6. **Đúng boundary.** Unit/fault injection chỉ chứng minh nhánh logic. Với E1/E4 cần DB và Kafka thật, E2/E3 cần DB và request cạnh tranh, E5 cần DB/Kafka/Redis thật và restart cô lập, E6 cần ACK và dedupe qua Platform, E7 cần kiểm tra cache thật khi được phép. Với thay đổi ảnh hưởng người dùng, kiểm Web desktop → Kong → owner → reload qua Playwright, kể cả lỗi, loading, retry, quyền sai và thông báo tiếng Việt an toàn. Tái dùng `tests/e2e/creator/creator-path-bundle-checkout.spec.ts` cho đường thường nếu fixture an toàn. Không dùng smoke thay cho test đảo thứ tự.
7. **Điểm dừng.** Không cấp quyền LIVE, Owner Apply, Admin Replay dữ liệu cũ, thay credentials, đổi schema/contract, branch/worktree mới, commit/push, merge main, deploy hoặc Production. Giữ SSRC và qualification đã đóng. Không replay UNKNOWN. Nếu thiếu quyền hoặc dependency, đánh dấu PARTIAL/BLOCKED đúng boundary, tiếp tục mục độc lập. Nếu có regression, hoàn nguyên riêng thay đổi của task sau khi đối chiếu diff, giữ dữ liệu và lịch sử, không đụng công việc song song.
8. **Bàn giao.** Cập nhật ngay dưới từng E được duyệt trong file này gồm revision, môi trường đã xác minh không chứa secret, command, exit code, số chạy/pass/fail/skip, readback, review độc lập, giới hạn và quyết định giữ/hoàn nguyên. Review đặc biệt năm tình huống refund đến trước grant, save đua submit, mất kết nối sau grade, worker cũ hoàn tất sau reclaim và mất callback sau JOIN. Chỉ sau khi B hoàn tất mới tạo `docs/engineering/NEXEDU-ENGINEERING-TECHNIQUES-REPORT.md` mô tả kỹ thuật và bằng chứng thực tế. Task và quyết định sửa lỗi tiếp tục nằm ở Master Plan này.

## 5. Kết quả triển khai Development ngày 12/12/2026

| Task | Review decision | Implementation |
|---|---|---|
| E1 | P0 scope replaced by no-voluntary-refund decision | Remove producer/API/UI; retain historical safety |
| E2/E3 | P0 actual revision/snapshot race | Shared transaction boundaries, recover submitted attempt |
| E4 | P0 stale worker can overwrite current result | Monotonic claim timestamp and conditional finalization, no schema change |
| E5 | P0 callback lost after JOIN commit | Reuse durable v4 job and existing binding |
| E6 | P0 reproduced malformed 2xx DELIVERED | Strict boolean ACK plus attempt fence |
| E7 | P1 public-v2 reader keys missed by some writers | Reuse existing invalidation helper |
| E8 | P2 DEFERRED | No measured performance problem |

Development target guards verified Learning, Catalog and Payment read-only. No production, provider/financial LIVE, Owner Apply, UNKNOWN replay, accounting reset or historical mutation is authorized.

### Kết quả E4, E6 và E7

- E4 RED ban đầu thiếu phiên bản ở claim và finalization. Sau sửa, mỗi claim lấy timestamp lớn hơn phiên bản cũ ít nhất 1ms. Cả ba nhánh kết thúc kiểm status PROCESSING và đúng timestamp, giữ phiên bản này khi ghi để tránh dùng lại trong cùng millisecond. P2025 sau publish thành công chỉ bỏ lượt worker cũ, không đặt lịch retry. Không đổi schema hoặc số lần retry.
- Hai ca PostgreSQL thật ở `outbox-lease.database.test.ts` của Payment và Learning đã chạy với `RUN_DATABASE_TESTS=true`, mỗi ca 1/1 PASS, exit 0. Guard xác minh NexEdu Development owner trước transaction. SQL từ chối phiên bản claim cũ, chấp nhận phiên bản mới và trả P2025 khi writer cũ thử ghi sau PUBLISHED. Toàn bộ fixture rollback, không có event được commit hoặc phát ra Kafka. Đây là kiểm chứng predicate trên DB thật, chưa là outage E2E nhiều process.
- Payment `test/lib/outbox.test.ts` 21/21 PASS, bao gồm stale publication không tạo retry và regression retry/drain/TTL. Lượt mở rộng trước đó chạy SePay/reconciliation/outbox/notification/drain 55/55 PASS trên 8 file. Sau đó bổ sung một ca stale publication, chưa dùng con số 55 để bao hàm ca mới.
- E6 RED tái hiện bốn response 2xx không có boolean ACK nhưng vẫn DELIVERED. GREEN chỉ nhận `success === true`. Finalization Auth, Payment và Catalog kiểm attemptCount đã claim cùng status PROCESSING. Auth notification/drain 21/21 PASS, Payment notification 6/6 PASS, Catalog notification worker 3/3 PASS. Giữ trạng thái 400/409/410 của security alert và UNKNOWN email riêng với ACK ghi nhận intent.
- E7 RED chứng minh Admin xóa hai khóa legacy nhưng bỏ hai khóa public-v2. GREEN dùng helper `invalidateCourseDiscoveryCaches` ở Admin status, Creator approved publish và Category. Nhóm category/admin/review chạy 21/21 PASS. Nhóm admin/review/offer-price trước đó chạy 24/24 PASS. Các số này có ca trùng, không cộng thành tổng số test độc lập.
- Typecheck `tsc --noEmit` Payment, Learning, Catalog và Auth exit 0 tại checkpoint này. Một unused import Catalog được sửa trong lượt FIX → RETEST. Các suite trên là unit regression trừ hai ca PostgreSQL ghi rõ. Chưa claim Kafka transport hoặc Web journey mới từ các kết quả này.

**Điều kiện nhận E4/E6/E7.** Giữ thay đổi hiện tại nếu review độc lập không tìm thấy vi phạm và regression tiếp tục xanh sau khi tích hợp các task khác. Thiếu outage E2E không biến unit/SQL PASS thành runtime PASS. Rollback bằng diff riêng từng task, giữ nguyên Product Completion, AI Functional Completion, Homepage và dữ liệu.

### Ma trận nghiệm thu theo phạm vi

Mốc source là `binhdevk4@d1bd1ef45452` cùng diff tại workspace. Các nhóm dưới đây chạy riêng, có giao nhau. PASS chỉ áp dụng cho kiểm tra được nêu.

| Mã | Trước và sau sửa | Bằng chứng và giới hạn |
|---|---|---|
| E1 | Web từng có nút và tab quản lý hoàn tiền. Đã bỏ UI, action, bốn route OrderController, producer không còn caller và cấp quyền finance.refund. Giữ schema, lịch sử, audit, consumer cũ và đối soát. | Payment chạy bản build tắt worker, readyz 200 và bốn route cũ 404. Payment 141/141 trên 15 file, Auth grants 3/3. Learning 41/41 trên 5 file gồm giao trùng, sai owner, order bị thay thế, Path giữ nguồn độc lập. Chưa chạy lại checkout xuyên Kafka. |
| E2 | Hai lần lưu có thể đọc cùng revision. Khóa enrollment rồi attempt trong transaction, đọc lại quyền và revision. Web đọc lại GET khi lưu lỗi, chặn sửa và nộp nếu GET cũng lỗi. | Web assessment-panel 4/4 PASS sau sửa, gồm cả mất ACK nộp bài. Learning kiểm save đua submit và expiry. Chưa đo tranh chấp hai kết nối PostgreSQL. |
| E3 | Lần mở mới có thể bỏ qua SUBMITTED. Khôi phục từ submittedAt và đáp án đã lưu, dùng lại kết quả GRADED, chỉ mở lượt mới khi yêu cầu retry hợp lệ. | Test service kiểm một system decision, regrade nối lịch sử và từ chối thiếu bằng chứng nộp. Chưa mô phỏng mất kết nối thật khi cấp chứng chỉ. |
| E4 | Worker cũ từng ghi theo id. Cả Payment và Learning kiểm phiên bản claim. | Hai transaction rollback ở trên. Learning outbox 9/9 sau khi cập nhật assertion retry theo claim. Review Luna không phát hiện lỗi chặn ở predicate. Kafka vẫn có thể giao trùng. |
| E5 | Trước đây JOIN hoàn tất trước callback. Giữ claim trên job v4, sau hết lease đọc artifact đã commit và kiểm binding, epoch, generation, consent, thời hạn cùng trạng thái Coach. | 138/138 trên child-lifecycle.runtime, study-session-service và unified-companion. Ca Analyst độc lập thất bại do thiếu packet khi không có Coach, sau sửa tạo đúng một artifact. Có mô phỏng mất callback và lease hết hạn. Chưa kiểm restart DB/Kafka/Redis. Không replay UNKNOWN. |
| E6 | ACK rỗng từng được chấp nhận. Nay yêu cầu boolean true và attempt hiện hành. | Các suite sender ở trên và Platform notification.controller 60/60. DELIVERED xác nhận Platform nhận intent, không chứng minh người dùng đã đọc. |
| E7 | Mutation bỏ sót cache public-v2. Dùng chung helper của Catalog. | Đã kiểm tập khóa cần xóa tại writer. Chưa đo stale window trên Redis khi có reader cạnh tranh. |
| E8 | Giữ lịch metrics hiện hành. | DEFERRED đến khi có số đo latency hoặc tải truy vấn và baseline so sánh. |

**Giới hạn tài chính.** Không phát sinh giao dịch thật. Với sự kiện PATH_FIXED lịch sử đến trước grant, chưa chứng minh quyền cuối cùng đúng cho mọi thứ tự. Nếu phát hiện sai lệch, đối chiếu theo order, nguồn quyền và audit cùng owner. Không tự replay, sửa ledger hoặc coi chargeback là yêu cầu tự nguyện. Điều khoản pháp lý chờ owner xác nhận. Web /terms chỉ kiểm tra trạng thái chưa công bố.

**Điều kiện dừng và hoàn nguyên.** Nếu cấp quyền sai hoặc mất audit, dừng phát hành E1, giữ chặn thao tác refund và đối soát với owner. Nếu mất revision, tạo hai grade hoặc chặn retry hợp lệ, hoàn nguyên đồng bộ Web và Learning E2–E3. Nếu mất claim, nhân đôi inference hoặc nhận ACK sai, dừng worker liên quan trước khi phục hồi phiên bản tương thích E4–E6. Nếu mutation Catalog thất bại do invalidation, phục hồi riêng caller E7. Không xóa event, receipt, reservation, điểm hay lịch sử. Mọi lần thử lại phải kiểm tra trạng thái hiện hành trước.

**Lệnh mở rộng** chạy từ root, exit 0.

```powershell
pnpm --filter @lms/payment-service test -- test/order test/sepay test/reconciliation test/lib/sepay.test.ts test/lib/outbox.test.ts test/lib/notification-outbox.test.ts test/lib/outbox-drain.test.ts
pnpm --filter @lms/learning-service test -- test/assessment/ src/modules/assessment/assessment-attempt.service.test.ts
pnpm --filter web-client test -- assessment-panel
pnpm --filter @lms/ai-service test -- test/unified-ai/child-lifecycle.runtime.test.ts test/unified-ai/study-session-service.test.ts test/unified-ai/unified-companion.test.ts
```

### Kiểm chứng tích hợp sau review

- Learning 57/57 PASS trên sáu file Assessment. Năm ca cũ thiếu mock khóa transaction, các fixture regrade và hợp đồng HTTP đã cập nhật theo caller mới. Web 4/4 PASS sau khi bổ sung readback cả khi ACK nộp bài bị mất. Trước sửa giao diện vẫn hiển thị IN_PROGRESS dù máy chủ đã chấm.
- `RUN_DATABASE_TESTS=true` chỉ cho `pnpm --filter @lms/learning-service test -- assessment-save.database.test.ts` trong tiến trình riêng. PostgreSQL Development 1/1 PASS, exit 0. Sau A→B, ghi A bằng revision cũ trả 409 và DB giữ B revision 2. Gọi grader với A trong khi DB lưu B cho điểm theo B. Gọi lại trả cùng ID, DB có một decision và từ chối sửa sau chấm. Fixture rollback trong cùng transaction. Không suy diễn thành hai session thực chạy đồng thời.
- `tsc --noEmit` exit 0 cho Web, Learning, AI, Payment, Auth và Catalog sau khi sửa các kiểu nullable ở JOIN và kiểu JSON của grading. Web kiểm lại sau thay đổi cuối. Không thay schema, limits hoặc accounting.
- Giữ các thay đổi trong workspace. Review Luna xác nhận khoảng trống kiểm chứng restart E5. Không chạy suite có cleanup accounting. Các giới hạn ở ma trận vẫn mở ở đúng phạm vi, không mở lại qualification cũ. [Báo cáo kỹ thuật](NEXEDU-ENGINEERING-TECHNIQUES-REPORT.md) chỉ trình bày phần đã kiểm chứng.
