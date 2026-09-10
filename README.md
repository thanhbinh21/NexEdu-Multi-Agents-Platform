# NexEdu LMS Platform

NexEdu là LMS theo kiến trúc microservice. Runtime hiện có một web client và bảy backend service:

| Thành phần | Vai trò | Port local |
|---|---|---:|
| `apps/web-client` | Next.js web/BFF | 3000 |
| `auth-service` | Identity, role, session | 3001 |
| `course-service` | Catalog, course và lesson | 3002 |
| `payment-service` | Order, SePay, earnings, payout | 3003 |
| `media-service` | Upload và protected media delivery | 3004 |
| `notification-service` | Notification | 3005 |
| `learning-service` | Enrollment, progress, assessment, learning foundation and certificates | 3006 |
| `ops-evidence-service` | Evidence, projection và anomaly queue Phase 4 (safe-off workers) | 3008 |

Client chỉ gọi backend qua Kong Gateway. Các service không truy cập database của nhau; internal HTTP cần `x-internal-secret`. Public và protected response dùng `ApiResponse<T>` với đủ `success`, `code`, `message`, `data`, `trace_id`.

## Product truth hiện tại

- Product direction hiện hành là goal-oriented learning: `Goal → Knowledge Gap → Key Knowledge → Minimal Learning → Practice/Verification → Mastery → Next Action`.
- Course vẫn là content/commercial container; course version và entitlement tiếp tục là access authority.
- Phase 19 engineering evaluation vẫn `HOLD`; Phase 20 đang sửa learning correctness, evidence lineage, pinned content lifecycle và exact action context trước khi mở rộng UX/content/AI. Xem [capability register](docs/status/CAPABILITIES.md) và [roadmap](docs/roadmap/ROADMAP.md).
- Certificate/completion, payment, media và support vẫn thuộc các owner contracts hiện có; payout creation mặc định safe-off (`PAYOUT_CREATION_ENABLED=false`).
- AI/Agent là hướng dài hạn sau foundation, không phải runtime capability mặc định. Xem [product strategy](docs/product/STRATEGY.md).

## Local development

1. Dùng `.env.example` và từng `services/*/.env.example` để tạo file local; không commit secret thật.
2. Build shared packages:

   ```bash
   pnpm build:shared
   ```

3. Render Kong local với một secret development tối thiểu 32 ký tự:

   ```bash
   KONG_JWT_SECRET=replace-with-local-development-secret-32-chars node scripts/render-kong-config.mjs local
   ```

4. Start supporting infrastructure tối thiểu (Kafka KRaft + Kong), rồi kiểm tra health:

   ```bash
   pnpm docker:up
   pnpm docker:health
   ```

   Kafka UI và ZooKeeper không thuộc default runtime.

5. Chạy service/web theo nhu cầu, tuần tự và chỉ giữ process cần thiết:

   ```bash
   pnpm --filter @lms/course-service dev
   ```

   Chỉ khi cần full integration mới chạy `pnpm dev:services` và web ở terminal riêng.

`pnpm dev:services` là workflow integration tùy chọn; với task hẹp, ưu tiên `pnpm --filter <service> dev`. `pnpm dev:web` chỉ start web. Không chạy đồng thời build/test/lint/smoke nặng; cleanup bằng `pnpm docker:down` và `pnpm dev:kill-ports` khi xong.

6. Sau khi tạo `services/ops-evidence-service/.env` từ `.env.example` riêng, có thể chạy evidence service ở chế độ safe-off:

   ```bash
   pnpm --filter @lms/ops-evidence-service dev
   ```

## Baseline runtime verification commands

```bash
pnpm test:architecture
pnpm --filter @lms/auth-service test
pnpm --filter @lms/media-service test
pnpm --filter @lms/payment-service test
pnpm --filter @lms/learning-service test
pnpm --filter web-client build
```

Prisma generation có thể chạy với URL placeholder hợp lệ cho mục đích generate. Không chạy migration trên database nào nếu chưa có target, backup/rollback plan và approval riêng.

## Documentation

- [Current documentation index](docs/README.md)
- [Product strategy](docs/product/STRATEGY.md)
- [Canonical roadmap](docs/roadmap/ROADMAP.md)
- [Capability status](docs/status/CAPABILITIES.md)
- [Historical discovery baseline](docs/discovery/README.md)

Tài liệu discovery là baseline lịch sử/khảo sát. Source, active config và fresh runtime evidence là nguồn sự thật cho runtime hiện tại; các phase documents chỉ là historical evidence khi được gắn nhãn trong canonical index. Mô tả Community/AI trong lịch sử git không biểu thị capability đang bật.
