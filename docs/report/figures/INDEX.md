# Danh mục hình báo cáo

## ILL-001 — Hình minh họa cho trang mở đầu cụm Slides, 08/12/2026

Sáu SVG nguồn và PNG dùng trên sáu trang mở đầu đã đồng bộ vào deck gốc. Ảnh nền tham chiếu và sáu PNG minh họa được đặt theo manifest docs/report/documents/nexedu-slides/section-openers.json; readback và thumbnail đã xác nhận tại revision `LdnLHakxk3IY-A`. Nguồn, render và cách sử dụng ghi tại ILL-001-section-openers/README.md.

## Slides bảo vệ — đã đồng bộ ảnh và ERD

Đã chèn ảnh vào [deck gốc](https://docs.google.com/presentation/d/1wceOlIqMud-hZeDJkkffS9yPf8TIaEl10DvUGzvxrWg/edit). UI-001 dùng ở trang13–20; tên slide `nexedu_slide_13`…`nexedu_slide_20`, image IDs theo `nexedu_s<N>_e4` và `nexedu_s<N>_image2` cho ảnh thứ hai ở15/16/17/18. [Manifest file/caption](UI-001-slide-screens/README.md). Đã lấy ảnh gốc1440×1000 và deployment3840×2160; giữ tỷ lệ và xem bản render cuối.

ERD-016: [Learning trích6bảng/5FK](ERD-016-learning-slide/README.md), chèn trang12, object `nexedu_s12_e4`. Thuộc tính/quan hệ đối chiếu DBML; validator draw.io0lỗi/0cảnh báo, đã kiểm PNG và slide. Có nhãn trích lược; không FK xuyên service. AWS vẫn ghi thiết kế, ảnh AI vẫn là kết quả đã lưu. Các ghi chép chưa chèn phía dưới là lịch sử.

## UI-001 — Ảnh nguồn Slides bảo vệ, 07/12/2026

[Danh mục15ảnh](UI-001-slide-screens/README.md):14ảnh phần tử ảnh từ REPORT_NEXEDU (ERD Learning, giao diện4.1–4.4/4.6–4.14) và homepage chụp từ runtime hiện tại. [Mapping trang12–25](../documents/nexedu-slides/CONTINUATION.md). Chỉ lấy ảnh theo quyền người dùng, không xuất/sửa bản luận văn. **Chưa chèn Google Slides**, chưa có object ID/QA output. ERD Learning toàn hình chưa đạt độ đọc khi đặt trong slide; cần bản trích phù hợp. AWS là thiết kế, ảnh AI là kết quả đã lưu.

## UC-001 — Gộp actor tài khoản, 07/12/2026

Đã gộp ba hình Người dùng có tài khoản về một actor trên cùng tệp Drive, chuyển đủ association và giữ ba generalization/35 include xác thực. Không đổi các use case hoặc quan hệ nghiệp vụ. PNG/SVG cập nhật native. Cấu trúc 0 lỗi, 0 chồng hình, 0 đường xuyên hình; còn 31 cảnh báo đường giao nhau do đường nối dài. Các ghi chép actor tài khoản lặp bên dưới là lịch sử.

## UC-001 — Khôi phục include Đăng nhập theo PO, 07/12/2026

Đã khôi phục 35 include tới Đăng nhập trong cùng tệp Drive. Hiện 53 use case/104 quan hệ: 43 include, 5 extend, 3 generalization, 53 association. Giữ các quan hệ nghiệp vụ mới; ghi rõ kiểm tra/tái sử dụng phiên trong hình. Nguồn và PNG/SVG cùng đường dẫn được cập nhật. Kiểm cấu trúc 0 lỗi; 0 chồng hình, 0 đường xuyên hình, còn 10 cảnh báo giao đường. Các mô tả bỏ include bên dưới là lịch sử.

## UC-001 — Sửa trực tiếp sơ đồ Drive, 07/12/2026

[Tệp Drive hiện hành](https://app.diagrams.net/#G1GvbEY5UyUwE5PAU69g71ntMLhD827U6R), [nguồn local](UC-001-nexedu-overview/nexedu-usecase.drawio), [PNG](UC-001-nexedu-overview/nexedu-usecase.png) và [quy tắc quan hệ](UC-001-nexedu-overview/README.md). Giữ 40 ID gốc, tổng 53 use case; bảy vai trò, 3 generalization/8 include/5 extend/53 association. Các hình actor cùng tên tham chiếu cùng vai trò. Chuẩn hóa động từ, bỏ include về Đăng nhập, sửa đường rời và bổ sung thực hành/chứng nhận. Xuất PNG/SVG native; 0 lỗi cấu trúc/0 chồng hình/0 đường xuyên hình, còn 10 cảnh báo đường giao nhau. Đọc lại Drive và đối chiếu chính xác nguồn sau ghi; chưa chèn Google Docs. Các mô tả UC-001 cũ bên dưới là lịch sử.

## ERD-015 — DBML tổng hợp theo danh sách 50 bảng, 07/12/2026

[File import dbdiagram](ERD-015-nexedu-combined/nexedu-erd.dbml) và [hướng dẫn](ERD-015-nexedu-combined/README.md). Đúng50bảng trong danh sách mới của người dùng, 836cột, 31FK vật lý và46tham chiếu logic màu cam `LOGICAL_*`; sáuTableGroup. Đối chiếu source schema và DBMLv2 parse PASS; cụm46+2+1+1 được giữ đúng nguồn, không tạo FK giả cho outbox/provider. Chưa import/render trên tài khoản dbdiagram, chưa sửa Docs hoặc database. Bộ này độc lập với82bảng ERD rút gọn lịch sử.

## CLASS-001 — Một sơ đồ lớp tổng hợp, 07/12/2026

Theo yêu cầu mới nhất, [nguồn draw.io một trang](CLASS-001-nexedu/nexedu-class-diagram.drawio) và [ảnh PNG tổng hợp](CLASS-001-nexedu/nexedu-class-diagram.png) thể hiện 40 lớp/interface chính, 48 quan hệ, một thành phần liên thông. Sáu service được nhóm trong cùng hình; năm cạnh HTTP nối Platform→Auth/Catalog/Learning, Payment→Catalog, AI→Learning theo caller/route thực. [Bằng chứng và hướng dẫn](CLASS-001-nexedu/README.md). Đối chiếu TypeScript AST, kiểm tra XML và xuất PNG native; chỉ thay tài sản báo cáo local, chưa chèn Google Docs hoặc commit. Phương án bảy trang ban đầu đã được thay bằng hình này.

## Learning — bỏ cụm 3, kiểm tra cụm 5, 06/12/2026

Theo yêu cầu PO, đã lược `spaced_review_items`, `spaced_review_cohorts`, `spaced_review_attempts` khỏi DBML Learning. Learning hiện **26 bảng**, hai cụm FK **21+5**; tổng sáu ERD **82 bảng**, Platform giữ nguyên. Parse/export và bảo toàn cấu trúc/FK giữ lại PASS. Các số 29 Learning/85 tổng bên dưới là lịch sử trước thay đổi này.

Cụm năm bảng (`practical_tasks`, `practical_submissions`, `practical_reviews`, `practical_disputes`, `mastery_evidence`) chưa bị lược. Kiểm tra tiếp thấy luồng rubric cũ vẫn có caller Web: `apps/web-client/src/app/(creator)/creator/(workspace)/studio/(operations)/reviews/page.tsx:15` hiển thị phần mở rộng “Hàng chờ đánh giá theo rubric”, dòng18 gắn `InstructorPracticalReviewQueue`. Component gọi `getPracticalReviewQueueAction` và `reviewPracticalSubmissionAction` tại dòng53/90; actions ở `app/actions/learning.ts:595,603` gọi API backend. `foundation.controller.ts:387–465` ghi review, cập nhật submission và mastery evidence; endpoints dispute tại470/490/504 vẫn đăng ký. Đây là luồng tương thích/quản lý bài cũ, khác flow `creator_practice_submissions` mới hiển thị chính. Chưa đo traffic hoặc dữ liệu hiện có. PO mới yêu cầu kiểm tra tiếp cụm5, chưa chỉ định bỏ cụm5.


## ERD hiện hành — cụm ít nhất 3 bảng, 06/12/2026

Theo tiêu chí mới, loại bảng đơn và cụm đôi trên năm service ngoài Platform. Hiện Auth12 (cụm12), Catalog20 (14+6), Learning29 (21+5+3), Payment12 (8+4), AI5 (cụm5); Platform7 giữ nguyên. Tổng **85 bảng**, các số lượng bên dưới là lịch sử trước tiêu chí này. File cùng đường dẫn DBML đã sửa; parse/export, cấu trúc giữ lại và tính liên thông PASS. Không thêm FK giả, không thay DB hoặc kết luận bảng bị lược là chết.

## Catalog ERD — bỏ bảng lẻ, 06/12/2026

Catalog lược `instructor_profiles` và `roadmap_catalog_state` khỏi hình vì không có FK: hiện **20 bảng/23 FK**, không bảng đứng độc lập. Tổng bộ ERD hiện hành **106 bảng**; các service khác và Platform giữ nguyên. File cùng đường dẫn đã sửa, parse/export và bảo toàn bảng/FK giữ lại PASS. Các số 22 bảng Catalog và tổng 108/111 bên dưới là lịch sử trước tinh chỉnh này. Không xóa database.

## AI ERD — bỏ bảng lẻ, 06/12/2026

Theo phản hồi ảnh của PO, AI còn **15 bảng**, lược thêm governance config/transcription requests/job outbox vì không có FK trong bản rút gọn. Không còn bảng đứng độc lập; sáu nhóm FK thực được gắn TableGroup. Tổng bộ hiện hành **108 bảng**, Platform vẫn 7; giảm ngoài Platform 47/148 (31,76%). File AI cùng đường dẫn đã sửa, parse/export và bảo toàn 15 FK PASS. Các số 18 bảng AI/111 tổng bên dưới là lịch sử trước tinh chỉnh này.

## ERD nghiệp vụ rút gọn — 06/12/2026

Yêu cầu mới: Platform giữ nguyên 7 bảng; năm service còn lại giảm 148→104 bảng, lược 44 (29,73%). Bộ hiện hành hiển thị **111 bảng**: Auth 15, Catalog 22, Learning 36, Payment 13, AI 18, Platform 7. [File và số liệu hiện hành](DBML-HANDOFF.md), [lý do lược từng bảng](DBML-SELECTION.json). Đã parse/export, so sánh cấu trúc bảng giữ lại và kiểm FK closure; Platform giống từng byte. Tập lược phục vụ bố cục sơ đồ, không thay phân loại active hoặc kết luận bảng có thể xóa. Các đoạn dưới là lịch sử trước khi rút gọn; cùng đường dẫn DBML đã cập nhật. Không thay database hoặc Google Docs.

## DBML active — audit source ngày 06/12/2026

Theo hiệu chỉnh của PO, sáu DBML hiện hành chỉ giữ **155 bảng có đường truy cập từ source đang được đăng ký**: Auth 21, Catalog 32, Learning 52, Payment 18, AI 25, Platform 7. Đã rà đủ 159 model theo Prisma/SQL, module/bootstrap/controller/worker và quan hệ lồng nhau; đối chiếu vị trí bằng chứng và import closure. Loại khỏi ERD ba bảng không có caller hiện hành: `ai_access_grants`, `ai_access_mutations`, `qa_reply_suggestions`. Để riêng một bảng **UNCERTAIN**, `ai_study_session_commands`, vì đường lệnh cần `NEXEDU_UNIFIED_AI_ENABLED=true` và chưa kiểm tra giá trị trong tiến trình đang chạy; không coi đây là bảng chết.

[Bàn giao, file DBML và số liệu từng service](DBML-HANDOFF.md). Mỗi service có `table-usage-audit.json` ghi mục đích, trạng thái và đường source cho từng bảng. Parse/export PostgreSQL PASS cho sáu DBML; các Table/field/index/CHECK/Ref/enum được giữ có cùng ngữ nghĩa với bộ trước lọc. Tổng mới: 155 bảng, 2.198 cột, 117 FK thực. Giữ tên vật lý/cột tương thích; chỉ thay tài sản ERD local, chưa sửa Google Docs hoặc database.

Số 159 ở các ghi chép trước là tổng model trong schema, không phải số bảng active. Các mục dưới giữ kết quả trước khi lọc làm lịch sử; file DBML cùng đường dẫn đã được cập nhật sang tập active.

## Lịch sử — DBML đầy đủ của năm service trước khi lọc active, 06/12/2026

Theo yêu cầu tiếp tục sau Auth, mỗi service có một nguồn DBML đầy đủ để PO tự import vào dbdiagram. Bảng/cột dùng tên vật lý từ Prisma và migrations hiện hành; chỉ khai báo FK thực, giữ khóa ghép và ghi chú predicate cho partial UNIQUE thay vì tạo ràng buộc unconditional. Các nguồn này mô tả toàn service, không thay các hình chọn lọc trong lịch sử.

| Mã | Service / nguồn DBML | Bảng | Cột | Enum | FK |
| --- | --- | ---: | ---: | ---: | ---: |
| ERD-010 | [Catalog](ERD-010-catalog/catalog-service.dbml) | 32 | 439 | 6 | 30 |
| ERD-011 | [Learning](ERD-011-learning/learning-service.dbml) | 53 | 665 | 7 | 40 |
| ERD-012 | [AI](ERD-012-ai/ai-service.dbml) | 26 | 500 | 3 | 19 |
| ERD-013 | [Payment](ERD-013-payment/payment-service.dbml) | 18 | 255 | 6 | 11 |
| ERD-014 | [Platform](ERD-014-platform/platform-service.dbml) | 7 | 82 | 10 | 1 |

Kiểm chứng local bằng `@dbml/core` 13.1.0: parse DBML v2 và export PostgreSQL; đối chiếu 136 bảng/1.941 cột về tên, kiểu, NULL/default, enum, PK/UNIQUE/index và 101 FK theo Prisma/migrations. Đã kiểm tên index/FK trong SQL và so sánh nguyên biểu thức 7 CHECK Catalog, 12 CHECK Learning và 19 CHECK AI với migration cuối cùng; các bảng Career AI đã bị drop không xuất hiện. Learning có một khác biệt nguồn được ghi rõ: index Prisma của `questions` thêm `creator_path_revision`, migration hiện hành chỉ có `(creator_path_id, state, last_activity_at DESC)`; DBML giữ index theo migration, không thêm index vật lý chưa có migration.

Trạng thái `LOCAL_ONLY`: chưa render PNG hoặc chỉnh Google Docs. Bộ này cộng với [Auth](ERD-001-auth/auth-service.dbml) đủ sáu owner service.

## Lịch sử — ERD-001 Auth DBML trước khi lọc active, 06/12/2026

Nguồn import dbdiagram hiện hành: [auth-service.dbml](ERD-001-auth/auth-service.dbml). Toàn bộ Auth service: 23 bảng, 298 cột, 13 enum, 19 FK thực; không thêm FK cho ID logic. Đối chiếu Prisma và hai migrations (`0_baseline`, `202611280001_ai_access_grants`), giữ CHECK, expression index và ghi chú partial UNIQUE. Đã kiểm cú pháp bằng `@dbml/cli dbml2sql --postgres` và kiểm coverage/nullability theo Prisma. Trạng thái `LOCAL_ONLY`: PO tự import/render, chưa sinh PNG hoặc sửa Google Docs. Bản DBML này không thay các hình draw.io lịch sử.


## SSRC-030 — Scientific method/integration figures

Thiết kế lại tại nguồn canonical SSRC: [Figure 1](../../research/ssrc-2026/manuscript-v2/assets/criterion-verification-pipeline.drawio) và [Figure 2](../../research/ssrc-2026/manuscript-v2/assets/nexedu-advisor-capture-boundary.drawio). Hình 1 giải thích request–packet–LLM–sáu điều kiện–ma trận–quyết định; Hình 2 là ranh giới luồng đã đánh giá, hạ tầng độ bền và khung Unified riêng. Không checkpoint/count/accounting trong hình, không nối Analyst vào verifier. Draw.io exports SVG/PDF/PNG, validator 0 lỗi; kiểm trên PDF9trang. R8 preimages giữ riêng; không chèn/sửa Docs luận văn.

## SSRC-029 — R8 editorial figure labels, 04/12/2026

Giữ canonical [Draw.io Figure 2](../../research/ssrc-2026/manuscript-v2/assets/nexedu-advisor-capture-boundary.drawio), topology/geometry/cell IDs không đổi. Nhãn phân biệt “Workflow tại thực nghiệm R6” với bối cảnh NexEdu Unified hiện tại; Knowledge Analyst không phải phương pháp hoặc verifier sáu điều kiện. SVG/PDF cập nhật cùng nguồn, R7 preimage được giữ riêng. Không chèn/sửa hình trong REPORT_NEXEDU.

## SSRC-028 — Hình kiến trúc manuscript, 04/12/2026

Sửa tại nguồn hiện có [nexedu-advisor-capture-boundary.drawio](../../research/ssrc-2026/manuscript-v2/assets/nexedu-advisor-capture-boundary.drawio), xuất [SVG](../../research/ssrc-2026/manuscript-v2/figures/nexedu-advisor-capture-boundary.svg) và [PDF](../../research/ssrc-2026/manuscript-v2/figures/nexedu-advisor-capture-boundary.pdf). Vị trí: manuscript R7, Hình 2 (Section III-D; `fig:architecture`), đã kiểm trên PDF local. Sửa số liệu R5 cũ thành R6 6 captures/12 ô/7 admissions, thêm khung Unified riêng và nêu Analyst không gọi verifier sáu điều kiện. Nguồn audit: [snapshot manifest](../../research/ssrc-2026/study-v2/reports/r7-source-snapshot-20261204/manifest.json). Native draw.io export, structural validator 0 lỗi/cảnh báo; SVG/PNG/PDF đã kiểm trực quan. Không chèn hoặc đồng bộ hình này vào REPORT_NEXEDU; không đổi caption/hình luận văn.

## RPT-030 — DBML ERD theo service, 04/12/2026 — bàn giao nguồn, chưa chèn

Đã tạo đúng 6 nguồn .dbml, mỗi owner một sơ đồ duy nhất, không chia nghiệp vụ hoặc gộp owner. [Bàn giao file, caption Việt và vị trí chèn](DBML-HANDOFF.md). PO tự render/bố trí/xuất/chèn trên dbdiagram.io. Lượt này không sửa Docs, không dùng image generation và không tạo ảnh.

| Mã | Nguồn canonical | Bảng chính + khóa tham chiếu | Trạng thái |
| --- | --- | ---: | --- |
| DBML-001 | [auth-service.dbml](DBML-001-auth/auth-service.dbml) | 5 + 0 | VALIDATED; OWNER RENDER/INSERT |
| DBML-002 | [catalog-service.dbml](DBML-002-catalog/catalog-service.dbml) | 9 + 1 | VALIDATED; OWNER RENDER/INSERT |
| DBML-003 | [learning-service.dbml](DBML-003-learning/learning-service.dbml) | 15 + 3 | VALIDATED; OWNER RENDER/INSERT |
| DBML-004 | [payment-service.dbml](DBML-004-payment/payment-service.dbml) | 9 + 2 | VALIDATED; OWNER RENDER/INSERT |
| DBML-005 | [ai-service.dbml](DBML-005-ai/ai-service.dbml) | 8 + 0 | VALIDATED; OWNER RENDER/INSERT |
| DBML-006 | [platform-service.dbml](DBML-006-platform/platform-service.dbml) | 4 + 0 | VALIDATED; OWNER RENDER/INSERT |

50 bảng chính đầy đủ 836 cột hiện hành và 6 bảng tham chiếu chỉ hiện khóa cùng owner; 37 FK thực, không FK xuyên service. Tên/kiểu/NULL/PK/UNIQUE/FK/actions được kiểm với schema hiện hành, parser và SQL export nội bộ. UNIQUE biểu thức/partial cùng CHECK lưu trong Note; nullability có Note 0..1 khi cần. Source hashes/coverage tại research/rpt030-source-manifest.json; kết quả tại research/rpt030-validation-results.json. Các ERD-001–009 cũ là hình lịch sử, không phải nguồn để gộp/chia lại RPT-030. Chưa đổi số hình hoặc placeholder ERD trong Docs.

## RPT-028 — Registry hình bổ sung hiện hành, 04/12/2026

Đã tạo/render/review/chèn 5 hình vào Docs. [Manifest nguồn, hash, font và validator](../research/rpt028-diagram-manifest.json); [API readback](../research/rpt028-final-api-verification.json); [PDF cuối](../research/rpt028-final-pdf-verification.json). Hình UC 3.2–3.51 giữ nguyên. Số 3.1 và 3.57 (ERD, trước đây 3.54) vẫn trống.

| Hình | Nguồn canonical | Trang PDF |
| --- | --- | ---: |
| 3.53 | [ARCH-007 C4 Container](ARCH-007-c4-containers/ARCH-007-c4-containers.drawio) | 125 |
| 3.55 | [ARCH-004 Redis](ARCH-004-catalog-cache/ARCH-004-catalog-cache.drawio) | 130 |
| 3.56 | [ARCH-006 nhất quán liên miền](ARCH-006-payment-learning-consistency/ARCH-006-payment-learning-consistency.drawio) | 131 |
| 3.58 | [ARCH-008 bằng chứng tri thức](ARCH-008-knowledge-evidence/ARCH-008-knowledge-evidence.drawio) | 151 |
| 3.60 | [ARCH-005 bảo mật](ARCH-005-security-layers/ARCH-005-security-layers.drawio) | 196 |

Ảnh kỹ thuật cũ không vẽ lại: ARCH-001 vẫn 3.52; ARCH-002 đổi 3.53→3.54; ARCH-003 đổi 3.55→3.59; NAV-001 đổi 3.56→3.61. Mọi hình mới có SVG/PNG cùng thư mục. C4 là góc nhìn rút gọn về owner/container; AI chỉ là owner API/DB, không mô tả target Single-Agent. Các bảng RPT-026 dưới đây giữ giá trị lịch sử, số trang cũ không áp dụng revision RPT-028.

## RPT-026 — Registry hiện hành đã xác minh

54 ảnh cuối đã đồng bộ REPORT_NEXEDU; Hình 3.1 và 3.54 giữ trống. Mỗi UC có đúng một Activity và một Sequence, font thực ≥10 pt. [Style chung](../styles/chapter3-diagram-system.md). Object ID, kích thước, hash nguồn/PNG/SVG và kết quả so ảnh PDF ở [manifest cuối](../research/chapter3-final-image-manifest.json); [kiểm tra PDF](../research/chapter3-final-verification.json). Các bảng lịch sử bên dưới đã bị registry này thay thế, không dùng object ID/caption cũ để chèn lại ảnh.

| Hình | Nguồn canonical | Trang PDF cuối | Đồng bộ |
| --- | --- | ---: | --- |
| 3.2 | [ACT-012-registration](ACT-012-registration/ACT-012-registration.drawio) | 41 | API + PDF verified |
| 3.3 | [SEQ-005-registration](SEQ-005-registration/SEQ-005-registration.drawio) | 42 | API + PDF verified |
| 3.4 | [ACT-055](ACT-055-uc02-login-session/ACT-055.drawio) | 45 | API + PDF verified |
| 3.5 | [SEQ-048](SEQ-048-uc02-login-session/SEQ-048.drawio) | 46 | API + PDF verified |
| 3.6 | [ACT-056](ACT-056-uc03-creator-activation/ACT-056.drawio) | 49 | API + PDF verified |
| 3.7 | [SEQ-049](SEQ-049-uc03-creator-activation/SEQ-049.drawio) | 50 | API + PDF verified |
| 3.8 | [ACT-051-discovery](ACT-051-discovery/ACT-051-discovery.drawio) | 52 | API + PDF verified |
| 3.9 | [SEQ-044-discovery](SEQ-044-discovery/SEQ-044-discovery.drawio) | 53 | API + PDF verified |
| 3.10 | [ACT-052-course-review](ACT-052-course-review/ACT-052-course-review.drawio) | 55 | API + PDF verified |
| 3.11 | [SEQ-045-course-review](SEQ-045-course-review/SEQ-045-course-review.drawio) | 56 | API + PDF verified |
| 3.12 | [ACT-053-personal-roadmap](ACT-053-personal-roadmap/ACT-053-personal-roadmap.drawio) | 59 | API + PDF verified |
| 3.13 | [SEQ-046-personal-roadmap](SEQ-046-personal-roadmap/SEQ-046-personal-roadmap.drawio) | 60 | API + PDF verified |
| 3.14 | [ACT-054-career-intelligence](ACT-054-career-intelligence/ACT-054-career-intelligence.drawio) | 62 | API + PDF verified |
| 3.15 | [SEQ-047-career-intelligence](SEQ-047-career-intelligence/SEQ-047-career-intelligence.drawio) | 63 | API + PDF verified |
| 3.16 | [ACT-047-companion-qa](ACT-047-companion-qa/ACT-047-companion-qa.drawio) | 65 | API + PDF verified |
| 3.17 | [SEQ-040-companion-qa](SEQ-040-companion-qa/SEQ-040-companion-qa.drawio) | 66 | API + PDF verified |
| 3.18 | [ACT-048-roadmap-operator](ACT-048-roadmap-operator/ACT-048-roadmap-operator.drawio) | 69 | API + PDF verified |
| 3.19 | [SEQ-041-roadmap-operator](SEQ-041-roadmap-operator/SEQ-041-roadmap-operator.drawio) | 70 | API + PDF verified |
| 3.20 | [ACT-049-technology-research](ACT-049-technology-research/ACT-049-technology-research.drawio) | 73 | API + PDF verified |
| 3.21 | [SEQ-042-technology-research](SEQ-042-technology-research/SEQ-042-technology-research.drawio) | 74 | API + PDF verified |
| 3.22 | [ACT-050-delegated-research](ACT-050-delegated-research/ACT-050-delegated-research.drawio) | 77 | API + PDF verified |
| 3.23 | [SEQ-043-delegated-research](SEQ-043-delegated-research/SEQ-043-delegated-research.drawio) | 78 | API + PDF verified |
| 3.24 | [ACT-057](ACT-057-uc12-creator-path/ACT-057.drawio) | 81 | API + PDF verified |
| 3.25 | [SEQ-050](SEQ-050-uc12-creator-path/SEQ-050.drawio) | 82 | API + PDF verified |
| 3.26 | [ACT-030-course-review-publish](ACT-030-course-review-publish/ACT-030-course-review-publish.drawio) | 85 | API + PDF verified |
| 3.27 | [SEQ-023-course-review-publish](SEQ-023-course-review-publish/SEQ-023-course-review-publish.drawio) | 86 | API + PDF verified |
| 3.28 | [ACT-058](ACT-058-uc14-moderation/ACT-058.drawio) | 89 | API + PDF verified |
| 3.29 | [SEQ-051](SEQ-051-uc14-moderation/SEQ-051.drawio) | 90 | API + PDF verified |
| 3.30 | [ACT-031-canonical-roadmap-maintenance](ACT-031-canonical-roadmap-maintenance/ACT-031-canonical-roadmap-maintenance.drawio) | 92 | API + PDF verified |
| 3.31 | [SEQ-024-canonical-roadmap-maintenance](SEQ-024-canonical-roadmap-maintenance/SEQ-024-canonical-roadmap-maintenance.drawio) | 93 | API + PDF verified |
| 3.32 | [ACT-059](ACT-059-uc16-learning/ACT-059.drawio) | 96 | API + PDF verified |
| 3.33 | [SEQ-052](SEQ-052-uc16-learning/SEQ-052.drawio) | 97 | API + PDF verified |
| 3.34 | [ACT-039-paid-course](ACT-039-paid-course/ACT-039-paid-course.drawio) | 99 | API + PDF verified |
| 3.35 | [SEQ-032-paid-course](SEQ-032-paid-course/SEQ-032-paid-course.drawio) | 100 | API + PDF verified |
| 3.36 | [ACT-040-assessment](ACT-040-assessment/ACT-040-assessment.drawio) | 103 | API + PDF verified |
| 3.37 | [SEQ-033-assessment](SEQ-033-assessment/SEQ-033-assessment.drawio) | 104 | API + PDF verified |
| 3.38 | [ACT-041-support-case](ACT-041-support-case/ACT-041-support-case.drawio) | 106 | API + PDF verified |
| 3.39 | [SEQ-034-support-case](SEQ-034-support-case/SEQ-034-support-case.drawio) | 107 | API + PDF verified |
| 3.40 | [ACT-035-admin-account-creator-status](ACT-035-admin-account-creator-status/ACT-035-admin-account-creator-status.drawio) | 109 | API + PDF verified |
| 3.41 | [SEQ-028-admin-account-creator-status](SEQ-028-admin-account-creator-status/SEQ-028-admin-account-creator-status.drawio) | 110 | API + PDF verified |
| 3.42 | [ACT-042-refund](ACT-042-refund/ACT-042-refund.drawio) | 112 | API + PDF verified |
| 3.43 | [SEQ-035-refund](SEQ-035-refund/SEQ-035-refund.drawio) | 113 | API + PDF verified |
| 3.44 | [ACT-043-reconciliation](ACT-043-reconciliation/ACT-043-reconciliation.drawio) | 115 | API + PDF verified |
| 3.45 | [SEQ-036-reconciliation](SEQ-036-reconciliation/SEQ-036-reconciliation.drawio) | 116 | API + PDF verified |
| 3.46 | [ACT-044-payout](ACT-044-payout/ACT-044-payout.drawio) | 118 | API + PDF verified |
| 3.47 | [SEQ-037-payout](SEQ-037-payout/SEQ-037-payout.drawio) | 119 | API + PDF verified |
| 3.48 | [ACT-015-password-recovery](ACT-015-password-recovery/ACT-015-password-recovery.drawio) | 121 | API + PDF verified |
| 3.49 | [SEQ-008-password-recovery](SEQ-008-password-recovery/SEQ-008-password-recovery.drawio) | 122 | API + PDF verified |
| 3.50 | [ACT-016-google-link-reauth](ACT-016-google-link-reauth/ACT-016-google-link-reauth.drawio) | 124 | API + PDF verified |
| 3.51 | [SEQ-009-google-link-reauth](SEQ-009-google-link-reauth/SEQ-009-google-link-reauth.drawio) | 125 | API + PDF verified |
| 3.52 | [ARCH-001-system](ARCH-001-system/ARCH-001-system.drawio) | 127 | API + PDF verified |
| 3.53 | [ARCH-002-outbox](ARCH-002-outbox/ARCH-002-outbox.drawio) | 130 | API + PDF verified |
| 3.55 | [ARCH-003-ai-retrieval](ARCH-003-ai-retrieval/ARCH-003-ai-retrieval.drawio) | 222 | API + PDF verified |
| 3.56 | [NAV-001-navigation](NAV-001-navigation/NAV-001-navigation.drawio) | 226 | API + PDF verified |

## Tài sản local bổ sung — chưa chèn Google Docs

Các tài sản dưới đây giữ nguyên đường dẫn và trạng thái local; các mã trùng trong registry lịch sử bên dưới chỉ tham chiếu tài sản lịch sử tương ứng.

| Mã hình | Tên | Nguồn chính | SVG | PNG | Nội dung/style | Vị trí Google Docs | Đồng bộ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SEQ-001 | Đăng nhập NexEdu bằng email và mật khẩu | [Markdown](SEQ-001-authentication/authentication-flows.md) | [SVG](SEQ-001-authentication/authentication-sequence.svg) | [PNG](SEQ-001-authentication/authentication-sequence.png) | Source reviewed; người dùng chấp nhận style mẫu 30/11/2026; chưa gán chương | Chưa chèn | LOCAL_ONLY |
| UC-001 | Use case tổng quan NexEdu | [draw.io](UC-001-nexedu-overview/nexedu-usecase.drawio), [đối chiếu source](UC-001-nexedu-overview/README.md) | [SVG](UC-001-nexedu-overview/nexedu-usecase.svg) | [PNG](UC-001-nexedu-overview/nexedu-usecase.png) | 35 use case; 3 tác nhân Learner/Admin/Creator; trục Đăng nhập; 30 include, 3 extend; kiểm tra XML và ảnh local 04/12/2026 | Chưa chèn | LOCAL_ONLY |

## Registry lịch sử — không dùng cho đồng bộ hiện hành

## RPT-026 — đang chỉnh nguồn, 03/12/2026

Registry lịch sử bên dưới chưa phải bằng chứng đồng bộ bản cuối. Ba cặp chuẩn đang review: UC01 ACT012/SEQ005, UC10 ACT049/SEQ042, UC17 ACT039/SEQ032. Nguồn canonical sửa tại chỗ; nguồn/PNG thay đổi đều NEEDS_SYNC cho tới khi main ghi ảnh cuối và readback. SEQ005 đã thử thay ảnh bằng Plugin thành công, object kix.vx5rwyz88jhw; sau review PNG nguồn lại thay nên object này cũng NEEDS_SYNC. Chưa chốt ba cặp hoặc áp dụng hàng loạt.

Style chung: [Diagram Design System](../styles/chapter3-diagram-system.md). MỗiUC mộtSequence hoàn chỉnh, khôngpanel; font thực≥10pt. Mapping/hash/object/fit cuối ghi sau nghiệm thu. GeneralUseCase/ERD giữ trống; không chèn lại ERD từ các dòng lịch sử.


[DOC-001 — REPORT_NEXEDU](https://docs.google.com/document/d/1DJpZwsBv0-CHLFo4qrkfCbpdwR3iESKZT0o7VuqmmwA/edit?tab=t.0), tab t.0. Hình 3.1 dành riêng cho người dùng tự vẽ Use Case tổng quát: đã giữ vùng trống và caption, không có ảnh giả. Các hình còn lại đã chèn và API readback xác nhận object ID ở revision `AHj4eMSjaltE9uOhZ0aGTvjlGxKKNnsFD0YAURX5nK0LuV9d9c2erUpiUD7cLQQ7aH-jaO7BehLZ3Zrfh7b4qUO4U-uLjY3CGx9226MSBZ0`.

Nguồn kỹ thuật của 31 hình mới là .drawio; SVG/PNG sinh từ nguồn này bằng draw.io Desktop local. SEQ-001 dùng lại Markdown/Mermaid hiện có. ERD chọn các thực thể cốt lõi và chỉ vẽ quan hệ FK thực; DFD-001 tách quan hệ logic liên miền. Căn cứ: [nghiệp vụ](../documents/nexedu-main/chapter-03-business-evidence.md), [kiến trúc/dữ liệu](../documents/nexedu-main/chapter-03-data-evidence.md), [AI](../documents/nexedu-main/chapter-03-ai-evidence.md).

| Mã hình | Tên | Nguồn chính | SVG | PNG | Nội dung/style | Vị trí Google Docs | Đồng bộ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UC-001 | Use Case phân hệ học viên | [Nguồn](UC-001-learner/UC-001-learner.drawio) | [SVG](UC-001-learner/UC-001-learner.svg) | [PNG](UC-001-learner/UC-001-learner.png) | Source reviewed; local render | DOC-001 · Hình 3.2 · `kix.izrkrtaqsw7o` | SYNCED · 02/12/2026 |
| UC-002 | Use Case phân hệ sáng tạo nội dung | [Nguồn](UC-002-creator/UC-002-creator.drawio) | [SVG](UC-002-creator/UC-002-creator.svg) | [PNG](UC-002-creator/UC-002-creator.png) | Source reviewed; local render | DOC-001 · Hình 3.3 · `kix.45d3i1dzjm96` | SYNCED · 02/12/2026 |
| UC-003 | Use Case phân hệ quản trị | [Nguồn](UC-003-admin/UC-003-admin.drawio) | [SVG](UC-003-admin/UC-003-admin.svg) | [PNG](UC-003-admin/UC-003-admin.png) | Source reviewed; local render | DOC-001 · Hình 3.4 · `kix.wf1ti4lwnf3f` | SYNCED · 02/12/2026 |
| UC-004 | Use Case phân hệ trợ lý AI | [Nguồn](UC-004-ai/UC-004-ai.drawio) | [SVG](UC-004-ai/UC-004-ai.svg) | [PNG](UC-004-ai/UC-004-ai.png) | Source reviewed; local render | DOC-001 · Hình 3.5 · `kix.s4728sslninp` | SYNCED · 02/12/2026 |
| SEQ-001 | Quy trình UC01 — Đăng nhập và duy trì phiên | [Nguồn](SEQ-001-authentication/authentication-flows.md) | [SVG](SEQ-001-authentication/authentication-sequence.svg) | [PNG](SEQ-001-authentication/authentication-sequence.png) | Source reviewed; local render | DOC-001 · Hình 3.6 · `kix.lfll5oa871i7` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| ACT-001 | Quy trình UC02 — Đăng ký và kích hoạt Creator | [Nguồn](ACT-001-creator-activation/ACT-001-creator-activation.drawio) | [SVG](ACT-001-creator-activation/ACT-001-creator-activation.svg) | [PNG](ACT-001-creator-activation/ACT-001-creator-activation.png) | Source reviewed; local render | DOC-001 · Hình 3.7 · `kix.xeiif2ye8c9d` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| ACT-002 | Quy trình UC03 — Khám phá lộ trình và học hạng mục | [Nguồn](ACT-002-discovery/ACT-002-discovery.drawio) | [SVG](ACT-002-discovery/ACT-002-discovery.svg) | [PNG](ACT-002-discovery/ACT-002-discovery.png) | Source reviewed; local render | DOC-001 · Hình 3.8 · `kix.hmirgiv0nyd7` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| ACT-003 | Quy trình UC04 — Quản lý lộ trình cá nhân và tiến độ | [Nguồn](ACT-003-personal-roadmap/ACT-003-personal-roadmap.drawio) | [SVG](ACT-003-personal-roadmap/ACT-003-personal-roadmap.svg) | [PNG](ACT-003-personal-roadmap/ACT-003-personal-roadmap.png) | Source reviewed; local render | DOC-001 · Hình 3.9 · `kix.6ptghheq7jvh` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| ACT-004 | Quy trình UC05 — Rà soát, công bố danh mục chuẩn | [Nguồn](ACT-004-canonical-publication/ACT-004-canonical-publication.drawio) | [SVG](ACT-004-canonical-publication/ACT-004-canonical-publication.svg) | [PNG](ACT-004-canonical-publication/ACT-004-canonical-publication.png) | Source reviewed; local render | DOC-001 · Hình 3.10 · `kix.gga7ork7qfvo` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| ACT-005 | Quy trình UC06 — Biên soạn và công bố nội dung Creator | [Nguồn](ACT-005-creator-publication/ACT-005-creator-publication.drawio) | [SVG](ACT-005-creator-publication/ACT-005-creator-publication.svg) | [PNG](ACT-005-creator-publication/ACT-005-creator-publication.png) | Source reviewed; local render | DOC-001 · Hình 3.11 · `kix.tl8mvack4t7g` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| SEQ-003 | Quy trình UC07 — Đăng ký học và thanh toán | [Nguồn](SEQ-003-checkout/SEQ-003-checkout.drawio) | [SVG](SEQ-003-checkout/SEQ-003-checkout.svg) | [PNG](SEQ-003-checkout/SEQ-003-checkout.png) | Source reviewed; local render | DOC-001 · Hình 3.12 · `kix.2dibqye7o4wh` | SYNCED · 02/12/2026 |
| ACT-006 | Quy trình UC08 — Đánh giá, hoàn thành và chứng nhận | [Nguồn](ACT-006-assessment/ACT-006-assessment.drawio) | [SVG](ACT-006-assessment/ACT-006-assessment.svg) | [PNG](ACT-006-assessment/ACT-006-assessment.png) | Source reviewed; local render | DOC-001 · Hình 3.13 · `kix.n4wpcov90exg` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| ACT-007 | Quy trình UC09 — Hậu kiểm nội dung và hỗ trợ người dùng | [Nguồn](ACT-007-support/ACT-007-support.drawio) | [SVG](ACT-007-support/ACT-007-support.svg) | [PNG](ACT-007-support/ACT-007-support.png) | Source reviewed; local render | DOC-001 · Hình 3.14 · `kix.azai7usy4meg` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| ACT-008 | Quy trình UC10 — Đối chiếu CV/JD với lộ trình | [Nguồn](ACT-008-career/ACT-008-career.drawio) | [SVG](ACT-008-career/ACT-008-career.svg) | [PNG](ACT-008-career/ACT-008-career.png) | Source reviewed; local render | DOC-001 · Hình 3.15 · `kix.1rlqfahqwoqs` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| ACT-009 | Quy trình UC11 — Hỏi đáp theo ngữ cảnh học tập | [Nguồn](ACT-009-companion/ACT-009-companion.drawio) | [SVG](ACT-009-companion/ACT-009-companion.svg) | [PNG](ACT-009-companion/ACT-009-companion.png) | Source reviewed; local render | DOC-001 · Hình 3.16 · `kix.vk48bz7bjm0z` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| SEQ-004 | Quy trình UC12 — Đề xuất và cập nhật lộ trình bằng AI | [Nguồn](SEQ-004-owner-apply/SEQ-004-owner-apply.drawio) | [SVG](SEQ-004-owner-apply/SEQ-004-owner-apply.svg) | [PNG](SEQ-004-owner-apply/SEQ-004-owner-apply.png) | Source reviewed; local render | DOC-001 · Hình 3.17 · `kix.3czjy6x3gjrh` | SYNCED · 02/12/2026 |
| SEQ-005 | UC-01 — Sequence đăng ký Học viên bằng email | [Nguồn](SEQ-005-registration/SEQ-005-registration.drawio) | [SVG](SEQ-005-registration/SEQ-005-registration.svg) | [PNG](SEQ-005-registration/SEQ-005-registration.png) | Source-backed; local render; PNG inspected | Chưa chèn | NEEDS_SYNC · UC-01 |
| SEQ-006 | UC-04 — Sequence đăng nhập bằng Google | [Nguồn](SEQ-006-google-login/SEQ-006-google-login.drawio) | [SVG](SEQ-006-google-login/SEQ-006-google-login.svg) | [PNG](SEQ-006-google-login/SEQ-006-google-login.png) | Source-backed; local render; PNG inspected | Chưa chèn | NEEDS_SYNC · UC-04 |
| ACT-010 | Quy trình UC13 — Nghiên cứu tài liệu bằng Research Advisor | [Nguồn](ACT-010-research/ACT-010-research.drawio) | [SVG](ACT-010-research/ACT-010-research.svg) | [PNG](ACT-010-research/ACT-010-research.png) | Source reviewed; local render | DOC-001 · Hình 3.18 · `kix.fzgbcrg38i97` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| ACT-011 | Quy trình UC14 — Chuyển nghiên cứu giữa hai trợ lý | [Nguồn](ACT-011-delegation/ACT-011-delegation.drawio) | [SVG](ACT-011-delegation/ACT-011-delegation.svg) | [PNG](ACT-011-delegation/ACT-011-delegation.png) | Source reviewed; local render | DOC-001 · Hình 3.19 · `kix.klmd7vn3z2o7` | NEEDS_REINSERT — RPT-024: mục quy trình tập trung đã gỡ; tái dùng trong đặc tả mới sau khi kiểm tra mapping |
| ACT-012 | UC-01 — Activity đăng ký Học viên bằng email | [Nguồn](ACT-012-registration/ACT-012-registration.drawio) | [SVG](ACT-012-registration/ACT-012-registration.svg) | [PNG](ACT-012-registration/ACT-012-registration.png) | Source-backed; local render; PNG inspected | Chưa chèn | NEEDS_SYNC · UC-01 |
| ACT-013 | UC-04 — Activity đăng nhập bằng Google | [Nguồn](ACT-013-google-login/ACT-013-google-login.drawio) | [SVG](ACT-013-google-login/ACT-013-google-login.svg) | [PNG](ACT-013-google-login/ACT-013-google-login.png) | Source-backed; local render; PNG inspected | Chưa chèn | NEEDS_SYNC · UC-04 |
| ACT-014 | UC-02 — Activity đăng nhập và quản lý phiên | [Nguồn](ACT-014-sessions/ACT-014-sessions.drawio) | [SVG](ACT-014-sessions/ACT-014-sessions.svg) | [PNG](ACT-014-sessions/ACT-014-sessions.png) | Source-backed; native swimlanes; local render; PNG inspected (1628×1139) | Chưa chèn | NEEDS_SYNC · UC-02 |
| ACT-015 | UC-03 — Activity khôi phục mật khẩu | [Nguồn](ACT-015-password-recovery/ACT-015-password-recovery.drawio) | [SVG](ACT-015-password-recovery/ACT-015-password-recovery.svg) | [PNG](ACT-015-password-recovery/ACT-015-password-recovery.png) | Source-backed; native swimlanes; local render; PNG inspected (1628×1139) | Chưa chèn | NEEDS_SYNC · UC-03 |
| ACT-016 | UC-05 — Activity liên kết hoặc tái xác thực Google | [Nguồn](ACT-016-google-link-reauth/ACT-016-google-link-reauth.drawio) | [SVG](ACT-016-google-link-reauth/ACT-016-google-link-reauth.svg) | [PNG](ACT-016-google-link-reauth/ACT-016-google-link-reauth.png) | Source-backed; native swimlanes; local render; PNG inspected (1628×1139) | Chưa chèn | NEEDS_SYNC · UC-05 |
| ACT-017 | UC-06 — Activity nộp và xét hồ sơ Creator | [Nguồn](ACT-017-creator-application/ACT-017-creator-application.drawio) | [SVG](ACT-017-creator-application/ACT-017-creator-application.svg) | [PNG](ACT-017-creator-application/ACT-017-creator-application.png) | Source-backed; native swimlanes; local render; PNG inspected (1628×1139) | Chưa chèn | NEEDS_SYNC · UC-06 |
| ACT-018 | UC-07 — Activity nhận lời mời và đăng ký Creator | [Nguồn](ACT-018-creator-invitation/ACT-018-creator-invitation.drawio) | [SVG](ACT-018-creator-invitation/ACT-018-creator-invitation.svg) | [PNG](ACT-018-creator-invitation/ACT-018-creator-invitation.png) | Source-backed; native swimlanes; local render; PNG inspected (1628×1139) | Chưa chèn | NEEDS_SYNC · UC-07 |
| SEQ-007 | UC-02 — Sequence đăng nhập và quản lý phiên | [Nguồn](SEQ-007-sessions/SEQ-007-sessions.drawio) | [SVG](SEQ-007-sessions/SEQ-007-sessions.svg) | [PNG](SEQ-007-sessions/SEQ-007-sessions.png) | Source-backed; native lifelines/messages/alt; local render; PNG inspected (1765×1136) | Chưa chèn | NEEDS_SYNC · UC-02 |
| SEQ-008 | UC-03 — Sequence khôi phục mật khẩu | [Nguồn](SEQ-008-password-recovery/SEQ-008-password-recovery.drawio) | [SVG](SEQ-008-password-recovery/SEQ-008-password-recovery.svg) | [PNG](SEQ-008-password-recovery/SEQ-008-password-recovery.png) | Source-backed; native lifelines/messages/alt; local render; PNG inspected (1765×1136) | Chưa chèn | NEEDS_SYNC · UC-03 |
| SEQ-009 | UC-05 — Sequence liên kết hoặc tái xác thực Google | [Nguồn](SEQ-009-google-link-reauth/SEQ-009-google-link-reauth.drawio) | [SVG](SEQ-009-google-link-reauth/SEQ-009-google-link-reauth.svg) | [PNG](SEQ-009-google-link-reauth/SEQ-009-google-link-reauth.png) | Source-backed; native lifelines/messages/alt; local render; PNG inspected (1765×1181) | Chưa chèn | NEEDS_SYNC · UC-05 |
| SEQ-010 | UC-06 — Sequence nộp và xét hồ sơ Creator | [Nguồn](SEQ-010-creator-application/SEQ-010-creator-application.drawio) | [SVG](SEQ-010-creator-application/SEQ-010-creator-application.svg) | [PNG](SEQ-010-creator-application/SEQ-010-creator-application.png) | Source-backed; native lifelines/messages/alt; local render; PNG inspected (1765×1136) | Chưa chèn | NEEDS_SYNC · UC-06 |
| SEQ-011 | UC-07 — Sequence nhận lời mời và đăng ký Creator | [Nguồn](SEQ-011-creator-invitation/SEQ-011-creator-invitation.drawio) | [SVG](SEQ-011-creator-invitation/SEQ-011-creator-invitation.svg) | [PNG](SEQ-011-creator-invitation/SEQ-011-creator-invitation.png) | Source-backed; native lifelines/messages/alt; local render; PNG inspected (1765×1136) | Chưa chèn | NEEDS_SYNC · UC-07 |
| ARCH-001 | Kiến trúc truy cập API và cơ sở dữ liệu theo dịch vụ | [Nguồn](ARCH-001-system/ARCH-001-system.drawio) | [SVG](ARCH-001-system/ARCH-001-system.svg) | [PNG](ARCH-001-system/ARCH-001-system.png) | Source reviewed; local render | DOC-001 · Hình 3.20 · `kix.p2mevk1wkqxc` | SYNCED · 02/12/2026 |
| ARCH-002 | Ghi outbox, phát theo lô và xử lý thông điệp | [Nguồn](ARCH-002-outbox/ARCH-002-outbox.drawio) | [SVG](ARCH-002-outbox/ARCH-002-outbox.svg) | [PNG](ARCH-002-outbox/ARCH-002-outbox.png) | Source reviewed; local render | DOC-001 · Hình 3.21 · `kix.inyfmx2ma1w6` | SYNCED · 02/12/2026 |
| DFD-001 | Tham chiếu logic và dòng thông tin giữa các miền | [Nguồn](DFD-001-domain-links/DFD-001-domain-links.drawio) | [SVG](DFD-001-domain-links/DFD-001-domain-links.svg) | [PNG](DFD-001-domain-links/DFD-001-domain-links.png) | Source reviewed; local render | DOC-001 · Hình 3.22 · `kix.msijoi91g1lc` | SYNCED · 02/12/2026 |
| ERD-001 | ERD các thực thể tài khoản và phiên của Auth | [Nguồn](ERD-001-auth/ERD-001-auth.drawio) | [SVG](ERD-001-auth/ERD-001-auth.svg) | [PNG](ERD-001-auth/ERD-001-auth.png) | Source reviewed; local render | DOC-001 · Hình 3.23 · `kix.tkb8yftjoodf` | REMOVED_FROM_DOCS — RPT-024: mục ERD để trống; nguồn giữ làm lịch sử |
| ERD-002 | ERD cấu trúc khóa học và phiên bản của Catalog | [Nguồn](ERD-002-catalog-course-version/ERD-002-catalog-course-version.drawio) | [SVG](ERD-002-catalog-course-version/ERD-002-catalog-course-version.svg) | [PNG](ERD-002-catalog-course-version/ERD-002-catalog-course-version.png) | Source reviewed; local render | DOC-001 · Hình 3.24 · `kix.f6ueac3otpxk` | REMOVED_FROM_DOCS — RPT-024: mục ERD để trống; nguồn giữ làm lịch sử |
| ERD-003 | ERD công bố và hậu kiểm lộ trình Creator | [Nguồn](ERD-003-catalog-creator-publication/ERD-003-catalog-creator-publication.drawio) | [SVG](ERD-003-catalog-creator-publication/ERD-003-catalog-creator-publication.svg) | [PNG](ERD-003-catalog-creator-publication/ERD-003-catalog-creator-publication.png) | Source reviewed; local render | DOC-001 · Hình 3.25 · `kix.apld7m6wvcsm` | REMOVED_FROM_DOCS — RPT-024: mục ERD để trống; nguồn giữ làm lịch sử |
| ERD-004 | ERD ghi danh, nguồn cấp quyền và hoàn thành của Learning | [Nguồn](ERD-004-learning-enrollment-completion/ERD-004-learning-enrollment-completion.drawio) | [SVG](ERD-004-learning-enrollment-completion/ERD-004-learning-enrollment-completion.svg) | [PNG](ERD-004-learning-enrollment-completion/ERD-004-learning-enrollment-completion.png) | Source reviewed; local render | DOC-001 · Hình 3.26 · `kix.2bymajhlm7nb` | REMOVED_FROM_DOCS — RPT-024: mục ERD để trống; nguồn giữ làm lịch sử |
| ERD-005 | ERD bài đánh giá, lần làm và kết quả chấm | [Nguồn](ERD-005-learning-assessment/ERD-005-learning-assessment.drawio) | [SVG](ERD-005-learning-assessment/ERD-005-learning-assessment.svg) | [PNG](ERD-005-learning-assessment/ERD-005-learning-assessment.png) | Source reviewed; local render | DOC-001 · Hình 3.27 · `kix.89gqw18ik96a` | REMOVED_FROM_DOCS — RPT-024: mục ERD để trống; nguồn giữ làm lịch sử |
| ERD-006 | ERD các thực thể thương mại nội dung của Payment | [Nguồn](ERD-006-payment/ERD-006-payment.drawio) | [SVG](ERD-006-payment/ERD-006-payment.svg) | [PNG](ERD-006-payment/ERD-006-payment.png) | Source reviewed; local render | DOC-001 · Hình 3.28 · `kix.m01r9h8on4up` | REMOVED_FROM_DOCS — RPT-024: mục ERD để trống; nguồn giữ làm lịch sử |
| ERD-007 | ERD tác vụ nghiên cứu, outbox và lần gọi nhà cung cấp AI | [Nguồn](ERD-007-ai/ERD-007-ai.drawio) | [SVG](ERD-007-ai/ERD-007-ai.svg) | [PNG](ERD-007-ai/ERD-007-ai.png) | Source reviewed; local render | DOC-001 · Hình 3.29 · `kix.u2inu17iyu05` | REMOVED_FROM_DOCS — RPT-024: mục ERD để trống; nguồn giữ làm lịch sử |
| ERD-008 | ERD tài nguyên và thông báo của Platform | [Nguồn](ERD-008-platform/ERD-008-platform.drawio) | [SVG](ERD-008-platform/ERD-008-platform.svg) | [PNG](ERD-008-platform/ERD-008-platform.png) | Source reviewed; local render | DOC-001 · Hình 3.30 · `kix.31w51fogn1wa` | REMOVED_FROM_DOCS — RPT-024: mục ERD để trống; nguồn giữ làm lịch sử |
| ERD-009 | Dữ liệu lộ trình chuẩn và lộ trình cá nhân theo miền sở hữu | [Nguồn](ERD-009-roadmap/ERD-009-roadmap.drawio) | [SVG](ERD-009-roadmap/ERD-009-roadmap.svg) | [PNG](ERD-009-roadmap/ERD-009-roadmap.png) | Source reviewed; local render | DOC-001 · Hình 3.31 · `kix.t4so867y7byr` | REMOVED_FROM_DOCS — RPT-024: mục ERD để trống; nguồn giữ làm lịch sử |
| ARCH-003 | Dòng dữ liệu truy xuất và sinh nội dung của các trợ lý AI | [Nguồn](ARCH-003-ai-retrieval/ARCH-003-ai-retrieval.drawio) | [SVG](ARCH-003-ai-retrieval/ARCH-003-ai-retrieval.svg) | [PNG](ARCH-003-ai-retrieval/ARCH-003-ai-retrieval.png) | Source reviewed; local render | DOC-001 · Hình 3.32 · `kix.54u6azeldr3t` | SYNCED · 02/12/2026 |
| NAV-001 | Cấu trúc điều hướng giữa khám phá, học tập và không gian theo vai trò | [Nguồn](NAV-001-navigation/NAV-001-navigation.drawio) | [SVG](NAV-001-navigation/NAV-001-navigation.svg) | [PNG](NAV-001-navigation/NAV-001-navigation.png) | Source reviewed; local render | DOC-001 · Hình 3.33 · `kix.vz6jjto4cyzm` | SYNCED · 02/12/2026 |

Số hình báo cáo và mã tài sản là hai định danh khác nhau. Khi sửa, chỉnh nguồn chính, render và cập nhật đúng object/vị trí; đổi NEEDS_SYNC nếu Docs chưa cập nhật. Giữ mã ổn định, không tạo nguồn cạnh tranh. SYNCED xác nhận ảnh đã chèn/đọc lại, không thay kiểm thử ứng dụng; phạm vi visual QA tại checkpoint.
