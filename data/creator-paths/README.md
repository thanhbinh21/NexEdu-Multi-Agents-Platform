# Seed Creator và Creator Path

`seed.json` là nguồn chuẩn cho 15 Creator hư cấu, 46 Creator Path, 184 chặng và 554 Content (542 bài đọc, 12 video). `interactions.json` khai báo Learner, tiến độ, đánh giá Content, câu hỏi, câu trả lời và FAQ. Ảnh được khai báo bằng đường dẫn trong JSON và lưu cùng thư mục `assets/`.

Content thuộc thư viện riêng của Creator. Mỗi Path chỉ tham chiếu Content cùng Creator. Seed không tạo sản phẩm Course độc lập. Khi xuất bản Path, Catalog tạo bản phục vụ của Content qua bộ kiểm tra và publisher hiện có; người học truy cập qua quyền ghi danh và phiên bản đã ghim. API xuất bản Content độc lập vẫn bị chặn.

Phân bố theo luồng hiện hành: **31 PUBLISHED, 14 DRAFT, 1 ARCHIVED**. Creator tự xuất bản Path; API submit cũ đã ngừng dùng nên seed không tạo trạng thái duyệt giả. Hai Path có cập nhật phiên bản đã xuất bản. Bài thực hành là câu hỏi tự kiểm tra, không được trình bày thành điểm thi có giám sát. Đánh giá dùng entity Content hiện hữu; hệ thống chưa có entity đánh giá Path riêng.

## Video và transcript tích hợp

Path **Python nền tảng qua 12 video và bài tập thực hành** do Creator Đỗ Khánh Linh tuyển chọn, miễn phí, gồm 12 bài giảng MIT OpenCourseWare 6.0001 Fall 2016. Người giảng gốc được ghi riêng trong từng Content; Creator demo không được nhận là tác giả video. Video dùng trình phát YouTube hiện có; không tải lại hoặc đóng gói file video.

`transcripts.json` chứa phụ đề WebVTT chính thức cùng URL nguồn, ngôn ngữ, SHA-256 và provenance. Import dùng **chính chức năng Phụ đề/Transcript của NexEdu**: API nhập subtitle → Creator duyệt → snapshot transcript theo LessonVersion khi xuất bản Path. Người có entitlement xem transcript tiếng Anh theo thời gian, bật/tắt caption và bấm mốc thời gian để tua video. Không giả lập kết quả nhận dạng giọng nói hoặc bật job AI tự động.

Nguồn: [MIT OCW 6.0001](https://ocw.mit.edu/courses/6-0001-introduction-to-computer-science-and-programming-in-python-fall-2016/video_galleries/lecture-videos/). Video/phụ đề được ghi công theo [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) và [điều khoản MIT OCW](https://ocw.mit.edu/terms/). Chỉ dùng phi thương mại, giữ license/attribution khi chia sẻ; không hàm ý MIT bảo trợ NexEdu. Mô tả và bài tự kiểm tra bổ sung cho Path này cũng chia sẻ theo cùng giấy phép. Video và transcript là tiếng Anh; chưa có bản dịch phụ đề tiếng Việt.

```sh
pnpm seed:clean -- --apply --path path-python-foundations-video
```

## Tạo lại dữ liệu

1. Pull source, cài Node/pnpm theo repository và chạy `pnpm install`. Generate Prisma, áp dụng migrations theo hướng dẫn của từng service; không reset database.
2. Cấu hình Development DB đúng owner và manifest target của máy. Khởi động runtime NexEdu hiện có: Auth, Catalog, Learning, Platform, Kafka/Redis, Kong và Web. Build lại các package/service nếu đang chạy bản compiled cũ.
3. Cấu hình `E2E_PASSWORD` hoặc `NEXEDU_DEMO_PASSWORD` trong ENV local (ít nhất 12 ký tự). Tài khoản seed dùng mật khẩu này; không có mật khẩu trong JSON/source. Giữ chế độ email mock Development hiện có để tạo tương tác.
4. Chạy:

```sh
pnpm seed:clean -- --dry-run
pnpm seed:clean -- --apply
pnpm seed:clean:verify
```

Lệnh apply đầy đủ đọc cả hai JSON, tạo hồ sơ, Content riêng, Path/ảnh bìa và tương tác qua API owner. Các ảnh public local được sao chép tự động từ `assets/`; ảnh bìa Path được upload và gắn đúng chủ sở hữu qua Media API. Mặc định không ghi database. Xem bộ dữ liệu tại `/creator-paths`; Creator chỉnh trong studio hiện có.

Có thể chạy riêng một phần:

```sh
pnpm seed:clean -- --apply --contents-only
pnpm seed:clean -- --apply --path path-nodejs-rest-api
pnpm seed:clean:interactions -- --apply
```

ID kỹ thuật và command key được sinh ổn định từ `datasetId` và key trong JSON. Chạy lại tái sử dụng dữ liệu; nếu ownership, nội dung hoặc quyền truy cập đã bị thay đổi, script dừng và giữ bản hiện có. Không cập nhật JSON âm thầm từ database. Dataset này là fixture Development, không phải hồ sơ chuyên môn hoặc giao dịch thanh toán thật.

## Lưu trữ đúng phạm vi

```sh
pnpm seed:clean:reset -- --dry-run
pnpm seed:clean:reset -- --apply
```

Reset chỉ archive các Path có đúng receipt tạo của dataset và đúng Creator. Content riêng, tài khoản, phiên bản, tiến độ, chứng chỉ, receipts và giao dịch được giữ lại. Không có drop, truncate hoặc broad delete. Lệnh `seed:clean:legacy` riêng biệt chỉ nhận diện fixture hồi quy có đúng quy tắc định danh của producer cũ; mặc định cũng chỉ dry-run.

## Kiểm tra đã thực hiện

Đã apply trên Development qua Kong: 46 Path, 554 Content, 12 transcript đã xuất bản. Bộ bài đọc có 48 quyền ghi danh Content trong 4 Path manifests, 37 completion evidence, 3 đánh giá và bộ Q&A/FAQ. Đã chạy lại Path video: tái sử dụng cả 12 Content và 12 transcript, không thêm phiên bản. Kiểm tra xác nhận video mới giữ nguyên checksum trạng thái sau khi chạy lại. Kiểm tra quyền sở hữu qua API từ chối tham chiếu Content khác Creator. Đây là dữ liệu học mô phỏng do seed tạo, không phải đánh giá từ người học thật.

Các bài kiểm tra hồi quy Catalog/JSON/Learning liên quan đã qua; Catalog và Learning build thành công, Web qua TypeScript. Đã mở danh sách và chi tiết trên trình duyệt tại `/creator-paths`, không thấy ảnh lỗi ở các trang đã kiểm tra. Reset mới kiểm tra dry-run, không archive bộ dữ liệu vừa hoàn thiện. Không chạy thanh toán hoặc provider AI.

Kiểm tra video qua Playwright MCP: video YouTube phát thật, panel có 887 đoạn transcript ở bài đầu, CC đang bật, bấm mốc 0:11 đưa trình phát về khoảng 11 giây. Trang học ở viewport 390px không tràn ngang. Mọi transcript tiếng Anh được nhập từ phụ đề nguồn qua API NexEdu, không phải output AI/STT.

E2E tự động headless đã xác nhận đăng nhập/ghi danh và transcript, nhưng bước kiểm tra vị trí phát YouTube chưa PASS: player bên ngoài chưa cung cấp thời gian phát trong lượt tự động. Không coi đây là E2E PASS; playback/seek đã được xác nhận riêng bằng Playwright MCP trên trình duyệt thật.
