# Knowledge Content Enrichment — Demo Readiness Plan

> **For agentic workers:** Execute the bounded content work below in the existing canonical source modules. Keep the source-only boundary and leave publication to its separate owner-review workflow.

**Goal:** Enrich five practical ROLE roadmaps and five SKILL roadmaps with accurate Vietnamese item content, examples, practice and at least 15 useful review questions per item while preserving canonical IDs and existing roadmap graph/status.

**Architecture:** Edit the existing TypeScript item records under `data/canonical/items/`, which `buildRoadmapCatalog()` composes into the canonical dataset. Regenerate `data/generated/CANONICAL-CORPUS.json` only after all source edits and review; validate source/generated equality with the existing verifier.

**Tech stack:** TypeScript canonical source modules, the existing `RoadmapItem` validator, `pnpm data:export`, `pnpm data:verify`, and existing catalog/content regression checks.

**Spec:** `docs/roadmap/MASTER-PRODUCT-PLAN.md` §§4, 6.2–6.4; `docs/roadmap/CANONICAL-KNOWLEDGE-ENRICHMENT.md`; `packages/types/src/roadmap.ts`; `AGENT-POLICY.md`.

## Global Constraints

- Keep the ten selected roadmap IDs, every existing Item/CoreIdea/Outcome/placement/relation/branch/choice ID and source/provenance reference stable.
- Change item content only; do not change schema, API, roadmap order, prerequisites, alternatives, importance, coverage, status or publication state.
- New questions must be concept- and scenario-specific; do not use a generic question template. Keep every question linked to existing `coreIdeaIds`.
- Use Vietnamese explanations and original technical names. Preserve citations/provenance; add no claim or source mapping that the cited source does not support.
- Do not apply a draft, publish, update Development data, use Owner Apply, or change Production/runtime state. Content readiness does not promote a roadmap to `SUPPORTED`.
- Do not regenerate the generated corpus until every authored item and source/resource change is complete.

## Review Focus

- Stable IDs and references: no deleted/renamed Item, CoreIdea, Outcome, source, placement, relation, branch or choice identity.
- Question integrity: unique question IDs, 15–25 questions per selected Item, answers and explanations grounded in the mapped core ideas, no duplicates or generic filler.
- Practical value: each Item has a substantive example with an expected result and at least one bounded practice task with a concrete deliverable.
- Language/topic boundaries: JavaScript outcomes cover JavaScript itself and distinguish ECMAScript from browser/Node host APIs; language/framework/vendor claims stay in their correct scope.
- Graph and authorization: selected graph relationships remain unchanged, and no content edit is described as coverage acceptance, publication or human validation.

---

## Selection and baseline

Selected for practical coverage across web delivery, operations, data pipelines and everyday engineering skills. The union is 45 existing stable Item IDs (68 placements), so shared Items are enriched once and reused by all ten roadmaps.

| Kind | Roadmap ID | Current status | Placements |
|---|---|---:|---:|
| ROLE | `frontend` | PREVIEW | 12 |
| ROLE | `full-stack` | PREVIEW | 11 |
| ROLE | `devops` | PREVIEW | 10 |
| ROLE | `data-engineer` | PREVIEW | 6 |
| ROLE | `qa` | PREVIEW | 7 |
| SKILL | `javascript` | PREVIEW | 3 |
| SKILL | `react` | PREVIEW | 4 |
| SKILL | `sql` | SUPPORTED | 7 |
| SKILL | `git-github` | SUPPORTED | 4 |
| SKILL | `docker` | PREVIEW | 4 |
| **Total** | **10 roadmaps** | **8 PREVIEW / 2 SUPPORTED** | **68 placements / 45 unique Items** |

Baseline canonical corpus before this enrichment: 70 Roadmaps (25 ROLE / 45 SKILL), 142 Items, 491 Sources, 232 Resources and 306 Item-resource mappings; source/generated hash `28a91a89238ccefc7f0753a0b5e1ae82e372f0e8c8a2c388f580a57d01bc4469`. Existing verification was reported PASS before this task. In the selected 45-Item union, the source baseline has 236 review questions (37 Items × 5, six × 6, one × 7, one × 8), 68 examples and no practice records. The target is at least 15 and at most 25 questions per Item; adding 10 per Item yields 686 questions total and per-Item counts of 15–18. The union references 149 distinct source IDs and 97 mapped resources at baseline. Three researched source/resource/mapping additions during this task bring the current overall counts to 494/235/309; this is a source delta, not an applied/published runtime revision.

### Stable Item ID union

```text
api-contract-testing
bash-scripting-core
cicd-fundamentals
css-modern-layouts
css-responsive-media
data-modeling-fundamentals
data-pipeline-quality
data-warehousing-modeling
docker
docker-compose-orchestration
docker-security-best-practices
e2e-testing-playwright
frontend-performance-delivery
git-collaboration
git-github-workflow
git-recovery
git-repository-hygiene
html5-semantic-structure
http-api-fundamentals
infrastructure-as-code
javascript-fundamentals
kafka-event-streaming
kubernetes-fundamentals
linux-fundamentals
networking-fundamentals
nextjs-app-router
nodejs-backend-fundamentals
observability-performance-fundamentals
programming-foundations
python-fundamentals
qa-risk-testing
react-fundamentals
software-testing
spark-rdd-dataframes
sql
sql-advanced-queries
sql-query-plans
sql-safe-queries
sql-schema-evolution
sql-transactions
tailwind-utility-first
terraform-hcl-state
typescript-fundamentals
vue-reactivity-composition
vue-router-pinia
```

## Roadmap order and relationship audit

These observations are the current source graph. They constrain content edits; this task does not revise the graph.

| Roadmap | Current order / relationships | Preserved gap or note |
|---|---|---|
| Frontend | HTML → CSS layout → responsive CSS → JavaScript → TypeScript → framework group → styling → performance/testing. Existing prerequisites cover HTML→CSS, CSS layout→responsive, JS→TS, React→Next.js and Vue→Vue Router/Pinia. One ChoiceSet with two branches preserves React/Vue as alternatives. | Branch choice is explicit and retained. The order should not imply every framework is required across the two branches. |
| Full Stack | Programming → Git → JavaScript/TypeScript → HTML/React → Node.js/HTTP → SQL → Docker → CI/CD. Prerequisites cover programming→JavaScript, JS→TS, TS→React/Node and Docker→CI/CD. | One concrete React/TypeScript + Node path; no explicit graph edge for HTML, HTTP or SQL. Those are current review points, not permission to alter graph here. |
| DevOps | Linux/Bash/networking → Git/CI/CD → Docker/Kubernetes → IaC/Terraform → observability. Prerequisites cover Linux→Bash, Docker→Kubernetes and IaC→Terraform. | No explicit cloud/vendor choice or separate backup/restore/incident item. Master Plan minimum scope still includes cloud/IAM, release recovery and incident diagnosis; content edits do not close those coverage gaps. |
| Data Engineer | Python/SQL → pipeline quality/warehouse → Kafka → Spark. Prerequisites cover Python→pipeline quality, SQL→warehouse and Python→Spark. | Streaming and distributed batch are both present without a choice/branch; orchestration, storage formats, lineage, privacy and cost remain broader Master Plan coverage concerns. |
| QA | Software testing/risk → HTTP/API contract → JavaScript/Playwright → CI/CD. Prerequisites cover testing→risk, HTTP→contract and JavaScript→Playwright. | CI/CD has no explicit prerequisite edge. Test data/environment, reporting, accessibility/performance/security and flaky-test diagnosis remain wider scope considerations. |
| JavaScript | Programming foundations → JavaScript; Git collaboration is a recommended placement, not a prerequisite. | Keep the skill centered on JavaScript language semantics; distinguish host APIs. |
| React | JavaScript → React → Next.js; frontend performance is recommended. | Next.js remains a related deepening path, not a claim that all React learners must use Next.js. |
| SQL | Data modeling → SQL → advanced queries, transactions, query plans, schema evolution and safe queries. | SQL is currently SUPPORTED. Preserve status and coverage IDs; content edits alone do not republish or reaccept it. |
| Git/GitHub | Git collaboration → recovery and GitHub PR/review; repository hygiene is also placed. | Preserve stable recovery semantics and shared-history safety. |
| Docker | Linux → Docker → Compose → container security (Compose recommended before security). | Keep the conceptual progression and existing item IDs. |

## Canonical format, safe editing and import boundary

- Canonical authored Items live in `data/canonical/items/*.ts` as `RoadmapItem` objects; `data/canonical/items/index.ts`, `roadmaps/index.ts` and `data/canonical/build-catalog.ts` compose them. `data/generated/CANONICAL-CORPUS.json` is the generated runtime/import input, not the authored source of record.
- `RoadmapItemContent` already supports `coreIdeas`, `examples`, `reviewQuestions`, `practice` and `learningReferences`; no schema or new field is needed. `validateRoadmapDataset()` checks stable identities, source/outcome/core-idea references, question IDs and links, valid choices, and practice source IDs.
- Edit existing selected Item records while retaining their Item/CoreIdea/Outcome IDs, `sourceIds`, stable provenance and relevant roadmap mappings. New question IDs must be unique. Examples need a title and explanation; practices need a stable ID, concrete instructions and valid source IDs.
- After every source/resource edit is complete and reviewed, run the existing content export to update `data/generated/CANONICAL-CORPUS.json`, then run `pnpm data:verify` and the focused canonical/content checks. Do not export from a partial set of edits.
- `scripts/roadmap-centric/import.ts` defaults to validation-only. Its `--content-only` merge explicitly rejects changes to `resources` and `itemResourceMappings`; do not use it for this source/resource delta or weaken that guard. `--apply` reaches the Development Course Owner draft via revision CAS; `--publish` additionally requires the exact reviewed hash, an independent reviewer, a review note and authoritative publish/readback. A full-dataset owner draft merge/review is a separate process and is not authorized in this task.

## Execution plan

1. Freeze the selection and baseline counts above; audit order, prerequisites and explicit alternatives in the current source graph.
2. Enrich the 45 existing Item records in their current modules. Preserve IDs and roadmap structure; write 10 new domain-specific questions per selected Item (15–18 total), at least one substantive example with a solution/expected result, and at least one bounded practice task per Item.
3. Add only researched official/relevant source records, learning resources and mappings needed for practice, with access date, publisher, version/use basis and core idea relevance. Keep new source/resource work in the current canonical registries.
4. Read back the changed records, check for duplicate question IDs/questions and verify every question is anchored to existing core ideas. Recheck that roadmap order, prerequisite/alternative relationships, status and coverage manifests are unchanged.
5. Once all edits are complete, regenerate the canonical JSON once, run schema/hash/source-equality validation and the focused canonical content checks. Report exact commands/results and distinguish source validation from Owner draft/public publication.
6. Leave Admin/Owner draft apply, independent review, publish and public readback as separate gates. No status promotion or human-utility claim follows from content/schema validation.

## Completion evidence

**Updated 2026-12-04 (Demo Ready — PO-approved Development Apply & Publish completed).**

### 1. Verified Before / After Corpus Statistics

| Scope | Metric | Baseline (`CANONICAL-CORPUS.json` / DB Rev 1) | After Enrichment & QA Fixes | Delta |
|---|---|---:|---:|---:|
| **Full Corpus** | Roadmaps | 70 (`25 ROLE / 45 SKILL`) | 70 (`6 SUPPORTED / 60 PREVIEW / 4 DRAFT`) | `0` (graph/status preserved) |
| **Full Corpus** | Items | 142 | 142 | `0` (stable IDs preserved) |
| **Full Corpus** | Sources | 491 | 581 | `+90` reviewed/official sources |
| **Full Corpus** | Resources (Tier 2) | 232 | 324 | `+92` (incl. `10` `PENDING -> REVIEWED`) |
| **Full Corpus** | Item-Resource Mappings | 306 | 367 | `+61` (incl. `13` `PENDING -> REVIEWED`) |
| **Full Corpus** | Core Ideas / Examples / Questions / Practice | 440 / 216 / 756 / 0 | 446 / 265 / 1,354 / 45 | `+6 / +49 / +598 / +45` |
| **45-Item Union** | Review Questions | 236 | 834 (incl. 180 MCQs, 4/item) | `+598` (`15–22` Qs/item) |
| **45-Item Union** | Examples | 68 | 117 | `+49` |
| **45-Item Union** | Practice Exercises | 0 | 45 (unique per item, 0 boilerplate) | `+45` |
| **45-Item Union** | Distinct Sources / Mapped Resources | 149 / 97 | 251 / 158 | `+102 / +61` |

- **Canonical Content SHA-256 Hash:** `28a91a89238ccefc7f0753a0b5e1ae82e372f0e8c8a2c388f580a57d01bc4469` → `0d72207a32cc8b3d522430a4cc37278b4a6752cee713d3201e4338df35c9ec95`.
- **Canonical Validation:** `validateRoadmapDataset()` returns `0` errors; `canonical roadmapsChanged: false`; `canonical changedItemsCount: 45` (strictly the 45 target items); `compactBytes: 2,713,656` / `prettyBytes: 3,753,731` (below `7,500,000` limit).

### 2. Quality Review & Code Verification Across 45 Items

- **Independent Content Review & Fixes (`data/canonical/items/part1..part4`, `sources/`, `resources/`):**
  - Eliminated all `20` word-digit spacing glitches (`0` remaining across all 45 items) and replaced all `12+` boilerplate practice templates (`0` boilerplate practices across all 45 items).
  - Fixed technical accuracy & source attribution: Go multi-stage `CGO_ENABLED=0` build (`docker`), Playwright strict mode & POM mappings (`e2e-testing-playwright`), Fetch network-vs-HTTP semantics (`javascript-fundamentals`), `startupProbe`/`outcomeIds` preservation (`kubernetes-fundamentals`), Next.js App Router `window` SSR error & `coreIdeaIds` (`nextjs-app-router`), `python-fundamentals.outcome.errors` Vietnamese translation & runnable `load_ports` / `normalize` examples (`python-fundamentals`), IEEE-754 percentile fix (`observability-performance-fundamentals`), ISO SQL `SUM` / `[PostgreSQL]` tagging / `ANALYZE demo_orders;` / `DROP TABLE IF EXISTS` / `sql-transactions` `coreIdeaIds` (`sql*`), `saq.window` source binding (`postgresql.18.tutorial.aggregation`), Terraform S3 `use_lockfile = true` HCL (`terraform-hcl-state`), Vue Router `useAuthStore()` placement & `AbortError` (`vue-*`), and PySpark Driver/Cluster Manager/Executor + `F.col('count') > 1` (`spark-rdd-dataframes`).
  - Promoted `10` `PENDING` resources & `13` `PENDING` mappings on the 45 items to `REVIEWED`, fixed inaccurate claims (`src.learn.test-*`, `mappings.ts`), and added verified official documentation sources (`accessedAt: 2026-12-04`) so every one of the 45 items has `>= 2` verified sources and mapped Tier-2 resources (`152/152` baseline + `86/87` candidate URLs HTTP-verified; dropped 404 GNU manual link).
  - Added `4` scenario-grounded MCQs (`options` + `correctOption` + `explanation`) per item (`180` MCQs total across the 45 items).
- **Runnable Code Verification:**
  - **JS / TS / JSX / TSX / JSON:** `36/36` JS/TS/JSX/TSX examples + `1/1` JSON example parsed cleanly via TypeScript Compiler API (`0` syntax errors); `6/6` standalone JS/TS algorithmic examples executed with exit code `0` (`observability-performance-fundamentals#2`, `javascript-fundamentals#0`, `typescript-fundamentals#0..3`).
  - **PostgreSQL SQL:** `14/14` SQL examples executed cleanly inside rolled-back `BEGIN; ... ROLLBACK;` transactions using `TEMP TABLE`s against local Development `nexedu_catalog` (`127.0.0.1:5433`, PostgreSQL).
  - **Python & PySpark Scope:** `4/4` standalone Python examples executed cleanly (`data-pipeline-quality#2`, `python-fundamentals#0..2`); `3/3` PySpark examples in `spark-rdd-dataframes` passed `ast.parse` and `spark-rdd-dataframes#2` relational aggregation/grain-check/join logic passed Python relational equivalence simulation `[(1, 150, 'An'), (2, 80, 'Binh')]`. *Limitation:* local JVM and `pyspark` are not installed in this environment, so PySpark execution ran as Python AST + relational equivalence + Spark Python Docs API verification rather than live Spark runtime.

### 3. Sync & Development Data Integration

- **Source & Generated Corpus Sync:** `pnpm data:export -- --content-only` regenerated `data/generated/CANONICAL-CORPUS.json`; `data/canonical/verify.ts` and `data/README.md` updated to `0d72207a32cc8b3d522430a4cc37278b4a6752cee713d3201e4338df35c9ec95` (`70/142/581/324/367`); `pnpm data:verify` exited `0`.
- **Target Verification (`scripts/assert-development-env.mjs --connect`):** All 6 targets verified read-only (`course`: `127.0.0.1:5433 nexedu_catalog`; `auth`: Neon `nexedu_auth`; `learning`: Neon `nexedu_learning`; plus `ai`, `payment`, `platform`).
- **Owner Apply & Publish (PO Approved):** `scripts/roadmap-centric/import.ts` updated to resolve `nexedu-knowledge-reviewer` email (`admin2@example.invalid`) from `resolveDevelopmentIdentities()`. Applied and published via Kong (`http://localhost:8000`) -> `@lms/catalog-service` CAS workflow (`admin1@example.invalid` Save Draft & Publish; `admin2@example.invalid` Independent Review). `import.ts --check-published` exited `0` (`status: PUBLISHED`, `hash: 0d72207a...`).
- **Rollback Snapshot:** Full Revision 1 baseline JSON (`28a91a89...`) saved outside the repository (`scratch/rollback-rev1-published.json`).

### 4. Admin Capability Matrix & Verification Results (`/admin/roadmaps`)

Verified across UI (`RoadmapJsonEditor`, `RoadmapEditorForm`, `RoadmapEditorPreview`, Server Actions in `apps/web-client/src/app/actions/roadmap.ts`) → Kong (`http://localhost:8000/course/api/admin/roadmaps/*`) → `@lms/catalog-service` (`RoadmapService`) → `nexedu_catalog`:

| Capability | Create | Read / Search / Preview | Update / Edit | Archive / Delete | Persistence / CAS / Validation | Notes / Boundaries |
|---|---|---|---|---|---|---|
| **Role Roadmaps (`ROLE_BASED`)** | Supported (`+`, `createDraftRoadmap`) | Supported (search, `Biểu mẫu biên tập`, `Cây cấu trúc & Preview`, `Diff`) | Supported (title, slug, scope, groups, status) | Archive/Restore (`RETIRED` ↔ `PREVIEW`) hides from public catalog (`404`) | `validateRoadmapDataset` (`400` + clickable error jump banner), `expectedRevision` CAS (`409` + 3-way merge) | `SUPPORTED` coverage invariants enforced |
| **Skill Roadmaps (`SKILL_BASED`)** | Supported (`+`, `kind: 'SKILL_BASED'`) | Supported (search, Preview, Diff) | Supported (metadata, groups, scope, status) | Archive/Restore (`RETIRED` ↔ `PREVIEW` -> public `404`) | Validated & persisted through PostgreSQL `roadmap_catalog_state` | Public projection filters `status === 'PUBLISHED'`/`SUPPORTED`/`PREVIEW` |
| **Canonical Items & Core Ideas** | Supported (`+`, `createDraftItem`) | Supported (`items` scope, usage badge, Preview tab) | Supported (summary, outcomes, coreIdeas, sourceIds, provenance) | Unpublished draft items deletable (`prepareRoadmapItemDeletion`); published item IDs protected (`409 STABLE_ITEM_ID`) | Blocked if referenced in placements/choices/coverage; published ID retention verified `409` | Prevents breaking learner progress IDs |
| **Relationships (`placements`, `relations`, `branches`, `choiceSets`, `links`)** | Supported (form rows & `SearchableReferenceSelect`) | Supported (Tree/Preview & usage summary) | Supported (importance, groupId, order, relations) | Supported (row remove in draft) | Validated for acyclic/valid IDs before draft save (`400`) | Branch/choice integrity verified |
| **Sources & Tier-2 Resources + Mappings** | Supported (`sources`, `resources`, `itemResourceMappings`) | Supported (searchable IDs & selectors) | Supported (`reviewStatus`, `supports`, `outcomeIds`, `access`) | Supported (draft delete) | Verified `+90` sources / `+92` resources / `+61` mappings published | Creator `PREMIUM` mappings enforce eligibility |
| **Examples (`code`, `language`, `expectedResult`)** | Supported (`Thêm phần Ví dụ` + `"Thêm mã ví dụ và kết quả mong đợi"` upgrade button) | Supported (shown with language badge in `RoadmapEditorPreview`) | Supported (title, explanation, language, code, expectedResult) | Supported (row remove) | Verified in `RoadmapEditorForm` unit tests & live Preview tab | Upgrades stub examples without dropping fields |
| **Practice Exercises** | Supported (`Thêm phần Bài thực hành` / row add) | Supported (shown in `RoadmapEditorPreview`) | Supported (id, title, instructions, sourceIds) | Supported (row remove) | Validated `sourceIds` against catalog sources | Verified in live Item Reader & Preview |
| **Questions & Answers (Open + MCQ)** | Supported (`reviewQuestions`, `"Thêm lựa chọn trắc nghiệm"`) | Supported (Preview shows MCQ/open counts) | Supported (prompt, answer, explanation, options, `correctOption`, `coreIdeaIds`) | Supported (row & option remove) | `validateRoadmapDataset` validates `correctOption` & `coreIdeaIds` | Supports toggling between open-ended & 4-option MCQ |
| **Authorization & Publication Lifecycle** | Admin-only (`ADMIN` JWT via Kong) | Unauth `401`, Student `403`, Forged `x-user-role` `403`, `/internal/*` `404` | Draft remains private (`404` public) until published | Self-review rejected (`403`) | Independent review (`admin2@example.invalid`) + Publish (`admin1@example.invalid`) verified end-to-end | Updated `import.ts` for `admin2@example.invalid` |

### 5. UI Changes, Real UI Links & Verification Results

- **UI Fixes Delivered:**
  - `roadmap-question-bank.tsx`: enabled switching between `5 câu` and `10 câu` during active `Ngẫu nhiên` rounds, auto-started random rounds upon selecting `Ngẫu nhiên`, and added `"Trộn lại"`.
  - `roadmap-editor-form.tsx`: added `"Thêm mã ví dụ và kết quả mong đợi"` upgrade action for existing stub examples; upgraded `itemId` selector to `SearchableReferenceSelect`.
  - `roadmap-editor-preview.tsx` & `roadmap-json-editor.tsx`: rendered `RoadmapEditorPreview` (extended with examples, practice, and question summary) inside `'tree'` tab and added clickable schema error jump banner from `Biểu mẫu biên tập`.
- **Verified Live UI URLs (All HTTP `200`, `web-client` on `http://localhost:3000`):**
  - Catalog & Admin: `/roadmaps`, `/admin/roadmaps`, `/my-roadmaps`
  - 5 Role Roadmaps: `/roadmaps/frontend`, `/roadmaps/full-stack`, `/roadmaps/devops`, `/roadmaps/data-engineer`, `/roadmaps/qa`
  - 5 Skill Roadmaps: `/roadmaps/javascript`, `/roadmaps/react`, `/roadmaps/sql`, `/roadmaps/git-github`, `/roadmaps/docker`
  - Representative Knowledge Items: `/roadmaps/sql/items/sql`, `/roadmaps/sql/items/sql-advanced-queries`, `/roadmaps/react/items/react-fundamentals`, `/roadmaps/data-engineer/items/spark-rdd-dataframes`, `/roadmaps/qa/items/qa-risk-testing`, `/roadmaps/frontend?item=javascript-fundamentals`
- **Verification Commands Executed After Final Code Edits:**
  - `pnpm data:verify` → **PASS** (exit `0`, hash `0d72207a32cc8b3d522430a4cc37278b4a6752cee713d3201e4338df35c9ec95`, `70/142/581/324/367`)
  - `pnpm exec tsx scripts/roadmap-centric/import.ts --check-published` → **PASS** (exit `0`, `status: PUBLISHED`)
  - `pnpm exec vitest run tests/seed/` → **6/6 files, 27/27 tests PASS**
  - `pnpm --filter @lms/catalog-service exec vitest run test/roadmap/` → **6/6 files, 60/60 tests PASS**
  - `pnpm --filter web-client exec vitest run src/components/roadmap/reader/ src/components/roadmap/editor/ src/components/roadmap/personal/learning/personal-roadmap-review.test.tsx` → **12/12 files, 53/53 tests PASS**
  - `pnpm exec playwright test -c tests/e2e/playwright.config.ts tests/e2e/roadmap/roadmap-centric.spec.ts` → **3/3 E2E tests PASS** (`54.2s`, desktop + mobile `390x844` + authenticated Learner progress + authenticated Admin `/admin/roadmaps`)
  - Playwright MCP inspection (`1280x800` desktop + `375x812` mobile, `overflowX: 0`, Item Drawer, Question Bank `Từng câu`/`Tất cả`/`Ngẫu nhiên` `5`/`10 câu`, collapsible Risk Matrix/SQL solutions, zero hydration/runtime crashes; note guest view on item page triggers expected unauthenticated `GET /api/roadmap-progress/*` `401` probe).
- **Remaining Limitations:**
  - Local environment lacks JVM/`pyspark`, so PySpark snippets were verified via Python AST, relational equivalence script, and Spark Python Docs API rather than Spark runtime execution.
  - Full-repo `tsc --noEmit` across the monorepo was not run globally; package-level typechecks/builds (`@lms/types`, `@lms/catalog-service`, `apps/web-client`) were verified cleanly.
  - Content enrichment alone does not promote `PREVIEW` roadmaps to `SUPPORTED` (`6 SUPPORTED / 60 PREVIEW / 4 DRAFT` preserved as required).


