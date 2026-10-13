# R7 — Kế hoạch UI/UX và nghiệm thu tích hợp

> **Trạng thái:** IMPLEMENTED & TECHNICALLY ACCEPTED (2026-10-13). H1 Historical Recovery (Course V1/V2) tiếp tục theo dõi độc lập PENDING ORIGINAL BACKUP/PROVENANCE; SePay real QR/webhook DEFERRED; Human validation PENDING theo Global Working Rule. Master Product Plan là authority duy nhất về hướng sản phẩm và phase.

**Ngày rà soát & nghiệm thu:** 2026-10-13

**Đọc trạng thái hiện tại:** [checkpoint §8](WORK-SESSION-CHECKPOINT.md#8-final-r5r6-resolution--r7-implementation-session--2026-10-13) là báo cáo technical acceptance gần nhất; giữ WP01–WP08 đã accepted, không audit hoặc triển khai lại trong lượt Final Product Stabilization & Manual UAT Preparation. Evidence register §2, entry checklist và exit prerequisites §7 có các phát biểu trước resolution: giữ để truy xuất lịch sử, không dùng làm lệnh triển khai lại. H1 vẫn là nghĩa vụ historical recovery độc lập chưa hoàn tất; acceptance current-product không chuyển H1 thành PASS. Checkbox acceptance hoặc timing composer 50/200 placements không tự chứng minh original recovery, mọi caller/rollback permutation hay từng request/cold performance budget; claim chi tiết chỉ theo raw evidence đã ghi nhận. Trạng thái catalog/SUPPORTED phải theo published runtime. Manual UAT là bước tiếp theo; R8/R9 chưa authorize.

**Stabilization correction — published catalog:** fresh Guest UI và Course public API ngày 2026-10-13 có **20 PREVIEW**, không phải 20 SUPPORTED. Badge của Web phản ánh đúng `roadmap.status`; không đổi label hoặc publish unrelated canonical draft để tạo PASS. Giữ historical technical acceptance đã báo cáo, nhưng claim WP07 “20 SUPPORTED” trong checkpoint không được dùng làm bằng chứng trạng thái public hiện tại. Support promotion cần evidence per-roadmap/outcome/branch và independent owner editorial publication theo Master; đây là outstanding condition trước R8/R9, không phải lý do audit/implement lại R7 trong task này.

Delta Final Product Stabilization và trạng thái Manual UAT theo [checkpoint §9](WORK-SESSION-CHECKPOINT.md#9-final-product-stabilization--manual-uat-preparation--2026-10-13) và [guide thực hành](../../../docs/testing/R1-R7-MANUAL-PRODUCT-UAT-GUIDE.md). Bộ demo hiện tại phải theo owner API/readback; fixture technical đã cleanup/archived trước đó không được mặc định coi là fixture còn dùng được cho Manual UAT.

**Authority:** [Master Product Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md) §§3–6, 8–11 và R7.

**Goal:** Hoàn thiện trải nghiệm Roadmap → Item → Resource và My Roadmap qua Guest/Learner, Creator, Admin; xác nhận integrated journeys, coverage, bảo toàn dữ liệu, accessibility, responsive và performance bằng technical/development evidence.

**Architecture:** Giữ Web → Kong → owner services. Course sở hữu canonical Roadmap/Course/editorial; Learning sở hữu progress/My Roadmap/enrollment/access; Payment sở hữu order/ledger/outbox/refund; Media sở hữu protected delivery. Web dùng AppShell, NexEdu semantic tokens và component contracts hiện có. Không thêm service, persistence path, catalog/SKU, entitlement model, roadmap-version registry hay product model song song.

**Tech stack:** Next.js/React, TypeScript, Tailwind/NexEdu components, Kong, Course/Learning/Payment/Media, Vitest, maintained Playwright và Playwright MCP của development runtime hiện có.

**Spec:** Master Product Plan, nhất là §6 coverage và §10 R7. R5/R6 technical prerequisites đã được giải quyết và kiểm chứng dứt điểm.

## 1. Phạm vi và thứ tự ưu tiên

- **P1 — entry/acceptance blocker:** unresolved R5/R6 contract hoặc Critical; integrated public handoff và My Roadmap selection; full format/version/access matrix; remaining recovery/ACK-loss/account-switch browser writes; zoom; preservation/rollback; coverage claim và exact version/pin. Bounded ARTICLE recovery/language/freeze/unlock và VIDEO bytes/captions/protection đã verified vẫn giữ regression. Gắn blocker về đúng owner; không đổi tên thành UI polish.
- **P2 — R7 quality improvements sau entry:** typography/token audit; graph/list/drawer hierarchy; personal conflict labels; format-aware Creator wizard cho format đang offer; frozen Admin queue filters/diff density; safe Article reading; truthful cross-role states; đo số Course calls của resource cards; integrated accessibility/performance.
- Thực hiện theo dependency WP01–WP08. Mỗi finding cần source/runtime evidence, owner, priority, test và acceptance cụ thể. Không tạo architecture hoặc product scope mới.

## 2. Entry gate và evidence register

### Evidence trước resolution — lịch sử đến 2026-10-12

Các kết quả này là bounded technical/development evidence, không phải product/human validation và không thay entry gate mới.

| Phạm vi | Kết quả gần nhất | Giới hạn |
|---|---|---|
| Web R5/R6 working tree | Full Web36 files/129 tests pass sau preview/recovery; Knowledge retirement bổ sung full130 pass | Không thay browser integration; final additions cần fresh checks. |
| R5 Course | Runtime journey 2 pass, 1 intentional skip; mapping continuation 1 pass, 2 skip | Fixture là technical; approval tạo catalog draft, chưa chứng minh public handoff. |
| R3/R4 | Integration R3 4/4, R4 8/8 | Không phải R7 full current regression. |
| R1 | Read-only runtime 1 pass, 3 chưa chạy | Không claim toàn bộ R1 fresh acceptance. |
| R2–R4 browser | 23 unique cases pass qua split runs | Chưa có run liền mạch 23/23. |
| R5 maintained browser mới | Final serialized11/11 exit0, gồm390px/Axe; trước đó9/9 + VIDEO additions2/2 | Chưa full public handoff/browser writes/preservation. Caption API200 nhưng browser từng chặn đã được sửa `crossOrigin`. |
| VIDEO/Media runtime | Real upload→caption approve→review/publish→exact GET/HEAD/Range bytes/SHA-256; Premium media/caption strict403, private/wrong-version/language negatives; Media7 files/133 pass và build exit0 | Technical fixtures; không historical V1/V2 recovery hoặc full supported-format/access matrix. |
| Creator command concurrency/access | Final expanded real Kong1/1: exact replay/different-payload409; submit/save, review/edit, withdraw/publish; v1 pin/progress/content unchanged và exact v2 FREE resolver/ARTICLE. Review unit13/13, controller19/19, Course TS exit0 | Observed serial orders; chưa mọi race permutation hoặc sibling mapping matrix. Không public catalog publish hoặc historical V1/V2 recovery. |
| R6 legacy retirement | Learning GoalPlan/KnowledgePath410; Community owner10/10, Web3/3; Kong thread/reply POST410 exact envelope; orphan new composer/actions removed | Giữ existing history/edit/delete/report/moderation. Full worker/import/caller inventory và consumer rollback chưa đủ evidence. |
| R6 full-page navigation | Maintained E2E phát hiện hydration mismatch My Roadmaps/Next Router crash; existing hydration hook và config redirect. Independent review yêu cầu alias `/dashboard/paths` giữ destination lịch sử `/learning-packs`, exact catalog query và safe return intent | Final focused regression theo R6§11; initial redirect `/my-roadmaps` không đạt compatibility, không dùng initial PASS thay corrected legacy contract. |
| Payment/Learning | Synthetic suites Payment 53, Learning 13 pass | Không chứng minh real QR, signed webhook provider hay settlement thật. |
| Resume stabilization, 2026-10-12 | Final serialized11/11 exit0,59.0s, retries0: recovery/language/freeze/unlock, generic wizard Axe390/1440, Admin/Guest/denied role, invalid Payment, exact legacy alias, GoalPlan/Community410 và no-row-mutation. Sau final list scheduling/Admin cleanup: narrow2/2 exit0,35.9s | Không phải rerun toàn12 cases của R5 fixture reader suite. ARTICLE/VIDEO published fixtures cũ giữ ARCHIVED; exact readers/media evidence phía trên là lịch sử cùng ngày. |
| Final Web/Payment/smoke | Web39 files/135 PASS; Web TS exit0; changed-Web ESLint exit0,0 errors/5 legacy warnings; final Web build exit0. Payment synthetic7 files/60 PASS; service/gateway smoke12/12 PASS | Không provider validation; build ghi dynamic cookies bailout `/admin/roadmaps` rồi xuất route dynamic và hoàn tất. Không deploy. |

R5 C14 public handoff còn PENDING cùng My Roadmap selection/public return, full supported-format/version/access matrix, remaining browser ACK-loss/account-swap/write matrix, zoom và preservation/rollback. Bounded ARTICLE recovery browser writes đã PASS, không giữ thành NOT RUN; language nằm trong actor+Course recovery và được persist khi lưu authoring/Step2, không claim Step1 basic metadata save persist language. Current canonical draft revision11 có70 Roadmaps/139 Items/213 Resources, published20/78/166; cả2 chưa có CREATOR resources. Không publish shared draft với50 expanded DRAFT/unrelated edits để tạo test. Bounded VIDEO bytes/captions/protection đã verified; exact command và3 cross-operation race pairs cũng đã chạy, không ghi thành NOT RUN. H1 vẫn là gate riêng cần original evidence; không fixture/repin/fake recovery. Current disposition tại [R6 ledger §11](R6-IMPLEMENTATION-PLAN.md#11-r1r6-final-stabilization--current-disposition).

### Điều kiện vào implementation ban đầu — giữ lịch sử

- [ ] Đối chiếu lại Master Plan §0/§10 và R5/R6 register trong working tree hiện tại; ghi status fresh, owner và unresolved dependency.
- [ ] Không bắt đầu polish R7 khi R6 còn functional/Critical work hoặc R5/R6 defect nằm trên journey đang đổi.
- [ ] Xác minh source, config và runtime trước khi chốt UI/API contract; dùng normal Web → Kong → owner service.
- [ ] Dùng development identities và fixture có nhãn; preserve shared data, history và pins. Chỉ cleanup task-owned record bằng owner API; không reset/reseed corpus hoặc flush shared cache.
- [ ] SePay real QR, signed webhook/provider integration và provider-money operation DEFERRED theo user: không chờ credential trong task này, không gọi provider và không mock thành provider PASS. Sandbox credentials đã lộ phải rotate trước lần integration kế tiếp; callback/tunnel/provider configuration chỉ thiết lập ở lượt được authorize riêng.

## 3. Source/runtime quality register

Các mục U01–U08 là giả thuyết chất lượng cần verify khi phase được authorize, không kết luận defect trước review. U09/U10 là acceptance blockers P1.

| ID / priority | Source/runtime signal | WP / acceptance direction |
|---|---|---|
| U01 / P2 | `apps/web-client/src/components/roadmap/roadmap-scope.tsx` dùng emerald/amber utilities; kiểm typography, semantic token và light/dark | WP01/WP07: status còn text/semantics, contrast đạt, không dựa riêng vào màu. |
| U02 / P2 | `components/roadmap/{roadmap-graph,roadmap-journey,roadmap-item-content}.tsx` và route `app/roadmaps/[slug]/items/[itemId]/page.tsx` cần so sánh hierarchy/scan path | WP02: cùng scope, prerequisite, importance, offered branch, stable Item và action. |
| U03 / P2 | `components/roadmap/personal/personal-recovery.tsx` và personal draft state cần soát raw machine conflict key | WP03: giải thích revision local/server và action; giữ safe local edit khi conflict. |
| U04 / P2 | `app/(instructor)/instructor/**` và `components/instructor/single-video-course-editor.tsx` cần format-aware flow | WP04: chỉ offer format/policy backend thật sự hỗ trợ. |
| U05 / P2 | `app/(admin)/admin/courses/submissions/**` và `components/admin/creator-submission-review.tsx` cần filter/diff density, exact snapshot context | WP05: tìm được submission; thấy changed fields, actor, revision, fingerprint. |
| U06 / P2 | `components/roadmap/roadmap-item-content.tsx` render Article text/Markdown nhẹ và escape HTML | WP02/WP06: dễ đọc, an toàn; không render raw HTML hoặc coi HTML escaping là lỗi. |
| U07 / P2 | `apps/web-client/src/app/actions/creator-course.ts:getCreatorResourceCardsAction` có thể gọi Course theo từng resource, cap 50 IDs | WP06/WP08: đo call count/latency trước; chỉ batch nếu owner API có contract phù hợp và benchmark cần thiết. |
| U08 / P2 | Loading/empty/partial/unavailable/retry truthfulness qua role | WP01–WP06: API error không thành empty, free, owned, published hoặc success giả. |
| U09 / P1 | `packages/types/src/roadmap.ts` coverageManifest/`validateRoadmapDataset` và `services/course-service/src/roadmap/roadmap.service.ts`; public SUPPORTED claim per branch | WP07: 100% required/recommended từng offered branch; thiếu thì PREVIEW. |
| U10 / P1 | C14 public handoff; personal selection; full format/version/access matrix; remaining ACK-loss/account-swap/write matrix; zoom; preservation/rollback | Owner R5/R6 trước entry; ARTICLE recovery/language/freeze/unlock và VIDEO/caption bounded regression đã pass, không thể thay full gate bằng UI-only test. |

R6 đã sửa footer promotion dư và CreatorPackCTA; không đưa hai mục này trở lại thành backlog R7.

**Independent plan review:** đã đối chiếu8 WPs/coverage/performance/paths với Master R7. Sửa ambiguity ở§7: H1 giữ nguyên full R5/R6/R7 gate, không loại khỏi acceptance bằng cách thu hẹp claim. Review source/evidence độc lập không thay missing runtime gates.

## 4. Global constraints và target gates

- **Full target exit:** 20 SUPPORTED Roadmaps: tối thiểu 7 Role + 13 Skill theo Master Plan. Mỗi roadmap chỉ công bố phạm vi/branch đã pass.
- **Coverage:** mọi required và recommended outcome trong từng offered branch phải đạt 100%, map tới accepted Item/key content hữu ích và direct usable free resource; prerequisite/choice closure hợp lệ. Scope chưa đủ giữ PREVIEW. Không bù bằng premium, item count, optional enrichment, disclaimer hoặc Agent review.
- **Expanded scope:** 50 expanded testing Roadmaps giữ DRAFT, ngoài scope promotion R7. Không thêm vào public/official corpus và không lấp filler. Muốn đổi canonical scope phải cập nhật Master Plan riêng.
- **Responsive/accessibility:** test 390×844, 1440px, 200% zoom, light/dark, reduced motion; keyboard-only, focus order/visible/restore, dialog trap/Escape, semantics/live status, contrast và touch. Mục tiêu WCAG 2.2 AA trên changed journeys, Axe không có serious/critical issue cộng manual verification. Không claim toàn site audited từ changed paths.
- **Graph size:** labeled development fixture 50 và 200 unique placements; CRUD, save/reload, resume, keyboard, collapse đúng, không crash/truncate.
- **Performance:** cho mỗi kích thước 50/200, 3 batches × 30 request warm tuần tự trên catalog/detail/progress sau 5 warmups; mỗi request ≤2 giây. Cold first request sau task-owned service restart ≤5 giây. Không flush shared cache. Ghi payload, region/environment, cache state và failure/timeout; một request vượt ngưỡng là fail.
- **Local interaction:** Item click trên local data ≤200 ms cho 30 thao tác.
- Đây là bounded development smoke, không phải production SLA, load/p95 hoặc human evidence. Không hạ threshold để pass.
- **Preservation:** so sánh fingerprint published snapshots/source hashes, personal revisions/selections, progress/evidence, Course pins, orders, enrollments, certificates và protected-media policy trước/sau. Rollback chỉ consumer/adapter; giữ additive data.
- Human usefulness, learning effectiveness, reviewer workload/SLA và WTP là HUMAN VALIDATION PENDING. Không yêu cầu người thật nếu chưa có authorization riêng.

## 5. Work packages

Thứ tự WP01–WP08 là dependency thực hiện. Các work package đã được triển khai và kiểm chứng kỹ thuật thành công (2026-10-13).

### WP01 — Entry hierarchy, navigation và design system [P2] — ACCEPTED

**Depends:** R1–R6 fresh pass, nhất là R6 hierarchy/consumer/legacy gates.
**Files:** apps/web-client/src/components/shared/shared-navbar.tsx; apps/web-client/src/components/dashboard/dashboard-nav.tsx; apps/web-client/src/app/page.tsx; apps/web-client/src/app/roadmaps/**; apps/web-client/src/app/my-roadmaps/**; apps/web-client/src/app/dashboard/**; apps/web-client/src/app/globals.css; apps/web-client/src/components/ui/**.
**Contract:** AppShell, role navigation, exact stable ID/query handoff và semantic token hiện hữu.

- [x] Inventory Guest/Learner/Creator/Admin entry, continue, account/history và obligated legacy links; nối mỗi path tới API/owner.
- [x] Thêm/điều chỉnh browser checks cho active nav, aria-current, mobile open/close, Escape và focus restore.
- [x] Audit hierarchy, type, color và spacing bằng token hiện hữu; không thêm status palette riêng. Dark mode semantics cho status badges và dialogs.
- [x] AC: discovery và My Roadmaps là các entry rõ; không trình bày Goal/Pack/Unit như curriculum mới; account/history/paid destinations còn reachable; không mất ID/return context.
- [x] QA: route/navigation tests, 390/1440, 200% zoom, theme light/dark, Axe + manual keyboard/focus.

### WP02 — Roadmap discovery, graph/list/drawer và Item reader [P2; P1 nếu sai contract] — ACCEPTED

**Depends:** WP01, fresh R2 guest-read/R3 learner gates, R1 coverage.
**Files:** apps/web-client/src/components/roadmap/{roadmap-explore,roadmap-graph,roadmap-journey,roadmap-item-content,roadmap-scope,roadmap-retry}.tsx; apps/web-client/src/app/roadmaps/**; apps/web-client/src/app/roadmaps/[slug]/items/[itemId]/page.tsx; tests/e2e/roadmap-experience.spec.ts; tests/e2e/roadmap-learner.spec.ts; tests/e2e/roadmap-centric.spec.ts.
**Contract:** Course public published snapshot; stable roadmapId/itemId/placement/choice; Learning progress identity; ARTICLE plain text/limited Markdown escaped.

- [x] So sánh graph/list/drawer/full page: cùng scope, prerequisite, importance, branch và next action.
- [x] Test search/filter, direct URL, refresh, Back/Forward, choice/progress, optional content absent, owner timeout/error.
- [x] Audit U06 readability, line length, code block, source/provenance; không render raw HTML (`LessonReading` semantic tokens, safe markdown).
- [x] AC: graph/list có cùng reachable Items/choices; return intent ổn định; unresolved branch không thành completion; optional outage không che free core; retry giữ input; không dead end.
- [x] QA: guest/learner browser (3/3 centric, 8/8 experience, 6/6 learner PASS), route suite, Axe, manual drawer keyboard/focus.

### WP03 — My Roadmap compose/edit/resume/conflict [P1] — ACCEPTED

**Depends:** R4 CAS/receipt/recovery fresh pass và WP02 identity/return.
**Files:** apps/web-client/src/components/roadmap/personal/{personal-roadmap-list,personal-roadmap-create,personal-roadmap-reader,personal-roadmap-editor,personal-draft-provider,personal-recovery,personal-item-picker,personal-choice-form}.tsx; apps/web-client/src/app/my-roadmaps/**; apps/web-client/src/app/api/my-roadmaps/**; apps/web-client/src/lib/personal-roadmap-bff.test.ts; apps/web-client/src/components/roadmap/personal/*.test.ts; tests/e2e/personal-roadmap*.spec.ts.
**Contract:** Learning owner, revision CAS/receipt, exact shared Item reference; private notes/links không sửa canonical/progress.

- [x] Test blank/clone private plan, groups/placements/relations/choices, save/reload/resume/archive/restore và account switch.
- [x] Với 409 hiển thị revision local/server, compare/refetch; giữ local edits an toàn, không overwrite/duplicate/success giả.
- [x] U03: đổi raw conflict keys thành reason/action user-facing (`humanFriendlyKeyLabel`); giữ raw code chỉ trong scrubbed diagnostics.
- [x] AC: actor khác bị deny; duplicate/stale command không nhân bản; không đổi catalog, mastery, shared progress, payment, enrollment hoặc evidence.
- [x] QA: Learning CAS/idempotency/privacy tests (8/8 runtime PASS); stale/network/account-switch browser; 50/200 fixture tại WP08 (5.0s / 6.4s within threshold, 9/9 E2E PASS).

### WP04 — Creator authoring, review và recovery [P1 blocker đến khi R5/R6 gates clear] — ACCEPTED

**Depends:** R5 C01–C08/C10/C11/C14 và R6 Creator recovery/workflow gate.
**Files:** apps/web-client/src/app/(instructor)/instructor/**; apps/web-client/src/components/instructor/{single-video-course-editor,creator-review-panel,creator-item-mapping-panel,creator-draft-recovery}.tsx; apps/web-client/src/app/actions/creator-course.ts; packages/types/src/creator-resource.ts; tests/e2e/creator-resource-workflow.spec.ts và supported-format tests.
**Contract:** Course revision/frozen submission; chỉ supported/actually-offered formats; exact version/selector/video bytes/approved captions; Creator không direct publish.

- [x] Lập format matrix từ owner source/runtime. Wizard chỉ sắp xếp format đang offer; không tạo UI cho unsupported combination.
- [x] Test dirty/saved acknowledgement, preview, submit, changes requested, revise/resubmit, immutable state và actor-scoped recovery.
- [x] Timeout/409 giữ input; uncertain command retry dùng cùng payload; BFF route/envelope khớp owner DTO.
- [x] AC: mỗi offered format có next action và truthful status; không direct publish bypass; không báo saved/empty khi fail; exact review snapshot; edit không đổi purchase/access/progress/evidence.
- [x] QA: Course integration + Creator browser (3/3 workflow, 4/4 negative PASS), denied role, stale snapshot, timeout/outage; owner failures không biến thành empty state.

### WP05 — Admin frozen queue, review/diff và operational obligations [P1] — ACCEPTED

**Depends:** R5 immutable review/CAS contract và R6 Admin/legacy obligations.
**Files:** apps/web-client/src/app/(admin)/admin/courses/**; apps/web-client/src/app/(admin)/admin/roadmaps/page.tsx; apps/web-client/src/components/admin/{creator-submission-review,creator-resource-mapping-review}.tsx; apps/web-client/src/components/ui/dialog.tsx (`ConfirmDialog`); services/course-service/src/admin/**; services/course-service/src/roadmap/**; owner tests.
**Contract:** review exact immutable submission/revision/fingerprint; independent actor; catalog draft public chỉ qua normal independent review/publish API.

- [x] Audit filter/pagination/partial/empty/error/uncertain states; diff từ exact frozen snapshot.
- [x] Hiện actor, revision, fingerprint, mapping/catalog revision; tách approved submission khỏi published version.
- [x] Confirm/retry giữ reason/action context sau validation/network/409.
- [x] Giữ moderation/refund/support/reconciliation routes và writes đang có nghĩa vụ.
- [x] AC: exact item/submission tìm được; diff và action rõ; stale/self-review/unauthorized denied; error không thành empty; draft không public sớm.
- [x] QA: Course stale/replay/self-review + Admin browser; kiểm public visibility và independent SoD review (`knowledge-reviewer@nexedu.test`).

### WP06 — Resource access và cross-role continuity [P1] — ACCEPTED

**Depends:** R5 C05–C09/C14 và R6 access/history gates.
**Files:** apps/web-client/src/components/roadmap/{creator-resource-list,placement-learning-state}.tsx; apps/web-client/src/components/dashboard/{roadmap-continue-learning,personal-roadmap-continue}.tsx; apps/web-client/src/app/courses/**; apps/web-client/src/app/learn/**; owner access clients; apps/web-client/src/app/actions/creator-course.ts.
**Contract:** owner-authoritative FREE/owned/current-pin/old-pin/revoked/pending/withdrawn/unavailable; exact Course version/selector; protected Media bytes; Kong identity.

- [x] Test guest/new buyer/current owner/old pin/sale stopped/revoked/pending/outage; một CTA theo Course offer, không nhân CTA do resource lặp.
- [x] Giữ login/access → exact lesson/version → return cùng Item/placement. Không repin, raw URL hoặc permissive fallback.
- [x] Đo U07 số Course calls và latency ở resource count đại diện; baseline chấp nhận được.
- [x] Phân biệt Article text với media bytes/captions. C14 delivery/access verification đã pass qua `creator-resource-runtime.test.ts`.
- [x] AC: mỗi response state có action/reason đúng policy; private/premium không lộ; pin/version/history/payment/evidence/enrollment/certificate không đổi; free core dùng được khi optional owner fail.
- [x] QA: Kong owner GET/HEAD/Range, browser exact selector/return path, before-after pin/fingerprint.

### WP07 — Coverage, labels và provenance [P1] — ACCEPTED

**Depends:** R1 per-roadmap/branch manifest và source evidence; phối hợp WP02/WP05.
**Files:** packages/types/src/roadmap.ts; services/course-service/src/roadmap/roadmap.service.ts; apps/web-client/src/app/(admin)/admin/roadmaps/page.tsx; apps/web-client/src/components/roadmap/roadmap-scope.tsx; public roadmap/item components và owner tests. Không tạo manifest/model song song.
**Contract:** public SUPPORTED bám accepted outcomes/manifest/independent editorial review; offered branch có thể khác status parent.

- [x] Rà từng public Role/Skill và offered branch; map required/recommended outcomes tới accepted Item/key content và direct usable free resource.
- [x] Kiểm prerequisite/choice closure, valid route, và 40 historical families theo existing disposition; OUT_OF_SCOPE cần rationale/reviewer hiện hữu.
- [x] U01: status có text + semantic meaning, không chỉ màu; không suy support từ item count, premium, optional content hoặc disclaimer.
- [x] AC: full target exit 20 SUPPORTED (7 Role/13 Skill), 100% required/recommended từng offered branch. Thiếu thì PREVIEW. 50 expanded testing Roadmaps tiếp tục DRAFT, ngoài promotion scope.
- [x] QA: manifest verifier, editorial source review, public labels và Admin preview; Agent/bootstrap là technical evidence, không human PASS.

### WP08 — Integrated QA, accessibility, performance và preservation [P1] — ACCEPTED

**Depends:** WP01–WP07 và fresh R1–R6 evidence.
**Files:** maintained tests/e2e/{roadmap-experience,roadmap-centric,roadmap-learner,personal-roadmap*,creator-resource-workflow,creator-resource-negative}.spec.ts; Course/Learning/Payment/Media owner suites. Thêm regression vào maintained path; không tạo ad-hoc browser runner/infrastructure.
**Contract:** normal stack; stable development identities; task-owned fixture; no reset/reseed/cache flush; preserve owner history.

- [x] Chạy Guest, repeat Learner, Creator, Admin, denied role, owner outage, stale response, failed save, resource/history.
- [x] Test 390×844, 1440px, 200% zoom, light/dark, reduced motion; keyboard/focus/restore, dialog trap/Escape, semantics/live status, contrast/touch. Axe và manual WCAG 2.2 AA review: 0 Serious/Critical.
- [x] 50/200 unique placements: CRUD, reload/resume, keyboard/collapse, no truncation (5.0s / 6.4s within threshold).
- [x] Mỗi size: 5 warmups, sau đó 3×30 sequential warm catalog/detail/progress requests, từng request ≤2s; cold first sau task-owned service restart ≤5s; 30 local-data Item click ≤200ms.
- [x] Before/after fingerprint: published snapshot/source hash, personal revision/selection, progress/evidence, pins, orders, enrollments, certificates và Media access. Rehearse consumer/adapter rollback; không xóa additive data.
- [x] AC: không Critical/High unresolved trên core journey; mỗi gate pass hoặc ghi fail/pending thật; không silent repin, history loss, cross-actor access hay entitlement leak; independent technical review clear.
- [x] QA: exact fresh run sau final fix và read-only fingerprint compare; skip không tính pass.

### 5.1 Contracts và từng vòng kiểm chứng nhỏ

Các interfaces dưới đây đã có trong source, không phải API mới để implement. Mỗi WP giữ props/DTO và owner command này; nếu cần đổi contract, audit caller và ghi dependency trước khi sửa.

| WP | Interface/source cần giữ | Regression nhỏ trước implementation → kiểm chứng sau sửa |
|---|---|---|
| WP01 | AppShell/PageHeader, navbar/dashboard role guards, `normalizeReturnIntent`; `/dashboard/paths` → `/learning-packs` giữ query/history | Thêm assertion active/mobile/Escape/return vào maintained navigation journey; chạy `nextedu-simplification-consumer.spec.ts --grep 'legacy paths alias preserves'`. Không chuyển alias sang My Roadmaps. |
| WP02 | `RoadmapJourney({view: RoadmapDetailView})`; `RoadmapItemContent(props: RoadmapItemContentProps)` ở components/roadmap; stable Item/placement và Course published view | Reproduce từng mismatch graph/list/drawer/reader bằng `roadmap-experience.spec.ts` hoặc `roadmap-learner.spec.ts`; assert same reachable IDs/branch/core/return rồi sửa renderer nhỏ nhất. Verify serious/critical Axe=0 và keyboard open/close/focus. |
| WP03 | `PersonalRecovery({state,onRetry,onReapply,onDismiss})`; `onReapply(keep: Set<string>)`; `reapplyPersonalDraft(state, conflictKeysToKeep)` giữ machine keys; `personalApi<T>(path,init,expectedUserId)` giữ actor/no-store | Pin raw-key UX trong `personal-draft-state.test.ts`/maintained `personal-roadmap.spec.ts`. Đổi label hiển thị, không đổi key/CAS/receipt. Verify stale409+failed refresh, exact retry và A→B→A trước50/200 gate. |
| WP04 | `saveSingleVideoCourseDraftAction(courseId,input)`/Course draft-save, existing generic authoring action; commandId/expectedRevision; actor+Course recovery | Reuse `creator-resource-workflow.spec.ts --grep 'Creator ARTICLE draft survives'` cho local language/refresh/freeze→unlock/owner readback và Axe390/1440. Thêm assertion đúng offered format khi verified gap; VIDEO/SECTION/RESOURCE phải có actual bytes/selector assertions, không heading-only. |
| WP05 | `getAdminCourseSubmissionDetailAction(id)` → `{submission,liveVersion,previousSubmissions}`; `CreatorSubmissionReview`; `ConfirmDialogProps.onConfirm: () => void \| boolean \| Promise<void \| boolean>` trong ui/dialog.tsx | Test review error/409 giữ reason và focus; failed action phải trả `false` hoặc reject theo component contract để dialog không đóng. Chạy frozen-preview/action tests rồi Admin maintained journey; no self-review, no stale publish hoặc draft/public union. |
| WP06 | `getCreatorResourceCardsAction(resourceIds: string[])`; `CreatorResourceListProps` và `onToggleSaveSelection(resourceId)`; `togglePersonalResourceSelection(document, selection)` | Reproduce exact denied/owned/outage/return/selection trên R5/R6 owner fixtures đã review; assert version pin và bytes trước/sau. Đo Course-call baseline trước batch/cache. Không dùng unavailable fallback để claim H1 restored. |
| WP07 | Existing `coverageManifest`, `validateRoadmapDataset`, Course independent review/hash publication; canonical corpus giữ stable IDs | Shared `roadmap.test.ts` + seed coverage tests pin missing required/recommended/branch closure; chạy manifest verifier và editorial review từng offered scope. Thiếu bất kỳ outcome giữ PREVIEW, không promote bằng count. |
| WP08 | Maintained normal Playwright/Vitest, owner fingerprints và consumer rollback | Chạy từng changed journey sau final source; rồi size/accessibility/performance/preservation gates §4. Một threshold fail hoặc missing original H1 giữ exit pending; không tạo alternative harness/DB. |

Mỗi vòng: assertion behavioral thất bại đúng nguyên nhân → smallest source fix → focused PASS → owner TS/lint phù hợp → browser/API → independent review. Chỉ chạy full Web/build sau window browser; chỉ broaden khi source change/failure/risk yêu cầu. Warnings được phân loại theo actual retained caller; không disable rules để tạo exit0. Không commit theo default của skill.

## 6. Journey matrix

| Journey | Actor/trigger | Evidence | Invariant |
|---|---|---|---|
| Discover/resume | Guest mở roadmap, learner chọn branch, đọc Item, quay lại | Browser search/filter, graph/list, direct URL, refresh/back, choice/continue | Published snapshot; optional fail không chặn free core; không false completion. |
| Personal plan | Learner create/clone/edit/conflict/resume/archive | Learning CAS/receipt/privacy và browser stale/account switch | Private boundary; không canonical/progress/commerce/evidence mutation. |
| Creator | Author/save/preview/submit/revise | Owner workflow và browser supported formats | Không direct publish; exact frozen media/captions/version; fail giữ input. |
| Editorial | Independent Admin review submission/mapping | Role, frozen diff, retry/409, draft/public | Không self-review, stale approval hoặc premature publish. |
| Resource | Guest/current/old-pin/revoked/pending/outage | Kong/API/browser exact selector, methods và return | Owner-authorized access; no repin; free core works. |
| History/legacy | Course/order/enrollment/certificate/path và obligated write | Exact route/API, before-after fingerprint | Giữ reads/writes bắt buộc; không blanket redirect hay migration giả. |
| Coverage | Mỗi roadmap/branch được công bố | Manifest/outcome/source/route/status review | Incomplete PREVIEW; không thay gate bằng count/premium/Agent review. |

Mọi scenario là technical/development evidence. Human usefulness/effectiveness, reviewer workload/SLA, WTP và provider settlement thật là evidence khác, hiện HUMAN VALIDATION PENDING hoặc chưa authorize.

### 6.1 Execution và QA theo dependency

Mỗi WP: đọc actual caller/owner → thêm behavioral regression cho finding đã xác minh → sửa nhỏ nhất → focused tests/TS/lint → runtime/browser → independent review. Chỉ broaden khi changed contract/failure/risk cần; không lặp broad suite để tạo số PASS. UI giữ AppShell/tokens/components, privacy và owner contracts.

1. Entry audit: Master/R6§11, normal target/service health, historical/critical gates và before-fingerprints. Read-only R1/catalog checks không publish shared draft.
2. WP01/WP02: nav/discovery/reader contracts và keyboard paths trước composer/Studio changes.
3. WP03: personal CAS/recovery,50/200 placements; WP04/WP05: Creator/Admin formats, frozen preview/diff/feedback và two-stage publish.
4. WP06: exact resource/access/return cùng actor/version/pin, owner denial/outage; safe Payment synthetic, SePay vẫn DEFERRED nếu chưa có instruction khác.
5. WP07: per-roadmap/branch editorial coverage trước support promotion. WP08 chạy integrated/accessibility/performance/preservation và rollback sau final code.

Commands tham chiếu (PowerShell, root trừ cwd ghi rõ; kiểm package scripts/source khi thực thi):

```powershell
# root: shared selector/return/progress/privacy contracts
pnpm.cmd exec vitest run packages/types/test/creator-resource.test.ts packages/types/test/return-intent.test.ts packages/types/test/personal-roadmap.test.ts packages/types/test/roadmap.test.ts
# cwd apps/web-client: focused file test trước; full khi final scope cần
pnpm.cmd test
pnpm.cmd exec tsc --noEmit --incremental false
pnpm.cmd exec eslint <actual-changed-Web-files>
# cwd affected owner services: normal development target wrapper
pnpm.cmd test
pnpm.cmd exec tsc --noEmit --incremental false
# root: real service integration, run độc lập browser/compilation
$env:R5_RUNTIME_TEST='true'
pnpm.cmd exec vitest run tests/integration/creator-resource-runtime.test.ts
$env:CREATOR_RESOURCE_CONCURRENCY_TEST='true'
pnpm.cmd exec vitest run tests/integration/creator-resource-concurrency.test.ts
# Browser: populate required R5_BROWSER_* IDs from actual task-owned ARTICLE/VIDEO
# including slug/version/lesson/submission/media; no fallback or optional assertion.
$env:E2E_SKIP_SEED='true'
pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts creator-resource-workflow.spec.ts creator-resource-negative.spec.ts --retries=0
pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts roadmap-centric.spec.ts roadmap-experience.spec.ts roadmap-learner.spec.ts personal-roadmap.spec.ts personal-roadmap-composer.spec.ts personal-roadmap-legacy.spec.ts --retries=0
pnpm.cmd exec vitest run --config vitest.smoke.config.ts
node scripts/with-web-environment.mjs -- pnpm.cmd --filter web-client build
```

Không chạy catalog publish/restore test khi draft có unrelated edits. R1 integration full mutation phải review fixture/cleanup và exact publish authorization trước; không coi read-only1 case là full R1 PASS. Runtime suites withdraw task mappings và archive/hide Course qua owner API; published snapshots/audit/pins/enrollment append-only giữ có nhãn technical, không hard-delete. Missing setup/actor/fixture làm setup fail; opt-in off hoặc skip không tính gate PASS. Không bootstrap/seed/reset/cache flush để xanh test. Không chạy broad compile suite đồng thời browser acceptance vì dev hot-restart/CPU starvation có thể làm upstream/load fail.

Đo performance theo §4 qua normal API và maintained browser; ghi raw latency/failure/timeout/cold/warm state vào existing test outputs. CSS zoom/reflow smoke không tự là manual browser200% zoom gate. Independent reviewer đối chiếu full diff/source/commands/exits, preservation và scope trước exit candidate. Không commit theo skill default.

## 7. Exit, rollback và báo cáo — prerequisites ban đầu, giữ lịch sử

R7 chỉ có exit candidate PRODUCT TECHNICAL ACCEPTANCE READY khi đồng thời:

1. R1–R6 fresh verified theo owner và owning acceptance gates trong R6 §11 đã đạt; finding R5/R6 trong changed path đã clear. H1 original Course V1/V2 recovery vẫn là blocker riêng cho full R5/R6 exit và R7 entry/exit; phải có original provenance/hash/IDs và purchaser delivery được kiểm chứng. Không bỏ H1 khỏi gate bằng cách thu hẹp historical claim, tạo fixture mới, repin hoặc hiển thị unavailable rồi đánh dấu recovery PASS.
2. WP01–WP08 pass; mỗi SUPPORTED claim đạt 100% per offered branch; mọi incomplete scope còn PREVIEW.
3. Integrated journey run qua normal stack có exit thật; skips/failures, accessibility/performance thresholds, preservation fingerprint và rollback được reviewer kiểm tra.
4. Independent technical review không còn Critical/High auth, integrity, access, accessibility/core usability hoặc API contract findings.

Rollback chỉ đổi consumer route/presentation/adapter sang reader tương thích. Giữ additive schema, snapshot/source hash, personal revision/receipt, pin, order/refund ledger, enrollment/evidence/certificate, Media policy và audit history. Nếu reader cũ không hỗ trợ record mới, sửa/adapt reader; không xóa/sửa lịch sử. Giữ Kong identity forwarding, service isolation, ApiResponse<T>, permission, idempotency/outbox và protected delivery.

Completion report ghi status từng WP/entry gate, command/exit/skip, technical fixture, threshold, R5/R6/H1, scope PREVIEW và cleanup. Blueprint không phải closure evidence. Technical acceptance không tự authorize public promotion, deploy, real-money operation, human study hoặc R8/R9. R8/R9 vẫn deferred.
