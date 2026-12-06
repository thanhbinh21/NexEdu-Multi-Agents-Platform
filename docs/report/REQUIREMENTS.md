# Sổ yêu cầu báo cáo NexEdu

## ERD theo service — DBML, 06/12/2026

PO chốt bỏ cụm ôn tập3 khỏi Learning và yêu cầu kiểm tra tiếp cụm thực hành5. Đã bỏ3 trong DBML, Learning26 (21+5), tổng82. Cụm5 hiện chưa bị bỏ: Web vẫn có hàng chờ rubric cho bài cũ, khác luồng creator_practice_submissions mới. Bằng chứng tại DBML-HANDOFF; chưa có yêu cầu bỏ cụm5.

Tiêu chí mới nhất theo PO: không duyệt bảng đơn hoặc cụm chỉ hai bảng; hình phải gồm nhiều bảng kết nối nhau. Áp dụng cho năm service rút gọn, giữ ngoại lệ Platform đã chốt. Mỗi thành phần liên thông theo FK thực phải có ít nhất ba bảng; lược toàn bộ cụm nhỏ hơn ba khỏi hình, không thêm FK giả để gom bảng. Đây là lựa chọn trình bày, không thay kết quả audit source hay schema/DB.

Phản hồi ảnh Catalog: lược bảng không có FK `instructor_profiles`, `roadmap_catalog_state` khỏi hình, còn 20 bảng/23 FK; không thêm quan hệ logic thành FK giả. Tổng bộ ERD mới 106 bảng; audit active và DB không thay đổi.

Phản hồi ảnh mới nhất: AI còn nhiều bảng lẻ. Bỏ khỏi ERD AI các bảng degree=0, giữ FK thực; còn 15 bảng/15 FK trong sáu nhóm liên thông, không nối giả các ID logic. Lược thêm ba bảng governance config/transcription requests/job outbox chỉ trong hình. Tổng ERD hiện 108 bảng; Platform và các service khác giữ nguyên.

Yêu cầu mới nhất: giữ nguyên Platform; rút gọn khoảng 30% số bảng hiển thị của năm service còn lại, ưu tiên bảng không có FK hoặc phụ trợ ít quan trọng với sơ đồ nghiệp vụ. Áp dụng cho tài sản DBML/báo cáo; không xóa bảng trong DB. Phân biệt `ACTIVE` trong audit source với `INCLUDED/OMITTED_FOR_PRESENTATION` trong sơ đồ: bảng còn dùng nhưng bị lược khỏi sơ đồ không được gọi là code/bảng chết. Giữ cấu trúc nghiệp vụ chính và đủ bảng cha cho FK của bảng giữ lại; ghi rõ số lượng trước/sau và lý do lược từng bảng.

Hiệu chỉnh mới nhất: chỉ giữ bảng còn active trong DBML. Không suy active từ việc có trong Prisma/migration. Kiểm tra truy cập Prisma/SQL và quan hệ lồng nhau, lần theo route/module/worker/consumer đang được đăng ký; phân biệt ACTIVE, INACTIVE (chỉ giữ lịch sử hoặc đã ngừng dùng) và UNCERTAIN. Bảng hỗ trợ còn phục vụ luồng hiện hành vẫn thuộc active. Ghi căn cứ loại/giữ, cập nhật số bảng sau kiểm chứng; không xóa dữ liệu/bảng, sửa schema hay chức năng sản phẩm. Con số 159 trước đó chỉ là tổng model trong schema, chưa phải số bảng active.

Kết quả audit source: 155 ACTIVE, 3 INACTIVE không có caller (`ai_access_grants`, `ai_access_mutations`, `qa_reply_suggestions`), 1 UNCERTAIN (`ai_study_session_commands`, cần cờ `NEXEDU_UNIFIED_AI_ENABLED=true`; chưa đọc giá trị trong tiến trình chạy). DBML chỉ chứa ACTIVE, không đưa UNCERTAIN vào tập chắc chắn và không gọi nó là bảng chết. Không suy traffic hoặc row count từ source. Giữ đủ cột vật lý của bảng active; tên Instructor/legacy không đủ để bỏ bảng/cột. Bằng chứng từng model và file hiện hành tại `figures/DBML-HANDOFF.md`.

Bổ sung cùng ngày: người dùng yêu cầu tiếp tục toàn bộ các service còn lại: Catalog, Learning, Payment, AI và Platform. Mỗi service một DBML đầy đủ để tự import, giữ cùng nguyên tắc nguồn và FK như Auth; chưa yêu cầu render hoặc chèn Google Docs.

Người dùng yêu cầu tạo mã ERD để tự import vào dbdiagram, bắt đầu với Auth service. Bàn giao DBML local theo schema Prisma và migrations hiện hành, dùng tên vật lý, phân biệt FK thực với ID tham chiếu logic. Yêu cầu mới cho phép tạo nguồn ERD local; không yêu cầu chèn hình hoặc chỉnh Google Docs. Nguồn Auth: `figures/ERD-001-auth/auth-service.dbml`.
