# Kho báo cáo NexEdu

> **SSRC - CLOSED BY PO (11/12/2026).** Stop SSRC research, development, expansion and pending SSRC qualification/LIVE/demo work under the [PO decision](../../AGENT-POLICY.md#po-closure-and-branch-direction--2026-12-11). Earlier SSRC continuation or reopening proposals below are historical. Preserve scientific records, evidence/accounting and existing integrated NexEdu behavior. Continue NexEdu development on `binhdevk4`; sync back to `deploy` and deploy Production only when PO requests.

## Hiện hành — RPT-033, 07/12/2026

Báo cáo chính đã được biên tập học thuật và tinh giản dữ liệu qua Google Docs Plugin:28 bảng cốt lõi, phần công nghệ/kỹ thuật, ba nghiệp vụAI, triển khai/giám sát,Chương5 và phụ lụcAF. 82captionhình/67captionbảng khớp danh mục,33từviếttắt,29nguồn được dẫn. Thiết kếAWS được phân biệt với bằng chứng thực nghiệm; không production deployment. [Điểm tiếp tục/giới hạn](documents/INDEX.md), [manifest](research/rpt033-final-verification.json). NativeTOC/sốtrang/captionđộng và bảninERD chữ nhỏ còn thao tác thủ công. Các phạm vi bên dưới là lịch sử khi mâu thuẫn RPT033.

## Hiện hành — RPT-031, 07/12/2026

Toàn báo cáo chính đã được biên tập qua Google Drive Plugin theo yêu cầu hoàn thiện cuối; các phạm vi Chương 3/plan-only bên dưới là lịch sử. Điểm tiếp tục và kiểm chứng ở [documents/INDEX.md](documents/INDEX.md), bằng chứng RPT-031 ở `research/rpt031-final-verification.json`. Giữ nguyên Use Case tổng quát; sáu ERD của PO và ảnh thực nghiệm được chèn trực tiếp. Không bản báo cáo local, không browser sửa Docs, không thay đổi source sản phẩm hay production. Danh mục nội dung được đồng bộ; refresh native TOC/caption/page và kiểm pagination A4 còn cần thao tác thủ công theo [handoff](documents/nexedu-main/AUTOMATIC-CAPTIONS-HANDOFF.md).

> **Nguồn sơ đồ kiến trúc dùng chung:** [NexEdu Architecture Diagram Library](figures/ARCHITECTURE-LIBRARY.md). Luận văn/demo/slide lấy SVG/PNG từ canonical Draw.io tại đây; không duy trì bộ source riêng trong presentation. Các ảnh đã embed vào Google Docs là consumer snapshots, chưa tự động thay trong lượt này.

## Phạm vi hiện hành RPT-025 — Chỉ lập kế hoạch (03/12/2026)

[Master Implementation Plan Chương 3](documents/nexedu-main/CHAPTER-03-FINAL-MASTER-IMPLEMENTATION-PLAN.md) là điểm vào duy nhất cho lần hoàn thiện tiếp theo. Lượt này chỉ nghiên cứu/audit/đặc tả/planning/review, chưa sửa báo cáo chính. Phải có phê duyệt của PO trước implementation. Yêu cầu mới chốt Use Case theo mục tiêu nghiệp vụ, mỗi ca đủ bảng→Activity→Sequence; giữ trống Use Case tổng quát và ERD. Các phạm vi RPT-024/023 dưới đây là lịch sử khi khác RPT-025.

## Phạm vi hiện hành RPT-024 — Review, Restructure & Complete Chương 1–3 (02/12/2026)

Yêu cầu mới thay phạm vi RPT-023: biên tập Chương 1–3, giữ Chương 4 trở đi và phần phân công chưa điền. Source hiện hành là căn cứ kỹ thuật. Chỉ ghi Docs chính và docs/report; không copy hoặc xuất PDF/DOCX.

Chương 3: tổng thể, tác nhân chính/phụ, kiến trúc; Use Case tổng quát; danh sách phân nhóm (ID, tên, mô tả, chức năng, ghi chú); từng chức năng gồm bảng đặc tả → UML Activity → UML Sequence; thiết kế dữ liệu và mô tả chi tiết từng bảng; thiết kế chuyên sâu. Mục tiêu 30–35 Use Case có ý nghĩa, tối thiểu 20 và ưu tiên khoảng 30 đặc tả đầy đủ. Đặc tả đủ mã, tên, mô tả, tác nhân, tiền/hậu điều kiện, luồng chính/thay thế, ngoại lệ, quy tắc. Dịch vụ nội bộ không là tác nhân UML của toàn NexEdu.

Giữ trống Use Case tổng quát và ERD; gỡ hình ERD, không vẽ thay thế. Mọi bảng nghiệp vụ thuộc sáu dịch vụ được mô tả theo Prisma và migration: tên vật lý/model, chức năng, PK, cột, kiểu, ràng buộc, default, NULL; đầy đủ UNIQUE/khóa ghép/index; phân biệt FK thực và ID liên dịch vụ. Không đọc dữ liệu người dùng/secret.

Hình giữ tỷ lệ, dễ đọc trên A4; ảnh và caption căn giữa, tên hình/bảng ở dưới; số và dẫn chiếu nhất quán. Kiểm tra trực quan hình phức tạp. API First có revision guard, main tập trung ghi. Hoàn thiện nội dung trước kiểm tra tập trung; hoãn TOC/danh mục/số trang toàn báo cáo. Không sửa source/schema/migration/test/config/ADR/Master Plan.

## Quy chuẩn hiện hành — 02/12/2026

### Final-state System Documentation

**Phạm vi hiện hành RPT-023:** Chương 3 đã được biên soạn trực tiếp trên DOC-001 với 14 đặc tả Use Case, 23 bảng native và 32 hình đã chèn. Hình 3.1 giữ vùng trống cùng caption cho người dùng tự vẽ Use Case tổng quát. Chương 1–2 và từ Chương 4 trở đi được bảo toàn; chưa tổng hợp TOC/danh mục/số trang. Đây là phạm vi mới thay giới hạn chưa triển khai Chương 3 ở ghi chép lượt trước bên dưới. Xem [checkpoint](documents/INDEX.md) và [danh mục hình](figures/INDEX.md).

Toàn bộ REPORT_NEXEDU mô tả hệ thống hoàn chỉnh trong phạm vi khóa luận bằng văn phong học thuật. Đọc source code, cấu hình, ADR và tài liệu nội bộ để hiểu đúng hệ thống, sau đó trình bày trực tiếp bài toán, chức năng đã hiện thực, kiến trúc, công nghệ, cơ chế hoạt động, lý do lựa chọn và giá trị kỹ thuật của NexEdu.

Nội dung chính không chứa placeholder, ghi chú cần bổ sung, kế hoạch chưa thực hiện, chức năng chưa hoàn thiện, lịch sử refactor, kiến trúc cũ, phương án đã thay thế hay quá trình sửa lỗi nội bộ không có giá trị học thuật. Không đưa phase, checkpoint, gate, PARTIAL, GO/NO-GO và trạng thái quản lý dự án vào luận văn. Không viết theo dạng nhật ký, báo cáo tiến độ hoặc bàn giao AI.

Không lặp lại cảnh báo, giải thích phòng vệ và bình luận trạng thái phát triển trong từng mục. Hạn chế thực sự ảnh hưởng kết quả khóa luận được phân tích tập trung ở phần đánh giá, kết luận và hướng phát triển. Mọi khẳng định vẫn phải có căn cứ: không bịa tính năng, kết quả kiểm thử hoặc mô tả năng lực chưa hiện thực như đã hoàn thiện. Trạng thái kiểm chứng chi tiết thuộc sổ theo dõi nội bộ bên dưới, không phải nội dung để sao chép vào báo cáo.

Tham khảo bài mẫu về cách dùng từ và tổ chức lập luận học thuật, không lấy nội dung riêng của mẫu. Khi rà soát Chương 1–2, chỉ sửa đoạn còn văn phong tiến độ hoặc lịch sử nội bộ, giữ phần đã đạt yêu cầu. Chưa triển khai Chương 3 và chưa cập nhật mục lục, danh mục, số trang tổng thể; ưu tiên Google Drive Plugin và batch API. Quy chuẩn này thay hướng dẫn trước đây yêu cầu kể trạng thái phát triển/kế hoạch trong các chương mô tả hệ thống; xem [quy tắc đầy đủ](AGENTS.md#final-state-system-documentation--áp-dụng-toàn-bộ-report_nexedu).

Google Docs hiện tại là bản báo cáo chính thức duy nhất (Single Source of Truth). Mọi chỉnh sửa nội dung và định dạng thực hiện trực tiếp trên Docs. Không tạo bản sao, xuất PDF/DOCX hoặc duy trì báo cáo song song trong repository; không dựng lại skeleton. Các bản soạn và bản xuất local được nhắc ở các đoạn lịch sử bên dưới đã ngừng đồng bộ, không phải bản hiện hành và không dùng để ghi đè Docs. Không tự xóa tư liệu lịch sử.

Repository lưu source code, nghiên cứu, tài liệu tham chiếu, tài sản hình và hướng dẫn. `MotelRoom_BaoCao.docx` và `MotelRoom_BaoCao(1).docx` được người dùng xác nhận là cùng bài mẫu: tham chiếu xuyên suốt về thứ tự trang, chương mục, bố cục, typography, bảng/hình, caption và trích dẫn. Bìa tiếng Việt theo mẫu IUH đã chỉ định. Nội dung riêng phải dựa trên NexEdu.

Nguồn tham chiếu xuyên suốt trên Google Drive (chỉ đọc): [MotelRoom_BaoCao.docx](https://docs.google.com/document/d/1nelwkvpWHs5J6H50AM-wAp8Z234rNDz6/edit). Plugin xác định đây là tệp Word mở bằng Google Docs, không phải native Google Doc; không tự chuyển đổi hay tạo bản sao. Đọc mẫu bằng Drive plugin và đối chiếu cấu trúc/định dạng gốc; ưu tiên API cho các thuộc tính được hỗ trợ. Chỉ dùng Browser MCP cho khung neo, native TOC, đánh số trang hoặc visual QA khi API không hỗ trợ và người dùng tin cậy phương thức browser. Không thay chúng bằng ký tự hay hình thức mô phỏng rồi coi là hoàn tất. Nếu không có browser được chấp thuận, ghi visual QA còn chờ thay vì khẳng định đã khớp. Mẫu tuyệt đối không chỉnh sửa; bản báo cáo chính vẫn là DOC-001.

### API First

Ưu tiên Google Drive Plugin/Google Docs API để đọc, sửa nội dung và áp dụng định dạng API hỗ trợ. Đọc tài liệu và revision hiện hành trước khi sửa; ghi với `requiredRevisionId`; gom các thay đổi độc lập vào batch; dùng đúng index/range do API trả về hoặc khớp chuỗi chính xác. Đọc lại sau batch để xác minh nội dung và cấu trúc. Chỉ dùng Chrome DevTools MCP cho thao tác UI không có trong API, bố cục phức tạp hoặc kiểm tra trực quan. API readback không chứng minh bố cục trang đã đạt yêu cầu. Không xuất báo cáo để kiểm tra.

Với phần học thuật, dùng trích dẫn số trong ngoặc vuông `[n]` tại luận điểm được hỗ trợ và một danh mục TÀI LIỆU THAM KHẢO duy nhất ở cuối báo cáo. Không dùng footnote thay danh mục nguồn. Source code, cấu hình, ADR, Master Plan/Roadmap, README, AGENTS.md, checkpoint và báo cáo kiểm thử trong repository chỉ là bằng chứng nghiên cứu để mô tả chính xác hệ thống; không đưa chúng vào danh mục tham khảo. Trình bày phần NexEdu do nhóm xây dựng dưới góc nhìn tác giả khóa luận. Luận điểm lý thuyết dùng nguồn bên ngoài có giá trị học thuật/kỹ thuật: sách chuyên ngành, bài báo hoặc công trình nghiên cứu, tài liệu công nghệ chính thức, RFC và tiêu chuẩn. Xác minh nguồn và phiên bản, gắn citation đúng luận điểm; không thay nguồn máy móc, không tạo nguồn hoặc kết quả giả. Phân biệt hành vi có trong source với mục tiêu, trạng thái phát triển và giới hạn kiểm chứng; bỏ thuật ngữ quản lý tiến độ nội bộ khi không cần cho lập luận.

Trong giai đoạn biên soạn, gán heading, caption, thông tin nguồn và citation đúng nhưng không refresh TOC, danh mục hình/bảng/từ viết tắt, số trang hoặc đánh số lại toàn bộ citations sau mỗi lần sửa. Sau khi nội dung toàn báo cáo ổn định, thực hiện một lượt Final Formatting & Validation: cập nhật native TOC từ heading, đồng bộ danh mục, kiểm tra pagination và chuẩn hóa thứ tự citation/danh mục nguồn. Nếu sửa tiếp sau lượt đó, ghi nhận cần chạy lại bước tổng hợp cuối.

Kho này lưu tài liệu nghiên cứu, hướng dẫn và tài sản dùng trong Google Docs; báo cáo chính không được duy trì ở repository. [Báo cáo chính](https://docs.google.com/document/d/1DJpZwsBv0-CHLFo4qrkfCbpdwR3iESKZT0o7VuqmmwA/edit?tab=t.0) có Chương 1–2 và hiện có 26 nguồn tham khảo bên ngoài. Lượt cập nhật dừng trước Chương 3; phần từ Chương 3 trở đi được giữ nguyên. Mục lục và các danh mục được để lại cho lượt Final Formatting & Validation khi nội dung toàn báo cáo ổn định. Xem checkpoint trong [danh mục tài liệu](documents/INDEX.md).

## Kết nối Chrome tạm thời cho báo cáo

Cấu hình user-local nằm ở `C:/Users/iambi/.codex/config.toml`, server `mcp_servers.nexedu-docs-browser`. Theo cho phép rõ ràng của người dùng ngày 02/12/2026, phương án tạm thời là Chrome DevTools MCP `--autoConnect` vào phiên Chrome hiện tại; cấu hình Chrome riêng với `--userDataDir .../NexEdu-Report` được hoãn. `--autoConnect` cấp quyền điều khiển rộng trên browser hiện tại. Chỉ thao tác tab có URL chính xác của REPORT_NEXEDU hoặc mẫu MotelRoom chỉ đọc; không mở, đọc nội dung, điều hướng, chọn hoặc thay đổi tab/profile/tác vụ khác. MCP chưa enforce URL allowlist nên giới hạn này là quy trình thao tác, không phải cách ly kỹ thuật.

Không đọc hoặc xuất credentials, cookies, token hay auth state. Không thay đổi cờ bảo mật, không vượt cảnh báo Google/Chrome. Nếu kết nối bị từ chối hoặc Google báo browser không an toàn, dừng thao tác browser; tiếp tục nội dung bằng Drive Plugin/API và ghi visual QA là chưa thực hiện. Trong phiên 02/12/2026, MCP đã kết nối thành công vào tab REPORT_NEXEDU; ảnh kiểm tra trực tiếp xác nhận bố cục các mục 2.5, 2.8 và trang tài liệu tham khảo, trong đó mục [26] không còn bị lẻ trang. Khi tiến trình MCP hoặc phiên Chrome thay đổi, kiểm tra lại kết nối trước khi xác nhận visual QA; không yêu cầu người dùng đăng nhập vào một cửa sổ họ không thấy.

Khi MCP đã reload, chỉ chọn page ID có URL thuộc hai Docs đã nêu; không lưu PID/page ID giữa các phiên. Không dùng profile AI Studio, Playwright headless, SendKeys hoặc AppActivate cho báo cáo. Nhóm network/performance inspection vẫn bị tắt. Tài liệu cấu hình: [Chrome DevTools MCP](https://developer.chrome.com/docs/devtools/agents/get-started/configuration/) và [tùy chọn CLI](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/configuration.md).

## Bắt đầu từ đây

- [Quy tắc cho Codex](AGENTS.md): chọn skill, quản lý nguồn, cập nhật hình và Google Docs.
- [Yêu cầu xuyên suốt](REQUIREMENTS.md): yêu cầu đã chốt, câu hỏi còn thiếu và quyết định dùng lại qua nhiều phiên Codex.
- [Nơi nhận bài mẫu](references/README.md): đặt báo cáo đã submit tại `references/`; dùng bố cục, layout, định dạng và phần chung cùng đơn vị (khung bìa, tên trường/khoa, logo) cho NexEdu, không lấy nội dung riêng của đề tài mẫu.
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
  REQUIREMENTS.md                  # Yêu cầu xuyên suốt và thông tin còn thiếu
  references/
    README.md                      # Bài mẫu, giới hạn sử dụng và hồ sơ định dạng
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

Nội dung báo cáo chỉ được soạn và duy trì trên Google Docs chính. Không tạo bản nháp/bản xuất báo cáo local. Các tệp lịch sử đã có không tiếp tục đồng bộ; repository tiếp tục lưu nguồn nghiên cứu và tài sản tham chiếu cần thiết.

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
> RPT-026, PO03/12/2026: đang triển khai trực tiếp Chương3 theo [Master Plan](documents/nexedu-main/CHAPTER-03-FINAL-MASTER-IMPLEMENTATION-PLAN.md), không chờ duyệt lại. Bảng gộp ô theo mẫu, luồng tác nhân/hệ thống; mỗiUC một Activity/Sequence hoàn chỉnh không panel, font thực≥10pt. ChỉPlugin/API, cấmbrowserautomation; cho phép export/renderPlugin tạm đểQAtrang. Giữ trống generalUC/ERD, không mở Chương4/TOC/danhmục. Các scope cũ bên dưới là lịch sử; checkpoint mới nằm đầu documents/INDEX.md.

Ba góc nhìn theo System Architecture §13: [logic hệ thống](figures/ARCH-001-system/README.md), [công nghệ / kết nối](figures/ARCH-016-technology-stack/README.md), [deployment TARGET](figures/ARCH-017-target-deployment/README.md). Nguồn/ảnh trong thư viện là bản hiện hành; chưa tự đồng bộ vào Google Docs.

> **ARCH-REFINE-003:** [System Architecture](figures/ARCH-001-system/README.md) là layers/sáu peer service; [Technology Stack](figures/ARCH-016-technology-stack/README.md) chỉ tám nhóm logo/tên; [Deployment Architecture](figures/ARCH-017-target-deployment/README.md) là placement. Không gắn nhãn trạng thái triển khai/task/checkpoint trên canvas. Trạng thái và giới hạn runtime ở README/registry/review; việc bỏ nhãn không xác nhận AWS đã triển khai.
