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

See `.claude/skills/documentation-and-adrs/SKILL.md` for the full ADR template.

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
