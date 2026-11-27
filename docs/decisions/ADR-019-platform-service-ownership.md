# ADR-019 Platform service ownership

**Accepted 2026-11-27.** The release target has six owner databases. The Platform service consolidates the Media and Notification services into one Nest application and one owner database. Each module manages its own records, adapters, retry policy and readiness. Catalog publication, Learning entitlement, Auth challenges and Payment settlement continue under their respective owners.

The combined service reuses the existing Kafka broker and object storage/CDN. Email uses Resend HTTP with separate critical and bulk admission gates, a mandatory Development recipient redirect and production fail-closed sender configuration; SMTP and Nodemailer are retired. Signed direct upload and CDN delivery keep bulk bytes off the API when supported. Storage streams, upload completion, security email and broadcast delivery use separate resource budgets. Provider failure is reported by the affected lane. A separate process role using the same image and owner database is the fallback if measurement shows that a shared process cannot meet those budgets.

Kong keeps the public routes `/media` and `/notification` and strips spoofable identity and internal credentials. Internal clients use `PLATFORM_SERVICE_URL` and the `/internal/media/*` and `/internal/notification/*` namespaces. Platform sends Media and Notification requests as the distinct scoped callers `platform-media` and `platform-notification`. HTTP/API status, private asset ownership checks, range delivery and Admin authorization remain part of the contract.

| Caller | Allowed Platform action |
| --- | --- |
| Auth and Catalog (`course-service`) | `media:readiness:read` for Creator evidence and Course asset readiness |
| Catalog | `media:transcription:read` for an authorized, bound transcription source |
| Learning and AI | `media:companion-attachment:manage` within the actor and conversation context |
| Auth | `notification:security:deliver` for verification, reset, invite and security cleanup |
| Auth, Catalog, Payment and Learning | `notification:write` for authorized business intents |
| Learning | `notification:reminder:write` for Creator reminders and `notification:delivery:recover` for scoped DLQ replay/readback |

Media calls owner authorization endpoints for asset, Course, enrollment and Companion access. Notification reads Auth account status, authorized audience and the notification delivery setting. Admin capability lookups use `auth:admin-grants:read`. Cross-module scopes and Payments' reauthentication consume permission remain distinct. Explicit caller configuration at cutover must include the new Platform identities without broadening this matrix.

The Notification consumer retains Kafka group `notification-service.events.v1` and its DLQ identity, event keys and receipt deduplication. Originating services retain their transactional outboxes. Metadata transfer preserves asset IDs, approved object versions, pending/unknown delivery receipts, inbox and broadcast recipient snapshots. Cutover requires draining and fencing source writers, verifying restore and reconciling receipts and offsets before enabling each candidate lane. Media object deletion retains a tombstone for retry and prevents delivery after revocation.

Phase 1 prepares the candidate source and verifies contracts without switching the serving Development release. Phase 2 binds a distinct Platform destination, runs the new schema baseline and performs the coordinated cutover. Auth env bootstrap, credentials, security state and external accounting stay protected. [Execution sequence](../roadmap/NEXEDU-DATABASE-ARCHITECTURE-AND-DATA-LIFECYCLE-MASTER-PLAN.md#61-ba-phase-và-handoff-giữa-phiên-codex) · [Kafka and outbox](ADR-003-narrow-kafka-scope-and-outbox-dlq.md) · [Media contracts](ADR-009-completion-decision-certificate-media-contracts.md) · [AI context](ADR-010-lesson-ai-context-boundary.md) · [Auth and provider contracts](ADR-011-sepay-and-google-oauth-boundaries.md)
