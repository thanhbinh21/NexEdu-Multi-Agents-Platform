# Quy tắc Agent NexEdu

## Dự án

NexEdu là nền tảng LMS microservices. Trước khi sửa, đọc source liên quan; source code là nguồn chuẩn. Giữ thay đổi đúng phạm vi và bảo toàn API contract trừ khi task yêu cầu đổi.

## Quy trình

Luồng mặc định: Audit -> Plan -> Sprint/Implement -> Test -> Review. Bỏ qua bước không tạo giá trị cho task. Plan ngắn, giữ trong phiên; chỉ viết spec chi tiết khi work item cần contract rõ. Không mặc định tạo recap, evidence, architecture hoặc disposable-environment document. Chỉ dùng skill/tool phù hợp; không bắt buộc chuỗi skill.

## Development Runtime

Ưu tiên normal development path: service hiện có, Docker/Compose, Kong và Neon serverless development database. Agent được phép start/stop/restart service; seed, sửa, reset hoặc xóa development data; apply, sửa, squash, xóa hoặc tạo lại migration khi task cần.

Không tạo database, service, stack hoặc test harness riêng nếu development environment hiện tại đủ kiểm chứng. Hỏi trước khi tác động production/shared data, đổi machine-wide setting hoặc phá hủy dữ liệu ngoài development scope hiện tại.

ENV / Credential rule: Khi integration bị chặn bởi ENV, API key, OAuth credential, webhook secret hoặc provider config, Agent phải tự kiểm tra config hiện có trước. Nếu vẫn cần giá trị bên ngoài thì hỏi người dùng trực tiếp; không tự bỏ qua integration chỉ vì lý do bảo mật. Development/test credential được phép cập nhật và sử dụng để test. Không commit, log hoặc ghi secret vào tài liệu. Chỉ đánh dấu BLOCKED sau khi đã hỏi mà chưa có credential/config phù hợp.
## Test và Browser

Giữ ít test nhưng bảo vệ behavior, invariant và API contract quan trọng. Bỏ test obsolete, duplicate, trivial hoặc không thuộc normal test path. Ưu tiên chạy qua service, database, API và UI thật khi development runtime hỗ trợ.

Dùng Playwright MCP có sẵn trong phiên để kiểm tra UI/runtime trực tiếp. Giữ @playwright/test cho regression journey lâu dài. Không tạo ad-hoc browser runner hoặc temporary infrastructure khi MCP và development runtime đã đủ. Dọn test data và artifact do task tạo.

Chạy check liên quan hẹp nhất trước; chỉ mở rộng khi risk hoặc lỗi cần thêm bằng chứng. Thiếu human participant không chặn technical development; ghi HUMAN VALIDATION PENDING chỉ khi tiêu chí thật sự cần con người.

## Kiến trúc

- Client gọi backend qua Kong. Kong xác minh JWT và inject x-user-id, x-user-role.
- Protected route tin identity header do Gateway inject. Route dưới /internal/* yêu cầu x-internal-secret.
- Validate input không tin cậy; kiểm tra actor/resource ownership ở service và signature/idempotency cho payment webhook.
- Service không đọc database của service khác. Mỗi service sở hữu Prisma schema và migration.
- Kafka consumer phải idempotent. Payment-critical event dùng transactional outbox, retry và DLQ khi phù hợp.
- API response giữ ApiResponse<T>: success, code, message, data và trace_id.

## Secrets và Git

Không in, tự tạo hoặc thay thế real secret. Không commit tự động. Tạo branch/worktree khi cần isolation hoặc khi người dùng yêu cầu.
