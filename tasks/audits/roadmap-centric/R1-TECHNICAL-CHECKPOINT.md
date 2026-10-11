# R1 canonical technical checkpoint — 2026-10-11

Authority: [Master Product Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md) §10. The authorized Roadmap model is **Roadmap → Groups → Items → Relations/Branches/Choices → Resources + Coverage/Provenance**. The earlier versioned contract and its blockers below are historical, superseded by the canonical development reset. Course/payment/enrollment versioning remains outside this change.

## Current canonical verification

**R1 CLOSED: EDITORIAL WORKFLOW TECHNICAL PASS; DATA & COVERAGE FOUNDATION READY.** Data Agent canonical handoff is complete. Source modules, canonical export, seed and owner snapshots use the same model. R2 remains planned and requires separate authorization; no commit or deploy.

Final canonical content hash: `83e90fc7d270d0f1e449ee9d00bd73c48b856299775477b7528c7bc405641c01`.

- Preserved **70 roadmaps = 20 Master Plan + 50 expanded testing** (11 Role / 59 Skill), 139 Items, 305 placements, 191 relations, 213 resources and 284 sources. There are 11 examples and 11 questions; 82 Items are reused across roadmaps. Counts describe the corpus, not accepted coverage.
- Six Wave A minimum scopes plus Backend Java/Spring/PostgreSQL branch are CONTENT READY for technical scope. Other manifests remain PARTIAL; historical 40-family crosswalk retains its bounded dispositions. Public API/UI expose only the 20 PREVIEW roadmaps; all 70 remain in the canonical artifact, Admin and internal snapshot. Expanded DRAFT routes and progress return 404.
- Development reset touched only Course Roadmap catalog and Learning Roadmap progress/cursor/state tables. Seed uses `CANONICAL-CORPUS.json` directly; source arrays export the identical dataset. Unrelated Course/payment/enrollment history and versioning remain intact.
- After browser scenarios, the exact reviewed hash completed independent actor Review → Publish again. `import.ts --check-published` confirmed PUBLISHED state, full draft hash and public projection equality. Two consecutive `import.ts --apply` calls both retained CAS revision 9 without writes; this is concurrency state, not a content version.
- Removed unused old model modules, conversion generators and composition artifacts, plus one-time reconciliation/reset scripts and browser failure artifacts. Final scoped caller scan found no `roadmap-v2`, v2 generator/artifact or legacy Roadmap caller in apps/packages/services/scripts/tests; obsolete field names remain only in explicit validator rejection/tests. `git diff --check` passed.

- One draft and one published dataset; stable Item IDs shared across roadmaps and progress. CAS revisions prevent concurrent overwrites only. No Roadmap schema/content/learning version, pinning, conversion importer or compatibility adapter.
- Owner validates all references, sources/provenance, exact outcome → core idea → free resource mappings, DAG/order, branches/choices and prerequisite closure. Optional questions/references are validated. Duplicate public slugs and obsolete nested version fields are rejected.
- Draft save invalidates review; every editor of the draft is excluded from review; review is bound to the exact dataset hash. Publish requires that review. Premium Course selectors remain owner-verified and unavailable optional resources do not block free core.
- Canonical importer validates by default, imports through Kong/owner CAS, skips unchanged data and publishes only an explicitly reviewed hash with a separate development reviewer actor.
- Admin forms support CRUD, source/content/mapping/coverage/branch editing, preview/diff, import diagnostics, local export and conflict comparison. Invalid input, network failure and 409 retain local edits.
- Root causes fixed: missing source registrations and positional coverage mappings; incomplete Backend Java/Spring/PostgreSQL branch; stale generated Prisma under `dist`; Next server-action 1 MB limit rejecting the full catalog. Development startup synchronizes Prisma artifacts. Dataset UTF-8 bound is 7.5 MB; Web action and Course body limits are 8 MB.

Fresh checks in the canonical implementation:

| Check | Observed result |
|---|---|
| Shared canonical Roadmap + return-intent tests | 90/90 PASS |
| Seed/coverage/optional-evidence validation | 2/2 PASS |
| Course roadmap service/controller | 6/6 PASS |
| Learning stable-ID progress | 4/4 PASS; removed cursor/choice omitted from current-catalog reads |
| Kong/Neon runtime integration | 4/4 PASS; six scopes/free resources, forged-role rejection, shared progress/CAS/choices, CRUD and review/publish/delete with scenario restoration |
| Development migrations | Course 42 and Learning 36 migrations; both schemas up to date |
| Web, Course, Learning TypeScript; shared types build | PASS |
| Maintained Playwright guest/learner/Admin journeys | 3/3 PASS; mobile 390px, login-return, shared status/refresh, invalid/network/409 retention |
| Playwright MCP six Wave A routes | All six headings/Item links resolve, scope and PREVIEW disclosed; SQL at 390px has no overflow; expanded DRAFT is unavailable |

Final independent read-only source review and focused re-review cleared all P1/P2 findings at the hash above. Fixes include public DRAFT visibility, precise Linux process/permission/network citations, data-modeling key/cardinality versus denormalization attribution, SUPPORTED branch/required Item coverage gating, and four missing Git/HTTP outcomes in parent and branch manifests. The reviewer independently validated the canonical/public projections and support-gate cases; implementer runtime/browser checks supply the executed API/UI evidence.

Final commands: `pnpm exec tsx scripts/roadmap-centric/export-catalog.ts`, validation-only `import.ts`, `pnpm exec vitest run tests/seed/roadmap-catalog.test.ts`, `ROADMAP_RUNTIME_TEST=true pnpm exec vitest run tests/integration/roadmap-centric-runtime.test.ts`, and `E2E_SKIP_SEED=true pnpm exec playwright test tests/e2e/roadmap-centric.spec.ts --config tests/e2e/playwright.config.ts`. Export hash remained unchanged; seed 2/2, runtime 4/4 (151.72s), final browser 3/3 (55.8s). The first browser run had a temporary SQL service-unavailable response; direct Kong API and MCP SQL navigation then returned 200, and the complete unchanged suite passed. Earlier runtime checks during Nest watcher restarts were rerun only after service readiness. No retry adapter or alternate runtime was added. Expected anonymous progress 401 is not a zero-console-errors claim.

Browser scenarios and independent reviewer **actors** are technical/development evidence. Independent source review does not establish human content validation. Usefulness, learning effectiveness and actual editorial staffing remain **HUMAN VALIDATION PENDING**.

## Historical versioned checkpoint — superseded

The remainder preserves the dated failure/review evidence from before the canonical reset. Its disposition, commands, compatibility obligations and Product Owner question do not govern current R1.

**Disposition: partial technical evidence; R1 remains open.** R1.1's prior `VERSIONED ROADMAP DATA CONTRACT READY` status and dated evidence in Master Plan §10 remain unchanged. R1.2 and R1.3 have not met their exit criteria. The frozen candidate corpus is not ready for content acceptance or publication: all roadmaps remain `PREVIEW`, all review stamps remain `PENDING`, and no `CONTENT READY` claim is made. After the final frozen checks, no implementation fix, retry, or source-page fetch followed.

Authority: [Master Product Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md) §§0 and 10. The results below are technical/development evidence. They do not establish human usefulness, learning effectiveness, reviewer capacity/SLA, willingness to pay, or authorize R2, publication, deployment, or production operation.

## R1.2 — normal editorial workflow

### Focused code review and checks

The independent scoped re-review addressed the four findings raised in the Course and Web reviews:

- Course P1: publish now reconstructs review stamps from the server-owned trusted envelope and refuses a changed normalized draft; missing trusted-envelope state requires re-review.
- Course P2: per-item self-review rejection applies to pending approval/provenance work; exact trusted historical stamps remain usable.
- Web P1: branch coverage options come from the branch's own scope outcomes.
- Web P2: Item deletion previews effects, blocks nested references, and removes draft revisions and item-resource mappings together after confirmation.

The reviewer found no new breakage within those four fixes. Recorded implementer checks were Course roadmap service/controller **28/28**, shared types roadmap v2/editorial **36/36**, and Web editor **22/22**. After the refinement snapshot was frozen, these suites were run once more and produced the same counts:

| Check | Command | Result |
|---|---|---|
| Course owner roadmap | `pnpm.cmd --filter @lms/course-service exec vitest run test/roadmap/roadmap.service.test.ts test/roadmap/roadmap.controller.test.ts --reporter=dot` | 2 files, 28/28 passed; exit 0 |
| Shared v2/editorial | `pnpm.cmd --filter @lms/types exec vitest run test/roadmap-v2.test.ts test/roadmap-editorial-v2.test.ts --reporter=dot` | 2 files, 36/36 passed; exit 0 |
| Web editor | `pnpm.cmd --filter web-client exec vitest run --config vitest.config.ts src/components/roadmap/roadmap-editor.test.tsx src/components/roadmap/roadmap-editor-form.test.tsx src/components/roadmap/roadmap-editor-helpers.test.ts src/components/roadmap/roadmap-editor-preview.test.tsx --reporter=dot` | 4 files, 22/22 passed; exit 0 |

Recorded static checks also include Course `tsc --noEmit` and build passing, Web project `tsc --noEmit` passing, and targeted Web ESLint with zero errors and 25 warnings. The Course build needed the previously scoped escalation after the default sandbox reported `EPERM` for locked `dist/lib/media-client.*` files. That earlier build restriction was resolved; it is not the current candidate-builder failure. The independent re-review read the focused assertions and source but did not itself rerun those checks.

### Development runtime observations

The Admin draft save advanced the converted v2 draft from revision 7 to 8 while the public v1 catalog remained revision 7. The draft stayed unreviewed. Same-editor review returned HTTP 403; a save using stale expected revision 7 returned HTTP 409. A subsequent state read still showed draft revision 8, publication revision 7, and no review. Those 403/409 outcomes are expected rejection behavior for the exercised scenarios, not defects.

The real runtime check reported Auth `/readyz`, Course `/readyz`, Web `/`, and Kong public catalog reads at HTTP 200. The catalog stayed schema v1, revision 7, with 20 roadmaps. A later Admin login through Kong returned HTTP 502; its cause was not established. No further diagnosis or restart was performed. At 1280×720 and 390×844 the Admin editor had no horizontal overflow; browser console had zero errors and zero warnings. Keyboard navigation was only partly observed, so full keyboard acceptance remains unverified.

Read-only historical checks observed Course publications 1, 2, 3, 5, and 7; Learning pins/cursors 1, 3, and 5; no roadmap Item progress; and `history-check.mjs` output `{"checked":11,"changed":[]}`. The preserved `history-before.json` SHA-256 is `F49C13D1E31DAE0FAF21D13B4E26EC3EEF3B36E1C496C8B4D2BEEA3307F0188E`. The exercised Admin flow did not review or publish.

### R1.2 gaps

Live acceptance remains incomplete for normal CRUD coverage, invalid-input behavior, network-failure recovery, UI-level stale-save retention, and the full branch coverage workflow. Full keyboard acceptance was not observed. `tests/e2e/roadmap-centric.spec.ts` still has an obsolete Admin JSON test; it was not changed or run. The unknown-cause Kong Admin login HTTP 502 also remains unresolved. These limits prevent `EDITORIAL WORKFLOW TECHNICAL PASS`.

## R1.3 — Wave A coverage

### Frozen candidate and focused checks

The frozen candidate composes Networking/Backend content and registers the Java/Spring/SQL/Git sources. It is still a draft candidate only. An independent read-only review returned **NOT READY**. It verified source composition, inspected current mappings and guards, and found the following acceptance blockers at the frozen snapshot.

### Independent review findings

1. **P1 — Four security citations are not registered, so candidate construction fails.** `scripts/roadmap-centric/wave-a-network-backend-content.ts:45-49,150-176` references `backend.owasp.rest-security`, `backend.owasp.authorization`, `backend.owasp.session-management`, and `backend.mdn.cookies`; none exists in the registered source modules. The builder filters citations at `scripts/roadmap-centric/dataset-v2-wave-a.ts:331-334` and throws when an idea has no valid source. The failure output is recorded above.
2. **P1 — Requirement mappings attach unrelated outcomes, ideas, and resources.** `dataset-v2-wave-a.ts:414-428` creates mappings from all sources cited anywhere in an Item; `:433-469` selects the first eligible Item, its first content outcome, and all its ideas/resources for each requirement. The Networking DNS/TLS requirements at `:106-108` map only to `networking-fundamentals`; Backend identity security at `:48` omits `backend-api-security`; Java, Spring Boot, SQL, and Git minimum mappings at `:57-100` still nominate the catch-all Items. Split candidate Items in `wave-a-content.ts:130-402` are therefore not mapped to all applicable minimum outcomes. Exact outcome → ItemRevision → core-idea → suitable free-resource mappings remain absent.
3. **P1 — The offered Backend Java/Spring/PostgreSQL branch lacks placements and closure.** The builder appends minimum candidates as generic placements without branch membership, choice, prerequisites, or reasoned order at `dataset-v2-wave-a.ts:496-517`; the `backend.java` manifest at `:575-596` filters to already branch-tagged placements and only uses Java-only specs. It does not establish the Master §6 shared Backend + Java + Spring Boot + PostgreSQL route, including required API/security, tests, CI/deployment, and shared networking outcomes. Valid-route prerequisite closure and meaningful ordering are not evidenced.
4. **P1 — Importer has no guarded conversion from the saved converter-v2 baseline to the expanded candidate.** `scripts/roadmap-centric/import-v2.ts:68-79` upgrades only the exact v1 snapshot. On v1 schema mismatch, `:87-91` accepts only a v2 draft already equal to the candidate; `scripts/roadmap-centric/import-v2-guards.ts:49-56` rejects other v2 datasets after normalizing review stamps. Runtime has already saved the normal converted baseline as revision 8 (`r12-converted-v2-baseline-r7.json`); that baseline differs from the expanded candidate. No baseline-to-candidate identity/trusted-review-preserving upgrade path is present, and no import/apply was attempted.
5. **P1 — Coverage artifact is stale.** `tasks/audits/roadmap-centric/WAVE-A-COVERAGE.json` has `generatedAt: 2026-10-10` and predates the frozen source edits. The current writer did not load; the artifact cannot evidence this candidate's complete 20-roadmap/40-family crosswalk or six-scope mappings.
6. **P2 — RFC 1812 evidence is too shallow for the route claim.** `wave-a-network-backend-content.ts:358-363` cites `network.rfc1812` for `network-addressing-routing.forwarding`, while `wave-a-network-backend-sources.ts:127-140` records only title/table-of-contents inspection. The recorded handoff says to omit this citation absent section-level evidence. The idea also cites the inspected Loyola IPv4 chapter for the beginner route outcome; RFC 1812 is the unsupported extra citation.
7. **P2 — Content provenance dates predate the cited source inspection.** `dataset-v2-wave-a.ts:355` caps enrichment `accessedAt` at `2026-10-10`; new Item revisions derive `accessedAt` from `editedAt` at `:704-705`, and the default candidate supplies `editedAt` `2026-10-10` at `:832-840`. The new Networking/Backend and Java/Spring/SQL/Git sources record inspection date `2026-10-11` (`wave-a-network-backend-sources.ts:3-4`; corresponding Java source module). The revision provenance therefore predates its recorded source basis.

The final refinement run of `pnpm.cmd exec vitest run tests/seed/roadmap-centric-v2-dataset.test.ts --reporter=dot` exited 1 with **1 passed, 4 failed**. All four draft-builder tests failed before assertions at `http.validation-ownership`: `backend.owasp.rest-security` is referenced but absent from the source registry (`scripts/roadmap-centric/dataset-v2-wave-a.ts:333`). Therefore the exact Java I/O mapping assertion did not execute. The single passing assertion only confirms the existing historical snapshot has 34 legacy Item IDs, 20 roadmaps, and all 40 historical family records with its recorded counts; it does not prove the current builder can regenerate that snapshot.

The single post-freeze seed/importer run was:

```text
pnpm.cmd exec vitest run tests/seed/roadmap-centric-v2-dataset.test.ts tests/seed/roadmap-centric-v2-import-guards.test.ts --reporter=dot
exit 1
Test Files  2 failed (2)
Tests       6 failed | 2 passed (8)
```

Four dataset tests and two importer tests stopped while constructing the candidate, with `Enrichment idea has no valid source registry attribution: http.validation-ownership` at `dataset-v2-wave-a.ts:333`. The two passing tests are not evidence that the current candidate can be built. No retry or source change followed this failure.

The one recorded artifact-generation attempt,
`pnpm.cmd exec tsx scripts/roadmap-centric/write-wave-a-coverage.ts`, exited before module loading with `uv_os_get_passwd returned ENOMEM` during Node `os`/`tsx` temporary-directory setup. The command was not retried. `tasks/audits/roadmap-centric/WAVE-A-COVERAGE.json` was not regenerated and is **stale relative to the frozen source edits**; it cannot be used as evidence for current mappings or readiness.

### Remaining R1.3 gaps

- Four referenced source records are absent: `backend.owasp.authorization`, `backend.owasp.rest-security`, `backend.owasp.session-management`, and `backend.mdn.cookies`. Earlier page inspections did not leave source metadata evidence, so these records were not reconstructed from memory. The exact claim-to-source check and Java I/O assertion were not reached.
- `scripts/roadmap-centric/dataset-v2-wave-a.ts` still chooses the first eligible Item and first content outcome for coverage instead of implementing exact mappings across every required/recommended outcome, core idea, and eligible free resource. The required split/composition and branch/order/prerequisite-closure corrections are incomplete.
- The independent review inspected the importer and found no guarded converter-baseline-to-candidate upgrade: the v1 path only accepts the exact v1 snapshot, while the v2 mismatch path rejects any dataset differing from the final candidate. The known converted baseline (`tmp/r1-development/r12-converted-v2-baseline-r7.json`) differs from that candidate, so the current code cannot safely upgrade it. The two candidate-based importer test assertions could not run because candidate construction fails; no live importer run was attempted.
- `network.rfc1812` lacks captured section-level evidence for the claim and remains cited by the frozen candidate. Do not count it as reviewed support unless that citation is removed or adequate evidence is recorded. Linux, tests, CI, deployment/configuration/secrets, and Spring deployment outcomes remain incomplete for this module.
- The coverage artifact is stale. The bounded independent review completed with a `NOT READY` verdict; substantive content acceptance did not pass. No candidate import, review, or publication was performed.

These gaps prevent `DATA & COVERAGE FOUNDATION READY` and Wave A `CONTENT READY`. All 20 public roadmaps remain `PREVIEW`; all candidate content/manifest reviews remain `PENDING`. The reviewer did not fetch source pages, rerun tests, run import/apply, regenerate the artifact, or mutate database/browser state. Source suitability is evaluated only from recorded inspection evidence.

## Evidence classes and closeout boundaries

- The original red tests in the R1.2 fix reports were run before their fixes to demonstrate the reported regressions. They are historical test-first evidence, not current failures.
- Earlier default-sandbox Course build `EPERM` was resolved by the scoped build run recorded by the implementer. It is not a current failure. The final coverage writer's `uv_os_get_passwd ... ENOMEM` is a separate current command failure, was not retried, and left the coverage artifact stale.
- Runtime 403 self-review and 409 stale-CAS responses were expected. The current verification failures are the missing source attribution in candidate construction and the unresolved acceptance gaps above.
- A prior source-reference `tsx` check was not run after `uv_os_get_passwd ... ENOMEM`; no result is inferred from it.
- No source, database, publication, runtime state, or test data was changed by this closeout. No commit, deployment, R2 work, or human validation occurred.

## Remaining Product Owner decision

R1 remains open at the existing §10 gates. The Product Owner can decide whether to continue technical remediation and fresh review of the listed R1.2/R1.3 gaps under the existing R1 authorization, or to pause and explicitly amend acceptance scope in the Master Plan. Partial evidence does not qualify as R1 exit; R2 still needs its separate authorization after R1 acceptance.

## Evidence sources

This checkpoint preserves the actionable results and exact final commands from `tmp/r1-development/r12-backend-fix.md`, `tmp/r1-development/r12-web-fix.md`, `tmp/r1-development/r12-fix-rereview.md`, `tmp/r1-development/r1-runtime-report.md`, `tmp/r1-development/r13-network-backend-report.md`, `tmp/r1-development/r13-refinement-report.md`, and `tmp/r1-development/r1-partial-review.md`. The refinement report records the frozen candidate file hashes and the stale coverage-artifact hash. Those reports remain supporting dated evidence; this checkpoint and the Master Plan §0/§10 carry current R1 disposition.

Frozen refinement SHA-256 values, transcribed from that report:

| File | SHA-256 |
|---|---|
| `scripts/roadmap-centric/dataset-v2-wave-a.ts` | `36DBB30B93FDAF3B3F4E0F6FEFDC762D2F8DD8C2464CC5D67E0F5010C76FE3C4` |
| `scripts/roadmap-centric/wave-a-content.ts` | `7E4616DBA40126106850DB3E9D33643C0FA02AA51C378347A87DEC1BA075D5E9` |
| `scripts/roadmap-centric/wave-a-network-backend-content.ts` | `22A73CF4C41DBC5254025FE0EE8938544AAF9BD19ED8C3090EF7F875498EC7FB` |
| `scripts/roadmap-centric/wave-a-network-backend-sources.ts` | `27D2B3F67C956C47EC3F24F08B595AD55ADAA0DE9BEC7BC18169768D2865AEBE` |
| `scripts/roadmap-centric/wave-a-java-spring-sql-git-sources.ts` | `52711C0F68636F2DB8AC7FD93CC3E8884BB2A7A97E01FD7CB2049EB529064DC2` |
| `tests/seed/roadmap-centric-v2-dataset.test.ts` | `AAA2E4D5A23B9F9331DB47D93BB9FA805F40E80BF7B54153B692DD6D17BF2D92` |
| `tasks/audits/roadmap-centric/WAVE-A-COVERAGE.json` (stale) | `39F23BCD7E0C0D39793E53D223549C9DAA687FE3CC8A4FCD9E67A27DE6E315FE` |
