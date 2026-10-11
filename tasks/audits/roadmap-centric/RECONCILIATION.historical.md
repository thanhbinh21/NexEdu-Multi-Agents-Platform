> **SUPERSEDED FOR PRODUCT DIRECTION — 2026-10-10, final consolidation.**
> [Master Plan duy nhất](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md) chốt disposition và migration tương lai. Body dưới giữ làm audit/provenance lịch sử; các authorization và quyết định triển khai được mô tả chỉ thuộc task lịch sử đó.

# Roadmap-centric knowledge reconciliation (historical)

Date: 2026-10-10. Scope: source/data reconciliation for the PO-authorized rebuild. TARGET-MODEL.md and the PO request authorize implementation; this record preserves dispositions and historical evidence. Earlier knowledge-first audits and acceptance are historical evidence. The current checkout contains substantial newer knowledge-registry, Creator-mapping, and Learning-path work that must be treated as current source even though it is uncommitted.

## Decision context

The Product Owner has authorized a roadmap-centric rebuild and said old baseline evidence is not a constraint. The target has two Roadmap kinds, `ROLE_BASED` and `SKILL_BASED`, over generic reusable canonical Items. Role and Skill are roadmap entry modes/context, not canonical hierarchy node kinds. Groups organize placements locally within each Roadmap; there is no canonical Module layer. One Item has one stable identity and body and can appear in multiple roadmaps. An Item is a coherent learnable capability, not every topic, API, question, or section.

The earlier Blueprint/UNIT-GRANULARITY decisions are historical evidence, not active product structure. Their useful guidance is to keep authored content coherent, bounded, reusable, sourced, and technically checked; mandatory Role → Skill → Module → Unit taxonomy and Unit kind are superseded. The prior `DOMAIN-AUDIT.md` and `LEARNING-CREATOR-AUDIT.md` observations describe the pre-registry model, not the checkout today. Their owner boundaries, historic data counts and migration observations remain useful evidence, but their proposed graph is superseded by the roadmap-centric direction.

## Current source and ownership

| Concern | Current owner/source | Current behavior and implication |
|---|---|---|
| Historical knowledge registry | Course Service: `KnowledgeNode`, `KnowledgeRelationship`, `KnowledgeNodePublication`, `KnowledgeGraphState`; `src/knowledge/knowledge.service.ts` and admin `knowledge.controller.ts` | Four legacy kinds, mutable draft revisions, reviewed/published snapshots and Admin lifecycle. Dataset/types are in `scripts/knowledge-foundation/dataset.ts` and `packages/types/src/knowledge-foundation.ts`. Keep publications/history and reuse selected content/provenance; target need not depend on this schema. |
| Canonical Item content | Target contract: `RoadmapItem` and `ItemContent` in `packages/types/src/roadmap.ts` | One NexEdu-authored body per generic Item, with bounded scope/content and references. Reuse relevant parts of coherent existing Unit bodies; do not require Unit or parent-node kinds. |
| Roadmap structure and relations | Target contract: Roadmap-local groups, placements and directed relations | Grouping/order/requiredness are local to a Roadmap. Relations include required background, recommended ordering, and named branches. Global historical `Contains`/`Requires` is not a substitute for roadmap-local semantics. |
| Creator enrichment | Course `KnowledgeResourceMapping` and `src/knowledge/resource-mapping.*` | Exact CourseVersion plus Course/Section/Lesson/Resource selector; target Module or Unit; coverage/context; proposal/review/withdrawal and revision. Public mapping exposes metadata/access label only. Keep additive. Mapping does not grant entitlement, expose private bodies, replace the Unit, or prove mastery. |
| Learner path/activity | Learning `KnowledgeLearningPath`, `KnowledgeReviewAttempt`; `src/knowledge/knowledge-learning.service.ts` and `packages/types/src/knowledge-learning.ts` | Learner path pins `graphRevision`, supports roleless or graph-entry paths, selected Units, ordering, resume cursor, revisions and append-only self-check snapshots. This is learner state and progress, not canonical roadmap state, GoalPlan, assessment mastery or enrollment. |
| Cross-service boundary | Kong + Course internal snapshot APIs + Learning client | Course owns canonical graph and Creator mappings. Learning requests exact published snapshots through Course APIs and persists its own path/review state. Preserve service ownership; do not cross-read databases. |
| Development corpus/import | `scripts/knowledge-foundation/dataset.ts`, `import.ts`, `history-fingerprint.mjs`; Course/Learning migration trees | The TypeScript dataset is source-controlled authored input, not database truth or a request to reseed. Import has separate validation, draft import/update and explicitly guarded review/publish modes. Existing migrations are already present in the dirty workspace. Do not replay or regenerate them as part of this audit. |

The current typed graph is a meaningful historical source/publication, but not a required target dependency. `KnowledgeGraphState` has one global graph revision and graph-wide review/publish; `KnowledgeNodePublication` snapshots node revisions at graph revisions. It has no Roadmap kind/version, local groups/placements or Roadmap-local relations. The target is the generic Item catalog described in `TARGET-MODEL.md`. `legacyNodeId` may preserve an explicit provenance only; it must never be a prerequisite or mastery equivalence.

## Minimal target model recommendation

Add the Course-owned target catalog described in `TARGET-MODEL.md`; reuse reviewed content and infrastructure where useful, but do not require the old graph schema or old IDs to be the target model:

- Roadmap kind is `ROLE_BASED | SKILL_BASED`; it is a view/entry mode, not an Item kind or hierarchy.
- `RoadmapItem` has generic reusable identity and `ItemContent`; optional `legacyNodeId` is provenance only only. No old Role/Skill/Module/Unit kinds are required.
- Each placement references one Item in one local group, with order, `REQUIRED | RECOMMENDED | OPTIONAL`, optional alternative group and named branch. An Item occurs at most once per roadmap and may be reused across roadmaps.
- Roadmap-local relations include `PREREQUISITE` from required background to dependent Item, advisory `RECOMMENDED_BEFORE`, and named `BRANCH`. Validate prerequisite and recommended-order cycles independently. Alternatives and branches are explicit, local choices; they do not imply equivalent evidence or hard prerequisites.
- A shared resource registry supports N:N item/resource links with exact source/version, provenance and access metadata. FREE sources remain directly available; PREMIUM references point to exact Creator CourseVersion selectors. Creator resources stay additive and never open access.
- Learning owns `(userId, catalogRevision, itemId)` self-reported progress and `(userId, catalogRevision, roadmapId)` cursor. Reuse shares Item progress at the revision. Progress is never mastery, grading, enrollment, certificate or entitlement. Course snapshots are fetched through the owner API; no cross-service database access. Revision adoption is explicit, with no legacy progress conversion.

This deliberately keeps generic Item identity/content, roadmap presentation, Creator enrichment and learner progress distinct. Do not place canonical Item bodies into a Roadmap JSON blob as the source of truth. Immutable snapshots may use JSON; mutable identity, references and ownership remain explicit.

## Legacy product/data disposition

These are target dispositions for the rebuild. “Remove from active product” means stop treating the legacy concept as a current user-facing source of truth; it does not authorize deleting records, dropping tables, or rewriting old APIs/history in this audit.

| Legacy concept | Disposition | Reconciliation |
|---|---|---|
| Existing `KnowledgeNode`/`KnowledgeRelationship` four-kind graph | **KEEP as historical evidence; TRANSFORM selected content/provenance where reviewed; do not require as target dependency** | Preserve dated publications r24, r65 and latest observed r95 separately, with 54 legacy nodes. Latest observed public read: 22 legacy Unit bodies and 59 learning references. Reuse suitable body/source evidence; target Items and Roadmap-local relations do not depend on old node IDs. `legacyNodeId` is an optional explicit provenance only only. |
| Earlier counts of 9 Roles / 10 Skills / 13 Modules / 22 Units, 97 relationships, 110 core ideas, 177 review questions, 38 sources | **KEEP as reviewed snapshot evidence; do not treat as active taxonomy or count** | The exact early dataset hash is `5d33ef1ba5b0b9a727b7dbd50c55cf8c8b4aa1994ba04b3a4f70d846c6f47c0f`; the later learning-reference dataset hash is `f04e1b9f6b412b896fe048dd021079ed97e8e98c754ae3204d5b1df5a0e7dc0f`; the latest workflow evidence reports r95, 54 nodes, 22 Units and 59 references. Keep these dated snapshots distinct. This is technical/editorial evidence, not human validation or completeness. The implementation selects 7 role roadmaps, 13 skill roadmaps and 34 generic Items; Item count follows coherent scope, not a quota. |
| Legacy `CourseSkill`, framework/skill framework versions and mappings | **REMOVE FROM ACTIVE TAXONOMY; KEEP provenance/history; DEFER crosswalk** | Do not promote external framework records into canonical Item or Skill taxonomy. Preserve source/version/license evidence and old IDs as historical crosswalk candidates only. No imported ESCO/O*NET/ACM skill descriptions or implied equivalence. |
| Legacy `LearningPath`, `LearningPathVersion` / `LearningPathVersionItem`, manifests, and newer `PlatformLearningPath*` catalog | **TRANSFORM / MERGE into Roadmap versions where semantics fit; otherwise REMOVE FROM ACTIVE PRODUCT and archive** | These are owner-authored catalog paths, not personal learner paths. Reconcile their entries into roadmap placements after reviewed ID mapping. Keep archived/published snapshots and replacement/lifecycle history. The current `KnowledgeLearningPath` is learner-owned and stays separate. Do not merge catalog paths with learner paths. |
| Legacy M6 catalog/Path terminology and path selection metadata (`topicKey`, `roleKey`, technology) | **TRANSFORM** | Role-based/skill-based are Roadmap kinds; there are no canonical Role/Skill Item kinds. Technology remains track/facet metadata; domains/topics become roadmap-local group/context only when useful. Learner selection/order remains Learning-owned. |
| `GoalLearningPack`, `GoalLearningPackVersion`, `LearningUnit`, target claims/requirements/prerequisites and their JSON contracts | **TRANSFORM selected content; REMOVE legacy catalog from active product after cutover; KEEP old pins/evidence/history** | Packs are legacy scope containers, not Roadmaps or Items. Map only after inspecting exact version/body/source/owner/lifecycle/claim semantics. Reuse eligible content in generic Items; roll pack selections into Roadmap-local groups/placements. Microconcept rows may be internal content or omitted. Preserve source IDs and old identifiers in provenance/bridge records. Same `conceptKey` is only a collision signal: the four Web/M3 collisions require separate editorial adjudication. Never infer identity or mastery from a shared title/key. |
| Legacy Learning `GoalPlan`, goal pins, `KnowledgeStateProjection`, mastery/evidence, formal assessment, enrollment and Course evidence | **KEEP as independent historical/active owner-domain records; do not merge into roadmap progress** | A roadmap can be an optional starting template. Goal plans and their pinned requirements remain governed by existing Learning/ADR semantics. Progress in a new personal knowledge path is not course completion, verified mastery, certificate eligibility, enrollment, or a retrofit to prior evidence. |
| Creator Course/lesson/media and legacy Unit scalar Course/Version/Lesson links | **TRANSFORM into reviewed exact-version resource mappings; retain original ownership/access source** | Existing mappings are source candidates only. Preserve current `KnowledgeResourceMapping` as historical evidence. Active roadmap links require explicit canonical resource selectors and reviewed Vietnamese support notes after validating exact source version, Item target, ownership, publish/lifecycle and rights; no automatic legacy-context injection. Drop stale scalar shortcut from active lookup only after consumers are migrated; do not bypass entitlement or private-media authorization. |
| Framework references and external catalog mappings | **KEEP as provenance; DEFER bulk crosswalk** | ESCO/O*NET/ACM/framework source records in the authored dataset are contextual references; no third-party taxonomy records should be bulk imported or represented as NexEdu-authored canonical skills without rights, source version and editorial review. |
| Old packs, paths, Goal IDs and legacy APIs | **KEEP HISTORY; REMOVE FROM ACTIVE PRODUCT only by an explicitly staged cutover** | Old learner pins and URLs need stable read/restore behavior or a clear unavailable/replaced response. No destructive cleanup follows from the conceptual disposition table. |

### Legacy graph record-by-record mapping

The IDs below are from the reviewed legacy `scripts/knowledge-foundation/dataset.ts` snapshot. Target Item IDs are proposed stable generic IDs for the new dataset, not runtime `KnowledgeNode` dependencies. A preserved legacy ID should be copied to `legacyNodeId` only when that Item body actually reuses the corresponding record. `REMOVE` means exclude from the active target taxonomy/corpus while preserving old publication and evidence.

**Nine legacy Roles → seven active Roadmaps (plus two deferred candidates)**

| Legacy ID | Legacy title | Disposition | Target Roadmap |
|---|---|---|---|
| `role.backend-developer` | Backend Developer | TRANSFORM | `role.backend` (`ROLE_BASED`) |
| `role.frontend-developer` | Frontend Developer | TRANSFORM | `role.frontend` (`ROLE_BASED`) |
| `role.fullstack-developer` | Fullstack Developer | TRANSFORM | `role.full-stack` (`ROLE_BASED`) |
| `role.ai-ml-engineer` | AI/ML Engineer | TRANSFORM | `role.ai-ml-engineer` (`ROLE_BASED`), bounded from three source roadmaps |
| `role.devops-engineer` | DevOps Engineer | TRANSFORM | `role.devops` (`ROLE_BASED`) |
| `role.data-engineer` | Data Engineer | TRANSFORM | `role.data-engineer` (`ROLE_BASED`) |
| `role.qa-engineer` | QA Engineer | TRANSFORM | `role.qa` (`ROLE_BASED`) |
| `role.cloud-engineer` | Cloud Engineer | REMOVE from active set; DEFER | Reconsider only if a distinct outcome set emerges beyond DevOps/backend/data role coverage |
| `role.software-engineer` | Software Engineer | REMOVE from active set; DEFER | Generic overlap is already represented by the focused role roadmaps; no extra umbrella path now |

None of these become canonical Role Items. The former `Skill` competencies inform Roadmap-local groups and contexts only.

**Ten legacy Skill nodes → roadmap-local group candidates (no canonical Skill Items)**

| Legacy ID | Legacy title | Disposition | Roadmap-local use |
|---|---|---|---|
| `skill.programming` | Programming Foundations | TRANSFORM | Shared foundations group on role roadmaps; not an Item unless authors create a substantive programming Item |
| `skill.backend-services` | Backend Service Engineering | TRANSFORM | Backend/API groups across Backend, Full Stack, Node.js and Spring Boot roadmaps |
| `skill.web-interfaces` | Web Interface Engineering | TRANSFORM | Browser/interface group on Frontend and Full Stack |
| `skill.data-management` | Data Management | TRANSFORM | Relational/data foundations group on Backend, Full Stack, Data Engineer and SQL |
| `skill.quality` | Software Quality and Security | TRANSFORM | Keep testing and security as separate groups where useful; do not preserve the combined competency as one canonical Item |
| `skill.platform-delivery` | Platform Delivery | TRANSFORM | Delivery group across DevOps, Docker and Kubernetes roadmaps |
| `skill.cloud-operations` | Cloud Operations and Reliability | TRANSFORM | Cloud/operations group, shared only where scoped |
| `skill.data-engineering` | Data Engineering | TRANSFORM | Data pipeline group on Data Engineer and SQL roadmaps |
| `skill.machine-learning` | Machine Learning Engineering | TRANSFORM | ML/AI roadmap context group |
| `skill.llm-engineering` | LLM Application Engineering | TRANSFORM | LLM application group on AI/ML and Backend roadmaps |

Do not turn these old `skill.*` node IDs into the 13 `SKILL_BASED` roadmaps. The actual 13 roadmap slugs are `java`, `python`, `javascript`, `typescript`, `sql`, `git-github`, `linux`, `networking`, `react`, `nodejs`, `spring-boot`, `docker`, and `kubernetes`.

**Thirteen legacy Modules → local section labels (not canonical Items)**

| Legacy ID | Legacy title | Disposition | Roadmap-local group candidates |
|---|---|---|---|
| `module.language-foundations` | Programming Language Foundations | TRANSFORM | Language/toolchain selection groups in Java, Python, JavaScript, TypeScript and Backend |
| `module.node-service` | Node.js Service Development | TRANSFORM | Runtime and service groups in Node.js/Backend |
| `module.web-platform` | Browser Interface Foundations | TRANSFORM | Browser foundations group in Frontend/React |
| `module.api-contracts` | API and Service Contracts | TRANSFORM | HTTP/API group across Backend, Frontend, QA, Node.js and Spring Boot |
| `module.relational-data` | Relational Data Foundations | TRANSFORM | Modeling/query groups in SQL, Backend and Data Engineer |
| `module.testing-quality` | Testing and Quality Practice | TRANSFORM | Testing/QA groups; split security into its own group |
| `module.application-security` | Application Security Boundaries | TRANSFORM | Security groups where relevant |
| `module.container-delivery` | Containerized Application Delivery | TRANSFORM | Docker and release workflow groups |
| `module.cloud-operations` | Cloud Workload Operations | TRANSFORM | Cloud/Kubernetes/operations groups |
| `module.data-pipeline` | Data Pipeline Engineering | TRANSFORM | Ingestion/pipeline groups in Data Engineer and AI/ML |
| `module.ml-workflow` | Machine Learning Workflow | TRANSFORM | Statistics/ML evaluation groups in AI/ML |
| `module.llm-app` | LLM Application Development | TRANSFORM | LLM/retrieval/evaluation groups in AI/ML and Backend |
| `module.observability` | Observability and Performance | TRANSFORM | Operations/performance groups across DevOps, Frontend, Data and Backend |

`module.*` records and their 43-or-so section relationships leave the active canonical taxonomy. If a local group remains useful, define it independently in that roadmap; do not carry canonical Module IDs or descriptions as another shared layer.

**Twenty-two legacy Unit records → generic Item decisions**

| Legacy ID | Target generic Item ID | Disposition |
|---|---|---|
| `unit.java-fundamentals` | `java-fundamentals` | KEEP/TRANSFORM body; retain Java fundamentals, refresh direct references and scope to selected outcomes |
| `unit.go-fundamentals` | — | DEFER; Go is outside the 13 selected skill-roadmap set; preserve old published body and mapping |
| `unit.python-fundamentals` | `python-fundamentals` | KEEP/TRANSFORM body; retain language foundations and cited Python references |
| `unit.typescript-fundamentals` | `typescript-fundamentals` | TRANSFORM; retain TypeScript-specific ideas only and remove JavaScript runtime claims into new `javascript-fundamentals` |
| `unit.csharp-dotnet-fundamentals` | — | DEFER; C#/.NET is outside the initial selected roadmap set; preserve old body/history |
| `unit.web-platform-fundamentals` | `web-platform-fundamentals` | TRANSFORM; retain browser/HTML/CSS/DOM scope, with JavaScript semantics authored separately |
| `unit.react-fundamentals` | `react-fundamentals` | KEEP/TRANSFORM; reuse React body once across React, Frontend and Full Stack where outcome scope matches |
| `unit.nodejs-backend-fundamentals` | `nodejs-backend-fundamentals` | TRANSFORM; emphasize Node runtime, modules, async work and package behavior; service contract remains separate |
| `unit.http-api-fundamentals` | `http-api-fundamentals` | KEEP/TRANSFORM; preserve HTTP exchange and API semantics in one reusable Item |
| `unit.sql` | `sql` | KEEP/TRANSFORM; preserve querying/JOIN/null/aggregation, qualify dialect-specific claims |
| `unit.data-modeling-fundamentals` | `data-modeling-fundamentals` | KEEP/TRANSFORM; preserve relational design/integrity, do not duplicate SQL query teaching |
| `unit.software-testing` | `software-testing` | KEEP/TRANSFORM; core test design remains; integration/contract/E2E and QA risk can be distinct Items only with substantive bodies |
| `unit.software-security-fundamentals` | `software-security-fundamentals` | KEEP/TRANSFORM; preserve trust boundaries, authn/authz and web risk concepts |
| `unit.docker` | `docker` | KEEP/TRANSFORM; preserve images/containers/configuration as package-level teaching |
| `unit.cloud-fundamentals` | `cloud-fundamentals` | KEEP/TRANSFORM; cloud-neutral responsibilities; do not imply provider mastery |
| `unit.cicd-fundamentals` | `cicd-fundamentals` | KEEP/TRANSFORM; preserve repeatable build/release concepts |
| `unit.kubernetes-fundamentals` | `kubernetes-fundamentals` | KEEP/TRANSFORM; preserve workload/service/config/operations scope with source-version limits |
| `unit.data-engineering-fundamentals` | `data-engineering-fundamentals` | TRANSFORM; preserve data lifecycle, contracts and ingestion, split orchestration/quality only if source/body supports it |
| `unit.machine-learning-fundamentals` | `machine-learning-fundamentals` | KEEP/TRANSFORM; preserve workflow/evaluation fundamentals |
| `unit.deep-learning-fundamentals` | `deep-learning-fundamentals` | KEEP/TRANSFORM; retain bounded neural network/generalization body |
| `unit.llm-applications` | `llm-applications` | KEEP/TRANSFORM; preserve bounded application/structured output body; retrieval and AI safety require separate substantive Items |
| `unit.observability-performance-fundamentals` | `observability-performance-fundamentals` | TRANSFORM; review whether one body coherently covers signals/diagnosis; keep frontend performance separate if needed |

The active source dataset selects 20 of the 22 legacy Unit identities, with one authored Vietnamese Item per identity and explicit legacy provenance. Go and C#/.NET are deferred outside active product; historical bodies, publications and resource mappings remain intact. Fourteen new Vietnamese Items add programming, JavaScript, Git, Linux, networking/TLS, Spring Boot, integration/contract testing, QA risk, accessibility, frontend performance, IaC, pipeline quality, statistics and EDA. The active corpus has 34 Items and 20 roadmaps. A 40-family research ledger maps candidate scope; a mapping is not accepted coverage. A reviewed coverage disposition separately identifies bounded accepted, partial and deferred families. No full-role readiness, human effectiveness or mastery is inferred.


## Historical fingerprint and migration safety

The audit files contain several dated fingerprints with different scopes. `tasks/audits/knowledge-first/history-fingerprint.json` is a 16-table Course/Learning/Payment safety baseline (including Course versions/packs/units and Learning enrollments, attempts, GoalPlans and mastery projections). `TECHNICAL-ACCEPTANCE.md` reports that final comparison observed `checked=16, changed=[]`; the development corpus import also has its own canonical dataset hash, and the knowledge acceptance records a published graph hash/revision. These are different invariants and must not be substituted for one another.

For any later authorized implementation, preserve the original fingerprint file byte-for-byte as historical evidence. Capture a new, clearly dated before/after baseline for newly added Roadmap tables and current graph/mapping/path state; compare against the existing baseline without overwriting it. Keep Course and Learning fingerprints owner-specific and stable-sort rows/JSON before hashing. Record table names, row counts, hash algorithm, canonicalization, DB target identifier without secrets, timestamp and whether the check was read-only. Never “refresh” an old hash after a mutation to make it pass. Preserve immutable graph/roadmap publications, exact learner snapshots and append-only review attempts; migration logs should link each legacy row/version to target IDs with decision, rationale and unresolved status. Ambiguous/low-confidence rows remain unmapped for editorial resolution, not guessed by key/title similarity.

The former domain audit's 2026-10-09 database aggregates (Foundation 4 packs/13 versions/73 Units; non-Foundation 26 packs/39 versions/51 Units) are dated observations from the pre-current-registry baseline and are not a present-day count. Current target count should be read from the current owner at an authorized implementation/acceptance step, with no assumption that the DB equals source seed.

## Implementation owners and existing paths

- **Course Service**: roadmap/node/edge/resource mapping APIs, authorization, review/publish lifecycle, Prisma schema/migrations, stable snapshots. Extend current `services/course-service/src/knowledge/` and route through existing Course module/Kong contract. Admin UI owner: `apps/web-client/src/app/(admin)/admin/knowledge/` and `apps/web-client/src/app/actions/knowledge-foundation.ts`; roadmap management should join this existing knowledge-admin surface.
- **Learning Service**: optional RoadmapVersion pin on new paths, learner-owned path composition/rebuild/resume and separate review/progress snapshots. Extend `services/learning-service/src/knowledge/`, `services/learning-service/prisma/schema.prisma`, `packages/types/src/knowledge-learning.ts`; never read Course DB directly.
- **Creator mappings**: current Course owner in `services/course-service/src/knowledge/resource-mapping.*`; Creator UI `apps/web-client/src/app/(instructor)/instructor/knowledge-mappings/`, actions/types in corresponding `apps/web-client/src/app/actions/` and `packages/types/src/knowledge-resource-mapping.ts`.
- **Canonical content/import**: `scripts/knowledge-foundation/dataset.ts`, `import.ts`, `history-fingerprint.mjs`, source/review records under `tasks/audits/knowledge-first/`. Seed/import must remain idempotent and explicit; review/publish must remain a separate authorized operation from import.
- **Migrations/runtime**: existing Course migration lineage includes `20261009120000_knowledge_node_registry`, `20261009150000_knowledge_resource_mapping`, and `20261010100000_knowledge_resource_coverage_values`; Learning includes `20261009170000_knowledge_learning_paths`. Use normal dev scripts and existing Course/Learning targets only after implementation is authorized. No separate DB/stack is indicated by this design.

Current product acceptance in `tasks/audits/knowledge-first/TECHNICAL-ACCEPTANCE.md` is a bounded development technical acceptance report and says PO UAT/human usefulness/learning effectiveness are pending. It describes the corpus and UI journeys as of its recorded checkpoint, not an authorization to change the roadmap/M-register state or to claim human validation. The root agent owns any next-stage authorization decision.

## Decisions to carry into an implementation baseline

1. Confirm this reconciliation's dispositions and the minimal Roadmap + RoadmapVersion + generic Item + placement shape before schema/API work.
2. Specify mapping rules and deterministic handling for legacy Goal/Pack/Unit, CourseSkill/framework and catalog path rows; classify ambiguous mappings for review and keep originals addressable. Keep a legacy node ID only as optional provenance only, never as a required target lookup.
3. Decide how a published RoadmapVersion pins item content and resources: exact published version/hash and resolved item/resource revisions; no latest-version inference for a pinned learner.
4. Keep free canonical Unit content available without Creator or purchase. Creator resources are optional and exact-version/access-aware.
5. Keep new personal-path progress independent from `GoalPlan`, course completion and mastery. Specify only the progress status actually supported; self-check remains self-reported.
6. Admin must be able to create/edit/review/publish/archive roadmap versions in the normal UI/API, with expected revisions, validation, audit actors and preview of unresolved/retired/missing placements. Seed scripts are not the admin capability.
7. Preserve old evidence and stage historical API cutover separately. This document does not authorize code, migration, data repair/deletion, reseeding, production work, commit, stage closure or human study.
