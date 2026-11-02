# ADR-001: Consolidate AI Quiz and Assessment into Learning Service

## Status
Accepted

## Date
2026-08-15

## Context
The `ai-service` in the LMS Platform was originally deployed as a separate microservice with its own database (`ai_db`). However, code audits and inventory revealed:
1. It contains only 1 Prisma model (`AiQuizSession`) and 6 routes (submit, history, lesson result, course quiz status, and internal check).
2. It lacks LLM provider integration, quiz generation producers, or message queues.
3. `learning-service` had a synchronous HTTP dependency on `ai-service` to verify quiz completion before issuing certificates.
4. Running a separate microservice, network hop, and database just for a quiz session creates distributed failure modes without providing bounded context isolation.

## Decision
We merge the assessment state (`AiQuizSession` -> `AssessmentSession`) and business logic directly into `learning-service`.
- Learning Service will natively evaluate quiz attempts and certificate eligibility without cross-service network calls.
- Kong Gateway routes for `/ai/*` are routed to `learning-service`'s compatibility adapter.
- `ai-service` as an independent deployable service is retired.

## Consequences
- Eliminates the separate AI Quiz deployable. Current topology has six backend owner services; see root README and source/config.
- Eliminates synchronous cross-service failure points during certificate issuance.
- Preserves full contract compatibility for existing `/api/quiz` and internal endpoints.
- Simplifies operational overhead and database connections.

## G1 topology amendment — 2026-10-30

PO authorizes a new independent AI Service for Agent 1 Companion/Operator runtime, AI provider credentials/routing/capability policy/admission/quota/usage and its own Neon database. This does not restore the retired AI Quiz service: assessment, grading, completion and certificates remain native Learning responsibilities, and `/ai/*` assessment compatibility routing stays unchanged.

Learning retains PersonalRoadmap business mutations, exact-confirmation authorization, command fences, native receipts and commit/readback proofs. AI calls scoped internal owner APIs; it never receives Learning/Course database credentials or performs cross-owner SQL. Owner effect, native receipt and owner proof commit atomically in Learning. AI executor credentials cannot authorize user confirmation. Public Companion/Operator URLs remain behind the Learning compatibility façade and Kong.

G1 uses a DB-backed Agent runner, not Kafka AI jobs. Fresh AI-only development data is permitted under the PO migration amendment in the approved [G1 Master Plan](../superpowers/plans/2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md); existing business effects/receipts and unresolved owner-write uncertainty remain protected. The independent AI Service/schema, keyless façades and HTTP owner boundary are now implemented. The [final review](../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md) records fresh development evidence and confirmed regression fixes; **G1 remains PARTIAL** until its remaining technical gates pass. This does not authorize production deployment, PO UAT PASS, Kafka AI jobs or G2–G6.

## A0 remediation planning clarification — 2026-11-02

PO permits planning a bounded G3-derived outbox/Kafka recovery/resume slice inside A0, without waiting for full G3. This refines the original timing restriction above only for that slice: AI-owned task/checkpoint/provider journal remains the authority; shared Kafka/outbox patterns carry durable locators, and one reconciler restores the original Learning receipt/proof without replaying its business effect. Learning enforces current writer permits in its native effect transaction; AI lease checks alone are insufficient. No cross-owner SQL, distributed transaction, new service or parallel recovery engine is introduced. G3 later inherits and extends the slice; G1 remains PARTIAL. The sole implementation plan is [A0 §9.8–§9.14](../ai-agent/implementation/A0-IMPLEMENTATION-PLAN.md#98-remediation-baseline-authority-và-quyết-định-thiết-kế). This request authorizes documentation only, no implementation, provider calls, fault injection or business mutation.
