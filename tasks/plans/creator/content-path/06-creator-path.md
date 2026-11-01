# Plan 06 — Lộ trình Creator dạng roadmap

**Trạng thái:** IMPLEMENTED · TECHNICAL ACCEPTANCE PASS · **Dependency:** 02, 05

## Checklist implementation

- [x] Mở rộng Creator Path document theo kiểu additive để hỗ trợ Content entry, giữ nguyên parser/read của document lịch sử.
- [x] Reference chỉ Content đã published của cùng Creator; lưu stable ID, thứ tự và nhóm, không copy bài học.
- [x] Bổ sung giá/access/owned state và creator attribution ở public detail/catalog.
- [x] Tái sử dụng visual graph/list, node, legend và mobile behavior của roadmap.
- [x] Node đi tới reader; prev/next theo thứ tự hiển thị, không prerequisite lock.
- [x] Giữ review/publish riêng của Creator Path; legacy Course/Skill/Path giữ contract cũ.

## Acceptance

- Create → save → review → publish → mở Content node hoạt động.
- Creator không thể gắn Content của tác giả khác hoặc draft/unavailable.
- Graph/list tương đương và dùng được trên mobile.

## Verification

- Focused Creator Path contract/permission/workflow tests; Web route tests.
- Browser trên development runtime với Content đã published.

## Bằng chứng runtime bổ sung — 2026-10-28

- Creator development tạo Path, ghép một Content ARTICLE đã xuất bản, lưu và submit; tài khoản Admin development khác người gửi duyệt snapshot/revision; Creator publish thành công.
- Public detail hiển thị chặng gợi ý và node mở đúng Content lesson/version. Path và hai Content thử nghiệm đã được archive qua owner workflow; enrollment/manifest Learning từ ghi danh miễn phí được giữ, không tạo Payment order.
- Public detail schema Content có bộ chuyển Graph/List, lưu lựa chọn trong query `view`, hỗ trợ Back/Forward. Chuyển đổi dùng semantic buttons và đánh dấu trạng thái bằng `aria-pressed`; browser mobile nhiều node được xác nhận ở follow-up bên dưới.
- Browser development bổ sung: Creator publish Path có hai ARTICLE Content sau review Admin; Student ghi danh miễn phí, mở node, chuyển Graph sang Danh sách, mở đúng bài học và reader next/previous giữ `view=sections` khi đóng. Path và hai Content được archive sau nghiệm thu; free enrollment manifest được giữ, không có Payment order.
- Browser development 2026-10-28: public Path có một Content được mở ở viewport 390 × 844; chuyển Graph/List hoạt động, URL giữ `view=sections`, không có tràn ngang và `?entry={entryId}` focus đúng node. Đây là mobile smoke cho Path một node; multi-node mobile được xác nhận ở follow-up bên dưới, còn cross-author/draft rejection cần kiểm tra.
- Sau thay đổi Graph/List: Web TypeScript và `pnpm --filter web-client build` PASS. ESLint file exit 0, còn một warning `<img>` thanh toán QR đã tồn tại trong component. Browser mở lại Path lịch sử và xác nhận nhãn lịch sử vẫn hiển thị, không lộ switcher Content mới.
- Browser development 2026-10-28: Path mới có hai Content (miễn phí và trả phí) được Creator tạo, Admin development duyệt và Creator publish. Student mở Path ở 390 × 844; Graph/Danh sách đổi đúng `aria-pressed`, không tràn ngang. Mở Content miễn phí rồi đóng reader trả về đúng node và chế độ đang xem. Không thanh toán Content trả phí. Path fixture được ẩn sau kiểm tra, giữ revision/audit history. Từ chối Content của Creator khác/draft/unavailable vẫn cần browser verification; acceptance còn partial. Admin duyệt bằng development account là technical evidence, không phải human review-capacity validation.
- Verification follow-up 2026-10-28: `creator-learning-path.test.ts` PASS 13/13, gồm bốn trường hợp server từ chối Content khác tác giả, draft, hidden và không có published Content version; trong mọi trường hợp create không vào transaction. Browser đã nghiệm thu create/review/publish và Graph/List mobile; API/service boundary tests bảo vệ trường hợp từ chối, đủ acceptance kỹ thuật của Plan 06. HUMAN VALIDATION PENDING chỉ áp dụng cho review capacity thực tế.
