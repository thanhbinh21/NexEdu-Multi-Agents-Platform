# Environment configuration inventory -> 2026-11-12

Scope: current service source consumers, shared package consumers and seven service .env.example files. This is configuration maintenance, not G3 acceptance. No real credential values are recorded. Root/web/tooling ENV and historical evaluation profiles are outside these counts. Globally distinct active names across the seven templates: **111 -> 108**.

## Counts and decisions

| Service template | Declarations before -> after | Unique names before -> after |
| --- | --- | --- |
| ai-service | 45 -> 32 | 32 -> 32 |
| auth-service | 21 -> 21 | 21 -> 21 |
| catalog-service | 32 -> 32 | 32 -> 32 |
| learning-service | 22 -> 22 | 22 -> 22 |
| media-service | 14 -> 14 | 14 -> 14 |
| notification-service | 19 -> 19 | 19 -> 19 |
| payment-service | 40 -> 37 | 40 -> 37 |

Total template declarations: **193 -> 177**. Sum of owner-specific unique names: **180 -> 177** (a shared name in two owners counts twice). These are declarations, not OS environment sizes or an exhaustive count of all runtime options. AI local development .env: **27 -> 27** active unique declarations, unchanged.

### AI Service Development cutover — 2026-11-26

In this cutover, the local AI Service file went from **47 to 39** unique keys. The template went from **50 to 46** active declarations. These counts are against the immediate pre-cutover files.

| Category | Current configuration |
| --- | --- |
| Secrets and identity | Keep `DATABASE_URL_AI`, `DIRECT_URL_AI`, `CACHE_REDIS_URL`, internal-service and signed service-auth credentials, both Gemini key bindings, the Groq key and the existing `VIBI_API_KEY`. Optional transcription and Cloudflare bindings stay with AI Service. |
| Deployment and provider settings | Keep `NODE_ENV`, `PORT`, Kafka options, `VIBI_BASE_URL`, `VIBI_MODEL`, Gemini project JSON, Gemini/Hydrogen switches and Groq organization and account attestations. Override service URLs for a different topology. |
| Stable defaults moved out of the local file | `AUTH_SERVICE_URL`, `COURSE_SERVICE_URL`, `LEARNING_SERVICE_URL` default locally to ports 3001, 3002 and 3006. Companion provider selector and the Groq qualified model default to the existing code paths. Research V2 defaults on for the existing Development actor allowlist. |
| Feature and policy controls | Keep `NEXEDU_RESEARCH_GRAPH_ACTORS`, provider dispatch and research kill switches, Companion/Operator and Career gates, exact policy approvals, inference fallback, Owner Apply and service-owned authorization. Explicit Research Graph/V2 controls override the defaults. |
| Legacy and transient | Removed unused `NEXEDU_RESEARCH_BACKUP_ENABLED`. One-shot `NEXEDU_VIBI_PROFILE_JSON`, `NEXEDU_VIBI_QUALIFICATION_JSON` and `NEXEDU_VIBI_RESEARCH_GRANT_JSON` belong to the qualification process environment. |

The regular Vibi configuration is `VIBI_API_KEY`, `VIBI_BASE_URL=https://vibi.top/v1` and `VIBI_MODEL=deepseek-v4-flash`. Unqualified models and unapproved credential destinations fail closed. [AI Service template](../../services/ai-service/.env.example)

New ENV-to-code moves: **0**. Inspection found AI stable defaults already centralized in `services/ai-service/src/agent-core/policies/ai-policy.ts`: model choices, capability/profile/terms/approval version definitions, routing strategy, quota ceilings, token/time/retention bounds, budget and context/practice/image defaults. Reuse these; do not repeat the accepted migration or remove validators for retired policy overrides. Learning retains owner admission policy under `modules/agent-owner`; its legacy provider implementations are not wired back into runtime.

No authentication split: `SERVICE_AUTH_KEYS` / `SERVICE_CLIENT_AUTH_KEYS` bind secrets to key IDs, issuers, audiences, scopes and purposes. `SERVICE_AUTH_AUDIENCE`, `SERVICE_INTENT_*` and `INTERNAL_SERVICE_CALLER*` constrain shared guards. Keeping existing formats avoids an extra join/rotation format and preserves trust contracts. SECRET classification includes mixed secret/metadata JSON and credential-bearing connection strings.

Gemini: `NEXEDU_GEMINI_PROJECTS_JSON` already references separate `GEMINI_API_KEY[_N]` ENV values. Its project identity/key-reference metadata is mixed with project admission, explicit quota ceilings and model qualification. Keep the envelope externally controlled rather than introduce a second source that could drift. `verified`, `authorized`, `freeTier` are operator attestations required by the existing parser, not proof of provider facts; no attestations were changed or promoted. No real provider calls were made. UNKNOWN charging/retry boundaries, project fencing, actor eligibility and approvals remain untouched.

`*_APPROVED_POLICY` remains an external approval of an exact typed policy version. Version definitions in code do not grant approval. Feature enables and provider mode selectors remain operational gates because replacing them changes externally controllable admission. Payment currency/share settings are stable application configuration but retained: currency overrides are validated and rejected when non-VND, while share affects commercial fallback/persisted policy. Removing these would change existing behavior; financial policy changes are not part of this task.

Removed 13 repeated AI declarations: GEMINI_API_KEY, GEMINI_API_KEY_2, NEXEDU_GEMINI_PROJECTS_JSON, NEXEDU_OPERATOR_ENABLED, NEXEDU_OPERATOR_ALLOW_APPLY, NEXEDU_OPERATOR_APPROVED_POLICY, NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED, NEXEDU_OPERATOR_ALLOWED_ACTORS, NEXEDU_COMPANION_ENABLED, NEXEDU_COMPANION_PROVIDER, NEXEDU_COMPANION_APPROVED_POLICY, NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED, NEXEDU_COMPANION_ALLOWED_ACTORS. All duplicate values were identical template defaults. No runtime consumer/validation was removed; Payment template also drops three LEGACY/UNUSED declarations: OUTBOX_MAX_ATTEMPTS, COURSE_CIRCUIT_FAILURE_THRESHOLD and COURSE_CIRCUIT_RESET_MS. Repository search finds only template/production Compose declarations, no source consumer; Payment outbox already uses MAX_ATTEMPTS=3 and the HTTP helper delegates resilience to the shared dependency policy. Production Compose/templates and live local .env are intentionally unchanged. No executable code is deleted.

## Consumer inventory

Each row is an individual variable. Source includes maintenance/evaluation scripts; references in shared packages explain implicit consumers. The inventory combines literal ENV accesses, dynamically selected names found in AI policy/runtime key arrays, and template declarations. Arbitrary dynamic key families (Gemini numbered keys and service-auth JSON key references) are not finite enumerations. Classification is by sensitivity/control, not by whether a value happens to be non-secret. Source references below are navigation aids; shared schema declarations alone do not establish that a feature is active.

### ai-service

| Variable | Classification | Source reference |
| --- | --- | --- |
| `AI_PROCESS_ROLE` | INFRASTRUCTURE | `services/ai-service/src/process-role.ts` |
| `AI_PROVIDER_DISPATCH_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts`, `services/ai-service/src/main.ts` |
| `AI_TRANSCRIPTION_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/transcription/ai-transcription.service.ts` |
| `AI_TRANSCRIPTION_FREE_TIER_CONFIRMED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/scripts/evaluate-transcription.ts`, `services/ai-service/src/transcription/ai-transcription.service.ts` |
| `AI_TRANSCRIPTION_GEMINI_API_KEY` | SECRET | `services/ai-service/src/scripts/evaluate-transcription.ts`, `services/ai-service/src/transcription/ai-transcription.service.ts` |
| `AI_TRANSCRIPTION_GROQ_API_KEY` | SECRET | `services/ai-service/src/scripts/evaluate-transcription.ts` |
| `AI_TRANSCRIPTION_MODE` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/transcription/ai-transcription.service.ts` |
| `AI_TRANSCRIPTION_QUALIFIED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/transcription/ai-transcription.service.ts` |
| `AI_TRANSCRIPTION_UNQUALIFIED_TEST_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/transcription/ai-transcription.service.ts` |
| `AUTH_SERVICE_URL` | INFRASTRUCTURE | `services/ai-service/src/integrations/auth/admin-actor.client.ts`, `services/ai-service/src/integrations/auth/agent-account.client.ts` |
| `CACHE_REDIS_URL` | SECRET | `services/ai-service/src/agent-core/policies/ai-policy.ts`, `services/ai-service/src/capabilities/ai-capability.service.ts` |
| `CAREER_AI_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `COMPANION_APPROVED_SOURCE_USE_BASES` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts`, `services/ai-service/src/learning-companion/companion-grounding.ts` |
| `COURSE_SERVICE_URL` | INFRASTRUCTURE | `services/ai-service/src/integrations/course/course-public.client.ts` |
| `DATABASE_URL_AI` | SECRET | `services/ai-service/src/infrastructure/prisma/prisma.service.ts` |
| `DIRECT_URL_AI` | SECRET | `packages/env-validator/src/index.ts` |
| `GEMINI_API_KEY` | SECRET | `services/ai-service/src/agent-core/policies/ai-policy.ts`, `services/ai-service/src/main.ts` |
| `GEMINI_API_KEY_2` | SECRET | Template; resolved via shared configuration / dynamic consumer; retained |
| `INTERNAL_SERVICE_CALLERS` | OPERATIONAL_SECURITY_GATE | `packages/nestjs-common/src/guards/internal.guard.ts` |
| `INTERNAL_SERVICE_CALLER_SECRETS` | SECRET | `packages/nestjs-common/src/guards/internal.guard.ts` |
| `INTERNAL_SERVICE_SCOPES` | OPERATIONAL_SECURITY_GATE | `packages/nestjs-common/src/guards/internal.guard.ts` |
| `INTERNAL_SERVICE_SECRET` | SECRET | `services/ai-service/src/integrations/auth/admin-actor.client.ts` |
| `KAFKA_BROKER` | INFRASTRUCTURE | `services/ai-service/src/learning-operator/jobs/agent-job-outbox.service.ts`, `services/ai-service/src/learning-operator/jobs/background-job-dispatcher.service.ts` |
| `LEARNING_SERVICE_URL` | INFRASTRUCTURE | `services/ai-service/src/integrations/learning/remote-owner.client.ts` |
| `LOG_LEVEL` | INFRASTRUCTURE | `packages/env-validator/src/index.ts`, `packages/logger/src/index.ts` |
| `MEDIA_SERVICE_URL` | INFRASTRUCTURE | `services/ai-service/src/integrations/media/companion-attachment.client.ts` |
| `NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_AGENT_ROUTING_QUALIFICATION_ACTORS` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_AGENT_ROUTING_QUALIFICATION_EXPIRES_AT` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_AGENT_ROUTING_QUALIFICATION_MODEL` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_AGENT_ROUTING_QUALIFICATION_PROJECT_ID` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_AGENT_ROUTING_QUALIFICATION_RUN_ID` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_AGENT_ROUTING_QUALIFICATION_VERSION` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_COMPANION_ALLOWED_ACTORS` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_COMPANION_APPROVED_POLICY` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_COMPANION_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_COMPANION_GEMINI_PROJECT_ID` | INFRASTRUCTURE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_COMPANION_PROVIDER` | INFRASTRUCTURE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_COMPANION_SCRIPTED_MODE_APPROVED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_GEMINI_PROJECTS_JSON` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts`, `services/ai-service/src/main.ts` |
| `NEXEDU_OPERATOR_ALLOWED_ACTORS` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_OPERATOR_ALLOW_APPLY` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_OPERATOR_APPROVED_POLICY` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_OPERATOR_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED` | OPERATIONAL_SECURITY_GATE | `services/ai-service/src/agent-core/policies/ai-policy.ts` |
| `NODE_ENV` | INFRASTRUCTURE | `services/ai-service/src/agent-core/policies/ai-policy.ts`, `services/ai-service/src/process-role.ts` |
| `PORT` | INFRASTRUCTURE | `services/ai-service/src/agent-core/tools/capability-definitions.ts`, `services/ai-service/src/agent-core/tools/operator-provider-protocol.ts` |
| `SERVICE_AUTH_AUDIENCE` | OPERATIONAL_SECURITY_GATE | `packages/nestjs-common/src/guards/service-token.guard.ts` |
| `SERVICE_AUTH_KEYS` | SECRET | `packages/nestjs-common/src/http/service-auth.ts` |
| `SERVICE_CLIENT_AUTH_KEYS` | SECRET | `services/ai-service/src/integrations/auth/admin-actor.client.ts`, `services/ai-service/src/integrations/auth/agent-account.client.ts` |
| `SERVICE_INTENT_AUDIENCE` | OPERATIONAL_SECURITY_GATE | `packages/nestjs-common/src/guards/service-token.guard.ts` |
| `SERVICE_INTENT_KEYS` | SECRET | `packages/nestjs-common/src/http/service-auth.ts` |

### auth-service

| Variable | Classification | Source reference |
| --- | --- | --- |
| `AUTH_COOKIE_DOMAIN` | INFRASTRUCTURE | `services/auth-service/src/auth/auth.controller.ts` |
| `AUTH_OTP_SECRET` | SECRET | `services/auth-service/src/auth/auth-rate-limit.ts`, `services/auth-service/src/auth/creator-invitation-outbox.ts` |
| `CORS_ORIGIN` | INFRASTRUCTURE | `services/auth-service/src/main.ts` |
| `COURSE_SERVICE_URL` | INFRASTRUCTURE | `services/auth-service/src/support/contribution-context.ts` |
| `CREATOR_INVITATION_OUTBOX_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/auth-service/src/auth/creator-invitation-outbox.ts` |
| `DATABASE_URL` | SECRET | `services/auth-service/src/lib/prisma-adapter.ts` |
| `DIRECT_URL` | SECRET | `services/auth-service/src/auth/google-oauth.service.ts`, `services/auth-service/src/lib/prisma-adapter.ts` |
| `GOOGLE_CLIENT_ID` | INFRASTRUCTURE | `services/auth-service/src/auth/google-oauth.service.ts` |
| `GOOGLE_CLIENT_SECRET` | SECRET | `services/auth-service/src/auth/google-oauth.service.ts` |
| `GOOGLE_REDIRECT_URL` | INFRASTRUCTURE | `services/auth-service/src/auth/google-oauth.service.ts` |
| `INTERNAL_SERVICE_SECRET` | SECRET | `services/auth-service/src/auth/auth-email-notification.ts`, `services/auth-service/src/auth/creator-invitation-outbox.ts` |
| `JWT_ACCESS_EXPIRY` | OPERATIONAL_SECURITY_GATE | `services/auth-service/src/lib/jwt.ts` |
| `JWT_REFRESH_EXPIRY` | OPERATIONAL_SECURITY_GATE | `services/auth-service/src/lib/jwt.ts` |
| `JWT_SECRET` | SECRET | `services/auth-service/src/auth/auth.service.ts`, `services/auth-service/src/auth/email-verification.service.ts` |
| `LEARNING_SERVICE_URL` | INFRASTRUCTURE | `services/auth-service/src/support/support.service.ts` |
| `LOG_LEVEL` | INFRASTRUCTURE | `packages/env-validator/src/index.ts`, `packages/logger/src/index.ts` |
| `MEDIA_SERVICE_URL` | INFRASTRUCTURE | `services/auth-service/src/instructor-request/instructor-request.service.ts` |
| `NEXEDU_ADMIN_EMAIL_ALLOWLIST` | OPERATIONAL_SECURITY_GATE | `services/auth-service/src/auth/admin-email-allowlist.ts` |
| `NODE_ENV` | INFRASTRUCTURE | `services/auth-service/src/auth/auth.controller.ts`, `services/auth-service/src/main.ts` |
| `NOTIFICATION_OUTBOX_BATCH_SIZE` | INFRASTRUCTURE | `services/auth-service/src/notification-outbox/notification-outbox.ts` |
| `NOTIFICATION_OUTBOX_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/auth-service/src/notification-outbox/notification-outbox.ts` |
| `NOTIFICATION_OUTBOX_POLL_INTERVAL_MS` | INFRASTRUCTURE | `services/auth-service/src/notification-outbox/notification-outbox.ts` |
| `NOTIFICATION_OUTBOX_START_AFTER` | INFRASTRUCTURE | `services/auth-service/src/notification-outbox/notification-outbox.ts` |
| `NOTIFICATION_SERVICE_URL` | INFRASTRUCTURE | `services/auth-service/src/auth/auth-email-notification.ts`, `services/auth-service/src/auth/creator-invitation-outbox.ts` |
| `PAYMENT_SERVICE_URL` | INFRASTRUCTURE | `services/auth-service/src/support/support.service.ts` |
| `PORT` | INFRASTRUCTURE | `services/auth-service/src/admin/admin.service.ts`, `services/auth-service/src/internal/internal.service.ts` |
| `REDIS_URL` | SECRET | `services/auth-service/src/main.ts` |
| `SERVICE_AUTH_AUDIENCE` | OPERATIONAL_SECURITY_GATE | `packages/nestjs-common/src/guards/service-token.guard.ts` |
| `SERVICE_AUTH_KEYS` | SECRET | `packages/nestjs-common/src/http/service-auth.ts` |
| `WEB_APP_URL` | INFRASTRUCTURE | `services/auth-service/src/auth/auth.service.ts`, `services/auth-service/src/auth/google-oauth.service.ts` |

### catalog-service

| Variable | Classification | Source reference |
| --- | --- | --- |
| `AI_SERVICE_URL` | INFRASTRUCTURE | `services/catalog-service/src/infrastructure/clients/ai-transcription-client.ts` |
| `AUTH_SERVICE_URL` | INFRASTRUCTURE | `services/catalog-service/src/infrastructure/clients/auth-client.ts`, `services/catalog-service/src/lib/audit.ts` |
| `CACHE_REDIS_URL` | SECRET | `services/catalog-service/src/main.ts` |
| `CORS_ORIGIN` | INFRASTRUCTURE | `services/catalog-service/src/main.ts` |
| `COURSE_EMBEDDED_WORKERS` | INFRASTRUCTURE | `services/catalog-service/src/infrastructure/jobs/enrollment.worker.ts`, `services/catalog-service/src/lib/process-mode.ts` |
| `COURSE_FAULT_DELAY_MS` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/common/middleware/fault-injection.middleware.ts` |
| `COURSE_METADATA_ASSISTANCE_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/modules/creator-assistance/course-metadata/creator-metadata-assistance.contract.ts` |
| `COURSE_METADATA_ASSISTANCE_MODE` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/modules/creator-assistance/course-metadata/creator-metadata-assistance.contract.ts` |
| `COURSE_METADATA_FREE_TIER_CONFIRMED` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/modules/creator-assistance/course-metadata/creator-metadata-generation.ts` |
| `COURSE_TRANSCRIPTION_ACTOR_DAILY_SECONDS` | INFRASTRUCTURE | `services/catalog-service/src/modules/transcription/transcription-contract.ts` |
| `COURSE_TRANSCRIPTION_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/modules/transcription/transcription-contract.ts` |
| `COURSE_TRANSCRIPTION_FFMPEG_PATH` | INFRASTRUCTURE | `services/catalog-service/src/modules/transcription/transcription-audio.ts` |
| `COURSE_TRANSCRIPTION_FFPROBE_PATH` | INFRASTRUCTURE | `services/catalog-service/src/modules/transcription/transcription-audio.ts` |
| `COURSE_TRANSCRIPTION_MODE` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/modules/transcription/transcription-contract.ts` |
| `COURSE_TRANSCRIPTION_PROJECT_DAILY_SECONDS` | INFRASTRUCTURE | `services/catalog-service/src/modules/transcription/transcription-contract.ts` |
| `COURSE_TRANSCRIPTION_WORKER_MODE` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/infrastructure/jobs/transcription.worker.ts`, `services/catalog-service/src/modules/transcription/transcription.worker.ts` |
| `DATABASE_TARGET_MODE` | OPERATIONAL_SECURITY_GATE | Template; resolved via shared configuration / dynamic consumer; retained |
| `DATABASE_URL` | SECRET | `services/catalog-service/src/lib/prisma-adapter.ts`, `services/catalog-service/src/modules/creator-assistance/draft-assistance/rejected-output-diagnostics.ts` |
| `DIRECT_URL` | SECRET | `services/catalog-service/src/lib/prisma-adapter.ts`, `services/catalog-service/src/modules/roadmap-catalog/application/roadmap.service.ts` |
| `DRAFT_ASSISTANCE_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/modules/creator-assistance/draft-assistance/draft-assistance.service.ts` |
| `FAULT_INJECTION_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/common/middleware/fault-injection.middleware.ts` |
| `INTERNAL_HTTP_TIMEOUT_MS` | INFRASTRUCTURE | Template; resolved via shared configuration / dynamic consumer; retained |
| `INTERNAL_SERVICE_SECRET` | SECRET | `services/catalog-service/src/infrastructure/clients/media-client.ts` |
| `KAFKA_BROKER` | INFRASTRUCTURE | `services/catalog-service/src/infrastructure/jobs/enrollment.worker.ts`, `services/catalog-service/src/main.ts` |
| `LEARNING_SERVICE_URL` | INFRASTRUCTURE | `services/catalog-service/src/infrastructure/clients/learning-client.ts`, `services/catalog-service/src/modules/course/course.controller.ts` |
| `LOG_LEVEL` | INFRASTRUCTURE | `packages/env-validator/src/index.ts`, `packages/logger/src/index.ts` |
| `M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/modules/creator-assistance/draft-assistance/rejected-output-diagnostics.ts` |
| `MEDIA_SERVICE_URL` | INFRASTRUCTURE | `services/catalog-service/src/infrastructure/clients/media-client.ts`, `services/catalog-service/src/modules/transcription/transcription.worker.ts` |
| `NODE_ENV` | INFRASTRUCTURE | `services/catalog-service/src/common/middleware/fault-injection.middleware.ts`, `services/catalog-service/src/lib/prisma-errors.ts` |
| `NOTIFICATION_OUTBOX_BATCH_SIZE` | INFRASTRUCTURE | `services/catalog-service/src/infrastructure/messaging/notification-outbox/notification-outbox.ts` |
| `NOTIFICATION_OUTBOX_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/infrastructure/messaging/notification-outbox/notification-outbox.ts` |
| `NOTIFICATION_OUTBOX_POLL_INTERVAL_MS` | INFRASTRUCTURE | `services/catalog-service/src/infrastructure/messaging/notification-outbox/notification-outbox.ts` |
| `NOTIFICATION_SERVICE_URL` | INFRASTRUCTURE | `services/catalog-service/src/infrastructure/messaging/notification-outbox/notification-outbox.ts` |
| `PHASE16_ACCESS_COURSE_SLUG` | INFRASTRUCTURE | `services/catalog-service/src/scripts/seed-phase16-multi-domain.ts` |
| `PHASE16_CREATOR_ID` | INFRASTRUCTURE | `services/catalog-service/src/scripts/seed-phase16-foundation.ts`, `services/catalog-service/src/scripts/seed-phase16-multi-domain.ts` |
| `PHASE9_ACCESS_COURSE_SLUG` | INFRASTRUCTURE | `services/catalog-service/src/scripts/seed-phase9-goal-pack.ts` |
| `PHASE9_OWNER_ID` | INFRASTRUCTURE | `services/catalog-service/src/scripts/seed-phase9-goal-pack.ts` |
| `PORT` | INFRASTRUCTURE | `services/catalog-service/src/main.ts`, `services/catalog-service/src/modules/course/course.controller.ts` |
| `SERVICE_AUTH_AUDIENCE` | OPERATIONAL_SECURITY_GATE | `packages/nestjs-common/src/guards/service-token.guard.ts` |
| `SERVICE_AUTH_KEYS` | SECRET | `packages/nestjs-common/src/http/service-auth.ts` |
| `SERVICE_CLIENT_AUTH_KEYS` | SECRET | `packages/nestjs-common/src/http/ai-provider-client.ts` |
| `TECH_RADAR_BOOTSTRAP_DEFAULTS` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/modules/technology/technology-ingestion.service.ts` |
| `TECH_RADAR_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/modules/technology/technology-ingestion.service.ts` |
| `TECH_RADAR_RETENTION_MUTATION_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/modules/technology/technology-retention.service.ts` |
| `TRANSCRIPT_AUTO_STT_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/catalog-service/src/lib/lesson-ai-context.ts` |

### learning-service

| Variable | Classification | Source reference |
| --- | --- | --- |
| `AI_SERVICE_URL` | INFRASTRUCTURE | `services/learning-service/src/modules/agent-owner/clients/ai-service-client.ts` |
| `AUTH_SERVICE_URL` | INFRASTRUCTURE | `services/learning-service/src/common/auth/active-account.guard.ts`, `services/learning-service/src/infrastructure/clients/auth-client.ts` |
| `CACHE_REDIS_URL` | SECRET | `services/learning-service/src/modules/agent-owner/companion/companion.module.ts` |
| `CAREER_AI_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/learning-service/src/modules/roadmap-knowledge/career-intelligence.service.ts` |
| `CAREER_JD_URL_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/learning-service/src/modules/roadmap-knowledge/career-intelligence.service.ts` |
| `COMPANION_APPROVED_SOURCE_USE_BASES` | OPERATIONAL_SECURITY_GATE | `services/learning-service/src/modules/agent-owner/policies/ai-policy.ts`, `services/learning-service/src/modules/agent-owner/companion/companion-grounding.ts` |
| `CORS_ORIGIN` | INFRASTRUCTURE | `services/learning-service/src/main.ts` |
| `COURSE_SERVICE_URL` | INFRASTRUCTURE | `services/learning-service/src/infrastructure/clients/course-client.ts`, `services/learning-service/src/infrastructure/recovery/dlq.controller.ts` |
| `DATABASE_URL` | SECRET | `services/learning-service/src/infrastructure/runtime/prisma-adapter.ts`, `services/learning-service/src/main.ts` |
| `DIRECT_URL` | SECRET | `services/learning-service/src/infrastructure/runtime/prisma-adapter.ts` |
| `INTERNAL_SERVICE_SECRET` | SECRET | `services/learning-service/src/main.ts` |
| `KAFKA_BROKER` | INFRASTRUCTURE | `services/learning-service/src/main.ts` |
| `LEARNING_FOUNDATION_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/learning-service/src/modules/roadmap-knowledge/foundation.controller.ts`, `services/learning-service/src/modules/roadmap-knowledge/personal-path.controller.ts` |
| `LOG_LEVEL` | INFRASTRUCTURE | `packages/env-validator/src/index.ts`, `packages/logger/src/index.ts` |
| `MEDIA_SERVICE_URL` | INFRASTRUCTURE | `services/learning-service/src/modules/agent-owner/clients/companion-attachment.client.ts` |
| `NEXEDU_COMPANION_ALLOWED_ACTORS` | OPERATIONAL_SECURITY_GATE | `services/learning-service/src/modules/agent-owner/companion/companion.module.ts` |
| `NEXEDU_COMPANION_APPROVED_POLICY` | OPERATIONAL_SECURITY_GATE | `services/learning-service/src/modules/agent-owner/companion/companion.module.ts` |
| `NEXEDU_COMPANION_GEMINI_PROJECT_ID` | INFRASTRUCTURE | `services/learning-service/src/modules/agent-owner/companion/companion.module.ts` |
| `NEXEDU_COMPANION_PROVIDER` | INFRASTRUCTURE | `services/learning-service/src/modules/agent-owner/companion/companion.module.ts` |
| `NEXEDU_OPERATOR_ALLOW_APPLY` | OPERATIONAL_SECURITY_GATE | `services/learning-service/src/modules/agent-owner/policies/agent-owner.policy.ts`, `services/learning-service/src/modules/agent-owner/policies/ai-policy.ts` |
| `NEXEDU_OPERATOR_APPROVED_POLICY` | OPERATIONAL_SECURITY_GATE | `services/learning-service/src/modules/agent-owner/policies/agent-owner.policy.ts`, `services/learning-service/src/modules/agent-owner/policies/ai-policy.ts` |
| `NEXEDU_OPERATOR_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/learning-service/src/modules/agent-owner/policies/agent-owner.policy.ts`, `services/learning-service/src/modules/agent-owner/policies/ai-policy.ts` |
| `NODE_ENV` | INFRASTRUCTURE | `services/learning-service/src/modules/agent-owner/policies/agent-owner.policy.ts`, `services/learning-service/src/modules/agent-owner/companion/companion.module.ts` |
| `NOTIFICATION_SERVICE_URL` | INFRASTRUCTURE | `services/learning-service/src/infrastructure/recovery/dlq.controller.ts` |
| `OUTBOX_BATCH_SIZE` | INFRASTRUCTURE | `services/learning-service/src/infrastructure/messaging/outbox.ts` |
| `OUTBOX_POLL_INTERVAL_MS` | INFRASTRUCTURE | `services/learning-service/src/infrastructure/messaging/outbox.ts` |
| `PAYMENT_SERVICE_URL` | INFRASTRUCTURE | `services/learning-service/src/infrastructure/clients/payment-client.ts`, `services/learning-service/src/infrastructure/recovery/dlq.controller.ts` |
| `PHASE16_CREATOR_ID` | INFRASTRUCTURE | `services/learning-service/src/scripts/seed-phase16-foundation.ts` |
| `PHASE18_REHEARSAL_OUT` | INFRASTRUCTURE | `services/learning-service/src/scripts/measurement/rehearse-phase18.ts` |
| `PORT` | INFRASTRUCTURE | `services/learning-service/src/infrastructure/clients/course-client.ts`, `services/learning-service/src/main.ts` |
| `SERVICE_AUTH_AUDIENCE` | OPERATIONAL_SECURITY_GATE | `packages/nestjs-common/src/guards/service-token.guard.ts` |
| `SERVICE_AUTH_KEYS` | SECRET | `packages/nestjs-common/src/http/service-auth.ts` |
| `SERVICE_CLIENT_AUTH_KEYS` | SECRET | `services/learning-service/src/modules/agent-owner/clients/ai-service-client.ts` |
| `SERVICE_INTENT_AUDIENCE` | OPERATIONAL_SECURITY_GATE | `packages/nestjs-common/src/guards/service-token.guard.ts` |
| `SERVICE_INTENT_KEYS` | SECRET | `packages/nestjs-common/src/http/service-auth.ts` |
| `SOURCE_REVISION` | INFRASTRUCTURE | `services/learning-service/src/scripts/measurement/rehearse-phase18.ts` |

### media-service

| Variable | Classification | Source reference |
| --- | --- | --- |
| `AUTH_SERVICE_URL` | INFRASTRUCTURE | `services/media-service/src/media/course-attachment-authorization.service.ts` |
| `AWS_ACCESS_KEY_ID` | SECRET | `services/media-service/src/storage/s3.storage.ts` |
| `AWS_REGION` | INFRASTRUCTURE | `services/media-service/src/storage/s3.storage.ts` |
| `AWS_SECRET_ACCESS_KEY` | SECRET | `services/media-service/src/storage/s3.storage.ts` |
| `CLOUDINARY_URL` | SECRET | `services/media-service/src/storage/cloudinary-storage.provider.ts`, `services/media-service/src/storage/index.ts` |
| `CORS_ORIGIN` | INFRASTRUCTURE | `services/media-service/src/main.ts` |
| `COURSE_SERVICE_URL` | INFRASTRUCTURE | `services/media-service/src/media/course-attachment-authorization.service.ts` |
| `DATABASE_URL` | SECRET | `packages/env-validator/src/index.ts` |
| `DIRECT_URL` | SECRET | `packages/env-validator/src/index.ts` |
| `INTERNAL_HTTP_TIMEOUT_MS` | INFRASTRUCTURE | `services/media-service/src/media/course-attachment-authorization.service.ts` |
| `INTERNAL_SERVICE_SECRET` | SECRET | `services/media-service/src/media/course-attachment-authorization.service.ts`, `services/media-service/src/media/private-delivery.service.ts` |
| `LEARNING_SERVICE_URL` | INFRASTRUCTURE | `services/media-service/src/media/companion-attachment-authorization.service.ts`, `services/media-service/src/media/course-attachment-authorization.service.ts` |
| `LOCAL_UPLOAD_DIR` | INFRASTRUCTURE | `services/media-service/src/main.ts`, `services/media-service/src/storage/local.storage.ts` |
| `LOG_LEVEL` | INFRASTRUCTURE | `packages/env-validator/src/index.ts`, `packages/logger/src/index.ts` |
| `MEDIA_DELIVERY_SECRET` | SECRET | `services/media-service/src/media/private-delivery.service.ts` |
| `MEDIA_PUBLIC_BASE_URL` | INFRASTRUCTURE | `services/media-service/src/storage/local.storage.ts` |
| `MEDIA_WATERMARK_SECRET_BASE64` | SECRET | `services/media-service/src/media/mux-playback.service.ts` |
| `MUX_PLAYBACK_RESTRICTION_ID` | INFRASTRUCTURE | `services/media-service/src/media/mux-playback.service.ts` |
| `MUX_SIGNING_KEY_ID` | INFRASTRUCTURE | `services/media-service/src/media/mux-playback.service.ts` |
| `MUX_SIGNING_PRIVATE_KEY_BASE64` | SECRET | `services/media-service/src/media/mux-playback.service.ts` |
| `MUX_TOKEN_ID` | SECRET | `services/media-service/src/media/mux-playback.service.ts` |
| `MUX_TOKEN_SECRET` | SECRET | `services/media-service/src/media/mux-playback.service.ts` |
| `MUX_UPLOAD_URL_ENCRYPTION_KEY_BASE64` | SECRET | `services/media-service/src/media/mux-playback.service.ts` |
| `NODE_ENV` | INFRASTRUCTURE | `services/media-service/src/prisma/prisma.service.ts` |
| `PORT` | INFRASTRUCTURE | `services/media-service/src/main.ts`, `services/media-service/src/upload/companion-image-file.ts` |
| `S3_BUCKET` | INFRASTRUCTURE | `services/media-service/src/storage/s3.storage.ts` |
| `S3_PRESIGNED_EXPIRY` | INFRASTRUCTURE | `services/media-service/src/storage/s3.storage.ts` |
| `S3_PRIVATE_BUCKET_CONFIRMED` | OPERATIONAL_SECURITY_GATE | `services/media-service/src/storage/s3.storage.ts` |
| `S3_PUBLIC_BASE_URL` | INFRASTRUCTURE | `services/media-service/src/storage/s3.storage.ts` |
| `STORAGE_PROVIDER` | INFRASTRUCTURE | `services/media-service/src/main.ts`, `services/media-service/src/storage/index.ts` |

### notification-service

| Variable | Classification | Source reference |
| --- | --- | --- |
| `AUTH_DEV_EMAIL_REDIRECT` | INFRASTRUCTURE | `services/notification-service/src/notification/smtp.adapter.ts` |
| `AUTH_EMAIL_MODE` | OPERATIONAL_SECURITY_GATE | `services/notification-service/src/notification/auth-security-email.service.ts`, `services/notification-service/src/notification/notification.controller.ts` |
| `AUTH_SERVICE_URL` | INFRASTRUCTURE | `services/notification-service/src/lib/user.ts`, `services/notification-service/src/notification/notification-broadcast.service.ts` |
| `CORS_ORIGIN` | INFRASTRUCTURE | `services/notification-service/src/main.ts` |
| `DATABASE_URL` | SECRET | `packages/env-validator/src/index.ts` |
| `DEMO_NOTIFICATION_FAIL_ATTEMPTS` | INFRASTRUCTURE | `services/notification-service/src/notification/notification-events.service.ts` |
| `DIRECT_URL` | SECRET | `packages/env-validator/src/index.ts` |
| `E2E_AUTH_EMAIL` | INFRASTRUCTURE | `services/notification-service/src/notification/smtp.adapter.ts` |
| `INTERNAL_HTTP_TIMEOUT_MS` | INFRASTRUCTURE | `services/notification-service/src/lib/user.ts`, `services/notification-service/src/notification/notification-broadcast.service.ts` |
| `INTERNAL_SERVICE_SECRET` | SECRET | `packages/env-validator/src/index.ts`, `packages/nestjs-common/src/governance.ts` |
| `KAFKA_BROKER` | INFRASTRUCTURE | `services/notification-service/src/notification/notification-events.service.ts` |
| `KAFKA_CLIENT_ID` | INFRASTRUCTURE | `packages/kafka-client/src/index.ts` |
| `LOG_LEVEL` | INFRASTRUCTURE | `packages/env-validator/src/index.ts`, `packages/logger/src/index.ts` |
| `NODE_ENV` | INFRASTRUCTURE | `services/notification-service/src/notification/smtp.adapter.ts`, `services/notification-service/src/prisma/prisma.service.ts` |
| `NOTIFICATION_EMBEDDED_WORKERS` | INFRASTRUCTURE | `services/notification-service/src/notification/notification-events.service.ts` |
| `PORT` | INFRASTRUCTURE | `services/notification-service/src/main.ts`, `services/notification-service/src/notification/notification-events.service.ts` |
| `SMTP_FROM` | INFRASTRUCTURE | `services/notification-service/src/notification/smtp.adapter.ts` |
| `SMTP_HOST` | INFRASTRUCTURE | `services/notification-service/src/notification/smtp.adapter.ts` |
| `SMTP_PASS` | SECRET | `services/notification-service/src/notification/smtp.adapter.ts` |
| `SMTP_PORT` | INFRASTRUCTURE | `services/notification-service/src/notification/smtp.adapter.ts` |
| `SMTP_USER` | SECRET | `services/notification-service/src/notification/smtp.adapter.ts` |
| `WEB_APP_URL` | INFRASTRUCTURE | `services/notification-service/src/notification/notification.controller.ts` |

### payment-service

| Variable | Classification | Source reference |
| --- | --- | --- |
| `AUTH_SERVICE_URL` | INFRASTRUCTURE | `services/payment-service/src/lib/audit.ts`, `services/payment-service/src/lib/auth-client.ts` |
| `CORS_ORIGIN` | INFRASTRUCTURE | `services/payment-service/src/main.ts` |
| `COURSE_CIRCUIT_FAILURE_THRESHOLD` | LEGACY/UNUSED | Removed from Payment template; no runtime consumer; production declarations unchanged |
| `COURSE_CIRCUIT_RESET_MS` | LEGACY/UNUSED | Removed from Payment template; no runtime consumer; production declarations unchanged |
| `COURSE_SERVICE_URL` | INFRASTRUCTURE | `services/payment-service/src/lib/course-client.ts`, `services/payment-service/src/reconciliation/reconciliation.service.ts` |
| `DATABASE_URL` | SECRET | `packages/env-validator/src/index.ts` |
| `DIRECT_URL` | SECRET | `packages/env-validator/src/index.ts` |
| `EARNING_RELEASE_WORKER_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/payment-service/src/lib/earnings-service.ts` |
| `INTERNAL_HTTP_TIMEOUT_MS` | INFRASTRUCTURE | `services/payment-service/src/lib/http.ts`, `services/payment-service/src/lib/learning-client.ts` |
| `INTERNAL_SERVICE_SECRET` | SECRET | `services/payment-service/src/lib/learning-client.ts` |
| `KAFKA_BROKER` | INFRASTRUCTURE | `services/payment-service/src/main.ts` |
| `KAFKA_CLIENT_ID` | INFRASTRUCTURE | `packages/kafka-client/src/index.ts` |
| `LEARNING_SERVICE_URL` | INFRASTRUCTURE | `services/payment-service/src/lib/learning-client.ts`, `services/payment-service/src/reconciliation/reconciliation.service.ts` |
| `LOG_LEVEL` | INFRASTRUCTURE | `packages/env-validator/src/index.ts`, `packages/logger/src/index.ts` |
| `NODE_ENV` | INFRASTRUCTURE | `services/payment-service/src/lib/sepay.ts`, `services/payment-service/src/main.ts` |
| `NOTIFICATION_OUTBOX_BATCH_SIZE` | INFRASTRUCTURE | `services/payment-service/src/lib/notification-outbox.ts` |
| `NOTIFICATION_OUTBOX_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/payment-service/src/lib/notification-outbox.ts` |
| `NOTIFICATION_OUTBOX_POLL_INTERVAL_MS` | INFRASTRUCTURE | `services/payment-service/src/lib/notification-outbox.ts` |
| `NOTIFICATION_SERVICE_URL` | INFRASTRUCTURE | `services/payment-service/src/lib/notification-outbox.ts` |
| `OUTBOX_BATCH_SIZE` | INFRASTRUCTURE | `services/payment-service/src/lib/notification-outbox.ts`, `services/payment-service/src/lib/outbox.ts` |
| `OUTBOX_MAX_ATTEMPTS` | LEGACY/UNUSED | Removed from Payment template; no runtime consumer; production declarations unchanged |
| `OUTBOX_POLL_INTERVAL_MS` | INFRASTRUCTURE | `services/payment-service/src/lib/notification-outbox.ts`, `services/payment-service/src/lib/outbox.ts` |
| `PAYMENT_CREATOR_PATH_PURCHASE_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/payment-service/src/order/order.controller.ts` |
| `PAYMENT_CURRENCY` | STABLE_APPLICATION_CONFIG | `services/payment-service/src/lib/sepay.ts` |
| `PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/payment-service/src/order/order.controller.ts` |
| `PAYMENT_DEVELOPMENT_REFUND_CONFIRM_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/payment-service/src/order/order.controller.ts` |
| `PAYMENT_EMBEDDED_WORKERS` | INFRASTRUCTURE | `services/payment-service/src/main.ts` |
| `PAYMENT_INSTRUCTOR_SHARE_RATIO` | STABLE_APPLICATION_CONFIG | `services/payment-service/src/lib/revenue-share.ts` |
| `PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT` | INFRASTRUCTURE | `services/payment-service/src/lib/outbox.ts` |
| `PAYOUT_CREATION_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/payment-service/src/payout/payout.controller.ts` |
| `PAYOUT_MANUAL_APPROVAL_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/payment-service/src/payout/payout.controller.ts` |
| `PAYOUT_SANDBOX_APPROVED` | OPERATIONAL_SECURITY_GATE | `services/payment-service/src/payout/payout.controller.ts` |
| `PAYOUT_SETTLEMENT_ENABLED` | OPERATIONAL_SECURITY_GATE | `services/payment-service/src/payout/payout.controller.ts` |
| `PORT` | INFRASTRUCTURE | `services/payment-service/src/main.ts`, `services/payment-service/src/order/order.controller.ts` |
| `SEPAY_ACCOUNT_NAME` | INFRASTRUCTURE | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_ACCOUNT_NUMBER` | INFRASTRUCTURE | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_API_TOKEN` | SECRET | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_API_URL` | INFRASTRUCTURE | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_BANK_ACCOUNT` | INFRASTRUCTURE | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_BANK_NAME` | INFRASTRUCTURE | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_QR_TEMPLATE` | INFRASTRUCTURE | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_SANDBOX_ACCOUNT` | INFRASTRUCTURE | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_SANDBOX_CONFIRMED` | OPERATIONAL_SECURITY_GATE | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_TEST_WEBHOOK_SECRET` | SECRET | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_VERIFY_TIMEOUT` | INFRASTRUCTURE | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_WEBHOOK_MODE` | OPERATIONAL_SECURITY_GATE | `services/payment-service/src/lib/sepay.ts` |
| `SEPAY_WEBHOOK_SECRET` | SECRET | `services/payment-service/src/lib/sepay.ts` |

## Override and process-role contract

AI uses `applyLocalEnvDefaults`: existing launcher/shell values take precedence over the selected local file. `main.ts` selects one existing file, not a merge of root and service files. `scripts/dev-services.mjs` provides process-scoped role settings. API and worker startup currently force provider dispatch on; dispatcher removes main Gemini numbered keys/project routing (not the separate transcription credential) and forces dispatch off. Capability/provider approvals still constrain execution. This existing WIP behavior was inspected, not rewritten. `AI_PROVIDER_DISPATCH_ENABLED=false` is therefore not a universal kill switch for API/worker startup; use external capability/provider approval controls. Combined execution is development-only.

Qualification overrides remain a complete, expiring, development-only set: run ID, version, actors, expiry, model and project. Empty/malformed/expired sets remain fail closed. `COMPANION_APPROVED_SOURCE_USE_BASES` remains a controlled source-policy input; its validation/grounding semantics are unchanged.

Validation remains in `invalidAiEnvironmentKeys`, project parsing, process-role resolution and `@lms/env-validator`. Since no input contract changed, no replacement validation or new config framework is needed. No live .env, credentials, DB, Kafka, Redis or production changes.

## Verification

2026-11-12, current dirty development checkout (including pre-existing WIP), no DB/provider dependency or fixture mutation:

- `pnpm --filter @lms/ai-service exec vitest run test/config.test.ts test/agent-core/policies/ai-policy.test.ts`: exit 0, 19 passed, 0 skipped. Covers role selection, combined-role restriction, launcher precedence and AI provider/routing policy assertions.
- `pnpm --filter @lms/ai-service build`: exit 0.
- `pnpm exec vitest run tests/tooling/development-startup-safety.test.ts -t "can start API, dispatcher, and two AI workers"`: exit 0, 1 passed, 12 skipped. This is a source/configuration assertion, not proof of running processes.
- Node assert check against HEAD template: same 32 unique names and exact values, all 13 removed duplicates had identical values, no remaining duplicate declarations.
- `git diff --check -- services/ai-service/.env.example services/ai-service/README.md`: exit 0.

No fresh service startup, live role execution, real provider qualification, integration/E2E, or G3 full acceptance is claimed. No new regression test was added for an identical-value declaration deduplication. Remaining limitation: mixed metadata/security JSON remains externally controlled; reducing its ENV count would require a separately justified contract change.

Payment selective-template verification: `pnpm --filter @lms/payment-service exec vitest run test/lib/http.test.ts test/lib/outbox.test.ts` exits 1: 14 passed, 3 failed, 0 skipped (17 total). HTTP suite passes; three payload-pruning tests fail with `Prisma is not defined` at `src/lib/outbox.ts:153`. `pnpm --filter @lms/payment-service build` exits 1 with TS1361 (type-only Prisma import used as a value) and TS2353 (generated client lacks payloadPrunedAt). HEAD already contains the same type-only import/JsonNull use; outbox source has no task diff. These existing implementation/generated-client problems are outside template cleanup and were not fixed or masked. Payment build/test PASS is not claimed.

Independent static review completed: corrected credential sensitivity for AWS access-key ID, SMTP username and SePay API token, corrected OAuth redirect URL to infrastructure, and narrowed dispatcher documentation to the main Gemini routing credentials. These corrections affect documentation only.
