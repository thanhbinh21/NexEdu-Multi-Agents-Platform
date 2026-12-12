# Các kỹ thuật xử lý đã kiểm chứng trong NexEdu

Ngày 12/12/2026 · Development · `binhdevk4`, nền `d1bd1ef45452` cùng thay đổi tại workspace.

## Thanh toán và cấp quyền học

Một thông báo thanh toán có thể đến nhiều lần. Trong [bộ xử lý SePay](../../services/payment-service/src/sepay/sepay.controller.ts), NexEdu đối chiếu giao dịch với đơn hàng. Khoản tiền sai giá trị không làm đơn hoàn tất. Khi đơn đã thanh toán, một khoản chuyển đến khác cần được đối soát riêng.

[Consumer của Learning](../../services/learning-service/src/infrastructure/messaging/kafka-consumer.ts) phân biệt bản ghi đăng ký học với nguồn cấp quyền. Một Content có thể đã thuộc về người học trước khi họ mua Path. Khi nhận lại cùng sự kiện, hệ thống phải giữ phiên bản Content đã cấp và tránh tạo thêm nguồn quyền giống nhau. Với sự kiện thu hồi lịch sử, việc kiểm tra đơn và chủ sở hữu giúp tránh thu hồi quyền từ một đơn mua mới hơn.

Các kiểm thử [SePay](../../services/payment-service/test/sepay/sepay.controller.test.ts), [Course](../../services/learning-service/test/lib/kafka-consumer.test.ts) và [Path](../../services/learning-service/test/lib/creator-path-kafka-consumer.test.ts) kiểm tra giao trùng, số tiền sai, phiên bản và nguồn quyền. Bốn API quản lý hoàn tiền tự nguyện cũ trả HTTP 404 trên Payment Development. Các phép kiểm tra này không sử dụng giao dịch thật và không bao quát mọi thứ tự sự kiện đảo giao dịch.

## Lưu đáp án và phục hồi chấm điểm

[AssessmentAttemptService](../../services/learning-service/src/modules/assessment/assessment-attempt.service.ts) dùng [khóa dòng PostgreSQL](../../services/learning-service/src/modules/assessment/assessment-attempt-lock.ts) theo thứ tự enrollment rồi attempt. Sau khi lấy khóa, dịch vụ đọc lại quyền học, trạng thái và phiên bản đáp án. Nếu một tab lưu trên phiên bản cũ, hệ thống trả 409. [Giao diện làm bài](../../apps/web-client/src/components/learning/lesson/assessment-panel.tsx) đọc lại lựa chọn từ máy chủ và tạm khóa thao tác khi chưa xác nhận được trạng thái.

Sau khi nộp, [bộ chấm điểm](../../services/learning-service/src/modules/assessment/deterministic-grading.service.ts) lấy đáp án đã lưu cùng phiên bản câu hỏi. Khi tiếp tục một lần chấm bị ngắt, dịch vụ kiểm tra quyết định hiện có. Chấm lại theo yêu cầu giảng viên tạo bản ghi kế tiếp có liên kết lịch sử.

Trong [thử nghiệm PostgreSQL](../../services/learning-service/src/modules/assessment/assessment-save.database.test.ts), đáp án B ở phiên bản 2 được giữ nguyên khi nhận bản ghi A lỗi thời. Dù lời gọi chấm gửi A, kết quả vẫn tính theo B. Hai lần gọi trả cùng mã quyết định và cơ sở dữ liệu chỉ có một dòng điểm. Thử nghiệm dùng một giao dịch được hoàn tác. Các ca cạnh tranh được mô phỏng ở mức dịch vụ.

## Phát sự kiện và xác nhận thông báo

Trong [Payment](../../services/payment-service/src/lib/outbox.ts) và [Learning](../../services/learning-service/src/infrastructure/messaging/outbox.ts), mỗi lượt nhận việc đặt một mốc `updatedAt` tăng so với lượt trước. Worker chỉ được ghi kết quả nếu dòng vẫn ở trạng thái PROCESSING và còn đúng mốc đó. Khi một worker khác đã nhận lại việc, kết quả đến muộn không thể ghi đè trạng thái mới.

Hai thử nghiệm PostgreSQL ở [Payment](../../services/payment-service/test/lib/outbox-lease.database.test.ts) và [Learning](../../services/learning-service/src/infrastructure/messaging/outbox-lease.database.test.ts) xác nhận điều kiện ghi từ chối phiên bản cũ và chấp nhận phiên bản hiện hành. Kafka vẫn có thể chuyển cùng sự kiện nhiều lần, nên consumer tiếp tục kiểm tra trùng.

[Auth](../../services/auth-service/src/notification-outbox/notification-outbox.ts), [Payment](../../services/payment-service/src/lib/notification-outbox.ts) và [Catalog](../../services/catalog-service/src/infrastructure/messaging/notification-outbox/notification-outbox.ts) kiểm tra số lượt xử lý trước khi kết thúc tác vụ thông báo. Phản hồi HTTP thành công phải mang `success: true` kiểu boolean. Các ca thử ở Auth và Payment loại được nội dung rỗng, HTML, đối tượng thiếu ACK và chuỗi `"true"`. DELIVERED ở bước này chỉ xác nhận Platform đã nhận yêu cầu.

## Bàn giao từ Knowledge Analyst sang Study Coach

[ChildTaskService](../../services/ai-service/src/agent-core/child-task.service.ts) giữ quyền xử lý có thời hạn trên công việc JOIN_CHILD khi còn bước ôn tập. Nếu tiến trình dừng sau khi lưu phân tích, lần xử lý sau có thể đọc lại kết quả đã lưu, kiểm tra hội thoại, quyền sử dụng, phiên bản và thời hạn trước khi giao cho Study Coach. [StudySessionService](../../services/ai-service/src/learning-companion/study-session.service.ts) kiểm tra quyền xử lý khi tiếp nhận.

[Kiểm thử vòng đời](../../services/ai-service/test/unified-ai/child-lifecycle.runtime.test.ts) mô phỏng callback không khởi chạy, Coach còn giữ quyền xử lý và trạng thái chưa xác định sau gián đoạn. Hệ thống giữ nghĩa vụ UNKNOWN, tránh gửi lại suy luận khi chưa rõ kết quả. Knowledge Analyst chạy độc lập vẫn lưu được kết quả. Đây là kiểm thử mô phỏng, chưa đo khả năng phục hồi sau khi khởi động lại toàn bộ cụm.

## Bộ nhớ đệm danh mục

Khi [quản trị viên đổi trạng thái](../../services/catalog-service/src/modules/admin/admin.controller.ts), [Creator xuất bản](../../services/catalog-service/src/modules/course/application/creator-review.service.ts) hoặc [danh mục thay đổi](../../services/catalog-service/src/modules/category/category.controller.ts), Catalog gọi chung `invalidateCourseDiscoveryCaches`. Nhờ đó các khóa bộ lọc public-v2 được đưa vào tập cần xóa cùng khóa cũ. Các kiểm thử mutation xác nhận tập khóa tại nơi ghi. Chưa có phép đo độ trễ làm mới trên Redis dưới tải đồng thời.
