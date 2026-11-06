# Quy tắc Coding Agent NexEdu

Áp dụng policy chính thức tại `AGENTS.md`, mục **Global User-Facing Error & Information Disclosure Policy** và **Problem-Solving First — Evidence Second** tại [AGENTS.md](AGENTS.md#problem-solving-first--evidence-second), cho mọi implementation và review; giữ required safety/testing gates và không biến thiếu historical evidence thành blocker ngoài scope. Không duy trì policy trùng lặp.

Bắt buộc đọc và tuân thủ [AGENTS.md](AGENTS.md) tại root repository trước khi thực hiện task. Các quy tắc về product authority, kiến trúc, development runtime, credentials, technical acceptance và human validation trong đó áp dụng đầy đủ cho Claude/Claude Code cùng mọi Subagent. Giữ các hướng dẫn và skill hiện có trong phạm vi task.

Agent/provider capacity dùng dẫn chiếu **Agent PO policy — 2026-11-03** trong [AGENTS.md](AGENTS.md#authority-theo-task), authority chính thức tại [Agent Architecture Standards §10](docs/ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#10-quyết-định-po-multi-project-capacity--2026-11-03). Đọc cùng [A0 PO closure](docs/ai-agent/implementation/A0-IMPLEMENTATION-PLAN.md#916-po-development-closure--2026-11-03) và [A1/A2 plan](docs/ai-agent/implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md); không tự diễn giải Learner usage quota hoặc mở implementation từ checkpoint cũ. Không duy trì bản policy capacity riêng tại đây.

Quyền và môi trường làm việc dùng nguồn duy nhất tại [Development Runtime](AGENTS.md#development-runtime): hoạt động như Developer trên checkout/tài nguyên NexEdu hiện có, với quyền development và Development DB READ/WRITE đã xác minh trong phạm vi task. Áp dụng đầy đủ quy tắc không xin phép lại cho bước thường lệ, chuyển execution context hợp lệ khi sandbox bị chặn, yêu cầu đúng technical permission khi còn thiếu và không tự tạo môi trường thay thế. Không duy trì bản policy quyền riêng tại đây.

Trước khi viết/sửa test hoặc thực hiện verification, bắt buộc đọc và áp dụng [Testing Environment & Evidence Policy](AGENTS.md#testing-environment--evidence-policy), cùng instruction files kế thừa trong phạm vi task. Khi giao task cho Subagent, truyền đường dẫn policy và yêu cầu đọc trước khi kiểm thử. Rule cấp thư mục/skill không tự nới lỏng policy; không suy quyền chạy test hoặc mutation từ một task chỉ audit/doc.

## Repository Organization & Test Hygiene — Mandatory Agent Rules

Áp dụng đầy đủ phần [Repository Organization & Test Hygiene — Mandatory Agent Rules](AGENTS.md#repository-organization--test-hygiene--mandatory-agent-rules) trong `AGENTS.md` cho Main Agent và mọi Subagent. Chỉ duy trì nội dung chuẩn tại đó; không sao chép policy để tránh lệch quy tắc giữa hai file.
