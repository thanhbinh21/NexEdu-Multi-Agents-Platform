# Phase 16 R4 — Technology Discovery browser evidence

**Ngày:** 2026-09-10  
**Environment:** learner session, Web → Kong → Course Service → Neon development  
**Artifact:** `.playwright-mcp/page-2026-09-09T19-48-48-614Z.yml`

## Scenario

Learner mở `/technology` và nhận các learning opportunity có nguồn, ngày nguồn, tác động, phần kiến thức cần hiểu và link trực tiếp tới unit.

## Kết quả

- Public surface hiển thị hai opportunity đã publish.
- Opportunity có `sourceName`, `sourceUrl`, `publishedAt`, technology tags và `learningUnitIds` mapping tới nội dung đã publish.
- Copy giải thích **vì sao liên quan** và **nên hiểu phần nào**, không chỉ hiển thị headline.
- Cả hai card đều có action `Học phần liên quan`; learner không cần nhập ID.
- Không có nhãn `trending/top` hoặc số popularity giả.

## Giới hạn

- Artifact này chứng minh public discovery read path, chưa đóng creator draft/edit/publish UI hoặc archive/hide moderation.
- Ranking và activity threshold chưa được đánh giá trên tập dữ liệu đủ lớn; không gọi đây là popularity/trending evidence.

