# Quy tắc Agent NexEdu

**MANDATORY — trước mọi task:** đọc toàn bộ [AGENT-POLICY.md](AGENT-POLICY.md) tại repository root, kể cả khi bắt đầu trong `services/*`, `apps/*`, `packages/*` hoặc làm Subagent. Đây là nguồn duy nhất cho standing Development permissions, runtime, credentials, data safety, testing/evidence và các policy chung; không suy quyền từ bản tóm tắt hay task lịch sử.

Tìm root bằng `git rev-parse --show-toplevel`; đọc instruction files kế thừa trên đường dẫn tới phạm vi làm việc. Scoped rules bổ sung domain constraints, không tự thu hồi quyền Development thường lệ hoặc nới safety gates của policy gốc. Khi giao Subagent, truyền absolute checkout root, đường dẫn `AGENTS.md`, `AGENT-POLICY.md`, scoped instructions và giới hạn task; yêu cầu đọc trước khi làm việc. Không giả định child đã nhận đủ context.

Product direction/status dùng [Master Product Plan](docs/roadmap/MASTER-PRODUCT-PLAN.md); Agent work đọc thêm checkpoint mới nhất của [Unified MVP Plan](docs/ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md) và [Agent Architecture Standards](docs/ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md). Plan không tự cấp quyền implementation/LIVE/Owner Apply. Giữ Superpowers, Ponytail và các skill phù hợp; sửa nhỏ nhất đủ hoàn thành task, không bỏ safety/testing/review gates.

UI/design: áp dụng skill `unslop` đã cài tại `C:/Users/iambi/.codex/skills/unslop/SKILL.md` khi thiết kế lại hoặc polish giao diện, cùng các skill UI hiện hữu. Giữ nhận diện xanh–trắng/trắng–xanh NexEdu, logo, tokens và component contracts; guideline upstream không tự thay design system của dự án.

Các mục dưới giữ anchor tương thích cho tài liệu/skill hiện có; nội dung chuẩn chỉ duy trì trong `AGENT-POLICY.md`.

## Báo cáo và sơ đồ

Khi soạn báo cáo, làm việc với Google Docs hoặc tạo/chỉnh sơ đồ phục vụ báo cáo NexEdu, đọc [docs/report/AGENTS.md](docs/report/AGENTS.md) và [kho báo cáo](docs/report/README.md). Lưu nguồn và ảnh tại `docs/report/`, tra danh mục trước khi tạo mới; chọn skill theo loại sơ đồ, gồm toàn bộ bộ 11 diagram skills đã cài ở phạm vi người dùng.

Trước mỗi task báo cáo, kể cả phiên Codex mới, đọc [yêu cầu xuyên suốt](docs/report/REQUIREMENTS.md) và [quy tắc tham khảo bài mẫu](docs/report/references/README.md). Ghi lại yêu cầu/câu trả lời dùng lâu dài và thông tin còn thiếu vào sổ yêu cầu; không dựa vào trí nhớ của phiên chat. Được dùng lại bố cục, định dạng và phần chung cùng đơn vị (khung bìa, tên trường/khoa, logo) từ bài mẫu; không dùng nội dung riêng của đề tài mẫu cho NexEdu.

## Global User-Facing Error & Information Disclosure Policy

Bắt buộc áp dụng [policy disclosure](AGENT-POLICY.md#global-user-facing-error--information-disclosure-policy).

## Problem-Solving First — Evidence Second

Áp dụng [problem-solving policy](AGENT-POLICY.md#problem-solving-first--evidence-second).

Áp dụng [quy tắc bảo toàn chức năng đã hoạt động](AGENT-POLICY.md#bảo-toàn-chức-năng-đã-hoạt-động) khi đổi scope, availability hoặc nghiệm thu milestone.

Agent 1 mặc định phục vụ Development theo [Always-On Development Functionality Policy](AGENT-POLICY.md#always-on-development-functionality-policy). Evaluation Grant kết thúc không thu hồi quyền vận hành. Khi có lỗi, giữ các năng lực độc lập còn an toàn và khôi phục lane bị ảnh hưởng khi đủ điều kiện.

## Repository Organization & Test Hygiene — Mandatory Agent Rules

Áp dụng [repository/test hygiene](AGENT-POLICY.md#repository-organization--test-hygiene--mandatory-agent-rules).

## Global Working Rule — Technical acceptance và human/product validation

Áp dụng [technical/human evidence boundary](AGENT-POLICY.md#global-working-rule--technical-acceptance-và-humanproduct-validation).

## Authority theo task

Đọc [authority map và skill routing](AGENT-POLICY.md#authority-theo-task).

## Development Runtime

Đọc [standing permissions](AGENT-POLICY.md#standing-development-permissions) và [Development Runtime](AGENT-POLICY.md#development-runtime).

## Testing Environment & Evidence Policy

Trước test/verification, đọc [testing/evidence policy](AGENT-POLICY.md#testing-environment--evidence-policy).
Khi kiểm thử Agent, áp dụng [Development Live-First Testing Policy](AGENT-POLICY.md#development-live-first-testing-policy).
Khi nghiệm thu Agent, áp dụng [Real-Execution Parity & Usability Policy](AGENT-POLICY.md#real-execution-parity--usability-policy).

## Kiến trúc

Giữ đầy đủ [architectural/security invariants](AGENT-POLICY.md#kiến-trúc).

## Secrets và Git

Áp dụng [secret/Git boundaries](AGENT-POLICY.md#secrets-và-git).
