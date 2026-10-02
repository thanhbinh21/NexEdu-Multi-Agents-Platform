# Skills dự án

AGENTS.md là nguồn chuẩn cho workflow và kiến trúc NexEdu. Chỉ nạp skill khi task cần; không nối chuỗi skill theo mặc định.

## Workflow

- agents-implement: implement Plan/spec NexEdu đến Exit Gate, cập nhật evidence và đóng khi đạt; Codex gọi skill bằng `$agents-implement <plan/spec>`.
- planning-and-task-breakdown: plan ngắn về dependency và priority; không tạo plan file nếu chưa được yêu cầu.
- incremental-implementation: chia thay đổi thành phần nhỏ, có ý nghĩa.
- test-driven-development: giữ test tập trung vào behavior và contract quan trọng.
- code-review-and-quality: rà diff cuối về correctness, risk và scope.
- git-workflow-and-versioning: dùng branch/worktree khi cần isolation; không commit tự động.
- playwright-skill: dùng MCP Playground / Playwright MCP để kiểm tra browser thật; giữ regression E2E trong tests/e2e.

## Domain NexEdu

- api-and-interface-design
- backend-service-workflow
- database-prisma-workflow
- express-to-nestjs-migration, chỉ khi được yêu cầu migrate service
- frontend-nextjs-workflow
- service-integration-workflow
- spec-driven-development, chỉ khi work item cần contract viết rõ trước implementation

Ưu tiên skill và MCP tool đã có. Không giữ bản local chỉ bọc lại generic workflow hoặc one-off helper.
