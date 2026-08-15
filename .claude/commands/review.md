---
description: Five-axis code review of recent changes before merge. Rates findings Critical / Required / Optional / Nit.
---
Read .claude/skills/code-review-and-quality/SKILL.md then conduct a five-axis review of the staged or recently changed code: (1) Correctness — does it match requirements and handle edge cases? (2) Readability — is naming clear, is complexity justified? (3) Architecture — does it fit existing patterns, any leaking abstractions? (4) Security — input validation, auth checks, secrets handling. (5) Performance — N+1 queries, unbounded fetches, unnecessary re-renders. Label every finding with its severity: Critical / Required / Optional / Nit / FYI. Lead with the highest-severity finding. End with a one-line verdict: Approve / Approve with comments / Request changes.
