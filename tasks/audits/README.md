# NexEdu audit decisions and remaining obligations

[Master Product Plan](../../docs/roadmap/MASTER-PRODUCT-PLAN.md) alone defines product direction, phase status and authorization. Source/config determine implemented behavior. This overview consolidates dated records; it does not claim fresh runtime acceptance or reopen historical stages.

## Current work and official documents

Keep the October 18 Admin/My Roadmap plan and unresolved audit/stabilization records; this cleanup does not close their work. Agent documentation starts at its [README](../../docs/ai-agent/README.md), [Architecture Standards](../../docs/ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) and [Development Master Plan](../../docs/ai-agent/NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md). The [historical ledger](../../docs/ai-agent/archive/agent-1/WP00-EXECUTION-LEDGER.md) preserves Gemini integration and qualification limits; G1 remains PARTIAL. [ADRs](../../docs/decisions/) and [research charter](../../docs/research/CHARTER.md), protocol and measurement documents retain their authority. The [R1-R7 manual UAT guide](../../docs/testing/R1-R7-MANUAL-PRODUCT-UAT-GUIDE.md) remains in use.

<a id="r1"></a>
## R1-R2: canonical catalog and discovery

Course owns canonical Roadmaps, reusable Items, core content, sources/resources and roadmap-local groups, placements, prerequisites/order/optionality/alternatives/branches. Role -> Skill -> Module -> Unit is no longer a required hierarchy. `legacyNodeId` is provenance, not automatic adoption. Independent exact-draft review, CAS and owner publication produce immutable snapshots. R2 Home/Explore/search and graph/list/Item flows use that same published catalog.

October 10 foundation acceptance reported development publication revision 7, content hash `5f306c6093b89e815bb148ca6297cf86108ca6e5bdb1872890dbb9b5fc3146ae`: 20 roadmaps, 34 Items, 119 placements, 32 relations, 78 FREE resources, 111 sources. Historical family assessment: 28/40 accepted bounded, 10 partial, 2 deferred; this is not a release gate or proof all advertised roadmaps are supported. Guest/Learner/Admin journeys and fingerprints were bounded technical evidence; human/product validation remained pending.

Earlier R1.2/R1.3 reviews were **NOT READY**: missing source attribution, incomplete exact outcome/branch mappings and converter-baseline upgrade, unsupported RFC section attribution, and stale coverage. Later R1 technical closure does not retroactively accept that candidate. The exact negative checkpoint and frozen source/candidate hashes remain [locally preserved](../../docs/evidence/roadmap-centric/R1-TECHNICAL-CHECKPOINT.md).

<a id="r3"></a>
## R3: self-reported progress

Learning owns progress `(user, catalogRevision, item)`; reused Items share progress within a revision. Per-roadmap cursor/choices remain separate. Owner API reads preserve service DB isolation. Reading/progress cannot create mastery, grades, certificates or entitlement. Obsolete navigation responses must not overwrite the current Item; auth refresh/cookie handling and request timeouts remain part of the contract.

<a id="r4"></a>
## R4: My Roadmap

Learner-owned structures use explicit preview/adoption, CAS and idempotent replay, retaining notes/context/choices/progress. Legacy conversion is voluntary and exact-ID based. No guessed-title mapping, silent migration, enrollment repin or learning-history rewrite. Structure editing remains separate from shared self-report history and official mastery.

<a id="r5"></a>
## R5: Creator resources

Mapping identifies an exact resource/version/selector and supported Item outcomes. Admin review and owner publication are independent. Mapping grants neither entitlement nor canonical editorial ownership. Revoke removes current materialization while preserving retained pins, purchases, versions and delivery obligations. Media authorization, caption/provenance, private-byte and recovery boundaries remain required.

<a id="r6"></a>
## R6: legacy cutover

Retire duplicate creation/promotional entrypoints while retaining obligation reads/writes and exact enrollment/version/purchase history. No blanket redirect, hard deletion, fabricated recovery or silent migration. Historical Course V1/V2 recovery remains **H1 PENDING ORIGINAL BACKUP/PROVENANCE**; synthetic fixtures do not prove original purchased delivery restored.

<a id="r7"></a>
## R7: coverage and reported closeout

The October 13 record reported R5/R6 technical resolution and R7 WP01-WP08 **IMPLEMENTED & TECHNICALLY ACCEPTED**, only for recorded development journeys. It did not prove every rollback/permutation, per-request 50/200-item gates, production SLA, original-course recovery, provider settlement or human outcomes.

SUPPORTED requires scoped required/recommended outcomes and branches, useful content, suitable free sources, a valid journey, independent exact-draft review and owner publication. Counts, crosswalks and test totals cannot promote a roadmap.

**Unreconciled snapshots:** Master Plan records an October 13 observation of 20 PREVIEW and an earlier R7 claim of 20 SUPPORTED. Current checked-in source/export contains 70 roadmaps / 142 Items, 61 PREVIEW / 9 DRAFT; an older test expects 45 public roadmaps. No database query or publication occurred in this cleanup. These are distinct dated/source observations, not evidence of the current PostgreSQL publication or authorization to change badges.

<a id="stabilization"></a>
## Stabilization / manual UAT handoff

October 13 handoff: **READY FOR MANUAL UAT WITH DOCUMENTED LIMITATIONS**, 141-case guide; not human PASS or authorization for R8/R9. SMTP/reset-email delivery and SePay real QR/webhook/settlement remained deferred. Public Creator-mapping demo fixture was missing because publishing the shared draft would include unrelated changes; historical technical fixtures do not establish present availability. A runtime interruption was recovered but its original trigger remained unknown. H1 and editorial PREVIEW/SUPPORTED reconciliation remain explicit limits.

<a id="data"></a>
## JSON classification and ownership

- Authored inputs: `data/canonical/`; single compiled importer/tooling input: [data/generated/CANONICAL-CORPUS.json](../../data/generated/CANONICAL-CORPUS.json). Removed task copy had identical SHA-256 `31172f0908ba23d780d94f21677ab027d347b01c1cb8e90f932280ead9ca13a7`. Semantic content hash remains `5d0c6af5b3ee01ccfbb6fd1693c12c7a80def36ed59c88b1735f30d274ebf438`. These files do not replace Course-owned PostgreSQL runtime draft/publication state.
- [Roadmap evidence](../../docs/evidence/roadmap-centric/) retains source/destination checks, manual coverage review and the byte-identical `history-before.json` consumed by `scripts/roadmap-centric/history-check.mjs`. They are not another dataset.
- Retained `WAVE-A-COVERAGE.json` is a projection, current raw hash `53fad098014ac747c44c4ebd6e43b60f7f40e4cf083e3a0d98d4511023f47cb6`, different from R1 stale-candidate hash `39f23bcd7e0c0d39793e53d223549c9daa687fe3cc8a4fcd9e67a27de6e315fe`. It cannot verify that earlier freeze. Normal export no longer overwrites it or duplicates the corpus.
- Knowledge research JSON is source-selection evidence, not imported foundation data. Active authored legacy inputs remain `scripts/knowledge-foundation/dataset.ts` and `learning-references.ts`.
- Fresh resource/link checks default to ignored `tmp/`; they no longer overwrite acceptance snapshots. Do not recapture a historical fingerprint to make a comparison pass.

<a id="knowledge"></a>
## Knowledge-first and core workflow acceptance

Former hierarchy/blueprint is superseded for product direction. [Knowledge evidence](../../docs/evidence/knowledge-first/) retains authored explanation/source-selection/Unit-granularity research and the baseline consumed by `history-fingerprint.mjs`. Dated foundation acceptance: revision 24, 54 nodes, 22 Units, 177 questions/answers, 38 sources. Reference acceptance: revision 65, 59 references (3 VI / 56 EN), 101/101 link checks at that snapshot. Availability is not copying/training permission, effectiveness or current health.

Core-product-workflows reported final 15/15 browser cases across eight specs in development: exact-version mapping/publication, retained learner history, self-review `affectsMastery=false`, permission/recovery and bounded fixture cleanup. It accepted selected technical flows, not the entire former hierarchy, human capacity/effectiveness/WTP or settlement. Completed implementation steps and duplicate intermediate reviews are retired.

<a id="legacy"></a>
## M-stage records and remaining obligations

| Retained record | Specific reason / boundary |
|---|---|
| [M1](next-stage/M1-product-commitment-and-platform-responsibility.md) | Bounded product-contract closure; research charter links section 16 and its inherited HOLD/partial boundaries. |
| [M2](next-stage/M2-knowledge-foundation.md), [M3](next-stage/M3-continuous-learning-journey-and-grounded-personalization.md) | Bounded foundation/journey acceptance and O1-O4 v6 limits; frozen M5 links these paths. |
| [M4](next-stage/M4-creator-ecosystem-with-additive-value.md) | Exact editorial approvals/hashes and section 18 anchor referenced by frozen M5. Section 19.5 closes selected development public-contribution scope; paid capacity/admission and human/provider qualification deferred. |
| [M5](next-stage/M5-ai-capability-platform.md) | Entire byte-identical record required by frozen-prefix claim/replay verification. Bounded development closure; S2/S5 generative safe-off/reject, not provider/production or human PASS. |
| [M6](next-stage/M6-product-optimization-register.md) | M6-1..5 bounded technical DONE; M6-6 PARTIAL, frozen 50/200 gate NOT RUN; **M6 NOT CLOSED**. Does not authorize resuming an old backlog. |
| [Core findings](next-stage/NEXTEDU-CORE-AUDIT-RESULT-REGISTER.md) | F01-F25 diagnostics and scope. Original whole-system audit gate **PENDING**; dated findings are not claims subsequent fixes never happened. |

<a id="core-audit"></a>
### Core audit evidence and retired indexes

[Core evidence](../../docs/evidence/core-audit/) retains runner/runtime results, before/after/final captures, exact/additive history comparisons, schema diffs, failure contexts and substantive owner findings. The 20 retired JSON inventories/maps had no code/test/CI reader; their per-case annotations are no longer a local maintained index. Original tracked annotations remain retrievable in Git below.

Dated accounting: 1,263 files (1,081 initial + 182 supplemental), 960 parsed source files, 377 declared routes, 92 unused-export candidates; 1,512 declarations / 250 files, no missing/duplicate case IDs. This was metadata accounting, **not semantic whole-source review, runtime authorization or product PASS**. Setup side effects stayed SECTION/UNKNOWN, including 997 case rows pending setup review. External/dynamic consumers, full route-by-route current-account/internal-scope matrix, semantic SQL/index/FK/default reconciliation and normal editorial lifecycle coverage were incomplete. Removing indexes does not authorize removing their source/test candidates.

F14 GoalPlan history residual: **cause UNKNOWN / KEEP / no repair**. F15: retain coverage limits. F18 schema/index candidates: **KEEP / no DDL or removal**. Reconciliation diagnostics remain OPEN. Human workload/SLA/usefulness/learning effectiveness/WTP remain **HUMAN VALIDATION PENDING**; production/provider settlement not qualified. Preserve raw supporting results; no frozen replay or database mutation during cleanup.

<a id="legacy-plans"></a>
### Retired plans and exact originals

R1/R3/R4 checkpoints, R4-R7 execution plans, work-session/acceptance reports, superseded reconciliation/direction aliases, knowledge blueprint/plans/duplicate audits, Pre-M6/Simplification/Five-Lanes/audit plans and six M6 execution plans are consolidated here. No new archive/backlog is created. Their detailed steps are not active instructions.

Exact tracked originals and retired inventory annotations: [revision 82063e0514db9204f2cad6ca9295ab0351a5b9c0](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/tree/82063e0514db9204f2cad6ca9295ab0351a5b9c0/tasks/audits). This locator supplements locally retained acceptance measurements; it does not replace unique/frozen evidence.
