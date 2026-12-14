# NexEdu Product Completion — Master Implementation Plan

> **Group 01 · 12/12/2026** — Sau [Visual Enhancement](#125-group-01--homepage-technology-visual-enhancement), [Hero Ecosystem](#126-group-01--nexedu-connected-learning-ecosystem) đã qua kiểm tra kỹ thuật trên Development và đang chờ PO đánh giá thị giác. Giữ nguyên kết quả Group 02 và AI-01.

> **Trạng thái hiện hành — 11/12/2026:** Group 01 đã implementation và review/fix/verify theo §10, được bảo toàn trong commit `db747f81` trên `binhdevk4`. **Group 02 — CLOSED / DEVELOPMENT STABILIZED WITH DOCUMENTED LIMITATIONS**, gồm durable Long-term Memory. Final closure tại §11.11 supersede trạng thái pending/partial của các checkpoint §11.10 trong đúng phạm vi đã kiểm chứng. Main follow-up sau Analysis/Review đã LIVE verify; Learning evidence mapping giữ safe omit, mobile/tablet best effort. Không suy ra human validation hoặc Production acceptance. Không commit/push/deploy.
>
> **For agentic workers:** dùng Superpowers `executing-plans` hoặc `subagent-driven-development` theo cách thực thi được giao; TDD cho thay đổi hành vi, review độc lập và verification-before-completion. Đọc lại `AGENT-POLICY.md` trước thực thi. Không coi tài liệu này là quyền commit/push, provider LIVE hoặc deployment.

**Goal:** hoàn thiện trải nghiệm sản phẩm hiện hữu theo từng nhóm yêu cầu PO; Group 01 cải thiện hành trình public; Group 02 hoàn thiện Memory bền vững, cá nhân hóa có chọn lọc, tác vụ nền độc lập theo conversation và không gian làm việc AI.

**Architecture:** Group 01 tái sử dụng public shell, tokens và components, bật discovery tường minh, giữ mặc định shared shell/AI workspace. Group 02 tiếp tục dùng Unified Main / Study Coach / Knowledge Analyst, journal/outbox/Kafka, CPM, Profile/Memory và owner reads hiện hữu; sửa các điểm nối UI, context và lifecycle liên quan, không redesign kiến trúc AI.

**Tech Stack:** Next.js 16.4.6 / React 19.2.3, TypeScript, Tailwind 4, Lucide, UI primitives NexEdu, Vitest và Playwright hiện có. Không thêm dependencies, theme hoặc Design System.

**Spec/authority:** các yêu cầu PO Group 01, post-implementation review và “Group 02: AI Personalization, Background Tasks & Workspace UX” ngày 11/12/2026; [Master Product Plan](MASTER-PRODUCT-PLAN.md) giữ authority sản phẩm; [AGENT-POLICY.md](../../AGENT-POLICY.md) giữ permissions/safety. Đây là kế hoạch theo nhóm, không tự mở implementation/LIVE hoặc backend initiative khác.

## 1. Phạm vi và nguyên tắc xuyên suốt

1. PO xác nhận SSRC đã hoàn thành và submit. **SSRC: CLOSED BY PO**; không nghiên cứu tiếp, rerun, mở rộng tính năng hoặc làm thêm việc phục vụ SSRC. Thông tin submit là xác nhận của PO, không phải lần kiểm tra cổng hội nghị trong task này.
2. Group 01 ban đầu gồm `/`, `/roadmaps`, `/creator-paths`, `/creators` và Header/Footer. PO tiếp tục cho phép refinement các public detail, nội dung học public và trang giới thiệu có liên kết trực tiếp; phạm vi đã thực hiện ở §10. Không bắt buộc redesign trang đang hoạt động tốt.
3. Homepage/Header/Footer được redesign composition; Explorer và Directory chỉ refinement. Giữ logo, bảng màu xanh, phong cách light blue-glass và typography family hiện có; tránh thêm màu, motion và decoration không có tác dụng.
4. **Trong Group 01, giữ nguyên AI Assistant UI và toàn bộ AI business logic.** Giới hạn này tiếp tục bảo vệ kết quả Group 01. Group 02 được PO duyệt sửa các điểm AI tại §11, bảo toàn kết quả Group 01. Không đổi model/provider, redesign multi-agent/reasoning/retrieval/governance hoặc mở lại CV/JD/subsystem khác.
5. Group 01 không sửa schema/migration. Group 02 được thêm model/forward migration tối thiểu cho durable Memory trong Development sau isolation guard. Cả hai nhóm giữ payment, authentication, authorization, enrollment/entitlement decisions, grading, publish/version và dữ liệu gốc. Badge trên card chỉ mô tả trạng thái được đọc; owner detail/reader tiếp tục quyết định quyền truy cập.
6. Không sửa `deploy`, merge `main`, push, redeploy hoặc thay đổi dữ liệu Production. Local Development chỉ khởi động nếu thực sự cần cho implementation/verification sau phê duyệt, sau khi xác minh isolation theo policy; không dựng stack/checkout/DB thứ hai.
7. Không mock popularity, số người học, đánh giá hay social proof. Không suy popularity từ thứ tự dữ liệu, `SUPPORTED`, số chủ đề, Course enrollment hoặc hồ sơ demo.
8. Chuẩn thông báo lỗi tiếng Việt an toàn, keyboard/focus, responsive và loading/error/empty states là điều kiện nghiệm thu, không phải phần có thể bỏ để giảm diff.

## 2. Sổ nhóm công việc

| Nhóm | Phạm vi | Trạng thái | Điều kiện bắt đầu |
|---|---|---|---|
| Group 01 | Public UI/UX Refinement + linked public details | Đã review/fix/verify các assertions kỹ thuật tại §10; chưa đóng toàn bộ acceptance | PO đã authorize refinement. Chờ visual/product review; private/commerce-flow evidence còn thiếu được ghi rõ ở §10.3 |
| Group 02 | AI Personalization, Background Tasks & Workspace UX + durable Long-term Memory | CLOSED / DEVELOPMENT STABILIZED WITH LIMITATIONS — §11.11 | PO đã authorize final stabilization + bounded Development LIVE; giữ Owner Apply/billing/Production ngoài phạm vi |
| Group 03 | Homepage product preview / blue–white UI refinement | IMPLEMENTED / TECHNICALLY VERIFIED — §12 | PO chốt hướng preview sản phẩm, tự quyết chi tiết; giữ design system NexEdu, chờ visual review của PO |

Các nhóm tiếp theo tiếp tục bổ sung vào tài liệu này. Group 02 là phạm vi hoàn thiện AI hiện hữu do PO yêu cầu, không mở subsystem hoặc backlog nghiên cứu AI/SSRC mới.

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

## 11. Group 02 — AI Personalization, Background Tasks & Workspace UX

**Trạng thái: APPROVED / IMPLEMENTING — PO phê duyệt toàn bộ G2-P0–G2-P6 ngày 11/12/2026, kèm bổ sung Long-term Memory dưới đây.** Các checkpoint research bên dưới giữ provenance, không phải kết quả implementation. Provider LIVE cần quyền riêng; không commit/push/Production. Group 01 tại §§3–10 được bảo toàn.

**Goal:** một conversation chính giữ được kết quả Analysis/Review và state của nó; người học có thể đọc kết quả trong không gian phù hợp, hỏi ở conversation khác khi còn capacity và nhận cá nhân hóa có bằng chứng khi cần.

**Architecture:** tiếp tục Main → Study Coach / Knowledge Analyst và các journal, outbox, Kafka, Redis permits, CPM, Profile, context packets hiện hữu. Tách presentation của sidebar khỏi activity history; dùng một focus panel với nhiều chế độ bố cục. Tận dụng Profile, Memory storage và owner databases hiện có; cho phép data model/migration tối thiểu trên Development khi cần Memory bền vững, không tạo service, agent hoặc infrastructure mới.

**Execution sau approval:** dùng `executing-plans` hoặc `subagent-driven-development`, TDD cho behavior, review độc lập các boundary privacy/concurrency và verification-before-completion. Approval plan không thay quyền provider LIVE riêng. Không tự commit/push, không sửa `deploy`, merge `main`, redeploy, đổi dữ liệu Production, model/provider/account, billing hoặc mở SSRC. Không redesign reasoning, retrieval, routing, governance hoặc nâng concurrency/resource limits để đạt acceptance.

### 11.1 Authority, khảo sát và mức độ chắc chắn

1. Source baseline: `binhdevk4`, HEAD `db747f81`, bắt đầu clean; ahead `origin/binhdevk4` một commit. Root/scoped instructions và toàn bộ `AGENT-POLICY.md` đã đọc. Task này chỉ thay tài liệu Master Plan.
2. Đối chiếu [Unified AI Master Plan §§6, 8–11 và final closure](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md), [final optimization plan §6 — 06/12](../superpowers/plans/2026-12-04-nexedu-ai-final-optimization-implementation-plan.md#6-pre-demo-implementation--product-fix--06122026), [Unified MVP checkpoint §24](../ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#24-agent-1-conversation-state-roadmap-card-verification--scroll-stabilization-fix--test--verify), [Architecture Standards](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md), [ADR-014](../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-015](../decisions/ADR-015-unified-claim-level-knowledge-state.md). GoalPack/legacy stages trong ADR là provenance, không mở lại các slice đã loại bỏ.
3. Các checkpoint cũ đã có delegated background Analysis, Study Coach V2, combined Analyst → Coach, actor isolation, preference update/forget và privacy revalidation. Bản vá 06/12 chỉ dedupe `CHILD_TASK` khi có session/artifact tương ứng; **không đồng nghĩa sidebar chỉ có conversation**. Không làm lại hoặc coi các chức năng đó chưa tồn tại. Historical LIVE PASS không chứng minh bản lỗi A/B PO gặp đã được sửa.
4. Browser read-only Production `/ai`: trang có title NexEdu AI, yêu cầu đăng nhập; không vào được nội dung Workspace trong session Guest. Không đăng nhập/gửi chat ở Production. Browser `http://localhost:3000/ai` trả `ERR_CONNECTION_REFUSED`; không có listener Web3000/AI3007 khi kiểm. Không tự khởi động runtime/worker chỉ để lập plan hoặc tạo nguy cơ dispatch job cũ. Vì vậy không có fresh authenticated desktop/mobile, concurrency/provider hoặc model-output evidence trong lượt này.
5. Ký hiệu dưới đây: **ĐÃ CÓ** = tìm thấy source/contract; **GAP SOURCE** = hành vi source chưa đáp ứng yêu cầu; **GIỚI HẠN CHỦ ĐÍCH** = giữ trừ khi PO đổi; **CHƯA TÁI HIỆN** = symptom PO, chưa đủ runtime evidence kết luận nguyên nhân.

| Surface / evidence source | Kết luận audit và phạm vi sửa dự kiến |
|---|---|
| `apps/web-client/src/components/roadmap/personal/operator/unified-workspace-projections.tsx:34–36,90–159`; `agent-workspace.tsx:701` | **GAP SOURCE:** history caller lấy `limit=25`, không `kind`; UI render cả session/artifact/task. Backend đã hỗ trợ `kind=CONVERSATION` (`services/ai-service/src/learning-companion/unified-workspace.service.ts:191–237`; `packages/types/src/unified-ai.ts:833–847`). Chỉ đổi caller sidebar, giữ activity API mặc định. |
| `unified-workspace-projections.tsx:68–78,172+`; `use-companion-session.ts:2143–2182` cùng thư mục Web trên | **GAP SOURCE:** poll activity theo conversation đang chọn; TaskList nằm trong drawer. Timer projection có thể chỉ chạy một vòng vì refresh giữ `hasActiveTasks=true/loading=false`, dependencies không đổi. Chưa có aggregate đang xử lý cho mọi conversation sidebar. |
| `agent-workspace.tsx:1693–1696,2031–2051`; `unified-workspace-focus.tsx:353+` cùng thư mục | **ĐÃ CÓ:** một focus reader, URL conversation/session/artifact/job, mobile detail-only, quay lại chat. **GAP SOURCE:** desktop pane flex/cap52%, không separator resize hoặc expand toàn Workspace. Không tìm thấy dependency/component resizable hiện hữu. |
| `services/ai-service/src/learning-companion/unified-workspace.service.ts:692–1008`; `services/ai-service/prisma/schema.prisma:804–841` | **ĐÃ CÓ:** 9 field Profile V2 + legacy STYLE, learner confirmation, CAS/revision, command idempotency, expiry/tombstone/forget. Không có inferred/evidence origin trong Profile hiện hành. |
| `services/ai-service/src/learning-companion/unified-companion.service.ts:1107–1129,769–786`; `unified-context.ts:206–225,441–503` | **GAP SOURCE:** nạp prefs và inject theo route có `OWNER_SCOPED_READ`, chưa theo nhu cầu cá nhân hóa. `inferQueryPurpose` là retrieval-purpose, không phải personalization policy. Validator hiện so toàn bộ prefs; subset đơn thuần sẽ bị stale hoặc làm hỏng privacy revalidation. |
| `services/learning-service/src/modules/agent-owner/companion/companion-context.ts:303–330`; `services/learning-service/prisma/schema.prisma:939–963,1046+` | **ĐÃ CÓ:** owner progress projection hiện là tự báo cáo; Learning có `MasteryEvidence`/`SpacedReviewAttempt`. **GAP SOURCE:** chưa có AI-facing bridge đọc evidence này; không suy progress, completion hoặc formative Coach feedback thành mastery. |
| `services/ai-service/src/learning-companion/unified-companion.service.ts:545–565,1834–1844`; `companion.service.ts:6505–6512` | **CHƯA TÁI HIỆN:** actor-wide active-turn admission có thật. Nhưng delegated Analyst trả CompanionTurn COMPLETED và giữ UnifiedRun RUNNING; không được kết luận guard này khóa toàn thời gian detached Analysis. Phải kiểm timeline thực tế trước sửa. |
| `services/ai-service/src/learning-operator/jobs/background-job-claim.ts:42–74`; `companion.service.ts:6189–6211`; `services/ai-service/src/agent-core/child-task.service.ts:260–312` | **ĐÃ CÓ / GIỚI HẠN CHỦ ĐÍCH:** interactive allocator/claim serialize actor; detached Analyst dùng lane RESEARCH, có defer/cancel/lease. Cần kiểm đường Study/handoff và slot đang giữ; không xóa owner/operation serialization diện rộng. |
| `services/ai-service/src/capabilities/ai-capability.service.ts:982–1033,3151+`; `services/ai-service/src/agent-core/policies/canonical-routes.ts:213–214` | **ĐÃ CÓ / GIỚI HẠN CHỦ ĐÍCH:** capacity/admission theo shared account và approved route; actual capacity có thể hết dù worker còn slot. Không nâng account caps hoặc đổi route để che lỗi. |
| `services/ai-service/src/learning-companion/unified-companion.service.ts:918,947–949,1951–1965`; `services/ai-service/src/agent-core/unified-run.ts:103–129`; `ai-capability.service.ts:1029–1051` | **GAP SOURCE, đường lỗi có điều kiện:** Main reserve logical step trước CPM preflight. Preflight có thể throw typed CAPACITY_WAIT trước createRequest/dispatch, nhưng catch invoke settle mọi exception thành UNKNOWN; outer catch thấy uncertain step và trả UNKNOWN_OUTCOME. Nếu không có uncertain step, reason allowlist cũng không giữ CAPACITY_WAIT, có thể thành UNAVAILABLE. Chưa chứng minh ca PO đi qua đường này; không regrade/replay UNKNOWN lịch sử từ kết luận static. |

**Giá trị hiện hành cần giữ:** `packages/types/src/unified-ai.ts:9–25` đang dùng `childDepth=1`, `activeChildren=1` mỗi run; payload/metadata/preference retention365 ngày. Các bản nháp 7/30/90 ngày trong Unified §6.2 không phải effective source limit. Group 02 không đổi TTL, gọi thêm provider hoặc tăng bounds; quyền nguồn ngắn hơn vẫn thắng.

### 11.2 Conversation history và processing indicator

**Phương án đề xuất:** lọc ở query của sidebar bằng `kind=CONVERSATION`; backend activity history mặc định và task/session/artifact endpoints giữ nguyên. Không lọc frontend sau mixed pagination vì có thể tạo trang rỗng hoặc bỏ sót conversation. Không xóa record, tự tạo conversation, gộp dữ liệu hoặc đổi nghĩa session/task thành chat.

- Conversation mở lại children qua inline activity card, task tray và focus links hiện hữu. Bổ sung mục kết quả/phiên liên quan trong conversation bằng reader đã có, gồm cả record cũ không nằm trong recent-turn window. Dùng `conversationId` do server xác minh, phân trang nếu cần; không phụ thuộc sidebar cũ để mở kết quả.
- Legacy standalone task không có parent hợp lệ tiếp tục mở bằng legacy/history/task reader tương ứng từ khu vực tác vụ hoặc liên kết compatibility hiện có. Không giả lineage, không tự di chuyển record và không liệt kê nó như conversation chính. Nếu task chưa có đường UI reachable sau đổi sidebar, giữ một lối “Tác vụ trước đây” trong task drawer trước khi bỏ row sidebar.
- Task DTO `AiUnifiedTaskRefV1` có conversation/status/openTarget nhưng **chưa đủ** cho indicator: `tasks()` không query Main turns/runs, session select không có `pendingTurnId`, và dedupe Coach child theo conversation có thể ẩn response đang xử lý. Bổ sung một projection activity tối thiểu trên **history CONVERSATION rows**, aggregate durable Main turns + Analyst children + `session.pendingTurnId`/pending Coach turn; không đổi nghĩa session ACTIVE hoặc status của task gốc.
- Interface đề xuất: query history `kind=CONVERSATION&includeActivity=true`, opt-in chỉ cho caller mới; DTO row thêm `activity?: { schemaVersion:1, state:'IDLE'|'QUEUED'|'RUNNING'|'UNKNOWN', activeCount:number, observedAt:string }`. IDLE chỉ khi aggregate đầy đủ, đọc thành công và activeCount0; không có field thì UNKNOWN, không suy idle từ row cũ. Type/query/BFF phải parse và chuyển tiếp flag tường minh; API không opt-in giữ shape cũ, không làm strict legacy clients hỏng. Server scope actor + tập conversation của page, đếm trên raw lifecycle đúng IDs/leases/expiry thay vì task UI đã dedupe. Không lộ private task title trong row.
- Read lifecycle đặt tại Workspace, dùng history/activity và task readers hiện hữu cho sidebar/drawer; không dựng store/event bus thứ hai. Cap task page25/50 không là bằng chứng hết processing. Refresh các row/page đã tải và active IDs đang theo dõi tới terminal; scoped lookup cho conversation chưa phủ; không thay page1 rồi làm mất trạng thái trang đã tải. TaskList vẫn dùng task DTO cho actions/detail, activity projection chỉ quyết định viền/status của parent.
- `QUEUED/RUNNING` của Main turn, Analyst child hoặc pending Coach response mới là processing. Session ACTIVE đang chờ người học **không** tự làm loading chạy mãi. Aggregate nhiều tác vụ theo parent: một task terminal không tắt viền nếu task khác vẫn chạy; handoff Analyst → Coach giữ đúng trạng thái giữa các bước.
- Poll đọc trạng thái thực theo vòng có reschedule, bounded/backoff, dừng khi terminal/hidden/unmount, đọc lại khi focus/online; vẫn có refresh khi người dùng tạo task mới hoặc đang ở idle. Abort/generation theo actor, clear khi đổi account; stale response không ghi sang actor mới. Lỗi mạng không được coi là task kết thúc. Sau reconnect/reload reconcile cùng IDs, không dispatch lại.
- Viền primary mờ hoặc glow nhẹ chỉ ở row đang xử lý; không đổi kích thước/độ tương phản chữ. Có text/accessible status, không dựa vào motion/màu. `prefers-reduced-motion` dùng viền tĩnh, status không khóa navigation hay focus. Failure/cancel/UNKNOWN có nhãn phù hợp; không hiển thị loading như đang thực thi khi authority chưa rõ.

### 11.3 Resizable split-view và expanded workspace

Giữ một `UnifiedWorkspaceFocusPanel` và cùng key `[actorId, conversationId, kind, id]`. Expand là **layout mode**, không browser Fullscreen API, popup/window hoặc workflow/session mới.

```text
Desktop đủ rộng: [History] [Chat + Composer] | kéo | [Analysis / Review · Mở rộng]
Expanded:        [History] [Analysis / Review · Thu về chia đôi · Quay lại chat]
Mobile/tablet:   [Chat] ↔ [Analysis / Review toàn vùng · Quay lại hội thoại]
```

- Reuse flex/CSS, native Pointer Events + pointer capture; không cài split-pane dependency. State presentation thuộc Workspace: `splitRatio` khởi đầu0.5, mode `split | expanded`; không đưa ratio vào domain state, task DTO hoặc URL chứa nội dung riêng tư. V1 giữ ratio trong mount hiện tại, không thêm persistence setting nếu không cần.
- Đề xuất engineering ban đầu để browser qualify, **chưa phải giá trị đã nghiệm thu**: theo bề rộng vùng nội dung sau sidebar, chat tối thiểu320px, result tối thiểu360px; ratio clamp trong vùng còn đủ hai minimum. Nếu vùng nhỏ hơn tổng minimum + separator thì dùng detail-only hiện có, kể cả viewport desktop khi sidebar chiếm chỗ. Không chỉ dựa breakpoint viewport để ép hai cột quá hẹp.
- Separator có tên, `role=separator`, `aria-orientation=vertical`, focus bằng Tab, ArrowLeft/Right thay đổi5% và Home/End tới giới hạn; công bố min/max/current. Touch/drag hit area đủ dùng, pointercancel/lost capture kết thúc resize, không để selection/drag mắc kẹt. Các con `min-w-0`; bảng/code scroll trong pane thay vì làm tràn document.
- Toggle expand giữ DOM/state của pane và chat/composer; không unmount/hydrate lại để đổi layout. Session question/answer draft, attempts/stage/reveal, analysis result, scroll cần dùng và task IDs giữ nguyên. Expanded vẫn có đóng/quay lại rõ ràng; Escape không được vượt confirmation modal hoặc làm mất draft. Chỉ overlay thật mới focus trap; inline expanded không trap toàn trang.
- Chuyển conversation phải tiếp tục dùng navigation generation/ownership; quay lại từ mobile/expanded không gọi start/respond lại. Reuse theme provider/portal rules của AI; không lấy discovery1400 từ Group 01 áp sang AI shell.

### 11.4 AI Profile, Long-term Memory và selective personalization

**PO amendment bắt buộc — 11/12/2026, ghi trước implementation:** AI Profile và Long-term Memory chủ động ghi nhận, lưu bền vững, cập nhật, hợp nhất và truy xuất thông tin hữu ích được chọn lọc từ conversation và hoạt động học tập: mục tiêu, sở thích, kiến thức đã học, trình độ tự khai, điểm mạnh/khoảng trống có bằng chứng và hành trình học. Memory phải tái sử dụng xuyên conversation, session và restart; chỉ tổng hợp Profile/context tạm lúc request không đáp ứng yêu cầu.

- Ưu tiên storage/database hiện hữu; được bổ sung data model và forward migration tối thiểu, bảo toàn dữ liệu trên Development sau isolation guard. Không lưu toàn transcript thành Memory, không bắt buộc provider call sau mỗi lượt, không service/agent/infrastructure mới.
- Phân biệt `LEARNER_CONFIRMED`, `AI_DERIVED` và `LEARNING_EVIDENCE`; không tự suy diễn năng lực, không ghi đè thông tin đã xác nhận bằng suy luận. Có deduplication, correction/supersession, provenance, actor isolation, privacy, retention và forget; source bị xóa/thu hồi/hết hạn không được tái sử dụng.
- Chỉ đọc/inject subset phù hợp: hỏi trình độ/điểm yếu/mục tiêu/hướng học hoặc Analysis/Review theo năng lực cá nhân. Generic knowledge/general analysis không bắt buộc Profile/Memory. Giữ context budget, quyền kiểm soát dữ liệu hiện hữu, không bắt buộc UI Memory mới.
- G2-P3/P4 bao gồm cả write/update/merge lifecycle bền vững và selective retrieval; G2-P6 phải kiểm DB persistence, cross-conversation, restart, correction/forget và generic exclusion. Provider-dependent usefulness vẫn pending nếu chưa có quyền LIVE.

**Lựa chọn nhỏ nhất:** Profile hiện hữu lưu điều người học xác nhận; Learning giữ truth; lưu observations/summaries chọn lọc cùng source/revision trong AI owner storage hiện có hoặc extension tối thiểu khi storage chưa đủ. Không transcript embedding, memory server, cron model summarizer hoặc inferred-mastery database.

| Loại thông tin | Cách sử dụng / cập nhật |
|---|---|
| `LEARNER_CONFIRMED` | Goal, background, self-assessed level, interests, style, availability trong Profile V2. Giữ nhãn tự khai; sửa/thay thế qua existing batch SET/FORGET + expected revision + explicit confirmation. Không AI tự ghi đè. |
| `AI_DERIVED` | Summary/feedback/quan sát có source conversation/session/artifact ID, revision/hash, thời điểm và limitations. Chỉ gợi ý “cần luyện thêm ở phiên này”, không khẳng định năng lực bền vững từ một câu sai. Không giả thành LEARNER_CONFIRMED hoặc verified grade. |
| `LEARNING_EVIDENCE` | Owner projection từ evidence thật, có source type/id, policy/version, freshness và claim/evidence level. Phân biệt deterministic practice/review, self-report và verified evidence. “Chưa có bằng chứng” khác “không biết”; completion không là mastery. |

**Selective context contract — cập nhật theo PO amendment, kiểm thử theo từng boundary:**

1. Thêm policy deterministic trong `unified-context.ts`, thí dụ `selectPersonalizationScope(input): { intent, profileKeys, evidenceKinds, topicRefs }`. Intent gồm NONE, PROFILE_READ, LEVEL_OR_GAPS, NEXT_LEARNING, PERSONALIZED_ANALYSIS, PERSONALIZED_REVIEW. Dùng current request + nguồn/continuation đã xác minh; “ôn tập” chung không tự là “ôn điểm yếu của tôi”. Không dùng một regex đại từ “tôi” làm authorization; ambiguous thì hỏi lại, không đọc rộng. Reuse retrieval-purpose hiện hữu nhưng không nhập hai khái niệm làm một.
2. NONE: giải thích khái niệm, phân tích Roadmap tổng quát hoặc chat thường không thêm Profile/evidence cá nhân. PROFILE_READ/learning status đã có local answer giữ không provider call. Intent cá nhân hóa chỉ chọn field cần: next-learning dùng goal/self-level + evidence liên quan; Analysis theo mục tiêu dùng goal/background/self-level; Review điểm yếu dùng evidence cùng topic + timebox/style nếu phù hợp. Không inject đủ9field mặc định, không dùng profile goal lấn current request.
3. Packet versioned/additive gồm selection intent, selected preference refs và evidence refs với owner/source/revision/hash/expiry/origin/omissions; giữ decoder/validator của packet cũ. `assertPacketCurrent` phải xác minh **tập refs đã chọn**, không so với hash toàn Profile; sửa đồng bộ packet builder, read-follow-up, child handoff, working state và history inheritance. Những refs thừa kế cần để chứng minh quyền của context cũ vẫn phải revalidate, dù current intent NONE. Không biến “không chọn Profile mới” thành bỏ privacy checks hoặc mang dữ liệu cũ qua GENERAL route.
4. Cross-conversation discovery đọc Memory đã materialize trong AI owner DB với actor, topic, source revision/hash, source conversation còn quyền và expiry; không quét transcript hoặc dựng Memory tạm thay storage. Khi đọc thêm artifact đầy đủ, giữ existing conversation-bound reader/packet/rights checks. Không public search endpoint hoặc nới reader thành đọc mọi ID. Ceilings: tối đa10 summaries,20 evidence refs,2.000 input tokens personalization, nằm **trong** effective context bound task/route; implementation có thể chọn subset nhỏ hơn. Ưu tiên explicit topic và nguồn có authority; giữ mandatory constraints/negation và budget omissions.
5. Bổ sung read-only Learning-owner projection hẹp cho evidence khi intent cần, qua existing AI→Learning signed/internal client, không AI query DB Learning. Đề xuất interface `readLearnerEvidence(actor, { topicRefs, purposes, limit<=20 }, signal)` trả source IDs/version, origin/evidence level, observedAt, current/superseded và safe topic observations. Không gửi đáp án/key/rationale chưa release, raw submission/PII hoặc Course premium body. Chỉ dùng source còn thuộc canonical model và actor có quyền; nguồn cũ thiếu mapping thì omit có lý do, không khôi phục GoalPack hoặc tạo mastery từ summary.
6. Dedupe bằng source identity + topic + revision, không bằng chuỗi AI tự viết. New evidence supersedes chỉ projection hiện hành; giữ immutable attempt/history. Source bị sửa/xóa/revoke/expire hoặc conversation bị xóa thì note dẫn xuất mất hiệu lực trên read/cache/child/history; không “trí nhớ tóm tắt” phục hồi nguồn đã quên. Conflict tự khai vs evidence trình bày riêng, không âm thầm ghi đè Profile.
7. Profile tiếp tục chỉ SET sau confirmation. Conversation Memory chủ động chọn tối đa3 thông tin giáo dục dài hạn trên existing Main response, exact short source quote và origin extraction riêng; không ghi đè Profile hoặc coi self-report là verified evidence. Study completion lưu formative observations theo topic. Dùng chung bảng Memory nhỏ trong AI DB với source turn/session, revision/hash/expiry, deduplication/correction/supersession và source-delete forget. Không trích mọi turn, không lưu transcript, chain-of-thought, suy luận nhạy cảm hoặc đặc điểm nhất thời; không thêm provider call riêng.
8. Main, Analyst, Coach và recommendation dùng cùng selector/projection budget. Source profile đủ đọc chưa chắc đủ export: chỉ gửi khi current consent/purpose/dataClass/approved profile cho phép. Evidence classes mới cần typed allowlist/disclosure/privacy review trước gửi; không mặc định quyền OWNER_SCOPED_READ hiện tại bao phủ mọi grade/attempt. Thiếu quyền thì answer phần public hoặc yêu cầu quyền đúng scope, không đổi model/route hoặc che thành unavailable.
9. Forget/correction vẫn dùng controls hiện có; thêm summary ngắn trong AI Profile nếu hữu ích, kèm provenance và đường xóa source tương ứng. Xóa Profile không mặc nhiên xóa conversation/evidence owner; phải mô tả đúng scope, không hứa xóa dữ liệu học/receipt. Quyền xóa derived note phải có đường thật trước khi tự lưu note mới. Recheck ngay trước send và delivery; sau SENT không thu hồi payload đã gửi, vẫn giữ settlement/UNKNOWN, fence future reuse.

**Trade-off:** durable selected observations thêm một bảng nhỏ nhưng thực sự sống qua conversation/restart, được revalidate theo nguồn trên mỗi reuse. Hợp nhất khi đọc không thay thế việc ghi bền vững. Không lưu inferred traits độc lập với nguồn hoặc dùng `AiLearnerPreference` có origin bắt buộc xác nhận để chứa suy luận; thiếu mapping/quyền owner evidence thì omit có lý do.

### 11.5 Background tasks và concurrent conversations — điều tra trước sửa

**Chưa kết luận root cause duy nhất.** Source có actor-wide serialization, shared provider capacity và error mapping thô; detached Analyst lại có đường tách khỏi Main. Phải phân biệt các mốc trước/sau delegation và đường Review thay vì mặc định một global busy flag.

| Lớp / giả thuyết | Evidence cần lấy sau approval, không inference trong lượt plan | Quyết định tối thiểu nếu xác nhận |
|---|---|---|
| UI state/guard | Khi đổi A→B: selected conversation/epoch, busy/pending/commandLock/composer disabled; submit B có thực sự POST không? | Chỉ tách transient UI/pending theo conversation; giữ pending-submit/lost ACK, draft và stale response fences. Sidebar/new conversation không bị khóa vì background child ở A. |
| Admission / Main turn | A CompanionTurn QUEUED/RUNNING hay COMPLETED? A UnifiedRun/child/session trạng thái nào khi B bị BUSY? Kiểm request ID và timestamps gốc. | Nếu serialization vượt phạm vi gây lỗi: cho read-only chat ở conversation khác vào trong capacity hiện có; giữ một Main turn mỗi conversation/revision. Không bỏ guard trước khi chứng minh nó là blocker. |
| Worker / queue | Claim/defer reason, slot/lease lane, actor filter, active interactive vs background permits. Analyst đã ở RESEARCH hay vẫn pre-delegation/handoff? | Sửa đúng eligibility/claim liên quan cùng actor nhưng khác conversation cho read-only Main; không mở Owner mutation song song hoặc giảm lease/CAS/fence. Nộp được request mà worker vẫn loại owner không là fix hoàn chỉnh. |
| CPM / account | Actual available account concurrency, RPM/TPM/cooldown, reservation/HOLD/UNKNOWN, route/purpose eligibility tại thời điểm B. Worker spare slot không chứng minh provider spare capacity. | Giữ limits và policy; phân biệt capacity wait với hard unavailable. Không đổi provider/model hoặc tăng cap, hidden retry, fake settlement hay reset accounting. |
| Status/error projection | Stable reason từ admission/CPM → BFF → UI có bị gộp `BUSY`, CAPACITY_WAIT,503 hay mất retry hint? | Safe Vietnamese mapping: chờ capacity, request cùng conversation đang chạy, consent cần xem lại, hoặc capability thật không khả dụng. Diagnostics ID/reason hạn chế quyền, không raw provider/service/config. |

**Known-not-sent khác uncertainty:** phải xử lý riêng đường preflight CAPACITY_WAIT nêu ở bảng source. Dùng typed admission result/certainty được CPM chứng minh tại chính invocation, không suy NOT_SENT từ HTTP429/503 hoặc thiếu response. Pattern child hiện có (`test/unified-ai/child-lifecycle.runtime.test.ts:171–216`) giữ allocation RESERVED khi defer, rồi resume cùng request; đây là hướng reuse cho Main/Coach, không bằng chứng Main đã hỗ trợ. Không chỉ thêm CAPACITY_WAIT vào allowlist rồi retry: `reserveInference` idempotent trả prior step, CPM binding yêu cầu RESERVED; settle NOT_SENT rồi gửi lại không tự hợp lệ. Cần transition wait/resume có CAS, giữ cùng run/turn/logicalStep/request, immutable input snapshot và reservation, deadline/consent/epoch hiện hành; không chạy lại những reasoning steps đã SETTLED hoặc tạo call mới để thay task cũ. Chỉ defer khi có authoritative proof chưa dispatch; mọi SENT/UNKNOWN/ledger-read-failure vẫn theo recovery gốc. Sửa áp dụng future invocations, không bulk đổi UNKNOWN lịch sử.

**Reproduction protocol:** trên cùng Development stack đã xác minh đúng target, dùng actor fixture hợp lệ và fresh conversation A/B. Thu correlation IDs, trạng thái authoritative/leases/attempts và thời gian, không raw prompt/personal data trong logs. Thử (a) B trước A delegation ACK, (b) B sau A child RUNNING, (c) pending Coach response vs Coach chờ learner, (d) khác conversation vs cùng conversation, (e) spare capacity vs thực sự đầy. Reconnect/reload và cancel A rồi đọc lại đúng task. Không dùng task cũ, bật worker quét history hoặc gọi lại UNKNOWN để tái hiện. Provider-off fault/unit evidence hỗ trợ xác định guard, không được gọi là real-provider PASS.

**Hợp đồng trải nghiệm đề xuất:** read-only chat B có thể chạy khi A phân tích/ôn tập đang xử lý và cả worker/CPM còn capacity. Hai task nền ở hai conversation chỉ được chạy đồng thời nếu existing per-run/per-account/per-lane limits cho phép; `activeChildren=1` mỗi run vẫn giữ. Nếu thiếu slot, giữ draft hoặc task QUEUED/deferred theo lifecycle hiện có, có nhãn chờ/hủy đúng khả năng; không hứa accepted nếu chưa có durable admission. Preadmission reject hiển thị safe wait và chỉ retry explicit khi NOT_SENT được chứng minh; accepted work chỉ resume/defer cùng identity/budget/deadline. SENT/UNKNOWN và native operation không được replay/replacement.

### 11.6 Implementation phases đã được PO phê duyệt

Mỗi task theo chu kỳ: thêm regression quan trọng → chạy thấy RED đúng nguyên nhân → sửa nhỏ nhất → targeted GREEN → browser/real dependency verification phù hợp → review độc lập. Tiếp tục tự chủ qua các phase thường lệ; commit chỉ khi PO yêu cầu riêng. Dùng §11 làm implementation plan/ledger duy nhất theo yêu cầu PO, không tạo Master Plan song song.

**G2-P0 — Baseline và tái hiện A/B, risk cao trước mọi sửa concurrency.**

- [ ] Kiểm checkout/runtime/source version, owner targets, active jobs và scope trước start; không auto-dispatch historical jobs. Xác định actor/case, privacy, data cleanup và quyền provider LIVE riêng trước inference.
- [ ] Thực hiện protocol §11.5; đưa actual failing layer/reason vào checkpoint, tách confirmed defect, intentional capacity và chưa rõ. Tests hồi quy dùng cùng path bị lỗi, không hạ limit cho PASS. Nếu chưa có LIVE quyền, hoàn tất source/fault tests độc lập và giữ runtime assertion pending.
- [ ] Chốt không đổi route/model, native-effect guard, scope of source/data export, retention và existing hard caps. Deliverable là root-cause decision có IDs/status/reason an toàn, không giả định nâng concurrency.

**G2-P1 — Sidebar chỉ conversation, kết quả vẫn reachable, indicator đúng state; risk thấp/trung bình.**

- [ ] Files: `apps/web-client/src/components/roadmap/personal/operator/{unified-workspace-projections.tsx,agent-workspace.tsx,agent-workspace-sidebar.tsx,use-companion-session.ts}`; `services/ai-service/src/learning-companion/unified-workspace.service.ts`; `packages/types/src/unified-ai.ts`; `apps/web-client/src/lib/server/learning-companion-bff.ts`. Scope backend/type/BFF là opt-in activity projection §11.2, không status mutation/migration hoặc redesign activity API.
- [ ] Interface: sidebar query `kind=CONVERSATION&includeActivity=true`, `activityByConversation` actor-scoped từ durable turn/child/pending-session aggregate. Tasks/detail query và original IDs/openTarget giữ nguyên. Shared Workspace polling theo dõi đủ row/active IDs; absent/partial/stale read không suy IDLE.
- [ ] Extend `services/ai-service/test/unified-ai/unified-workspace.test.ts`, Web `src/lib/server/learning-companion-bff.test.ts`, `agent-workspace-isolation.test.tsx` và thêm colocated projection test nếu cần fake-clock/reconnect assertions. Giữ unfiltered history tests cũ; test sidebar một parent, mở lại mọi session/artifact, nhiều page, pending Coach khác idle ACTIVE, terminal/failed poll/actor switch và reduced motion.

**G2-P2 — Resize/expanded trên cùng panel; sau P1 để tránh thay state owner hai lần, risk thấp/trung bình.**

- [ ] Files: `apps/web-client/src/components/roadmap/personal/operator/{agent-workspace.tsx,unified-workspace-focus.tsx}`; layout helper colocated chỉ nếu clamp/focus handlers cần tách để đọc/test, không shared UI framework mới.
- [ ] Interface: parent-owned split ratio/layout mode, same focus component/key, callbacks resize/expand/restore; URL focus/reader/API không đổi. Không business POST khi đổi presentation.
- [ ] Extend `agent-workspace-navigation.test.tsx`/`agent-workspace-isolation.test.tsx`; real browser desktop1440/1280, tablet768/1024 và mobile390/375/320, keyboard/touch/pointercancel. Check review draft/stage/scroll và task vẫn hoạt động khi toggle/đổi conversation/reload; không hidden-key DOM leak.

**G2-P3 — Selective personalization và privacy compatibility trước mở thêm evidence; risk cao.**

- [ ] Files: `packages/types/src/unified-ai.ts`; `services/ai-service/src/learning-companion/{unified-context.ts,unified-companion.service.ts,study-session.service.ts,study-coach.ts}`; `services/ai-service/src/learning-research/knowledge-analyst.ts` chỉ điểm tiêu thụ packet. Không đổi orchestration/algorithm Analyst hoặc Study state machine.
- [ ] Implement selector + additive/versioned packet selection/ref validator theo §11.4. Giữ local PROFILE_READ, legacy packet/history decoder và transitive privacy lineage. Preference refs/current constraints/working state chỉ giữ phần hợp lệ, không subset rồi quên sửa validator/child assertions.
- [ ] Extend `packages/types/test/unified-ai.test.ts`, AI `test/unified-ai/{unified-context.test.ts,unified-companion.test.ts,study-session-service.test.ts}`. RED cases: generic request không inject Profile; personalized subset không false stale; selected field sửa/quên/expire bị chặn; unrelated field update không làm subset stale; inherited scoped history không leak qua NONE/GENERAL; child nhận đúng subset trong existing budget, không thêm provider call.

**G2-P4 — Evidence-based memory xuyên conversation; sau P3, risk cao ở data/export.**

- [ ] Files: `services/learning-service/src/modules/agent-owner/companion/companion-context.ts`, owner controller/client có đường read hiện hữu; `services/ai-service/src/learning-companion/{remote-companion-context.ts,unified-context.ts,unified-companion.service.ts,unified-workspace.service.ts}`; `services/ai-service/src/integrations/learning/remote-owner.client.ts`; `packages/types` cho projection/versioned evidence refs. Audit actual consumers trước thêm fields. Không schema/migration mặc định.
- [ ] Deliver projection signed/read-only §11.4, bounds và source lifecycle. Bổ sung bounded source-ref discovery trong `UnifiedWorkspaceService`, payload vẫn qua existing conversation-bound reader; không đưa revoked/deleted payload vào model. Profile proposal tận dụng existing form; không persist inferred trait mới khi chưa có correction/forget contract. Learning source bridge đi qua `agent-owner.service.ts`/`agent-owner.controller.ts` và existing remote owner client, không đổi trust boundary.
- [ ] Test owner/cross-actor/hidden answer release, topic mapping, no-evidence, formative vs mastery, source correction/supersession/expiry/delete và idempotency; tạo colocated `services/learning-service/src/modules/agent-owner/companion/companion-context.test.ts` nếu chưa có regression phù hợp, extend AI suites P3 và `test/unified-ai/unified-workspace.test.ts` cho cross-conversation lookup→same-reader validation. Model không tự thay grade/claim/evidence level; summary không override truth mới.
- [ ] Privacy/export allowlist và disclosure phải được review trước LIVE. Nếu current source không đủ owner proof cho một loại evidence, omit loại đó và ghi limitation cụ thể; không gọi toàn bộ P4 đã xong nếu acceptance cần nó.

**G2-P5 — Fix đúng root A/B + capacity UX; phụ thuộc P0, có thể làm song song P2/P3 khi không chạm cùng file; risk cao.**

- [ ] Files được sửa theo proven layer: `unified-companion.service.ts` admission, `companion.service.ts` claim, `learning-operator/jobs/background-job-claim.ts`/permit store, CPM/BFF safe reason projection và Web `use-companion-session.ts`/`companion-workspace-helpers.ts`. Không mặc định sửa tất cả files hoặc guard, không mở legacy/operator native concurrency.
- [ ] Interfaces giữ request/task IDs, actor+conversation, revision/lease/epoch, outbox delivery và accounting. Chỉ cho eligible read-only conversation B dùng slot sẵn có; Owner APPLY_QUEUED/VERIFYING và uncertain operation giữ serialization/recovery. Nếu actual blocker là provider limit chủ đích thì chỉ sửa wait/error UX, không claim đã tăng parallel execution.
- [ ] Kiểm và sửa typed preflight wait → reservation/turn/session transition theo §11.5 trong `services/ai-service/src/agent-core/unified-run.ts`, invocation và Coach catch nếu bị tác động. Test account cap=1: child A DISPATCHING → B Main nhận wait đúng certainty, không terminal UNKNOWN/UNAVAILABLE giả; slot mở → resume B đúng một dispatch, một settlement, không debit/refund hai lần. Thêm cancel/deadline/revoke khi wait và actual SENT/UNKNOWN không tự retry.
- [ ] Extend `services/ai-service/test/unified-ai/{unified-companion.test.ts,unified-run.test.ts,child-lifecycle.runtime.test.ts,study-session-service.test.ts}`, `test/learning-operator/jobs/{background-job-claim.test.ts,background-job-claim.database.test.ts,background-worker-permit.store.test.ts}`, `test/capabilities/ai-governance-admission.test.ts`; Web isolation tests và existing `tests/e2e/roadmap/agent-unified-workspace.spec.ts`. Tests database/Redis phải chạy dependency thật đã xác minh, synthetic chỉ chứng minh policy/fault.

**G2-P6 — Integration, browser và bàn giao; phụ thuộc P1–P5.**

- [ ] Chạy matrix §11.7, đúng Development targets/cùng stack, không reset/reseed/broad cleanup. No-provider browser tests cho resize/history/status; provider-dependent personalization/A/B chỉ khi PO cấp quyền LIVE phù hợp, bao gồm concurrency của chính ca đó. Không dùng allowance concurrency1 lịch sử để thử2 calls song song.
- [ ] Independent review: history reachability/state isolation, retention/delete/export, scoped history subset, cancellation/late settlement/UNKNOWN và Owner mutation serialization. Tách technical PASS khỏi model usefulness/PO product acceptance và Production readiness. Ghi commands/counts/skips/IDs, source/runtime version và limits vào §11.9.

### 11.7 Acceptance criteria và Review Focus

| ID / phase | Tiêu chí cụ thể và bằng chứng cần có |
|---|---|
| G2-H1 / P1 | Sidebar chỉ conversation chính, một row mỗi ID qua pagination/search/reload; không session/artifact/task row. Existing default history API vẫn trả activity hợp lệ; dữ liệu/tiến độ không bị xóa hoặc migrate. |
| G2-H2 / P1 | Từ conversation mở lại session/result cũ ngoài recent window; deep-link/back/forward/refresh đúng parent/actor. Legacy orphan có đường reachable, invalid/cross-actor không lộ tồn tại. |
| G2-H3 / P1 | A xử lý → sang B vẫn thấy viền A; nhiều task thì aggregate; complete/fail/cancel dừng sau authoritative refresh (mục tiêu trong5s khi visible và reads thành công). Coach chờ learner không spin. Khi offline/read lỗi hiện unknown/last-known, không false idle; reduced motion không animate. |
| G2-W1 / P2 | Drag/keyboard resize clamp đúng minimum; pointercancel không mắc kẹt, separators có name/value/focus. Vùng nhỏ tự detail-only, document không overflow; code/table scroll nội bộ. |
| G2-W2 / P2 | Expand/restore/mobile back giữ conversation/session/artifact/task identity, answer draft/stage/attempts và tiến độ. Không thêm start/respond/provider POST, không remount gây mất state; không che composer/controls hoặc phá modal focus. |
| G2-M1 / P3 | Generic definition/general Roadmap analysis không inject Profile/evidence hoặc kéo nguồn cá nhân mới; personalized goals/gaps/next-learning/analysis/review chỉ có relevant subset. Local profile read vẫn0provider call; không thêm call chỉ để quyết định personalization. |
| G2-M2 / P3–4 | Packet/model output phân biệt confirmed self-report, AI-derived formative note và owner evidence; không coi một câu sai/completion/progress là mastery. Thiếu evidence nói rõ, current request thắng profile, không invent aptitude/strength/gap. |
| G2-M3 / P3–4 | Query lại ở conversation mới dùng được source hợp lệ từ lịch sử học/review trước, không copy toàn transcript. Dedupe/source supersession/bounds2.000tokens–10summaries–20refs có assertions; không tự lưu traits nhạy cảm/nhất thời. |
| G2-M4 / P3–4 | Update/forget/revoke/expiry/delete source chặn reuse ở Main/children/history/cache/delivery; unrelated field update không invalid selected subset. Cross-account không đọc được dữ liệu; legacy validators vẫn an toàn. Không xóa grades/receipts/accounting hoặc hứa thu hồi dữ liệu đã SENT. |
| G2-C1 / P0,P5–6 | A child thực sự đang xử lý, B read-only chat được admit/complete khi worker **và** CPM đủ capacity; A tiếp tục và kết quả về đúng A. Test thêm trước delegation/Coach pending/idle, cùng vs khác conversation, đổi nhanh A↔B. Ghi timeline thực chứ không suy từ spinner/HTTP202. |
| G2-C2 / P5–6 | Khi đầy capacity, accurate queued/defer hoặc safe preadmission wait, draft/IDs/deadlines giữ; không generic AI unavailable cho limit đơn thuần. Không tăng caps/đổi model/disable provider; nhiều background tasks chỉ trong existing limits. |
| G2-C3 / P5–6 | Cancel đúng A không cancel B; reload/reconnect/late response không duplicate send/result, owner/revision/epoch vẫn đúng. UNKNOWN giữ original accounting/reservation; Owner mutations/receipt safety không bị relax để mở chat concurrency. |

**Review Focus — năm rủi ro cần kiểm ngoài happy path:** (1) nhiều page/task hoặc poll failure làm mất viền sai — P1/H3; (2) toggle layout lúc đang gõ câu trả lời hoặc modal mở — P2/W2; (3) subset refs hợp lệ nhưng history thừa kế đã bị quên — P3/M4; (4) evidence formative/tự khai bị diễn giải thành mastery — P4/M2; (5) A đã detached nhưng B bị shared-account limit, hoặc B chứa Owner action — P0/P5/C1–C3. Mỗi rủi ro có regression riêng trước sửa, không chỉ build/typecheck.

### 11.8 Commands dự kiến và giới hạn nghiệm thu

Các lệnh sau là **kế hoạch**, chưa chạy trong task tài liệu. Chọn suites bị tác động trước; không rerun toàn AI/LIVE campaign để lấy số test lớn.

```powershell
# Source/contract regressions, không provider thật:
pnpm --filter @lms/types exec vitest run test/unified-ai.test.ts test/learning-companion.test.ts
pnpm --filter @lms/ai-service exec vitest run test/unified-ai/unified-context.test.ts test/unified-ai/unified-companion.test.ts test/unified-ai/unified-workspace.test.ts test/unified-ai/study-session-service.test.ts
pnpm --filter web-client exec vitest run src/components/roadmap/personal/operator/agent-workspace-isolation.test.tsx src/components/roadmap/personal/operator/agent-workspace-navigation.test.tsx src/lib/server/learning-companion-bff.test.ts

# Sau xác minh đúng runtime Development và quyền thực thi tương ứng:
node scripts/assert-development-env.mjs --service ai --connect
node scripts/assert-development-env.mjs --service learning --connect
# Sau khi thêm owner-projection regression ở P4; dùng wrapper của package:
pnpm --filter @lms/learning-service test -- src/modules/agent-owner/companion/companion-context.test.ts
pnpm --filter web-client exec tsc --noEmit -p tsconfig.json
pnpm --filter @lms/types build
pnpm --filter @lms/ai-service build
pnpm --filter @lms/learning-service build
pnpm --filter web-client build
git diff --check
```

Claim/permit DB/Redis suites chỉ chạy bằng existing opt-in setup với dependency thật; đọc đầu từng test để chọn flags/fixtures chính xác, không đoán flag hoặc thay bằng in-memory. Browser MCP cho các journeys focus/sidebar/responsive; extend existing Playwright regression để bảo vệ state/concurrency. Trước chạy E2E đọc global setup/seed/provider paths, chọn case không mutation ngoài scope; không chạy nguyên file có LIVE case khi chưa được cấp quyền. Build/unit/GET200 không là functional-provider PASS; provider-dependent C1/M2 còn pending đến khi có finite approval phù hợp.

### 11.9 Research checkpoint, review và bàn giao

> Các bullet research bên dưới là checkpoint trước approval. Execution ledger hiện hành ở §11.10.

- Đã audit source/ADR/checkpoints theo ba nhánh độc lập: Workspace/history/panel; Profile/Memory/evidence; task/claim/CPM/concurrency. Parent đối chiếu lại delegate→COMPLETED turn và subset freshness để tránh đề xuất bỏ guard hoặc làm leak dữ liệu.
- Reviewer độc lập đọc plan và kiểm source nêu bốn điểm: tasks DTO thiếu Main/pending Coach; chưa có cross-conversation source discovery; preflight capacity bị classify UNKNOWN; các numeric ceilings chưa qualify. Đã sửa trực tiếp §§11.1–11.6: opt-in conversation activity, bounded source-ref lookup→existing reader, future-only certainty-safe wait/resume và ghi rõ engineering proposals. Đây là independent **plan/source review**, không runtime/product PASS.
- Browser chỉ quan sát Guest login gate của Production và Local connection-refused; không authenticated send, provider LIVE, start worker, DB read/write, seed/reset hoặc artifact cleanup. Không diễn giải giới hạn này thành hệ thống AI bị tắt/hỏng hoặc PO phải đăng nhập để hoàn thành plan.
- Outstanding evidence cho implementation: exact failure A/B/timeline/capacity, actual Development responsive/focus và state recovery, owner evidence mapping/export scope, future model-output personalization. Những mục này nằm trong P0/P3–P6 với acceptance cụ thể; không là lý do mở thêm research subsystem.
- PO review toàn Group 02 trước implementation; provider LIVE cần quyền riêng, không kế thừa window đã đóng. Không cần phê duyệt riêng từng thao tác đọc/source test thông thường trong phase implementation đã được authorize, nhưng không vượt safety/data/provider boundaries.
- Document verification: đối chiếu với `git show HEAD:<file>` xác nhận nội dung Group 01 §§3–10 giữ nguyên; có đủ9 tiểu mục,7 phases,12 acceptance IDs và6 local document links mới tồn tại. `git diff --check` exit0. Không chạy unit/build/E2E trong task chỉ tài liệu, không claim lại các PASS lịch sử.
- Git cuối lượt: `binhdevk4`, HEAD `db747f81`, ahead origin1 từ baseline có sẵn; chỉ Master Plan này modified. Local `deploy` giữ `0bfc0c99`. Không commit/push/merge/deploy hoặc thay product source/config/schema/data. Group 02 chờ PO review, không tự chuyển implementation.

### 11.10 Approved implementation ledger — 11/12/2026

**Scope/authorization:** PO approve G2-P0–P6 và durable Memory amendment; dùng subagents độc lập cho Workspace, Memory và concurrency, parent tích hợp Learning owner/runtime/evidence. Master Plan này là spec/plan/ledger theo yêu cầu PO; không tạo Master Plan khác. `binhdevk4`, baseline HEAD `db747f81`, existing dirty §11 được giữ. Không commit/push/Production/SSRC/provider LIVE.

**PO working-method amendment trong lượt triển khai — 11/12/2026:** ưu tiên web desktop; responsive mobile tốt nhưng không bắt buộc. Matrix/acceptance mobile tại §§11.3,11.6–11.8 chuyển sang best effort, không chặn bàn giao desktop hoặc các phase Memory/concurrency. Giữ các sửa mobile đã làm; phần mobile khó/chưa kiểm chứng ghi backlog, không claim PASS. Standing rule được lưu tại `AGENT-POLICY.md#web-first-ui-priority--po-amendment-2026-12-11`. Accessibility/security/data safety trên web giữ nguyên.

**Pre-flight interfaces:** P1/P2 dùng optional history `includeActivity`/activity DTO; P3/P4 dùng optional versioned personalization packet và durable Memory trong AI owner DB; parent thêm optional `ResolvedCompanionContext.learningEvidence` qua existing owner context route, freshness hash bao gồm evidence. P5 chỉ chạm invoke/admission/claims, không ghi đè vùng Memory trong shared service. UI agent giữ BFF/layout, parent giữ browser E2E spec. Không thay routing/retrieval/account capacity/governance.

- P0: Docker Desktop ban đầu chưa chạy, không listener Web/AI. Đã khởi động lại Desktop và đúng existing `nexedu` containers (`nexedu-postgres`, Kafka, Kong), không tạo stack/DB thứ hai. Guard xác minh AI local `127.0.0.1:5433/nexedu_ai`, Catalog cùng host `/nexedu_catalog`; Learning `purple-silence-92746698/br-cool-wave-aomwg864/nexedu_learning`; Auth `square-violet-23854542/br-flat-night-a1du0npf/nexedu_auth`. E2E global setup xác minh đủ sáu owner targets. Chạy normal service launcher, AI `api` role, không start worker/dispatch historical jobs hoặc inference.
- P0/P5 root-cause source/fault investigation: Main reserve step trước CPM preflight; catch hiện settle mọi lỗi thành UNKNOWN dù typed `CAPACITY_WAIT` xảy ra trước createRequest/dispatch. Outer catch còn có thể đổi NOT_SENT reason thành UNAVAILABLE. Actor-wide interactive serialization cũng có thật, nhưng detached Analyst đã hoàn tất Main turn; chưa gán symptom PO cho một guard duy nhất. Runtime A/B provider timeline còn pending quyền LIVE riêng; không regrade/replay historical UNKNOWN.
- P4 parent Learning projection: optional bounded20 evidence refs, exact canonical Item ID↔skillKey; chỉ ACTIVE+verified mastery và deterministic review đúng current itemVersion. Không raw answers/rubric payload, không suy completion/progress/review thành mastery. Owner context giữ LOCAL_ONLY; freshness hash thay khi correction/supersession thay dữ liệu. RED3 trước source; GREEN unit3 và real Development DB rollback fixture1 (`pnpm --filter @lms/learning-service test -- src/modules/agent-owner/companion/companion-context.test.ts`, `RUN_DATABASE_TESTS=true`:4/4, exit0). Fixture dùng unique user/source IDs, rollback toàn transaction; không giữ business fixture hoặc xóa history.
- Types evidence contract: `pnpm --filter @lms/types exec vitest run test/learning-companion.test.ts`31/31 exit0; deterministic observation không được gắn claimLevel/mastery hoặc raw answer.
- P4 selective owner-read refinement: thêm opt-in `includeLearningEvidence` trên signed context request và resolver4th options; default false giữ generic/legacy read và freshness hash cũ. Regression default request đọc evidence đã RED, sau sửa GREEN4/4 kể cả real DB. `test/integrations/learning/remote-owner.client.test.ts`16/16 exit0; types `learning-companion`+`ai-owner`45/45 exit0; Learning build exit0. Owner projection chỉ đọc exact topic, không mở broad knowledge-state scan.
- P4 schema: `prisma:migrate:status` chỉ thấy một migration mới pending, `20261211190000_ai_learner_memory`; `pnpm --filter @lms/ai-service prisma:migrate:deploy` exit0 trên đúng `127.0.0.1:5433/nexedu_ai`. Migration chỉ CREATE bảng/index/composite FK tới owner+conversation+StudySession; không sửa/xóa dữ liệu cũ. Không chỉnh migration đã apply; mọi schema correction tiếp theo phải forward migration. Prisma client đã generate; AI vẫn API role.
- P1/P2 baseline browser: extend existing `tests/e2e/roadmap/agent-unified-workspace.spec.ts`, authenticated stable Development Learner, read existing persisted artifact, zero POST start/respond/turns/confirm/research. `E2E_G2_SCREENSHOT_PHASE=before ... --grep 'Group 02 workspace responsive evidence'`:1/1 exit0, chờ hydration/content/history thực. Ảnh trước sửa: [desktop1440](../../.tmp/product-completion/group02/before-1440.png), [mobile390](../../.tmp/product-completion/group02/before-390.png), [mobile320](../../.tmp/product-completion/group02/before-320.png). Đây là UI readback evidence, không provider hoặc concurrency PASS.

**Đang thực hiện:** P1/P2 source/UI và regressions; P3/P4 durable Memory lifecycle/selective packet; P5 certainty-safe wait/concurrent read-only admission. P6 integration/build/restart/browser after/final independent review chưa hoàn tất. Checkbox phase chỉ đóng khi có đúng evidence; provider-dependent C1/M2 vẫn pending quyền LIVE.

#### Implementation checkpoint — continuation

- P1/P2 source: sidebar chỉ query `CONVERSATION`, opt-in activity xuyên Web BFF → Kong → Learning façade → AI. Façade strict schema từng gây400 cho flag mới đã được sửa và regression. Activity aggregate raw Main/child/pending Coach; poll3s active/error,20s idle; task drawer có archive phân trang riêng cho Study sessions, artifacts và orphan Operator. Resize native Pointer Events/keyboard, clamp320px Chat/360px panel, expanded cùng mounted panel; mobile closed sidebar không còn dải48px phủ reader. Desktop là gate chính theo amendment.
- Verification mới: Web24files225/225; AI15files279passed/9skipped (17files, gồm2DB opt-in skipped); types3files62/62; Learning owner3files9/9 gồm DB rollback. Web TypeScript và AI/types build exit0. Web optimized build exit0 (không deploy). Đây là source/unit/build evidence, không provider PASS.
- Real DB AI: `RUN_DATABASE_TESTS=true` qua AI owner wrapper, `study-memory.database` + `background-job-claim.database`:17passed/2skipped,2files,exit0. Bao gồm same-owner Study A đang chạy, Main B claim slot2; capacity preflight defer giữ cùng turn/run/request/outbox/reservation; Memory ghi/replay không đổi revision/correction/source lifecycle/cross-conversation/new Node process readback. Một Research fixture cũ dùng Gemini consent và mặc định chỉ một outstanding task đã fail; sửa fixture lấy consent hiện hành và assert queued second không chiếm slot. Không đổi production limits/provider/guards.
- Browser no-provider: authenticated Development qua Web/Kong/owners/DB; drawer→persisted result, Home/End/Arrow resize, pointercancel, same DOM heading/composer/URL qua expand/restore. `after`1/1 exit0. Existing artifacts có cái EXPIRED/tombstoned từ trước lượt;8record còn AVAILABLE trong DB bị source PACKET revalidation withheld. Không bỏ guard/đổi dữ liệu cũ để lấy PASS. Fixture reader tổng hợp được ghi nhãn rõ, tạo conversation qua owner route, source rows trên AI runtime role, cleanup exact IDs trong finally; screenshot không phải model usefulness/provider evidence.
- Screenshots: [desktop split](../../.tmp/product-completion/group02/after-1440.png), [desktop expanded](../../.tmp/product-completion/group02/after-expanded-1440.png), [mobile best effort390](../../.tmp/product-completion/group02/after-390.png), [320](../../.tmp/product-completion/group02/after-320.png). Before screenshots ở bullet trên; content trước/sau khác nhau, không coi là một scientific comparison.
- Independent review phát hiện: actor change có thể render state sidebar cũ trước passive effect; cancel khi CAPACITY_WAIT chưa terminalize unified run/reservation; Item ID không đồng nghĩa Learning `skillKey`, nên exact equality cũ không phải topic mapping hợp lệ. Đang sửa hai defect đầu bằng regressions. Owner evidence projection phải omit khi chưa có mapping nguồn tường minh, không fuzzy-match hoặc suy mastery; limitation này không được gọi verified evidence PASS.
- Memory scope review: completed Study observations bền vững đã có nhưng chưa chủ động lưu thông tin conversation thông thường. Đang bổ sung optional structured candidates trên existing Main answer, source quote exact span, bounded educational kinds, source turn provenance và same Memory table bằng forward migration tối thiểu; không ghi đè Profile đã xác nhận hoặc thêm provider call. Chưa đánh dấu P3/P4 complete trước khi write/read/forget/privacy tests và review phần bổ sung xong.
- Defensive runtime fix: Next.js16 development Server Function logging mặc định in arguments có thể chứa mật khẩu/learner data; dùng native `logging.serverFunctions=false`, giữ request diagnostics an toàn. Không chép raw credentials vào evidence; log tạm đã redact. Không thay auth behavior hay credentials.

#### Memory lifecycle đã triển khai và kiểm chứng

- Hai nguồn cùng bảng `AiLearnerMemory`: completed deterministic Review lưu tối đa10 formative topic observations; Main V2 có thể trả tối đa3 educational self-report candidates trong **lần inference hiện có**. Không call riêng để extract Memory. `conversation-memory.ts` chỉ chấp nhận exact quote tối đa240 ký tự trong input hiện tại, explicit self-report phù hợp kind; chặn contact/credential/sensitive/instruction patterns và yêu cầu “đừng lưu”. Không sao chép transcript, không ghi đè `AiLearnerPreference`, không suy tự khai thành verified mastery.
- Main chuyển candidates qua `UnifiedTurnOutcome` → existing `CompanionService.finish`; ghi cùng transaction sau fenced final turn update, source revision bằng final committed revision. Study ghi cùng completed-session transaction. Composite FK giữ owner/conversation/source binding, source XOR session/turn; source hash, revision, acceptedAt/observedAt, expiry lưu provenance. Forward migration thứ ba `20261211210000_ai_conversation_learner_memory` đã apply đúng Development; migration đã apply giữ immutable. Migration runtime grant thứ hai chỉ cấp quyền bảng Memory cho existing restricted AI runtime role.
- Conversation notes merge theo owner+opaque kind/topic key, serialized bằng existing PostgreSQL transaction/advisory lock; update từ nguồn mới hơn, explicit correction mới supersede topic cũ, stale replay không khôi phục tombstone. Study update theo source/topic, topics bị loại được tombstone. Persisted topic/dedup/supersession keys dùng hash; forget/expiry xóa observation và readable topic, giữ opaque fence. Memory retention không vượt payload expiry của nguồn, tối đa365 ngày; source delete/revoke/expiry chặn reuse, source conversation delete là đường forget hiện hữu. Profile SET/FORGET vẫn chỉ áp dụng các trường Profile đã xác nhận; không hứa xóa Learning evidence/accounting.
- Packet chỉ đọc Memory khi selective scope phù hợp và route consent cho phép OWNER_SCOPED_READ. Filter theo kind của intent và topic, latest per topic, tối đa5 observations từ bounded50 rows; generic request không query/inject Memory. Packet refs có đúng một sourceSessionId/sourceTurnId, hash/revision/expiry; revalidate current owner/source/conversation trước sử dụng. Local “Bạn nhớ gì về tôi?” đọc Profile và bounded source-labeled notes với0 inference call. Câu trả lời phân biệt AI-derived self-report, formative result và Profile confirmed.
- Database acceptance bổ sung: `study-memory.database.test.ts`3/3,0skipped trên guarded AI PostgreSQL. Bao gồm write/idempotency/update/correction/supersession/cross-conversation, composite-FK negative write, expiry, forget/non-resurrection, actual fresh Node process readback và **real `finish` transaction bridge** (final turn revision5/sourceRevision5, provider spies0calls). Fixture owners/IDs riêng, cleanup đúng scope; không provider request/accounting mới.
- Review Learning owner correction supersede checkpoint equality cũ: canonical Roadmap Item IDs **không có authoritative mapping sang Learning skillKey** trong schema hiện tại. Signed opt-in bridge giữ LOCAL_ONLY, trả explicit mapping omission; không gọi skill reader bằng Item IDs, không fuzzy-match hoặc giả verified evidence. Projection reader/contract có targeted tests, nhưng normal Roadmap→verified Learning evidence acceptance **còn pending mapping**, ghi backlog G2-B1; không dùng PASS của test helper để nhận bridge đã hoạt động.

#### Independent review fixes và evidence mới

- Review phát hiện actor switch có thể render sidebar state cũ: projection state gắn actor+generation, clear đồng bộ khi owner đổi, fence cả response và state updater. Review tiếp theo phát hiện active row trượt khỏi loaded-page window; đã giữ active IDs, scoped-refresh bằng history conversationId hiện hữu, giữ last-known state khi transient read lỗi và bỏ row khi lookup trả empty. Regression23/23 của state suite; Web targeted24files230tests passed. Không thêm endpoint/polling subsystem.
- Review Memory tìm thấy conversation notes trước đó được coi luôn relevant: đã bỏ shortcut đó, thêm intent-kind allowlist và topic filter; regression SQL Review loại unrelated Backend goal/SQL interest, general gaps loại goals. RED trên logic cũ, GREEN23/23 `unified-context.test.ts` trên logic mới.
- Fresh build: Types, AI, Learning và Web đều đã build exit0 sau source additions; Web build bắt được một test generic type lỗi sau actor fence, đã sửa explicit state type rồi build lại. AI targeted `.tmp/g2-ai-tests-verified.log`:17files passed,2files skipped;342tests passed,11skipped. Không tính skipped thành evidence; vẫn cần rerun các checks chịu ảnh hưởng sau final capacity-expiry correction.
- Browser guarded Development sau sửa: `.tmp/g2-browser-current.log`2/2 (reader resize/keyboard/pointer cancel/expand-restore/state và sidebar A QUEUED→IDLE trong lúc B mở, reload giữ IDLE); `.tmp/g2-browser-review-current.log`1/1 cho active Review giữ answer draft qua expand/restore. Synthetic read-only fixtures được gắn nhãn rõ, exact-ID cleanup; không POST turn/start/respond/confirm/research hoặc provider dispatch.
- Ảnh retained cho PO: [trước desktop](../../.tmp/product-completion/group02/before-1440.png), [sau desktop](../../.tmp/product-completion/group02/after-1440.png), [expanded](../../.tmp/product-completion/group02/after-expanded-1440.png), [Review](../../.tmp/product-completion/group02/after-review-1440.png), [Review expanded](../../.tmp/product-completion/group02/after-review-expanded-1440.png), [background sidebar](../../.tmp/product-completion/group02/after-sidebar-background-1440.png). Mobile best effort [trước390](../../.tmp/product-completion/group02/before-390.png), [sau390](../../.tmp/product-completion/group02/after-390.png), [trước320](../../.tmp/product-completion/group02/before-320.png), [sau320](../../.tmp/product-completion/group02/after-320.png); tương tự before/after-review-{390,320}. Nội dung fixture trước/sau có thể khác; ảnh không chứng minh chất lượng provider.

**Còn kiểm cuối:** capacity-wait hết deadline hoặc source/consent stale phải terminalize known NOT_SENT đúng certainty thay vì đổi RESERVED thành UNKNOWN; explicit cancellation đã có shared proof/settlement và RED→GREEN trên DB. Final review, phase disposition và rerun evidence được cập nhật ngay dưới checkpoint này sau khi fix hoàn tất.

#### Checkpoint bàn giao kỹ thuật — Group 02

Checkpoint “còn kiểm cuối” trên đã có source fix và targeted regression: shared `UnifiedRunLedger.cancelQueuedRunIn` kiểm owner/turn/conversation, current run revision/epoch/generation khi RUNNING; kiểm CLAIMED outbox, deliveryRevision/targetRevision, bound lease/generation và CAPACITY_WAIT; chỉ settle RESERVED thành NOT_SENT khi providerAttemptId null và không có CPM request. Main internal catch, worker catch và Study final transaction đều dùng proof này. Source/consent stale sau RUNNING được giữ FAILED/NOT_SENT khi đủ proof; provider row/SENT/UNKNOWN vẫn giữ uncertainty và accounting. Không reconcile historical UNKNOWN.

Evidence cuối trong checkout `binhdevk4` (HEAD `db747f81`, working source chưa commit):

- AI targeted:19files passed/2skipped,351tests passed/11skipped (`.tmp/g2-ai-tests-final-verified.log`). Sau bổ sung helper regressions, capacity closure4files118tests passed (`.tmp/g2-capacity-closure.log`); Study source-revoke-after-RUNNING + ledger2files37tests passed (`.tmp/g2-study-closure.log`). AI build exit0 (`.tmp/g2-ai-build-closure.log`). Main source/consent failure regression có RED2 rồi GREEN2; helper tests xác nhận stale run fence bị từ chối và provider-row-present không release.
- Guarded AI PostgreSQL2files20passed/2skipped (`.tmp/g2-ai-db-final-verified.log`): Memory3cases gồm restart/finish, concurrency claims và cancel/accounting. Các skips là existing opt-in/runtime conditions; không tính vào PASS. Migration status bằng migration-target wrapper:17 migrations, up to date (`.tmp/g2-migrations-verified.log`); runtime role không có quyền đọc migration metadata, dùng đúng migration role cho status, không nới quyền runtime.
- Web24files230tests passed, optimized build exit0; Types3files63passed; Learning owner2files6passed trên guarded owner DB và build exit0. Permit/governance unit2files7passed; Redis permit integration chưa chạy trong checkpoint này, không claim distributed worker/provider concurrency acceptance.
- Browser sau final UI pagination fix2/2 (`.tmp/g2-browser-verified.log`), Review draft1/1 (`.tmp/g2-browser-review-current.log`); screenshot links ở trên. Desktop1440 và best-effort390/320 có ảnh; chưa bao phủ toàn matrix tablet/touch/browser. Group01 §§3–10 đối chiếu HEAD giữ nguyên. `git diff --check` exit0.

| Phase | Disposition thực tế |
|---|---|
| P0 | Isolation/source/fault root cause hoàn tất; original provider LIVE A/B timeline pending quyền riêng. |
| P1 | Sidebar conversation-only, archive reachability, durable activity, pagination/actor fencing đã implement và unit/browser verify. |
| P2 | Resize/expand/restore cùng mounted panel, draft/identity đã implement và desktop/browser verify; mobile best effort. |
| P3 | Selective Profile/Memory, additive source refs, freshness/privacy và generic exclusion đã implement, targeted tests pass. |
| P4 | Durable conversation + Review Memory đã implement và DB/restart verify; verified Learning bridge chưa đủ mapping, không nghiệm thu đầy đủ P4. |
| P5 | Read-only concurrent admission/claims, typed wait/resume/cancel/source-failure certainty đã sửa; provider-runtime completion C1 còn pending. |
| P6 | Unit/integration/build/browser/screenshots và independent reviews đã thực hiện. Final capacity patch được parent review/tests; independent re-review lần cuối chưa hoàn tất do subagent chạm usage limit. Không claim toàn Group02 acceptance PASS. |

Backlog/pending có giới hạn: **G2-B1** authoritative canonical Item→Learning skillKey mapping để mở verified evidence, hiện omit an toàn; **G2-B2** provider LIVE C1/M2 (A Deep Analysis/Review đang chạy, B hoàn tất khi có capacity, chất lượng personalization), cần quyền riêng; **G2-B3** archived AVAILABLE artifacts cũ có source packet bị reader revoke, chưa nới source freshness guards, cần điều tra owner provenance riêng; **G2-B4** full tablet/touch/mobile matrix và Redis/distributed worker acceptance chưa chạy, mobile không blocking theo amendment. Independent review đã sửa actor/pagination/selectivity defects; capacity cuối chưa có independent closure. Không commit/push/merge/redeploy, không Production/data/billing/provider route/limit change.

#### PO continuation — Final Completion & LIVE Verification

PO đã cấp quyền provider LIVE trên Development cho các acceptance còn lại Group02, không cần xin lại từng test. Amendment này supersede trạng thái thiếu quyền LIVE ở các checkpoint trước, không đổi provider policy/limits, không cấp Owner Apply/billing/Production. Thực hiện trực tiếp `binhdevk4`, một stack hiện hữu. Kế hoạch hữu hạn: lưu goal tự khai → conversation mới đọc lại/personalized next step → correction → generic exclusion; Deep Analysis A đồng thời Main B; Review A đồng thời Main B; kiểm source revalidation/forget và Redis permit integration. Chỉ dùng stable Development actor, input học tập tổng hợp, consent route hiện hành và existing task bounds/CPM journal; giữ usage/UNKNOWN lịch sử, không replay. Dừng ca liên quan khi quota/capacity/safety/UNKNOWN yêu cầu lookup; sửa defect rồi verify trong scope, không mở chiến dịch retry chất lượng hoặc đổi routing. Provider usage/actual request IDs và kết quả sẽ ghi tiếp sau thực thi.

Preflight lượt tiếp tục: AI target local5433/nexedu_ai, Learning owner target đã guard; authority ACTIVE/generation1/KAFKA. Read-only aggregate xác nhận không có outbox PENDING/RETRY_WAIT/CLAIMED/DELIVERED trước bật worker;2 historical UNKNOWN turns giữ nguyên. Không dùng dev profile Gemini cũ để ghi đè routing hiện hành.

**Final completion continuation — actual evidence/blocker:**

- Independent mapping review xác nhận `RoadmapItem`/canonical ref không có skillKey; Learning `MasteryEvidence`/`SpacedReviewItem` có key riêng, `RoadmapItemProgress` chỉ self-report. Không tạo mapping thiếu căn cứ. Learning guarded rollback test4/4, exit0; default3passed/1DBskipped. G2-B1 giữ limitation có căn cứ theo quyền PO, không cần subsystem/migration mapping mới.
- Independent final review phát hiện cross-conversation Memory nguồn consent cũ chưa được lọc. Đã thêm source conversation profileVersion/termsVersion bằng current run/packet ở cả local PROFILE_READ, retrieval và selected-ref revalidation. Targeted Main suite77/77, exit0; AI build exit0 (`.tmp/g2-source-consent-green.log`, `.tmp/g2-source-consent-build.log`). Baseline capacity/Study/Memory4files119tests pass (`.tmp/g2-final-review-tests.log`). Không đổi routing/consent policy; chỉ enforce source consent hiện hữu.
- Redis isolation blocker được chứng minh bằng private config comparison: root Production ENV, AI Production ENV và AI Development ENV cùng CACHE_REDIS_URL remote/default Redis DB. Production compose inject cùng target vào API/dispatcher/worker. Permit store key v1 fixed/global, v2 chỉ phân vùng bằng writerGeneration/capacityRevision, **không có environment namespace**. Không chạy integration/worker writes trên target chưa chứng minh isolation. Permit unit6/6 exit0; real Redis/distributed-worker/LIVE acceptance pending xác nhận endpoint thực tế Development-only hoặc cấu hình Development Redis hiện hữu từ owner. Không tự dựng thêm Redis/stack hoặc sửa production config để vượt blocker.
- Đã chuẩn bị opt-in `Group 02 LIVE durable conversation memory and selective personalization` trong existing E2E spec:6 turns qua owner Web/BFF cho write/cross-conversation/read/correction/generic request. Lượt đầu admit đúng201/202 nhưng dừng QUEUED vì worker giữ tắt chờ isolation; test timeout không được gọi provider failure. Conversation `46688a9a-39d0-4957-8159-a4e5e633bf76`, turn `d256f88e-c88a-4403-a611-cd4a1a82184d` đã owner-cancel thực qua BFF, browser regression1/1 xác nhận CANCELLED (`.tmp/g2-live-cancel-undispatched.log`). Không inference dispatch/provider usage mới từ ca này. Giữ cancelled turn/run/outbox audit;1PENDING outbox của cancelled target chờ normal transport stale ACK, không tự xóa journal/outbox để làm sạch.
- Một subagent broad search vô tình đưa credential vào tool output. Không lặp lại giá trị/không dùng/không đưa vào source hoặc ledger; đã thông báo PO. Credential response/rotation thuộc owner và cần quyền riêng. Không tự đổi credentials/security configuration.

Quyền provider LIVE đã có; blocker hiện tại là Redis isolation, không phải thiếu quyền từng test. LIVE Memory usefulness/Deep Analysis/Review/concurrent completion và Redis integration chưa PASS; không tái sử dụng UI synthetic evidence để thay. Câu hỏi owner isolation đã gửi, phần phụ thuộc giữ pending cho đến khi trả lời. Không commit/push/deploy/Production mutation.

Independent review closure lượt này: reviewer đã trace Main expiry qua outer worker catch và xác nhận không còn confirmed capacity-wait release race; consent-source defect đã sửa đủ3queries. Reviewer tìm thêm quote có tên cá nhân đi kèm goal vẫn được lưu. Đã reject identity-bearing excerpts (English/Vietnamese name/address/identity patterns), không tự cắt quote làm sai lời người học; regression2ví dụ trong1case RED rồi suite6/6 GREEN (`.tmp/g2-memory-identity-{red,green}.log`). Reviewer re-read xác nhận case đã đóng. Đây là targeted pattern protection, không tuyên bố comprehensive PII detection. Remaining functional acceptance vẫn blocked ở Redis/worker isolation như trên; không provider calls từ ca QUEUED đã cancel.

**PO Redis amendment:** PO xác nhận cho phép dùng chung Redis endpoint/keyspace hiện tại cho Development, tiếp tục Group02 LIVE mà không hỏi lại isolation. Blocker Redis ở checkpoint trước được gỡ theo authorization này; không đổi endpoint/policy/limits, không FLUSH hoặc xóa foreign permits. Chạy existing Redis fixtures với exact cleanup, sau đó existing dispatcher/worker trên cùng stack; giữ Production deployment và databases nguyên trạng.

**LIVE execution checkpoint sau Redis authorization:**

- Existing Redis integration6/6 exit0 (`.tmp/g2-redis-live.log`), gồm real Lua atomic cap/TTL/renew/release/reconnect. Chỉ disposable permit members và fixture namespaces, không FLUSH. Existing AI API+dispatcher+worker cùng guarded Development AI DB; provider routing vẫn `openai-compatible/deepseek-v4.1-flash`, không đổi credentials/model/limits.
- Memory LIVE6turns qua Web/BFF/Kong/worker (`.tmp/g2-live-memory-approved.log`,1/1): source conversation `6e5083eb-4905-49d0-9b2e-7f5acb09b923`; conversation mới `41d91a97-75ec-4215-8474-35404ed0c59d` đọc lại hai goal đã được ghi PostgreSQL. Local remember0provider; personalized answer dùng nguồn goal tự khai và nói rõ chưa xác minh năng lực. Correction `cf8c5472-dc49-4ede-945d-3262e06e7243` lưu goal mới nhưng **old goal còn active** do descriptive topic không bằng short supersedesTopic. Test lượt đầu chỉ assert có goal mới nên1/1 chưa chứng minh supersession; đang sửa production merge và tăng assertion bỏ exact old goal, không regrade PASS cũ thành correction PASS.
- Analysis A `e5e931db-6a04-446f-877e-6ad81147f03c` failed/SENT có authoritative usage: optional `memoryCandidates.0.topic` quá120ký tự làm toàn valid Main decision bị reject. Đã sửa provider normalizer: chỉ giữ max3 candidates parse hợp lệ, drop malformed optional notes, giữ strict validation answer/delegation; regressionRED rồi49/49 provider testsGREEN (`.tmp/g2-invalid-candidate-{red,green}.log`). Không retry original request hoặc sửa accounting; fresh task sau fix.
- Review A `48dbd526-97b5-47ec-b6cc-d20ce173aaa1` và Main B `8dddffe6-558f-4a32-ad2f-a4293ccd0036` cùng hoàn tất, Review mở QUESTION, nhưng chưa đạt concurrency: request A13:38:24.941–13:38:54.750Z, B13:39:01.374–13:39:10.972Z. Evidence `.tmp/g2-live-review-concurrency.log`1/1 chỉ chứng minh completion/isolation, không overlap. Root cause tiếp: Redis INTERACTIVE owner key/cap=1 vẫn actor-wide; Kafka same-partition awaited Main/Study execution cũng có thể serialize. Đang sửa permit scope/eligible execution theo existing DB-proven read-only conversation eligibility, giữ global/lane/native guards. E2E được bổ sung assertion actual provider time-interval overlap.
- Exact3Memory source conversations lượt đầu đã owner-delete qua Web API (`.tmp/g2-live-forget.log`1/1). Guarded DB readback xác nhận4notes có observation=null, topic='', tombstone; không xóa receipts/provider history. Generic request đã hoàn tất nhưng packet source bị scrub sau delete; fresh qualification sẽ assert exclusion trước forget. Readback evidence `.tmp/g2-live-readback.json` chứa exact requestIDs/tokens/timeline; checkpoint hiện8provider requests/attempts,69.074input/9.419output tokens đo thực (bao gồm failed/SENT Analysis), monetary cost theo CPM nullable, không giả0USD.

#### Final verification disposition sau LIVE fixes

- Memory qualification mới `.tmp/g2-live-memory-corrected.log`1/1: source `c10c4dd5-4ae5-4e37-a95e-6dee3cf576ea`, conversation tiếp `3c4d1585-2d7f-43b7-a2de-61af0bdd7872`, conversation kiểm tra `4aa14393-e05d-454c-bfa4-2213f457c0a0`. Goal frontend được sửa sang platform engineering; DB assertion xác nhận old goal tombstone và local recall không còn exact old statement. Generic SQL packet không có personalization/constraints; personalized request có source-bound memory refs. `.tmp/g2-live-restart-recall.log`1/1 xác nhận sau restart API/worker, conversation mới `19b3945c-9484-4e1c-8791-5619d1fa6c1c` vẫn đọc đúng goal sửa, answerOrigin LOCAL và NOT_SENT. Lưu ảnh [LIVE Memory](../../.tmp/product-completion/group02/live-memory-desktop.png).
- Supersession production fix: exact old span lấy từ lời correction VI/EN khi model trả descriptive metadata; chỉ unique match trong bounded50 active same-owner/same-kind notes mới supersede, ambiguous không đoán. Readable topic phải nằm trong quote hoặc lấy exact quote/new-topic span; không lưu model topic thiếu căn cứ. Fresh explicit declaration từ turn khác sau tombstone được ghi lại, stale replay không resurrect; common transaction vẫn supersede old goal trước revive. Health/identity excerpts bị reject theo bounded patterns. Final privacy/provider suites2files61tests pass (`.tmp/g2-completion-privacy.log`), Memory12cases. Hash keys chỉ là replay/dedup fingerprints, **không encryption**; dictionary inference từ DB snapshot là residual risk, không claim cryptographic erasure/comprehensive PII detection. Không thêm secret/HMAC subsystem ngoài scope.
- Redis/worker fix đã hoàn tất: eligible claimed read-only Unified Main/Study mới có conversation-scoped owner permit; member hash cũng bind conversation để wrong-scope renew/release không làm hỏng permit. Total/lane keys/caps không đổi; Operator/native/legacy giữ actor serialization và DB allocator guards. Kafka decouples đúng eligible jobs sau durable start, tự renew lease/permit, tracked handles gắn lease/generation, shutdown abort/drain; native jobs vẫn awaited. Unit91/91 + realRedis7/7, tsc0; independent reviewer không tìm high/medium defect ở worker path. Không tăng provider/account/lane/global limits.
- **Actual Review A/B overlap đạt**: Review A `86771ca1-5c6a-4740-90ae-941d59d803eb`, provider request `96496290-bafb-4227-a28c-f6eb217875ac`14:26:20.847–14:26:30.335Z; chat B `1a7fc23a-f936-4ba2-842b-58a7cbff61b9`, request `d4b74336-da25-4a74-9671-f283f53db796`14:26:22.897–14:26:27.881Z, B hoàn tất trước A. Cả hai turn COMPLETED, slots1/2, actual provider intervals overlap. Browser test `.tmp/g2-final-review-warm.log` failed ở assertion đòi RUNNING sau khi A đã xong; không gọi whole test PASS. Đã sửa assertion đối chiếu current durable lifecycle thay vì ép spinner. Các ảnh [Review background](../../.tmp/product-completion/group02/live-review-background.png), [Review ready](../../.tmp/product-completion/group02/live-review-ready.png). Earlier cold UI trace không overlap được giữ nguyên; không sửa CPM vì không có global provider-call lock lỗi.
- **Deep Analysis thực đã hoàn tất**: child `4d98fb65-f957-445d-a2b8-125709e4fd70`, conversation `8be38445-845c-4f97-a24e-fad2f2b23338`; artifact `116e0f8b-71a7-4127-b90e-c00a0acccd61` AVAILABLE, body9.842chars. Existing reader/source guards cho mở lại, browser expand/restore1/1 (`.tmp/g2-final-analysis-readback.log`). Ảnh [kết quả](../../.tmp/product-completion/group02/live-analysis-result.png), [expanded](../../.tmp/product-completion/group02/live-analysis-expanded.png), [B khi Analysis nền](../../.tmp/product-completion/group02/live-analysis-background.png). B `9bc6f539-87ed-45f5-9d78-290373eee835` COMPLETED trong ca Analysis; exact Analysis-vs-B provider overlap chưa được assert đầy đủ như Review. Một Main follow-up/capacity-resume `dc5f9326-12df-4bd1-99dc-5eda1129685e` FAILED/SOURCE_UNAVAILABLE/SENT trong cùng conversation; không retry/reset nó, actual child/original parent vẫn COMPLETED. Giữ limitation này để điều tra source freshness, không nới guards.
- Final guarded DB khi idle2files20passed/2skipped (`.tmp/g2-completion-idle-db.log`), AI buildexit0 (`.tmp/g2-completion-build.log`), diffcheck0. Run DB trước đó song song LIVE có3fail ở whole-table hash assertions do lượt LIVE thay đổi bảng; giữ failure evidence `.tmp/g2-completion-db.log`, rerun khi idlepass, không xóa data/hạ assertion. Existing Web build/unit/screenshots evidence giữ nguyên vì không đổi UI implementation ở lượt này; E2E helpers/qualification được bổ sung.
- Provider accounting snapshot exact request IDs/timestamps/tokens nằm trong `.tmp/g2-live-readback.json`:22requests/22attempts,179.375input/42.184output tokens measured tại checkpoint, mọi observedUsdMicros đều thiếu; **COST=MISSING**, không báo0USD. Bao gồm failed/SENT attempts, không refund/replay. Snapshot không phải toàn bộ lịch sử account, không billing/quota purchase/model change. Hai historical UNKNOWN giữ nguyên.

**Disposition:** P1/P2 desktop complete; P3 durable/selective Memory implementation + LIVE write/read/correction/restart/forget/generic exclusion verified; P4 completed cho conversation/Review Memory, verified Learning bridge vẫn safe omit do không có authoritative mapping (PO cho phép limitation). P5 concurrent Review+chat đã có actual overlap; Analysis result/background reachable verified, exact Analysis overlap và SOURCE_UNAVAILABLE follow-up còn partial. P6 independent Review→Fix→Verify đã thực hiện, evidence/screenshots/usage đầy đủ cho phần đã chạy; không claim toàn bộ acceptance matrix PASS. Backlog còn G2-B1 mapping, G2-B3 source freshness follow-up, targeted exact Analysis-overlap và full mobile/tablet best effort. Hash tombstones không bảo đảm chống dictionary attack từ DB backups. Không commit/push/deploy/merge/main/deploy branch/Production database changes.

#### Final completion — supplemental actual Analysis A/B evidence

Checkpoint partial Analysis concurrency phía trên được bổ sung bằng fresh task: child `8917591c-1e7d-4486-8675-4eab2b11ad81`, conversation A `e9e1f3a2-246b-4feb-a117-53376d332f3b` COMPLETED; Main B `7edd46c6-fca3-45e2-af20-040d4673dd61`/turn `649d05b6-e9f7-413e-b26f-496f9da13bea` COMPLETED. Actual child lifecycle14:31:15.543–14:33:53.448Z; B run14:31:18.567–14:31:33.464Z. Guarded PostgreSQL readback + assert xác nhận B bắt đầu và hoàn tất trong vòng đời A, kết quả về đúng từng conversation. Analyst đang xử lý background có giai đoạn retrieval/queue; provider inference riêng không chồng thời gian ở case này, không gán “provider overlap” cho nó. Review case ở trên vẫn có actual provider overlap. Đây đáp ứng mục tiêu người dùng tiếp tục chat trong khi Analysis/Review xử lý nền mà không đổi limits.

Browser `.tmp/g2-final-analysis-overlap.log` đã đi hết B completion, A completion, source-bound artifact reader và expand/restore, rồi failed ở assertion cũ yêu cầu hai inference intervals overlap. Không gọi nguyên test PASS; assertion đã sửa theo lifecycle phù hợp với Analysis, vẫn yêu cầu provider overlap cho Review. `.tmp/g2-live-readback.json` là durable evidence, parent đã chạy explicit interval assertions cho cả hai cases (PASS). Ca read-only mở artifact sau đó dùng exact child mới, không thêm provider call. Ảnh LIVE Analysis result/expanded/background đã refresh.

Final hardening: topic/source quote grounding, English changing/changed correction, và health-detail rejection có tests; `.tmp/g2-completion-privacy.log`2files61passed (Memory12 + provider49), AI buildexit0. Full worker/permit unit91pass + realRedis7pass như checkpoint trước. DB idle2files20pass/2skip; `git diff --check`0 và Group01§§3–10 unchanged. Whole-table snapshot DB tests không chạy đồng thời LIVE; earlier3hashfail khi LIVE thay đổi rows đã được ghi, idle rerun pass không sửa assertions.

Accounting snapshot mới nhất:26requests/26attempts,214.501input/69.277output tokens measured,26cost fields missing — **COST=MISSING**; giữ request IDs/failed/SENT/UNKNOWN và accounting, không gọi monetary zero. Hai historical UNKNOWN không đổi. Independent review đã xác nhận worker scoping/detach/renew/release/drain giữ global/lane/native invariants; các privacy cases được sửa và verify. Residual hash dictionary inference được công khai thay vì claim encryption; không bổ sung secret service.

**Final Group02 status:** implementation và Development technical/LIVE verification hoàn tất trong phạm vi có thể chứng minh, với limitations được giữ rõ: G2-B1 không có authoritative Learning mapping nên omit; G2-B3 Main follow-up SOURCE_UNAVAILABLE của Catalog freshness chưa xác định exact predicate, original Analysis và fresh Analysis đều hoàn tất; mobile/tablet toàn matrix best effort. Không claim mọi historical test hay human learning effectiveness PASS. Không mở SSRC, không subsystem mới/billing/provider routing/limits change, không commit/push/deploy/main/deploy branch/Production database changes.

### 11.11 Final Stabilization & Closure — 11/12/2026

**Scope/authorization:** PO yêu cầu đóng Group02 trực tiếp trên `binhdevk4`, sửa root cause G2-B3 và lỗi nhỏ có căn cứ, targeted tests + provider LIVE Development hiện hành; không feature/architecture mới, billing, SSRC, Owner Apply, commit/push, branch/worktree/stack mới hoặc Production. Giữ dirty work có sẵn và toàn bộ accounting/SENT/UNKNOWN.

**Implementation plan (inline, tiếp tục §11.10):**

- [x] Đối chiếu exact failed turn/run/reservation với Catalog thật; giữ nguyên historical operation.
- [x] Tái hiện race capacity-resume khi Analysis hoàn tất trong thời gian chờ; RED → sửa cùng shared Main path → GREEN. Phạm vi: `unified-companion.service.ts`, existing `unified-companion.test.ts`; callers/DTO/routes không đổi. Khôi phục cùng packet/history/read observations và logical step, giữ source/consent/owner/ledger guards.
- [x] Kiểm tra helper rebuild context; bổ sung regression giữ personalization provenance, sửa `unified-external-acquisition.ts` tối thiểu.
- [x] Targeted unit/type/build; LIVE Web/BFF/Kong/worker/provider follow-up sau Analysis và Review, durable readback + accounting. Không rerun toàn hệ thống hoặc replay historical SENT/UNKNOWN.
- [x] Review diff/remaining Group02 issues, ghi rõ trạng thái hoàn thành và limitations; đóng nhóm trong Master Plan này.

**Review focus:** history xuất hiện trong lúc chờ không được trộn vào reserved request; resume bước sau không replay bước SETTLED; nguồn revoke/expired vẫn fail closed; Memory provenance không mất sau READ; timeout/quota/UNKNOWN phải terminal hoặc bounded wait theo cơ chế hiện hữu.

**G2-B1 reassessment:** Learning owner hiện không có authoritative canonical Catalog Item ID → `skillKey` mapping. `readCompanionLearningEvidence` vẫn chỉ đọc exact owner keys, ACTIVE verified mastery/current deterministic review; My Roadmap projection ghi omission thay vì suy từ tên/title/progress. Không tạo bảng/ontology/bridge mới trong closure này.

#### Root cause và sửa lỗi

**G2-B3 — FIXED (capacity-resume context mismatch).** Guarded read-only AI/Catalog readback của turn `dc5f9326-12df-4bd1-99dc-5eda1129685e`, run `acaf704b-ff7b-4e71-af96-243310d2c4b1`: cả 6 Catalog passages vẫn exact-match fingerprint/locator/text/rights; full packet hiện revalidate được. CPM request `8abb4b85-4e99-4178-b705-a327de086235` đã SETTLED và trả quyết định READ hợp lệ. Không có bằng chứng Catalog content bị sửa; không nới freshness/rights guard hoặc tăng timeout để che lỗi.

Root cause tái hiện bằng regression: trong lúc Main chờ capacity, Analysis trước đó hoàn tất. Resume dựng history mới và `requiredSources` mới, sau đó khôi phục packet/messages đã reserve nhưng không khôi phục history dependency set/observations. READ bổ sung bằng chứng bị so với nguồn không thuộc reserved packet và trả SOURCE_UNAVAILABLE. Đồng thời vòng lặp luôn bắt đầu `main.1` và giữ pending marker sau khi đã settle, làm continuation ở bước sau bị STALE. Log lịch sử không ghi line predicate, nên kết luận forensic dựa trên durable snapshots + reproduction; không sửa ngược reason/accounting của lượt cũ.

Sửa shared Main path: lưu `working.historySourceRefIds` trong snapshot nội bộ; restore đúng working/history dependencies/read observations; bắt đầu từ exact RESERVED logical step, chỉ bỏ pending marker sau khi inference trả SETTLED. Không replay bước SETTLED/SENT/UNKNOWN. Vẫn revalidate actor, conversation consent, packet owner/hash, source revisions/rights/expiry trước dispatch. Snapshot cũ có assistant history nhưng chưa có danh sách dependency dùng fallback bảo thủ giữ nguồn trong packet; snapshot sai/stale fail closed và terminal theo ledger hiện hữu. Mọi wait giữ deadline/execution bounds hiện hành, không thêm retry loop.

**Personalization provenance — FIXED:** `rebuildPacketWithPassages` trước đây giữ constraints/preferences nhưng bỏ `personalization`; thêm đúng một forwarding field để owner Memory/source-session validation tiếp tục có đủ provenance sau READ. Existing regression mở rộng đã RED trước sửa rồi GREEN. Không đổi DTO/public route/schema/model/provider.

Independent review phát hiện bản sửa đầu giữ mọi passage như bắt buộc; đã sửa về exact saved history refs. Regression budget gần 40KB xác nhận nguồn history `catalog.0` được giữ, passage tùy chọn `catalog.4` được omit BUDGET; covered resume `main.1`, `main.2`, observations và history xuất hiện sau wait. Final independent review không còn finding; reviewer đọc source/tests, parent chạy verification.

#### Verification cuối và accounting

- `pnpm --filter @lms/ai-service exec vitest run test/unified-ai/unified-companion.test.ts test/unified-ai/unified-context.test.ts`: **103/103 PASS**, 2 files, không skipped, exit0 (`.tmp/g2-closure-green.log`). Bao gồm regression RED→GREEN cho resume, optional-source trimming, required-source retention và personalization provenance. Các RED và fixture failures trung gian không được regrade thành PASS.
- `pnpm --filter @lms/ai-service exec tsc --noEmit`: exit0; `pnpm --filter @lms/ai-service build`: exit0 (`.tmp/g2-closure-build.log`). Không chạy lại whole-system suites/DB snapshot tests/mobile matrix vì không đổi các boundary đó. Build/typecheck không thay provider evidence.
- Guarded Development targets: AI `127.0.0.1:5433/nexedu_ai`, Catalog `127.0.0.1:5433/nexedu_catalog`, Learning approved Neon branch `br-cool-wave-aomwg864`/`nexedu_learning`; Web → BFF → Kong → existing owner/API/Kafka/worker/Redis → CPM/provider thật. Không migration/data reset trong lượt closure. Runtime cùng checkout, không stack mới.
- **Analysis follow-up LIVE PASS:** conversation `e9e1f3a2-246b-4feb-a117-53376d332f3b`, Analysis trước đó COMPLETED/reader AVAILABLE; câu hỏi mới về transaction thư viện turn `68e6a29a-a920-4d07-afbb-e9335ca0d76c`, run `676aef7b-126c-4e9f-bc3f-2daa790c480c` COMPLETED/SENT, reload vẫn COMPLETED/composer usable. Request `4572c322-b520-43ba-ac80-a1a416cfa6c6`, attempt `28ceae63-4dde-4457-ae59-5e6c8071043e` SETTLED, input14.538/output2.282 tokens (`.tmp/g2-closure-live.log`: Analysis1passed, Review fixture failed trước dispatch). LIVE này chạy bản build resume fix đầu; final history-ref refinement được kiểm lại bằng103 regression tests, build và Review LIVE dưới đây.
- **Review completion + follow-up LIVE PASS:** dùng đúng Group02 LIVE Review conversation `86771ca1-5c6a-4740-90ae-941d59d803eb`, session `14d2d93c-21d4-4a56-973b-9931b90dff86`; owner FINISH đưa session tới COMPLETED/SUMMARY, `usedGenerates` vẫn1 (summary deterministic, không thêm provider inference). Main câu hỏi mới về JOIN turn `6004dff2-619c-44a9-bcbc-5e5432f84446`, run `416f6e8e-9d22-4b59-94c0-75f492d100b1` COMPLETED/SENT và reload được. Request `03ff079a-cc05-4874-b4b0-f34c7712addb`, attempt `33682fab-e744-495b-b66e-857bbfc7d969` SETTLED, input8.193/output785 tokens; final built source có `historySourceRefIds`. `.tmp/g2-closure-review-live-final.log`:1/1 PASS, exit0.
- Review fixture iterations: route collection GET không tồn tại đã sửa sang exact-session GET; fixture cũ `ee944cbe-...` reader REVOKED vì consent/profile cũ nên giữ nguyên và dùng Group02 fixture hiện hành; một cold-start503 trước dispatch được sửa ở test bằng bounded readiness polling. Không provider retry ở các failure trước dispatch, không bypass consent/revocation hoặc sửa dữ liệu fixture cũ để lấy PASS.
- Hai fresh provider requests/attempts của closure đều `openai-compatible/deepseek-v4.1-flash`, **22.731 input / 3.067 output tokens measured**, `observedUsdMicros=null`: **COST=MISSING**, không báo0USD hoặc phát sinh billing configuration. Giữ nguyên historical failed/SENT operation và2UNKNOWN cũ; final guarded readback có0pending/claimed/delivered/retry-wait jobs,0active turns,2historicalUNKNOWN (`.tmp/g2-closure-final-readback.json`). Không xóa các lượt mới có journal/accounting.
- LIVE xác nhận user-visible continuation và persisted readback; race capacity được tái hiện xác định trong regression, không tạo quota fault hoặc claim đã fault-inject mọi provider wait trên LIVE. Concurrency Review/provider overlap và Analysis lifecycle overlap tiếp tục dùng evidence hợp lệ tại §11.10; không lặp campaign đó.

#### Trạng thái đóng toàn Group02

| Phần | Trạng thái cuối | Giới hạn giữ lại |
|---|---|---|
| P0 root cause | COMPLETE; G2-B3 resume/history mismatch đã sửa | Historical failed request giữ nguyên, không replay/regrade |
| P1 history/activity | COMPLETE Development desktop | Evidence tại §11.10; không đổi chức năng trong closure |
| P2 Workspace resize/expand/draft | COMPLETE Development desktop | Full mobile/tablet/touch matrix best effort, không claim PASS |
| P3 durable selective Profile/Memory | COMPLETE Development | LIVE write/read/correction/restart/forget/generic exclusion tại §11.10; READ giữ personalization provenance |
| P4 conversation/Review Memory | COMPLETE trong phạm vi khả thi | G2-B1 RETAINED LIMITATION: verified Learning bridge safe omit vì thiếu mapping authoritative; completion/self-report không là mastery |
| P5 background/concurrent conversations | COMPLETE Development | Actual A/B evidence tại §11.10; follow-up sau completed Analysis/Review LIVE PASS tại đây, không tăng caps/limits |
| P6 targeted validation/review | COMPLETE cho closure scope | Unit/build/type/LIVE/readback + independent fix/re-review; không whole-system/human/Production acceptance |

**Final disposition: GROUP02 CLOSED — DEVELOPMENT STABILIZED WITH DOCUMENTED LIMITATIONS.** G2-B2 LIVE và G2-B3 functional defect đã xử lý; Redis/distributed permit/worker evidence của G2-B4 đã có tại §11.10, phần mobile/tablet giữ best effort. Nguồn thật bị revoked/stale/expired vẫn không xuất cho provider/reader; người dùng có thể chọn nguồn còn hiệu lực và gửi lượt mới, không tự replay request cũ. Learning mapping chỉ xem xét khi owner cung cấp liên kết canonical đáng tin cậy, không mở initiative Memory/Retrieval/Governance/AI mới. Hash tombstones còn dictionary-inference risk từ snapshot/backups như đã công khai; không claim encryption/comprehensive PII detection. Human usefulness/learning effectiveness và Production không nằm trong closure này. Không commit/push/deploy, không sửa `deploy`, billing, credentials, routing/quota hoặc SSRC.

## 12. Group03 — Homepage product preview redesign — 12/12/2026

**PO approved direction:** cài `unslop` từ `heydamir/unslop/skills/unslop` vào user Codex skills; chốt hướng preview sản phẩm, triển khai trực tiếp và giao agent tự quyết chi tiết. Giữ bộ skill hiện hữu, logo/blue tokens/typeface, route/role/access contracts, nội dung và thứ tự sections. Không provider calls, backend/schema change, observability, commit/push hoặc Production.

**Short design:** Product: khám phá tri thức công nghệ và bắt đầu lộ trình. Character: rõ ràng, sáng sủa, có chiều sâu nội dung. World: bàn học kỹ thuật và sổ tay kiến thức. Moments: hero reader preview từ Catalog thật; danh mục có hierarchy tách role/skill. Signature: chọn chủ đề bên cạnh phần đọc thử trong cùng lộ trình, không ngụ ý prerequisite/mastery. Nền xanh nhạt và surfaces trắng, xanh dương nhấn lựa chọn/hành động; bỏ glow, grid trang trí và autoplay. Desktop hero text + preview lớn; mobile text/CTA → preview → các sections, không thu nhỏ chữ để nhét sơ đồ. Catalog/Creator/cách học/AI/minh bạch giữ các điểm vào hiện tại, bố cục đa dạng hơn.

**Alternatives considered:** minh họa nghệ thuật giàu cảm xúc nhưng ít thể hiện sản phẩm; chỉ polish hero không xử lý nhịp toàn trang. PO chọn product preview và triển khai code trực tiếp, không phát sinh asset-generation workflow.

**PO refinement:** giữ rõ design system xanh–trắng/trắng–xanh của NexEdu. Hero và các section dùng nền xanh nhạt từ primary hue, surfaces trắng, selected/action xanh dương; không chuyển sang nhận diện xám/đen. Guideline bỏ hiệu ứng trong unslop không thay thế yêu cầu brand của PO.

**Implementation plan (inline):**

- [x] RED regression preview: chỉ render Catalog thực, không bịa progress; kiểm actual links, empty state, chọn track/topic và role CTA.
- [x] Reuse existing actions; project public roadmap details to bounded preview DTO; giữ independent Suspense/failure states. Sửa `hero-living-roadmap.tsx`, homepage `page.tsx`, presentation `roadmap-discovery-tabs.tsx` và tests liên quan; không sửa shared theme/nav hoặc AI.
- [x] Refine homepage rhythm/copy/primary actions, preserve Creator cards/auth routing/semantic states; scoped homepage styles only nếu cần che nền grid riêng tại `/`.
- [x] Targeted tests/typecheck/build, real desktop/narrow browser, keyboard/reduced-motion/navigation; independent review và mechanical design detector. Không chạy toàn hệ thống.

**Review focus:** long Vietnamese titles, partial Catalog failure, selected-track/topic identity, accessible focus, mobile overflow, honest counts/source scope, no role/entitlement regression. Visual user acceptance remains distinct from technical checks.

### 12.1 Implementation và verification

- Đã cài user skill `unslop` từ upstream `heydamir/unslop`, giữ credit/license trong bản cài. Root `AGENTS.md` ghi routing dùng cùng các skill UI có sẵn và ưu tiên brand NexEdu. Không sửa hooks hoặc thay skills hiện hữu.
- Hero thay sơ đồ viết tay/autoplay bằng preview từ4 public Catalog owner reads chạy song song; chỉ project tối đa4 actual topics/track, title/summary/group thật và số placements thực. Không gửi whole Catalog detail sang client, không fake prerequisite/progress/mastery. Selected track reset topic và mở đúng `/roadmaps/:slug/items/:itemId` hoặc full roadmap. Khi không có nguồn đủ dùng, giữ fallback về Catalog. Reader/owner routes giữ nguyên.
- Homepage dùng nền xanh nhạt–trắng, primary221/83/53, logo/typeface hiện hữu; catalog selected xanh dương, cards role/skill có hierarchy; typography/spacing/copy được gọn lại. Shared nav/footer, Creator thumbnails/price/access và final role CTA được giữ. CSS scope `.home-*`, không đổi tokens/theme hoặc AI workspace. Mobile preview chuyển topics sang2cột thay vì kéo dài list.
- Test-first projection/links/source-free fallback trong `hero-living-roadmap.test.tsx`; existing CTA hydration/discovery regressions giữ. Independent reviewer phát hiện empty Catalog/category thiếu recovery; đã bổ sung existing EmptyState và regression RED→GREEN. Final review/re-review không còn finding trong phạm vi đã đọc; reviewer không chạy runtime/tests, parent thực hiện checks.
- `pnpm --filter web-client exec vitest run src/components/home`: **7/7 PASS**,3files,0skipped (`.tmp/home-unslop-tests.log`). `pnpm --filter web-client exec tsc --noEmit`:exit0; targeted ESLint:exit0; Web build PASS (`.tmp/home-unslop-build-final.log`). Không thay package dependencies hoặc backend/schema.
- Existing Development Web/Kong/Catalog thật: `homepage-discovery.spec.ts` **2/2 PASS**,exit0 (`.tmp/home-unslop-e2e.log`), gồm chọn Frontend, chọn topic bằng Enter, actual reader navigation, filter skill, primary CTA trong viewport và no horizontal overflow ở390/320px. Desktop1440 kiểm hero/preview và toàn trang; tất cả Creator covers decode thành công trên desktop và390mobile. Primary selected contrast thực đo5.17:1, không autoplay/animation ở preview. Mechanical detector `detect --json --changed`: `[]`,exit0. Scoped diffcheck0.
- Ảnh cuối: `.tmp/home-unslop-blue-desktop.png` (hero1440), `.tmp/home-unslop-blue-desktop-full.png`, `.tmp/home-unslop-blue-mobile.png` (390, ảnh Creator đã load). Ảnh gray/layout draft tạm đã dọn. Browser có Next dev LCP advisory cho lazy Creator image dưới fold, không có page error mới trong lượt final; không dùng warning đó để ép eager mọi thumbnail.
- **Disposition:** implementation/targeted technical verification hoàn tất; PO xem tại `http://localhost:3000/`. Visual preference/product acceptance vẫn do PO xác nhận; không claim whole-system, mọi role journey hoặc exhaustive accessibility PASS. Không provider calls, data mutation, commit/push/deploy, không bật observability. Group02 giữ nguyên.

### 12.2 Homepage redesign — implementation tiếp theo theo brief PO

PO yêu cầu redesign composition toàn trang, giữ system xanh–trắng và toàn bộ routes/data/business contracts. Audit bản §12.1: hero phẳng, sáu Catalog cards cùng trọng lượng, Creator chưa có điểm dẫn mắt, Personal Learning chủ yếu là chữ và AI chỉ là ba feature descriptions. Hướng: bản đồ kiến thức tương tác từ nguồn thật, discovery theo cấp bậc, Creator có bài nổi bật cùng hai bài phụ, journey tuyến tính và AI showcase riêng. Đặc trưng là đường nối kiến thức; không đổi brand/typeface/token hoặc tạo app screenshot/chat/progress giả. Tham khảo cách kể sản phẩm tại Brilliant, Codecademy và Linear; không dùng claims/assets của họ.

Kế hoạch thực thi (writing-plans, inline theo policy repo):
- [x] Refactor `page.tsx`, homepage CSS, `hero-living-roadmap.tsx` và discovery presentation; giữ server actions, source projection, state reset, recovery, CTA role và Creator pricing/access.
- [x] Mở rộng existing homepage E2E cho AI/Personal/Creator destinations và tablet; chạy RED trước implementation, GREEN sau. Giữ unit projection/empty/hydration tests.
- [x] Targeted lint/typecheck/build/unit/E2E; browser desktop/tablet/mobile, keyboard, console, image loading; independent UI và implementation review.
- [x] Ghi evidence thực chạy, giới hạn và trạng thái review; không backend/DB/provider/dependencies/deploy/commit.

### 12.3 Homepage redesign — kết quả và verification

- **IMPLEMENTED / TARGETED TECHNICAL VERIFICATION COMPLETE.** Homepage có hero bản đồ kiến thức tương tác từ Catalog thật, index đến từng khu vực, discovery phân cấp (một nghề nghiệp dẫn đầu, hai nghề nghiệp phụ, ba kỹ năng), Creator showcase một bài chính/hai bài phụ với ảnh/giá/link gốc, journey tuyến tính, NexEdu AI showcase riêng và trust/final CTA. Giữ logo, font, semantic primary, navbar/footer, server actions và role-aware final CTA; CSS chỉ scope homepage. AI showcase là hướng dẫn các cách sử dụng và liên kết tới workspace hiện có, không giả lập chat/result hoặc tự chọn chế độ khi click. Không tạo thống kê/testimonial/mastery giả.
- Một lượt E2E đầu có track click chưa cập nhật sau navigation sớm; không tái hiện ổn định trong lượt MCP kể cả trì hoãn JS. Không claim đã xác định đầy đủ nguyên nhân của transient này. Thêm chốt tương tác bằng `useHydrated` hiện hữu: nút track/topic disabled trong SSR, chỉ nhận thao tác khi client sẵn sàng; regression unit RED→GREEN. Final E2E không retry test và **3/3 PASS**,0skip.
- Review UI phát hiện hai lỗi thực: muted copy trên nền xanh mới dưới4.5:1 và featured Creator cover bị crop ở768px. Đã sửa muted token chỉ trong homepage và stack cover full-width tại tablet. Computed foreground82/99/122 cho contrast **5.645:1 hero / 5.304:1 AI**; primary blue không đổi. Desktop secondary covers dùng contain để giữ nguyên nội dung ảnh. Không sửa shared thumbnail/card component.
- **Verification:** `pnpm --filter web-client exec vitest run src/components/home`: **7/7 PASS**,3files,0skip; targeted ESLint và `tsc --noEmit`:exit0; final `pnpm --filter web-client build`:exit0. `pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/homepage-discovery.spec.ts`: **3/3 PASS**,exit0 sau correction cuối, thực tế Web/Kong/owner services Development với target guard read-only. Tests mở actual reader, keyboard topic, đổi skill filter và kiểm link AI/Personal/Creator/giá; reflow768/390/320px và primary CTA trong viewport. Không fixture/data mutation hoặc provider request.
- MCP kiểm desktop1440, tablet768, mobile390 và narrow320 (E2E), ảnh Creator6/6 decode, focus-visible và Enter chọn DevOps mở đúng href, anchor destinations tồn tại, không horizontal overflow; zero browser error, một Next dev advisory về lazy Creator image dưới fold. Không autoplay/infinite animation. `detect --json --changed`: `[]`,exit0 trước correction tương phản/tablet; không claim detector được chạy lại sau đó. Diffcheck scope exit0. Logs `.tmp/home-redesign-{unit,tsc,eslint,build,e2e}.log`; ảnh cuối `.tmp/home-redesign-{desktop,tablet,mobile}.png`. Draft before screenshot đã dọn.
- **Independent reviews (GPT-6 Luna High):** implementation review không có actionable P1/P2 trong source/contracts đã đọc; UI reviewer sau correction đọc lại cả3captures, disposition **SHIP**, hai finding resolved, không còn material visual finding trong phạm vi captures/source. Reviewers không tự chạy tests/runtime; browser/test evidence do parent thực hiện. PO visual preference vẫn là quyết định của PO; không claim usability study, exhaustive screen-reader/zoom/cross-browser hoặc full-system acceptance.
- **Boundaries:** chỉ homepage và existing tests/docs, không thêm dependencies hoặc assets giả. Không backend/DB/provider/credentials/Production, commit/push/deploy hoặc bật observability; containers chỉ Kong/Kafka/Postgres. Group02 không đổi. Existing NexEdu UI system/source tokens tiếp tục là visual authority; không tạo design system mới.

### 12.4 Homepage UI refinement — Production baseline — 12/12/2026

**PO direction supersedes the visual compositions at §§12.1–12.3:** truy cập trực tiếp `https://nexedu.click/` làm baseline, giữ bố cục/phong cách tổng thể và chỉ polish Homepage. PO nhắc lại trong lúc thực hiện: chỉ sửa UI trang chủ, không sửa chức năng hoặc code không liên quan. Thực hiện ngay trên `binhdevk4`; không tạo branch, đọc Git history/lấy source `deploy`, commit/push hoặc tác động Production. Các kết quả Group 01/02 và evidence lịch sử giữ nguyên.

**UI đã triển khai:** khôi phục public shell hiện hữu giống Production qua props riêng của `/`, nền xanh–trắng, hero hai cột trong khung bo góc, preview Catalog bên phải; lần lượt là tri thức ba tầng, danh mục Roadmap ba cột, sáu Creator cards dạng grid, bốn bước học, ba điểm vào AI/CV-JD, minh bạch và CTA cuối căn giữa. Giữ logo/font/tokens. Hero cân lại typography/tỷ lệ; tăng tương phản chữ, rõ primary xanh và secondary trắng có border, đồng nhất icon/alignment/spacing. Nhãn AI nói đúng một trợ lý với nhiều cách sử dụng, không khôi phục claim “ba trợ lý”. Gỡ badge đè chữ và dùng `object-fit: contain` cho ảnh Creator riêng trong Homepage.

**Phạm vi source của lượt này:** `apps/web-client/src/app/(public)/page.tsx`, `home-page.css`, `components/home/roadmap-discovery-tabs.tsx` (presentation) và `hero-living-roadmap.tsx` (chỉ một chú thích). Giữ nguyên actions, fetch parameters, public DTO/projection, state/hydration, error/empty/retry, actual reader links, Creator pricing/access và role-aware final CTA. Hiển thị lại tối đa sáu Creator cards từ response sáu cards đang có; không đổi API/data contract. Không sửa shared shell/navbar/footer/card implementation, AI workspace, backend, schema, dữ liệu, config hoặc dependencies. Working tree có nhiều thay đổi ngoài Homepage từ trước; lượt này không chỉnh chúng. `PRODUCT.md` chỉ cập nhật direction Homepage; Master Plan gốc trỏ tới checkpoint này.

**Kiểm chứng Development:**

- TDD: mở rộng existing `tests/e2e/roadmap/homepage-discovery.spec.ts`; RED vì region AI mới chưa tồn tại, sau implementation GREEN **3/3 PASS, 0 skipped**, exit0. Chạy `E2E_SKIP_SEED=true E2E_DISABLE_ARTIFACTS=true pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/homepage-discovery.spec.ts`. Global setup xác minh read-only đúng sáu owner Development targets; dùng Web3000/Kong8000 và Catalog thật, không seed/fixture mutation/provider. Bảo vệ keyboard chọn track/topic, mở bài đọc thật, filter, routes AI/Personal/Creator, tám sections đúng thứ tự, bốn bước, sáu Creator và grid ba cột. Kiểm primary CTA/no overflow tại768/390/320px.
- `pnpm --filter web-client exec vitest run src/components/home`: **7/7 PASS**,3files,0skip; `pnpm --filter web-client exec tsc --noEmit`:exit0; targeted ESLint cho ba TSX thay đổi:exit0. Final `pnpm --filter web-client build`:exit0, compiled/static generation hoàn tất; [build log](../../.tmp/homepage-ui-refinement-build.log).
- Playwright MCP trực tiếp desktop1440/1280/1024 và narrow768/390/320: không horizontal overflow; Tab/Enter chọn Frontend và focus ring2px rõ. Không thấy ký tự replacement/mojibake, raw JSX/dấu ngoặc thừa hoặc control tràn chữ. Chữ primary trắng trên xanh **5.17:1**; muted foreground thực đo `rgb(70,88,114)` và nền hero/final sáng cho tương phản trên5.7:1. Không browser console error; ảnh Catalog/Creator load đầy đủ (sáu covers), final desktop capture có `contain` và badge không che ảnh. Không claim exhaustive accessibility, cross-browser hoặc whole-system PASS.
- Mechanical detector `detect --json --changed`: `[]`,exit0 trước correction thumbnail cuối; không chạy lại detector sau đó. Source/runtime review trực tiếp trong phiên; không có independent reviewer cho lượt refinement này. Visual/product acceptance **PENDING PO REVIEW**, technical tests không thay quyết định của PO.

**Ảnh PO review:** [Production full-page tham chiếu](../../.tmp/homepage-ui-refinement-production-full.png), [Development desktop full-page sau sửa](../../.tmp/homepage-ui-refinement-desktop-full.png), [desktop hero](../../.tmp/homepage-ui-refinement-desktop-hero.png), [mobile hero390](../../.tmp/homepage-ui-refinement-mobile.png). Ảnh Development full-page đã chờ ảnh tải xong; Production chỉ là tham chiếu read-only, không là kết quả triển khai. Không commit/push/Production. Không chạy lại Group 01/02 hoặc provider qualification vì không thay behavior của các phạm vi đó.

### 12.5 Group 01 — Homepage Technology Visual Enhancement

Ngày 12/12/2026, hoàn thiện tiếp UI sau §12.4 trên `binhdevk4` tại `d1bd1ef4` cùng thay đổi cục bộ. Giữ tám section, CTA, dữ liệu Catalog, giá và quyền truy cập Creator. Chỉ sửa giao diện Homepage và test liên quan. Không đổi Login, shared components, nghiệp vụ, dependencies, Group 02 hoặc AI-01.

- Hero giữ hai cột trên desktop và đưa CTA lên trước preview trên mobile. Năm logo dùng TechIcon hiện có, chuyển động một lượt theo đường nối lấy cảm hứng từ Login. Preview dùng icon theo chủ đề, trạng thái chọn và vị trí đọc thử trong mẫu. Không hiển thị tiến độ học giả.
- Roadmap đặt logo lớn cạnh tiêu đề, lọc nhãn trùng tên và nhấn viền khi hover hoặc focus. Creator giữ đủ sáu ảnh bìa. Phần AI rút gọn nội dung, phân cấp lại ba CTA hiện hữu.
- Hai reviewer GPT-6 Luna High kiểm tra ảnh và source độc lập. Sau review, logo trang trí dùng lazy loading mặc định với ưu tiên thấp. Khi bấm liên kết nội trang, tiêu đề Roadmap ở y=100 px dưới navbar cao 65 px.

**Kiểm chứng Development** trên Web 3000, Kong 8000 và Catalog thật. Global setup xác minh sáu owner Development, không seed, không thay dữ liệu và không chạy provider.

- Test nhãn trùng thất bại trước sửa và qua sau sửa. `pnpm --filter web-client exec vitest run src/components/home` đạt 7/7, không skip. `pnpm --filter web-client exec tsc --noEmit`, ESLint bốn TSX thay đổi và `pnpm --filter web-client build` đều exit 0.
- `E2E_SKIP_SEED=true E2E_DISABLE_ARTIFACTS=true pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/homepage-discovery.spec.ts` đạt 3/3, không skip, exit 0. Lượt đầu timeout 5 giây khi Next biên dịch trang đọc. Kiểm tra lại bằng bàn phím mở đúng bài Frontend và chạy lại nguyên bộ không tăng timeout.
- Playwright MCP kiểm tra 320, 390, 640, 768, 1024, 1199, 1200, 1280 và 1440 px, không tràn ngang. Hover Docker phóng icon 1,1 lần, chế độ giảm chuyển động tắt hiệu ứng này và chuyển động trên đường nối. Một lần tải desktop ghi nhận layout shift 0,0022. Homepage có 0 lỗi và 0 cảnh báo console, 20/20 ảnh trong main đã tải khi chụp toàn trang. Sau điều hướng, trang đọc gọi tiến độ hai lần và nhận 401 ở phiên khách, bài vẫn mở. Phần này ngoài phạm vi Homepage.

**Tư liệu cục bộ cho PO** gồm [Hero desktop](../../.tmp/homepage-tech-hero.png), [Homepage toàn trang](../../.tmp/homepage-tech-full.png), [Hero mobile](../../.tmp/homepage-tech-mobile.png) và [video chuyển động Hero](../../.tmp/homepage-tech-motion.mp4) dựng từ 51 khung hình browser theo timeline CSS. Chưa nghiệm thu thị giác với PO hoặc kiểm tra đa trình duyệt. Không commit, push hoặc triển khai Production.

### 12.6 Group 01 — NexEdu Connected Learning Ecosystem

Ngày 12/12/2026 trên `binhdevk4` tại `d1bd1ef4` cùng thay đổi cục bộ, PO yêu cầu thay riêng Roadmap Preview ở §12.5. Logo NexEdu kết nối bốn nhánh Lộ trình, Kiến thức, Creator và NexEdu AI. Sơ đồ có tên truy cập và danh sách bốn nhánh, không có nút hoặc số liệu minh họa. Giữ nguyên cột trái, CTA, bố cục bên dưới và dữ liệu của các section còn lại.

Bỏ các tab, liên kết đọc thử theo chủ đề và bốn lần gọi chi tiết lộ trình chỉ dùng cho preview. Sơ đồ render trên server, dùng logo và Lucide có sẵn. Tín hiệu chạy trên đường SVG bằng CSS trong 4,8 giây và tắt khi người dùng chọn giảm chuyển động. Không thêm thư viện hoặc sửa shared components, backend, Group 02, AI-01 hay Production.

**Kiểm chứng Development** trên Web 3000, Kong 8000 và Catalog thật, không seed hoặc thay dữ liệu. Test mới thất bại trên Hero cũ vì thiếu sơ đồ. Sau sửa, chạy lại lệnh Playwright ở §12.5 với kiểm tra sáu đích Development, đạt 3/3. Test bao gồm nội dung sơ đồ, CTA, giảm chuyển động, bộ lọc và mở lộ trình Docker bằng Enter. Gỡ ba unit test riêng của preview đã bỏ. Vitest `src/components/home` đạt 4/4. Không skip. TypeScript, ESLint cho `page.tsx` và build Web đều exit 0.

Playwright MCP kiểm tra 320, 360, 390, 430, 640, 768, 1024, 1280 và 1440 px. Không tràn ngang, nhãn không chạm đường nối sau tinh chỉnh. Tương phản chữ phụ trên nền xanh đậm nhất của Hero khoảng 5,6:1. Một lần tải desktop không ghi nhận layout shift, lỗi hay cảnh báo console trên Homepage. Trang Docker mở được nhưng API tiến độ trả 401 cho phiên khách, ngoài phạm vi lần sửa này. Chưa kiểm tra đa trình duyệt hoặc nghiệm thu thị giác với PO.

Ảnh Development sau sửa gồm [Hero desktop 1440 px](../../.tmp/homepage-ecosystem-hero.png) và [toàn bộ Hero mobile ở 390 px](../../.tmp/homepage-ecosystem-mobile.png).

<a id="certificate-profile-20261213"></a>

## 13. Nghiệm thu chứng chỉ, hoàn thành lộ trình và hồ sơ — 13/12/2026

**PO đã chấp nhận kết quả và đóng nhiệm vụ trên Development.** Giữ nguyên bốn commit trên `binhdevk4`, đối chiếu với `58a05ff0`. Chưa push, chuyển sang `deploy` hay triển khai Production. Các thay đổi UI/UX Gemini đang thực hiện nằm ngoài phạm vi nghiệm thu này.

| Commit | Kết quả |
| --- | --- |
| `0298b0a9` | Learning từng phát sự kiện hoàn thành khóa học khi một Content đạt yêu cầu. Nay Learning lưu bằng chứng theo phiên bản và kiểm tra từng lộ trình liên quan sau khi hoàn thành bài học hoặc chấm bài. Chỉ khi cấp chứng chỉ thành công mới phát sự kiện cho thông báo In-app. |
| `794eceda` | Learner mở **Chứng chỉ của tôi** ngay dưới **Khóa học của tôi**. Trang chi tiết và xác minh công khai dùng chung mẫu chứng chỉ, giữ trạng thái hiệu lực và thu hồi. |
| `50d43e38` | Catalog xử lý liên kết tùy chọn để trống mà không phát sinh HTTP 500. Web bỏ qua phản hồi tải cũ có thể ghi đè tên Creator đang nhập và hiển thị lỗi cạnh trường liên quan. |
| `fe7dc8ea` | Cập nhật dữ liệu giả lập của test enrollment và completion cho API truy vấn theo lô và kết quả phân loại Content. |

**Quyết định của PO.** Tiếp tục tra cứu tên tác giả tại thời điểm xem. Tên hiển thị có thể thay đổi theo hồ sơ hiện tại. Không thêm snapshot, mở rộng nghiệp vụ, chạy migration hay backfill dữ liệu. Không sửa hoặc cấp lại chứng chỉ lịch sử.

### Kết quả kiểm chứng Development

- Playwright qua Web, Kong và các dịch vụ Development đã kiểm tra môi trường. Hai kịch bản đạt ở lượt chạy cuối của từng kịch bản (exit 0). [Kiểm thử lộ trình](../../tests/e2e/creator/creator-path-certificates.spec.ts) xác nhận hai lộ trình dùng chung Content tăng tiến độ độc lập, chưa cấp chứng chỉ khi học dở, mỗi lộ trình hoàn tất có một chứng chỉ và một thông báo dù gửi lại thao tác hoàn thành. Đã kiểm tra danh sách, chi tiết, xác minh công khai và HTTP 403 khi tài khoản khác đọc chi tiết riêng.
- [Kiểm thử hồ sơ](../../tests/e2e/profile/profile-save.spec.ts) xác nhận lỗi liên kết xuất hiện đúng trường, dữ liệu Creator đã lưu khớp API và trang sau tải lại. Learner tải lên, lưu và xóa ảnh đại diện, kiểm tra lại sau mỗi lần tải trang. Họ tên và email Learner vẫn chỉ đọc.
- Typecheck Web, Learning, Catalog và hai file E2E đạt. Build Web (90/90 trang), Learning và Catalog đều trả exit 0. Các bộ test mục tiêu đạt 162 test Notification, 13 Catalog và 13 Web. Đã review độc lập phần completion và Profile.
- Lần chạy toàn bộ Learning bằng `pnpm -C services/learning-service run test --maxWorkers=2 --testTimeout=30000` ghi nhận 1.103 đạt, 13 lỗi, 26 bỏ qua (exit 1). Sau cập nhật fixture, 5 test liên quan đã đạt khi chạy riêng (exit 0). Lần chạy lại bốn file liên quan ghi nhận 123 đạt và 8 lỗi (exit 1). Cả 7 lỗi Q&A và 1 lỗi Agent Owner đều tái hiện trên `58a05ff0`. PO ghi nhận và hoãn xử lý cả 8 lỗi. Chưa chạy lại toàn bộ bộ test sau cập nhật fixture.
