---
name: nexedu-baseline-audit
description: "Use when starting a new feature, architecture change, or complex task in NexEdu that requires auditing existing code, runtime, and authoritative specs before implementation. Traces route/BFF paths, Kong Gateway routing, microservice ownership (catalog-service, learning-service, payment-service), Prisma schemas, Kafka events, and MASTER-PRODUCT-PLAN / ADR invariants to establish a grounded, implementation-ready baseline."
---

# NexEdu baseline audit

This is the NexEdu authority/source adapter for global baseline-research, not a replacement for generic research or brainstorming. Read root AGENTS.md. Clarify the problem, affected user and useful outcome using available context; ask only for missing decisions that materially change the work, while continuing independent audit.

## Find current authority

Start product scope/status at `docs/roadmap/MASTER-PRODUCT-ROADMAP.md` and its authority map/source links. Read relevant current M-registers under `tasks/audits/next-stage/`: M1-product-commitment-and-platform-responsibility.md, M2-knowledge-foundation.md, M3-continuous-learning-journey-and-grounded-personalization.md. Check current closure/limitations; historical baseline paragraphs do not override later registers. A stage marked ready is not authorization to open it. Do not revive removed phase/strategy/roadmap references or inherited paused work by inference.

Route architectural tasks using the ADR groups in AGENTS.md: publish/version ADR-006; pinning/evidence ADR-007; grading ADR-008; completion/certificate/media ADR-009/010; payment/entitlement/OAuth ADR-004/011; ownership/events ADR-001/002/003; retrieval/knowledge ADR-014/015; AI draft ADR-018. Read the full decision only when its boundary is implicated. For thesis/evaluation claims use ADR-016 and `docs/research/CHARTER.md`, PROTOCOL.md, MEASUREMENT.md. Source/config and fresh runtime establish actual behavior; ADR establishes intended invariants. Name conflicts instead of silently choosing a new architecture.

## Audit the actual path

Trace affected UI/route/server action, Web BFF (`apps/web-client/src/lib/api-client.ts`), Kong (`kong.yml`), owner controller/service, Prisma schema/migration, `packages/types` contract/policy and relevant tests. Follow actual callers instead of searching only feature names. Reuse existing components, policies and owner commands before adding a new abstraction. For UI load nexedu-ui-system; inspect actual role/layout and request recovery.

Use normal runtime from README/package scripts: pnpm dev:services and pnpm dev:web; Docker/Compose, Kong and existing Neon development databases. Inspect existing ENV/config without printing secrets before asking for credentials. No separate stack/database/browser harness when current development path suffices. Verify affected behavior through API and Playwright MCP; use Chrome DevTools MCP for console/network failures. Distinguish source-only, historical acceptance, mocks, fresh runtime and human evidence.

Use Context7/current official library docs or web when a dependency/API choice needs current facts; record version and source. Prefer suitable free/open-source tools. Do not add paid dependencies, AI, Agents, vector/graph systems, services or frameworks without demonstrated problem value and a simpler baseline comparison. Existing AI adapters do not establish product promotion or permission for provider experiments.

Preserve immutable published versions and sole publish command, pinned enrollment/version-bound evidence, deterministic grading/retrieval/knowledge policies, completion/certificate lifecycle, transcript/caption provenance, payment/entitlement trust boundary, service database ownership, transactional outbox/idempotency and owner-specific replay. AI/Agent proposes within the existing review boundary; it never owns grading, mastery, payment, entitlement, certificates or publishing.

## Implementation-ready result

Keep the baseline in the session unless the task needs a durable contract. State user/problem value, current behavior with source/runtime references, authority and constraints, gap, smallest solution/reuse direction, dependencies, risks, acceptance criteria and the command/API/browser evidence needed. Include scope/non-goals and any unresolved decision/config that prevents implementation. Separate technical acceptance from human validation and real provider settlement. Do not create recap/evidence/architecture documents by default. When implementation is authorized, continue to implement and verify; a baseline is not task completion.

Mandatory: apply the canonical **Global User-Facing Error & Information Disclosure Policy** in root `AGENTS.md` for implementation and review, including UI states, raw API/provider errors and logs. Do not duplicate the policy.
