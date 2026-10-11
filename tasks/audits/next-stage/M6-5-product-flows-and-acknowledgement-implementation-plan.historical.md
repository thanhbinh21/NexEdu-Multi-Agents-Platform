# M6-5 — Cohesive & Truthful Product Flows Implementation Plan

> **STATUS: SUPERSEDED FOR PRODUCT DIRECTION (2026-10-10)**  
> **Authority mới:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../../../docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md) & [`tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md`](../roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md).  
> **Lưu ý:** Kế hoạch luồng giao diện cũ. Target product direction chuyển sang **Core Roadmap Experience** (Explore/Catalog → Roadmap Viewer → Item Drawer → My Roadmap). Các cải tiến về Dialog recovery, returnTo và giữ ngữ cảnh lỗi được kế thừa. Giữ lại làm **HISTORICAL EVIDENCE**.

> **Implementation authorized 2026-10-08.** Current implementation/evidence/dispositions tại [M6 register §8](M6-product-optimization-register.md#8-authorized-implementation-tracking--2026-10-08). Checklist và các bảng PLANNED/NOT RUN bên dưới giữ baseline planning, không phải current acceptance. Không commit tự động, không M6 CLOSED/M7.

**Goal:** Learner, Creator và Admin tìm đúng việc cần làm; UI phản ánh capability/owner result thật và giữ input/context khi failure, conflict hoặc uncertain outcome.

**Architecture:** Reuse AppShell/navigation/route aliases/return-intent và current BFF→Kong owner APIs. Path/editorial/Creator domain contracts do M6-2/3/4 sở hữu; M6-5 compose surfaces và shared acknowledgement, không persistence/security/config engine mới.

**Tech stack:** Next.js/React, existing NexEdu/shadcn-derived components, Tailwind tokens, Redux; Vitest/Playwright MCP.

**Spec:** [M6 register](M6-product-optimization-register.md), F05/F06/F11/F12/F20, B01/B17–B19/B25–B27/B33; Pre-M6 R02/R05/R06/R09/R10 và Simplification IA proposal dùng theo mapping hiện hành.

## 1. Product flow và truthful UI target

UI có nhiều entry Foundation/Goal/Pack/Catalog cùng learning intent; personal catalog currently display-only. Profile save runtime nhận receipt dù không có mutation, notification profile panel optimistic không await owner và lacks sequence guard, ConfirmDialog closes on failed ApiResponse, SystemConfig saved controls không effective reader. Support partial fixes có source/history riêng; không report Bell/public Support đã corrected là blanket defect.

Target IA: Home và primary learning entry dẫn **Học/ôn kiến thức** hoặc **Luyện phỏng vấn theo vị trí** → template/knowledge → saved personal path/resume. Creator content là optional add-in/useful separate discovery. Dashboard ưu tiên đang học/tiếp theo/path đã lưu; old courses/orders/certificates/project/Q&A/support vẫn reachable theo history/secondary navigation. Admin thấy normal knowledge/catalog/Creator operations M6-2/4, không seed instructions trong product flow.

Community/Tech News free optional discussion/reference, không progression/mastery/knowledge ingestion authority; không phát triển feed/social/interview feature mới. Giữ current wordmark/tokens/components/routes; không redesign visual identity, new rebrand/domain/URL migration hoặc global-replace published/history text.

## 2. Files, interfaces và responsibility

| Surface/unit | Existing files |
|---|---|
| Home/public shell | `src/app/page.tsx`, `src/components/shared/shared-navbar.tsx`, shared footer/Home CTA, `src/components/layout/AppShell.tsx` |
| Discovery/dashboard | `src/app/search/page.tsx`, `src/app/learning-packs/`, `src/app/actions/discovery.ts`, `src/components/learning/dashboard-content.tsx`, dashboard-nav/layout, `src/lib/return-intent.ts` |
| Shared confirmation | `src/components/ui/dialog.tsx`, normal ConfirmDialog callers; `src/app/(admin)/admin/system-config/page.tsx` |
| Profile/notification | `src/app/profile/ProfileSettings.tsx`, `panels/{NotificationsPanel,DisplayPanel,SecurityPanel}.tsx`, `src/components/shared/notification-bell.tsx`, owner notification/auth actions |
| Support recovery | `src/app/(admin)/admin/support/page.tsx`, `src/app/dashboard/support/page.tsx`, `src/app/support/page.tsx`, actions/support and support-ops helpers |
| Admin navigation | existing Admin layout/sidebar links consume M6-2 catalog/foundation page and M6-4 application detail; no duplicate editor UI |

Consumes `PersonalPathSnapshot`/revision/current projection from M6-3; catalog/source/availability from M6-2; Creator/resource/lock/policy receipts M6-4; guards M6-1. Owner ApiResponse controls success/error, never local timer/empty projection imply success.

Shared **ConfirmDialog** compatibility change: `onConfirm: () => void | boolean | Promise<void | boolean>`; resolved false keeps dialog/value/error open; successful void or true closes once. Rejected Promise remains error/retryable under existing caller handling. Pending blocks double-submit/Escape destructive state as current UX requires; focus restores to trigger. Existing source is custom Dialog API, no upstream Radix assumption.

Notification consumer primitive uses request key = current recipient + filter + generation; response must match before applying. Mark-read/count changes after success receipt or explicit optimistic rollback with same current owner; selected implementation reuse Bell's await-success pattern. Producer/outbox ownership không gộp.

## 3. Work units

### 5A. Truthful ack, profile/config và notification

- [ ] Focused behavioral regression failed confirmation retains dialog/value/retry, successful void callback compatibility; all shared consumers phân loại intentional close. Implement explicit false result and config callback returns false khi owner failure.
- [ ] Reuse recipient/sequence guard cho NotificationsPanel, distinguish unread/load error/empty; stale filter/account response cannot overwrite next context, failed mark retains unread/count. Bell hiện đã guards được keep, không rewrite để tạo duplicate abstraction.
- [ ] Avatar result failure không update Redux/show saved; success copy operation-specific. Remove timer-only name save/avatar delete unsupported controls hoặc render read-only; dùng existing owner avatar/reset path, không profile persistence feature mới.
- [ ] Inert display/security/session/email/IP SystemConfig controls stop editing/claiming effects. Retained values label stored historical configuration; effective policy từ actual owner/ENV nếu expose có safe projection. Fee remains Payment-owned read-only; no Auth consumer/financial policy. Keep real supported settings/audit.
- [ ] Keyboard labels/error association/loading/focus verification on changed forms. Security incomplete placeholder không claim password changed; reset button dẫn actual supported flow, no new 2FA/theme engine.

### 5B. Support/current-context recovery

- [ ] Read existing Admin reply/status handlers và owner recovery contract, reuse public Support/current-ticket guards đã có. Regression đổi selected ticket/account trong khi reply/status request pending: old committed receipt chỉ apply vào matching context, input mới không bị clear.
- [ ] Lost response reconciles exact command/ticket state trước retry; same idempotency command nếu owner supports. Nếu current mutation chưa idempotent, readback/explicit uncertain status thay blind replay; bổ sung minimal owner command identity chỉ khi actual duplicate risk chứng minh. Không auto append duplicate reply/new notification.
- [ ] Backend support inaccessible/offline ≠ no tickets/closed/replied; giữ title/body/selected ticket và actionable retry. Order/access support không bị chuyển sang Community để né obligation. Preserve Admin detail deep-link/current role context.

### 5C. Coherent learning/content discovery và hierarchy

- [ ] Consolidate public `/learning-packs` và `/dashboard/paths` vào shared learning experience; aliases/deep links/query/pins/returnTo giữ. Không new route rename mặc định. Mode/topic/role chooser đơn giản; professional role khác security role; unsupported intent hiển thị available subsets/source/PLANNED, không fake path generated.
- [ ] Home primary action chọn/tiếp tục path; Creator optional content purpose/Free-Paid/source-support disclosure và add-to-personal-path consume M6-3. Dashboard đang học/tiếp theo/history không thêm metrics/mastery marketing; hidden capability có normal contextual access.
- [ ] Discovery lexical-v2 grouping PATH/UNIT/COURSE/CREATOR theo knowledge-first relevance và availability, không duplicate same knowledge như nhiều offers; actual backend filtering/sorting trước pagination nếu đổi behavior. Source current count/error phân biệt; no vector/RAG/AI, no cross-DB search.
- [ ] Contextual old project/review/Q&A/certificate/orders/legacy Course/Creator Studio continuity giữ. No mandatory project/exam trong default self-practice; certificates cũ còn access/verify. Technology/Community secondary links vẫn mobile/keyboard tìm được; no automatic news→knowledge/mapping.
- [ ] Integrated Learner path UI, Creator content state và Admin catalog navigation dùng single owner surfaces M6-2/3/4, no second editor per dashboard/role. Loading/empty/error/degraded/locked/withdrawn states đúng source contract.

## 4. Acceptance — PLANNED, NOT RUN

**A5.1** Owner failure/false/exception/unknown outcome không success receipt; value/input/retry giữ. Success exactly once. Notification unread/privacy same-account, delayed old context ignored; avatar failed owner receipt không change projection.

**A5.2** Admin config exposed controls có effect hoặc truthful read-only/unavailable; fee ownership giữ. Support reply/status loss/stale context không duplicate/clear new input. Profile/password unavailable copy không giả working feature.

**A5.3** Guest chọn một trong hai nhu cầu→browse module/source→login return exact intent; Learner saved/edit/resume và Creator optional resource đều reachable; Admin author/review lifecycle normal. Old deep links/orders/rights/history không mất.

**A5.4** 390px và desktop không overflow primary controls; long Vietnamese text, keyboard reorder/confirm/focus, reduced motion và associated labels. Changed journey có **0 serious/critical axe findings** và manual keyboard recovery complete; score/screenshot một mình không acceptance.

First verification: actual consumer tests qua normal Web Vitest M6-6 registration (new cases cho false-confirm/stale notification/avatar/support); `pnpm.cmd --filter web-client exec tsc --noEmit`; lint affected files, MCP real UI/network with bounded injected failures. Targeted maintained `pre-m6-admin-support-recovery.spec.ts` và relevant simplification/product path cases sau update cần thiết, `E2E_SKIP_SEED=true`; không whole historical inventory.

UI skill cho execution: NexEdu UI system/component contracts trước; shadcn khi component work cần, React performance guidance khi code; không npx install/preset/theme migration để lập plan. Runtime claims chỉ sau real owner/API/browser result.

## 5. Cleanup, dependencies và review focus

Remove inert timer controls, duplicated notification failure semantics, redundant start/onboarding panels và stale labels/copy khi callers được thay. Giữ preference/history data nếu consumer uncertainty; no blanket localStorage/cookie/identity rename. Duplicate tests chỉ merge khi assertions thuộc cùng behavior, không remove orphan meaningful tests.

5A/5B independent domain prerequisites; 5C final integration sau M6-2/3/4. M6-5 owns shared Dialog before Admin pages consume final failure contract; M6-2 không edit Dialog. Discovery backend change nếu needed M6-5 own presentation-only/read projection sections, không catalog authoring shared file concurrent.

Review focus: failure≠empty, stale account privacy, lost-response replay, return origin/mode/version allowlist, role hierarchy, no unexpected unsupported claim, mobile/keyboard access và old obligations hidden quá sâu. M6-6 ghi integrated acceptance/residual; usefulness/SLA vẫn HUMAN VALIDATION PENDING.
