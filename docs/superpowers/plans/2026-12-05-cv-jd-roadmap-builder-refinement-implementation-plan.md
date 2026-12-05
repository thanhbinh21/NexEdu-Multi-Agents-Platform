# CV/JD Roadmap Builder Refinement — Implementation Plan

> **For agentic workers:** Khi PO cho phép triển khai, dùng `superpowers:subagent-driven-development` hoặc `superpowers:executing-plans`, thực hiện từng WP và giữ TDD, review, verification gates. Các checkbox dưới đây đều là công việc tương lai, chưa thực hiện.

**Status:** IMPLEMENTED — Development technical handoff 05/12/2026; provider qualification PARTIAL. PO approved WP0–WP6 in this session. No commit/push/merge/production deployment. AI LIVE remains subject to valid authorization and Free Tier guards.
**Goal:** Tinh gọn trải nghiệm CV/JD → rà soát → ánh xạ → preview → lưu My Roadmap, bảo toàn kết quả và khả năng tùy chỉnh đang hoạt động.
**Architecture:** Sửa flow/state/copy trong workspace hiện có; giữ Web BFF → Kong → Learning owner → public Catalog và Central Provider Manager. Tái sử dụng My Roadmap, source-free provenance, native preview/create/readback; không tạo mapping engine, history store hoặc orchestration mới.
**Tech Stack:** Next.js/React hiện có, component NexEdu, shared TypeScript contracts, NestJS/Learning, Prisma/PostgreSQL, AI capability hiện hành. Không thêm dependency.
**Spec:** Yêu cầu PO “NexEdu — CV/JD Roadmap Builder Refinement Plan” trong phiên 05/12/2026, được chuẩn hóa tại §1; source/runtime và authority tại §2–3. Đây là plan thống nhất, không tạo tài liệu thiết kế song song.

## Global Constraints

- Implementation amendment (PO, current session): WP0–WP6 authorized. Preserve the approved scope; no commit/push/merge/production deployment. Earlier plan-only statements below describe the historical planning phase.
- Bảo toàn ownership, authorization, consent, privacy, provider governance, idempotency, receipts, historical UNKNOWN và dữ liệu đã lưu.
- Không đổi model/provider, credentials, quota, billing; không thực hiện provider calls trong phase lập plan.
- Không redesign, thêm Agent/capability/dependency/abstraction không cần thiết; không reset/reseed hay backfill lịch sử để lấy kết quả đẹp.
- Phân biệt technical evidence, mocked/offline regression, provider LIVE và human usefulness. Build/test cũ không chứng minh runtime mới; guard/capability READY không chứng minh provider đã trả lời.
- Policy gốc: [AGENT-POLICY](../../../AGENT-POLICY.md); direction: [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md); contracts: [Agent Architecture Standards](../../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md). Kết quả đã hoạt động của [CV/JD completion plan](2026-11-25-cv-jd-my-roadmap-completion-implementation-plan.md) được giữ; không mở lại toàn bộ milestone cũ.

## Review Focus

1. Đổi nguồn/actor/profile hoặc quay lại bước trước không giữ consent sai phạm vi hay response cũ; WP1 kiểm tra riêng hai operation có provider/profile khác nhau.
2. Chọn một phần khi đang lọc không thay đổi kỹ năng ngoài bộ lọc hoặc chọn bằng chứng phủ định/không hợp lệ; WP2 kiểm tra bàn phím và `indeterminate` thật.
3. Nội dung chưa hỗ trợ, partial scope và CV+JD chỉ còn một gap không bị trình bày thành “đã thành thạo” hoặc phủ toàn bộ kỹ năng; WP3–4 kiểm tra mẫu số và placeholder.
4. Lưu không rõ kết quả, stale fingerprint và trùng tên không tạo roadmap thứ hai hoặc mất chỉnh sửa; WP1/5/6 giữ request/command identity và owner readback.
5. Sidebar không lọt dữ liệu actor khác, không bỏ sót CV/JD vì lọc sau pagination, không nhận nhầm roadmap tạo thủ công; WP5 lọc provenance tại owner trước phân trang.

## 1. Phạm vi yêu cầu và quyết định đề xuất

| Nhóm yêu cầu PO | Quyết định của plan | WP |
|---|---|---|
| PDF thành công bằng toast; tiêu chuẩn/AI rõ ràng; consent ngắn; bỏ khởi tạo thủ công | Tái sử dụng toast; một lựa chọn phương thức ở bước 1; một lần xác nhận UX có hai purpose-binding; bỏ riêng entry khởi tạo catalog | 1 |
| Giữ review, tìm/lọc/sửa/xóa/thêm; bulk checkbox | Giữ cấu trúc review và catalog picker trong review; master checkbox theo các kỹ năng hợp lệ đang hiển thị | 2 |
| Bỏ banner đã phân tích, không chọn lại cách sắp xếp | Xóa success decoration; phương thức được giữ xuyên flow; lỗi/cảnh báo/recovery còn nguyên | 1–2 |
| Tuần/giờ hoặc mức độ chi tiết | Bỏ hai ô và không gửi `constraints` từ UI mới; không thêm Tinh gọn/Trung bình/Chi tiết vì không có tác động thực tới phạm vi Item | 1 |
| Preview rộng, dễ lưu, giữ chế độ/chỉnh sửa | Nới chiều rộng riêng preview trong shell hiện hữu; sticky chính hàng hành động hiện có | 3 |
| Mapping, nhóm/thứ tự/prerequisite/dedup, chỉ sửa có bằng chứng | Kiểm tra đúng V2; sửa alias đã xác minh; khóa regression các stack; chỉnh default group order nhỏ; không đổi matcher/ranking/generation speculatively | 4 |
| Phù hợp/độ phủ/kỹ năng thiếu | Giải thích đúng hai chỉ số và tập nhu cầu được đối chiếu; không suy năng lực hoặc gọi canonical coverage là số học liệu khả dụng | 3–4 |
| Tên theo hướng nghề/kỹ năng; recent sidebar | Dùng hints/skill labels đã có, giữ title conflict flow; bổ sung filter nhỏ vào owner list API để lấy đúng CV/JD | 5 |
| Nhận diện tài liệu đã phân tích — tùy chọn | Loại khỏi phạm vi: không có fingerprint tài liệu được lưu có thể tái sử dụng; không lưu CV gốc hoặc thêm hash/index | — |

**Không có quyết định PO nào bắt buộc để hoàn tất bản plan.** Các lựa chọn ở trên là đề xuất để PO duyệt cùng plan, không phải thay đổi đã triển khai. Quyền implementation và envelope cho AI LIVE tương lai vẫn cần được cấp riêng. Không yêu cầu PO cung cấp người thật để thay cho technical testing.

## 2. Baseline và bằng chứng hiện tại

### 2.1 Đường đi thực tế và ownership

- Route `apps/web-client/src/app/(learning)/my-roadmaps/intelligence/page.tsx:4` lấy public dataset và render `personal-roadmap-intelligence.tsx`.
- BFF `apps/web-client/src/app/api/roadmap-intelligence/{capabilities,analyze,match,generate-roadmap}/route.ts` proxy tới `/learning/api/roadmap-intelligence/*`; analyze có origin/session/body bounds, timeout 45 giây. Kong giữ JWT và identity forwarding. Không gọi AI trực tiếp từ browser.
- `services/learning-service/src/modules/roadmap-knowledge/career-intelligence/career-intelligence.controller.ts:43–84` dùng AuthGuard/ActiveAccountGuard; service `:463–628` phân tích tiêu chuẩn/AI, `:630+` match, `:641+` generation. Catalog đọc qua `clients/course-roadmap-client.ts`, không đọc DB owner khác.
- **Nhánh CV/JD hiện tại là V2:** `PersonalRoadmapService.preview:271–285` và create `:709` gọi `prepareCareerDraft` trong `personal-roadmap-skills.ts:99+` khi có `careerDraft`. Nhánh này resolve Item qua `resolveCareerSkillItems`, revalidate scopes/preferences, dedup và giữ `careerSource`.
- `buildCareerSkillComposition` trong `packages/types/src/career-skill-composition.ts` có hành vi whole-Skill-Roadmap, gồm cả nâng Item sang route; đó là contract có tests của nhánh SKILLS khác/legacy. **Không coi nó là nguyên nhân của preview CV/JD V2 và không sửa shared composer cho task này.**
- Save vẫn qua native My Roadmap owner preview/create với source/draft fingerprints, command receipt, title conflict và authenticated readback; AI chỉ đề xuất thứ tự/nhóm, không sở hữu native create.

### 2.2 Fresh runtime audit — thực hiện trong task lập plan

Runtime Development hiện có, build từ bước chuẩn bị trước; không build/restart/migrate/seed trong task lập plan. Đăng nhập tài khoản Learner từ ENV qua UI và Auth, không đổi credential hoặc ghi credential vào plan.

| Kiểm tra đã thực hiện | Quan sát | Giới hạn |
|---|---|---|
| GET capabilities riêng `ANALYSIS` / `ROADMAP_GENERATION` qua Kong | Phân tích dùng Groq `openai/gpt-oss-120b`, profile `ai-text-chain-v1@429390f063135827ee14673f41b412fa`; generation dùng DeepSeek `deepseek-v4.1-flash`, profile `ai-text-chain-v1@d9736f0a05bc6d797df9a23de17795eb` | Read-only config, không gọi inference; hai consent scope không thể dùng chung một profile token |
| Stateless API analyze `version:2,useAi:false`, reviewed selection → native preview → match, ba mẫu CV-only/JD-only/CV+JD | Analyze `provider.used:false,status:OFF`; preview 8/9/9 placement, Item ID không trùng; React/Next/Node/Docker/CI-CD đúng Item | Dữ liệu tổng hợp. Selection được xác nhận rõ như thao tác review; không POST create, không save/progress/mastery |
| Browser đăng nhập, CV+JD → phân tích tiêu chuẩn → chọn 7 skill → chọn tự sắp xếp → preview | Ở bước 2 vẫn mặc định radio AI, có consent lần hai, tên model và fallback; 7 skill review còn nguyên. Preview 9 Item đúng công nghệ | Không bấm AI consent/generate/save |
| Preview 1280×800 | Content rộng 896px, nút Save ở khoảng y=2034, hàng action `position:static`; không tràn trang | Bằng chứng usability của một roadmap 9 Item; không phải benchmark mọi viewport |
| Resize hẹp qua browser | Browser áp minimum khoảng 500px, không thấy tràn trang trong mẫu | Không claim đã kiểm 390/320px; các kích thước đó thuộc future E2E |
| Browser console sau journey trên | Không có console error được quan sát | Chỉ journey đã mở; không chứng minh full UI hoặc LIVE |
| Pure existing helper `careerSkillIdentity` | `Kafka Streams` trả `{skillKey:'kafka',label:'Kafka'}`, Kafka Connect giữ identity riêng | Reproduction trực tiếp alias hiện hành, không provider |

Mẫu API/browser dùng CV `Frontend Developer; React, Next.js, TypeScript, Node.js, Docker, CI/CD` và JD `Role: Full Stack Developer; Required React, Next.js, Node.js, TypeScript, SQL; Docker/CI-CD preferred`. Item IDs thực tế: `react-fundamentals`, `nextjs-app-router`, `nextjs-rendering-strategies`, `typescript-fundamentals`, `nodejs-backend-fundamentals`, `nodejs-streams-buffers`, `docker`, `cicd-fundamentals`, và `sql` khi có JD. Không thấy Vue/Pinia/FastAPI/Pydantic/Angular/RxJS/Ansible/Kubernetes trong các preview này.

Không chạy unit/full suites trong task lập plan. Lượt API đầu dùng nguyên `confirmed:false` của analyzer nên preview từ chối selection rỗng 400; đó là sai fixture của audit, đã sửa bằng thao tác xác nhận selection, không phải product defect. Tương tác browser fill cần key event để React nhận state; không kết luận lỗi sản phẩm từ tool chỉ đổi DOM value.

### 2.3 Phân loại vấn đề và nguyên nhân

| ID / loại | Bằng chứng source + runtime | Kết luận, xử lý nhỏ nhất |
|---|---|---|
| U1 — UX đã xác minh | `personal-roadmap-intelligence.tsx:432–463,1316+`: PDF success dùng `setMessage(status)` chung với Alert | Chuyển success sang `toast.success`; giữ lỗi/trạng thái cần hành động, giới hạn PDF, stale actor/version guards |
| U2 — UX/state đã xác minh | `:266–283,1178–1213,1587–1694`: analysis opt-in độc lập `generationMode='AI'`, hai consent key; runtime tái hiện | Một phương thức UX xuyên flow, hai binding độc lập bên trong; không auto-AI sau lựa chọn tiêu chuẩn |
| U3 — UX đã xác minh | `:1498–1507` có entry catalog; `:596` và feedback out-of-domain còn hướng người dùng sang tự chọn | Bỏ khởi tạo thủ công trong builder và cập nhật recovery copy; giữ `/my-roadmaps/new`, NexEdu AI và thêm skill trong review |
| U4 — UX đã xác minh | `personal-career-skill-review.tsx:63–99`: hai bulk buttons dùng `visible`, counter toàn bộ | Thay bằng tri-state checkbox scope rõ “kỹ năng đang hiển thị”; giữ counter tổng và selection predicates |
| U5 — không có depth logic | Generation schema `career-roadmap-generation.ts:5–12`, prompt `:27–34` chỉ dùng constraints cho pacing; output chỉ skillOrder/stages | Bỏ UI weeks/hours, không gọi là mock; giữ optional backend DTO để tương thích caller/test cũ, không xây depth logic |
| U6 — UX đã xác minh | `personal-roadmap-intelligence.tsx:1278–1279,1705–1709,1997–2033`; measurement §2.2 | Bỏ banner AI success, nới riêng preview, sticky action row trong đúng scroll container |
| Q1 — lỗi identity đã xác minh | `career-intelligence.ts:240–256` gộp Kafka Streams vào Kafka, trái identity rule trong completion plan §2.1 | Tách alias bằng registry hiện hữu; không suy Kafka/Kafka Streams/Kafka Connect tương đương |
| Q2 — ví dụ cross-stack CHƯA tái hiện | V2 `prepareCareerDraft:135–192` lấy exact/scoped mapping, chỉ cho lựa chọn trong allowed set; API §2.2 sạch | Chưa quy lỗi AI hoặc matcher. Viết fixture boundary theo từng tầng; chỉ sửa nơi có RED đã chứng minh. Không thêm blacklist công nghệ |
| Q3 — default grouping/order có bằng chứng UX | V2 `ensureStageGroup` tạo nhóm theo lần xuất hiện; cuối hàm chỉ đẩy unsupported xuống cuối nếu không có sectionOrder. Browser xếp Framework trước nhóm Nền tảng | Tinh chỉnh thứ tự nhóm mặc định của tiêu chuẩn theo category có sẵn; giữ AI stage order và mọi thứ tự người dùng đã chỉnh. Relations/prerequisite vẫn advisory |
| Q4 — diễn giải metric dễ hiểu nhầm | `careerReviewedDemand:922+` ưu tiên gap JD; browser 7 skill nhưng ba recommendation có coverage 2/2 =100% do gap SQL. `:1736–1755` gọi “Phù hợp”, “Độ phủ học liệu” | Giữ công thức; giải thích denominator/tập nhu cầu. Đây là canonical match coverage, không đo số tài nguyên khả dụng hoặc mastery |
| H1 — tên mới chỉ thiếu fallback | `careerRoadmapDefaultTitle:226+`, analyze `:581–588` đã dùng inferredRole/roleHints; runtime đã có Full Stack Developer trong title | Sửa precedence/format và thêm reviewed-skill fallback, không xây hệ đặt tên mới |
| H2 — thiếu sidebar và API filter | Sidebar `:1073+` chưa có recent; My Roadmap list trả origin, chỉ nhận status/page/pageSize/search, phân trang theo updatedAt DESC/id DESC | Filter CV/JD tại owner trước pagination; render 5 bản ACTIVE gần cập nhật nhất; không fetch rồi lọc page đầu |
| H3 — provenance heuristic không đủ chính xác | `personal-roadmap.service.ts:1541–1592` suy CV_JD từ skillSources/placeholder/group label, chưa dùng careerSource | Dùng marker `careerSource.version=2` + sourceKinds CV/JD cho recent; không suy từ title/date/skillSources chung |
| O1 — duplicate-document là tùy chọn, loại | `sourceFingerprint`/`draftFingerprint` xác nhận Catalog/recipe/actor projection; hash JD phân tích dùng allowlist, không persist làm history | Không có document fingerprint để tái sử dụng. Không thêm raw source/hash store hoặc privacy schema |

Generation hiện chỉ nhận canonical facts có ID, priority, tối đa ba Item titles; `applyCareerGeneration` kiểm đúng tập skillOrder, không thêm skill ID. Stages được phép gợi ý một phần; các skill còn lại vẫn đi qua category fallback của V2. **Không nâng điều kiện thành bắt buộc stage-cover-all nếu không có bằng chứng mất Item**; đó là thay contract không cần thiết. Prompt “prerequisite-first” chưa chứng minh thứ tự được enforce; không tự thêm DAG/orchestration hoặc tự chèn prerequisite thiếu vào curriculum.

## 3. Thiết kế đề xuất và lựa chọn đã phản biện

### 3.1 Một lựa chọn phương thức, consent đúng purpose

Hai phương án đã đối chiếu: (a) chỉ đổi chữ, giữ hai lựa chọn phân tích/sắp xếp; (b) một phương thức UX, giữ các consent record riêng ở request boundary. Chọn (b), vì (a) giữ nguyên sự lặp PO muốn bỏ. Không gộp provider policy hoặc giả rằng hai operation có cùng profile.

- Bước 1 có lựa chọn **Phân tích tiêu chuẩn**: “NexEdu nhận diện kỹ năng từ từ khóa và catalog.” / **Phân tích bằng AI**: “AI hỗ trợ hiểu ngữ cảnh, nhận diện kỹ năng và gợi ý cách tổ chức lộ trình.” Mặc định tiêu chuẩn. Một CTA phân tích; không dispatch khi chỉ chọn radio/mở dialog.
- AI dialog ngắn: “AI giúp nhận diện kỹ năng và gợi ý lộ trình sát nội dung hơn. Văn bản bạn đã rà soát và ẩn thông tin liên hệ sẽ được gửi tới đối tác AI để phân tích. Ở bước tạo gợi ý, chỉ dữ liệu kỹ năng/canonical công khai đã xác thực được gửi, không gửi CV/JD gốc, ghi chú hoặc tên riêng của lộ trình.” Không khẳng định redaction bảo đảm xóa mọi PII.
- Giữ preview văn bản đã redact dạng disclosure, attestation đã rà soát/có quyền chia sẻ, quyền từ chối, chi tiết dữ liệu/retention/terms bắt buộc. Không render raw `consentDisclosure` chứa kỹ thuật; dùng copy theo semantic processing terms đã được duyệt. Không ghi “không lưu dữ liệu” cho cả flow nếu không đúng tất cả route; không đổi version/điều khoản provider chỉ để đơn giản copy.
- Theo yêu cầu PO, không hiện tên provider/model/fallback hoặc định danh route kỹ thuật trên user flow. Đây không phải quyền bỏ thông tin xử lý dữ liệu: một surface ngắn phải bao phủ **cả hai profile thực tế**, phân biệt mục đích, loại dữ liệu, bên nhận ở mức mô tả nghiệp vụ, điều kiện lưu/xử lý dữ liệu và điều khoản bắt buộc của từng operation. Không lấy disclosure của ANALYSIS áp cho GENERATION hoặc đưa một cam kết privacy giống nhau khi các route có điều kiện khác nhau. Dùng wording đã rà soát đúng nghĩa, không regex xóa tên trong chuỗi disclosure rồi mặc nhiên coi phần còn lại là đủ.
- Vẫn giữ `provider/model/profileVersion/termsVersion`, backup policy và request validation trong payload nội bộ. Nếu backup được consent, surface phải bao phủ bên nhận AI bổ sung, dữ liệu và điều kiện xử lý/terms tương ứng trước khi đánh dấu accepted; không tự consent scope chưa hề hiển thị hoặc bật route backup mới. Scope thiếu disclosure/điều khoản cần thiết không được bind/dispatch; giữ đường tiêu chuẩn và thông báo cần rà soát lại thông tin dữ liệu.
- Một lần xác nhận UX tạo **hai consent bindings riêng**, nhưng chỉ cho các scope đã trình bày đầy đủ và được chấp nhận, từ capabilities `ANALYSIS` và `ROADMAP_GENERATION`, snapshot theo actor/sourceRevision và semantic scope. Không lấy token phân tích đưa vào generation. `careerConsentProfileKey`, `careerProviderConsent`, hai command builders vẫn là boundary tái sử dụng. Regression bắt buộc dùng hai profile có điều kiện privacy khác nhau và một backup không được chấp nhận, xác nhận không có consent suy diễn.
- Helper hiện tại tự thêm `backupConsent` khi capability có backup (`personal-career-draft.ts:41–50`). Trong WP1, command builders phải nhận record `CareerProviderConsent` đã được UX chấp nhận của đúng operation và recheck nó với capability hiện tại; không tự mint consent bằng `careerProviderConsent(provider, true, true)` ở thời điểm dispatch. Cho helper nhận `acceptedBackup?: CareerProviderConsent['backupConsent']`, mặc định không có, kiểm profile/terms khớp trước khi gắn payload. Cập nhật toàn bộ callers/tests của `buildCareerAnalysisCommand`, `buildReviewedCareerAnalysisCommand` và `buildCareerRoadmapGenerationCommand` cùng WP; giữ shape request/backend không đổi. Không cần thêm lựa chọn backup trong UX: một lần đồng ý có thể bao phủ backup đã được disclosure đầy đủ; scope backup chưa được chấp nhận thì payload phải bỏ nó.
- Source change/actor change/revoke xóa cả hai grant. Thay selected skills trong review thuộc scope “các kỹ năng tôi rà soát ở bước tiếp theo”; CTA preview là hành động xác nhận tập selection hiện tại, không gửi nhãn unsupported/private/freeform chưa qua owner public-facts filter. Profile/terms/data scope thay đổi thực sự → cập nhật disclosure và chỉ re-consent scope đổi trước dispatch, giữ review; không re-prompt chỉ vì chuyển step.
- Nếu một operation chưa khả dụng: không ghi nhận consent cho capability thiếu. Có thể phân tích tiêu chuẩn để tiếp tục; không auto-upgrade tiêu chuẩn thành AI. Nếu AI đã được chọn nhưng phân tích fallback/generation không khả dụng, giữ lựa chọn và dữ liệu, thông báo ngắn đúng tình trạng; learner chọn dùng bản tiêu chuẩn hoặc thử lại sau khi original request được xác định. Không tạo request mới để né UNKNOWN.
- Bước 2 bỏ radio, generation consent checkbox và lịch học. Chỉ có summary phương thức + đường quay về bước nhập để đổi, với invalidate preview/consent phù hợp. Giữ thông tin lỗi/uncertainty và existing generation-key protection; source/selection change không xóa identity của operation đang UNKNOWN để dispatch lại.

### 3.2 Review và preview

- Master checkbox: `eligibleVisible` dùng `canSelectCareerEvidence`; skill có một phần evidence hợp lệ được tính theo selection cấp skill đang dùng. `checked` khi toàn bộ eligibleVisible đã chọn; `indeterminate` khi có nhưng chưa đủ; disabled khi rỗng/busy. Nhấn mixed chọn toàn bộ eligibleVisible; nhấn checked bỏ chọn chúng. Không đổi lựa chọn bị lọc ẩn hoặc evidence negated.
- Tái sử dụng native `Checkbox` có forwarded ref. Dùng DOM `input.indeterminate` và `aria-checked='mixed'`; nếu visual hiện tại chỉ có dấu Check, bổ sung một trạng thái mixed nhỏ, có test các consumer boolean không đổi. Không thêm thư viện checkbox hoặc wrapper tổng quát.
- Toast chỉ cho success PDF sau commit state và recheck actor/version; không thay persistent error/recovery bằng toast tự mất. Bỏ banner “đã phân tích/AI đã sắp xếp”; giữ maintenance, stale source, pending create, failed readback và title conflict.
- Giữ shell, theme, stepper, Graph/Theo phần, sections, edits/notes/reordering. Input/review giữ chiều rộng hiện tại; preview dùng giới hạn rộng hơn trong shell, tối đa khoảng 1280px. Không sửa shell toàn hệ thống.
- Hàng action hiện tại sticky bottom trong vùng overflow của workspace, có nền/viền, safe-area và bottom padding đủ để không che Item cuối, focus hoặc graph controls. Một nút Save, giữ confirm/save gating, cập nhật preview khi edit và same pending command. Không remount preview hoặc tạo thanh Save song song.
- Metric copy: “Phù hợp định hướng” cho roleRelevanceScore (heuristic title + matching, không xác suất tuyển dụng); “Độ phủ nhu cầu được đối chiếu” cho matchedWeight/totalWeight (**điểm của các nhóm yêu cầu có trọng số**, MUST=2, các mức còn lại=1; EXACT=đủ điểm, PARTIAL=nửa điểm). OR alternatives và evidence trùng được gộp theo grouping hiện có: 2/2 có thể chỉ là **một** gap SQL MUST, không phải hai kỹ năng. Nêu rõ tập đang xét là gap JD/nhu cầu ôn/học. Nếu hiển thị số nhóm, tính riêng từ breakdown đã gộp; không lấy totalWeight làm skill count. Giữ breakdown/selected branch; “Catalog chưa hỗ trợ” tách khỏi “không nằm ở roadmap này”. Không gọi cùng một số là năng lực, mastery, số lượng video/bài học hoặc tiến độ học.

### 3.3 Naming và recent

- Default: `Roadmap — <định hướng hoặc nhóm skill> — <CV|JD|CV/JD> — <dd/mm/yyyy>`. Dùng role learner xác nhận nếu có; tiếp theo hint JD, hint CV, rồi inferredRole hợp lệ trong nguồn tương ứng; cuối cùng tối đa hai reviewed selected skill labels khác identity. Không có dữ kiện đáng tin → giữ source/date fallback. Không tạo classifier nghề nghiệp mới hoặc provider call đặt tên.
- Không thêm công ty vào tên mặc định; người dùng vẫn sửa tùy ý. Giữ manual title (`titleCustomized`), 200 ký tự, ngày và source suffix; cắt focus label trong budget còn lại thay vì cắt mất ngày. Reuse `suggestOwnerPersonalRoadmapTitle`, `personalRoadmapConflictSuggestion` và 409 authoritative server uniqueness.
- Recent: dùng `/api/my-roadmaps?status=ACTIVE&origin=CV_JD&page=1&pageSize=5`, kết quả chỉ owner hiện tại và **đã lưu**, order riêng createdAt DESC/id DESC. Label “Lộ trình gần đây”, ngày là “Ngày tạo”, không quảng cáo lịch sử mọi lần analyze hoặc thời điểm tạo mới nhất.
- Thêm duy nhất optional `origin?: 'CV_JD'` cho nhu cầu này vào query contract/BFF/controller/service; giá trị khác trả lỗi, query cũ không đổi. Filter phải chạy trong DB **trước** skip/take/count, cùng owner/status; marker JSON careerSource.version=2 và sourceKinds chứa CV hoặc JD, không chỉ có key rỗng. Dùng Prisma JSON filter hoặc existing parameterized SQL pattern, không tải toàn bộ document để lọc trong memory.
- Khi filter được dùng, provenance explicit là nguồn quyết định. Không mở rộng legacy heuristic để đưa generic SKILLS vào sidebar. Giữ Agent receipt precedence/nhãn hiện hữu trong thư viện không-filter và giữ đường mở lịch sử cũ. Rows thiếu marker đáng tin không được tự gán từ title; không backfill. Legacy ambiguity là giới hạn hiển thị recent, không xóa/ẩn My Roadmaps gốc.
- Không thêm bảng/cột/migration cho recent; `document.careerSource` đã lưu đúng V2. Giữ metadata khi sửa; không thêm raw source text/evidence spans/CV hash. Link trực tiếp `/my-roadmaps/<id>`, qua unsaved-navigation guard hiện có; load/error/empty/retry riêng nhỏ gọn, actor-keyed request/abort chống stale response.

## 4. Work packages theo thứ tự triển khai

### WP0 — Khóa baseline và fixture evidence

**Files đọc/test:** `packages/types/test/career-intelligence.test.ts`, `career-skill-composition.test.ts`; Learning `test/roadmap/personal-roadmap-skills.test.ts`, `personal-roadmap.service.test.ts`; Web `personal-roadmap-intelligence.test.ts`, `personal-career-draft.test.ts`; `tests/e2e/roadmap/career-intelligence.spec.ts`.
**Interfaces:** consumes current V2 analysis/preview/match; produces regression fixtures/assertions cho các WP sau. Không tạo corpus/framework/plan khác.

- [ ] Ghi fixture tổng hợp CV-only/JD-only/CV+JD trong test hiện có, có React/Next/Node/Docker/CI-CD và một unsupported skill; xác nhận exact V2 path, không nhầm V1 composer.
- [ ] Pin RED cho alias Kafka Streams, method continuity, consent profile mismatch và filtered mixed-select. Giữ baseline dedup/placeholder/user edits/native save invariants đã PASS.
- [ ] Với từng ví dụ cross-stack: đối chiếu source span → reviewed skill/category → `resolveCareerSkillItems` → V2 itemIds → ranking breakdown → generation skillOrder/stages. Phân biệt UI recommendation card với Item thực sự trong bản cá nhân. Nếu chưa có input/output thật, fixture chỉ khóa boundary, không claim reproduce.
**Acceptance:** Có trace chính xác tới một tầng cho mọi defect dự định sửa; speculative matcher/ranking changes không được đưa vào diff. Không provider calls ở bước này.

### WP1 — Phương thức đầu vào, consent và thông báo

**Modify:** Web `personal-roadmap-intelligence.tsx`, `personal-career-draft.ts`; chỉ sửa helper hiện có để nhận consent cho đúng operation, không thay DTO provider. **Test:** hai test files tương ứng và `personal-pdf-extraction.test.ts`.
**Interfaces:** consumes hai capabilities (`ANALYSIS`, `ROADMAP_GENERATION`); produces một method state (`STANDARD|AI`) và per-operation profile-bound consent sử dụng existing request shape cho WP2/3.

- [ ] RED: chọn tiêu chuẩn → analyze `useAi:false`, preview không gọi generate; chọn AI → consent hiển thị đủ hai data scopes dù hai profile khác nhau; cancel/terms-change/source-change không dispatch hoặc tự accepted scope mới.
- [ ] Thêm lựa chọn/copy §3.1, gom confirmation UX; không hạ bất kỳ server-side consent/profile/rights guard. Re-consent chỉ khi binding/scope thực sự đổi.
- [ ] Bỏ generation radio/consent lặp, UI weeks/hours và initial manual catalog shortcut. Bỏ dead UI state/import/test ids chỉ do các control này sở hữu; giữ helper/optional backend constraints còn caller sử dụng và generation UNKNOWN fences.
- [ ] Thay PDF success bằng toast có sẵn; cập nhật out-of-domain/failure copy không hướng vào entry đã bỏ; giữ original text để sửa/retry và PDF timeout/page/size/scan/encrypted checks.
- [ ] GREEN: tests request builders/consent + keyboard cancel/reopen; kiểm diff để không đổi provider config/budget/route.
**Acceptance:** Một lựa chọn phương thức xuyên suốt, zero AI dispatch ở standard, zero duplicate confirmation trên happy path hợp lệ; terms đổi vẫn chặn đúng scope; không mất pending request/command ID.

### WP2 — Review checkbox và trạng thái gọn

**Modify:** `personal-career-skill-review.tsx`, call sites trong intelligence; `components/ui/checkbox.tsx` chỉ nếu cần mixed visual. **Test:** mở rộng helper tests và thêm một component test cạnh review nếu chưa có harness thích hợp.
**Interfaces:** consumes method/consent từ WP1; giữ `onBulkSelect(visibleSkills, include)` và eligibility predicates hiện có; produces reviewed selections/priority/intent không đổi shape.

- [ ] RED: 0/một phần/toàn bộ eligible visible; mixed click/Space; bộ lọc không có kết quả; selection ngoài filter không đổi; negated/ambiguous evidence vẫn bị chặn như hiện tại.
- [ ] Thay hai buttons bằng labeled tri-state checkbox, scope hiển thị rõ, counter tổng riêng; giữ tất cả phân nhóm/evidence/support/search/edit/delete/add/merge và catalog picker trong review.
- [ ] Bỏ banner/status thành công dư; giữ failure/fallback thông báo cần thiết để learner biết lần thực thi dùng tiêu chuẩn, không tự đổi consent/method.
- [ ] GREEN component + keyboard, bảo đảm input có accessible name/mixed state và shared boolean Checkbox consumers không đổi.
**Acceptance:** Không giảm khả năng rà soát hiện có, không chọn thêm evidence ngoài intent; không phải chọn lại phương thức.

### WP3 — Preview rộng, save dễ thấy, metrics đúng nghĩa

**Modify:** `personal-roadmap-intelligence.tsx`; test/browser file hiện có. Không sửa `AiWorkspaceFrame` chung nếu props/class của route đủ.
**Interfaces:** consumes same `PersonalRoadmapPreview`, `CareerMatchResult`, editedDocument và pendingCareerCreate; không thêm save endpoint.

- [ ] RED/browser assertions: 9+ Item, title dài, ba recommendation, Graph/Theo phần, edit/remove/reorder/notes; Save visible trong scroll region và Item cuối vẫn truy cập được.
- [ ] Nới riêng preview; làm sticky hàng action hiện có theo §3.2; bỏ success banner AI. Giữ original onClick/pending/refresh/fingerprint gating.
- [ ] Sửa nhãn/explanation metric bằng fields hiện có; trường hợp 7 skill + một gap SQL phải giải thích vì sao mẫu số chỉ là nhu cầu được đối chiếu. Nêu unsupported skill toàn preview riêng, không đổi relevance/coverage weights.
- [ ] GREEN/browser ở 1280×800 và viewport hẹp thật 390/320px; keyboard focus/save không bị che, graph không tràn ngang trang, safe-area, console không lộ nội bộ.
**Acceptance:** Không có Save kép, không mất edits khi đổi layout; mọi phần trăm nêu đúng đối tượng/mẫu số và không claim mastery/material readiness.

### WP4 — Chất lượng: sửa phần có bằng chứng, khóa phần đang đúng

**Modify:** `packages/types/src/career-intelligence.ts` cho Kafka Streams; Learning `personal-roadmap-skills.ts` cho default group order nhỏ. Chỉ thêm thay đổi mapper/generation nếu WP0 chứng minh defect riêng. **Test:** shared career tests và Learning `test/roadmap/personal-roadmap-skills.test.ts`, generation tests hiện có.
**Interfaces:** giữ `CareerRequirement`, `CareerSkillSelection`, V2 document, source/draft fingerprint semantics; không đổi nhánh shared whole-roadmap composer hoặc retroactive saved documents.

- [ ] RED Kafka Streams identity khác Kafka/Kafka Connect; casing/alias NodeJS/ReactJS/K8s và source evidence offsets không hồi quy. Sửa registry hiện hữu, thêm category đúng trong registry, không engine mới.
- [ ] RED thứ tự nhóm mặc định tiêu chuẩn từ selection bắt đầu React rồi TypeScript **cùng mức ưu tiên**: category nền tảng là stable tie-break để LANGUAGE/KNOWLEDGE đi trước FRAMEWORK_RUNTIME; unsupported cuối như hiện tại. Thứ tự ưu tiên của nhóm lấy mức cao nhất của các skill trong nhóm (MUST → UNSPECIFIED → NICE); category không đưa nhóm foundation-NICE lên trước framework-MUST. Pin thêm fixture này và mixed-priority group, giữ nguyên placement importance/provenance. Áp dụng chỉ khi không có AI stageSuggestions và không có explicit sectionOrder; không thay thứ tự skill trong nhóm chỉ vì category.
- [ ] Pin dedup một canonical Item/placement với provenance hợp nhất; preserve manual section/placement order, removals, placeholder notes, scope/preference validation và recommended prerequisite relations. Không auto-insert tech/precondition không được chọn hoặc biến advisory edge thành hard lock.
- [ ] Kiểm fixture React/Next không tự sinh Vue/Pinia, Node không tự sinh FastAPI/Angular, Docker không tự sinh Ansible/K8s khi nguồn không nêu. Khi nguồn/learner explicit chọn công nghệ đó thì được giữ; prerequisite chỉ có căn cứ catalog và hiển thị reason.
- [ ] Với inversion có explicit canonical relation trong fixture: ghi nhận thứ tự/reason và giữ đường tùy chỉnh. Chỉ đề xuất sửa sorter/prompt thêm khi chứng minh contradiction thực; default category fix không được claim bảo đảm mọi prerequisite. Không bắt buộc stage-cover-all hoặc thêm prerequisites vào prompt trong diff hiện tại.
- [ ] GREEN focused corpus; nếu thay shared identity, chạy các downstream career/composition contracts liên quan để bảo toàn V1/Agent callers, không mở rộng tính năng Agent.
**Acceptance:** Chỉ hai thay đổi logic mặc định đã nêu có RED; mọi sửa mapping bổ sung phải ghi defect/input/expected/actual trước. Không đổi ranking weights, synonym rules hàng loạt hay blacklist tech.

### WP5 — Tên có ngữ cảnh và recent sidebar theo owner

**Modify:** Web title helper/callers trong intelligence, `app/api/my-roadmaps/route.ts`; `packages/types/src/personal-roadmap.ts` query; Learning `personal-roadmap.controller.ts`, `personal-roadmap.service.ts`. **Test:** Web title/list tests; Learning `test/roadmap/personal-roadmap.service.test.ts`, controller/origin tests, BFF test convention hiện hữu.
**Interfaces:** `PersonalRoadmapListQuery` thêm optional `origin?: 'CV_JD'`, response giữ `PersonalRoadmapListResult`; request cũ không đổi. `careerRoadmapDefaultTitle` nhận thêm reviewed selection/context nếu cần, sửa toàn bộ callers/tests trong cùng WP; không provider input mới.

- [ ] RED title matrix: CV/JD/CV+JD, source order đảo, JD/CV role khác, hint thiếu/inferred role invalid, skill-only fallback, title dài/Unicode, date, manual customized, same-day title suffix/409.
- [ ] Implement naming §3.3 dùng analysis/review state đã có; giữ authoritative conflict recovery/readback.
- [ ] RED query: actor A chỉ thấy A; >5 manual mới hơn không làm mất CV/JD cũ; >5 CV/JD pagination/count đúng; archived/marker rỗng/generic skill/actor B loại; CV-only/JD-only/both đều được nhận; invalid origin bị từ chối. Spy/assert filter nằm trước take/count, không scan toàn bộ documents trong JS.
- [ ] Implement positive JSON provenance filter với owner/status trước pagination; giữ existing indexes/order và legacy unfiltered API semantics. Chọn explicit marker cho recent, không backfill hay đổi lịch sử.
- [ ] Render 5 recent saved links trong sidebar, dùng unsaved-navigation guard và actor cancellation; không gọi detail N+1, không chứa CV snippet. Loading/empty/failure/retry không chiếm primary action.
- [ ] GREEN owner/API/BFF/component tests, rồi xác nhận rename/save cập nhật sidebar khi trở lại route, click tới đúng owner detail.
**Acceptance:** Tên có định hướng khi dữ liệu cho phép, zero provider naming call; recent đúng CV/JD đã lưu, không nhận generic SKILLS do heuristic hoặc lọc sau pagination. Không schema migration/history table/hash storage.

### WP6 — Verification và independent review trước PO UAT

**Files:** tests hiện có bên trên; `tests/integration/career-intelligence-runtime.test.ts`, `tests/e2e/roadmap/career-intelligence.spec.ts`. Chỉ sửa fixture/harness lỗi thời trong scope khi có reproduction; không chạy cả repo để thay thế targeted evidence.

- [ ] Trước real DB test dùng `node scripts/assert-development-env.mjs --service learning --connect` và các owner guard thật sự có mutation. Ghi exact fixture IDs, không sửa canonical/shared data; cleanup chỉ fixture mới thuộc run, không xóa command/receipt/accounting cần giữ. Test helper cleanup hiện tại phải được rà lại trước khi reuse.
- [ ] TDD từng WP → focused shared/Web/Learning regressions → build đúng dependency order → real API/browser matrix §5. Không dùng mock làm evidence real-provider/native-save.
- [ ] Independent reviewer đọc source diff/callers/contracts và plan; kiểm consent/ownership/no-replay/privacy, metric denominator, list filtering, unknown save và user edits. Resolve findings rồi verify đúng phần bị tác động.
- [ ] PO bàn giao với rõ real standard PASS, mocked AI guard regression, AI LIVE PASS/BLOCKED/NOT RUN và HUMAN VALIDATION PENDING. Plan approval không cấp provider budget.
**Acceptance:** Có evidence đúng boundary cho từng hàng §5; không đóng quality/provider acceptance bằng tổng số unit tests hoặc capabilities READY.

## 5. Ma trận regression, API và browser E2E

Sáu happy paths tương lai đều đi analyze → review → map → preview → native save → reload owner detail → recent link. Dataset tổng hợp không chứa PII thật; kết quả title/group/selection và provenance phải được đối chiếu, không chỉ HTTP 200.

| Input × phương thức | Trọng tâm bắt buộc |
|---|---|
| CV-only × tiêu chuẩn | No AI request; không suy “thiếu yêu cầu công việc”; review Học/Ôn giữ lựa chọn; role/skill title fallback; save/reload careerSource `['CV']` |
| JD-only × tiêu chuẩn | MUST/NICE/OR/negated; không chấm năng lực khi thiếu CV; scoped mapping/unsupported; careerSource `['JD']` |
| CV+JD × tiêu chuẩn | Dedup evidence/Item, phân biệt gap và review intent; method không đổi ở bước 2; metric denominator subset minh bạch; provenance cả hai kind |
| CV-only × AI | Hai purpose-bound consent cùng UX, nguồn đã rà/redact; candidate cần người chọn; không gửi title/private notes; save không phụ thuộc thêm naming inference |
| JD-only × AI | Public rights/sourceRevision/profile/terms được kiểm đúng; no raw internal model copy; generation giữ allowed IDs; scopes/OR không bị AI mở rộng tùy tiện |
| CV+JD × AI | Context/candidate merge không overwrite rule evidence hoặc user edits; one method, no duplicate consent khi binding không đổi; prompt generation chỉ public validated facts; native readback chính xác |

**Cross-cutting negatives:** cancel/revoke AI; profile đổi giữa hai bước; operation unavailable; AI fallback/422/429/503/UNKNOWN; source đổi trong lúc PDF/analyze/preview; actor switch/logout; catalog stale; no sources/no skills; all unsupported; filtered mixed selection; duplicate title race; save lost ACK; same command replay đúng plan; actor khác 404/guest 401; edited group/order/notes giữ qua refresh; legacy saved plans đọc được; query origin invalid, empty/error recent, navigation discard guard.

**PDF:** CV-only/JD-only/both bằng PDF có text và mixed PDF+pasted text; toast đúng một lần/nguồn sau successful commit; không còn success banner; giữ empty/scan/password/invalid signature/>5 MiB/>20 pages/timeout/cancel và tổng 30.000 Unicode/96 KiB. Không upload file gốc lên server. Test idempotency của toast khi rerender/late resolve, không log tên/nội dung nhạy cảm không cần thiết.

**UI:** Desktop 1280×800, 1440px; mobile 390px và 320px thật; narrow console/overflow, bàn phím/Space/mixed state, dialog focus/close/restore, sticky action không che nội dung, Graph/Theo phần và back/forward review. PDF popup không yêu cầu focus modal.

**Commands dự kiến (chỉ chạy khi implementation được authorize):**

```text
pnpm --filter @lms/types exec vitest run test/career-intelligence.test.ts test/career-skill-composition.test.ts test/personal-roadmap.test.ts --maxWorkers=2
pnpm --filter @lms/learning-service exec vitest run test/career-intelligence/ test/roadmap/personal-roadmap-skills.test.ts test/roadmap/personal-roadmap.service.test.ts test/roadmap/personal-roadmap.controller.test.ts test/roadmap/personal-roadmap-origin.test.ts --maxWorkers=2
pnpm --filter web-client exec vitest run src/components/roadmap/personal/intelligence/ src/components/roadmap/personal/library/personal-roadmap-list.test.ts src/components/roadmap/personal/personal-roadmap-title-suggestion.test.ts --maxWorkers=2
pnpm --filter @lms/types build
pnpm --filter @lms/learning-service build
pnpm --filter web-client build
```

Chạy riêng BFF/Checkbox tests đúng file khi WP bổ sung, không mặc định toàn Web suite. API integration dùng existing opt-in `CAREER_RUNTIME_TEST=true` với root Vitest target `tests/integration/career-intelligence-runtime.test.ts`; kiểm fixture role naming/cleanup tương thích hiện tại trước khi bật. Browser dùng existing config `tests/e2e/playwright.config.ts` và file `roadmap/career-intelligence.spec.ts`, thêm matrix vào file này, không runner mới. Các môi trường opt-in phải được set cho chính process chạy test và có guard đúng owner; không coi file bị skip là PASS.

AI guard/UI tests được phép mock để regression trong implementation; các ô AI happy-path **chưa thể claim LIVE PASS** từ chúng. Real provider matrix chỉ chạy sau authorization/envelope mới hợp lệ với consent và immutable bounds hiện hữu; chưa có envelope thì ghi NOT RUN/BLOCKED cho LIVE, không tự xin/đổi model, tăng quota, tạo grant hoặc replay historical request. Standard và các real owner-save journeys độc lập vẫn được thực hiện khi đã authorize implementation/testing.

## 6. Review, giới hạn và bàn giao plan

- Baseline audit đã có ba subagent độc lập `gpt-6-luna`, reasoning `high`: UI/UX, mapping/generation và naming/provenance. Đã đối chiếu lại source trực tiếp và fresh runtime; khuyến nghị nào không khớp V2 hoặc yêu cầu PO không được lấy nguyên xi.
- Các phản biện đã giải quyết trong bản plan: không giữ hai lựa chọn method chỉ vì backend có hai operation; không giữ weeks/hours chỉ vì chúng có trong request; không lấy whole-roadmap V1 làm nguyên nhân V2; không ép complete stage coverage khi fallback không làm mất skill; không fetch page đầu rồi lọc recent; không gọi catalog matching là chứng minh số học liệu hoặc mastery.
- **Independent full-plan review: APPROVED AFTER CORRECTIONS**, bởi reviewer mới `cvjd_plan_review` (`gpt-6-luna`, high), read-only. Đã sửa: (1) disclosure bao phủ cả hai operation profiles và backup thực sự accepted trước khi bind; helper/builders không tự suy backup consent từ capability; (2) weighted requirement-group points khác skill count, giải thích MUST SQL 2/2; (3) category chỉ tie-break trong cùng priority band, giữ manual order; (4) sửa đường dẫn test library. Reviewer xác nhận lại exact V2 path, explicit provenance filter trước pagination và các đường dẫn test. Đây là review plan/source, không phải rerun runtime hoặc provider acceptance.
- Giới hạn lịch sử: rows không có explicit careerSource chưa đủ bằng chứng để xuất hiện trong sidebar này; vẫn truy cập qua My Roadmaps, không xóa/backfill. Nhận diện tài liệu trùng không thuộc scope.
- Giới hạn evidence: không gọi provider, không save mới, không chạy suite; báo cáo cross-stack của PO chưa có input/output gốc để tái hiện. Không đánh đồng audit deterministic sample với qualification chất lượng AI.
- Chỉ file plan này được tạo trong task; runtime/browser inspection không triển khai thay đổi. Triển khai chỉ bắt đầu sau chỉ đạo tiếp theo của PO.

## 7. Implementation ledger — 05/12/2026

- IN PROGRESS: mapping (WP4), naming/history (WP5), UI/consent (WP1–3 and sidebar) assigned to independent GPT-6 Luna xhigh agents with separate source ownership.
- Ruling: recent CV/JD list uses createdAt DESC; unfiltered My Roadmap order stays unchanged, per latest PO instruction (supersedes updatedAt wording above).
- PASS: Learning Development target guard, node scripts/assert-development-env.mjs --service learning --connect, exit 0; approved owner target verified. No mutation from guard.
- Runtime Web route opened through Playwright MCP. Integration/E2E and independent review NOT RUN yet.
- Preserve receipt/history fixtures during runtime testing; existing cleanup that deletes command receipts will not be used.


- Baseline integration rerun: PASS 6 tests, 1 provider test SKIPPED, exit 0 (29.89s). This is pre-integration runtime evidence only. Fixed stale assertions after tracing controller reason envelope and context-preserving relink source; made preserved-fixture titles unique. Added three standard source-kind save/readback cases; verification pending.

- PASS baseline expanded real API: CAREER_RUNTIME_TEST=true E2E_PRESERVE_CAREER_FIXTURES=true pnpm exec vitest run tests/integration/career-intelligence-runtime.test.ts --maxWorkers=1; exit 0, 9 PASS / 1 provider SKIPPED, 43.11s. Includes CV-only/JD-only/CV+JD source analysis, preview, owner create and exact document readback. No provider inference. Fixture corrected to include required sourceRevision and grouped unique reviewed skills; failed setup attempts are not product failures.
- PASS baseline browser PDF: E2E_PRESERVE_CAREER_FIXTURES=true E2E_DISABLE_ARTIFACTS=true pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/career-intelligence.spec.ts --grep 'extracts CV and JD PDF'; exit 0, 1 PASS, 17.9s. All Development owner guards PASS. Re-run affected UI after implementation.

- WP4 IMPLEMENTED / independent review IN PROGRESS. Implementer evidence: shared career/composition 112 PASS; Learning career/roadmap 100 PASS, 1 opt-in network TLS SKIPPED; shared/Learning builds and Learning typecheck PASS. Changes limited to Kafka Streams registry identity and priority/category default group ordering. No additional speculative mapping fix. Main final combined verification pending.

- PASS integrated types/Learning builds (exit 0), Learning restarted on existing checkout/service port 3006. Post-restart real API suite: 9 PASS / 1 provider SKIPPED, exit 0, 41.35s. Includes actual Postgres origin=CV_JD predicate, newly saved owner row in recent, createdAt descending and exact document readback for all three standard inputs. Preserved standard plan IDs: 9ad13bc6-9c5f-4e97-a0b1-b0c90a989fa6 (CV), 823ddce3-eec7-4f7f-b677-af56208ef611 (JD), c7df7dad-b5c9-46dd-b706-d9d540db6a98 (CV+JD); receipts/history retained.

- WP4 review fixes verified: AI suggestion order preserved when distinct from selection order; deduplicated canonical Item receives strongest placement importance independent of selection order; cross-stack deterministic fixtures added. Re-review spec/quality PASS. Shared 115/115; Learning skills/generation 22/22. Types/Learning builds exit 0 again; Learning restarted, real API rerun 9 PASS/1 provider SKIPPED (39.89s).
- PASS Web integrated regression: 11 files / 65 tests, exit 0; Web build exit 0, then existing localhost:3000 Web restarted from new build. Focused UI agent tsc exit 0; 49/49 focused tests reported.
- PASS new-build browser standard matrix + PDF: 4/4, 59.8s, real Web/BFF/Kong/owner DB. CV-only, JD-only, CV+JD each analyzes with useAi:false, selects through native mixed checkbox + Space, previews, confirms save, reloads owner detail and opens recent link. PDF regression covers local extraction and invalid/scan/page/size limits. E2E preserves receipts/history; no provider calls.

### Final implementation disposition

| WP | Status | Result |
|---|---|---|
| WP0 | PASS | Synthetic source-kind fixtures and RED defects pinned; exact V2 path tested. |
| WP1 | PASS technical | One method, two explicit profile-bound purpose grants, recognized semantic disclosures, explicit backup records, PDF toast, removed duplicate controls/constraints. Mocked/offline consent regression only; no LIVE claim. |
| WP2 | PASS | Native tri-state and keyboard; eligible visible evidence only, hidden/negated/UNKNOWN untouched. |
| WP3 | PASS | Wider preview, one sticky Save action, weighted requirement-group denominator and JD/CV Học/Ôn scope. Runtime found recommendation-height containing-block defect; moved same action row to full preview wrapper. |
| WP4 | PASS | Verified identity/default ordering fixes, AI suggestion order and strongest dedup importance; cross-stack regression fixtures; independent re-review passed. |
| WP5 | PASS | Context titles, explicit owner CV/JD provenance before pagination, createdAt DESC recent only, guarded links. Real DB/API and browser save/reopen/recent evidence. |
| WP6 | PARTIAL qualification | Builds, focused tests, real standard API/browser and independent functional/security reviews completed. AI LIVE and exhaustive negative matrix remain unqualified. |

Final Web regression: 66/66 across 11 files, exit 0. Final source lint/typecheck PASS. Final Web build after sticky correction exit 0; runtime restarted on localhost:3000. Types/Learning build PASS and existing Learning runtime on port 3006. No commit/push/merge/production deployment, new dependencies, provider/model/credential/quota/billing changes, duplicate-document feature, schema migration or history backfill.

Browser evidence: standard CV/JD/both native save→reload→recent + PDF initially 4/4 PASS. Additional placeholder-only and lost-ACK same-command replay PASS. Responsive 390/320 overflow and axe serious/critical checks PASS after stale test assertions were aligned to existing retry/link behavior. A stronger Save-position assertion exposed mobile recommendation-height issue (recorded FAIL, not erased); narrow correction re-reviewed PASS, final viewport rerun PASS (see below).

Limits: AI LIVE = NOT RUN/BLOCKED for qualification because no new valid finite provider envelope with verified Free Tier eligibility was established; no dispatch, quota/billing/model changes or historical replay attempted. Mocked tests do not prove provider quality. Full negative matrix, manual-title edit + server 409 browser race, all PDF negative variants and human usefulness are not fully qualified (HUMAN VALIDATION PENDING). Pre-existing global capability lookup dependency can make Standard unavailable when the global feature lookup fails; provider governance gates preserved, not changed in this UI refinement. Legacy documents without explicit careerSource remain accessible in general My Roadmaps and excluded from recent without backfill.

- FINAL PASS after sticky correction: rebuilt Web and restarted same runtime; exact CV+JD native-save/reopen/recent test with ranking-loaded Save geometry at1280/390/320 plus V2 responsive/axe test: 2/2 PASS, exit0,36.7s. No Save duplication. Narrow reviewer PASS; focused lint/tsc exit0. This closes WP3 runtime check for the tested fixtures. Remaining qualification limits above stay PARTIAL/NOT RUN, not PASS.
- Final review verdicts: mapping spec/quality PASS after fixes; functional entire diff spec/quality PASS; consent/privacy/naming/history no blocking findings. Human/product acceptance remains pending PO inspection.

## 8. PO amendment — CV/JD AI availability and LIVE qualification

PO explicitly authorizes Development LIVE for CV-only, JD-only and CV+JD using all currently configured approved providers/models and existing routing/fallback, without a separate provider envelope, renewed Free Tier/billing/quota confirmation, or artificial user daily/usage caps. No billing purchase, credentials/provider/model change, quota purchase, commit/push/merge or production deployment. Retain authentication, rights, purpose/profile consent, privacy, technical per-request safety bounds, actual provider limits, CPM accounting and UNKNOWN/no-replay semantics. This supersedes the earlier NOT RUN reason requiring a new finite envelope for this qualification; it does not authorize historical replay or meter reset.

Scope: diagnose and fix AI availability only; do not redo WP0–WP6. Main owns integration/LIVE journeys/ledger; GPT-6 Luna xhigh UI implementer owns disclosure fix + RED/GREEN; independent backend audit traces capabilities/CPM. Final independent review required.

Baseline: both real operation capability endpoints HTTP200 with featureEnabled/configured/terms available true. Analysis primary Groq ZDR; generation primary DeepSeek authorized-processing; backups reciprocal. UI exact disclosure recognizer does not recognize the configured DeepSeek authorized-processing disclosure, making AI consent unavailable. No inference dispatched during diagnosis. Status IN PROGRESS.
- Availability fix: exact currently configured DeepSeek disclosure recognized; unknown primary/backup terms remain fail-closed. RED disabled E2E reproduced before dispatch; helper3/3PASS, related Web42/42PASS, Web build exit0 and runtime restarted.
- LIVE CV-only PASS (37.1s): provider.used=true for analysis and generation, native save/reload plan dede5d3a-5dd6-49ec-bef6-135258fe535f. Analysis trace ebb5d4cb-c0dc-40db-9cb8-ced44a3a5c4e; generation request004ade1f-63d6-4fa4-8f72-9de436417e6b. CPM Groq analysis/DeepSeek generation SETTLED with observed tokens.
- LIVE JD-only and CV+JD PARTIAL/FAIL at generation422 CAREER_NO_CANONICAL_CONTENT after real AI analysis. Root cause traced to model-invented generic scopes (technology/skill/tool) accepted as native mapping restrictions despite absent source grounding. No generation dispatch occurred for these rejected cases, no UNKNOWN replay. Minimal V2 decoder grounding fix in progress with RED tests; mapper validation remains intact.

### AI availability closure — Development LIVE PASS

- Fixed two verified root causes only: (1) UI lacked exact configured DeepSeek authorized-processing disclosure, disabling both operation consent bindings; (2) V2 decoder accepted invented provider scopes, which correctly constrained mapping to zero canonical facts. V2 now uses only source-derived scopes; V1 behavior is preserved. No mapper bypass, provider/model/credentials/quota/billing changes.
- TDD: disclosure regression observed RED then 3/3 PASS; related Web regression 42/42 PASS and Web build exit0. Decoder regression observed RED then 25/25 PASS; combined service/generation/roadmap skills 47/47 PASS and Learning build exit0. Independent source/security review: no must-fix findings.
- Real browser LIVE through normal Web/BFF/Kong/Learning/CPM/provider/native save: CV-only PASS (37.1s), JD-only and CV+JD PASS (2 tests, 1.2m) after decoder fix. Each asserts analysis `useAi:true`, analysis `provider.used:true`, generation `provider.used:true`, saves via confirmation, verifies owner document provenance/placements and reloads the detail page. No standard fallback accepted as PASS.

| Case | Saved plan ID | Generation request ID | Result |
|---|---|---|---|
| CV | dede5d3a-5dd6-49ec-bef6-135258fe535f | 004ade1f-63d6-4fa4-8f72-9de436417e6b | PASS |
| JD | c59ad8f0-6a25-473f-96f6-63c978eb6d13 | f386a9e6-779e-4cb3-9271-a8fc267e52c5 | PASS |
| CV+JD | db527594-be98-4394-8f28-6e09aefb2d1b | dfa5f353-a9d5-4ce9-9912-13cc14d8a1a5 | PASS |

CPM read-only evidence for post-fix JD/both: Groq analysis and DeepSeek generation requests/attempts all SETTLED. JD observed input/output: 817/799 analysis, 413/144 generation; both: 935/1205 analysis, 413/123 generation. Request rows: a52257cb-2fc1-4339-a2cf-f43c3fe955dd, fcc37420-4e99-4d42-accf-66e31b87da4b, c20f7a15-dad8-41e8-8bfe-5e5c6c142864, f95fcdb7-5058-4b13-93df-796192edf6ac. No new UNKNOWN; history/receipts retained. DeepSeek monetary cost remains MISSING in existing accounting; no fabricated cost or accounting reset. This does not block under the PO's current provider authorization.

Runtime handed off with Web localhost:3000 and Learning :3006, existing remaining services/infrastructure unchanged. Configured AI option is usable after browser reload. No commit/push/merge/production deployment. Earlier §7 NOT RUN/envelope limitation is historical and superseded by §8 PO authorization and these LIVE results. Forced provider failure/failover was NOT RUN; normal configured primary routes were used, fallback logic unchanged. Human usefulness remains HUMAN VALIDATION PENDING.