# R5 — Creator Resources Comprehensive Review & Implementation Blueprint

> **Current disposition 2026-10-13:** [checkpoint §8](WORK-SESSION-CHECKPOINT.md#8-final-r5r6-resolution--r7-implementation-session--2026-10-13) đã báo cáo current-product R5–R6 technical resolution và R7 implementation/technical acceptance. Giữ acceptance trong phạm vi recorded development evidence; các banner/partial/plan-only ngày 2026-10-12 phía dưới là lịch sử. H1 original Historical Course V1/V2 vẫn **PENDING ORIGINAL BACKUP/PROVENANCE**, SePay real QR/webhook **DEFERRED**, human validation **PENDING**. Task hiện tại là Final Product Stabilization & Manual UAT Preparation theo [Master §0](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md#0-đọc-đầu-tiên-authority-và-việc-tiếp-theo), không audit/implement lại phần PASS, reset/reseed toàn DB, commit, merge, deploy hoặc mở R8/R9.

> **Current stabilization — 2026-10-12:** body bên dưới giữ blueprint/checkpoint lịch sử ngày 2026-10-11. Task hiện tại **R1–R6 Final Stabilization & R7 Implementation Planning** đã authorize source fixes và development tests; không reset/reseed, triển khai R7/R8/R9, commit/merge/deploy hoặc tự đóng R5. `binhdevk4`: HEAD `fe45799a52e3607fc80b33eb3ea9645ed940a5b6` + working tree chưa commit. **R5 OPEN — PARTIAL RUNTIME VERIFIED / FULL ACCEPTANCE PENDING.** Baseline25 nhóm (C01–C14, G01–G10, H1) và corrections/evidence/gates hiện tại nằm tại [R6 current ledger §11](R6-IMPLEMENTATION-PLAN.md#11-r1r6-final-stabilization--current-disposition); §1–10 R6 là review baseline trước sửa. Source remediation, unit và selected browser PASS không đồng nghĩa mọi acceptance đã đạt. H1 recovery giữ OPEN; SePay real QR/webhook DEFERRED. [Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md) là authority, [R7 Plan](R7-IMPLEMENTATION-PLAN.md) là blueprint duy nhất, chưa authorize/triển khai.

Ngày audit lịch sử: **2026-10-11**. Phạm vi tại checkpoint này: **chỉ audit/research/planning; lúc đó R5 implementation chưa authorize**. Current authorization/status ưu tiên banner phía trên và R6 §11.

**Resume update, 2026-10-12:** xem [R6 §11.6](R6-IMPLEMENTATION-PLAN.md#116-resumed-stabilization--2026-10-12): bounded ARTICLE recovery/language/freeze/unlock và Creator labels đã fresh browser PASS; final Web/tests/TS/lint/build và Payment synthetic được kiểm chứng. Không dùng các kết quả này để đóng C14 public handoff, full access/format/preservation hoặc H1. **R5 vẫn OPEN/PARTIAL.**

**Goal:** Creator dùng cùng tài khoản tạo nội dung bổ sung trong Course hiện hữu, được Admin review trước publish, đề xuất exact resources vào canonical Items; learner dùng Free/Premium tùy chọn trong Roadmap/My Roadmap với quyền do owners xác minh.

**Architecture:** Course/CourseVersion/SectionVersion/LessonVersion là container và immutable delivery snapshot duy nhất. Mở rộng workflow review và mapping hiện có; published canonical dataset vẫn là nguồn curriculum/resource discovery. Learning sở hữu enrollment/access và personal references; Payment sở hữu order/receipt/outbox/refund; Media sở hữu asset/protected delivery.

**Tech stack:** NestJS/Prisma 6/PostgreSQL, Kong, Kafka/outbox hiện có, Redis cache-aside; Next.js 16/React 19/Tailwind 4, NexEdu components/Zod; Vitest, maintained Playwright và Playwright MCP.

**Spec/authority:** [Master Product Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md), đặc biệt §3–5, §8–11. Blueprint này subordinate, không thay phase order/product authority và không tự authorize execution. Đọc **Master Plan ở baseline Git dưới đây**, không lấy bản cũ trong checkout hiện tại làm R4 status.

**Cho Agent thực thi:** chỉ bắt đầu khi có authorization mới và gates §13 được đáp ứng. Đọc contracts §4–8 trước WP tương ứng. Có thể dùng `subagent-driven-development` cho các nhánh độc lập hoặc `executing-plans` cho execution tuần tự; không tự commit theo mặc định của skill.

## 1. Baseline đúng và giới hạn bằng chứng

### 1.1 Source of truth đã xác minh

| Vị trí | Trạng thái thực tế | Disposition cho R5 |
|---|---|---|
| `F:\khoaluan_final\nexedu`, branch `binhdevk4` | HEAD `f2eee9f5669f0deda30664b47551cfbfc3099e3e`; Master chỉ R1 CLOSED; không có R3/R4 checkpoints | Checkout cũ. Chỉ ghi file blueprint tại đường dẫn user yêu cầu; không implementation trên baseline này |
| Local `r2-ui-redesign` và `origin/r2-ui-redesign` | **`fe45799`**; có Master R1–R4 CLOSED, R3/R4 checkpoints, PersonalRoadmap source/migration/tests, Course local resolver/cache | **Baseline authoritative cho mọi source path trong blueprint** |
| `origin/main` | `0efbfe1`, merge chứa `fe45799`; diff với baseline trên Course/Learning/Payment/Media/Web/types/scripts/Master/checkpoints rỗng | Corroboration, không tự checkout/merge |
| Worktree `C:\Users\iambi\.codex\worktrees\9dbb\nexedu` | Detached `f2eee9f`; nhiều modified/untracked R2/R3 files, chưa có R4 checkpoint | Partial working tree; giữ nguyên, không overwrite |
| Worktree `C:\Users\iambi\.codex\worktrees\cc1e\nexedu` | Detached `8db3540`, cũ hơn; không R4 | Không dùng |

Đã kiểm tra `git worktree list --porcelain`, refs/date, reflog, status gồm ignored/untracked, checkpoint paths và `git ls-tree`. Không có registered working tree hiện đang checkout toàn bộ R4; **Git tree `fe45799` chứa source hoàn chỉnh**, được đọc bằng `git show r2-ui-redesign:<path>`. Files không đổi so với branch này được đọc tại checkout; files đổi được đọc từ Git object. Không xuất source thành stack/worktree mới. Khi execution được authorize, chọn workspace chứa đúng baseline bằng quy trình integration riêng; không tự động copy blueprint rồi chạy trên `binhdevk4`.

Checkpoints đọc trực tiếp từ baseline:

- `tasks/audits/roadmap-centric/R3-TECHNICAL-CHECKPOINT.md`.
- `tasks/audits/roadmap-centric/R4-IMPLEMENTATION-PLAN.md`.
- `tasks/audits/roadmap-centric/R4-TECHNICAL-CHECKPOINT.md`, phần **Latest acceptance checkpoint** ưu tiên lịch sử implementation-start.

### 1.2 Source/DB/API/browser evidence

| Evidence | Quan sát fresh trong task này | Giới hạn |
|---|---|---|
| Course config | Development `127.0.0.1:5433/course_db`; `DATABASE_TARGET_MODE=local`; five other owner URLs vẫn đúng Neon pins | Không sửa/in secrets; config không chứng minh DB chạy |
| Course DB | Read-only connect **ECONNREFUSED**; Docker `ps` không có running container trong lần kiểm tra có quyền đọc | Không start DB; không có fresh Course rows/fingerprint |
| Web/Kong | Playwright MCP `/instructor` tại `localhost:3000` trả `ERR_CONNECTION_REFUSED`; HTTP read-only 3000/3100/8000 cũng từ chối kết nối | **Creator browser audit NOT RUN**; không screenshots/UX runtime PASS |
| Learning Neon | `BEGIN READ ONLY`: 39 migrations, 0 failed; latest `20261011145000_personal_roadmaps`; 20 enrollments/11 courses/15 distinct version pins/0 unpinned/1 revoked; personal plans/commands 0; progress rows 0, state 1, cursors 4 | Aggregate/schema evidence, không runtime journey |
| Payment Neon | 18 migrations/0 failed; 14 orders: 2 PENDING, 6 COMPLETED, 1 FAILED, 2 EXPIRED, 3 REFUNDED; 6 orders chưa có version pin, 5 distinct non-null versions; 35 order events, 1 outbox row | Không suy tất cả null pins là paid-completed defect; phải classify status/provider/createdAt trước recovery |
| Media Neon | 3 migrations/0 failed; 12 assets: 4 public images, 7 COURSE_CONTENT video/document, 1 PRIVATE_DRAFT video; 7 rows có private provenance; 7 distinct course references | Provenance tồn tại không chứng minh provider protected delivery |
| Auth/Notification Neon | 20/4 migrations, 0 failed; 65 users, 141 notifications; có cả roles legacy `STUDENT/INSTRUCTOR` và canonical `LEARNER/CREATOR/ADMIN` | Dùng role normalization hiện hữu, không thêm auth enum |
| R4 historical checkpoint | Course local 42 migrations; normalized Course/version tables 0; catalog 70 roadmaps/139 Items, public 20 PREVIEW/78 Items; canonical hash `872cf2bbca22a1c805a8e3fb4c79faf4571f21bdf880407a888a1b75916611a0`; V1/V2 lỗi `53000` | **Historical evidence**, không query lại thành fresh PASS |

Read-only SQL chỉ schema, counts, status aggregates và opaque version references; không PII, content bodies hoặc secret. Những lần sandbox `EACCES` đã retry bằng read-only command được duyệt; không coi permission error là DB defect. Browser/runtime không được khởi động vì user cấm thay runtime.

**Audit coverage:** trace normal Creator/Admin/Learner callers qua Web actions/BFF → Kong → Course/version/mapping → Learning/enrollment/Payment → Media. Đã đọc owner schemas, controllers/services/validators và tests liên quan. Đây không phải semantic review từng generated/legacy source file; không claim exhaustive runtime API test. Chưa chạy unit/integration/E2E/build trong task doc-only này.

### 1.3 ADR và source anchors

| Boundary | Authority và source baseline |
|---|---|
| Ownership/cache/events | ADR-001/002/003; `kong.yml`; `scripts/lib/development-targets.mjs`; owner Prisma schemas; `services/course-service/src/roadmap/roadmap.service.ts` |
| Sole publish/immutability/pins | ADR-006/007; `services/course-service/src/course/{course.controller,course-version.service,course-version.validator}.ts`; Learning `enrollment/enrollment.controller.ts`, `learning/learning.controller.ts` |
| Completion/assessment | ADR-008/009; existing CompletionPolicy/CompletionDecision; R5 không thay grading/evidence/certificate evaluator |
| Media/captions | ADR-009/010; Course `lesson/lesson.controller.ts`, `internal/internal.controller.ts`; Media `media/{media.controller,course-attachment-authorization.service}.ts`, `storage/storage.service.ts` |
| Commerce | ADR-004/011; Payment `order/order.controller.ts`, `sepay/sepay.controller.ts`, `lib/{sepay,outbox,order-aggregate}.ts`; Learning consumers/reconciliation |
| Mapping | `packages/types/src/{roadmap,knowledge-resource-mapping,product-simplification}.ts`; Course `knowledge/{resource-mapping.service,resource-mapping.contract,resource-mapping.controller}.ts` |
| My Roadmap | `packages/types/src/personal-roadmap.ts`; Learning `roadmap/personal-roadmap*.ts`; Web `components/roadmap/personal/`, `lib/personal-roadmap-bff.ts` |
| UI | `apps/web-client/components.json`, `src/app/globals.css`, `components/layout/AppShell.tsx`, custom `components/ui/{dialog,button,form,empty-state}.tsx`; Studio/Admin layouts/actions |

Không thêm library/service/provider mới. ADR-014/015/018 chỉ giữ boundary cho legacy consumers: R5 không kích hoạt AI draft/retrieval/mastery. Không có thesis/human effectiveness claim nên không mở evaluation study.

## 2. Product flow hiện tại và gaps

| Bước | Đã có ở baseline | R5 phải bổ sung/điều chỉnh |
|---|---|---|
| Same-account Creator | Auth application approval giữ userId, cấp Creator credential/role; active-account/eligibility checks | Reuse; phân biệt hồ sơ Creator được duyệt với nội dung được duyệt; refresh stale role session, không account thứ hai |
| Dashboard | Course/draft counts, public Pack contribution, Q&A/review queues | Ưu tiên resource work queue/review feedback; unavailable không thành số 0 |
| Create/edit | Course metadata/authoringDraft CAS, mutable Chapter/Lesson; SINGLE_VIDEO editor/upload/resources/sources | Unified functional entry cho bài viết/video/chương; explicit save; aggregate CAS bao phủ tất cả writes |
| Preview | Course detail/curriculum, inline SINGLE_VIDEO preview, playback/media owner policies | Private draft/submission preview thật, learner-facing renderer; preview không enroll/progress/payment |
| Submit/Admin review | Creator tự preflight + publish; Admin course page chỉ archive/moderation; credential review khác content review | Content submission, independent review, request changes/reject, exact snapshot diff, reviewed publish |
| Publish | Immutable CourseVersion children, sole endpoint, fingerprint dedupe; retired learner pins | Thêm review guard, close pre-snapshot/transaction race; preserve published identity và old pins |
| Mapping | KnowledgeResourceMapping CAS/reject/withdraw, target MODULE/UNIT Knowledge Node; Admin manual canonical resources | Cùng mapping mechanism cho canonical Item/outcomes; approval materialize vào canonical draft; independent catalog review/publish |
| Discover | R2 Item core/free/Premium section; Premium link chỉ Course slug | Free Creator cũng có exact selector; source/Creator/price/access/reason và return context |
| Free/Premium | Free enroll và paid order snapshot/outbox/enrollment; owner protected playback/resources | Exact selector resolution/guest free read/current offer checks; duplicate purchase theo Course, không theo Item |
| Learning/My Roadmap | R4 canonical placement đọc `RoadmapItemContent`; private plans CAS/privacy; legacy PersonalPath có Creator refs | Reuse Item renderer; optional saved resource selections trong existing personal document, không đưa legacy Path vào active flow |
| Failure/history | Revocation/sale/serving policies và owner audit; V1/V2 recovery incomplete | Truthful historical unavailable; không recreate version bằng title/seed hoặc repin enrollment |

**Flow đích:** Creator draft → save → private preview/readiness → submit frozen snapshot → Admin độc lập preview/diff → approve → sole Course publish → Creator đề xuất selector/outcomes → Admin approve/materialize draft → reviewer catalog khác editor → catalog publish → Item/My Roadmap discovery → optional preview/free read/free enroll/development purchase → exact pinned delivery → quay đúng Item.

Content publication và canonical placement là **hai quyết định khác nhau**. Course publish không tự có canonical mapping; mapping approve không tự publish catalog hoặc cấp entitlement. Reviewer catalog khác mọi editor của revision. Creator không được sửa canonical body/order/coverage. Premium không vào free coverage denominator và không chặn GET core/progress/notes/My Roadmap.

## 3. Decisions đã chốt và review focus

1. **Reuse Course; không Resource service/catalog thương mại thứ hai.** Course vẫn stable commerce identity; selector SECTION/LESSON/RESOURCE trỏ exact CourseVersion. Whole-course context dùng selector SECTION phù hợp hoặc link Course detail; không thêm COURSE kind vào canonical selector chỉ để khớp legacy Knowledge DTO.
2. **Admin publish sau content review.** Giữ `POST /course/api/courses/:id/publish` làm sole command. New normal flow yêu cầu approved submission; Creator direct publish trả 403/409, không còn success. Đây là thay đổi behavior R5 cần để đáp ứng Master, không policy tùy chọn.
3. **Giữ canonical draft/public JSON dataset.** Mapping rows là proposals/audit; catalog resource và ItemResourceMapping là discovery authority. Không dynamic-union proposal table vào public curriculum.
4. **Mở rộng KnowledgeResourceMapping tại cùng owner.** Target ITEM mới song song về loại target trong cùng mechanism; old MODULE/UNIT rows/contracts vẫn resolve historical callers, không migrate theo title.
5. **Creator origin độc lập access.** Free Creator vẫn dùng owner selector; price/availability là current owner projection, không giá nhập tay trong canonical dataset.
6. **Giữ purchase Course-level.** Nhiều selectors/Items của cùng Course dùng một enrollment/purchase. Không section pricing, subscription, payout automation, commission/ranking mới.
7. **Saved resource là lựa chọn tùy chọn của placement.** Extend R4 document, không resource progress/certificate/mastery mới. Selector pin không pin canonical Item content hoặc tạo Roadmap version.
8. **Content-first reuse có giới hạn.** SINGLE_VIDEO giữ CONTENT_ONLY policy và private upload cho paid. Multi-lesson paid content-first ngoài behavior hiện tại không tự mở; giữ existing assessed policy/validators, không nới grading gate để publish.
9. **Historical recovery chỉ từ dữ liệu thật.** R5 new-development scenarios được thiết kế nhưng không tái tạo Course V1/V2 và không thay evidence/pins ngoài scope.

Review focus bắt buộc: mutation ngoài metadata không invalidate review; snapshot publish stale dù preflight pass; free Creator private URI lộ qua source; republish cùng Course dẫn learner vào version khác pin; mapping/catalog/private plan concurrent ACK-loss tạo duplicated hoặc orphan refs.

**PO decisions:** không cần policy quyết định mới để mô tả core R5. Chỉ cần PO nếu muốn bỏ gate historical compatibility, mở content-only paid multi-lesson, resource-specific pricing, actual reviewer SLA, public launch hoặc real money. Các việc đó chưa thuộc blueprint; không hỏi người thật để làm technical tests.

## 4. Architecture và data contracts

### 4.1 Owner/request paths

- Creator/Admin Web actions hoặc cookie BFF → **Kong `/course/api/*`** → Course guards/workflow/mapping/Prisma local.
- Public Item/resource metadata → Kong Course public allowlist; chỉ projection reviewed/published; không authoringDraft/storageKey/private URI.
- Authenticated access/selection → Web BFF → **Kong `/learning/api/*`** → Learning; Learning đọc Course manifests bằng existing internal HTTP client/secret/scopes, không Course DB.
- Purchase → **Kong `/payment/api/orders`** → Payment; webhook → receipt/order events/outbox → Learning consumer → enrollment pin; existing earning/notification consumers.
- Upload/protected bytes → **Kong `/media/*`** → Media → Course reference checks + Learning exact enrollment checks + provider. Web proxy reuse normal authenticated media path.
- Personal reader vẫn Course public Item view plus private Learning access overlay; Course public Redis cache không lưu per-user access.

CRUD/review/mapping trong Course local transaction không cần Kafka. Payment-critical outbox/Kafka/retry/DLQ giữ owner. Không DB cross-read hoặc distributed transaction để “publish toàn platform”.

### 4.2 Proposed schema delta (chưa apply)

| Model | Fields/constraints cụ thể |
|---|---|
| Course hiện hữu | Giữ `draftRevision`, authoringDraft/draftPrice, discovery/sale/serving/moderationVersion. Add `draftEditorIds Json default []` để independent review biết mọi actor authoring; optional metadata overlay trong authoringDraft (§4.5); không thêm PENDING_REVIEW vào CourseStatus |
| **CourseReviewSubmission** mới, workflow metadata | `id UUID PK`, `courseId FK Restrict`, `courseVersionId FK Restrict`, `submittedBy`, `editorIds Json`, `draftRevision Int`, `sourceFingerprint String`, `publishInput Json` đã validate, `revision Int default 1`, `status String` SUBMITTED/CHANGES_REQUESTED/REJECTED/APPROVED/WITHDRAWN/PUBLISHED, `reason Text?`, `reviewedBy?`, `reviewedAt?`, `createdAt`, `updatedAt`; index `(courseId,createdAt DESC)`, `(status,createdAt,id)`; partial unique courseId WHERE status IN (SUBMITTED,APPROVED) |
| Chapter/Lesson hiện hữu | Add `draftRemovedAt DateTime?` default null trên cả hai; draft remove tombstones retained lesson/section thay hard-delete; mọi authoring/snapshot builder query excludes removed rows, snapshot rows/IDs/transcripts giữ (§4.5) |
| CourseVersion/SectionVersion/LessonVersion hiện hữu | Submit tạo hoặc reuse **DRAFT snapshot** bằng cùng snapshot builder/persistence của publish, lấy versionNumber dưới course lock; FK submission bind exact version. Unique `(courseId,sourceFingerprint)` giữ nguyên; unchanged published/retired bị từ chối no-op (§5.1). Nội dung frozen khi đã submit; rejected/withdrawn snapshots giữ DRAFT và không deliver. Published/retired payload không sửa |
| **CreatorWorkflowCommand** mới | Append-only audit + idempotent receipt cùng bảng: `id UUID PK`, `actorId`, `commandId UUID`, `operation String`, `subjectType COURSE/SUBMISSION/MAPPING`, `subjectId String`, `courseId FK Restrict`, `requestHash`, `fromState Json`, `toState Json`, `reason?`, `sourceFingerprint?`, `result Json` compact ACK, `traceId?`, `createdAt`; unique `(actorId,commandId)`, index `(courseId,createdAt,id)` và `(subjectType,subjectId,createdAt,id)`; không ghi secret/content/media URL |
| KnowledgeResourceMapping mở rộng | `targetNodeId`/`targetNode` nullable; add `targetItemId String?`, `outcomeIds Json default []`, `additionalValue Text?`, `rightsBasis Text?`, `editorIds Json default []`; targetKind thêm ITEM; retain sourceKey/context/revision/status/reason/creator/FKs. SQL CHECK: ITEM có Item ID, không node; MODULE/UNIT có node, không Item. Unique `(targetItemId,sourceKey)` cho ITEM; giữ old node/source unique |
| PersonalRoadmap hiện hữu | Optional `document.resourceSelections` trong JSON; không table/order/enrollment mới. Giữ existing document bounds/CAS/receipts; no backfill bắt buộc, absent = [] |

Canonical Item/outcome ở JSON không có relational FK; service validate exact stable IDs với current visible published catalog. `creatorId/courseId` derived từ owned Course, không nhận từ client. SourceKey vẫn hash `[courseVersionId,kind,selector identity]` theo helper hiện tại; không nhân identity theo giá/Item.

ITEM proposal derives required legacy `coverage='CONTEXT'`; không thêm coverage claim/equivalence/credit vào canonical learning. `KnowledgeResourceMappingInput/Dto/Status` MODULE/UNIT giữ contracts hiện hữu; ITEM dùng typed DTO/status riêng trong `creator-resource.ts` nhưng cùng table/service/resolver. Legacy list/detail/review/withdraw/node queries phải filter targetKind MODULE/UNIT trước serialization/permission, không trả ITEM row có targetNodeId null cho legacy caller; ITEM adapter filter targetKind ITEM. additionalValue/rightsBasis là additive ITEM metadata, không enum migration; không globally nới legacy parser để silently nhận CHANGES_REQUESTED/nullable node.

Migration Course là additive, không backfill recovery Course versions hoặc đổi rows cũ; new fields defaults bảo toàn legacy mapping rows. Tên migration dự kiến `services/course-service/prisma/migrations/<authorized_timestamp>_creator_resource_workflow/migration.sql`. Learning chỉ JSON/type validator delta, **không cần migration DB** cho selections. Không thay five owner database targets, ENV hoặc auth enum. Schema comment cũ Neon không là target authority.

### 4.3 Shared types

Trong `packages/types/src/creator-resource.ts` mới, export qua index:

```ts
type CreatorResourceSelector = RoadmapPremiumResourceSelector;
type CreatorSubmissionStatus = 'SUBMITTED' | 'CHANGES_REQUESTED' | 'REJECTED'
  | 'APPROVED' | 'WITHDRAWN' | 'PUBLISHED';
interface CreatorCommand { commandId: string; expectedRevision: number }
interface CreatorCommandAck {
  commandId: string; subjectId: string; revision: number;
  status: string; replayed: boolean; courseVersionId?: string;
  catalogRevision?: number;
}
interface CreatorItemMappingInput {
  source: CreatorResourceSelector; targetItemId: string; outcomeIds: string[];
  context: string; additionalValue: string; rightsBasis: string;
}
type CreatorAccessStatus = 'GUEST' | 'FREE' | 'ACTIVE' | 'NOT_ENROLLED'
  | 'REVOKED' | 'VERSION_MISMATCH' | 'UNVERIFIED';
type CreatorAvailability = 'AVAILABLE' | 'SALE_STOPPED' | 'WITHDRAWN'
  | 'SERVING_UNAVAILABLE' | 'HISTORICAL_UNAVAILABLE' | 'UNVERIFIED';
interface CreatorResourcePublicView {
  resourceId: string; courseId: string; courseSlug: string; creatorId: string;
  creatorName: string; selector: CreatorResourceSelector; title: string;
  language: string; level: string; priceVnd: number;
  accessTier: 'FREE' | 'PREMIUM'; availability: CreatorAvailability;
  previewAvailable: boolean;
  sourceTitle: string; rightsSummary: string;
}
interface CreatorResourceItemContext {
  itemId: string; resourceId: string;
  supports: string; outcomeIds: string[]; additionalValue?: string;
}
interface CreatorResourceAccessView {
  courseId: string; selector: CreatorResourceSelector;
  access: CreatorAccessStatus; availability: CreatorAvailability;
  enrolledVersionId: string | null; reasonCode: string | null;
  action: 'READ_FREE' | 'OPEN' | 'LOGIN' | 'ENROLL_FREE' | 'PURCHASE'
    | 'OPEN_PINNED_VERSION' | 'CONTACT_SUPPORT' | 'RETRY' | 'NONE';
  href: string | null;
}
```

DTOs submission/mapping giữ `revision`, `sourceFingerprint`, `editorIds`, status/reasons/timestamps, version/title/diff metadata; không full draft trong list. Chi tiết preview đọc snapshot có quyền. `code` của ApiResponse **vẫn numeric HTTP code**, typed reason trong `data.reasonCode` hoặc message prefix khi data null; không đổi thành string.

`RoadmapResource` additive FREE branch: cho `origin:'CREATOR'`, `creatorId` và `courseSelector` exact; external/platform FREE không có Course selector. PREMIUM giữ `premiumSelector` contract hiện tại. Không gửi cả hai selectors. Common resolver nhận `courseSelector ?? premiumSelector`; validator reject conflicting fields. Không đổi canonical schema/content version. Published snapshot không lưu giá/entitlement; PublicView là live owner enrichment.

`CreatorResourcePublicView` là resource metadata dùng chung, **không mang supports/outcomeIds theo Item**. `RoadmapItemView.resourceMappings` hiện hữu cung cấp context đúng `itemId/resourceId`; add optional `additionalValue` vào chính mapping type/validator đó. Item renderer join đúng mapping REVIEWED với PublicView theo resourceId. GET resource riêng không đoán một Item đầu tiên; Learning access requests chỉ selector/Course và không nhận supports/outcomes làm entitlement. New selection trong My Roadmap phải xác minh published mapping của placement Item tại Course owner (§7.3).

Resource ID deterministic `creator-resource.<sha256(sourceKey)>`, Source ID `creator-source.<sha256(sourceKey)>`; vẫn trong stable-ID length 120. Same exact resource nhiều Items có một resource/source row và nhiều ItemResourceMapping. Same URL không là dedupe nếu selector/version khác. Source URL là safe Course public detail permalink, **không FILE URI/private media URL**; publisher/rights language là Creator metadata đã review. Materialization derives title/language/level từ exact snapshot, origin CREATOR, access từ snapshot price, reviewStatus REVIEWED; SECTION kind COURSE, LESSON kind ARTICLE/VIDEO theo snapshot, RESOURCE FILE kind DOCUMENTATION, CODE/LINK kind TUTORIAL (UI vẫn ghi FILE/CODE/LINK từ manifest). Không copy supports vào shared resource title/description hoặc nhập giá tay. Creator display name từ existing safe Auth/public Creator projection, không cross-read Auth DB; unavailable hiển thị neutral Creator attribution/retry, không bịa tên.

Để không bịa production domain hoặc phá HTTPS external-source rule trong development: mở rộng `RoadmapSource` additive `courseReference?: {courseId:string;courseVersionId:string;creatorId:string}`. Chỉ source có verified courseReference được dùng `url:'/courses/<encoded-owned-slug>'` cùng version label `CourseVersion <versionNumber>` và `useBasis` reviewed rightsBasis. Validator yêu cầu relative path chính xác, không query/fragment/`//`/arbitrary host, owner xác minh tuple/slug; sources khác vẫn HTTPS như hiện tại. UI dùng Link cho Course source và external anchor cho HTTPS source; không lấy relative Course URL làm HTTP source có quyền fetch/AI retrieval. Không làm nguồn Creator giả là external publisher.

`rightsBasis` là **source-scoped**, dù được giữ trên proposal để review. Dưới Course lock, các ITEM proposals chưa WITHDRAWN cùng sourceKey phải có cùng normalized rightsBasis; source đã materialize/reviewed trong draft/public giữ useBasis bất biến cho selector đó. Khác giá trị trả409 `SOURCE_RIGHTS_MISMATCH`, UI hiển thị basis chung. Trước materialization có thể sửa basis nếu không mâu thuẫn sibling proposals; sau đó quyền thay đổi cần content/source version mới và review, không overwrite rights của shared source. `context`, `additionalValue`, `outcomeIds` vẫn target-scoped; một Item không được sửa quyền nguồn của Item khác.

### 4.4 Validation và bounds

- Unknown fields rejected; UUID IDs Course/version/commands, stable-ID grammar cho Items, nonnegative safe-integer draft/catalog revision (existing initial0), submission/mapping revision ≥1, SHA256 lowercase 64 cho fingerprint.
- Title 3–120, description ≤4,000, context 5–1,000, additionalValue/rightsBasis 5–2,000; rejection/request-change reason 5–2,000, approval note optional ≤2,000. Mapping outcomeIds 1–50 unique/current exact outcome IDs, không cross-Item IDs.
- Course snapshot reuse existing promise/completion/creatorContent rules: SINGLE_VIDEO resources/sources ≤100, tips ≤50; price whole VND integer ≥0 và trong Decimal(10,2) range (≤99,999,999). Không float/NaN/negative/free label từ client.
- Course/Chapter/Lesson/review mutation body ≤512 KiB; ARTICLE giữ existing content limit 5,000 characters, có counter và413 body/400 field errors; không thêm article endpoint riêng. File upload dùng existing Media flow, không Base64 vào draft JSON. Malformed/oversize trước DB writes.
- Safe HTTPS refs trong canonical, không credentials/transient signature/token query; no server fetch arbitrary Creator URL. Render article bằng existing sanitization; plain text review/context, no raw HTML injection.
- SECTION/LESSON phải thuộc exact version và Course; RESOURCE key phải tồn tại trong parsed immutable creatorContent. Draft/private/wrong owner/wrong-version selector không public hoặc purchasable.
- Per-row CAS và command receipts cho all writes; stale 409 giữ intent. Catalog conflicts không overwrite toàn dataset; personal bound 250,000 UTF-8 bytes document/state giữ nguyên.

### 4.5 Draft metadata và supported content formats

**Public isolation:** baseline updateCourse hiện ghi trực tiếp title/description/level/thumbnail/category và đổi slug khi đổi title; chỉ price có draftPrice. R5 giữ slug tạo ban đầu ổn định; không regenerate khi edit title, không backfill/redirect slug cũ. Mọi Course có version `publishedAt != null` giữ public metadata đến sole publish. Pending title/description/thumbnail/level/categoryId vào `authoringDraft.metadata?: {title?,description?,thumbnail?,level?,categoryId?}` strict, dùng bounds §4.4, nullable thumbnail/category explicit clear; price vẫn draftPrice. Never-published Course có thể ghi metadata hiện hữu nhưng cùng lock/CAS. Draft preview và snapshot builder đọc overlay; public list/detail/source chỉ snapshot/public fields. Publish approved snapshot sync public title/description/thumbnail/level/price/totals và categoryId đã review, giữ slug; clear committed overlay/draftPrice, bump draftRevision; không reset editorIds trước khi freeze audit. Submission publishInput lưu validated categoryId vì CourseVersion không có field category; bind categoryId vào review/command hash và fingerprint cho new R5 snapshots, giữ old fingerprints không rewrite. Category bị xóa trước publish trả409, không đoán category khác. AuthoringDraft GET/CAS conflict là private no-store và gồm effective metadata.

Fingerprint compatibility: WP03 giữ baseline fingerprint calculation như legacy candidate; new R5 hash includes reviewed categoryId normalized null. Không tạo version mới chỉ vì thêm category vào hash: trước create, compare exact effective content/captions với currently PUBLISHED legacy snapshot và categoryId với current public Course.categoryId dưới lock; toàn bộ bằng nhau → CONTENT_UNCHANGED. Category-only change thật có thể tạo new reviewed R5 snapshot. Với RETIRED legacy snapshot không có historical category proof, không suy category bằng current Course; nếu content/captions matches legacy candidate thì CONTENT_UNCHANGED, không dùng metadata change để reactivate history. Existing caption-aware equality helper và unique legacy/R5 fingerprint lookup được reuse; no rewrite old hashes, no title-similarity comparison. New DRAFT reuse kiểm tra frozen publishInput category đúng fingerprint; inconsistent historical row503, không mutate để khớp.

**Format contract tối thiểu, không schema manifest song song:**

| Creator content | Authoring/delivery/selector | Scope và policy |
|---|---|---|
| Bài viết | Existing Lesson.content; snapshot ARTICLE; LESSON/SECTION selector | Free CONTENT_ONLY theo validator hiện hữu; paid cần ASSESSED policy hiện hữu, không tự mở paid content-only |
| Một video | Existing schemaVersion1 `CreatorContentSnapshot` tại `product-simplification.ts`, SINGLE_VIDEO/primaryLessonKey/tips/FILE-CODE-LINK/sources | Free/Premium CONTENT_ONLY như baseline; paid private UPLOAD; support NONE; RESOURCE selector chỉ loại này |
| Course nhiều bài | Existing Chapter/Lesson và version sections; SECTION/LESSON selectors | Free content-only hoặc assessed policy hiện hữu; paid assessed; không tạo RESOURCE selector khi manifest absent |

“Tài liệu & nguồn” FILE/CODE/LINK/tips hiện chỉ enabled cho SINGLE_VIDEO; article/multi-lesson UI giải thích phạm vi, dùng provenance/rights trong Item proposal và section/lesson content, không hứa attachment editor chưa có backend. Không mở manifest v2/generic attachments hoặc grading policy trong R5. Đây là bounded reuse capability, không restriction lên historical resources. New single-article creation atomically tạo một Chapter và một Lesson không video; command `lessonType:'ARTICLE'|'VIDEO'` là DTO intent, **không thêm mutable Lesson.type**. ARTICLE intent clears mediaAssetId/videoUrl/duration và không yêu cầu source-video validation; VIDEO intent yêu cầu owned uploaded asset hoặc valid YouTube, no implicit article fallback. Snapshot inference `isVideoLesson` phải cho cùng type với intent; SINGLE_VIDEO không cho đổi primary lesson sang ARTICLE. Switching type cần confirm, detach draft reference giữ published/private assets và version transcripts.

**Draft disposal:** baseline lifecycle hiện là Admin archive/REINSTATE; chưa có Creator draft archive/restore. Bổ sung hai bounded draft commands dùng cùng CourseStatus và CourseModerationAction + workflow receipt. Owned eligible Creator hoặc Admin được archive **chỉ never-published Course** sau withdraw active submission; restore trả DRAFT khi không có publishedAt version; reason 5–1,000, expectedRevision/course lock. Không thêm discard enum/table; không delete asset/version khi archive. New workflow receipts/submissions FK Restrict làm draft có audit không hard-delete được: DELETE hiện hữu kiểm tra thêm receipts/submissions/mapping/moderation/history và trả409 `HISTORY_RETAINED` với archive action, không Prisma500/cascade audit. Published archive/sale/serving/REINSTATE vẫn Admin policy; REINSTATE phải có existing current PUBLISHED version/publishedAt, không publish never-published draft qua moderation. Retired snapshot chỉ retained delivery; normal R5 không thêm rollback/reactivation command.

**Lesson/Chapter removal preservation:** baseline `LessonTranscript.lessonId` FK `onDelete:Cascade` vẫn trỏ mutable Lesson, kể cả copied version captions; hard-delete Lesson/Chapter có thể xóa captions của old pins. R5 draft DELETE tombstones bằng draftRemovedAt (Chapter removal marks Chapter, preserves children); private preview/builder/count/reorder/create parent guard excludes tombstones. Không physical delete mutable children có frozen snapshot/history; không update/delete transcript rows `lessonVersionId != null`. Manual/STT/transcript review writes chỉ unversioned draft transcripts, cùng Course lock/revision; frozen caption rows byte-identical. Published list/curriculum/delivery/totals lấy immutable public snapshot, draft writes không decrement public totalLessons/duration hoặc mutate isPublished để giả public. Legacy stableLessonKey/sectionKey và deep links resolve qua entitled pinned versions kể cả mutable tombstone; draft removed entry trả404/removed notice, không latest fallback. No resurrection API/new history model; undo local trước save giữ normal UX, sau save muốn bài mới tạo ID mới. Test removal whole Chapter và Lesson sau publish vẫn còn pinned content/captions/media refs/hash.

## 5. State transitions, concurrency và idempotency

### 5.1 Course authoring/review/publish

| State/action | Quyền và preconditions | Kết quả |
|---|---|---|
| DRAFT edit/save | Owned eligible Creator hoặc authorized Admin editor; commandId + expected draftRevision | Lock Course; validate; mutate draft only; bump draftRevision/editor IDs; one receipt; active reviewed submission phải withdraw trước edit |
| Private preview/preflight | Owner Creator/Admin, current active actor; expected draftRevision | Read-only, tagged revision/fingerprint; không course publish/enroll/progress |
| Submit | Owned eligible Creator; preflight ready; exact draftRevision/fingerprint; không active submission | Course lock + re-read draft/children; create/reuse eligible DRAFT snapshot và submitted captions theo fingerprint rule dưới đây; submission SUBMITTED, editor IDs frozen; receipt atomic |
| CHANGES_REQUESTED/REJECTED | Active Admin khác submittedBy và mọi editorId; expected submission revision/fingerprint; reason bắt buộc | Audit decision; unlock mutable draft; submitted snapshot giữ; learner published version không đổi |
| Revise/resubmit | Creator sửa draft ở revision mới, run preflight/submit | New submission; reuse same frozen DRAFT identity nếu hash unchanged; prior CHANGES_REQUESTED/REJECTED/WITHDRAWN decisions giữ nguyên. Active submission phải withdraw trước; không tự overwrite terminal review |
| Withdraw | Creator owner/eligible hoặc Admin, SUBMITTED/APPROVED, expected submission revision | WITHDRAWN; unlock draft; no deletion/no access revocation |
| Approve | Independent Admin, SUBMITTED, exact snapshot, Course/media/eligibility ready | APPROVED, bound hash/editor IDs; chưa public |
| Publish | Active Admin; APPROVED submission; expected revisions + fingerprint + commandId | Sole command transitions bound DRAFT→PUBLISHED; previous published→RETIRED; public metadata sync §4.5; submission PUBLISHED; one receipt/cache invalidation |
| Archive/sale stop/serving off | Existing moderation command/policy/reason/CAS, Admin | Giữ versions/pins; use CourseModerationAction, không reuse submission status để revoke delivery |

“Chưa gửi”, “Chờ duyệt”, “Cần sửa”, “Bị từ chối”, “Đã duyệt, chờ xuất bản”, “Đã xuất bản”, “Đã rút” là UI states; public CourseStatus và CourseVersionStatus enum không phình theo workflow.

**Publish race correction:** hiện `preparePublishSnapshot()` đọc trước transaction; lock sau đó không bảo đảm source chưa đổi. R5 tách `buildSnapshot` + `persistDraftSnapshot(tx,...)` + `publishApprovedSnapshot(tx,...)`. Submit/publish lock Course trước re-reading authoritative children/revisions, tất cả metadata/Chapter/Lesson/reorder/attachment/transcript writes dùng cùng course lock/order và bump draftRevision. Publish đọc frozen approved version, không rebuild từ live mutable chapters; rerun external readiness/current eligibility trước transaction, recheck local snapshot/revision under lock. Nếu external manifest changed/timeout hoặc caption/content hash khác, fail 409/503, không publish bản khác review.

Freeze SUBMITTED/APPROVED: authoring endpoints trả 409 `SUBMISSION_LOCKED`; UI “Rút bản gửi để chỉnh sửa”. Admin sửa cũng là editor, không bypass independent review. Creator credential suspend/revoke chặn submit/publish/new mapping; existing purchaser access theo serving/entitlement policy, không tự xóa vì Creator eligibility đổi.

CONTENT_UNCHANGED hiển thị theo state: PUBLISHED “Nội dung trùng phiên bản đang xuất bản”; RETIRED “Nội dung đã từng xuất bản; không thể tái kích hoạt qua gửi duyệt”. Không gọi retired snapshot là current public version; UI giữ draft/local input và link history thích hợp, không tự thay source.

PublishedAt non-null là invariant delivery của PUBLISHED/RETIRED; rejected DRAFT snapshot không được đưa vào media reference/enrollment queries. Version numbers có thể có gaps do submissions, không renumber history. Fingerprint includes full promise/policy/content/price/resources/verbatim captions và reviewed commercial metadata §4.5. **Unchanged-content rule dưới Course lock:** (a) fingerprint chưa có: create frozen DRAFT; (b) có DRAFT chưa từng published, không active submission: reuse snapshot/transcript rows byte-identical, new submission metadata/actor/editor IDs/review, không duplicate children; (c) có PUBLISHED hoặc RETIRED (kể cả existing legacy caption-aware equality fallback): submit trả409 `CONTENT_UNCHANGED` + exact versionId/current publication state, không tạo submission hoặc đổi trạng thái version. Preflight trả typed blocker để UI “Nội dung trùng phiên bản đã xuất bản; không cần gửi lại”. Same command publish replay trả original ACK; new command trên PUBLISHED submission trả409 `ALREADY_PUBLISHED`. Never PUBLISHED/RETIRED→DRAFT; không reactivation RETIRED trong normal R5 submit/publish, không thay content/publishedAt/pins.

### 5.2 Mapping/canonical editorial

PROPOSED → APPROVED hoặc CHANGES_REQUESTED/REJECTED; creator replace từ review terminal trở lại PROPOSED; withdraw → WITHDRAWN. Mapping revision là CAS, không Course version hay canonical identity. Reuse legacy statuses; add CHANGES_REQUESTED trong ITEM flow, không phá MODULE/UNIT parsers.

ITEM lưu `coverage='CONTEXT'` cố định; approval chỉ gắn tài nguyên bổ sung. Existing MODULE/UNIT APIs/DTOs và status enums không đổi, filter legacy targetKind trước read/review/withdraw; ITEM-only metadata/status không serialize qua legacy route (§4.2).

Create/replace proposal derives creatorId và adds actual actor vào editorIds dưới Course lock; editorIds của cùng proposal tích lũy, không client-supplied/reset khi revise. **Mapping review mọi decision yêu cầu active Admin khác creatorId và mọi editorId**, kể cả Admin từng sửa proposal. Self-review403 trước write/receipt. Không suy role Admin đủ independent. Review catalog tiếp theo cũng khác mọi editor của catalog revision.

Approve ITEM command atomically locks mapping và canonical catalog (fixed order Course → mapping → catalog), checks expected mapping/catalog revisions, exact Course published snapshot + target/outcomes và source-scoped rights, records reviewer/audit và materializes **only** resource/source/ItemResourceMapping fields vào draft. `supports=context`, `outcomeIds` và optional `additionalValue` vào exact ItemResourceMapping; `useBasis=rightsBasis` vào shared source. Catalog revision tăng, reviewedHash clear, approving Admin vào editedBy. ACK returns mapping APPROVED + catalogRevision. Catalog review/publish dùng existing independent editor rule; UI APPROVED hiển thị “Đã duyệt, chờ publish catalog” cho đến public exact mapping match. Không đưa supplemental resource/sourceIds vào coreIdeas hoặc automatically cải thiện free coverage; existing platform core/coverage gates phải vẫn PASS.

Mapping revise/withdraw cũng patch exact owned catalog references vào draft dưới catalog CAS, invalidate review; previous public remains cho đến catalog publish. **Immediate public placement suppression** key chính xác `(targetItemId,sourceKey)`, kiểm tra current approval state/serving trong owner projection; withdrawal/revise chặn discovery của placement đó, không ẩn cùng shared resource ở Item khác còn approved/published. Chỉ prune resource/source trong draft nếu không còn ItemResourceMapping/core/provenance reference nào cần nó; không cascade public/history. Public resource metadata/preview không có Item context chỉ available khi còn ít nhất một eligible published placement; free preview bytes dùng cùng predicate, không nhận Item từ caller để cấp quyền. Old purchaser delivery và retained selections theo manifest/entitlement, không theo proposal. Public core không phụ thuộc proposal lookup success; failure shows optional UNVERIFIED fallback, không expose paid body.

Không silent approve nếu Item/outcome/source retired hoặc catalog conflict; 409 compare giữ form. Replacement sang newer CourseVersion cần proposal mới/review lại và exact selector; không title matching. Retained personal selections không rewrite khi mapping đổi. Legacy target node rows không tự sửa thành Items.

ITEM identity `(targetItemId,sourceKey)` immutable sau create: PUT chỉ sửa context/additionalValue/outcomeIds/rightsBasis theo source rule, không retarget selector/Item. Muốn source/version/Item khác tạo proposal mới và withdraw proposal cũ bằng explicit command. PUT/withdraw luôn nhận expectedCatalogRevision cùng mapping revision; lock/compare catalog metadata trước mutation kể cả khi chưa có draft patch, stale409 không partial write. Creator list/read trả current catalogRevision token + scoped proposals, không private canonical draftDataset. Mapping Admin editor cũng server-tracked và không được tự review. Không dùng legacy replaceRow retarget behavior cho ITEM.

### 5.3 Receipts/failure semantics

`CreatorWorkflowCommand` atomically stores request hash/result trong transaction state update. Same actor+commandId+operation+canonical payload replay trả old ACK `replayed:true`; same key different payload/subject/operation 409 `COMMAND_REUSED`. Check current actor authorization trước receipt read, không replay leak cho account khác. Losing concurrent duplicate waits/reloads winning receipt; rollback không leave successful receipt. `P2034/40001` map409; retries dùng exact command, không client auto-generate ID.

Canonical JSON hashing dùng shared stable serializer, excludes traceId/transport timestamp, includes actual fields/expected revisions. Cache invalidation failure sau commit: status command giữ committed receipt; retry đọc result, enqueue/perform exact owner cache invalidation repair, không publish lại. Admin/Creator UI refetch detail; unavailable refresh giữ ACK và nhãn “Đã lưu; chưa tải được trạng thái mới”. Không đổi thành success nếu command chưa được xác nhận.

No TTL/delete receipts/audit trong R5; no event sourcing/CRDT/autosave service. Với Chapter/Lesson/transcript callers cũ, inventory và migrate maintained caller sang `{commandId,expectedRevision}` trong WP02/WP09; missing concurrency fields trả400 sau coordinated integration, không giữ bypass write path. Existing IDs/return envelope/path giữ nguyên; publish caller cũ nhận explicit review-required, không fake backward success.

## 6. API contract blueprint

Paths dưới đây là **Gateway paths**; owner controller bỏ `/course`, `/learning`, `/payment`, `/media` prefix. Existing Web `callApi` server-only giữ JWT cookie; browser không tự đặt trusted identity headers. New BFF mutations same-origin, expected-actor, JSON/body bounds/no-store như R4.

| API | Input/output và quyền |
|---|---|
| Existing `PUT /course/api/courses/:id`, Chapter/Lesson/reorder/transcript writes | Extend commandId/expectedRevision; output course draftRevision hoặc compact ACK; draft lock/ownership; public snapshot không đổi |
| Existing `POST /course/api/courses`; new `POST /course/api/instructor/courses/:id/draft-save` | Create thêm commandId/explicit format intent, atomically ARTICLE skeleton hoặc existing SINGLE_VIDEO skeleton; UUID receipt binds created Course. draft-save `{commandId,expectedRevision,metadata,authoringDraft?,primaryLessonPatch?}` cho atomic SINGLE_VIDEO save; same owner fields/schema, không viết aggregate engine thứ hai |
| `POST /course/api/instructor/courses/:id/draft-archive`, `.../draft-restore` **new** | `{commandId,expectedRevision,reason}` → ACK; only never-published draft/archived-draft, owner/eligible Creator hoặc Admin; existing moderation audit model, không ảnh hưởng published Course |
| Existing `PATCH /course/api/admin/courses/:id/status`, `DELETE /course/api/courses/:id` | Admin reasoned archive/REINSTATE, guard existing publishedAt version; extend expectedModerationVersion/strict command fields; retained workflow/history DELETE409 HISTORY_RETAINED (§4.5), no audit cascade/status bypass via generic PUT |
| `GET /course/api/instructor/courses/:id/workflow` **new** | Owner/Admin; active submission/history/readiness/published version metadata; list history paginated 20/max50 |
| `GET /course/api/instructor/courses/:id/preview?draftRevision=N` **new** | Owner/Admin private preview; 409 if changed; render descriptor + protected asset handles, never public media URL |
| Existing `POST /course/api/instructor/courses/:id/publish-preflight` | Keep read-only; add draftRevision/fingerprint returned; typed blockers; preflight không là approval |
| `POST /course/api/instructor/courses/:id/submissions` **new** | `{commandId,expectedRevision,expectedSourceFingerprint,publishInput}` → CreatorCommandAck; ready frozen snapshot |
| `POST /course/api/instructor/submissions/:id/withdraw` **new** | `{commandId,expectedRevision,reason?}` → ACK; optional reason≤2,000 audited, owner/Admin; current active submission |
| `GET /course/api/admin/course-submissions` **new** | Filters status/course/creator; page/pageSize max50; no full body |
| `GET /course/api/admin/course-submissions/:id` **new** | Admin exact snapshot/previous public diff/history; private no-store |
| `POST /course/api/admin/course-submissions/:id/review` **new** | `{commandId,expectedRevision,sourceFingerprint,decision:APPROVE\|REQUEST_CHANGES\|REJECT,reason?}` → ACK |
| Existing `POST /course/api/courses/:id/publish` | `{commandId,submissionId,expectedRevision,expectedDraftRevision,expectedSourceFingerprint}` → existing published Course fields + ACK. Old promise fields must match approved input or reject; no arbitrary publishInput override |
| `GET /course/api/creator/roadmap/resources?courseId=&courseVersionId=` **new** | Creator owns Course; exact current published selector options, no legacy Knowledge tree dependency |
| `GET/POST /course/api/creator/roadmap/mappings`; `PUT .../:id`; `POST .../:id/withdraw` **new** | Reuse mapping service/table, ITEM contract. POST CreatorItemMappingInput+commandId; PUT `{commandId,expectedRevision,expectedCatalogRevision,context,additionalValue,outcomeIds,rightsBasis}`; withdraw `{commandId,expectedRevision,expectedCatalogRevision,reason?}`. Immutable target/source; GET scoped list/current catalogRevision token, no private draft body |
| Existing Creator/Admin Knowledge mapping endpoints | MODULE/UNIT filter mandatory, existing DTO/status/coverage values unchanged; ITEM requests qua separate routes trên, foreign targetKind404 trước mutation |
| `GET /course/api/admin/roadmap-mappings`; `POST .../:id/review` **new** | Review body adds expectedCatalogRevision, mapping revision/commandId/decision/reason. Returns ACK/catalogRevision; independent reviewer |
| Existing `/course/api/admin/roadmaps/{state,draft,review,publish}` | Remain canonical commands; preview/diff includes provenance of materialized mapping; no raw proposal shortcut |
| `GET /course/api/public/creator-resources/:resourceId` **new** | Guest shared PublicView, requires at least one eligible current published placement; no Item-specific supports/outcomes, entitlement/body/private URLs. Missing404, dependency503; Item view supplies exact mapping context |
| `GET /course/api/public/creator-resources/:resourceId/preview` **new** | Guest exact published preview descriptor; ARTICLE free preview content sanitized; mixed SECTION only explicit isFree lessons; no private paid body |
| `GET /course/internal/course-versions/:id/resource-manifest` **new internal** | Scoped internal secret; generic SECTION/LESSON/RESOURCE membership/lifecycle/price/preview metadata for Learning. Extend manifest resolver, retain existing SINGLE_VIDEO creator-resources endpoint |
| `POST /learning/api/resource-access/resolve` **new** | Active actor; `{requests:[{courseId,selector}]}` 1–50 deduped; owner-derived access views, no writes; bounded distinct-course enrollment query then Course manifests |
| Existing `POST /learning/api/courses/:courseId/enroll` | Add optional expectedCourseVersionId; new R5 callers require it; enforce free/current sale+serving, expected mismatch409; exact existing enrollment never re-pin |
| Existing `PUT /learning/api/my-roadmaps/:id` | Extend document.resourceSelections; same command/CAS/ownership; Course public Item view confirms exact published itemId/resourceId mapping for new selections, no request-provided context; preserve retained tombstones |
| Existing `POST /payment/api/orders`, `.../:id/continue` | Add optional expectedCourseVersionId/expectedPriceVnd; R5 callers send both; mismatch409 before order; price derived owner. Existing dedupe/outbox/redirect rules giữ nguyên |
| Existing media upload/confirm/delivery/content | Extend internal/public-preview context validation in WP08; retain existing deliveryPolicy DTO; no permanent signed URLs in Course/plan |

Common responses: 400 invalid/unknown/body, 401 guest protected, 403 role/self-review, 404 foreign/missing private subject, 409 stale/key-reuse/state/version mismatch, 413 bounds, 422 content readiness, 503 owner unverified. No 200 empty list để che dependency outage. GET list/read NO write/upsert default workflow; không “audit” bằng publish/preflight mutation.

Generic `resource-manifest` trả `{courseId,courseVersionId,versionNumber,publicationStatus,publishedAt,slug,priceVnd,saleStatus,servingStatus,discoveryStatus,newSelectable,retainedDeliverable,selectionReason,sections:[{sectionVersionId,lessonVersionIds}],lessons:[{lessonVersionId,sectionVersionId,type,isFree}],resources:[{resourceKey,kind,title}]}`; no body/URI/storageKey/private actor notes. `publishedAt` bắt buộc cho PUBLISHED/RETIRED, DRAFT404. Existing internal full version route giữ protected owner contract cho learning; public preview uses a separate sanitized descriptor `{selector,available,lessons:[{lessonVersionId,type,title,articleContent?,mediaDeliveryPath?,captions?}],resources:[{resourceKey,title,kind,deliveryPath?}]}`. Descriptor chỉ includes selected Free content hoặc explicit `isFree` preview, bounded content existing limits; paid SINGLE_VIDEO không explicit free primary lesson thì previewAvailable false, không tự dựng teaser/caption miễn phí. Private draft/submission descriptor tagged `previewMode`, actor-authorized và no-store; không dùng generic public DTO để expose approved DRAFT.

## 7. Access, commerce, media và historical compatibility

### 7.1 Access policy matrix

| Scenario | Discovery/action | Delivery/learning |
|---|---|---|
| Guest + published Free Creator | READ_FREE; Creator/source/outcome labels; login chỉ save/progress | Public approved free content đọc được; free enrollment cần login để Course progress |
| Guest + Premium | Public description/price/explicit preview; LOGIN then PURCHASE only when offer verified | Paid body/private media denied; core Item vẫn đọc |
| Logged-in no enrollment | Free read/enroll hoặc Purchase current exact offer | CourseVersion pin only from owner operation, not mapping |
| Exact active enrollment | OPEN selector; one enrollment cho nhiều Items/selectors | PUBLISHED hoặc previously published RETIRED pinned snapshot nếu serving available |
| Existing old-version purchaser gặp new mapping | VERSION_MISMATCH, OPEN_PINNED_VERSION nếu old manifest còn thật | Không buy lại/upgrade silently; exact source khác pin denied, không content fallback sang latest |
| Revoked enrollment | CONTACT_SUPPORT; giữ order/history | No private bytes; không free enroll/repurchase để bypass revoke; public approved free core/resources vẫn là public |
| Sale STOPPED/discovery REMOVED | Không new purchase/selection; current listing truthful | Retained purchaser delivery nếu serving AVAILABLE; credential loss không tự revoke purchased pin |
| Serving UNAVAILABLE | Không purchase/playback; unavailable/retry/support reason | Fail closed private bytes, history/pins giữ |
| Mapping withdrawn | Stop new discovery/selection ở exact Item; approved placements khác vẫn hiện | Saved selection/history vẫn reference; delivery theo Course/entitlement, không mapping quyền |
| Course/source historical missing | HISTORICAL_UNAVAILABLE, không fabricate preview/latest | Pin/history giữ; no deliver/no auto re-pin; free core/plan functionality vẫn hoạt động |
| Learning/Payment/Media dependency timeout | UNVERIFIED + RETRY, không LOCKED/empty/0 giả | No unlock/purchase khi trust chưa đủ; giữ content/progress UI khác hoạt động |

Learning resolve access không trả PURCHASE cho active old pin hoặc revoked; order endpoint rechecks atomically. Sale pause racing order: pending order tạo trước pause được xử lý theo existing payment lifecycle; continue rechecks current offer. Webhook valid cho order đã mở không bị từ chối chỉ vì catalog đổi; giữ locked order snapshot, timeout/late receipt vào existing reconciliation, không mint pin latest.

Access resolver precedence: validate exact membership trước; owner không xác minh được → UNVERIFIED/RETRY; serving/missing historical → availability unavailable/NONE hoặc SUPPORT; public FREE trả READ_FREE không cần enrollment; paid REVOKED → CONTACT_SUPPORT; paid active exact pin → OPEN (retainedDeliverable true, kể cả sale stopped); paid active khác pin → OPEN_PINNED_VERSION chỉ khi old manifest thật; paid không enrollment → PURCHASE/LOGIN chỉ khi newSelectable true/current exact offer. Guest access không đồng nghĩa khóa free. Requests structural invalid fail400 cả batch; valid unavailable selectors trả per-entry reason/UNVERIFIED để các entries đã verified còn dùng được, không biến owner timeout thành NOT_ENROLLED. No-store actor overlay; HTTPS/internal return href validate same-origin allowlist, không caller-supplied external redirect.

Development purchase acceptance phải ghi đúng phạm vi: safe-off denial real API; positive owner transaction/outbox/consumer integration chạy với development scenario có config/process scope được authorize, stable dev accounts/task-specific course/order IDs, không provider money. Không bật `PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED`, refund confirmation hay payout flags toàn runtime để làm test. Unit/integration handler injected development config có thể chứng minh transaction nhưng phải ghi **DEVELOPMENT/SYNTHETIC**, không provider-webhook delivery/settlement. Nếu cần normal-runtime positive checkout flag, phải nằm trong authorization execution rõ và restore afterward; current planning không đổi gì.

Safe-off hiện source: checkout/refund-confirm chỉ bật explicit development flags; payout creation/settlement/sandbox-approved riêng. ENV có SePay config và Cloudinary URL nhưng chưa verify provider operation. Không hỏi credentials trước khi inspect; không đưa secret vào document. Không real refund/payout/bank operation.

### 7.2 Protected delivery và preview

Reuse `MediaAsset.storageKey`, COURSE_CONTENT/PRIVATE_DRAFT/PUBLIC_CATALOG, `privateDeliveryProvenance`, `/api/media/:id/delivery` + `/content`, streaming Range/HEAD path và Web authenticated proxy. Runtime DTO hiện có private `deliveryPolicy:'AUTHENTICATED_REQUEST'`, expiresAt null; **không buộc đổi thành signed URL** chỉ vì ADR-009 nói dynamic delivery. Authenticated per-request gate bảo vệ revocation; provider capability không expose browser. Public Course detail hiện có FREE creatorContent branch trả resource URI: WP05 phải sanitize branch này cả Free private assets, URI chỉ safe public external LINK/CODE, FILE có mediaAssetId chỉ expose descriptor/authorized delivery route, không raw provider/storage URI.

Draft preview: Creator owner eligible hoặc independent Admin được đọc private snapshot/asset theo owner checks; no learner progress/entitlement. New free public delivery route dự kiến `/media/public/media/creator-resources/:resourceId/:assetId` (GET/HEAD only): Media xác minh public catalog mapping, exact CourseVersion/selector membership, Free hoặc explicit preview lesson, serving state và media provenance bằng Course internal projection. Không change asset ACL COURSE_CONTENT thành PUBLIC_CATALOG. Narrow Kong no-auth whitelist và no-store dynamic bytes; withdrawn/draft/paid non-preview/wrong asset denied. Guest-read URI không là durable secret token.

Media upload/confirm success rồi attachment fail: giữ assetId pending attachment, retry exact attachment command; không re-upload tự động. Không hard-delete orphan provider asset trong R5 planning; execution cleanup only task assets verified unreferenced, không shared/historical assets. FILE/CODE private URI không vào public descriptor; download qua canonical media ID hoặc entitled link resolver.

Published public YouTube là external public reference, không private Premium content. Paid SINGLE_VIDEO phải uploaded private asset theo existing validator; no fake protection bằng hidden URL. Captions chỉ VERBATIM_TRANSCRIPT/READY/APPROVED exact published version, AUTO_CONTEXT không deliver; provider ASR vẫn safe-off. Media states UPLOADED/PROCESSED publish readiness hiện rộng hơn delivery getter chỉ UPLOADED: WP08 reconcile supported state policy bằng owner test, không UI giả ready.

### 7.3 My Roadmap resource selections

Extend `PersonalRoadmapDocument` với optional:

```ts
interface PersonalCreatorResourceSelection {
  id: string; // deterministic placement + sourceKey hash, plan-local
  placementId: string;
  resourceId: string; // canonical discovery identity at selection time
  courseId: string;
  selector: CreatorResourceSelector; // exact immutable CourseVersion reference
}
// resourceSelections?: PersonalCreatorResourceSelection[]
```

Server derive/verify Course identity + selector từ public resourceId khi **new select**, target mapping phải đúng canonical placement.ref.itemId; private Item không được forge public mapping. New select có thể locked resource (planning choice), UI báo chưa có quyền; select không mua/enroll. Existing identical selection giữ ngay cả catalog resource removed/retired; resolve via Course version manifest, no Roadmap historical registry. Forged selector/resource/course mismatch400/404; same id retarget409. Max 200 selections/document 250 KB, ≤20/placement; no duplicate placement/sourceKey. Remove/re-add placement giữ selections như retained private context, remove selection explicit; saved selector immutable, replacement explicit remove+new.

Archived plans read selections/history, không mutate. Foreign/missing plan cùng404 kể cả Admin; batch access không đọc plan notes. No payments/resource rows copied into Learning document; no new resource status completion. Canonical status/shared progress và local skip/choices giữ nguyên. Entry/return uses `/my-roadmaps/:id/items/:placementId`, source template uses `/roadmaps/:slug/items/:itemId`; normalizeReturnIntent/expected actor giữ privacy và account swaps.

### 7.4 Historical recovery gate

R4 không khôi phục normalized historical Course tables; fresh Learning/Payment/Media aggregates còn exact references. Không thể claim R5 full old-purchaser delivery bằng new development Course fixtures. Local canonical dump R4 chỉ schema/catalog, không thay historical Course backup.

Before full compatibility acceptance: obtain readable V1/V2 export hoặc valid historical backup, provenance/hash/schema/migration ledger; verify exact Course/CourseVersion/section/lesson/media/transcript IDs và sourceFingerprint/completionPolicy; cross-owner inventory bằng owner API/read-only exports. Restore chỉ bằng **separately authorized recovery** trên active Course local, không sửa five owner pins, không title-generated placeholders. Preserve status/price/order snapshots; distinguish old unpinned Payment orders, không invent version ID.

Không gọi V1/V2 recovery writes/reset/project-delete trong R5. Nếu nguồn vẫn `53000`/missing, record **HISTORICAL COMPATIBILITY UNVERIFIED/BLOCKED**, continue authorized isolated new-development technical scope nếu PO cho phép, nhưng **không full R5 closure**. User cần recovery source/access hoặc explicit product-scope amendment để bỏ gate; không cần human participant. Source-backed tombstone UX có thể implementation/test mà không fabricate history.

## 8. Creator/Admin/Learner functional UX

### 8.1 Design direction và gaps evidence

Đây là workspace tác nghiệp cho Creator/Reviewer, dùng light blue-glass NexEdu hiện tại; phân cấp rõ theo task, chuyển động ít, density vừa phải. `design-taste-frontend` chỉ áp dụng consistency/action hierarchy/spacing; không marketing hero/AIDA/bento hoặc font/theme replacement. Segoe UI/Noto Sans, semantic blue221/83/53 tokens, AppShell/PageHeader, Lucide/current controls giữ nguyên. Light-only theo globals.css; không thêm dark theme.

| Source UX finding | Tác động | Đích R5 |
|---|---|---|
| Studio nav “Khóa học”, “Liên kết tri thức” MODULE/UNIT, “Chia sẻ kiến thức” Pack | Creator không biết resource thuộc Item hay catalog cũ | “Tài nguyên của tôi”, “Liên kết Roadmap”; old deep links giữ history, broad retirement dành R6 |
| Dashboard review/Q&A failure catches đặt count0 | Outage trông như không có công việc | Unverified count “Chưa tải được” + retry, preserve last verified count |
| Course status chỉ DRAFT/PUBLISHED/ARCHIVED | Không thể thấy waiting/rejected/approved/current-public-with-new-draft | Publication status và draft review status hai dòng riêng |
| Course wizard localStorage `course-wizard-draft-${courseId}` | Không actor scoped; account swap/recovery risk | Server draft + actor/course scoped in-memory recovery, stale revision compare; no shared private localStorage |
| SINGLE_VIDEO save metadata rồi updateLesson riêng | Partial save có thể title/video mismatch | WP02 coordinated atomic command; uploaded asset pending attachment visible |
| Editor action preflightAndPublish và UI “Xuất bản” | Bỏ qua Admin content review | Primary “Gửi duyệt”; preview/preflight riêng; feedback links đúng section |
| Admin course page says only archive existing Creator-published content | Không submission queue/preview/diff | Content review tab + explicit published moderation tab |
| R2 Premium card chỉ courseSlug link | Mất exact selector/price/access/return context | Owner-enriched resource list + typed CTA; free Creator cùng source metadata |
| Media getter/readiness state khác nhau; custom Dialog | Ready label/focus assumptions dễ sai | Owner state tests + browser naming/focus/restore/busy checks |

Các finding trên là **SOURCE REVIEW**, không kết luận quan sát Creator thao tác thật. Browser walkthrough bắt buộc tại gate B2/WP09 trước chốt implementation UI; runtime hiện off không được tự restart trong task này.

### 8.2 Creator information architecture/spec

| Surface | Layout/navigation/content/actions |
|---|---|
| `/instructor` | PageHeader “Creator Studio”; primary “Tạo tài nguyên”; compact counts verified; work list: drafts cần hoàn thiện, cần sửa kèm lý do, submitted/approved chờ Admin; link quay learning/dashboard. Không fake revenue/reviewer SLA |
| `/instructor/courses` | Label “Tài nguyên của tôi”, giữ route/IDs. Search title; filters review/publication/access riêng; mỗi row title/type/current version/draft state/last saved/price; Resume/Edit/Preview/Feedback/Mapping theo state; empty Create, error Retry, no empty-after-failure |
| `/instructor/courses/create` | Chọn Bài viết/Video hoặc nội dung nhiều bài dùng Course curriculum; 3–120 title, summary, category optional; stable create commandId; duplicate click/ACK-loss mở cùng Course. Existing `/new` entry dẫn cùng flow, không tạo wizard thứ hai |
| `/instructor/courses/:id` | Breadcrumb Studio→Tài nguyên→title; tabs “Thông tin”, “Nội dung”, “Tài liệu & nguồn”, “Xem trước”, “Kiểm duyệt”, “Liên kết Roadmap”; existing detail/curriculum/single-video routes reuse renderer/domain và preserve historical links |
| Metadata form | Title/summary/audience/prerequisites/language/workload/outcomes/access price/cover; free default; effective draft overlay và stable slug §4.5. Paid ARTICLE/multi-lesson shows assessed-policy requirement; no silent CONTENT_ONLY promotion. Source/rights trong supported manifest/proposal, support existing policy truthful, new SINGLE_VIDEO NONE; no assumed certificate/job-ready |
| Curriculum editor | Sections/list order; add article/video; explicit lesson type intent và inference §4.5, source mode; ARTICLE counter5,000; keyboard Move up/down và mobile actions cùng invariant drag optional. Required/completion fields theo existing policy, không đòi assessment cho canonical free learning |
| Media/resources | Upload state preparing/uploading/uploaded/attach pending/ready/failed; filename/type/size; retry exact stage, remove only draft reference; SOURCES vs FILE/CODE/LINK distinct. SINGLE_VIDEO attachment editor enabled; other formats show explanation/link content/proposal provenance, không dead form. Transcript readiness không called AI context |
| Preview | Private “Bản nháp, chưa công khai” banner + saved revision; same learner article/player/resource renderer in preview mode; no progress/Q&A purchase submission; switch desktop/mobile viewport preview optional, real mobile acceptance vẫn browser |
| Review tab | Readiness checklist links target fields; submit freezes saved revision, show pending/date; feedback grouped by lesson/resource + reason; withdraw confirm reason; revise clears approval visibly; publication version remains accessible separately |
| Mapping tab | After Course publish; picker searchable **visible canonical Items** title/scope/outcomes; select exact section/lesson/resource, supporting outcomes and added value/rights; preview Item placement; rejected/request-change reason/edit/resubmit/withdraw; multiple targets reuse same source |

Save bar shows dirty/saving/saved/revision/error. No silent autosave claims. Switching route with dirty edit uses existing confirm dialog; 409 compare server vs local by stable IDs, keep local draft, explicit reapply valid fields; deleted lesson/item/outcome cannot auto reattach. Session expiry sends normalized login return; account swap destroys previous actor memory/render responses. Whole reload recovery limited to server saved draft; explain unsaved recovery boundary, no false offline promise.

Resource management: draft archive/restore có reason/confirmation và archived filter; active submission hướng dẫn withdraw trước. DELETE409 history retained đưa action archive, không gọi lại delete liên tục. Published Course moderation request dùng existing Admin policy, không cho Creator dùng draft archive để ẩn nội dung đã mua. Mapping withdrawal giải thích chỉ gỡ khỏi Item đang chọn; các placement khác và purchased history vẫn giữ.

At390px tabs horizontally scroll with focus visibility or select nav; sidebar drawer no duplicate shell; editor one-column, save actions wrap within screen and don't cover focused controls. Long Vietnamese title/URL wraps, upload/status announcements role=status/aria-live polite. Field labels/descriptions/errors associated; no disabled-only explanation. ConfirmDialog onConfirm failure returns false/throws supported path, keeps reason/input open.

### 8.3 Admin UX/spec

- `/admin/courses` tabs “Chờ kiểm duyệt” và “Nội dung đã xuất bản”; reuse table/filter/pagination. Review queue shows Creator, exact submission/version/revision, Free/Premium, submittedAt, blockers/decision; no full body per row/no bulk approve.
- New `/admin/courses/submissions/:id`: header exact draft version and current public version; tabs preview/diff/validation/audit. Diff title/promise/price/section/lesson content/order/media/captions/resource/rights; price/media/removal visually highlighted, plain text/semantic additions/deletions, no guessed similarity merge.
- Actions: “Yêu cầu chỉnh sửa”/“Từ chối” require reason, “Duyệt bản gửi” validates independent actor; after approved “Xuất bản bản đã duyệt” explicit single command. Changing snapshot invalidates review; current public stays until successful publish. Busy protection/focus, 409 compare/refetch retains reason; 503 doesn't show empty preview or mark approve.
- Admin cannot edit submitted snapshot inline then approve same revision. If edit needed, withdraw/reopen authoring as tracked editor, independent Admin re-review. Audit shows actor/action/revision/hash/reason/time/result, trace only diagnostics; credential audit separated from content and moderation.
- `/admin/roadmaps` add mapping queue panel/tab, exact Item/outcome/selector/value/rights/context preview. Approve materializes draft; show separate catalog stage and link draft diff. Admin A materializes; Admin B reviews unchanged hash; existing publish. Creator cannot trigger catalog save/publish. Legacy `/admin/knowledge-mappings` historical caller remains; no broad legacy deletion.

### 8.4 Learner UX/spec

`RoadmapItemContent` dùng cùng reusable Creator resource section ở drawer/full page/personal reader: core trước, direct free resources, **Creator bổ sung Free/Premium** có Creator/source/type/language/level/supporting outcome/price/preview/access/availability và action. Origin/access labels tách; no “mở khóa chủ đề” copy hoặc Premium CTA trên core status.

CTA exact: “Đọc miễn phí”, “Xem trước”, “Mở tài nguyên”, “Ghi danh miễn phí để lưu tiến độ”, “Xem giá và mua”, “Mở phiên bản đã sở hữu”, “Quyền đã thu hồi — xem hỗ trợ”, “Tạm ngừng bán”, “Chưa kiểm tra được — thử lại”. Zero price/VND owner formatted, wrong pin không “Đã sở hữu” cho selector mới. One primary CTA/resource; support/status explanation is visible.

Guest Core/Free không chặn login. Authentication chỉ saved selection/progress/purchase; login/course/order/learn back links giữ canonical Item hoặc personal placement origin. SECTION opens section in pinned curriculum/first lesson within section; LESSON exact lesson; RESOURCE exact resourceKey existing creator entry resolver. Missing selector shows error, không fall back first course lesson/latest version. Preview URL never grant entitlement.

My Roadmap canonical placement reader automatically shows current Item resources; “Lưu tài nguyên vào mục này” saves optional exact selection using existing structure save/CAS, not a new main Item/prerequisite. Saved section shows access/tombstone independent core; resource purchase/lesson completion không set canonical COMPLETED. Course lesson progress remains Course evidence, roadmap mark remains self-reported.

WCAG2.2AA changed journeys: real keyboard/dialog/escape/focus restoration/zoom/reflow,44px touch actions where current components support; contrast on glass/error/badges; no color-only status; reduced motion; zero serious/critical Axe plus manual checks. Không suy AA chỉ từ reused Dialog/Button.

## 9. Work packages (12), deliverables và exit gates

**Execution protocol cho mỗi WP sau authorization:** write narrow failing behavior tests (expected failure from missing contract/state), run RED, implement smallest delta, run GREEN/targeted typecheck, independent review against §4–8. Không tests mirror implementation/trivial style. No seed/reset from test bootstrap. Các file mới dưới đây là planned, không tồn tại không được report implemented.

### WP01 — Shared contracts và additive Course workflow schema

**Owner:** Course + shared types. **Depends:** B1/B2 baseline gates; schema design này.

**Files:** new `packages/types/src/creator-resource.ts`, `packages/types/test/creator-resource.test.ts`; modify `packages/types/src/{index,roadmap,personal-roadmap}.ts`, reuse `product-simplification.ts` manifest unchanged, tests corresponding; Course `prisma/schema.prisma` + additive migration.

**Interfaces:** §4 types, `parseCreatorItemMappingInput(unknown)`, `creatorSelectorKey(selector)`, `validatePersonalResourceSelections(document)`; preserve RoadmapPremiumResourceSelector and ApiResponse numeric code.

- [ ] RED tests free Creator selector/extra fields/wrong outcome/price/duplicate selections/retained bounds, verified relative Course source/external HTTPS and Item context joins; legacy external FREE/PREMIUM fixture still passes. Freeze supported format table, overlay schema, fingerprint rule và internal manifest DTO in this WP.
- [ ] Add schema fields/CHECK/indexes/new models §4.2; no data recovery/backfill/destructive ALTER.
- [ ] Verify migration against active development Course only when separately authorize apply, ledger before/after and rollback compatibility; generate client at correct baseline.
- [ ] **Exit:** contracts validator PASS, old fixtures round-trip, schema review no parallel resource/course and no five-owner target change.

### WP02 — Course aggregate draft CAS, receipts và private preview

**Owner:** Course. **Depends:** WP01.

**Files:** new `services/course-service/src/course/course-authoring-command.ts`, `creator-workflow-command.ts`; modify `course.controller.ts`, `course-version.service.ts`, `chapter/chapter.controller.ts`, `lesson/lesson.controller.ts`, `admin/admin.controller.ts` lifecycle guards, transcript writes in `internal/internal.controller.ts`, module registration; tests under `test/course/`, `test/chapter/`, `test/lesson/`, `test/internal/`, existing moderation tests.

**Interfaces:** `runCreatorCommand(actor,commandId,operation,payload,txFn): Promise<CreatorCommandAck>`; `withCourseDraftLock(tx,courseId,expectedRevision,actor)`; `getDraftPreview(actor,courseId,revision)`; atomic SINGLE_VIDEO metadata+lesson save.

- [ ] RED concurrent metadata/lesson/reorder/attachment/transcript vs submission, wrong-parent IDs, exact replay/different-payload, private preview no learning writes; title/category/slug public isolation, ARTICLE type switch/5,000 limit, retained DELETE409/draft archive/restore and Admin REINSTATE cannot publish draft.
- [ ] RED Lesson/Chapter remove after submission/publish retains frozen content/captions; transcript update/review không chạm lessonVersionId rows; public totals unchanged, removed-parent create/reorder denied, old deep links pinned delivery retained.
- [ ] Route all draft mutations through course lock/revision/editor IDs; freeze active submissions; migrate maintained caller contracts inventory; implement overlay/effective draft and atomic create/draft-save/disposal §4.5/6.
- [ ] Implement preview descriptor with protected media handles, no public URL leakage; no writes on GET.
- [ ] **Exit:** real DB aggregate CAS+receipt race PASS, public snapshots unchanged by edits, actor/foreign/busy/session guards verified.

Thứ tự bite-size trong WP02, cùng một owner: 02a receipt/Course lock/metadata/create → 02b Chapter/Lesson writes/type/remove/public totals → 02c unversioned transcript writes và frozen-caption preservation → 02d private preview/lifecycle/disposal/caller migration. Mỗi phần RED/GREEN riêng trước integration, không parallel sửa aggregate controller.

### WP03 — Frozen content submission, independent review và sole publish

**Owner:** Course. **Depends:** WP02. Existing Media owner readiness contract remains; WP08 browser/delivery integration belongs WP12, không prerequisite để WP03 owner contract exit.

**Files:** new `course/creator-review.service.ts`, `course/creator-review.controller.ts`; modify `course-version.service.ts`, `course.controller.ts`, `course.module.ts`, `course-version.validator.ts`; tests `test/course/creator-review.test.ts`, `publishing.database.test.ts`, existing publish/preflight/price tests.

**Interfaces:** `submitCourse(actor,courseId,input)`, `reviewSubmission(actor,id,input)`, `withdrawSubmission(actor,id,input)`, `publishApprovedSubmission(actor,courseId,input)` → ACK; same builder snapshots and published Course DTO.

- [ ] RED self-review/Admin-editor review, stale revision/hash/media/transcript, publish without approval, submitted draft edit, same-fingerprint DRAFT reuse vs published/retired409 no-op, exact replay, republish old-pin invariant.
- [ ] Create/reuse DRAFT review snapshot/immutable captions, decisions/history; publish approved exact snapshot under same course lock/receipt and reviewed metadata/category hash, no live overlay override.
- [ ] Existing direct Creator publish fails truthful; old maintained tests/callers updated only where obsolete product flow, preserve pin/media/completion tests.
- [ ] **Exit:** independent Admin workflow, snapshot diff, race/idempotency and V1(new scenario)→V2 old development purchaser retention PASS; no historical recovery claim.

Thứ tự WP03: 03a shared builder + frozen snapshot/fingerprint reuse → 03b submit/withdraw/review separation → 03c sole approved publish/public metadata sync → 03d concurrency/replay/old-pin integration. Published payload integrity review bắt buộc trước 03c.

### WP04 — Canonical Item proposals và catalog materialization

**Owner:** Course editorial/mapping. **Depends:** WP01, WP03 published snapshot contract.

**Files:** reuse `knowledge/resource-mapping.{service,contract,controller}.ts`; new `roadmap/creator-item-mapping.controller.ts`, `roadmap/creator-item-mapping.service.ts` (thin ITEM adapter/shared command, không duplicate selector resolver); modify `roadmap.service.ts`/module; existing mapping/roadmap tests + new `test/roadmap/creator-item-mapping.test.ts`.

**Interfaces:** `proposeItemMapping(actor,input)`, `reviewItemMapping(actor,id,input)`, `materializeItemMapping(tx,catalog,mapping)` and `withdrawItemMapping`; exact patch fields/IDs per §4.3.

- [ ] RED wrong Item/outcomes/version/owner, duplicate source-target, creator/Admin-editor self-review denied, source rights mismatch, stale mapping/catalog race, resubmit invalidates review; two Items with distinct support context, withdraw one keeps other discoverable/free core survival.
- [ ] Extend existing table/contracts; ITEM derives CONTEXT, legacy DTO/query scope giữ MODULE/UNIT; approved patch into draft atomic receipt, preserve unrelated edits and catalog review rules.
- [ ] **Exit:** exact selector multi-Item reuse, canonical draft/public isolation, independent catalog publish and legacy mapping regression PASS.

### WP05 — Course public resource projection, previews và generic manifests

**Owner:** Course read. **Depends:** WP03/WP04.

**Files:** new `roadmap/creator-resource-resolver.ts`, public/internal controllers; modify `roadmap.service.ts`, `internal/internal.controller.ts`, `knowledge/resource-mapping.service.ts`; tests `premium-resource-resolution.test.ts`, new `creator-resource-resolution.test.ts` and internal manifest tests; narrow `kong.yml` public metadata allowlist.

**Interfaces:** `resolveCreatorResource(selector,{mode:'DISCOVERY'|'RETAINED'|'PREVIEW'})`, PublicView §4.3, generic manifest §6; current vs retired/newSelectable/retainedDeliverable explicit.

- [ ] RED FREE Creator bypass/public FREE raw URI leak, paid FILE URI/media key in public, withdrawn/discovery removed, sale stop, creator eligibility unavailable, version mismatch and draft snapshot not referenced by media. Verify correct Item context/shared resource-only endpoint, source relative Course link and unchanged free coverage.
- [ ] Batch/minimal selects per distinct version; reuse existing Redis target/publication namespace/cache invalidation; no per-user access in public cache.
- [ ] **Exit:** public/core API resilient optional dependencies, no private field leak, current/retained mode semantics and cache regression PASS.

### WP06 — Learning access overlay và My Roadmap selections

**Owner:** Learning. **Depends:** WP01; WP05 manifest signatures frozen.

**Files:** new `services/learning-service/src/roadmap/creator-resource-access.service.ts`/controller/tests; modify `lib/course-client.ts`, `enrollment/enrollment.controller.ts`, `roadmap/personal-roadmap{.service,-structure,-command}.ts`, corresponding tests/integration.

**Interfaces:** `resolveResourceAccess(actor,requests): Promise<CreatorResourceAccessView[]>`, `validateNewSelections(actor,plan,previous,next)`; extend PersonalRoadmapSaveInput document only.

- [ ] RED active/revoked/wrong pin/owner unavailable, concurrent free enroll, free current offer expected mismatch, forged/private-placement selection, retained removed ref, archive/foreign privacy, ACK replay.
- [ ] Owner manifests+batched enrollment joins; free read distinct enroll; add saved selections with R4 CAS/receipts/bounds and shared progress unchanged.
- [ ] **Exit:** exact pinned access/view, no direct foreign DB, real CAS/receipt/membership tests and R3/R4 regression PASS.

### WP07 — Payment exact offer boundary và development purchase verification

**Owner:** Payment. **Depends:** WP05/WP06.

**Files:** `services/payment-service/src/order/order.controller.ts`, `lib/course-client.ts`, `lib/order-aggregate.ts` only if necessary; existing `test/order/order.sepay.contract.test.ts`, `test/sepay/sepay.controller.test.ts`, outbox/refund tests; existing Learning payment consumers/reconciliation tests; maintained integration `tests/integration/creator-resource-runtime.test.ts` planned.

**Interfaces:** expectedCourseVersionId/expectedPriceVnd optional additive fields; owner current snapshot/dedupe remains. No new SKU/entitlement/payout schema.

- [ ] RED stale price/version before create/continue, one Course mapped twice duplicate purchase, revoked old pin, safe-off deny, signed invalid amount/account/replay/expired callback, transaction rollback/outbox delayed delivery.
- [ ] Fix only evidenced boundary gaps; run positive synthetic owner/consumer scenario with no bank/provider calls, audit labeling and cleanup.
- [ ] **Exit:** real safe-off negative path + database transaction/outbox/idempotent consumer positive development evidence, no money/config promotion; missing normal-runtime positive evidence reported explicitly.

### WP08 — Media draft preview, free public delivery và protected access

**Owner:** Media + Course media boundary. **Depends:** WP01; WP02 preview/WP05 manifest contracts.

**Files:** Media `media/{media.controller,course-attachment-authorization.service}.ts`, upload controller if attach retry gap; Course `lesson/lesson.controller.ts`, internal media reference/transcript queries; Web existing media proxy; `kong.yml` GET/HEAD exact free-preview allowlist; existing Media/byte-range/provider/private-delivery/transcript tests.

**Interfaces:** `authorizePublicCreatorResource({resourceId,assetId,preview})`; retain AUTHENTICATED_REQUEST delivery DTO; no storage ACL conversion.

- [ ] RED guest/private/draft/wrong selector/media owner/retired-unpublished, revoked cached URL Range/HEAD, invalid provenance, missing captions, UPLOADED/PROCESSED mismatch, public external vs paid upload.
- [ ] Reuse providers/asset refs, per-request authorization; free preview streams require approved catalog+Course evidence; draft Admin/owner preview contextual only.
- [ ] **Exit:** private asset cannot be bypassed by public/media routes, manual browser playback/download/captions and failure recovery verified, provider evidence scoped truthfully.

### WP09 — Creator Studio functional UX

**Owner:** Web Creator. **Depends:** WP01 interfaces; WP02/WP03/WP04/WP08 before runtime exit.

**Files:** `(instructor)/layout.tsx`, `instructor/page.tsx`, `instructor/courses/{page,create/page,[courseId]/page,[courseId]/single-video/page}.tsx`, `components/instructor/single-video-course-editor.tsx`; new `components/instructor/creator-review-panel.tsx`, `creator-item-mapping-panel.tsx`, `creator-draft-recovery.tsx`; `app/actions/creator-course.ts`, `actions/instructor/{courses,curriculum,media,transcript,types}.ts`.

**Interfaces:** §8.2; expected actor/command/revision adapter, shared renderer previewMode; replace direct publish action with submit normal CTA, retain Admin published moderation paths.

- [ ] Browser preimplementation walkthrough desktop390px via MCP on **correct R4 runtime**; record task friction/read-only interactions, revise source-only assumptions if contradicted.
- [ ] Forms/state machine/dirty compare recovery/navigation per §8.2; no cosmetic redesign or new component library; remove actor-unsafe private localStorage in affected editors.
- [ ] **Exit:** draft/article/video/resource/upload/preview/submit/revise/mapping flows usable by same account; partial-save/network/409/account-swap/mobile/keyboard/Axe gates PASS.

### WP10 — Admin content review và mapping editorial UX

**Owner:** Web Admin. **Depends:** WP01; WP03/WP04/WP05 at runtime.

**Files:** `(admin)/admin/courses/page.tsx`, new `admin/courses/submissions/[id]/page.tsx`; `admin/roadmaps/page.tsx` + existing roadmap editorial components; new `components/admin/creator-submission-review.tsx`, `creator-resource-mapping-review.tsx`; `app/actions/admin/{courses,types}.ts`/new workflow action module.

**Interfaces:** §8.3; diff exact submitted/previous public snapshot, audit/error/expected revisions; existing custom ConfirmDialog contract.

- [ ] Render queue/details/diff/checklist/reason/approve/publish and catalog materialization stages; no bulk approve or direct snapshot editing.
- [ ] Verify independent actors, CAS/save loss/refetch failure retains reason, Admin cannot review authored snapshot, preview never grants learner access.
- [ ] **Exit:** content and mapping review through browser/Kong/owners, two Admin identities development evidence, accessible focus/contrast/reflow and audit assertions PASS.

### WP11 — Learner Item/My Roadmap integration và return continuity

**Owner:** Web Learner. **Depends:** WP05/WP06/WP07/WP08; WP09/WP10 integration flows.

**Files:** `components/roadmap/roadmap-item-content.tsx`, new `creator-resource-list.tsx`/`creator-resource-access.tsx`; `components/roadmap/personal/{personal-roadmap-reader,personal-roadmap-editor,personal-document-edit}.tsx/ts`; existing `app/courses/[slug]/page.tsx`, `enroll-button.tsx`, `app/learn/[courseId]/page.tsx`, lesson page, `lib/creator-course-entry.ts`, return-intent/shared schemas/actions; existing media proxy.

**Interfaces:** §7.3/8.4; exact SECTION/LESSON/RESOURCE links including return context; actor-scoped no-store overlay, public core usable without it.

- [ ] RED component entry resolver SECTION/LESSON mismatch no first-lesson fallback; account stale access result ignored; saved selection and return deep links preserve placement.
- [ ] Resource source/access/price/optional CTA and selector-focused learning; core denominator/progress unaffected; private plan data never public.
- [ ] **Exit:** guest/free/paid/revoked/old-pin/dependency outage and Roadmap/My Roadmap desktop/mobile journeys PASS; no mandatory purchase/core lock.

### WP12 — Integrated QA, preservation, historical disposition và rollback

**Owner:** Integration reviewer + owner maintainers. **Depends:** WP01–WP11; H1 historical gate for full closure.

**Files:** new maintained `tests/e2e/creator-resource-workflow.spec.ts`, `creator-resource-negative.spec.ts`; `tests/integration/creator-resource-runtime.test.ts`; extend selected R1–R4 suites only meaningful regression; checkpoint/Master update **only when implementation/closure separately authorize**.

- [ ] Run matrix §11 with labelled technical fixture actors and exact test IDs, capture failed attempts/exit codes and owner counts/hashes before/after; no broad seed/reset.
- [ ] Restore task-touched canonical draft/public semantic content through owner workflow, preserve non-task changes; clean task scenarios/assets via owners after checking references. Receipts/audit retained where policy requires, identified as development.
- [ ] Verify rollback §10, read behavior with new additive rows/old consumers; old purchased history only from real recovered refs, not generated course scenario.
- [ ] Independent whole-source/contract/UI/evidence review; resolve material findings; full runtime regression.
- [ ] **Exit:** CREATOR RESOURCE WORKFLOW TECHNICAL PASS only all required technical gates including exact historical disposition satisfied. No human/provider-money/production PASS or R6 authorization inference.

## 10. Dependencies, parallelism, integration và rollback

**Hard dependency DAG:** WP01 → WP02 → WP03 → WP04 → WP05; WP05 → WP06 → WP07; WP02 + WP05 → WP08; WP02/03/04/08 → WP09; WP03/04/05 → WP10; WP05/06/07/08 → WP11; WP01–11 → WP12. WP09–11 static composition có thể bắt đầu sau WP01 với typed fixtures, runtime exit theo DAG. WP03 owner exit không phụ thuộc WP08; joint media/publish/user journey verification là WP12, tránh vòng WP03→04→05→08→03. Freeze shared DTOs/schema/selector/access/ACK error semantics ở WP01 trước chia nhánh.

Parallel subagents sau implementation authorization:

| Nhánh | Có thể song song | Shared-file fence/integration |
|---|---|---|
| Course workflow WP02–03 | Draft/review riêng cùng một agent | CourseVersion builder/controller/schema owner độc quyền, không hai agents sửa chung |
| Mapping/read WP04–05 | Sau published snapshot signatures WP03 freeze | `roadmap.service.ts`/resource-mapping.service shared, một integrator giữ; không separate engines |
| Learning WP06, Payment WP07, Media WP08 | Sau manifest contracts freeze; từng owner/test files độc lập | Course internal controller/Kong/API shared do integrator; no ENV/database concurrent mutations |
| Creator WP09, Admin WP10, Learner WP11 | Static composition sau WP01; runtime sau APIs | Shared actions/UI primitives/return-intent owned by integrator; avoid barrel refactor/global CSS |
| Review/QA | Reviewer read-only từng package | Runtime scenarios dùng stable IDs và namespace riêng; sequential canonical catalog changes/payment callback cases |

Do not parallelize migrations, catalog publish, shared seed/environment, same Course authoring race fixture ngoài intentional concurrency test. Review contract trước merge delta; không automatically commit/merge branch. Browser discovery và runtime tests theo serialized integration windows/Kong rate limit hiện hữu, no config change để che429.

Rollback sau authorization: additive schema/receipts/snapshots/selections giữ nguyên, không destructive down migration. Hide new entry/route/CTA by consumer release, stop new submissions/mappings; retained access/history vẫn hoạt động. Nếu published content lỗi: Admin stop new sale/discovery theo existing moderation; sửa bằng new draft→review→publish, **không update enrollment pins/delete version/reactivate retired bằng bypass**. Không claim existing rollback-version API chưa có; retained version vẫn deliver theo owner policy. Catalog rollback through draft→independent review→publish exact resource patch; preserve unrelated Admin edits/current hash. **Không revert security review guard thành unreviewed Creator publish** như rollback tiện lợi. Asset/order/outbox mutations không undo bằng SQL delete; use owner lifecycle/reconciliation và preserve paid records. Restore process/config flags nếu execution temporarily scoped authorized tests; no real-money operations.

## 11. Verification matrix và executable check strategy

Mọi row là **PLANNED/NOT RUN** trong task này; R4 checkpoint PASS là historical và DB aggregates §1 là fresh read-only observations. Test data new R5 Course variants không tên “recovered V1/V2”; use `r5-dev-*` labels, stable normal dev identities, separate scenario actors for independence.

| ID / invariant | Unit/contract | Real integration/negative/recovery | Browser/E2E evidence | Owner/WP |
|---|---|---|---|---|
| Q01 identity/capability | Role aliases, current-active/stale role | Existing userId after approval; suspended/credential revoked denied; history retained | Creator học/Studio/account swap/login-return | Auth reuse,09/11 |
| Q02 draft aggregate | Unknown input/body, CAS lock/editor/receipt/type intent | Two tabs metadata vs lesson/reorder/transcript; public title/category/slug unchanged; ARTICLE5,000/type switch; retained DELETE409/archive/restore; foreign parent/owner; no partial save | Draft compare/reapply/network ACK-loss/reload saved draft; truthful disposal CTA |02/09 |
| Q03 snapshot review | Self-review/editorIds/fingerprint | Creator publish/no approval403/409; Admin edit→self approve denied; REINSTATE cannot publish draft; simultaneous approve/reject one winner | Exact preview/diff/reason retained/withdraw/revise |02/03/10 |
| Q04 publish immutability | Snapshot/price/category/caption hash/tombstone | Concurrent submit/publish/draft/media change; same key one version; same DRAFT reuse, published/retired CONTENT_UNCHANGED409; Lesson/Chapter removal preserves pinned captions/content/totals; retained pin unchanged | Current public vs new draft state/republish banner; unchanged submission recovery |02/03 |
| Q05 mapping | Item/outcome/selectors/source rights bounds | Wrong owner/version/draft/Item; proposer/Admin-editor self-review403; duplicate target/rights conflict409; stale catalogCAS; approve+withdraw race; two-Item withdrawal isolation; independent catalog review | Creator proposal→Admin→right Item-specific supports; other Item retained |04/09/10 |
| Q06 public safety | FREE Creator validation, sanitized body/source permalink | Draft/private media URI/source key not exposed including FREE public detail; shared resource no Item context ambiguity; source-scoped rights; no supplemental auto coverage; optional owner timeout doesn't fail free core | Guest core/free access; Premium optional section, internal vs external source links |05/11 |
| Q07 purchase | Expected offer/version/price | Safe-off denial; duplicate Item same Course one order; sale stop/current mismatch; old pin/revoked no repurchase | Price/source/version/CTA truthful, return-to Item |07/11 |
| Q08 webhook/outbox | HMAC/raw amount/account/timestamp | Invalid/replay/duplicate/expired/late receipt; transaction rollback; delayed Kafka/retry/DLQ one enrollment | Payment pending/retry/expired/reopen; no return-URL success grant |07 |
| Q09 entitlement | ACTIVE/REVOKED/MISMATCH/UNVERIFIED | Exact enrolled version, wrong course/selector, retired published delivery; owner outage503 | Open owned version vs new resource; support/retry states |06/11 |
| Q10 media | Membership/provenance/state/range | Private delivery auth each GET/HEAD/Range; guessed ID/public route bypass, expired upload, revoked cached handle | Upload/confirm/attach failure; player/download/captions/preview |08/09/11 |
| Q11 captions/content | Verbatim readyapproved selection, sanitize XSS | AUTO_CONTEXT/draft/wrong version denied; malformed article/content boundary | Keyboard captions/alternative media fallback, no false captions |08 |
| Q12 My Roadmap | Selections bounds/duplicate/stable ref | Wrong placement/private/foreign plan404; save/archive/race/receipt; withdrawn selection tombstone; remove/re-add retained | Save optional selector→learn→return; notes/skip/branch/shared status unchanged |06/11 |
| Q13 historical preservation | Never fallback latest; null pin classify | Real recovered IDs/hash/price/completion/media vs cross-owner refs; no fake rows; before/after fingerprints | Exact old order/course/enrollment URLs truthful; actual old purchaser delivery if recovered |12/H1 |
| Q14 failures/recovery | Reason mapping/no empty-on-error | Course/Auth/Media/Payment/Learning503, cache invalidation failure, ACK-loss exact replay; no owner restart abuse | Local input retained/refetch unavailable/stale result ignored/partial page usable |all |
| Q15 R1–R4 regressions | Canonical validators/progress summaries/private CAS | Catalog visibility/cache target, core read/progress/choices/privacy/legacy readonly | Existing16 R1–R3 and11 R4 cases with actual exit codes; no false full-run claim |12 |
| Q16 mobile/accessibility | No test for styling mirror | axe existing tool + manual keyboard semantics |390×844/1440/200% zoom/long VN text; dialogs/focus/44px/contrast/reduced-motion/zero overflow |09–12 |
| Q17 performance/traffic | Batched selector/actor cache isolation | Bounded queries distinct versions/courses; no full catalog per resource, no private response cache | No N+1 price/access requests per card; stale navigation responses don't overwrite |05/06/11 |

Commands **dự kiến chạy từ R4-complete workspace**, không checkout `binhdevk4` hiện tại. Dùng Windows `pnpm.cmd` khi execution policy cần; no command ở đây đã PASS trong task này:

```powershell
# Shared contracts (planned new test plus existing)
pnpm.cmd exec vitest run packages/types/test/creator-resource.test.ts packages/types/test/roadmap.test.ts packages/types/test/personal-roadmap.test.ts
# Course cwd services/course-service
pnpm.cmd exec vitest run test/course test/knowledge/resource-mapping.service.test.ts test/roadmap test/internal/creator-resource-membership.test.ts
# Learning cwd services/learning-service
pnpm.cmd exec vitest run test/roadmap test/enrollment
# Payment cwd services/payment-service
pnpm.cmd exec vitest run test/order/order.sepay.contract.test.ts test/sepay/sepay.controller.test.ts test/lib/outbox.test.ts
# Media cwd services/media-service
pnpm.cmd exec vitest run test/media test/storage test/upload
# Each changed owner and Web at own cwd
pnpm.cmd exec tsc --noEmit
# Root: planned opt-in R5 suite, real normal runtime, no bootstrap writes
$env:R5_RUNTIME_TEST='true'
pnpm.cmd exec vitest run tests/integration/creator-resource-runtime.test.ts
# Existing runtime regression flags according to current suites
$env:R4_RUNTIME_TEST='true'
pnpm.cmd exec vitest run tests/integration/personal-roadmap-runtime.test.ts
# Maintained browser suites, after verified development data/runtime and authorization
$env:E2E_SKIP_SEED='true'
pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts creator-resource-workflow.spec.ts creator-resource-negative.spec.ts --retries=0
pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts roadmap-learner.spec.ts roadmap-experience.spec.ts roadmap-centric.spec.ts --grep-invert 'Admin form retains' --retries=0
pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts personal-roadmap.spec.ts personal-roadmap-composer.spec.ts personal-roadmap-legacy.spec.ts --retries=0
```

New suite filename/flag definitions are WP12 deliverables, not instructions to run absent files. Owner test selection verify baseline paths first; no whole `pnpm test`/seed/reset cascade. Restore task-scoped process env after commands. Focused ESLint on changed Web files, production Web build after component integration; no full build claimed before run. Playwright MCP real Creator/Admin/Learner exploratory + keyboard/mobile tests supplement maintained E2E; no ad-hoc browser runner.

Evidence minimum per gate: baseline SHA/file diff; actual command/exit/test counts/skips/failed attempts; actor role/scenario tag/no secrets; request HTTP envelope/reason IDs; exact CourseVersion/selector/plan IDs; public-vs-private metadata; owner before/after aggregates/hashes; screenshot only alongside behavior/network; cleanup disposition and unresolved historical/provider limitations. Browser auth success alone not full workflow PASS. Synthetic review is technical separation-of-duties evidence, not human capacity/usefulness.

## 12. Risks, legacy/complexity và decision register

| Risk/finding | Severity/decision | Mitigation/exit owner |
|---|---|---|
| Current checkout incomplete R4 | **Critical execution hazard**, baseline resolved by Git tree fe45799 | B1 execution workspace exact baseline; no implicit merge;12 |
| Historical Course references missing,15 Learning pins | **High full acceptance blocker** | H1 real recovery provenance or explicit scope amendment; no new fake versions;12 |
| Runtime off, no actual Creator browser review | **High audit gap** | B2 read-only walkthrough when correct runtime available; no source-only visual PASS;09/10 |
| Direct Creator publish conflicts Master review | **High product/security gap** |03 review guard existing sole publish; planned behavior change explicit |
| Chapter/Lesson/transcript outside aggregate CAS | **High review race** |02 course lock/revision/editor IDs all writers;03 frozen snapshots |
| Draft metadata edits public title/slug; retained DELETE FK | **High integrity/UX gaps** |02 effective overlay/stable slug/disposal;03 approved sync; no cascade audit/moderation publish bypass |
| LessonTranscript mutable Lesson FK Cascade | **High historical delivery risk** |01 additive draftRemovedAt;02 tombstone removals/unversioned-only writes;08/12 old caption/content hashes and delivery preserved |
| Same fingerprint unique, repeated submission | **High contract gap resolved in blueprint** |03 DRAFT reuse/published-retired no-op409, exact receipt replay, no lifecycle downgrade |
| Shared resource source/context/withdrawal scopes | **High contract gap resolved in blueprint** |04 source rights invariant + Item contexts/suppression + independent reviewer;05/11 exact read joins |
| Legacy node mapping not canonical Item | **High product gap** |04 extend same mechanism, keep legacy callers; no duplicate catalogue |
| Free Creator union forbids creatorId/selector | **High data/access gap** |01 additive FREE Creator variant and owner validation05 |
| Public source URI/private resources leakage | **High security boundary** | Owner-safe permalink/source projection; authenticated bytes08 |
| R2 link loses selector, price/access source | **Major UX gap** |11 exact links and personalized no-store overlay |
| Admin/Creator dashboards hide failures as0/empty | **Major operational UX gap** |09/10 truthful unverified/retry, no service-wide redesign |
| Multi-lesson paid CONTENT_ONLY not supported | **Scope boundary**, no policy expansion | Existing assessed validators or SINGLE_VIDEO; PO only if expanding |
| ARTICLE/multi-lesson generic FILE attachment absent | **Bounded format scope**, no unsupported UI promise | §4.5 supported format table; RESOURCE manifest stays SINGLE_VIDEO, no new attachment model/manifest v2 |
| Draft localStorage lacks actor isolation | **High private-data risk** |09 server drafts/actor memory, account swap tests; no global storage rewrite |
| Schema comments/old ADR history mention versions differently | **Documentation drift**, source decision explicit | No Roadmap content versions; Course immutable snapshot remains; legacy plan historical only |
| Asset PROCESSED vs delivery UPLOADED mismatch | **Major readiness inconsistency** |08 owner policy/tests; no label workaround |
| Whole legacy nav cleanup overlaps R6 | **Scope risk** | Change relevant Studio entry labels/context only; do not delete Pack/Knowledge/Community/history handlers |
| Payment6 null pins | **Unknown historical compatibility**, not automatic bug | Classify owner facts/status/provider; preserve rows, no guessed pin/backfill;12 |
| Global package/actor/ENV concurrency | **Integration risk** | Shared-file fence, sequential catalog/runtime windows; no new infra/DB/provider |
| Reviewer SLA/WTP/human learning effectiveness | **HUMAN VALIDATION PENDING** | No recruitment/PO role-play request, no technical blocker or human claim |

Overengineering rejected: new resource service/storefront/SKU system, graph DB, event-sourced Course workflow, subscription, AI authoring/reviewer, offline synchronization, Roadmap version registry, per-resource completion/mastery, generic recovery framework. Workflow receipts/snapshot review/mapping target extension đáp ứng demonstrated gaps với existing owners.

## 13. Readiness và acceptance gates

| Gate | Disposition sau audit | Điều kiện đủ |
|---|---|---|
| B0 authority/baseline identity | **VERIFIED** | fe45799 contains R1–R4 complete source/checkpoints; origin/main corroborated; no current worktree falsely assumed complete |
| B1 execution workspace | **PENDING BEFORE EXECUTION** | Workspace user/integration workflow chọn đúng R4 baseline, preserving uncommitted work; blueprint được mang sang đúng baseline, không auto checkout/merge |
| B2 fresh Course/API/Creator browser baseline | **NOT RUN — RUNTIME OFF** | Existing normal Course local/Web/Kong supplied running; read-only SQL/API/browser desktop/mobile verifies actual current UX before implementation scope frozen |
| B3 contracts/independent blueprint review | **APPROVED DESIGN — 2026-10-11** | Independent read-only review + re-review; 5 initial findings resolved, legacy ITEM compatibility guards bổ sung; §14, no source/runtime PASS implied |
| H1 actual historical recovery/access | **UNVERIFIED/BLOCKED FOR FULL R5 EXIT** | Real export/backup/access + separately authorized recovery; exact cross-owner pins/delivery, no fabricated V1/V2 |
| A1 implementation authorization | **NOT AUTHORIZED** | Separate user instruction; plan/readiness không tự authorize |
| T1–T12 implementation acceptance | **NOT RUN** | WP exits + matrix actual tests/runtime/evidence; no unresolved critical/high defects |
| Human/provider operations | **HUMAN VALIDATION PENDING / REAL MONEY SAFE-OFF** | Separate operational/human authorization/evidence, không R5 fixture promotion |

**Current disposition: NOT READY FOR IMPLEMENTATION; blueprint design APPROVED.** Baseline source đã tìm đúng và independent plan review đã đạt; chưa có execution workspace đúng baseline hoặc fresh browser/Course/API baseline trong runtime hiện off. Historical recovery không cản thiết kế/new development scenarios, nhưng cản **full historical compatibility và full R5 closure**; không che bằng fixture. Implementation chưa authorize; không tự mở R5 implementation/R6 để đạt readiness.

Khi B1/B2/B3 đạt và user authorize, có thể bắt đầu từng WP theo dependencies trong development scope. H1 phải được xử lý trước full phase exit; mọi scope carve-out cần PO explicit, không Agent tự hạ gate. Không cần người thật learner/reviewer để technical acceptance; Creator và hai Admin development identities đủ separation tests.

## 14. Independent plan review

Reviewer độc lập: `/root/r5_blueprint_review`; read-only whole-plan review, re-review và final compatibility spot review trên Master/source baseline `fe45799` ngày2026-10-11. Reviewer không author blueprint, không sửa source/data/runtime và không chạy tests. Review authority là Master/source, không historical closure claim.

| Material finding | Severity | Correction và acceptance trong blueprint |
|---|---|---|
| Frozen submit không xử lý unique Course/fingerprint | High | §4.5/5.1 DRAFT reuse, published/retired unchanged409, exact receipt replay; legacy fingerprint/category proof giữ; WP03/Q04 |
| Shared resourceId không xác định Item-specific supports/outcomes | High | §4.3 PublicView resource-only; join existing ItemResourceMapping theo Item, selections xác minh exact placement; WP04–06/Q05–06 |
| Mapping reviewer có thể là proposer/editor | High | §5.2 reviewer khác creatorId/editorIds cho mọi decision, editor IDs server-derived; WP04/Q05 |
| rightsBasis per mapping mâu thuẫn shared source useBasis | Medium | §4.3 source-scoped invariant under Course lock, target context/value riêng, conflict409; WP04/Q05 |
| Withdrawal có thể ẩn resource ở Item khác | Medium | §5.2 suppression `(targetItemId,sourceKey)`, shared refs retained; WP04 multi-Item case/Q05 |
| Nullable node/ITEM status leak qua legacy APIs; required coverage undefined | High compatibility guard, final spot review | §4.2/5.2/6 legacy filters MODULE/UNIT, ITEM DTO riêng/cùng owner/table; derive CONTEXT không coverage credit; WP01/04 |

Self-review bổ sung trước re-review: draft metadata/slug/public totals isolation; LessonTranscript Cascade preservation qua Chapter/Lesson tombstones; explicit Lesson type intent/ARTICLE limit/SINGLE_VIDEO attachment scope; history-retained delete/draft disposal/REINSTATE publish guard; hard dependency DAG không circular và rollback không invent version API. Independent re-review chấp thuận các contract này; final spot review chấp thuận fingerprint compatibility và legacy guards, chỉ yêu cầu retired unchanged message phản ánh historical state — đã bổ sung §5.1.

**Final verdict: APPROVED DESIGN. Material findings: RESOLVED; không còn unresolved critical/high design finding từ review này.** Đây là plan/design acceptance; **NOT READY FOR IMPLEMENTATION** theo §13 B1/B2/A1, H1 còn full-exit blocker. No implementation/technical runtime/history/provider-money/human PASS; không R5 closure hoặc R6 authorization.

Documentation verification trong task này: 12 WPs,17 QA rows, required sections/contracts/gates đủ; Markdown fences/trailing whitespace/relative link và source path kiểm với baseline Git tree; planned new paths ghi rõ. Git status chỉ blueprint mới và `.claude/settings.local.json` untracked đã tồn tại trước task; file ngoài blueprint giữ nguyên. Không unit/build/E2E run trong doc-only task.
