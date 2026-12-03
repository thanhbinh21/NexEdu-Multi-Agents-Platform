# AI Service: module ownership

Environment ownership, retained security gates, override precedence and process roles are documented in the [configuration inventory](../../docs/refactoring/ENV-CONFIGURATION-INVENTORY.md). Stable application defaults remain in `src/agent-core/policies/ai-policy.ts`; local `.env` and launcher overrides retain credentials and operational approvals.

This is the source organization guide for `services/ai-service`, updated 2026-12-02 (Multi-Agent V1 Development Closed on Technology Advisor V6 Lite for both Standalone & Delegated `learning-research`, alongside `learning-companion` and `learning-operator`). Product direction remains in the [Master Product Plan](../../docs/roadmap/MASTER-PRODUCT-PLAN.md); Agent invariants and Multi-Agent V1 closure remain in the [Architecture Standards](../../docs/ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) and [Demo Readiness Master Plan §9](../../docs/ai-agent/NEXEDU-MULTI-AGENT-V1-DEMO-READINESS-MASTER-PLAN.md#9-nghiệm-thu-cuối-và-đóng-multi-agent-v1--2026-12-02-ict). Moving existing code does not authorize another stage or change historical acceptance.

```text
src/
  main.ts                         # ENV loading and HTTP bootstrap
  config.ts                       # Startup configuration validation
  app.module.ts                   # Application composition
  health/                         # Liveness/readiness HTTP interface
  agent-core/
    agent-runtime.error.ts        # Approved error reasons/messages/status
    policies/
      ai-policy.ts                # Existing profiles, consent and resource bounds
      actor-policy.ts             # Shared AI policy availability helper
    tools/
      capability-definitions.ts   # Tool schemas, projections and parsing
      operator-provider-protocol.ts # Operator prompt/envelope/checkpoint protocol
  capabilities/                   # Central provider request admission/lifecycle/API
    capabilities.module.ts
    ai-capability.controller.ts
    ai-capability.service.ts
  learning-companion/             # Conversations, turns, context and grounding
    providers/                    # Companion-to-capability request/result adapter
  learning-operator/              # Tasks, confirmation, execution and owner fencing
    providers/                    # Operator-to-capability decision adapter
    jobs/                         # Owner reconciliation outbox and Kafka worker
  integrations/
    integrations.module.ts        # Shared stateless client registration
    auth/                         # Active-account eligibility
    course/                       # Signed public catalog reads
    learning/                     # Signed owner reads/commands/receipts
    media/                        # Attachment lifecycle and bounded byte transfer
  infrastructure/
    llm/                          # Profile registry, Redis quota and Gemini HTTP
    prisma/                       # AI-owned database connection/lifecycle
  generated/prisma/               # Generated client; never hand-edit
```

## Responsibilities and request paths

- **Companion** owns conversation/turn persistence, bounded reads, read continuity/journal, practice, context resolution, grounding and presentation of an answer. `remote-companion-context.ts` and `course-roadmap.source.ts` adapt owner data into Companion context; transport/authentication stays in `integrations/`. The feature provider adapter projects its input/result through the central capability service.
- **Operator** owns task state, leases, preview/exact confirmation, runner/tool execution and the remote write boundary. `operator-tools.ts` executes tools; the shared definitions only declare and validate them. `remote-operator-write.boundary.ts` coordinates local fencing and Learning owner effects; it is not a general HTTP client. `jobs/` belongs here because recovery consumes Operator tasks, operation revisions and this write boundary. Reconciliation remains independent of inference availability.
- **Capabilities** owns provider request identity, durable attempts, admission, immutable project assignment, dispatch certainty, settlement and retention. `AiProviderRegistry` prepares/extracts provider payloads; `RedisGeminiQuotaStore` handles atomic project selection and project/model/window accounting; `GeminiProviderTransport` handles bounded provider HTTP. They are one existing provider manager, not competing feature implementations.
- **Agent Core** contains the existing shared policy/error/tool vocabulary. `capability-definitions.ts` is the source of executor schemas and provider declarations. The Operator protocol keeps its specific name because its prompt/envelope are specific; shared consumers reuse its parsing/error helpers. This folder is not a new runtime, task engine or framework.
- **Integrations** owns service authentication, bounded HTTP and remote response validation. Clients do not read another owner's DB or own business authorization decisions. Auth eligibility remains distinct from actor admission policy and Gateway/service-token verification.
- Inbound and outbound service-auth `keyId`/issuer/audience/scope/purpose contracts live in `src/integrations/service-client-auth.config.ts`; `.env` holds only referenced signing secrets. `main.ts` builds the runtime key lists without changing signed claims.
- **Infrastructure** owns AI persistence and provider transport/accounting implementation. Policy values are consumed from Core; schema generation still targets `src/generated/prisma`, with build copying it to `dist/generated/prisma`.

Learning facade/Kong request → feature controller → feature service/runner → capability service → provider registry/quota/transport. A tool read or confirmed write goes through the appropriate integration client to its owner. Domain owners retain grading, mastery, entitlement, payment, certificates and publishing.

The Learning Service still contains historical `learning-companion/` and `learning-operator/` implementations and their regression tests. Its current `AppModule` registers `AgentFacadeModule` and `AgentOwnerModule`, rather than those old feature modules. Do not copy that legacy provider/runtime implementation into AI Service or wire it back in. Removing that separately owned code/test history is outside this structural refactor.

## Dependency and registration rules

1. Features may depend on `agent-core`, `capabilities`, `integrations` and `infrastructure/prisma`. Core, integration clients and infrastructure must not import feature services/controllers. Avoid barrel exports and `forwardRef` to conceal cycles.
2. `CapabilitiesModule` registers the central service and its existing registry/quota/transport factories. Do not register them again in Companion or Operator. `PrismaModule` remains the existing global AI persistence module.
3. `IntegrationsModule` registers Auth, Course, Learning and Media clients once. Both features import it directly. Do not export integration clients through `OperatorModule` or make Companion import Operator just to obtain a client.
4. Companion intentionally imports `OperatorModule` for `OperatorTaskService`: action decisions create/link existing Operator tasks. Existing transaction/admission/turn-lock helpers remain shared with that service so the shared slot/lease protocol is preserved. Operator does not depend on Companion. Do not introduce a second action/task engine to remove this dependency.
5. Keep feature provider adapters inside their feature. Shared provider profile routing and transport belong in `infrastructure/llm`; tool declarations belong in Core; actual tool execution belongs to its feature. Add a new folder/module only when it has a real owner and responsibility.
6. Keep transactional orchestration in its current service unless a separate responsibility is demonstrated. Large Companion/Operator/capability services are not split into generic repositories/managers merely to reduce line count. Stateless default construction in the existing Companion catalog adapter remains supported; there is only one Course client implementation.
7. Preserve API envelopes/routes, safe Vietnamese errors, service scopes, owner validation, consent, fences, idempotency and UNKNOWN handling. No new business logic, migrations, provider calls or A1/A2 behavior are implied by this organization.

## Migration from the previous layout

| Previous location | Current owner/location |
| --- | --- |
| `agent/agent-runtime.error.ts` | `agent-core/agent-runtime.error.ts` |
| `ai/ai-policy.ts` | `agent-core/policies/ai-policy.ts` |
| Shared `operatorActorAllowed` in task service | `agent-core/policies/actor-policy.ts`, named `isAgentPolicyEnabled` (actor allowlists removed) |
| `ai/ai.module.ts`, capability controller/service | `capabilities/`, module named `CapabilitiesModule` |
| `ai/provider-registry.ts`, `ai/gemini-quota.store.ts`, `providers/gemini-transport.ts` | `infrastructure/llm/` |
| `learning-operator/capability-definitions.ts`, `providers/operator-provider-protocol.ts` | `agent-core/tools/` |
| `owner/`, `auth/`, Companion attachment client | `integrations/{course,learning,auth,media}/` |
| `jobs/` | `learning-operator/jobs/` |
| `prisma/` | `infrastructure/prisma/` |
| Feature `ai-*.provider.ts` | Respective feature's `providers/` |

Tests follow the same ownership for moved source. Feature journey tests stay with their feature. Historical plans/evidence may cite the old paths; use this map without rewriting their historical commands/results.

## Verification

From the repository root (use `pnpm.cmd` in PowerShell if script execution policy blocks `pnpm.ps1`):

```powershell
pnpm.cmd --filter @lms/ai-service exec tsc --noEmit
pnpm.cmd --filter @lms/ai-service build
pnpm.cmd --filter @lms/ai-service test
```

The default suite is unit/contract regression, not live provider qualification. Database and Redis tests are explicitly gated; follow root [AGENTS.md](../../AGENTS.md), including target verification and bounded fixtures, before enabling them. Build/typecheck and successful dependency construction do not prove DB/Kafka/provider integration.
