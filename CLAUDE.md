# Quy tắc Coding Agent NexEdu

@AGENTS.md
@AGENT-POLICY.md

**MANDATORY:** trước mọi task, đọc toàn bộ [AGENTS.md](AGENTS.md) và [AGENT-POLICY.md](AGENT-POLICY.md) tại repository root; áp dụng cả khi bắt đầu trong service directory hoặc làm Subagent. Dùng `git rev-parse --show-toplevel` để xác định root và đọc scoped instructions trên đường dẫn tới phạm vi task.

Quyền Development thường lệ, giới hạn dữ liệu, provider LIVE/Owner Apply, kiến trúc, disclosure và testing/evidence chỉ duy trì tại `AGENT-POLICY.md`. Khi giao Subagent, truyền absolute checkout root, đường dẫn hai file trên, scoped instructions và giới hạn task; yêu cầu đọc trước khi làm việc. Không giả định context được kế thừa đầy đủ.

Giữ các skill, permission controls và lifecycle hooks hiện có; Markdown không tự thay sandbox/approval/network permissions. Không duy trì bản sao policy tại đây.
