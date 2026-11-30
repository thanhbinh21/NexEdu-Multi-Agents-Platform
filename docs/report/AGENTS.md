# Quy tắc soạn báo cáo và quản lý sơ đồ

Kế thừa root `AGENTS.md` và toàn bộ `AGENT-POLICY.md`. Phạm vi của file này là báo cáo NexEdu, tài liệu Google Docs được người dùng giao và hình phục vụ chúng; không thay product authority hoặc cấp thêm quyền runtime/provider.

## Nơi lưu và nguồn chính

- Đọc `README.md`, `documents/INDEX.md` và `figures/INDEX.md` trước khi tạo tài liệu/hình. Tra cả mẫu đã có theo chủ đề để tránh trùng.
- Kho tài sản báo cáo duy nhất là `docs/report/`. Không dùng `tmp-skill-diagram/`, thư mục tạm, thư mục Downloads hoặc thư mục feature rải rác làm nơi lưu cuối cùng.
- Mỗi hình dùng `figures/<TYPE>-<NNN>-<slug>/` với mã ổn định, cấp số tiếp theo theo loại trong danh mục. Giữ nguyên mã khi sửa và không tái dùng mã đã ngừng sử dụng.
- Ghi nguồn chính trong danh mục. Với mẫu Mermaid hiện hữu, `authentication-flows.md` là nguồn chính; `.mmd` được trích để render. Với PlantUML/D2/BPMN/DBML/draw.io, chỉ rõ file chính và các file được sinh từ nó. Không chỉnh độc lập các bản dẫn xuất.
- Lưu PNG để chèn Docs, SVG để tái sử dụng và toàn bộ nguồn cần render. Dùng chung style tại `styles/`; không thêm preset mới cho từng hình nếu không có yêu cầu.
- Khi cập nhật hình, sửa tại chỗ, render lại, kiểm tra ảnh rồi cập nhật đúng các vị trí đã chèn trong Docs. Không tạo thư mục phiên bản song song cho cùng một hình. Dùng lịch sử Git/Docs theo quyền người dùng; không tự commit/push.
- Ưu tiên nguồn và hình có sẵn. Không di chuyển hoặc chỉnh sơ đồ kiến trúc lịch sử ngoài kho này nếu không có yêu cầu; ghi tham chiếu khi chúng là nguồn cho báo cáo.

## Chọn skill theo loại sơ đồ

Toàn bộ 11 skill của gói đã cài tại `C:/Users/iambi/.codex/skills/`. Đọc SKILL.md được chọn và các tham chiếu cần thiết trước khi áp dụng. Không cần gọi cả 11 skill cho một hình.

| Nhu cầu | Skill |
| --- | --- |
| Actor, use case, include/extend/generalization | `usecase-diagram` |
| Activity đơn giản nhúng Mermaid | `activity` |
| Activity với swimlane thật bằng PlantUML | `activity-swimlane` |
| Activity với bố cục D2 | `d2-activity` |
| Sequence của một luồng | `sequence` |
| Quy trình BPMN 2.0 | `bpmn` |
| Trạng thái và chuyển trạng thái | `state` |
| ERD Mermaid | `erd` |
| ERD D2 | `d2-erd` |
| DBML/schema database | `dbdiagram` |
| Kiến trúc D2 | `d2-architect` |

Giữ các skill hiện có: `thesis-diagram-orchestrator` điều phối sơ đồ bám nguồn; `archify` hỗ trợ trace; `drawio-skill` cho mô hình chỉnh sửa draw.io; `diagram-design` cho trình bày khi phù hợp. Bộ mới bổ sung ký hiệu và kỹ thuật, không thay Ponytail, Superpowers hoặc domain/security skills.

Task báo cáo này đã được người dùng chọn nơi lưu tập trung. Nếu đường dẫn output mặc định của một skill là `docs/{feature}/...`, áp dụng cùng quy tắc nội dung/kiểm chứng nhưng lưu output vào thư mục hình tương ứng của kho báo cáo. Giữ review và kiểm tra cú pháp/coverage của skill; dùng quyền đã cấp trong task, chỉ hỏi khi thực sự thiếu thông tin hoặc quyền.

Skill đã được cài không đồng nghĩa mọi renderer đã được kiểm chứng. Xem `tooling/SETUP.md` trước khi dùng engine chưa thử. Không khẳng định đạt toàn bộ UML hoặc quy định trường/khoa khi chưa kiểm tra tiêu chí cụ thể. Không dùng renderer public để gửi nội dung hệ thống ra ngoài nếu chưa có quyền xuất dữ liệu tương ứng.

## Nội dung và Google Docs

- Code/config hiện tại chứng minh hành vi đang có; Master Product Plan/ADR chứng minh hướng đích và quyết định. Phân biệt hiện trạng, thiết kế tương lai và phần chưa kiểm chứng.
- Trước khi ghi Google Docs, xác định đúng tài liệu/session được kết nối và công cụ hỗ trợ. Dùng connector phù hợp nếu có; không suy ra quyền chèn ảnh hoặc đồng bộ tự động chỉ từ việc có file local.
- Với mỗi hình được chèn, ghi mã hình, caption/số hình hiển thị, Google Doc, chương/mục, vị trí/object ID nếu công cụ cung cấp và ngày đồng bộ trong `figures/INDEX.md`. Một hình dùng nhiều nơi thì ghi đủ các vị trí.
- Sau khi ghi, đọc lại nội dung hoặc kiểm tra trực quan theo khả năng công cụ. Nếu chưa chèn hoặc chưa xác minh được, ghi đúng trạng thái đó. Khi nguồn local thay đổi mà Docs chưa được cập nhật, đổi trạng thái thành `NEEDS_SYNC`.
- `documents/INDEX.md` quản lý tài liệu đích; bản nháp/snapshot local nếu cần nằm trong `documents/<document-slug>/`, kèm thời điểm và trạng thái đồng bộ. Không ghi đè âm thầm nội dung người dùng đã sửa trực tiếp trên Docs; đọc bản hiện hành trước khi cập nhật.
- Không lưu token, cookie, credentials, auth export hoặc dữ liệu cá nhân nhạy cảm trong báo cáo, danh mục hay metadata hình.
