# R4 — Flexible My Roadmap Implementation Plan

> **Implementation authorized 2026-10-11. R4 IN PROGRESS, chưa technical PASS.** Người dùng đã authorize WP01–WP08 và independent review; các đoạn planning “unauthorized/not opened” bên dưới là lịch sử tại thời điểm lập kế hoạch. Tài liệu này chi tiết R4 của [Master Product Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md) §4–5 và §10. Course V2 `53000` do Network Transfer quota chặn runtime acceptance; source/unit work tiếp tục. Không mở R5, commit, merge hoặc deploy; không tự đổi DB/reset dữ liệu. Chuyển Course chỉ khi project mới và nguồn recovery đã xác minh sẵn sàng theo chỉ đạo người dùng.

**Goal:** Một My Roadmaps entry để clone template hoặc tạo blank, tổ chức việc học theo nhu cầu và dùng chung canonical Item progress.

**Architecture:** Course sở hữu canonical catalog/content; Learning sở hữu PersonalRoadmap PRIVATE. Hai bảng Learning additive cho aggregate và command receipts; reuse shared Item progress, owner HTTP client, guards, Kong, ApiResponse và Web components. Structural CAS theo plan độc lập với global learner progress CAS; không Kafka cho personal CRUD.

**Stack:** TypeScript/NestJS/Prisma/PostgreSQL/Next.js/React/Vitest/Playwright hiện hữu. Không service/framework/graph DB/state engine mới.

**Readiness: R4 READY FOR IMPLEMENTATION về architecture/plan; NOT AUTHORIZED.** Independent review §11 không còn material findings. Đây không phải MY ROADMAP TECHNICAL PASS, không mở R4/R5, không promote PREVIEW hoặc chứng minh human effectiveness.

## 1. Authority, audit evidence và invariants

- Master Plan §0/3–5/8–11 là product authority duy nhất. R1–R3 CLOSED; [R3 checkpoint](R3-TECHNICAL-CHECKPOINT.md) là technical evidence kế thừa ngày 2026-10-11, không test run mới.
- ADR-001/002/003: sáu owner services, DB isolation, owner HTTP reads; không self-Kafka/read-model/outbox cho personal CRUD không có cross-service fact cần delivery.
- ADR-006/007/009: Course V2 immutable versions/sole publish, enrollment pins, verified evidence/completion/certificate/media giữ nguyên. ADR-004/015: không đổi commerce/reconciliation/mastery hoặc convert self-report thành evidence.
- Roadmap/Item không content version, adoption hoặc version-migration; revision chỉ CAS. Personal revision không pin nội dung canonical.
- Master §8 còn dòng disposition nhắc “item revisions”, Course schema comment còn nói immutable publications. §0/4/R1 checkpoint và source thực tế đã loại model đó: một draft và một published canonical dataset. Không hồi sinh revision registry từ wording cũ.
- Không sửa ENV, target Course V2, recovery config, source/runtime, historical data hoặc visual work của Agent khác trong planning.

### 1.1 Source audit — tồn tại và còn thiếu

| Area/source đã đọc | Behavior tồn tại | Gap/reuse boundary R4 |
|---|---|---|
| `packages/types/src/roadmap.ts`, `test/roadmap.test.ts` | Stable Item refs; groups/placements/relations/branches/choices; mỗi template unique Item placement; summary/next | Personal DTO/validator chưa có. Canonical validator bắt edge thuận order và coverage/content: không dùng nguyên cho personal |
| `services/course-service/src/roadmap/{roadmap.service,roadmap.controller}.ts`, Course Prisma `RoadmapCatalogState` | Draft/review/publish; public catalog/detail/Item; internal published snapshot | Không personal storage. Public Item API reuse nguyên contract |
| `publicRoadmapDataset()`, `getPublicItem()` | Public Items = union placements của PREVIEW/SUPPORTED templates; resources reviewed, Premium owner resolution | Internal snapshot chứa DRAFT templates; R4 phải project public trước chọn refs |
| `services/learning-service/src/roadmap/{roadmap-progress.service,roadmap-progress.controller,course-roadmap-client}.ts` | Global user CAS; shared status; template cursor/choices/skip/notes; Serializable transaction | Write chỉ nhận Item thuộc selected template; không command idempotency hoặc personal membership |
| Learning `prisma/schema.prisma`, `20261011020000_roadmap_progress_context/migration.sql` | RoadmapProgressState, RoadmapItemProgress, RoadmapCursor.context | Không PersonalRoadmap; template cursor không bị biến thành personal record |
| Learning `foundation/personal-path.service.ts`, controller, GoalPlan.personalPath/LearningJourneyEvent | Owner/CAS/hash/replay patterns; GoalPlan-bound versioned KNOWLEDGE/CREATOR refs, active-plan constraint | Pattern tham khảo; không extend legacy service/model để làm R4 |
| Learning `knowledge/knowledge-learning.service.ts`, controller, KnowledgeLearningPath | Owned refs/create key/archive/graph revision/reviews | Không canonical Item refs; chỉ voluntary preview và retained history |
| Web `components/roadmap/{roadmap-journey,roadmap-graph,roadmap-item-content,item-progress,placement-learning-state,use-roadmap-learner,learner-state,progress-client}` | Graph/list/reader/deep links; draft/retry/BroadcastChannel/actor isolation | Props/provider/URL gắn canonical model. Không cast personal JSON thành Roadmap giả |
| Web `lib/api-client.ts`, `app/api/roadmap-progress/`, types `return-intent.ts` | Cookie BFF → Kong; expected actor; no blind mutation replay after auth refresh; no-store | Personal BFF/return paths/origin protection chưa có |
| Navbar/dashboard Continue, `components.json`, `globals.css`, `ui/dialog.tsx` | NexEdu tokens/components/roles; custom Dialog API có FocusTrap | Một My Roadmaps entry cho mọi active role; functional/accessibility integration, không redesign |
| Owner/type/state tests; `tests/integration/roadmap-{centric,learner}-runtime.test.ts`; `tests/e2e/roadmap-{centric,experience,learner}.spec.ts` | Bounded R1–R3 regression/evidence; runtime opt-in | R4 tests chưa có; E2E default setup seed/reset, bắt buộc E2E_SKIP_SEED=true cho targeted acceptance |

### 1.2 Fresh planning evidence và giới hạn

- Working tree có nhiều changes/untracked trước task và visual Agent đang làm; audit working tree, không chỉ HEAD; không revert pre-existing changes.
- Existing development-target resolver + aggregate-only BEGIN READ ONLY/ROLLBACK: Learning có ba bảng progress trên; **38 migration records, 0 unfinished; 1 progress state, 0 Item progress rows, 4 cursors**. Không đọc notes/secrets/user identities; personal tables đề xuất chưa tồn tại.
- Course resolver trỏ **Course V2**; read-only connection trả PostgreSQL **53000** trước query. Không fresh Course DB query PASS; không thử V1 recovery/đổi target.
- Playwright MCP guest navigation `http://localhost:3000/roadmaps/java`: **ERR_CONNECTION_REFUSED**. Không start/restart runtime. UI flows audit từ source; runtime R3 evidence kế thừa.
- Không chạy tests/migration/integration/E2E/seed trong planning. Commands §9 là **future checks**, không đã PASS. Course V2/Web availability phải kiểm lại trước runtime acceptance, không là architecture gap hoặc suy diễn V1 dependency.

## 2. Problem, product behavior và non-goals

Template giúp khám phá nhưng learner cần thêm Item ngoài template, bỏ phần đã biết, đổi nhánh, tự đặt group/order và việc học riêng. R4 là **personal composition**, không curriculum/content catalog thứ hai. Người học vẫn dùng template bình thường mà không clone.

| Flow bắt buộc | Behavior đích |
|---|---|
| Clone | Preview visible template → tên/choices → confirm PRIVATE plan. Copy cấu trúc một lần, giữ canonical Item IDs, không core copy; source changes không tự rewrite |
| Blank | Tạo plan rỗng có Add Item/Create private Item; percent null, không 100% |
| Canonical reuse | Picker public Item set/search/source context; add ngoài template không duplicate core/resources/purchase |
| Customize | Add/remove/reorder/group/importance/context/plan note; edit relations/branches/choices; select/clear/change branch |
| Private Item/link | Title, plain-text description, optional safe link; chỉ owner/plan, không publish/search public/AI |
| Learn/resume | Current canonical body/resources; shared canonical status; private status/context/notes/skip/cursor/choices riêng plan |
| Save/recovery | Explicit structure Save, local Undo trước save, exact-key retry, 409 compare/reapply theo stable IDs |
| Archive/restore | Soft archive, owner read-only, excluded active list/Continue; restore CAS giữ IDs/document/state |
| Legacy voluntary | Owned local preview → explicit mapping/optional historical links → confirm new plan; nguồn/evidence/history không đổi |

Non-goals: public/team/share; saved revision history/Undo sau save; offline autosave/CRDT/event sourcing; duplicate placement cùng ItemRef trong một plan; prerequisite enforcement; canonical editing/support promotion; R5 resource insertion/commerce; R6 broad legacy/navigation retirement; R7 visual redesign/full performance gate; R8/R9 AI.

**Technical default:** kế thừa source invariant một placement cho một ItemRef trong roadmap. Add Item đang có focus existing placement; context/group có thể sửa. Trade-off: chưa đặt cùng Item ở hai vị trí trong cùng plan; không có nhu cầu R4 chứng minh cần model đó. Shared progress reuse giữa nhiều templates/plans vẫn đúng. Nếu duplicates được yêu cầu sau này, thay placement identity contract bằng work riêng.

## 3. Architecture và model

### 3.1 Owners/request paths

Web cookie BFF `/api/my-roadmaps/*` → **Kong `/learning/api/my-roadmaps/*`** → Learning guards/controller/service/Prisma. Kong protected /learning strip_path/JWT headers đã có; không thêm service/public allowlist. Learning existing internal Course client → `/internal/roadmaps/snapshot`, internal secret; apply `publicRoadmapDataset()` trước refs/visibility. Canonical body/resources dùng existing owner public Item API qua Kong hoặc service HTTP, không direct Course DB.

AuthGuard + ActiveAccountGuard cho Student/Instructor/Admin active; Admin không bypass ownership. Foreign/missing plan cùng 404. Private data không xuất hiện ở Course/template/public APIs. Auth/Payment/Media/Notification schemas/events/ENV giữ nguyên.

### 3.2 Hai additive Learning models

| Model/table | Fields và constraints |
|---|---|
| PersonalRoadmap / personal_roadmaps | id UUID PK; ownerId String; title; sourceRoadmapId nullable informational; status ACTIVE/ARCHIVED; revision Int default 1; document Json; learningState Json default {}; createdAt/updatedAt/archivedAt nullable; index ownerId,status,updatedAt DESC,id |
| PersonalRoadmapCommand / personal_roadmap_commands | id UUID PK; ownerId; commandId UUID; planId UUID FK Restrict; operation; payloadHash; result Json; createdAt; unique ownerId,commandId; index planId,createdAt |

Single JSON aggregate phù hợp current patterns, atomic read/write; không có query nhu cầu riêng cho groups/edges/private Items nên không normalized tables. Command receipts là compact ACK, không notes/full snapshots/event store; giữ lifetime plan, không TTL/purge/permanent delete trong R4. Không dùng LearningJourneyEvent làm R4 ledger chung.

`learningState`: cursorPlacementId nullable; selectedChoices map; skippedPlacementIds; notes map keyed placement; privateStatuses map keyed private Item UUID. **Canonical statuses chỉ RoadmapItemProgress**, không bản sao trong document/state. Structure save không touch state. UpdatedAt đổi với own structure/context/lifecycle, không touch tất cả plans khi template khác đổi status.

Persisted learningState cũng ≤250,000 UTF-8 bytes; note/choice/skip command phải validate resultant state, vượt bound413/no delta. Removed context retained trong bound, không tích lũy map ngoài giới hạn vô hạn. Structural update bắt buộc retain mọi existing private definition ID; no delete/retarget private identity. New private IDs validated UUID/local registry, không nhận cross-plan private references.

### 3.3 Shared DTOs và stable identity

Tạo `packages/types/src/personal-roadmap.ts`, export index; không thêm ownership/version vào canonical DTOs.

```ts
type PersonalItemRef =
  | { kind: 'CANONICAL'; itemId: string }
  | { kind: 'PRIVATE'; privateItemId: string };
interface PersonalPrivateItem {
  id: string; // UUID, immutable within owned plan
  title: string;
  description: string; // plain text, empty allowed
  link?: { kind: 'EXTERNAL'; url: string }
    | { kind: 'HISTORICAL'; path: string };
}
interface PersonalPlacementOrigin {
  roadmapId: string;
  placementId: string;
  prerequisites: { itemId: string; reason: string }[];
}
interface PersonalPlacement {
  id: string; // canonical.<itemId> or private.<privateItemId>, plan-local
  ref: PersonalItemRef;
  groupId: string;
  order: number;
  importance: RoadmapImportance;
  context: string;
  branchId?: string;
  choiceMembership?: { choiceSetId: string; candidateId: string };
  origin?: PersonalPlacementOrigin;
}
interface PersonalRoadmapDocument {
  planNote: string;
  groups: RoadmapGroup[]; // own UUID IDs and local parentId
  placements: PersonalPlacement[];
  relations: RoadmapOrderingRelation[]; // personal endpoints
  branches: { id: string; title: string; choiceSetId: string }[];
  choiceSets: {
    id: string; title: string; required: boolean;
    candidates: (
      { id: string; kind: 'ITEM'; placementId: string }
      | { id: string; kind: 'BRANCH'; branchId: string }
    )[];
  }[];
  privateItems: PersonalPrivateItem[];
  legacyImport?: {
    kind: 'GOAL_PERSONAL_PATH' | 'KNOWLEDGE_PATH';
    sourceId: string; sourceFingerprint: string;
    rows: { legacyRefKey: string; placementId?: string }[];
  };
}
```

- `personalPlacementId(ref): string` pure shared helper; validate exact ID/ref. Disjoint prefixes, canonical existing stable-ID grammar, private UUID. Scoped identity (planId,localId); do not parse ref by splitting dots or use placement key as canonical Item ID.
- Reorder/move giữ ID; remove/re-add **same ref** restores same placement ID và local note/skip; UI nói rõ giữ tiến độ/ghi chú. Different replacement ref không transfer context/status. Client không retarget ID để hijack note.
- Private definition retained khi unplace; có picker “Item riêng đã lưu”. Private status survives unplace/re-place/archive. Không permanent-delete định nghĩa trong R4.
- Clone fresh UUID groups/relations/branches/choices/candidates; remap parents/endpoints/membership; placement ID derived canonical ref, source placement ID chỉ origin. No scope/coverage/publish/version/schemaVersion/core copies.
- Origin/hints do server tạo từ exact published source placement tại add/clone, immutable cho retained ref; client có thể yêu cầu source pair, không submit fake prerequisites. Hints chỉ structural provenance, không content pin.

### 3.4 Preview/clone/blank/picker

Preview BLANK/CLONE/LEGACY không DB write. Clone refetch public template, copy full offered structure để đổi branch sau; copy **không** template learner notes/skip/cursor. Choices chỉ từ user explicit preview input; omit = unresolved, không lén copy URL draft/global template cursor. Shared progress joined sau create.

Preview returns title/document/source labels/warnings/sourceFingerprint và `initialSelectedChoices` remapped cho preview personal IDs. Confirm input selectedChoices vẫn dùng **canonical source choice/candidate IDs**; server validate source map rồi remap vào generated personal state. Preview UUIDs là ephemeral, confirm có thể cấp UUID khác; UI replace preview bằng saved detail, không gửi preview UUID làm canonical selection. Create state initializes selectedChoices từ input, notes/skip/private statuses empty/cursor null; create không increment global progress revision vì không đổi shared learning history. Fingerprint = hash relevant source structure/input **trước UUID remap**, không content version. Confirm refetch/recompute, mismatch409 SOURCE_CHANGED; client supplied preview document không authoritative. No persisted preview/token/secret/expiry infrastructure. Blank có một group UUID “Chưa phân nhóm”, zero placements.

Picker dùng public canonical Item union hiện hữu, local search title/aliases/tags; optional exact source pair tạo inherited prerequisite hints, không union mọi template prerequisites. Public projection hiện lọc ở roadmap, không branch; R4 không đổi R1–R3 branch policy hoặc promote source support. Copy currently offered branch labels truthful; personal selection không claim platform SUPPORTED. DRAFT-only template/ref từ internal snapshot không được insert.

### 3.5 Validation: hard errors và warnings

Pure `validatePersonalRoadmapDocument(unknown)`; service bổ sung owner/current-visible checks. Không dùng whole canonical dataset validator cho personal writes.

| Reject | Saveable warning |
|---|---|
| Wrong types/unknown fields/unsafe integer/extra owner or canonical body | Missing foundation theo route-specific inherited hints |
| Duplicate IDs/ItemRef, placement ID sai ref, foreign private refs | Local edge ngược user order; không sort/reject vì order |
| Dangling parent/group/edge/choice/branch/candidate, no candidate route | Prerequisite present nhưng inactive branch; unresolved required choice |
| Self edge, group cycle, directed cycle cả PREREQUISITE + RECOMMENDED_BEFORE | Retained canonical ref retired/missing: tombstone, giữ status/history |
| New ref không current public-visible; client-fabricated origin | Source missing/changed, copy structure không auto update |
| Unsafe URL/prototype pollution/maps/oversize | Course outage UNVERIFIED, không giả MISSING |

Placement order dense global 0..n-1, group order dense mỗi sibling set. Normalize **local move theo ý user**, server validate không tự sort. List theo global placement order; grouped graph/collapse không tạo learning order khác. Missing prerequisite warnings từ saved origin hints/local edges; completed elsewhere có explanation self-report, không auto add. Xóa relation explicit không tự reinsert; origin warning informational, không blocker.

Limits kỹ thuật, không product/Premium quota: document UTF-8 ≤250,000 bytes; ≤500 placements; ≤100 groups/depth 8; ≤2,000 relations; ≤50 choice sets/20 candidates mỗi set; ≤100 branches; ≤500 retained private definitions. Titles 1–200 trimmed chars; description/context/plan note/placement note ≤5,000; URL ≤2,048. Body route-specific **512 KiB** HTTP limit, 413 ApiResponse; default Learning parser có thể thấp hơn. WP03 register Express JSON middleware riêng /api/my-roadmaps trong main.ts **sau NestFactory.create nhưng trước app.init/listen**, giữ default bodyParser enabled cho other routes. Middleware wrapper phải đặt tên riêng `personalRoadmapJson`, invoke route parser bên trong; **không mount bare middleware tên jsonParser**: installed Nest11.1.26 ExpressAdapter phát hiện tên middleware toàn cục và có thể bỏ default parser cho mọi route. Planning đã đọc installed nest-factory.js/nest-application.js/express-adapter.js: parser registration tại init, không create. Dùng Express version resolve trong lockfile (direct runtime dependency nếu cần), không framework mới. Scoped parser callback map entity.too.large→ApiResponse413, malformed JSON→400, unknown errors next(error) không leak raw body; verify personal valid >100KiB succeeds, >512KiB413, nonpersonal parser vẫn hoạt động/default bound unchanged. Web BFF cũng kiểm byte bound trước callApi, malformed JSON400 envelope/no upstream call.

External links HTTPS, no credentials/control chars/javascript/data/file/local/loopback/private IP literals; no backend fetch/link-preview scraping. HISTORICAL path same-origin exact allowlisted legacy route via existing return-intent plus owner source verification; không signed URL/entitlement token/secret. Render private plain text escaped, no HTML/Markdown executable. String plain text chứa ký tự HTML hiển thị text hợp lệ, không reject text chỉ vì có dấu <.

## 4. Integrity, concurrency, undo và failure recovery

### 4.1 Revision domains

| Token | Scope/increment |
|---|---|
| revision | Personal structure/title/lifecycle CAS; create 1; save/archive/restore increment. Personal progress không increment |
| progressRevision | Existing global RoadmapProgressState(userId). R3 và personal status/context writes increment; structure/lifecycle không increment |
| expectedPlanRevision | Guard saved personal membership trong progress tx; không content revision hoặc third revision domain |

Canonical statuses vẫn (userId,itemId); private statuses thuộc plan/privateItemId. Filter read context removed/stale choices/cursor nhưng không delete stored history. Same-ref re-add restores context; removed cursor effective null. Manual cursor còn membership được resume dù branch chưa selected/prerequisite incomplete, như R3; auto suggestion riêng.

### 4.2 Idempotency contract

Mỗi write commandId UUID; unique actor+command. SHA256 canonical JSON sorted object keys/array order preserved, gồm Gateway actor, op/target, expected revisions, normalized full payload/source fingerprint. Same key+hash replay original minimal ACK **trước CAS/source dependency**; different payload/target/op 409 COMMAND_MISMATCH; failed command no receipt. Retry timeout dùng exact same body/key; edit/rebase key mới. No private body trong logs/ledger.

`PersonalCommandAck = {planId,revision,progressRevision?,commandId,replayed}`; receipt original successful revision numbers, not current state. replayed annotation có thể khác, business result unchanged. After ACK GET latest view; không overwrite later draft bằng old ACK. GET fail sau ACK = saved acknowledged, retry GET, không duplicate create/save. Receipts giữ lifetime plan, no purge R4.

### 4.3 Transaction algorithm

1. Auth/active/shape/limits/ownership, check prior receipt. Foreign/missing plan 404; create bind actor, không owner body.
2. Nếu cần clone/new refs/canonical status, Course current lookup ngoài Prisma transaction. Blank/archive/restore/existing-ref structure/private-only context có thể không phụ thuộc Course. Owner calls không bên trong tx.
3. Serializable tx recheck receipt; lock/check current rows; CAS conditional owner+status+revision; write aggregate/state/receipt atomically. Invalid/failed commands rollback tất cả.
4. Structure locks owned plan only, parameterized SELECT FOR UPDATE. Progress trước tiên **upsert RoadmapProgressState(userId,revision:0)** trong transaction như R3 (absent row GET returns0), rồi lock/claim global CAS, sau đó lock owned plan; không SELECT FOR UPDATE một row chưa tồn tại. Verify ACTIVE/expectedPlanRevision và saved membership trước writes cuối; canonical status upsert/delete hoặc private state/context + receipt. Nếu plan check thất bại thì global claim rollback. First-insert P2002/P2034 race without matching receipt→progress409, không false success. Test hai first personal/template writes revision0: một commit, một409, một state row revision1, loser no context/receipt/status delta.
5. Canonical NOT_STARTED delete row như R3; private NOT_STARTED remove key. Combined one status + context changes atomic. Structure save không overwrite learningState, progress không overwrite document.
6. P2034 conflict. P2002 receipt race rollback rồi lookup winner/hash replay; unrelated P2002 không fake success. Winner chưa visible = retryable 409. Không infinite retry/force revision. Max one internal retry chỉ khi đã chứng minh no committed result cho same key. Overflow Int → REVISION_LIMIT, no write.

Personal GET/progress đọc plan/state + global revision + shared statuses trong **một RepeatableRead snapshot**; không attach new revision vào old statuses từ independent reads. Course metadata resolve sau DB read với clear uncertainty. Không broad rewrite R3 read API để đạt R4.

### 4.4 Catalog races và availability

New canonical ref require current public lookup; retained exact refs được reorder/remove/save khi Course unavailable/retired, server compare locked saved refs, không client allowlist. Canonical re-add sau **committed** remove là new insert cần visibility lại; local unsaved Undo không vậy. Private definitions retained re-add independent Course.

Canonical status action known not-public sau successful lookup → **409 ITEM_UNAVAILABLE**, shared row retained; Course lookup outage → **503** dependency/UNVERIFIED, không reason ITEM_UNAVAILABLE. UI replace/remove cho409, retry lookup cho503. Private status/notes/context independent Course. No cached canonical body/private fallback giả current.

Không cross-service transaction: source có thể remove sau lookup; accepted means visible tại lookup, subsequent current read có thể tombstone. No Course DB lock/2PC/Kafka/content pin. Test snapshot race bằng controlled owner client unit/integration, không mutate official corpus chỉ để test.

### 4.5 Undo và recovery matrix

Undo **trước save** local bounded stack 50 actions/snapshots, coalesce typing. Restores exact document/title IDs, không undo persisted learning status. Save success new baseline clears old undo. No saved Undo endpoint/event store.

| Failure/edge | Required behavior |
|---|---|
| Two tabs same structure revision | Một success, một 409. Preserve base/draft; fetch remote; compare/reapply user-selected intent on new base/key. Không blind gửi full old doc với revision mới |
| Structure changed while progress pending | PLAN_REVISION_CONFLICT; reload membership; removed target không write từ stale intent. Note draft giữ để copy/reapply |
| Template tab changes shared status | Global progress conflict, refresh shared state; personal structural draft untouched |
| Response lost after commit | Exact-key replay, one revision/plan; fetch latest |
| Failure before commit | No receipt/delta, same-key retry |
| Archive concurrent edit/progress | ARCHIVED/409; draft kept; owner explicit restore then rebase, no auto restore |
| Branch switch/clear | Selection only; no status/notes/skip deletion; unresolved denominator null |
| Group/branch/candidate removal | Explicit preview cleanup/move descendants; atomic no dangling refs; last route removal prunes choice through user-confirmed proposal |
| Source retired/missing | Tombstone + exact ID; explicit remove/replacement, no nearest-title remap |
| Actor logout/change/late response | Expected actor BFF guard; request generation/scope ignores old result; clear old drafts/cache/channel immediately |
| Reload/close dirty | Navigation/beforeunload warning; no localStorage/sessionStorage private drafts; crash can lose unsaved work, no offline guarantee |

## 5. API contracts và summaries

Keep ApiResponse success/numeric HTTP code/message/data/trace_id; errors data:null and reason-prefix message like current roadmap service. Không đổi code thành string enum. Preserve trace, no private logs.

All Learning paths below qua Kong /learning prefix:

| Route | Input/data/rules |
|---|---|
| GET /api/my-roadmaps | status ACTIVE(default)/ARCHIVED, page≥1/pageSize1–50(default20); owned metadata list {entries,total,page,pageSize}, updatedAt DESC,id DESC; no descriptions/notes/N Course calls |
| POST /api/my-roadmaps/preview | Discriminated BLANK/CLONE{sourceRoadmapId,selectedChoices?}/LEGACY{source}; no writes; PersonalRoadmapPreview {mode,title,document,initialSelectedChoices,sourceRoadmapId?,sourceFingerprint?,warnings,unmapped?} |
| POST /api/my-roadmaps | commandId,title,mode; CLONE sourceRoadmapId,selectedChoices?,sourceFingerprint; LEGACY §7; server recomputes proposal, ACK 201 first/200 replay |
| GET /api/my-roadmaps/:id | PersonalRoadmapView {id,title,status,revision,sourceRoadmapId,document,createdAt,updatedAt,archivedAt,progress,summary,warnings,resolutions}; owned/no-store; Course outage still owned document + UNVERIFIED |
| PUT /api/my-roadmaps/:id | commandId,expectedRevision,title,document,originRequests?:[{placementId,roadmapId,sourcePlacementId}]; full structure CAS, learningState untouched. Retained origin/legacyImport compared unchanged hoặc server overwrites from stored source; new placement origin omitted from document, optional originRequests server-verified |
| POST /api/my-roadmaps/:id/archive or /restore | commandId,expectedRevision; ACK. Correct ACTIVE→ARCHIVED / reverse, new redundant command 409 ALREADY_ARCHIVED/ALREADY_ACTIVE; exact key replay |
| GET /api/my-roadmaps/:id/progress | PersonalProgressView below; archived read allowed |
| PUT /api/my-roadmaps/:id/progress | commandId,expectedPlanRevision,expectedProgressRevision,statusChange?:{placementId,status},cursorPlacementId?:string/null,choiceChanges?:map<string,string/null>,placementContext?:{placementId,skipped?,note?}; one real intent minimum, ACTIVE/saved membership |
| GET /api/my-roadmaps/:id/items/:placementId | PersonalItemView discriminated {kind:CANONICAL,ref,view:RoadmapItemView} / {kind:PRIVATE,ref,item:PersonalPrivateItem} / {kind:UNAVAILABLE,ref,reason}; Course outage503, not fake missing tombstone; foreign/not-member404, archived owned read allowed |
| GET /api/my-roadmaps/legacy-sources | Owned bounded metadata §7; declare static route before :id; no attempts/mastery |

`PersonalProgressView = {planId,planRevision,progressRevision,statuses,cursorPlacementId,selectedChoices,skippedPlacementIds,notes,evidenceType:'SELF_REPORTED',affectsMastery:false}`. Statuses keyed personal placementId, joined canonical ItemId/private ID internally. Effective view excludes removed context. Progress notes empty deletes key; choiceChanges patch only, no whole map overwrite.

Resolutions canonical metadata {itemId,state:AVAILABLE|UNAVAILABLE|UNVERIFIED,title?}; current title only owner public lookup; missing display ID if no title. Item bodies/resources loaded on click, no Premium lookup per node. Batch catalog once/request, no N owner calls/placement.

Summary unique selected-route ItemRefs, R3 REQUIRED/RECOMMENDED/OPTIONAL semantics. RequiredTotal=0 or unresolved required choice ⇒ percent null; skip not completed. Retained unavailable required Item remains denominator, unavailable count separately. `personalRoadmapProgressSummary(document,progress)` dedicated pure helper, no fake Roadmap casts.

`personalRoadmapNextPlacement(document,progress,resolutions)`: manual valid cursor remains despite unresolved branch/prerequisite; tombstone cursor returns plan-context warning, not fake working content link. Auto suggestions skip unavailable/completed/skipped/unselected; UNVERIFIED preserves structural navigation with warning. Empty/unresolved route suggests Add/Choose.

Errors: 400 INVALID_INPUT/INVALID_GRAPH/INVALID_REFERENCE; 401 auth; 403 inactive/origin; 404 PLAN_NOT_FOUND/placement absent; 409 REVISION_CONFLICT/PLAN_REVISION_CONFLICT/COMMAND_MISMATCH/ARCHIVED/SOURCE_CHANGED/ITEM_UNAVAILABLE/REVISION_LIMIT; 413 size; 503 owner/Auth/DB dependency. BFF actor-change/auth-refresh 409 distinct messages, không mistaken structural retry. No revision/receipt on error.

## 6. End-to-end UX, accessibility và visual boundary

Routes: /my-roadmaps list; /my-roadmaps/new?source=<canonicalRoadmapId>; /my-roadmaps/:uuid; /my-roadmaps/:uuid/items/:placementId. Query whitelist view=graph|sections,item=<placementId>, list status/page; no notes/title/private links/choices/draft URLs. Extend types return-intent exact paths/query grammar, preserve same-origin/open redirect/nesting limits. Clone CTA login return preview, không auto create.

List: auth/loading/active-empty/active/archived/error/404. Empty has blank/clone next action. One My Roadmaps navigation entry for all active roles in existing shared/account/dashboard navigation. Personal Continue only active with effective cursor; R3 template Continue/history API unchanged, not polymorphic replacement. Detail computes summary; list no expensive full graph join.

Editor state: base/draft/remote/pendingCommand/requestGeneration/actorId/planId; clean/dirty/saving/validation-error/network-unknown/conflict/archived. Disable structure edits while saving, freeze pending body/key. ACK then refresh; no optimistic false saved claim. Learning context has separate controller/dirty state; structure Undo không persisted status rollback.

409 compare stable IDs (add/remove/order/group/context/private edits/title/plan note); user selects remote baseline and reapply intent; removed/invalid targets require correction. No general auto merge/force overwrite. BroadcastChannel actor-scoped metadata {planId,kind,revision?}, no private text; dirty draft remains, channel only hint; focus/visibility refresh fallback.

Unsaved private preview local; saved reader/progress require saved membership. Clicking learning control for unsaved placement requires Save structure first, không implicit save. Drawer/full-page/back-forward preserve in-memory provider draft within personal route layout; reload warning. Public free core follows R2 when Learning unavailable; private has no guest fallback.

Controls: canonical picker/private form; move up/down/move group/importance/remove; group title/parent/order/removal preview; exact relation endpoints/type/reason; branch/choice/candidate edit/select/clear; plan note/placement learner note; Save/Undo/Discard/Archive/Restore. No drag-only interaction. Missing prerequisite/order warnings không disable Save. Replacement different ref no progress/context transfer.

Changed journeys verify 390px/1440px/200% zoom/light-dark; no form/list horizontal overflow; graph equivalent sections/list; focus after add/reorder/remove/Undo; label/inline error/describedby; dialog naming/trap/Escape/restore; live status không read private text; WCAG2.2 target minimum24px/spacing exception, reduced motion, non-color-only statuses. Axe zero serious/critical + manual keyboard/focus/touch. Reuse NexEdu Button/Form/ConfirmDialog/EmptyState/custom Dialog props; actual Dialog already has FocusTrap, still test composition.

Visual Agent owns appearance/layout/tokens. R4 produces typed data/actions/state and functional integration; không modify globals.css/theme/dashboard style or redesign navbar. Shared graph change only optional typed link/render callback if necessary, canonical regression mandatory; personal projection/component không cast fake canonical catalog hoặc rewrite RoadmapJourney/provider. Private cache actor/plan-scoped; clear on actor change. Parallel independent reads Promise.all; dynamic graph split only with actual bundle evidence, no library installs.

## 7. Voluntary legacy migration — bounded, nonblocking history

Supported local sources: GOAL_PERSONAL_PATH (owned GoalPlan.personalPath) and KNOWLEDGE_PATH (owned KnowledgeLearningPath.unitRefs). Preview reads Learning local JSON/metadata, no Course V1 body dependency. Old APIs/deep links/history remain, no source archive/update on import.

Preview source {kind,id}; result rows {legacyRefKey,title,legacyPath?,resolution:'UNMAPPED'} + sourceFingerprint relevant local snapshot/title/ref list/revision. No authoritative exact Unit/KnowledgeNode→canonical crosswalk exists in audited source; family-crosswalk is coverage history, not identity. **No title/alias auto mapping.**

Confirm mode LEGACY + source + sourceFingerprint + mappings[{legacyRefKey,canonicalItemId}] + includeHistoricalLinks[legacyRefKey] + title/commandId. User explicitly chooses canonical in picker. Server verifies owner/current source fingerprint/known keys/visible canonical IDs. Multiple old refs to same canonical coalesce one placement, preview clear and provenance retains keys. Preserve selected row order, personal groups.

Opt-in historical link creates PRIVATE only with validated exact existing legacy path. Missing/unsafe URL remains legacy-only/excluded, no fabricated path. No Course selectors/entitlement adapter; no status/attempt/mastery conversion. User-authored note copy only explicit checkbox and if local source actually contains field; default off. All-unmapped can create known empty blank; cancel no writes.

legacyImport metadata server derived (§3); no body/evidence/version registry. Create/import atomic plan+receipt; local source fingerprint recheck in transaction; stale source 409 preview again. Blank/clone proceed independently of unavailable historical source. Course V1 unavailable link truthful retained history issue, not general R4 dependency.

## 8. Implementation strategy — 8 work packages

All packages **future, unauthorized** in this planning task. After authorization use failing behavioral tests → minimal implementation → narrow checks → review; no auto commits. Each gate records actual commands/exit codes/skips/runtime source state and scope, not checkbox-only evidence.

| Package | Depends | Boundary/deliverable |
|---|---|---|
| WP01 Contracts/policies | R4 authorization | DTO/identity/validator/summary/next/hints/limits frozen for owner/Web |
| WP02 Aggregate/create/read | WP01 | 2 tables, receipt transaction, public resolver, blank/clone/preview/list/detail/Item |
| WP03 Structure/lifecycle | WP02 | Save CAS, graph edits/tombstones/origin, archive/restore, transport limits |
| WP04 Learner state | WP02 + WP03 mutation rules | Personal context/private status + shared status/global CAS/membership guards |
| WP05 Web BFF/draft/list | WP01/02; WP03 for live save | Auth return/origin/no-store, draft/recovery/Undo, list/creation |
| WP06 Composer/reader | WP03/04/05 | Functional graph/list/editor/drawer/full-page/Continue/a11y, visual integration |
| WP07 Legacy voluntary | WP02/03/05 | Local preview/user mapping/import, history preserved |
| WP08 Acceptance/review | WP01–07 | Real runtime/concurrency/E2E/MCP/50–200/regression/evidence/independent review |

Parallel: WP03 backend and WP05 pure frontend after contract freeze; WP04/WP07 work after mutation helper contract. WP06 typed presentation can prepare after WP01 but acceptance waits live APIs. One editor owns Prisma migration/schema/generated client; WP03 finalizes shared lock/receipt helper before WP04 integration. WP07 not block blank/clone development, still required R4 deliverable before exit. WP08 serial on normal runtime, no concurrent mutation of same stable identity/global revision.

### WP01 — Shared contract and policies

**Create:** packages/types/src/personal-roadmap.ts; packages/types/test/personal-roadmap.test.ts. **Modify:** src/index.ts export; no canonical behavior changes.

**Produces:** DTOs §3/5/7; personalPlacementId(ref), validatePersonalRoadmapDocument(unknown), personalRoadmapProgressSummary(document,progress), personalRoadmapNextPlacement(document,progress,resolutions), personalRoadmapWarnings(document,progress,resolutions). Validation result {errors:[{path,reason}],warnings:[{reason,placementId?,relatedId?}]}; availability from server, not speculation.

- [ ] Failing table tests: blank/null%, typed namespaces/duplicate refs; parent/membership/dangling/cycles; reverse-order warning; empty candidate route; branch/unique denominator/skip; missing-required denominator; bounds; unknown fields and keyed-map prototype pollution.
- [ ] Implement minimal DTO/parser/policies; distinct personal choice endpoints, no coverage fake fields.
- [ ] Run focused shared tests + canonical tests/typecheck §9.

**Acceptance/evidence:** contract/policy assertions and canonical regression PASS, exports compile; reviewer checks identity/order/progress/API consistency; downstream exact signatures no TBD.

### WP02 — Learning storage, receipts, blank/clone/read

**Modify:** services/learning-service/prisma/schema.prisma; src/roadmap/roadmap-progress.module.ts registration; course-roadmap-client.ts owner visibility/Item resolver. **Create:** prisma/migrations/<execution-timestamp>_personal_roadmaps/migration.sql; src/roadmap/personal-roadmap.service.ts/controller.ts/command.ts; test/roadmap/personal-roadmap.service.test.ts/controller.test.ts. Timestamp at authorized execution, not retroactive R1–R3 edits.

**Produces:** preview(userId,input), create(userId,input), list(userId,query), get(userId,planId), getItem(userId,planId,placementId); runPersonalCommand(actor,op,target,key,payload,mutation) narrow Learning receipt helper.

- [ ] Failing tests: all clone ID remaps/choices; blank; no core copies; draft-only/new-missing refs; foreign404; same-key duplicate create/replay/mismatch; source outage blank works/clone recoverable; owned state consistent snapshot.
- [ ] Additive migration/client after target preflight, no alter/drop/truncate old tables. Owner guards/envelope/read/public projection and receipt atomicity.
- [ ] Focused owner tests/typecheck; real PostgreSQL same-key parallel create; exact FK/index/unique/migration status verification.

**Acceptance/evidence:** real Kong blank/clone/read/list, one plan+receipt under duplicate, privacy isolation, source datasets unchanged, no mock-only concurrency claim. Course V2 availability issue keeps runtime gate pending, no target/ENV workaround.

### WP03 — Structure CAS/edit/lifecycle

**Modify:** WP02 owner/helpers/validator compatible fixes; services/learning-service/src/main.ts scoped JSON/error middleware; service package.json only explicit existing Express dependency if needed. **Create:** src/roadmap/personal-roadmap-structure.ts; test/roadmap/personal-roadmap-structure.test.ts.

**Produces:** save(userId,id,{commandId,expectedRevision,title,document,originRequests?}), archive/restore(actor,id,command); server-derived immutable origin and structural validation.

- [ ] Failing tests: reverse reorder warning save; stable IDs/move/remove-readd; retained unavailable ref save vs injected new ref reject; graph cleanup/no orphan; archive/restore preserves state; stale/race/receipt rollback/overflow.
- [ ] Implement single-record CAS, learningState untouched/global revision unchanged; route-specific body limit and envelope413.
- [ ] Run owner suite plus real simultaneous PUT/archive-save/restore races; invalid failure no receipt/revision delta.

**Acceptance/evidence:** no silent sort/force overwrite, lifecycle ownership, deterministic replay; reviewer audits lost update/lock order/retained-ref bypass.

### WP04 — Personal/shared learning state

**Create:** src/roadmap/personal-roadmap-progress.service.ts; test/roadmap/personal-roadmap-progress.service.test.ts. **Modify:** controller/module/command helper, no R3 contract changes.

**Produces:** getProgress(actor,id), updateProgress(actor,id,PersonalProgressUpdate); revision domains §4 and SELF_REPORTED view.

- [ ] Failing tests: template→personal→second personal shared status; private isolated; notes/skip separate; branch clear/state retention; remove-readd; stale/unsaved target; mixed invalid atomic; consistent snapshot.
- [ ] Implement global-first lock/plan guard/CAS/canonical upsert or private JSON/context/receipt transaction; private/context independent Course.
- [ ] Run R3 owner regressions + real template/personal global conflict và first-write revision0 upsert race, structure/membership race, same-key progress replay and rollback; owner outage503 khác known unavailable409.

**Acceptance/evidence:** DB state/revision assertions after races, template cursor/history unchanged, no mastery/enrollment/certificate/commerce/event delta or private leak.

### WP05 — BFF, draft recovery, list/creation

**Create under apps/web-client/src:** app/api/my-roadmaps/route.ts, preview/route.ts, [id]/route.ts, [id]/{progress,archive,restore}/route.ts, [id]/items/[placementId]/route.ts, legacy-sources/route.ts; app/my-roadmaps/{page,loading,layout}.tsx and new/page.tsx; components/roadmap/personal/{personal-client,personal-draft-state}.ts, personal-draft-state.test.ts, personal-draft-provider.tsx, personal-roadmap-list.tsx, personal-roadmap-create.tsx.

**Modify:** packages/types/src/return-intent.ts and tests; narrow existing navigation link coordinated visual Agent.

**Produces:** actor-bound transport; draft effects refresh/save/retryExactCommand/compareRemote/reapplyIntent/undo/discard; ACK separate state refresh.

- [ ] Failing tests: dirty retention/late actor/stale ACK/exact retry/new key; Undo IDs; return intent unsafe query/open redirect; wrong Origin/JSON/body size/auth state changes.
- [ ] BFF callApi expected actor/no-store. Browser mutations require JSON and matching Origin; reject cross-site Sec-Fetch-Site or missing Origin with403. Direct bearer Kong API unaffected; BFF E2E requests supply Origin. No unrelated legacy BFF middleware rewrite.
- [ ] Implement preview/list/new/auth return states, actor-cleared provider/cache/channel; source-changed preview keeps user title; no private URL/storage.
- [ ] Focused state/return tests/Web tsc/changed-file ESLint + real BFF→Kong blank/clone recovery.

**Acceptance/evidence:** no duplicate create, no data leak/account race, exact error handling, state tests and browser/API observations; no visual redesign needed.

### WP06 — Composer/reader/Continue/accessibility

**Create under Web:** app/my-roadmaps/[id]/page.tsx, [id]/items/[placementId]/page.tsx; personal components personal-roadmap-editor.tsx, personal-roadmap-reader.tsx, personal-item-picker.tsx, personal-item-form.tsx, personal-group-form.tsx, personal-choice-form.tsx, personal-relation-form.tsx, personal-recovery.tsx, personal-progress-controls.tsx, personal-continue.tsx; lib/schemas/personal-roadmap.ts.

**Modify narrowly:** canonical clone CTA, shared ItemContent reuse, dashboard personal Continue append, optional graph callbacks only if required. Single editor per shared visual file.

- [ ] Maintained failing tests tests/e2e/personal-roadmap.spec.ts: clone/blank/cross-template/private; group/relation/choice/edit/order warning; keyboard/Undo; reader/progress; archive/restore; network/409 reapply/actor swap/unavailable/empty.
- [ ] Implement §6 functional controls, saved-membership guard, plain-text/link handling, drawer/full page in-memory route layout state.
- [ ] Playwright MCP mobile/desktop/zoom/themes/keyboard/focus/reduced-motion/Axe; maintained reload/persistence tests; canonical E2E after shared change.

**Acceptance/evidence:** complete workflows without mouse/desktop dependence, stable IDs/summary/resume, conflict recovery, no canonical writes or style overhaul; source and live flow reviewed.

### WP07 — Legacy preview/import

**Create:** Learning src/roadmap/personal-roadmap-legacy.ts and test/roadmap/personal-roadmap-legacy.test.ts; Web personal-legacy-import.tsx. **Modify:** personal DTO/service/controller/BFF/creation, not legacy writes/schema.

**Produces:** listLegacySources(actor,query), previewLegacy(actor,source), createFromLegacy(actor,input) §7.

- [ ] Failing tests: foreign/malformed source; no heuristic; coalesce mapping; unsafe path excluded; stale fingerprint/cancel no write/same-key one plan/known zero included.
- [ ] Implement local exact preview/user mapping/links/provenance/transaction source guard; no Course V1 body or evidence conversion.
- [ ] Owner/unit + bounded real fixture import, before/after source/event/review fingerprints, history API/deep-link smoke where available.

**Acceptance/evidence:** included/excluded clear, PRIVATE new plan, exact source rows unchanged; V1 unavailable link truthful separate limitation; independent review voluntary/history boundary.

### WP08 — Integrated technical acceptance/review

**Create/maintain:** tests/integration/personal-roadmap-runtime.test.ts opt-in R4_RUNTIME_TEST=true; tests/e2e/personal-roadmap.spec.ts. Extend existing architecture checks only for demonstrated authored bypass risk; no new harness/stack/browser runner.

- [ ] Authorized implementation-start bounded fingerprints: canonical draft/published; legacy Learning paths/GoalPlans/events/review attempts; Course V2 immutable versions/pins; payment/enrollment/evidence/certificate invariants. Existing history-check.mjs lacks full scope: bounded read-only hashes with task-start baseline, never overwrite history-before.json or equate historical hash with new baseline.
- [ ] Real Kong/Neon/true two-session races, normal runtime, targeted development fixtures/accounts, 50/200 size/browser gates §9. Clean only task-owned fixture rows/receipts/plans, retain stable account pre-existing state; no global reset.
- [ ] Independent source/contract/evidence review, resolve critical/high/material findings, rerun affected checks; no human/settlement/effectiveness claims.
- [ ] Report technical exit proposal; only separate authority update authorization changes Master R4 closure, no auto R5/commit/deploy.

**Acceptance/evidence:** matrix satisfied, additive migration status/no unintended history delta, cleanup, no material core defect; only then MY ROADMAP TECHNICAL PASS. Human usefulness/effectiveness/WTP/capacity remain HUMAN VALIDATION PENDING.

## 9. Verification matrix và future commands

| Gate/packages | Unit/policy | Real API/DB | E2E/MCP |
|---|---|---|---|
| Ref/visibility WP01–02 | Typed prefix/duplicates/cycle/owner/parser | Cross-template visible valid; internal draft-only/new missing reject; foreign private404 | Picker/current body/no core copy |
| Create WP02/05 | Clone remap/empty/null% | Parallel same-key one plan/receipt, mismatch409, lost response replay | Login→preview no auto-create, reload/next action |
| Structure WP03/06 | Graph cleanup/reverse order warning/cycle hard | Two CAS one increment; invalid rollback; archive/save race | Keyboard/group/remove/Undo/reapply/order reload |
| Learning WP04/06 | Private/shared/context/denominator | Template-personal global conflict; membership race; mixed atomic; same-key replay | Branch switch/remove-readd/manual cursor/isolated notes |
| Source/outage WP02–06 | Tombstone/UNVERIFIED/allowlist | Snapshot/removal race; timeout503; no internal body | Clone SOURCE_CHANGED, unavailable replace, free core fallback |
| Security WP02/05–07 | Unknown owner/fields/prototype/URL | Guest/inactive/foreign/forged identity ignored by Kong; expected actor/origin403/size413 | A→B late result/cache/storage/URL/channel isolation; all own roles |
| Legacy WP07 | Mapping/coalesce/path/fingerprint | Only new rows, source/event/evidence same hashes | Cancel/unmapped/opt-in/history no entitlement |
| Size/a11y WP06/08 | 50/200 typed fixtures | CRUD/read/progress/save no crash/truncation; record latency/errors/payload | 390/1440/200%/theme, keyboard/focus/touch/reduced motion, Axe zero serious/critical; graph/list/collapse/resume |
| Regression WP08 | Canonical type/editorial/seed/R3 owner/state | R1 snapshot/read/permissions + R3/gateway; historical invariants | Maintained canonical experience/learner/Admin relevant workflows |
| Rollback WP08 | Previous code additive compatibility | No destructive down migration/shared history deletion | Hide entry, canonical template still usable, retained personal rows |

R4 size gates functional + measured smoke observations. **R7 full timing contract remains R7**: 3×30 warm ≤2s, cold ≤5s, local click≤200ms. Không claim R7 PASS, lower gate or production SLA. Record R4 detail/save/progress/Item-open/render latency at50/200; timeout/N+1/remains truncated core fail must remediate.

Future narrow commands, **not run in this planning task**:

```powershell
pnpm exec vitest run packages/types/test/personal-roadmap.test.ts packages/types/test/roadmap.test.ts packages/types/test/roadmap-return-intent.test.ts
pnpm --filter @lms/types build
pnpm exec vitest run services/learning-service/test/roadmap apps/web-client/src/components/roadmap/personal/personal-draft-state.test.ts apps/web-client/src/components/roadmap/learner-state.test.ts
pnpm exec vitest run services/course-service/test/roadmap tests/seed/roadmap-catalog.test.ts
pnpm exec vitest run tests/architecture/service-database-isolation.test.ts tests/architecture/return-intent.test.ts tests/architecture/kafka-contracts.test.ts
pnpm --filter @lms/types exec tsc --noEmit
pnpm --filter @lms/learning-service exec tsc --noEmit
pnpm --filter web-client exec tsc --noEmit
$env:R4_RUNTIME_TEST='true'
$env:R3_RUNTIME_TEST='true'
$env:RUN_SERVICE_SMOKE='true'
pnpm exec vitest run --config vitest.smoke.config.ts tests/integration/personal-roadmap-runtime.test.ts tests/integration/roadmap-learner-runtime.test.ts tests/integration/gateway-smoke.test.ts --maxWorkers=1
$env:ROADMAP_RUNTIME_TEST='true'
pnpm exec vitest run --config vitest.smoke.config.ts tests/integration/roadmap-centric-runtime.test.ts --maxWorkers=1 -t 'serves shared core|rejects unauthenticated|uses stable shared progress'
$env:E2E_SKIP_SEED='true'
pnpm exec playwright test --config tests/e2e/playwright.config.ts personal-roadmap.spec.ts roadmap-learner.spec.ts roadmap-experience.spec.ts roadmap-centric.spec.ts --retries=0 --grep-invert 'Admin form retains'
```

Owner existing Vitest config nếu module aliases cần, no extra harness. Shared types build sau pure tests và trước owner/Web imports vì @lms/types exports dist; tsc --noEmit không cập nhật runtime exports. WP02 generate client after additive migration authorization before owner compile; planning không generate/build. Changed-file ESLint normal Web config, no global formatting refactor.

Preflight source flags/URLs/development target normal services/Kong/Neon, credentials existing reusable ENV, no log/commit. Opt-in disabled suites **SKIPPED, không PASS**. Commands lọc R1 editorial mutation scenarios: existing canonical runtime CRUD test publish/restore seed, Admin E2E invalid/CAS test cũng ghi draft; không chạy các case đó trong unchanged-Course R4 runtime regression. Editorial owner unit/controller tests source contract vẫn cần chạy; nếu R4 thực sự chạm Course editorial source mới cần separately scoped mutation/restore evidence, không thuộc design này. R3 tests mutate stable learner progress: bounded task-start owner snapshot then restore through owner APIs/current revisions, not reset DB. Scenario users/50–200 fixtures labeled technical, cleaned riêng; no official corpus mutation. E2E_SKIP_SEED=true prevents actual default global-setup reset.

Evidence mỗi WP: source state including dirty baseline; exact commands/flags/exit/pass/fail/skips; owner target label sans credentials; fixture/payload size; DB race/revision/invariant result; browser observations/traces where needed; open limits/cleanup/review. No automatic recap/disposable docs. Mocks/source/historical checkpoint never become fresh runtime/human PASS.

## 10. Risks, trade-offs, rollout/rollback

| Risk | Severity | Mitigation / remaining boundary |
|---|---|---|
| Global progress contention | Medium | Reuse R3; separate structure CAS; user refresh/retry. Không per-Item CAS redesign; verify multi-tab UX |
| Full-document conflicts | Medium | Explicit Save/base-draft-remote/diff/reapply/250KB; no CRDT/auto merge |
| Canonical TOCTOU | Medium | Current owner lookup then current/tombstone read; no 2PC/version pin |
| Private leak/CSRF/account/cache race | High | Owned guards/origin/no-store/clear scoped data; real runtime/browser security gate |
| Canonical graph coupling/visual work overlap | Medium | Dedicated typed personal projection/small callbacks, one shared-file editor, canonical regressions |
| Context loss/hijack on re-add | High | Typed deterministic IDs/retained definitions/context; same-ref restoration explicit, different replacement no transfer |
| No exact legacy crosswalk | Medium | Explicit user mapping/optional history links; no guesses/evidence conversion; V1 recovery not prerequisite |
| Course V2 53000/Web down | Medium | Fresh evidence limit; recheck normal runtime before acceptance; if persists blocker correct owner, no ENV/target swap |
| Receipt/private definition growth | Low–medium | Compact ACK, bounded doc, lifetime retention; future deletion policy separate |
| Master stale wording | Low | §0/4/R4/current source; no Item versions/parallel direction |
| Course/commerce/evidence history regression | High | No migration/write there, bounded fingerprints/invariant tests; real money/SMTP/V1 delivery separately unvalidated |

Authorized development sequence: additive migration → owner API → BFF → functional entry → technical gates. Không public rollout/support promotion. Rollback code hides/disables new routes/entry while retaining additive tables/receipts/private data; no destructive down migration or shared canonical progress deletion. Statuses learned in personal remain valid R3 self-report after rollback. No new secret/DB/machine setting.

**PO decisions:** không bắt buộc product policy/scope decision còn mở. Safety bounds, one-ref-per-plan, pre-save Undo, same-ref context retention, explicit legacy mapping/no pin are technical defaults with stated trade-offs. Implementation authorization riêng vẫn bắt buộc. Không yêu cầu PO đóng vai learner/reviewer; human effectiveness/usefulness/capacity/WTP HUMAN VALIDATION PENDING.

## 11. Independent review và readiness

Reviewer `/root/r4_review`, read-only authority/source/schema/contract audit; full-document review trước final checkpoint, no implementation/runtime PASS claims.

Pre-draft findings resolved: separate revisions; no legacy GoalPlan extension; personal validator permits reorder/missing prerequisites; public visibility projection; compact receipts; unsaved Undo only; no global prerequisite union; explicit unique-ref/context restoration/archive policy.

Review focus: consistent state/revision snapshots; membership/CAS/lock races; source visibility/new vs retained refs; typed stable IDs/privacy; exact-key replay/op/actor; archive/progress; clone choices remap; optional legacy/history; UI error recovery/body/origin/return intents; unchanged R1–R3/Course V2/phase authorization.

**Full-plan independent review completed 2026-10-11: no remaining material findings.** Hai findings thực tế đã sửa:

1. First-write global progress row chưa tồn tại: transaction upsert revision0 rồi CAS, exact true-concurrency test một commit/một409/one state row revision1 (§4.3, WP04).
2. Known unavailable canonical Item trả409 ITEM_UNAVAILABLE; dependency lookup outage trả503/UNVERIFIED, UI correction khác retry (§4.4/5).

Reviewer body-parser assumption được kiểm lại bằng installed Nest11.1.26 source và rút finding: parser đăng ký tại init/listen. Plan ghi ordering đúng và wrapper tên riêng để không vô tình disable default parser (§3.5). Self-review thêm preview-ID remap/fingerprint-before-UUID, originRequests whitelist, state byte bounds/private definition retention và exclude canonical-mutation regression cases. Reviewer đọc lại current document và xác nhận không material gap. Đây là review kiến trúc/plan, không runtime acceptance.

- [x] Problem/non-goals/owners/model/API/concurrency/UX/legacy decisions mapped to packages/tests.
- [x] R3 CLOSED dependency; history/ENV/six services/Course V2 preserved; V1 not inferred blocker.
- [x] Eight packages with interfaces/files/dependencies/deliverables/acceptance/evidence and real-runtime gates.
- [x] Full-plan independent review material findings resolved; final consistency verified.

**Kết luận: R4 READY FOR IMPLEMENTATION — architecture/plan có thể handoff theo 8 work packages. R4 vẫn PLANNED/NOT AUTHORIZED.** Fresh Course V2/Web availability và toàn bộ technical gates phải PASS khi triển khai; không claim implementation, migration, seed/reset, source/runtime/ENV change, commit, merge hoặc deploy trong task planning này.
