# Implementation Plan - Migrate Learning Service to NestJS Controllers

This plan details the migration of `learning-service` controllers from Express-handler dispatch bridging to native NestJS controllers.

## Proposed Changes

### [learning-service]

#### [NEW] [prisma.service.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/learning-service/src/prisma/prisma.service.ts)
- Create `PrismaService` extending `PrismaClient` with connection lifecycle hooks.

#### [NEW] [prisma.module.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/learning-service/src/prisma/prisma.module.ts)
- Create a global `PrismaModule` to export `PrismaService` so that all controllers can inject it.

#### [NEW] [health.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/learning-service/src/controllers/health.controller.ts)
- Create `HealthController` to handle public routing for `/health`, `/livez`, and `/readyz` endpoints.

#### [NEW] [nest-cli.json](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/learning-service/nest-cli.json)
- Create Nest CLI config file pointing to `index` as the entry file.

#### [MODIFY] [package.json](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/learning-service/package.json)
- Add `@nestjs/cli`, `@nestjs/schematics`, and `ts-loader` to devDependencies.
- Update `dev` script to `nest start --watch`.
- Update `build` script to `nest build && node ../../scripts/prisma-postinstall.cjs --copy-to-dist`.

#### [MODIFY] [dlq.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/learning-service/src/controllers/dlq.controller.ts)
- Refactor Express DLQ handlers into a NestJS `@Controller('api/admin/dlq')` class.
- Inject `PrismaService`.
- Apply `@Roles('admin')` and `@UseGuards(AuthGuard, RoleGuard)` at class level.

#### [MODIFY] [enrollment.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/learning-service/src/controllers/enrollment.controller.ts)
- Refactor enrollment handlers into a `@Controller()` class.
- Inject `PrismaService`.
- Apply route decorators `@Post('api/courses/:courseId/enroll')`, `@Get('api/my-enrollments')`, and `@Get('api/courses/:courseId/enrollment-status')` with `@UseGuards(AuthGuard)`.

#### [MODIFY] [learning.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/learning-service/src/controllers/learning.controller.ts)
- Refactor learning, certificate, and internal completion handlers into a `@Controller()` class.
- Inject `PrismaService`.
- Map public progress/certificate routes using `@UseGuards(AuthGuard)`.
- Map internal completion routes (`internal/enrollment/check`, `internal/courses/:courseId/completion`, `internal/lessons/:lessonId/completion`) using `@UseGuards(InternalGuard)`.

#### [MODIFY] [app.module.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/learning-service/src/app.module.ts)
- Register `PrismaModule`.
- Register the 4 controllers: `DlqController`, `EnrollmentController`, `LearningController`, and `HealthController`.
- Remove `LearningController` import from `./learning.routes.controller.js`.

#### [DELETE] [learning.routes.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/learning-service/src/learning.routes.controller.ts)
- Delete the old Express dispatch bridge controller once all route handlers are migrated and validated.

---

## Verification Plan

### Parity Checks
- Verify health check: `curl -s http://localhost:3006/health`
- Verify my-enrollments fetch: `curl -s http://localhost:3006/api/my-enrollments` (with auth token header)

### Build & Compiles
- Run `pnpm install --filter @lms/learning-service` to install Nest CLI.
- Run `pnpm --filter @lms/learning-service build` to ensure type checking and compilation pass.
