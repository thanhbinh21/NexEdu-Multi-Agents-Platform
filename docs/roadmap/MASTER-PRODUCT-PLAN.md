# NexEdu — Final Product Direction & Master Plan

Ngày chốt: **2026-10-10**. Phạm vi quyết định: sản phẩm, domain, coverage, thứ tự triển khai và acceptance. **Planning only; không triển khai trong task này.**

## 0. Đọc đầu tiên: authority và việc tiếp theo

Đây là **Master Plan duy nhất** cho product direction, target model, implementation phases và trạng thái phát triển tương lai của NexEdu. Yêu cầu PO trong task này authorize việc đánh giá lại và chốt kế hoạch; không authorize implementation, production rollout, human study hoặc provider-money operation.

- **Quyết định:** NexEdu là nền tảng học công nghệ lấy roadmap làm trung tâm, với tri thức cốt lõi miễn phí, tài nguyên được tuyển chọn, tiến độ tự quản lý và lộ trình cá nhân linh hoạt.
- **Đã có:** foundation Roadmap/Item/publication/progress và corpus development revision 7; đây không phải toàn bộ sản phẩm hoàn thiện hoặc coverage nghề nghiệp đầy đủ.
- **Phase tiếp theo:** **R1 — củng cố contract và coverage đợt đầu**. Bắt đầu tại work package R1.1 ở §10, khi task implementation được authorize. Không tạo lại các bảng/API foundation đã tồn tại, không quay về M6 hoặc Phase 1 cũ.
- **Trạng thái:** R0 (task chốt direction) hoàn tất sau review của tài liệu này; R1 READY FOR IMPLEMENTATION; R2–R5 PLANNED; R6–R7 DEFERRED, có điều kiện mở tại §10.
- **Không cần reconcile lại ý tưởng cũ:** Goal, Pack, Knowledge catalog, Path và framework không còn là các hướng sản phẩm song song. Các disposition và cách bảo toàn lịch sử được chốt ở §8–9.
- **HUMAN VALIDATION PENDING:** usefulness, learning effectiveness, reviewer capacity/SLA thực tế và willingness-to-pay chưa được chứng minh. Điều đó không chặn development/technical acceptance bằng fixtures được ghi nhãn rõ.

Source/config và runtime quyết định behavior hiện tại; tài liệu này quyết định behavior đích. ADR tiếp tục bảo vệ invariant kỹ thuật trong phạm vi áp dụng (§11), không tạo một product roadmap khác. Khi phát hiện lệch source/target, ghi gap vào phase tương ứng; không sửa lịch sử thành “đã đạt”.

`docs/roadmap/MASTER-PRODUCT-ROADMAP.md`, `docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`, master plan/target model/reconciliation cũ trong `tasks/audits/roadmap-centric/`, các M-register và knowledge-first plans là **SUPERSEDED FOR PRODUCT DIRECTION**. Chỉ dùng chúng làm nguồn lịch sử. Báo cáo test, snapshot, fingerprint, migrations và research observations giữ nguyên giá trị bằng chứng trong phạm vi/ngày ghi nhận. Tài liệu implementation sau này chỉ chi tiết work package của Master Plan này; không được tự tạo authority hoặc phase order khác.

## 1. Sản phẩm cuối cùng và giới hạn cam kết

NexEdu giúp người học chọn một nghề hoặc kỹ năng, hiểu bức tranh kiến thức và thứ tự hợp lý, học từng chủ đề từ nội dung tiếng Việt có giải thích/ví dụ/tự kiểm tra, chọn tài nguyên bổ sung và quay lại đúng chỗ đang học. Người dùng có thể bắt đầu trực tiếp từ **Role-based** hoặc **Skill-based roadmap**; không phải chọn Goal/Pack, mua khóa học hay qua onboarding AI trước.

**Role roadmap** mô tả nền tảng và các nhánh thực hành của một vai trò. **Skill roadmap** đi sâu vào một công nghệ/kỹ năng; không phải con bắt buộc của Role. Cùng một kiến thức có thể được dùng trong nhiều roadmap với ngữ cảnh khác nhau. HTML, CSS, xác thực hay thống kê vẫn có Items đầy đủ dù chưa có roadmap riêng được quảng bá cho từng chủ đề.

Ba lớp giá trị trong mỗi Item:

1. **Key knowledge / Core Content:** platform chịu trách nhiệm biên soạn, rà soát và duy trì; miễn phí, đủ giải thích phạm vi đã hứa, không phải đoạn teaser ép mua.
2. **Free Resources:** nguồn học trực tiếp được tuyển chọn, ghi ngôn ngữ, tác giả/tổ chức, mức độ, phần kiến thức hỗ trợ và tình trạng truy cập. Link tới homepage không mặc nhiên là tài liệu học hợp lệ.
3. **Creator Resources:** tài nguyên bổ sung sâu hơn, có thể miễn phí hoặc Premium, gắn đúng Item và phiên bản nội dung. Creator origin và access tier là hai thuộc tính khác nhau; việc trả tiền không mua được mastery, thứ hạng canonical hay quyền đổi curriculum.

NexEdu có identity/UI riêng và nội dung do NexEdu biên soạn. roadmap.sh là benchmark mạnh về breadth, cấu trúc và discovery; không phải dataset để copy hoặc giao diện để clone. Monetization ban đầu kế thừa mua tài nguyên Course đã version hóa; không thêm subscription, quảng cáo hoặc phí bắt buộc cho core/tiến độ/My Roadmap trong kế hoạch này.

Đối tượng đầu tiên là người tự học công nghệ bằng tiếng Việt: sinh viên, người chuyển ngành và developer bổ sung kỹ năng. Phạm vi hỗ trợ phải công bố cụ thể là nền tảng/thực hành tương ứng, không hứa “job-ready”, bao phủ toàn bộ nghề, chứng nhận năng lực hay hiệu quả học tập từ việc tick tiến độ.

### Các phương án đã cân nhắc

| Phương án | Giá trị / chi phí | Quyết định |
|---|---|---|
| Course/Goal/Pack là đơn vị chính, thêm roadmap như lớp điều hướng | Tái sử dụng UI nhanh nhưng vẫn nhiều catalog, ép kiến thức phụ thuộc course/pack | Bỏ làm product target; giữ delivery/evidence cũ |
| Roadmap độc lập chứa bản sao toàn bộ bài học | Dễ author từng lộ trình; nội dung và tiến độ trùng, sửa một chủ đề phải sửa nhiều nơi | Không chọn |
| Canonical Items dùng chung + cấu trúc roadmap cục bộ + personal composition | Giải quyết reuse, curriculum có nhánh và quyền tự chủ; cần quản lý version/coverage rõ | **Chọn**, phát triển từ foundation hiện có |

Không thêm graph database, knowledge-framework engine, service mới hay Agent orchestration để giải bài toán có thể đáp ứng bằng owners hiện có và dữ liệu có cấu trúc.

## 2. Hiện trạng đã kiểm tra và khoảng cách

Audit source lấy working tree hiện tại, bao gồm các thay đổi đã có trước task; không đồng nhất source chưa commit với lỗi hoặc phần phải làm lại. Source chính: [shared roadmap contract](../../packages/types/src/roadmap.ts), [Course owner](../../services/course-service/src/roadmap/roadmap.service.ts), [Learning owner](../../services/learning-service/src/roadmap/roadmap-progress.service.ts), [Course schema](../../services/course-service/prisma/schema.prisma), [Learning schema](../../services/learning-service/prisma/schema.prisma), [Web roadmap journey](../../apps/web-client/src/components/roadmap/roadmap-journey.tsx).

| Bằng chứng | Quan sát ngày 2026-10-10 | Ý nghĩa / giới hạn |
|---|---|---|
| DB development Course, aggregate-only `BEGIN READ ONLY`, target qua resolver hiện có | Draft/reviewed/published revision 7; 5 publications; snapshot có 20 roadmaps, 34 items, 119 placements, 78 resources, 111 sources | Foundation thật, không phải chỉ spec/seed; số lượng không chứng minh đủ coverage |
| Publication | Revision 7, hash `5f306c6093b89e815bb148ca6297cf86108ca6e5bdb1872890dbb9b5fc3146ae`, published `2026-10-10T10:01:06Z` | Khớp [technical acceptance lịch sử](../../tasks/audits/roadmap-centric/TECHNICAL-ACCEPTANCE.md); không chạy lại bộ E2E trong task planning |
| DB Course lịch sử | 30 GoalLearningPacks, 124 LearningUnits, 12 PlatformLearningPaths / 16 versions, 75 KnowledgeNodes / 1.578 node publications, 7 KnowledgeResourceMappings | Nhiều dòng lịch sử còn tồn tại; không thể cleanup bằng xóa taxonomy |
| DB Learning, read-only | 0 RoadmapItemProgress rows; 3 progress states và 3 cursors tại revisions 1, 3, 5 | Không suy ra có progress để migrate từ counts; resume phải xử lý pin cũ |
| Migrations development | Course: 40 applied, 0 failed, mới nhất `20261010160000_roadmap_editorial_audit`; Learning: 35 applied, 0 failed, mới nhất `20261010140000_roadmap_progress` | Không cần “tạo foundation revision 1” như plan cũ |
| Source Course | Draft JSON, global CAS revision, independent review, immutable publication; public/internal/admin API | KEEP, mở rộng có kiểm soát; chưa cần normalize mọi placement thành bảng riêng |
| Source Web/Learning | Section/list viewer, item page, lựa chọn nhánh, progress, cursor, Admin JSON editor | Chưa có visual viewer/drawer hoàn chỉnh, My Roadmap composer và editorial UI đủ dùng hàng ngày |
| Corpus review lịch sử | 28 accepted-bounded / 40 families, 10 partial, 2 deferred; 34 Items | Chỉ là bounded technical/editorial checkpoint; **không phải 70% coverage của từng roadmap** |
| Progress contract | API: `NOT_STARTED`, `LEARNING`, `REVIEWED`, `COMPLETED`; DB bỏ row khi NOT_STARTED | Plan cũ dùng DONE/SKIP không đúng behavior; target giữ contract và bổ sung skip theo ngữ cảnh (§5) |

Giới hạn audit: query live chỉ đọc aggregate, không đọc dữ liệu cá nhân hoặc secret; không kiểm tra lại toàn bộ hành trình UI/backend trong task này. Kết quả test, số Q&A/nguồn và M-stage closures trước đây là historical evidence, không được nâng thành fresh runtime PASS hay human PASS.

## 3. Core user journey và information architecture

### Learner / guest

1. Mở Home hoặc `/roadmaps`: thấy ngay hai nhóm Role và Skill, tìm kiếm theo tên/alias, xem trạng thái hỗ trợ và phạm vi. Không số người học/thịnh hành giả.
2. Chọn roadmap: thấy mục tiêu, kiến thức đầu vào, scope, phần cốt lõi, khuyến nghị, lựa chọn thay thế, nhánh và chuyên đề tùy chọn. Graph và section view dùng cùng dữ liệu; đường nối có ý nghĩa được ghi rõ.
3. Click Item: mở drawer trên màn hình phù hợp, full page trên màn hình nhỏ/deep link; đọc core, ví dụ, thực hành/tự kiểm tra, Free Resources, tài nguyên Creator có thể dùng. Back/forward và URL giữ context, revision và vị trí xem.
4. Đọc core/resources không cần login. Login chỉ khi lưu tiến độ, nhánh, notes hoặc My Roadmap; sau login quay lại đúng Item/revision. Chưa chọn nhánh vẫn được mở nội dung; hệ thống chỉ giải thích vì sao chưa chọn được bước tiếp theo.
5. Đánh dấu đang học/đã xong, bỏ qua theo roadmap, tiếp tục học. Có thể dùng roadmap chuẩn ngay mà chưa cần clone.
6. Khi muốn tùy biến: clone hoặc tạo My Roadmap trống, thêm/bớt Items, thay nhánh, group/order/notes, thêm private item/link. Có cảnh báo thiếu nền tảng; không khóa người dùng khỏi nội dung.
7. Quay lại Home/My Roadmaps: mở đúng pin/cursor, thấy sửa đổi phiên bản mới và tự quyết định có adopt hay không. Mua tài nguyên Premium chỉ là một nhánh tùy chọn trong hành trình này.

### Navigation đích

Một entry discovery: **Lộ trình** (`/roadmaps`); một entry học cá nhân: **Lộ trình của tôi** (`/my-roadmaps`, sau R3); **Tài nguyên đã mua/Lịch sử học** giữ trong tài khoản; **Creator Studio** theo capability; **Admin** theo quyền. Search là công cụ trong discovery, không một catalog sản phẩm khác. Không đồng thời quảng bá Goals, Packs, Knowledge Paths và Roadmaps trên menu chính.

Home cho guest ưu tiên chọn Role/Skill; Home cho người quay lại ưu tiên Continue cùng khả năng khám phá. Các deep link course/enrollment/certificate/order cũ vẫn mở đúng tài sản/lịch sử; không redirect hàng loạt sang homepage hoặc roadmap không tương đương.

### Creator / Admin

Creator dùng cùng identity với learner; quyền authoring là capability hiện có (`INSTRUCTOR` ở auth hiện tại), không tạo tài khoản thứ hai hoặc đổi auth enum chỉ để đổi nhãn UI. Creator tạo tài nguyên, xem preview, đề xuất mapping vào Items kèm phạm vi/giá trị bổ sung/quyền sử dụng; Admin/editor rà soát và publish. Creator tiếp tục học như mọi learner.

Admin quản lý canonical Roadmaps, Items, relationships, coverage, nguồn và mappings bằng form có preview/diff/validation. Editor và reviewer phải là actor khác cho cùng revision; dev có thể dùng hai development identities. Review fixture chứng minh separation of duties, không chứng minh có nhân lực biên tập thật.

## 4. Canonical model và ownership

### 4.1 Course sở hữu tri thức và publication

Các tên dưới đây là **logical contract**. Giữ relational tables + JSON documents và immutable snapshot hiện có; không mặc định mỗi entity phải thành bảng/service riêng.

| Entity | Identity / quan hệ / dữ liệu bắt buộc |
|---|---|
| `Roadmap` | ID ổn định, slug/aliases, kind `ROLE_BASED` hoặc `SKILL_BASED`, scope/audience/outcomes, entry assumptions, support status, curriculum version; không là parent của canonical Items |
| `RoadmapItem` | ID ổn định theo nội dung/outcomes; title, scope, in/out-of-scope, outcomes, tiếng Việt authored content, provenance; không mang requiredness toàn cục |
| `ItemRevision` | Learning revision và content hash bất biến; phạm vi, outcomes, giải thích, ví dụ, self-check/practice được pin; sửa phạm vi hoặc phần học tạo revision mới, sửa metadata nguồn không tự xóa tiến độ |
| `Placement` | N:1 ItemRevision trong một roadmap snapshot; unique item identity trong một roadmap; local group, order, context, importance `REQUIRED/RECOMMENDED/OPTIONAL`, branch/choice membership |
| `Group` | Section cục bộ, label/order/parent; không học, không có mastery/progress; tối đa hai cấp hiển thị ban đầu |
| `Relation` | Roadmap-local from/to placement, `PREREQUISITE` hoặc `RECOMMENDED_BEFORE`, reason; hướng từ nền tảng đến phần phụ thuộc; không suy ra từ vị trí màn hình |
| `ChoiceSet` / `Branch` | Chọn một candidate Item hoặc branch gồm nhiều placements; branch có ID rõ, shared foundation ngoài branch; không biểu diễn một lựa chọn bằng nhiều prerequisite bắt buộc |
| `RoadmapLink` | Liên kết “học sâu hơn” tới một Skill/Role roadmap; không enroll tự động, không nhân bản Items, không tự thêm prerequisite |
| `Resource` + `ItemResourceMapping` | Resource identity N:N ItemRevision, mapping nêu outcomes được hỗ trợ, level, kind/language, editorial status; origin `EXTERNAL/PLATFORM/CREATOR` tách access `FREE/PREMIUM` |
| `CoverageManifest` | Thuộc roadmap revision: topic/outcome requirements, required/extension/branch status, ItemRevision mappings, content/resource/practice checks, reviewer, benchmark/source/version/date, exclusions |
| `RoadmapCatalogPublication` | Global revision và hash/snapshot đầy đủ, pin chính xác Items/relationships/resources/coverage; chỉnh draft không đổi bản public, publish tạo snapshot mới |

Canonical Item là một chủ đề có thể giải thích và thực hành mạch lạc, không nhất thiết một page/keyword. Tách khi outcome/độ sâu/điều kiện đầu vào khác nhau: HTTP semantics, DNS resolution và TLS có thể cần Items riêng; không gom tất cả vào “Internet” để đạt coverage. Ngược lại không biến mỗi flag, method, cú pháp, quiz hay tool vendor thành node canonical. Cùng tiêu đề khác outcome không được merge; cùng outcome chỉ khác ngữ cảnh Role dùng chung Item và viết context ở placement.

Không dùng taxonomy Role → Skill → Module → Unit làm constraint. Có thể tìm Items theo tags/aliases nhưng tag không tạo một product layer hoặc prerequisite. Graph chỉ là projection của model; tọa độ, màu, đường cong và collapsed groups không mang nghiệp vụ.

### 4.2 Relationship invariants

- `PREREQUISITE(A,B)` nghĩa B cần nền tảng A để học hiệu quả; cảnh báo/gợi ý thứ tự, **không chặn GET core hoặc quyền tự học**. User có thể xác nhận học vượt nhưng không tự tạo mastery cho A.
- `RECOMMENDED_BEFORE(A,B)` là khuyến nghị. Tập prerequisite phải DAG; hợp của prerequisite và recommended-before trên mỗi nhánh khả thi cũng phải không vòng lặp, tránh hai tập riêng không cycle nhưng ghép lại mâu thuẫn.
- Alternative: chọn **một** candidate để đủ route, không gọi PostgreSQL/MySQL/MongoDB tương đương ngữ nghĩa. NoSQL là topic khác; chỉ là thay thế khi outcome/scenario cho phép và rationale được review. Quan hệ không được phụ thuộc branch không chọn.
- Branch không phải edge suy ra dependency. `BRANCH` enum source hiện có là legacy representation; R1 chuyển sang membership rõ trong schema mới và giữ adapter cho snapshots v1, không phá read lịch sử.
- Một roadmap chứa một placement cho mỗi Item; muốn ôn lại dùng activity/note, không nhân đôi canonical content. Có nhiều My Roadmaps tham chiếu cùng Item.
- Validate references, orphan groups, duplicate IDs, dangling resources, prerequisite closure, choice cardinality, impossible route, missing core và identity scope trước review/publish. Preview phải hiển thị exactly revision được duyệt; edit sau review làm review stale.

### 4.3 Resource và content lifecycle

Core luôn đọc được miễn phí trong snapshot. Mỗi required/recommended Item phải có ít nhất một nguồn học free trực tiếp, phù hợp level/outcomes; có giải thích canonical hữu ích ngay cả khi link ngoài chết. Nguồn có paywall/login/trial phải gắn đúng nhãn, không tính là guaranteed free. Ghi source title/publisher/language/version/access date/use basis và ghi chú tiếng Việt “đọc phần nào để hiểu gì”.

Editorial flow: draft → validate → independent review exact revision → publish → archive/replace bằng revision mới. Resource report/link health có queue, checkedAt và owner; URL 200 chỉ là kiểm tra truy cập, phải đọc nội dung để xác minh suitability. Kiểm lại trước release; nguồn living/framework review tối thiểu mỗi 90 ngày và khi có breaking release, foundational references mỗi 180 ngày; báo lỗi hoặc thay đổi quyền truy cập được triage ở lần biên tập tiếp theo. Đây là quy trình mục tiêu, chưa phải cam kết SLA vận hành.

Snapshot giữ metadata/provenance bất biến; **current access/revocation luôn do owner kiểm tra lúc phục vụ**. Link bị thu hồi vì bản quyền/bảo mật được chặn hiển thị/phân phối bằng policy overlay có audit, không mutate snapshot. Premium pin `CourseVersion` và exact SECTION/LESSON/RESOURCE selector; giá/entitlement/media URL không được copy thành authority trong roadmap JSON. Mapping không cấp quyền mua/xem, lịch sử mua không bị xóa khi mapping rời discovery.

### 4.4 Service boundaries

Course: canonical/editorial/catalog/mapping; Learning: learner state, My Roadmap, cursor, self-reported activity và AI context sau này; Auth: identity/capability/session; Payment: order/payment/ledger/commercial policies; Media: upload/delivery; Notification: thông báo theo preference. Learning enrollment/access contract và Payment state hiện hữu tiếp tục quyết định entitlement theo owner, không suy ra từ progress/mapping.

Web gọi qua Kong, giữ `ApiResponse<T>` (`success, code, message, data, trace_id`); protected identity từ Gateway, internal APIs dùng `x-internal-secret`. Không service nào đọc database service khác; audit DB trong task không phải runtime architecture. Không tạo Roadmap service, Graph service hoặc AI service mới.

## 5. Progress, pinning và My Roadmap

### 5.1 Trạng thái và số phần trăm

**Giữ status contract hiện có:** `NOT_STARTED` (Chưa bắt đầu), `LEARNING` (Đang học), `REVIEWED` (Đã ôn, vẫn là tự khai báo), `COMPLETED` (Đã xong). `DONE` và `IN_PROGRESS` trong plan cũ chỉ là từ hiển thị, không phải API enum mới. Không đổi `REVIEWED` thành mastered hoặc completed trong migration.

**Skip là quyết định cục bộ** `skipped` trên placement trong learner-roadmap context, không là knowledge state toàn cục: bỏ SQL ở một roadmap không xóa việc đã học SQL ở roadmap khác. Bỏ skip giữ learning state; người học được reset progress riêng, có confirmation rõ cho phạm vi. UI có hành động “Bỏ qua”, đồng thời phân biệt `Đã xong` và `Bỏ qua` trong tổng kết.

Denominator = tập unique required/recommended Items của route đã chọn, trừ optional. Required choice chưa chọn là một obligation chưa giải quyết, không được báo hoàn tất. Progress hoàn thành = số Items `COMPLETED` trong tập / tổng tập; `REVIEWED` không mặc nhiên completed; skipped vẫn hiện trong mẫu số và số bỏ qua riêng, không làm 100% giả. Route không có Items hiển thị “chưa có kế hoạch”, không 100%. Đổi branch tính lại denominator, giữ progress branch cũ nhưng không tính vào route mới. Đây là self-reported learning progress, không certificate/completion decision của Course.

Next step: ưu tiên cursor hợp lệ đang học, sau đó thứ tự topo/order ổn định của route đã chọn; bỏ qua completed/skipped/optional; nếu thiếu prerequisite hoặc choice thì nêu lý do và đưa thao tác chọn/học vượt. Không âm thầm đề nghị branch chưa chọn. Tất cả content vẫn truy cập được.

### 5.2 Phiên bản và migration progress

Hiện tại key `(user, catalogRevision, item)` được giữ đọc/ghi đúng contract cho client cũ. Target bổ sung immutable item learning revision để progress có identity `(user, itemId, learningRevision)` dùng chung giữa roadmaps/personal plans khi phần học giống hệt; catalog pin vẫn quyết định đúng nội dung nào được đọc. Đổi text/core/outcome/examples/self-check tạo learning revision mới; đổi placement/order hoặc giá/resource health không biến thành “chưa học lại toàn bộ catalog”.

R1 thêm versioned payload/adapter, không in-place đổi `schemaVersion:1`. Endpoint v1 vẫn trả đúng enum/shape; target client chỉ bật khi Course/Learning adapters đều sẵn sàng. Các trường cần target contract không được “giả lập” bằng latest lookup.

Adoption là thao tác người dùng chủ động: preview added/removed/changed items và choices, chọn bản mới, xác nhận. Có thể giữ DONE cho cùng learning revision sau xác nhận; nội dung thay đổi giữ “đã học phiên bản trước”, không tự completed revision mới. Lịch sử cũ và original keys không sửa/xóa. Khi nhiều legacy rows cùng ItemRevision có trạng thái xung đột, giữ nguồn riêng và yêu cầu chọn trong adoption; không dùng max(COMPLETED), không merge theo title. Migration idempotent có provenance; không đọc `GoalPlan`, assessment hoặc knowledge claims để đoán roadmap progress.

### 5.3 Personal composition

Learning sở hữu `PersonalRoadmap` (owner, title, revision, optional source roadmap/catalog pin, visibility PRIVATE), groups/placements/relations/choices/cursor/notes và personal changes. Clone **cấu trúc/tham chiếu phiên bản**, không copy core thành canonical Item thứ hai. Create from blank, add/reorder/remove/cross-roadmap reuse, undo trước save, archive/restore, multi-tab conflict recovery thuộc R3.

Personal placement có thể tham chiếu exact canonical ItemRevision hoặc private custom item của owner (title/notes/safe links). Custom item không được đưa vào canonical search, không được tính vào official coverage, chỉ có personal progress. Personal roadmap có thể tham chiếu Items từ nhiều catalog revisions; mỗi placement pin chính xác learning revision/source publication, không dùng một `catalogRevision` giả cho toàn bộ plan. Chỉ cho một revision của cùng canonical Item trong một personal plan tại một thời điểm; đổi revision đi qua adoption.

Scope/group/order/choice edits tạo personal revision có CAS. Shared learning state độc lập với việc xóa một placement; xóa plan không xóa lịch sử học chung. Private notes/links không tự gửi cho Creator hoặc AI. Public sharing/co-edit/team roadmaps/templates marketplace chưa mở; thiết kế visibility không đồng nghĩa đã authorize tính năng.

## 6. Coverage: điều kiện được tuyên bố hỗ trợ

### 6.1 Không dùng số roadmap hoặc một tỷ lệ chung để che khoảng trống

Danh mục đích giữ **7 Role / 13 Skill** làm phạm vi phát triển, không nhận tất cả là supported ngay. Trạng thái editorial tách publication: `DRAFT`, `PREVIEW`, `SUPPORTED`, `RETIRED`. Revision 7 đang published nhưng chưa có evidence đạt gate mới từng roadmap: **cả 20 được xếp PREVIEW trong Master Plan**. R1 phải đưa nhãn này vào source/publication/UI; task planning không sửa DB hoặc giả rằng nhãn đã có.

`SUPPORTED` nghĩa đủ **100% required và recommended outcomes trong scope công bố**, trên từng offered branch, cùng free resources và thực hành phù hợp. Optional extensions được ghi riêng, không dùng để bù lỗ core. Không lách gate bằng đổi toàn bộ chỗ thiếu thành optional: manifest phải đối chiếu benchmark và rationale scope được reviewer độc lập duyệt. Không gọi một branch-only roadmap là hỗ trợ toàn bộ nghề.

Mỗi requirement có ID ổn định, outcome có thể quan sát, mapping đến ItemRevision/core section/example/practice/free resource và trạng thái `ACCEPTED/PARTIAL/MISSING/OUT_OF_SCOPE`. Một family gồm nhiều outcomes chỉ accepted khi tất cả outcomes trong scope đạt. 40 families cũ là seed cho inventory, không là giới hạn knowledge hoặc mẫu số mới cho 20 roadmaps. Không đặt quota Items để thay chất lượng.

Các cổng bắt buộc cho từng roadmap:

1. Scope/audience/prerequisites/versions và exclusions rõ; so sánh roadmap.sh + ít nhất một nguồn curriculum/official phù hợp; snapshot nguồn theo ngày.
2. Mọi required/recommended outcome có body tiếng Việt đúng, ví dụ có giải thích, self-check có đáp án và practical task/expected result phù hợp; tài nguyên ngoài không thay toàn bộ core.
3. Mỗi Item có nguồn free trực tiếp đã đọc kiểm tra; còn ít nhất một nguồn dùng được tại release, canonical core không phụ thuộc checkout/provider.
4. Relations/branch/choice làm được; thử ít nhất một complete path cho mỗi offered branch, không orphan/gap prerequisite. Required foundational Items không bị trả phí.
5. Independent editorial review exact revision + structural/content validation; review development/Agent được ghi nhãn đúng, không đổi thành human effectiveness.
6. UI/API/mobile/accessibility journey và resume/update-version đạt technical acceptance; chưa có UI gate thì coverage có thể CONTENT READY nhưng chưa public SUPPORTED.

### 6.2 Role coverage đã chốt

Mỗi cụm sau là một họ outcomes phải được phân rã thành requirement records trong R1/R5; không phải một Item khổng lồ. Tất cả cụm trước dấu “Mở rộng” là required/recommended cho scope công bố. Bảng này là minimum scope, không giao cho implementer tự chọn lại sản phẩm.

| Role / scope hỗ trợ | Knowledge và relationships tối thiểu | Thực hành tích hợp / nhánh |
|---|---|---|
| **Backend** — xây API có DB và deploy được | Programming/debugging; Git/Linux/HTTP/DNS/TLS; language/runtime; SQL/data modeling/transactions/indexes; APIs/validation/errors/pagination; auth/session/authorization/security; cache/invalidation; background work/queues/idempotency; tests; deploy/config/secrets/CI; logs/metrics/performance; distributed failure fundamentals | R1 chuẩn bị nhánh **Java + Spring Boot + PostgreSQL**. API có ownership, transaction, tests, deployment và diagnosis. Node/Python chỉ offered khi đủ riêng ở R5; Mở rộng: advanced distributed architecture, vendor breadth |
| **Frontend** — ứng dụng web responsive/accessibility | Semantic HTML/forms; CSS layout/responsive; JS/DOM/events/browser; HTTP/storage/security; TS; React/render/state/effects; routing/forms/data/loading/error; build/package tools; testing; accessibility; performance/SEO và deploy | Nhánh React/TypeScript; app fetch API, form validation, keyboard flow, performance diagnosis. Không yêu cầu học mọi framework; CSS/HTML core không thể thay bằng một Item React |
| **Full Stack** — delivery một web app end-to-end | Dùng chung Frontend + Backend foundations, auth/session across client/server, API contract, schema/migrations, data integrity, end-to-end testing, deployment/observability và recovery | Nhánh React/TypeScript + Node.js + PostgreSQL ở R5; project kết nối thật xuyên các lớp. Không cộng 2 roadmap và gọi tự động complete |
| **DevOps** — vận hành ứng dụng trên một stack rõ | Linux/shell/process/service/storage; networking/DNS/TLS; Git/scripting; cloud/IAM primitives; Docker; CI/CD/artifact/release/rollback; IaC/state; Kubernetes; secrets/security; telemetry/SLO basics; backup/restore và incident diagnosis | Một cloud/lab path có prerequisites/cost labels; build-deploy-rollback + restore. Mở rộng: multi-cloud, deep SRE/service mesh; không coi IaC và cloud chỉ là optional để pass |
| **QA** — kiểm thử có chiến lược và automation | SDLC/risk; test design/boundary/equivalence/state transitions; exploratory/bug reporting; HTTP/API/SQL; test data/environment; unit/integration/E2E concepts; browser automation; accessibility/performance/security basics; CI/reports/flaky-test diagnosis | Nhánh Playwright cho automation; test plan và suite phát hiện lỗi có chủ đích, report reproducible. Manual/exploratory là outcome thực hành, không chỉ danh sách tools |
| **Data Engineer** — pipeline đáng tin cậy | Python/SQL/Linux/Git; relational/data modeling; ingestion/ETL/ELT; warehouse/lake/storage formats; batch/stream semantics; orchestration/retries/idempotency; quality/lineage/schema evolution; distributed processing; privacy/security; monitoring/cost | Pipeline ingestion → transform → analytical model với quality checks, late/duplicate data và backfill. Một stack minh họa, không yêu cầu mọi vendor |
| **AI/ML Engineer** — hub có hai track phân biệt | Shared Python/data handling/math/statistics/experimental reasoning; **ML track:** feature engineering, baseline/model training, leakage/splits/metrics, generalization/error analysis, DL foundations, serving/versioning/drift; **AI application track:** model/API capabilities, prompting/structured outputs, retrieval/embeddings/RAG, evaluation, injection/privacy, latency/cost/monitoring | Hiển thị chọn ML hoặc AI application, không nói hai nghề tương đương. Dataset evaluation + serving cho ML; grounded app + evaluation cho AI app. Chỉ track đã pass được chọn; scope nhãn phải nói rõ. Việc dạy AI không mở AI runtime NexEdu |

### 6.3 Skill coverage đã chốt

| Skill | Minimum outcomes / deepening boundary | Quan hệ / practical check |
|---|---|---|
| **Java** | setup/JDK/JVM; types/control/functions; OOP/interfaces/composition; collections/generics/equality; exceptions/resources; I/O; streams/lambdas; concurrency basics; JVM memory/debugging; Maven/Gradle concept; testing | Sau programming foundations; Spring là deep link, không bắt buộc để học Java. Viết/debug/test ứng dụng xử lý dữ liệu |
| **Python** | runtime/env/packages; types/control/functions; collections/iteration/generators; modules; exceptions/context managers; OOP/typing; files/data; dependency management/testing/debugging; async/concurrency distinctions | Dùng lại ở data/ML/backend; script/package có tests và reproducible environment |
| **JavaScript** | types/coercion/equality; scope/closures; functions/objects/prototypes; collections; modules; errors; promises/async/event loop; DOM/events khi browser; fetch; tooling/testing/debugging | Core language dùng chung React/Node; phân biệt host APIs; async task có error/cancellation handling |
| **TypeScript** | JS interop; inference; narrowing/unions; interfaces/type aliases; generics/constraints; utility/mapped types; structural typing; modules/tsconfig/build; runtime validation boundary | JS làm nền; type-safe API client, xử lý unknown data, không coi type annotation là validation |
| **SQL** | relational keys/modeling; SELECT/filter/null; joins; aggregation; subqueries/CTEs/window functions; DML/DDL/constraints; transactions/isolation; indexes/plans; injection/parameterization; migration basics | PostgreSQL làm dialect thực hành, ghi rõ khác portable SQL; thiết kế và kiểm tra query/transaction |
| **Git & GitHub** | working tree/index/commit; refs/history/diff; branches/merge; remotes/fetch/pull/push; conflicts; revert/reset/reflog; rebase và shared-history safety; PR/review; ignore/secrets/tags | Không cần Role; thao tác conflict và recovery có xác minh, không chỉ thuộc commands |
| **Linux** | shell/pipes/redirection; filesystem/permissions/users; process/signals; packages; services/logs; environment/scripting; storage; networking diagnostics; scheduling/resource inspection | Shell scripts an toàn; chẩn đoán service không chạy và permissions; kernel development ngoài scope |
| **Networking** | layered model; IP/subnets/routes/NAT; ports/TCP/UDP; DNS/caching; HTTP semantics/versions; TLS/certificates; proxies/load balancing; connection diagnostics; basic network security | Theo đường một request và phân biệt DNS/TCP/TLS/HTTP errors; routing protocol engineering ngoài scope |
| **React** | components/JSX/props; state/events/render identity; hooks/effects/lifecycle; composition/context; forms; routing/data/cache/server interaction; error/loading; testing/accessibility/performance; server/client rendering concepts | JS/DOM/CSS và TS khuyến nghị; app có async/error recovery; framework-specific APIs ghi rõ, không đánh đồng với React |
| **Node.js** | event loop/async; modules/packages; errors/process/config; filesystem/buffers/streams/backpressure; HTTP/APIs; validation/security; DB integration; tests; diagnostics/performance; deployment/shutdown | JS nền; streaming/API task có failure handling; chọn một framework minh họa, không ép tất cả |
| **Spring Boot** | Java/DI/config/profiles; MVC/validation/errors; persistence/JPA/transactions; security/auth; unit/integration tests; actuator/observability; packaging/deploy | Java/HTTP/SQL prerequisites; service transactional có authorization, tests; framework version pin rõ |
| **Docker** | container vs VM; image/layers/build/cache; Dockerfile/multistage; registry/tags/digests; lifecycle; volumes; networking; Compose; env/secrets; non-root/security; logs/resource/debugging | Sau Linux/process/network basics; build/run/restart app + DB với persistence, không nhúng secret |
| **Kubernetes** | control plane/reconciliation; Pods/Deployments/rollouts; Services/DNS/Ingress; ConfigMaps/Secrets; volumes/stateful basics; requests/limits/probes; RBAC/security; jobs/autoscaling; troubleshooting/upgrade basics | Docker/Linux/network làm nền; deploy/rollout/rollback + probe/config failure; advanced operators/service mesh ngoài scope |

### 6.4 Thứ tự mở coverage

- **Đợt A (R1 content, R2 release):** Backend nhánh Java/Spring/PostgreSQL + Java, Spring Boot, SQL, Git/GitHub, Networking. Sáu roadmaps; dùng nền source hiện có và shared Items để đạt chiều sâu trước.
- **Đợt B (R5):** JavaScript, TypeScript, React, Node.js; Frontend và Full Stack. Phải hoàn thiện HTML/CSS/browser Items dù chưa có Skill roadmap riêng.
- **Đợt C (R5):** Linux, Docker, Kubernetes; DevOps và QA. Dùng lại Git/network/testing nhưng biên soạn đầy đủ operational/test-design gaps.
- **Đợt D (R5):** Python; Data Engineer và AI/ML với track rõ. Reuse SQL/Linux, bổ sung math/statistics/data/ML/AI outcomes. Backend Node/Python chỉ xuất hiện dưới dạng offered branch khi các branch manifests tương ứng pass.

Chỉ đợt đã đạt gate mới được quảng bá SUPPORTED. Những roadmap còn lại ở PREVIEW hoặc DRAFT, không lấp bằng resources trả phí, link roadmap.sh hoặc disclaimer “sẽ bổ sung”. Mục tiêu 20 roadmap không ép launch cùng lúc; muốn thêm Go/C#/mobile/cybersecurity hoặc giảm scope cam kết phải cập nhật chính Master Plan này với rationale và coverage trước.
