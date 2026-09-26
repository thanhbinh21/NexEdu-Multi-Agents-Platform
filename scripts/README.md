# Developer scripts

Daily development chỉ cần nhớ các command ở root:

```bash
pnpm dev:services           # daily start: infrastructure + backend services
pnpm dev:services:bootstrap # first setup or after schema/dependency changes
pnpm dev:services:daily     # daily start; keeps all long-running services active
pnpm dev:web        # Next.js web client
pnpm dev:seed       # canonical content + development/demo data (idempotent)
pnpm dev:reset      # clear development owner-service databases, then reseed
pnpm test           # unit, architecture, smoke and browser acceptance
```

`dev:services` chạy daily mode: dùng Docker Compose hiện có cho Kafka/Kong, kiểm tra `NODE_ENV=development`, rồi khởi động backend mà không lặp lại warmup database, migration, Prisma generate hoặc build shared. Dùng `pnpm dev:services:bootstrap` sau khi pull migration/dependency mới. Daily mode không giới hạn concurrency; cả sáu backend là process chạy lâu dài.

`dev:reset` là thao tác xoá dữ liệu có chủ đích. Nó chỉ chạy khi tất cả target `.env` khai báo `NODE_ENV=development`, giữ lại migration history, rồi gọi `pnpm dev:seed -- --reset-runtime`. Không dùng command này với shared hoặc production database.

## Seed ownership

| Path | Mục đích | Quy tắc |
|---|---|---|
| `scripts/seed/development.ts` | Tài khoản Admin/Creator/Learner, course, version, enrollment, order, assessment, completion, certificate, support và moderation state để mở Web lên test ngay | Upsert theo domain key `nexedu-demo-*`; chạy lại không tạo duplicate; mặc định giữ runtime state của developer |
| `scripts/seed/canonical-content.ts` | Bộ goal pack, source reference và learning unit chuẩn | Không chứa phase number hoặc fixture terminology |
| `scripts/seed/canonical.ts` | Provision canonical goal-pack, assessment, practical và retrieval definitions vào owner services | Chạy sau development seed để có course access owner |
| `tests/**` và service `test/**` | Test fixtures | Test tự tạo/reset state cần thiết; không phụ thuộc development seed |
| `tests/e2e/global-setup.ts` | Browser baseline | Tự gọi `dev:seed -- --reset-runtime` trên development target trước browser suite; developer không phải seed theo phase |

Các script `seed-phase*.ts`, `verify-phase*.ts`, benchmark và migration cũ vẫn được giữ trong repository để bảo toàn lịch sử. Chúng không còn là package script hoặc dependency của daily workflow. `seed-all.ts` cũng chỉ là historical/manual tool; dùng root `dev:reset` + `dev:seed` cho development hiện tại.

## Hỗ trợ khác

- `prepare-dev.mjs` dọn process/Next lock cho scope được chọn.
- `render-kong-config.mjs` render ignored Kong config từ local environment.
- `warmup-neon-db.js`, `prisma:migrate:deploy:core` và `prisma:generate:core` chỉ chạy trong `dev:services:bootstrap`; các lệnh `:all` dành cho explicit workspace maintenance.
- `docker:health`, `docker:logs`, `docker:down` dùng để kiểm tra và dọn infrastructure local.
- Các script deploy, backfill, benchmark, metrics và evidence chỉ chạy khi người phát triển chủ động chọn đúng domain; chúng không nằm trong happy path hằng ngày.
