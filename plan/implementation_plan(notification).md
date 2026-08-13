# Chuyển đổi notification-service sang NestJS thuần túy

Hiện tại `notification-service` đang ở trạng thái **hybrid**: đã dùng `NestFactory.create()`, NestJS decorators, và NestJS guards nhưng vẫn giữ Prisma singleton (`import prisma from '../lib/prisma.js'`), dùng `res.locals` để truyền user context, build bằng `tsc` thuần, và dev bằng `tsx watch`. Plan này chuyển sang NestJS thuần túy theo mẫu `learning-service`.

## Hiện trạng (Before)

| Thành phần | Trạng thái hiện tại | Đã NestJS? |
|---|---|---|
| Bootstrap ([index.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/index.ts)) | `NestFactory.create()` nhưng shutdown gọi `prisma.$disconnect()` trực tiếp | ⚠️ Hybrid |
| Prisma | [Singleton global](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/lib/prisma.ts) — `import prisma` | ❌ |
| [NotificationController](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/controllers/notification.controller.ts) | NestJS decorators nhưng import Prisma singleton trực tiếp | ⚠️ Hybrid |
| [NotificationEventsService](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/notification-events.service.ts) | `@Injectable()` + `OnModuleInit` nhưng import Prisma singleton | ⚠️ Hybrid |
| [Guards](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/common/guards/request.guards.ts) | `@Injectable()`, `CanActivate` | ✅ |
| Exception Filter | **Không có** — lỗi 404/500 không có format thống nhất | ❌ |
| Dev command | `tsx watch src/index.ts` | ❌ |
| Build command | `tsc` thuần | ❌ |

---

## Proposed Changes

### 1. PrismaModule & PrismaService

> Thay thế Prisma singleton bằng injectable NestJS service, theo cùng pattern đã áp dụng cho `learning-service`.

#### [NEW] [prisma.service.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/prisma/prisma.service.ts)

```typescript
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma/index.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
```

#### [NEW] [prisma.module.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/prisma/prisma.module.ts)

```typescript
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
```

#### [DELETE] [prisma.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/lib/prisma.ts)

Xoá file singleton Prisma cũ. Tất cả import `prisma` sẽ chuyển sang inject `PrismaService`.

---

### 2. Exception Filter

> Thêm exception filter thống nhất để tất cả lỗi đều trả về format `ApiResponse` chuẩn, bao gồm cả 404 route not found.

#### [NEW] [notification-exception.filter.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/common/filters/notification-exception.filter.ts)

```typescript
@Catch()
export class NotificationExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    // Xử lý HttpException (bao gồm ApiResponse từ guards)
    // Xử lý 404 Not Found cho route không tồn tại
    // Fallback 500 Internal Server Error
    // (Theo mẫu media-service MediaExceptionFilter)
  }
}
```

---

### 3. Refactor NotificationController — Inject PrismaService

#### [MODIFY] [notification.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/controllers/notification.controller.ts)

Thay đổi chính:
- Thêm `constructor(private readonly prisma: PrismaService)`
- Thay tất cả `prisma.notification.xxx()` → `this.prisma.notification.xxx()` (6 vị trí)
- Xoá `import prisma from '../lib/prisma.js'`
- Thêm `import { PrismaService } from '../prisma/prisma.service.js'`

Các endpoint không thay đổi logic:

| Method | Route | Mô tả |
|---|---|---|
| `GET` | `health`, `livez`, `readyz` | Health check |
| `GET` | `api/my` | Danh sách thông báo của user (cursor pagination) |
| `POST` | `api/:id/read` | Đánh dấu đã đọc 1 thông báo |
| `POST` | `api/read-all` | Đánh dấu đọc tất cả |
| `GET` | `api/admin/history` | Admin xem lịch sử thông báo toàn hệ thống |
| `POST` | `internal/notifications` | Internal API tạo thông báo từ service khác |

---

### 4. Refactor NotificationEventsService — Inject PrismaService

#### [MODIFY] [notification-events.service.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/notification-events.service.ts)

Thay đổi chính:
- Thêm `constructor(private readonly prisma: PrismaService)` (thay thế constructor mặc định)
- Thay tất cả `prisma.notification.xxx()` → `this.prisma.notification.xxx()` (5 vị trí: 2 trong `deliverEmail`, 2 trong `paymentHandler`/`enrollmentHandler`)
- Xoá `import prisma from './lib/prisma.js'`

> [!NOTE]
> Service này đã có `OnModuleInit` + `OnApplicationShutdown` lifecycle hooks NestJS chuẩn ✅. Kafka consumer/producer khởi tạo và shutdown đã được quản lý đúng. Chỉ cần thay thế Prisma singleton bằng DI.

---

### 5. Cập nhật AppModule

#### [MODIFY] [app.module.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/app.module.ts)

```typescript
import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { NotificationController } from './controllers/notification.controller.js';
import { NotificationEventsService } from './notification-events.service.js';
import { AdminGuard, AuthGuard, InternalGuard } from './common/guards/request.guards.js';

@Module({
  imports: [PrismaModule],
  controllers: [NotificationController],
  providers: [NotificationEventsService, AuthGuard, AdminGuard, InternalGuard],
})
export class AppModule {}
```

---

### 6. Cập nhật Bootstrap (index.ts)

#### [MODIFY] [index.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/src/index.ts)

- Xoá `import prisma from './lib/prisma.js'` — lifecycle do `PrismaService.onModuleInit/onModuleDestroy` quản lý
- Xoá `await prisma.$disconnect()` trong shutdown handler — `app.close()` sẽ trigger `onModuleDestroy` tự động
- Thêm `app.useGlobalFilters(new NotificationExceptionFilter())` — format lỗi thống nhất
- Giản lược shutdown: chỉ cần `await app.close()` + `process.exit(0)`

---

### 7. Cập nhật package.json & Tạo nest-cli.json

#### [MODIFY] [package.json](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/package.json)

```diff
 "scripts": {
-  "dev": "tsx watch src/index.ts",
-  "build": "tsc && node ../../scripts/prisma-postinstall.cjs --copy-to-dist",
+  "dev": "nest start --watch",
+  "build": "nest build && node ../../scripts/prisma-postinstall.cjs --copy-to-dist",
 },
 "devDependencies": {
+  "@nestjs/cli": "^11.0.0",
+  "@nestjs/schematics": "^11.0.0",
+  "ts-loader": "^9.5.1",
 }
```

> [!IMPORTANT]
> Dependency `express` và `@types/express` vẫn **giữ lại** vì `@nestjs/platform-express` phụ thuộc vào chúng. Controller vẫn sử dụng Express types (`Request`, `Response`) cho platform compatibility.

#### [NEW] [nest-cli.json](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/notification-service/nest-cli.json)

```json
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "entryFile": "index",
  "compilerOptions": {
    "deleteOutDir": true,
    "assets": ["generated/**/*"],
    "watchAssets": true
  }
}
```

---

## Tóm tắt danh sách file thay đổi

| Hành động | File |
|---|---|
| **NEW** | `src/prisma/prisma.service.ts` |
| **NEW** | `src/prisma/prisma.module.ts` |
| **NEW** | `src/common/filters/notification-exception.filter.ts` |
| **NEW** | `nest-cli.json` |
| **MODIFY** | `src/app.module.ts` |
| **MODIFY** | `src/index.ts` |
| **MODIFY** | `src/controllers/notification.controller.ts` |
| **MODIFY** | `src/notification-events.service.ts` |
| **MODIFY** | `package.json` |
| **DELETE** | `src/lib/prisma.ts` |

---

## So sánh với media-service migration

| Yếu tố | notification-service | media-service |
|---|---|---|
| Độ phức tạp | **Đơn giản hơn** — không có storage layer | Phức tạp hơn — cần StorageModule |
| Số file thay đổi | 10 | 12 |
| Kafka consumers | Đã NestJS lifecycle ✅ | Không có |
| Rủi ro | Thấp — chủ yếu thay singleton bằng DI | Trung bình — cần test upload flow |

---

## Verification Plan

### Automated Tests
```bash
# 1. Cài dependencies mới
pnpm install

# 2. Build kiểm tra compilation
pnpm --filter @lms/notification-service build

# 3. Chạy dev mode bằng nest start --watch
pnpm --filter @lms/notification-service dev
```

### Manual Verification
- Health check: `GET http://127.0.0.1:8000/notification/health` → `200 OK`
- Danh sách thông báo: `GET /notification/api/my` (cần token) → `200 OK` với cursor pagination
- Đánh dấu đã đọc: `POST /notification/api/:id/read` → `200 OK`
- Đánh dấu đọc tất cả: `POST /notification/api/read-all` → `200 OK`
- Admin history: `GET /notification/api/admin/history` (cần admin token) → `200 OK`
- Internal create: `POST /notification/internal/notifications` (cần `x-internal-secret`) → `201 Created`
- Route 404: `GET /notification/api/nonexistent` → `404 Not Found` với format `ApiResponse` chuẩn
