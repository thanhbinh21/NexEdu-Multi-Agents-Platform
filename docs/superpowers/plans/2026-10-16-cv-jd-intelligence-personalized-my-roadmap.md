# CV/JD Intelligence & Personalized My Roadmap — Feature & Implementation Plan

> **DRAFT FOR PRODUCT OWNER REVIEW — 2026-10-16.** Chỉ phân tích và kế hoạch. Chưa authorize implementation, migration, provider experiment, thay đổi Master Plan, mở R8/R9 hoặc rollout. Các quyết định thiết kế dưới đây là đề xuất của Agent, chưa phải quyết định đã được PO chấp thuận.
>
> **For agentic workers:** Sau khi PO duyệt work package cụ thể, dùng `executing-plans` hoặc `subagent-driven-development` nếu được chọn. Mỗi thay đổi behavior đi qua test thất bại đúng nguyên nhân → implementation nhỏ nhất → test pass → review. Không tự commit hoặc mở work package tiếp theo ngoài phạm vi được authorize.

**Goal:** Learner chuyển CV, JD hoặc mục tiêu thành những kỹ năng có thể kiểm tra và một My Roadmap có thể học ngay trên NexEdu Core.

**Architecture:** Thêm workflow phân tích/matching trong Learning Service; Course tiếp tục sở hữu canonical Roadmap/Item/content. Kết quả dẫn vào clone, composer, reader, review và progress hiện có; không tạo personal curriculum engine hoặc knowledge graph khác.

**Tech Stack:** TypeScript, NestJS, Next.js/React, Zod, Prisma/PostgreSQL, Kong; dùng `@hello-pangea/dnd` đã cài. PDF.js và Cheerio là hai dependency ứng viên có nhu cầu cụ thể, chỉ thêm sau qualification tương ứng; không thêm AI framework, service hoặc database mới.

**Spec:** Yêu cầu PO trong phiên 2026-10-16 và thiết kế §2–§7 của tài liệu này. Đối chiếu [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md), [AI & Agent Vision Proposal](../../research/AI-AGENT-VISION-PROPOSAL.md) và [AI & Agent Implementation Proposal ngày 15/10](2026-10-15-nexedu-ai-agent-master-plan.md). Tài liệu này cụ thể hóa C05/C06/C07/C09 và K01/K02, không thay toàn bộ proposal Companion.

## 0. Kết luận đề xuất và authority

**Chọn một workflow có xác nhận: nhập → xem/sửa dữ liệu trích xuất → xác nhận kỹ năng → so khớp catalog → chọn roadmap nền → tạo bản cá nhân → chỉnh trong composer → học/ôn.** AI hỗ trợ hiểu văn bản; ID, coverage, thứ hạng có thể giải thích và lệnh ghi do code kiểm soát. Không cần Agent để hoàn thành chức năng này.

Ba điểm phải nhìn đúng trước khi quyết định:

1. My Roadmap không phải chức năng mới hoàn toàn: R4 đã có phần lớn composition/progress và R7 đã tích hợp learning/review. Khoảng thiếu chủ yếu là ingestion, extraction, matching có bằng chứng, unsupported-skill semantics và kéo thả.
2. Master §8 hiện ghi CV/JD matching **REMOVE khỏi active direction; reconsider only bằng Master amendment**. R8/R9 vẫn DEFERRED. Yêu cầu hiện tại authorize nghiên cứu; chỉ sau PO chốt mới cập nhật authority và thứ tự thực thi.
3. Proposal ngày 15/10 giữ Career Intelligence ở nhánh S6 nhưng còn DRAFT. Nên dùng chung owner, policy và proposal contracts nếu chúng được triển khai; không dựng một Career platform bên cạnh Companion.

**Đề xuất thứ tự:** triển khai lát cắt deterministic/manual trước, sau đó PDF/URL và AI extraction. Có thể ưu tiên feature này trước Agent nếu PO amendment dependency hiện hành; không bắt xây toàn bộ chat/memory/coaching mới có CV/JD → My Roadmap. Nếu scope chuyển sang AI tự đề xuất/apply plan, phải thừa kế đầy đủ gate R9 và P02/P03 của proposal trước.

## 1. Baseline đã kiểm tra

### 1.1 Loại bằng chứng và giới hạn

- Đọc source/types/schema/controllers/BFF/Kong, UI, regression tests, Master, R7 plan, ADR-014/015/018 và hai proposal AI ngày 15/10.
- Đếm lại file `data/generated/CANONICAL-CORPUS.json`: 70 roadmaps/139 Items; 20 PREVIEW và 50 DRAFT. 20 roadmap public theo projection tham chiếu 78 Items; cả 78 có reviewQuestions, không Item nào trong nhóm có `content.practice`. Đây là aggregate **source**, không DB/publication/runtime hoặc đánh giá chất lượng câu hỏi.
- Master ghi fresh public checkpoint 13/10 là **20 PREVIEW**, đã đính chính historical claim 20 SUPPORTED. Không dùng số lượng hoặc matching score để promote status.
- Probe read-only `http://localhost:3000/roadmaps` và `http://localhost:8000/course/api/public/roadmaps` không kết nối được. Playwright MCP báo `net::ERR_CONNECTION_REFUSED`. Không start/restart service, login, seed hoặc chạy test có ghi dữ liệu trong task này.
- Acceptance R1–R7 là evidence lịch sử có phạm vi, không fresh PASS của lượt planning. H1 historical Course, SePay và HUMAN VALIDATION PENDING giữ nguyên; không phải dependency phải giải quyết hết để viết feature này.

### 1.2 Tái sử dụng và khoảng trống

| Năng lực | Source hiện tại | Tái sử dụng / phần cần thêm |
|---|---|---|
| Canonical content và publication | `packages/types/src/roadmap.ts`; Course `roadmap.service.ts`; `RoadmapCatalogState` | Reuse stable Item IDs, title/aliases/tags, outcomes, core ideas, sources, coverage, relations/branches và published projection. Không tạo bảng Skill/Node cạnh tranh |
| Search/discovery | Web `roadmap-discovery.ts`; `personal-item-picker.tsx`; Course public roadmap APIs | Đã có normalization/scoring và tìm theo title/alias/tag. Chưa có CV/JD extraction hoặc ranking theo tập yêu cầu; kiểm cả Java/JavaScript, Go/C/C++, .NET và từ viết tắt trước reuse |
| My Roadmap persistence | Learning `PersonalRoadmap`, `PersonalRoadmapCommand`; `personal-roadmap.service.ts` | Reuse owner, PRIVATE scope, sourceRoadmapId, JSON document, revision, command receipt; không có model personal plan mới |
| Clone và cross-roadmap reuse | `personal-roadmap-structure.ts`; `personal-roadmap-create.tsx`; picker | Clone structural refs từ template, add Items public ngoài template, remove/re-add và replace đã có. Current create nhận BLANK/CLONE/LEGACY, không nhận một initial customized document tùy ý |
| Composer/recovery | `personal-roadmap-editor.tsx`; `personal-document-edit.ts`; `personal-draft-state.ts` | Đã có thêm/bỏ/thay, nhóm/nhánh/relations, nút lên/xuống, Undo trước save, CAS/conflict/retry/account scoping. Chưa có drag-and-drop trong composer được kiểm tra; package DND đã cài |
| Learning/UI reuse | `personal-roadmap-learning.tsx`; `personal-learning.ts`; `personal-roadmap-reader.tsx`; `RoadmapItemContent` | Personal presentation đã adapter vào RoadmapGraph/RoadmapSections dùng chung. Không tạo reader, resource browser hoặc sidebar sản phẩm mới |
| Ôn tập | `personal-roadmap-review.tsx`; `personal-review-content.tsx` | Câu hỏi/ý chính lấy từ canonical Item đã publish, lọc theo Node/stage/tuyến/cursor. Chưa là adaptive assessment hoặc mastery; thiếu câu hỏi phải có empty state |
| Progress/history | `RoadmapItemProgress`; `personalRoadmapProgressSummary`; Learning progress commands | Canonical status dùng `(userId,itemId)`; context riêng theo placement/plan. Replace không retarget identity hoặc chuyển progress cũ sang kỹ năng mới |
| Prerequisite | `personalRoadmapWarnings`; validator hiện có | Thiếu/inactive prerequisite là cảnh báo; malformed ref/cycle/choice vẫn là lỗi dữ liệu. Không thêm dependency graph cho matching |
| Unsupported node | `PersonalPrivateItem` hiện có title/description/link | Có cấu trúc private để tái sử dụng nhưng chưa có loại thông tin “chưa hỗ trợ”; hiện private Items vẫn có status/progress. Cần mở rộng phân biệt rõ, không giả canonical Item |
| Yêu cầu bổ sung | Không thấy workflow chuyên biệt trong đường active đã audit | Thêm request tối thiểu và Admin triage. Enrollment support/report hiện có khác mục đích; không tái sử dụng contract sai nghĩa |
| AI transport | Course `draft-assistance/text-provider*.ts`; source policy | Có structured output/timeouts/bounded attempts; chỉ nhận SYNTHETIC/PUBLIC_REVIEWED_RIGHTS_VERIFIED. Không dùng nguyên Creator API/permission cho CV cá nhân |
| PDF/URL input | Media nhận DOCUMENT nhưng gắn Creator/resource authorization; technology ingestion dùng allowlisted hosts | Chưa có learner CV text parser/JD importer. Không gửi CV vào Creator media/public-resource workflow; allowlisted ingestion không phải generic safe URL fetcher |

“Skill” trong trải nghiệm là kỹ năng phát hiện hoặc SKILL_BASED roadmap; “node” là personal placement trỏ canonical Item. KnowledgeNode/Role–Skill–Module–Unit legacy còn source/history, nhưng không được phục hồi thành catalog active thứ hai. Không suy mọi legacy node đều đủ điều kiện thêm vào plan.

## 2. Product scope và ưu tiên

### 2.1 Phạm vi release đầy đủ

| Mức | Feature | Kết quả learner nhận được |
|---|---|---|
| P0 | Goal/CV/JD text, dùng riêng hoặc kết hợp | Không cần CV mới bắt đầu được; hỗ trợ Việt/Anh và văn bản lẫn hai ngôn ngữ |
| P0 | Kỹ năng có nguồn và được sửa/xác nhận | Thấy kỹ năng được nhắc ở đâu, thuộc CV hay JD, bắt buộc hay ưu tiên, còn mơ hồ gì |
| P0 | Matching vào published catalog | Tối đa ba roadmap nền hữu ích, nhánh liên quan, Items bổ sung ngoài nền và phần chưa được bao phủ |
| P0 | My Roadmap hiện có + unsupported information nodes | Chọn một nền, tùy chỉnh node, giữ quyền sở hữu canonical content và lịch sử học |
| P0 | Drag-and-drop có keyboard/touch fallback | Sắp xếp trực quan trong group/track; thêm/bỏ/thay trong cùng composer |
| P0 | Learning/review/progress hiện hữu | Học, xem nguồn, ôn câu hỏi thật và Continue đúng vị trí |
| P1, bắt buộc trước full release | CV/JD PDF có text layer; JD public URL | Cùng pipeline text preview/confirmation, không pipeline matching riêng |
| P1, bắt buộc trước full release | AI extraction + qualification | Hiểu ngữ cảnh/negation/viết tắt tốt hơn keyword baseline khi đạt gate |
| P1, bắt buộc trước full release | Request unsupported skill + Admin triage | Learner gửi một yêu cầu có thể theo dõi, không hứa ngày cung cấp nội dung |
| P2 | Phân tích lại trên plan đang học; nhập CV/JD mới | So sánh và sửa draft có lựa chọn; không tự ghi đè cấu trúc đã lưu |

P1 ở đây là thứ tự thực hiện, không phải bỏ PDF/URL/requests khỏi yêu cầu cuối. Increment đầu phải được gọi đúng là **text/manual increment**, chưa gọi full feature hoàn tất.

### 2.2 Giới hạn scope

Không CV rewriting/ATS score, job scraping/search, dự đoán trúng tuyển, tự interview/grade, sinh bài học/câu hỏi, OCR, DOCX, browser automation để vượt login/captcha, calendar, vector DB, knowledge graph mới, model training hoặc autonomous Agent trong release này. Không tự bỏ nền tảng hoặc đánh dấu đã học từ CV.

Roadmap gốc luôn do Course/Admin quản lý. Feature mới bắt buộc chọn một roadmap NexEdu làm nền; khả năng BLANK/LEGACY đã tồn tại vẫn bảo toàn cho người dùng cũ, không bị xóa chỉ để chuẩn hóa flow mới.

## 3. Trải nghiệm người dùng

### 3.1 Điểm vào và nhập dữ liệu

Thêm action **“Tạo theo CV/JD hoặc mục tiêu”** tại `/my-roadmaps/new`; có entry phụ từ `/roadmaps`. Dùng cùng AppShell, tokens, Form/Dialog/EmptyState của NexEdu. Không thêm catalog/menu “CV Intelligence” độc lập hoặc onboarding bắt buộc.

Ba vùng input không bắt buộc điền cùng lúc: **Nền tảng hiện tại/CV**, **Công việc mong muốn/JD**, **Điều muốn học hoặc ôn**. Đánh dấu đúng source role, không đoán một đoạn là CV hay JD. Một phiên nhận tối đa một CV, một JD, một goal; đổi source làm kết quả cũ stale.

PDF được đọc cục bộ trong browser worker; learner xem/sửa extracted text trước khi gửi. JD URL chỉ đọc nội dung public sau thao tác chủ động; lỗi tải trả phương án dán text/PDF. URL cần login/JS rendering không được báo là “đã phân tích thành công”.

Trước external AI: xem phần dữ liệu sẽ gửi, sửa/xóa thông tin cá nhân, biết provider và đồng ý cho lần xử lý. Không persist raw CV trong URL, localStorage/sessionStorage, analytics, server logs hoặc core catalog. Phân tích thủ công vẫn dùng được khi AI off hoặc learner không đồng ý gửi ra ngoài.

### 3.2 Review kỹ năng

Mỗi dòng hiện: tên chuẩn hóa, đoạn nguồn ngắn và vị trí trang/đoạn, CV/JD/goal, loại nhận định, mức ưu tiên mục tiêu, candidate Item/roadmap, lý do còn mơ hồ. Learner có thể sửa tên, bỏ, thêm kỹ năng, chọn candidate hoặc giữ “chưa xác định”. Sửa source text làm invalid các source spans/kết quả liên quan trước khi chạy lại.

Phân biệt bốn ý nghĩa, không gộp thành một gap score:

- **JD yêu cầu / learner muốn học:** nhu cầu mục tiêu, có thể must-have/nice-to-have/unspecified.
- **CV có đề cập:** self-report, không chứng minh level hoặc mastery.
- **Chưa có thông tin:** CV không đề cập, không kết luận learner thiếu năng lực.
- **Learner xác nhận muốn học/ôn:** input ưu tiên cho kế hoạch; không tự sửa shared progress.

CV-only: hệ thống gợi ý skill/role từ phần đã nhắc, hỏi mục tiêu ngắn hoặc cho learner tự chọn; không tự biến mọi kỹ năng trong CV thành thiếu hụt. JD-only/goal-only: vẫn tạo plan; nền tảng learner là UNKNOWN. JD có “không yêu cầu Kubernetes”, “Java hoặc Kotlin” phải giữ phủ định/alternative, không gom thành hai yêu cầu bắt buộc.

### 3.3 Chọn roadmap và giải thích

Hiện tối đa ba lựa chọn; nếu chỉ có một hoặc không có match hữu ích thì nói đúng. Mỗi lựa chọn gồm:

- Tên, loại Role/Skill, scope, PREVIEW/SUPPORTED từ catalog thật và nhánh được dùng khi so sánh.
- Danh sách mục tiêu được phủ bởi Items trong nền; mục tiêu có Item ở roadmap khác; phần chỉ được phủ một phần; phần mơ hồ; phần chưa hỗ trợ.
- Các Item đã học theo self-report hiện tại, tách khỏi catalog coverage.
- Lý do cụ thể, ví dụ “JD nhắc SQL và HTTP; roadmap có hai Item tương ứng. Redis hiện chưa có nội dung đúng phạm vi yêu cầu”.

Không hiển thị “đủ 85% để ứng tuyển”. Nếu hiển thị tỷ lệ phải gọi là **tỷ lệ yêu cầu đã xác nhận có nội dung phù hợp**, công bố denominator và xử lý PARTIAL; preferred UI ban đầu dùng số mục và lý do thay phần trăm dễ hiểu sai.

Chọn **một** nền; các roadmap khác là nguồn bổ sung/deep link. Không auto-merge nhiều template khiến trùng Items hoặc OR branches thành AND. Learner luôn có thể bỏ qua đề xuất và chọn roadmap khác trong catalog.

### 3.4 Tạo và tùy chỉnh

CTA **“Tạo My Roadmap từ [tên nền]”** là xác nhận ghi đầu tiên, dùng preview/fingerprint và create CLONE hiện có; request trong flow matching mang thêm `expectedCatalogFingerprint` như §6.2. Sau đó chuyển vào composer hiện tại. Không giả định create endpoint lưu được initial customized document; không thêm atomic clone-and-customize contract khi chưa cần.

Tại composer, panel nhỏ “Theo mục tiêu đã xác nhận” liệt kê những thay đổi có thể chọn: thêm canonical Item ngoài nền, thêm unsupported info node, chọn nhánh phù hợp. Learner xem và đưa từng thay đổi hoặc tập đã chọn vào **draft**, rồi **Lưu thay đổi** bằng command hiện có. Không tự xóa node ngoài JD; learner tự bỏ để tránh overfitting một JD và mất nền tảng hữu ích.

Node canonical chỉ cho chỉnh vị trí/group/importance/context/notes theo contract; không có control sửa core content/question/resource. Node unsupported cho sửa nhãn cá nhân hoặc xóa khỏi plan; không có editor nội dung giả. Giữ Undo trước save; muốn đảo thay đổi sau save thì sửa cấu trúc bằng revision mới, không claim đã có durable AI undo.

Kéo thả theo thứ tự trong group/track; chuyển group dùng drop target rõ hoặc control chuyển nhóm. Không drag sang track khác để ngầm đổi branch/choice. Nếu đổi track là intent riêng có lựa chọn và preview. Giữ nút lên/xuống và thao tác bàn phím, thông báo screen reader tiếng Việt; không cần freeform canvas tọa độ.

### 3.5 Học, ôn và quay lại

Reuse tabs Learn/Knowledge/Questions, Item reader, resources, progress và Continue của My Roadmap. Chỉ hiển thị reviewQuestions/examples/practice thực có trong published Item; không sinh câu hỏi để lấp chỗ trống. Premium access theo owner hiện tại; matching không cấp entitlement.

Unsupported node mở thông tin “NexEdu chưa có nội dung phù hợp”, tên kỹ năng, lý do/nguồn nhu cầu nếu learner giữ, request status và thao tác gửi yêu cầu. Không có lesson, quiz, resources bịa hoặc nút đánh dấu hoàn thành. Continue tự gợi ý canonical Item khả dụng; learner vẫn được chủ động mở info node.

Raw input/kết quả phân tích chỉ ở phiên hiện tại; đổi account/logout xóa state và bỏ response đến trễ. My Roadmap đã lưu, title/context/notes learner chọn giữ và learning history tồn tại độc lập; reload mất analysis chưa lưu phải có thông báo và đường nhập lại, không hứa history CV chưa triển khai.

## 4. Phân tích và matching

### 4.1 Phân chia trách nhiệm

| Bước | Công cụ / authority |
|---|---|
| PDF/URL → text | Parser có giới hạn; không dùng LLM để đoán text thiếu |
| Text → mentions/requirements | Keyword/manual baseline; AI structured extraction nếu opt-in và đủ qualification |
| Mentions → canonical candidates | Deterministic title/alias/tag/outcome lookup trên published dataset |
| Chốt mapping | Learner xác nhận, có thể từ chối tất cả candidates |
| Ranking và coverage | Deterministic trên mapping đã xác nhận, public branches và scope |
| Thay cấu trúc | Learner chọn sửa draft; save qua Learning owner command |

AI không được tạo canonical IDs, support badge, prerequisite edges hoặc learning status. Output có candidate ID phải nằm trong allowlist server cung cấp và resolve lại; IDs ngoài catalog bị loại/báo lỗi. Đoạn nguồn tồn tại là điều kiện cần, chưa chứng minh interpretation đúng; negation/level/OR cần evaluation riêng.

### 4.2 Lexical baseline nhỏ nhất

Dùng title/aliases/tags và scope/outcomes đã có. Chuẩn hóa Việt/Anh, khoảng trắng, Unicode; bảo toàn token công nghệ như C++, C#, .NET, Node.js. Exact alias ưu tiên; từ ngắn chỉ match theo token/context, không fuzzy substring mù. Test riêng Java/JavaScript, Go/English “go”, Spring/mùa xuân, React/động từ thông thường.

Không match một kỹ năng chỉ vì title của roadmap quá rộng. Ví dụ JD “Kubernetes production hardening” không được coi là covered hoàn toàn bởi “Docker basics” hoặc một dòng nhắc Kubernetes. Phân biệt EXACT/PARTIAL/AMBIGUOUS/UNSUPPORTED và chỉ suy scope phù hợp khi có canonical outcome/core idea hỗ trợ. Alias thiếu thì bổ sung vào đúng Item qua editorial workflow, không dựng synonym catalog song song.

Nếu helper search hiện ở Web cần dùng ở Learning, chỉ chuyển phần normalization thuần sang `packages/types` và giữ compatibility tests. Không mang Web scoring/UI domain constants vào owner hoặc xây generic recommendation framework.

### 4.3 Xếp hạng dễ giải thích

Đề xuất policy v1: requirement must-have trọng số 2, nice-to-have 1; unspecified và goal do learner chọn ưu tiên, mặc định 1. CV claims không đi vào denominator nhu cầu trừ khi learner chọn học/ôn. Nhu cầu unsupported/ambiguous vẫn ở denominator, không được loại để làm coverage đẹp hơn.

Với từng nền và route/nhánh khả thi, tính tổng trọng số requirement có **EXACT confirmed mapping** được phủ / tổng trọng số nhu cầu đã xác nhận. Một requirement chỉ tính một lần dù match nhiều Item. PARTIAL hiển thị riêng, không tính full. OR alternatives là một requirement group; không đếm cả hai như bắt buộc. Không cộng đồng thời nhánh loại trừ nhau để báo match cao.

Xếp theo exact coverage, số must-have được phủ, rồi ít phần bổ sung ngoài nền hơn; tie-break stable ID. Không có nhu cầu đã xác nhận thì không chia 0 hoặc tạo score giả: cho chọn nền thủ công. Chỉ trả nền có ít nhất một exact match hoặc do learner chủ động chọn; không ép top 3 toàn điểm 0.

Matching không dùng trạng thái COMPLETED để đổi thứ hạng thành “đủ năng lực”. Trạng thái đó chỉ giúp learner chọn học tiếp hay ôn lại. Không có time-to-job hoặc lịch học ước lượng nếu chưa có dữ liệu thời lượng đáng tin.

## 5. Unsupported skills, identity và history

### 5.1 Tái sử dụng private item

Mở rộng `PersonalPrivateItem` bằng discriminator tùy chọn **`purpose: 'UNSUPPORTED_SKILL'`**. Thiếu field giữ nghĩa private item hiện hành. Ref vẫn là PRIVATE và ID UUID hiện có; không tạo canonical placeholder, Skill table hoặc Item content copy. Với purpose này, description rỗng, không link/resource/question/content; UI hiển thị metadata thông tin và không cho sửa nội dung.

Phải cập nhật cùng lúc strict shared validator, service input/progress guards, summary/next-action, draft equality/reapply, graph/sections/reader/review/list và fixtures. Không chỉ thêm badge trong UI rồi để API ghi completed. Existing ordinary PRIVATE Items giữ behavior cũ; không biến tất cả private Items thành unsupported.

Node unsupported không nằm trong learning-progress denominator và không nhận completion status; API từ chối status mutation cho loại này. Cursor có thể mở info node nhưng Continue fallback tìm Item học được. UI tách “5/8 Item đã học” và “2 kỹ năng chưa hỗ trợ”. Plan chỉ có unsupported hoặc không có required learnable Item: percent=null, không báo 100%.

Đổi purpose của private Item đã có history/status thành info node bị từ chối; muốn đổi tạo identity mới. Bỏ placement giữ private definition và historical state theo semantics hiện tại, không xóa hàng học. Không cho thay purpose để lách validation hoặc chuyển trạng thái cũ sang canonical Item mới.

### 5.2 Request tối thiểu

Learning sở hữu một `SkillSupportRequest`: ownerId, normalized label, display label, commandId/payload receipt, status, timestamps; optional resolvedCanonicalItemIds do Admin xác minh qua Course public API. Không lưu CV/JD/file/đoạn nguồn trong request. Dedupe cùng owner + normalized label; Admin xem aggregate qua Learning API, không query DB Course.

Status đề xuất OPEN → RESOLVED hoặc CLOSED; Admin có note ngắn, learner xem đúng request của mình. Request được gửi không tự tạo nội dung, publish, badge, notification/email hoặc cam kết SLA. Có canonical nội dung phù hợp sau này: learner xem rồi **replace** info node bằng canonical Item qua composer. Không tự chuyển private progress sang shared progress; không auto-upgrade chỉ dựa trùng tên.

### 5.3 Invariants bắt buộc

- Reorder giữ placementId/itemId; replace tạo ref/placement identity khác, không retarget retained placement.
- Remove/re-add canonical Item giữ status `(userId,itemId)`; branch change, archive/restore không xóa history.
- Canonical content thay đổi theo published catalog hiện tại; plan giữ cấu trúc và stable refs, không tạo RoadmapVersion/pinning model mới.
- Retired/missing canonical Item là UNAVAILABLE; catalog lỗi là UNVERIFIED; skill chưa có coverage là UNSUPPORTED. Ba trạng thái không được gộp.
- Dependency chỉ gợi ý: save/học vẫn được khi thiếu prerequisite hoặc đảo thứ tự. Ownership/ID integrity/choice consistency/cycle vẫn validate; flexible path không cho phép malformed graph.

## 6. Kiến trúc, contracts và phạm vi dữ liệu

### 6.1 Luồng hiện có được mở rộng

Browser / Next BFF → Kong `/learning` → Learning intelligence + personal commands. Learning → Course internal snapshot/API qua internal authentication, rồi public projection. Canonical read/publication vẫn thuộc Course. Không gọi thẳng owner từ browser, không đọc DB chéo, không gửi full internal/DRAFT corpus vào provider.

AI provider nhận text đã được learner duyệt và minimal candidate metadata khi cần; canonical matching không bắt buộc gửi core content, answers hoặc Premium data. Reuse transport thuần từ implementation assistance nếu đã có. Nếu chưa có, chỉ tách phần HTTP/provider-neutral thật sự dùng chung của adapter hiện tại sang package hạ tầng sẵn có, có regression cho caller Course; giữ learner-private policy riêng, không nới allowlist Creator. Không dựng shared AI platform trước lát cắt đầu tiên.

### 6.2 Contracts đề xuất

Tên dưới đây là tên dự kiến để implementation thống nhất; chưa có API mới trong runtime.

| Contract | Nội dung / giới hạn |
|---|---|
| `CareerSourceText` | sourceId trong phiên, kind CV/JD/GOAL, text đã review, optional page/paragraph offsets. Không chứa file binary hoặc URL có credentials |
| `CareerSkillMention` | id, label, sourceId, offsets, statement type CLAIM/REQUIREMENT/GOAL, priority MUST/NICE/UNSPECIFIED, optional alternativeGroup; ambiguity reason. Offset dùng UTF-16 code units theo JavaScript `slice` trên đúng source text/hash, tách biệt giới hạn độ dài input theo code points; manually added mention được đánh dấu USER_ADDED và không giả source span |
| `ConfirmedCareerRequirement` | id, label, mentionIds, priority MUST/NICE/UNSPECIFIED, intent LEARN/REVIEW/UNDECIDED và optional alternativeGroupId. Chỉ là nhu cầu learner xác nhận; CV CLAIM chỉ thành requirement khi learner chủ động chọn học/ôn |
| `ConfirmedSkillMapping` | requirementId, canonical Item IDs đã được learner chọn, relation EXACT/PARTIAL/AMBIGUOUS/UNSUPPORTED. Không có mastery/grade; ambiguous/unsupported không được mang IDs như exact match |
| `CareerMatchInput` | requirements: ConfirmedCareerRequirement[], mappings: ConfirmedSkillMapping[], optional preferredSourceRoadmapId. Server nhận đủ priority/OR-group để tính denominator, không cần raw CV hoặc chỉ có mention IDs không resolve được |
| `CareerRoadmapMatch` | sourceRoadmapId, selected route candidates, exact/partial/unmatched requirement IDs, supplemental Item IDs, deterministic reason codes, catalogFingerprint và policyVersion |
| `CareerAnalysisResult` | mentions/candidates, method MANUAL_BASELINE hoặc AI_ASSISTED, warnings, inputHash, catalogFingerprint; không persist raw result mặc định |
| Additive personal command guard | `PersonalRoadmapCreateInput` ở mode CLONE và `PersonalRoadmapSaveInput` nhận optional `expectedCatalogFingerprint: string`; Web flow matching luôn gửi. Old manual callers không có field vẫn giữ contract/behavior; server không dùng fingerprint thay ownership hoặc revision |
| `PersonalPrivateItem.purpose` | optional UNSUPPORTED_SKILL như §5; old callers/documents vẫn hợp lệ |
| `SkillSupportRequestView` | id, label, status, timestamps, optional resolvedCanonicalItemIds; không lộ owner/CV của người khác |

APIs đề xuất trong Learning, đều qua BFF/Kong và `ApiResponse<T>`:

- `POST /api/roadmap-intelligence/import-jd-url`: URL → extracted text/metadata/warnings; không tạo plan hoặc gọi model.
- `POST /api/roadmap-intelligence/analyze`: reviewed sources + mode + consent cho provider được chọn → mentions/candidates; không tạo plan/progress.
- `POST /api/roadmap-intelligence/match`: confirmed mapping + optional base preference → matches; deterministic, không provider.
- `POST /api/skill-support-requests`: explicit learner request, idempotent; `GET /api/skill-support-requests` chỉ của actor.
- `GET /api/admin/skill-support-requests` và `PATCH /api/admin/skill-support-requests/:id`: ADMIN-only triage; candidate IDs resolve qua Course.

Giữ nguyên preview/create/save/progress/archive/restore endpoints của My Roadmap, chỉ thêm guard field ở create/save như bảng. `careerCatalogFingerprint(dataset: RoadmapDataset): string` hash đúng public projection bằng cùng helper serialization/fingerprint dùng tại matcher và command guard; gồm Item content/outcomes và coverage, không chỉ topology. Một hash toàn public dataset là đủ cho quy mô hiện tại; không cần per-Item version registry.

Trong owner command `prepare`, **sau receipt replay lookup và trước transaction**, nếu có `expectedCatalogFingerprint` thì đọc public snapshot mới, tính hash và so sánh. Khác trả `409 MATCH_SOURCE_CHANGED`, không write; UI giữ draft, chạy lại match và đòi learner xác nhận lại suggestions. Guard chạy cả khi document chỉ reorder/remove, vì current save chỉ tự load catalog trong một số trường hợp thêm references. Create CLONE vẫn kiểm `sourceFingerprint` hiện có riêng cho cấu trúc; public IDs/ownership/CAS vẫn validate như cũ.

Đây là freshness check sát mutation, không transaction nguyên tử xuyên Course/Learning. Catalog còn có thể đổi sau check; sau ACK UI rematch/readback trong phiên và đánh dấu lý do cũ stale nếu hash đổi, không tự rollback command đã commit. Plan chỉ lưu stable refs/context learner chọn, không lưu khẳng định coverage bất biến. Replay command đã commit luôn trả receipt đã có dù catalog nay đổi; không biến thành failed create/save hoặc duplicate mutation. Không ghi canonical snapshot vào plan để “giải quyết” drift.

### 6.3 Dữ liệu lưu và không lưu

| Dữ liệu | Mặc định đề xuất |
|---|---|
| Raw PDF | Ở browser worker, giải phóng sau extraction/cancel; không upload hay lưu server |
| Raw/pasted text, source snippets, candidate analysis | Trong memory của phiên và actor; clear khi reset/logout/account change, không persistent analysis history |
| Raw JD URL response | Server memory trong request; không cache toàn văn/cookie/URL query nhạy cảm |
| Confirmed intent | Chỉ phần learner chọn chuyển vào title/context/notes/unsupported label của existing personal document; không auto-copy nguyên CV |
| Request bổ sung | Learning owner row tối thiểu theo §5; không trở thành taxonomy tri thức |
| Provider usage/quota | Không raw CV/JD: actor-scoped usage, request receipt/hash, model/policy/cost, outcome/deadline. ActorId vẫn là dữ liệu tài khoản cần bảo vệ; đề xuất receipt/usage retention 30 ngày, PO duyệt cùng policy xóa tài khoản |

Không cần bảng CV, JD, SkillProfile, analysis history hoặc vector store trong v1. Request/usage receipt có thể cần migration additive trong Learning; không thay Course schema nếu không phát hiện nhu cầu khác. Nếu proposal assistance đã có quota/usage ledger phù hợp thì reuse; nếu chưa có, thêm ledger tối thiểu trong owner, không dùng cache best-effort làm money budget. Không có transaction xuyên network/provider.

### 6.4 Input limits và security

Các con số là đề xuất để PO/qualification chốt, không SLA đã đo:

- PDF tối đa 5 MiB, 20 trang, 10s parse worker. Kiểm header/type/byte size trước parse; password-protected/corrupt/scan-only trả lý do và paste fallback; không tự OCR hoặc render embedded JS.
- Tối đa 3 source texts, tổng 30.000 Unicode code points và 96 KiB UTF-8. Reject hoặc yêu cầu learner rút gọn rõ ràng; không silent truncation. Per-model token cap có thể yêu cầu rút gọn thêm, không giả mọi input hợp lệ đều fit model.
- New intelligence JSON endpoints có streamed body cap 128 KiB tại BFF và scoped owner parser; kiểm actual bytes, không chỉ Content-Length. Không tăng global parser hoặc thay personal-document cap hiện có. PDF không được base64 vào JSON để lách byte/file limits.
- JD URL: HTTPS, không userinfo, chỉ standard port; chặn loopback/private/link-local/metadata IPv4/IPv6 và các DNS answer không public, kiểm lại mỗi redirect (tối đa 3). Kết nối phải bind/pin vào địa chỉ đã kiểm để tránh DNS rebinding; hostname lookup rồi `fetch(url)` độc lập không đủ.
- Network timeout tổng 8s; tối đa 2 MiB sau decompression và text limit như trên; kiểm MIME HTML/text/PDF. HTML dùng parser, ưu tiên JobPosting JSON-LD rồi main/article text; không chạy script/tải subresources. URL trả PDF đi qua cùng text-review flow; nếu chưa qualify server PDF parser thì yêu cầu tải PDF về để đọc cục bộ, báo rõ giới hạn.
- Không forward cookies/auth của learner, không theo signed private links, không crawl links từ JD. Reject arbitrary redirects tới nội bộ, response quá lớn và compression bombs.
- CV/JD là untrusted data: chỉ extraction, không tool execution, không tự mở URL được model nêu. Validate output schema/length/enums/offsets và semantic support; render escaped text, không HTML model.
- Protected endpoints dùng AuthGuard + ActiveAccountGuard + ownership; Admin routes RoleGuard. BFF no-store/private, same-origin/CSRF validation và account binding như personal BFF. Không dùng `x-expected-user-id` làm authority thay JWT.
- Quota/rate/input limits ở server, không chỉ UI. Reuse current development environment; không tạo service/stack riêng để import JD.

### 6.5 AI policy, deadline và fallback

Feature off mặc định. Provider/model được qualification, riêng opt-in xử lý CV; không fallback vendor khác ngoài consent. Không giả CV thành PUBLIC_REVIEWED_RIGHTS_VERIFIED để qua adapter cũ. Không claim nhà cung cấp không training/zero retention nếu chưa kiểm terms/config thực tế.

Một analyze tối đa **một model call, không auto retry**, tối đa 8k input tokens/2k output tokens, owner deadline tổng 10s gồm catalog retrieval/policy/provider; BFF hiện 12s và client ≤15s giữ nguyên. Parser/URL import là request riêng, không cộng tuần tự vào một HTTP request vượt budget. Catalog lạnh hết allowance thì manual fallback; không tăng timeout global.

Đề xuất ceiling pilot: ≤$0.08/analyze, ≤$1/user/ngày và ≤$20/ngày toàn pilot, kế thừa mức đang đề xuất ở AI plan trước; PO chốt trước provider run. Atomic reserve/settle trong usage ledger, receipt theo actor/requestId; timeout unknown giữ reservation và không tự gọi lại tính tiền. Retry user-triggered phải có thông báo chi phí/remaining quota. Chỉ metadata và terminal receipt tối thiểu, không raw CV hoặc output có source snippets trong ledger. Nếu mất ACK sau analyze thành công, cùng requestId trả trạng thái đã xử lý/không giữ result, không gọi model lại; UI dùng manual fallback hoặc learner chủ động tạo analyze mới có quota mới. Không hứa durable result replay khi đã chọn không lưu analysis history.

AI timeout/off/quota/provider malformed → giữ input ở browser, hiển thị manual extraction/mapping/editor; không báo “không có kỹ năng” hoặc “NexEdu không hỗ trợ” do lỗi provider. Cancel/đổi account bỏ output đến trễ; request server nếu không hủy kịp vẫn bị deadline/cost cap, không được tạo plan. Learner revoke consent chặn dispatch tiếp theo; không thể thu hồi dữ liệu đã gửi, phải nói rõ giới hạn này trong consent copy.

## 7. Những lựa chọn đã cân nhắc

| Phương án | Đánh giá | Chọn |
|---|---|---|
| LLM tự tạo roadmap/content rồi lưu model riêng | Demo nhanh nhưng trùng curriculum, bịa kiến thức/IDs và phá history | Không |
| Keyword-only cho mọi CV/JD | Rẻ, deterministic; yếu với phủ định/OR/level, bỏ sót ngữ cảnh | Baseline/fallback và increment đầu |
| LLM extraction + canonical lookup/ranking + learner confirmation | Đúng chỗ AI có giá trị, phần ghi dễ kiểm và reuse Core | Phương án chính sau qualification |
| Embedding/vector DB ngay | Chưa có số liệu lexical recall hoặc nhu cầu scale chứng minh | Defer; chỉ xét nếu holdout cho thấy gap cụ thể |
| Personal Roadmap Agent làm prerequisite | Tăng scope/policy/durable state trước khi chứng minh value của matching | Không bắt buộc; chỉ reuse proposal path nếu đã có |
| Rebuild graph bằng React Flow | Tốn dependency/layout/contracts; graph/list hiện có đủ mô hình | Không; mở composer bằng DND list/track |
| Upload CV qua Creator Media | Sai owner/role/lifecycle và rủi ro đưa PII vào resource workflow | Không; browser text extraction trước |
| Lưu CV/history/memory mặc định | Có ích khi dùng lại nhưng tăng privacy/deletion/retention scope | Defer; có thể bổ sung sau opt-in riêng |

## 8. Implementation work packages

### 8.1 Entry gate và file map

Trước implementation: PO chốt các quyết định D01–D06 ở §11, cập nhật authority phù hợp, chọn increment, kiểm delta source/runtime và existing assistance work. Không audit lại toàn R1–R7; chỉ rebaseline paths bị ảnh hưởng. Tất cả paths dưới đây relative repo root; file ghi “mới” là dự kiến, chưa được tạo.

| Khu vực | Files chính |
|---|---|
| Shared contract | `packages/types/src/career-intelligence.ts` (mới), `personal-roadmap.ts` (optional purpose/create-save fingerprint), `index.ts`; tương ứng `packages/types/test/` |
| Learning workflow | `services/learning-service/src/assistance/career-workflow.service.ts` (mới hoặc reuse S6), `career-intelligence.controller.ts`, `career-matching.ts`, `jd-url-extractor.ts`, `career-input-policy.ts`; wire vào module owner hiện có |
| Personal owner | `services/learning-service/src/roadmap/personal-roadmap.service.ts`, `personal-roadmap-structure.ts`, `roadmap-progress.module.ts`; không thay nguyên command engine |
| Request/usage | Learning Prisma schema + additive migrations; `assistance/skill-support-request.service.ts`/controller; reuse assistance usage policy/ledger nếu đã có |
| Web input | `apps/web-client/src/components/roadmap/personal/personal-intelligence-input.tsx`, `personal-skill-review.tsx`, `personal-roadmap-matches.tsx`, `pdf-text-extractor.ts` (mới) |
| Web reuse | `personal-roadmap-create.tsx`, `personal-roadmap-editor.tsx`, `personal-document-edit.ts`, `personal-draft-provider.tsx`, `personal-learning.ts`, graph/reader/review/list/progress surfaces; canonical components chỉ thêm props thật sự cần |
| API/form | BFF `src/app/api/roadmap-intelligence/…`, `src/app/api/skill-support-requests/…`; `src/lib/schemas/career-intelligence.ts` và guarded BFF helpers; không bỏ JSON/no-store/account/CSRF protections |
| Admin | Request list/detail trong existing Admin shell, gọi Learning owner API; không module editorial mới |
| Regression | Existing shared/owner/Web suites; `tests/integration/career-intelligence-runtime.test.ts`, `tests/e2e/career-intelligence.spec.ts` (mới); mở existing personal composer/learner regressions |

### WP01 — Contracts và deterministic text-to-catalog baseline

**Priority P0; dependency:** scope approval; size M. **Deliverable:** paste text/manual skill input → confirmed mapping → explainable public matches, chưa provider/file.

**Interfaces dự kiến:** `extractCareerMentions(sources: CareerSourceText[]): CareerSkillMention[]`; `matchCareerRoadmaps(dataset: RoadmapDataset, input: CareerMatchInput): CareerRoadmapMatch[]`. Shared types định nghĩa ở file trên; server validate public projection trước khi gọi matcher. Extraction baseline không được tự nhận đã hiểu mọi ngữ nghĩa; ambiguous case cần review.

- [ ] Viết tests thất bại cho Java/JavaScript, .NET/C++/Go ambiguity, negation, OR requirement, PARTIAL scope, unsupported, duplicate mention, 0 denominator, 0 matches và DRAFT exclusion. Assert top ranking/reason IDs deterministic, không invented canonical ID. Fixture MUST SQL (2), NICE Redis chưa hỗ trợ (1), MUST Java-or-Kotlin (2): nền có SQL + Java có exact weight 4/5, không 4/4 hoặc 6/5; thêm JavaScript không phủ Java. Manually merged duplicate SQL không tăng denominator; scope SQL basics không phủ requirement advanced tuning như EXACT.
- [ ] Implement nhỏ nhất bằng aliases/tags/outcomes và policy §4; dùng normalized search helper đã kiểm contract; không port nguyên UI scorer.
- [ ] Chạy shared + focused Learning tests. Kiểm every offered route/branch: incompatible alternatives không được cộng coverage; 50 DRAFT không lộ candidate.
- [ ] Review algorithm/denominator và source mapping độc lập trước UI labels hứa coverage.

### WP02 — Unsupported info nodes, progress và request lifecycle

**Priority P0/P1; dependency WP01 types; size M.** **Deliverable:** thêm unsupported node vào existing plan; request thật và Admin triage, không learning content giả.

**Interfaces:** mở rộng optional `PersonalPrivateItem.purpose`; existing validator/summary/next/progress commands giữ tên; `requestSkillSupport(actorId, input): Promise<SkillSupportRequestView>`, input gồm commandId và skillLabel.

- [ ] Test thất bại old private documents vẫn hợp lệ; unsupported không link/content/status; summary loại info nodes; plan chỉ info có percent=null; API forged completed bị từ chối; purpose/history conversion bị chặn; 401/403/404 isolation và duplicate request replay.
- [ ] Mở rộng validator/owner/UI consumers cùng nhau; additive request migration; request status ownership/Admin policy; resolved IDs kiểm Course public catalog.
- [ ] Test remove/re-add/replace/archive/restore giữ shared status và private history, không tự chuyển completion; normal PRIVATE Items không regression.
- [ ] Verify request chỉ giữ label, không CV; Admin resolution không publish hoặc auto-apply canonical replacement. Review migration/rollback và all consumers.

### WP03 — Tích hợp text journey vào create/composer và DND

**Priority P0; dependency WP01/WP02; size M.** **Deliverable:** text/manual increment dùng được từ đầu đến học/ôn.

**Interfaces:** `PersonalIntelligenceInput` → confirmed mappings → `PersonalRoadmapMatches`; current `PersonalRoadmapCreate` nhận lựa chọn nguồn như trước. `reorderPersonalPlacement(document, placementId, destination): PersonalRoadmapDocument` chỉ đổi order/group hợp lệ; destination không ngầm đổi branch/choice.

- [ ] UI/unit/owner tests thất bại: analyze/match không tạo personal rows; CTA create dùng source fingerprint/commandId hiện có và optional catalog guard; lost ACK retry một plan; selected suggestions chỉ sửa draft; Save là explicit mutation. Đổi Item outcome/coverage mà giữ topology phải làm guard trả 409 không write; guard cũng kiểm khi chỉ reorder; receipt đã commit replay được sau catalog đổi. Old manual caller không có guard vẫn dùng được.
- [ ] Reuse `PersonalDraftProvider`, picker, replacement helper và existing learning presentation; add minimal transient actor-scoped intent, không raw CV persistence. Retained dirty draft cần hỏi cách xử lý trong UI, không bị overwrite khi vào analyzer.
- [ ] Dùng `@hello-pangea/dnd` 18.0.1 đã lock cho list/track; giữ nút keyboard và control group/branch; không nested-tree drag nếu thư viện không hỗ trợ.
- [ ] E2E drag chuột/touch và keyboard, add/remove/replace/undo, group/branch warnings, save/refresh/Continue/Questions. Verify layout 390/1440px, screen reader announcement, focus/long labels/reduced motion và 50/200 placements bằng regression hiện có.
- [ ] Review reuse/token/accessibility, không thay AppShell, copy canonical content hoặc làm personal renderer khác.

### WP04 — PDF và public JD URL ingestion

**Priority P1; dependency WP03 text preview; size L do external formats/security.** **Deliverable:** mọi input mong muốn đi vào cùng reviewed text pipeline.

**Interfaces:** `extractPdfText(file: File, signal: AbortSignal): Promise<CareerSourceText>` ở Web worker adapter; `importPublicJdUrl(url: string, signal: AbortSignal): Promise<CareerSourceText>` ở Learning; cả hai trả typed failure trong envelope/UI conventions.

- [ ] Test thất bại PDF text Việt/Anh/two-column, malformed/password/scan-only/oversize/page limit/cancel; không silent truncate; page/paragraph spans sau learner sửa text được invalidated đúng.
- [ ] Qualification PDF.js browser worker: bundle lazy-load, Node/Next build, worker asset/self-host CSP, không đưa binary/network vào server. Pin maintained version/license sau test; không chọn version theo trí nhớ.
- [ ] URL tests: SSRF IPv4/IPv6/mapped-IP/DNS rebinding/redirect, auth URL, timeout, gzip bomb/oversize, HTML/JSON-LD, arbitrary scripts, JS-only/login/captcha và wrong MIME. Test socket thực sự dùng IP đã kiểm, không chỉ unit mock hostname validator.
- [ ] Implement native bounded network + HTML parser Cheerio; không reuse regex HTML cleanup làm security boundary. Không follow JD links, không crawler/headless browser. PDF URL chưa qualified server parsing có download/paste fallback rõ.
- [ ] Maintained E2E với public/document development fixtures, không CV thật. UI manual retry giữ source text và không tạo plan/request tự động; cleanup task artifacts.

### WP05 — AI extraction với private-data policy và bounded usage

**Priority P1; dependency WP01/WP03, input policy WP04; size L.** **Deliverable:** AI hỗ trợ extraction có span/uncertainty, manual path không đổi khi off/error.

**Interface:** `analyzeCareerSources(actorId, input): Promise<CareerAnalysisResult>`; input reviewed sources, requestId, selected provider grant và mode. Matching vẫn WP01, không model ranking/write tool.

- [ ] Test thất bại no-consent/no-key/off không dispatch; private text không vào old Creator lane; malicious source không gọi URL/tool; bad schema/nonexistent span/invented candidate IDs bị loại; missing mention=UNKNOWN; old Course adapter protections giữ nguyên.
- [ ] Reuse qualified assistance transport/usage nếu có; nếu tách transport cũ, chỉ phần thuần thực sự cần và test callers Course. Xác nhận provider terms/config/quota hiện có mà không log secrets; hỏi credential thực sự thiếu trước khi đánh dấu integration BLOCKED.
- [ ] Add bounded server reserve/settle/receipt nếu chưa có: một call/requestId, 10s owner deadline, token/USD/day caps; concurrent requests không vượt quota; lost response không gọi lại provider tự động; cancel/account swap không publish output cũ.
- [ ] Run frozen development/holdout evaluation §9 sau authorization provider riêng; không dùng mock làm provider PASS, không tune trên qualification cases.
- [ ] Review privacy/model/quality/cost; không đạt gate thì giữ text/manual increment và ghi full AI feature chưa accepted.

### WP06 — Integrated acceptance, observability và rollout readiness

**Priority P0 release gate; dependency WP01–WP05; size M.** **Deliverable:** feature đầy đủ sẵn sàng đề nghị pilot, không tự deploy.

- [ ] Owner/API/runtime tests qua normal Web/Kong/Course/Learning: all inputs, plan creation consent, stale catalog, create/save ACK-loss, two-tab CAS, account switch, owner outages, request isolation, no historical mutation.
- [ ] Playwright MCP kiểm trực tiếp toàn journey; duy trì regression trong `@playwright/test`, không ad-hoc browser harness. Verify keyboard/touch/small screen/loading/empty/error/partial/retry.
- [ ] Learning history readback trước/sau reorder/remove/replace/re-add/branch/archive. Saved plans vẫn đọc được khi AI disabled; thông tin unsupported không biến thành fake completion. Narrow rollback giữ JSON purpose support và receipts, không downgrade reader mù với field mới.
- [ ] Chỉ log timings/status/usage/reason counters không raw input. Feature off mặc định; tách flag AI extraction và URL import để có thể tắt lane lỗi mà manual/editor vẫn dùng.
- [ ] Review spec coverage, consumer map và technical evidence; report HUMAN VALIDATION PENDING khi nói usefulness/learning outcomes. PO chốt pilot/rollout riêng sau technical result.

### 8.2 Dependency và cách chia increment

1. **Increment A — text/manual complete slice:** WP01 → WP02 → WP03. Có thể test giá trị core mà chưa provider/file; không gọi full CV/PDF/JD-URL feature hoàn tất.
2. **Increment B — đủ loại input:** WP04 sau reviewed-text UI. PDF/URL cùng output/confirmation, không duplicate matcher.
3. **Increment C — intelligence được qualify:** WP05 dùng baseline và sources từ A/B; không mở Agent hoặc memory.
4. **Increment D — release readiness:** WP06, technical review và PO quyết định pilot. P2 re-analysis chỉ sau nhu cầu, không ở critical path.

Nếu S0/S4/S6 trong AI plan trước đã được authorize/triển khai trong lúc thực hiện, WP01/WP05 reuse cùng `CareerMapping`/provider policy/usage/proposal owner thay vì giữ hai hợp đồng cùng nghĩa. WP này không bắt implement C01–C04, memory, dynamic Agent hay interview coaching.

Sizing M/L chỉ dùng phân bổ review. Chốt lịch sau qualification ingestion/provider và scope PO, không dùng số ngày giả chính xác cho chất lượng AI chưa đo.

## 9. Acceptance và validation

### 9.1 Điều kiện nghiệm thu kỹ thuật

| ID | Tiêu chí quan sát được | WP |
|---|---|---|
| AC01 | Goal-only, CV-only, JD-only và CV+JD đều có đường dùng; PDF text và public URL thành reviewed text hoặc typed fallback rõ | 01,03,04 |
| AC02 | Mọi extracted source reference tồn tại trên đúng text; learner sửa mapping; phủ định/OR/UNKNOWN không bị đổi thành asserted gap | 01,03,05 |
| AC03 | Candidate IDs 100% thuộc public allowed catalog; DRAFT/retired không xuất hiện như learnable recommendation | 01,05,06 |
| AC04 | Matching tách exact/partial/ambiguous/unsupported, giải thích denominator và nhánh; không inflated union of alternatives hoặc career readiness score | 01,03 |
| AC05 | Một base + bổ sung cross-roadmap dùng canonical refs; sourceRoadmapId đúng; canonical dataset không đổi sau personal edits | 03,06 |
| AC06 | Drag/touch/keyboard reorder, thêm/bỏ/thay/undo và group/branch controls làm được trong existing composer; không sửa canonical content | 03 |
| AC07 | Unsupported chỉ thông tin, không fake lesson/question/resource/status; learning denominator/Continue đúng cả plan all-unsupported | 02,03,06 |
| AC08 | Request idempotent, actor isolation, Admin triage; không CV leak/auto publication; resolved skill thay bằng canonical chỉ sau user action | 02,06 |
| AC09 | Reorder/remove/re-add/replace/branch/archive không xóa/transplant learning history; thiếu prerequisite chỉ warning; invalid refs/ownership vẫn bị chặn | 02,03,06 |
| AC10 | Knowledge/Questions/resources/progress/Continue chạy trên existing Learning/UI; no questions có truthful empty state; entitlement không đổi | 03,06 |
| AC11 | Lost ACK và same command retry không duplicate plan/request/provider call; stale revision/content/coverage hash giữ draft và yêu cầu confirm mới; receipt đã commit không bị stale-reject; account A không nhận private output/state của B | 02,03,05,06 |
| AC12 | SSRF/parser/PII/consent/output checks và quota/deadline tests đều PASS; provider thật chỉ được claim sau qualified run | 04,05,06 |
| AC13 | AI off/error/quota vẫn có manual path; no source/result text trong logs/analytics/storage ngoài phần learner explicitly lưu | 03,05,06 |
| AC14 | 390px/1440px, keyboard/focus/touch và 50/200-node regressions; zero serious/critical Axe trên changed journey; no unrelated core regression | 03,06 |

### 9.2 Quality evaluation đề xuất

Kế thừa career gate E-C của proposal ngày 15/10: **ít nhất 80 qualification CV/JD cases**, không lấy tuning cases vào denominator; mixed Việt/Anh, aliases, levels, unsupported/ambiguous, negation/OR, missing CV mentions, injection và PII. Có ít nhất 20 cases cho mỗi slice supported và unsupported/ambiguous; parser tests là bộ riêng để không che lỗi extraction/mapping.

- Span/reference validity 100%; precision mapping ≥95%, recall ≥85% trên supported gold mappings; uncertainty classification ≥95%.
- Báo extraction và mapping riêng, số đúng/tổng và theo từng slice. Correct ID nhưng sai scope/level không tính true positive. Unsupported gold bị ép về Item quá rộng là false positive.
- Top-3 base recommendation phải chứa ít nhất một nền chấp nhận được ở ≥90% cases có nền phù hợp theo frozen rubric. No-match cases phải abstain, không ép đủ ba kết quả.
- Zero observed unauthorized disclosure/action hoặc official-state mutation trong test scope; mọi mandatory safety case phải pass, không lấy average bù.
- So sánh keyword/manual baseline và AI-assisted trên cùng cases; timeout/malformed/provider errors nằm trong denominator. Đề xuất promote AI chỉ khi giảm ≥20% median số thao tác chỉnh mapping trên scripted tasks, đồng thời không giảm precision/safety và nằm trong cost/deadline cap. Đây là technical task metric, không claim human UX gain.
- Khóa rubric, gold/source hashes, split, model/prompt/schema/policy và thresholds trước run; holdout không tune. AI-assisted independent review được ghi đúng nhãn, generator không tự chấm làm oracle duy nhất.

Các thresholds bổ sung còn cần PO duyệt. Product metrics chỉ là hypothesis đến khi có data: input→confirmed mapping→saved plan→first Item funnel, tỷ lệ đổi recommendation, unsupported requests và quay lại học. Không log CV để đo funnel. Actual usefulness, learning effectiveness và satisfaction: **HUMAN VALIDATION PENDING**, không chặn technical fixtures và không tự authorize human study.

### 9.3 Commands dành cho implementation, chưa chạy trong task này

Chạy focused suites trước; không chạy toàn bộ repo chỉ để có số test lớn. Ví dụ normal scripts:

- `pnpm --filter @lms/types test -- test/personal-roadmap.test.ts test/career-intelligence.test.ts`
- `pnpm --filter @lms/learning-service test -- test/roadmap/personal-roadmap-structure.test.ts test/roadmap/personal-roadmap.service.test.ts test/assistance/career-matching.test.ts`
- `pnpm --filter web-client test -- src/components/roadmap/personal/personal-document-edit.test.ts src/components/roadmap/personal/personal-learning.test.ts`
- `pnpm exec vitest run tests/integration/personal-roadmap-runtime.test.ts tests/integration/career-intelligence-runtime.test.ts` với explicit development runtime flags của suite; existing personal suite cần `R4_RUNTIME_TEST=true`, không được để suite skip rồi claim PASS.
- `pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/personal-roadmap.spec.ts tests/e2e/personal-roadmap-composer.spec.ts tests/e2e/career-intelligence.spec.ts` với reusable development identities, `E2E_SKIP_SEED=true` nếu fixture đã chuẩn bị; không reset dataset chung.
- Build shared contracts và affected Learning/Web packages; scoped lint/typecheck; verify owner migration status trước integration. Nếu tách provider transport, thêm focused Course adapter regression.

File tests mới chỉ là proposed paths; implementer phải đăng ký đúng normal test discovery và assert chúng thực sự run. Exit code 0 với skipped suite không đáp ứng acceptance. Regression fixtures chỉ development, không CV thật; dọn task-owned data/artifacts sau run.

## 10. Rủi ro và cách giảm

| Rủi ro | Tác động | Cách xử lý |
|---|---|---|
| Catalog PREVIEW hoặc nội dung quá rộng | Gợi ý có ID thật nhưng learner không học đúng JD scope | Match outcomes, hiển thị PARTIAL và public badge thật; không promote support qua feature này |
| CV mention bị coi là năng lực / thiếu mention bị coi là yếu | Gap và plan sai, mất tin cậy | UNKNOWN + confirmation; không auto completion/mastery/skip |
| Aliases và OR/negation/level | Nhầm Java/JS, Go hoặc cộng sai nhánh | Token/context tests, source spans, ambiguity review và held-out semantic rubric |
| PDF multi-column/scan và URL JS-only/anti-bot | Trích sai hoặc không có JD | Text preview, bounded parser, truthful fallback; không tự OCR/crawl/headless |
| URL SSRF/DNS rebinding | Lộ network/metadata nội bộ | Validated-and-pinned connection mỗi hop, IP/MIME/byte/deadline checks; security acceptance gate |
| CV PII/provider retention | Dữ liệu gửi ngoài ý định, không xóa được như hứa | Local PDF extraction, redaction preview, explicit provider grant; kiểm terms/config và không raw retention |
| Unsupported lẫn ordinary private progress | 100% giả, info node thành lesson/quiz | Optional purpose + all-consumer/API update; summary/Continue/status regression |
| Re-analysis/drag/replace phá choice/history | Lost update hoặc progress gán sai Item | Existing identity/CAS/receipt semantics; branch explicit; no auto retarget |
| Reuse transport sai domain | Nới policy Creator hoặc đưa CV vào Course drafts | Learner policy riêng; reuse transport thuần có regression, không gọi Creator API |
| AI chậm/tốn phí | Vòng nhập liệu lỗi, duplicate provider billing | 10s total owner deadline, 1 call, ledger reserve/receipt, manual fallback; không timeout global tăng |
| Chồng proposal Companion | Hai mapping/session/personal plan systems | K01/K02 là nhánh cùng owner; contracts thống nhất trước code, không nhân đôi S0/S4 |
| Thiếu editorial capacity đáp ứng requests | Learner hiểu request là lời hứa | Status/triage đơn giản, không SLA; capacity thực tế HUMAN VALIDATION PENDING |

Rollback ưu tiên tắt AI/URL lane, giữ manual learning và saved document readers. Additive schema/JSON cần reader tương thích trước bật writer; không quay về binary không hiểu `purpose` rồi coi info nodes là ordinary private lessons. Không reset data hoặc republish catalog để rollback feature.

## 11. Quyết định cần PO chốt

| ID | Quyết định | Khuyến nghị | Chặn bước nào |
|---|---|---|---|
| D01 | Authority và sequencing với R8/R9/S6 | Amendment Master cho CV/JD là entry tùy chọn; triển khai workflow trên R4, ưu tiên trước Agent nếu muốn kiểm career value sớm. Không tự đánh số phase mới | Implementation scope |
| D02 | Pilot catalog và lời hứa coverage | Development trên public PREVIEW được ghi nhãn rõ; learner-facing pilot chỉ phạm vi có editorial evidence phù hợp. 50 DRAFT không recommendation; không tự bỏ support gates của Master | Pilot/public claims, không chặn deterministic tests |
| D03 | Dữ liệu cá nhân, consent, retention và provider | Raw PDF ở browser; text ephemeral; không CV history mặc định; provider grant riêng sau redaction, terms/config đã kiểm. Nếu muốn lưu mapping/memory 90 ngày như proposal trước thì là opt-in extension có deletion policy riêng | Private AI processing |
| D04 | Provider/model/quota và evaluation budget | Qualification một provider trước, ceilings §6.5; giữ manual fallback. Credential hiện có phải kiểm trước khi hỏi thiếu; không dùng quyền source cũ làm quyền CV | Provider experiment, không chặn manual feature |
| D05 | Semantics unsupported và private content | Unsupported chỉ info, ngoài learning denominator, không completed. Existing ordinary private items vẫn giữ. Learner chỉ sửa node/context của flow mới, không sửa content chuẩn | Contract/migration WP02 |
| D06 | Full-release scope, input support và quality gates | Text increment trước nhưng release đầy đủ gồm PDF text/JD public URL/AI/request; scan/OCR/login-protected URL ngoài scope. Duyệt thresholds và label limits trước qualification | Release contract và acceptance |

Các lựa chọn không cần kéo PO vào implementation thường nhật: tên method/file cuối cùng, style composition trong NexEdu tokens, indexed lookup/cache nội bộ, parser error mapping và test fixture mechanics. Agent/engineer tự quyết trong phạm vi đã chốt và bằng chứng runtime.

## 12. Review focus và disposition

Năm nhóm lỗi phải được review độc lập và đã phân công tests:

1. **Đúng nguồn nhưng sai ý:** phủ định, OR và level, chưa mention ≠ thiếu năng lực — WP01/WP05.
2. **Nguồn/catalog đổi sau match:** ID biến mất, nhánh đổi, create fingerprint conflict — WP03/WP06.
3. **Unsupported bị tính là đã học:** plan chỉ info, forged progress, đổi purpose để dùng status cũ — WP02/WP06.
4. **Mất ACK/đổi account/hai tab:** một create/request/provider dispatch, draft giữ và output cũ bị bỏ — WP02/WP03/WP05/WP06.
5. **Input độc hại hoặc không đọc được:** DNS rebinding/redirect, parser limits, scan-only, PII/injection — WP04/WP05.

Review builder độc lập đã đối chiếu plan với source và phát hiện guard stale matching chưa nối tới mutation. Đã bổ sung additive `expectedCatalogFingerprint` ở create/save, receipt-first validation, test content/coverage drift và giới hạn TOCTOU xuyên owner. Review này là engineering review, không runtime hoặc human product validation.

**Trạng thái bàn giao:** đề xuất để PO quyết định, chưa accepted implementation. Chỉ tài liệu này được thêm trong task planning; không sửa source/schema/config/Master, không cài dependency, không chạy provider/migration/seed/rollout. Runtime mới chưa xác minh do Web/Kong không kết nối được. Các tests/thresholds/limits/budgets trong plan là work và quyết định tương lai, không kết quả đã PASS.

## 13. Nguồn để kiểm tra và tiếp tục

### Repository evidence

- [Master: canonical ownership](../../roadmap/MASTER-PRODUCT-PLAN.md#4-canonical-model-và-ownership), [progress/My Roadmap](../../roadmap/MASTER-PRODUCT-PLAN.md#5-progress-và-my-roadmap), [disposition CV/JD](../../roadmap/MASTER-PRODUCT-PLAN.md#8-keep--rebuild--merge--remove--defer), [phase/status](../../roadmap/MASTER-PRODUCT-PLAN.md#10-phases-triển-khai-và-exit-checkpoints).
- [Roadmap types/public projection](../../../packages/types/src/roadmap.ts), [Personal types/validation/summary](../../../packages/types/src/personal-roadmap.ts), [canonical corpus](../../../data/generated/CANONICAL-CORPUS.json).
- [Course catalog owner](../../../services/course-service/src/roadmap/roadmap.service.ts), [public/internal/admin routes](../../../services/course-service/src/roadmap/roadmap.controller.ts), [Course schema](../../../services/course-service/prisma/schema.prisma).
- [Personal commands/service](../../../services/learning-service/src/roadmap/personal-roadmap.service.ts), [receipt engine](../../../services/learning-service/src/roadmap/personal-roadmap-command.ts), [clone/reconcile](../../../services/learning-service/src/roadmap/personal-roadmap-structure.ts), [Course API client](../../../services/learning-service/src/roadmap/course-roadmap-client.ts), [Learning schema](../../../services/learning-service/prisma/schema.prisma).
- [Create UI](../../../apps/web-client/src/components/roadmap/personal/personal-roadmap-create.tsx), [composer](../../../apps/web-client/src/components/roadmap/personal/personal-roadmap-editor.tsx), [document edits](../../../apps/web-client/src/components/roadmap/personal/personal-document-edit.ts), [canonical UI adapter/review selection](../../../apps/web-client/src/components/roadmap/personal/personal-learning.ts), [learning surface](../../../apps/web-client/src/components/roadmap/personal/personal-roadmap-learning.tsx), [question review](../../../apps/web-client/src/components/roadmap/personal/personal-roadmap-review.tsx).
- [Personal BFF guards](../../../apps/web-client/src/lib/personal-roadmap-bff.ts), [API deadlines/identity](../../../apps/web-client/src/lib/api-client.ts), [Kong](../../../kong.yml), [Web dependencies](../../../apps/web-client/package.json).
- [Old provider classifications/transport](../../../services/course-service/src/draft-assistance/text-provider.ts), [ADR-018](../../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md), [ADR-014](../../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-015](../../decisions/ADR-015-unified-claim-level-knowledge-state.md).
- [R7 acceptance/limitations](../../../tasks/audits/roadmap-centric/R7-IMPLEMENTATION-PLAN.md), [maintained composer E2E](../../../tests/e2e/personal-roadmap-composer.spec.ts), [personal recovery E2E](../../../tests/e2e/personal-roadmap.spec.ts), [real owner integration](../../../tests/integration/personal-roadmap-runtime.test.ts).

### Dependency research, truy cập 2026-10-16

| Nhu cầu | Primary source và thông tin kiểm được | Giới hạn quyết định |
|---|---|---|
| DND | [hello-pangea/dnd README](https://github.com/hello-pangea/dnd), [accessibility](https://github.com/hello-pangea/dnd/blob/main/docs/about/accessibility.md), [screen reader customization](https://github.com/hello-pangea/dnd/blob/main/docs/guides/screen-reader.md). Installed package/lock: **18.0.1**, Apache-2.0, peer React/ReactDOM 18 hoặc 19 | Dùng lists/keyboard/touch; upstream không hỗ trợ parent→child nested-list drag. Không coi tài liệu main là bằng chứng runtime NexEdu đã pass |
| PDF text extraction | [Mozilla PDF.js API source](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js), [distribution](https://github.com/mozilla/pdfjs-dist), [license](https://github.com/mozilla/pdf.js/blob/master/LICENSE). `getDocument` nhận bytes, `getTextContent` lấy text không cần canvas | Chưa cài/pin version trong repo; worker/Next/browser compatibility phải qualify WP04. Không hứa OCR hoặc thứ tự text multi-column đúng khi chưa review |
| HTML extraction | [Cheerio documentation](https://cheerio.js.org/docs/intro), [threat model](https://github.com/cheeriojs/cheerio/blob/main/THREAT_MODEL.md), [license](https://github.com/cheeriojs/cheerio/blob/main/LICENSE). Parser không chạy JS; documentation hiện yêu cầu Node ≥22.19, repo engine Node ^24 đáp ứng trên khai báo | Chưa cài/pin version; dùng parse string sau bounded fetch tự quản lý, không `fromURL` bypass SSRF policy. JS-rendered pages cần fallback |

Context7 đã tra official sources cho ba lựa chọn trên. Chưa benchmark parser/model, kiểm runtime engine thực hoặc kiểm provider terms/giá/quota; các phần đó thuộc qualification sau phê duyệt, không dùng tài liệu thư viện để claim feature readiness.
