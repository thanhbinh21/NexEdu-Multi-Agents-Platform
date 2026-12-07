# DBML hiện hành — mỗi cụm ít nhất 3 bảng

## ERD tổng hợp theo danh sách mới — 07/12/2026

Yêu cầu mới dùng đúng **50 bảng** được người dùng liệt kê ở Bảng 3.33: Auth5, Catalog9, Learning15, Payment9, AI8, Platform4. File tổng hợp riêng: [nexedu-erd.dbml](ERD-015-nexedu-combined/nexedu-erd.dbml); [hướng dẫn và phạm vi](ERD-015-nexedu-combined/README.md). Bộ này là một ERD nhập chung vào dbdiagram, có tham chiếu logic được đánh dấu `LOGICAL_*` bên cạnh FK vật lý. Không phải tổng bảng của toàn database, không thay các file theo service bên dưới hoặc tiêu chí kiểm toán active trước đây.

## Learning — bỏ cụm 3, kiểm tra cụm 5, 06/12/2026

Theo yêu cầu PO, đã lược `spaced_review_items`, `spaced_review_cohorts`, `spaced_review_attempts` khỏi DBML Learning. Learning hiện **26 bảng**, hai cụm FK **21+5**; tổng sáu ERD **82 bảng**, Platform giữ nguyên. Parse/export và bảo toàn cấu trúc/FK giữ lại PASS. Các số 29 Learning/85 tổng bên dưới là lịch sử trước thay đổi này.

Cụm năm bảng (`practical_tasks`, `practical_submissions`, `practical_reviews`, `practical_disputes`, `mastery_evidence`) chưa bị lược. Kiểm tra tiếp thấy luồng rubric cũ vẫn có caller Web: `apps/web-client/src/app/(creator)/creator/(workspace)/studio/(operations)/reviews/page.tsx:15` hiển thị phần mở rộng “Hàng chờ đánh giá theo rubric”, dòng18 gắn `InstructorPracticalReviewQueue`. Component gọi `getPracticalReviewQueueAction` và `reviewPracticalSubmissionAction` tại dòng53/90; actions ở `app/actions/learning.ts:595,603` gọi API backend. `foundation.controller.ts:387–465` ghi review, cập nhật submission và mastery evidence; endpoints dispute tại470/490/504 vẫn đăng ký. Đây là luồng tương thích/quản lý bài cũ, khác flow `creator_practice_submissions` mới hiển thị chính. Chưa đo traffic hoặc dữ liệu hiện có. PO mới yêu cầu kiểm tra tiếp cụm5, chưa chỉ định bỏ cụm5.


Theo tiêu chí mới nhất của người dùng, loại mọi thành phần liên thông chỉ có một hoặc hai bảng khỏi năm service rút gọn. Chỉ giữ cụm có **ít nhất 3 bảng kết nối qua FK thực**. Platform giữ nguyên theo ngoại lệ trước đó.

| Service | Bảng hiển thị | Kích thước từng cụm FK | File import |
| --- | ---: | --- | --- |
| Auth | **12** | 12 | [DBML](ERD-001-auth/auth-service.dbml) |
| Catalog | **20** | 14, 6 | [DBML](ERD-010-catalog/catalog-service.dbml) |
| Learning | **26** | 21, 5 | [DBML](ERD-011-learning/learning-service.dbml) |
| Payment | **12** | 8, 4 | [DBML](ERD-013-payment/payment-service.dbml) |
| AI | **5** | 5 | [DBML](ERD-012-ai/ai-service.dbml) |
| Platform | **7** | Giữ nguyên, được miễn tiêu chí | [DBML](ERD-014-platform/platform-service.dbml) |
| **Tổng** | **82** | | |

Năm service ngoài Platform hiển thị 75 bảng; tổng có Platform là 82. Mục tiêu giảm khoảng 30% trước đây đã được tiêu chí kết nối mới thay thế: hiện lược 73/148 bảng ngoài Platform (49,32%). Audit source vẫn giữ kết quả ACTIVE/INACTIVE/UNCERTAIN độc lập với tập trình bày.

AI hiện chỉ thể hiện cụm Unified 5 bảng (session/run/reservation/child/artifact). Các cặp conversation–turn, Operator task–operation, provider request–attempt, research delegation–task và preference–command được lược toàn cụm. Auth lược ticket–reply và instructor_requests; Learning lược FAQ–report cùng các bảng roadmap/retrieval/support đứng độc lập; Payment lược payout profile đứng độc lập. Các thực thể này vẫn có thể đang được hệ thống dùng và không được coi là bảng chết.

[Danh sách và lý do lược](DBML-SELECTION.json). Đã kiểm tra trên file: mỗi cụm ngoài Platform ít nhất 3 bảng, FK không trỏ ra bảng bị lược, cấu trúc/cột/index/CHECK của bảng giữ lại và FK giữa chúng không đổi; DBML v2 parse và PostgreSQL export PASS. Không tạo FK giả để nối các cụm. Không đổi database, code, schema, migrations hoặc Google Docs.

---

## Lịch sử trước tiêu chí cụm từ 3 bảng

Số lượng và phạm vi bên dưới là ghi chép lịch sử, không mô tả file DBML hiện hành.

# DBML nghiệp vụ rút gọn — 06/12/2026

Theo yêu cầu mới, giữ nguyên Platform và giảm khoảng 30% bảng hiển thị của năm service còn lại. Năm service giảm từ **148 xuống 99 bảng**, lược **49 bảng (33,11%)**. Cộng Platform 7 bảng, bộ ERD hiện hành có **106 bảng**.

Đây là bản thể hiện các thực thể nghiệp vụ chính, không phải toàn bộ schema vật lý. Các bảng lược có thể vẫn cần thiết cho bảo mật, accounting, chống xử lý trùng, hàng đợi và khôi phục. Việc lược khỏi hình không chứng minh code cũ, không còn dùng hoặc có thể xóa database. Audit source ACTIVE/INACTIVE/UNCERTAIN trước đó vẫn giữ nguyên.

| Service | Trước rút gọn | Hiện hiển thị | Lược | File import dbdiagram |
| --- | ---: | ---: | ---: | --- |
| Auth | 21 | **15** | 6 | [auth-service.dbml](ERD-001-auth/auth-service.dbml) |
| Catalog | 32 | **20** | 12 | [catalog-service.dbml](ERD-010-catalog/catalog-service.dbml) |
| Learning | 52 | **36** | 16 | [learning-service.dbml](ERD-011-learning/learning-service.dbml) |
| Payment | 18 | **13** | 5 | [payment-service.dbml](ERD-013-payment/payment-service.dbml) |
| AI | 25 | **15** | 10 | [ai-service.dbml](ERD-012-ai/ai-service.dbml) |
| Platform | 7 | **7** | 0 | [platform-service.dbml](ERD-014-platform/platform-service.dbml) |
| **Tổng** | **155** | **106** | **49** | |

Danh sách và lý do lược từng bảng: [DBML-SELECTION.json](DBML-SELECTION.json). Platform được kiểm tra giữ nguyên từng byte. Các file DBML dùng cùng đường dẫn đã bàn giao; chỉ import lại nội dung mới.

## Phạm vi nghiệp vụ giữ lại

- Auth: tài khoản, phiên, Google OAuth, password/OTP, quyền Admin/Creator, yêu cầu Creator và hỗ trợ.
- Catalog: khóa học/chương/bài học và phiên bản, Path/publication, feedback, đề xuất tài nguyên, đánh giá và chứng nhận mẫu.
- Learning: ghi danh/entitlement, tiến độ, assessment/grading/completion/certificate, Q&A/moderation, thực hành, ôn tập và roadmap.
- Payment: đơn hàng, chi tiết/báo giá, chính sách thương mại, giao dịch/đối soát, thu nhập, chi trả và hoàn tiền.
- AI: conversation/turn, Operator task/operation, provider request/attempt, research delegation/task, Unified run/child/artifact, Study Session và preferences.

## Kiểm chứng bản rút gọn

Parse DBML v2 và export PostgreSQL PASS cho năm file bằng `@dbml/core` 13.1.0. Giữ nguyên cấu trúc Table/cột/kiểu/NULL/default/PK/UNIQUE/index/CHECK của bảng được chọn, cùng FK giữa chúng. Mọi bảng cha của FK từ bảng giữ lại đều được giữ; không vẽ quan hệ giả hoặc để Ref tới bảng đã lược. Các nhánh protocol có quan hệ cha-con được lược cùng nhóm. Platform giữ nguyên nội dung. Chỉ sửa tài sản trong docs/report; không chạy migration, đổi schema/code/dữ liệu/runtime hay Google Docs.

---

AI được tinh chỉnh thêm theo phản hồi hình: lược ba bảng đứng độc lập (`ai_governance_config`, `ai_transcription_requests`, `ai_agent_job_outbox`). Còn 15 bảng/15 FK, không bảng degree=0; sáu TableGroup tương ứng sáu thành phần liên thông FK: Conversations, Operator, Provider_Requests, Research, Unified_Execution và Preferences. Không tạo FK giả giữa các nhóm. Đã kiểm parse/export và giữ nguyên cấu trúc của các bảng còn lại.

Catalog được tinh chỉnh theo phản hồi ảnh: lược `instructor_profiles` và `roadmap_catalog_state` vì không có FK trong hình. Còn 20 bảng/23 FK thực, không bảng đứng độc lập; các bảng giữ lại và FK không đổi. Hai bảng lược vẫn ACTIVE trong audit source, không phải quyết định xóa database.

## Lịch sử audit source trước khi rút gọn hình

Các số lượng và mô tả dưới đây là kết quả trước lần rút gọn, không phải số bảng hiển thị hiện hành. Audit vẫn mô tả khả năng truy cập trong source; file DBML cùng đường dẫn ở các đoạn lịch sử đã được thay bằng bản rút gọn ở trên.

# DBML các bảng active — 06/12/2026

Bộ DBML hiện hành được lọc theo truy vết source, thay bộ đầy đủ 159 model đã bàn giao trước đó. Kết quả: **155 bảng active**, **3 bảng không có đường truy cập runtime hiện hành** và **1 bảng chưa xác nhận được điều kiện bật trong tiến trình hiện tại**. Cả INACTIVE và UNCERTAIN đều được để ngoài DBML active; UNCERTAIN không đồng nghĩa bảng chết.

| Service | Model trong schema | Active trong DBML | Không dùng | Chưa xác nhận | File |
| --- | ---: | ---: | ---: | ---: | --- |
| Auth | 23 | 21 | 2 | 0 | [DBML](ERD-001-auth/auth-service.dbml) · [Audit](ERD-001-auth/table-usage-audit.json) |
| Catalog | 32 | 32 | 0 | 0 | [DBML](ERD-010-catalog/catalog-service.dbml) · [Audit](ERD-010-catalog/table-usage-audit.json) |
| Learning | 53 | 52 | 1 | 0 | [DBML](ERD-011-learning/learning-service.dbml) · [Audit](ERD-011-learning/table-usage-audit.json) |
| Payment | 18 | 18 | 0 | 0 | [DBML](ERD-013-payment/payment-service.dbml) · [Audit](ERD-013-payment/table-usage-audit.json) |
| AI | 26 | 25 | 0 | 1 | [DBML](ERD-012-ai/ai-service.dbml) · [Audit](ERD-012-ai/table-usage-audit.json) |
| Platform | 7 | 7 | 0 | 0 | [DBML](ERD-014-platform/platform-service.dbml) · [Audit](ERD-014-platform/table-usage-audit.json) |
| **Tổng** | **159** | **155** | **3** | **1** | |

ACTIVE nghĩa là có truy cập Prisma/SQL từ controller/provider/worker/consumer được đăng ký trong source hiện hành, hoặc được đọc/ghi qua quan hệ lồng nhau. Bảng audit, outbox, idempotency và lịch sử vẫn phục vụ API/worker hiện hành được tính active. Không dùng tên cũ, số lần grep, test/seed hay một kế hoạch lịch sử làm căn cứ duy nhất để loại bảng.

Các JSON audit bao phủ từng model với mục đích, trạng thái, vị trí bằng chứng và chuỗi gọi. Nhánh phụ thuộc feature flag được ghi trong bằng chứng; trạng thái source-active không chứng minh traffic đang chạy hoặc mọi flag đang bật. Đây không phải phép đo dữ liệu/traffic trên database đang vận hành.

## Các bảng loại khỏi ERD

- **INACTIVE** `auth-service.ai_access_grants`: Đã tìm model, delegate lowerCamel và tên vật lý trên code sản phẩm; không tìm thấy runtime read/write. Không suy dữ liệu rỗng hoặc cấp quyền xóa DB. Không có caller delegate/raw SQL trong apps/services/packages/scripts; ngoài schema/migration chỉ release packaging nhắc tên.
- **INACTIVE** `auth-service.ai_access_mutations`: Đã tìm model, delegate lowerCamel và tên vật lý trên code sản phẩm; không tìm thấy runtime read/write. Không suy dữ liệu rỗng hoặc cấp quyền xóa DB. Không có caller delegate/raw SQL trong apps/services/packages/scripts; ngoài schema/migration chỉ release packaging nhắc tên.
- **INACTIVE** `learning-service.qa_reply_suggestions`: chỉ có model/migration và khai báo quan hệ `Question.aiReplySuggestions`; không có caller Prisma, SQL, truy cập quan hệ lồng nhau hoặc handler/worker hiện hành.
- **UNCERTAIN** `ai-service.ai_study_session_commands`: có route/service lệnh Study Session nhưng phải qua `assertConversation -> consentProfile`, yêu cầu `NEXEDU_UNIFIED_AI_ENABLED=true`. Chưa đọc giá trị trong tiến trình chạy; bảng được để ngoài ERD active, không bị kết luận là bảng chết.

## Những trường hợp được giữ lại sau kiểm tra

- `instructor_requests` và `instructor_earnings` còn phục vụ Creator; tên cũ không đồng nghĩa bảng chết.
- `spaced_review_cohorts` còn được đọc qua `include: { cohort: true }` trong API ôn tập (`foundation.controller.ts:576,611`), dù không có delegate call trực tiếp.
- Audit, receipts, outbox, recovery và các lịch sử được API/worker hiện hành đọc/ghi tiếp tục có trong ERD.

## Kiểm chứng và giới hạn

- Đối chiếu toàn bộ danh sách model/table với sáu schema Prisma; vị trí bằng chứng phải tồn tại trong source.
- Tập Table trong từng DBML bằng đúng tập ACTIVE trong audit, không đưa UNCERTAIN vào danh sách chắc chắn; bỏ Ref có phía con đã loại, không tạo FK xuyên service hoặc để Ref tới bảng vắng mặt.
- Parse DBML v2 và export PostgreSQL bằng `@dbml/core` 13.1.0; so sánh cấu trúc bảng/cột/index/CHECK/Ref/enum được giữ với bộ đầy đủ trước lọc để bảo toàn kiểu, NULL/default, khóa và ràng buộc.
- Giữ đầy đủ cột vật lý của bảng active, kể cả cột tương thích. Không suy cột chết chỉ vì không thấy tên cột trong grep: truy vấn Prisma không có select vẫn có thể đọc toàn bộ cột.
- Khác biệt index `questions` của Learning giữa Prisma và migration được ghi trong DBML; vẫn giữ index theo migration.
- Chỉ cập nhật tài sản ERD/audit local. Không xóa bảng/dữ liệu hoặc sửa code/schema/migration/runtime; chưa render/chèn Google Docs.
