# Phase 16-B…G — Runtime evidence

**Ngày:** 2026-09-07  
**Môi trường:** development Neon, Web local, Kong local, Course Service local

## Scope

Evidence này chỉ xác nhận các capability slice 16-B đến 16-G đã có đường chạy kỹ thuật. Nó không đóng final Phase 16, không chứng minh learning effectiveness, trending, creator revenue hay accessibility matrix đầy đủ.

## Evidence đã thu được

| Check | Kết quả | Phạm vi / giới hạn |
|---|---|---|
| Course Prisma validate/generate | PASS | Schema `TechnologyOpportunity` và generated client nhất quán |
| Course migration status | PASS | Database Neon development `neondb`; không dùng PostgreSQL local |
| Additive migration | PASS | `20260907160000_phase16_technology_opportunities` đã apply |
| Canonical seed | PASS | `seed:phase16` tạo hoặc cập nhật một opportunity, map tới published unit; không tạo evidence giả |
| Course Service build | PASS | NestJS Course Service |
| Auth Service build | PASS | Creator credibility response và eligibility support |
| Technology controller tests | PASS | 2/2: create draft và reject unpublished mapping |
| Admin moderation tests | PASS | 5/5: content approval queue không được mở lại |
| Web typecheck | PASS | Next.js Web Client |
| Direct Course API | PASS | `GET /api/technology-opportunities` trả opportunity đã publish |
| Kong route | PASS | `GET /course/api/technology-opportunities` trả cùng dữ liệu qua gateway |
| Browser page | PASS | Playwright MCP mở `/technology`, thấy source/date, lý do liên quan, learning unit và source link |

## Expected product behavior observed

- Learner thấy technology update như một learning opportunity có source và action cụ thể.
- Creator/Admin có deterministic form và mapping tới learning unit đã publish.
- Admin moderation không duyệt từng course/unit; Creator eligibility và content validation là hai boundary khác nhau.
- Không có crawler, fake trending, AI grading hoặc composite creator score trong slice này.

## Residual trước final Phase 16

Full learner/reviewer success-and-failure journey, Creator ownership isolation qua browser, Creator application approval end-to-end, payment/earnings, report/suspension policy, responsive/accessibility matrix và runtime cleanup của toàn bộ fixture vẫn cần Phase 16 final acceptance.
