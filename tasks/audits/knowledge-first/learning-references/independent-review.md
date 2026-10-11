# Learning References — Independent Review

**Reviewed:** 2026-10-09  
**Disposition:** No actionable source-level findings in the reviewed scope. This is a bounded technical review, not publication approval or human validation.

## Reviewed identity and scope

- Evaluated dataset identity reported for this review: `f04e1b9f6b412b896fe048dd021079ed97e8e98c754ae3204d5b1df5a0e7dc0f` (JSON-stringified dataset).
- Scope included research and link-check records; the 22-Unit registry and citation replacement/alias logic; shared dataset validation; draft import/update and explicit publication gates; service snapshots; and reference presentation/editor UI.
- No tests, database operations, browser checks, or runtime checks were run, as required by the review task. Git diff inspection was unavailable because Git rejected the workspace as dubious ownership; no Git configuration was changed. Findings therefore describe the current source and checked-in review evidence, not a verified patch delta.

## Findings

None.

## Evidence and limits

- `scripts/knowledge-foundation/learning-references.ts:7-15` keeps source metadata in a shared registry and stores each Unit reference with explicit `supports`, `coreIdeaIds`, and optional section/timing. The entries reviewed use bounded mappings; where a language-specific source is documented as a machine translation, the note says so and directs comparison with English terminology. The reviewed records do not present pending chapter-only video leads as watched resources.
- `scripts/knowledge-foundation/dataset.ts:55-80, 103-136` merges references into the existing source registry, resolves aliases, applies scoped citation replacements, and retains learning references on Unit content. The shared validator checks source provenance and metadata, reference source/type/language/category, unique valid core-idea IDs, and direct-video timing constraints (`packages/types/src/knowledge-foundation-validation.ts:11-38, 82-103`). Structural validation does not prove that a cited source substantively supports every mapped idea; that remains an editorial claim bounded by the research records.
- The research notes describe direct body inspection separately from landing-page or video metadata checks and record link-only use. The current link-check record is bound to the evaluated dataset hash and reports 101/101 URLs reachable at its recorded check time. It explicitly does not establish factual accuracy, teaching quality, rights to reproduce content, or that video metadata means the video was watched (`tasks/audits/knowledge-first/learning-references/link-check.json`). Research notes are source-review evidence only, not learner usefulness or learning-effectiveness evidence.
- Draft import and draft refresh are distinct from publication. Publication requires an explicit review note, exact reviewed dataset hash, and stored graph equality before separate review/publish owner calls (`scripts/knowledge-foundation/import.ts:7-14, 47-83`). Reference sources are included in public Unit snapshots (`services/course-service/src/knowledge/knowledge.service.ts:594-604`). The learner presentation renders only references whose source is in the returned snapshot and shows type, language, scoped support text, section and supplied video timestamps (`apps/web-client/src/components/knowledge/KnowledgeReferences.tsx:15-58`).
- Source and code review cannot establish current external page state beyond the dated link-check evidence, nor whether learners find these references useful. Any human usefulness or learning-effectiveness criterion remains **HUMAN VALIDATION PENDING**. No publication or stage-closure claim follows from this disposition.

## Follow-up review — development publication and pinned Learning Path

The parent reports that the exact dataset hash above was published to the development graph at revision 65. The parent also reports shared/dataset 30/30, Course Knowledge/Mapping 26/26, Learning Knowledge 21/21, read-only Gateway integration 8 PASS with one lifecycle case intentionally skipped, Guest/Admin browser 3/3, scoped TypeScript/ESLint PASS, and 16 unchanged history fingerprints. These are supplied verification results, not checks rerun or independently observed in this review. The learner browser check was still running when this update was made and is not counted as a PASS.

Read-only source tracing found the Learning Path reference flow consistent with the path's pinned graph revision:

- `services/learning-service/src/knowledge/knowledge-learning.service.ts:329-332, 533-565` loads a path's `graphRevision`, requests that exact snapshot, and hydrates item `content` and `sources` from its Unit publication. It does not substitute the current graph for path detail.
- `services/learning-service/src/knowledge/course-knowledge-client.ts:55-76` sends `graphRevision` to Course and rejects a response whose revision differs. `services/course-service/src/knowledge/knowledge.service.ts:428-433` selects publications for that revision.
- `apps/web-client/src/components/knowledge-learning/KnowledgePathDetailWorkspace.tsx:186-190` displays the item's revision and renders `KnowledgeReferences` from that item's snapshot-backed `sources` and `content.learningReferences`. Its empty-content state is explicit. Ordinary path edits use the pinned graph; adopting the current graph is an explicit entry rebuild with an expected preview revision (`knowledge-learning.service.ts:343-375`).

No new actionable finding. Research-evidence limitation: `roadmap-research.md` treats roadmap.sh as a link-only coverage aid and distinguishes opened lesson bodies from candidate links; `supplementary-research.md` records scoped body inspections and rejection reasons. These are useful, bounded research records, but this independent review did not refetch those external bodies or independently reproduce the authors' inspection. `link-check.json` is dated 2026-10-09 and verifies HTTP/link indicators only. Vietnamese sources are limited to the inspected narrow scopes recorded in the reports (including the Microsoft Learn cloud introduction and translated MLCC lessons); the research explicitly rejects or leaves pending weaker Vietnamese candidates. This supports the current narrow mappings but is not evidence of comparative learner usefulness.

## Follow-up review — pinned-path browser evidence

Static review of `tests/e2e/knowledge-learning-references.spec.ts` found that the scoped SQL scenario fetches the public Unit's graph revision, creates a path explicitly pinned to it, checks that the API-hydrated `learningReferences` equal that Unit snapshot, checks the visible SQLBolt link/language/revision, and checks a 390px viewport. It creates an independent `APIRequestContext` and archives the path in `finally`, so cleanup does not depend on the browser remaining open once the path ID is known. This is a narrow SQL-path check; it does not establish the broader roleless path composer flow.

**Resolved before rerun — timeout fixture reconciliation.** The initial spec version assigned `id` only after `api.post()` returned, leaving an ambiguous-POST cleanup gap. The updated spec uses a UUID fixture key/title, marks create as attempted before the request, and when the response yields no ID lists paths for the authenticated actor, matches the exact UUID title, and archives only that fixture. The list endpoint is owner-scoped (`services/learning-service/src/knowledge/knowledge-learning.service.ts:323-325`), so another learner's path is not eligible. This resolves the identified gap for the current test implementation; no rerun result is inferred from source review.


The parent reports that the scoped SQL browser test passed 1/1 after its first run. That is supplied evidence and was not independently rerun. The current `TECHNICAL-ACCEPTANCE.md` records this scoped result separately from the earlier broad roleless-path timeout, identifies the absent `module.testing-quality` option, and says the exact fixture `76e0c795-37b1-4303-a46f-ab9f3aae87e2` was archived through the API. At this point in the review, the parent reported the pinned runtime had all 13 modules and the broad scenario rerun was still pending; see the later retest update below.

## Follow-up review — final browser retest report

The parent reports the broad roleless-path retest exited 0 with 1 passed in 1.2 minutes, covering create/edit/resume/self-review. The current `TECHNICAL-ACCEPTANCE.md` matches that report and retains the initial timeout as a historical failure, explaining the then-missing `module.testing-quality` option and recording that the runtime now exposes all 13 modules. It keeps the broad result distinct from the SQL reference test. The parent also reports the SQL scoped retest exited 0 with 1 passed in 1.7 minutes, including UUID cleanup recovery. The final history check is reported as 16 tables with `changed=[]`, and Web `tsc` exited 0. These are parent-reported verification results, not rerun or independently observed here. No further review finding.
