# CV/JD Intelligence & Personalized My Roadmap

Tài liệu dành cho Product Owner · 2026-10-16.

## Giá trị và phạm vi

Learner đưa kinh nghiệm, yêu cầu tuyển dụng hoặc mục tiêu vào NexEdu, kiểm tra kỹ năng được trích xuất, chọn một roadmap nền rồi tùy chỉnh và học bằng My Roadmap hiện có. CV là thông tin tự khai; tính năng không đánh giá năng lực, không xác nhận mastery và không kết luận rằng learner thiếu kiến thức.

Đây là feature được triển khai theo yêu cầu trực tiếp của Product Owner. Không mở R8/R9, thay đổi lịch sử R1–R7 hoặc tự nâng trạng thái nội dung trong catalog.

## Hành trình qua giao diện

1. Đăng nhập Learner, mở **Lộ trình của tôi → Tạo từ CV/JD** (`/my-roadmaps/intelligence`).
2. Ở bước **Thông tin**, cung cấp ít nhất một nguồn:
   - **CV:** thả/chọn PDF từ máy. Có tên file, trạng thái đọc, thay file và hủy đọc. **Dán văn bản** là lựa chọn phụ; không có URL CV.
   - **JD:** dán nội dung, chọn PDF hoặc dùng URL HTTPS công khai.
   - **Mục tiêu học hoặc ôn:** nhập tự do; không cần CV hay JD.
3. Chọn **Phân tích thủ công** để dùng bộ trích xuất theo từ khóa của NexEdu. Nếu dùng AI, mở **Rà soát nội dung gửi AI**, sửa bản xem trước, đọc thông tin nhà cung cấp rồi đồng ý cho đúng lần gửi đó.
4. Ở bước **Kỹ năng**, kiểm tra, sửa, bỏ hoặc thêm kỹ năng; chọn **Học** hoặc **Ôn** và mức ưu tiên. Có thao tác áp dụng cùng ý định cho tất cả kỹ năng phù hợp. Không tự xác nhận ý định chỉ vì kỹ năng xuất hiện trong CV.
5. Chọn **Ghép roadmap**. Bước **Roadmap gợi ý** hiển thị tối đa ba nền, tách rõ khớp chính xác, phù hợp một phần và kỹ năng ngoài nền/chưa có nội dung phù hợp. Xem nội dung liên quan trước khi chọn nền.
6. Chọn **Dùng làm roadmap nền** để clone qua NexEdu Core. Composer hiện có mở ở chế độ chỉnh sửa; các đề xuất được đưa vào bản nháp, cần **Lưu thay đổi** để lưu cấu trúc.
7. Kéo thả hoặc dùng bàn phím để sắp xếp; thêm, thay, bỏ mục; dùng **Hoàn tác** trước khi lưu. Chọn **Mở chế độ học** để đọc kiến thức, xem tài nguyên và ôn câu hỏi thực có.

## Phân tích và matching hoạt động thế nào

NexEdu đối chiếu với các Item và nhánh công khai trong Knowledge Catalog, không dùng title rộng của roadmap làm bằng chứng rằng mọi kỹ năng đều được hỗ trợ.

| Kết quả | Ý nghĩa với learner |
|---|---|
| EXACT | Có bằng chứng tên/bí danh hoặc phạm vi/đầu ra tương đương; vẫn giới hạn trong phạm vi nội dung Item. |
| PARTIAL | Có nội dung liên quan, chưa bảo đảm đủ yêu cầu hoặc level mong muốn. |
| AMBIGUOUS | Yêu cầu còn mơ hồ, cần learner xác nhận. |
| UNSUPPORTED | Chưa có nội dung phù hợp cho nhu cầu đã xác nhận; có thể yêu cầu bổ sung. |
| NEGATED | Kỹ năng được nêu dưới dạng loại trừ; không dùng làm nhu cầu học. |

Bộ trích xuất hỗ trợ từ khóa công nghệ, một số từ tương đương Việt/Anh, phủ định, lựa chọn thay thế và một số dấu hiệu nâng cao. Đây không phải hệ thống hiểu ngôn ngữ hoàn hảo. Learner luôn có thể sửa và thêm thủ công.

Gợi ý có thể chỉ phù hợp một phần. Số mục và điểm xếp hạng không phải tỷ lệ hoàn thành, chứng chỉ, năng lực hoặc bảo đảm nội dung đáp ứng toàn bộ JD. Catalog PREVIEW vẫn giữ nhãn PREVIEW; tính năng này không xuất bản thêm nội dung.

**Trạng thái chất lượng: chưa đủ điều kiện công bố matching đáng tin cậy.** Trên bộ kiểm tra độc lập 80 ca, recall trích xuất tăng từ 87,25% lên 98,04% và tìm được nền hữu ích trong 32/32 ca có nền phù hợp. Tuy nhiên precision mapping nghiêm ngặt chỉ 11,81%, phạm vi nâng cao/ngữ nghĩa còn yếu. Cần learner rà soát từng mapping; chưa dùng kết quả tự động để kết luận đáp ứng JD hoặc năng lực.

## My Roadmap và học tập

- Roadmap gốc và canonical Item vẫn do NexEdu quản lý. Learner sửa cấu trúc cá nhân, không sửa kiến thức, câu hỏi hay tài nguyên chuẩn.
- Có thể thêm Item công khai từ roadmap khác; Item đó tiếp tục dùng cùng canonical ID và lịch sử học tập.
- Prerequisite chỉ cảnh báo/gợi ý. Việc chỉnh sửa không buộc learner học theo một thứ tự cứng.
- Node chưa hỗ trợ chỉ là thông tin. Không có bài học, quiz, nút hoàn thành hoặc tiến độ giả. Có thể gửi yêu cầu bổ sung và theo dõi trạng thái; NexEdu không hứa thời hạn cung cấp.
- Admin xử lý yêu cầu tại `/admin/skill-support-requests`. Đóng yêu cầu không tự tạo kiến thức hoặc publish catalog.
- Kéo thả, bỏ/thay node không xóa lịch sử học canonical Item. **Hoàn tác** là lịch sử bản nháp trước Save, không phải khả năng quay lại mọi bản đã lưu.

## Dữ liệu cá nhân và AI

PDF được đọc trong trình duyệt; file gốc không được tải lên. Văn bản đã chọn vẫn được gửi tới Learning API khi phân tích. NexEdu không lưu raw CV/JD trong My Roadmap, browser storage hoặc database của feature; các nhãn kỹ năng learner chọn giữ có thể xuất hiện trong cấu trúc cá nhân đã lưu.

AI là tùy chọn, còn trong giai đoạn thử nghiệm chất lượng. Lượt kiểm tra 80 ca synthetic với Groq chưa cho kết quả tốt hơn deterministic; nên bắt đầu bằng **Phân tích thủ công** và luôn rà soát kỹ năng/mapping. Bản xem trước che một số email/số điện thoại phổ biến; learner cần tự kiểm tra tên, địa chỉ và thông tin còn lại. Consent gắn với nội dung, provider, model và điều khoản; sửa nội dung làm consent mất hiệu lực. Dữ liệu đã gửi không thể thu hồi; chính sách lưu dữ liệu của provider phụ thuộc tài khoản/cấu hình provider.

Phân tích chưa lưu chỉ tồn tại trong bộ nhớ phiên trang. Reload/đóng trang có thể làm mất dữ liệu đó; không có kho lịch sử CV. Provider lỗi, không có cấu hình hoặc hết quota vẫn còn đường phân tích từ khóa và thêm kỹ năng thủ công.

## Kịch bản Product Owner nên thử

| Kịch bản | Kết quả cần quan sát |
|---|---|
| Upload CV PDF có văn bản | Có tên file và văn bản để kiểm tra; kỹ năng CV chưa tự được xác nhận. |
| JD `Required Java and SQL. Redis is nice to have.` | Rà soát từng kỹ năng, chọn ý định, xem gợi ý và các mức khớp riêng biệt. |
| Goal-only `Muốn học SQL và ôn HTTP cơ bản.` | Không cần CV/JD; có thể thêm/sửa kỹ năng trước khi ghép. |
| Mục tiêu hoàn toàn ngoài catalog | Không có roadmap giả; còn chọn nền thủ công và yêu cầu bổ sung. |
| PDF lỗi/scan/quá giới hạn hoặc URL nội bộ | Báo lỗi có đường thay file/dán text; giữ nội dung trước đó. |
| AI preview có email tổng hợp | Kiểm tra che email, tick consent, sửa text; nút gửi phải bị khóa cho tới khi đồng ý lại. |
| Chọn nền → kéo thả → Undo → Save → Learning | Dùng composer/reader/question/progress cũ, lịch sử học giữ nguyên. |

## Giới hạn cần hiểu

PDF: tối đa 5 MiB, 20 trang, cần text có thể trích xuất; chưa có OCR hay mở PDF bằng mật khẩu. Tổng các nguồn tối đa 30.000 Unicode codepoint và 96 KiB. JD URL chỉ hỗ trợ trang HTTPS công khai có nội dung đọc được; không đăng nhập, chạy JavaScript hoặc vượt cơ chế chặn bot. Có thể dán text khi importer không đọc được.

Chất lượng AI/matching và nghiệm thu kỹ thuật hiện tại được ghi riêng trong [Technical Implementation Report](../testing/CV-JD-INTELLIGENCE-REFINEMENT-REPORT.md). Không suy từ test development rằng đã chứng minh hiệu quả học tập hoặc độ hữu ích với người thật. HUMAN VALIDATION PENDING.
