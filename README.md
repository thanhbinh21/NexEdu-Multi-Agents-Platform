# NexEdu

**Nền tảng học công nghệ theo lộ trình, tích hợp trợ lý AI**

[Truy cập NexEdu](https://nexedu.click) · [Hướng dẫn chạy cục bộ](docs/development/LOCAL-DEVELOPMENT.md)

NexEdu giúp người học chọn lộ trình theo nghề nghiệp hoặc kỹ năng, điều chỉnh nội dung theo mục tiêu và theo dõi tiến độ từ bài học đầu tiên đến khi nhận chứng chỉ. Chẳng hạn, người muốn trở thành lập trình viên backend có thể học theo lộ trình nghề nghiệp hoặc tập trung vào một kỹ năng như SQL.

## Chức năng chính

- **Người học** khám phá lộ trình, học qua video và tài liệu, làm bài kiểm tra, nộp bài thực hành và đặt câu hỏi cho giảng viên.
- **Trợ lý AI** giải thích kiến thức theo ngữ cảnh bài học, tổng hợp tài liệu có trích dẫn và đề xuất thay đổi lộ trình để người học xác nhận.
- **Nhà sáng tạo** xây dựng khóa học và lộ trình, phản hồi bài nộp, giải đáp thắc mắc và theo dõi doanh thu.
- **Quản trị viên** kiểm duyệt nội dung, quản lý tài khoản, theo dõi giao dịch và giám sát hoạt động hệ thống.

## Kiến trúc hệ thống

Ứng dụng Next.js kết nối qua Kong Gateway đến sáu microservice phụ trách danh tính, nội dung, học tập, thanh toán, tiện ích nền tảng và AI. Chọn sơ đồ để xem bản đầy đủ.

[![Sơ đồ kiến trúc NexEdu V1 với ứng dụng web, Kong, sáu dịch vụ và tầng dữ liệu](docs/architecture/detailed-system-architecture-v1.png)](docs/architecture/detailed-system-architecture-v1.png)

*Sơ đồ V1. Nhãn “refunds” phản ánh thiết kế trước đây. Hệ thống hiện chỉ lưu lịch sử hoàn tiền để đối soát.*

## Kỹ thuật nổi bật

- **Quản lý phiên bản lộ trình.** Tiến độ và chứng chỉ gắn với phiên bản người học đã đăng ký, kể cả khi tác giả cập nhật nội dung.
- **Xử lý sự kiện.** Mỗi dịch vụ quản lý dữ liệu riêng. Transactional Outbox và Kafka giúp chuyển sự kiện thanh toán sang luồng cấp quyền học. Bên nhận kiểm tra sự kiện trùng trước khi xử lý.
- **Phối hợp tác nhân AI.** Trợ lý sử dụng ngữ cảnh học tập và chuyển yêu cầu nghiên cứu cho tác nhân chuyên trách. Những thao tác thay đổi dữ liệu học tập cần người học xác nhận.

## Công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Web | Next.js, React, TypeScript, Tailwind CSS |
| Backend và dữ liệu | NestJS, Node.js, PostgreSQL, Prisma, Redis |
| Tích hợp và AI | Kong, Kafka, DeepSeek, Groq |
| Triển khai và giám sát | Docker, GitHub Actions, OpenTelemetry, Prometheus, Grafana, Jaeger |
| Kiểm thử | Vitest, Playwright |

## Nhóm thực hiện

Khóa luận tốt nghiệp tại Trường Đại học Công nghiệp Thành phố Hồ Chí Minh (IUH).

- **Sinh viên** — Nguyễn Thanh Bình và Nguyễn Minh Du
- **Giảng viên hướng dẫn** — TS. Nguyễn Trọng Tiến
