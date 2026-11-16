# Kế hoạch bổ sung ảnh bìa cho Creator Path

**Trạng thái: Đã nối mã tạo ảnh trực tiếp với Cloudflare; chờ cấu hình tài khoản Workers Free và nghiệm thu Development** · **Cập nhật: 13/11/2026** · Bổ sung cho [Plan 06 về Creator Path](06-creator-path.md).

## Mục tiêu và phạm vi

Creator có thể tải ảnh bìa khi chỉnh sửa lộ trình hoặc dùng tiêu đề để tạo ảnh bìa bằng AI. Cả hai cách đều đưa ảnh vào cùng quy trình lưu nháp, duyệt và xuất bản.

Phạm vi công khai là card dùng chung ở `/creator-paths` và hồ sơ Creator. [Card Creator Path](../../../../apps/web-client/src/components/creator-path/creator-learning-path-cards.tsx)

## Bố cục card theo mẫu mới

1. Vùng xem trước ở đầu card hiển thị nhãn **Lộ trình Creator**, tổng số chặng, tối đa ba chặng đầu và số chặng còn lại trên nền sáng hiện có.
2. Thumbnail là banner riêng, ngay dưới vùng xem trước và ngay trên tiêu đề lộ trình. Banner bo góc, thẳng hàng với lề phần nội dung. Khung đề xuất là **15:4** (1200 × 320 px), gần với tỷ lệ trong mẫu và co theo chiều rộng card trên mobile.
3. Bên dưới banner là tiêu đề đầy đủ, đối tượng phù hợp, tác giả, thông tin tóm tắt, giá và nút xem chi tiết. Khi thiếu ảnh hoặc ảnh lỗi, phần tiêu đề nối ngay sau vùng xem trước các chặng.

## Đợt 1 · Tải ảnh bìa

- [x] **Creator Studio.** Thêm ô **Ảnh bìa** bên dưới tên lộ trình trong editor. Tái sử dụng bộ chọn và thao tác cắt ảnh của Course, với khung xem trước 15:4 dành cho Creator Path. Creator có thể chọn, thay hoặc gỡ ảnh rồi dùng **Lưu bản nháp**. Khi tải hoặc lưu lỗi, giữ ảnh đang chỉnh để Creator thử lại. [Editor Creator Path](../../../../apps/web-client/src/components/creator-path/creator-learning-path-editor.tsx) · [Bộ chọn ảnh](../../../../apps/web-client/src/components/instructor/course-authoring/creator-thumbnail-picker.tsx)
- [x] **Media.** Tái sử dụng upload theo phiên và xác nhận tệp của Media. Bổ sung liên kết dành cho Creator Path vì luồng ảnh bìa Course hiện nhận `courseId`. Dùng identity từ Kong, kiểm tra quyền sở hữu lộ trình và xác minh ảnh đã tải xong, đúng Creator và đúng lộ trình. Course dùng API nội bộ của Media để xác minh và lấy thông tin ảnh. [Upload ảnh Course](../../../../apps/web-client/src/app/actions/instructor/media.ts) · [Client Media của Course](../../../../services/catalog-service/src/infrastructure/clients/media-client.ts)
- [x] **Course.** Mở rộng `CreatorLearningPathDocument` bằng tham chiếu Media tùy chọn. Dùng JSON hiện có của bản nháp và snapshot. Giữ cách chuẩn hóa document cũ để các bản ghi thiếu ảnh vẫn đọc được và giữ fingerprint hiện có. Dùng kiểm tra revision và quy trình duyệt sẵn có. Admin xem ảnh của bản gửi duyệt. Public DTO chỉ chiếu ảnh từ bản đã xuất bản. Giữ asset gắn với Creator Path để bảo vệ snapshot đã duyệt và công khai. [Contract Creator Path](../../../../packages/types/src/creator-learning-path.ts) · [Service Creator Path](../../../../services/catalog-service/src/modules/creator-path/application/creator-learning-path.service.ts)
- [x] **Card công khai.** Render banner 15:4 ở đầu phần nội dung, trước tiêu đề. Dùng cùng vùng cắt với bản xem trước trong Studio. Dùng lại cơ chế làm mới public cache sau khi xuất bản. [Card Creator Path](../../../../apps/web-client/src/components/creator-path/creator-learning-path-cards.tsx) · [Server actions](../../../../apps/web-client/src/app/actions/creator-learning-path.ts)

## Đợt 2 · Tạo ảnh theo tiêu đề qua AI Service

Cloudflare Workers AI chạy model `@cf/black-forest-labs/flux-2-klein-4b`. AI Service gửi tiêu đề lộ trình và yêu cầu ảnh 1200 × 320 qua REST API, sau đó trả ảnh để Creator xem trước. Creator chọn **Dùng ảnh này** để tải file lên Media và lưu vào bản nháp theo luồng đợt 1. [Tài liệu model và REST API](https://developers.cloudflare.com/changelog/post/2026-01-15-flux-2-klein-4b-workers-ai/)

Course xác minh tài khoản, quyền sở hữu và revision trước khi gọi AI Service. Cùng một mã yêu cầu và cùng nội dung dùng lại kết quả trong 10 phút. Khi chưa xác định được kết quả của lần gọi, gửi lại cùng mã sẽ không gọi model lần nữa. Editor bỏ kết quả đang chờ khi đổi tiêu đề hoặc revision. Creator vẫn có thể tải ảnh thủ công khi hết quota.

### Cấu hình Development

Trong Cloudflare Dashboard, mở **Workers AI → Use REST API** để tạo API token và lấy Account ID. Dùng tài khoản **Workers Free**. Gói này giới hạn 10.000 Neurons/ngày và từ chối request vượt quota. [Lấy token và Account ID](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) · [Hạn mức Cloudflare](https://developers.cloudflare.com/workers-ai/platform/pricing/)

Điền các biến đã chuẩn bị trong `services/ai-service/.env`:

```dotenv
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_WORKERS_AI_API_TOKEN=
AI_CREATOR_PATH_CLOUDFLARE_FREE_TIER_CONFIRMED=true
```

Cờ xác nhận mặc định là `false`. Chỉ đặt thành `true` sau khi xác nhận tài khoản còn ở Workers Free và không sử dụng credit trả phí. Khởi động lại tiến trình Development để nạp cấu hình. Token nằm trong cấu hình của AI Service. Luồng này chỉ mở trong Development.

## Trạng thái Development hiện tại

- Migration additive `20261112090000_creator_path_thumbnails` đã được áp dụng vào Media Development DB sau khi guard xác nhận đúng target; migration chỉ thêm `creator_path_id` và index.
- Prisma Client của Media đã được sinh lại.
- Chưa gọi Cloudflare hoặc xác nhận luồng trên trình duyệt. Lượt gọi thật cần Account ID và API token Workers AI.

## Nghiệm thu trên Development

| Đợt | Trường hợp cần kiểm tra | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Tải ảnh → lưu nháp → mở lại → gửi duyệt → xuất bản | Admin xem đúng ảnh được gửi. Trên desktop và mobile, card công khai hiển thị banner đã xuất bản dưới vùng xem trước các chặng, ngay trên tiêu đề, với vùng cắt khớp bản xem trước trong Studio. |
| 1 | Thay hoặc gỡ ảnh trên bản nháp của lộ trình đang công khai | Card dùng ảnh của bản hiện hành đến lần xuất bản tiếp theo. Khi phiên bản mới gỡ ảnh, tiêu đề nối ngay sau vùng xem trước các chặng. |
| 1 | Lộ trình cũ, lỗi tải ảnh, asset sai định dạng hoặc thuộc Creator khác | Card thiếu ảnh hoặc ảnh lỗi hiển thị liền mạch từ các chặng đến tiêu đề. Asset không hợp lệ bị từ chối với thông báo dễ hiểu. |
| 2 | Tạo ảnh từ tiêu đề tiếng Việt, xem trước và chọn ảnh | FLUX trả ảnh từ tiêu đề. Creator xem banner 15:4 và dùng được ảnh qua luồng lưu nháp và xuất bản ở đợt 1. |
| 2 | Bấm lặp, đổi tiêu đề trong lúc chờ, lỗi provider hoặc hết quota | Cùng yêu cầu chỉ gọi một lượt. Kết quả cũ không ghi đè ảnh đang chọn. Creator có thể tiếp tục tải ảnh thủ công. |

Khi triển khai, ưu tiên mở rộng kiểm thử contract và quyền hiện có, sau đó dùng Playwright MCP kiểm tra luồng Creator, Admin và public trên Development. Kiểm tra kết nối provider thật riêng ở đợt 2 để xác nhận model và cấu hình. Khả năng truy cập model trên tài khoản Cloudflare của NexEdu vẫn cần xác minh.
