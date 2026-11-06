> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

> **HISTORICAL RECORD — archived 2026-10-23.** Giữ quyết định, kết quả và giới hạn tại từng checkpoint; không thực thi checklist hoặc lấy status trong body làm trạng thái hiện tại. Đọc [điểm vào hiện hành](../../../README.md) và [plan cuối](../IMPLEMENTATION-PLAN-AGENT-1.md).

# Sơ đồ Personal Learning Operator

**PROPOSED ARCHITECTURE — REVIEW / PO APPROVAL PENDING · 2026-10-20.** [Entry](../../../README.md), [kiến trúc và source audit](../TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md). Các sơ đồ thể hiện target design cùng phần có thể reuse, không là runtime topology đã triển khai.

**Sau F01–F06:** overview đặt provider adapter/research boundary và logical future Researcher bên trong Learning; remote model API/web sources ở ngoài và được đặt tên riêng. Request/tools/recovery dùng slice native SKILLS, frozen recipe + owner effective projection, transaction proof/readback và narrow archive recovery. Delegation là G3 tương lai. [Final Review for PO](../../reviews/ARCHITECTURE-FINAL-REVIEW-FOR-PO.md) ghi design closure và các runtime gates.

## Đọc và chỉnh sửa

**Nguồn chỉnh sửa duy nhất:** [personal-learning-operator.drawio](personal-learning-operator.drawio), năm trang có stable semantic IDs. Các SVG dưới đây được derive từ đúng page/cells/ports/waypoints/labels của source này; không phải năm model khác. Khi đổi topology hoặc logic, sửa `.drawio` rồi export lại view tương ứng; không chỉ sửa SVG.

| Trang | Bản xem/gửi reviewer | Câu hỏi được giải thích |
|---|---|---|
| 01 Overview | [01-overview.svg](01-overview.svg) | Learning internal adapter/tools khác remote model/sources; Operator/owner và future Agent 2 |
| 02 Request | [02-request.svg](02-request.svg) | Một user request đi qua hiểu mục tiêu, dynamic tools, review, apply và readback thế nào |
| 03 Tools | [03-tools.svg](03-tools.svg) | Model chọn tool nhưng code giữ quyền; read/prepare khác commit ra sao |
| 04 Recovery | [04-recovery.svg](04-recovery.svg) | Recipe/effective hash, grant/cancel fence, receipt/readback; learner-requested archive đúng plan, không generic inverse |
| 05 Delegation | [05-delegation.svg](05-delegation.svg) | Workflow chuẩn bị hiện tại được thay bằng Agent 2 thế nào mà giữ một owner intent/write path |

![Kiến trúc tổng thể đề xuất](01-overview.svg)

## Legend và cách hiểu

- **REUSE / xanh dương:** nghiệp vụ hoặc owner boundary có trong source; adapter/integration vẫn có thể cần xây. Không có nghĩa fresh runtime/AI qualification PASS.
- **BUILD / xanh lục:** thành phần/giao diện cần xây nếu scope được duyệt. Trong sơ đồ tổng thể, Research tools thuộc nhóm ưu tiên thứ ba.
- **CONTROL / vàng:** deterministic guard, review, commit hoặc recovery gate cần bảo toàn; không là Agent/LLM reviewer riêng.
- **FUTURE / tím, nét đứt:** Agent 2 có điều kiện, chưa triển khai; không critical path G1/G2. Link workflow → future backend ở trang05 biểu diễn **thay implementation**, không bắt buộc chạy nối tiếp hai Agent.
- **EXTERNAL / xám:** remote model endpoint hoặc nguồn ngoài; provider adapter, policy và tool execution vẫn do Learning giữ. G3 research boundary không thuộc slice đầu; box future logical Researcher không authorize service mới.
- Các đường nối chỉ request/control/data relationship chính trong view; response đối ứng có thể được gộp trong label. Không vẽ mọi endpoint/table hoặc giả có distributed transaction.
- Hai đường giao nhau không có chấm nối không là junction. Overview giữ cả logical G3 tương lai; allowlist của slice đầu theo Architecture §17, không theo mọi box có trong target diagram.

## Source và giới hạn render

Existing boundary dựa trên Web BFF/API client, Kong, Learning AppModule/RoadmapProgressModule, PersonalRoadmapService/command/schema, Course client và ActiveAccountGuard tại baseline `82063e0`; xem [architecture §3](../TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#3-source-audit-và-integration-seams) cho links/audit. New nodes/edges là khuyến nghị ở architecture §2/§4–§10, không claims source đã implement.

Native draw.io executable không tìm thấy trên PATH hoặc các vị trí cài đặt Windows đã kiểm. Không cài công cụ/dependency. SVG được xuất trực tiếp từ geometry/ports/labels của canonical XML bằng authoring tool tạm; dùng native SVG text/shapes để có thể xem độc lập. Structural validator của skill kiểm `.drawio`: 0 lỗi, 0 cảnh báo. Focused geometry checks không thấy edge xuyên node hoặc label chồng node. Cả năm standalone SVG được xem bằng Playwright MCP/browser; text bounds nằm trong canvas và node chứa nó. Chưa kiểm round-trip/export trong draw.io Desktop; file không cần remote viewer hoặc upload để xem SVG.

User có thể gửi architecture, diagram index, canonical `.drawio` và SVG cho reviewer; không cần gửi runtime credentials, ENV, database hoặc `.archify` historical artifacts. Approval kiến trúc và implementation authorization vẫn là các bước riêng sau phản biện.
