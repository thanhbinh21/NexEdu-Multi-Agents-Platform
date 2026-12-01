# Kho báo cáo NexEdu

Đây là nơi lưu thống nhất nội dung chuẩn bị cho báo cáo và các hình dùng trong Google Docs. Tạo ngày 30/11/2026. Báo cáo chưa được soạn và chưa có Google Doc được liên kết.

## Bắt đầu từ đây

- [Quy tắc cho Codex](AGENTS.md): chọn skill, quản lý nguồn, cập nhật hình và Google Docs.
- [Danh mục tài liệu](documents/INDEX.md): Google Doc nào, chương/mục nào, bản nội dung nào đang dùng.
- [Danh mục hình](figures/INDEX.md): tra mã hình và nguồn trước khi tạo hoặc sửa.
- [Mẫu sequence đăng nhập](figures/SEQ-001-authentication/authentication-sequence.png): mẫu style đã được người dùng chấp nhận; chưa gán vị trí trong báo cáo.
- [Style Mermaid báo cáo](styles/mermaid-report.json): nền trắng, Times New Roman, nét đen, participant vuông và lifeline nét đứt.
- [Cài đặt công cụ và kiểm chứng](tooling/SETUP.md): vị trí bộ skill, giới hạn và lệnh render.

## Cấu trúc

```text
docs/report/
  AGENTS.md
  README.md
  documents/
    INDEX.md                       # Liên kết Google Docs và các chương
  figures/
    INDEX.md                       # Danh mục hình và nơi đã chèn
    SEQ-001-authentication/
      authentication-flows.md      # Nguồn chính và đối chiếu code
      authentication-sequence.mmd  # Trích từ nguồn chính để render
      authentication-sequence.svg  # Vector để lưu/tái sử dụng
      authentication-sequence.png  # Ảnh để chèn Google Docs
  styles/
    mermaid-report.json
  tooling/
    SETUP.md
```

Mỗi hình có một thư mục riêng, mã ổn định và một nguồn chính. Khi sửa, cập nhật nguồn, render lại và thay hình tại vị trí đã ghi trong danh mục. Không tạo bản `final-v2`, `final-final` hoặc thư mục hình mới cho từng lượt chat. Git lưu lịch sử khi người dùng chủ động commit; task này không tự commit.

Nội dung báo cáo được soạn trên Google Docs theo yêu cầu của người dùng. Khi lưu bản nháp/bản xuất local, dùng `documents/<document-slug>/`; ghi rõ đó là bản nháp hoặc snapshot, Google Doc tương ứng và thời điểm đồng bộ để không có hai bản cùng mang danh nghĩa bản mới nhất. Chỉ tạo các thư mục chương khi thực sự có nội dung.

## Mã hình

| Tiền tố | Loại |
| --- | --- |
| UC | Use case |
| ACT | Activity, gồm swimlane |
| SEQ | Sequence |
| BPMN | BPMN |
| ERD | Mô hình dữ liệu/ERD |
| ST | State |
| ARCH | Kiến trúc |

Ví dụ: `SEQ-001-authentication`. Mã hình không phải số thứ tự in trong báo cáo: một hình có thể được đặt lại số hoặc dùng ở nhiều chương mà vẫn giữ nguyên mã nguồn.

## Quy trình thường dùng

1. Tra danh mục tài liệu và hình, đọc code/spec liên quan đến nội dung cần viết.
2. Soạn nội dung hoặc chỉnh nguồn hình đã có; dùng skill phù hợp với loại sơ đồ.
3. Render SVG và PNG; kiểm tra cú pháp, nội dung, tiếng Việt, ký hiệu và khả năng đọc ở kích thước trang báo cáo.
4. Chèn/thay PNG trong Google Docs theo khả năng công cụ được kết nối; giữ SVG và nguồn local để sửa về sau.
5. Cập nhật danh mục: Google Doc, chương/mục, caption, vị trí hình hoặc dấu nhận diện, ngày đồng bộ và trạng thái. Xác minh lại tài liệu sau khi ghi. Nếu chỉ làm local, ghi rõ chưa đồng bộ.

Không có tài liệu Google Docs hoặc liên kết giả được tạo trong bước chuẩn bị này.
