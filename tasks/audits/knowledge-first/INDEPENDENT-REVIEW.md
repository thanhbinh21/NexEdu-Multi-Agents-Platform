# Independent review — PO Unit Granularity revision

Ngày: 2026-10-09. Baseline: PO Decision — Unit Granularity trong phiên này. Phạm vi độc lập: toàn văn `KNOWLEDGE-FOUNDATION-BLUEPRINT.md`, `RESEARCH-MODELS.md`, `UNIT-GRANULARITY-AUDIT.md`, `UNIT-GRANULARITY-RESEARCH.md` và applicability notes đầu các audit hiện trạng. Đây là review tài liệu; không triển khai, không chạy test/runtime, không xác nhận correctness toàn corpus hoặc human learning outcomes.

## Kết quả theo baseline mới

**Không có finding thiết kế mở. DESIGN REVIEW PASS cho revision granularity này.**

- Blueprint giữ đúng bốn loại `ROLE`, `SKILL`, `MODULE`, `UNIT`; composition đi giữa các cấp liền kề, còn `Requires` chỉ nối Unit packages. Các heading/core ideas/questions/anchors không có identity hay lifecycle của graph node, không có Unit chứa Unit hoặc tầng 5/6.
- Unit được định nghĩa nhất quán là học phần cốt lõi đủ lớn, mạch lạc và độc lập để học/reuse. Sáu tiêu chí scope, package independence, core cohesion, bounded reviewability, reuse và verifiability cùng với quy tắc split/merge ngăn cả microconcept lẫn catch-all. Số câu, thời lượng, độ dài và số children không được dùng làm quota.
- Ví dụ năm domain biểu diễn bốn tầng; reuse matrix nêu cùng canonical Unit ID/body qua nhiều Module/Role, với focus ở parent context. SQL specimen làm mẫu package-level có scope/out-of-scope, tám core ideas được giải thích, một query nối nhiều ý, 16 câu hỏi có đáp án/giải thích và PostgreSQL official references cụ thể. Đây là specimen tài liệu, chưa phải nội dung được chạy hoặc publish.
- Review bank được yêu cầu cho mỗi Unit; khoảng 10–20 là hướng dẫn có rationale, không quota. Core, explanation/examples và đáp án ôn tập được nêu là miễn phí, độc lập Creator. Resource section locator không biến nội dung nhỏ thành Unit.
- Research phân biệt quan sát từ nguồn với quyết định riêng của NexEdu, ghi giới hạn truy cập/phiên bản; Microsoft Learn “unit” không bị nhập làm kích thước Node NexEdu. Supporting research có rubric granularity trực tiếp; các audit hiện trạng ghi rõ đề xuất granularity cũ không còn là target.
- Đã recheck phần research kế thừa sau clarification: §1–2 của `RESEARCH-MODELS.md` đánh dấu interview/JD/AI Agent material là observations/options lịch sử, không capability/work package hiện hành; §3 phản ánh target mới. Blueprint không thêm JD/CV mapping, AI Agent hay interview expansion vào acceptance packages.

## Evidence boundary và giới hạn

Review chứng minh sự nhất quán của tài liệu với PO Decision, không chứng minh nội dung đang có trong DB/source đạt granularity mới, Unit đủ toàn ngành, answers đúng trong mọi dialect/context, hoặc hiệu quả học tập. Query SQL minh họa không được chạy trong review; việc kiểm chứng ví dụ/reference và curator content acceptance thuộc công việc nội dung/technical execution riêng. Không kiểm lại HTTP/source assertions của research độc lập trong lượt này; disposition dựa trên research notes có ghi provenance và giới hạn.

PASS này chỉ chấp nhận chất lượng thiết kế tài liệu. Nó không phải implementation/runtime/human PASS, không đóng M6, không mở M-stage mới và không authorize migration, data conversion hay B1/B2 implementation.

## Review lịch sử — revision trước quyết định PO Unit Granularity

Phần dưới giữ nguyên review trước để bảo toàn lịch sử. PASS cũ chỉ áp dụng cho revision/mô hình tại thời điểm viết; PO Decision mới supersede định nghĩa atomic/microconcept Unit, do đó PASS cũ **không còn là disposition của Blueprint hiện hành**. Disposition hiện hành là kết quả ở đầu tài liệu này.

---

### Earlier review — Knowledge Foundation Blueprint

Ngày: 2026-10-09. Phạm vi: độc lập đối chiếu `DOMAIN-AUDIT.md`, `LEARNING-CREATOR-AUDIT.md`, `UI-UX-AUDIT.md`, `RESEARCH-MODELS.md` và `KNOWLEDGE-FOUNDATION-BLUEPRINT.md` với source/schema, Master Product Roadmap, M6 register và ADR liên quan. Read-only; không sửa source, dữ liệu, migration hoặc tài liệu của các tác giả khác. Kết quả là technical/product-design review, không phải authorization triển khai hoặc human validation.

## Findings and disposition

**Không còn finding thiết kế mở.** Review trước ghi P1 về revision/pinning; blueprint đã xử lý ở §5.3 bằng quy tắc Node ID ổn định, nội dung/requirement đã phát hành bất biến theo revision, personal scope/evidence tham chiếu đúng definition/content, và correction dùng replacement cùng explicit adoption. Quy tắc này giữ invariant correctness mà không giữ schema cũ hoặc thiết kế migration.

Review trước cũng ghi mâu thuẫn về việc practice/feedback có bắt buộc trên mọi Unit và Creator feedback có thể bị hiểu là cần mua. Blueprint đã sửa tại §§6.1, 7.2–7.3 và B2: explanation/source là phần core miễn phí; formative practice/feedback được cung cấp khi phù hợp; Creator value là feedback cá nhân theo project/depth, không giữ lại rationale/feedback cốt lõi.

Review tiếp theo ghi thiếu exact version cho Creator resource. Blueprint đã sửa §7.2: Course/Lesson resource gắn immutable publication version và reviewed segment; republish không tự đổi mapping hoặc resource đã chọn trong personal path. B3 acceptance nay kiểm tra republish không thay saved mapping/path. External references không có version contract cần ghi locator, ngày kiểm và giới hạn availability.

## Các điểm đã đối chiếu

- Bốn node `ROLE`, `SKILL`, `MODULE`, `UNIT` được giữ gọn; domain/topic, technology và language là facets/context. Role không bị nhầm với Auth role hoặc tuyên bố job readiness. Unit dùng chung qua nhiều Module/Skill/Role; thứ tự hiển thị không thành thứ tự bắt buộc toàn cục.
- Claim là predicate cho đánh giá, không thành node taxonomy hay điểm mastery của graph. Blueprint giữ nguyên nguyên tắc deterministic claim/evidence interpretation của ADR-015; đề xuất hợp nhất các skill/mastery projection cũ không tự viết lại trạng thái đã lưu.
- `Optional` và `Alternative` có ngữ cảnh membership/choice; `Requires` có `allOf` và `anyOf` với validation. Blueprint cấm suy ra evidence tương đương từ alternative. Java/.NET/TypeScript là lựa chọn track có scope, không bị tuyên bố tương đương tổng quát.
- §4.1 quy định required choice group phải có ít nhất một lựa chọn, optional group có thể rỗng; chọn nhiều candidate không nhân đôi attainment. §4.2 yêu cầu hợp prerequisite graph AND/OR acyclic, tránh phụ thuộc vào lựa chọn runtime để hợp thức hóa vòng lặp.
- Creator material là resource riêng, ánh xạ nhiều-nhiều, Course/Lesson gắn exact immutable publication version/segment; republish không tự đổi mapping/path. External references ghi locator/date/availability limit. Graph mapping không cấp entitlement và không khóa Unit/đường free. Resource owner tiếp tục kiểm soát quyền truy cập.
- Các phần 6–14 có editorial workflow/ownership, resource mapping, custom path, tách activity/evidence/coverage, Review và Interview scope, UX/recovery, Java Backend walkthrough có giới hạn, JD future contract, acceptance packages không mở M-stage, cross-IT examples và ADR reconciliation. Những phần này giữ rõ proposed design so với runtime/human evidence.
- Course/Knowledge và Learning giữ ownership boundary; source/API hiện có hỗ trợ kết luận này. Mô hình đích được gọi rõ là `PROPOSED DESIGN`; phần audit cũ nêu migration/reconciliation được ghi là đề xuất trước clarification, không phải mandate hiện hành.
- Trạng thái được ghi đúng: M6 vẫn IN PROGRESS, M6-6 acceptance PARTIAL, M7–M9 chưa mở. Browser/API/database observations tách riêng; không dùng owner public API để tuyên bố Gateway journey pass, không gọi fixture là human validation. Human usefulness/effectiveness/reviewer capacity vẫn pending nếu tiêu chí đó được yêu cầu.

## Kết luận review

Blueprint nhất quán với product direction được steering mới nhất và đủ rõ về ontology tối thiểu, reuse, prerequisite/choice semantics, Creator resources, version correctness và evidence boundary. Review disposition: **DESIGN REVIEW PASS**. Đây chỉ là chấp nhận chất lượng tài liệu thiết kế; không phải runtime, human, implementation, M6 closure hay stage authorization. Không có migration/data conversion hoặc implementation được thực hiện.
