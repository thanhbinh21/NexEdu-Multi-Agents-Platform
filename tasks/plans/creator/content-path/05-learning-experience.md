# Plan 05 — Trải nghiệm học Content tập trung

**Trạng thái:** IMPLEMENTED · TECHNICAL ACCEPTANCE PASS · **Dependency:** 03, 04

## Checklist implementation

- [x] Màn hình learner thống nhất cho VIDEO, TEXT, PDF, practice và Q&A hiện hữu.
- [x] Desktop reader ở giữa với backdrop dịu; mobile dùng toàn màn hình.
- [x] Nội dung là trọng tâm; FAQ/practice/resources/Q&A mở theo yêu cầu và không render panel rỗng.
- [x] Có close/expand; Escape đóng reader về Content detail; CTA của learner đã ghi danh mở lại bài học để tiếp tục.
- [x] Có previous/next theo thứ tự Lộ trình Content khi reader được mở từ context đó; điều hướng quay lại cùng Path và giữ chế độ Graph/Danh sách.
- [x] URL trực tiếp, refresh, Back/Forward và close quay về đúng context.
- [x] Lưu vị trí và completion theo rule/version hiện hành; không tạo semantics completion mới.
- [x] Escape đóng reader; Dialog dùng FocusTrap hiện có và cấu hình trả focus khi đóng.
- [x] Browser kiểm tra focus trap, Tab/Shift+Tab, Escape và focus trở lại nút mở Content ở viewport 390 × 844.
- [x] Browser xác nhận đóng reader trả focus về đúng node Path, giữ `entry` và chế độ Graph/Danh sách.
- [x] Browser kiểm tra lỗi upload video 503 rồi retry thành công; learner video reader gặp 503 khi phát, nút thử lại tải được media và hoàn tất bài học.
- [x] Kiểm tra chuyển nhanh VIDEO → ARTICLE → VIDEO → ARTICLE trong Path, không reload và vẫn mở đúng Content cuối.

## Acceptance

- Free và owned Content học được; unauthorized content bị từ chối.
- Deep link/back navigation đúng; responsive 390px; thao tác bàn phím không mất focus.

## Verification

- Reuse reader/player tests; Playwright MCP desktop và mobile viewport, xem console/network và accessibility tree.

## Bằng chứng runtime bổ sung — 2026-10-28

- Student development đã mở reader từ public Content ARTICLE miễn phí, đọc nội dung, dùng practice, đánh dấu hoàn thành và refresh deep link; trạng thái hoàn thành/tự kiểm tra được giữ.
- Reader mở giữa màn hình trên desktop; viewport 390px trước đó không tràn ngang. Practice đóng mặc định, FAQ/Q&A rỗng không hiện. Escape đóng disclosure đang mở, lần tiếp theo đóng reader và quay lại Content detail.
- Ở checkpoint ban đầu chưa kiểm chứng VIDEO/PDF trong browser, context trước/sau từ Path, Back/Forward đầy đủ, focus trap/restore hoặc network failure/retry; các lượt kiểm chứng tiếp theo được ghi ở dưới.
- 2026-10-28: Browser development mở VIDEO Content với media đã tải metadata, expand reader, Escape đóng reader về Content detail, deep link và Back/Forward khôi phục route lesson. Content video kiểm thử đã được archive qua Admin, giữ enrollment/history. Reader dùng chung với PDF (Plan 03) và ARTICLE (evidence phía trên). Vẫn cần kiểm tra Continue, previous/next trong Path, focus trap/restore, viewport mobile và lỗi tải/retry.
- Implementation tiếp nối: reader đọc return intent `/creator-paths/{slug}`, lấy Path public schema 2 và hiển thị previous/next theo thứ tự các Content khả dụng; Content lặp được gộp khi điều hướng. Entry link và prev/next giữ chế độ `view=graph|sections` khi quay lại Path. Helper regression PASS (4/4), Web TypeScript PASS; journey browser desktop được ghi ở checkpoint bên dưới.
- Browser development 2026-10-28: Student ghi danh miễn phí vào Path hai Content, mở ARTICLE đầu, chuyển sang bài kế tiếp, quay lại bài trước và đóng reader về cùng URL `?view=sections`. Reader hiển thị đúng nội dung. Fix trong lượt đó: FocusTrap dùng dialog làm fallback khi trạng thái loading chưa có nút focus; entry helper nhận Content ARTICLE theo `creatorVersionId`; return intent cho phép Path slug và `view=graph|sections`. Regression helper/return-intent và Web TypeScript đã PASS. Kiểm tra mobile, focus round trip, lỗi mạng/retry và chuyển bài nhanh còn pending tại checkpoint này; follow-up bên dưới đã đóng mobile/focus round trip.
- Browser development 2026-10-28: Student mở Content ARTICLE miễn phí ở viewport 390 × 844. Reader dùng toàn màn hình, không tràn ngang; Tab/Shift+Tab tuần tự và quấn focus bên trong dialog, Escape đóng reader và trả focus về nút “Vào học ngay”. Return intent Path nay mang `entryId`; khi đóng reader Path focus lại đúng node và giữ graph/list, được bảo vệ bằng focused helper test nhưng chưa được kiểm tra browser. Console không có lỗi. Trang báo Learning chưa trả được quyết định hoàn thành trong lượt này, nhưng quyền học vẫn hoạt động và bài học mở được.
- Browser development 2026-10-28: mở public Path với `?entry={entryId}` trả focus tới đúng link Content trong node Path. Round trip đóng reader về node được browser-verify ở follow-up bên dưới.
- Creator publish development 2026-10-28: Content ARTICLE đi qua readiness rồi publish trực tiếp. Authoring Content ẩn assessment authoring; publisher ánh xạ outcome vào bài học chính và gửi danh sách assessment rỗng để giữ Content ở chế độ tự học, không có nộp bài/chấm tự động.
- Focused checks sau thay đổi return focus: Web TypeScript PASS, Creator Path reader-navigation tests PASS (4/4), ESLint không có lỗi (còn warning `<img>` hiện hữu tại Path checkout QR). Follow-up mobile và focus return bên dưới PASS; browser retry/lỗi tải và chuyển bài nhanh vẫn còn.
- Browser development 2026-10-28, viewport 390 × 844: trong Path schema Content có hai node, mở bài ARTICLE miễn phí ở chế độ Danh sách rồi nhấn Escape trả về `?view=sections&entry={entryId}` và focus đúng link node. Lặp lại ở chế độ Graph trả về `?entry={entryId}`, giữ Graph và focus cùng node. Document rộng 375px trên viewport 390px; không tràn ngang. Reader URL giữ `returnTo` sau chuyển route, không phát sinh console error. Root cause: shared `normalizeReturnIntent` không cho phép query `entry` trên `/creator-paths`; đã bổ sung whitelist và kiểm tra ID có giới hạn. `@lms/types` return-intent regression 131/131, package build và Web TypeScript PASS.
- Maintained Playwright E2E 2026-10-28 PASS (1/1, 1.1m): tạo Content VIDEO qua Creator UI/API, upload bị gián đoạn rồi retry thành công, lưu và duyệt transcript, publish, xác nhận chưa ghi danh thì learner bị từ chối, ghi danh ghim đúng version, kiểm tra byte range, phát video sau synthetic HTTP 503/retry và đánh dấu hoàn thành. Retry chỉ giả lập lỗi mạng trong browser; Media, Course, Learning và quyền truy cập sau retry đi qua development runtime thật. Đổi bài nhanh liên tiếp vẫn cần kiểm tra.
- Maintained Playwright E2E follow-up 2026-10-28 PASS (1/1, 1.4m): cùng journey trên tạo Content ARTICLE và Creator Path miễn phí, reuse enrollment VIDEO mà không nhân enrollment, rồi chuyển liên tiếp VIDEO → ARTICLE → VIDEO → ARTICLE. URL giữ đúng Path `view`/`entry`, reader cuối hiển thị đúng văn bản ARTICLE; không có browser page error. Kết hợp với các bằng chứng trước về desktop/mobile, keyboard, deep link, focus return, PDF, entitlement và player retry, các acceptance kỹ thuật của Plan 05 đã được xác nhận. HUMAN VALIDATION PENDING.
