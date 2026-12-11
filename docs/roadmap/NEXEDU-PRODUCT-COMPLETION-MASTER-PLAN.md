# NexEdu Product Completion — Master Implementation Plan

> **Trạng thái hiện hành — 11/12/2026: POST-IMPLEMENTATION REVIEW / FIX / VERIFY ĐƯỢC PO CHO PHÉP.** Group 01 đã có source implementation trong working tree `binhdevk4`; PO tiếp tục authorize hoàn thiện UI public và các trang chi tiết/liên quan tại §10. Các phần PLAN/checklist chưa cập nhật bên dưới giữ thiết kế và provenance, không thu hồi quyền sửa UI trong lượt này. Production chỉ khảo sát read-only; không commit/push/deploy hoặc đổi AI/business/security boundaries.
>
> **For agentic workers:** sau khi PO phê duyệt, dùng Superpowers `executing-plans` hoặc `subagent-driven-development` theo cách thực thi được giao; TDD cho thay đổi hành vi, review độc lập và verification-before-completion. Đọc lại `AGENT-POLICY.md` trước thực thi. Không coi tài liệu này là quyền commit/push, provider LIVE hoặc deployment.

**Goal:** hoàn thiện trải nghiệm sản phẩm hiện hữu theo từng nhóm yêu cầu PO; Group 01 giúp người dùng hiểu NexEdu, tìm Roadmap và nội dung Creator, nhận biết tình trạng ghi danh và di chuyển giữa các trang public một cách nhất quán.

**Architecture:** tái sử dụng public shell, tokens và components hiện có. Các thay đổi trình bày public được bật tường minh trên bốn route ban đầu và các trang chi tiết/giới thiệu đã review tại §10; giữ mặc định của shared shell và AI workspace. Sorting Roadmap xử lý tại lớp Web trên dataset public hiện có; trạng thái ghi danh lấy từ Learning qua action xác thực hiện hữu, tách khỏi dữ liệu Catalog public.

**Tech Stack:** Next.js 16.4.6 / React 19.2.3, TypeScript, Tailwind 4, Lucide, UI primitives NexEdu, Vitest và Playwright hiện có. Không thêm dependencies, theme hoặc Design System.

**Spec/authority:** yêu cầu PO “NexEdu Product Completion — Group 01: Public UI/UX Refinement” ngày 11/12/2026; [Master Product Plan](MASTER-PRODUCT-PLAN.md) giữ authority sản phẩm; [AGENT-POLICY.md](../../AGENT-POLICY.md) giữ permissions/safety. Đây là kế hoạch thực thi theo nhóm, không thay thế hướng sản phẩm hay mở phase/backend initiative khác.

## 1. Phạm vi và nguyên tắc xuyên suốt

1. PO xác nhận SSRC đã hoàn thành và submit. **SSRC: CLOSED BY PO**; không nghiên cứu tiếp, rerun, mở rộng tính năng hoặc làm thêm việc phục vụ SSRC. Thông tin submit là xác nhận của PO, không phải lần kiểm tra cổng hội nghị trong task này.
2. Group 01 ban đầu gồm `/`, `/roadmaps`, `/creator-paths`, `/creators` và Header/Footer. PO tiếp tục cho phép refinement các public detail, nội dung học public và trang giới thiệu có liên kết trực tiếp; phạm vi đã thực hiện ở §10. Không bắt buộc redesign trang đang hoạt động tốt.
3. Homepage/Header/Footer được redesign composition; Explorer và Directory chỉ refinement. Giữ logo, bảng màu xanh, phong cách light blue-glass và typography family hiện có; tránh thêm màu, motion và decoration không có tác dụng.
4. **Giữ nguyên AI Assistant UI và toàn bộ AI business logic.** Không sửa `components/ai/**`, AI routes/services/CPM/governance, AI theme, task tray, consent, inference hoặc CV/JD workflow. Được sửa câu chữ/CTA marketing về AI trên Homepage và navigation public; không được biến sửa nội dung giới thiệu thành sửa workspace AI.
5. Không sửa schema/migration, payment, authentication, authorization, enrollment/entitlement decisions, grading, publish/version hoặc dữ liệu gốc. Badge trên card chỉ mô tả trạng thái được đọc; owner detail/reader tiếp tục quyết định quyền truy cập.
6. Không sửa `deploy`, merge `main`, push, redeploy hoặc thay đổi dữ liệu Production. Local Development chỉ khởi động nếu thực sự cần cho implementation/verification sau phê duyệt, sau khi xác minh isolation theo policy; không dựng stack/checkout/DB thứ hai.
7. Không mock popularity, số người học, đánh giá hay social proof. Không suy popularity từ thứ tự dữ liệu, `SUPPORTED`, số chủ đề, Course enrollment hoặc hồ sơ demo.
8. Chuẩn thông báo lỗi tiếng Việt an toàn, keyboard/focus, responsive và loading/error/empty states là điều kiện nghiệm thu, không phải phần có thể bỏ để giảm diff.

## 2. Sổ nhóm công việc

| Nhóm | Phạm vi | Trạng thái | Điều kiện bắt đầu |
|---|---|---|---|
| Group 01 | Public UI/UX Refinement + linked public details | Đã review/fix/verify các assertions kỹ thuật tại §10; chưa đóng toàn bộ acceptance | PO đã authorize refinement. Chờ visual/product review; private/commerce-flow evidence còn thiếu được ghi rõ ở §10.3 |

Các nhóm tiếp theo được bổ sung vào cùng tài liệu khi PO cung cấp yêu cầu. Chưa có backlog AI hoặc nhóm tính năng mới được mở từ kế hoạch này.

## 3. Group 01 — Baseline khảo sát thực tế

### 3.1 Nguồn, môi trường và giới hạn bằng chứng

- Source audit: `binhdevk4`, HEAD `86a07401` tại thời điểm bắt đầu; working tree ban đầu sạch. `deploy` local ở `0bfc0c99`; hai nhánh chỉ khác bản ghi bàn giao. Không dùng sự tương đồng này để khẳng định image/runtime Production đang ở cùng SHA: **deployed SHA chưa được xác minh trong khảo sát này**.
- Browser Playwright MCP: Production `https://nexedu.click`, ngày 11/12/2026, khoảng 14:36–14:42 ICT; phiên Guest, desktop **1440×1000**, mobile **390×844**. Xem toàn trang desktop, viewport mobile và kiểm tra DOM/controls/layout. Không đăng nhập, ghi danh, checkout, submit form nghiệp vụ, gọi AI hoặc truy cập DB/SSH.
- Các navigation, query filters, menu và asset requests là khảo sát đọc. Browser có phát sinh POST tự động đến route `/creators` khi render action đọc; không phân loại method POST tự nó là ghi nghiệp vụ. Không chủ động gọi action mutation.
- Chưa chạy Local Development, unit tests, build, authenticated enrollment journeys, accessibility audit đầy đủ hoặc load tests trong giai đoạn lập plan. Screenshot chứng minh trạng thái được quan sát, không phải nghiệm thu chức năng hay chất lượng sau sửa.
- Số lượng catalog và hồ sơ dưới đây là snapshot. Directory chứa hồ sơ có mô tả demo; không dùng các số này làm bằng chứng người học/Creator thật hoặc hiệu quả thị trường.

### 3.2 Các phát hiện có thể hành động

| ID | Quan sát Production | Đối chiếu source / hệ quả | Hướng xử lý trong Group 01 |
|---|---|---|---|
| OBS-01 | Homepage có tám sections lớn; Hero khoảng 601px desktop, 1125px mobile; trang mobile cao khoảng 13.180px | `(public)/page.tsx:126` dùng `space-y-16 md:space-y-24`; nhiều panel, badge và thông điệp lặp | Rút gọn narrative, đưa catalog lên sớm, giảm độ cao illustration/khối lợi ích ở mobile |
| OBS-02 | Heading “Ba trợ lý AI đồng hành…” còn xuất hiện | `(public)/page.tsx:490`, lệch hướng một NexEdu AI hợp nhất | Sửa marketing thành một AI với các năng lực; giữ nguyên routes và workspace AI |
| OBS-03 | Bốn main đều rộng 1280px ở desktop, padding 32px; Footer nội dung lệch trục vào trong | `AppShell.tsx:68–75` / Navbar dùng `max-w-7xl`; Footer `max-w-6xl` | Giữ khung 1280px và căn lại Footer trong variant public mới; không cần mở rộng toàn site |
| OBS-04 | Explorer có search, kind/domain filters, gợi ý, pagination Role/Skill; chưa có sorting; còn CTA “Tạo lộ trình từ CV / JD” | `(public)/roadmaps/page.tsx:41`; `roadmap-explore.tsx` chưa nhận `sort` | Thêm sort theo số chủ đề, giữ Explorer hiện hữu; bỏ đúng CTA ở trang này |
| OBS-05 | Explorer snapshot có 66 Roadmap, 21 Role / 45 Skill; label card đang dùng số placements | `roadmap-catalog-card.tsx:136` hiển thị `roadmap.placements.length` | Dùng đúng số đang hiển thị, không đổi ý nghĩa dữ liệu hoặc lấy số Item toàn hệ thống |
| OBS-06 | Creator Content `/creator-paths` có 48 Paths; DevOps hiển thị dù 0; Hero mobile làm kết quả bắt đầu ở khoảng y=1290 | `DiscoveryLayout.tsx:345–404` render toàn bộ topic constants; `creator-path-discovery.ts` có keyword taxonomy và counts | Ẩn topic không có nội dung khả dụng, Hero gọn hơn; không xóa category/data gốc |
| OBS-07 | Card Creator Path chỉ có giá/thông tin/chi tiết, chưa có trạng thái ghi danh của người hiện tại | DTO public không chứa enrollment; card reuse cho Homepage/catalog/profile | Thêm projection trạng thái riêng ở catalog xác thực, props optional để consumer khác không đổi |
| OBS-08 | Directory `/creators`: 24 hồ sơ, 12/page; bốn card trên hàng trong vùng sau sidebar nên chữ/tags rất nhỏ | `(public)/creators/page.tsx:109,130,138,140`: `xl:grid-cols-4`, nhiều chữ 9–10px | Giữ grid/list, filters, sort; desktop ưu tiên ba cột và metadata dễ đọc hơn |
| OBS-09 | 12 avatar trên Directory lỗi; console báo `ERR_CONNECTION_REFUSED` cho `http://localhost:3000/demo/clean-content/...svg` | Directory truyền raw `instructor.avatar`; Creator Path card đã dùng `resolveCreatorPathAssetUrl`; `UserAvatar` đã có fallback | Tái sử dụng resolver tại consumer Directory; kiểm tra fallback thật, không rewrite profile/Production data |
| OBS-10 | Creator Content dùng search/filter/sort khác Directory; content filters/sort/view/page là local state, Directory URL-backed | `DiscoveryLayout.tsx:267–280`; `instructor-filters.tsx:34–103` | Thống nhất presentation và keyboard behavior, giữ state contracts; không ép viết một filter engine mới |
| OBS-11 | Bốn trang không overflow ngang tại 390px; nhưng Directory filter mặc định mở và kết quả bị đẩy sâu | Screenshot mobile và `scrollWidth === innerWidth`; không đồng nghĩa toàn bộ a11y đã đạt | Giữ ưu điểm hiện tại; compact hero và mobile disclosure filter, kiểm tra đủ breakpoint sau sửa |

Các query đọc đã kiểm tra thêm: `/creators?hasPaths=true&view=list&sortBy=courses` trả 19 hồ sơ phù hợp, list view và sort `courses`; `/roadmaps?kind=SKILL_BASED&domain=backend&q=SQL` trả sáu Roadmap và chín chủ đề khớp trong snapshot. Không thay đổi dữ liệu để tạo các trạng thái này.

### 3.3 Ảnh khảo sát

Ảnh là baseline hiện tại, không phải mockup đã được PO duyệt. Nguồn trực tiếp: browser Production cùng kích thước nêu trên.

| Trang | Desktop — toàn trang | Mobile — viewport đầu |
|---|---|---|
| Homepage | [home-desktop.png](../evidence/product-completion/group-01/home-desktop.png) | [home-mobile.png](../evidence/product-completion/group-01/home-mobile.png) |
| Explorer | [roadmaps-desktop.png](../evidence/product-completion/group-01/roadmaps-desktop.png) | [roadmaps-mobile.png](../evidence/product-completion/group-01/roadmaps-mobile.png) |
| Creator Content | [creator-content-desktop.png](../evidence/product-completion/group-01/creator-content-desktop.png) | [creator-content-mobile.png](../evidence/product-completion/group-01/creator-content-mobile.png) |
| Creator Directory | [creators-desktop.png](../evidence/product-completion/group-01/creators-desktop.png) | [creators-mobile.png](../evidence/product-completion/group-01/creators-mobile.png) |

[Menu public mobile đang mở](../evidence/product-completion/group-01/navigation-mobile.png). Tất cả ảnh trong cùng thư mục, không chứa session/token hoặc ảnh tài khoản riêng.

## 4. Group 01 — Source map và quyết định dữ liệu

### 4.1 Các đường đi hiện hữu cần dùng lại

| Boundary | Source chính | Contract/trách nhiệm |
|---|---|---|
| Public shell | `apps/web-client/src/components/shared/public-page.tsx`, `components/layout/AppShell.tsx` | `PublicPageShell → AppShell(public) → SharedNavbar/Footer`; `constrainedViewport` có consumer AI |
| Brand/primitives | `src/app/globals.css:36–87`, `components/ui/{button,input,select,soft-select,page-header,card,pagination,empty-state}.tsx` | Primary `221 83% 53%`; light blue-glass, font/radius/motion tokens hiện có; primitives có API riêng của NexEdu |
| Homepage | `src/app/(public)/page.tsx`; `components/home/{hero-living-roadmap,roadmap-discovery-tabs,home-learning-cta}.tsx` | Suspense/state riêng cho catalog và Creator; CTA theo trạng thái đăng nhập hiện hữu |
| Explorer | `src/app/(public)/roadmaps/page.tsx`; `components/roadmap/discovery/{roadmap-explore,roadmap-discovery,roadmap-catalog-card}.tsx` | RSC/pure Web sorting, query/kind/domain, hai pagination độc lập; không phải catalog browser fetch mới |
| Roadmap owner | `src/app/actions/roadmap.ts`; `src/lib/server/api-client.ts`; `kong.yml`; `services/catalog-service/src/modules/roadmap-catalog/{api/roadmap.controller,application/roadmap.service}.ts`; `packages/types/src/roadmap.ts` | Web action → Kong `/course/api/public/roadmaps` → Catalog; dataset/placements public, không có popularity |
| Creator public catalog | `src/app/(public)/creator-paths/page.tsx`; `src/app/actions/creator-learning-path.ts:163–190`; `components/discovery/DiscoveryLayout.tsx`; `lib/creator/creator-path-discovery.ts` | `/course/api/creator-learning-paths` trả public DTO; hiện route lấy `limit=100`, q/creatorId; keyword facets và state local |
| Card public | `components/creator-path/creator-learning-path-cards.tsx`; `packages/types/src/creator-learning-path.ts:314–380` | Full DTO có stages/entry contentId/version/availability/href/access; Card DTO bỏ stages, thêm counts; không chứa learner state |
| Learner read | `src/app/actions/student.ts:70`; `src/app/actions/learning.ts:100–124,567`; `services/learning-service/src/modules/enrollment/enrollment.controller.ts:253–417` | `GET /learning/api/my-enrollments`; `MyCourseSummary.id` là Content/Course ID; active/revoked/unavailable và pinned version |
| Path ownership khác content enrollment | `src/app/actions/learning.ts:339–380`; `services/learning-service/src/modules/learning/learning.controller.ts:2715` | Manifest theo Path có full-Path proof; GET list còn sync purchased updates, không phải shortcut thuần đọc cho card |
| Directory | `src/app/(public)/creators/page.tsx`; `components/creator-directory/instructor-filters.tsx`; `src/app/actions/instructor.ts` | `q,sortBy,expertise,verified,hasPaths,view,page,returnTo`; 12/page; Auth/Catalog contracts hiện hữu không đổi |
| Avatar | `components/creator-directory/instructor-avatar.tsx`; `components/ui/user-avatar.tsx`; `lib/creator/creator-path-asset-url.ts` | Resolver chỉ chuyển known localhost demo prefix sang same-origin; không tự chuyển mọi remote URL |

Các đường `src/...` trong bảng là tương đối với `apps/web-client/`. Không tạo URL `/creator-content`: không có page tương ứng; `/courses` là legacy redirect về `/creator-paths`.

### 4.2 Roadmap sorting — quyết định đề xuất

**Chấp nhận trong Group 01:** `sort=recommended|topics_desc|topics_asc`; label **Gợi ý phù hợp**, **Nhiều chủ đề nhất**, **Ít chủ đề nhất**. Thiếu/invalid query dùng `recommended`. Đây là query UI mới, không đổi DTO/schema/backend sorting.

- `recommended` giữ thứ tự hiện tại: relevance khi có q → `SUPPORTED` trước `PREVIEW` → tên tiếng Việt → ID.
- Hai sort topic dùng chính `placements.length` mà card đang hiển thị. Đếm placement của Item, gồm placements trong các nhánh; không trình bày là số kỹ năng độc nhất hay khối lượng bắt buộc hoàn thành.
- Filter trước → sort toàn bộ kết quả → tách Role/Skill → paginate từng nhóm. Topic count là khóa chính khi chọn sort topic; title theo locale Việt rồi ID phá hòa. Không mutate dataset input; không đổi danh sách Item search result.
- Mọi href/search form giữ `sort`; đổi sort/q/kind/domain reset `rolePage,skillPage` về 1 và clear `roleAll,skillAll`. Pagination còn giữ q/kind/domain/sort. Giữ legacy `page/all` parsing; sort chỉ là refinement additive.
- Khối “Gợi ý bắt đầu” giữ logic biên tập khi `recommended` và không có filter. Với sort topic explicit, không render thêm khối gợi ý trùng lặp; danh sách Role/Skill phải phản ánh sort đã chọn.
- Chỉ xóa CTA CV/JD ở header Explorer, cùng imports không còn dùng. Giữ route `/my-roadmaps/intelligence`, entrypoints khác và toàn bộ workflow.

**Popularity: OMIT.** `Roadmap`/public summary không có enrollment, learner count hoặc engagement aggregate. `Course.enrollmentCount` ở Catalog là số của Course; không cộng/gán sang Roadmap. Learning có dữ liệu theo learner, không phải public popularity contract. Tạo projection liên owner hoặc schema/metric mới vượt phạm vi; thiếu lựa chọn popularity không chặn hoàn thành Group 01 theo yêu cầu PO.

### 4.3 Trạng thái ghi danh trên card — dữ liệu thật, không đổi quyền

**Chọn reuse:** gọi một action hiện hữu `getMyCoursesAction(expectedUserId)` trong `actions/learning.ts` — cùng endpoint với `getMyEnrollmentsAction` — khi session đã restore và có learner ID. Không thêm endpoint/schema và không gọi API theo từng card.

1. `DiscoveryLayout` lấy dữ liệu một lần cho learner hiện tại, tạo map Content ID → enrollment summary. Dùng `expectedUserId`; giữ result gắn với learner ID/generation, bỏ late response của account cũ, xóa state khi logout/đổi account. Không localStorage/global public cache; không đưa kết quả vào public Catalog response hoặc RSC cache dùng chung.
2. Thêm projection thuần trong `lib/creator/creator-path-discovery.ts`, kiểm thử tại file test hiện có. Với full public Path DTO, lấy unique `CONTENT.contentId` từ stages và kết hợp `accessStatus`, availability/version metadata. Props trạng thái vào `CreatorLearningPathCards` là optional, map theo `path.id`; consumer Homepage/profile vốn không truyền vẫn giữ hành vi public.
   Với nhãn X/Y: **Y** là số Content ID duy nhất, không rỗng, của mọi entry `kind=CONTENT` trong Path published đang hiển thị; **X** là số ID trong tập đó có enrollment `ACTIVE` được xác minh từ owner. Không tính `COURSE/SYSTEM_ITEM/EXTERNAL_FREE`, không cộng records trùng/version trùng, không dùng tổng enrollment của thư viện. Y không đổi theo page hoặc filter danh sách. Y=0 hoặc dữ liệu cần thiết chưa xác định dùng neutral state, không hiện 0/0 hay “đã ghi danh nội dung”. Entry unavailable/pinned version vẫn phải giữ giới hạn mô tả và detail authority ở các mục dưới.
3. `accessStatus === ACTIVE` là bằng chứng enrollment hiện tại của Content; `REVOKED`, `UNAVAILABLE`, missing/không xác định không được tính là active. Không suy enrollment từ giá 0, `enrollmentType=PAID`, một Content trial hoặc `SUPPORTED`.
4. **Không suy full-Path ownership từ việc tất cả Content có enrollment.** Đã sở hữu riêng từng Content, trial và full-Path registration có nguồn quyền khác nhau. Label card nêu đúng phạm vi nội dung, không tuyên bố “đã mua/đã ghi danh toàn bộ lộ trình”, quyền nhận mọi bản cập nhật, completion hoặc certificate.
5. Giữ CTA về `/creator-paths/:slug` để detail kiểm tra quyền/version và chỉ cho reader truy cập qua owner flow. Badge không mở khóa, auto-register, checkout hoặc phát sinh effect. Content enrollment pin khác revision public không bị rewrite; copy không hứa quyền vào phiên bản mới.
6. Không dùng `getMyLearnerCreatorPathManifestsAction` chỉ để tô card: handler GET hiện gọi `syncPurchasedCreatorPathUpdates`; trial-only không có full-Path manifest. Không mở rộng/đổi semantics của endpoint này trong Group 01.

| Trạng thái biết được | Hiển thị đề xuất | Điều không được suy ra |
|---|---|---|
| Guest hoặc đang restore session | Giá public, “Xem chi tiết”; neutral icon nếu cần | Không biết người hiện tại đã ghi danh hay chưa; không hiện “Chưa ghi danh” như kết luận cá nhân |
| Learner, có active enrollment cho một số Content | Check/open icon + “Đã ghi danh X/Y nội dung” | Không gọi là full-Path registration; không gọi là trial nếu DTO không chứng minh nguồn |
| Learner, mọi Content đều có active enrollment và dữ liệu khả dụng | Check + “Đã ghi danh nội dung”; có thể giữ X/Y để rõ phạm vi | Không gọi “Đã mua lộ trình”, không bypass sequential locks hoặc pinned versions |
| Learner, không có active enrollment, giá Path bằng 0 | Open/registration icon + “Miễn phí · chưa ghi danh” | Miễn phí không đồng nghĩa đã ghi danh, không dùng biểu tượng khóa tuyệt đối |
| Learner, không có active enrollment, giá Path dương | Lock + “Chưa ghi danh”; “Có nội dung học thử” nếu public trial field hợp lệ | Không khóa link xem chi tiết, không khẳng định toàn bộ nội dung kể cả trial đều bị khóa |
| Giá/quyền không xác định hoặc action đọc lỗi/401/409 | Neutral “Xem chi tiết để kiểm tra quyền học”; giữ giá public nếu hợp lệ | Không đổi failure thành not-enrolled hoặc success giả; không lộ lỗi nội bộ |
| Active enrollment ở pinned version khác / có entry unavailable | Ghi nhận nội dung đã ghi danh nếu xác minh được, không claim toàn bộ phiên bản hiện hành khả dụng | Detail/reader là authority; không thay entitlement hoặc version pin |

Roadmap hệ thống vẫn mở theo baseline, không thêm enrollment lock. Catalog hiện không render Course grid riêng; không khôi phục màn `/courses` đã redirect. Nếu có Course card consumer trong scope, dùng đúng Content enrollment của card đó; không phát triển catalog Course mới.

### 4.4 Topic/category khả dụng

- Giữ `CREATOR_PATH_TOPICS` và keyword mapping; chỉ thay projection/render. Luôn có “Tất cả”; các topic khác chỉ xuất hiện khi có ít nhất một Path V2 published với Content tương ứng khả dụng (`availability=AVAILABLE`, href hợp lệ, contentId tồn tại).
- Không để title của entry unavailable tạo topic match. Search projection cho topic chỉ gồm path metadata và stage/entry khả dụng tương ứng; mỗi Path chỉ được đếm một lần mỗi topic. Path có một entry lỗi vẫn giữ các entry khả dụng khác.
- Topic counts lấy từ tập published đã tải trong q/creator scope trước price/duration/local creator filters và pagination, tránh chip đang chọn tự mất chỉ vì lọc giá không có kết quả. Filter làm rỗng kết quả có EmptyState và reset; không xóa taxonomy/nguồn dữ liệu.
- Giới hạn hiện hữu: route lấy tối đa 100 full DTO, snapshot hiện 48. Facet counts chỉ được diễn giải trong tập kết quả đã tải; không gọi là aggregate toàn hệ thống khi chạm cap hoặc chưa chứng minh đầy đủ. Không tự đổi sang cards API rồi mất stages/availability phục vụ facet và trạng thái Content. Nếu dữ liệu vượt cap trong implementation, ghi limitation và xin quyết định riêng cho server facets/pagination; không mở schema hoặc viết fetch-all vô hạn.

## 5. Group 01 — Hướng thiết kế đề xuất cho PO review

### 5.1 Phương án và lựa chọn

| Phương án | Lợi ích | Đánh đổi | Đề xuất |
|---|---|---|---|
| Chỉnh CSS rời từng trang, giữ toàn bộ sections/narrative | Diff nhỏ trước mắt | Không xử lý copy cũ, hierarchy lặp và controls thiếu nhất quán | Không chọn |
| Thiết kế lại composition public, giữ tokens/primitives và data flows | Giải quyết đúng UX, tận dụng code hiện có, kiểm soát ảnh hưởng AI | Cần scope variant và một vòng PO visual review | **Chọn cho kế hoạch** |
| Shell full-width toàn site và DS/animation mới | Tự do hình thức | Tác động AI/workspaces, nhiều regression và vượt nhu cầu | Không chọn |

Đây là lựa chọn thiết kế do agent đề xuất dựa trên brief; **chưa phải visual approval của PO**. Không có mockup/product code được xây trong task plan.

### 5.2 Nhận diện và layout chung

- Design read: nền tảng học công nghệ cho người tự học, ngôn ngữ trực quan hiện đại, gọn, đáng tin; giữ light blue-glass của NexEdu. Homepage thiên về giúp hiểu và chọn điểm bắt đầu; các trang catalog thiên về tìm và so sánh.
- Khung discovery hiện được triển khai và review ở `max-w-[1400px]`, padding 16px mobile / 24px từ sm / 40px từ lg; Navbar, main và Footer cùng trục. Đây là điều chỉnh của implementation so với đề xuất 1280px ban đầu, đã kiểm tra 320–1440px tại §10. Default shell vẫn giữ 1280px; nội dung đọc có thể dùng measure hẹp hơn trong container chung. Homepage có section full-bleed.
- Spacing đề xuất: 32–40px giữa sections mobile, 56–64px desktop; nội bộ section 16–24px; grid gap 16–24px. Dùng Tailwind scale hiện có, không thêm token chỉ để thay vài class.
- H1 Homepage 32px mobile / khoảng 48–56px desktop; catalog 30–36px mobile / 40–48px desktop. Body 14–16px, metadata chủ yếu 12–14px; tránh dùng 9–10px cho thông tin cần ra quyết định. Không đổi font family/primary color.
- Một CTA chính/section; hierarchy dựa trên typography/spacing, giảm badge viền, panel lồng panel, màu category ngẫu nhiên và animated décor. Giữ motion nhẹ và `prefers-reduced-motion`; không autoplay progress hoặc tạo số liệu learner giả cho Hero.

### 5.3 Homepage, Header và Footer

Thứ tự nội dung đề xuất:

```text
Header: logo | Lộ trình | Nội dung Creator | Creator | NexEdu AI | Đăng nhập/Đăng ký
Hero: lời hứa học theo mục tiêu + CTA Khám phá lộ trình + CTA Nội dung Creator
      preview Roadmap gọn, minh họa rõ ràng, không giả là tiến độ cá nhân
Lộ trình chuẩn: giữ khám phá Role/Skill và 6 Roadmap tiêu biểu từ catalog thật
Học cùng Creator: 3 Path hiện có + link xem tất cả/Creator/đóng góp
Học trên NexEdu: 3 bước ngắn + một NexEdu AI với các năng lực hiện hữu
Minh bạch và CTA cuối: kiến thức mở, điều kiện học Creator, tiến độ đúng ý nghĩa
Footer: Khám phá | Creator | Hỗ trợ/Giới thiệu | Pháp lý
```

- Hero ưu tiên title/value/CTA hơn illustration. Desktop hai vùng khoảng 55/45; mobile text → CTA → preview compact, không giữ nguyên widget cao 1125px. Mục tiêu review ở 390×844: CTA chính nhìn thấy trước scroll; Hero không dài hơn khoảng một viewport, section kế tiếp bắt đầu sớm hơn baseline.
- Copy Hero đề xuất để PO review: **“Biết học gì. Có lộ trình để bắt đầu.”**; mô tả **“Khám phá tri thức công nghệ mở, xây lộ trình cá nhân và học chuyên sâu cùng Creator.”** Giữ CTA **“Khám phá lộ trình”** và **“Nội dung Creator”**; không dùng cam kết nghề nghiệp/chứng nhận năng lực thay cho giá trị thật.
- Có thể tái cấu trúc `HeroLivingRoadmap`, bỏ décor/giả trạng thái; không bỏ đường dẫn khám phá nội dung thật. Không làm prototype dữ liệu giả hoặc tạo screenshot AI thay cho sản phẩm.
- Chuyển khối triết lý và bốn bước dài thành hướng dẫn ba bước và proof ngắn. Không diễn giải `Required/Recommended/Optional` thành chứng nhận năng lực hoặc prerequisite enforcement không tồn tại.
- AI marketing: tiêu đề một **NexEdu AI**, mô tả hỏi đáp/ôn tập/phân tích/lập My Roadmap là năng lực; CV/JD là workflow hiện hữu, không một AI thứ ba. Giữ entrypoints còn phù hợp, không sửa component nhận diện/AI workspace hoặc provider policy.
- Header trên bốn route đề xuất link trực tiếp tới content và Creator, tránh cần mở dropdown chỉ để tìm trang. Logo về `/`; giữ đường đi `/contribute`, CV/JD và các return-intent/auth/role actions hiện có ở vị trí phụ thích hợp. Không xóa business route vì bỏ một CTA.
- Với navigation mới dài hơn, dùng menu mobile hiện có dưới `lg` (1024px), thay vì ép năm links cùng auth controls vào một hàng ở 768px. Mọi variant dùng chung dữ liệu links và logic focus/Escape; default shell giữ breakpoint/appearance cũ để không đổi AI.
- Footer gọn còn bốn nhóm, bỏ link privacy/terms trùng lặp; giữ about/support/legal và đường đóng góp Creator. Careers có thể chuyển sang nhóm Giới thiệu dạng link phụ nếu nội dung hiện hữu còn phù hợp; không thêm liên hệ/social URL hoặc cam kết mới chưa có nguồn.
- Loading/error của Featured Roadmaps và Creator độc lập: hỏng một nguồn không làm mất cả Homepage. Giữ Suspense, retry, EmptyState và CTA public.

### 5.4 Explorer, Creator Content và Directory

| Trang | Desktop | Mobile | Giữ nguyên |
|---|---|---|---|
| Explorer | Header gọn, search + sort cùng nhịp controls, kind/domain bên dưới; giữ cards và hai nhóm | Search full width, sort có label, domain options gọn theo disclosure phù hợp; không ép tất cả controls thành một hàng | Quick view, matching Item results, URL filters, hai pagination, accessibility |
| Creator Content | Hero hai vùng gọn; topic strip chỉ topic có nội dung; sidebar khoảng 220–224px, 3 card/cột tối đa trong vùng kết quả | Giảm illustration và ba proof cards; search rõ; topic wrap/scroll có affordance; bộ lọc đóng mặc định, không che sort/kết quả | Giá cố định cả Path, trial, grid/list, price/duration/Creator filter, CTA detail, pagination |
| Directory | Giữ search/hero/sidebar/grid-list; tối đa 3 card/cột sau sidebar; title/bio/metadata dễ đọc, avatar ổn định | Hero ngắn; filter disclosure đóng mặc định; labels/counts có contrast; card một cột | Expertise/verified/hasPaths, sorting hiện hữu, profile links, page/returnTo, error/empty states |

Thống nhất Input/Button/Select hoặc SoftSelect hiện hữu, control height 40–44px; touch action chính 44px, labels có thể đọc, focus ring cùng kiểu. Directory/content có thể giữ URL-backed và local state khác nhau: “cùng Design System” không yêu cầu viết lại state management. Giữ các sort Directory `newest/courses/rating`; không invent rating mới hay thay metric trong Group 01. “Nhiều khóa học” cần copy đúng dữ liệu đang sort, không đổi thành “phổ biến”.

## 6. Group 01 — Implementation phases sau phê duyệt

### Phase 0 — Chốt phạm vi và bảo vệ baseline

**Phụ thuộc:** PO duyệt plan; không chạy trước gate này.

- [ ] Xác nhận branch `binhdevk4`, dirty work, source revision và current public contracts; không checkout `deploy` hoặc tạo stack khác.
- [ ] Đọc hướng dẫn Next.js installed trước khi sửa code; lập danh sách consumers của `PublicPageShell`, `AppShell`, Navbar/Footer và cards.
- [x] `publicPresentation?: 'default' | 'discovery'` xuyên `PublicPageShell → AppShell → SharedNavbar/SharedFooter`; **default giữ behavior/layout cũ**. Bốn page ban đầu và các trang public đã review tại §10 opt-in; AI `constrainedViewport` không nhận variant.
- [ ] Lưu baseline visual/checks Development cho default AI shell và navigation trước thay đổi; không dispatch AI/provider để chụp UI.

**Acceptance:** danh sách file/consumer rõ ràng; không cần schema/new dependency; AI/public-default boundary có regression assertion. Không làm bản sao navigation data hoặc một AppShell thứ hai.

### Phase 1 — Homepage, Header/Footer thiết lập phong cách chung

**Modify:** `(public)/page.tsx`, `components/home/hero-living-roadmap.tsx` khi cần, `components/shared/{public-page,shared-navbar,shared-footer}.tsx`, `components/layout/AppShell.tsx`. Không đổi global tokens hoặc mặc định typography của workspace.

**Reuse/test:** `home-learning-cta.test.tsx`, `roadmap-discovery-tabs.test.tsx`, `shared-navbar.test.ts`; thêm assertion thật cho default/discovery scope tại test liên quan, không snapshot hàng loạt class.

- [ ] Thực hiện variant additive; giữ role controls, logout/auth behavior và return intent; dùng lại một nguồn navigation entries.
- [ ] Restructure Homepage theo §5.3, giữ dữ liệu thật và các boundary Suspense/error riêng. Creator highlight dùng 3 cards, không tạo popularity/social-proof.
- [ ] Căn Footer, giảm link/CTA trùng; sửa copy AI marketing trên Homepage. Không chỉnh `/ai`, `/my-roadmaps/intelligence` hoặc components AI.
- [ ] Browser Development desktop/mobile, keyboard menu/Escape/focus restore, long Vietnamese text, authenticated/guest CTA; PO review visual của Homepage trước nhân rộng style nếu cần điều chỉnh.

**Acceptance:** CTA chính visible tại 390×844; layout không overflow; Header/Footer cùng trục; bỏ “ba trợ lý AI”; default AI shell/nav và workflow links giữ baseline. Local browser validation là technical evidence; PO visual approval được ghi riêng.

### Phase 2 — Roadmap Explorer sorting và loại bỏ entrypoint dư

**Modify:** `(public)/roadmaps/page.tsx`, `components/roadmap/discovery/roadmap-explore.tsx`, `roadmap-discovery.ts`. Test: `roadmap-explore.test.tsx`, `roadmap-discovery.test.ts`.

- [ ] RED: fixtures có count 0/2/5, count bằng nhau, q/kind/domain, hai trang Role/Skill; chứng minh default thứ tự không đổi, topic sorts khác default và không mutate input.
- [ ] GREEN: parse `sort`, giữ default và invalid fallback; filter → sort → split → paginate theo §4.2. Shared helper có default argument để callers cũ không đổi behavior.
- [ ] Thêm sort control có label và URL round-trip; preserve qua form/links, reset cả hai pagination khi criteria thay đổi; kiểm `roleAll/skillAll` và legacy page/all.
- [ ] Bỏ đúng header CTA CV/JD, làm gọn filter bar; không xóa route/action/feature. Popularity không xuất hiện.
- [ ] Unit regression và browser Development cho q/kind/domain/sort, Back/Forward/reload, quick view, no-results và pagination.

**Acceptance:** thứ tự topic monotonic trên toàn tập trước pagination, tie deterministic; số trên card và khóa sort giống nhau; không xuất hiện popularity giả; CV/JD vẫn tồn tại ở đường đi hiện hữu khác.

### Phase 3 — Creator Content và trạng thái ghi danh

**Modify:** `(public)/creator-paths/page.tsx` chỉ để opt-in presentation, `components/discovery/{DiscoveryLayout,SearchBar}.tsx`, `components/creator-path/creator-learning-path-cards.tsx`, `lib/creator/creator-path-discovery.ts`. Reuse actions xác thực hiện có, không sửa Learning/Payment controller.

**Test:** mở rộng `creator-path-discovery.test.ts`, `DiscoveryLayout.test.tsx`; chỉ thêm focused card test nếu test hiện có không thể bảo vệ props/map behavior. Không thêm dependency DOM/test framework.

- [ ] RED: zero topic, unavailable-only keyword, duplicate CONTENT, partial availability, filtered-empty và selected-topic stability; giữ fixture V2 có giá fixed thực tế, không đổi kỳ vọng sang tổng giá Content.
- [ ] GREEN: available topic projections và hide zero-count; giữ keyword taxonomy và full dataset current query scope, không count theo page sáu cards.
- [ ] RED/GREEN cho mapping enrollment: active/partial/revoked/unavailable/unknown, giá 0/dương/null, ID trùng, pinned version, zero Content; không chia 0 hoặc suy full-Path ownership.
- [ ] Thêm một private learner read theo §4.3; account switch/logout/late response không để lộ state cũ. Không fetch per card hoặc gọi manifest sync để lấy badge.
- [ ] Pass optional private status props cho catalog cards; Guest/Homepage/profile không bị bắt gọi Learning. Giữ detail CTA và access-control tại owner flow.
- [ ] Áp dụng Hero/cards/filter controls theo Phase 1; mobile thu gọn khối thông tin trước kết quả. Không đổi state architecture hoặc thêm URL persistence ngoài scope chỉ để giống Directory.
- [ ] Development browser: trạng thái thực tế của hai learner khác nhau, free-unenrolled, paid-unenrolled, trial/partial, revoked/unavailable, reload/logout; tạo/reuse fixture đúng owner và cleanup trong giới hạn policy sau target guard. Không giao dịch thanh toán thật hoặc đăng ký trên Production.

**Acceptance:** DevOps 0 bị ẩn, category nguồn không bị xóa; status có nguồn thật và đúng phạm vi Content; lỗi read không thành not-enrolled; không thay payment, full-Path updates, enrollment pins hoặc sequence locks.

### Phase 4 — Creator Directory đồng bộ controls/card

**Modify:** `(public)/creators/page.tsx`, `components/creator-directory/instructor-filters.tsx`; chỉ sửa `instructor-avatar.tsx` nếu đây là phạm vi reuse đúng. Dùng resolver hiện hữu tại Directory consumer; không sửa shared `UserAvatar` hoặc profile routes chỉ vì tiện tay.

**Test/reuse:** `lib/creator/creator-path-asset-url.test.ts`; `shared-navbar.test.ts`; existing Creator discovery E2E sau khi đối chiếu selectors hiện hành.

- [ ] Áp dụng discovery presentation, grid ba cột sau sidebar, text/badges đọc được, số liệu Course/Path giữ đúng field. Không đổi logic verified hoặc thêm rating giả.
- [ ] Đồng bộ control height/label/sort/filter disclosure với Creator Content; giữ query serialization/page reset/returnTo và list view.
- [ ] Reuse `resolveCreatorPathAssetUrl(instructor.avatar)` cho đúng known demo prefix; kiểm ảnh same-origin và fallback sau hydration. Giữ nguyên remote hosts/paths khác theo contract helper, không migrate avatar records.
- [ ] Browser Development ở desktop/mobile, tìm kiếm/clear/sort/pagination/Back/reload; profile link và error/empty states; kiểm broken image thực tế và reserved avatar dimensions.

**Acceptance:** không còn request known demo avatar tới localhost từ Directory đã sửa; card không broken/clipped; grid/list và filter state vẫn hoạt động; không thay dữ liệu hay contract Auth/Catalog.

### Phase 5 — Regression tổng hợp và bàn giao Group 01

- [ ] Chạy checks đúng boundary ở §7, sửa defect trong scope và retest; reviewer đối chiếu toàn bộ acceptance, source diff và browser evidence.
- [ ] So sánh AI/default shell với baseline Phase 0: full-viewport size, header/nav, scroll/task tray và auth-loading layout; không inference/AI LIVE để hoàn thành gate UI.
- [ ] Ghi source/runtime revision, viewport, actual result và giới hạn evidence vào checkpoint §9. Không gắn PASS cho tests skipped hoặc chỉ inspection.
- [ ] PO nghiệm thu visual/product. Chỉ sau task riêng mới commit/push/release theo quyền tương ứng; **không tự sync `deploy` hoặc Production** khi Group 01 xong.

## 7. Kiểm thử và acceptance matrix

### 7.1 Commands dự kiến — chưa chạy trong task lập plan

Từ repository root, sau implementation và xác minh môi trường Development:

```powershell
pnpm --filter web-client exec vitest run src/components/home/home-learning-cta.test.tsx src/components/home/roadmap-discovery-tabs.test.tsx src/components/shared/shared-navbar.test.ts src/components/roadmap/discovery/roadmap-discovery.test.ts src/components/roadmap/discovery/roadmap-explore.test.tsx src/lib/creator/creator-path-discovery.test.ts src/lib/creator/creator-path-asset-url.test.ts src/components/discovery/DiscoveryLayout.test.tsx src/components/creator-path/creator-learning-path-public-detail.test.ts
pnpm --filter web-client exec tsc --noEmit
pnpm --filter web-client lint
pnpm --filter web-client build
git diff --check
```

Nếu thêm focused test hợp lệ trong phases, thêm chính file đó vào command. Không default chạy toàn bộ AI/provider suite cho một thay đổi public UI. Unit/mock assertions chỉ hỗ trợ; quyền hiển thị theo learner cần Development browser/owner read thật.

Browser Playwright MCP dùng runtime Development hiện hữu, sau isolation guard; viewport **390×844, 768×1024, 1440×1000**, thêm **320px** và **200% zoom** cho overflow/text reflow. Kiểm reduced motion, keyboard-only, contrast/focus trên nền translucent. Không coi khảo sát 390px hiện tại là đã kiểm tất cả breakpoint.

Persistent E2E cần ưu tiên mở rộng `tests/e2e/creator/creator-public-discovery-acceptance.spec.ts`, `creator-public-catalog.spec.ts` và `tests/e2e/roadmap/roadmap-experience.spec.ts` nếu đúng journey. Các file hiện có có selectors/giả định cũ (ví dụ nút “Áp dụng”, `/creator-content`, page-size/cards). Đối chiếu từng assertion với contract hiện hành trước khi chạy, sửa test lỗi thời có bằng chứng; không skip/remove access checks để lấy PASS. Không chạy global setup/provider/payment/seed mù; chỉ chọn case đã xác minh target, fixtures và cleanup.

### 7.2 Review Focus và tiêu chí nghiệm thu

| ID | Điều kiện nghiệm thu | Bằng chứng cần có sau implementation |
|---|---|---|
| AC-01 | Homepage thể hiện đúng một NexEdu AI, giá trị catalog/My Roadmap/Creator; không promise mastery/job readiness hoặc social proof giả | Source/content review + desktop/mobile browser |
| AC-02 | Header/Footer nhất quán trên bốn trang; Guest/learner/Creator/Admin giữ auth/role/return intent; menu accessible | Browser keyboard, role fixtures Development; regression nav |
| AC-03 | AI/default shell không nhận presentation variant; không AI source/business changes | Consumer map, diff review, default-shell checks và browser baseline |
| AC-04 | Sort nhiều/ít chủ đề đúng `placements.length`, stable, filter trước pagination; không mutation dataset | Unit với ties/0-count, browser query và pagination |
| AC-05 | q/kind/domain/sort/page/legacy links giữ state đúng; sorting invalid về default | Unit href/parse và browser Back/Forward/reload |
| AC-06 | Explorer không còn CTA CV/JD; route/workflow đó vẫn được giữ | Markup regression + source route/nav checks, không dispatch AI |
| AC-07 | Không có popularity khi chưa có metric Roadmap đáng tin cậy | DTO/owner audit và UI inspection |
| AC-08 | Category 0/unavailable-only không hiện; filtering không xóa dữ liệu và không lấy count theo một page cards | Pure helper tests và browser fixtures |
| AC-09 | Giá miễn phí không bị coi là enrollment; trial/partial không thành full-Path; revoked/unavailable không check success | Projection unit tests + actual Development owner read/detail |
| AC-10 | Đổi account/logout giữa lúc fetch không thấy state cũ; Learning lỗi/401/409 không thành not-enrolled; số requests không tăng theo số cards | Two-actor Development scenario, network observation, stale-response test |
| AC-11 | Card badges không auto-register/checkout/unlock hoặc đổi pinned/sequential access | Diff review, Development navigation/readback; giữ detail tests |
| AC-12 | Directory controls/sort/filter/grid-list/profile/pagination giữ chức năng; known avatar URL được xử lý bằng helper hiện có | Unit helper + browser requests/images; long text fixtures |
| AC-13 | Responsive, text reflow, focus/Escape, screen-reader labels, targets ≥44px cho thao tác chính; contrast WCAG AA; không hide content để che overflow | Browser/axe khi phù hợp + manual keyboard/contrast, đủ viewport |
| AC-14 | Homepage và catalog có loading/empty/error/retry độc lập; không raw API/provider errors | Component assertions + Development fault scenario hợp lệ |
| AC-15 | Source diff không schema/payment/auth/AI/governance/deploy/config mutation; không dependency mới | Independent final diff review + Git status |

Năm rủi ro phải có test rõ trong phases: **account switch/late response** (P3), **free/partial/full-Path khác nhau** (P3), **sort/filter/pagination tương tác** (P2), **zero/available category và cap dữ liệu** (P3), **shared shell làm đổi AI ngoài scope** (P0/P1/P5). Không chỉ kiểm happy path hoặc screenshot tĩnh.

## 8. Dependencies, giới hạn và quyết định cần PO review

| Nội dung | Quyết định/giới hạn hiện tại | Ảnh hưởng |
|---|---|---|
| Hướng Homepage/Nav/Footer | Đã có implementation composition; discovery 1400px, default 1280px | PO cho phép refinement; kết quả kỹ thuật §10, visual/product approval vẫn thuộc PO |
| Popularity | Loại khỏi Group 01 vì thiếu contract đúng cấp Roadmap | Không phải blocker; không tạo metric mới |
| Badge enrollment | Chọn label theo quyền/ghi danh Content thực tế, không claim full-Path ownership | Đáp ứng chỉ báo truy cập mà không đổi Learning/Payment contracts |
| Full-Path/trial provenance riêng | Không có trong `MyCourseSummary`; manifest-list GET còn side effect | Không thêm các nhãn nguồn quyền này; yêu cầu riêng nếu PO muốn phân biệt sâu hơn |
| Full DTO cap 100 | Snapshot 48, chưa phải scalability qualification | Không fetch vô hạn hoặc giả facet toàn hệ thống; backend facets/pagination là scope riêng nếu cần |
| Avatar localhost | Consumer Directory/profile đã dùng resolver hiện hữu | Không sửa dữ liệu Production hoặc global avatar; ảnh nguồn bên ngoài hỏng vẫn dùng fallback |
| Production/source parity | Chưa xác minh deployed image SHA; chỉ đối chiếu behavior quan sát với source | Development browser/source evidence đã ghi tại §10; không gọi Production là kết quả vừa sửa |
| Aesthetic validation | Browser baseline và agent review không thay PO visual approval | Ghi nhận product validation riêng; không tự close Group 01 |

## 9. Checkpoint và cách tiếp tục

### 9.1 Planning checkpoint — 11/12/2026 (lịch sử trước implementation; trạng thái mới ở §10)

- Đã khảo sát bốn trang Production Guest ở desktop/mobile, menu mobile, hai query combinations và lỗi avatar; lưu chín screenshot baseline ở §3.3.
- Đã audit source/components/data contracts trên `binhdevk4`; hai subagent **GPT-6 Luna High** rà soát UI reuse và contract sorting/enrollment; parent kiểm tra lại source quan trọng, đặc biệt `placements.length`, learner reads, manifest GET side effects và avatar resolver.
- Chốt đề xuất: reuse DS, opt-in public presentation, Homepage trước; topic sorting tại Web, bỏ Explorer CTA; omit popularity; learner-specific Content enrollment badge, available-only topics, Directory refinement.
- Review builder độc lập bằng **GPT-6 Luna High: APPROVE**, không có finding Critical/Important. Reviewer đối chiếu lại learner read, full-Path proof/GET side effect, metric Roadmap, cap 100 và phạm vi opt-in shell. Góp ý nhỏ về mẫu số X/Y đã được chốt tại §4.3; đây là review kế hoạch, không phải nghiệm thu implementation.
- **Chưa implementation, chưa chạy tests/build/Local Development, chưa sửa DB/Production, chưa commit/push.** Các test commands và acceptance trong §7 là công việc sau phê duyệt.
- Tiếp theo: PO review; khi được duyệt mới mở Phase 0–5. Không mở SSRC hoặc tự chuyển sang nhóm AI.

### 9.2 Mẫu checkpoint cho các lượt implementation đã được duyệt

Ghi nối tiếp tại đây: task/phase được PO duyệt, source/runtime revision, file/contract thay đổi, command + exit code + test counts/skipped, browser/actor/fixture/target evidence, independent review, giới hạn còn lại và phase tiếp theo. Không tạo Master Plan song song cho mỗi lượt refinement.

## 10. Post-implementation review và public detail continuity — PO 11/12/2026

**Quyền hiện hành:** PO yêu cầu review → fix → verify Group 01 và public pages liên kết trực tiếp, tự sửa UI/lỗi chức năng nhỏ có nguyên nhân rõ; vấn đề nghiệp vụ/contract lớn ghi backlog. Giữ `binhdevk4`; không đổi `deploy`, AI UI/logic, auth, payment, enrollment/entitlement hoặc security boundaries. Không cần phê duyệt từng tinh chỉnh UI trong phạm vi này.

**Baseline:** HEAD `99137fcb`; source Group 01 có sẵn trong working tree (22 file modified và một sort component mới), không phải source do lượt review này tạo lại. Master Plan chưa có evidence implementation; lượt này bổ sung kết quả thực tế, không nhận lại test counts từ task khác.

**Hướng xử lý:** giữ composition/brand mới của Group 01; chỉ bật discovery shell trên các trang public đã review, sửa tràn/nhịp đọc và copy sai theo contract hiện hữu. Không đổi default shell hoặc constrained AI workspace; không redesign các reader đang hoạt động tốt.

- [x] Review browser bốn trang danh sách, Creator profile, Path detail, Roadmap/Skill và Item reader; thêm about/support/contribute/legal theo navigation.
- [x] Sửa list/detail header/container continuity bằng opt-in hiện hữu; Creator profile giữ dữ liệu/links/credibility, card đủ chỗ đọc.
- [x] Sửa Item reader mobile: đo được aside/content rộng 435px trong viewport 390px, dù shell clip làm `scrollWidth` trông hợp lệ; khắc phục min-width/grid và wrap thay vì ẩn nội dung.
- [x] Path detail: giảm hero décor/heading quá lớn, wrap nguồn dài, sửa copy prorating lỗi thời thành giá cố định/ghi danh miễn phí theo contract; không sửa checkout, trial, pin, sequence hoặc ownership decisions. Thêm regression cho copy.
- [x] Review source độc lập Group 01, sửa defect có bằng chứng bằng TDD; chạy regression/typecheck/lint/build phù hợp và browser lại trên Development thật đã xác minh. Giới hạn private-actor E2E ở §10.3.
- [x] Ghi kết quả từng trang và backlog nghiệp vụ, cùng giới hạn kiểm chứng bên dưới; chỉ technical acceptance cho assertions thực chạy, không tự tuyên bố PO visual/product acceptance.

**Runtime preflight:** dùng stack Development hiện hữu, Web localhost:3000, Kong localhost:8000. `node scripts/assert-development-env.mjs --connect` exit 0: Catalog/AI local PostgreSQL 5433 và các owner Development Neon được xác minh read-only; không khởi động stack mới, không Production SSH/DB. Identity của runtime/config sẽ được đối chiếu trước mọi kiểm thử có mutation; khảo sát Guest và UI read không cần tạo dữ liệu.

### 10.1 Trang đã review và kết quả refinement

| Trang / mẫu đã mở trên Development | Kết quả và thay đổi trong lượt này |
|---|---|
| `/` + Header/Footer | Giữ composition Group 01 hiện có; review hierarchy, CTA, sections và footer ở desktop/mobile. Chặn các thay đổi kích thước/copy của discovery lan sang default/AI shell. |
| `/roadmaps` | Kiểm tra topic sorting, filter controls và các regression hiện hữu. Sửa suggestion trong empty state làm mất `kind/domain/sort`; chỉ reset pagination theo helper hiện hữu. Quick view có named dialog, mở bằng bàn phím đưa focus tới nút đóng và Escape trả focus về trigger; không sửa global Popover/AI. Không thêm popularity hoặc entry point AI. |
| `/creator-paths` | Sửa Hero bị clip ở 320px bằng grid một cột/min-width an toàn; làm topic pills gọn hơn trên mobile. Sửa facet tính nhầm title/description của stage chưa có Content khả dụng; không quảng bá trial Content unavailable. DevOps 0 vẫn bị ẩn, dữ liệu gốc giữ nguyên. |
| `/creators` + loading | Giữ layout/card mới, search/filter/sort và URL state. Loading cùng discovery shell và grid 3 cột để tránh đổi trục lúc tải. Avatar demo đã được resolver xử lý, không ghi lại dữ liệu nguồn. |
| `/creators/do-khanh-linh`, `/creators/ngo-minh-tam` | Opt-in shell; nút quay lại luôn có đích an toàn và giữ `returnTo`; dùng resolver avatar; thu nhỏ illustration; dùng card grid hiện có thay compact cards quá hẹp. Giữ số Path public từ API, thông tin credential và disclaimer dữ liệu demo. |
| `/creator-paths/python-nen-tang-qua-12-video-va-bai-tap-thuc-hanh-dba5a42a` | Hero bỏ illustration dư thừa, title/description dài wrap và giữ nguồn/giấy phép. Hiển thị ghi danh miễn phí/giá trọn lộ trình đúng fixed-price contract; loại copy khấu trừ Content và “mở khóa phần còn lại”. Bật footer để tới Support/Contribute/legal; thêm padding Footer mobile để thanh CTA không che dòng cuối. Không đổi action/checkout/access. |
| `/roadmaps/backend`, `/roadmaps/sql` | Cùng shell; icon/title xếp dọc trên màn hình hẹp, tiêu đề dài không bị ép vào một cột nhỏ. Giữ graph/sections, scope notices, deep links và nội dung gốc. Graph có vùng cuộn ngang riêng ở màn hình 320px; đây là canvas có chủ đích, không phải page overflow. |
| `/roadmaps/backend/items/programming-foundations`, `/roadmaps/sql/items/sql` | Sửa grid/min-width gây clip nội dung; sidebar và heading nằm trọn viewport 320/390/768/1440. Kiểm chứng reader, resources, question bank và đường quay lại Skill bằng regression thực. |
| `/about`, `/support`, `/careers`, `/privacy`, `/terms` | Dùng shell chung; giữ measure đọc hẹp cho nội dung. FAQ đầu của Support nay hướng dẫn ghi danh Path và phân biệt học thử với full-Path, phù hợp flow hiện hữu. Không tự viết điều khoản/chính sách hay bịa thông tin tuyển dụng. |
| `/contribute`, shell `/contribute/status` | Form public và các state của trang trạng thái dùng cùng discovery shell. Review Guest của form; không submit hồ sơ, không đổi eligibility/role/auth flow. Các state đã đăng nhập của status chỉ được source review trong lượt này. |
| Legacy Course URLs | Source + 4 route regression cases giữ redirect `/courses/[slug]` và `/resources/[versionId]` sang flow hiện hành/validated return intent. Không khôi phục trang bán Content độc lập hoặc đổi learner workspace. |

**Responsive evidence:** khảo sát 14 trang ở 390px; matrix 8 trang chính/detail ở 320/768/1024/1440 phát hiện Hero 320px và phân biệt canvas Roadmap có vùng cuộn riêng. Sau sửa, đo lại Hero/search 246px nằm trong viewport 320px; Item reader aside 358px trong viewport 390px (trước sửa 435px). Desktop profile/Path, mobile Roadmap và nội dung dài đã được xem bằng screenshot thực tế. Không dùng `document.scrollWidth` làm bằng chứng duy nhất vì shell có clip.

Ảnh Development chọn lọc (local evidence đang được repository ignore, không phải ảnh Production đã deploy): [Item trước](../evidence/product-completion/group-01/review-item-before.png), [Item sau](../evidence/product-completion/group-01/review-item-mobile-after.png), [Creator Content 320px](../evidence/product-completion/group-01/review-content-320-after.png), [Profile desktop](../evidence/product-completion/group-01/review-profile-desktop-after.png), [Path desktop](../evidence/product-completion/group-01/review-path-desktop-after.png), [Roadmap mobile](../evidence/product-completion/group-01/review-roadmap-mobile-after.png).

### 10.2 Review và kiểm thử thực chạy

- Hai coding subagent thực hiện review độc lập: một rà Group 01/data projections/shared shell, một rà các trang public detail/liên quan. Parent kiểm diff và kiểm browser; final source review không còn finding cụ thể cần sửa trong phạm vi đã giao. Không coi source review là browser hay business-flow PASS.
- TDD cho ba defect ở facet/trial hint/suggestion URL: RED 3 fail/9 pass, GREEN **12/12** trên 2 test files. Copy fixed-price/free-Path: RED 2 fail/6 pass, GREEN **8/8**. Default footer scope: RED 1 fail/2 pass, GREEN **3/3**. Những lần RED là expected regression evidence, không phải lỗi còn tồn tại.
- Regression tổng hợp: `pnpm --filter web-client exec vitest run` với 13 test files: `home-learning-cta`, `roadmap-discovery-tabs`, `shared-navbar`, `roadmap-discovery`, `roadmap-explore`, `creator-path-discovery`, `creator-path-asset-url`, `DiscoveryLayout`, `creator-learning-path-public-detail`, hai public Roadmap/Item route tests và hai legacy Course/resource route tests; `--maxWorkers=2`: **13 files, 48 tests PASS, exit 0**.
- `pnpm --filter web-client exec tsc --noEmit -p tsconfig.json`: **exit 0**. `pnpm --filter web-client lint`: **exit 0, 0 errors / 314 warnings**; không coi là warning-free và không mở refactor Admin/AI/auth ngoài scope để dọn cảnh báo hiện hữu.
- `pnpm --filter web-client build`: **exit 0**, compile + TypeScript + 87/87 static pages. Đây là build local, không start production server hoặc deployment.
- Browser E2E dùng config hiện hữu `tests/e2e/playwright.config.ts`, `E2E_SKIP_SEED=true`, `E2E_DISABLE_ARTIFACTS=true`, một worker và stack Development sẵn có; global setup chạy target guard read-only. Không seed/reset, đăng nhập, checkout, enrollment hoặc write dữ liệu trong các case đã chọn.
- Batch 1: `pnpm exec playwright test --config=tests/e2e/playwright.config.ts tests/e2e/creator/creator-public-discovery-acceptance.spec.ts tests/e2e/roadmap/roadmap-experience.spec.ts --grep 'Creator directory and path search|published Creator profile|public navigation links|public Item reader fits|R2 guest graph' --workers=1`: **5/5 PASS, exit 0**. Bao gồm URL/history/reload, dữ liệu profile thật, keyboard/default disclosure/mobile menu, Item bounds và graph/drawer/history.
- Batch 2: cùng config/flags, files `creator-public-discovery-acceptance.spec.ts` + `roadmap-centric.spec.ts`, `--grep 'Group 01 public lists|Guest reads direct skill'`: **2/2 PASS, exit 0**. Case axe kiểm **15 trang** ở 390px, không serious/critical violations và không page overflow; case Skill đọc core/resources/question bank, đổi chế độ 5/10 câu và history thực. Không tuyên bố full WCAG certification từ ngưỡng axe này.
- Quick view keyboard regression trong `roadmap-experience.spec.ts`, cùng config/flags, `--grep 'Roadmap quick view opens'`: **RED thiếu dialog semantics, GREEN 1/1 PASS, exit 0** sau sửa consumer. Browser parent kiểm thêm popup rộng 352px tại x=8 trong viewport 390px, close focus và Escape restore focus đều đúng. Tổng **8 E2E case đã chạy qua** trong ba batch, không bao gồm private-actor case. Sau correction này, `tsc` và targeted ESLint của `roadmap-catalog-card.tsx` đều exit 0.
- Parent thao tác Select Roadmap thực ở 390px và reload: Role DESC `[44,26,24,23,19,18]`, Skill DESC `[9,9,9,9,9,8]`; Role ASC `[6,6,7,7,8,8]`, Skill ASC `[2,3,3,3,3,3]` trên trang đầu từng nhóm. Đây là quan sát card thật; tính đúng trên toàn dataset/tie/pagination được bảo vệ bởi unit tests, không suy toàn catalog chỉ từ sáu card.
- Check cuối trang Path ở 390×844: trước correction dòng Footer cuối chạm y=796, CTA bắt đầu y=779 (bị che); sau thêm padding riêng tại consumer, Footer kết thúc y=732, CTA vẫn y=779. Hit-test còn phát hiện Footer cùng stacking level che thanh CTA; tăng z-index **chỉ main của Path V2**, không đổi shared shell/AI, rồi xác minh tâm button nhận đúng pointer target. Đã assert không overlap, chụp [Footer mobile sau sửa](../evidence/product-completion/group-01/review-path-footer-mobile-after.png). Các chỉnh CSS không đổi điều kiện xuất hiện/CTA action.
- Regression `creator-public-discovery-acceptance.spec.ts --grep 'Path mobile footer stays'`, cùng config/flags: **1/1 PASS, exit 0**. Kiểm Footer bounds và `click({ trial: true })` của Playwright để xác minh CTA nhận tương tác mà **không thực hiện ghi danh/checkout**. Tổng cuối lượt **9 E2E case PASS** qua bốn batch; không có private-actor E2E được tính vào số này.
- Các lần E2E đầu lộ selector cũ sau đổi compact → grid và menu → direct public links; đã cập nhật selectors để giữ assertions về đúng đích/số card và kiểm cả public links lẫn default Creator disclosure. Batch 5/5 ở trên là kết quả sau sửa; không che các lần fail ban đầu.

### 10.3 Giới hạn và backlog cần PO xem xét

| ID / mức độ | Nguyên nhân và ảnh hưởng | Đề xuất / trạng thái |
|---|---|---|
| PUBLIC-01 / cao, nội dung sản phẩm | `/terms` và `/privacy` hiện công bố rõ chưa có tài liệu chính thức; UI refinement không thể xác lập quyền/nghĩa vụ, retention hay privacy commitments. | PO/chủ sở hữu cung cấp nội dung được duyệt rồi cập nhật ở nhóm nội dung/pháp lý riêng. Không tự soạn cam kết hoặc suy diễn pháp luật trong task UI. |
| PUBLIC-02 / trung bình, data contract | Roadmap thiếu public popularity aggregate đáng tin cậy; `Course.enrollmentCount` không đại diện Roadmap. | Giữ OMIT. Chỉ thiết kế metric/projection liên owner nếu PO yêu cầu; không mock popularity. |
| PUBLIC-03 / trung bình, scalability | Creator Content hiện dùng public full DTO cap 100; facet/count chỉ đúng snapshot query đã tải (Development có 48 Path), chưa là backend facet toàn bộ catalog khi vượt cap. | Nếu tăng catalog, PO quyết định server pagination/facets ở nhóm data/performance. Không fetch vô hạn hoặc đổi contract trong refinement. |
| PUBLIC-04 / trung bình, editorial/data | Một số mô tả dài chứa nguồn/giấy phép và scope notices/tags tiếng Anh; demo Creator có disclaimer rõ, không phải social proof thật. | Giữ attribution, scope và disclaimer. PO có thể cung cấp nội dung biên tập tốt hơn; không cắt provenance hoặc thay dữ liệu để làm đẹp screenshot. |
| PUBLIC-05 / thấp, public runtime | Guest Roadmap/Item có GET progress trả 401 và UI xử lý về Guest; không gây chặn reader. Browser crawl nhanh từng gặp trạng thái tạm chưa tải Path, lần mở lại tải thành công; chưa đủ bằng chứng kết luận lỗi nghiệp vụ hay thay rate limiting. | Ghi nhận cho nhóm functional/performance nếu tái hiện dưới lưu lượng bình thường. Không bypass auth/guard hoặc sửa business rules để làm sạch console. |
| PUBLIC-06 / thấp, thông tin vận hành | Careers chưa có vị trí/kênh nhận hồ sơ được công bố; Support có thông tin trạng thái email hiện hữu. | PO xác nhận nội dung vận hành khi có thay đổi; không thêm form tuyển dụng hay bật email ngoài scope. |

**Chưa kiểm chứng trong lượt này:** private E2E hai actor/login/logout/late response, toàn bộ free/trial/paid/revoked/sequence states trên dữ liệu thật, submit Support/Creator, thanh toán và private application status. Các helper/unit và source review bảo vệ projection/account-generation/access boundaries, nhưng không thay thế bằng chứng integration đó. Không dispatch AI/provider, không mở hoặc kiểm tra lại AI workspace runtime. Các mục acceptance yêu cầu những actor/flow này tiếp tục **chưa nghiệm thu**, không tự đánh dấu toàn bộ Phase 0–5 hoàn tất. Giữ backend/auth/payment/AI source và contract nguyên trạng.

**Git/bàn giao:** tiếp tục trên `binhdevk4`, HEAD `99137fcb` bằng `origin/binhdevk4`; local `deploy` vẫn `0bfc0c99`. Working tree có 40 file tracked modified + 1 sort component untracked, gồm cả source Group 01 có sẵn; `git diff --check` exit 0. Không thay source `services/`, `packages/`, AI components hoặc API routes, không dependency/config/schema mới. Không commit/push/merge/redeploy. Production chỉ được mở read-only để so sánh profile hiện trạng; không xem Production là kết quả Development vừa sửa. PO có thể review source/UI Development, còn visual/product acceptance và quyết định backlog thuộc PO.
