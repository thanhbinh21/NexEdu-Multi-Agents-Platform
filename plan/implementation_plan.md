# Community Service: Express → NestJS Migration

## Background

The community-service is in a **hybrid state** — it already uses NestJS decorators (`@Controller`, `@Get`, `@UseGuards`, etc.), `AppModule`, `AuthGuard`, and `CommunityExceptionFilter`, but still follows Express-style patterns internally:

- All business logic is inside controller methods (no service layer)
- Direct `prisma` singleton import instead of injectable `PrismaService`
- Raw `@Req() req` used everywhere to extract userId/traceId/body/params/query
- `lib/clients.ts` reads `process.env` directly, is not injectable
- `tsx watch` dev script instead of `nest start --watch`
- `tsconfig.json` uses ESM (`"module": "ESNext"`) instead of CommonJS
- No `nest-cli.json`, no `main.ts` (uses `index.ts`)
- No `@nestjs/config` for env management

## Proposed Changes

### File Action Table

| File | Action | Notes |
|------|--------|-------|
| `src/index.ts` | **REPLACE** → `src/main.ts` | Rename to NestJS convention, clean bootstrap |
| `src/app.module.ts` | **MIGRATE** | Import feature modules instead of raw controllers |
| `src/health.controller.ts` | **MIGRATE** → `src/health/health.controller.ts` | Move to dedicated folder |
| `src/routes/community.routes.ts` | **REPLACE** → `src/community/` | Split into module/controller/service |
| `src/routes/qa.routes.ts` | **REPLACE** → `src/qa/` | Split into module/controller/service |
| `src/lib/prisma.ts` | **REPLACE** → `src/prisma/` | Proper PrismaModule + PrismaService |
| `src/lib/clients.ts` | **REPLACE** → `src/lib/internal-api.service.ts` | Make injectable service |
| `src/common/http.ts` | **MIGRATE** | Keep respond/rethrow; extract decorators |
| `src/common/guards/auth.guard.ts` | **KEEP** | Already NestJS; minor cleanup |
| `src/common/filters/community-exception.filter.ts` | **KEEP** | Already NestJS-compliant |
| `src/common/decorators/` | **NEW** | `@TraceId()`, `@UserId()`, `@UserRole()` decorators |
| `package.json` | **MIGRATE** | Switch scripts to `nest start --watch`, add `@nestjs/cli` |
| `tsconfig.json` | **MIGRATE** | Switch to CommonJS module (match auth-service) |
| `nest-cli.json` | **NEW** | Standard nest config |
| `prisma/schema.prisma` | **KEEP** | No changes |

---

### 1. Infrastructure & Config

#### [NEW] [nest-cli.json](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/community-service/nest-cli.json)
- Standard NestJS CLI config matching auth-service pattern
- `deleteOutDir: true`, `assets: ["generated/**/*"]`, `watchAssets: true`

#### [MODIFY] [tsconfig.json](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/community-service/tsconfig.json)
- Change `module` from `ESNext` → `commonjs`
- Change `moduleResolution` from `bundler` → `node`
- Remove `lib` field (use default)
- Add `declarationMap: true`
- Add `paths: { "@/*": ["./src/*"] }`

#### [MODIFY] [package.json](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/community-service/package.json)
- Remove `"type": "module"` (CommonJS now)
- Change `dev` script: `tsx watch src/index.ts` → `nest start --watch`
- Change `build` script: `tsc && ...` → `nest build && ...`
- Change `start` script: `node dist/index.js` → `node dist/main.js`
- Add `@nestjs/cli`, `@nestjs/schematics`, `@types/express` to devDependencies

---

### 2. Prisma Module

#### [NEW] `src/prisma/prisma.service.ts`
- Extends `PrismaClient`, implements `OnModuleInit` / `OnModuleDestroy`
- Matches auth-service pattern

#### [NEW] `src/prisma/prisma.module.ts`
- `@Global()` module, exports `PrismaService`

#### [DELETE] `src/lib/prisma.ts`
- Old singleton – replaced by injectable `PrismaService`

---

### 3. Common (Decorators, Guards, Filters)

#### [NEW] `src/common/decorators/trace-id.decorator.ts`
- `@TraceId()` param decorator – reads `x-trace-id` header or generates UUID

#### [NEW] `src/common/decorators/user-id.decorator.ts`
- `@UserId()` param decorator – reads `req.user.userId`

#### [NEW] `src/common/decorators/user-role.decorator.ts`
- `@UserRole()` param decorator – reads `req.user.userRole`

#### [MODIFY] `src/common/guards/auth.guard.ts`
- Remove custom `CommunityRequest` typing, use standard Express `Request`
- Attach `userId`, `userRole`, `userEmail` to `request.user`

#### [MODIFY] `src/common/http.ts`
- Keep `respond()` and `rethrowHttpException()` (used by services)
- Remove `CommunityRequest` type (no longer needed)
- Keep `getTraceId` as utility for potential use

#### [KEEP] `src/common/filters/community-exception.filter.ts`
- Already NestJS compliant, minor update for HttpAdapterHost injection

---

### 4. Internal API Service

#### [NEW] `src/lib/internal-api.service.ts`
- Injectable `@Injectable()` class
- Migrates all functions from `clients.ts`: `checkEnrollment`, `getCourseById`, `getLessonById`, `getInstructorCourseIds`, `resolveUserNames`, `getDisplayName`
- Reads config from `process.env` (same as current, or optionally from `ConfigService`)

#### [DELETE] `src/lib/clients.ts`
- Replaced by `InternalApiService`

---

### 5. Health Module

#### [NEW] `src/health/health.controller.ts`
- Move from root, match auth-service pattern with `ApiResponse` shape

---

### 6. Community Module

#### [NEW] `src/community/community.module.ts`
- Imports needed modules, declares controller + service

#### [NEW] `src/community/community.controller.ts`
- `@Controller('api/community')` with `@UseGuards(AuthGuard)`
- Thin controller: extracts params via decorators, delegates to service
- Routes preserved: `GET posts`, `POST posts`, `POST posts/:postId/comments`, `POST posts/:postId/react`, `PUT posts/:postId`, `DELETE posts/:postId`

#### [NEW] `src/community/community.service.ts`
- All business logic from `community.routes.ts`
- Injects `PrismaService` and `InternalApiService`
- Methods: `listPosts`, `createPost`, `commentPost`, `reactPost`, `updatePost`, `deletePost`

#### [DELETE] `src/routes/community.routes.ts`

---

### 7. QA Module

#### [NEW] `src/qa/qa.module.ts`
- Imports needed modules, declares controller + service

#### [NEW] `src/qa/qa.controller.ts`
- `@Controller('api/qa')` with `@UseGuards(AuthGuard)`
- Thin controller: extracts params via decorators, delegates to service
- Routes preserved: all 12 QA endpoints

#### [NEW] `src/qa/qa.service.ts`
- All business logic from `qa.routes.ts`
- Injects `PrismaService` and `InternalApiService`
- Methods: `listQuestions`, `createQuestion`, `getQuestionDetail`, `updateQuestion`, `deleteQuestion`, `createAnswer`, `acceptAnswer`, `upvoteQuestion`, `upvoteAnswer`, `updateAnswer`, `deleteAnswer`, `getQuestionCount`, `getInstructorCourses`, `getCourseQuestions`

#### [DELETE] `src/routes/qa.routes.ts`

---

### 8. App Module & Bootstrap

#### [MODIFY] `src/app.module.ts`
- Import `ConfigModule.forRoot({ isGlobal: true })`, `PrismaModule`, `CommunityModule`, `QaModule`
- Register `HealthController` directly
- Add `LoggingMiddleware`

#### [NEW] `src/common/middleware/logging.middleware.ts`
- Matching auth-service pattern

#### [NEW] `src/main.ts`
- NestJS bootstrap with `NestFactory.create`
- `helmet()`, CORS, global filters, global pipes
- Graceful shutdown

#### [DELETE] `src/index.ts`

---

## Preserved Contracts

| Aspect | Status |
|--------|--------|
| API paths (`/api/community/*`, `/api/qa/*`) | ✅ Preserved |
| HTTP methods & status codes | ✅ Preserved |
| `ApiResponse<T>` + `trace_id` | ✅ Preserved |
| `x-internal-secret` behavior | ✅ Preserved |
| Prisma schema & migrations | ✅ Unchanged |
| Kong routes | ✅ Unchanged |
| Auth guard (x-user-id / JWT decode) | ✅ Preserved |

## Verification Plan

### Build Verification
```bash
cd services/community-service
npx tsc --noEmit
```

### Manual Verification
- All API paths match old contract
- `ApiResponse<T>` shape and `trace_id` preserved in every response
- AuthGuard behavior identical
- Exception filter handles same error shapes
