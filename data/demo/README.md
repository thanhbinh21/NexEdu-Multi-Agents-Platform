# Bộ demo Creator NexEdu

Bộ clean seed hiện hành dùng Creator Path và Content riêng tại [`../creator-paths/README.md`](../creator-paths/README.md), chạy bằng `pnpm seed:clean`. Các lệnh bên dưới thuộc bộ demo trước đó.

`creator-catalog.json` là bộ dữ liệu tự chứa: **7 Creator (4 đã có nội dung, 3 trống), 4 Learner, 54 Content dạng bài đọc, 17 lộ trình, 17 ảnh bìa PNG 1200×320 không chữ và 7 avatar minh họa**. Có Content miễn phí/trả phí, học tự do/tuần tự, bài tự kiểm tra và hướng dẫn. Ảnh nhúng Base64 nên không cần cào web hoặc gọi AI khi seed.

Các tác giả là nhân vật hư cấu. Bài đọc được biên soạn/tái sử dụng từ học liệu gốc NexEdu; `source` ghi nguồn và phạm vi sử dụng. Liên kết tài liệu/video là tài liệu đọc thêm, không phải nội dung được sao chép hoặc video đã tải về. Tình huống học tập không chứng minh hiệu quả học hay xác nhận của con người.

Mỗi Creator có giới thiệu riêng, chuyên môn, chuyên ngành, công việc và kinh nghiệm mô phỏng. Hồ sơ có nhãn demo; approved application/credential là fixture kỹ thuật, không phải kết quả xét duyệt của người thật. Avatar gốc được tái tạo vào thư mục `apps/web-client/public/demo/avatars/nexedu-demo-*.png` từ JSON; không dùng ảnh người thật.

## Chạy trên máy khác

1. Dùng cùng phiên bản repository, Node 24, pnpm; `pnpm install` và cấu hình Development DB đúng owner theo hướng dẫn dự án. Giữ `development-targets.local.json` riêng của máy nếu các Neon endpoint khác; không sửa guard để vượt kiểm tra.
2. Chạy migration/Prisma và runtime bình thường của dự án; cần Auth, Course, Media, Learning, Payment, Notification, Kafka và Kong. Seed category nền tảng nếu máy mới chưa có. Không dùng reset database để chuẩn bị seed.
3. Đặt `NODE_ENV=development`, `GATEWAY_URL=http://localhost:8000`, `E2E_PASSWORD` (ít nhất 12 ký tự) trong `.env` local. Mật khẩu không nằm trong JSON. Các tài khoản demo dùng mật khẩu này.
4. Kiểm tra rồi áp dụng:

```sh
pnpm seed:demo -- --dry-run
pnpm seed:demo -- --apply
```

Mặc định tạo cả giao dịch mô phỏng khi Payment đã cấu hình `SEPAY_WEBHOOK_MODE=test`, checkout development và `SEPAY_TEST_WEBHOOK_SECRET` riêng. Script không dùng secret Live hay gọi API chuyển tiền. Ba Learner đầu được xác nhận bằng callback tổng hợp tại Gateway local; Learner cuối có đơn chờ thanh toán. Learning phải ghi nhận manifest trước khi script kết luận giao dịch hoàn tất. Đây là **dữ liệu mô phỏng development**, không phải thanh toán từ provider thật.

Nếu chưa có cấu hình Test Mode, vẫn có thể seed catalog và đăng ký lộ trình miễn phí:

```sh
pnpm seed:demo -- --apply --without-orders
```

Để mang JSON sang vị trí khác trong cùng checkout:

```sh
pnpm seed:demo -- --apply --manifest path/to/creator-catalog.json
```

Chỉ cập nhật hồ sơ/ảnh đại diện (giữ nguyên Content, lộ trình và đơn hàng):

```sh
pnpm seed:demo -- --apply --profiles-only
```

Seed tạo tài khoản hư cấu cùng credential/access record development qua Auth owner; cập nhật hồ sơ, tạo/publish Content, upload ảnh và xuất bản lộ trình qua API thật. Không gửi email mời người thật. Các ID Content ổn định, tài khoản dùng namespace `nexedu-demo-*`, email dùng miền `.test`. Seed kiểm tra collision; bản đã xuất bản được giữ nguyên. Nếu bị gián đoạn, sửa runtime rồi chạy lại cùng lệnh; không xóa hoặc reset để chạy lại.

## Tài khoản demo

| Vai trò | Email | Nhân vật |
| --- | --- | --- |
| Creator Web | demo-web@nexedu.test | Nguyễn Minh Khang |
| Creator Backend | demo-backend@nexedu.test | Lê Hoàng Phúc |
| Creator Data | demo-data@nexedu.test | Trần Ngọc Linh |
| Creator Platform | demo-platform@nexedu.test | Phạm Thu An |
| Creator trống | demo-mobile@nexedu.test | Vũ Hải Đăng |
| Creator trống | demo-cloud@nexedu.test | Đỗ Mai Chi |
| Creator trống | demo-design@nexedu.test | Bùi Quỳnh Anh |
| Learner | demo-minhanh@nexedu.test | Nguyễn Minh Anh |
| Learner | demo-baotran@nexedu.test | Lê Bảo Trân |
| Learner | demo-duchuy@nexedu.test | Trần Đức Huy |
| Learner | demo-thaovy@nexedu.test | Phạm Thảo Vy |

Admin tiếp tục dùng tài khoản development hiện có; seed không thay mật khẩu Admin. Không chạy seed lên Production. Script không dọn dữ liệu khác, không tác động canonical roadmap/knowledge và không tự bật checkout, refund hoặc payout.

## Dọn fixture regression cũ

Chỉ dùng khi muốn dọn fixture từ `tests/e2e/helpers/creator-scenario.ts`, không cần chạy trên máy mới:

```sh
node scripts/seed/cleanup-creator-fixtures.mjs --dry-run
node scripts/seed/cleanup-creator-fixtures.mjs --apply
```

Script đối chiếu name/email/ID từ convention của helper, quan hệ dữ liệu thật và danh tính owner DB. Chỉ xóa các tài nguyên fixture có thể xác định cùng dữ liệu phụ thuộc. Giữ bản ghi có giao dịch chưa xác định nguồn, tham chiếu ngoài nhóm test, payout allocation và mapping kiến thức chuẩn. Giữ tài khoản và media; không reset/truncate. Các ID bị giữ cùng số lượng xóa được ghi trong receipt local `tmp/demo-catalog/cleanup-receipt.json`; không đưa dữ liệu máy hiện tại vào JSON portable.
