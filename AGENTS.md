# Quy tắc Agent NexEdu

## Dự án

NexEdu là nền tảng LMS microservices. Trước khi sửa, đọc source liên quan; source code là nguồn chuẩn. Giữ thay đổi đúng phạm vi và bảo toàn API contract trừ khi task yêu cầu đổi.

## Quy trình

Luồng mặc định: Audit -> Plan -> Sprint/Implement -> Test -> Review. Bỏ qua bước không tạo giá trị cho task. Plan ngắn, giữ trong phiên; chỉ viết spec chi tiết khi work item cần contract rõ. Không mặc định tạo recap, evidence, architecture hoặc disposable-environment document. Chỉ dùng skill/tool phù hợp; không bắt buộc chuỗi skill.

## Authority theo task

Đọc tài liệu theo phạm vi, không nạp toàn bộ ADR vào default context. `docs/roadmap/MASTER-PRODUCT-ROADMAP.md` là product direction/status duy nhất; dùng authority map và M-register được link tại đó. Baseline lịch sử không thay closure/register mới hơn; roadmap không tự authorize stage mới. Source/config và runtime mới quyết định behavior hiện tại; nếu lệch ADR, nêu conflict trước khi đổi contract.

- Idea/problem, scope hoặc dependency: `nexedu-baseline-audit`; roadmap và `tasks/audits/next-stage/M1-product-commitment-and-platform-responsibility.md`, `M2-knowledge-foundation.md`, `M3-continuous-learning-journey-and-grounded-personalization.md` khi liên quan.
- UI: `nexedu-ui-system`, `apps/web-client/components.json`, `apps/web-client/src/app/globals.css`, component và route/layout liên quan. Dùng global Impeccable/design/accessibility skills theo nhu cầu; dùng `shadcn` từ thư mục `apps/web-client` và `vercel-react-best-practices` cho React/Next.js. Ưu tiên component NexEdu hiện hữu rồi shadcn, compose/customize, cuối cùng mới custom mới. Source API/token NexEdu ưu tiên hơn ví dụ upstream; shadcn không thay visual identity.
- Publish/version, enrollment/evidence, assessment: ADR-006, ADR-007, ADR-008 trong `docs/decisions/` và source Course/Learning owner tương ứng.
- Completion/certificate, media/transcript/caption: ADR-009, ADR-010 và source Learning/Course/Media tương ứng.
- Payment/entitlement/OAuth, Kafka/outbox/DLQ/service ownership: ADR-004, ADR-011, ADR-003, ADR-001/002; `kong.yml`, owner-service schema/source và `packages/types`.
- Retrieval, knowledge/mastery, AI draft: ADR-014, ADR-015, ADR-018; `packages/types/src/knowledge-state.ts`, Learning foundation và Course draft-assistance source. AI/Agent không sở hữu grading, mastery, payment, entitlement, certificate hoặc publish decision.
- Review/acceptance: `nexedu-review-baseline`; baseline đã thống nhất, source, test và runtime mới. Claim evaluation/thesis cần ADR-016 và `docs/research/{CHARTER,PROTOCOL,MEASUREMENT}.md`; technical PASS không chứng minh human learning effectiveness hoặc real provider settlement.

Repo-local skills nằm tại `.agents/skills`; global skills/MCP không duplicate ở repo. Skill upstream `react-best-practices` có tên discovery `vercel-react-best-practices`. Không sửa Claude/Claude Code trong task Codex.

## Development Runtime

Ưu tiên normal development path: service hiện có, Docker/Compose, Kong và Neon serverless development database. Agent được phép start/stop/restart service; seed, sửa, reset hoặc xóa development data; apply, sửa, squash, xóa hoặc tạo lại migration khi task cần.

Không tạo database, service, stack hoặc test harness riêng nếu development environment hiện tại đủ kiểm chứng. Hỏi trước khi tác động production/shared data, đổi machine-wide setting hoặc phá hủy dữ liệu ngoài development scope hiện tại.

ENV / Credential rule: Khi integration bị chặn bởi ENV, API key, OAuth credential, webhook secret hoặc provider config, Agent phải tự kiểm tra config hiện có trước. Nếu vẫn cần giá trị bên ngoài thì hỏi người dùng trực tiếp; không tự bỏ qua integration chỉ vì lý do bảo mật. Development/test credential được phép cập nhật và sử dụng để test. Không commit, log hoặc ghi secret vào tài liệu. Chỉ đánh dấu BLOCKED sau khi đã hỏi mà chưa có credential/config phù hợp.

Reusable development test identities: Maintain stable Student/Instructor/Admin development accounts for common verification flows. The Agent may create or update local development/test ENV values, generate or reset development-only passwords, and seed/upsert these accounts idempotently without asking for approval. Reuse these identities across Playwright/manual regression runs; create scenario-specific users separately and clean them up afterward. Never modify production/shared credentials without approval, and never hard-code, commit, log or document secrets. Root local `.env` uses existing `E2E_STUDENT_FREE_EMAIL`, `E2E_INSTRUCTOR_EMAIL`, `E2E_ADMIN_EMAIL`, `E2E_PASSWORD`; synchronize with `pnpm dev:seed:accounts`.
## Test và Browser

Giữ ít test nhưng bảo vệ behavior, invariant và API contract quan trọng. Bỏ test obsolete, duplicate, trivial hoặc không thuộc normal test path. Ưu tiên chạy qua service, database, API và UI thật khi development runtime hỗ trợ.

Dùng Playwright MCP có sẵn trong phiên để kiểm tra UI/runtime trực tiếp. Giữ @playwright/test cho regression journey lâu dài. Không tạo ad-hoc browser runner hoặc temporary infrastructure khi MCP và development runtime đã đủ. Dọn test data và artifact do task tạo.

Chạy check liên quan hẹp nhất trước; chỉ mở rộng khi risk hoặc lỗi cần thêm bằng chứng. Thiếu human participant không chặn technical development; ghi HUMAN VALIDATION PENDING chỉ khi tiêu chí thật sự cần con người.

## Kiến trúc

- Client gọi backend qua Kong. Kong xác minh JWT và inject x-user-id, x-user-role.
- Protected route tin identity header do Gateway inject. Route dưới /internal/* yêu cầu x-internal-secret.
- Validate input không tin cậy; kiểm tra actor/resource ownership ở service và signature/idempotency cho payment webhook.
- Service không đọc database của service khác. Mỗi service sở hữu Prisma schema và migration.
- Kafka consumer phải idempotent. Payment-critical event dùng transactional outbox, retry và DLQ khi phù hợp.
- API response giữ ApiResponse<T>: success, code, message, data và trace_id.

## Secrets và Git

Không in, tự tạo hoặc thay thế real secret. Không commit tự động. Tạo branch/worktree khi cần isolation hoặc khi người dùng yêu cầu.
