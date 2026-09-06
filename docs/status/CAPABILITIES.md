# NexEdu capability status

**Status:** `CANONICAL CURRENT-STATE REGISTER`
**As of:** 2026-09-06
**Evidence rule:** source/schema evidence, runtime acceptance, product validation and research evidence are separate claims.

## Status vocabulary

- `Implemented`: source/schema/tests expose a capability surface. This does not imply runtime acceptance.
- `Partial`: only part of the intended capability or lifecycle is present.
- `Not started`: no current implementation for the target capability.
- `Runtime accepted`: fresh evidence exercised the relevant path through normal boundaries, with revision, environment and scope recorded.
- `Not verified`: no fresh runtime evidence is available for the claim.
- `Not available`: the required runtime participant, environment or outcome does not exist; this is different from a failed result.
- `Not applicable`: the evidence type is not required for that capability.
- `Product validated`: target-user value has evidence beyond technical execution.
- `Research ready`: measurement, protocol and validity gates are frozen. No current row claims this by implication.

## Current register

| Capability / owner | Implementation | Runtime acceptance | Product validation | Research evidence | Source / evidence and limitation | Next owner |
|---|---|---|---|---|---|---|
| Identity, roles, sessions / Auth | Implemented | Not verified for this Phase 8 baseline | Not assessed | Not applicable | [`auth-service`](../../services/auth-service/src); historical Phase 1 checks are not fresh Phase 8 evidence | Regression owner / Phase 16 |
| Course catalog, versioning, publish / Course | Implemented | Partial | Supporting foundation | Not applicable | [`course foundation`](../../services/course-service/src/foundation/foundation.controller.ts), [`course schema`](../../services/course-service/prisma/schema.prisma); browser and migrated-stack evidence remains scoped to prior records | Phase 9 / 16 |
| Skill framework and course-based path / Course | Implemented | Partial | Useful technical base; still course-oriented | Not applicable | [`learning path models`](../../services/course-service/prisma/schema.prisma), [`path client`](../../services/learning-service/src/lib/course-client.ts); no concept/unit path yet | Phase 9 / 14 |
| Enrollment and entitlement / Learning | Implemented | Partial | Access foundation, not goal achievement | Not applicable | [`enrollment controller`](../../services/learning-service/src/enrollment/enrollment.controller.ts), [`learning schema`](../../services/learning-service/prisma/schema.prisma); full Web → Kong journey is not re-proven here | Phase 16 |
| Lesson progress and completion / Learning | Implemented | Partial | Course completion remains separate from goal achievement | Not applicable | [`learning controller`](../../services/learning-service/src/learning/learning.controller.ts), [`completion service`](../../services/learning-service/src/learning/completion.service.ts); completion is not mastery evidence | Phase 16 |
| Certificate lifecycle / Learning | Implemented | Partial | Credential surface exists; not evidence of verified understanding | Not applicable | [`completion service`](../../services/learning-service/src/learning/completion.service.ts); certificate runtime/revocation acceptance is not part of this closeout | Phase 16 |
| Assessment engine / Learning | Implemented | Partial | Knowledge checks now produce objective results without coupling to course completion; no product-validation claim | Not available | [`assessment source`](../../services/learning-service/src/assessment), [`assessment schema`](../../services/learning-service/prisma/schema.prisma), [`Phase 10 record`](../phases/phase-10/README.md); migration and Web → Kong runtime evidence remain open | Phase 10 closeout / Phase 16 |
| Media and protected delivery / Media | Implemented | Partial | Supporting content capability | Not applicable | [`media service`](../../services/media-service/src); current registry does not claim fresh delivery acceptance | Phase 16 |
| Payment and entitlement facts / Payment | Implemented | Partial | Commercial container foundation | Not applicable | [`payment service`](../../services/payment-service/src); payout/refund production gates remain outside the learning loop | Existing owner / demand gate |
| Notification delivery / Notification | Implemented | Partial | Supporting journey surface | Not applicable | [`notification service`](../../services/notification-service/src); delivery coverage is not learner-outcome evidence | Phase 16 |
| Authoring and content operations / Course | Partial | Not verified | Content owner workflow exists but learning-unit semantics are incomplete | Not applicable | [`course controllers`](../../services/course-service/src); recovery, versioned concept/unit authoring and freshness remain open | Phase 9 |
| Goal packs and direct learning units / Course + Web | Implemented | Not verified | No product-validation claim yet; first vertical slice is available for pilot | Not available | [`goal pack controller`](../../services/course-service/src/goal-pack/goal-pack.controller.ts), [`pack entry page`](../../apps/web-client/src/app/learning-packs/page.tsx); dynamic pack/unit routes and migration/fixture/UI gateway evidence remain open | Phase 9 closeout / Phase 10 |
| Course Q&A / Learning | Implemented | Not verified | Supporting interaction only; not a core mastery producer | Not applicable | [`Q&A routes`](../../services/learning-service/src); no claim that Q&A proves understanding | Phase 16 / defer |
| Goal onboarding / Learning | Implemented | Partial | Goal input exists; goal-to-knowledge outcome is not validated | Not applicable | [`foundation controller`](../../services/learning-service/src/foundation/foundation.controller.ts:232); active goal and target definitions are not yet unit-based | Phase 9 / 13 |
| Skill gap projection / Learning | Implemented | Partial | Evidence precedence exists; semantics are not fully aligned | Not available | [`foundation controller`](../../services/learning-service/src/foundation/foundation.controller.ts:294), [`projection types`](../../packages/types/src/learning-foundation.ts:65); current projection is a technical surface, not product validation | Phase 13 |
| Mastery projection / Learning | Implemented | Partial | Not validated as verified understanding | Not available | [`mastery projection`](../../packages/types/src/learning-foundation.ts:237), [`mastery route`](../../services/learning-service/src/foundation/foundation.controller.ts:440); `requiredLevel: 3` remains hard-coded and broad mastery must not be inferred | Phase 13 |
| Practical task/review / Learning + Instructor | Implemented | Partial | Human-review interaction exists; correction/history semantics incomplete | Not available | [`practical routes`](../../services/learning-service/src/foundation/foundation.controller.ts:500); review and mastery records still use update/upsert paths | Phase 11 |
| Retrieval / Learning | Implemented | Partial | Review queue exists; learning-purpose alignment incomplete | Not available | [`retrieval route`](../../services/learning-service/src/foundation/foundation.controller.ts:667), [`pilot metrics`](../../services/learning-service/src/scripts/collect-phase2-metrics.ts); training/delayed/outcome semantics require Phase 12 | Phase 12 |
| Recommendation / Learning | Implemented | Partial | Deterministic policy exists; active-goal relevance incomplete | Not available | [`next-action route`](../../services/learning-service/src/foundation/foundation.controller.ts:397); no product relevance study | Phase 15 |
| Learner/reviewer UI journey / Web | Partial | Not verified | Full goal → gap → unit → practice → next action journey not demonstrated | Not available | [`Phase 7.2 E2E`](../../tests/e2e/phase72.spec.ts); test uses gateway API helpers for several setup/actions and is not sufficient UI acceptance | Phase 16 |
| Measurement and outcome collection / Learning + Ops Evidence | Partial | Not verified | Fixture instrumentation only | Not ready | [`pilot study metrics`](../../services/learning-service/src/metrics/pilot-study.ts), [`collector`](../../services/learning-service/src/scripts/collect-phase2-metrics.ts); no participant outcome evidence | Phase 17 |
| Support evidence and bounded operations / Auth + Learning + Ops Evidence | Partial | Not verified | Case/support value not validated | Not applicable | [`support evidence`](../../services/learning-service/src/learning/learning.controller.ts:914), [`ops evidence`](../../services/ops-evidence-service/src); operational read tools are not learner-loop evidence | Existing owners / Phase 16 |
| Thesis evaluation / Research | Not started | Not available | Not applicable | Not ready | [`research charter`](../research/CHARTER.md), [`protocol draft`](../research/PROTOCOL.md); participant/reviewer capacity is not confirmed | Phases 17–19 |
| AI/Agent product use cases / Experimental | Candidate only | Not applicable | No production commitment | Not ready | [`product strategy`](../product/STRATEGY.md); candidate proposals require a deterministic baseline and safety gate | Post-16 entry gate |
| Career/interview expansion / Product | Deferred candidate | Not applicable | Demand not demonstrated | Not applicable | [`roadmap`](../roadmap/ROADMAP.md); may be a goal category but is not critical path | Demand gate |
| Canonical documentation baseline / Product + Research | Implemented | Not applicable | Phase 8 documentation gate closed | Not applicable | [`Phase 8 plan`](../phases/phase-08/PLAN.md), [`Phase 8 closeout`](../phases/phase-08/README.md); later phase evidence remains open | Phase 9 onward |

## Reading rules

An implementation row does not close a finding. Runtime acceptance requires fresh evidence through the normal boundary. Product validation requires an outcome relevant to the target user. Research readiness requires valid measurement and protocol gates. A missing participant, environment or outcome is represented as `Not available`, not as a failed or passing effectiveness result.
