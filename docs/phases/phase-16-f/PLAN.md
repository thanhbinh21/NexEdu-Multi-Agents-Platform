# Phase 16-F — Technology Discovery

## Problem
Technology update nếu chỉ là news feed không giúp learner biết cần học gì tiếp theo.

## Goal và technical approach
Dùng Course Service, Prisma/Neon, NestJS controller, Zod validation và Next.js server actions. `TechnologyOpportunity` là curated record có source URL, impact, learning need, explicit goal/concept/unit mapping và action URL. Public list chỉ lọc theo mapping đã lưu; không crawler, vector search, trending giả hoặc AI.

## Exit gate
- Public API trả opportunity đã publish.
- Creator/Admin tạo draft và publish qua deterministic guards.
- Published unit mapping, ownership và duplicate source được kiểm tra.
- Learner thấy source-backed action trên `/technology`.

## Residual
Không claim trending, organic adoption hay learning effectiveness.