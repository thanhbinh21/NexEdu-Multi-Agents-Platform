---
name: nexedu-review-baseline
description: "Use when reviewing NexEdu code changes, pull requests, or completed milestones against agreed acceptance criteria, architecture invariants, and API contracts. Verifies service database isolation, Kong gateway identity forwarding, ApiResponse<T> envelope format, role permissions (Student/Instructor/Admin), Prisma migrations, and runtime browser/API test evidence before accepting or closing work."
---

# NexEdu review against baseline

Read AGENTS.md and the agreed baseline/user requirements first. Use nexedu-baseline-audit only if current authority or baseline is missing; do not invent requirements to make the implementation fail. Read the current Master Product Roadmap authority map and relevant M-register/ADR for affected decisions, rather than treating historical phase records as present status. This skill adds NexEdu evidence/contract review to global code/UI review skills.

## Compare intent, implementation and evidence

Build a compact mapping in the session: requirement/invariant, actual owner path, test/runtime observation, verdict/gap. Trace callers and side effects through Web route/layout/action → BFF → Kong → owner service/schema/policy → events/read consumers. For a change review inspect the actual diff and consumers; for a claim review inspect the claimed baseline/source and evidence even when no diff exists. Test PASS or an old report is not a substitute for reading the implemented behavior.

Check missing requirements, deviation, regressions, hidden side effects, duplicate logic, unnecessary abstractions, untested branches and mismatched DTO/ApiResponse fields. Check role/resource ownership, inactive/revoked access, input validation, idempotency, stale revisions, race/retry behavior and failure recovery when implicated. Distinguish fake/mock evidence from real service/provider evidence; identify passes that assert the wrong invariant or hide failed outcomes.

Use the ADR routes in AGENTS.md to check immutable published Course/assessment versions, sole publish command, enrollment pinning/version-bound evidence, deterministic grading/retrieval/knowledge projection, completion/certificate lifecycle, transcript/caption provenance, payment/entitlement and OAuth boundaries, service database ownership, outbox/consumer/DLQ replay ownership. AI/Agent must not decide grading, mastery, payment, entitlement, certificates or publishing. Compare shared `packages/types` contracts to owner implementation and Web consumption.

For UI read nexedu-ui-system and relevant global frontend/design/accessibility guidance. Check navigation/role continuity, loading/empty/error/success, responsive behavior, keyboard/focus/dialog semantics, labels/contrast and actionable recovery. Use Playwright MCP on real local Web/Kong/API; use Chrome DevTools MCP for console/network/runtime inspection. A static screenshot, mock response, successful login or build alone does not prove the whole frontend journey. Existing local component defects must be reported when they affect the reviewed path.

Run the narrow meaningful checks required by the changed contract, using README/package scripts and existing development runtime; broaden only for risk, failures or unresolved concerns. Inspect existing ENV/config before requesting missing credentials. Do not create alternate stacks/databases/browser runners or test files that mirror implementation. Do not mutate production/shared data for a review.

## Evidence honesty and result

For every conclusion state evidence origin/date, tested scope and remaining limitation. Source existence proves implementation presence; unit/fixture tests prove only their assertions; fresh API/browser observations prove only executed paths; real provider settlement and human learning effectiveness require their own evidence. Read ADR-016 and research CHARTER/PROTOCOL/MEASUREMENT when such claims appear. Self-check, completion and purchase do not establish mastery. Missing human participants do not block technical acceptance; use HUMAN VALIDATION PENDING only for actual human criteria.

Report actionable findings first by severity, with exact file/line or observed runtime step, violated baseline/contract, consequence and minimal correction. Then state checks actually run, coverage gaps and acceptance disposition. Explicitly distinguish not observed, failed and verified; never mark a stage CLOSED from code style/tests alone or claim docs beyond evidence. If implementation fixes are authorized, fix and reverify; a review-only request stays read-only. Keep findings in the session unless a durable review artifact is requested.

Mandatory: apply the canonical **Global User-Facing Error & Information Disclosure Policy** in root `AGENTS.md` for implementation and review, including UI states, raw API/provider errors and logs. Do not duplicate the policy.
