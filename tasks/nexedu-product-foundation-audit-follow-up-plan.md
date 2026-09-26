# NexEdu Product Foundation — Audit Follow-up Plan

Created: 26/09/2026. Parent: [master audit and implementation plan](nexedu-product-foundation-audit-plan.md).

Purpose: close unresolved contract and runtime evidence after the source implementation checkpoint. Do not repeat the full foundation audit. Keep existing service ownership, APIs and development resources; do not create a parallel database or harness. Never use real payment or bulk-replay the DLQ.

## Live checkpoint — 26/09/2026

| Item | Expected → observed | Root cause → implementation | Automated evidence → runtime evidence → remaining gap |
|---|---|---|---|
| F1 | Exact outcome→unit→criterion→producer lineage → Course Service had no Course outcome crosswalk; lesson FK alone could pin a lesson from another version. | CourseVersion publishes first; PackVersion stores exact outcome label and immutable CourseVersion/lesson pins; criteria and producer IDs stay in Goal Pack/Learning. Validator checks same owner/version, exact unique lesson coverage, and Learning producer preflight; no CourseVersion→PackVersion edge, so no version cycle. | Goal Pack tests 24/24 and Course build PASS. Six-target read-only gate PASS, but no Goal Pack publish runtime yet. Seed mapping/provider preflight still needs runtime verification. |
| F2 | Positive canonical fixtures → normal CourseVersion/Goal Pack publisher calls; stable fingerprint reused for already-published canonical Goal Pack. | Earlier direct CourseVersion/GoalPack snapshots bypassed readiness. Canonical seed now invokes `CourseVersionService.publish` and `GoalPackController` create/publish; failed publisher fixture, verifier checks and two-run runtime replay remain open. | Strict TypeScript check for both canonical seeds PASS; seed architecture tests 9/9. No DB writes or runtime publisher call yet. |
| F5 | Read-only target gate and migration status → all six exact Neon identities PASS; all six owner schemas report `Database schema is up to date!`. | Prior Course/Learning connection failure no longer reproduces on this read-only gate. No migration catalog drift surfaced in `prisma migrate status`; deploy/no-op and reseed wait for F1–F4 source gates. | `node scripts/assert-development-env.mjs --connect` PASS for auth/course/learning/payment/media/notification; `pnpm.cmd prisma:migrate:status:all` PASS. No writes performed. |

F1/F2/F5 remain `PARTIAL`; evidence above does not close acceptance.

## 1. Contract analysis

### F1 — Course outcome and Goal Pack lineage

**Expected:** each Goal Pack claim pins one exact published CourseVersion outcome; units pin same CourseVersion and its LessonVersion IDs; that outcome's full unique lesson set is covered by those units; Goal Pack owns criteria and immutable producer version IDs; Learning preflight validates producer owner, readiness and current published state.

**Observed/root cause:** the prior path joined by outcome label and lesson stable key only. Stable keys survive republish, so a unit could combine one CourseVersion with a LessonVersion from another. Duplicate lesson pins could also hide a partial map.

**Contract decision:** publish CourseVersion first, then Goal PackVersion. Goal Pack requirement stores exact `courseOutcome`; each unit stores `courseVersionId` and `lessonVersionId`. Criteria and producer pins stay in Goal Pack; Learning remains producer authority through internal preflight. CourseVersion never points back to Goal PackVersion, which removes publish cycle. Legacy snapshots remain readable; no backfill mutates them.

**Implementation:** local preflight and publish checks now validate owner/version equality, exact unique lesson coverage, and lesson section's CourseVersion. Objective/practical/retrieval producer readiness stays behind Learning API. Canonical Goal Pack fixtures now resolve authored Course outcomes to actual published CourseVersion/lesson pins and call GoalPackController publish.

**Automated evidence:** focused publisher/preflight tests 24/24 PASS, including wrong owner/version, stale LessonVersion, duplicate/partial mapping, missing producer and withdrawn producer. Course build PASS.

**Runtime evidence:** none yet; normal stack is stopped and no DB write occurred.

**Remaining gap/status:** `PARTIAL`. Run canonical seed through Learning preflight and verifier after F1–F4 source gates, then exercise wrong-owner, wrong-version, missing/stale producer and partial mapping through publisher/runtime.

**Source evidence:** `CourseOutcomeMapping` in `packages/types/src/phase2.ts` contains `outcome`, `lessonKeys` and `assessmentVersionIds`. Goal Pack requirements in `services/course-service/src/goal-pack/goal-pack.controller.ts` already pin `claimKey`, `unitKeys`, criteria and `producerVersionId`; `fetchGoalPackProducerPreflight` asks Learning Service to validate producer ownership/readiness. Course publishing already calls owner APIs for assessment and media readiness.

**Audit questions:**

- Is a Course outcome solely a learner-facing curriculum promise, or must it map to a Goal Pack claim and one or more pinned units?
- Which version owns criterion and producer references: CourseVersion, PackVersion, or both through immutable IDs?
- What must publish preflight validate across services using APIs: ownership, course/version equality, criterion coverage, producer status and retirement behavior?
- Which fields are public labels, and which remain private evidence/rubric data?
- How does publication avoid a version cycle if an Objective producer pins `CourseVersion` while that `CourseVersion` also needs to reference the containing `PackVersion`?

**Initial boundary recommendation:** keep Goal Pack as owner of unit/criterion/producer detail. If Course outcomes must link there, prefer references to immutable PackVersion and `claimKey`, with producer validation through the existing internal preflight; do not duplicate rubric/criterion snapshots in CourseVersion. Preserve course-service DB ownership and public/private projection boundary. Resolve publish order and Objective version-cycle behavior before accepting this shape.

**Deliverable:** concise contract decision and exact source/API changes required. Reuse CourseVersion, PackVersion, Goal Pack `requirements`, Learning producer preflight and existing `producerVersionId`; do not add cross-service DB reads or another evidence subsystem.

**Acceptance:** every required native outcome resolves to authored content/unit, evidence criterion and pinned producer version; wrong-owner, stale-version, missing-producer and partial mappings fail publish with structured reasons; legacy snapshots remain readable and immutable.

### F2 — Canonical seed through publisher boundary

**Expected:** positive canonical CourseVersion and Goal Pack fixtures use publisher/readiness boundaries; repeated seed does not duplicate serving versions/events; negative publish rejects and preserves current serving version; verifier catches dangling mappings, invalid producers, malformed wire events and orphan fixture state.

**Observed/root cause:** canonical CourseVersion and three journey GoalPack fixtures previously wrote serving snapshots directly. Pack fixtures had no authoritative publish-time Learning preflight.

**Implementation:** canonical CourseVersion seed now uses `CourseVersionService.publish`; canonical Goal Pack seeds now invoke `GoalPackController` create/publish. Published canonical pack version reuses its stored seed fingerprint. Positive pack units carry exact CourseVersion/outcome/lesson pins.

**Automated evidence:** both canonical seed files pass strict targeted TypeScript check; `tests/seed` passes 9/9; Course build PASS. Existing source tests cover publisher failure retaining draft and structured producer blocker.

**Runtime evidence:** none. Exact-target gate passes but no DB write or runtime service call occurred.

**Remaining gap/status:** `PARTIAL`. Add deterministic negative publisher fixture and verifier checks for serving-version preservation, invalid wire event/orphan state; run seed twice and verifier twice only after F1–F4 are ready.

**Audit questions:**

- Can the seed call the normal Course publisher after Course aggregate, transcript, assessment and media setup, using the existing service runtime and auth boundary?
- What is the smallest idempotent sequence that publishes and verifies all 10 canonical courses without direct snapshot writes?
- Which retired legacy fixtures can be removed only by reset, and which must remain as explicit legacy compatibility cases?

**Acceptance:** canonical positive and negative fixtures traverse the real publisher; failed publish preserves serving version; two seed runs do not duplicate versions or events; verifier rejects missing mapping, dangling producer, malformed wire event and orphan pending fixture.

### F3 — Workload contract and provenance

**Open gap:** canonical copy now calls value “total expected content duration” and excludes free practice time, but API/UI still carry a free-form workload string. No structured split or provenance is available.

**Audit questions:** define separate media duration, guided learning estimate and optional practice estimate; decide units, author/source, confidence or review metadata, and how unknown estimates render. Keep duration facts distinct from estimates.

**Acceptance:** listing, detail, creator editor and course version snapshot show same values and provenance; missing estimates stay unknown; preview access does not imply total-course access.

### F4 — Canonical content alignment review

**Open gap:** code now requires each outcome to reference authored lesson keys and a pinned course-completion assessment. Structural links do not prove that assessment items/rubrics measure each outcome; assessment prompts remain generic in seed.

**Audit scope:** review existing 10 catalog courses only. Record outcome→lesson→item/rubric evidence. Correct inaccurate promises or fixtures; do not claim fact verification from reviewed source attribution alone.

**Acceptance:** each published `NATIVE_V2` outcome has relevant lesson and explicit criterion evidence. If current item model cannot represent it, record the smallest required contract change before implementation.

## 2. Runtime evidence after development target gate passes

The 26/09/2026 read-only gate now passes all six allowlisted targets. No database write is authorized by this evidence alone; finish F1–F4 source gates before migration deploy/no-op, reset or reseed.

### F5 — Migration and seed replay

1. Read-only verify six service/project/branch/endpoint/database/schema identities.
2. Capture current migration status/checksums and catalog drift; review all new migration entries.
3. Run normal migration deploy as no-op where status is clean; resolve pending work through owner migrations.
4. On the same verified development targets, reset/redeploy/reseed only after source seed passes F1–F4 gates.
5. Run canonical verifier twice; compare counts, fingerprints, version pins, event schemas and orphan counts.

### F6 — Integration acceptance

- Start current services, Compose, Kong and Kafka with repository normal command; verify readiness and daily concurrency 3/PID ownership.
- Run guest/public and authenticated dashboard journeys, protected Pack/Media access, pinned retired version, preview, timeout and recovery via browser/runtime.
- Exercise valid/invalid/duplicate/retry outbox and consumers per owner; inspect DLQ counts/identities before and after. Replay only isolated, known-good fixtures; do not replay existing backlog wholesale.
- Run controlled refund→rebuy, delayed old-order event, earning and concurrent transition scenarios on development DB. No real payment.
- Run SePay acceptance only after sandbox account, QR host/account and webhook destination are independently evidenced as sandbox; use provider test facility only.
- Run completion/certificate matrix through regrade, refund, rebuy, reconciler, API, UI and public verification; check notifications and repeated reconciliation for idempotency.
- Run Media delivery/transcript with a suitable development asset and verify wrong-version, revoked, expired URL and dependency failure.

**Acceptance:** each scenario records non-secret request/trace ID, owner identity, version/order/enrollment/event IDs, owner state, downstream state and final UI/API state. Close only the corresponding parent matrix rows; runtime success does not erase unresolved contract or content findings.

## 3. Tooling follow-up

The two `learning-service/test/measurement/cli-process.test.ts` cases currently fail before the CLI runs: Node reports `uv_os_get_passwd returned ENOMEM`. Re-run these tests in the same environment after resource pressure is absent. If they still fail, isolate the Windows subprocess/temp-directory requirement and fix the test invocation without weakening CLI assertions.

## 4. Closeout

Close this follow-up when F1–F4 have explicit accepted contracts/evidence, F5–F6 pass on the normal development environment, and tooling failure is either resolved or documented as unrelated infrastructure evidence. Update parent T0–T6 status with linked, non-secret results. Keep any remaining externally dependent item `BLOCKED`; do not infer PASS.
