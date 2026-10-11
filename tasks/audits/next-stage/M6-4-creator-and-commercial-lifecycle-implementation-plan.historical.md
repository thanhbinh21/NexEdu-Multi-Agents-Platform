# M6-4 — Creator Resources & Commercial Lifecycle Implementation Plan

> **STATUS: SUPERSEDED FOR PRODUCT DIRECTION (2026-10-10)**  
> **Authority mới:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../../../docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md) & [`tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md`](../roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md).  
> **Lưu ý:** Kế hoạch Creator tài nguyên cũ. Target product direction chuyển sang **Premium Creator Resources** tích hợp trực tiếp vào Roadmap Items (không tạo catalog rườm rà). Quyền hạn kiểm duyệt của Admin, tính bất biến của nguồn và ranh giới thanh toán được kế thừa. Giữ lại làm **HISTORICAL EVIDENCE**.

> **Implementation authorized 2026-10-08.** Current implementation/evidence/dispositions tại [M6 register §8](M6-product-optimization-register.md#8-authorized-implementation-tracking--2026-10-08). Checklist và các bảng PLANNED/NOT RUN bên dưới giữ baseline planning, không phải current acceptance. Không commit tự động, không M6 CLOSED/M7.

**Goal:** Creator/Admin hoàn thành application→review→content/resource publication, Learner dùng exact Free/Paid resources theo policy, commercial recovery không mất history hoặc false-clear.

**Architecture:** Reuse Auth application/credential, Course aggregate/publisher/manifest, Media delivery, Learning entitlement/Q&A/completion và Payment order/reconciliation. Creator refs là optional additions cho M6-3, không knowledge authority hoặc new commerce system.

**Tech stack:** Existing NestJS/Prisma/Kong/Kafka owners, Next.js/React components, Vitest/Playwright; existing provider configuration.

**Spec:** [M6 register](M6-product-optimization-register.md), F04/F19/F25; B03/B08–B12/B20–B24; [Simplification §§7–9](NEXTEDU-PRODUCT-SIMPLIFICATION-AND-RECONCILIATION-PLAN.md#7-creator-single-video-content-model). M6-1 current authority/retention trước writes; M6-2 reviewed exact knowledge references.

## 1. Vấn đề và trạng thái mong muốn

Professional evidence ingestion F19 gửi `{sourceUrl}` thiếu authenticated contract tới Media rồi silently giữ original string. SaleStatus F04 chưa tới Payment create/continue. Reconciliation F25 bounded scan có thể clear findings ngoài checked set. Những gap này giữ evidence limits tại register; không claim hiện tại retention/provider-money thất bại.

Source đã có SINGLE_VIDEO draft/creatorContent immutable bundle, CONTENT_ONLY policy-v2/certificateEligible false và NONE default. Đây là implementation presence và selected audit runtime, không đủ chứng minh arbitrary upload/new Paid video normal Web flow. Plan hoàn thiện normal flow/recovery/direct API/access; không tạo lại fields, reapprove proposal D1/D2 như chưa có source, hoặc ép Creator đổi mọi legacy curriculum.

Đích: approved Creator cùng ID đóng góp video/tips/files/code/links Free/Paid; Admin review lifecycle qua normal product; application evidence private/truthful/retryable; exact resources có usable provenance và access. Consumer có thể chèn refs vào personal path, nhưng không mua knowledge/mastery và không tự nhận Q&A từ price/enrollment.

## 2. Files và producer/consumer contracts

- Auth `src/instructor-request/instructor-request.service.ts` và existing applicant/Admin evidence DTO/actions; M6-1 owns register/reset, không edit trùng.
- Course `src/course/course.controller.ts` authoring sections, `course-version.service.ts`, validators, `src/internal/internal.controller.ts` offer/Creator manifest projections, `src/lib/auth-client.ts` consume M6-1 guard; shared `CreatorContentSnapshot`/schemas/policy trong `packages/types`.
- Media existing upload controller/private asset authorization và `src/media/course-attachment-authorization.service.ts`; M6-1 deletion/resolver contract consume.
- Learning `src/learning/learning.controller.ts`, `completion.service.ts`, `completion-evaluator.ts`, existing enrollment/course client. Q&A/completion ownership ở đây, không Course tự cấp certificate/entitlement.
- Payment `src/lib/course-client.ts`, `src/order/order.controller.ts`, `src/reconciliation/reconciliation.service.ts`; no new ledger/order engine.
- Web `src/app/actions/creator-course.ts`, instructor course actions/create/edit components, `src/components/learning/creator-content-panel.tsx`, existing Creator application/Admin detail/resources/media components. Keep deep links/legacy editor maintenance.
- Tests: owner application, Course publish/preflight/controller, Learning Q&A/completion, Media authorization, Payment order/reconciliation; existing simplification authoring/consumer E2E chỉ update behavior liên quan.

**Output cho M6-3:** exact CourseVersion `CreatorContentSnapshot` metadata gồm stable resourceKey/kind/URI-or-canonical-asset binding, safe summary/provenance, lifecycle/serving/sale status; scoped owner projection và existing entitlement check. Public DTO không paid tips/private URLs/asset IDs leak; authorized exact-version DTO mới delivery body. M6-3 saved ref `{courseId,courseVersionId,resourceKey?}` chỉ reference, không permission.

**Sale contract:** Course internal projection thêm `saleStatus` và Payment CourseLite accepts explicit OPEN/PAUSED. Missing/unknown status khi new command phải unavailable/fail-closed, không giả OPEN. New create/continue reject PAUSED; already-paid webhook/receipt/reconciliation vẫn xử lý đúng immutable order snapshot. Không lấy latest CourseVersion để fulfill order cũ.

**Evidence strategy đã chọn:** private professional evidence references qua Auth application owner, safe HTTPS metadata và provenance `EXTERNAL_REFERENCE`, authorized applicant/Admin access, observable receipt/error. Bỏ incompatible anonymous Media dispatch; không import source bytes tự động. Existing media-backed evidence nếu có giữ scope/retention, không coerce thành public YouTube. UI external document phải nói chưa upload/archive; inaccessible link là review limitation, không silently successful ingestion. Dedicated private file ingestion chỉ reuse existing supported boundary có auth/context hợp lệ, không invent provider subsystem.

## 3. Work units

### 4A. Application/evidence và Creator lifecycle

- [ ] Meaningful regression private reference validation/provenance, unauthorized access denied, failed source/storage receipt giữ input/retry; existing approved/REVOKED/EVIDENCE_UPDATE rules và same ID không đổi. Test actual application service thay local URL transformer.
- [ ] Remove incompatible Auth→Media call và truthful reference DTO/receipt. No SSRF fetch/import arbitrary URL; Admin opens safe external reference có disclosure. Nếu actual supported private file upload được reuse, validate identity/context/retention trước acceptance, failure không nâng reference thành archived asset.
- [ ] Normal applicant submit→Admin evidence detail→reject/resubmit→approve→suspend/reinstate/revoke Creator; distinction whole-account status M6-1 giữ. Technical distinct Admin scenario allowed; reviewer capacity/expertise/SLA human pending.
- [ ] Current unapproved/revoked UI hiện truthful status/outage/retry; không giả not-submitted hoặc cho authoring capability từ JWT role cũ. M6-5 owns shared ack/shell copy, M6-4 owns lifecycle calls.

### 4B. Creator content/resource flow và exact access

- [ ] Normal SINGLE_VIDEO draft/reload/edit tips/resources/source/publish→new version→retire; one primary VIDEO/stable keys, owner validation/rights/readiness và revision gate. Legacy multi-lesson maintenance tiếp tục, không bulk convert/infer format từ totalLessons1.
- [ ] Inspect/finish missing wiring trong existing upload/Media/authoring commands; files/code/links là bundle dưới Course, standalone resource khi plan chọn resourceKey vẫn course version/access. Safe HTTPS links/canonical asset IDs, không permanent signed URL; paid file không lộ qua public external URL.
- [ ] Include manifest/tips/sources/support trong publish hash; Media reference resolver gồm old/new resource shapes; serving kiểm exact courseVersionId + resource membership + active grant. Publication race/owner outage fail-closed; M6-1 SAFE-OFF deletion có thể tiếp tục.
- [ ] Assert explicit policy-v2 CONTENT_ONLY Free/Paid, certificateEligible false; preserve legacy policy/fingerprints/issued certificates. NONE direct Q&A create denied và không enqueue Creator notification; legacy absent policy giữ existing threads/rights. INCLUDED support không activate.
- [ ] Current free/paid offer presentation truthful; title/price/summary permitted, private payload locked. Refund/revocation denied new private access; history/pins preserved. Resource picker M6-3 consumes exact metadata, missing owner/API trả retryable unavailable.

### 4C. Sale availability và bounded reconciliation

- [ ] Regression Course OPEN/PAUSED propagation và new create/continue behavior; already COMPLETED receipt/webhook vẫn accepted/idempotent. Apply producer shape rồi Payment client/commands và Web reason projection; flags checkout/refund confirmation/payout OFF giữ nguyên.
- [ ] Regression bounded scan với candidate count > limit, relevant OPEN/DOCUMENTED findings trong và ngoài scanned set, unrelated invariants. Only exact checked owner IDs+invariant types clear; out-of-scope/unavailable/failed verification giữ state hoặc explicit unverified.
- [ ] Fix `ReconciliationService.scan` candidate/clear scope; append owner verification/audit reason đúng checked set, không false “Post-condition verified”. Scan cutoff/limit reply rõ scope; repair vẫn idempotent/owner-specific, không new reconciliation engine.
- [ ] Runtime technical scenario bounded own data khi authorized, không đổi retained OPEN findings chỉ để test. Sale pause temporary own Course restore exact state; no real provider-money transaction.

## 4. Acceptance và commands — PLANNED, NOT RUN

| Acceptance | Evidence cần |
|---|---|
| A4.1 Application | Normal Web/API evidence lifecycle, applicant/Admin privacy, truthful reference vs archived/uploaded source; same-ID Learner history preserved |
| A4.2 Content | Approved Creator video→tips/resources→reload→preflight/publish/update/version lifecycle, arbitrary task-owned usable content; no seeded-only proof |
| A4.3 Access/policy | Unentitled/private/public DTO negative, exact old/new pins, revoked403/outage503, NONE no Q&A/notification, content-only no new certificate; legacy history/rights retained |
| A4.4 Commercial recovery | Paused initiation/continue denied but historical processing intact; findings outside checked scan never clear; safe-off activation unchanged |

First checks: `pnpm.cmd --filter @lms/course-service exec vitest run test/course/course-publish.test.ts test/course/course-publish-preflight.test.ts test/course/course-publish-controller.test.ts`; `pnpm.cmd --filter @lms/learning-service exec vitest run test/learning/completion.service.test.ts test/learning/completion-evaluator.test.ts`; actual Q&A/media/application focused regressions; `pnpm.cmd --filter @lms/payment-service exec vitest run test/order/order.routes.test.ts` plus new reconciliation behavioral case trong normal owner suite. Focused Web typecheck/MCP Creator/Admin/resource journeys, then existing narrow maintained E2E with `E2E_SKIP_SEED=true`.

Provider step khi thiếu config: tự kiểm current ENV trước, hỏi missing development input trực tiếp nếu thật sự cần; không tự bỏ upload integration “vì bảo mật”. No real-money/payout activation, no human review request cho technical acceptance. Existing Google provider defer giữ separate disposition, credentials normal journey vẫn chạy.

## 5. Cleanup, risks và handoff

Remove anonymous incompatible evidence dispatch, duplicate inherited chapter controls trong new SINGLE_VIDEO default, phantom support/certificate claim, overbroad scan-clear. Giữ Auth applications/private evidence/history, Course/Media references, payment receipt/earning/support obligations và legacy authoring maintenance.

Risks: paid asset public projection, version mismatch, resource hash omitted, NONE bypass via direct API, new evaluator đổi legacy fingerprint, scan limit false confidence và inaccessible external evidence. Regression cover owner/consumer boundary; positive UI một mình không access proof. M6-3 consumes exact metadata/lock reasons sau A4.3; M6-5 consumes receipts/support/access copy; M6-6 integrated acceptance. F19/F04/F25 primary hoàn tất ở đây, F03/F22/F23 guards vẫn M6-1.
