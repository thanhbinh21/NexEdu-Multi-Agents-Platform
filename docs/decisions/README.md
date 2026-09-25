# Architecture Decision Records

This directory stores ADRs (Architecture Decision Records) for the LMS Platform.

## What is an ADR?

An ADR captures a significant architectural decision: the context that led to it, the decision itself, alternatives considered, and its consequences. ADRs provide a historical log of *why* the codebase looks the way it does.

## Naming Convention

```
ADR-001-title-in-kebab-case.md
ADR-002-another-decision.md
```

## Lifecycle

```
PROPOSED → ACCEPTED → (SUPERSEDED by ADR-NNN | DEPRECATED)
```

- **Never delete** old ADRs — they capture historical context.
- When a decision changes, write a **new ADR** that references and supersedes the old one.

## Template

Use the concise format below and record accepted or superseded decisions without duplicating workflow instructions.

Quick format:

```markdown
# ADR-001: [Title]

## Status
Accepted

## Date
YYYY-MM-DD

## Context
Why this decision was needed.

## Decision
What was decided.

## Alternatives Considered
...

## Consequences
What happens as a result.
```

## When to Write an ADR

- Choosing a framework, library, or major dependency
- Designing a data model or database schema
- Selecting an authentication or authorization strategy
- Any decision that would be expensive to reverse
- Changing a public API or cross-service contract

## Index of ADRs

- [ADR-001: Consolidate AI Quiz and Assessment into Learning Service](ADR-001-consolidate-ai-into-learning-service.md)
- [ADR-002: Simplify Course Read Architecture](ADR-002-simplify-course-read-architecture.md)
- [ADR-003: Narrow Kafka Scope and Outbox DLQ](ADR-003-narrow-kafka-scope-and-outbox-dlq.md)
- [ADR-004: Payment Model Reframing and Reconciliation](ADR-004-payment-model-reframing-reconciliation.md)
- [ADR-005: Defer MCP Adoption Gate](ADR-005-defer-mcp-adoption-gate.md)
- [ADR-006: Course Versioning Aggregate and Sole Publish Command](ADR-006-course-versioning-and-publish-command.md)
- [ADR-007: Enrollment Pinning and Version-Bound Learner Evidence](ADR-007-enrollment-pinning-and-learner-evidence.md)
- [ADR-008: Assessment Lifecycle and Deterministic Grading Engine](ADR-008-assessment-lifecycle-and-grading-engine.md)
- [ADR-009: CompletionDecision Reconciler, Certificate Lifecycle, and Media/Transcript Contracts](ADR-009-completion-decision-certificate-media-contracts.md)
- [ADR-010: Tách Lesson AI Context khỏi Transcript và Caption](ADR-010-lesson-ai-context-boundary.md)
- [ADR-011: SePay Payment and Google OAuth Boundaries](ADR-011-sepay-and-google-oauth-boundaries.md)
- [ADR-012: Kích hoạt sớm Phase 4 ở chế độ safe-off](ADR-012-phase-04-safe-off-early-activation.md)
- [ADR-013: Goal-oriented Learning Foundation and Staged Agent Direction](ADR-013-goal-oriented-learning-and-staged-agent-direction.md)
- [ADR-014: Retrieval Purpose, Deterministic Grading and Fixed Policy](ADR-014-retrieval-purpose-and-fixed-policy.md)
- [ADR-015: Unified Claim-level Knowledge State](ADR-015-unified-claim-level-knowledge-state.md)
- [ADR-017: Defer Phase 23 AI Draft Feasibility](ADR-017-defer-phase-23-ai-draft.md)
