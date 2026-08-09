# Chuyển đổi media-service sang NestJS thuần túy

Hiện tại `media-service` đang chạy ở trạng thái **hybrid**: sử dụng `NestFactory.create()` nhưng bên trong vẫn giữ nhiều pattern Express truyền thống (Prisma singleton, import trực tiếp `express` types, dùng `res.locals` thay vì NestJS DI, storage factory dùng module-level singleton). Plan này chuyển đổi sang kiến trúc NestJS thuần túy theo mẫu đã thực hiện thành công với `learning-service`.

## Hiện trạng (Before)

| Thành phần | Trạng thái hiện tại |
|---|---|
| Bootstrap ([index.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/index.ts)) | `NestFactory.create()` nhưng dùng `express.json()` middleware trực tiếp |
| Prisma | [Singleton global](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/lib/prisma.ts) — `import prisma from '../lib/prisma.js'` |
| Storage | [Module-level singleton factory](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/storage/index.ts) — `getStorageProvider()` |
| Controllers | Dùng NestJS decorators nhưng import Prisma singleton trực tiếp, dùng `res.locals` |
| Guards | Đã NestJS (`@Injectable()`, `CanActivate`) ✅ |
| Middleware | Đã NestJS (`NestMiddleware`) ✅ |
| Exception Filter | Đã NestJS (`ExceptionFilter`) ✅ |
| Dev command | `tsx watch src/index.ts` (không dùng `nest start --watch`) |
| Build | `tsc` thuần (không dùng `nest build`) |

---

## Proposed Changes

### 1. PrismaModule & PrismaService

> Thay thế Prisma singleton bằng injectable NestJS service, theo pattern của `learning-service`.

#### [NEW] [prisma.service.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/prisma/prisma.service.ts)

```typescript
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({ log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'] });
  }
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
```

#### [NEW] [prisma.module.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/prisma/prisma.module.ts)

```typescript
@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
```

#### [DELETE] [prisma.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/lib/prisma.ts)

Xoá file singleton Prisma. Tất cả import `prisma` sẽ chuyển sang inject `PrismaService`.

---

### 2. StorageModule (Dependency Injection cho Storage)

> Chuyển storage factory từ module-level singleton sang NestJS `@Injectable()` service, cho phép inject vào controller thay vì gọi `getStorageProvider()` trực tiếp.

#### [NEW] [storage.service.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/storage/storage.service.ts)

```typescript
@Injectable()
export class StorageService {
  private provider: StorageProvider;
  private activeStorage: ActiveStorage;

  constructor() {
    // Giữ nguyên logic resolveStorageProvider() hiện tại
    const { provider, activeStorage } = resolveStorageProvider();
    this.provider = provider;
    this.activeStorage = activeStorage;
  }

  getProvider(): StorageProvider { return this.provider; }
  getActiveProvider(): ActiveStorage { return this.activeStorage; }
  shouldEnableLocalRoutes(): boolean { ... }
  forceLocalFallback(err: unknown): StorageProvider { ... }
}
```

#### [NEW] [storage.module.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/storage/storage.module.ts)

```typescript
@Global()
@Module({ providers: [StorageService], exports: [StorageService] })
export class StorageModule {}
```

#### [MODIFY] [index.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/storage/index.ts)

- Trích xuất hàm `resolveStorageProvider()` thành helper thuần (non-NestJS) để `StorageService` gọi.
- Giữ export cũ tạm thời hoặc xoá nếu không còn consumer nào sử dụng trực tiếp.

---

### 3. Refactor Controllers để inject PrismaService & StorageService

#### [MODIFY] [upload.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/controllers/upload.controller.ts)

Thay đổi chính:
- Thêm `constructor(private readonly prisma: PrismaService, private readonly storage: StorageService)`
- Thay `import prisma from '../lib/prisma.js'` → dùng `this.prisma`
- Thay `getStorageProvider()` → `this.storage.getProvider()`
- Thay `getActiveStorageProvider()` → `this.storage.getActiveProvider()`
- Thay `forceLocalStorageFallback(err)` → `this.storage.forceLocalFallback(err)`
- Import type từ Express (`Request`, `Response`) giữ nguyên vì NestJS platform-express cần chúng

#### [MODIFY] [media.controller.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/controllers/media.controller.ts)

Thay đổi chính:
- Thêm `constructor(private readonly prisma: PrismaService, private readonly storage: StorageService)`
- Thay `import prisma from '../lib/prisma.js'` → dùng `this.prisma`
- Thay `getStorageProvider()` → `this.storage.getProvider()`

---

### 4. Cập nhật AppModule

#### [MODIFY] [app.module.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/app.module.ts)

```typescript
@Module({
  imports: [PrismaModule, StorageModule],
  controllers: [UploadController, MediaController],
  providers: [AuthGuard, RolesGuard, LocalUploadRoutesGuard],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
```

---

### 5. Cập nhật Bootstrap (index.ts)

#### [MODIFY] [index.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/index.ts)

- Xoá `import express from 'express'` và `app.use(express.json({ limit: '1mb' }))` — NestJS platform-express đã tích hợp body parser sẵn.
- Xoá `import prisma from './lib/prisma.js'` — `PrismaService` quản lý lifecycle qua `OnModuleInit`/`OnModuleDestroy`.
- Giản lược shutdown handler: chỉ cần `await app.close()` (NestJS sẽ gọi `onModuleDestroy` tự động).
- Xoá `await closeCache()` từ body chính (chuyển vào module lifecycle nếu cần).

---

### 6. Cập nhật package.json & nest-cli.json

#### [MODIFY] [package.json](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/package.json)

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
> Dependency `express` sẽ **được giữ lại** vì `@nestjs/platform-express` phụ thuộc vào nó. Tương tự `@types/express` vẫn cần cho Express types (`Request`, `Response`) trong controllers.

#### [NEW] [nest-cli.json](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/nest-cli.json)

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

### 7. Cập nhật prisma-errors.ts

#### [MODIFY] [prisma-errors.ts](file:///d:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform/services/media-service/src/lib/prisma-errors.ts)

Giữ nguyên logic, không cần thay đổi vì hàm này nhận `res: Response` từ Express (platform-express types). Không phụ thuộc Prisma singleton.

---

## Tóm tắt danh sách file thay đổi

| Hành động | File |
|---|---|
| **NEW** | `src/prisma/prisma.service.ts` |
| **NEW** | `src/prisma/prisma.module.ts` |
| **NEW** | `src/storage/storage.service.ts` |
| **NEW** | `src/storage/storage.module.ts` |
| **NEW** | `nest-cli.json` |
| **MODIFY** | `src/app.module.ts` |
| **MODIFY** | `src/index.ts` |
| **MODIFY** | `src/controllers/upload.controller.ts` |
| **MODIFY** | `src/controllers/media.controller.ts` |
| **MODIFY** | `src/storage/index.ts` |
| **MODIFY** | `package.json` |
| **DELETE** | `src/lib/prisma.ts` |

---

## Open Questions

> [!IMPORTANT]
> **Cache layer**: Hiện tại `index.ts` gọi `initCache()` / `closeCache()` từ `@lms/cache`. Bạn muốn tôi chuyển cache thành một `CacheModule` NestJS riêng (với `OnModuleInit`/`OnModuleDestroy` lifecycle) hay giữ nguyên cách gọi hiện tại trong `bootstrap()`?

---

## Verification Plan

### Automated Tests
```bash
# 1. Cài dependencies mới (nest CLI, ts-loader, schematics)
pnpm install

# 2. Build kiểm tra TypeScript compilation
pnpm --filter @lms/media-service build

# 3. Chạy dev mode bằng nest start --watch
pnpm --filter @lms/media-service dev

# 4. Chạy test script kiểm thử upload flow E2E
npx tsx scripts/test-course-publish-flow.ts
```

### Manual Verification
- Health check: `GET http://127.0.0.1:8000/media/health` → `200 OK`
- Presigned upload: `POST /media/api/upload/presigned` → trả về `presignedUrl`
- Local upload: `PUT /media/api/upload/local/:key` → file được ghi vào `./uploads`
- File serve: `GET /media/api/media/file/:key` → trả về file binary
- Upload confirm: `POST /media/api/upload/complete` → cập nhật status thành `UPLOADED`
- Delete: `DELETE /media/api/media/:id` → xoá record và file
