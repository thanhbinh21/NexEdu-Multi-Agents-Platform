# Phase 16 R2/R4 — Browser evidence trên development

**Ngày:** 2026-09-10  
**Environment:** Web `localhost:3000` → Kong `localhost:8000` → Course/Learning → Neon development  
**Source:** `e3f91c0905a0efd3cb825c7606042eb71d45361d` + working tree  
**Phạm vi:** learner pack discovery, published pack access, learner content presentation và Admin pack publication.

## Scenarios đã chạy

| Scenario | Expected | Actual | Artifact |
|---|---|---|---|
| Admin mở Learning foundation | Các draft pack có thể publish qua UI | Admin thấy ba draft multi-domain và publish được từng version | `.playwright-mcp/page-2026-09-09T18-54-47-022Z.yml` |
| Learner mở `/learning-packs` | Chỉ published pack xuất hiện | AUTH, SQL, FRONTEND và backend pack v4 đều hiển thị, mỗi pack có 3 unit | `.playwright-mcp/page-2026-09-09T18-57-53-211Z.yml` |
| Learner mở AUTH pack | Pack detail nói bằng goal/outcome, không lộ claim key | Ba learning outcomes và ba unit render được | `.playwright-mcp/page-2026-09-09T18-58-04-119Z.yml` |
| Learner mở unit AUTH identity/session | Nội dung và verification claim không lộ internal key | Verification dùng mô tả learner; các mẫu seed như `AUTH_IDENTITY_SESSION` được trình bày thành nội dung dễ đọc | `.playwright-mcp/page-2026-09-09T19-07-39-290Z.yml` |
| Learner reload sau presentation fix | Không có uppercase internal key trong body ngoài tên nguồn | Không còn concept/unit key nội bộ; chỉ còn tên nguồn `OWASP` | browser evaluation 2026-09-10 |

## Thay đổi được kiểm chứng

- Course Service trả `requirements` cùng learning pack/unit để client dùng `description` và mapping theo unit; `targetClaims` vẫn giữ cho compatibility.
- Pack page chọn claim description từ published requirements trước, chỉ fallback sang target claim đã lọc nếu thiếu mapping.
- Unit page chọn requirement gắn với unit trước assessment blueprint; các text fixture cũ được trình bày lại bằng learner copy, không hiển thị key kỹ thuật.
- Admin publish action fetch lại pack list sau khi publish thành công, tránh trạng thái stale khiến UI vẫn hiển thị nút Publish cho version đã chuyển sang `PUBLISHED`.
- Chạy lại `pnpm --filter web-client exec tsc --noEmit`: pass.

## Giới hạn còn mở

- Artifact này không chứng minh Creator draft → publish đầy đủ, learner mutation/recovery, accessibility matrix hoặc cross-role isolation.
- Không dùng browser smoke này làm learning-effectiveness evidence.
- Ba pack mới được tạo từ development seed và publish qua Admin flow; không seed learner mastery/projection/enrollment để làm gate pass.
