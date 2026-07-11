# Project Structure - INTERNAL ARCHITECTURE GUIDE

## Monorepo Layout

```text
/nexedu (lms-platform)
|-- apps
|   |-- web-client          # Next.js App Router (Student + Instructor + Admin UI, BFF Server Actions)
|
|-- services
|   |-- auth-service
|   |-- course-service
|   |-- learning-service
|   |-- community-service
|   |-- payment-service
|   |-- media-service
|   |-- notification-service
|   |-- ai-service
|
|-- packages
|   |-- types               # ApiResponse, domain DTOs, gateway headers
|   |-- logger              # pino wrapper
|   |-- env-validator       # Zod env schemas per service
|   |-- kafka-client        # producer/consumer, topics, retry/DLQ
|   |-- cache               # Redis cache client (Upstash-ready)
|   |-- db-prisma           # Prisma client helper + retry
|   |-- nestjs-common       # shared Nest guards/filters/middleware/decorators
|
|-- tests
|   |-- integration         # smoke tests via Gateway
|   |-- k6                  # load / rate-limit scripts
|
|-- scripts                 # seed, prisma helpers, deploy
|-- docker-compose.yml
|-- docker-compose.production.yml
|-- kong.yml
|-- Dockerfile.service
```

## Infrastructure

### Local Services (Docker Compose)
- Kafka + Zookeeper (Event-Driven Architecture)
- Kong Gateway (DB-less mode)
- Redis khong chay local nua; dung Upstash/cloud Redis qua `REDIS_URL` / `CACHE_REDIS_URL`

### Serverless Services (Neon)
- PostgreSQL Databases (database per service)
  - auth_db
  - course_db
  - learning_db
  - community_db
  - payment_db
  - media_db
  - notification_db
  - ai_db

**Benefits:**
- Auto-pause after 5 min idle -> 0 resource usage
- ~400MB RAM saved on local machine
- Free tier: 0.5GB per database

## Data Flow

Client -> API Gateway  
Gateway -> Microservices  
Microservices -> Neon PostgreSQL (serverless)  
Payment -> Kafka -> Learning/Notification/Course  

Media flow:
- Upload/Image/Video URL: Web Client -> Gateway -> Media Service -> Cloudinary Free
- Local storage chi dung fallback cho local development/test

AI flow:
- Web Client -> Kong `/ai/*` -> ai-service
- ai-service owns quiz sessions (`AiQuizSession`) and uses course/lesson context via internal APIs
- ai-service -> course-service `/internal/lessons/:id/ai-context-status` (and related context endpoints)
- ai-service -> learning-service `/internal/enrollment/check` va `/internal/courses/:courseId/completion`
- learning-service -> ai-service `/internal/quiz/check` de gate certificate when configured

## course-service process model

| Process | Script | Responsibility |
|---|---|---|
| HTTP API | `start` (`dist/main.js`) | Nest routes, cache for discovery reads |
| Enrollment consumer | `start:enrollment-consumer` | `learning.enrollment.created` → enrollmentCount |
| Read-model consumer | `start:read-model-consumer` | `course.catalog.*` → Redis read model |
| Transcript worker | `start:transcript-worker` | STT / transcript jobs (optional) |

- Production compose sets `COURSE_EMBEDDED_WORKERS=false` and runs worker containers separately.
- Local default embeds kafka/read-model in HTTP when `NODE_ENV` is not production (override with `COURSE_EMBEDDED_WORKERS`).
- payment/learning outbox workers remain in-process (light poll).

## Local DX (Phase 7)

- `pnpm prepare:dev` / `pnpm dev:kill-ports` — Node scripts (Windows/macOS/Linux), not PowerShell-only
- Redis client standard: **`redis` (node-redis v4)** for cache/session/seed; do not add `ioredis` for new code
- Helmet: major **8.x** across services
- Service entry: `start` → `node dist/main.js` for all Nest services

## Testing quality gate

| Command | Scope |
|---|---|
| `pnpm test` / `pnpm test:unit` | Turbo unit tests (nestjs-common, auth, payment, learning, media, notification, …) |
| `pnpm test:smoke` | Live Gateway/service contract smoke (`tests/integration`, needs stack up) |
| `tests/k6/*` | Optional load / rate-limit scripts |

Critical unit coverage focus: gateway header/auth guards, payment revenue/order fold, learning payment→enrollment idempotency.

## BFF Pattern

Next.js Server Actions in `apps/web-client/src/app/actions/*`:
- Call Kong Gateway with cookie/token handling
- Compose data from multiple services for dashboards
- UI never queries service databases directly

Admin UI lives under `apps/web-client/src/app/(admin)/admin/*` (same Next app; no separate Vite admin app).

## Kafka Topics

- payment.order.completed
- payment.order.completed.retry-5s
- payment.order.completed.retry-30s
- payment.order.completed.retry-1m
- learning.enrollment.created (+ retry topics)
- course.catalog.* (+ retry topics)
- system.dead-letter

## Database Rules

- Each service owns its own DB (Neon serverless)
- No cross-service DB access
- Use API or Kafka only
- Connection pooling via Neon (built-in)

## Security Rules

- JWT verified at Kong Gateway for public protected routes
- Services trust Gateway-injected `x-user-id` / `x-user-role` headers
- Direct JWT decode fallback is for local/dev only (`ALLOW_DIRECT_JWT_FALLBACK` / non-production)
- Rate limit: 100 req/min (Kong)
- VNPay checksum required
- Use JSONB audit logs where applicable
- DB connections use SSL (sslmode=require)
- Internal service calls require `x-internal-secret`

## Media Provider Rules

- Default provider: Cloudinary Free
- Keep provider abstraction in media-service de co the doi provider sau nay
- Local provider chi dung cho dev/test, khong la production path
- Uploads under `services/media-service/uploads/` are local-only and gitignored
