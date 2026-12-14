# Sổ yêu cầu báo cáo NexEdu

## RPT-045 — Đồng bộ toàn báo cáo sau triển khai, 14/12/2026

Người dùng yêu cầu sửa các phần còn lệch với repo sau triển khai, ngoại trừ phân công công việc. Giữ nguyên mục 1.8, Bảng 1.1, Phụ lục 2 và các ô phân công trong kế hoạch, nhật ký. Người dùng đã làm mới mục lục Google Docs hai lần. Khi dàn trang lại cần đối chiếu cả số trang ghi trực tiếp trong danh mục hình và bảng.

## RPT-044 — Đối chiếu Chương 5 sau triển khai, 14/12/2026

Người dùng yêu cầu rà soát và chỉnh trực tiếp Chương 5 của REPORT_NEXEDU theo repo sau triển khai. Đối chiếu kết luận, giới hạn và hướng nâng cao chất lượng với kết quả thực nghiệm ở Chương 4. Giữ riêng kết quả kiểm tra trên máy chủ và kết quả trong môi trường phát triển.

## RPT-043 — Đối chiếu Chương 4 sau triển khai, 14/12/2026

Người dùng yêu cầu rà soát và sửa trực tiếp Chương 4 của REPORT_NEXEDU sau triển khai. Giữ kết quả thực nghiệm theo nguồn, môi trường và ngày quan sát. Phân biệt giao diện phát triển ngày 07/12 với các kiểm tra khi phát hành ngày 13/12.

## RPT-042 — Đối chiếu Chương 3 sau triển khai, 14/12/2026

Người dùng yêu cầu kiểm tra và sửa trực tiếp Chương 3 của REPORT_NEXEDU theo repo hiện hành sau triển khai. Giữ số thứ tự của 25 ca sử dụng và đồng bộ các mục liên quan trong danh mục. Các mô tả thiết kế dựa vào mã nguồn, nhận định vận hành dựa vào biên bản triển khai.

## RPT-041 — Đồng bộ mục 4.6 và 5.3, 14/12/2026

Người dùng mở rộng RPT-040 để cập nhật hai mục theo thực tế triển khai. Phân biệt kiểm tra truy cập sau phát hành với thực nghiệm phát triển và khôi phục thử từng cơ sở dữ liệu với khôi phục toàn hệ thống.

## RPT-040 — Rà soát Chương 1 và 2 sau triển khai, 14/12/2026

Người dùng xác nhận NexEdu đã triển khai và yêu cầu kiểm tra, sửa trực tiếp hai chương đầu của REPORT_NEXEDU. Theo phản hồi trong phiên, giữ nguyên Bảng 1.1, không bổ sung phân công. Phạm vi không bao gồm các chương sau.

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
