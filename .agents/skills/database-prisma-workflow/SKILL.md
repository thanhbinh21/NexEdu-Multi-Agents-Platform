---
name: database-prisma-workflow
description: Dùng khi sửa Prisma schema, migration, seed, query hoặc transaction của NexEdu.
---

# Database

Dùng schema, migration và package flow thuộc service owner. Theo development database authority trong AGENTS.md; có thể reset Neon development state và sửa/squash/recreate migration để dựng baseline. Không tạo shadow/database riêng khi Neon development path đã đủ. Hỏi trước khi chạm production/shared database.