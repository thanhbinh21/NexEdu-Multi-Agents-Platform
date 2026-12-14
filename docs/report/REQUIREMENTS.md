# Sổ yêu cầu báo cáo NexEdu

## RPT-037-FINAL — Nghiệm thu báo cáo khởi nghiệp, 15/12/2026

PO giao ngày 14/12/2026, tiếp tục ngày 15/12/2026. Chỉ chỉnh [Google Docs gốc](https://docs.google.com/document/d/15AijaR6hkIy2FMQli1kS7tB5-kOnf5iIPhhjePOQsYg/edit?tab=t.0), tab `t.0`, một người ghi. Cho phép dùng Chrome để cập nhật mục lục native, xuất PDF và chuyển đúng tám PNG tạm đã xác minh vào thùng rác. Giữ hướng kinh doanh, mô hình 24 tháng và tài sản gốc. Không sửa khóa luận, slide, video, mã nguồn, cấu hình hoặc Production.

Đã kiểm tra bản xuất cuối theo [hồ sơ nghiệm thu](research/startup-final-verification.json). Bìa không đánh số, trang in 1–43 dùng Times New Roman 10 pt đen. Mục lục 52/52, danh mục bảng 21/21 và danh mục hình 8/8 khớp PDF. Hai danh mục là văn bản có số trang đã đối chiếu. Nếu thay đổi bố cục sau bàn giao, cần đối chiếu lại hai danh mục và làm mới mục lục. Checkpoint RPT-037 ngày 08/12 và các tệp QA 36 trang chỉ còn giá trị lịch sử.

## RPT-044 — Final Cover & Production UI Enhancement, 14/12/2026

Sau RPT-043, PO yêu cầu hoàn thiện hai trang bìa (tiếng Việt & tiếng Anh) cân đối, đúng chuẩn IUH (không thiết kế lại mẫu, không đổi tên đề tài) và mở rộng minh họa giao diện thực tế tại Chương 4 (`>= 20` màn hình) bằng cách truy cập **READ-ONLY** hệ thống Production `https://nexedu.click` với ba tài khoản mẫu Learner / Creator / Admin từ ENV (tuyệt đối không phát sinh dữ liệu, AI call, giao dịch mới và không lộ email/credentials/secret), đồng thời khắc phục 3 lỗi `[P2]/[P3]` còn lại từ RPT-043 và đồng bộ mục lục/danh mục theo PDF thực tế.

Đã hoàn thành trực tiếp trên Google Docs gốc (`rev AHj4eMSSjsNZJ6...`, `version=855`): tối ưu Bìa 1 & Bìa 2 vừa khít 1 trang/bìa, thu thập và tích hợp **24 màn hình Production sạch** (Learner 7, Creator 8, Admin 9 -> **7 hình thay thế + 17 hình mới = 45 hình Chương 4 / 113 hình toàn văn**), sửa dứt điểm 3 lỗi nhỏ RPT-043 và tham chiếu chéo `Hình 4.45` ở Chương 3, làm mới mục lục native và kiểm chứng PDF `262` trang (`0` sai lệch `198/198` TOC, `113/113` hình, `76/76` bảng). Review độc lập xác nhận **Ready to Print & Submit — YES** ([rpt044-final-verification.json](research/rpt044-final-verification.json)).

## RPT-043 — Final Report Completion & Acceptance, 14/12/2026

PO phê duyệt nghiệm thu hoàn thiện trực tiếp bản Google Docs gốc `1DJpZwsBv0-CHLFo4qrkfCbpdwR3iESKZT0o7VuqmmwA` (`tabId: t.0`) để đạt trạng thái **Ready to Print & Submit**, kết hợp Docs API, Chrome Visual QA và PDF Visual QA.

Các quyết định chốt cuối của PO được giữ nguyên và đã hoàn thành: (1) chèn Overall System ERD từ `docs/report/figures/ERD-017-overall-system/ERD_OVERVIEW.png` làm `Hình 3.57` và dịch `3.58–3.67`; (2) giữ nguyên hai ERD Catalog (`Hình 3.59`) và Platform (`Hình 3.63`) ở trạng thái **Deferred by PO**; (3) chấp nhận ảnh Development cho Creator (`§4.3.5`) và AI (`§4.3.6`); (4) cho phép bỏ qua ảnh kết quả đánh giá học viên (`§4.3.4`); (5) giữ nguyên cấu trúc Phụ lục 3 (`Bảng PL3.1`). Đã hoàn tất làm mới mục lục native, đồng bộ `0` sai lệch `198` đề mục TOC / `96` hình / `76` bảng trên PDF 247 trang và nghiệm thu review độc lập (`rpt043-final-verification.json`).

## RPT-042 — Report Quality Refinement, 14/12/2026 (Lịch sử)

PO xác nhận có thể dùng lịch sử đã lưu của học viên, nhà sáng tạo và quản trị viên. Ưu tiên giao diện có dữ liệu sẵn, không cần nhập mới. Phân biệt nguồn và ngày quan sát của từng ảnh.

PO yêu cầu mô hình logic sáu miền có cạnh xuyên miền và chú giải thay DBML RPT-041. Không chèn tổng quan, Catalog và Platform Deferred by PO. Rà soát diễn đạt, hình, đoạn và bảng toàn văn. Dùng icon cho kiến trúc, đơn sắc cho mô hình logic. Mở rộng ảnh giao diện thành công theo vai trò, tối thiểu hóa dữ liệu cá nhân và giữ bằng chứng thất bại trong thực nghiệm. Chỉ khảo sát Production an toàn, không ghi nghiệp vụ, không gọi nhà cung cấp hay thanh toán. Điền hai cột PL3 theo trách nhiệm tổng quát đã xác nhận ở RPT-041, không suy lịch sử thực hiện. Duy trì một Master Plan, ghi Docs gốc, kiểm định dạng sau khi chốt hình, review độc lập.

## RPT-041 — PO yêu cầu rà soát và triển khai lại 14/12/2026

Giữ một Master Plan, cập nhật trước ghi và theo từng phần. Gỡ ERD tổng quan khỏi Docs, chỉ bàn giao DBML chọn lọc sáu nhóm để PO tự bố trí. Catalog và Platform Deferred by PO. Dùng detailed-system-architecture-v1.drawio, đổi minh họa cache, rà dữ liệu, sự kiện, AI và tác vụ nền theo mã và slide. Bảo toàn Use Case. Kiểm ảnh thực, nguồn, riêng tư, chạy khảo sát chỉ đọc với tài khoản Production được xác minh. Rà thuộc tính từng vùng mục lục, danh mục và báo cáo, kiểm duyệt độc lập.

Phân công PO xác nhận ở mức nhóm việc. Nguyễn Thanh Bình phụ trách kiến trúc, mô hình và quản lý dữ liệu, chức năng học tập cốt lõi, AI đa tác tử, tích hợp và xử lý kỹ thuật. Nguyễn Minh Du phụ trách nghiệp vụ nhà sáng tạo, Creator Studio, xây dựng và quản lý khóa học, trang giới thiệu, tương tác và giải đáp, thanh toán, doanh thu và chi trả. Trình bày cân đối, không suy tỷ lệ, giữ mẫu tuần khi chưa có quy định khác.

## RPT-040 — PO phê duyệt triển khai toàn bộ A–I, 14/12/2026

PO phê duyệt Final Thesis Report Refinement Master Plan và giao thực hiện liên tục A–I, tuần tự từng phần lớn, không hỏi xác nhận lại giữa các phần. Google Docs gốc `1DJpZwsBv0-CHLFo4qrkfCbpdwR3iESKZT0o7VuqmmwA`, tab `t.0` là đích duy nhất. Main điều phối và ghi tuần tự; GPT-6 Luna xHigh ưu tiên soạn thảo và review độc lập. Phê duyệt này thay yêu cầu chờ giao từng phần trong ghi chép lập kế hoạch. Giữ các giới hạn an toàn, không sửa source/credentials/quyền chia sẻ, không thao tác Production nhạy cảm, không tạo báo cáo thay thế. Ghi các mục thiếu căn cứ/quyền/quyết định vào **Pending PO Actions & Blockers** trong Master Plan và tiếp tục phần độc lập. Không nghiệm thu hạng mục chưa kiểm chứng; báo cáo cuối bằng tiếng Việt tách hoàn thành, chưa hoàn thành, việc PO cần xử lý và mức sẵn sàng nộp.

## RPT-040 — Rà soát khóa luận và lập kế hoạch, 14/12/2026

PO yêu cầu [Master Plan](documents/nexedu-main/FINAL-THESIS-REPORT-REFINEMENT-MASTER-PLAN.md) cho DOC-001. Chỉ audit và lập kế hoạch. Sau khi duyệt, đợi yêu cầu thực hiện từng phần trên Docs gốc. Không bản sao, không xuất DOCX/PDF, không sửa Docs, slide, hình, mã hay truy cập Production trong đợt này.

Áp dụng trạng thái sản phẩm cuối cùng từ mã và nexedu.click cho mọi phần, kể cả phụ lục, chú thích và nguồn. Bỏ lịch sử phát triển, nhật ký triển khai, mã commit, đường dẫn, tên tài liệu nội bộ, công cụ và nhãn phiên bản dự án. Giữ điều kiện đo, kết quả bất lợi và giới hạn kiểm chứng. Chỉ chỉnh điểm có căn cứ. Bảo toàn mẫu và văn phong học thuật liền mạch, cấu trúc, đánh số và chuẩn trích dẫn. Sau nội dung kiểm toàn bộ định dạng, sau đó cập nhật danh mục và tham chiếu, cuối cùng duyệt lại toàn văn.

Không vẽ lại bất kỳ Use Case nào. Chỉ xét sửa Activity/Sequence khi chứng minh sai lệch nghiêm trọng, kế thừa mẫu. Chọn sơ đồ kiến trúc chi tiết theo hệ thống chốt, không chọn theo số phiên bản. Ưu tiên tài sản hiện có. Lập kế hoạch ERD tổng quan sáu miền, phân biệt FK nội bộ với tham chiếu logic. Ảnh thực tế sau phê duyệt dùng ba tài khoản đúng vai trò từ ENV, bảo vệ riêng tư. Ghi dữ liệu Production, thanh toán và gọi nhà cung cấp AI cần phép riêng.

Chờ tác giả xác nhận phân công thực tế, cách giữ biểu mẫu Phụ lục 3 nếu trường bắt buộc và thông tin nhận diện phải có trên bản nộp. Xem các quyết định và tiêu chí ở cuối kế hoạch.

## Slide bảo vệ NexEdu — 14/12/2026

Theo yêu cầu trực tiếp của PO, chỉnh trên Google Slides chính thức, giữ sáu phần và mẫu IUH, không có phụ lục. Giữ sơ đồ kiến trúc chi tiết trang 07 để trình diễn dự án. Tên đề tài là “A Roadmap-Based Learning Platform with Multi-Agent AI and a Microservices Architecture”. Nội dung tiếng Anh, ghi chú giải thích bằng tiếng Việt. Phần năm dẫn vào video tối đa 10 phút. Trang cuối có QR và liên kết trực tiếp đến https://nexedu.click, kiểm tra cả trên Slides và PDF.

## Slide báo cáo dự án — 13/12/2026 (lịch sử)

Người dùng xác nhận [Slide_Nexedu](https://docs.google.com/presentation/d/1wceOlIqMud-hZeDJkkffS9yPf8TIaEl10DvUGzvxrWg/edit?slide=id.p3#slide=id.p3) là tệp Google Slides để hoàn thiện bài trình bày báo cáo dự án NexEdu.

Người dùng chốt 26 trang chính và 10 trang phụ lục A–J. Sáu phần bắt đầu tại 03 Project Overview, 06 System Architecture and Technologies, 09 Key Technical Solutions, 14 Multi-Agent AI System, 19 System Implementation and Demonstration và 20 Results, Evaluation and Future Work. Trang 19 dẫn vào demo trực tiếp, sau đó quay lại trang 20. Các trang giao diện nằm trong phụ lục sau trang cảm ơn.

Giữ theme IUH, tiêu đề tiếng Anh và “Team 086”. Tính trang bìa là 01, ẩn số trên bìa. Giữ nội dung 03–05. Các trang 10, 11, 13, 17 và 23 chỉ có khung và tiêu đề. Người dùng sẽ duyệt lần lượt nội dung, sơ đồ, ảnh và bản dịch tiếng Việt trong Speaker Notes ở các bước sau.

## Use Case tổng quát — 12/12/2026

Cập nhật trực tiếp [nguồn draw.io](figures/USECASE_ALL/nexedu-usecase.drawio) trên một trang với 30–40 mục tiêu nghiệp vụ đã triển khai. Đối chiếu quyền, nhà cung cấp và quan hệ UML với mã nguồn và ADR. Kiểm tra bản render trước khi bàn giao. Phạm vi chỉ gồm sơ đồ cục bộ, chưa chèn vào Google Docs.

## Quyết định PO — SSRC CLOSED BY PO, 11/12/2026

SSRC chính thức **CLOSED BY PO**. Dừng nghiên cứu, phát triển, mở rộng và backlog SSRC, gồm các đề xuất case LIVE/demo còn chờ ở RPT-038/039; không tự mở lại hoặc bổ sung slide/ảnh/thực nghiệm để lấp hạn chế cũ. Giữ nguyên bài báo, deck, phương pháp, số liệu, kết quả bất lợi và evidence lịch sử. Các checkpoint bên dưới ghi công việc đã diễn ra, không cấp quyền tiếp tục. Chưa chỉnh tài liệu Google Docs/Slides trong lượt đóng này; quyết định quản lý được ghi tại repository.

PO yêu cầu review/commit `deploy`, đồng bộ baseline đã triển khai về `binhdevk4`, regression và tiếp tục phát triển NexEdu trên `binhdevk4` theo từng task. Chỉ đồng bộ ngược `deploy` và triển khai Production khi PO yêu cầu. [Policy hiện hành](../../AGENT-POLICY.md#po-closure-and-branch-direction--2026-12-11).

## RPT-039 — SSRC-II-2026: final scientific refinement, 10/12/2026

PO yêu cầu EXECUTE NOW trên deck SSRC-II-597 hiện hành: bảo toàn flow năm phần, template/background/font/trang trí và kiến trúc; bỏ lịch sử nội bộ trên slide/notes; bổ sung related work đã kiểm nguồn, giá trị/đóng góp, ma trận neo×sáu điều kiện và V_raw/V_eff ngay sau slide16, bốn nhóm kết luận, hạn chế trước tham khảo, đủ13 nguồn theo số của PDF chính thức. Không sửa manuscript/source, chạy lại thực nghiệm hoặc chốt LIVE cases trước khi PO kiểm production hotfix. Ưu tiên native tables/text, speaker notes cho giải thích dài; footer Nhóm | ID: 597, phân trang31–32. Phương pháp/số liệu/đối chứng/hiệu chỉnh hậu nghiệm/kết quả bất lợi được giữ.

Kế hoạch thực thi: đối chiếu PDF chính thức MụcIII.A–D và bibliography13 mục (không lấy mọi entry chưa được dẫn trong .bib); giữ slide16/Φ, native matrix giả định PG17/18, giữ hai nhóm hội tụ trên slide12 và thêm tầng giá trị; hai trang tham khảo để đọc được. Ghi theo revision guard; readback toàn bộ notes/citation/số liệu, so protected template/architecture, kiểm từng slide từ PDF render. Tài sản QA ở research/ssrc-final; deck native vẫn là bản đích duy nhất.

Đã hoàn tất phạm vi chỉnh sửa, revision `aYGVOq0Wp6FA2A`: 32 slide/32 notes, ba bảng native ở17, hạn chế29, 13 nguồn30–31. Self-check giữ86 ảnh/template và nguyên nội dung Φ/guard/reducer/thiết kế/số liệu; không còn lịch sử nội bộ hoặc URL dài trên canvas. Đã xem toàn bộ32 trang render và các slide thay đổi ở kích thước lớn. Review khoa học độc lập xác nhận không có lỗi đáng kể; hai caveat ma trận hiển thị và notes đã bỏ lời dặn biên tập/hotfix. Minor giữ nguyên theo phạm vi: ô ảnh artifact NexEdu trang26 còn trống; chưa có ảnh/LIVE mới được kiểm chứng. Chờ PO kiểm production hotfix để chốt case LIVE; không gọi provider, chạy lại thực nghiệm hoặc sửa manuscript/source.

## RPT-038 — SSRC ID 597: sơ đồ kiến trúc slide 05–07, 10/12/2026

**Hiệu chỉnh của PO sau bản dựng:** ba sơ đồ còn quá rối; giảm khoảng 30% chữ và giữ mỗi hình một nhiệm vụ: tổng quan kiến trúc hệ thống, tổng quát AI, kiến trúc Knowledge Analyst. Chuyển chi tiết xử lý/implementation sang bản report detail; tiếp tục giữ template và đúng 29 slide.

Đã thực hiện hiệu chỉnh tại revision `5TkAX8_KIs_jcA`: lượng chữ giảm 28,8% / 31,3% / 34,6% trên ba hình. Giữ nguyên các bản report detail; readback 29 slide và các thành phần được bảo toàn khớp bản trước. Tiêu đề 06/07 đổi theo nhiệm vụ mới. Luna High kiểm lại ngữ nghĩa và PDF cuối, không có lỗi chặn.

PO giao thực thi ngay ba sơ đồ theo source hiện hành trên `binhdevk4`: tổng thể NexEdu; AI Agent chi tiết; Knowledge Analyst processing. Phong cách Excalidraw kỹ thuật, nền trắng, pastel, nét tay nhẹ, logo chuẩn và connector vuông góc. Ảnh tham chiếu không đính kèm trong phiên; áp dụng yêu cầu phong cách bằng văn bản. Không sửa source sản phẩm, phương pháp khoa học hoặc chạy lại thực nghiệm.

Đích: [SSRC-II-597](https://docs.google.com/presentation/d/1W6F_7uaupFxDBAKqSn3JKrMw2BjPORvuRl3aP58eFrU/edit), giữ 29 slide. Chỉ thay sơ đồ 05–07; bảo toàn background, template, trang trí, logo, footer Nhóm | ID: 597, số trang và các slide khác. Nguồn canonical 11 trang Draw.io và sáu cặp SVG/PNG 3840 px ở `figures/ARCH-020-ssrc-processing-views/`. Ba bản chi tiết bổ sung phục vụ báo cáo, không thêm slide. Sơ đồ trên Slides là ảnh; nguồn kỹ thuật chỉnh sửa bằng Draw.io.

Đã đồng bộ revision `8SNrFp6hYz6v5w`; readback xác nhận 26 slide còn lại và các đối tượng được bảo toàn trên 05–07 khớp baseline, đúng 29 trang/thứ tự. GPT-6 Luna High review source và visual QA ba slide cuối không còn lỗi nghiêm trọng. Sơ đồ phân biệt LLM/code, progress sớm/artifact join, quyền Catalog/Learning/AI và nhánh verifier có điều kiện. README, SOURCE-REVIEW và manifest lưu bằng chứng. Bản chi tiết chưa nghiệm thu in A4.

## RPT-037 — Báo cáo khởi nghiệp độc lập, 08/12/2026

PO tiếp tục giao hoàn thiện trực tiếp đến trạng thái sẵn sàng nộp: dùng toàn bộ nội dung đã chuẩn bị, xử lý mọi placeholder, review độc lập Luna High, chuẩn hóa A4/TNR/bảng native/header/footer/số trang/mục lục, xuất PDF và kiểm toàn bộ từng trang. Không hỏi lại hoặc lập master plan mới; tuyệt đối giữ khóa luận gốc, Phụ lục 4 và source NexEdu. Chỉ xác nhận SUBMIT-READY sau kiểm chứng; nếu plugin thiếu khả năng native thì ghi đúng blocker và thao tác thủ công tối thiểu.

Đích duy nhất được phép ghi: Google Docs `15AijaR6hkIy2FMQli1kS7tB5-kOnf5iIPhhjePOQsYg`, tab t.0. PO giao tự quyết cấu trúc/nội dung/độ dài, nghiên cứu web/source/khóa luận và Phụ lục 4 chỉ đọc, hoàn thiện trực tiếp toàn Mini Report: thị trường, sản phẩm, BMC/SWOT, giá/kênh, tổ chức, tài chính/dòng tiền/hòa vốn, lộ trình, pháp lý/rủi ro và nguồn. Giữ thông tin bìa hiện tại; chưa đọc được bìa thì không tự tạo tên/MSSV. Phân biệt hiện thực/đề xuất/giả định; không tạo khảo sát hoặc doanh thu thật. Lưu nguồn hình tại kho báo cáo; Plugin ghi có revision guard/readback, cho phép xuất render QA. Không sửa khóa luận gốc/Phụ lục 4/source hoặc triển khai feature. Luna High được ưu tiên nghiên cứu/review; main ghi Docs để tránh xung đột.

Trở ngại truy cập ban đầu đã giải quyết sau khi PO trả lời “Ok, check lại xem”: plugin đọc được tài liệu KHOINGHIEP_NEXEDDU và bìa hiện hành. Bảo toàn hai positioned objects, toàn bộ thông tin bìa (Nguyễn Thanh Bình 00000000; Nguyễn Minh Du 00000000; TS. Nguyễn Trọng Tiến), nội dung mới bắt đầu sau bìa. Chọn báo cáo chiến lược có kiểm chứng thay hồ sơ gọi vốn giả định traction: so sánh marketplace, thuê bao và B2B; ưu tiên pilot có kiểm soát, mô hình tài chính tách GMV/doanh thu/Creator payable/tiền mặt. Main ghi duy nhất, nghiên cứu ba lane độc lập thị trường/sản phẩm/tài chính, kiểm số học và render trước bàn giao.

## RPT-033 — Chất lượng học thuật và triển khai, 07/12/2026

PO giao chỉnh trực tiếp toàn báo cáo: header bảng #F0F0F0, caption dữ liệu tiếng Việt và nhãn đậm; bổ sung công nghệ/kỹ thuật, kiến trúc mới và ba nghiệp vụ AI; giữ ERD/UC/Activity/Sequence đã tốt. Tinh giản 50 đặc tả xuống nhóm cốt lõi, tóm lược dữ liệu hỗ trợ, không sửa source/schema/DB. Mở rộng thực nghiệm theo vai trò và thêm4.6 bằng chứng triển khai; không biến Development hoặc thiết kế AWS thành production. Viết lạiCh5 khoảng1.500–2.000 từ nếu phù hợp, chỉ nâng chất lượng chức năng hiện hữu; rà nguồn/phụ lụcAF, bỏ nhật ký/lệnh developer không cần thiết. Không implementation plan/feature mới, browser sửaDocs, production deployment hay sensitive config. Cho phép screenshot ứng dụng và review Luna High; main là writerDocs duy nhất. Native refresh ngoài plugin giao thủ công.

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

## RPT-034 — Round 4: hoàn thiện học thuật toàn báo cáo, 08/12/2026

PO cho phép chỉnh trực tiếp tài liệu hiện hành, giữ thành quả round trước, không phát triển feature. Đọc lại đầy đủ mẫu; hoàn thiện phần đầu/Ch1/Ch5, sửa Heading sai, chuẩn hóa chữ đen trừ URL tham khảo xanh, giữ header bảng xám. Bỏ Mục lục phụ lục riêng. Bổ sung header/footer theo mẫu và bảo toàn ngoại lệ; phần native ngoài plugin ghi bàn giao. Giữ 28 đặc tả và UC/Activity/Sequence/ERD đạt yêu cầu; bổ sung ba luồng AI bằng tài sản phù hợp. Mở rộng kế hoạch/kết quả test theo bằng chứng thật, giữ FAIL/skipped và ranh giới Development/AWS thiết kế. Phụ lục đổi thành 1 Kế hoạch, 2 Phân công Thành viên 1/2, 3 Nhật ký có mốc thật và dự thảo cần xác nhận, 4 Kế hoạch khởi nghiệp chi tiết; số tài chính giả định ghi rõ. Kiểm 29 nguồn, chia Việt/Anh, hyperlink thật và ngày truy cập có căn cứ 01–08/12. Main duy nhất ghi Docs có revision guard; Luna High nghiên cứu/review chỉ đọc. Không browser sửa Docs, giao dịch thật, đổi credentials, provider ngoài quyền hay production deploy. Render plugin QA được phép nếu hỗ trợ.

## RPT-035 — Khôi phục định dạng và nghiệm thu in, 08/12/2026

PO yêu cầu giữ nội dung/cấu trúc, khôi phục đậm Heading1–6 và tiêu đề bảng, chuẩn hóa Named Styles, header/footer trái/phải native TNR nghiêng không chuỗi space; đồng bộ danh mục/caption/link/số trang, kiểm trực quan từng trang render. Main ghi Docs; không browser sửa Docs. Khả năng API phải kiểm bằng reference hiện hành; tabStops read-only và không có request updateNamedStyles/refreshTOC/caption không được giả nhận đã hoàn thành. Tiếp tục sửa mọi phần API hỗ trợ và ghi rõ thao tác native còn thiếu nếu thực sự bị giới hạn.

## RPT-036 — Final proofreading và print readiness, 08/12/2026

PO yêu cầu giữ nội dung/cấu trúc hiện hành và4phụ lục; viết Lời cảm ơn trang trọng xưng chúng em, đúng1trangA4, chữ ký/tên hai tác giả cuối trang không ép bằng dòngtrống. Hình3.1 do PO bổ sung được giữ nguyên object/nội dung, chỉ căn kích thước/vị trí/caption. Soát lỗi chữ và nội dung trong bảng, bỏ văn phong bàn giao; giữ ô phâncông/nhật ký chưaxácnhận. Không thêm sơ đồAI/UI/bảng, không thay số liệu/kết quả thựcnghiệm/deployment. Plugin chỉnh Docs duy nhất; renderkiểm tổngthể từngtrang. Ghi đúng manual steps ngoàiAPI, không workaround saicấu trúc và không masterplan mới.
