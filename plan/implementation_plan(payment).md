# Implementation Plan - Migrate Payment Service to NestJS Controllers

This plan details the migration of `payment-service` controllers from Express-handler dispatch bridging to native NestJS controllers.

## Proposed Changes

### [payment-service]

#### [NEW] [prisma.service.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/src/prisma/prisma.service.ts)
- Create `PrismaService` extending `PrismaClient` with connection lifecycle hooks (`onModuleInit`, `onModuleDestroy`).

#### [NEW] [prisma.module.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/src/prisma/prisma.module.ts)
- Create a global `PrismaModule` to export `PrismaService` so that all controllers can inject it.

#### [NEW] [health.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/src/controllers/health.controller.ts)
- Create `HealthController` to handle public routing for `/health`, `/livez`, and `/readyz` endpoints.

#### [NEW] [nest-cli.json](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/nest-cli.json)
- Create Nest CLI config file pointing to `index` as the entry file.

#### [MODIFY] [package.json](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/package.json)
- Add `@nestjs/cli`, `@nestjs/schematics`, and `ts-loader` to devDependencies.
- Update `dev` script to `nest start --watch`.
- Update `build` script to `nest build && node ../../scripts/prisma-postinstall.cjs --copy-to-dist`.

#### [MODIFY] [earnings.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/src/controllers/earnings.controller.ts)
- Refactor Express earnings handlers into a NestJS `@Controller()` class (`EarningsController`).
- Inject `PrismaService` instead of using the global `prisma` import.
- Apply `@UseGuards(AuthGuard, InstructorGuard)` to instructor earnings routes.
- Retain all logic, return payload structures, and trace ID mappings.

#### [MODIFY] [event-history.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/src/controllers/event-history.controller.ts)
- Refactor Express event history handler into a NestJS `@Controller()` class (`EventHistoryController`).
- Inject `PrismaService` instead of using the global `prisma` import.
- Apply `@UseGuards(AdminGuard)` to the admin order event history route.

#### [MODIFY] [order.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/src/controllers/order.controller.ts)
- Refactor Express order handlers into a NestJS `@Controller()` class (`OrderController`).
- Inject `PrismaService` instead of using the global `prisma` import.
- Apply `@UseGuards(AuthGuard)` to order creation and retrieval endpoints.
- Apply `@UseGuards(AdminGuard)` to admin order management endpoints.

#### [MODIFY] [payout.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/src/controllers/payout.controller.ts)
- Refactor Express payout handlers into a NestJS `@Controller()` class (`PayoutController`).
- Inject `PrismaService` instead of using the global `prisma` import.
- Apply `@UseGuards(AuthGuard, InstructorGuard)` to instructor payout endpoints.
- Apply `@UseGuards(AdminGuard)` to admin payout management endpoints.

#### [MODIFY] [vnpay.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/src/controllers/vnpay.controller.ts)
- Refactor Express VNPay callbacks into a NestJS `@Controller()` class (`VNPayController`).
- Inject `PrismaService` instead of using the global `prisma` import.
- Leave endpoints as public routes (no Auth/Admin guards).

#### [MODIFY] [payout.controller.test.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/src/controllers/payout.controller.test.ts)
- Update unit tests to invoke class method handlers of the newly created `PayoutController` class.

#### [MODIFY] [app.module.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/src/app.module.ts)
- Register `PrismaModule`.
- Register NestJS controllers: `HealthController`, `EarningsController`, `EventHistoryController`, `OrderController`, `PayoutController`, and `VNPayController`.
- Remove registration of the old `PaymentController`.

#### [DELETE] [payment.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/payment-service/src/payment.controller.ts)
- Delete the old Express route-dispatching class once replacement validation is verified.

---

## Verification Plan

### Parity Checks
- Verify health check: `curl -s http://localhost:3003/health`
- Verify admin order retrieval: `curl -s http://localhost:3003/api/admin/orders` (expect 401/403 block if no headers)

### Build & Compiles
- Run `pnpm install` in workspace to resolve the new devDependencies.
- Run `pnpm --filter @lms/payment-service build` to check compilation.
- Run `pnpm --filter @lms/payment-service test` to execute vitest tests.
