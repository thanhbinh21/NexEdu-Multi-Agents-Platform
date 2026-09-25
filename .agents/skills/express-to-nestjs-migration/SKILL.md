---
name: express-to-nestjs-migration
description: Chỉ dùng khi người dùng yêu cầu chuyển service Express sang NestJS.
---

# Service Migration

Migrate theo service được yêu cầu. Giữ API routes, event behavior, database ownership và Gateway integration theo AGENTS.md. Dùng runtime hiện có; chỉ xóa implementation cũ khi route mới đã thay thế và check liên quan đã xác nhận.