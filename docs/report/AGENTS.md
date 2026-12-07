# Quy tắc soạn báo cáo và quản lý sơ đồ

## Phạm vi hiện hành RPT-031 — Hoàn thiện toàn báo cáo (07/12/2026)

Yêu cầu PO tại [REQUIREMENTS.md](REQUIREMENTS.md#rpt-031--hoàn-thiện-toàn-bộ-luận-văn-cuối-cùng-07122026) mở toàn bộ Chương 1–5, phần đầu, phụ lục và danh mục; thay các giới hạn lịch sử chỉ Chương 3/giữ trống ERD. Giữ nguyên Use Case tổng quát; import sáu PNG ERD do PO thiết kế, không generate lại. Google Docs chính là SSOT, dùng Google Drive Plugin, revision guard/readback; cấm browser/Chrome cho Docs. Browser chỉ dùng NexEdu Development và ảnh thực nghiệm. Không phát triển feature mới. Phần định dạng native plugin chưa hỗ trợ để PO xử lý, không tìm workaround. Danh mục nội dung đã đồng bộ bằng văn bản không phải nghiệm thu trường caption/TOC động hoặc số trang. Xem checkpoint RPT-031 đầu documents/INDEX.md và handoff native hiện hành.

## Sơ đồ kiến trúc — ARCH-REFINE-003, 06/12/2026

Áp dụng [architecture-diagrams.md](styles/architecture-diagrams.md) và [Architecture Library](figures/ARCHITECTURE-LIBRARY.md). Ưu tiên logo/icon, tên thành phần, layer, ít chữ/đường, một purpose mỗi hình. ARCH-016 chỉ tám nhóm logo/tên, không edges; ARCH-001 sáu peer service/DB riêng, không AI internals. Không đưa GIỮ/DỰ KIẾN/PROPOSED/TARGET, implementation status/task/checkpoint/lịch sử lên canvas chính thức; quản lý trạng thái/giới hạn/bằng chứng riêng trong README/registry/review. Đây là amendment presentation, không biến target architecture §13 thành deployment/runtime đã nghiệm thu. Giữ semantic safety của hình chuyên đề. Không sửa nguồn/config/data hoặc Google Docs khi task chỉ thư viện.

## Phạm vi hiện hành RPT-026 — Chương 3 refinement & implementation (03/12/2026)

PO đã cho phép triển khai ngay toàn Chương3 theo Master Plan đã cập nhật, không chờ duyệt lại. Giữ25UC/nghiệp vụ, trống UseCase tổngquát/ERD. Bảng theo mẫu: thông tin chung gộp ô, luồng hai cột tác nhân/hệ thống. MỗiUC một Activity và một Sequence hoàn chỉnh, không panel, chữ thực≥10ptA4. Chốt ba mẫu01/17/10 qua tựreview trước đồngloạt; review độc lập→fix→verify. Dùng DrivePlugin/DocsAPI và renderlocal; cấm Chrome/browserautomation. Được dùng export/renderPlugin tạm choQAtrang, không duy trì báo cáo local song song. Main ghiDocs córevisionguard/readback; subagents theo cùngstyle. Chỉdocs/report vàCh3; khôngsource/DB/Ch1–2/Ch4/TOC/danhmục. Quy định này thay các giới hạn plan-only, browser và cấmexport trong các ghi chép lịch sử bên dưới.

## Phạm vi hiện hành RPT-025 — Master Plan Chương 3 (03/12/2026)

Chỉ nghiên cứu, audit, đặc tả, lập và review [Master Plan duy nhất](documents/nexedu-main/CHAPTER-03-FINAL-MASTER-IMPLEMENTATION-PLAN.md); chưa sửa Docs chính. Rà soát đủ35 Use Case/146 bảng hiện tại, chốt tập cần trình bày. Mỗi Use Case cuối có bảng→Activity→Sequence; giữ trống Use Case tổng quát và ERD. Tác nhân Guest/Learner/Creator/Admin. Không giữ mục tiêu số lượng cũ để làm vụn nghiệp vụ. Chỉ chuyển implementation khi PO duyệt; không sửa nguồn, DB, Chương4, mục lục/danh mục. Quy tắc này thay phạm vi thực thi ngay trong các đoạn lịch sử bên dưới.

## Phạm vi hiện hành RPT-024 — Review, Restructure & Complete Chương 1–3 (02/12/2026)

Yêu cầu mới thay phạm vi RPT-023: biên tập Chương 1–3, giữ Chương 4 trở đi và phần phân công chưa điền. Source hiện hành là căn cứ kỹ thuật. Chỉ ghi Docs chính và docs/report; không copy hoặc xuất PDF/DOCX.

Chương 3: tổng thể, tác nhân chính/phụ, kiến trúc; Use Case tổng quát; danh sách phân nhóm (ID, tên, mô tả, chức năng, ghi chú); từng chức năng gồm bảng đặc tả → UML Activity → UML Sequence; thiết kế dữ liệu và mô tả chi tiết từng bảng; thiết kế chuyên sâu. Mục tiêu 30–35 Use Case có ý nghĩa, tối thiểu 20 và ưu tiên khoảng 30 đặc tả đầy đủ. Đặc tả đủ mã, tên, mô tả, tác nhân, tiền/hậu điều kiện, luồng chính/thay thế, ngoại lệ, quy tắc. Dịch vụ nội bộ không là tác nhân UML của toàn NexEdu.

Giữ trống Use Case tổng quát và ERD; gỡ hình ERD, không vẽ thay thế. Mọi bảng nghiệp vụ thuộc sáu dịch vụ được mô tả theo Prisma và migration: tên vật lý/model, chức năng, PK, cột, kiểu, ràng buộc, default, NULL; đầy đủ UNIQUE/khóa ghép/index; phân biệt FK thực và ID liên dịch vụ. Không đọc dữ liệu người dùng/secret.

Hình giữ tỷ lệ, dễ đọc trên A4; ảnh và caption căn giữa, tên hình/bảng ở dưới; số và dẫn chiếu nhất quán. Kiểm tra trực quan hình phức tạp. API First có revision guard, main tập trung ghi. Hoàn thiện nội dung trước kiểm tra tập trung; hoãn TOC/danh mục/số trang toàn báo cáo. Không sửa source/schema/migration/test/config/ADR/Master Plan.

## Nơi lưu và nguồn chính

- Trước mỗi task, đọc `REQUIREMENTS.md` và `references/README.md`, kể cả khi tiếp tục ở phiên mới. Đây là nơi lưu quyết định báo cáo và hồ sơ trình bày; không cần nạp lại toàn bộ bài mẫu khi hồ sơ còn đủ và nguồn chưa đổi.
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

### Final-state System Documentation — áp dụng toàn bộ REPORT_NEXEDU

- Mô tả NexEdu như một hệ thống hoàn chỉnh trong phạm vi khóa luận bằng văn phong học thuật; không viết nhật ký phát triển, báo cáo tiến độ, tài liệu bàn giao AI hoặc tổng hợp lịch sử kiến trúc.
- Đọc source code, cấu hình, ADR và tài liệu nội bộ để xác minh hệ thống thực có; diễn giải lại dưới góc nhìn tác giả khóa luận. Chỉ đưa vào nội dung chính chức năng, kiến trúc, công nghệ và cơ chế đã hiện thực đầy đủ trong phạm vi được mô tả; làm rõ bài toán, cách hoạt động, lý do lựa chọn và giá trị kỹ thuật.
- Không đưa placeholder, ghi chú cần bổ sung, kế hoạch chưa thực hiện, chức năng chưa hoàn thiện, lịch sử refactor, kiến trúc cũ, phương án đã thay thế hoặc quá trình sửa lỗi nội bộ vào nội dung chính. Chỉ phân tích phương án kỹ thuật khi có giá trị học thuật và căn cứ rõ ràng.
- Không đưa phase, checkpoint, gate, PARTIAL, GO/NO-GO hoặc trạng thái quản lý dự án vào báo cáo. Các trạng thái kiểm chứng vẫn được ghi trung thực trong sổ theo dõi nội bộ, không chuyển nguyên văn sang luận văn.
- Trình bày trực tiếp hệ thống sử dụng công nghệ gì, hoạt động như thế nào, giải quyết bài toán gì và vì sao chọn giải pháp đó. Tham khảo cách dùng từ và tổ chức lập luận của bài mẫu; không sao chép nội dung riêng của mẫu.
- Không liên tục chèn cảnh báo, giải thích phòng vệ hoặc bình luận trạng thái phát triển. Tập trung hạn chế có ý nghĩa với kết quả khóa luận ở phần đánh giá, kết luận và hướng phát triển; không bịa tính năng, số liệu, kết quả kiểm thử hoặc tuyên bố năng lực chưa hiện thực đã hoàn thiện.
- Khi rà soát, sửa đúng đoạn chưa đạt, giữ nội dung đã phù hợp và định dạng hiện có. Theo RPT-023, lượt hoàn thiện Chương 3 được phép biên soạn toàn chương, đặc tả và chèn đủ hình; chỉ hình Use Case tổng quát giữ trống để người dùng tự vẽ. Bảo toàn Chương 1–2 và Chương 4 trở đi. Không cập nhật mục lục, danh mục hoặc số trang tổng thể trong lúc soạn. Ưu tiên Drive Plugin và batch API có revision guard, đọc lại sau sửa; xem checkpoint hiện hành trong documents/INDEX.md.

Quy chuẩn này thay các chỉ dẫn trước đây yêu cầu trình bày trạng thái đang phát triển/kế hoạch ngay trong Chương 1–2. Phân biệt bằng chứng nội bộ vẫn bắt buộc để lựa chọn nội dung chính xác; góc nhìn hệ thống hoàn chỉnh không cho phép nâng mức khẳng định vượt bằng chứng.

- Quy chuẩn người dùng ngày 02/12/2026 supersede các hướng dẫn bản nháp/snapshot bên dưới: Google Docs là SSOT duy nhất; không tạo bản sao, bản báo cáo local song song hoặc xuất PDF/DOCX. Các bản đã có là lịch sử, không tiếp tục đồng bộ. Kiểm tra bố cục trực tiếp trên Docs; không thay bằng xuất file. Không dựng skeleton, hoàn thiện theo phạm vi từng phiên.
- Mẫu Drive chỉ đọc: `https://docs.google.com/document/d/1nelwkvpWHs5J6H50AM-wAp8Z234rNDz6/edit`. Kiểm metadata trước khi chọn công cụ: mẫu hiện là Word DOCX mở bằng Docs, không gọi native get_document cho ID Word hoặc tự chuyển đổi mẫu. Dùng plugin đúng tài khoản; không dùng hồ sơ Google AI Studio và không đọc/export credentials.
- **API First (RPT-017):** dùng Google Drive/Docs API cho đọc, soạn, sửa và định dạng mọi thành phần API hỗ trợ. Đọc revision hiện hành trước khi ghi; dùng `requiredRevisionId` để tránh ghi đè; gom các thao tác độc lập vào một batch; dùng index/range do API trả về hoặc thay thế chuỗi khớp chính xác; đọc lại sau batch để xác minh nội dung, heading, style và cấu trúc. API readback không thay thế kiểm tra bố cục trang khi bố cục là tiêu chí nghiệm thu.
- **Tài liệu tham khảo:** source code, cấu hình, ADR, Master Product Plan/Roadmap, README, AGENTS.md, checkpoint và báo cáo kiểm thử trong repository chỉ là bằng chứng để xác minh mô tả về NexEdu; không đưa chúng vào danh mục TÀI LIỆU THAM KHẢO. Trình bày việc nhóm tự thiết kế/hiện thực dưới góc nhìn tác giả khóa luận. Với luận điểm lý thuyết, chỉ trích dẫn nguồn bên ngoài có giá trị học thuật hoặc kỹ thuật như sách chuyên ngành, bài báo/công trình nghiên cứu, tài liệu công nghệ chính thức, RFC và tiêu chuẩn. Kiểm tra nguồn, phiên bản và mức độ hỗ trợ luận điểm; không thay nguồn máy móc hoặc bịa tài liệu.
- **Kết nối browser tạm thời (RPT-019):** chỉ dùng Chrome DevTools MCP sau khi người dùng cho phép; API First vẫn là mặc định. Cấu hình `mcp_servers.nexedu-docs-browser` hiện dùng `--autoConnect` để nối vào Chrome đang mở của người dùng; đây là phương án tạm thời và việc cách ly `userDataDir` được hoãn. Chỉ thao tác trên tab có URL đúng bằng Google Docs NexEdu hoặc mẫu MotelRoom chỉ đọc; không mở, đọc nội dung, điều hướng hay thay đổi tab/profile/tác vụ khác. `--autoConnect` cấp quyền điều khiển rộng cho MCP, nên giới hạn này được áp dụng theo quy trình chứ không phải allowlist kỹ thuật. Không đọc hoặc xuất cookie, token, credentials hay auth state. Nếu Chrome/Google từ chối kết nối hoặc cảnh báo bảo mật, dừng browser, không né cảnh báo/cờ bảo mật; tiếp tục phần API được hỗ trợ và ghi visual QA là chưa thực hiện. Hướng dẫn thao tác và trạng thái MCP nằm trong `README.md`.

- Khi người dùng đưa yêu cầu xuyên suốt, trả lời câu hỏi còn thiếu hoặc yêu cầu cập nhật, sửa `REQUIREMENTS.md` ngay trong task. Ghi nguồn/ngày, phân biệt xác nhận của người dùng, đề xuất và điều chưa biết. Kiểm tra thông tin đã lưu trước khi hỏi; không hỏi lại câu đã có đáp án còn hiệu lực. Câu trả lời chỉ dùng cho một mục thì ghi đúng phạm vi đó.
- Khi thiếu thông tin phải hỏi, thêm câu hỏi vào bảng thông tin còn thiếu, ghi phần việc phụ thuộc và tiếp tục phần độc lập. Khi được trả lời, cập nhật quy tắc tương ứng và đánh dấu đã giải quyết. Không biến giả định thành yêu cầu đã xác nhận; không lưu secret hoặc thông tin cá nhân nhạy cảm.
- Bài mẫu trong `references/` chỉ được dùng theo giới hạn tại `references/README.md`. Được dùng lại phần chung cùng đơn vị như khung bìa, tên trường/khoa và logo. Khi có phương thức UI được người dùng tin cậy, xem trực quan trang tiêu biểu trước khi kết luận về layout và ghi quy tắc/trang làm căn cứ; nếu không, đánh dấu visual QA còn chờ, không tự nhận đã khớp mẫu. Không sao chép nội dung riêng, số liệu, hình/sơ đồ nghiệp vụ, kết quả, trích dẫn hoặc thông tin tác giả của đề tài mẫu; logo đơn vị thuộc phần chung được phép dùng lại.
- Trước khi viết một chương/mục: xác định tài liệu đích và phạm vi từ sổ yêu cầu/danh mục; dùng hồ sơ mẫu để trình bày; tra source/config và authority liên quan cho nội dung NexEdu; chọn skill sơ đồ theo nhu cầu. Nếu mẫu/Docs chưa truy cập được, ghi đúng giới hạn và hoàn thành phần có thể làm; không tự nhận đã đồng bộ hoặc đã khớp mẫu.
- Cuối task, cập nhật trạng thái chương/mục và bước tiếp theo trong `documents/INDEX.md` khi có tài liệu thật, cập nhật `figures/INDEX.md` nếu có hình và sổ yêu cầu nếu có quyết định mới. Lưu đủ điểm tiếp tục cho phiên sau, không tạo recap riêng cho mỗi phiên.
- Code/config hiện tại chứng minh hành vi đang có; Master Product Plan/ADR giúp hiểu phạm vi và quyết định thiết kế. Phân loại hiện trạng, hướng đích và phần chưa kiểm chứng trong hồ sơ biên soạn để chọn nội dung chính theo Final-state System Documentation; không kể trạng thái nội bộ trong từng mục của báo cáo.
- Trước khi ghi Google Docs, xác định đúng tài liệu/session được kết nối và công cụ hỗ trợ. Dùng connector phù hợp nếu có; không suy ra quyền chèn ảnh hoặc đồng bộ tự động chỉ từ việc có file local.
- Với mỗi hình được chèn, ghi mã hình, caption/số hình hiển thị, Google Doc, chương/mục, vị trí/object ID nếu công cụ cung cấp và ngày đồng bộ trong `figures/INDEX.md`. Một hình dùng nhiều nơi thì ghi đủ các vị trí.
- Sau khi ghi, đọc lại nội dung hoặc kiểm tra trực quan theo khả năng công cụ. Nếu chưa chèn hoặc chưa xác minh được, ghi đúng trạng thái đó. Khi nguồn local thay đổi mà Docs chưa được cập nhật, đổi trạng thái thành `NEEDS_SYNC`.
- `documents/INDEX.md` quản lý tài liệu đích; bản nháp/snapshot local nếu cần nằm trong `documents/<document-slug>/`, kèm thời điểm và trạng thái đồng bộ. Không ghi đè âm thầm nội dung người dùng đã sửa trực tiếp trên Docs; đọc bản hiện hành trước khi cập nhật.
- Không lưu token, cookie, credentials, auth export hoặc dữ liệu cá nhân nhạy cảm trong báo cáo, danh mục hay metadata hình.
