> **HISTORICAL AUDIT / REGISTER ONLY - final reconciliation 2026-10-10.**
> Current product direction, phase dependencies and next work package are defined only in [NexEdu Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md). Old authority/status/model/backlog statements below describe their dated scope; do not resume them. Historical technical findings, acceptance limitations and closure evidence are preserved.

# Kiểm toán UI/UX — Master Knowledge Foundation Reconciliation

**Hiệu lực thiết kế:** giữ UI/runtime observations của audit trước; target granularity mới theo [Blueprint](KNOWLEDGE-FOUNDATION-BLUEPRINT.md). Unit là học phần, chi tiết chỉ là nội dung; các đề xuất interview/JD trước không là scope revision hiện hành.

Ngày: 2026-10-09  
Phạm vi: UI source hiện tại và các trang public đọc được qua Playwright; không đăng nhập, không gửi form có ghi dữ liệu, không sửa source/runtime. Đây là đánh giá kỹ thuật, không phải human validation. PO xác nhận chuẩn đích cuối là `KNOWLEDGE-FOUNDATION-BLUEPRINT.md`; blueprint mô tả ideal state, không giữ legacy UI/domain/migration như ràng buộc thiết kế. Audit này đối chiếu UI hiện tại với hướng đó.

## Kết luận

Source hiện có nền để trình bày hai trải nghiệm học/ôn và luyện phỏng vấn trên chung catalog: trang `/learning-packs` lọc theo mode và topic hoặc role; catalog giữ các module, Unit tham chiếu chính xác, prerequisites và Creator Course tùy chọn. Navbar public hiện đã gọn còn Lộ trình học và Nội dung Creator; các tiện ích phụ nằm trong menu “Thêm”. Các trang Admin đã có công cụ riêng cho Foundation, catalog và lifecycle.

Khoảng cách chính là mô hình tri thức mà người dùng nhìn thấy vẫn là “lộ trình → phần → mô-đun → Unit”, với role chỉ là selection metadata. Chưa có trình bày rõ Role → Skill → Module → Unit, tái dùng một Skill/Module giữa role, cũng chưa có affordance và giải thích riêng cho quan hệ `Contains`, `Requires`, `Optional`, `Alternative`. Catalog contract hiện biểu diễn hierarchy, prerequisite và khóa Creator tùy chọn; chưa biểu diễn relation `Alternative` giữa kiến thức. Đây là khoảng cách thông tin/định hướng, không phải bằng chứng cần taxonomy service mới.

## Phát hiện theo mức ưu tiên

### P1 — Người học chưa nhìn được quan hệ tái sử dụng trong knowledge graph

- `/learning-packs` hiện chọn `KNOWLEDGE` hoặc `INTERVIEW`, sau đó lọc topic hoặc role; danh sách card chỉ cho thấy mode, topic/role, coverage và số phần/mô-đun ([page.tsx:128-171](../../../apps/web-client/src/app/learning-packs/page.tsx)). Detail ở [learning-path-catalog-detail.tsx:128-190](../../../apps/web-client/src/components/learning/learning-path-catalog-detail.tsx) hiển thị module, Unit và prerequisite. Không có một điểm duyệt Skill độc lập hoặc liên kết nhìn thấy giữa cùng skill trong nhiều role.
- Contract [learning-path-catalog.ts:8-59, 75-139](../../../packages/types/src/learning-path-catalog.ts) có section/module hierarchy, `prerequisites`, Unit references và `optionalCourses`; catalog selection `topicKey/roleKey` được dùng ở UI [learning-packs/page.tsx:90-96](../../../apps/web-client/src/app/learning-packs/page.tsx). Prerequisite biểu diễn một phần `Requires`; parent-child là `Contains` ngầm định; Course là lựa chọn bổ sung. `Alternative` chưa có trong contract public.
- Tác động: Learner không biết phần nào dùng chung giữa các role, phần nào bắt buộc, phần nào tùy chọn hoặc có lựa chọn tương đương. Việc “lộ trình” trở thành một chuỗi đóng có thể gây cảm giác phải học hết để luyện role, dù các module dùng lại.
- Hướng UX: bắt đầu bằng hai lối rõ ràng **Học và ôn kiến thức** và **Luyện phỏng vấn**. Ở mode phỏng vấn, cho phép chọn role hoặc bỏ qua role để duyệt theo Skill/chủ đề. Hiển thị một bản đồ phân cấp Role → Skill → Module → Unit; gắn nhãn quan hệ bằng văn bản/biểu tượng có tên và phần chú giải ngắn. Role gom các Skill, Skill tái sử dụng cùng Module/Unit. `Requires` mô tả prerequisite/đường học được công bố, nhưng không đồng nghĩa với khóa quyền truy cập, đánh giá hay chứng minh mastery; UI phải cho phép Learner xem nội dung và skip/reorder nếu policy không tuyên bố hard gate rõ. `Optional` và `Alternative` luôn có nhãn rõ. Không biến graph thành màn hình node-link khó thao tác trên mobile; dùng danh sách phân cấp có thể mở rộng, breadcrumb và “cũng dùng trong”.
- Không trình bày JD như nguồn taxonomy hiện có. JD là hướng tương lai; nếu được mở sau này, yêu cầu người dùng xác nhận role/skill được nhận diện, hiển thị unmatched là chưa xác minh và không tự ghép thành lộ trình.

### P1 — Bề mặt Guest và catalog đang trộn nhu cầu học với discovery Course

- [shared-navbar.tsx](../../../apps/web-client/src/components/shared/shared-navbar.tsx) đã đặt Lộ trình học và Nội dung Creator làm hai mục chính; Community, Công nghệ, Hỗ trợ ở menu phụ. Đây là trạng thái source mới, khác nhận định lịch sử trong reconciliation plan về nhiều mục ngang hàng.
- Home [page.tsx](../../../apps/web-client/src/app/page.tsx) đặt section lộ trình trước section Creator và nêu miễn phí cho kiến thức nền. Trang catalog có CTA lưu/tiếp tục cho tài khoản, nhưng terminology “Lộ trình học” vẫn bao trùm cả một mục tiêu không cần role và một mục tiêu theo role.
- [search page](../../../apps/web-client/src/app/search/page.tsx) (đường dẫn hiện `/search`) gộp lộ trình, module, Creator, người sáng tạo, công nghệ cùng filter trình độ/giá/phạm vi. Đây là công cụ tìm kiếm đa nội dung hữu ích, nhưng không nên là trải nghiệm khởi đầu bắt buộc cho người muốn học một chủ đề.
- Hướng IA: Home mời chọn một trong hai nhu cầu cốt lõi, đồng thời đưa nội dung Creator xuống khu vực “Học sâu hơn” như nguồn bổ sung có giá và điều kiện riêng. Catalog knowledge cho phép duyệt chủ đề; catalog interview cho phép role tùy chọn. Giữ search như tiện ích tổng hợp.

### P1 — Cần giữ lời hứa free core tách khỏi quyền mua Course

- Source hiện đã nêu “Nội dung nền miễn phí; khóa học của Creator là lựa chọn học sâu riêng” trên trang catalog. DTO catalog đánh dấu `freeCore: true`, `optionalCourses` có access/availability/price ([learning-path-catalog.ts:8-59](../../../packages/types/src/learning-path-catalog.ts)); detail hiển thị các Course bổ sung.
- Hướng UX: trên mỗi Module/Unit, giữ hành động học kiến thức nền độc lập với CTA Course. Creator paid/unavailable/locked hiển thị trạng thái và điều kiện tại chỗ; không che hoặc khóa Unit, practice, nguồn hay bước kế tiếp miễn phí. Creator resource bổ sung vào path cá nhân không được trình bày như prerequisite mặc định. Không gộp completion, purchase, mastery hoặc readiness thành một chỉ báo.

### P2 — Creator authoring, Admin curation và review hiện là các điểm vào rời nhau

- Creator nav có Khóa học, Chia sẻ kiến thức public miễn phí, Bài thực hành cần phản hồi, Q&A và Công nghệ ([instructor layout:48-52](../../../apps/web-client/src/app/(instructor)/layout.tsx)). Đây là các vai trò/đầu việc khác nhau; chia sẻ knowledge Creator không nên trông như quyền sửa canonical NexEdu Foundation.
- Admin nav có riêng “Learning path catalog” và “Learning foundation” ([admin layout:78-79](../../../apps/web-client/src/app/(admin)/layout.tsx)). Foundation page biên tập/review/publish nội dung nền; catalog page soạn taxonomy/composition. Hai trang hợp với trách nhiệm khác nhau nhưng tên tiếng Anh và sự gần nhau về khái niệm làm tăng nhầm lẫn.
- Hướng UX: nhóm trong Admin thành “Knowledge & learning paths” với bước điều hướng rõ: quản lý nội dung Foundation → chọn Unit đã phát hành để compose catalog → review/publish version. Trang catalog cần nêu nguồn Unit/phiên bản và trạng thái coverage khi chọn. Creator contribution phải ghi rõ “bổ sung, không thay Foundation/coverage”. Review contribution và bài thực hành vẫn ở inbox/queue có trạng thái công việc, không trộn vào bộ biên tập canonical.

### P2 — Path cá nhân cần cho phép kế hoạch không gắn role và không cưỡng ép hoàn thành theo tuyến

- [goal-onboarding.tsx](../../../apps/web-client/src/components/learning/goal-onboarding.tsx) tạo/lưu context catalog; [personal-path-editor.tsx](../../../apps/web-client/src/components/learning/personal-path-editor.tsx) là bề mặt chỉnh thứ tự/thêm/bỏ tài liệu; [dashboard/paths/page.tsx](../../../apps/web-client/src/app/dashboard/paths/page.tsx) chuyển người dùng chưa đăng nhập về login và giữ query context.
- Hướng UX: path có thể bắt đầu từ topic/Skill mà không chọn role, có thể thêm/bỏ/reorder module và Unit, rồi tiếp tục/revise. Hiển thị prerequisite như lý do/tham khảo thay vì tự động khóa hoặc thêm lại mục người dùng đã bỏ. Phân biệt thứ tự học gợi ý với formal assessment/mastery; graph edge không tự cấp knowledge state. Creator item giữ optional/locked state; free knowledge tiếp tục truy cập được. “Đã tự luyện/đã xem” là trạng thái hoạt động, không phải verified mastery.

## Đề xuất IA đích

1. **Guest landing:** hai lựa chọn chính: “Học và ôn kiến thức” và “Luyện phỏng vấn”. Dưới đó có chủ đề/role đang được hỗ trợ và một khu vực thứ cấp “Học sâu hơn từ Creator”. Nêu phạm vi hỗ trợ/giới hạn trước CTA lưu.
2. **Knowledge explorer:** chọn Skill/chủ đề, xem Module và Unit có nguồn; có thể lưu một path không gắn role. Filter hiển thị coverage thật và phân biệt supported, partial, exploration, planned.
3. **Interview explorer:** bắt đầu bằng role tùy chọn; role chỉ là một view/selection trên knowledge dùng chung. Cho duyệt Skill trước khi chọn role. Không đưa score/pass/job-ready vào copy.
4. **Path cá nhân:** một danh sách thao tác được bằng bàn phím/mobile; thêm, bỏ, đổi thứ tự, tiếp tục và chỉnh sửa. Mỗi item có nguồn/version, trạng thái khả dụng, prerequisite rationale và optional marker. Lịch sử sửa path không làm thay đổi nội dung chuẩn hoặc bằng chứng cũ.
5. **Creator supplements:** bổ sung resource theo module/Unit hoặc vị trí do Learner chọn; hiển thị giá/entitlement và hỗ trợ được công bố. Không yêu cầu mua Course để bắt đầu/tiếp tục core.
6. **JD import (tương lai, cần quyết định/ủy quyền riêng):** đưa kết quả match cho người dùng xác nhận trước khi áp dụng; tách matched, unmatched và unverified. Không suy role/skill tự động thành yêu cầu chuẩn hoặc claim.
7. **Admin knowledge operations:** khu làm việc thống nhất về mặt điều hướng, vẫn giữ owner và phiên bản riêng: Foundation author/review/publish; catalog composition/review/publish; lifecycle/withdraw/restore; Creator contribution review. Mỗi editor cho thấy nguồn và tác động của version.

## Accessibility và interaction notes

- Source có label cho các select của catalog và filter mode/topic/role; query URLs giữ intent. Tiếp tục dùng label thật, focus-visible, heading hierarchy và active page semantics.
- Cấu trúc graph nên được công bố như nested list/headings, không chỉ bằng màu hoặc đường nối. Relation cần tên truy cập được; prerequisite/alternative phải có phần giải thích dạng chữ.
- Duy trì trạng thái loading, empty, unavailable và retry riêng. Khi owner API hỏng, giữ filter/query và hành động retry; không diễn giải lỗi dịch vụ thành “không có nội dung”. Trang `/learning-packs` hiện dùng retry riêng, search hiện thông báo lỗi và retry.
- Trên mobile, filter phải xếp dọc và graph chuyển thành outline/list có thể mở rộng. Đảm bảo không cần hover/drag để thao tác; reordering path phải có nút lên/xuống hoặc menu tương đương.
- Creator paid/locked và coverage status cần text kèm biểu tượng/màu; giá, trạng thái và quyền truy cập phải đọc được bằng screen reader.

## Bằng chứng và giới hạn

### Source đã đọc

- Public shell/navigation: [shared-navbar.tsx](../../../apps/web-client/src/components/shared/shared-navbar.tsx), [home page](../../../apps/web-client/src/app/page.tsx), [learning-packs/page.tsx](../../../apps/web-client/src/app/learning-packs/page.tsx), [search/page.tsx](../../../apps/web-client/src/app/search/page.tsx).
- Catalog/path/UI: [learning-path-catalog-detail.tsx](../../../apps/web-client/src/components/learning/learning-path-catalog-detail.tsx), [goal-onboarding.tsx](../../../apps/web-client/src/components/learning/goal-onboarding.tsx), [personal-path-editor.tsx](../../../apps/web-client/src/components/learning/personal-path-editor.tsx), [learning-foundation-panel.tsx](../../../apps/web-client/src/components/learning/learning-foundation-panel.tsx), [dashboard/paths/page.tsx](../../../apps/web-client/src/app/dashboard/paths/page.tsx), [learning actions](../../../apps/web-client/src/app/actions/learning.ts), [learning-path-catalog.ts](../../../packages/types/src/learning-path-catalog.ts).
- Operations: [Admin layout](../../../apps/web-client/src/app/(admin)/layout.tsx), Admin Foundation/catalog pages, [Creator layout](../../../apps/web-client/src/app/(instructor)/layout.tsx), Creator learning-pack/review pages.
- Authority checked at current roadmap and M6 register. M1–M5 accepted scopes and M6 current status remain as roadmap/register describe; this UI audit does not claim stage acceptance.

### Playwright mới — 2026-10-09

- Web trả HTTP 200 tại `http://localhost:3000`; không khởi động stack và không login. Root bổ sung HTTP diagnostic cùng lượt audit: normal Kong gateway ở `localhost:8000` bị connection refused; Course `:3002/health` và Payment `:3003/health` trả 200 theo port map của `kong.yml`. Course public owner read trả 12 catalog entries và Java v2 trả 16 Units trạng thái `EXPLORATION`. Các owner reads này không chứng minh normal Kong/UI journey hoặc content được phục vụ end-to-end; không có Learning health observation trong batch này.
- Trang `/` render Guest navigation và hai khu vực đúng hướng (catalog trước Creator), nhưng cả hai section đều trả trạng thái “Chưa tải được…”/“Dịch vụ đang tạm thời không khả dụng” với nút retry. UI không lấy được catalog/content qua normal public path; owner service health/read riêng không thay thế được journey qua gateway.
- `/learning-packs?mode=INTERVIEW` render selector mode/vai trò, ô focus không bắt buộc và thông báo lỗi catalog có retry ([page.tsx:134-135, 207](../../../apps/web-client/src/app/learning-packs/page.tsx)). Ở viewport 390×844, bố cục filter xếp dọc, không thấy tràn ngang trong snapshot.
- `/courses` hiển thị trạng thái unavailable cho danh sách Creator, nêu dịch vụ có thể chưa sẵn sàng/mất kết nối.
- `/search` render các filter chung cho path/module/Course/creator/technology và error/retry. Các input/select trong DOM có thể truy cập theo nhãn hiển thị, nhưng kiểm tra snapshot chi tiết screen-reader/keyboard chưa thực hiện.
- Console browser không có error/warning tại lần đọc. Không login, không sửa, lưu, mua, publish hoặc gửi dữ liệu.
- Không xác minh được catalog detail, Guest → selected Unit → learning, save/resume/edit, Creator locked/free, review queue hay Admin authoring trong browser runtime vì normal gateway route không khả dụng và không login. Owner Course catalog read và Java v2 data là API evidence riêng, không chứng minh Web journey. Không có bằng chứng runtime mới về content quality/population beyond 12 catalog entries/16 Java Units; các kết quả source không thay thế browser/API contract đầy đủ.

## Định hướng chấp nhận UX

Giữ hai trải nghiệm core và free Foundation độc lập với Course purchase. Blueprint là ideal-state target; dùng phần owner/catalog source phù hợp nhưng không để legacy persistence/UI buộc blueprint phải giữ cấu trúc cũ. Trình bày Role → Skill → Module → Unit, tái sử dụng Unit giữa role/topic; relation vocabulary `Contains`, `Requires`, `Optional`, `Alternative` cần ngữ nghĩa rõ. `Requires` là thông tin dependency/đường học; không khóa quyền truy cập hay tạo mastery claim nếu chưa có policy được chấp thuận. Cung cấp path cá nhân linh hoạt, gồm path không có role. Creator là lớp bổ sung. JD chỉ mở khi có xác nhận product riêng và luôn hiển thị match/unmatched/unverified có thể kiểm tra.

Runtime UI acceptance: **CHƯA ĐỦ BẰNG CHỨNG** vì normal Kong route từ Web bị connection refused trong lần quan sát; một số owner health/read endpoint vẫn phản hồi. Human usefulness/learning effectiveness/reviewer workload không thuộc scope kiểm tra này: **HUMAN VALIDATION PENDING** nếu các tiêu chí đó được yêu cầu.
