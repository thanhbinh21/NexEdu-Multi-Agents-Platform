# NexEdu — Product Foundation Audit và kế hoạch xử lý

Ngày audit gốc: 24/09/2026. Cập nhật đối chiếu source/worktree: 25/09/2026.

Trạng thái: tài liệu bàn giao từ audit source và research external constraints; worktree đã có một phần thay đổi xử lý findings, chưa đóng runtime acceptance. Lượt cập nhật này chỉ sửa tài liệu, không triển khai application code.

Mục đích: lưu đầy đủ phân tích, findings, dependency, constraints, acceptance criteria và thứ tự xử lý để tiếp tục công việc. Tài liệu không phải bằng chứng các gap đã được sửa, không tự cho phép thay đổi kiến trúc hoặc dữ liệu dùng chung.

## 1. Product direction và phạm vi

NexEdu hướng tới nền tảng để Creator chia sẻ knowledge package có phạm vi rõ, ngắn gọn, đúng, đủ và có giá trị thực tế. Không mặc định Course là curriculum dài gồm nhiều chapter, video và lesson.

Mục tiêu là giúp Learner đạt learning outcome xác định với lượng nội dung và hoạt động hợp lý, có evidence để biết đã hiểu hoặc còn thiếu gì. Không tối ưu lượng nội dung tiêu thụ; không buộc học hàng giờ chỉ vì package mang tên Course.

Câu hỏi nền tảng: **Một Course hợp lệ và có chất lượng trên NexEdu thực sự là gì?**

Audit theo dependency:

Creator Trust → Course Quality → Discovery/Decision → Learning → Evidence → Progress/Knowledge State → Completion → AI Enhancement.

Trong scope:

- Định nghĩa Course, publish readiness, learning-content semantics và chất lượng promise.
- Creator Trust và professional evidence cần thiết cho Learner đánh giá Creator/Course.
- Creator–Course relevance; discovery, search, listing, card và detail.
- Learning, practice, feedback, next action, review, completion và certificate.
- Journey FREE/PAID, enrollment, entitlement, preview và version.
- AI opportunities gắn với problem cụ thể, có giới hạn authority.

Ngoài scope:

- Creator/Admin operational workflow đầy đủ.
- Thiết kế Agent, chatbot hoặc AI orchestration trước khi foundation rõ.
- Triển khai code, schema, API, service hoặc component mới trong lượt lập tài liệu.
- Human study, recruitment và thesis experiment. Khi cần independent human evaluation, ghi `HUMAN VALIDATION PENDING`; không chặn technical baseline có thể kiểm chứng tự động.

## 2. Kết luận và phạm vi bằng chứng

**Foundation hiện ở mức PARTIAL, với các bất nhất ảnh hưởng trực tiếp đến quyết định học, mua và hoàn thành.** Nhiều capability cần thiết đã tồn tại. Gap lớn nhất là chúng chưa cùng thực thi một định nghĩa Course thống nhất.

Ba phát hiện ưu tiên tại audit gốc 24/09/2026; disposition hiện tại nằm trong bảng cập nhật bên dưới:

1. Giá không cùng nguồn: listing/checkout đọc `Course.price`; detail đọc published `CourseVersion.price`.
2. Publish chưa bảo đảm chất lượng: Course có thể không có assessment, không có mapping outcome–evidence, thậm chí chứa lesson không có nội dung.
3. Hai logic học song song: Course completion dựa lesson/assessment bắt buộc; Goal Pack có claim-level evidence và knowledge state chặt hơn. Chưa có contract xuyên suốt hai nhánh.

### Bằng chứng đã thu

- Inspect Prisma schemas, API/controllers, frontend, completion/grading evaluators, knowledge-state policy, seed và test source liên quan.
- Đọc tài liệu LinkedIn/GitHub chính thức để xác minh giới hạn external data.
- Kiểm tra HTTP tới `http://localhost:3000/courses`, cả trong và ngoài sandbox: không kết nối được, `HTTP 000` và `curl: (7)`.
- Có thay đổi sẵn trong worktree, chủ yếu Technology Radar, schema và seed; audit đọc trạng thái workspace hiện tại, không sửa/revert các thay đổi đó.

### Chưa xác minh

- Chưa quan sát UI trong browser hoặc chạy journey runtime hiện tại.
- Chưa đọc dữ liệu DB để đếm số Course/Creator bị ảnh hưởng.
- Chưa chạy test, build, lint, migration, seed hoặc khởi động server cho audit.
- Test source và báo cáo cũ chỉ là bằng chứng hỗ trợ; không thay cho passing runtime evidence ở trạng thái hiện tại.
- Không kết nối được server local không phải bằng chứng sản phẩm hỏng.

Các nhãn `BROKEN` trong findings gốc chỉ rõ lỗi suy ra từ source ngày audit, chưa tuyên bố đã tái hiện runtime. Line references là vị trí tại thời điểm audit; cần tìm lại symbol nếu source đổi. Không dùng nhãn lịch sử để kết luận lỗi vẫn tồn tại sau thay đổi worktree.

### Cập nhật baseline và disposition — 25/09/2026

Đã đối chiếu diff và source liên quan trong worktree, gồm backend, frontend và test source. Worktree có thay đổi chưa commit ngoài Technology Radar; không quy các thay đổi đó cho lượt cập nhật tài liệu này. Bảng dưới ghi nhận implementation hiện có, không chứng nhận fix đã đúng hoặc đã đủ regression coverage.

| Finding | Bằng chứng source hiện tại | Disposition và phần cần làm tiếp |
|---|---|---|
| F3 — content rỗng | `computePublishGuard` trong [Course controller](../services/course-service/src/course/course.controller.ts) tìm lesson có `videoUrl:null` và `content:null`/`''`, rồi từ chối publish | Đã có guard một phần; cần kiểm tra whitespace, rich-text rỗng, media chưa sẵn sàng và mọi đường publish. Outcome coverage/promise quality chưa được guard này giải quyết. T0, T2, T3, T3a |
| F6 — public Pack | `listPublicPacks`/`getPublicPack` trong [Goal Pack controller](../services/course-service/src/goal-pack/goal-pack.controller.ts) đã bỏ điều kiện `courseId:null`, giữ projection metadata bằng `select` | Đã có code xử lý outline; cần xác minh guest/logged-in, protected content và human-readable outcomes. T0, T1, T4 |
| F7 — giá | [Course controller](../services/course-service/src/course/course.controller.ts) trả 409 khi đổi giá Course đang `PUBLISHED`; [publisher](../services/course-service/src/course/course-version.service.ts) ghi `Course.price` từ snapshot | Đã có code hạn chế drift; chưa thống nhất bằng một read authority. Cần kiểm tra unpublish/edit/republish, quote/order đang tồn tại và FREE/PAID/preview. T0, T1, T4 |
| F10 — completion | [Completion service](../services/learning-service/src/learning/completion.service.ts) lọc attempt theo `percentage >= policy.minPassScore`; [Course detail](../apps/web-client/src/app/courses/[slug]/page.tsx) đọc `completionDecision.outcome` | Đã có code xử lý score và authority UI; cần regression qua reconciler, progress API và UI, không chỉ gọi pure evaluator với passed IDs có sẵn. Knowledge State/completion semantics vẫn cần T6. T0, T1, T6 |
| F11 — access | [Enrollment controller](../services/learning-service/src/enrollment/enrollment.controller.ts) trả 409 cho enrollment revoked; [purchase component](../apps/web-client/src/app/courses/[slug]/enroll-button.tsx) polling progress mỗi 5 giây, timeout 2 phút | Đã có code xử lý revoked và chờ access; cần kiểm tra active/revoked, đồng bộ chậm, timeout/retry, refund/rebuy. Polling enrollment không tự chứng minh trạng thái payment authority. T0, T1, T4 |
| F1, F2, F4, F5, F8, F9 | Giữ làm backlog từ audit gốc; lượt cập nhật này không tái-audit toàn bộ các subsystem đó | Chưa đóng; T0 xác nhận lại baseline trước khi sửa, không suy ra còn nguyên lỗi hay đã hoàn tất chỉ từ bảng này |

Quy tắc cập nhật tiếp: mỗi finding ghi riêng **source hiện tại**, **test source**, **kết quả test/runtime**, **gap còn lại** và **task xử lý**. Chỉ đánh dấu hoàn tất khi acceptance của đúng phạm vi đã có evidence mới. Bằng chứng HTTP và external research ở trên thuộc audit gốc, không phải checks được chạy lại ngày 25/09.

### Phân loại findings

| Nhãn | Ý nghĩa |
|---|---|
| COMPLETE | Đủ bằng chứng cho toàn bộ phạm vi được tuyên bố, không chỉ route/API chạy |
| PARTIAL | Capability có thật nhưng chưa kín hoặc chưa đủ quality contract |
| BROKEN | Đường xử lý có mâu thuẫn cụ thể với contract/behavior được công bố |
| MISSING | Chưa thấy capability cần thiết trong phạm vi implementation đã inspect |
| INCONSISTENT | Các surface hoặc subsystem dùng semantics/nguồn authority khác nhau |
| CONFUSING | Learner dễ hiểu sai dù từng thao tác riêng có thể hoạt động |
| UNNECESSARY | Hoạt động bắt buộc chưa có lý do học tập đủ rõ |

Chưa có cơ sở xếp một journey end-to-end là `COMPLETE` trong lượt audit này. Không gán mọi nhãn cho đủ số lượng.

## 3. Course hiện tại thực sự là gì?

Theo implementation, có ba lớp:

| Lớp | Vai trò thực tế |
|---|---|
| `Course` + `Chapter` + `Lesson` | Aggregate có thể sửa; đồng thời còn cung cấp dữ liệu cho discovery và commerce |
| `CourseVersion` + section/lesson snapshots | Nội dung, promise và completion policy đã publish; enrollment pin vào version |
| `GoalLearningPackVersion` + `LearningUnit` | Knowledge package theo claim, prerequisite, source reference và evidence requirement; tham chiếu Course/version |

**Course hiện chưa đồng nghĩa với bounded knowledge package.** Nó chủ yếu là aggregate nội dung, thương mại và quyền học, có thêm promise dạng text. Knowledge semantics sâu hơn nằm ở Goal Pack.

Nguồn:

- [Snapshot publisher](../services/course-service/src/course/course-version.service.ts), `buildPublishedSnapshot`, khoảng dòng 70.
- [Course promise validator](../services/course-service/src/course/course-version.validator.ts), `CoursePromiseSchema`, dòng 4.
- [Goal Pack readiness](../services/course-service/src/goal-pack/goal-pack.controller.ts), `validateGoalPackReadiness`, khoảng dòng 265.

| Thuộc tính cần có | Implementation hiện tại | Phân loại |
|---|---|---|
| Learning outcome | Bắt buộc có chuỗi outcome; chưa kiểm tra đo được hay được nội dung/evidence hỗ trợ | PARTIAL |
| Phạm vi kiến thức | Description, category, outline; chưa có boundary được enforce | PARTIAL |
| Target audience | Bắt buộc danh sách text | PARTIAL |
| Prerequisites | Danh sách text, mặc định rỗng; chưa nối với claim ở Course thường | PARTIAL |
| Expected workload | Text ở promise; tổng `duration` ở catalog; phút ước tính ở unit | INCONSISTENT |
| Knowledge/learning units | Có thật trong Goal Pack; không bắt buộc cho Course | PARTIAL |
| Practice/verification | Assessment bindings có thể rỗng; Goal Pack chặt hơn | PARTIAL |
| Completion requirements | Snapshot deterministic có thật; chưa tương đương đạt outcome | INCONSISTENT |
| FREE/PAID | Suy từ giá; `lesson.isFree` còn dùng cho publish và preview | INCONSISTENT |
| Creator ownership | Có owner và guard publish; không chứng minh chuyên môn phù hợp | PARTIAL |
| Version | Snapshot, fingerprint, enrollment pin đã có; projection công khai/thương mại chưa thống nhất | PARTIAL |
| Publish readiness | Có eligibility, thumbnail, lesson, promise, transcript/assessment checks; thiếu quality contract chung | PARTIAL |

Không thấy yêu cầu toàn hệ thống phải có cùng số chapter, lesson hoặc phút học. Vấn đề là những gì một Course chứng minh được, không phải độ dài đồng đều.

### Quality contract ở mức sản phẩm đề xuất

Một Course hợp lệ là knowledge package có:

- Phạm vi và outcome cụ thể.
- Đối tượng/prerequisite rõ.
- Nội dung và hoạt động đủ phục vụ outcome.
- Workload trung thực, phân biệt phần cần thiết và phần bổ trợ.
- Creator có evidence liên quan, với provenance và trạng thái xác minh rõ.
- Giá/quyền truy cập rõ.
- Điều kiện hoàn thành kiểm chứng được trên version đã công bố.

Đây là tiêu chí sản phẩm để hoàn thiện capability hiện có, chưa phải đề xuất schema/API mới. Không đặt quota chapter, lesson hoặc phút. Một Course một unit vẫn có thể hợp lệ.

## 4. Findings chi tiết

Phần này giữ mô tả và counterexamples của audit gốc 24/09/2026 để truy vết. Các mục “Current observed system behavior” được hiểu tại thời điểm đó. Với F3, F6, F7, F10 và F11, dùng bảng disposition ngày 25/09 ở mục 2 để xác định việc còn lại; không dùng counterexample cũ như bằng chứng lỗi hiện hành.

### F1 — Creator Trust: có hồ sơ, thiếu provenance và verification theo từng evidence

**Phân loại:** PARTIAL.

**Problem:** duyệt hồ sơ Creator chưa đủ trả lời điều gì về chuyên môn đã được xác minh.

**Why it matters to Learner:** Learner có thể đánh đồng quyền publish, hồ sơ được duyệt và sự thật nghề nghiệp đã được verify.

**Current observed system behavior:**

- Application lưu expertise, specialization, số năm kinh nghiệm, current job, bio, GitHub, LinkedIn, website, YouTube và file CV/chứng chỉ.
- Public profile hiển thị bio, chuyên môn, năm kinh nghiệm “được khai báo”, proof-of-work links và badge “hồ sơ đã được duyệt”.
- Approval phục vụ publishing eligibility; không có bằng chứng nó verify từng professional fact.

**Existing capability that can be reused:** application, review metadata, proof links và public profile.

**Gap:** chưa thấy professional evidence có provenance riêng, lịch sử việc làm/học vấn có cấu trúc, publication/project records hoặc kết quả verify từng fact. Upload chứng chỉ không đồng nghĩa chứng chỉ hợp lệ.

**Desired product outcome:** Learner phân biệt được tự khai báo, dữ liệu external, fact đã verify và nội dung AI extract/summarize.

**Constraints / invariants:** badge approval chỉ nói đúng phạm vi duyệt; sửa bio/link không tự kế thừa verification cũ; không công khai CV/giấy tờ riêng tư ngoài quyền cho phép.

**Acceptance criteria:**

- [ ] Mỗi evidence công khai nêu nguồn và trạng thái.
- [ ] Approval account/publishing được phân biệt với verification từng fact.
- [ ] Evidence mới hoặc đã sửa không tự mang nhãn verified từ lần duyệt cũ.
- [ ] Không biến AI summary thành professional fact đã xác minh.

**AI opportunity:** A2 — extraction/summarization có citation, không cấp verification.

**Unknowns:** dữ liệu evidence thực trong DB; độ đầy đủ của hồ sơ đã duyệt; consent công khai và xử lý các file hiện có.

**Source evidence:** [application schema](../services/auth-service/prisma/schema.prisma), `InstructorRequest`, dòng 183; [credibility projection](../services/auth-service/src/internal/internal.service.ts), `getInstructors`, dòng 74; [public profile](../apps/web-client/src/app/instructors/[slug]/page.tsx), phần credibility, dòng 124.

### F2 — Creator–Course relevance chưa được thể hiện

**Phân loại:** MISSING.

**Problem:** uy tín chung không chứng minh Creator phù hợp với Course cụ thể.

**Why it matters to Learner:** kinh nghiệm frontend không tự trở thành evidence chuyên môn distributed systems.

**Current observed system behavior:** Course detail nhận tên, bio, avatar và profile link. Expertise ở hồ sơ Creator; Course có category/skill mappings. Chưa thấy quan hệ professional evidence–subject–outcome được lưu hoặc trình bày.

**Existing capability that can be reused:** profile, proof links, skill vocabulary và Course outcomes.

**Gap:** thiếu giải thích có nguồn về evidence nào hỗ trợ việc dạy outcome nào.

**Desired product outcome:** Learner hiểu vì sao Creator phù hợp với chủ đề, kể cả khi evidence còn hạn chế.

**Constraints / invariants:** không suy expertise xuyên chủ đề chỉ từ chức danh, số năm kinh nghiệm, follower hoặc rating; AI không tự quyết định authoritative relevance/verification.

**Acceptance criteria:**

- [ ] Mỗi tuyên bố relevance dẫn evidence cụ thể và outcome/subject liên quan.
- [ ] Thiếu evidence được hiển thị trung thực.
- [ ] Link tự khai không được tự nâng thành chứng minh expertise.

**AI opportunity:** gợi ý mapping/diễn giải từ evidence; Creator/reviewer xác nhận phần thuộc trách nhiệm của họ.

**Unknowns:** mapping thủ công ngoài các luồng đã inspect; chất lượng thật của link proof-of-work.

**Source evidence:** [Course instructor projection](../services/course-service/src/course/course.controller.ts), khoảng dòng 863; [course schema và skill mappings](../services/course-service/prisma/schema.prisma).

### F3 — Publish readiness chưa phải Course quality contract

**Phân loại:** PARTIAL.

**Problem:** `PUBLISHED` chưa bảo đảm lời hứa rõ, nội dung đủ và có cách kiểm chứng.

**Why it matters to Learner:** Learner có thể ghi danh/mua một package chưa đủ để đạt điều đã được hứa.

**Current observed system behavior:**

- Guard kiểm tra thumbnail, có lesson và tương quan giá/`isFree`.
- Promise kiểm tra chuỗi/danh sách; chưa enforce outcome đo được, coverage hoặc workload hợp lý.
- Assessment không bắt buộc.
- Lesson không có video trở thành `ARTICLE`, nhưng content có thể rỗng.
- Publish đưa toàn bộ chapter/lesson vào snapshot và đánh dấu published.

**Counterexample suy ra từ source:** Creator đủ eligibility, Course có thumbnail, một lesson `isFree=true` không có video/content, promise đủ độ dài và `requiredAssessmentKeys=[]` không gặp validation nội dung tương ứng trong đường publish đã đọc. Chưa tuyên bố đã quan sát bản ghi như vậy trong DB.

**Existing capability that can be reused:** snapshot, eligibility guard, transcript approval, assessment ownership/status checks.

**Gap:** content availability, outcome coverage, scope/workload hợp lý và promise–completion consistency.

**Desired product outcome:** Course ngắn hoặc dài đều có lời hứa cụ thể, nội dung đủ và verification tương xứng.

**Constraints / invariants:** không áp quota độ dài; không dùng AI làm published-content approval authority; preserve snapshot/version contracts.

**Acceptance criteria:**

- [ ] Course một unit có thể publish khi đủ contract.
- [ ] Chặn lesson rỗng hoặc nội dung chưa sẵn sàng.
- [ ] Outcome placeholder không được coi là quality-ready.
- [ ] Mọi outcome công bố có nội dung/hoạt động hỗ trợ và cách đánh giá phù hợp.
- [ ] Completion summary khớp policy thực thi.

**AI opportunity:** A1 — phát hiện scope rộng/outcome mơ hồ, không quyết định publish.

**Unknowns:** số Course published thiếu content/evidence; chapter/lesson chưa sẵn sàng có bị đưa vào publish thực tế không.

**Source evidence:** [publish guard](../services/course-service/src/course/course.controller.ts), dòng 229; [lesson input](../services/course-service/src/lesson/lesson.controller.ts), dòng 15; [snapshot builder](../services/course-service/src/course/course-version.service.ts), dòng 70.

### F4 — Semantic chain mạnh ở Goal Pack nhưng chưa bao phủ Course

**Phân loại:** INCONSISTENT.

**Problem:** cùng là Course nhưng có nhánh chỉ biết lesson đã đi qua, có nhánh biết claim đã có evidence.

**Why it matters to Learner:** gap/mastery/personalization không có độ tin cậy đồng đều giữa các Course.

**Current observed system behavior:** Goal Pack kiểm tra claim coverage, unit references, source version/URI, prerequisite cycle và producer readiness qua Learning Service. Course promise vẫn là chuỗi, không bắt buộc map tới những requirement này.

**Existing capability that can be reused:** claim/unit vocabulary, readiness validators, producer contracts và Knowledge State Service.

**Gap:** binding và coverage xuyên Course outcome–unit–evidence, không phải thiếu toàn bộ knowledge model.

**Desired product outcome:** mọi outcome dùng cho gap/mastery/recommendation có lineage rõ tới content và evidence.

**Constraints / invariants:** outcome chưa map không được suy thành mastery; version change không âm thầm tái diễn giải evidence cũ; services không đọc DB của nhau.

**Acceptance criteria:**

- [ ] Outcome được dùng downstream có mapping đầy đủ và kiểm chứng được.
- [ ] Producer thiếu/unavailable giữ trạng thái chưa đủ evidence.
- [ ] Evidence chỉ áp dụng đúng requirement và version tương ứng.
- [ ] Course republish không làm hỏng nghĩa của Pack/enrollment đang pin version cũ.

**AI opportunity:** không dùng AI tự điền mapping rồi coi đó là sự thật.

**Unknowns:** tỷ lệ Course map vào published packs; mapping đúng ngữ nghĩa hay chỉ đúng identifier; ảnh hưởng của republish lên pinned Pack.

**Source evidence:** [pack publisher/preflight](../services/course-service/src/goal-pack/goal-pack.controller.ts), dòng 667; [knowledge normalization](../services/learning-service/src/foundation/knowledge-state.service.ts), dòng 107.

### F5 — Workload chưa đáng tin và baseline nội dung không đồng đều

**Phân loại:** INCONSISTENT.

**Problem:** con số thời gian chưa chắc phản ánh công việc thực tế hoặc giá trị học.

**Why it matters to Learner:** khó chọn package phù hợp quỹ thời gian; package dài có thể trông giá trị hơn chỉ vì duration được gán lớn.

**Current observed system behavior:**

- Course workload là text; card dùng tổng `duration`; unit dùng `estimatedMinutes`.
- Catalog seed dùng khuôn ba section/tám lesson, có article vài câu nhưng gán 720–1800 giây.
- Backfill tạo outcome “hoàn thành nội dung” và workload chưa xác minh.
- Canonical knowledge units có mental model, examples, counterexamples, practice và source references sâu hơn catalog placeholders.

**Existing capability that can be reused:** duration, unit estimates, canonical unit content và legacy quality markers.

**Gap:** chưa phân biệt thời lượng media, đọc, practice, verification; thiếu cơ sở và độ chắc chắn của estimate.

**Desired product outcome:** Learner biết tổng công sức dự kiến và phần bắt buộc/bổ trợ; Course ngắn không bị coi là kém vì ít bài.

**Constraints / invariants:** không dùng fixture placeholder làm bằng chứng content quality; legacy chưa thẩm định không tự thành native quality; không chuẩn hóa độ dài bằng cách nhồi nội dung.

**Acceptance criteria:**

- [ ] Card/detail/unit thống nhất ý nghĩa thời gian.
- [ ] Workload bao gồm hoạt động cần thiết, không chỉ video duration.
- [ ] Legacy chưa xác minh được nhận diện rõ.
- [ ] Nội dung demo/placeholder được phân biệt với package đạt quality contract.

**AI opportunity:** hỗ trợ estimate hoặc phát hiện bất thường, dựa trên nội dung/hoạt động đã duyệt.

**Unknowns:** seed nào đang active trong DB; các bài mẫu đã được thay chưa; độ chính xác của workload estimates.

**Source evidence:** [catalog fixture](../scripts/seed/catalog.ts), dòng 33; [canonical unit content](../scripts/seed/canonical-content.ts); [legacy backfill](../services/course-service/src/scripts/backfill-phase2-course-versions.ts), dòng 38.

### F6 — Discovery trả lời được một phần; Public Pack có lỗi projection

**Phân loại:** PARTIAL / BROKEN.

**Problem:** thiếu thông tin so sánh outcome/fit/Creator; package có thể mất outline trên trang giới thiệu.

**Why it matters to Learner:** khó biết nên học/mua gì và vì sao; package trông rỗng dù có nội dung được bảo vệ.

**Current observed system behavior:**

- Course detail có outcomes, audience, workload, prerequisites, completion summary.
- Card tập trung giá, rating, lượt học, số bài, duration; không có outcome/Creator relevance.
- Search tìm title/description, lọc category/level/price/rating.
- Publish Pack bắt buộc unit có `courseId`; public list/detail chỉ chọn unit có `courseId:null`.
- Pack qua publisher hiện tại sẽ không có unit trong public projection.
- Trang Pack detail dùng public action cả khi đã đăng nhập.
- Public API không trả requirement descriptions; UI bỏ target claim chứa dấu `.`, nên claim dạng identifier có thể biến mất.

**Existing capability that can be reused:** card/detail, promise sections, published snapshots và safe metadata projection.

**Gap:** public outline/outcome hữu ích, outcome-based comparison, Creator relevance và price/value explanation.

**Desired product outcome:** guest trả lời được vấn đề, outcome, fit, workload, Creator, giá trị mua và điều kiện hoàn thành trước khi quyết định.

**Constraints / invariants:** listing không dùng draft promise; metadata công khai không cấp entitlement hoặc lộ protected content.

**Acceptance criteria:**

- [ ] Pack có protected units vẫn hiện outline hợp lệ.
- [ ] Human-readable outcomes không biến mất do lọc identifier.
- [ ] Course card/detail hỗ trợ quyết định, không chỉ đếm nội dung.
- [ ] Không đánh dấu flow COMPLETE chỉ vì route trả 200.

**AI opportunity:** chưa cần AI để sửa projection hoặc thiếu metadata.

**Unknowns:** runtime guest/logged-in cho Pack tạo qua publisher, không chỉ seeded Pack; dữ liệu thực đang bị lọc.

**Source evidence:** [Course detail](../apps/web-client/src/app/courses/[slug]/page.tsx), dòng 132; [course card](../apps/web-client/src/components/shared/public-course-card.tsx), dòng 8; [public Pack API](../services/course-service/src/goal-pack/goal-pack.controller.ts), dòng 736; [Pack detail UI](../apps/web-client/src/app/learning-packs/[packKey]/page.tsx).

### F7 — Giá, FREE/PAID và preview dùng semantics khác nhau

**Phân loại:** BROKEN / INCONSISTENT.

**Problem:** giá Learner nhìn thấy có thể khác giá tạo đơn; “miễn phí” và “preview” không rõ nghĩa.

**Why it matters to Learner:** ảnh hưởng trực tiếp quyết định mua và kỳ vọng quyền truy cập.

**Current observed system behavior:**

- Update sửa `Course.price` mà không buộc republish.
- Listing và internal commerce đọc giá đó; public detail đọc published snapshot.
- Publish coi `isFree=false` là paid lesson nên chặn Course giá 0 có lesson như vậy.
- Legacy playback cho free lesson đi qua mà không enrollment check.
- Course detail ghi “miễn phí sau khi ghi danh” và không có preview action tương ứng.

**Existing capability that can be reused:** order amount/version snapshots, entitlement checks và publish snapshots.

**Gap:** commercial truth thống nhất giữa discovery, quote, order, enrollment; preview policy nhất quán.

**Desired product outcome:** Learner biết chính xác giá trị package/version/quyền truy cập đang mua.

**Constraints / invariants:** FREE/PAID là trạng thái Course; preview là quyền xem một phần, không thay thế nhau; AI không quyết định price/payment/entitlement.

**Acceptance criteria:**

- [ ] Sửa draft price không làm listing/detail/checkout bất đồng.
- [ ] Order giữ quote đã được chấp nhận, không đổi theo draft edit sau đó.
- [ ] FREE Course không bị đánh đồng với mọi lesson là public preview.
- [ ] Preview behavior nhất quán giữa UI, Gateway, Course và Media delivery.

**AI opportunity:** không áp dụng cho authority thương mại.

**Unknowns:** tái hiện price drift; Gateway route thực tế của legacy playback; preview theo media type và version.

**Source evidence:** [listing/detail/update](../services/course-service/src/course/course.controller.ts), dòng 322, 868, 1538; [internal Course projection](../services/course-service/src/internal/internal.controller.ts), dòng 115; [payment Course client](../services/payment-service/src/lib/course-client.ts); [legacy playback](../services/course-service/src/lesson/lesson.controller.ts), dòng 346.

### F8 — Course learning còn buộc tiêu thụ toàn bộ nội dung

**Phân loại:** UNNECESSARY / CONFUSING.

**Problem:** người đã hiểu vẫn phải hoàn thành từng lesson để đạt Course completion.

**Why it matters to Learner:** tốn thời gian cho nội dung không còn cần thiết; progress khuyến khích tiêu thụ thay vì chứng minh outcome.

**Current observed system behavior:**

- Publisher đặt mọi lesson `isRequired=true`.
- Upload video dùng ngưỡng 80%; YouTube/article dùng acknowledgement.
- Watch evidence lấy từ resume position, không phải bằng chứng hiểu hoặc tổng thời gian xem thực.
- Start/resume chọn lesson dở/chưa hoàn thành theo thứ tự.
- Assessment bắt buộc hiển thị ở lesson cuối.

**Existing capability that can be reused:** resume, navigation, assessment panel, Goal Journey, unit-based learning.

**Gap:** lựa chọn hoạt động dựa trên requirement còn thiếu trong Course flow; phân biệt core và supporting content.

**Desired product outcome:** Learner đi thẳng tới phần cần học/kiểm chứng; phần bổ trợ có vai trò rõ.

**Constraints / invariants:** không gọi watch/acknowledgement là mastery; một hoạt động bắt buộc phải có lý do học tập cụ thể.

**Acceptance criteria:**

- [ ] Evidence đủ cho outcome không tạo thêm nghĩa vụ xem nội dung không phục vụ requirement nào.
- [ ] Next action chỉ rõ phần còn thiếu và lý do cần làm.
- [ ] Resume state và knowledge evidence được diễn đạt khác nhau.
- [ ] Hoạt động bắt buộc ngoài outcome evidence có mục đích được công bố.

**AI opportunity:** A3 — giải thích concept/feedback, không thay đổi evidence.

**Unknowns:** seek/resume behavior thực; Learner đủ evidence còn bị giữ ở đâu; Course nào cần activity completion ngoài outcome evidence.

**Source evidence:** [publisher/rules](../services/course-service/src/course/course-version.service.ts), dòng 64 và 92; [start/resume](../apps/web-client/src/app/learn/[courseId]/page.tsx), dòng 28; [lesson evidence](../services/learning-service/src/learning/learning.controller.ts), dòng 435; [assessment placement](../apps/web-client/src/app/learn/[courseId]/lesson/[lessonId]/page.tsx), dòng 247.

### F9 — Evidence/knowledge state có nền tốt; recommendation chưa đồng nhất

**Phân loại:** PARTIAL / INCONSISTENT.

**Problem:** một số kết quả dựa claim evidence; một số recommendation dựa enrollment/projection ngoài goal hiện tại.

**Why it matters to Learner:** recommendation có thể không giải quyết điều đang thiếu, dù được trình bày như next action phù hợp.

**Current observed system behavior:**

- Objective evidence có item results, version, provenance và supersession.
- Knowledge policy phân biệt `UNKNOWN`, `INSUFFICIENT`, `DEMONSTRATED`, `VERIFIED`, `STALE`, `CONFLICT`.
- Self-report/training không được dùng làm bằng chứng chính thức trong claim-level policy.
- Goal Journey dùng pinned requirements.
- `/recommendations/next` còn lấy latest enrollment, gap rows theo user và gán nhiều eligibility flags bằng `true`.
- Action wrapper recommendation tồn tại nhưng chưa thấy caller UI ngoài khai báo trong phạm vi search.

**Existing capability that can be reused:** deterministic grading/evidence, Knowledge State Service, Goal Journey và reason codes.

**Gap:** phạm vi goal/version và cách chứng minh eligibility của recommendation chưa thống nhất; chất lượng phép đo chưa được chứng minh chỉ bằng structural validity.

**Desired product outcome:** next action giải quyết requirement còn thiếu, có lý do và target hợp lệ.

**Constraints / invariants:** không gọi compatibility recommendation là personalized knowledge guidance nếu thiếu input; failed/stale/conflicting evidence không thành mastery.

**Acceptance criteria:**

- [ ] Hai goal khác nhau không lẫn gap/task.
- [ ] Target không có entitlement được thể hiện đúng.
- [ ] Không gợi ý Course chỉ vì mới ghi danh khi nó không phục vụ goal.
- [ ] Evidence thiếu, sai, stale và conflict giữ đúng state/reason.

**AI opportunity:** chỉ diễn giải deterministic decision.

**Unknowns:** consumer nào còn dùng endpoint compatibility; coverage evidence thực; chất lượng rubric/item so với outcome. Independent human validity study là phần riêng, không chặn technical checks.

**Source evidence:** [grading](../services/learning-service/src/assessment/deterministic-grading.service.ts), dòng 49; [knowledge policy](../packages/types/src/knowledge-state.ts), dòng 78; [recommendation](../services/learning-service/src/foundation/foundation.controller.ts), dòng 517; [Goal Journey](../services/learning-service/src/foundation/goal-journey.service.ts).

### F10 — Progress, completion và certificate chưa cùng ý nghĩa

**Phân loại:** BROKEN / INCONSISTENT.

**Problem:** “100%”, “hoàn thành”, “đã hiểu” và certificate có thể chỉ các trạng thái khác nhau nhưng chưa diễn đạt nhất quán.

**Why it matters to Learner:** Learner có thể nhận tín hiệu thành công không phản ánh điều đã học được, hoặc UI cho rằng hoàn thành nhưng backend từ chối.

**Current observed system behavior:**

- Progress chủ yếu là tỷ lệ lesson đã hoàn thành.
- Reconciler kiểm tra lesson evidence và passed assessment IDs rồi cấp certificate.
- Course completion không yêu cầu Knowledge State đạt outcome.
- Course detail tự suy completion từ số lesson; backend review kiểm tra authoritative completion decision.
- `completionPolicy.minPassScore` chỉ tham gia fingerprint, không được dùng trong quyết định completion.
- Grading dùng `AssessmentVersion.passScore`.

**Counterexample suy ra từ source:** Course policy yêu cầu 90, assessment pass ở 60; attempt 70 điểm được đánh dấu passed và có thể thỏa completion khi các yêu cầu khác đủ. Chưa tái hiện runtime.

**Existing capability that can be reused:** evaluator, version pin, decision fingerprint, outbox, certificate lifecycle.

**Gap:** một nghĩa rõ cho completion và UI đọc đúng authority; reconciliation giữa completion promise và score policy.

**Desired product outcome:** progress về nội dung, trạng thái kiến thức và completion được phân biệt; certificate nói đúng phạm vi đã chứng minh.

**Constraints / invariants:** FREE/PAID dùng cùng chuẩn evidence nếu công bố cùng outcome; AI không grade, cấp mastery/completion/certificate.

**Acceptance criteria:**

- [ ] 100% nội dung nhưng assessment chưa đạt vẫn chưa completed.
- [ ] Completion summary khớp policy thực thi.
- [ ] Score policy được thực thi nhất quán, không có field tạo kỳ vọng nhưng bị bỏ qua.
- [ ] Enrollment cũ không bị suy completion theo số lesson của public version mới.
- [ ] Certificate có ý nghĩa rõ và lifecycle đúng khi revoke/regrade.

**AI opportunity:** chưa cần AI.

**Unknowns:** runtime lệch pass score, republish, assessment-only missing, retry/regrade, certificate revoke.

**Source evidence:** [evaluator](../services/learning-service/src/learning/completion-evaluator.ts), dòng 25; [reconciler](../services/learning-service/src/learning/completion.service.ts), dòng 26; [detail heuristic](../apps/web-client/src/app/courses/[slug]/page.tsx), dòng 56.

### F11 — Commerce backend có nền, journey trạng thái chưa kín

**Phân loại:** PARTIAL / CONFUSING.

**Problem:** đã trả tiền, đã ghi danh và có quyền học là các thời điểm khác nhau; UI chưa dẫn Learner xuyên các trạng thái này rõ ràng.

**Why it matters to Learner:** không biết có thể vào học chưa, có cần trả lần nữa không hoặc xử lý thế nào khi đồng bộ chậm.

**Current observed system behavior:**

- FREE tạo enrollment và outbox trực tiếp.
- PAID tạo SePay order; webhook kiểm tra payment rồi outbox/consumer cấp enrollment.
- Có pin version, xử lý lặp và refund/revoke.
- Purchase UI hiển thị QR và lời giải thích “webhook”; component này chưa theo dõi trạng thái payment-to-access.
- Free-enroll trả “đã ghi danh” khi thấy enrollment tồn tại trước khi phân biệt `revokedAt`; có thể success nhưng vẫn bị deny khi học.

**Existing capability that can be reused:** order, payment verification, transactional outbox, consumer, enrollment và revoke machinery.

**Gap:** trạng thái Learner hiểu được: chờ thanh toán, đã nhận tiền/chờ quyền học, có quyền, đã thu hồi và hướng khôi phục.

**Desired product outcome:** quyền truy cập và bước tiếp theo rõ, không yêu cầu Learner hiểu webhook/Kafka.

**Constraints / invariants:** mua là nhận quyền truy cập theo điều kiện công bố, không mặc định sở hữu bản quyền; payment thành công không phải evidence học tập; không cấp entitlement từ client/AI.

**Acceptance criteria:**

- [ ] FREE không đi qua payment; PAID chỉ cấp quyền từ payment authority.
- [ ] Duplicate/late event không cấp sai version hoặc hồi sinh quyền đã thu hồi.
- [ ] UI cập nhật khi quyền active; giải thích trạng thái đồng bộ chậm/QR hết hạn.
- [ ] Enrollment revoked không trả success gây hiểu nhầm quyền học đang active.
- [ ] Refund/rebuy giữ đúng access và certificate lifecycle.

**AI opportunity:** không cần AI.

**Unknowns:** runtime FREE, PAID pending/success/delay/refund/rebuy, revoked enrollment và login-return.

**Source evidence:** [free enrollment](../services/learning-service/src/enrollment/enrollment.controller.ts), dòng 19; [purchase UI](../apps/web-client/src/app/courses/[slug]/enroll-button.tsx), dòng 33; [payment consumer](../services/learning-service/src/lib/kafka-consumer.ts), dòng 99; [SePay webhook](../services/payment-service/src/sepay/sepay.controller.ts).

## 5. Semantic chain: implementation và giới hạn

| Quan hệ | Bằng chứng implementation | Giới hạn |
|---|---|---|
| Course → Outcome | `CoursePromise`, published snapshot, detail UI | Outcome là text; chưa có coverage contract |
| Outcome → Claim/Concept | Claim requirements có ở Goal Pack | Chưa bắt buộc map từ Course outcomes |
| Claim → Learning Unit | Requirement `unitKeys`, blueprint claims, publish validation | Không tự bao phủ Course thường |
| Unit → Practice/Assessment | Content unit key, item/rubric references, producer preflight | Binding đúng ID chưa chứng minh đúng nội dung |
| Assessment → Evidence | Deterministic grading, item results, version/provenance | Chất lượng phép đo cần audit content |
| Evidence → Knowledge State | Normalization, exclusion, freshness, conflict, supersession | Cần published requirements đủ và đúng |
| Knowledge State → Next Action | Goal Journey thực thi | Endpoint recommendation khác vẫn có logic compatibility |
| Knowledge State → Course Completion | Chưa nối trong evaluator đã inspect | Course completion vẫn dựa lesson/assessment policy |
| Completion → Certificate | Reconciler và outbox thực thi | Certificate kế thừa chất lượng completion policy |

Không đúng khi kết luận mọi semantics chỉ nằm trong documentation. Chúng đã tồn tại trong code nhưng chưa áp dụng thống nhất cho mọi Course.

[Báo cáo acceptance cũ](../docs/evidence/full-system-audit-2026-09-22.md), dòng 9, ghi `PRODUCT CORE: COMPLETE`. Claim này không đủ chứng minh quality contract theo product direction hiện tại. Test đi qua route không chứng minh outcome có ý nghĩa hoặc workload hợp lý. Giữ báo cáo cũ như bằng chứng lịch sử, không dùng làm kết luận cho audit này.

## 6. Course discovery và quyết định học/mua

| Câu hỏi của Learner | Capability hiện có | Phần còn thiếu |
|---|---|---|
| Course giải quyết vấn đề gì? | Title/description | Scope/boundary đủ rõ và được kiểm tra |
| Tôi sẽ học được gì? | Promise outcomes | Outcome đo được và có evidence coverage |
| Có phù hợp trình độ không? | Level, target learners, prerequisites | Mapping prerequisite đáng tin và thiếu gì được diễn đạt rõ |
| Cần bao nhiêu thời gian? | Workload text, duration, unit estimates | Thống nhất ý nghĩa và cơ sở estimate |
| Nội dung quan trọng gồm gì? | Course outline, Pack units | Core/supporting distinction; public Pack projection lỗi |
| Creator là ai? | Name, bio, public profile | Evidence có provenance và verification riêng |
| Vì sao Creator liên quan chủ đề? | Expertise chung và proof links | Evidence–subject–outcome relevance |
| FREE hay PAID? | Price, enroll/purchase CTA | Commercial state nhất quán với preview |
| Trả tiền cho giá trị gì? | Description, outcomes, price | Package/access/value proposition đủ rõ |
| Điều kiện hoàn thành là gì? | Completion summary và policy | Summary–evaluator consistency; nghĩa của certificate |

Không coi các câu hỏi đã được trả lời chỉ vì UI có section hoặc API có field. Cần kiểm tra nội dung thật và hành vi từ discovery tới access.

## 7. FREE/PAID: journey phải kiểm chứng

| Điểm quyết định | FREE | PAID | Invariant chung |
|---|---|---|---|
| Giá | Không tạo payment order | Quote/order amount rõ | Listing/detail/quote nhất quán |
| Bắt đầu | Ghi danh miễn phí khi đủ điều kiện | Payment confirmation trước khi cấp quyền | Không cấp quyền từ client |
| Enrollment/access | Enrollment active, xử lý revoked rõ | Payment và entitlement có thể lệch thời điểm | UI phân biệt trạng thái |
| Preview | Không mặc định mọi nội dung public | Preview được công bố trước mua | Preview không phải commercial classification |
| Version | Pin version khi ghi danh | Pin version/quote theo order contract | Republish không đổi ngầm nghĩa đã nhận |
| Completion | Theo policy/evidence đã công bố | Theo policy/evidence đã công bố | Không khác chuẩn chỉ vì trả tiền |
| Certificate | Nói rõ có/không và điều kiện | Nói rõ có/không và điều kiện | Không đánh đồng payment với chứng minh năng lực |
| Thu hồi/khôi phục | Revoked không được báo active | Refund, delayed event, rebuy đúng lifecycle | Không hồi sinh quyền do event cũ |

Đây là tiêu chí kiểm chứng tương lai, không phải tuyên bố mọi behavior đã có hoặc đã chạy pass.

## 8. Creator evidence — research external constraints

Research chính thức thực hiện ngày 24/09/2026. Trước khi tích hợp thật, kiểm tra lại quyền API của ứng dụng và điều khoản đang áp dụng.

| Nguồn | Constraint đã xác minh hoặc cần giữ | Hướng phù hợp |
|---|---|---|
| LinkedIn URL | Link tự cung cấp không chứng minh account ownership/professional facts | Nhận link, ghi tự khai báo; Learner mở nguồn |
| LinkedIn OIDC | Lite profile; tài liệu nói rõ không xác minh danh tính | Không dùng sign-in làm badge verified expertise |
| LinkedIn Profile API | Restricted approval/agreement; lưu dữ liệu authenticated member cần permission | Chỉ chọn integration khi xác nhận quyền API thực có |
| LinkedIn scraping | User Agreement cấm scraping/copy profile bằng automation không được phép | Không chọn scraper làm foundation |
| GitHub | Public metadata có thể đọc không auth; limit thông thường 60 request/giờ/IP unauthenticated, 5.000/giờ authenticated | Creator cung cấp account/repository; API có giới hạn, cache, provenance |
| Website, CV, tài liệu Creator cung cấp | Quyền dùng phụ thuộc nguồn/sự cho phép; không có authority chung verify mọi fact | Ưu tiên link/file/thông tin chủ động cung cấp; extraction chỉ tạo draft |

Nguồn chính thức:

- [LinkedIn OIDC](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2).
- [LinkedIn Profile API](https://learn.microsoft.com/en-us/linkedin/shared/integrations/people/profile-api).
- [LinkedIn User Agreement](https://www.linkedin.com/legal/user-agreement).
- [GitHub Users API](https://docs.github.com/en/rest/users/users).
- [GitHub REST rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

GitHub bio/company cũng là tự khai báo. Repository, contribution hoặc quyền kiểm soát account cung cấp evidence hẹp; không tự chứng minh việc làm, trình độ hoặc expertise ở mọi chủ đề.

### Cơ chế sản phẩm nên hướng tới

- Creator chủ động cung cấp evidence hoặc cho phép dùng nguồn.
- Giữ nguồn, thời điểm, phạm vi cho phép và bản gốc có thể đối chiếu.
- Chuẩn hóa không làm mất sự khác biệt giữa fact và suy luận.
- AI output có nhãn riêng, citation và trạng thái draft.
- Verification ghi rõ fact nào được kiểm tra, bằng cách nào, trong phạm vi nào.
- Chưa chọn connector publications/credentials khi chưa xác định nguồn và quyền truy cập tương ứng.
- Khi fetch URL/file, kiểm soát URL/redirect, mạng nội bộ, kích thước, loại file và retention; không cần mở infrastructure mới chỉ để có checklist này.

## 9. AI opportunities sau foundation

Nền tái dùng: [draft assistance proposals](../services/course-service/src/draft-assistance/draft-assistance.service.ts), khoảng dòng 204, lưu source bundle/hash, citations, provider/model, proposal status và apply qua draft revision. Không cần bắt đầu bằng Agent orchestration.

### A1 — Course quality assistance

| Thành phần | Định nghĩa |
|---|---|
| Problem | Outcome mơ hồ, scope quá rộng, thiếu coverage |
| Baseline | Checklist và readiness deterministic |
| Trusted input/context | Draft content, outcomes, unit/evidence mapping, nguồn được duyệt |
| Model responsibility | Gợi ý thu hẹp scope, làm rõ outcome, chia bounded units, chỉ ra thiếu coverage |
| Explicit non-authority boundary | Không publish, approve hoặc tự tạo authoritative mapping |
| Fallback | Creator sửa thủ công theo checklist |
| Evaluation criteria | Phát hiện đúng gap trên Course ngắn/dài; không bịa evidence; giảm workload mà giữ outcome |

### A2 — Professional evidence extraction

| Thành phần | Định nghĩa |
|---|---|
| Problem | Hồ sơ/link/file khó chuẩn hóa |
| Baseline | Nhập tay và mở nguồn |
| Trusted input/context | Nội dung Creator cung cấp/cho phép, metadata nguồn |
| Model responsibility | Extract fact candidates, normalize, summarize có citation |
| Explicit non-authority boundary | Không verify identity, credential, employment hoặc expertise |
| Fallback | Hiển thị nguồn và thông tin tự khai |
| Evaluation criteria | Citation đúng; không thêm fact; phân biệt self-report/external/verified/AI; xử lý nguồn thiếu/mâu thuẫn |

### A3 — Concept và feedback explanation

| Thành phần | Định nghĩa |
|---|---|
| Problem | Learner chưa hiểu concept hoặc rationale |
| Baseline | Approved explanation và next action deterministic |
| Trusted input/context | Approved unit/context, item rationale, decision/evidence được phép xem |
| Model responsibility | Giải thích, tạo example/counterexample, diễn giải phần còn thiếu |
| Explicit non-authority boundary | Không đổi grade, mastery, completion, certificate hoặc access |
| Fallback | Rationale có sẵn, source references, next action deterministic |
| Evaluation criteria | Đúng context; không mâu thuẫn feedback; không lộ đáp án bị policy hạn chế; có ích trên scenario concept cụ thể |

Không có proposal AI làm source of truth cho payment, entitlement, authoritative grading, mastery, completion, certificate, Creator verification hoặc published-content approval.

## 10. Dependency và hướng xử lý

```mermaid
flowchart LR
    T["Creator Trust: PARTIAL"] --> Q["Course Quality: PARTIAL"]
    Q --> D["Discovery / Decision: PARTIAL, BROKEN"]
    D --> L["Learning: PARTIAL"]
    L --> E["Evidence: PARTIAL"]
    E --> K["Progress / Knowledge State: INCONSISTENT"]
    K --> C["Completion: INCONSISTENT, BROKEN"]
    C --> A["AI Enhancement: sau foundation"]
```

### Hướng khuyến nghị và trade-offs

| Hướng | Lợi ích | Giới hạn / chi phí | Đánh giá |
|---|---|---|---|
| Chỉ thêm field/copy ở UI | Nhỏ, dễ làm | Không sửa publish, evidence hoặc authority mismatch | Chỉ dùng cho gap trình bày đã có dữ liệu đúng |
| Hoàn thiện và nối contract hiện có | Tái dùng version, Pack, evidence, Goal Journey, outbox | Cần kiểm tra compatibility và coverage thật | Khuyến nghị |
| Xây subsystem Course/Agent mới | Tự do thiết kế | Nhân đôi semantics, tăng migration/operational cost, chưa có bằng chứng cần | Chưa chọn |

### Thứ tự ưu tiên

1. Khép sai lệch gây hiểu sai ngay: giá detail/checkout, public Pack mất outline, score policy không thực thi, enrollment revoked báo success. Đây là sửa consistency của capability hiện có, không cần chờ mở rộng AI.
2. Chốt semantics Creator Trust và Course quality: approved khác verified; evidence liên quan subject; outcome/scope/workload/verification rõ, không quota độ dài.
3. Đưa Course thường vào semantic contract có sẵn: hoàn thiện binding với claim/unit/evidence; chứng minh gap còn lại trước khi chọn model mới.
4. Hoàn thiện discovery và FREE/PAID decision: lời hứa/giá/version nhất quán; fit, giá trị mua, preview rõ.
5. Nối learning với evidence còn thiếu: reuse Goal Journey, practice, feedback, review; loại nghĩa vụ tiêu thụ không có mục đích.
6. Thống nhất progress, knowledge state, completion, certificate: authority/version/evidence rõ cho từng trạng thái.
7. Chỉ xét AI khi problem cụ thể còn tồn tại và baseline deterministic đã đủ.

Không chia lại phase chỉ vì repository từng dùng phase. Thứ tự trên là dependency/product impact, không phải giấy phép triển khai tất cả cùng lúc.

## 11. Checklist bàn giao thực hiện

Mọi checkbox dưới đây là acceptance chưa đóng. Một phần code đã có trong worktree theo bảng disposition mục 2; bước tiếp theo là review/verify phần đó và sửa gap còn lại, không triển khai lại mặc định.

### T0 — Xác nhận baseline và phạm vi ảnh hưởng

**Mục đích:** xác minh các findings source trên môi trường development và dữ liệu thật của repository.

**Dependencies:** không có; thực hiện trước khi tuyên bố runtime acceptance.

- [ ] Xác minh đúng target local development/disposable/test trước mọi thao tác data.
- [ ] Dùng môi trường/script/service có sẵn; không tạo stack hoặc harness riêng để né normal path.
- [ ] Inventory Course ngắn/dài, FREE/PAID, native/legacy, mapped/unmapped Pack.
- [ ] Inventory Creator evidence đang lưu/hiển thị; không in secret hoặc giấy tờ riêng tư.
- [ ] Đối chiếu thay đổi hiện có cho F3, F6, F7, F10, F11; kiểm tra counterexamples bằng dữ liệu disposable và ghi rõ đã bị chặn hay còn tái hiện.
- [ ] Ghi observed behavior, expected behavior, version và evidence; không coi nguồn cũ là fresh runtime.

**Exit:** biết finding nào tái hiện, dữ liệu nào bị ảnh hưởng và unknown nào còn chặn quyết định kỹ thuật.

### T1 — Khép lỗi consistency đã có bằng chứng source

**Dependencies:** T0 cho tái hiện và lựa chọn thay đổi tối thiểu; không cần AI.

- [ ] Giá/quote thống nhất giữa listing, detail, order và enrollment — F7.
- [ ] Public Pack trả outline/outcome hữu ích mà không lộ protected content — F6.
- [ ] Score contract công bố và evaluator không mâu thuẫn — F10.
- [ ] Enrollment revoked không báo như đang có quyền học — F11.
- [ ] Mỗi sửa đổi có regression qua normal route/service boundary phù hợp.

**Exit:** các scenario lỗi cụ thể không còn tái hiện; không thay đổi API contract ngoài phần cần thiết đã được xác định.

### T2 — Chốt trust và quality contract ở mức sản phẩm

**Dependencies:** audit F1–F5; không đòi triển khai Creator/Admin workflow đầy đủ.

- [ ] Nêu rõ ý nghĩa approved, self-reported, external, verified, AI-extracted.
- [ ] Nêu cách trình bày relevance của Creator với subject/outcome.
- [ ] Chốt tiêu chí Course hợp lệ theo mục 3, không quota chapter/lesson/phút.
- [ ] Chốt cách diễn đạt workload, completion và certificate.
- [ ] Phân biệt legacy/placeholder với package đạt readiness.
- [ ] Đối chiếu capability hiện có trước khi đề xuất field/model/interface mới.
- [ ] Phân loại điều kiện hard-block publish và cảnh báo; chốt cách xử lý legacy đã publish, không tự thu hồi enrollment hoặc rewrite snapshot cũ.

**Exit:** quality contract có acceptance criteria kiểm chứng được; các lựa chọn sản phẩm chưa quyết định được ghi rõ, không tự biến thành schema.

### T3 — Hoàn thiện semantic coverage

**Dependencies:** T2; reuse Goal Pack, Learning Unit, producer preflight và knowledge policy.

- [ ] Outcome dùng downstream map được tới claim/unit/evidence.
- [ ] Missing producer/mapping trả đúng trạng thái thiếu evidence, không suy đoán mastery.
- [ ] Version lineage giữ nguyên nghĩa khi republish.
- [ ] Kiểm tra mapping về ngữ nghĩa, không chỉ foreign key/identifier.
- [ ] Chỉ đề xuất phần mới sau khi chỉ rõ gap không thể khép bằng capability hiện có.

**Exit:** có traceable chain cho package canonical ngắn và dài, với negative cases thiếu/sai mapping.

### T3a — Enforce quality contract tại publish boundary

**Mục đích:** đưa contract T2 vào hành vi publish thực tế; canonical mapping đúng hoặc UI có cảnh báo chưa đủ bảo đảm Course mới publish đạt readiness.

**Dependencies:** T0 xác nhận guard hiện có; T2 chốt hard-block/warning; T3 cung cấp mapping dùng cho outcome coverage. Guard nội dung rỗng có thể review/verify sớm ở T1, không cần đợi toàn bộ semantic coverage.

**Boundary dự kiến:** Course controller/publish guard, Course version service/validator và readiness interfaces hiện có; tests trong `services/course-service/test/`. Không tự mở model mới hoặc đọc DB service khác.

- [ ] Kiểm kê các entry point có thể publish; enforce cùng contract trước khi tạo published snapshot hoặc đổi trạng thái Course.
- [ ] Từ chối publish lesson không có nội dung sử dụng được: null, chuỗi rỗng, whitespace, rich-text rỗng theo format được hỗ trợ; media bắt buộc chưa sẵn sàng phải trả lỗi rõ.
- [ ] Enforce outcome coverage và completion promise theo quyết định T2, dùng mapping T3; không coi text đủ độ dài hoặc ID hợp lệ là chứng minh đủ quality.
- [ ] Hard-block thất bại không tạo version published mới hoặc thay version đang phục vụ Learner. Cảnh báo chỉ áp dụng điều kiện được T2 xác định không chặn; không thay hard-block bằng badge.
- [ ] Giữ lineage của legacy/enrollment đã pin. Ghi rõ lộ trình sửa draft và điều kiện republish; không rewrite lịch sử để đạt contract mới.

**Verification dự kiến:** regression qua publish route/service thực cho từng negative case và package hợp lệ một/nhiều unit, FREE/PAID; kiểm tra trạng thái trước/sau publish bị từ chối và republish thành công. Sau đó kiểm tra discovery/learning vẫn dùng đúng version. Không chỉ test validator riêng hoặc fixture canonical đi vòng publisher.

**Exit:** mọi đường publish trong scope thực thi cùng hard-block contract; negative cases không thể trở thành package published mới, positive cases không bị quota chapter/lesson/phút chặn. Chỉ đóng sau passing evidence, không dựa riêng vào guard source.

### T4 — Hoàn thiện discovery và commercial decision

**Dependencies:** T1–T3 và T3a cho thông tin authoritative và readiness; reuse card/detail/profile/order. Có thể verify projection/commercial fixes sớm, nhưng chưa đóng quality claims trước T3a.

- [ ] Trả lời các câu hỏi Learner tại mục 6 bằng dữ liệu thật.
- [ ] Creator evidence/relevance đủ rõ trước quyết định học/mua.
- [ ] FREE/PAID và preview không nhập nhằng.
- [ ] Pending payment, active access, revoked access và recovery được diễn đạt theo ngôn ngữ Learner.
- [ ] Kiểm tra guest, logged-in chưa enroll, đã enroll và đã revoked.

**Exit:** Learner có thể ra quyết định có căn cứ; route hoạt động riêng lẻ không đủ để đóng việc.

### T5 — Nối learning, evidence và next action

**Dependencies:** T3, T4.

- [ ] Start/resume phục vụ requirement còn thiếu, không chỉ lesson order khi đã có evidence đáng tin.
- [ ] Core/supporting activities có mục đích rõ; không buộc tiêu thụ thêm chỉ để tăng phần trăm.
- [ ] Practice/verification có feedback và bước tiếp theo tương ứng.
- [ ] Goal/version không lẫn evidence, gap hoặc recommendation.
- [ ] Review/training và delayed verification giữ đúng semantics.

**Exit:** journey Course → Start/Resume → Unit → Understand → Practice → Feedback → Next Action → Review hoạt động với evidence có lineage.

### T6 — Thống nhất completion và certificate

**Dependencies:** T2, T3, T3a, T5; các lỗi evaluator xác định ở T1 có thể được sửa sớm.

- [ ] UI đọc authority đúng cho progress/completion, không tự suy theo số lesson public mới.
- [ ] Completion policy, summary và assessment pass contract khớp nhau.
- [ ] Certificate công bố đúng giá trị đã chứng minh.
- [ ] FREE/PAID không khác chuẩn evidence khi hứa cùng outcome.
- [ ] Republish, retry/regrade, refund/revoke không tạo trạng thái mâu thuẫn.

**Exit:** hoàn thành package có nghĩa rõ và kiểm chứng được, không bị đồng nhất với lượng nội dung đã xem.

### T7 — Xét AI có baseline và evaluation

**Dependencies:** foundation tương ứng đã đạt acceptance; không tự mở Agent orchestration.

- [ ] Chọn A1/A2/A3 chỉ khi còn problem cụ thể.
- [ ] Dùng trusted context có quyền sử dụng và source provenance.
- [ ] Giữ non-authority boundary và deterministic fallback.
- [ ] Đánh giá bằng scenario đúng/sai/thiếu/mâu thuẫn context; không chỉ kiểm tra provider trả response.
- [ ] Thiếu credential báo đúng integration bị chặn; không bịa key hoặc dùng đó làm blocker cho phần deterministic.

**Exit:** AI hỗ trợ tác vụ xác định mà không thay thế authority hoặc che content-model gap.

## 12. Verification matrix cho lượt triển khai sau

Các checks này được lập kế hoạch, chưa chạy.

| Scenario quyết định | Bằng chứng cần thu |
|---|---|
| Course một unit và nhiều unit | Cùng đạt contract, không phụ thuộc quota lesson/phút |
| Course thiếu content sử dụng được | Publish bị từ chối; không tạo published snapshot mới hoặc thay version đang phục vụ |
| Outcome thiếu coverage bắt buộc theo T2 | Publish bị từ chối qua mọi entry point; badge/cảnh báo không thay hard-block |
| Điều kiện chỉ cảnh báo theo T2 | Hiển thị đúng giới hạn, không trình bày thành quality đã xác minh |
| Edit draft chưa republish | Listing, detail, quote, order không bất đồng |
| Published Pack có course-bound units | Guest thấy outline/outcome; protected content vẫn được bảo vệ |
| FREE/PAID | Login, enroll/pay, pending, active access, resume, refund/revoke/rebuy |
| Evidence thiếu/sai/stale/conflict | Knowledge state/next action đúng requirement và version |
| 100% lesson, assessment chưa đạt | UI không tuyên bố completed |
| Course/assessment pass-score khác nhau | Course 90, assessment 60, attempt 70 không đủ completion; kiểm tra thêm dưới/bằng/trên ngưỡng qua reconciler và API |
| Republish Course/Pack | Learner cũ giữ semantics đã pin; Learner mới thấy version phù hợp |
| Creator sửa evidence sau approval | Fact mới không tự thành verified |
| Retry/regrade/duplicate/late event | Evidence và access lifecycle nhất quán, không cấp nhầm quyền/kết quả |
| Placeholder/legacy workload | Không được trình bày như estimate đã xác minh |

Quy tắc thực hiện:

- Dùng automated tests, runtime/E2E, canonical seeded data và disposable accounts; không chờ người dùng thật.
- Chạy check hẹp nhất trước, tuần tự; chỉ mở rộng khi risk/failure evidence yêu cầu.
- Chọn package scripts sẵn có; không chạy nguyên workspace chỉ để có nhiều log.
- UI/browser ưu tiên Playwright MCP; E2E bền vững dùng suite chuẩn trong `tests/e2e/`.
- Test qua Web → Kong → owner service → database/event → UI khi scenario cần integration evidence.
- Không thay production path bằng simulation riêng của task.
- Tests giữ trong cây test theo convention package, không đặt cạnh source trừ exception có sẵn.
- Chỉ migration/seed/reset sau khi xác minh target development/disposable; không sửa migration history.
- Không install package/toolchain hoặc mở infrastructure mới nếu chưa được yêu cầu.
- Dừng process và dọn disposable resources do task tạo sau khi không cần.
- Không cần build/lint/test cho riêng thao tác lưu file Markdown này.

## 13. Unknowns, rủi ro và điều kiện đóng

### Unknowns phải làm rõ bằng source/runtime tiếp theo

- Số lượng và loại Course/Creator thực bị ảnh hưởng; dữ liệu seed nào đang active.
- Consumer nào còn dùng recommendation/mastery compatibility paths.
- Gateway/public playback/Media preview behavior thực.
- Version pin của enrollment, Pack và order trong các trường hợp republish.
- Quote/payment synchronization, revoked free enrollment, refund/rebuy thực tế.
- Chất lượng content và alignment giữa outcome, assessment item và rubric.
- Consent và phạm vi quyền sử dụng professional evidence hiện có.
- Quyền LinkedIn/GitHub integration thực của ứng dụng nếu quyết định tích hợp.

Những unknown này không được điền bằng giả định từ tên model hoặc documentation. Các lựa chọn kỹ thuật chi tiết chỉ chốt sau khi có đủ evidence.

### Rủi ro cần giữ khi sửa

- Sửa definition làm sai nghĩa progress/certificate đã có: giữ version/policy lineage, không rewrite lịch sử để pass.
- Sửa public projection làm lộ protected content: chỉ mở metadata cần cho quyết định.
- Sửa giá làm quote/order không ổn định: giữ price accepted tại order boundary.
- Chuẩn hóa evidence làm tự khai biến thành verified: giữ provenance và verification scope.
- Gộp các flow quá sớm làm mất semantics tốt của Goal Pack: tái dùng có kiểm chứng, không rewrite subsystem.
- Seed/demo tạo cảm giác chất lượng giả: tách fixture technical acceptance và content-quality acceptance.

### Điều kiện đóng Product Foundation Audit

- [ ] Mỗi finding có kết quả xác minh, phạm vi ảnh hưởng và disposition rõ.
- [ ] COMPLETE chỉ được dùng với evidence đủ cho phạm vi đã tuyên bố.
- [ ] Course quality contract đủ rõ cho package ngắn/dài, FREE/PAID.
- [ ] Creator trust và relevance không dựa vào AI verification.
- [ ] Semantic chain có lineage và xử lý thiếu evidence trung thực.
- [ ] Discovery/commercial/learning/completion không nói khác nhau về cùng package/version.
- [ ] Tất cả phần kỹ thuật có thể kiểm chứng được hoàn tất trên development data.
- [ ] Tiêu chí cần nghiên cứu con người được ghi `HUMAN VALIDATION PENDING`, tách khỏi technical baseline.

## 14. Trạng thái bàn giao

- Đã lưu audit và kế hoạch xử lý vào một file.
- Lượt cập nhật 25/09 chỉ sửa tài liệu. Worktree đã có code xử lý một phần F3/F6/F7/F10/F11 từ trước; disposition và verification còn thiếu được ghi ở mục 2.
- Đã bổ sung T3a để enforce quality contract tại publish boundary; cập nhật dependency và verification matrix, không tự phê duyệt schema/API mới.
- Chưa chạy runtime acceptance; không xác nhận số Course bị ảnh hưởng.
- Không commit tự động.
- Hướng ưu tiên: thống nhất promise, evidence và authority của capability hiện có trước khi bắt đầu Agent AI.
