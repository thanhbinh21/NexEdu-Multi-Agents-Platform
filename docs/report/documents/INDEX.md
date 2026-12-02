# Danh mục tài liệu báo cáo

## Checkpoint hiện hành — hoàn thiện Chương 3, 02/12/2026

- DOC-001 là bản chính thức duy nhất. Đã thay phần sườn Chương 3 bằng nội dung 3.1–3.8: phân tích tác nhân, 14 Use Case chuyên sâu, quy trình, kiến trúc sáu dịch vụ, giao tiếp/outbox/batch/Redis, dữ liệu, AI, bảo mật và điều hướng.
- Có 23 bảng native (Bảng 3.1–3.23), 14 đặc tả đủ mục tiêu/tác nhân/tiền điều kiện/kích hoạt/luồng chính/ngoại lệ/hậu điều kiện/quy tắc. Header bảng được pin khi qua trang. Caption đặt dưới bảng.
- Có 32 ảnh thực được chèn và 33 caption (Hình 3.1–3.33). Hình 3.1 là vùng trống có chủ đích duy nhất, dành cho người dùng tự vẽ Use Case tổng quát. Bộ hình gồm 4 Use Case phân hệ, 11 Activity, 3 Sequence (dùng lại SEQ-001), 3 Architecture, 1 góc nhìn logic liên miền, 9 ERD chọn lọc và 1 điều hướng. [Nguồn/hình/object ID](../figures/INDEX.md).
- Soạn/chèn/định dạng bằng Google Drive Plugin batch API có requiredRevisionId; API readback cuối revision `AHj4eMQ2i0xGfHJN1PfKN2d44HXCh9JPtkfPuzOsn9_nYQl24w9vyRHL0wwrM124d5m20v6bpPzrVsyuUyvOIAm8ymCMo2zCQN35KocL68A` xác nhận đủ bảng, hình, đặc tả, số thứ tự, không còn marker. So sánh cấu trúc đã chuẩn hóa index xác nhận toàn bộ phần trước Chương 3 và từ Chương 4 trở đi giữ nguyên, gồm TOC/danh mục và tài liệu tham khảo.
- Các nghiên cứu do GPT-6 Luna High thực hiện theo miền, main duyệt nguồn và chỉ main ghi Docs. Review đã loại các đường submit/review/checkout cũ không còn được phục vụ, xác định đúng Creator tự công bố/hậu kiểm, Course checkout, chính sách chứng nhận, Research Lite journaled runner và polling. [Nghiệp vụ](nexedu-main/chapter-03-business-evidence.md), [kiến trúc/dữ liệu](nexedu-main/chapter-03-data-evidence.md), [AI](nexedu-main/chapter-03-ai-evidence.md), [review](nexedu-main/chapter-03-review.md), [review luồng](nexedu-main/chapter-03-review-flows.md).
- Render offline bằng draw.io Desktop 32.6.10, giữ .drawio chỉnh sửa được và SVG/PNG. Đã xem hình, chỉnh nhãn/đường nối và kiểm tra lại chín ERD; không gửi sơ đồ lên renderer công khai. Validator cấu trúc kiểm tra 31 .drawio, không có file thất bại; SEQ-001 dùng lại bản Mermaid đã render/kiểm chứng trước.
- Chrome MCP nối lại đúng tab REPORT_NEXEDU sau khi người dùng yêu cầu “mở lại đi”. Đã kiểm tra trực tiếp các trang đặc tả, bảng/caption, phân cấp heading và hình ERD trên Docs. Kiểm tra ảnh local bao phủ bộ hình; UI là kiểm tra trang đại diện, không phải chứng nhận mọi pixel của mọi trang giống Word.
- Giữ Times New Roman 13 pt, giãn dòng 1,3; heading native đậm đen đúng cấp; hình giới hạn chiều rộng vùng chữ, giữ tỷ lệ, caption cùng hình. Các hình luồng được thu trong vùng cao tối đa 535 pt và giữ đoạn dẫn theo hình để hạn chế trang trống. Không refresh TOC/danh mục/số trang tổng thể; chưa triển khai Chương 4.
- Không sửa source, schema/migration, test, cấu hình, ADR hoặc Master Plan; không chạy runtime, DB hay provider và không suy ra kết quả kiểm thử ứng dụng từ task báo cáo. Không xuất/copy báo cáo. Chỉ thay tài liệu/hình/tooling trực tiếp phục vụ docs/report; tư liệu lịch sử giữ nguyên.
- Điểm cần xử lý khi người dùng mở phạm vi sửa Chương 1–2: các đoạn cũ về bán/đăng ký Creator Path và mô tả StateGraph của Research Advisor cần đối chiếu lại với source hiện hành. Chương 3 đã dùng đúng luồng mới đang phục vụ; lượt này bảo toàn Chương 1–2 theo lệnh rõ ràng của người dùng, không tự sửa chéo chương.

**Bước tiếp theo:** người dùng bổ sung Hình 3.1; triển khai Chương 4 chỉ khi có yêu cầu. Chờ nội dung toàn báo cáo ổn định mới thực hiện Final Formatting & Validation cho TOC/danh mục/số trang/citation.

Các checkpoint bên dưới là lịch sử, không thay phạm vi và kết quả hiện hành ở trên.

## Lượt biên tập Final-state System Documentation — 02/12/2026

- Áp dụng RPT-022 vào quy chuẩn AGENTS.md, README và sổ yêu cầu. Biên tập chọn lọc 23 đoạn/tiêu đề Chương 1–2 trực tiếp trên DOC-001 qua batch API có requiredRevisionId; không tạo bản báo cáo local.
- Chương 1: bỏ ghi chú tương thích vai trò lịch sử, diễn giải trạng thái Development và bình luận kiểm chứng lặp lại; mục 1.3.3 thành Phạm vi ứng dụng, mục 1.7 thành Phương pháp thực hiện. Giữ mô tả chức năng, quy tắc nghiệp vụ và bảng phân công.
- Chương 2: diễn giải trực tiếp mô hình sáu miền, điều phối Redis/Lua, LangGraph, tác vụ AI và phối hợp hai trợ lý; bỏ bình luận legacy, mô tả quota Gemini đã lỗi thời và lời nhắc về production/tiến độ. Giữ các phân biệt kỹ thuật có giá trị về quyền truy cập, giao dịch, idempotency và xác nhận thao tác.
- Các giới hạn về thử nghiệm thanh toán, phạm vi kiểm chứng AI, thiếu đánh giá hiệu quả học tập/nghề nghiệp và điều kiện vận hành thực tế được giữ tại hồ sơ nguồn/checkpoint nội bộ để tổng hợp có căn cứ khi soạn phần đánh giá, kết luận và hướng phát triển; không nâng mức khẳng định thành kết quả kiểm thử mới.
- Chưa triển khai Chương 3, không refresh TOC/danh mục hay cấu hình số trang. Các tiêu đề trong mục lục giữ nguyên để cập nhật cùng lượt Final Formatting & Validation. Chưa kiểm tra lại bố cục trực quan sau lượt biên tập này.
- API readback revision `AHj4eMTPrKPlZRcC2XrCAVhnv83Ku1sDHsfVm9cxzfN_adiRJCWusYPWmpuLmwmBr8piHFma66a57LK0zAFzTl8xtHzvDjDIGeDdH03sCHo` xác nhận đủ 23 thay đổi; nội dung phần trước Chương 1, mục lục và từ Chương 3 trở đi giữ nguyên. Kiểm tra diff tài liệu hướng dẫn không có lỗi whitespace.


## Checkpoint hiện hành — 02/12/2026, chuẩn hóa nguồn/citation và kiểm tra bố cục Chương 1–2

Google Docs [REPORT_NEXEDU](https://docs.google.com/document/d/1DJpZwsBv0-CHLFo4qrkfCbpdwR3iESKZT0o7VuqmmwA/edit?tab=t.0) là bản chính thức duy nhất. Không tạo bản sao hoặc xuất báo cáo. Mẫu [MotelRoom trên Drive](https://docs.google.com/document/d/1nelwkvpWHs5J6H50AM-wAp8Z234rNDz6/edit) chỉ đọc; đây là Word mở trong Docs, không chuyển đổi hoặc chỉnh mẫu.

### Lượt rà soát nguồn tham khảo và nội dung hiện hành

- Đã đọc lại REPORT_NEXEDU revision `AHj4eMThvbTVxVqPUiRE4rbeWwZfsdHYrlwQFHouGLG-l3SmhYWMiCkRbd-Li3rCf6AtblGC2_XRmvQPDJl-oy-iw9zebhJLVTHdFYxIXyY` qua Google Docs API. Chương 1–2 giữ nội dung đã nâng chất lượng, phân biệt trung thực phạm vi triển khai và giới hạn kiểm chứng; Bảng 1.1 không đổi và hai ô phân công vẫn để trống.
- Gỡ sáu tài liệu nội bộ khỏi danh mục/citation, diễn đạt sự kiện triển khai như kết quả của nhóm; danh mục hiện có 26 nguồn bên ngoài đánh số liên tục [1]–[26]. Bỏ ví dụ roadmap.sh chưa đủ giá trị học thuật/kỹ thuật; giữ dẫn chứng Moodle chính thức và bổ sung nguồn phù hợp cho bounded context, ownership dữ liệu, least privilege, ngữ nghĩa idempotency HTTP và Kong routes. Không còn trích dẫn nội bộ trong Chương 1–2.
- Hai đoạn mô tả PostgreSQL/Prisma và Redis từng bị gán Heading 2 đã được trả về NORMAL_TEXT Times New Roman 13 pt, giãn dòng 1,3; không refresh TOC/danh mục theo yêu cầu hoãn tổng hợp. Chương 3 đến trước danh mục tài liệu tham khảo so khớp văn bản và bảng với snapshot trước cleanup (174 đoạn); không chỉnh nội dung Chương 3 trở đi.
- TOC/danh mục/số trang vẫn được hoãn đến Final Formatting & Validation. Chrome DevTools MCP `--autoConnect` đã kết nối vào đúng tab REPORT_NEXEDU theo cho phép tạm thời; ảnh kiểm tra trực tiếp xác nhận bố cục các mục 2.5, 2.8 và danh mục tài liệu tham khảo. Khoảng cách sau đoạn trong 26 tài liệu tham khảo đã được đặt về 0 pt, giữ giãn dòng 1,3 và bật giữ dòng trong đoạn; mục [26] hiện nằm cùng trang với các tài liệu trước. Chỉ dùng tab Google Docs của báo cáo/mẫu theo quy trình README; không vượt cảnh báo bảo mật.

### Kết quả định dạng của checkpoint trước lượt nội dung này

- Ở checkpoint cũ, mục 1.1.2 từng dẫn nguồn Master Product Plan nội bộ [14]; citation này đã được loại trong lượt hiện hành. Chương 2 có các mục 2.1–2.12 về mô hình học/tri thức, microservices, frontend/backend, database/ORM, gateway/identity, Kafka/Outbox/DLQ/idempotency, Redis/jobs, LLM/RAG, Agent/LangGraph, Docker, bảo mật/khả năng phục hồi/kiểm thử. Số lượng 24 nguồn và các citation cũ trong phần này là trạng thái lịch sử, đã được cập nhật tại checkpoint hiện hành phía trên.
- Đã gán style heading đúng cấp; thân bài Chương 2 dùng NORMAL_TEXT Times New Roman 13 pt, giãn dòng 1,3. Bỏ `pageBreakBefore` và căn giữa thừa khỏi đoạn thứ hai mục 2.12; hai đoạn hiện nằm trọn cùng trang 18, đều lề. Kiểm tra trực quan xác nhận Chương 3 bắt đầu trang 19.
- Native TOC đã cập nhật qua nút trên Docs sau khi ổn định nội dung và phân trang: 147 dòng liên kết; Chương 1 trang 2, Chương 2 trang 11, Chương 3 trang 19, Tài liệu tham khảo trang 27, phụ lục trang 30. TOC đã được nén khoảng cách đoạn để tránh dòng Phụ lục F bị cô lập sang trang riêng; kiểm tra trực quan xác nhận dòng này nằm cùng trang TOC với các mục phụ lục khác. TOC vẫn là trường tự động từ heading.
- Danh mục từ viết tắt được mở rộng thành bảng 17 thuật ngữ, bổ sung ACID, DLQ, JSON, LLM, OAuth 2.0, ORM, SQL, TTL; bảng hiện hiển thị trọn trên một trang. Danh mục hình không có hình đánh số mới; danh mục bảng vẫn phản ánh Bảng 1.1.
- Đối chiếu nội dung từ heading Chương 3 trở đi với snapshot trước lượt soạn: chuỗi nội dung gồm cả đoạn văn và ô bảng giống hệt; chỉ danh mục tham khảo mới được chèn trước Phụ lục. Bảng phân công Chương 1 vẫn để trống hai ô công việc.
- Kiểm tra UI trực tiếp trên Docs xác nhận bảng phân công, phân cấp và thân bài Chương 2, trang kết thúc 2.12, ranh giới mở đầu Chương 3, trang TOC cuối, bảng từ viết tắt và trạng thái lưu trên Drive.
- Kiểm tra lại trực tiếp trang 10: caption “Bảng 1.1. Phân chia công việc” nằm dưới bảng; hai ô phân công còn để trống, mục 1.9 nối tiếp ngay bên dưới.

- Lịch sử: trước RPT-017 từng dùng Chrome DevTools MCP `--autoConnect`; ở checkpoint sau đó chuyển sang `userDataDir` riêng. Theo RPT-019, `--autoConnect` được khôi phục tạm thời chỉ cho các tab Docs NexEdu; cách ly profile được hoãn. Xem `README.md`; không dùng browser headless, SendKeys, biến `globalThis` hoặc profile AI Studio cho báo cáo.
- Normal text native Times New Roman 13. Bìa Việt: khung drawing hiện có 17,30 ×25,98 cm, cố định theo trang X2,05/Y1,80 cm, sau chữ; thu gọn drawing tên đơn vị để không che viền, căn lại nội dung trong khung. Bìa Anh có logo gốc IUH, tên sinh viên trước tên đề tài theo mẫu; hai bìa đã kiểm tra trực quan trọn trang.
- Abstract/Keywords và Lời cảm ơn nằm trên các trang riêng. Hai trang nhận xét dùng bảng thật 20 hàng ×1 cột, đường ngang DOT 1,5 pt, không viền dọc, ô trống11pt/single/padding5pt theo nguồn; ngày tháng và khu vực ký nằm trọn mỗi trang. Tiêu đề phần đầu đậm14pt.
- Mục lục chính là native Table of Contents, 147 dòng liên kết và số trang, được cập nhật sau lần phân trang cuối. Không còn tiêu đề bị tách hoặc tự liệt kê chính MỤC LỤC. Danh mục hình phản ánh chưa có hình được đánh số trong Chương 1–2; danh mục bảng có Bảng 1.1; bảng từ viết tắt có 17 thuật ngữ.
- Section NEXT_PAGE bắt đầu tại Lời mở đầu, pageNumberStart1. Footer phần này đã bỏ liên kết phần trước; `kix.hfnn6uz53hio` chứa trường PAGE_NUMBER thật, căn phải. Footer phần đầu `kix.jmfmd420co54` không có số trang. Đã nhìn thấy số1 ở cuối trang Lời mở đầu trên UI; không chỉ dựa vào thuộc tính section.
- Ở checkpoint định dạng phần đầu trước phạm vi RPT-016, report còn ba footnote nguồn; trong lượt hiện tại, các nguồn cần thiết ở Lời mở đầu đã chuyển thành trích dẫn nội dòng [11], [22], [23]. Hiện không còn footnote; các nguồn đều có mục tương ứng trong danh mục cuối.

Không khẳng định giống từng pixel giữa Word và Docs. Các chương sau chưa thuộc phạm vi hoàn thiện; chỉ kiểm tra bảo toàn. Ảnh kiểm tra UI dùng tạm, không duy trì bản báo cáo song song. Các checkpoint đăng nhập/bản xuất local trước đây đã bị thay thế bởi quy chuẩn SSOT và quy trình Chrome hiện hành.

## Tài liệu đăng ký (các bản local là lịch sử, đã ngừng đồng bộ)

| Mã tài liệu | Tên | Google Doc / session | Chương/mục phụ trách | Bản local nếu có | Đồng bộ gần nhất | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| DOC-001 | REPORT_NEXEDU | [Google Docs, tab t.0](https://docs.google.com/document/d/1DJpZwsBv0-CHLFo4qrkfCbpdwR3iESKZT0o7VuqmmwA/edit?tab=t.0) | Bìa đến hết Chương 3; Chương 4+ bảo toàn | Không lưu bản báo cáo local | 02/12/2026 | Chương 3 hoàn thiện: 14 đặc tả, 23 bảng, 32 hình; Hình 3.1 dành người dùng. Chương 1–2 và Chương 4+ bảo toàn; TOC/danh mục/số trang chờ lượt tổng hợp. |

Không duy trì thêm bản báo cáo local. Các mục lịch sử bên dưới chỉ giải thích tài sản đã có, không cấp quyền xuất file hoặc đồng bộ ngược lên Docs.

## DOC-001 — điểm tiếp tục

Dùng checkpoint hiện hành ở đầu trang và quy trình Chrome trong README. Các ghi chép dưới đây là lịch sử trước quy chuẩn SSOT, không phải trạng thái hiện hành.

### Lịch sử trước lượt FIX qua Chrome thật

- Snapshot ngày 02/12/2026, tab `t.0`. Revision sau cùng đã đọc lại: `AHj4eMRDf7cX4h97JrQPSMQ-_nD32NjHMnTVJ8Y1ZA5cdGY9rRzwqGo3Hd0zzb2uA-wE1jYa4CrNk7Nq2Awgvfe4s8HURkKuaoPSwSspI7Q`. Đọc revision hiện hành trước lần sửa kế tiếp.
- Đã đối chiếu 144 heading có tiêu đề trước và sau lần định dạng. Nội dung, liên kết và định dạng từ Chương 1 trở đi giữ nguyên. Lượt này khôi phục thông tin bìa theo ASK-004 và định dạng các trang đầu. Văn bản, liên kết và chú thích sau bìa được giữ nguyên.
- PDF snapshot có 29 trang. Đã kiểm tra bố cục trang 1–9 đến hết Lời mở đầu. Bìa nằm trọn trang 1, Lời cảm ơn bắt đầu ở đầu trang 2, mục lục có 23 liên kết ở trang 5, Lời mở đầu và ba chú thích ở trang 9. Chương 1 bắt đầu ở trang 10.
- Bố cục chung lấy từ heading trong REF-001; nội dung mục đã thay theo NexEdu. Căn cứ phạm vi: [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md), [Service Ownership](../../architecture/SERVICE-OWNERSHIP.md), composition roots Catalog và AI hiện tại. Đề cương không khẳng định các chức năng đã nghiệm thu hoặc production ready.
- A4, lề trên/dưới khoảng 3 cm, trái 3,5 cm, phải 2 cm theo giá trị section của REF-001; giãn dòng 1,3 theo mặc định DOCX. Times New Roman 13 pt, heading đậm đen 13–14 pt là lựa chọn thống nhất cho bản khung, chưa phải xác nhận khớp toàn bộ style mẫu.
- Bìa Google Docs và PDF dùng mẫu IUH do người dùng chèn, gồm hai đối tượng ảnh neo và logo IUH. Đã đối chiếu ID, thuộc tính và vị trí neo ảnh trước và sau định dạng. [Bìa Word đã điền](nexedu-main/cover.docx) lưu bản tham chiếu từ REF-002. `outline.md` chỉ lưu đề cương ban đầu.

| Phần | Trạng thái | Bước tiếp theo |
| --- | --- | --- |
| Bìa | SYNCED — mẫu IUH do người dùng chèn và thông tin tại ASK-004, đã kiểm tra trên trang 1 của PDF. | Dùng bản Word REF-002 để tham chiếu. |
| Lời cảm ơn, cam đoan, tóm tắt | SYNCED — [bản soạn phần đầu](nexedu-main/front-matter.md). | Hai sinh viên đọc và ký lời cam đoan. |
| Mục lục, danh mục hình/bảng, từ viết tắt | SYNCED — mục lục dạng liên kết, danh mục bảng có Bảng 1.1, chưa có hình đánh số, bảng từ viết tắt có 9 mục. | Cập nhật danh mục khi có thêm nội dung. |
| Lời mở đầu | SYNCED — tổng quan và ý nghĩa đề tài, với ba chú thích nguồn. [Căn cứ phần đầu](nexedu-main/front-matter-sources.md) | Giữ danh mục tài liệu tham khảo ở phần sau cho lượt soạn tương ứng. |
| Chương 1 — Giới thiệu | SYNCED — [mục 1.1–1.3](nexedu-main/chapter-01-introduction.md) và [mục 1.4–1.9](nexedu-main/chapter-01-requirements.md) đã đọc lại. Phân công trong Bảng 1.1 theo ASK-005. [Căn cứ nguồn](nexedu-main/chapter-01-sources.md) | Hết phạm vi người dùng giao lần này. |
| Chương 2 — Cơ sở lý thuyết | Hoàn tất mục 2.1–2.12; 24 nguồn, TOC và danh mục từ viết tắt đã cập nhật | Đã nghiệm thu trực quan trong lượt này; lượt sau tiếp tục Chương 3 theo yêu cầu mới |
| Chương 3 — Phân tích và thiết kế | Đã dựng mục cấp 2–3 | Đối chiếu source từng miền; tạo hình bằng skill phù hợp và đăng ký danh mục |
| Chương 4 — Thiết kế và hiện thực | Đã dựng mục cấp 2–3 | Bổ sung mô tả, giao diện và evidence hợp lệ; không suy kết quả kiểm thử từ heading |
| Chương 5 — Kết luận | Đã dựng các mục chính | Chỉ viết kết quả/hạn chế từ evidence thực khi hoàn thành nội dung |
| Tài liệu tham khảo | Đã dành phần riêng | Đăng ký nguồn thực sự được dùng |
| Phụ lục A–F | Đã dựng khung | Kế hoạch, nhật ký, Use Case, dữ liệu, kiểm thử, cài đặt; không bịa phân công hoặc nhật ký |

Chưa chèn sơ đồ hoặc ảnh giao diện trong task dựng sườn; không thay đổi trạng thái đồng bộ hình hiện có. Không mở rộng sang kiểm thử runtime, provider LIVE hoặc dữ liệu.
