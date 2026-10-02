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
