> **HISTORICAL AUDIT / REGISTER ONLY - final reconciliation 2026-10-10.**
> Current product direction, phase dependencies and next work package are defined only in [NexEdu Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md). Old authority/status/model/backlog statements below describe their dated scope; do not resume them. Historical technical findings, acceptance limitations and closure evidence are preserved.

# Knowledge domain/database/API audit

**Hiệu lực thiết kế:** source/DB observations của audit này được giữ theo ngày; đề xuất Unit nhỏ/compatibility trong record trước không phải target hiện hành. [Blueprint](KNOWLEDGE-FOUNDATION-BLUEPRINT.md) và [PO Unit Granularity audit](UNIT-GRANULARITY-AUDIT.md) chốt Unit học phần đủ lớn, đúng bốn tầng, không thêm Node cho nội dung vi mô.

Ngày audit: 2026-10-09. Source-first, read-only audit cho Master Knowledge Foundation Reconciliation Plan. Có đọc aggregate catalog và metadata migration của Course development DB trong transaction READ ONLY; chưa kiểm toàn bộ schema deployed, API/runtime behavior, hoặc content records. Không migration, seed, test, build, service/data mutation.

## Kết luận

Course Service hiện sở hữu Goal Pack/PackVersion/LearningUnit, structured claim requirements, source references, version/lifecycle và Admin Foundation workflow. Learning Service gọi Course lấy exact snapshot; Learning sở hữu goal pin, learner evidence/state, progression và personal path. Các nền này nên được giữ.

Khoảng trống chính so với chỉ đạo PO: chưa có canonical knowledge graph Role → Skill → Module → Unit. Thay vào đó có các domain song song: CourseSkill/framework, `GoalLearningPackVersion` với JSON `targetClaims`/`requirements`/`prerequisites`, `LearningUnit` với `conceptKey`/`prerequisiteKeys`, cùng LearningPath/manifests. Quan hệ dùng local key/string/JSON nhiều hơn canonical ID và typed edge. Unit chỉ có scalar FK tùy chọn tới một Course/CourseVersion/LessonVersion, không biểu diễn đầy đủ mapping nhiều-nhiều với resources.

Đề xuất là mở rộng domain, không thay owner boundaries: Course giữ canonical catalog, semantic graph, content, source/provenance, authoring/review/publish; Learning tiếp tục giữ personal state/path/evidence và pin graph/content snapshot; resource/entitlement owner tiếp tục quyết định access. Graph phải tổng quát (nodes và typed edges), không thành cây cứng. Chỉ quan hệ prerequisite/progression cần DAG/cycle validation; các mapping/explains/alternative edges không nên bị ép vào cây.

PO direction được reconcile với roadmap: canonical FREE Unit content là trách nhiệm NexEdu/Admin/Curator; Creator resources là bổ sung, có attribution và exact relation, mapping nhiều-nhiều; AI không quyết correctness, publish, adoption hoặc mastery. Creator content không thành canonical knowledge chỉ do label/keyword trùng nhau.

**Blueprint authority clarification:** PO yêu cầu `KNOWLEDGE-FOUNDATION-BLUEPRINT.md` làm đầu ra cuối. Existing source/schema và database records chỉ là references để hiểu semantics, history, constraints và migration risk; target design không phải preserve/compatibility exercise và có thể merge, bỏ hoặc redesign mô hình hiện hành. Các backfill/dual-read/cutover bước dưới đây chỉ là candidate migration options trong audit, không phải deliverables bắt buộc của blueprint.

## Authority / evidence age

| Evidence | Date/status | Interpretation |
|---|---|---|
| SOURCE: checkout source/schema | Đọc 2026-10-09 | Chuẩn hiện hành cho contract code. Fresh DB evidence bên dưới chỉ kiểm aggregate catalog/migration metadata, không xác nhận toàn bộ deployed schema/API contract. |
| SOURCE: Master Product Roadmap | Updated 2026-10-09; §1, §2, §4, §7 | Current product direction/status. M1–M5 CLOSED theo giới hạn; M6 implementation authorized/in progress; M7–M9 chưa mở. M6 nêu graph-like `domain/topic → module → lesson/Unit → practice/explanation/source`, Creator resources optional, Admin vận hành lifecycle qua UI/API; không mở service/AI/framework mới. |
| HISTORICAL/CLOSURE: M2 | CLOSED 2026-10-01; reference reconciliation 2026-10-04 | O1–O4 v6 supported-live đầu tiên; không claim VERIFIED/mastery, independent/expert verification hoặc SLA. Admin author/review/publish/correction/lifecycle đã được technical acceptance. Không reopen M2. |
| HISTORICAL/CLOSURE: M3 | CLOSED 2026-10-02; §§14,17 | Journey, snapshots, exact mapping/resource discovery và evidence policy đã nghiệm thu trong giới hạn. Không reopen M3. |
| ADR-014 | Accepted 2026-09-07 | Retrieval ở Learning; deterministic grading, versioned attempts, attempts là evidence producer. |
| ADR-015 | Accepted 2026-09-07 | Claim-level deterministic knowledge projection; Course definition → Learning snapshot; self-report placement only; không AI/vector/knowledge tracing. |
| ADR-018 | Accepted 2026-09-20; migrated boundary 2026-10-02 | Draft assistance proposal tách khỏi Unit; reviewed source, Creator review/apply vào DRAFT; publish tách riêng; default-off/provider evaluation deferred. |

Roadmap hiện hành thắng các đoạn “chưa authorize” lịch sử ở M2/M3. Báo cáo này là audit thiết kế; không tự authorize thêm M6 scope.

### Fresh runtime: Course development database, 2026-10-09; SQL `now() AT TIME ZONE 'UTC'` returned `2026-10-09 03:22:22.528`

Resolved Course target with `scripts/lib/development-targets.mjs`; connected to expected Neon development project/branch/endpoint and confirmed `neondb/public`. Queried only aggregates/catalog metadata inside `BEGIN READ ONLY`, with statement timeout. No learner data or content body was read. Prisma migration history reports M2 Foundation, M4 contribution metadata, and M6 platform path/product simplification migrations finished and not rolled back.

| Catalog | Packs | Versions/status | Units | Notes |
|---|---:|---|---:|---|
| Foundation | 4 | 13: 3 PUBLISHED, 5 RETIRED, 4 WITHDRAWN, 1 DRAFT | 73 | 13 distinct pack versions; 0 Unit Course/CourseVersion/LessonVersion mappings; all units have nonempty source refs. |
| Non-Foundation | 26 | 39: 14 PUBLISHED, 13 RETIRED, 12 DRAFT | 51 | 27 versions contain Units; 12 version rows have none. 42 Unit rows each have Course and CourseVersion, 39 have LessonVersion; all units have nonempty source refs. |

Current Foundation content includes `GOAL_PUBLIC_WEB_API_FOUNDATION` v6 PUBLISHED, `JAVA_BACKEND_FOUNDATION` v2 PUBLISHED, `M3_LIFECYCLE_ACCEPTANCE` v1/v2 WITHDRAWN and v3 DRAFT, and `M6_BACKEND_DATA_ACCESS_CORRECTIONS` v2 PUBLISHED (v1 WITHDRAWN). Four Foundation `conceptKey`s occur in both GOAL_PUBLIC_WEB_API_FOUNDATION and M3_LIFECYCLE_ACCEPTANCE: `WEB_HTTP_EXCHANGE`, `WEB_API_STATES`, `REQUEST_RACE`, `WEB_REQUEST_RECOVERY`. These are collision/possible clone candidates, not proof of duplicate concepts; retain distinct version/history until reviewed mapping is approved. Unit keys are unique within each observed version, JSON prerequisite/source arrays have valid shape, and all observed Foundation version rows have sources. These aggregate checks do not validate source rights/correctness, prerequisite references/cycles, requirement integrity, graph semantics or runtime API responses.

The DB is later than historical M2 §7/closure summary, which records a recovery export of six versions/23 units for the then-current public Web pack. Current DB has that same pack at six versions but 23+ further Foundation Units in other packs, including M6 data corrections. Treat the historical count as M2 scope/date evidence, not a current global catalog count. DB aggregate is fresh runtime evidence, but not a source-control comparison or independent content review.

## Current domain and ownership

### Course / Knowledge

- `GoalLearningPack`: key, owner, `isFoundation`; `GoalLearningPackVersion`: goal, version/status, JSON target claims/requirements/prerequisites/source references, internal review/lifecycle JSON, replacement/withdrawal, publication time. `LearningUnit`: version-scoped instructional content, `conceptKey`, JSON prerequisite/source/assessment/practice, freshness, optional Course/Version/LessonVersion scalar FK. Đây là versioned content catalog, chưa là normalized graph. [schema.prisma](../../../services/course-service/prisma/schema.prisma:848)
- Unit content đã có summary, mental model, examples, counterexamples, misconceptions, tradeoffs, cues, assessment blueprint, worked example, practice items. Nội dung phong phú không giải quyết semantic identity/typed relation. [schema.prisma](../../../services/course-service/prisma/schema.prisma:900)
- Admin Foundation có routes cho list/detail/create/review/lifecycle/export/publish; Creator Goal Pack có route riêng. Source hiện reuse engine/governance; target blueprint được tự do redesign theo direction. [goal-pack.controller.ts](../../../services/course-service/src/goal-pack/goal-pack.controller.ts:1334), [goal-pack.controller.ts](../../../services/course-service/src/goal-pack/goal-pack.controller.ts:1391), [goal-pack.controller.ts](../../../services/course-service/src/goal-pack/goal-pack.controller.ts:1502), [goal-pack.controller.ts](../../../services/course-service/src/goal-pack/goal-pack.controller.ts:1768), [goal-pack.controller.ts](../../../services/course-service/src/goal-pack/goal-pack.controller.ts:1819)
- Publish path kiểm source/use basis/attribution, readiness và review; contribution publication có guard riêng. [goal-pack.controller.ts](../../../services/course-service/src/goal-pack/goal-pack.controller.ts:1866), [contribution-publication.ts](../../../services/course-service/src/goal-pack/contribution-publication.ts:20)
- `CourseSkill`, version mapping và `LearningPathVersionItem`/manifests là typed catalog song song; có thể cung cấp analogues cho Skill/Module nhưng hiện chưa thấy canonical FK/link tới Foundation claims/Units. [schema.prisma](../../../services/course-service/prisma/schema.prisma:497), [schema.prisma](../../../services/course-service/prisma/schema.prisma:781)
- Canonical corpus nằm source-controlled TS; `canonical.ts` upsert pack/version/units, tạo targetClaims và prerequisite mappings. Đây là source/recovery evidence, không phải ràng buộc cho target design. [canonical-content.ts](../../../scripts/seed/canonical-content.ts:1), [canonical.ts](../../../scripts/seed/canonical.ts:50), [canonical.ts](../../../scripts/seed/canonical.ts:100), [canonical.ts](../../../scripts/seed/canonical.ts:500)

### Learning and Creator resource interaction

- `KnowledgeRequirement` gắn `claimKey`, description, criteria/evidence source/verification; `projectKnowledgeState` deterministic. Claim remains assessment/evidence predicate, not a fifth graph node type. [knowledge-state.ts](../../../packages/types/src/knowledge-state.ts:1), [knowledge-state.ts](../../../packages/types/src/knowledge-state.ts:15), [knowledge-state.ts](../../../packages/types/src/knowledge-state.ts:109)
- Learning `goal-journey.service` lấy exact Course snapshot, map requirement và build path trên scoped Units/claims; `knowledge-state.service` dùng pinned requirements cùng evidence để tính state/fingerprint/revision. Giữ API owner boundary, không đọc Course DB trực tiếp. [goal-journey.service.ts](../../../services/learning-service/src/foundation/goal-journey.service.ts:175), [goal-journey.service.ts](../../../services/learning-service/src/foundation/goal-journey.service.ts:223), [goal-journey.service.ts](../../../services/learning-service/src/foundation/goal-journey.service.ts:246), [knowledge-state.service.ts](../../../services/learning-service/src/foundation/knowledge-state.service.ts:107), [knowledge-state.service.ts](../../../services/learning-service/src/foundation/knowledge-state.service.ts:285)
- Selected Unit prerequisite closure hiện dựa `prerequisiteKeys`; expansion cần validate dangling refs/cycles và deterministic closure trước publish. [goal-journey.ts](../../../packages/types/src/goal-journey.ts:212)
- Personal Path là overlay do Learning sở hữu; không dùng graph chuẩn làm learner state. Learner có thể sửa personal ordering/selection mà không mutate shared nodes/edges. [personal-path.service.ts](../../../services/learning-service/src/foundation/personal-path.service.ts:229), [personal-path.service.ts](../../../services/learning-service/src/foundation/personal-path.service.ts:432)
- Resource discovery hiện có Unit/Pack/Course/Technology/Discussion, exact version key, claim/unit/concept keys, access/relevance/role và deterministic ranking/grouping. Mappings hiện không phải equivalence/mastery authority. Đây là source behavior cần cân nhắc trong blueprint, không ràng buộc target mapping. [goal-resource-discovery.ts](../../../packages/types/src/goal-resource-discovery.ts:7), [goal-resource-discovery.ts](../../../packages/types/src/goal-resource-discovery.ts:13), [goal-resource-discovery.ts](../../../packages/types/src/goal-resource-discovery.ts:67), [goal-resource-discovery.ts](../../../packages/types/src/goal-resource-discovery.ts:194)

## Schema, migrations, provenance and gaps

1. Pack → PackVersion → Unit là versioned content hierarchy; target claims, requirements, prerequisites và source lineage còn nằm JSON. Course schema không có canonical KnowledgeNode/typed relation/membership/mapping registry.
2. `conceptKey` không enforce global identity/FK. JSON edge/requirements không có relational referential integrity, canonical alias/merge/redirect, graph-wide duplicate/dangling/cycle constraints. Same title/key không đủ chứng minh cùng năng lực.
3. Unit’s Course/Version/Lesson references là nullable scalar columns, nên không diễn tả N:N exact mappings. Resource candidates có thể đến qua Course API; Creator resources nằm trong versioned content nhưng chưa thành relation rows tới semantic graph.
4. CourseSkill framework/path catalog song song với Foundation model; tạo một taxonomy thứ hai sẽ duplicate. Xác định canonical owner/IDs và explicit mapping strategy.
5. Lifecycle fields có status, publish timestamp, internal review JSON, lifecycle event JSON, replacement FK. Fresh Prisma migration metadata xác nhận các migration M2/M4/M6 được nêu dưới đây đã finished trên Course development DB; chưa so sánh toàn bộ deployed schema với Prisma models/migration SQL. [M2 migration](../../../services/course-service/prisma/migrations/20260930090000_m2_knowledge_foundation/migration.sql), [M4 migration](../../../services/course-service/prisma/migrations/20261003103000_m4_contribution_metadata/migration.sql), [M6 path migration](../../../services/course-service/prisma/migrations/20261007103000_platform_learning_path_catalog/migration.sql)
6. Provenance hiện có source refs/attribution/use basis, freshness, review/lifecycle actors, contribution metadata và exact resource version. Chưa thấy normalized end-to-end lineage nối node/claim → source/revision → review decision → published snapshot → resource mapping → affected learner evidence. Không coi JSON flags là đầy đủ lineage.
7. `goalId` string và claim/concept keys local khiến duplicate/near-duplicate concepts không thể adjudicate bằng schema. Cần report collision/alias candidates, nhưng không auto-merge.

## Reuse/expand design

1. Định nghĩa stable `nodeId`, typed node kinds `ROLE`, `SKILL`, `MODULE`, `UNIT`, authority/owner/scope/canonical key/version/status. Giữ claim làm assessment/evidence predicate theo ADR-015, không thêm claim thành node kind. Typed edge có ID, source/target, relation type, revision, provenance, review/publish state. Graph tổng quát; prerequisite/progression subgraph phải DAG.
2. Map hiện có: CourseSkill → Skill qua framework/version identity; LearningPath/manifest module → Module; Goal Pack/Version → learning scope/topic; LearningUnit → Unit; requirement claimKey vẫn là evidence contract, được map rõ tới node/assessment scope. Không bắt mọi content thành global canonical node.
3. Candidate migration design (không phải deliverable đã chốt): versioned N:N resource mapping cho node, resource kind/ID/exact version, relation type, owner/rights/access, provenance/review. Foundation canonical Unit body miễn phí; Creator Course/media optional/additive. Mapping không cấp entitlement hay private media access.
4. Đây là blueprint target, không bị giới hạn bởi compatibility với schema hiện hành. Các field/API hiện có là nguồn semantics/history cần tham chiếu; blueprint có thể merge, bỏ hoặc redesign chúng. Nếu implementation chọn migration path, cần contract/migration riêng và giữ `ApiResponse<T>` cùng các invariant ADR cho đến khi được reconcile.
5. Inventory sâu hơn có thể thực hiện ở giai đoạn implementation được authorize: counts/shape, duplicate IDs/keys, dangling prereq/claim, cycles, conflicting ownership/source/publish, multiple resources. Chỉ phân loại ứng viên; phân biệt true duplicate với alternate explanation hoặc same word.
6. Đây là một candidate migration option, không phải target constraint: backfill mapping từ stable record IDs/content với rationale/provenance; ambiguous/low-confidence items chờ Curator; shadow validation trước cutover. Không synthesise reviewed truth từ label similarity.
7. Nếu chọn compatibility migration, compare graph projection với legacy behavior trên O1–O4 v6 và active/retired/withdrawn + Creator contribution: version/access, ordering/closure, source, claims, resource grouping. Yêu cầu zero unexplained drift; active snapshots/evidence không đổi.
8. Target governance: Admin/Curator author graph draft, review exact revision/source, validate dangling/cycles, preview affected content/paths/mappings rồi publish immutable version. Creator mapping vẫn contribution/review; không bulk promote corpus.
9. Candidate rollout option: staged cutover sau compatibility acceptance, nếu cần giữ old snapshots/clients. Chọn migration/reconciliation semantics theo blueprint; không sửa learner evidence in place hoặc xóa lịch sử cần audit.

## Governance rules

- NexEdu/Admin/Curator là owner canonical Foundation FREE. Current source primarily Admin routes; Curator persona/permission semantics cần chốt trong existing authz model trước khi tạo role mới.
- Creator resources supplementary, attributed and relation-specific; exact mapping many-to-many possible. Platform alone promotes contribution to Foundation. Matching label never makes requirements/coverage/mastery equivalent.
- AI may propose allowlisted DRAFT content against server-pinned sources, with human review/apply. It may not create/adjudicate canonical graph edges, correctness, publish, adoption, assessment requirements, mastery or evidence. ADR-018 already keeps proposal separate and publish explicit.
- Distinguish relation meanings: prerequisite, aligns-to, explains, practices, alternative-resource, supports. Only explicit reviewed relation confers that relation; no semantic similarity shortcut.
- Published content/graph snapshots immutable. Correction/withdraw/replacement preserve old pins/history and require explicit impact/supersession; no silent repin/regrade/delete.

## ADR impact

| ADR | Impact | Reconciliation |
|---|---|---|
| ADR-014 | Low/none | Keep Learning retrieval purposes, deterministic grading/scheduler, immutable attempts and evidence-producer semantics. Node refs may be added to new snapshots but not alter grading/history. |
| ADR-015 | Medium; likely focused addendum if snapshot contract changes | Keep claim as deterministic evidence atom; define how canonical graph nodes map to claim requirements and how graph revision/hash pins in Learning. Old requirements-missing packs remain fail-closed. Graph traversal/mapping is never knowledge proof. |
| ADR-018 | Low/none | Retain default-off and proposal/review/apply/publish separation. Explicitly exclude graph-node/edge authority, correctness adjudication, adoption and mastery from AI permissions. No provider promotion. |
| ADR-001/002/003 | Conditional | If implementation introduces cross-service publication events, revisit ownership/outbox/idempotency. Initial Course-owned graph API does not require new event system. |
| ADR-006/007/009 | Conditional | Preserve immutable content versions and Learning pins/history. Revisit only if graph refs enter Course versions or correction changes lifecycle contract. |

Do not silently amend accepted ADRs. Record the concrete conflict and propose ADR-015 addendum if graph references alter snapshot contract; other ADRs only if their existing boundaries are crossed. Product direction comes from roadmap/M6 and explicit PO direction, while current ADR invariants remain effective until reconciled.

## Source anchors

- Roadmap current status/direction: [MASTER-PRODUCT-ROADMAP.md](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md:3), lines 12–18, 28, 130–147.
- M2 closure and acceptance: [M2-knowledge-foundation.md](../next-stage/M2-knowledge-foundation.md:7), §§9–13, §18.
- M3 closure and mapping limitations: [M3-continuous-learning-journey-and-grounded-personalization.md](../next-stage/M3-continuous-learning-journey-and-grounded-personalization.md:13), §§6–10, §§14,17.
- Decisions: [ADR-014](../../../docs/decisions/ADR-014-retrieval-purpose-and-fixed-policy.md:1), [ADR-015](../../../docs/decisions/ADR-015-unified-claim-level-knowledge-state.md:1), [ADR-018](../../../docs/decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md:1).
- Main schema anchors: `services/course-service/prisma/schema.prisma:848–939`; types `packages/types/src/knowledge-state.ts`, `goal-journey.ts`, `goal-resource-discovery.ts`; Course `goal-pack.controller.ts`; Learning `goal-journey.service.ts` and `knowledge-state.service.ts`.
- Fresh runtime evidence: verified development Course DB aggregate/migration audit above, read-only transaction at 2026-10-09 03:22 UTC. No content correctness, full graph validation, API/browser acceptance, or human review was performed in this audit.

