# Sync binhdevk4 to deploy and redeploy

## Production đã triển khai ngày 13/12/2026 ICT

Kết quả này thay thế trạng thái dừng bên dưới. PO đã duyệt TLS, CA riêng cho PostgreSQL NexEdu, ACL, ba migration AI và redeploy theo [kế hoạch](2026-12-13-postgresql-tls-research.md).

**Bản đang chạy** `53be5ac02ffaeb2269bb9266dd7de71fdd67d1b7` trên deploy. [Backend architecture](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49004837859) và [Production image release](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49004837748) thành công. Regression ACL tái hiện lỗi trước sửa. Sau sửa, 37/37 test đạt. 52 file artifact khớp Git. SHA-256 manifest `7fc9cd539da98bca0fbeb4bf67fd0dc46a0ae374c3f4041aea130ac771c24124`.

**Backup và restore trước khi ghi Production.** Dump mới, role không chứa mật khẩu, ACL và cấu hình lưu trong thư mục cục bộ giới hạn quyền secrets/release-20261213-tls. SHA-256 AI `3282a9e86e2d06f771871f8e80743fb47bad6f811b39b52b53af46914170af57`, Catalog `24e7eb7b65a0ebd23b417dff7a97768b85b3f6b344aadd3ace473f5234a41e06`. Restore PostgreSQL 16 không mạng trên tmpfs. Số dòng và hash khớp 29 bảng AI và 33 bảng Catalog, 50 FK hợp lệ. ACL thô khác sau restore nhưng owner và quyền runtime từng bảng khớp. Diễn tập migration và ACL với artifact CI, rollback giao dịch thử và dọn container. Cấu hình và danh sách image cũ trên VPS tại /opt/nexedu/backups/pre-53be5ac0.

**TLS và schema.** Bật ssl bằng reload, không restart PostgreSQL. Khóa CA được bảo vệ bằng DPAPI CurrentUser ngoài VPS. Chỉ runner tin cậy CA, client cũ vẫn có thể kết nối không TLS. Gia hạn chứng thư server trước 12/12/2027 17:38 UTC, kiểm tra SAN nếu IP riêng 172.19.0.3 thay đổi. Prisma strict và psql verify-full kết nối thành công và từ chối sai CA hoặc sai IP. Runner migrate-production.mjs chạy qua TLS bằng migrator riêng. Ledger khớp 14/14 trước và 17/17 sau, không còn pending. Chỉ áp dụng 20261211190000_ai_learner_memory, 20261211200000_ai_learner_memory_runtime_grant và 20261211210000_ai_conversation_learner_memory. Tám index và các constraint hợp lệ. Runtime đọc được cả hai bảng, có đúng CRUD trên ai_learner_memories và research_delegations, không có CREATE schema hoặc quyền đọc ledger. Giữ nguyên 9 run và 3 child UNKNOWN.

**Image.** Compose chỉ đổi image của 11 container. Đã xác minh revision và đủ bảy digest GHCR khi chạy.

~~~
AI_IMAGE=ghcr.io/thanhbinh21/nexedu-multi-agents-platform/nexedu-ai-service@sha256:c81175a0794c00427ce7c0d5aa3dc9a4a0e3dfb0643aa000b4b8aecf6b8136e6
AUTH_IMAGE=ghcr.io/thanhbinh21/nexedu-multi-agents-platform/nexedu-auth-service@sha256:ee6bebc360bd85fbadca0aa4e6433e0b75cbfc61539115ee381335340f542dee
CATALOG_IMAGE=ghcr.io/thanhbinh21/nexedu-multi-agents-platform/nexedu-catalog-service@sha256:5a4e20e135ca498bb76e6387c73875e870f1672772c1213f343298b73b75fad9
LEARNING_IMAGE=ghcr.io/thanhbinh21/nexedu-multi-agents-platform/nexedu-learning-service@sha256:d5efbec9d7af5f8727ac52ae164fcbde5d4a0428502b725164713ddbd202f6aa
PAYMENT_IMAGE=ghcr.io/thanhbinh21/nexedu-multi-agents-platform/nexedu-payment-service@sha256:a124d6871f7a5c72cc55676b5b39c60a146d170d4604f2798bfc8da76a96a186
PLATFORM_IMAGE=ghcr.io/thanhbinh21/nexedu-multi-agents-platform/nexedu-platform-service@sha256:95f4bf6fddc438207b753faa36ff97f35b8a87178c611d076b10d02ef87985e0
WEB_IMAGE=ghcr.io/thanhbinh21/nexedu-multi-agents-platform/nexedu-web-client@sha256:0ef8145ffa201732ca8bc901cdadd34ab6ccffd2af73a59cf692e1620ce67613
~~~

**Gián đoạn.** Chuyển từng nhóm khoảng 00:51–01:01 ICT. Từ mẫu HTTPS lỗi đầu tới mẫu 200 tiếp theo, Auth 27,7 giây, Catalog 29,5 giây, Platform 30,8 giây, Learning 32,5 giây, Payment 9,1 giây. Catalog còn một timeout riêng. AI lỗi từ 00:56:09 đến lần 200 xác nhận qua Kong lúc 00:58:38, khoảng 149 giây, có khoảng trống đo khi Compose dừng chờ. AI tự phục hồi trước khi chuyển Web. Web cũ unhealthy 105 giây lúc chuẩn bị và 69 giây lúc AI khởi động, có 404 công khai. Khi thay Web, /login lỗi khoảng 78,6 giây. Các khoảng này có chồng lấn. Không rollback Production. CPU steal có lúc vượt 80%, Web mới còn một healthcheck timeout sau khi healthy, sau đó hai lần liên tiếp đạt. Theo dõi CPU và độ trễ trang chủ.

**Xác minh cuối.** 14 container chạy, 10 healthcheck healthy, 4 worker/dispatcher không có Docker healthcheck. Restart 0 và OOMKilled false. HTTPS 200 cho Web, login, roadmaps, Kong, sáu API, danh mục khóa học và roadmap. Playwright hiển thị Khám phá Roadmap và Lộ trình từ CV / JD. Payout API không đăng nhập trả 401. Không thay cờ tài chính, tất toán vẫn bị khóa. Không thực hiện giao dịch, Owner Apply, replay UNKNOWN hay gọi provider LIVE. Financial E2E chưa nghiệm thu đủ, AI LIVE còn fallback.

## Lịch sử trước khi gỡ blocker

Goal: release the completed Engineering, CV/JD and Payment changes through existing GHCR and VPS Compose deployment.
Architecture: preserve branch history; fast-forward deploy after verifying the complete binhdevk4 tree, including its dirty changes. Reuse immutable image workflow and existing production configuration.
Spec: PO release request in this session.

- [x] Fetch and inventory refs, dirty files, existing deployment and independent review.
- [ ] Fix release manifest omissions proven by schema-release regression; verify package and all builds.
- [ ] Run workspace-aware regression, type checks and independent Payment/AI review; resolve blockers.
- [ ] Commit completed changes on binhdevk4 and fast-forward deploy; push deploy without rewriting history.
- [ ] Wait for image/schema CI, backup current VPS configuration, migrate only compatible approved schema changes, update pinned image digests using existing Compose.
- [ ] Verify service readiness and public read-only smoke, record final SHAs and limits. Roll back images/config if safely required; never restore stale data.

Constraints: no real financial transactions, Owner Apply, UNKNOWN replay, provider/config/security/credential changes, destructive migration, new infrastructure or financial feature unlock. Financial E2E and AI LIVE fallback retain their known limitations.
Review focus: payment idempotency and reconciliation; ownership and bank snapshot validation; AI memory schema/ACL compatibility; shared types and callers; existing Production config and recovery.

Initial evidence: binhdevk4 b72e78d0; deploy 0bfc0c99; deploy is ancestor, 14 commits behind. Dirty tree has completed CV/JD and payout changes. Schema package and existing regression fail because three learner-memory migrations are absent from release allowlist. VPS accessible, 14 existing business/infra containers running.

Verification before sync: pnpm build 14/14 successful; Web selected 78/78; Learning/assessment62/62; AI selected65/65; shared types484/484; schema artifact18/18; architecture/tooling251/251 (rerun after transient Windows process timeout); Payment354 passed/2 skipped with testTimeout30000 after initial lifecycle import timeout; isolated lifecycle passed1/1. Guarded Development DB payout reconciliation1/1 (outbox lease skipped), AI memory3/3. Web/AI/Learning/Payment tsc --noEmit exit0. Package and verify schema manifest2fa37cf596d0f764fe2cbb2bc677b4e3f0b311bf2c81ca4364861633a741162e. No lockfile/Compose/Kong changes relative to deploy.
Independent review completed: no critical/important release blockers in focused Payment, CV/JD, assessment or migrations. Generic rejection recovery added without exposing private adminNote; regression RED to7/7 GREEN, Web rebuild exit0. AI memory guarded DB3/3 PASS. Ready for history-preserving sync and existing pipeline.

Release outcome: source release48cbc0d2e3a84c1bad32df52dd7486c17189630e committed on binhdevk4 and fast-forwarded/pushed deploy (no force/rewrite). Production image workflow49003174050 SUCCESS: schema plus all7 immutable images; Backend architecture49003173928 SUCCESS.

CUTOVER BLOCKED: read-only Production preflight verified database nexedu_ai/runtime nexedu_ai_runtime, PostgreSQL ssl=off and to_regclass('public.ai_learner_memories') IS NULL. New AI image requires pending additive memory migrations. Existing migrate-production.mjs enforces TLS and distinct migrator identity. Production runtime DIRECT_URL_AI aliases runtime identity by design; existing isolated local migrator credentials are present, but TLS remains unavailable. No guard was bypassed, no migration/image/config was applied, and no new infrastructure/credentials were created. PO task excludes infrastructure/config changes outside release; explicit scope-extension question was presented for TLS setup. No reply/approval inferred.

Current-version smoke only: nexedu.click / /login /roadmaps HTTP200; gateway auth/course/learning/payment/media health HTTP200; unauthenticated /ai/health401 (not an AI health PASS). Compose inspection:14 services running; AI/auth/catalog/learning/payment/platform/Web/Kong/Kafka/PostgreSQL healthy;4 workers/dispatcher running without Docker healthcheck. These observations do not validate the new release. No rollback needed because cutover never started. Financial E2E remains incomplete, AI LIVE fallback unchanged; no real-money/Owner Apply/UNKNOWN replay.
