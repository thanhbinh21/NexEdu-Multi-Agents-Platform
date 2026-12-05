# Agent 1 v1 — Unified AI Workspace Redesign Implementation Plan

<!-- UNIFIED-AI-SUPERSESSION-20261203 -->
> **SUPERSEDED for future AI product/architecture/backlog - PO decision 2026-12-03.** Use the [Unified NexEdu AI Learning Assistant Master Plan](NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md). One user-facing AI with Main, internal specialists, capabilities and workflows replaces independent Agent 1/Agent 2 product plans. This document retains historical source findings, acceptance, recovery and execution ledgers; it grants no continuation or LIVE allowance. Prior Single-Agent-only and SSRC-preservation-as-architecture-constraint recommendations are superseded; scientific records/results remain preserved. New work is research/design/planning only until separately authorized.

> **For agentic workers:** Sau PO phê duyệt implementation, dùng `subagent-driven-development` hoặc `executing-plans` theo phương thức được giao; thực hiện các checkbox trong §9, TDD cho behavior changes và independent review. **Tài liệu này chỉ là PLAN; không thực thi từ checklist. Không commit/push/deploy nếu chưa được yêu cầu.**

**Ngày:** 20/11/2026. **Disposition:** `W1–W3 IMPLEMENTED & REVIEWED — SAFE_OFF RUNTIME VERIFIED — D4 LIVE/OWNER VALIDATION PENDING`.
**Goal:** một AI Chat Workspace cho hỏi đáp và toàn bộ workflow tạo lộ trình, với `/create-roadmap`, chỉnh sửa tương tác, persistence đúng và Development vận hành thuận tiện trong quyền hợp lệ.
**Architecture:** một presentation/controller ở Web; giữ hai execution lanes Companion/Operator, Web/BFF → Kong → Learning façade/Owner → AI → Central Provider Manager. Reuse APIs, IDs, CAS, receipts và journals. Chỉ bổ sung liên kết/handoff và cấu hình vận hành tối thiểu mà source hiện tại chưa hỗ trợ; không rewrite backend.
**Tech stack:** Next.js/React/TypeScript/Tailwind, Redux auth và các primitives NexEdu hiện có; NestJS/Prisma/PostgreSQL/Kafka/Redis/Gemini/OpenRouter giữ nguyên. Không cài dependency, chat framework, agent framework hoặc billing/quota system mới.
**Spec:** yêu cầu PO “Agent 1 v1 Complete UI/UX Redesign”; UX specification §§2–5 và operating contract §7 trong chính tài liệu này là spec để thực hiện §9. Một deliverable, không tạo thêm design/spec/roadmap song song.

## 1. Authority, baseline và giới hạn khảo sát

- Product authority: [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md), đặc biệt §0/§10 và Agent gates; không dùng roadmap/M-stage lịch sử để mở phase mới.
- Core baseline: [Implementation §20.12](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#2012-final-review-và-po-manual-runtime-handoff--2026-11-20), [Manual Acceptance](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md), [Final Handoff](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md): **CORE IMPLEMENTATION COMPLETE — PENDING PO MANUAL VALIDATION**. Redesign là scope presentation mới được yêu cầu lập plan, không phủ nhận core sign-off hay sửa lịch sử.
- Contracts/safety: [AGENT-POLICY](../../AGENT-POLICY.md), [Architecture Standards §§4–5,9–10.1](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md), [Tech Lead review B01–B20/K01–K18](AGENT-1-V1-TECH-LEAD-FINAL-REVIEW.md); disposition mới nhất thắng findings cũ đã sửa.
- Source baseline: checkout hiện tại `HEAD 726ee1214d8c990d0121b848aa0a47da362f2cc7` **cộng working tree**, không chỉ HEAD. Giữ mọi dirty work, historical UNKNOWN/reservations/failed samples/receipts và §19.9/§20.11/§20.12.
- Khảo sát trực tiếp source/routes/components/types/schemas/tests và tài liệu authority; **hai ảnh screenshot hiện trạng không có trong message đính kèm của phiên này**, nên mọi chẩn đoán layout bên dưới bám sát source thực tế (`learning-companion-panel.tsx`, `learning-operator-panel.tsx`, `AppShell.tsx`, `public-page.tsx`, `agent-workspace-navigation.tsx`) và không tự suy diễn pixel từ ảnh chưa xem. Cụ thể từ source: (1) `learning-companion-panel.tsx:3112-3119` đặt `h-dvh max-h-dvh` lên `PublicPageShell` (`AppShell` vốn có `SharedNavbar` + `min-h-dvh`), rồi đặt container chat `h-full min-h-0` **cùng cấp sibling** với `AgentWorkspaceNavigation` và `CompanionRoadmapHandoff` trong flex column khiến chiều cao thực bị đội/đẩy xuống; (2) `learning-operator-panel.tsx:842` chạy trong document scroll thường (`PublicPageHeader` + `ActiveOperatorTasks` + nhiều section/card + `SharedFooter`), nên `<form className="sticky bottom-0 ...">` bị đẩy xuống cuối trang khi có messages/preview/graph; (3) `learning-companion-panel.tsx:3398` hiện alert bảo người dùng chuyển sang Operator, còn `learning-companion-panel.tsx:102, 3825-3945` và `learning-operator-panel.tsx:950-1010` tạo 2–3 form mục tiêu và dialog đồng ý trùng lặp.
- Lượt planning không sửa source/config/flags, không start/stop runtime, DB/credential mutation, provider call, Owner grant/effect, test/build campaign hoặc Git/deploy operations. Impeccable context nhận diện visual implementation hiện có nhưng chưa có PRODUCT.md/DESIGN.md; dùng Master Plan/tokens/source làm truth, không tạo các file phụ đó.

### Global constraints

Một route chat (`/my-roadmaps/operator`); không hai tab hoặc hai panel cũ mount ẩn. Không đổi ID để di trú history. Không dùng localStorage làm transcript/linkage authority. Không model-generated confirmation. Không tự bật LIVE/Apply/backup hoặc gia hạn allowance. Không replay SENT/UNKNOWN; không giả định usage=0, reset HOLD hay chuyển account. UI tiếng Việt tự nhiên theo Disclosure Policy, không raw backend/provider error, secret, stack trace, env/config nội bộ hoặc UUID/ref kỹ thuật (kể cả fallback lỗi tại `learning-operator-panel.tsx:1449`). Các capability image/practice/memory/advanced native edits đang disabled không được redesign tự bật.

### Review focus

1. Deep link B khi draft A còn tồn tại: không autosave đè A; gõ, quick prompt, command menu và source selection đều tính là edit (§9 W1/W2).
2. Mất ACK giữa PREPARED → Owner admit → BOUND: khôi phục cùng IDs/hash khi retry `prepareRoadmapAction()`, không task hoặc inference trùng (§9 W1).
3. Chuyển actor/session khi fetch/save/confirm đang pending: abort/clear client state, reject late writes (§9 W1/W2).
4. Proposal đã sửa hoặc source revoked khi inline confirmation đang khả dụng: invalidation/re-preview, không grant cho bản stale (§9 W2).
5. Restart/expiry/HOLD khi ready profile đang dùng: giữ text/history và lookup-only recovery; không reset budget, tự gia hạn grant hoặc ẩn lỗi Send (§9 W3).

## 2. Thiết kế sản phẩm và phản biện hiện trạng

**Design read:** workspace học tập ở chế độ **Operate**, nội dung hội thoại làm trung tâm; nền sáng/trắng glass nhẹ, xanh NexEdu (`primary: 221 83% 53%`) tiết chế, typography và controls nhất quán `nexedu-ui-system`. Giữ brand/tokens, thay hoàn toàn presentation layer thành một chat workspace chuẩn mực. Không hero marketing, `PublicPageHeader` cồng kềnh, `SharedFooter` chiếm chỗ, dashboard cards lặp trên từng message hoặc đổi theme/font library.

| Hiện trạng từ source | Vấn đề với mục tiêu mới | Quyết định |
|---|---|---|
| `operator/page.tsx` rẽ nhánh 2 panels; `AgentWorkspaceNavigation` push `?mode=...` | Người học phải hiểu 2 cơ chế backend trước khi hỏi/lập lộ trình | Một `AgentWorkspace`; capability gọi qua chat, `/` menu hoặc workflow card |
| `learning-companion-panel.tsx` dùng `h-full` chung flex với sibling nav/handoff + `SharedNavbar` | Dễ tràn/đẩy composer xuống thấp; `aria-hidden`/`inert` trên aside thiếu focus trap/Escape | Opt-in `AppShell` viewport-locked (`100dvh`), grid `auto minmax(0,1fr) auto`, zero sibling height conflict |
| `learning-operator-panel.tsx` dùng document scroll + `PublicPageHeader` + `SharedFooter` + nhiều cards | Khoảng trắng thừa, composer bị đẩy sâu xuống dưới preview/toolTrace | Bỏ `PublicPageHeader`/`SharedFooter`, task index đưa vào sidebar, workflow/editor đưa vào transcript |
| `CompanionRoadmapHandoff` + `Prepare Roadmap Dialog` + Operator form trùng nhau | 3 nơi nhập goal & tick consent rời rạc; alert ở line 3398 đẩy user chuyển tab | Gộp thành 1 flow `/create-roadmap` + inline consent theo purpose, zero dialog chồng dialog |
| Controllers/persistence nằm trong hai TSX (~4048 + ~1760 dòng) | Dễ làm mất fencing, save-before-navigation hoặc retry identity khi thay JSX | Tách hooks/components theo execution lane, giữ shared composer/navigation contract |
| Draft unique `(ownerId,mode)`, hai JSON schemas strict (`@lms/types`) | Một UI không tự biến thành unlimited per-conversation drafts | Giữ hai draft slots ẩn; phục hồi/park/replace rõ ràng, không silent overwrite (§6.2) |
| Fresh `prepareRoadmapAction()` hiện trả 503; `backupConsent`/`selectedSkillRoadmapIds` thiếu trong handoff schema | Chưa tạo được server-bound `/create-roadmap` trong conversation hiện hữu | Mở fresh `GOAL_TO_SKILLS` handoff + sửa idempotent replay order + additive fields (§6.1) |
| `browserLiveSession()` hardcode `<=45m`, `Apply=false`, cấm handoff, `stop()` khi 429/503, in-memory budget; `dev-services.mjs` mặc định `api`-only và chết chung với Payment | Mỗi lần mở Development mặc định OFF hoặc tự khóa sau restart/handoff | Chuyển sang Development Profile + interactive session guard + khôi phục trực tiếp từ durable journals sẵn có (`AiProviderAttempt` & `AgentOwnerCommand`), zero DB migration (§7) |

**Phương án chọn:** 1 sidebar + 1 transcript trung tâm + 1 composer cố định đáy; workflow lập lộ trình là interactive card ngay trong transcript với editor mở rộng inline. Bỏ phương án “chat trái/form Operator phải” vì vẫn chia đôi trải nghiệm và vỡ trên tablet/mobile; bỏ wizard modal toàn màn hình vì che ngữ cảnh hội thoại và khó khôi phục sau reload. Sources inspector là phần phụ đóng/mở theo nhu cầu (`320px` bên phải ở màn hình rộng `xl:` hoặc drawer/sheet trên màn hình hẹp), không chiếm cột cố định.

### Phạm vi chức năng phải giữ đầy đủ

| Capability hiện hữu | Cách hiện diện mới trong Unified Workspace |
|---|---|
| General Q&A, multi-turn & ordinal follow-up | Messages trong transcript; giữ nguyên history window & continuity backend |
| Grounded Q&A, citations & related resources | Citation numbers gắn đúng claim; Supporting sources card có title/locator/link; Related resources là nhóm tách biệt |
| Chọn/đổi/bỏ context, `LOCAL_ONLY` & revoked source | Source chips trên composer + Sources inspector; server quyết định quyền read/export, không tái dùng snapshot cũ |
| `/create-roadmap`, clarification & canonical Skills (1–3) | Command `/create-roadmap` hoặc nút “Tạo lộ trình”; chọn sẵn Skill (`selectedSkillRoadmapIds`, tối đa 3 `SUPPORTED`) tùy chọn; clarification trả lời qua cùng composer |
| Title, add/replace/remove/reorder Skills & chat refinement | `RoadmapProposalEditor` inline trong workflow card (search catalog, Up/Down, xóa, đổi tên) + composer focus chip góp ý hội thoại |
| Scope/gaps disclosure, `PersonalRoadmapGraph`, `reasonClaims` | Collapsible/inline trong preview card; cảnh báo nếu catalog chưa tải đủ hoặc có gap `MISSING/PARTIAL` |
| Trusted CREATE, exact confirmation, receipt & readback | Nút **“Xác nhận tạo lộ trình”** ngay trên preview card; chỉ hiện thành công khi receipt + readback khớp; link mở `/my-roadmaps/:id` |
| Cancel / lookup / recover & UNKNOWN safety | Controls theo đúng state trên card; `UNKNOWN` chỉ có nút **“Kiểm tra lại kết quả”** (lookup-only), không retry/new-task escape |
| History, active/legacy task list, pagination & delete | Một sidebar gồm **Hội thoại**, **Lộ trình đang làm**, **Bản nháp đang giữ**; xóa hội thoại qua `ConfirmDialog` giữ nguyên committed roadmaps |
| Draft CAS, deep links, session isolation | Một composer điều phối 2 internal slots (`COMPANION`/`OPERATOR`); reload/deep link/actor switch giữ nguyên invariants |
| Consent riêng theo purpose & OpenRouter fallback | Inline consent sheet theo purpose (Companion vs Operator) + checkbox backup tùy chọn khi `backupConsentProfile` có sẵn; badge nguồn gốc thực tế (`GEMINI` / `OPENROUTER`) |
| Legacy / disabled capabilities (`CLONE`, `EDIT_OWNED_ROADMAP`, `ARCHIVE`, `PRACTICE`, `IMAGES`) | Giữ reader/renderer/lookup cho historical turns/tasks nếu mở qua deep link; **không** mở control tạo mới khi server `capabilities` chưa bật |

## 3. UX/UI specification và wireframes

### 3.1 Shell, Viewport & Visual Hierarchy (Desktop `1440×900`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ NexEdu   Trang chủ · Lộ trình · Nội dung Creator · Trợ lý AI    [Tài khoản] │ ← SharedNavbar (56px, single row)
├────────────────────┬─────────────────────────────────────────────────────────┤
│ [+ Hội thoại mới]  │ [☰] Giải thích SQL & JOIN        [Trạng thái] [Nguồn] ⋯ │ ← Workspace Header (48px)
│ [✦ Tạo lộ trình]   ├─────────────────────────────────────────────────────────┤
│                    │                                                         │
│ HỘI THOẠI          │   Bạn: SELECT và JOIN khác nhau thế nào?                │
│ ● Giải thích SQL   │                                                         │
│   ↳ Lộ trình SQL   │   AI:  1. SELECT ... [1]   2. JOIN ... [2]              │
│     Chờ xác nhận   │        ┌─────────────────────────────────────────────┐  │
│ ○ Học Python       │        │ Nguồn hỗ trợ: [1 SQL nền tảng] [2 JOIN]     │  │
│ [Tải thêm]         │        │ Tài nguyên liên quan: • Bài tập SQL         │  │
│                    │        └─────────────────────────────────────────────┘  │
│ LỘ TRÌNH ĐANG LÀM  │                                                         │
│ ○ Yêu cầu cũ       │   Bạn: /create-roadmap Học SQL phân tích bán hàng       │
│ [Tải thêm]         │   ┌ Lộ trình: SQL phân tích bán hàng · Chờ xác nhận ─┐  │
│                    │   │ AI hỏi làm rõ → Bạn trả lời: Mới bắt đầu, 5h/tuần│  │
│ BẢN NHÁP ĐANG GIỮ  │   │ Đề xuất (v2): [Tên lộ trình] · 2 Skills           │  │
│ • Nháp chưa gửi    │   │ 1. SQL Cơ bản [↑][↓][✕]  2. Phân tích dữ liệu ...│  │
│                    │   │ ▸ Sửa tiêu đề / tìm thêm Skill / phạm vi & đồ thị │  │
├────────────────────┤   │ [Cập nhật xem trước] [Xác nhận tạo lộ trình] [Hủy]│  │
│ Lộ trình của tôi   │   └──────────────────────────────────────────────────┘  │
│ Khám phá catalog   ├─────────────────────────────────────────────────────────┤
│ Tự tạo lộ trình    │ ℹ Chỉ xem lịch sử & nháp (hoặc sẵn sàng / bận — theo §7)│ ← Availability strip (chỉ hiện khi cần)
│ Quyền riêng tư     │ [Nguồn: SQL ×] [Đang góp ý: SQL phân tích bán hàng ×]   │ ← Context + Focus chips
│                    │ ┌─────────────────────────────────────────────────────┐ │
│                    │ │ Nhắn cho Trợ lý… (nhập / để chọn lệnh)              │ │
│                    │ │ [/ Lệnh] [📎 Nguồn]          Đã lưu nháp · 24/4000 [↑]│ │
│                    │ └─────────────────────────────────────────────────────┘ │
└────────────────────┴─────────────────────────────────────────────────────────┘
```

**Quy tắc kích thước & bố cục cứng (chuẩn thực thi trực tiếp, không tự đoán khi code):**
- **Viewport lock opt-in:** `operator/page.tsx` truyền prop opt-in lên `AppShell` (`constrainedViewport?: boolean`) trực tiếp (bỏ `PublicPageHeader` khỏi workspace panels; giữ nguyên `PublicPageShell` cho các route khác) để `AppShell` render `<div className="glass-page flex h-dvh max-h-dvh flex-col overflow-hidden">` với `withFooter={false}` và `<main className="flex-1 min-h-0 w-full overflow-hidden flex flex-col">`. **Không** dùng `h-full` chung với sibling elements; **không** dùng `calc(100vh - 14rem)`; **không** render `PublicPageHeader` hay `SharedFooter` trên route này; **không** thay đổi padding/height của bất kỳ route NexEdu nào khác.
- **Inner Grid:**
  - Outer workspace container: `flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)]` (khi Sources Inspector mở trên màn hình `>=1280px` có thể thêm cột `320px` bên phải hoặc render overlay sheet gọn để cột transcript không bị bóp dưới `560px`).
  - Central column: CSS Grid `grid-rows-[auto_minmax(0,1fr)_auto] h-full min-h-0 min-w-0`: row 1 = `WorkspaceHeader` (`48px`), row 2 = `TranscriptScroller` (`overflow-y-auto min-h-0`, chứa cột nội dung `max-w-[760px] mx-auto w-full px-4 sm:px-6 py-5`), row 3 = `ComposerDock` (`max-w-[760px] mx-auto w-full px-3 sm:px-6 pb-3 pt-2`, luôn bám đáy viewport).
- **Visual Hierarchy & Typography (`nexedu-ui-system`):**
  - User message: bubble phải `max-w-[80%] rounded-2xl rounded-tr-sm bg-primary/10 px-4 py-2.5 text-[15px] leading-relaxed`.
  - Assistant message: clean prose trái `max-w-full text-[15px] leading-7 text-foreground` (không bọc card viền dày quanh từng câu trả lời thường; chỉ dùng subtle card cho Citations/Related resources và `RoadmapWorkflowCard`).
  - Spacing scale: `8 / 12 / 16 / 24px`. Font: `15–16px` prose/composer (`text-base` trên mobile input để tránh iOS auto-zoom `<16px`), `14px` controls, `12–13px` metadata/badges.
  - Code/table trong markdown có `overflow-x-auto max-w-full` cục bộ, không làm tràn ngang trang.

### 3.2 Tablet (`768–1023px`), Mobile (`390×844` / `320px`) & Command Menu

```text
Mobile (< 768px):                   Slash Command Menu (nổi trên composer):
┌───────────────────────────────┐   ┌───────────────────────────────┐
│ [☰] Giải thích SQL  [Nguồn] ⋯ │   │ Nội dung hội thoại vẫn thấy   │
├───────────────────────────────┤   │ phía trên (không che hết chat)│
│ Bạn: Tôi muốn học SQL         │   ├───────────────────────────────┤
│ AI: Bạn đang ở trình độ nào?  │   │ ✦ Tạo lộ trình học            │
│                               │   │   /create-roadmap [mục tiêu]  │
│ ┌ Lộ trình đang xây dựng ───┐ │   │   Tìm Skill & tạo bản xem trước│
│ │ SQL cho người mới · v1    │ │   └───────────────────────────────┘
│ │ 1. SQL Cơ bản  [↑][↓][✕]  │ │   ┌───────────────────────────────┐
│ │ [Xác nhận tạo lộ trình]   │ │   │ /cre                          │
│ └───────────────────────────┘ │   │ [/] [Nguồn]  Đã lưu     [Gửi] │
├───────────────────────────────┤   └───────────────────────────────┘
│ [Trả lời làm rõ lộ trình ×]   │
│ [Nhắn cho Trợ lý…           ] │
│ [/] [Nguồn]  Đã lưu     [↑]   │
└───────────────────────────────┘
```

- **Responsive Sidebar & Sources Drawer:**
  - `>=1024px`: Sidebar trái persistent `260px` (có nút thu gọn).
  - `768–1023px`: Sidebar mặc định đóng, mở dạng slide-over drawer.
  - `<768px`: Sidebar và Sources đều mở dạng modal drawer có backdrop, `inert` lên phần nền, **bắt buộc focus trap + phím `Escape` đóng + trả focus về nút mở** (`sidebarToggleRef` / `sourcesButtonRef`). Không bao giờ mở đồng thời hai drawer che kín chat.
- **Proposal Editor trên mọi kích thước:**
  - Mở inline toàn chiều rộng bên trong `RoadmapWorkflowCard`.
  - Danh sách Skills (1–3): mỗi item có nút **Lên / Xuống / Bỏ chọn** kích thước target tối thiểu `44×44px` trên touch (`min-h-11 min-w-11`), không bắt buộc drag-and-drop.
  - Khung tìm kiếm Skill công khai lọc trực tiếp từ `dataset` đã tải, hiển thị tên Skill + link mở tab mới (`/roadmaps/:slug`) + nút chọn/bỏ chọn.
  - `PersonalRoadmapGraph` (preview các nhóm/items) và `Phạm vi & khoảng trống công khai` mặc định thu gọn/tối ưu chiều cao (`details` hoặc accordion có summary rõ ràng) để không đẩy nút confirm trôi quá xa, mở 1 chạm khi cần kiểm tra chi tiết.
- **Composer, IME, Keyboard & Accessibility:**
  - Auto-grow từ `44px` (1 dòng) đến `144px` rồi scroll nội bộ; trên mobile giữ keyboard visible cùng input và nút Gửi (CSS `100dvh` + `scrollIntoView({ block: 'nearest' })` on focus; chỉ bổ sung `visualViewport` listener nếu test trên mobile reproducer cho thấy bàn phím ảo che composer).
  - `Enter` (khi `!shiftKey && !isComposing && keyCode !== 229`) gửi; `Shift+Enter` xuống dòng. Khi Command Popover đang mở: `ArrowUp`/`ArrowDown` đổi mục chọn, `Enter`/`Tab` chọn command vào composer (**không đồng thời submit**), `Escape` đóng popover mà **không** xóa text hoặc hủy task.
  - **WAI-ARIA chuẩn:** Không gắn `role="combobox"` lên multiline chat `<textarea>`. Popover menu dùng button trigger + listbox/menu pattern hoặc input lọc riêng theo [WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/) khi cần.
  - Auto-scroll transcript chỉ kích hoạt khi user đang ở gần đáy (`<=80px`) hoặc chính user vừa gửi tin nhắn mới; khi user đang cuộn đọc phía trên, hiện nút nổi `↓ Tin nhắn mới` ở góc dưới scroller. Prepend older turns giữ nguyên `scrollTop`/`scrollHeight` delta. Polling/progress update tuyệt đối không cướp focus. `role="log"` chỉ announce tin nhắn mới hoàn chỉnh, không đọc lại history khi load/reload.
  - Target size & contrast hướng WCAG 2.2 AA ([WCAG 2.2](https://www.w3.org/TR/WCAG22/), [Focus Not Obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum)): icon buttons tối thiểu `44×44px` (hoặc `min-h-11 min-w-11` trên mobile / spacing >=24px), `focus-visible` ring rõ không bị composer dock che, tôn trọng `prefers-reduced-motion`.

### 3.3 Empty State, Consent UX, Availability & Settings

- **Empty State:** 1 biểu tượng tinh gọn + tiêu đề `"Bạn muốn tìm hiểu điều gì hôm nay?"` + 1 dòng phụ `"Hỏi đáp công nghệ, tra cứu tài liệu NexEdu hoặc gõ /create-roadmap để lập lộ trình."` + tối đa 3 chips gợi ý (`"Giải thích JOIN trong SQL"`, `"So sánh list và tuple trong Python"`, `"Tạo lộ trình học"`). Chip 3 điền `/create-roadmap ` vào composer + `markEdited()` (không tự gửi).
- **Consent UX hợp nhất nhưng giữ nguyên boundary server:**
  - Companion (`companion-text`) và Operator (`operator-decision`) có `termsVersion`/`profileVersion` và mục đích khác nhau; không gộp làm 1 flag mù ở backend.
  - Trong UI: không đặt checkbox consent thường trực làm phình composer. Khi user bấm **Gửi** lần đầu ở Companion (hoặc khi `termsVersion`/`profileVersion` thay đổi), mở 1 sheet/dialog gọn **“Đồng ý sử dụng Trợ lý hỏi đáp”** (nêu rõ Google Gemini, dữ liệu công khai, retention 7/30 ngày + optional checkbox backup nếu `capabilities.backupConsentProfile` có mặt); chấp thuận xong sẽ ghi nhớ trong state phiên làm việc hiện tại để các lượt sau gửi mượt mà, và tự reset nếu gặp `CONSENT_STALE` (409) hoặc đổi actor.
  - Tương tự, khi user gửi `/create-roadmap` lần đầu trong phiên mà chưa chấp nhận điều khoản Operator hiện hành, mở đúng **1** sheet **“Xác nhận chuẩn bị lộ trình”** (hiển thị mục tiêu đã nhập, optional Skill đã chọn tối đa 3, disclosure Operator + optional backup checkbox nếu có). Nếu hội thoại chưa được tạo (`!conversationId`) VÀ user cũng chưa chấp thuận điều khoản Companion trong phiên hiện tại, sheet **“Xác nhận chuẩn bị lộ trình”** hiển thị đồng thời mục disclosure ngắn của Companion (lưu hội thoại để neo hành động) ngay phía trên phần disclosure Operator trong cùng 1 modal/sheet duy nhất — 1 nút **“Đồng ý & bắt đầu lập lộ trình”** xác nhận đồng thời cả `companionConsent` (để `POST /conversations`) và `operatorConsent` (để `POST /actions/roadmap`), tuyệt đối **không** bật 2 modal nối tiếp nhau và **không** auto-consent ngầm. Khi user đang ở cùng `profileVersion/termsVersion` trong phiên, các lần `/create-roadmap` hoặc góp ý tiếp theo không bắt tick lại vô ích.
- **Availability Banner & Send Button UX (không im lặng gray-out):**
  - Composer luôn cho phép gõ và lưu bản nháp kể cả khi AI `SAFE_OFF` hoặc tạm hết dung lượng.
  - Ngay phía trên composer hiển thị 1 status pill/strip tiếng Việt rõ ràng khi chưa sẵn sàng tạo mới:
    - `SAFE_OFF`: `"Trợ lý AI đang ở chế độ chỉ đọc lịch sử & bản nháp."` + link `"Tạo lộ trình thủ công"`.
    - `DEGRADED_CAPACITY`: `"AI đang tạm quá tải hoặc hết dung lượng xử lý. Bản nháp vẫn được giữ; bạn có thể thử lại sau hoặc dùng lộ trình thủ công."`
    - `SESSION_EXPIRED`: `"Phiên sử dụng AI trong môi trường thử nghiệm đã kết thúc. Lịch sử và bản nháp vẫn được giữ."`
    - `BUSY`: `"Đang xử lý yêu cầu trước đó; bạn có thể soạn sẵn tin nhắn tiếp theo."`
  - Khi Send bị khóa vì trạng thái không sẵn sàng (`!canSend`), nút `Gửi` có `aria-describedby` trỏ tới dòng lý do ngắn ngay cạnh (không ẩn lý do hoặc báo chung chung "Không khả dụng").
- **Settings / Model / Quyền riêng tư:**
  - Không có model selector trong v1 (backend Central Manager định tuyến theo policy đã duyệt).
  - Nút **“Quyền riêng tư”** ở đáy sidebar mở dialog/sheet chỉ đọc hiển thị: provider đang cấu hình, thời gian lưu trữ (7 ngày payload / 30 ngày metadata), trạng thái đồng ý hiện tại và nút xóa hội thoại. Tuyệt đối **không** có toggle giả API key, Apply, reset HOLD hay đổi model.

## 4. Command và workflow trong hội thoại

`/create-roadmap [mục tiêu]` là **explicit local command**, không dùng LLM router để đoán ý định. Nút **“Tạo lộ trình”** ở sidebar/empty state và item trong `/` menu đều kích hoạt cùng composer intent `create-roadmap`. Chỉ parse command ở đầu nội dung đã trim (ngoài code block/quote); nếu user gõ `/lệnh_lạ` không hợp lệ, hiện gợi ý sửa `/create-roadmap` hoặc nút “Gửi như tin nhắn thường”, tuyệt đối không tự tạo task. Không hỗ trợ command giả `/model`, `/reset-hold`, `/apply`.

1. **Kích hoạt ý định:** Chọn `/create-roadmap` chỉ đổi `ComposerIntent` (`create-roadmap`) + `workspaceDraft.markEdited()`; nếu đã có `activeOperatorTask` đang chạy/chờ (`LIVE_OPERATOR_STATUSES`), hiển thị banner nhỏ với 2 nút `[Mở lộ trình đang làm]` và `[Hủy yêu cầu cũ]` (vì backend giới hạn `maxActorTasks = 1`). Không tạo conversation/task/inference chỉ vì mở menu.
2. **Ngữ cảnh khi gửi `/create-roadmap`:** Context chips chat của Companion (`MY_ROADMAP`, `LESSON`, `PUBLIC_ROADMAP`, `ITEM`) **không tự động gửi** sang `/create-roadmap` để giữ ranh giới export `PUBLIC_GOAL_CATALOG`! Nếu user đang gắn `MY_ROADMAP`/`LESSON` mà chạy `/create-roadmap`, hiện ghi chú `"Ngữ cảnh riêng tư của hội thoại không được gửi vào lệnh tạo lộ trình."` Nếu user muốn ghim sẵn Skill công khai (tối đa 3 `SKILL_BASED` `SUPPORTED`), chọn qua control `"Chọn sẵn Skill (tùy chọn)"` trong composer bar của intent `create-roadmap` (`selectedSkillRoadmapIds`).
3. **Flush & Handoff bền vững:** Khi user gửi `/create-roadmap`, thực hiện theo thứ tự:
   - Nếu chưa có `conversationId`: tạo conversation trước qua `POST /conversations` (với Companion consent), đồng bộ URL `?conversation=C`.
   - Lưu CAS cả `COMPANION` draft slot (`conversationId` + `pendingSubmit: { requestId }`, khớp `taskLocator` `.strict()` trong `packages/types/src/agent-workspace.ts:4`) và `OPERATOR` draft slot (`text: goal`, `selectedSkillRoadmapIds`, `pendingSubmit: { requestId }`). Chỉ POST `/actions/roadmap` khi cả hai CAS save thành công.
   - Backend chạy `PREPARED` → Owner `admit` → `BOUND` (§6.1). Nếu mất ACK giữa chừng (khi turn còn `PREPARED` hoặc đã sang `BOUND`), reload ưu tiên khôi phục đúng `pendingSubmit.requestId` qua `POST /conversations/:id/actions/roadmap` với `{ recovery: true, requestId }` (`actionRecovery`) mà không tạo task trùng và không gặp `REQUEST_MISMATCH`.
4. **Render Workflow Card trong Transcript:**
   - Tại đúng vị trí turn handoff (server trả `actionRef`/`actionRecovery`), `AgentChatTimeline` render **`RoadmapWorkflowCard`** liên kết tới `taskId` thực tế từ server.
   - **Không** biến task messages thành Companion AI turns, **không** gọi LLM lần 2 để diễn giải tool output, **không** bịa tiến độ % hoặc streaming token.
5. **Routing một composer theo state của workflow:**
   - `WAITING_INPUT`: focus chip `"Trả lời câu hỏi lộ trình ×"` → `POST /api/learning-operator/tasks/:id/input` (kèm `expectedTaskRevision`).
   - `WAITING_CONFIRMATION`: focus chip `"Góp ý điều chỉnh lộ trình ×"` → `POST /api/learning-operator/tasks/:id/messages`. Nếu `RoadmapProposalEditor` đang dirty (chưa bấm `Cập nhật bản xem trước`), khóa gửi góp ý và khóa nút Confirm kèm nhắc `"Hãy cập nhật bản xem trước hoặc bỏ thay đổi thủ công trước."`
   - “Quay lại hỏi đáp” (`Esc` trên chip hoặc bấm `×`): thoát focus workflow về `chat` intent (KHÔNG gọi cancel task); user vẫn hỏi Companion bình thường khi task đang `WAITING_INPUT`/`WAITING_CONFIRMATION` (vì `companion.service.ts:3147` chỉ chặn `OPERATOR_EXECUTING_STATUSES`), và bị chặn `429 BUSY` chỉ khi task đang `QUEUED/RUNNING/APPLY_QUEUED/VERIFYING`.
6. **Confirm & Recovery ngay trên Workflow Card:**
   - Nút **“Xác nhận tạo lộ trình”** nằm ngay cuối preview card (`WAITING_CONFIRMATION`). Chỉ bật khi `createAuthorized === true` (`capabilities.allowApply === true` từ cả AI & Learning), `!dirtyEditor`, `previewCatalogComplete`, và `canConfirmOperatorTask(task, true)`.
   - Click gửi `POST /api/learning-operator/tasks/:id/confirm` với exact `{ requestId, expectedTaskRevision, operationId, proposalRevision, recipeHash, effectiveHash }`. Không thêm wizard/modal confirm thừa; **không** tự confirm từ chat `"OK"`, `Enter` ở composer, hay command menu.

| State thực của Task | Hiển thị & Actions trên `RoadmapWorkflowCard` |
|---|---|
| `QUEUED` / `RUNNING` | Trạng thái tiếng Việt an toàn + tóm tắt tool trace đã allowlist (`operatorTraceSummary`), polling bounded + pause khi tab hidden; nút `Hủy yêu cầu`. |
| `WAITING_INPUT` | Câu hỏi làm rõ mới nhất từ AI + chip composer route `/input`; nút `Trả lời ngay` (focus composer) & `Hủy yêu cầu`. |
| `WAITING_CONFIRMATION` | Title + Revision badge + Danh sách 1–3 Skills + `RoadmapProposalEditor` inline (Sửa tên, tìm/thêm/bỏ/lên/xuống Skill, `Cập nhật bản xem trước`, `Bỏ thay đổi`) + `Phạm vi & khoảng trống` + `PersonalRoadmapGraph` + `Căn cứ lựa chọn` + nút `Xác nhận tạo lộ trình` (hoặc thông báo rõ nếu `createAuthorized === false`) + `Hủy yêu cầu`. |
| `APPLY_QUEUED` / `VERIFYING` | Banner đang lưu & kiểm tra readback vào My Roadmap; giữ locator gốc, không nút tạo mới/retry effect. |
| `COMPLETED` | Verified (`readback` khớp): badge thành công + link `Mở lộ trình` (`/my-roadmaps/:planId`) + nút `Tạo lộ trình khác`. Nếu `APPLIED_THEN_CHANGED` / `APPLIED_UNVERIFIED`: cảnh báo đúng thực tế + link mở bản hiện tại. |
| `PARTIAL` / `FAILED` / `EXPIRED` / `CANCELLED` | Lý do tiếng Việt an toàn theo `operatorCommandRejectionMessage` / `outcome`; giữ nguyên lịch sử và nháp; `NO_EFFECT_FENCED` hoặc `PARTIAL` cho phép `recover` an toàn khi `canResumeOperatorTask(task) === true`. |
| `UNKNOWN` hoặc lost ACK | Banner **“Chưa xác định được kết quả”**; CHỈ có nút `Kiểm tra lại kết quả` (lookup-only qua `GET` / `recover`), tuyệt đối không có nút gửi lại hay tạo task thay thế. |

## 5. Target frontend architecture

Giữ canonical URL `/my-roadmaps/operator` để không phá caller hiện hữu; tiêu đề/copy giao diện là **Trợ lý AI**. Không tạo route `/ai` song song. Query params tương thích: `?conversation=C` mở hội thoại; `?task=T` mở task độc lập/lịch sử; `?conversation=C&workflow=T` dùng `workflow` làm focus hint sau khi xác minh liên kết qua `GET /api/learning-operator/tasks/:taskId` / `actionRecovery` (không giả định turn workflow luôn nằm trong 50 turns đầu của `getConversation`); `?mode=COMPANION|OPERATOR` và `?view=tasks` nhận diện một lần rồi normalize không redirect loop (không render tabs); cặp legacy `?conversation=C&task=T` tiếp tục từ chối an toàn vì mơ hồ quyền liên kết.

```text
apps/web-client/src/app/(learning)/my-roadmaps/operator/page.tsx (RSC catalog + URL validation)
  └─ AgentWorkspace (actor/session boundary, opt-in locked viewport, reducer)
       ├─ AgentWorkspaceSidebar (Hội thoại | Lộ trình đang làm | Bản nháp đang giữ | Quyền riêng tư)
       ├─ AgentChatTimeline (empty state + turns + inline workflow blocks)
       │    ├─ CompanionMarkdown + citations/related resources cards
       │    └─ RoadmapWorkflowCard (messages, toolTrace, status, confirm, recovery)
       │         └─ RoadmapProposalEditor (title, Skill search/add/remove/reorder, preview/graph)
       ├─ AgentChatComposer (availability strip, focus/source chips, textarea, / menu, draft CAS)
       └─ Overlays (CompanionContextPicker sheet, Inline Consent dialog, Privacy info, ConfirmDialog delete)
```

- **Hooks & State modules** trong `apps/web-client/src/components/roadmap/personal/operator/`:
  - `agent-workspace-state.ts`: `WorkspaceSelection`, `ComposerIntent`, `ParsedCommand` (`parseWorkspaceCommand`), `resolveWorkspaceSelection`, reducer guards.
  - `use-companion-session.ts`: load/paginate conversations, create conversation, send turn, poll turn, cancel turn, context resolution, clone/practice read-only helpers.
  - `use-operator-workflow.ts`: load/paginate active & selected tasks, handoff `/create-roadmap` + lost-ACK recovery, `/input`, `/messages`, `/proposal`, `/confirm`, `/cancel`, `/recover`, bounded polling.
  - `use-agent-workspace-draft.ts`: giữ nguyên 2-slot CAS (`COMPANION`/`OPERATOR`) + `isDeepLinkWorkspaceDraftDetached` + `beforeunload`.
- **Invariants bắt buộc:** Auth lấy từ Redux/sessionRevision + `personalApi` (`x-expected-user-id`); mọi async effect/poll check `generation` + `actorId` và abort khi unmount/navigation/logout; không auto-send sau consent refresh, reload hay mount; không dùng `localStorage` thay server linkage.

| Reuse / đổi / bỏ | Exact surface và quy tắc |
|---|---|
| Reuse | `companion-context-picker.tsx`, `companion-markdown.tsx`, `companion-turn-privacy.ts`, `companion-session-hint.ts`, `inference-recovery-status.tsx`, `learning-operator-state.ts`, `use-agent-workspace-draft.ts`, `agent-workspace-draft-status.tsx`, `personal-roadmap-graph.tsx` |
| Extract rồi replace | `learning-companion-panel.tsx`, `learning-operator-panel.tsx`: chuyển logic sang hooks/components mới; không mount ẩn cả hai panels |
| Migrate & remove khi cutover verified | `agent-workspace-navigation.tsx` và markup/copy hai chế độ; **migrate `agent-workspace-navigation.test.tsx`** (hiện dùng `readFileSync` regex trên 2 file panel cũ!) sang test hành vi trên `AgentWorkspace`/`AgentChatComposer` trước khi xóa 2 panel cũ |
| Adapt có scope | `operator/page.tsx`; `AppShell.tsx` (thêm prop opt-in `constrainedViewport` chỉ cho route này); `globals.css` chỉ bổ sung utility nhỏ nếu Tailwind class chưa đủ |
| Preserve APIs/trust boundary | `src/app/api/learning-companion/**`, `learning-operator/**`, `agent-workspace/drafts/[mode]`, `src/lib/server/*-bff.ts`, Kong JWT/header guards |
| Primitives | `ui/button.tsx`, `textarea.tsx`, `popover.tsx`, `dialog.tsx` (`Dialog`/`ConfirmDialog` + kiểm tra/bổ sung focus trap + error retention khi `onConfirm` fail) |
| Legacy / disabled readers | Giữ render/lookup lịch sử `CLONE`, `EDIT_OWNED_ROADMAP`, `ARCHIVE_CREATED_PLAN`, `PRACTICE` nếu user mở deep link cũ; không mở control tạo mới khi `capabilities` tắt |

## 6. Persistence, API compatibility và migration

### 6.1 Durable workflow entry — thay đổi backend nhỏ nhưng bắt buộc

**Confirmed source constraint:** `services/ai-service/src/learning-companion/companion.service.ts:prepareRoadmapAction()` (`line 3725-3748`) hiện chỉ nhận replay `ACTION_HANDOFF` có sẵn; fresh request trả HTTP `503`. Trong khi đó `bindAdmittedRoadmapAction()`, `recoverRoadmapAction()`, `OperatorTaskService.start(..., CompanionTaskBinding, ...)`, turn `actionRef/actionRecovery`, và Learning façade `PREPARE → ADMIT → BIND` (`agent-facade.controller.ts:772-847`) đã có sẵn. Direct `POST /api/learning-operator/tasks` không tự tạo linkage vào conversation. Active path là `AppModule → AgentFacadeModule → LearningCompanionFacadeController`; legacy `services/learning-service/src/modules/agent-owner/companion/` không được import và **không sửa mirror legacy service**.

**Đề xuất D1 để PO phê duyệt:** kích hoạt fresh `GOAL_TO_SKILLS` handoff trên `POST /api/learning-companion/conversations/:id/actions/roadmap` với các chi tiết contract bắt buộc sau:

1. **Additive schema (`packages/types/src/learning-companion.ts`):** mở rộng `createCompanionRoadmapActionRequestSchema` thêm 2 optional fields (giữ tương thích ngược): `backupConsent: consentSchema.optional()` và `selectedSkillRoadmapIds: z.array(catalogId).min(1).max(3).refine(...).optional()` (khớp `startOperatorTaskInputSchema`).
2. **Idempotent lost-ACK & `recovery: true` lookup ordering trong `prepareRoadmapAction()` / `recoverRoadmapAction()`:**
   - **Kiểm tra `existing` theo `(ownerId, requestId)` TRƯỚC khi check `conversation.revision === request.expectedRevision`!** Vì bước fresh creation làm tăng `conversation.revision`, nếu kiểm tra revision trước `existing` thì retry sau lost ACK sẽ lỗi `409 STALE_TASK` thay vì replay descriptor.
   - Trong `recoverRoadmapAction()` (`companion.service.ts:3821-3836`), khi `request.recovery === true`: tách nhánh **lookup-only recovery** dựa trên `existing` (`(ownerId, requestId)`) trước khi so khớp payload đầy đủ (`goal`, `expectedRevision`, `operatorConsent`), để khi reload gửi `{ recovery: true, requestId }` cho một handoff đã lưu `expectedRevision`/`operatorConsent` ở bước `PREPARED` hoặc đã sang `BOUND` (ở `3836, 3845, 3859`), server trả về descriptor `PREPARED` (để `admit` + `bind` tiếp tục) hoặc task đã `BOUND` mà **không** ném `409 REQUEST_MISMATCH`. Khi `recovery !== true` (client retry nguyên payload), vẫn giữ strict `requestHash` match đầy đủ.
   - Đồng bộ `bindPreparedRoadmapAction()` (`companion.service.ts:3216-3225`) và `turnView()` (`2766-2778`) để bảo toàn `selectedSkillRoadmapIds` + `backupConsent` trong `actionBinding` và cho phép `canRebindExistingRoadmapAction` (`learning-operator-state.ts:35-44`) xử lý được recovery khi `expectedRevision`/`operatorConsent` hiện diện.
3. **Fresh handoff validation & shared admission parity:** trước khi ghi turn mới, validate: actor active/allowed, `operatorTasks` khả dụng, interactive Development session (nếu active) cho phép `OPERATOR`, `request.operatorConsent` khớp **`operatorTasks.policy`** (`profileVersion` + `termsVersion`, không đối chiếu nhầm vào `companion.config`), và `backupConsent` khớp `getBackupConsentProfile` nếu có. Vì `OperatorTaskService.assertStartAvailable()` (`operator-task.service.ts:358-377`) hiện **không** kiểm tra global `maxLiveTasks` (`490`), `actorCapacityScope` (`481-482`) hay `UNKNOWN_OUTCOME` (`492-497`), bắt buộc **extract helper transactional dùng chung** (ví dụ `assertOperatorAdmissionAllowed(tx, actor, input, actorCapacityScope)`) từ `OperatorTaskService.start()` để `prepareRoadmapAction()` gọi ngay bên trong `prisma.$transaction` dưới `operatorAdmissionLock(tx)`: `lockConversation(tx, conversationId)` (`ACTIVE`, `!expired`, `revision === request.expectedRevision`, `termsVersion/profileVersion` khớp) → double-check zero active Companion turn và `assertOperatorAdmissionAllowed(...)` → tăng `conversation.nextSequence` + `conversation.revision` → tạo `LearningCompanionTurn` (`status: 'COMPLETED'`, `writerGeneration: activeGeneration(tx)`, `input: { kind: 'ACTION_HANDOFF', goal: maskOperatorGoal(request.goal), actionBinding: { phase: 'PREPARED', goal: maskOperatorGoal(request.goal), requestHash, operatorRequestId: request.requestId, taskRequestHash, expectedRevision: request.expectedRevision, operatorConsent: request.operatorConsent, replayHash, ...(selectedSkillRoadmapIds ? { selectedSkillRoadmapIds } : {}), ...(backupConsent ? { backupConsent } : {}) } }`).
4. **Canonical Hash & Admission parity:** `taskRequestHash` (kể cả fallback tại `2757, 3849`), `replayHash` (`3825`), `OperatorTaskService.start()` (`input` truyền `backupConsent` + `selectedSkillRoadmapIds`), và `LearningCompanionFacadeController.roadmapAction()` (`admissionPayload` gồm `selectedSkillRoadmapIds` nếu có trong `PreparedCompanionActionAdmission`) phải tính trên cùng canonical fields (gồm `selectedSkillRoadmapIds` và `backupConsent`); sai lệch bất kỳ trường nào sẽ gây `REQUEST_MISMATCH` khi recovery.
5. **Context isolation:** không copy chat transcript, `MY_ROADMAP`, `LESSON` hay notes sang Operator; chỉ nhận explicit `goal` + optional `selectedSkillRoadmapIds` (`SKILL_ROADMAP` công khai).
6. **Historical / Parked tasks (`actorCapacityScope`):** nếu Development DB còn task cũ từ trước phiên hiện tại đang kẹt ở `WAITING_INPUT` / `WAITING_CONFIRMATION` (`workerSlot IS NULL && leaseUntil IS NULL && acceptedAt < session.startsAt`), interactive Development session tái sử dụng exact `actorCapacityScope` pattern hiện có tại `operator-task.service.ts:481-482` để không chặn `maxActorTasks=1` oan, trong khi vẫn giữ nguyên global `maxLiveTasks` và vẫn chặn khi có `UNKNOWN_OUTCOME` hoặc `COMMITTED` chưa readback!

### 6.2 Drafts và navigation

`AiWorkspaceDraft` unique `(ownerId, mode)`; `packages/types/src/agent-workspace.ts` giữ strict `COMPANION`/`OPERATOR` schemas (`max 4000 chars`, `16KB` JSON, `expectedDraftId + expectedRevision + requestId` CAS). **Giữ contract 2 slots, không hứa per-thread drafts vô hạn ở v1.**

- Một composer tự chọn slot theo `ComposerIntent`: `chat` → `COMPANION`; `create-roadmap` / `workflow` (`clarification` | `feedback`) / `proposalEdit` → `OPERATOR`.
- Trước khi đổi intent hoặc chuyển thread: flush slot đang dirty; nếu save lỗi/409 conflict, chặn chuyển và giữ nội dung tại chỗ hoặc hiện cảnh báo rõ. Không báo `"Đã lưu"` từ optimistic state.
- Hai draft slots cũ vẫn mở lại được qua mục **Bản nháp đang giữ** trên sidebar; không dùng latest timestamp để tự xóa slot còn lại; không lộ tên lane backend lên UI.
- Deep link tới thread `B` khi slot đang giữ draft `A`: mở/đọc `B` không sửa `A` (`isDeepLinkWorkspaceDraftDetached`). Khi user bắt đầu chỉnh sửa trên `B` (gõ, quick prompt, `/` command hoặc đổi nguồn), hiện lựa chọn **Tiếp tục bản nháp cũ / Thay bằng nội dung mới / Giữ nguyên** trước khi ghi đè slot.
- **Handoff pending qua reload:** trước khi gọi `/actions/roadmap`, URL phải có `conversationId`, `COMPANION` slot lưu `conversationId + pendingSubmit.requestId`, và `OPERATOR` slot lưu `goal (+ selectedSkillRoadmapIds) + pendingSubmit.requestId`. Chỉ gọi POST khi cả hai CAS save đạt. Sau ACK, cập nhật `turnId/taskId` vào locator; khi reload còn `pendingSubmit`, ưu tiên khôi phục qua `POST /actions/roadmap` với `{ recovery: true, requestId }` (nhận cả kết quả `PREPARED` để bind tiếp lẫn task đã `BOUND`), không tự tạo request mới.
- **Actor/session isolation:** đổi userId/logout lập tức abort requests/timers đang chạy, clear toàn bộ caches/selection/focus/local proposal drafts; response/save muộn bị reject theo `generation` + `actorId`.

### 6.3 History và compatibility rollout

Không đổi `conversationId`/`taskId`/`requestId` hoặc migrate bảng history sang schema mới. Sidebar hợp nhất hai index bằng stable typed keys trong nhóm **Hội thoại** (pagination cursor riêng) và **Lộ trình đang làm** (cursor riêng; terminal deep link được pin tạm nếu không nằm trong trang active). Task đã link là entry con dưới conversation dựa trên server `actionRef`/`actionRecovery`. Không claim full-history search nếu chỉ lọc trang đã tải; không thêm rename/archive task khi API chưa có.

Giữ tương thích `?task`, `?conversation`, `?mode`, `?view=tasks`, `contextKind/id/courseId/lessonId`, `returnTo`; normalize một lần không redirect loop. Quyền mở URL không là quyền export source. Delete conversation giữ xác nhận `ConfirmDialog` (vẫn mở nếu fail) và không xóa committed My Roadmaps/receipts. Rollout bằng một cutover sạch trong cùng checkout (không giữ hai tab ẩn cho user).

## 7. Development Ready-to-Use và quyền vận hành

### 7.1 Mô hình 3 trạng thái vận hành (khắc phục hoàn toàn tình trạng “mặc định OFF”)

Hệ thống tách bạch và hiển thị trung thực 3 mức trạng thái khác nhau (cùng 2 sub-states sự cố) trên cả startup diagnostics lẫn UI capabilities:

| Trạng thái | Điều kiện thực tế | Khả năng sử dụng cho PO / Developer |
|---|---|---|
| **`SERVICE_RUNNING`** (`SAFE_OFF`) | Web, Auth, Catalog, Learning, AI (`combined`), Postgres, Redis, Kong, Kafka chạy và `/readyz=200`. Dispatch OFF, Apply OFF. | Đọc lịch sử, gõ & lưu nháp, xem task cũ, lookup UNKNOWN, dùng My Roadmaps & Catalog thủ công bình thường. **Không** gửi inference hoặc native CREATE. |
| **`INFERENCE_READY`** | `SERVICE_RUNNING` + `aiRuntimeAuthority=ACTIVE/KAFKA` + Gemini keys/profiles hợp lệ + Redis quota sẵn sàng + **active Development Session Grant** hợp lệ cho actor/route/caps/window. `ALLOW_APPLY=false`. | Chat Gemini Q&A, grounding/citations, `/create-roadmap`, clarification, chỉnh/sắp xếp Skills và **xem trước bản đồ lộ trình đầy đủ**. Chỉ khóa nút cuối `"Xác nhận tạo lộ trình"`. |
| **`CREATE_AUTHORIZED`** | `INFERENCE_READY` + `NEXEDU_OPERATOR_ALLOW_APPLY=true` ở **cả AI và Learning** + `nativeCreate` scope còn hiệu lực trong Grant (`maxEffects`, actor, expiry). | Đầy đủ `INFERENCE_READY` + kích hoạt nút `"Xác nhận tạo lộ trình"` (vẫn bắt buộc exact hashes, revision, revalidation, Owner receipt & readback). |
| `DEGRADED_CAPACITY` | Toàn bộ Gemini eligible projects đang HOLD/quota (hoặc OpenRouter backup held/disabled). | Composer vẫn gõ/lưu nháp; hiện thông báo tiếng Việt an toàn + đường dùng thủ công; không tự rotate key/reset HOLD. |
| `SESSION_EXPIRED` / `STOPPED` | Development Session Grant hết hạn, hết cap hoặc đã bị stop. | Fail closed không dispatch mới; giữ nguyên lịch sử, nháp & lookup UNKNOWN; hướng dẫn PO/dev cấp grant mới. |

### 7.2 Phân tích 5 nguyên nhân gốc khiến Development bị OFF & Operating Contract mới (`--agent-profile`)

Qua đối chiếu trực tiếp source hiện tại, có **5 nguyên nhân kỹ thuật** khiến Agent bị OFF hoặc không dùng được dù config hợp lệ:
1. `scripts/development/dev-services.mjs` mặc định khởi chạy cả `payment`, `notification`, `media` (vốn đang fail/drift ở §20.12 làm chết chùm toàn bộ stack), đồng thời chạy AI ở role `api`-only (`AI_PROCESS_ROLE=api`, khiến `canDispatchAiJobs` và `canConsumeAiJobs` trong `process-role.ts` đều `false`!).
2. `AI_PROVIDER_DISPATCH_ENABLED=false` và `NEXEDU_OPERATOR_ALLOW_APPLY=false` nằm rải ở local `.env` / override khiến mỗi lần mở Development phải sửa tay nhiều nơi.
3. `browserLiveSession()` (`services/ai-service/src/qualification/browser-live-session.ts`) là harness qualification một lần: hardcode trần **45 phút**, ném `INVALID_BROWSER_LIVE_RUNTIME` nếu `ALLOW_APPLY=true` hoặc `FALLBACK=true`, ném `OUTSIDE_SCOPE 403` chặn `prepareRoadmapAction()` (`/create-roadmap`), chặn chat tiếp trên conversation tạo trước `startsAt`, và tự gọi `browser.stop()` toàn phiên chỉ sau một lỗi `429/503`.
4. `QualificationCallBudget` chỉ sống trong RAM process + `browserLiveSession` dùng Redis `NX` theo `id`: hễ `ai-service` restart (kể cả do `nest start --watch` trong `pnpm dev`!) là phiên chết cứng, không resume được.
5. `CompanionService.capabilities()` và `OperatorController.capabilities()` không kiểm `aiRuntimeAuthority`, Redis hay Gemini pool health, và `OperatorController` không giao với `AgentOwnerService.policy.allowApply` của Learning — dẫn tới UI bật Send/Confirm nhưng bấm lại nhận 503.

**Giải pháp vận hành chuẩn — Đề xuất D2 (một lệnh khởi động, không sửa ENV lặp lại):**

- **Một lệnh khởi động chuyên Agent:** mở rộng `scripts/development/dev-services.mjs` thêm `--agent-profile <local-ignored-file>` và script root `"dev:agent": "node scripts/development/dev-services.mjs --agent-profile .agent-dev-profile.local.json --with-web"` (file profile local nằm trong `.gitignore`, **không** commit, **không** chứa API keys).
- **Subset cô lập (không chết chùm vì Payment/Notification/Media):** `--agent-profile` chỉ khởi động `auth-service`, `catalog-service`, `learning-service`, `ai-service` (ép `AI_PROCESS_ROLE=combined` cho Development), và `web-client`. Bỏ qua `payment`, `notification`, `media` nếu không cần cho Agent.
- **Preflight tự động & derive flags nhất quán:**
  1. Chạy `assert-development-env.mjs --connect` cho 4 owner (`auth`, `course`, `learning`, `ai`), kiểm Docker (`catalog-postgres`, `kafka`, `kong`) và Redis (`CACHE_REDIS_URL`).
  2. Kiểm tra `aiRuntimeAuthority`: phải là `ACTIVE` + `KAFKA`. Nếu đang `FROZEN` hoặc `DATABASE`, fail closed với hướng dẫn lệnh owner (`ai:background:activate`), **không** tự ý unfreeze ngầm một authority bị khóa an toàn.
  3. Đọc profile local + đối chiếu chữ ký/hash với grant hợp lệ, rồi **tự derive** env cho child processes qua `scripts/lib/runtime-environment.mjs`:
     - `SAFE_OFF`: `AI_PROVIDER_DISPATCH_ENABLED=false`, `NEXEDU_OPERATOR_ALLOW_APPLY=false`.
     - `INFERENCE_READY`: `AI_PROCESS_ROLE=combined`, `AI_PROVIDER_DISPATCH_ENABLED=true`, `NEXEDU_COMPANION_*` & `NEXEDU_OPERATOR_*` hợp lệ từ owner-local `.env`/profile, `NEXEDU_OPERATOR_ALLOW_APPLY=false`, đồng thời giữ `NODE_ENV=development` cho cả `ai-service` và `learning-service` (`dev-services.mjs:99` phải truyền `NODE_ENV` cho `learning-service` vì `agent-owner.policy.ts:25` yêu cầu).
     - `CREATE_AUTHORIZED`: như trên + `NEXEDU_OPERATOR_ALLOW_APPLY=true` cho **cả AI và Learning**, `LEARNING_DEVELOPMENT_CREATE_GRANT_JSON` (hoặc grant envelope tương ứng được allowlist tường minh trong `scripts/lib/runtime-environment.mjs:11-14`, chỉ scoped sang `learning-service`).
     - `webRuntimeEnvironment` tiếp tục lọc sạch, không bao giờ truyền keys/grants sang `web-client`.
  4. **Độc lập Gemini Primary vs OpenRouter HOLD:** nếu OpenRouter chưa đối soát HOLD (`NEXEDU_OPENROUTER_QUALIFIED=false`), profile vẫn giữ OpenRouter OFF (`NEXEDU_INFERENCE_FALLBACK_ENABLED=false`) trong khi **Gemini Primary (`INFERENCE_READY` / `CREATE_AUTHORIZED`) vẫn hoạt động bình thường**. Không tự rotate key hay reset HOLD.

- **Phân tích 45 phút, Restart & Bằng chứng Remaining Allowance (chốt kỹ thuật):**
  - **Reload browser / restart `web-client`, `auth`, `catalog`, `learning`:** KHÔNG làm mất phiên `INFERENCE_READY` của AI.
  - **Trần 45 phút & single-error `stop()`:** `DevelopmentSession` tách hoàn toàn khỏi `browserLiveSession()` (giữ `browserLiveSession` nguyên trạng cho qualification tests, hai chế độ loại trừ nhau). `DevelopmentSession` dùng cửa sổ `startsAt..expiresAt` do PO phê duyệt (ví dụ 8 giờ / phiên làm việc trong ngày hoặc cửa sổ finite theo approval) kèm finite caps (`maxPhysicalCalls`, `maxCountTokens`, `maxGenerate`, `maxInputTokens`, `maxOutputTokens`, `maxUsdMicros`, `nativeCreate.maxEffects`), và **không** tự tắt toàn phiên chỉ vì 1 lỗi `429/503` cục bộ trên 1 project (vẫn giữ nguyên request `UNKNOWN` và project cooldown/HOLD theo Central Manager).
  - **`ai-service` / `learning-service` process restart — Phản biện D2a vs D2b và Giải pháp Chốt (Zero-Migration Existing-Journal Recovery):**
    - **Vì sao bác bỏ cả D2a thuần túy lẫn D2b tạo bảng mới:**
      - *Nhược điểm của D2a cũ (in-memory + Redis `NX` fail-closed):* trong `pnpm dev`, `nest start --watch` hoặc một lần restart `ai-service` sẽ làm mất `QualificationCallBudget` trong RAM và khóa chết cả phiên dù grant vẫn còn hạn và còn quota.
      - *Vì sao D2b cũ (tạo 2 bảng mới `AgentDevelopmentGrant` & `LearningDevelopmentCreateGrant` + thêm cột `AiProviderAttempt.grantId` + 2 Prisma migrations) là **overengineering dư thừa**:* đối chiếu trực tiếp `services/ai-service/prisma/schema.prisma:261-353`, `qualification-call-budget.ts:54-98` và `services/learning-service/prisma/schema.prisma:1475-1509` cho thấy **toàn bộ dữ liệu ledger đã tồn tại sẵn trong DB hiện hành**:
        1. Ở **AI DB**, mọi lệnh gọi provider đều đã ghi durable vào `AiProviderRequest` + `AiProviderAttempt` (`phase: COUNT_TOKENS | GENERATE`, `dispatchState: NOT_SENT | RESERVED | DISPATCHING | SETTLED | UNKNOWN`, `reservedInputTokens`, `observedInputTokens`, `reservedOutputTokens`, `observedOutputTokens`, `reservedUsdMicros`, `observedUsdMicros`, `createdAt`) và `AiProviderDailyUsage` (`reservedUsdMicros`, `actualUsdMicros`). Đặc biệt, constructor `new QualificationCallBudget(limits, true, initialSnapshot)` (`qualification-call-budget.ts:54-98`) **đã hỗ trợ sẵn `initialSnapshot`** (`calls`, `countTokensCalls`, `generateCalls`, `inputTokens`, `outputTokens`, `usdMicros`, `reserved`, `seenRequestPhases`, `providerPhaseCalls`), giống hệt pattern `quotaRecoveryFromAttempts()` đã có tại `ai-capability.service.ts:1694-1720`!
        2. Ở **Learning DB**, mọi lệnh Owner CREATE đều đã là 1 dòng trong `AgentOwnerCommand` (`agent_owner_commands`, `schema.prisma:1475-1509`) với `kind: 'SKILLS'`, `state: 'PREPARED' | 'CONFIRMED' | 'APPLYING' | 'COMMITTED' | 'REVOKED' | 'EXPIRED' | 'UNKNOWN'`, và `grantAt` (được gán ngay khi `confirm()` chuyển sang `CONFIRMED` tại `agent-owner.service.ts:401-404`).
    - **Thiết kế chốt D2 (Zero-Migration Journal Recovery — Không tạo bảng mới, không chạy Prisma migration, vẫn sống sót qua restart an toàn):**
      1. **Binding & chống sửa đổi grant (`ai-service`):** file `.tmp/agent1-dev-session/<id>.json` + Redis key `nexedu:ai:dev-session:<id>` lưu `{ id, approvalHash, startsAt, expiresAt, status: 'ACTIVE' | 'STOPPED' }`. Khi `ai-service` khởi động lần đầu hoặc restart trong cùng cửa sổ `startsAt <= now < expiresAt`, đối chiếu `approvalHash` khớp tuyệt đối và `status === 'ACTIVE'` (nếu lệch `approvalHash`, `status === 'STOPPED'` hoặc quá hạn → fail closed ngay).
      2. **Reconciliation & tái tạo `QualificationCallBudget` từ `AiProviderAttempt` khi `ai-service` restart:** trong `onModuleInit()`, mở 1 transaction khóa `SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`:
         - Chuyển **tất cả** `AiProviderAttempt` có `createdAt >= session.startsAt` còn đang kẹt ở `dispatchState IN ('RESERVED', 'DISPATCHING')` (từ tiến trình cũ trước khi restart, bất kể `deadlineAt` còn hay hết) sang `dispatchState = 'UNKNOWN'`, `outcome = 'DEV_SESSION_RESTART_FENCED|CERTAINTY=UNKNOWN'`, `settledAt = now` (đồng thời chuyển `AiProviderRequest` cha đang `ADMITTED/PENDING/RUNNING` sang `UNKNOWN`) **mà không gọi `releaseBudget`** (giữ nguyên worst-case `reservedUsdMicros` trong `AiProviderDailyUsage`).
         - Quét toàn bộ `AiProviderAttempt` (`include: { request: true }`) có `createdAt >= session.startsAt` và (`dispatchState IN ('RESERVED', 'DISPATCHING', 'SETTLED', 'UNKNOWN')` hoặc `reservationId IS NOT NULL` hoặc `outcome = 'QUOTA_PENDING'`) để dựng `initialSnapshot`:
           - Cộng `calls`, `countTokensCalls` / `generateCalls`, `providerPhaseCalls`, và nạp `${attempt.request.requestId}:${attempt.phase}` vào `seenRequestPhases` (bảo toàn `noRetry: true` qua restart).
           - Với `GENERATE` ở `SETTLED`: cộng `observedInputTokens ?? reservedInputTokens ?? 0`, `observedOutputTokens ?? reservedOutputTokens ?? 0`, `Number(observedUsdMicros ?? reservedUsdMicros ?? 0n)` vào `used`.
           - Với `GENERATE` ở `UNKNOWN` (hoặc `RESERVED`/`DISPATCHING`): cộng `Math.max(reservedInputTokens ?? 0, observedInputTokens ?? 0)`, `Math.max(reservedOutputTokens ?? 0, observedOutputTokens ?? 0)`, `Math.max(Number(reservedUsdMicros ?? 0n), Number(observedUsdMicros ?? 0n))` vào `reserved` (bao phủ cả trường hợp `OVER_RESERVATION` tại `ai-capability.service.ts:1340-1346`, được `QualificationCallBudget.overLimit()` cộng trực tiếp với `used` khi kiểm trần).
         - Khởi tạo `new QualificationCallBudget(limits, true, initialSnapshot)`: tiếp tục đúng **remaining allowance** thực tế mà không bao giờ reset counter hay hoàn tiền `UNKNOWN`.
      3. **Kiểm soát `maxCreateEffects` từ `AgentOwnerCommand` sẵn có ở `learning-service` (Zero migration):**
         - Khi `CREATE_AUTHORIZED`, nạp envelope qua `LEARNING_DEVELOPMENT_CREATE_GRANT_JSON` (allowlist trong `scripts/lib/runtime-environment.mjs:11-14` chỉ cho `learning-service`, tách biệt hoàn toàn khỏi `NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON` của qualification 1-proposal).
         - Trong `AgentOwnerService.confirm()` (`agent-owner.service.ts:371-406`, vốn đã chạy transaction `Serializable` khóa `AgentOwnerTaskFence` và `AgentOwnerCommand`): lấy khóa `SELECT pg_advisory_xact_lock(hashtext(${`dev-create-grant:${grant.id}`}))`, dùng `databaseNow(tx)` kiểm tra `now >= startsAt && now < expiresAt`, `actor.userId` thuộc `allowedActors`, `currentCommand.kind === 'SKILLS'`, clamp `grantExpiresAt = min(grantExpiresAt, grant.expiresAt)` (để `activateWriter()`/`renewWriter()`/`execute()` đồng bộ TTL), rồi đếm trực tiếp trên bảng `agent_owner_commands` hiện có:
           `tx.agentOwnerCommand.count({ where: { kind: 'SKILLS', ownerId: { in: grant.allowedActors }, grantAt: { gte: new Date(grant.startsAt) }, id: { not: currentCommand.id }, state: { in: ['CONFIRMED', 'APPLYING', 'COMMITTED', 'UNKNOWN'] } } })`.
         - Nếu `count >= grant.maxCreateEffects` → từ chối `QUOTA_EXCEEDED` (429) / `OUTSIDE_SCOPE` (403). Nếu hợp lệ, `confirm()` cập nhật `state: 'CONFIRMED', grantAt: now` — chính dòng `AgentOwnerCommand` này là bản ghi đặt chỗ bền vững!
         - Trong `activateWriter()` và `execute()` (`authorize` callback tại `438`): kiểm tra lại grant còn hạn và `currentCommand.grantAt >= startsAt` trước khi chuyển `state: 'APPLYING'` và ghi receipt.
         - Trong `invalidate()` (`714-717`): logic hiện hữu chỉ chuyển `state: 'REVOKED'` khi `!uncertain && ['PREPARED', 'CONFIRMED'].includes(currentCommand.state)` (chưa sang `APPLYING`). Nhờ đó, hủy proposal sạch trước khi apply sẽ tự giải phóng slot (`REVOKED`), còn mọi lệnh đã sang `APPLYING`, `COMMITTED` hoặc `UNKNOWN` đều giữ nguyên trong tập đếm và tiêu thụ vĩnh viễn 1 slot qua mọi lần restart `learning-service`.
      4. *Không đụng job cũ:* `BackgroundJobDispatcherService` / `sweepStaleBindings` khi chạy trong `DevelopmentSession` chỉ xử lý outbox job có `createdAt >= session.startsAt` và `ownerId` thuộc `allowedActors`.

### 7.3 Capabilities API & UI phản ánh availability trung thực

- Nâng cấp `GET /api/learning-companion/capabilities` và `GET /api/learning-operator/capabilities` (bắt buộc cập nhật cả hai schema `.strict()` trong `@lms/types`: `companionCapabilitiesSchema` tại `packages/types/src/learning-companion.ts:966-1019` và `operatorCapabilitiesSchema` tại `packages/types/src/learning-operator.ts:28-39`, đồng thời điều chỉnh `superRefine` `enabled => reason === 'READY'` cho phù hợp các trạng thái mới):
  - `CompanionService.getCapabilities()` (`2555-2583`) không chỉ đọc `this.config` tĩnh mà phải gọi live readiness probe từ `AiCapabilityService` (kiểm tra `aiRuntimeAuthority.state === 'ACTIVE'`, Redis readiness, Gemini pool eligibility — không toàn bộ pool HOLD/exhausted, và active `DevelopmentSession` còn remaining budget).
  - Tại `LearningOperatorFacadeController.capabilities()`, giao `allowApply` từ AI với `this.owners.policy.allowApply` của Learning và số lượng `AgentOwnerCommand` (`kind: 'SKILLS'`, `grantAt >= grant.startsAt`, `state IN ('CONFIRMED', 'APPLYING', 'COMMITTED', 'UNKNOWN')`) so với `grant.maxCreateEffects`: `createAuthorized = ai.allowApply && this.owners.policy.allowApply && devCreateGrantAvailable`. Nếu AI trả `availabilityState = 'CREATE_READY'` nhưng Learning `allowApply === false` hoặc grant chưa sẵn sàng/hết slot, Facade bắt buộc hạ `availabilityState` xuống `'INFERENCE_READY'` (để UI không bao giờ báo sẵn sàng CREATE giả).
  - Chỉ trả các trường allowlisted an toàn (`availabilityState`: `'SAFE_OFF' | 'INFERENCE_READY' | 'CREATE_READY' | 'DEGRADED_CAPACITY' | 'SESSION_EXPIRED'`, `availabilityReason`, `createAuthorized`, `enabled`, `allowApply`, `termsVersion`, `profileVersion`, `backupConsentProfile`, `features`, `bounds`). **Cấm tuyệt đối** trả project IDs, API keys, Redis status, HTTP codes, `HOLD` hay `.env` flags lên client.

## 8. Risks, trade-offs và migration decisions

| Risk | Giảm thiểu / acceptance boundary |
|---|---|
| Redesign thành UI-only vì thiếu durable `/create-roadmap` entry | D1 sửa thẳng `prepareRoadmapAction` + additive schema + lost-ACK order; không mock linkage ở UI |
| Lifting TSX lớn làm rớt invariants (fencing, CAS, privacy, abort) | Tách hooks trước khi thay JSX, giữ helper `learning-operator-state.ts`/`use-agent-workspace-draft.ts`, viết regression trước |
| Một composer gửi nhầm lane hoặc làm mất edits thủ công | Explicit `ComposerIntent` chip, dirty-editor guard khóa feedback/confirm, no LLM intent guessing |
| Hai draft slots bị hiểu nhầm thành per-thread unlimited drafts | Sidebar hiện rõ mục **Bản nháp đang giữ**, dialog xác nhận thay thế rõ ràng khi mở deep link khác (D3) |
| User bấm gửi lại khi `UNKNOWN` gây tâm lý/kỳ vọng retry | `UNKNOWN` chỉ hiển thị nút lookup **“Kiểm tra lại kết quả”**; phân biệt chưa rõ admission vs đã dispatch |
| Saved profile bị hiểu thành LIVE vô hạn hoặc restart reset quota | Bắt buộc finite caps + `expiresAt` + tái tạo `QualificationCallBudget(limits, true, initialSnapshot)` trực tiếp từ `AiProviderAttempt` và đếm `AgentOwnerCommand` hiện có (zero DB migration, zero refund `UNKNOWN`) |
| `capabilities` nói ready nhưng `confirm()` fail vì AI/Learning lệch `ALLOW_APPLY` | `LearningOperatorFacadeController.capabilities()` giao cả `ai.allowApply && owner.allowApply` |
| Header/drawer/keyboard mobile che composer | Opt-in `AppShell` `constrainedViewport`, CSS grid `auto minmax(0,1fr) auto`, kiểm 1440/768/390/320px + focus trap |
| Skill/source bị thu hồi giữa lúc preview và confirm | `AgentOwnerService.confirm()` luôn `revalidate()` trong DB; UI cập nhật stale state, bỏ raw Skill ID ở fallback (`line 1449`) |
| Payment/Notification/Media drift làm chết Agent startup | `--agent-profile` chỉ khởi chạy subset `auth, catalog, learning, ai(combined), web` |

## 9. Implementation workstreams — một đợt bàn giao sản phẩm

Một delivery thống nhất: **W1 (Contracts & Handoff) → W2 (Unified UI/UX Cutover) + W3 (Development Always-Ready) → W4 (Integration, Real-Stack & Acceptance)**. Thực hiện tuần tự hợp lý (hoặc W2/W3 song song sau khi W1 chốt schema/capabilities contract), không mở phase mới và không ký xong khi chỉ mới đẹp UI mà Agent chưa chạy thật trên Development.

### W1 — Durable `/create-roadmap` handoff, schemas & frontend state contracts

**Files:**
- `@lms/types`: `packages/types/src/learning-companion.ts` (`backupConsent`, `selectedSkillRoadmapIds` cho `CreateCompanionRoadmapActionRequest`, `companionCapabilitiesSchema` `.strict()`), `packages/types/src/learning-operator.ts` (`operatorCapabilitiesSchema` `.strict()`), `packages/types/src/ai-service.ts` (`agentDevelopmentSessionSchema`).
- `ai-service`: `services/ai-service/src/learning-companion/companion.service.ts` (`prepareRoadmapAction`, `bindPreparedRoadmapAction`, `recoverRoadmapAction`, `getCapabilities` live probe qua `AiCapabilityService`), `services/ai-service/src/learning-operator/operator-task.service.ts` (shared `assertOperatorAdmissionAllowed` helper + `actorCapacityScope`), `services/ai-service/src/capabilities/ai-capability.service.ts`.
- `learning-service`: `services/learning-service/src/modules/agent-owner/facade/agent-facade.controller.ts` (truyền `selectedSkillRoadmapIds` ở `roadmapAction` nếu có, giao `allowApply` + hạ `availabilityState` ở `capabilities`).
- `web-client`: tạo `agent-workspace-state.ts`, chuẩn hóa `operator/page.tsx`, phối hợp `use-agent-workspace-draft.ts`.

- [ ] RED: `agent-workspace-state.test.ts` (parse `/create-roadmap`, quoted/code/unknown command, legacy URL normalization, deep link `?conversation=C&workflow=T` server-proof check, parent-locator recovery, two-slot CAS flush failure, actor switch reset).
- [ ] RED: extend AI `companion-action-recovery.test.ts`, `companion-intent-grounding.test.ts`, `companion-read.test.ts` (fresh `prepareRoadmapAction` trong interactive scope, lost-ACK replay khi `conversation.revision` đã tăng, `operatorConsent` validate theo `operatorTasks.policy`, `backupConsent` & `selectedSkillRoadmapIds` parity trong hashes, từ chối cross-actor/mismatch; giữ nguyên negative tests ở Safe-Off/qualification mode). Extend Learning `agent-facade.controller.test.ts` (`roadmapAction` + `capabilities` `allowApply` intersection).
- [ ] Implement W1 theo §6.1 & §7.3.
- [ ] GREEN & Review Gate D1: tất cả W1 tests PASS; independent review đối chiếu exact IDs, hash parity và Owner boundary trước W2/W3.

### W2 — Unified AI Chat Workspace UI/UX Cutover

**Files:** tạo `agent-workspace.tsx`, `agent-workspace-sidebar.tsx`, `agent-chat-timeline.tsx`, `agent-chat-composer.tsx`, `roadmap-workflow-card.tsx`, `roadmap-proposal-editor.tsx`, `use-companion-session.ts`, `use-operator-workflow.ts`; cập nhật `AppShell.tsx` (opt-in `constrainedViewport`), `operator/page.tsx`, các callers qua `rg '/my-roadmaps/operator|LearningCompanionPanel|LearningOperatorPanel'`; migrate & clean `agent-workspace-navigation.tsx` và hai panel cũ.

- [ ] RED: component/reducer tests cho 1 route không tabs; composer viewport dock; `/` command menu & keyboard (`ArrowUp/Down`, `Enter` chọn không submit, `Escape` không xóa text/hủy task, IME `isComposing`); inline consent flow (Companion vs Operator + optional backup); `RoadmapWorkflowCard` mọi states (`WAITING_INPUT`, `WAITING_CONFIRMATION` + dirty-edit guard + catalog gap/Skill search/Up-Down/rename, `APPLY_QUEUED/VERIFYING`, `COMPLETED`, `UNKNOWN` lookup-only); draft two-slot parked/replace UX; availability strip không silent-disable typing; bỏ raw ID tại fallback Skill (`learning-operator-panel.tsx:1449` equivalent).
- [ ] Extract logic từ `learning-companion-panel.tsx` & `learning-operator-panel.tsx` sang `use-companion-session.ts` & `use-operator-workflow.ts` (giữ nguyên abort/generation/actor guards, privacy filter, bounded polling, confirmation hashes).
- [ ] Build UI theo đúng wireframe & spec §3; migrate trước toàn bộ tests có coupling sang 2 panel cũ rồi mới xóa panel: `agent-workspace-navigation.test.tsx` (bỏ `readFileSync`), `learning-operator-state.test.ts` (bỏ `readFileSync('./learning-operator-panel.tsx')` ở dòng 306–311), `learning-companion-panel.continuity.test.tsx` (tách helper exports sang `agent-workspace-state.ts` hoặc module helper riêng), cùng `companion-markdown.test.tsx` và `companion-turn-privacy.test.ts`.
- [ ] Responsive/A11y pass: kiểm tra trên `1440×900`, `768×1024`, `390×844`, `320px` reflow / `200%` zoom, mobile virtual keyboard, drawer focus trap/`inert`/Escape/return focus, transcript auto-scroll & prepend position, WCAG 2.2 AA contrast/target-size và Disclosure Policy (zero raw errors/UUIDs/config).
- [ ] Remove `agent-workspace-navigation.tsx`, `learning-companion-panel.tsx`, `learning-operator-panel.tsx` sau khi cutover tests & callers xanh hoàn toàn.

### W3 — Development Always-Ready & Operating Contract (Zero DB Migration)

**Files:** `scripts/development/dev-services.mjs`, `scripts/lib/runtime-environment.mjs`, `package.json` (`dev:agent`), `services/ai-service/src/agent-core/policies/development-session.ts`, `services/ai-service/src/capabilities/ai-capability.service.ts`, `services/ai-service/src/learning-companion/companion.service.ts`, `services/ai-service/src/learning-operator/operator-task.service.ts`, `services/ai-service/src/learning-operator/jobs/background-job-{dispatcher,worker}.service.ts`, `services/learning-service/src/modules/agent-owner/{policies/agent-owner.policy.ts,agent-owner.service.ts}` (**không** sửa `prisma/schema.prisma`, **không** tạo migration mới).

- [ ] RED: `tests/tooling/development-startup-safety.test.ts` (subset service isolation không chạy/chết theo Payment/Notification/Media, `AI_PROCESS_ROLE=combined`, `NODE_ENV=development` trên cả AI & Learning, derive flags theo `SAFE_OFF`/`INFERENCE_READY`/`CREATE_READY`, `webRuntimeEnvironment` không lọt secrets); `test/agent-core/policies/development-session.test.ts` + AI capability/worker tests (grant expiry, tampered `approvalHash` bị reject, `INFERENCE_READY` cho Q&A + `/create-roadmap` preview khi `ALLOW_APPLY=false`, `CREATE_AUTHORIZED` cần cả `ALLOW_APPLY=true` lẫn finite `nativeCreate` scope + exact confirm trên `AgentOwnerCommand`, historical outbox jobs bị loại trừ, parked pre-session `WAITING_*` tasks không block `maxActorTasks`, restart reconciliation dựng lại `QualificationCallBudget` `initialSnapshot` từ `AiProviderAttempt` và ép in-flight `RESERVED`/`DISPATCHING` cũ sang `UNKNOWN` không refund, OpenRouter giữ `HOLD` độc lập với Gemini Primary); giữ nguyên passing tests cho `browserLiveSession` & `qualificationRuntime`.
- [ ] Implement loader, `DevelopmentSession` guard, journal-backed restart recovery trên `AiProviderAttempt` + `AgentOwnerCommand` (§7.2), và `/capabilities` truthfulness projection (§7.3).
- [ ] GREEN & Operator Safety Review: verify private effective config & logs không lộ secret; confirm không thể tự gia hạn TTL hoặc vượt finite caps.

### W4 — Integration, Real-Stack Safe-Off, Bounded LIVE & PO Acceptance

**Files/tests:** `tests/e2e/workspace-access-and-navigation.spec.ts` và `tests/e2e/roadmap/{learning-companion,learning-operator,learning-operator-actor-isolation}.spec.ts` (cập nhật các test đang điều hướng qua `?mode=`/`?view=tasks` sang unified workspace flow mới); cập nhật `AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md`, `AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md` và checkpoint implementation mới khi được authorize.

- [ ] **Gate 1 — Offline, Typecheck, Build & Independent Review:** chạy full unit/component/policy tests, `tsc --noEmit`, `web-client` build, `ai-service` build, `learning-service` build; independent code + security + disclosure + UX review toàn bộ diff cuối.
- [ ] **Gate 2 — Real-Stack `SAFE_OFF` Browser E2E (Playwright MCP + maintained specs):** chạy `pnpm dev:agent` với profile `SAFE_OFF`: xác minh 1 route không tabs, composer đúng viewport desktop/mobile, sidebar 3 nhóm, 2-slot draft CAS/deep-link detached/reload, actor isolation A↔B, legacy URLs, `UNKNOWN` lookup-only, availability banner & Send disabled reason an toàn (0 raw error, 0 console error, 0 inference call).
- [ ] **Gate 3 — Bounded Real Gemini LIVE Verification (CHỈ sau khi PO cấp fresh finite Development Grant):** chạy `pnpm dev:agent` với profile `INFERENCE_READY`:
  1. Companion Q&A → ordinal follow-up (`"Giải thích phần thứ hai"`).
  2. Grounding SQL → Python → clear context → `GENERAL` (không rò citation/source cũ).
  3. `/create-roadmap` trong cùng hội thoại → clarification → chọn/thay/sắp xếp Skills → góp ý hội thoại → xem trước mới → kiểm tra nút Confirm khóa an toàn khi `ALLOW_APPLY=false` (chỉ hiển thị thông báo đúng).
  4. Reload / recovery giữa phiên + kiểm tra restart behavior (khôi phục remaining allowance từ `AiProviderAttempt` & `AgentOwnerCommand` mà không reset budget) + OpenRouter HOLD vẫn cách ly an toàn.
- [ ] **Gate 4 — Bounded Native Owner CREATE Verification (CHỈ sau khi PO cấp riêng `CREATE_READY` / Owner-effect scope):** bật profile `CREATE_AUTHORIZED`, bấm nút **“Xác nhận tạo lộ trình”** trực tiếp từ preview card cuối trên UI → kiểm tra `COMMITTED` receipt, readback khớp `/my-roadmaps/:id`, duplicate-confirm idempotency (1 roadmap duy nhất) trên fixture riêng của lượt thử.
- [ ] **Bàn giao PO:** ghi exact commands, exit codes, DB/accounting readback và remaining gaps vào ledgers. Không tự ký `PO ACCEPTED` hoặc `Production READY`.

**Commands dự kiến khi implementation được authorize (không chạy trong lượt planning này):**

```text
pnpm --filter @lms/types exec tsc --noEmit && pnpm --filter @lms/types test
pnpm --filter web-client exec vitest run src/components/roadmap/personal/operator/
pnpm --filter web-client exec tsc --noEmit --incremental false
node scripts/development/with-web-environment.mjs -- pnpm --filter web-client build
pnpm --filter @lms/ai-service exec vitest run test/learning-companion/ test/learning-operator/ test/capabilities/ test/qualification/ test/agent-core/policies/
pnpm --filter @lms/ai-service exec tsc --noEmit --incremental false && pnpm --filter @lms/ai-service run build
pnpm --filter @lms/learning-service exec vitest run test/agent-facade/ test/agent-owner/
pnpm --filter @lms/learning-service exec tsc --noEmit --incremental false
vitest run tests/tooling/development-startup-safety.test.ts
```

## 10. Acceptance checklist và bằng chứng cần có

| # | Tiêu chí nghiệm thu hành vi thật (PO Acceptance) | Loại kiểm chứng & Bằng chứng bắt buộc |
|---|---|---|
| **A1** | Unified UI: một route `/my-roadmaps/operator`, 0 tab Companion/Operator, 1 sidebar, 1 transcript, 1 composer cố định đáy đúng viewport ở `1440×900`, `768×1024`, `390×844`, `320px`/zoom 200%, 0 tràn ngang, 0 form/consent trùng lặp. | W2 unit + W4 Safe-Off Playwright MCP + Desktop/Mobile focus/keyboard inspection |
| **A2** | Gemini Q&A & Grounding hoạt động thật trên Development với authorized profile: follow-up ordinal đúng referent, citations dẫn đúng nguồn, SQL → Python → clear `GENERAL` không leak source cũ, revoked/private source không xuất khẩu trái phép. | W4 Real Gemini LIVE E2E + DB/API readback |
| **A3** | `/create-roadmap` & nút “Tạo lộ trình” tạo đúng 1 server-bound workflow (`PREPARED → admit → BOUND`) trong cùng conversation; reload / lost ACK khôi phục đúng `conversationId` + `taskId`, không duplicate task/inference. | W1 CAS/recovery tests + W4 Real-Stack E2E & DB readback |
| **A4** | Toàn bộ workflow lập lộ trình ngay trong chat: clarification qua composer chip, search/chọn/thay/sắp xếp Skills (1–3), sửa tiêu đề, góp ý hội thoại, dirty-edit guard, `PersonalRoadmapGraph` & scope/gaps preview, reload giữ đúng state. | W2 interaction tests + W4 Real Gemini LIVE E2E |
| **A5** | Native Owner CREATE hoạt động khi được cấp quyền riêng (`CREATE_AUTHORIZED`): chỉ xác nhận từ nút inline trên preview card, giữ exact hashes/revisions/control epoch, trả receipt + readback khớp `/my-roadmaps/:id`, duplicate confirm vẫn tạo 1 roadmap duy nhất; khi `INFERENCE_READY` (`ALLOW_APPLY=false`), preview chạy đủ và Confirm khóa rõ ràng. | W3/W4 Real Owner CREATE E2E (separate approval) + negative `INFERENCE_READY` check |
| **A6** | Persistence, Draft CAS & Isolation: reload, deep link A/B, back/forward, 2 tab cùng actor (409 conflict rõ ràng), đổi actor/logout (clear/abort state cũ), xóa hội thoại giữ nguyên My Roadmaps đã lưu. | W1/W2 draft/actor tests + W4 Safe-Off Playwright E2E |
| **A7** | Development Always-Ready & Safety Edge Cases: 1 lệnh `pnpm dev:agent` khởi động sạch không chết theo Payment/Notification/Media; tách rõ `SERVICE_RUNNING` / `INFERENCE_READY` / `CREATE_AUTHORIZED`; khi expired / HOLD / restart / unavailable hiện thông báo tiếng Việt an toàn, composer vẫn gõ/lưu nháp được, `UNKNOWN` chỉ lookup-only, không reset budget/auto-renew. | W3 unit/policy tests + W4 startup, restart, expiry & HOLD verification |
| **A8** | Zero Security / Accounting Regression: giữ Kong JWT & actor/resource ownership, cross-service DB isolation, `ApiResponse<T>`, Disclosure Policy (0 raw error/UUID/secret ở UI & console), accounting/reservations/null usage/one-way fallback CAS/no replay. | W1–W3 regressions + Independent code/security review + W4 checks |

## 11. PO decisions trước implementation và trước execution

| Quyết định | Đề nghị cụ thể để PO chốt | Phạm vi |
|---|---|---|
| **D0 — Unified UX & Architecture** | Phê duyệt thiết kế 1 workspace tại `/my-roadmaps/operator` (0 tabs, sidebar 3 nhóm, inline `RoadmapWorkflowCard` + `RoadmapProposalEditor`, inline purpose-based consent, không model selector, giữ reader cho historical disabled modes). | Implementation approval (W2) |
| **D1 — Durable `/create-roadmap` Handoff** | Phê duyệt mở fresh `GOAL_TO_SKILLS` handoff trong `prepareRoadmapAction()` + sửa thứ tự idempotent replay + additive `backupConsent`/`selectedSkillRoadmapIds` + giao `allowApply` tại `LearningOperatorFacadeController.capabilities()`. | Implementation approval (W1) |
| **D2 — Development Always-Ready & Zero-Migration Journal Recovery** | Phê duyệt `pnpm dev:agent` (`--agent-profile`, isolate Payment/Notification/Media, `combined` role, tách `SERVICE_RUNNING`/`INFERENCE_READY`/`CREATE_AUTHORIZED`, OpenRouter HOLD độc lập) **VÀ cơ chế giữ remaining allowance qua restart không cần DB migration:** tái sử dụng `AiProviderAttempt` + `AiProviderDailyUsage` để dựng lại `QualificationCallBudget(limits, true, initialSnapshot)` (chuyển in-flight `RESERVED`/`DISPATCHING` cũ sang `UNKNOWN` không refund) ở AI, và đếm trực tiếp `AgentOwnerCommand` (`kind: 'SKILLS'`, `grantAt >= grant.startsAt`, `state IN ('CONFIRMED', 'APPLYING', 'COMMITTED', 'UNKNOWN')`) dưới `Serializable` + `pg_advisory_xact_lock(hashtext(...))` ở Learning. Bác bỏ việc tạo 2 bảng ledger mới (tránh overengineering và tránh schema migration không cần thiết). | Implementation approval (W3) |
| **D3 — Draft Storage Semantics** | Giữ 2 strict slots (`COMPANION`/`OPERATOR`) + parked/explicit replace UX; chưa mở per-thread unlimited drafts ở v1. | Implementation approval (W1/W2) |
| **D4 — Execution Approvals (tách riêng sau khi code xong)** | Sau khi W1–W3 hoàn tất offline + Safe-Off review: PO cấp (1) finite Development Grant (`INFERENCE_READY`) cho lượt LIVE Gemini Q&A + `/create-roadmap`, và (2) finite `CREATE_READY` scope riêng cho lượt Native CREATE acceptance. | Runtime LIVE / Owner effect ONLY (W4) |
| **D5 — Product Acceptance & OpenRouter HOLD** | PO nghiệm thu thực tế trên Development; giữ OpenRouter HOLD cho tới khi có authoritative reconciliation/eligible account riêng. Production / S1–S3 / Human validation giữ ngoài scope. | Post-W4 sign-off |

## 12. Trạng thái triển khai W1–W4 (20/11/2026)

**Trạng thái hiện tại:** `IMPLEMENTATION COMPLETE — LIVE/OWNER VALIDATION PENDING` (hoàn tất W1, W2, W3, Independent Code & Security Review `[P1]–[P3]` fixes, và W4 Gate 1 + Gate 2 `SAFE_OFF` real-stack Playwright verification; chưa bật D4 LIVE Gemini hoặc Native Owner CREATE khi chưa có runtime grant từ PO).
- **W1 (Contracts & Durable `/create-roadmap` Handoff):** Hoàn tất mở fresh `GOAL_TO_SKILLS` handoff trong `CompanionService.prepareRoadmapAction()` (`PREPARED → admit → BOUND`), idempotent replay BEFORE `conversation.revision`, `selectedSkillRoadmapIds` & `backupConsent`, lookup-only `{ recovery: true, requestId }` qua cả `PREPARED`/`BOUND`, parity `assertAdmissionInTransaction()`, `.strict()` capabilities + live readiness probe, giao `allowApply` tại `LearningOperatorFacadeController`. Verified: `@lms/types` build + 43/43 agent schema tests, `@lms/ai-service` Companion/Operator suites (28 files / 616 tests PASS, 8 DB/Redis suites skipped), `@lms/learning-service` `test/agent-facade/` + `test/agent-owner/` (7 files / 75 tests PASS, 1 DB file skipped).
- **W2 (Unified AI Chat Workspace):** Thay thế hoàn toàn 2 tab Companion/Operator trên `/my-roadmaps/operator` bằng một `AgentWorkspace` trên `AppShell` (`constrainedViewport` chỉ opt-in trên route workspace), 1 sidebar 3 nhóm (**Hội thoại**, **Lộ trình đang làm**, **Bản nháp đang giữ**), 1 timeline tích hợp `RoadmapWorkflowCard` + `RoadmapProposalEditor` (`44×44px` Skill buttons, zero raw Skill/placement IDs fallback, dirty-edit guard, `PersonalRoadmapGraph`), 1 bottom composer + `/` command menu + single-sheet combined consent + Owned Roadmap Edit modal. Xóa `agent-workspace-navigation.tsx`, `learning-companion-panel.tsx`, `learning-operator-panel.tsx`. Verified: `web-client` **13/13 files, 100/100 tests PASS**, `tsc --noEmit` exit 0.
- **W3 (`pnpm dev:agent` & Zero-Migration Journal Recovery):** Thêm `.gitignore` `/.agent-dev-profile.local.json`, script `pnpm dev:agent` (`scripts/lib/agent-dev-profile.mjs`, `scripts/development/dev-services.mjs` subset `auth/catalog/learning/ai/web-client`, cô lập khỏi Payment/Notification/Media, `NODE_ENV=development` trên `learning-service`, `AI_PROCESS_ROLE=combined`), `development-session.ts` tái dựng `QualificationCallBudget` từ `AiProviderAttempt` & chuyển in-flight `RESERVED`/`DISPATCHING` sang `UNKNOWN` không refund, `AgentOwnerService.confirm()` đếm `AgentOwnerCommand` dưới `Serializable` + `pg_advisory_xact_lock`. Verified: `tests/tooling/development-startup-safety.test.ts` **16/16 PASS**, `development-session.test.ts` **3/3 PASS**, `development-create-grant.test.ts` **2/2 PASS**, build & `tsc` exit 0 across packages/services.
- **Independent Review & `SAFE_OFF` Real-Stack Verification (Gate 2):** Subagent `research` rà soát `[P1]–[P3]` (tất cả 9 findings đã vá và re-test PASS). Chạy thật `pnpm dev:agent` chế độ `SAFE_OFF` đối chiếu Playwright MCP (`1440×900` + `390×844`, `0` console error/warning) và `tests/e2e/roadmap/agent-unified-workspace.spec.ts` (**2/2 PASS** across `1440×900`, `768×1024`, `390×844`, `320px`). Chưa chạy D4 LIVE Gemini / Native Owner CREATE (chưa có PO runtime grant).

### Lịch sử Planning review & đối chiếu source trước đó
- **Adversarial Independent Plan Review (`research` subagent) & Overengineering Audit:** đã thực hiện kiểm tra chéo độc lập bản plan với toàn bộ source code, schema Prisma, policy và test suite. Đã khóa toàn bộ 10 findings kỹ thuật (`0 [P0]`, `0` remaining `[P1]`), đồng thời **loại bỏ hoàn toàn phương án overengineering tạo 2 bảng DB mới + Prisma migration ở D2b**, thay bằng cơ chế khôi phục `QualificationCallBudget(limits, true, initialSnapshot)` trực tiếp từ `AiProviderAttempt` sẵn có và kiểm soát `maxCreateEffects` trực tiếp trên `AgentOwnerCommand` sẵn có.
- **Đối chiếu source trực tiếp:** đã kiểm chứng `operator/page.tsx`, `AppShell.tsx`, `public-page.tsx`, `use-agent-workspace-draft.ts`, `learning-operator-state.ts`, `packages/types/src/{agent-workspace,ai-service,ai-harness,learning-companion,learning-operator}.ts`, `services/ai-service`, `services/learning-service`, `scripts/{development/dev-services.mjs,lib/runtime-environment.mjs,lib/agent-dev-profile.mjs}`, và `tests/e2e/`.

---

## 13. Final Product Completion — Always-Ready Development & UI/UX Polish (20/11/2026)

> **Phạm vi mục này:** Không lập lại W1–W3. Mục này bổ sung đúng các lỗi gốc (root causes) đã xác minh trực tiếp trên source code, `.env`, DB, screenshot thực tế (`unified-desktop.png`, `unified-mobile.png`) và đã qua **Adversarial Plan Review** độc lập để biến kết quả W1–W3 thành một sản phẩm **thực sự dùng được ngay trên Development** với Gemini Primary sẵn sàng và UI/UX tinh gọn, nhất quán.

### 13.1. Root Cause Analysis & Phân loại vấn đề

| # | Vấn đề đã xác minh từ source / runtime / screenshot | Phân loại | Vị trí cụ thể | Ảnh hưởng thực tế |
|---|---|---|---|---|
| **R1** | `.agent-dev-profile.local.json` đang là `mode: "SAFE_OFF"` và `allowedActors: ["student.free@nexedu.test"]` (dùng email thay vì canonical `userId` `nexedu-canonical-student-free`). `deriveAgentProfileEnvironment()` ép `AI_PROVIDER_DISPATCH_ENABLED='false'` khi `SAFE_OFF`, còn `developmentSession.allows(actor.userId)` so khớp theo `userId` nên email luôn fail-closed (`ACTOR_NOT_ALLOWED`). Ngoài ra `dev-services.mjs:20` gọi `loadAgentDevProfileFromFile()` ở top-level không `try/catch` nên profile thiếu/hết hạn/lỗi làm crash exit 1 thay vì fallback `SAFE_OFF`, và chưa có CLI tạo/gia hạn/resolve `userId`. | `runtime configuration` + `confirmed defect` + `missing implementation` | `.agent-dev-profile.local.json`, `scripts/lib/agent-dev-profile.mjs:115-122`, `scripts/development/dev-services.mjs:20`, `services/ai-service/src/agent-core/policies/development-session.ts` | `pnpm dev:agent` luôn khởi động ở `SAFE_OFF` hoặc crash khi profile hết hạn/thiếu; sửa tay `mode` sang `INFERENCE_READY` vẫn bị chặn vì sai `actorId`. |
| **R2** | `AiCapabilityService.getAgentReadinessStatus()` không kiểm tra `authority.backgroundTransportLane === 'KAFKA'` (`authority()` ở dòng 1203 chỉ select `generation, state`) và không kiểm tra cả Kafka dispatcher producer lẫn worker consumer đang sống (`BackgroundJobDispatcherService` + `BackgroundJobWorkerService` theo dõi sự kiện `CRASH`/`DISCONNECT`/`STOP`). Ngoài ra `agent-facade.controller.ts:182` có thể trả `allowApply: true` ngay cả khi `raw?.enabled === false`. | `confirmed defect` | `services/ai-service/src/capabilities/ai-capability.service.ts:552-591,1203-1205`, `background-job-dispatcher.service.ts:27-46`, `background-job-worker.service.ts:62-89`, `agent-facade.controller.ts:182` | API có thể báo `INFERENCE_READY` (hoặc `allowApply: true`) nhưng POST turn trả `503` (sai lane) hoặc turn kẹt mãi ở `QUEUED` (worker/dispatcher chưa sẵn sàng hoặc consumer chết). |
| **R3** | `canRunAiInlinePumps('combined')` chỉ kiểm tra `NEXEDU_AGENT_BROWSER_LIVE_JSON === undefined`, không loại trừ `developmentSession()`. | `confirmed defect` | `services/ai-service/src/process-role.ts:15-17` | Ở chế độ `combined` + `developmentSession`, 1-second inline polling timers chạy thừa song song với Kafka dispatcher/worker. |
| **R4** | `effectiveQualExpiresAt` trong bước provider dispatch bỏ sót `devSession?.expiresAt`. | `confirmed defect` | `services/ai-service/src/capabilities/ai-capability.service.ts:948-952` | Request được admit sát giờ hết hạn có thể vượt qua `devSession.expiresAt` khi thực thi provider call. |
| **R5** | `QualificationCallBudget.hasRemainingBudget()` chỉ kiểm tra `maxPhysicalCalls`, `maxGenerateCalls`, `maxUsdMicros`, bỏ sót `maxCountTokensCalls`, `maxInputTokens`, `maxOutputTokens`; đồng thời readiness chưa phản ánh ngay thành `DEGRADED_CAPACITY` (`DEV_SESSION_CAP_REACHED`) khi bất kỳ giới hạn nào chạm `0`. | `confirmed defect` | `services/ai-service/src/capabilities/qualification-call-budget.ts:105-110`, `ai-capability.service.ts:552-591` | UI vẫn báo `INFERENCE_READY` và cho bấm Gửi rồi mới bị backend từ chối `429`. |
| **R6** | `services/ai-service/.env:42` đang có `NEXEDU_OPENROUTER_QUALIFIED=true` & `NEXEDU_INFERENCE_FALLBACK_ENABLED=true` nhưng thiếu `NEXEDU_OPENROUTER_QUOTA_BASELINE_JSON`. `agent-dev-profile.mjs:115-130` chỉ ép `NEXEDU_INFERENCE_FALLBACK_ENABLED='false'` mà bỏ trống `NEXEDU_OPENROUTER_QUALIFIED`, để `applyLocalEnvDefaults()` (`runtime-bootstrap.ts:8-13`) nạp lại `true` từ `.env`. | `runtime configuration` + `external provider limitation` | `services/ai-service/.env:42`, `scripts/lib/agent-dev-profile.mjs:115-130`, `services/ai-service/src/runtime-bootstrap.ts:8-13` | Drift `.env` làm rò cờ `NEXEDU_OPENROUTER_QUALIFIED=true` vào runtime Development dù OpenRouter đang ở trạng thái HOLD. |
| **R7** | Trả lời `WAITING_INPUT` clarification trong composer bị route nhầm sang `POST /tasks/:taskId/messages` thay vì `POST /tasks/:taskId/input` (và `use-operator-workflow.ts` chưa có hàm `sendInput()`). | `confirmed defect` | `apps/web-client/src/components/roadmap/personal/operator/agent-workspace.tsx:203-209`, `learning-operator-state.ts:232-234`, `use-operator-workflow.ts:459-467` | Người dùng trả lời câu hỏi làm rõ của `/create-roadmap` ngay trong chat sẽ bị backend từ chối thay vì tiếp tục workflow. |
| **R8** | UI vẫn cho gửi trong các trạng thái backend chắc chắn từ chối: (a) nhấn `Enter` tại `agent-chat-composer.tsx:361-370` gọi `onSubmit()` bỏ qua `canSubmit`/`busy`/`activeTurnPending`; (b) `agent-workspace.tsx:545` kiểm tra `companion.capabilities?.enabled` khi `inWorkflowReply`; (c) không khóa Companion chat khi `activeWorkflowTask` đang `QUEUED`/`RUNNING`/`APPLY_QUEUED`/`VERIFYING`/`UNKNOWN` (backend luôn trả `429 BUSY` ở `companion.service.ts:3196-3199`) hoặc khi `inWorkflowReply && proposalEdited`; (d) `onToggleSkillId` (`:577-579`) chưa chặn vượt quá 3 Skill ở state updater. | `confirmed defect` | `agent-chat-composer.tsx:361-370`, `agent-workspace.tsx:162-165,545,577-579`, `companion.service.ts:3196-3199` | Nhấn Enter ở `SAFE_OFF`/hết hạn hoặc gửi chat khi task đang chạy/UNKNOWN gây lỗi `429 BUSY`/reject không đáng có. |
| **R9** | `prepareRoadmapInConversation()` không lưu `pendingSubmit: { requestId }` vào CAS workspace draft (sau khi có `conversationId`, trước `POST /conversations/:id/actions/roadmap`). | `confirmed defect` | `apps/web-client/src/components/roadmap/personal/operator/use-companion-session.ts:1129-1165,1594-1626` | Mất ACK / reload đúng lúc gọi `/create-roadmap` không tự gọi `GET /turns?requestId=...` để khôi phục turn `PREPARED`/`BOUND`. |
| **R10** | Bộ chọn Skill trên composer render toàn bộ `supportedSkills` thành mảng pill `flex-wrap` bên trong `<details>`. | `UX improvement` | `apps/web-client/src/components/roadmap/personal/operator/agent-chat-composer.tsx:241-269` | Khi có nhiều Skill, khu vực chọn Skill phình to thành “bức tường chip”, chiếm viewport và khó tìm Skill đúng. |
| **R11** | Nhân đôi cảnh báo trạng thái (timeline `<Alert>` + composer availability strip), header subtitle lặp sidebar, empty state dư padding dọc, và footer composer hiển thị `"Đã lưu bản nháp trong NexEdu"` ngay cả khi chưa đăng nhập (guest). | `UX improvement` + `confirmed defect` | `agent-chat-timeline.tsx`, `agent-workspace.tsx`, `agent-chat-composer.tsx` (xác minh trên `unified-desktop.png`) | Giao diện rối mắt khi AI tạm tắt hoặc guest; thông tin trạng thái lặp lại và sai ngữ cảnh ở guest mode. |
| **R12** | `RoadmapProposalEditor` mở sẵn `PersonalRoadmapGraph` (`open`) đẩy thanh nút **Xác nhận / Chỉnh sửa / Hủy** xuống dưới fold, trong khi danh sách Skill đã chọn bị giấu trong `<details>` đóng. | `UX improvement` | `apps/web-client/src/components/roadmap/personal/operator/roadmap-proposal-editor.tsx:303` | Người dùng phải cuộn dài mới thấy nút xác nhận và không thấy ngay 1–3 Skill đang nằm trong đề xuất. |
| **R13** | Composer `<Textarea>` dùng `text-sm` (`14px`) gây iOS Safari auto-zoom; nút Gửi disabled chưa gắn `aria-describedby` tới lý do trạng thái. | `UX improvement` | `apps/web-client/src/components/roadmap/personal/operator/agent-chat-composer.tsx:372` | Trải nghiệm mobile iOS bị zoom giật; screen reader không đọc được lý do nút Gửi bị khóa. |

> **Xác nhận không cần đổi kiến trúc/migration:** `development-session.ts` đã dựng lại `QualificationCallBudget` từ `AiProviderAttempt` (`createdAt >= session.startsAt`) và chuyển in-flight `RESERVED`/`DISPATCHING` cũ sang `UNKNOWN` không refund; `AgentOwnerService.confirm()` (`agent-owner.service.ts:402-413`) đã đếm `AgentOwnerCommand` dưới `Serializable` + `pg_advisory_xact_lock`. `services/ai-service/.env` đã có sẵn 2 Gemini free-tier projects hợp lệ (`1070931697961`, `415316540602`) cùng policy flags (`NEXEDU_COMPANION_ENABLED=true`, `NEXEDU_OPERATOR_ENABLED=true`, `NEXEDU_OPERATOR_ALLOW_APPLY=false`). Toàn bộ phần lõi accounting/journal/recovery được **tái sử dụng nguyên trạng**.

---

### 13.2. Thiết kế Development Always-Ready Operating Contract

#### 1. Nguyên tắc vận hành `pnpm dev:agent` (bỏ `SAFE_OFF` mặc định khi cấu hình & quyền hợp lệ)

- **Auto `INFERENCE_READY` khi profile hợp lệ:** Khi chạy `pnpm dev:agent`, `scripts/development/dev-services.mjs` bọc `loadAgentDevProfileFromFile()` trong `try/catch`. Nếu `.agent-dev-profile.local.json` (gitignored) tồn tại, đúng schema, chữ ký `approvalHash` hợp lệ (khớp `computeAgentDevProfileHash()`), `now < expiresAt`, `mode` là `"INFERENCE_READY"` (hoặc `"CREATE_AUTHORIZED"`), và `allowedActors` chứa canonical `userId` hợp lệ:
  - Tự động nạp `AI_PROVIDER_DISPATCH_ENABLED='true'`, `AI_PROCESS_ROLE='combined'`, `NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON=<serialized>`, ép `NEXEDU_INFERENCE_FALLBACK_ENABLED='false'` **VÀ** `NEXEDU_OPENROUTER_QUALIFIED='false'` (trừ khi `openRouterFallbackAllowed === true`), giữ `NEXEDU_OPERATOR_ALLOW_APPLY='false'` (ở `INFERENCE_READY`) và **không yêu cầu chỉnh ENV hay bật cờ thủ công sau mỗi lần restart**.
  - Ở `mode: "CREATE_AUTHORIZED"` (chỉ khi PO cấp quyền riêng có `maxCreateEffects` hữu hạn & `approvalRef` riêng), mới nạp `NEXEDU_OPERATOR_ALLOW_APPLY='true'` + `LEARNING_DEVELOPMENT_CREATE_GRANT_JSON` vào `learning-service`.
- **Fail-closed không crash khi không hợp lệ:** Nếu `.agent-dev-profile.local.json` thiếu, hết hạn, sai hash, `mode: "SAFE_OFF"`, hoặc `allowedActors` chứa email có `@` (sai format `userId`):
  - `dev-services.mjs` **không exit 1**, mà fallback về synthetic `SAFE_OFF` profile (`AI_PROVIDER_DISPATCH_ENABLED='false'`, `NEXEDU_INFERENCE_FALLBACK_ENABLED='false'`, `NEXEDU_OPENROUTER_QUALIFIED='false'`), in rõ 1 dòng lý do + lệnh `pnpm dev:agent:profile ...` để khởi tạo/gia hạn. Không bao giờ tự gia hạn (`no auto-renew`), không cấp hạn mức vô hạn (`no unlimited`).
- **Tiện ích quản lý profile cục bộ (`pnpm dev:agent:profile`):**
  - Bổ sung 1 script mỏng `scripts/development/agent-dev-profile-cli.mjs` (tái sử dụng `computeAgentDevProfileHash()` trong `scripts/lib/agent-dev-profile.mjs`).
  - Hỗ trợ `--mode INFERENCE_READY|CREATE_AUTHORIZED|SAFE_OFF --actors <email-or-userId,...> --hours <N> --max-calls <N> [--max-create <N>] --approval-ref <ref>`.
  - Tự động tra cứu `users.email -> users.id` trong Auth DB khi truyền email (ví dụ `learner@nexedu.test` → `nexedu-canonical-student-free`), ghi canonical `userId` vào `.agent-dev-profile.local.json`, và từ chối chạy nếu không resolve được actor active.
  - `validateAgentDevProfile()` bổ sung kiểm tra từ chối nếu bất kỳ phần tử nào trong `allowedActors` chứa `@` hoặc chuỗi rỗng.

#### 2. Siết chặt Live Readiness Probe (cấm báo `INFERENCE_READY` ảo, giữ nguyên strict 5-value enum)

**Contract Schema (zero churn):** Giữ nguyên `agentAvailabilityStateSchema` (`packages/types/src/ai-harness.ts:23-29`) với đúng 5 giá trị `SAFE_OFF | INFERENCE_READY | CREATE_READY | DEGRADED_CAPACITY | SESSION_EXPIRED` để không làm vỡ `companionCapabilitiesSchema.parse()` (`companion.service.ts:2608`), `operator.controller.ts`, `agent-facade.controller.ts` và `companion-workspace-helpers.ts`. Các mã chi tiết (`WORKER_UNAVAILABLE`, `PROVIDER_UNAVAILABLE`, `TRANSPORT_LANE_INACTIVE`, `DEV_SESSION_EXPIRED`, `ACTOR_NOT_ALLOWED`, `DEV_SESSION_CAP_REACHED`) được đặt trong `availabilityReason`.

`AiCapabilityService.getAgentReadinessStatus(actorId?)` chỉ trả `availabilityState: 'INFERENCE_READY'` (hoặc `'CREATE_READY'`) và `enabled: true` khi **tất cả 6 điều kiện thực tế** đều đúng tại thời điểm truy vấn:

1. **Dispatch & Profile hợp lệ:** `AI_PROVIDER_DISPATCH_ENABLED === 'true'`, `developmentSession` đang active, `Date.now() < Date.parse(devSession.expiresAt)`, và `devSession.hasRemainingBudget() === true` (trong `qualification-call-budget.ts:105-110` bổ sung kiểm tra cả `maxCountTokensCalls`, `maxInputTokens`, `maxOutputTokens`). Nếu có `actorId`, `devSession.allows(actorId)` phải `true`. Hết hạn → `SESSION_EXPIRED` (`DEV_SESSION_EXPIRED`); hết bất kỳ budget nào → `DEGRADED_CAPACITY` (`DEV_SESSION_CAP_REACHED`); sai actor → `SAFE_OFF` (`ACTOR_NOT_ALLOWED`).
2. **Authority & Transport Lane khớp thực thi:** `authority()` (`ai-capability.service.ts:1203-1205`) select thêm `backgroundTransportLane: true`; yêu cầu `authority.state === 'ACTIVE'` **VÀ** `authority.backgroundTransportLane === 'KAFKA'` (khớp điều kiện bắt buộc tại `companion.service.ts:3186` và `operator-task.service.ts:391`). Nếu khác `KAFKA` → `DEGRADED_CAPACITY` (`TRANSPORT_LANE_INACTIVE`).
3. **Dispatcher Producer & Worker Consumer thực sự sống (không tạo circular DI):**
   - Để tránh circular module dependency giữa `CapabilitiesModule` (leaf module) và `BackgroundJobsModule`, `BackgroundJobsModule.onModuleInit()` đăng ký một callback probe lên `AiCapabilityService` (tái sử dụng đúng pattern `onJobEnqueued` tại `background-jobs.module.ts:56-60`).
   - Callback kiểm tra **cả hai** `BackgroundJobDispatcherService.isReady()` (Kafka producer connected) **VÀ** `BackgroundJobWorkerService.isReady()` (KafkaJS consumer connected & không gặp `CRASH`/`DISCONNECT`/`STOP`).
   - Khi chạy ở `AI_PROCESS_ROLE=combined` (chế độ `pnpm dev:agent`), cả dispatcher và worker đều phải ready; khi chạy `api`-only trong `pnpm dev:services` mà không có worker đăng ký (trừ khi multi-process phục vụ riêng biệt được cấu hình rõ), readiness trả `DEGRADED_CAPACITY` (`WORKER_UNAVAILABLE`), không bao giờ báo `INFERENCE_READY`.
   - Tại `LearningOperatorFacadeController.capabilities()` (`agent-facade.controller.ts:182`), khóa `allowApply` bằng `raw?.enabled === true` để không bao giờ trả `allowApply: true` khi AI đang `DEGRADED_CAPACITY`/`SAFE_OFF`.
4. **Gemini Primary khả dụng độc lập với OpenRouter:** `resolveCapabilityProfile()` cho lane tương ứng có `enabled === true` và Gemini quota/project pool còn ít nhất 1 project đủ điều kiện (không bị HOLD/exhausted). Trạng thái `HOLD` hoặc thiếu baseline của OpenRouter **không được phép** làm vô hiệu hóa Gemini Primary khi `openRouterFallbackAllowed === false`. Nếu toàn bộ Gemini pool tạm hết/lỗi → `DEGRADED_CAPACITY` (`PROVIDER_UNAVAILABLE`).
5. **Dispatch Deadline Clamp:** Tại `ai-capability.service.ts:948-952`, bổ sung `devSession?.expiresAt` vào `effectiveQualExpiresAt = Math.min(...)` để không có provider call nào chạy quá hạn grant.
6. **Không chạy trùng inline pumps:** Cập nhật `canRunAiInlinePumps()` trong `process-role.ts` trả `false` khi `developmentSession()` đang active (chỉ để Kafka dispatcher/worker xử lý, giảm tải DB polling 1s thừa).

#### 3. Khôi phục allowance sau restart & Tách trạng thái lỗi rõ ràng

- **Restart persistence (đã chứng minh trên journal hiện có):** Khi restart `pnpm dev:agent` (hoặc hot-reload `ai-service`), `.agent-dev-profile.local.json` giữ nguyên `id`, `startsAt`, `expiresAt`, `maxCalls`, `approvalHash`. `reconcileDevelopmentSession()` đọc `AiProviderAttempt` (`createdAt >= startsAt`) để dựng đúng `remainingCalls` và fence in-flight `RESERVED`/`DISPATCHING` sang `UNKNOWN` không refund; `AgentOwnerService.confirm()` đếm `AgentOwnerCommand` (`grantAt >= startsAt`, `state IN ('CONFIRMED','APPLYING','COMMITTED','UNKNOWN')`). Không reset budget, không tạo bảng mới.
- **Mapping trạng thái ra UI an toàn (tuân thủ `AGENT-POLICY.md` Disclosure Policy — không lộ tên provider/env/HOLD/UUID hoặc từ ngữ kỹ thuật nội bộ ở learner UI):**

| `availabilityState` (`availabilityReason`) | Ý nghĩa vận hành | Hành vi UI (1 availability strip duy nhất) |
|---|---|---|
| `INFERENCE_READY` | Gemini Primary sẵn sàng, dispatcher + worker & Kafka sống, grant còn hạn & còn budget (`ALLOW_APPLY=false`). | Cho phép gửi Q&A và `/create-roadmap` (clarification, chọn Skill, góp ý, xem trước). Nút **“Xác nhận tạo lộ trình”** khóa với chú thích rõ ràng rằng đang ở chế độ xem trước. |
| `CREATE_READY` | Như `INFERENCE_READY` + `learning-service` có `developmentCreateGrant` hợp lệ (`ALLOW_APPLY=true`). | Toàn bộ Q&A, `/create-roadmap` và nút **“Xác nhận tạo lộ trình”** hoạt động đầy đủ. |
| `SAFE_OFF` (`ACTOR_NOT_ALLOWED` / mặc định) hoặc `SESSION_EXPIRED` (`DEV_SESSION_EXPIRED`) | Chưa bật quyền vận hành, hết hạn phiên, hoặc tài khoản chưa được cấp quyền sử dụng. | Hiển thị 1 strip tiếng Việt trung tính, an toàn (không nêu tên env/provider/nội bộ). Composer vẫn cho gõ & giữ nháp, lịch sử & recovery vẫn đọc được. |
| `DEGRADED_CAPACITY` (`DEV_SESSION_CAP_REACHED`) | Hết allowance của phiên hiện tại. | Strip báo trợ lý đã đạt giới hạn phiên hiện tại; lịch sử/bản nháp vẫn nguyên vẹn. |
| `DEGRADED_CAPACITY` (`WORKER_UNAVAILABLE` / `PROVIDER_UNAVAILABLE` / `TRANSPORT_LANE_INACTIVE`) | Worker/Kafka chưa sẵn sàng hoặc dịch vụ AI tạm gián đoạn. | Strip báo trợ lý đang tạm gián đoạn + nút **“Kiểm tra lại”** (`onRetryCapabilities`) gọi refresh capabilities; không khóa cứng sidebar/history/recovery. |

---

### 13.3. Thiết kế tinh chỉnh UI/UX toàn diện (dựa trên screenshot & source hiện tại)

Giữ nguyên kiến trúc 1 workspace duy nhất (`/my-roadmaps/operator`, 0 tab, 1 sidebar, 1 transcript, 1 composer) đã dựng ở W2, tập trung xử lý dứt điểm 6 điểm UX/bug thực tế:

1. **Sửa đúng routing `WAITING_INPUT` vs `WAITING_CONFIRMATION`, chặn gửi bằng phím `Enter` và khóa đúng mọi trạng thái backend sẽ từ chối:**
   - Tách helper trong `learning-operator-state.ts`: `canSubmitOperatorInput(task)` (`status === 'WAITING_INPUT'`) và `canSendOperatorFeedback(task)` (`status === 'WAITING_CONFIRMATION'`).
   - Bổ sung `sendInput(answer: string)` trong `use-operator-workflow.ts` gọi `POST /api/learning-operator/tasks/:taskId/input` với `{ requestId, expectedTaskRevision, answer }` (khớp `packages/types/src/learning-operator.ts:109`).
   - Trong `agent-workspace.tsx`:
     - Khi `task.status === 'WAITING_INPUT'`, submit từ composer gọi `operatorWorkflow.sendInput(activeValue)`.
     - Khi `task.status === 'WAITING_CONFIRMATION'`, submit từ composer gọi `operatorWorkflow.sendMessage(activeValue)`.
     - Khóa `canSubmit` bất cứ khi nào `activeWorkflowTask` đang ở trạng thái `QUEUED | RUNNING | APPLY_QUEUED | VERIFYING | UNKNOWN` (kể cả khi `inWorkflowReply === false`, vì `companion.service.ts:3196-3199` luôn trả `429 BUSY`), hoặc khi `inWorkflowReply && operatorWorkflow.proposalEdited` (nhắc người dùng lưu/cập nhật bản xem trước trước khi gửi góp ý).
     - `canSubmit` kiểm tra đúng lane: `inWorkflowReply` kiểm tra `operatorWorkflow.capabilities?.enabled && !workflowBusy && !workflowUnknown && !operatorWorkflow.proposalEdited`; `intentKind === 'create-roadmap'` kiểm tra `companion.capabilities?.enabled && operatorWorkflow.capabilities?.enabled && !workflowBusy && !workflowUnknown`; chat thường kiểm tra `companion.capabilities?.enabled && !workflowBusy && !workflowUnknown`.
   - Trong `agent-chat-composer.tsx:361-370`: thêm guard cho phím `Enter`: `if ((!canSubmit && !hasPending) || (!value.trim() && !hasPending) || busy || activeTurnPending) return;` để không bao giờ vượt qua nút Gửi đang disabled.
   - Trong `agent-workspace.tsx:577-579`: chặn `prev.length >= 3` ngay trong `onToggleSkillId` state updater.
2. **Bền vững lost-ACK cho `/create-roadmap` (khớp contract `use-companion-session.ts:1594-1626`):**
   - Trong `use-companion-session.ts` (`prepareRoadmapInConversation`), lưu `pendingSubmit: { requestId }` vào CAS workspace draft **sau khi có `conversationId`** (`:1129`) và **trước khi gọi** `POST /conversations/:id/actions/roadmap` (`:1147`), xóa khi nhận 2xx hoặc lỗi terminal 4xx.
   - Khi reload sau lost-ACK, luồng recovery sẵn có (`GET /conversations/:id/turns?requestId=...`) định vị đúng turn `PREPARED` hoặc `BOUND` (do `companion.service.ts:4081-4089` hỗ trợ cả hai), refresh conversation để hiển thị ngay `RoadmapWorkflowCard` (nếu đã `BOUND`) hoặc nút recovery của turn `PREPARED` (gọi `{ recovery: true, requestId }`), và giữ nguyên bản nháp nếu `404`.
3. **Thay “bức tường Skill chips” bằng Searchable Skill Selector gọn (`agent-chat-composer.tsx`):**
   - Trong chế độ `/create-roadmap`, thay khối `flex-wrap` hiển thị toàn bộ `supportedSkills` bằng popover/panel gọn có:
     - Hàng chip **Skill đã chọn (0–3)** hiển thị rõ thứ tự + nút xóa `×` (dễ thấy, không chiếm chỗ).
     - Ô **tìm kiếm Skill** (`input` lọc instant theo tên/nhóm trên danh sách `supportedSkills`).
     - Danh sách kết quả giới hạn chiều cao (`max-h-44 overflow-y-auto`), tối đa ~6 mục hiển thị cùng lúc, mỗi mục là row gọn có trạng thái đã chọn (`aria-pressed` / checkmark), vô hiệu hóa chọn thêm khi đủ 3 Skill.
   - Khi chưa bật `/create-roadmap` (chat thường), khối chọn Skill ẩn hoàn toàn để giữ composer gọn tối đa.
4. **Hợp nhất Availability Strip, thêm nút “Kiểm tra lại”, giảm khoảng trắng thừa & sửa lỗi guest draft footer:**
   - **Một status strip duy nhất:** Khi `!actorId` hoặc AI unavailable/loading, chỉ hiển thị **1** availability strip gọn ngay trên composer (ẩn `<Alert>` trùng lặp trong `agent-chat-timeline.tsx`). Khi `availabilityReason` là lỗi tạm thời (`WORKER_UNAVAILABLE` / `PROVIDER_UNAVAILABLE` / `TRANSPORT_LANE_INACTIVE`), hiển thị nút **“Kiểm tra lại”** (`onRetryCapabilities` nối từ `agent-workspace.tsx` → `agent-chat-composer.tsx`, helper phân loại trong `companion-workspace-helpers.ts`).
   - **Thu gọn Header & Empty State:** Bỏ subtitle lặp lại trên top bar (chỉ giữ tiêu đề workspace + badge trạng thái gọn + nút nguồn học/xóa ngữ cảnh); giảm padding dọc empty state để lời chào + 3 gợi ý nhanh + composer nằm gọn và cân đối trong 1 màn hình `1440×900` và `390×844`.
   - **Sửa guest footer:** Ẩn `draftStatusNode` (`"Đã lưu bản nháp trong NexEdu"`) khi `!actorId`.
5. **Tối ưu thứ bậc `RoadmapProposalEditor` trong hội thoại:**
   - Đưa tóm tắt **1–3 Skill đã chọn** (kèm thứ tự & nút mở chỉnh sửa/thay/sắp xếp inline) lên phần chính của card để người dùng nhìn thấy ngay đề xuất gồm những Skill nào.
   - Đặt `PersonalRoadmapGraph` và `Phạm vi & khoảng trống` ở trạng thái **thu gọn mặc định** (`open={false}` hoặc toggle rõ ràng `"Xem sơ đồ lộ trình (N mục)"`) để thanh hành động **Xác nhận tạo lộ trình / Chỉnh sửa đề xuất / Hủy** luôn nằm ngay trong viewport mà không cần cuộn dài.
6. **Responsive Mobile & Accessibility:**
   - Đổi `<Textarea>` composer sang `text-base sm:text-sm` (tránh auto-zoom trên iOS Safari).
   - Gắn `id="agent-composer-status"` cho availability strip và `aria-describedby` trên nút Gửi khi disabled để người dùng bàn phím/screen reader biết ngay nguyên nhân.

---

### 13.4. Thứ tự triển khai tối giản (F1 → F3) & Tiêu chí kiểm chứng

#### F1 — Backend Readiness, Dispatch Deadline & Session Hardening
- **Files dự kiến:**
  - `services/ai-service/src/process-role.ts` (tắt inline pumps khi `developmentSession()` active)
  - `services/ai-service/src/capabilities/qualification-call-budget.ts` (kiểm tra đủ `maxCountTokensCalls`, `maxInputTokens`, `maxOutputTokens` trong `hasRemainingBudget()`)
  - `services/ai-service/src/learning-operator/jobs/background-job-dispatcher.service.ts` (expose `isReady(): boolean` theo trạng thái Kafka producer)
  - `services/ai-service/src/learning-operator/jobs/background-job-worker.service.ts` (expose `isReady(): boolean` theo trạng thái KafkaJS consumer + `CRASH`/`DISCONNECT`/`STOP`)
  - `services/ai-service/src/learning-operator/jobs/background-jobs.module.ts` (đăng ký readiness probe callback lên `AiCapabilityService` trong `onModuleInit()`, không tạo circular DI)
  - `services/ai-service/src/capabilities/ai-capability.service.ts` (select `backgroundTransportLane` trong `authority()`, kiểm tra lane `KAFKA`, callback dispatcher+worker `isReady()`, `devSession.hasRemainingBudget()`, `devSession.allows(actorId)`, clamp `devSession.expiresAt` tại dispatch, giữ strict 5-value `availabilityState` + granular `availabilityReason`)
  - `services/learning-service/src/modules/agent-owner/facade/agent-facade.controller.ts` (gate `allowApply` với `raw?.enabled === true`)
  - `scripts/lib/agent-dev-profile.mjs` (validate từ chối email `@` trong `allowedActors`, ép `NEXEDU_OPENROUTER_QUALIFIED='false'` cùng `NEXEDU_INFERENCE_FALLBACK_ENABLED='false'` khi `SAFE_OFF` hoặc `!openRouterQualified`, auto `INFERENCE_READY` khi profile hợp lệ)
  - `scripts/development/dev-services.mjs` (bọc `loadAgentDevProfileFromFile()` trong `try/catch`, fallback synthetic `SAFE_OFF` + in 1 dòng lý do & lệnh `pnpm dev:agent:profile ...` thay vì crash exit 1)
- **Unit tests bắt buộc:**
  - `getAgentReadinessStatus()` trả `DEGRADED_CAPACITY` (`WORKER_UNAVAILABLE` / `TRANSPORT_LANE_INACTIVE`) khi role là `api`-only không có worker, khi dispatcher hoặc worker `isReady() === false`, hoặc khi `backgroundTransportLane !== 'KAFKA'`.
  - `getAgentReadinessStatus()` chuyển sang `DEGRADED_CAPACITY` (`DEV_SESSION_CAP_REACHED`) ngay khi bất kỳ giới hạn nào trong `QualificationCallBudget` (kể cả `maxCountTokensCalls`/`maxInputTokens`/`maxOutputTokens`) chạm `0`, và `SESSION_EXPIRED` (`DEV_SESSION_EXPIRED`) khi quá `expiresAt`.
  - `companionCapabilitiesSchema.parse()` / `operatorCapabilitiesSchema.parse()` PASS cho mọi tổ hợp `availabilityState` + `availabilityReason`; `agent-facade.controller.ts` trả `allowApply: false` khi `raw.enabled === false`.
  - Dispatch deadline clamp tôn trọng `devSession.expiresAt`.
  - OpenRouter HOLD / `NEXEDU_OPENROUTER_QUALIFIED=true` trong `.env` không rò vào runtime và không chặn Gemini Primary khi `openRouterFallbackAllowed: false`.
  - `validateAgentDevProfile()` từ chối `allowedActors` chứa email `@`, và `dev-services.mjs` fallback `SAFE_OFF` sạch khi profile thiếu/hết hạn/lỗi.

#### F2 — Unified UI Polish & Workflow Bugfixes
- **Files dự kiến:**
  - `apps/web-client/src/components/roadmap/personal/operator/learning-operator-state.ts`
  - `apps/web-client/src/components/roadmap/personal/operator/companion-workspace-helpers.ts`
  - `apps/web-client/src/components/roadmap/personal/operator/use-operator-workflow.ts`
  - `apps/web-client/src/components/roadmap/personal/operator/use-companion-session.ts`
  - `apps/web-client/src/components/roadmap/personal/operator/agent-workspace.tsx`
  - `apps/web-client/src/components/roadmap/personal/operator/agent-chat-composer.tsx`
  - `apps/web-client/src/components/roadmap/personal/operator/agent-chat-timeline.tsx`
  - `apps/web-client/src/components/roadmap/personal/operator/roadmap-proposal-editor.tsx`
- **Component / unit tests bắt buộc:**
  - `WAITING_INPUT` submit gọi đúng `POST /tasks/:taskId/input` qua `sendInput()`; `WAITING_CONFIRMATION` submit gọi `POST /tasks/:taskId/messages`.
  - Nhấn `Enter` trên composer bị chặn hoàn toàn khi `!canSubmit && !hasPending`, `busy`, hoặc `activeTurnPending`.
  - `canSubmit` khóa khi `activeWorkflowTask` ở `QUEUED`/`RUNNING`/`APPLY_QUEUED`/`VERIFYING`/`UNKNOWN` (kể cả chat thường) hoặc khi `inWorkflowReply && proposalEdited`; dùng đúng lane `operatorWorkflow.capabilities` cho workflow reply; gắn `aria-describedby`.
  - `prepareRoadmapInConversation()` ghi `pendingSubmit.requestId` vào draft sau khi có `conversationId` và trước `POST /actions/roadmap`; reload chạy `GET /turns?requestId=...` khôi phục đúng turn `PREPARED`/`BOUND` hoặc giữ draft nếu `404`.
  - Searchable Skill selector lọc đúng, chặn cứng tối đa 3 Skill ở cả UI lẫn `onToggleSkillId`, xóa/thay dễ dàng, không render toàn bộ wall-of-chips.
  - 0 banner trùng lặp giữa timeline và composer; nút **“Kiểm tra lại”** hiện khi `availabilityReason` là lỗi tạm thời; guest mode không hiện `"Đã lưu bản nháp trong NexEdu"`; `PersonalRoadmapGraph` mặc định thu gọn, nút Confirm nằm trong viewport; composer dùng `text-base sm:text-sm`.

#### F3 — Dev Profile CLI & Real-Runtime Verification
- **Files dự kiến:** `scripts/development/agent-dev-profile-cli.mjs`, `package.json` (thêm `"dev:agent:profile"`).
- **Ma trận kiểm chứng tối thiểu sau implementation:**
  1. **Offline Gate:** full Vitest (`@lms/types`, `@lms/ai-service`, `@lms/learning-service`, `web-client`, `tests/tooling/development-startup-safety.test.ts`), `tsc --noEmit`, build 3 gói/service.
  2. **Real-Stack `SAFE_OFF` Gate (Playwright MCP + E2E):** chạy `pnpm dev:agent` với `SAFE_OFF`, chụp lại desktop (`1440×900`) & mobile (`390×844`) xác nhận hết banner trùng, hết guest draft leak, searchable Skill selector gọn, Enter bị chặn khi `SAFE_OFF`, 0 console error, 0 inference call.
  3. **Real-Stack Bounded Gemini LIVE Gate (CHỈ sau khi PO cấp Approval LIVE riêng):** chạy `pnpm dev:agent:profile --mode INFERENCE_READY ...` → `pnpm dev:agent`:
     - Verify `pnpm dev:agent` tự vào `INFERENCE_READY` (không sửa ENV tay).
     - Test trên trình duyệt thật: Q&A → follow-up ordinal → grounding SQL → đổi Python → xóa ngữ cảnh `GENERAL`.
     - Test `/create-roadmap` ngay trong chat: clarification (`WAITING_INPUT` → `/input`) → tìm & chọn/thay/sắp xếp Skills → góp ý hội thoại (`WAITING_CONFIRMATION` → `/messages`) → xem trước mới → xác nhận nút Confirm khóa an toàn khi `ALLOW_APPLY=false`.
     - Restart `pnpm dev:agent` giữa phiên → xác nhận tự vào lại `INFERENCE_READY` và `remainingCalls` tiếp tục đúng từ `AiProviderAttempt` (không reset).
     - Verify lỗi/hết allowance hiện thông báo tiếng Việt an toàn, không lộ secret/provider/HOLD.
  4. **Real-Stack Bounded Native CREATE Gate (CHỈ sau khi PO cấp Approval CREATE riêng):** chuyển sang `CREATE_AUTHORIZED` (`maxCreateEffects: 2`) → bấm **“Xác nhận tạo lộ trình”** trực tiếp từ preview card → verify `COMMITTED` receipt + readback khớp `/my-roadmaps/:id` + duplicate confirm idempotency (1 roadmap duy nhất).

---

### 13.5. Giới hạn thực tế & Phê duyệt PO cần tách riêng

1. **Phê duyệt Implementation (F1–F3 — Offline + Safe-Off):** PO phê duyệt triển khai mã nguồn F1–F3 và chạy toàn bộ Offline Gate + Safe-Off Playwright verification. Không có LIVE call hay Owner mutation trong bước này.
2. **Phê duyệt Bounded Gemini LIVE (`INFERENCE_READY` — tách riêng sau F1–F3):** PO cấp 1 finite Development Grant (đề nghị: cửa sổ `2–4 giờ`, `maxCalls: 30`, `allowedActors: ["nexedu-canonical-student-free"]`, `openRouterFallbackAllowed: false`, `ALLOW_APPLY=false`) để nghiệm thu thực tế Gemini Primary trên Development.
3. **Phê duyệt Bounded Native Owner CREATE (`CREATE_AUTHORIZED` — tách riêng sau LIVE Gate):** PO cấp 1 finite Create Grant (đề nghị: cửa sổ `1–2 giờ`, `maxCreateEffects: 2`, `allowedActors: ["nexedu-canonical-student-free"]`) để nghiệm thu nút “Xác nhận tạo lộ trình” thật trên DB Development.
4. **Giới hạn ngoài phạm vi lượt này:**
   - **OpenRouter giữ `HOLD`:** không bật fallback OpenRouter cho tới khi có đối soát quota/tài khoản hợp lệ riêng; Gemini Primary hoạt động độc lập và không bị ảnh hưởng.
   - **Không có auto-renew / unlimited grant:** mọi phiên Development vẫn tuân thủ finite window + finite cap theo `AGENT-POLICY.md`; hết hạn hoặc hết cap sẽ chuyển sang trạng thái rõ ràng để PO/dev chạy `pnpm dev:agent:profile` cấp phiên mới có chủ đích.
   - **Production / S1–S3 / Human validation:** giữ ngoài phạm vi Development completion này.

### 13.6. Kết quả Adversarial Plan Review (20/11/2026)

- **Reviewer độc lập (`research` subagent):** đã kiểm tra chéo §13 với toàn bộ source code và chốt toàn bộ 8 findings (`2 [P0]`, `4 [P1]`, `2 [P2]`):
  - `[P0]` Giữ strict 5-value enum `agentAvailabilityStateSchema` (`SAFE_OFF | INFERENCE_READY | CREATE_READY | DEGRADED_CAPACITY | SESSION_EXPIRED`) và đẩy mã chi tiết sang `availabilityReason`.
  - `[P0]` Khớp cơ chế lost-ACK `/create-roadmap` với `GET /turns?requestId=...` của `use-companion-session.ts:1594-1626`.
  - `[P1]` Tránh circular DI bằng callback probe từ `BackgroundJobsModule.onModuleInit()`, kiểm tra cả dispatcher producer + worker consumer + `authority.backgroundTransportLane`.
  - `[P1]` Bọc `loadAgentDevProfileFromFile()` trong `dev-services.mjs` bằng `try/catch` để fallback `SAFE_OFF` thay vì crash exit 1.
  - `[P1]` Vá bypass phím `Enter` trên composer, khóa Send khi task đang `QUEUED`/`RUNNING`/`APPLY_QUEUED`/`VERIFYING`/`UNKNOWN` hoặc `proposalEdited`, bổ sung `sendInput()` và chặn cứng max-3 Skills ở `onToggleSkillId`.
  - `[P1]` Mở rộng `QualificationCallBudget.hasRemainingBudget()` kiểm tra đủ `maxCountTokensCalls`, `maxInputTokens`, `maxOutputTokens`.
  - `[P2]` Ép `NEXEDU_OPENROUTER_QUALIFIED='false'` trong `agent-dev-profile.mjs`, gate `allowApply` theo `raw?.enabled === true` tại `agent-facade.controller.ts`, chuẩn hóa tên biến môi trường/helper và giữ copy learner-facing trung tính theo Disclosure Policy.
- **Trạng thái kế hoạch:** **`READY FOR FINAL IMPLEMENTATION`** (0 `[P0]`, 0 `[P1]` mở).

### 13.7. Kết quả triển khai F1–F3, Gemini LIVE & Native CREATE Acceptance (21/11/2026)

- **Trạng thái hiện tại:** **`F1–F3 COMPLETE — LIVE GEMINI & NATIVE CREATE VERIFIED (CREATE_READY RUNNING)`**
- **F1 (Backend Readiness & Runtime Hardening):**
  - `process-role.ts`: tắt inline pumps ở `combined` khi `developmentSession()` active.
  - `qualification-call-budget.ts`: `hasRemainingBudget()` kiểm tra đủ `maxCountTokensCalls`, `maxInputTokens`, `maxOutputTokens`.
  - `background-job-dispatcher.service.ts`, `background-job-worker.service.ts`, `background-jobs.module.ts`, `ai-capability.service.ts`: đăng ký readiness probe callback không tạo circular DI; kiểm tra `authority.backgroundTransportLane === 'KAFKA'`, dispatcher + worker `isReady()`, clamp `devSession.expiresAt` trước dispatch.
  - `agent-facade.controller.ts`: khóa `allowApply` theo `raw?.enabled === true`.
  - `agent-dev-profile.mjs` & `dev-services.mjs`: từ chối email `@` trong `allowedActors`, ép `NEXEDU_OPENROUTER_QUALIFIED='false'` khi OpenRouter fallback OFF, fallback `SAFE_OFF` sạch khi profile thiếu/hết hạn, kiểm tra AI DB authority qua `resolveDevelopmentTarget('ai').connectionString`.
- **F2 (Final Unified UI/UX & Workflow Fixes):**
  - `learning-operator-state.ts`, `use-operator-workflow.ts`, `agent-workspace.tsx`: tách `canSubmitOperatorInput` (`WAITING_INPUT` → `POST /tasks/:id/input`) khỏi `canSendOperatorFeedback` (`WAITING_CONFIRMATION` → `POST /tasks/:id/messages`), khóa Send/Enter khi task `BUSY`/`UNKNOWN`/`proposalEdited` và không fall through khi `inWorkflowReply` rỗng.
  - `use-agent-workspace-draft.ts` & `use-companion-session.ts`: tuần tự hóa `save`/`clear` qua `mutationChain` (xử lý triệt để self-`409`), lưu `pendingSubmit` cho `/create-roadmap`, và xóa `pendingSubmit` sạch khi `CONSENT_STALE`/terminal error hoặc recovery thành công.
  - `agent-chat-composer.tsx`, `agent-chat-timeline.tsx`, `roadmap-proposal-editor.tsx`, `companion-workspace-helpers.ts`: Searchable Skill Selector (max 3), 1 availability strip + nút **“Kiểm tra lại”**, ẩn guest draft footer, thu gọn `PersonalRoadmapGraph` mặc định, `text-base sm:text-sm` trên mobile, `aria-describedby`, vá `<p>` lồng nhau trong `DialogDescription` và dùng `operatorCommandRejectionMessage` thay raw `res.message`.
- **F3 (`pnpm dev:agent:profile` & Real-Runtime Acceptance):**
  - Thêm `scripts/development/agent-dev-profile-cli.mjs` + `pnpm dev:agent:profile` tự resolve Auth `users.email -> users.id`.
  - **Offline Gate:** `web-client` **12/12 files (97/97 tests) PASS** + `tsc --noEmit` exit 0 + build exit 0; `@lms/ai-service` **6/6 unit files (156/156 tests, 5 DB skipped) PASS** + `tsc --noEmit` exit 0 + build exit 0; `@lms/learning-service` **4/4 files (34/34 tests) PASS** + `tsc --noEmit` exit 0 + build exit 0; `tests/tooling/development-startup-safety.test.ts` **15/16 PASS** (sandbox loopback socket test cần host socket).
  - **Real-Stack `SAFE_OFF` (Playwright MCP):** 0 console errors, 1 availability strip, 0 guest draft leak.
  - **Real-Stack Bounded Gemini LIVE (`INFERENCE_READY`, 4h, 30 calls, `nexedu-canonical-student-free`, OpenRouter OFF):** Q&A SQL JOIN → ordinal follow-up (`"ý thứ hai"` → `LEFT JOIN`) → `/create-roadmap` với Searchable Skill Selector (`SQL`) → `WAITING_CONFIRMATION` (`7cda2a41-8a80-847a-98dd-1118ba254fc4`, Confirm khóa đúng khi `ALLOW_APPLY=false`) → conversational refinement cập nhật tiêu đề thành *“SQL Cơ Bản Cho Phân Tích Dữ Liệu”* → mobile `375×812` clean.
  - **Real-Stack Bounded Native Owner CREATE (`CREATE_AUTHORIZED`, 2h, 2 effects):** `/create-roadmap Học PostgreSQL cơ bản cho backend` (`11b12f8a-7d9b-8dd1-ad57-167b94171ce0`) → bấm **“Xác nhận và lưu lộ trình”** trực tiếp từ preview card → `status: COMPLETED`, `outcome: OWNER_READBACK_VERIFIED` (`planId: 8d659e5c-087e-49db-bf44-39badb7f5f8f`), `AgentOwnerCommand` `4d76ee8f-8b9d-43aa-a598-92c91f90989e` `state: COMMITTED`, `ai_provider_attempts`: **10/30 physical calls `SETTLED` (5 `COUNT_TOKENS` + 5 `GENERATE`, `13` usdMicros = `$0.000013`, 0 `UNKNOWN`)**.
  - **Independent Final Review (`research` subagent):** Phát hiện 3 findings (`1 [P1]`, `1 [P2]`, `1 [P3]`) và đã vá toàn bộ trước bàn giao.
  - **Runtime hiện tại:** `pnpm dev:agent` đang chạy ở chế độ **`CREATE_AUTHORIZED`** (`CREATE_READY`) trên `http://localhost:3000/my-roadmaps/operator`.

### 13.8. Cross-AI Workspace UI/UX Refinement & Frontend Refactoring (01/12/2026)

- **Phạm vi (Frontend presentation layer ONLY):** Đồng bộ trải nghiệm UI/UX và kiến trúc component cho cả ba không gian Trợ lý AI hiện có (**Trợ lý học tập** `/my-roadmaps/operator`, **Nghiên cứu công nghệ** `/research`, **Lộ trình từ CV / JD** `/my-roadmaps/intelligence`) trước giai đoạn Multi-Agent Collaboration. Không thay đổi backend, API contracts, Agent logic, prompts, model config, Kafka/CPM; không thêm tính năng mới (NexEdu không có tính năng Cover Letter; giao diện dùng light-only white theme theo `globals.css`).
- **Kiến trúc dùng chung & icon đồng nhất:**
  - Tạo `apps/web-client/src/components/ai/ai-workspace-shell.tsx` (`AiWorkspaceAuthLoading`, `AiWorkspaceCrossLinks`, `AiWorkspaceFrame`) tái sử dụng giữa Learning Copilot và Research Advisor: thống nhất khung split-pane glass, màn hình kiểm tra phiên, mobile modal drawer (`role="dialog"`, `aria-modal`, Tab focus trap, phím `Escape`, khôi phục focus), liên kết chuyển đổi đầy đủ giữa cả 3 không gian AI và loại bỏ lặp avatar ở top bar khi sidebar desktop đang mở.
  - Nâng cấp `CareerRoadmapAvatar` trong `apps/web-client/src/components/ai/agent-identities.tsx` thành custom SVG trong suốt đồng phong cách hình học với `Agent1Avatar` và `Agent2Avatar`.
- **Tinh chỉnh theo từng không gian (giữ bố cục đặc thù phù hợp):**
  - **Research Advisor (`/research`):** áp dụng `AiWorkspaceFrame`/`AiWorkspaceCrossLinks`, tinh gọn màn hình guest (bỏ 3 card lồng nhau thành 1 bề mặt tập trung), ẩn nút "Nghiên cứu mới" thừa ở top bar khi sidebar desktop mở, bỏ subtitle tiếng Anh `"Research Advisor ·"` và avatar lặp thứ 3 trong `research-result-summary.tsx`, xóa dead export `ResearchHistoryList` trong `research-history-list.tsx`, chuyển toàn bộ `floating-research-indicator.tsx` và `research-progress.tsx` sang semantic tokens.
  - **Learning Copilot (`/my-roadmaps/operator`):** áp dụng `AiWorkspaceFrame` (bổ sung mobile dialog/focus trap/Escape cho sidebar), thêm chỉ báo chấm `bg-primary` cho tác vụ đang chạy, tối ưu khoảng cách nút xóa hội thoại, chuyển các cảnh báo và xóa toàn bộ class `dark:` thừa (light-only theme) sang semantic tokens (`warning`/`primary`/`success`) tại `agent-workspace.tsx`, `agent-chat-composer.tsx`, `agent-chat-timeline.tsx`, `roadmap-proposal-editor.tsx`, `roadmap-workflow-card.tsx`.
  - **Career AI (`/my-roadmaps/intelligence`):** giữ nguyên luồng wizard 3 bước phù hợp nghiệp vụ CV/JD; thay `PublicPageHeader` quá khổ bằng header workspace gọn đồng bộ icon SVG + thanh chuyển đổi nhanh sang Trợ lý học tập & Nghiên cứu công nghệ, dùng `<Alert>` chuẩn cho banner bảo trì, làm dịu phân cấp card/border lồng nhau và chuyển các màu hardcoded (`emerald`/`amber`) sang semantic tokens (`text-success`, `warning`) tại `personal-roadmap-intelligence.tsx` và `personal-career-skill-review.tsx`.
- **Verification (01/12/2026):**
  - **Vitest:** `13/13 files · 89/89 tests PASS` (`ai`, `research`, `operator/research`, `agent-workspace*`, `intelligence`).
  - **Build & TypeScript:** `pnpm --filter web-client build` exit `0` (83/83 static pages).
  - **Browser thật (Playwright MCP, tài khoản Development Learner):** kiểm tra cả 3 trang `/my-roadmaps/operator`, `/my-roadmaps/intelligence`, `/research` tại **Desktop (`1280×800`)** và **Mobile (`375×812`)** — `0` lỗi console, `0` tràn ngang (`scrollWidth === innerWidth` trên mọi viewport), xác minh desktop không lặp avatar header, cross-links đầy đủ, và mobile drawer của Learning Copilot mở đúng `role="dialog"` / `aria-modal="true"`, đóng bằng `Escape` và khôi phục focus về nút `"Mở thanh bên"`. Không thực hiện commit/push.

### 13.9 Đợt UI/UX Overhaul `/my-roadmaps/intelligence` & Đồng bộ điểm vào AI toàn hệ thống (2026-12-01 — Round 2)

- **Phạm vi bảo vệ:** Chỉ cập nhật UI/UX và lớp trình bày frontend (`apps/web-client`). Không thay đổi backend, API contracts, Agent logic, prompt, cấu hình model hay Kafka/CPM; giữ nguyên toàn bộ `data-testid`, luồng consent và contract kiểm thử.
- **Overhaul layout `/my-roadmaps/intelligence` (`personal-roadmap-intelligence.tsx` & `personal-career-skill-review.tsx`):**
  - Chuyển toàn trang từ `PublicPageShell` sang shell không gian AI thống nhất (`AiWorkspaceFrame` + `AiWorkspaceAuthLoading`, guest card căn giữa trong `AppShell constrainedViewport`), sửa lỗi hiển thị lặp `CareerRoadmapAvatar` ở header, và giữ duy nhất một `<h1>` (`headerTitle`) kết hợp `<h2>`/`<h3>` chuẩn WCAG cho từng bước.
  - Bổ sung **sidebar tiến độ 3 bước bên trái (`280px`)** đồng bộ với Learning Copilot & Research Advisor: hiển thị nhận diện Career AI, thanh tiến độ dọc có trạng thái trực tiếp (`CV/JD đã nhập`, `số kỹ năng đã chọn`, `bản xem trước sẵn sàng`) cùng nhảy ngược bước khi hợp lệ, thẻ bảo mật/chế độ phân tích và `AiWorkspaceCrossLinks`.
  - Thiết kế lại **Bước 1 (`inputs`)**: 2 thẻ nhập liệu CV / JD song song có biểu tượng, trạng thái `Đã nhập`, nút tải PDF dạng pill, khung nạp liên kết JD gọn gàng và cụm consent + tùy chọn AI + hành động thống nhất ở chân trang.
  - Thiết kế lại **Bước 2 (`skills`)**: thanh tìm kiếm/lọc/thêm kỹ năng hợp nhất trong `PersonalCareerSkillReview`, bảng đếm chọn rõ ràng và 2 thẻ radio trực quan cho chế độ sắp xếp `AI` vs `Thủ công`.
  - Thiết kế lại **Bước 3 (`preview`)**: thẻ gợi ý Roadmap NexEdu có thanh tiến độ độ phủ học liệu (`contentCoveragePercent`), cụm chuyển chế độ `Theo phần / Sơ đồ` dạng segmented pill và chân trang lưu lộ trình mạch lạc.
- **Đồng bộ giao diện AI trên Header, Trang chủ và các trang chính:**
  - **Header (`shared-navbar.tsx`):** Làm mới popover `Trợ lý AI` (header `Không gian Trợ lý AI · 3 công cụ`, badge icon có nền tint phân biệt `primary` / `info`, chỉ báo trang đang mở, mũi tên hover) và đồng bộ menu AI trên di động.
  - **Trang chủ (`src/app/(public)/page.tsx`):** Thay mục spotlight đơn lẻ thành **Hệ sinh thái 3 Trợ lý AI NexEdu** (Trợ lý học tập, Nghiên cứu công nghệ, Lộ trình từ CV / JD) với lưới 3 thẻ cân đối, semantic tokens và CTA trực tiếp.
  - **Dashboard, Roadmaps & My Roadmaps (`dashboard-content.tsx`, `roadmaps/page.tsx`, `personal-roadmap-list.tsx`):** Chuẩn hóa khung icon cho lối tắt `Tạo từ CV / JD`, bổ sung dải `Không gian Trợ lý AI` 3 công cụ trên `/dashboard`, sửa độ tương phản nút CTA `Tạo lộ trình từ CV / JD` trên `/roadmaps` và nút `Tạo bằng Trợ lý AI` trên `/my-roadmaps`.
- **Kết quả kiểm chứng sau polish cuối:**
  - **Unit tests (Vitest):** `10/10` file, `53/53` test PASS (`shared-navbar`, `ai`, `intelligence`, `personal-roadmap-list`, `research`, `home-learning-cta`).
  - **Build (`pnpm --filter web-client build`):** Exit `0` (TypeScript sạch, `83/83` trang tĩnh).
  - **Browser thật (Playwright MCP):** Kiểm tra trực quan `/`, Header `Trợ lý AI` (Desktop & Mobile menu), `/roadmaps`, `/my-roadmaps/intelligence` (Desktop `1280×800` & Mobile `375×812`, gồm test nhập CV cập nhật sidebar & consent), `/dashboard` và `/my-roadmaps` — `0` lỗi console, `0` tràn ngang trên mọi viewport, đã đóng trình duyệt sạch và `git diff --check` đạt. Không commit/push.
