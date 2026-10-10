# M6-3 — Personal Learning Paths Implementation Plan

> **STATUS: SUPERSEDED FOR PRODUCT DIRECTION (2026-10-10)**  
> **Authority mới:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../../../docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md) & [`tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md`](../roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md).  
> **Lưu ý:** Kế hoạch Personal Path cũ dựa trên GoalPlan overlay. Target product direction chuyển sang **Flexible Personal Roadmap (My Roadmap)** nhân bản từ Role/Skill Roadmap. Các nguyên tắc về thêm/bớt/sắp xếp/lưu cursor và resume được kế thừa sang My Roadmap. Giữ lại làm **HISTORICAL EVIDENCE**.

> **Implementation authorized 2026-10-08.** Current implementation/evidence/dispositions tại [M6 register §8](M6-product-optimization-register.md#8-authorized-implementation-tracking--2026-10-08). Checklist và các bảng PLANNED/NOT RUN bên dưới giữ baseline planning, không phải current acceptance. Không commit tự động, không M6 CLOSED/M7.

**Goal:** Learner nhận gợi ý cho học/ôn hoặc interview rồi thêm, bỏ, sắp xếp, lưu, tiếp tục và sửa path cá nhân, kể cả Creator resources, giữ knowledge chuẩn và learning history.

**Architecture:** Course giữ immutable templates/Unit/resource definitions; Learning giữ revision overlay trên GoalPlan, exact owner-resolved references và append-only journey events. Không reuse old course-based LearnerPathSnapshot cho catalog IDs, không tạo path service/recommendation engine mới.

**Tech stack:** NestJS, Prisma/PostgreSQL, shared types/Zod; Next.js/React, NexEdu components; Vitest/Playwright.

**Spec:** [M6 register §§2–5](M6-product-optimization-register.md#2-product-model-được-dùng-để-lập-plan), [M6-2 exact knowledge/catalog contracts](M6-2-knowledge-and-editorial-operations-implementation-plan.md), [M6-4 Creator/access contracts](M6-4-creator-and-commercial-lifecycle-implementation-plan.md). Brief thêm editable personal paths ngoài selection-only target cũ.

## 1. Current gap và trạng thái đích

`CatalogSelectionSnapshot` schema-v1 có full owner module list/order/exact refs. `saveGoal` archives current/create next plan; `catalogJourney` đọc owner modules, tính self-check từ attempts trên plan. Chưa có mutation contract thêm/bỏ/reorder sau save hay inserted Creator resources. Old `LearnerPathSnapshot` required `pathVersionId`, unique plan/path, upsert projection; không đủ để giả làm editable catalog revision history.

Đích: template/knowledge dùng chung, personal copy có tên/context/two modes và ordered items; Learner sửa nhiều lần, resume saved paths, two tabs conflict-safe. Một active goal context giữ normal model; saved archived plans vẫn list/resume. Không tự tạo formal requirements hoặc mastery cho claimless paths. Creator item có thể saved khi chưa entitled nhưng locked, không cản free knowledge.

## 2. Contract và persistence proposal đã chốt

Add **Learning-owned** `GoalPlan.personalPath Json?` và `personalPathRevision Int @default(0)`; nullable absence dispatch legacy/current catalog-v1 behavior. `catalogSelection` giữ original template snapshot, không overwrite compositionHash theo customization. Current personal JSON schemaVersion1 là projection; full committed revisions nằm trong existing `LearningJourneyEvent` owner log, cùng transaction, không overwrite/delete old event metadata.

Create `packages/types/src/personal-learning-path.ts` với DTO/input/validators; proposed interfaces:

```ts
type PersonalPathItem =
  | { itemId: string; kind: 'KNOWLEDGE'; packVersionId: string;
      unitId: string; unitKey: string; sourceModuleKey?: string }
  | { itemId: string; kind: 'CREATOR'; courseId: string;
      courseVersionId: string; resourceKey?: string; attachedToItemId?: string };

interface PersonalPathSnapshot {
  schemaVersion: 1;
  title: string;
  mode: 'KNOWLEDGE' | 'INTERVIEW';
  topicKey?: string;
  roleKey?: string;
  baseCatalogVersionId: string;
  baseCompositionHash: string;
  items: PersonalPathItem[];
  display: Record<string, { title: string; sourceTitle?: string }>;
  // Server-resolved safe labels for retained revisions; never private URLs/body.
}

interface SavePersonalPathInput {
  commandId: string; // UUID; same command retry, never new ID for uncertainty
  expectedActivePlanId: string;
  expectedRevision: number;
  title: string;
  items: PersonalPathItem[]; // IDs/refs only; owner resolves body/availability
}
```

Mode/topic/role inherited từ pinned catalog, không arbitrary retagging qua edit. Đổi nhu cầu/template tạo new saved GoalPlan bằng current `POST api/goal-plans`, archive old; không repin bằng generic edit. Items tối đa **200**, unique itemId và unique exact reference trong mỗi personal path; ít nhất một KNOWLEDGE item actionable khi khởi tạo path, không tạo Creator-only path family. Sau bỏ hết kiến thức trong bản đang có, cho lưu empty draft với no-action guidance, không goal-achieved/coverage claim. Title trim 1–200 chars. Body/phạm vi bounded; no raw external URL, arbitrary actor ID, source authority hoặc entitlement trong request.

**New additive endpoints** trên Learning qua existing `/learning` Kong route:

- `GET api/goal-plans/:planId/personal-path`: owned snapshot/revision, current availability/progress/lock projection; plan status/context và original template ref.
- `PUT api/goal-plans/:planId/personal-path`: `SavePersonalPathInput`; ACTIVE owned plan + active-context CAS + revision CAS; created current snapshot, event và revision trong transaction. Response `ApiResponse<{ planId, revision, snapshot }>`; false authority/malformed400/403, conflict409, dependency503. Unknown outcome readback by command identity.
- `GET api/goal-plans/:planId/personal-path/history`: owned paginated committed event revisions; không foreign data. Restore chọn old revision là **new PUT** với current expectedRevision, không rollback counter/delete attempts.
- Existing list/history/resume giữ saved plans, bổ sung personal title/revision optional. No separate collection domain cần nếu current GoalPlan list đủ; archived phải resume trước edit, UI giữ intent.

Internal definitions: `PersonalPathService.resolveItems(userId, plan, items)` gọi scoped Course exact pack/Unit và CreatorVersion/resource snapshots, Learning local entitlement. Standard refs read-only, owner metadata không tin client. Catalog `compositionHash` validation vẫn áp dụng template; personal hash/revision riêng, không override M2 requirements/hash.

`display` chỉ server ghi từ resolver, không nhận trong SavePersonalPathInput. Missing/withdrawn refs đã có được giữ nguyên với safe label/provenance của revision trước, không yêu cầu lookup body đã bị owner rút để lưu việc reorder/remove khác. Item mới phải resolve definition eligibility; old item unchanged có thể retained unavailable nhưng không có serving authority. Resolve/batch theo unique refs, không per-item browser fetch.

Dedupe key `${userId}:PERSONAL_PATH:${commandId}` trong journey event; same payload hash returns same revision, different payload409. Per-user/plan lock + revision check bảo vệ resume/save/context race. New event `PERSONAL_PATH_SAVED` metadata gồm previousRevision, revision, payloadHash, full exact snapshot; permission read kiểm actor current status M6-1. Event log không phải new generalized event-sourcing platform.

## 3. Progress/history semantics và Creator insertion

| Operation | History/progress rule |
|---|---|
| Reorder | Giữ item IDs/exact version, practice attempts và video resume; chỉ order/next action đổi |
| Remove/readd | Không delete attempts/enrollment/evidence; readd cùng exact reference hiện lại history đã ghi trên cùng plan, không new mastery |
| Add knowledge từ template/topic khác | Published NexEdu-owned Unit resolver; reused same exact ref allowed across different saved paths; không title/concept equivalence transfer |
| Change content version | Explicit remove/add replacement với confirmation; old reference/history visible trong revision cũ, không migrate old attempts |
| Another saved plan | Progress scoped đúng plan + exact Unit/practice refs; existing history khác plan có thể show riêng, không auto credit completion/mastery |
| Add Creator | Save existing CourseVersion/resource ref ở order/attach position; no enrollment/order/grant side effect. Optional locked item có reason/action; free core tiếp tục được |
| Paid item và current enrollment pin khác | Show exact-version mismatch, offer explicit existing learning-version action; không deliver chosen version bằng quyền version khác hoặc silently repin |
| Retired/withdrawn/unavailable | Giữ item position/title safe snapshot/history, policy tiếp tục retired exact version nếu cho phép; withdrawn/private denied, no latest fallback |
| Owner outage | Unknown/retry, giữ saved input/revision; không “đã xóa” hoặc empty-history projection |

Personal path đã tạo không phụ thuộc template còn public để giữ mọi mục. Với non-null personalPath, journey resolve **personal items**, không reuse `catalogJourney` owner.module list để bỏ các mục ngoài template. Template RETIRED/WITHDRAWN/missing làm original-template notice; từng knowledge/resource vẫn kiểm current exact owner serving/lifecycle. Unit withdrawn hoặc quyền revoked luôn bị chặn, còn free items đủ điều kiện khác tiếp tục. No owner outage fallback từ stored labels thành authorized body. CatalogSelection v1 chưa customized giữ dispatch cũ.

Practice mutation validates current personal membership + revision, thêm optional `personalPathRevision` vào new FoundationPracticeAttempt và response nếu cần provenance, nullable old rows unchanged. New customized-path attempt request gửi `expectedPersonalPathRevision`; owner locks plan/checks ref membership cùng transaction để remove/save race trả409 trước write. Legacy non-custom request giữ current validator. Submitted attempt gắn revision lúc commit; old attempts không update/remap.

Recommendation deterministic: resume actionable unfinished selected item; nếu có focus hợp lệ thì đề xuất kèm self-report reason; kế tiếp theo personal order với prerequisite **warning**, không khóa Learner reorder/skip. Knowledge được ưu tiên khi optional Creator locked; Creator availability không làm free progression unavailable. Prerequisite relation nằm ở owner definitions; removed prerequisite hiện “đã bỏ khỏi path”, có add-back action; không tự thêm lại sau save. All self-practice completion là “đã tự luyện/đã xem”, claims vẫn false/empty ngoài formal policy.

## 4. Files và work units

**Modify:** Learning `prisma/schema.prisma` + new additive owner migration, `src/foundation/foundation.controller.ts`, `goal-journey.service.ts`, `foundation.module.ts`, `src/lib/course-client.ts`; shared type export. Web `src/app/actions/learning.ts`, `src/components/learning/learning-path-catalog-detail.tsx`, `goal-onboarding.tsx`, `goal-catalog-membership.tsx`, dashboard paths consumer và return intent allowlist nếu new bounded params cần.

**Create:** Learning `src/foundation/personal-path.service.ts`, `personal-path.controller.ts`; Web `src/components/learning/personal-path-editor.tsx`; shared contract file ở §2. Tests create `services/learning-service/test/foundation/personal-path.service.test.ts`, extend existing Foundation/journey tests; one maintained personal path E2E journey trong `tests/e2e/` sau execution authorization.

### 3A. Knowledge-only save/edit/version history

- [ ] Pin type/validation/CAS invariants với meaningful regression: saved original template unchanged; reorder/remove/add changes personal revision only; same-command retry once; stale tab409; foreign plan403; outage503; invalid duplicates/malformed ref400.
- [ ] Add nullable fields/migration, service/controller và append-only events; reuse current active-context lock/resume logic. Existing GoalPlan null personalPath/catalog-v1 reads unchanged. `GET history` pagination và event permission, no raw PII secrets.
- [ ] Journey/practice consumes personal ordered refs với exact membership/current revision; remove/readd và explicit replacement behavior ở §3. Two tabs edit vs attempt và resume other plan phải conflict đúng, không lost write.
- [ ] UI preview recommendation→save personal copy→add/drop/reorder bằng buttons/keyboard→save→reload→edit tiếp. Unsaved draft warning/retained input trên409/503; form có undo trước save, explicit restore history tạo revision mới. Guest browse/login return giữ template/mode/focus.

### 3B. Creator item integration và saved-path continuity

- [ ] Sau M6-4 exact manifest/access contract, picker thêm Course hoặc cụ thể resourceKey tại vị trí chosen; attach parent reference phải tồn tại, moving/removing parent hỏi/chuyển resource thành standalone item giữ valid placement, không dangling anchor.
- [ ] Locked paid chưa entitled vẫn saved; foreign/private/unpublished item mới reject; revoked/suspended creator serving theo current owner policy và old obligations. Payment/backend unavailable không biến locked thành FREE/owned.
- [ ] Existing multiple GoalPlans history hiển thị title/context/custom revision, resume exact saved path; archived edit yêu cầu resume/current CAS. New template change tạo plan mới, original saved path không overwrite. Same-ID Creator user có Learner path continuity.
- [ ] Normal browser journey cả KNOWLEDGE và INTERVIEW templates reuse exact knowledge module; add Creator optional, reload/edit tiếp, remove/readd checks history và revocation/version mismatch checks access. Không real checkout để tạo proof; reuse permitted development entitlement fixtures khi authorized execution.

## 5. Acceptance và focused commands — PLANNED, NOT RUN

**A3.1:** Có đề xuất theo topic/role từ available templates, explanation/focus/order đúng; hai mode dùng shared exact knowledge, không AI/quiz bank mới.

**A3.2:** Learner add/remove/reorder/save/reload/edit/resume nhiều saved paths qua normal UI/API. Revision events exact, CAS/idempotency/lost-response/foreign negative đều đúng; template/published hashes không đổi.

**A3.3:** Attempts/pins/enrollment/mastery/certificate/order giữ nguyên sau customization; old and new version histories phân biệt. Practice stale revision rejected; remove/readd same exact ref giữ prior self-check record. Progress across plans không giả equivalent evidence.

**A3.4:** Optional Creator item saved at correct position; locked/unavailable không chặn free core, access đúng exact entitlement và no grant side effect. Prerequisite removal/reorder warning không tự sửa user path.

Run `pnpm.cmd --filter @lms/learning-service exec vitest run test/foundation/personal-path.service.test.ts test/foundation/foundation.controller.test.ts test/foundation/goal-journey.service.test.ts` sau test creation; shared build/typecheck, Web `pnpm.cmd --filter web-client exec tsc --noEmit`; normal MCP journey/two tabs/390px/keyboard và targeted maintained E2E với `E2E_SKIP_SEED=true`. No new test harness/full inventory.

## 6. Cleanup và review focus

Replace duplicate catalog-selection display-only membership bằng shared personal projection khi plan customized; hide timeframe/budget/obstacle khỏi start default nhưng giữ old metadata/history API. Không đổi legacy `pathVersionId`, truncate journey events, repin hashes hoặc thêm mandatory formal assessment cho path rỗng.

Review: distinction original vs personalized composition/hash; v1 dispatch; transaction log+current projection atomicity; practice race; paid resource locked; version mismatch; outage≠missing; two active-context changes; 200-item payload/query batching. M6-5 owns shell/ack primitive, M6-6 final runtime acceptance; source behavioral tests thuộc M6-3.
