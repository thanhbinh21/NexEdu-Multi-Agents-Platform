# NexEdu Backend Service Ownership

This is the six-owner release contract. The pre-cutover Development release keeps separate Media and Notification owners for serving and recovery until WP06. [Database execution checkpoint](../roadmap/NEXEDU-DATABASE-ARCHITECTURE-AND-DATA-LIFECYCLE-MASTER-PLAN.md#64-execution-ledger)

| Owner | Current source / composition root | Owns | Must not own |
|---|---|---|---|
| **Course** (directory: `catalog-service`, renamed from `course-service`) | `services/catalog-service/src/app.module.ts` | Course/CourseVersion/LessonVersion, creator Course and Skill, Creator Learning Paths, canonical Role/Skill/Item catalog and publication, public roadmap/discovery and catalog editorial mappings | Learner enrollment/progress/certificate decisions; payment settlement; AI provider execution |
| **Learning** | `services/learning-service/src/app.module.ts` | Enrollment and pinned versions, progress and evidence, assessment/grading, completion/certificates, PersonalRoadmap, retrieval/knowledge state, Agent owner commands/facade, integration DLQ/replay governance | Course publication, payment truth, AI provider keys or direct AI/Course database access |
| **AI** | `services/ai-service/src/app.module.ts` | AI conversations/tasks/leases, Companion and Operator execution, capability/provider registry and credentials, quota/usage accounting | Learning grading/mastery, Course publication, payment/entitlement/certificate truth, direct owner database access |
| **Payment** | `services/payment-service/src/app.module.ts` | Orders, verified provider receipts, refund, Creator earnings/payout, financial audit/reconciliation and Payment outbox dispatch | Learning enrollment/entitlement decision or Course access rules |
| **Auth** | `services/auth-service/src/app.module.ts` | Accounts, sessions, OAuth, roles, Creator applications/credentials, account security state | Course or Learning domain decisions; notification delivery implementation |
| **Platform** | `services/platform-service/src/app.module.ts` | Media module owns asset metadata/bytes, uploads and protected delivery. Notification module owns inbox, templates, email/OTP, durable delivery, broadcast and its consumer. One Platform owner database. | Catalog publication, Learning entitlement, Auth challenge and session authority, Payment settlement, AI execution. |

## Allowed dependency direction

Development binds the Auth, Learning, Payment, and Platform owners to four Neon databases; AI and Catalog use separate databases and owner roles on local PostgreSQL on the same host. Platform reuses the former Notification project. Historical Media/Notification and Catalog Neon sources are recovery-only. Exact bindings, role checks and retention status belong to the [database execution ledger](../roadmap/NEXEDU-DATABASE-ARCHITECTURE-AND-DATA-LIFECYCLE-MASTER-PLAN.md#64-execution-ledger). This corrects the recorded baseline topology; it does not introduce a new architecture change.

```text
Web → Kong → owning service API
owning service API → application workflow → domain policy
                                      ↘ owner infrastructure adapters
owner event → idempotent consumer → that consumer's owner command
```

Kong supplies authenticated identity headers. The receiving owner performs resource-level checks. Owners exchange data through their published API/event contracts and shared wire types where established; they do not reach into one another's source internals or databases. `AppModule` is a composition root for modules belonging to that service, not a cross-service dependency registry.

## Current composition roots and transition notes

- Catalog retains Course domain wire identity and owns canonical and Creator publication. The Product Owner retired the six legacy product slices.
- Learning keeps Community, Career Intelligence, grading/evidence and native owner commands alongside Roadmaps.
- Platform serves `/media` and `/notification`, with authenticated service ingress `/internal/media/*` and `/internal/notification/*`. The modules use separate outbound identities. [Platform ADR](../decisions/ADR-019-platform-service-ownership.md)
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
| `transcription/` | `modules/transcription` and `infrastructure/jobs`; preserve worker opt-in and transcript provenance |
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
