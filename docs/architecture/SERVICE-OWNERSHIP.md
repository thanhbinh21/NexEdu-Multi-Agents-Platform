# NexEdu Backend Service Ownership

This is the Stage 1 refactor ownership baseline. Source `AppModule` registration is the AS-IS module evidence; the table states the intended boundary and does not claim the current implementation already conforms.

| Owner | Current source / composition root | Owns | Must not own |
|---|---|---|---|
| **Course** (directory: `catalog-service`, renamed from `course-service`) | `services/catalog-service/src/app.module.ts` | Course/CourseVersion/LessonVersion, creator Course and Skill, Creator Learning Paths, canonical Role/Skill/Item catalog and publication, public roadmap/discovery and catalog editorial mappings | Learner enrollment/progress/certificate decisions; payment settlement; AI provider execution |
| **Learning** | `services/learning-service/src/app.module.ts` | Enrollment and pinned versions, progress and evidence, assessment/grading, completion/certificates, PersonalRoadmap, retrieval/knowledge state, Agent owner commands/facade, integration DLQ/replay governance | Course publication, payment truth, AI provider keys or direct AI/Course database access |
| **AI** | `services/ai-service/src/app.module.ts` | AI conversations/tasks/leases, Companion and Operator execution, capability/provider registry and credentials, quota/usage accounting | Learning grading/mastery, Course publication, payment/entitlement/certificate truth, direct owner database access |
| **Payment** | `services/payment-service/src/app.module.ts` | Orders, verified provider receipts, refund, Creator earnings/payout, financial audit/reconciliation and Payment outbox dispatch | Learning enrollment/entitlement decision or Course access rules |
| **Auth** | `services/auth-service/src/app.module.ts` | Accounts, sessions, OAuth, roles, Creator applications/credentials, account security state | Course or Learning domain decisions; notification delivery implementation |
| **Media** | `services/media-service/src/app.module.ts` | Asset metadata and bytes, storage adapters, upload, protected delivery and asset lifecycle | Course content/version authority or Learning entitlement authority |
| **Notification** | `services/notification-service/src/app.module.ts` | Notification inbox/read state, delivery/template/email handling, broadcast delivery and notification event consumption | Recomputing Auth, Course, Learning, or Payment decisions |

## Allowed dependency direction

```text
Web → Kong → owning service API
owning service API → application workflow → domain policy
                                      ↘ owner infrastructure adapters
owner event → idempotent consumer → that consumer's owner command
```

Kong supplies authenticated identity headers. The receiving owner performs resource-level checks. Owners exchange data through their published API/event contracts and shared wire types where established; they do not reach into one another's source internals or databases. `AppModule` is a composition root for modules belonging to that service, not a cross-service dependency registry.

## Current composition roots and transition notes

- The seven owners above are retained; the Course source tree moved from `services/course-service` to `services/catalog-service`. Keep Course domain names, routes, database/schema, event contracts, and data unchanged.
- Course's current root registers both canonical modules and legacy `FoundationModule`, `GoalPackModule`, `CatalogModule`, and `KnowledgeModule`. Their registration is not a reason to delete them now; use the disposition register and caller gates.
- Learning's root currently registers `CommunityModule` and `CareerIntelligenceModule`, along with Learning, enrollment, assessment, roadmap, knowledge, and Agent owner modules. Preserve Career behavior while its product scope remains unresolved; no retirement is implied by structural refactoring.
- AI's root registers current capabilities, Operator, Companion, transcription, and Prisma modules. Learning remains the native owner boundary for owner actions.
- Each service keeps its own Prisma schema and migration history. Existing duplicate/legacy models and procedural clients are not permission for cross-owner access or schema cleanup.

## Current Learning structure - final consolidation (2026-11-10)

Source root: `modules`, `infrastructure`, `common`, `prisma`, `generated`, `scripts` (6 directories).

- `modules/learning`: progress/evidence, completion/certificate policies and practice coach; one LearningModule registers the existing controllers/services.
- `modules/enrollment`, `modules/assessment`: independent entitlement and grading boundaries.
- `modules/roadmap-knowledge`: flat existing roadmap, knowledge, Foundation compatibility and Career files; their existing DI/authorization boundaries remain.
- `modules/agent-owner`: flat owner/facade and retained Companion/Operator helpers; facade AI HTTP client named `ai-service-client.ts` to distinguish the legacy AI helper.
- `modules/community`, `modules/measurement`: retained community and measurement/pilot responsibilities.
- `infrastructure/{clients,messaging,runtime,observability,recovery}`: external clients, Kafka/outbox/DLQ workers, environment/Prisma adapter, health/operations metrics, and shared DLQ/reconciliation registration.
- `common`: shared HTTP/filter contracts and account guards. Prisma/generated and executable script locations remain unchanged.

No endpoint, transaction, owner schema, historical-read contract or Catalog contract changes. Removed empty legacy directories are not compatibility shims.

## Historical deep feature maps (DEFERRED)

These maps are target boundaries for the later Catalog and Learning WPs. They are not claims about current structure and do not authorize code removal before its caller/history gate.

### Course → Catalog

| Current path in `services/catalog-service/src/` | Planned feature boundary |
|---|---|
| `course/`, `chapter/`, `lesson/`, `category/`, `instructor/` | `modules/course` and `modules/curriculum` (transport, use cases, policies, owner adapters) |
| `admin/`, `internal/`, `reconciliation/` | `modules/admin`, `modules/internal`, and owner reconciliation commands; preserve current authorization and routes |
| `roadmap/`, `catalog/`, `knowledge/`, `discovery/` | `modules/roadmap-catalog`, `modules/editorial-mapping`, and `modules/discovery`; canonical published dataset stays in Course |
| `draft-assistance/` | `modules/creator-assistance`; keep its proposal workflow distinct from publish decisions |
| `transcription/`, `technology/` | `modules/transcription` and `infrastructure/jobs`; preserve worker opt-in and transcript provenance |
| `foundation/`, `goal-pack/`, legacy `catalog/` / `knowledge/` compatibility | `modules/legacy-compat` only where callers prove it is needed; otherwise retire active code under the disposition gate; retain obligated history |
| `prisma/`, `notification-outbox/`, `dlq/` | `infrastructure/database`, `infrastructure/messaging`, and owner-local worker lifecycle; keep retry/outbox ownership |

### Learning

| Current path in `services/learning-service/src/` | Planned feature boundary |
|---|---|
| `learning/`, `enrollment/` | `modules/progress-evidence` and `modules/enrollment`; HTTP and event grant/revoke/restore use owner commands |
| `assessment/`, certificate/completion logic in `learning/` | `modules/assessment` and `modules/completion-certificates`; preserve append-only grading and deterministic decisions |
| `roadmap/`, `knowledge/`, `foundation/` | `modules/roadmap-progress` and `modules/knowledge-retrieval`; preserve CAS, stable IDs and owner history |
| `agent-facade/`, `agent-owner/`, remaining `learning-companion/` / `learning-operator/` helpers | `modules/agent-owner`; merge only still-used helpers, then gate retired G0 code/history separately |
| `dlq/`, `reconciliation/`, `lib/kafka-consumer.ts` | `infrastructure/messaging` and owner reconciliation commands; Learning remains integration replay owner |
| `community/` | candidate active removal after route/caller/history and Q&A/FAQ separation checks |
| `career-intelligence/` | preserve current behavior; any product retirement remains a separate decision |
| `prisma/`, `metrics/`, `observability/`, `coach/` | owner database, observability, and bounded practice modules; avoid unrelated consolidation |

For structural rules and gates see [Backend Architecture Standards](BACKEND-ARCHITECTURE-STANDARDS.md). Feature classifications and retained obligations are in [Feature Disposition Register](FEATURE-DISPOSITION-REGISTER.md).
