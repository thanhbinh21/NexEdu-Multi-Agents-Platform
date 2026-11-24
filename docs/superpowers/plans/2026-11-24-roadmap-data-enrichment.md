# Roadmap Data Enrichment and Publication Plan

> Execution is inline and autonomous as requested. This plan records the gates; it does not pause execution.

**Goal:** Align canonical Roadmap knowledge and Development publication with the approved target of 21 SUPPORTED, 45–49 PREVIEW, and fewer than five DRAFT records, without claiming support beyond evidence.

**Approach:** Update the existing canonical TypeScript data and generated corpus only where review finds a real content gap. Use the existing Course Owner draft → independent review → publish API with revision/hash/CAS. Hide PREVIEW wording only on public catalog and learning surfaces; retain status in Admin and all public access rules.

**Constraints:** Preserve canonical IDs, graph, source URLs, provenance and learner data. Keep all changes within Roadmap data, publication metadata, required public label presentation and specified documentation. No direct database writes, seed/reset, schema or API changes, production actions, commits or pushes.

## Tasks

1. Audit live Development state through read-only Course owner data and public routes. Record exact status, content and resource counts; compare with source corpus and current target.
2. Independently review the prioritized candidates against Master Product Plan content, coverage, branch and free-resource gates. Enrich only confirmed DATA gaps, validate canonical IDs/relationships and generated-corpus parity, and select the largest gate-qualified SUPPORTED set.
3. Test public PREVIEW presentation, then remove only the “Bản xem trước” badge/text from public catalog, roadmap detail and branch choice surfaces. Keep SUPPORTED disclosure and Admin status labels.
4. Apply the reviewed dataset through Course Owner APIs, requiring a different reviewer from the editor and matching reviewed hash/current revision. Publish eligible PREVIEW and SUPPORTED records without bypassing workflow guards.
5. Verify Development database counts, public catalog, roadmap/item/resource readback and stable links through the normal runtime. Capture requested screenshots and update the Canonical Enrichment, Master Product Plan and latest relevant checkpoint documents with verified results and blockers.

## Review focus

- No SUPPORTED promotion while any required/recommended outcome, offered branch, free resource or route closure remains unaccepted.
- A changed dataset invalidates prior review; publish must use the current independent review hash and revision.
- PREVIEW visibility remains public while DRAFT remains private; role permissions and API logic stay unchanged.
- Public labels must not imply PREVIEW content is supported, and SUPPORTED wording remains evidence-backed.
- Source, stable Item ID, graph and learner-progress identity remain unchanged.

## Execution record — 2026-11-24

See the [Development publication inventory](../../evidence/roadmap-data-publication-2026-11-24/publication-inventory.md) for the full route lists and readback evidence.

- **Audit:** Development revision 53 had 70 Roadmaps, 142 Items, 486 Sources, 221 Resources and 296 Item-resource mappings; statuses were 1 SUPPORTED / 60 PREVIEW / 9 DRAFT. Existing SQL was SUPPORTED.
- **Enrich/review/validate:** final content-only hash `28a91a89238ccefc7f0753a0b5e1ae82e372f0e8c8a2c388f580a57d01bc4469`; 70 Roadmaps, 142 Items, 491 Sources, 232 Resources, 306 mappings. Relative to Git `HEAD`, 12 Item records changed; Items remain 142, Core Ideas 439→440, Examples 215→216, Review Questions 750→756. Totals: 440 Core Ideas, 216 Examples, 756 Review Questions. These are source corpus deltas, not a row-level revision 53 export. Independent language review had no remaining findings; role review confirmed benchmark evidence and publication state.
- **Checks:** `pnpm data:verify` PASS; canonical importer validation PASS; `vitest` focused catalog/shared contracts PASS (18/18); web discovery/explore/journey/public detail PASS (6/6); resource destination check 231/232 reachable. `src.official.cpp` remains HTTP 403/PENDING; new accessible C++ sources were added without changing its URL/provenance.
- **Apply/promote:** existing importer used Development Owner draft CAS at revision 53, exact reviewed hash, a separate `knowledge-reviewer@nexedu.test` review identity and Admin publish. Revision 54 is PUBLISHED with 70/142/491/232/306, statuses 6 SUPPORTED / 60 PREVIEW / 4 DRAFT, 66 public. `--check-published` verified canonical draft and public projection hashes. The workflow reported success; no receipt identifier was emitted by the current script.
- **Public readback:** catalog returned 66 records and no DRAFT; SQL returned SUPPORTED with 7 Items; SQL Item Reader returned review questions/resources; C++ reader returned both new stable resource links. Browser guest pages rendered catalog, SQL roadmap and SQL Item Reader; catalog/learning text has no PREVIEW status label. Screenshots: [catalog](../../evidence/roadmap-data-publication-2026-11-24/catalog.png), [SQL roadmap](../../evidence/roadmap-data-publication-2026-11-24/sql-roadmap.png), [SQL Item Reader](../../evidence/roadmap-data-publication-2026-11-24/sql-item-reader.png).
- **Disposition:** target 21 SUPPORTED / 45–49 PREVIEW / <5 DRAFT is not fully met; all remaining non-DRAFT entries are public PREVIEW and the 4 true drafts remain private. SUPPORTED candidates stayed at 6 because the other routes did not pass full scope, branch, content/resource and learner/runtime gates. Development-only execution; no production, database reset, learner-data mutation, commit, push or merge.
