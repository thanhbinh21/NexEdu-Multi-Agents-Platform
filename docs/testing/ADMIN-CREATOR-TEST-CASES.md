# Checklist kiểm thử Admin và Creator

Ngày lập: 17/10/2026. Môi trường: development tại `http://localhost:3000`.

Danh sách được đối chiếu với [Master Plan](../roadmap/MASTER-PRODUCT-PLAN.md), [guide UAT R1–R7](R1-R7-MANUAL-PRODUCT-UAT-GUIDE.md), route/layout Admin–Creator và source review/publish hiện tại. Cột kết quả đã được cập nhật từ lượt kiểm thử development ngày 17/10/2026; phạm vi và giới hạn được ghi cuối file. Các số lượng dữ liệu trong guide cũ không được coi là dữ liệu chắc chắn có trên máy này.

## Chuẩn bị và cách ghi kết quả

- Creator: `creator@nexedu.test`; Admin: `admin@nexedu.test`; reviewer độc lập: `knowledge-reviewer@nexedu.test`. Reviewer cũng là role Admin, không phải role thứ ba. Dùng email thực tế trong ENV nếu đã cấu hình khác.
- Mật khẩu development lấy từ `NEXEDU_DEMO_PASSWORD` trong `.env` ở root. Sau khi đổi, chạy `pnpm dev:seed:accounts` để đồng bộ vào database. Không ghi mật khẩu/token vào kết quả test.
- Dùng các cửa sổ hoặc browser profile riêng cho từng tài khoản. Chuẩn bị Course UAT riêng, tiêu đề `UAT-AC-<ngày>-<tên-ca>`. Cần thêm tài khoản development riêng để thử ownership, khóa/mở user và duyệt hồ sơ Creator.
- Bắt đầu bằng Course nhiều bài, có một ARTICLE miễn phí để đi hết vòng review. VIDEO/caption cần file có quyền sử dụng và transcript đúng nguồn. Chỉ dùng dữ liệu development riêng cho các thao tác sửa, ẩn hoặc archive.
- Không sửa hai Course demo dùng chung, role/slug của tài khoản ổn định hoặc publish toàn bộ Roadmap draft đang có thay đổi ngoài phạm vi. Các ca Roadmap ghi dữ liệu cần xác định phạm vi draft trước khi chạy; không dựng stack/database riêng chỉ để test.
- **P0:** luồng chính, phân quyền, bảo toàn dữ liệu. **P1:** chức năng bổ sung và xử lý lỗi. **P2:** tra cứu dữ liệu cũ, chạy khi có fixture.
- Cột kết quả ban đầu là `NOT RUN`. Đổi thành `PASS` khi đã quan sát kết quả, reload và kiểm tra dữ liệu lưu; `PARTIAL` khi mới thử một phần của hàng; `FAIL` khi tái hiện lỗi; `NOT CONFIGURED` khi thiếu cấu hình/fixture; `DEFERRED` khi chủ động hoãn. Màn hình trống không chứng minh workflow có dữ liệu đã PASS. `PASS` trong lượt này dùng scenario riêng khi được ghi rõ, không chứng minh tài khoản demo ổn định đã có đủ mọi fixture.
- Các ca `[PAYMENT]` cần Payment hoạt động. Theo phạm vi đã thống nhất, SePay QR/webhook, thanh toán/hoàn tiền/payout thực và SMTP delivery đang để sau; không điền credential giả hoặc xác nhận sandbox giả để chạy test. Việc token đã có không chứng minh tích hợp SePay hoạt động.
- Ghi lỗi theo mẫu cuối file. Checklist này không chạy tự động hay tự xác nhận human validation, hiệu quả học tập hoặc workload reviewer.

## Dùng chung — thực hiện cho cả Admin và Creator

| ID | Ưu tiên | Điểm bắt đầu và thao tác | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| AC-01 | P0 | `/login`: nhập đúng email và mật khẩu của từng role. | Đăng nhập thành công; đúng tài khoản, menu và quyền; reload vẫn giữ phiên. | PASS |
| AC-02 | P0 | `/login`: bỏ trống trường, nhập sai định dạng email, sau đó thử sai mật khẩu. | Validation rõ; sai mật khẩu không tạo phiên và không hiện dữ liệu được bảo vệ. | PASS |
| AC-03 | P0 | Khi chưa đăng nhập, mở trực tiếp `/admin/courses` hoặc `/instructor/courses`; đăng nhập bằng role phù hợp. | Được yêu cầu đăng nhập; quay về đúng màn được hỗ trợ, không vòng lặp hoặc chuyển ra URL ngoài hệ thống. | PASS |
| AC-04 | P0 | Đăng xuất; dùng Back và reload một trang riêng tư. | Phiên đã thoát; không đọc/sửa được dữ liệu riêng tư bằng phiên cũ. | PASS |
| AC-05 | P0 | Trong cùng trình duyệt, logout Creator → login Admin → logout → login Creator. | Menu, dữ liệu và quyền đổi đúng tài khoản; không lộ dữ liệu riêng của phiên trước. | PASS |
| AC-06 | P1 | Dùng dashboard, bảng danh sách và dialog ở desktop, chiều rộng khoảng 390 px và zoom 200%. | Nội dung/nút chính vẫn dùng được; bảng có cách cuộn phù hợp; dialog không che nút xác nhận. | PARTIAL |
| AC-07 | P1 | Dùng Tab/Shift+Tab/Enter/Escape ở sidebar, form và dialog. | Focus nhìn thấy và đi đúng thứ tự; điều khiển có tên; đóng dialog trả focus về điểm mở. | PASS |
| AC-08 | P1 | Khi đang xem danh sách hoặc lưu dữ liệu UAT riêng, ngắt mạng ngắn rồi thử lại. | Có loading/error rõ; không báo thành công giả, mất nội dung đã nhập hoặc tạo bản ghi trùng khi retry. | PASS |

## Creator — Studio, soạn nội dung và gửi duyệt

Các ca dùng URL chứa `<courseId>` phải thay bằng ID Course riêng của lượt UAT. C-19 → C-23 phối hợp với tài khoản Admin/reviewer ở phần tiếp theo.

| ID | Ưu tiên | Điểm bắt đầu và thao tác | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| C-01 | P0 | `/studio`: mở bằng Creator; kiểm tra thêm bằng tài khoản chưa được cấp quyền Creator. | Creator vào được Studio; tài khoản chưa được duyệt không nhận quyền tác giả, thấy hướng dẫn phù hợp. | PASS |
| C-02 | P1 | `/instructor`: mở dashboard và các liên kết công việc đang hiển thị. | Thống kê, trạng thái tải/trống và liên kết đúng dữ liệu/quyền; không hiển thị số liệu giả khi API lỗi. | FAIL |
| C-03 | P0 | `/instructor/courses`: tìm Course UAT; lọc trạng thái, phân trang nếu có; xóa tìm kiếm. | Đúng Course của tài khoản; trạng thái draft/submitted/approved/published phân biệt rõ; tìm không có kết quả có empty state. | PARTIAL |
| C-04 | P0 | `/instructor/courses/create`: chọn “Một video chính”; tạo draft, lưu và mở lại. | Đúng loại nội dung; draft được lưu; chưa xuất hiện như Course đã phát hành. | PASS |
| C-05 | P0 | `/instructor/courses/create`: chọn “Khóa học nhiều bài”; tạo draft có bài ARTICLE. | Tạo được cấu trúc nhiều bài, tiếp tục soạn sau reload; không tự publish. | PASS |
| C-06 | P0 | Editor Course UAT: sửa tiêu đề, mô tả, category, level và thumbnail; lưu/reload. | Metadata còn đúng; ảnh bìa tải được; dữ liệu không chạy sang Course khác. | FAIL |
| C-07 | P1 | Editor: chỉ sửa language, lưu/reload, không lưu các phần khác đang chỉnh. | Language được lưu độc lập; không ghi kèm nội dung chưa lưu ở bước khác. | PASS |
| C-08 | P0 | Editor: bỏ trống các trường bắt buộc hoặc nhập giá trị không hợp lệ; lưu/gửi duyệt. | Báo đúng trường và hướng sửa; không gửi submission hoặc công bố nội dung chưa hợp lệ. | PASS |
| C-09 | P0 | Bài ARTICLE: nhập heading, đoạn văn, danh sách, code và link; lưu rồi preview. | Nội dung/định dạng đúng sau reload; link và code đọc được. | PASS |
| C-10 | P0 | Bài ARTICLE riêng: thử HTML/script như `<script>alert(1)</script>` rồi preview. | Nội dung không thực thi script; không tạo đường dẫn nguy hiểm khi người khác xem. | PASS |
| C-11 | P1 | `[VIDEO]` Bài VIDEO: upload file hợp lệ; chờ xử lý, preview, phát và tua. | Trạng thái xử lý rõ; video phát/tua được và thuộc đúng lesson; thiếu file thì ghi NOT CONFIGURED. | PASS |
| C-12 | P1 | `[VIDEO]` Thử file không phù hợp hoặc ngắt upload rồi dùng thao tác retry hiện có. | Lỗi hiển thị rõ; có thể thử lại; không báo media sẵn sàng khi upload chưa hoàn tất. | PASS |
| C-13 | P1 | `[VIDEO]` Nhập transcript đúng nguồn; lưu, thực hiện bước duyệt hiện có và kiểm tra caption ở bản phát hành phù hợp. | Trạng thái transcript rõ; chỉ caption đã duyệt được dùng; không tự gọi STT chưa cấu hình. | PARTIAL |
| C-14 | P0 | Curriculum: thêm/sửa/sắp xếp chapter và lesson; xóa lesson riêng chưa phát hành; reload. | Thứ tự và nội dung giữ đúng; thao tác xóa không đụng bản đã phát hành hoặc Course khác. | FAIL |
| C-15 | P0 | Draft UAT: đặt Free rồi thử Premium với giá hợp lệ/không hợp lệ; lưu. | Giá/tier lưu đúng, lỗi giá được báo; đổi giá không tạo order hoặc cấp quyền truy cập. | PARTIAL |
| C-16 | P0 | Bước cam kết: điền kết quả học, đối tượng, đầu vào, thời lượng, ngôn ngữ, hỗ trợ; gắn outcome với lesson rồi reload. | Cam kết và liên kết được lưu đúng; phân biệt mapping outcome–lesson với mapping tài nguyên–Item. | PASS |
| C-17 | P1 | Assessment của draft: tạo câu hỏi/lựa chọn/đáp án, ngưỡng đạt và số lượt; lưu và phát hành assessment theo UI. | Policy hợp lệ được lưu, chọn đúng bản assessment; phát hành assessment không tự publish Course/cấp chứng chỉ. | PASS |
| C-18 | P0 | Kiểm tra readiness của draft thiếu bài/ảnh/cam kết/đánh giá; bổ sung từng phần rồi kiểm tra lại. | Liệt kê đúng điều kiện còn thiếu; Premium yêu cầu đánh giá hợp lệ theo contract; chỉ cho gửi khi đủ điều kiện. | PARTIAL |
| C-19 | P0 | Draft ARTICLE miễn phí đã sẵn sàng: bấm gửi duyệt; thử bấm lặp. | Submission gắn đúng Course và snapshot; không sinh nhiều submission đang hiệu lực hoặc tự publish. | PASS |
| C-20 | P0 | Course đang chờ duyệt: thử sửa nội dung bằng editor và tải lại. | Nội dung đã gửi được khóa theo workflow; không âm thầm thay snapshot reviewer đang xem. | PASS |
| C-21 | P0 | Sau khi Admin yêu cầu sửa: mở Course và góp ý. | Hiển thị đúng lý do/trạng thái; mở lại chỉnh sửa khi workflow cho phép. | PASS |
| C-22 | P0 | Sửa theo góp ý C-21, lưu rồi gửi lại. | Reviewer nhận đúng nội dung mới; lịch sử góp ý/bản gửi trước còn; không dùng nhầm approval cũ. | PASS |
| C-23 | P1 | Submission riêng chưa publish: dùng thao tác rút và mở lại editor. | Trạng thái rút đúng; sửa lại theo quyền cho phép; không biến snapshot cũ thành nội dung public. | PASS |
| C-24 | P0 | `[FIXTURE]` Dùng Creator khác mở URL editor/learners của Course UAT không thuộc mình; thử lưu. | Không xem/sửa được dữ liệu quản trị của Course khác; không có thay đổi phía server. | PASS |
| C-25 | P0 | Course UAT đã publish: tạo sửa đổi, preview và so sánh trang public trước khi duyệt lại. | Người đọc vẫn nhận bản đã phát hành; draft mới chỉ ra public sau review/publish đúng luồng. | PASS |
| C-26 | P1 | `[FIXTURE]` Từ UI đề xuất mapping hiện có: chọn Course đã phát hành, section/lesson/resource và Item đích; gửi. | Đề xuất giữ đúng selector và Item; Creator không tự duyệt hoặc làm tài nguyên xuất hiện public. | NOT CONFIGURED |
| C-27 | P1 | `[FIXTURE]` Mapping riêng có góp ý: xem lý do, sửa/gửi lại hoặc rút theo action được phép. | Trạng thái và lý do lưu đúng; không tự cấp/xóa quyền học Premium. | NOT CONFIGURED |
| C-28 | P1 | `/instructor/profile`: với tài khoản UAT riêng, sửa headline/bio/avatar/slug và thử link không hợp lệ; mở hồ sơ public. | Validation đúng; dữ liệu lưu và public khớp; không đổi slug tài khoản demo dùng chung. | FAIL |
| C-29 | P1 | `/instructor/analytics` và `/instructor/courses/<courseId>/learners`: đổi filter hiện có. | Số liệu/danh sách thuộc đúng Course, có empty/error state; không dùng màn trống làm PASS cho dữ liệu chưa có. Phần doanh thu cần Payment. | NOT CONFIGURED |
| C-30 | P1 | `[FIXTURE]` `/instructor/qa`: mở câu hỏi UAT trong Course cho phép Q&A; trả lời, reload. | Đúng thread/Course/account; phản hồi được lưu; không truy cập thread riêng ngoài quyền. | NOT CONFIGURED |
| C-31 | P0 | Cùng Creator mở `/roadmaps` và `/my-roadmaps`; lưu tiến độ/lộ trình riêng. | Vẫn dùng được quyền học trên cùng identity; không thấy tiến độ hoặc ghi chú riêng của người khác. | NOT CONFIGURED |
| C-32 | P1 | Editor: sửa chưa lưu rồi reload; dùng bản khôi phục nếu UI cung cấp; đổi account/Course và kiểm tra lại. | Phân biệt dữ liệu local/server; recovery không ghi đè nhầm hoặc khôi phục dữ liệu của tài khoản/Course khác. | PASS |

## Admin — duyệt nội dung và quản trị

Dùng reviewer độc lập cho quyết định duyệt nội dung; dùng Admin cho publish. Chỉ thao tác các record UAT riêng. Các ca catalog có ghi dữ liệu phải chờ xác định phạm vi draft an toàn.

| ID | Ưu tiên | Điểm bắt đầu và thao tác | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| A-01 | P0 | `/admin`: mở dashboard và các liên kết chỉ số. | Tải đúng dữ liệu; liên kết tới đúng màn; lỗi API không bị trình bày thành số 0 thành công. | FAIL |
| A-02 | P0 | `/admin/users`: tìm user UAT, lọc role/trạng thái, phân trang nếu có, xóa lọc. | Kết quả và empty state đúng; không lẫn role/trạng thái. | FAIL |
| A-03 | P0 | `[FIXTURE]` Khóa user UAT riêng, thử login/truy cập protected bằng phiên của user đó; sau đó mở khóa. | User bị chặn theo trạng thái hiện hành, mở khóa khôi phục quyền hợp lệ; không đổi role hoặc dữ liệu học. | PASS |
| A-04 | P0 | `[FIXTURE]` `/admin/instructor-requests`: duyệt hồ sơ Creator của tài khoản UAT riêng; login lại tài khoản đó. | Cấp quyền Creator cho chính identity đã gửi; lịch sử học vẫn còn; không tạo user thay thế. | PASS |
| A-05 | P0 | `[FIXTURE]` Mở hồ sơ Creator khác; từ chối với lý do rồi xem lại bằng người gửi. | Trạng thái/lý do đúng; không cấp quyền Creator; không làm thay đổi hồ sơ khác. | PASS |
| A-06 | P0 | `/admin/courses`: tìm/lọc Course và đối chiếu metadata, giá, trạng thái với trang public. | Phân biệt catalog và submissions; bản nháp chưa publish không xuất hiện public. | PARTIAL |
| A-07 | P0 | Reviewer mở submission C-19, xem frozen preview. | Xem đúng nội dung đã gửi; preview không ghi progress/enrollment của người học. | PASS |
| A-08 | P0 | Submission sau C-22: xem Nội dung/Thay đổi/Lịch sử. | Diff đúng hai bản liên quan; actor, lý do và thời điểm thuộc đúng Course/submission. | FAIL |
| A-09 | P0 | Reviewer yêu cầu sửa submission UAT với góp ý cụ thể. | Chuyển trạng thái đúng; Creator thấy lý do và được chỉnh sửa theo workflow. | PASS |
| A-10 | P1 | Reviewer từ chối một submission UAT riêng theo action hiện có. | Trạng thái REJECTED/lý do được lưu; không publish hoặc ảnh hưởng submission khác. | PASS |
| A-11 | P0 | Reviewer độc lập duyệt submission hiện tại đã sửa xong. | APPROVED gắn đúng snapshot hiện tại; approval chưa làm Course public. | PASS |
| A-12 | P0 | Với submission chưa APPROVED, thử publish qua action được phép kiểm tra. | Server từ chối; không tạo bản phát hành hoặc thay nội dung public. Nếu UI không có nút, cần kiểm API để xác nhận phía server. | PASS |
| A-13 | P0 | Admin publish đúng submission đã APPROVED ở A-11; mở trang public bằng Guest. | Nội dung public khớp bản đã duyệt; trạng thái/lịch sử publish đúng; không xuất bản Course khác. | PASS |
| A-14 | P0 | Hai cửa sổ reviewer cùng mở một submission; quyết định ở cửa sổ 1, tiếp tục ở cửa sổ 2. | Thao tác stale bị từ chối hoặc yêu cầu tải mới; không duyệt/xuất bản đè trạng thái mới. | PASS |
| A-15 | P1 | Dialog quyết định review: nhập lý do, hủy; sau đó thử lỗi mạng và retry trên record riêng. | Hủy không đổi trạng thái; lỗi không mất lý do và không tạo quyết định trùng. | PASS |
| A-16 | P1 | `[FIXTURE]` `/admin/courses`, khu vực mapping: mở đề xuất C-26; kiểm Item, selector, nguồn và quyền sử dụng; yêu cầu sửa. | Góp ý gửi đúng đề xuất; không đổi nội dung canonical hoặc quyền học. | NOT CONFIGURED |
| A-17 | P0 | `[FIXTURE]` Reviewer xử lý mapping đã sửa: duyệt, kiểm trạng thái và bản public trước publication. | Duyệt mapping không tự publish catalog hoặc cấp quyền Premium; chỉ kiểm public sau khi có publication an toàn. | NOT CONFIGURED |
| A-18 | P0 | `/admin/roadmaps`: xem Roadmap, Item, resources, sources, branch và coverage đang có. | Tham chiếu và phạm vi hiển thị đúng; không nhầm Knowledge cũ với canonical Roadmap hiện tại. | PARTIAL |
| A-19 | P1 | Roadmap workspace: preview/diff/export theo action hiện có; so sánh catalog public trước/sau. | Preview/export không làm thay đổi public; diff phản ánh đúng draft đang xem. | PASS |
| A-20 | P1 | `[FIXTURE]` Draft Roadmap đã được xác định phạm vi: sửa một Item/resource riêng, lưu/reload. | Dữ liệu hợp lệ được lưu; tham chiếu thiếu/sai được báo; bản public chưa đổi trước publication. | NOT CONFIGURED |
| A-21 | P0 | `[FIXTURE]` Reviewer duyệt draft catalog riêng, sau đó editor sửa tiếp draft và thử dùng review cũ. | Review cũ hết hiệu lực khi nội dung đổi; không publish dựa trên approval của nội dung trước. | NOT CONFIGURED |
| A-22 | P0 | `[FIXTURE]` Admin đã biên tập draft catalog thử tự review draft đó. | Từ chối self-review theo policy; cần Admin độc lập không tham gia biên tập. | NOT CONFIGURED |
| A-23 | P0 | Mở cùng Roadmap ở Admin preview và Guest; so sánh nhãn phạm vi, core/free/Creator resources. | Guest phản ánh publication hiện tại; không tự nâng PREVIEW thành SUPPORTED hoặc khóa core theo quyền Premium. | NOT CONFIGURED |
| A-24 | P0 | `[FIXTURE]` `/admin/support`: mở ticket UAT, phản hồi và chuyển trạng thái theo UI; người gửi reload. | Đúng ticket/account, phản hồi và trạng thái được lưu; không lộ ticket riêng người khác. | PASS |
| A-25 | P1 | `/admin/notifications`: tìm notification của thao tác UAT. | Đúng người nhận, nội dung, kênh và trạng thái; bản ghi gửi không được coi là email đã tới inbox. | PARTIAL |
| A-26 | P0 | `/admin/audit-log`: tìm hành động review, khóa user hoặc hỗ trợ vừa thực hiện nếu có audit. | Actor, đối tượng, hành động và thời điểm khớp; không chỉnh sửa/xóa log để làm kết quả đúng. | PASS |
| A-27 | P1 | `/admin/settings` và alias `/admin/system-config`: mở nhóm cấu hình, điều hướng qua lại. | Đọc được cùng nhóm chức năng; không đổi provider, bảo mật, SMTP hoặc payout trong checklist này. | PASS |
| A-28 | P1 | `/admin/categories`: tìm danh mục và đối chiếu lựa chọn trong Course editor. | Danh mục đọc được, tham chiếu hợp lệ; không xóa/đổi tên danh mục đang được Course/version dùng chung sử dụng. | PASS |
| A-29 | P0 | `[FIXTURE]` Với Course riêng đã publish, thực hiện ẩn/archive theo action có sẵn; kiểm public và lịch sử. | Có confirm/lý do; discovery thay đổi đúng; CourseVersion, enrollment, order và lịch sử không bị xóa. | PARTIAL |
| A-30 | P1 | `/admin/technology`: mở danh sách, tìm kiếm/lọc và xem chi tiết theo UI. | Dữ liệu và trạng thái đúng; empty/error state rõ; không sửa dữ liệu dùng chung. | PARTIAL |
| A-31 | P1 | `[FIXTURE]` `/admin/reviews`: tìm review gắn cờ UAT, mở và xử lý bằng action hiện có. | Đúng đối tượng, trạng thái/lý do lưu lại; không xử lý review thật hoặc review không thuộc ca. | NOT CONFIGURED |
| A-32 | P0 | Dùng Creator/Learner mở trực tiếp `/admin/users`, `/admin/courses`, `/admin/support`, `/admin/roadmaps`. | Không xem hoặc thực hiện mutation Admin; không chỉ ẩn menu mà vẫn cho phép API. | PASS |
| A-33 | P0 | Kiểm Admin có role DB/quyền cấu hình hợp lệ; thử dùng tài khoản không được cấp quyền với URL Admin. | Quyền kiểm ở server theo identity thực; không tự nâng quyền bằng client, URL hoặc dữ liệu nhập. Không sửa whitelist tài khoản dùng chung để thử. | PASS |
| A-34 | P1 | Hai cửa sổ cùng xem hồ sơ Creator hoặc ticket UAT; một cửa sổ xử lý, cửa sổ cũ thao tác tiếp. | Trạng thái cuối đúng; không cấp quyền trùng hoặc ghi đè quyết định mới bằng dữ liệu cũ; UI hướng dẫn tải lại khi cần. | PASS |
| A-35 | P1 | Các danh sách Admin có filter/search: mở chi tiết rồi Back, reload, thử không có kết quả. | Bảng và ngữ cảnh tìm kiếm nhất quán với URL được hỗ trợ; có empty state và cách bỏ lọc. Không mặc định mọi query đều được giữ qua login. | PARTIAL |
| A-36 | P0 | Creator tự mở URL submission/review/publish của Course mình; nếu kiểm API, gọi qua Kong bằng token Creator. | Không thể duyệt/xuất bản chỉ bằng quyền Creator; backend từ chối, trạng thái public giữ nguyên. | PASS |

## Luồng nối Creator ↔ Admin

Các ca này dùng lại record UAT từ hai phần trên, không tạo thêm dữ liệu không cần thiết.

| ID | Ưu tiên | Điểm bắt đầu và thao tác | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| X-01 | P0 | Creator tạo ARTICLE Free → submit → reviewer yêu cầu sửa → Creator sửa/gửi lại → reviewer approve → Admin publish → Guest đọc. | Cả vòng hoàn tất trên đúng Course; reason/status/history xuyên suốt; nội dung public đúng snapshot cuối được duyệt. | PASS |
| X-02 | P0 | `[FIXTURE]` User UAT đã có tiến độ học → gửi hồ sơ Creator → Admin duyệt → user login lại, vào Studio và mở lịch sử học. | Một identity giữ cả quyền học và đóng góp; tiến độ/lịch sử không mất. | PARTIAL |
| X-03 | P0 | `[FIXTURE]` Creator đề xuất mapping → reviewer góp ý/duyệt → publication catalog đúng phạm vi → Guest mở Item. | Đúng selector/nội dung; chỉ xuất hiện sau publication; core vẫn miễn phí, Premium giữ kiểm tra quyền. Không publish shared draft để lấp fixture. | NOT CONFIGURED |
| X-04 | P0 | Creator sửa Course UAT đã publish → submit bản mới → reviewer approve → Admin publish → kiểm tra trang public và enrollment cũ nếu có fixture. | Trang public chuyển đúng bản mới; enrollment/evidence cũ vẫn gắn version đã pin, không tự repin. | PARTIAL |
| X-05 | P1 | Creator gửi ticket riêng → Admin trả lời → Creator reload rồi gửi phản hồi tiếp. | Hội thoại đúng account, phản hồi lưu được và hai phía thấy trạng thái nhất quán. | PASS |

## Ca cần cấu hình hoặc dữ liệu riêng

Chạy sau phần P0. Những hàng đọc dữ liệu Payment cần service đó hoạt động; không bật thanh toán thật để tạo dữ liệu test. Các trang lịch sử chỉ kiểm chức năng còn được hỗ trợ, không yêu cầu mở lại khả năng tạo Goal/Pack/Community đã retired.

| ID | Ưu tiên | Điểm bắt đầu và thao tác | Kết quả mong đợi | Kết quả |
|---|---|---|---|---|
| D-01 | P1 | `[PAYMENT]` Creator mở `/instructor/settings`: xem số dư, earnings, capability và lịch sử payout. | Dữ liệu hoặc empty/error state rõ; không nhập ngân hàng thật, tạo payout hoặc suy có doanh thu từ số liệu trống. | DEFERRED |
| D-02 | P1 | `[PAYMENT]` Admin mở `/admin/orders` và chi tiết order development có provenance. | Đúng amount/status/version/history; chỉ đọc, không hoàn tiền hoặc xác nhận giao dịch. | DEFERRED |
| D-03 | P1 | `[PAYMENT]` Admin `/admin/revenue`, Creator `/instructor/analytics`: đổi filter phần doanh thu hiện có. | Tổng/số liệu khớp dữ liệu Payment trong cùng phạm vi lọc; khi service lỗi có báo lỗi phù hợp. | DEFERRED |
| D-04 | P1 | `[PAYMENT]` `/admin/payouts`: xem yêu cầu development đã có và lịch sử. | Đúng trạng thái/đối tượng; không approve/reject/mark paid hay chạy chuyển tiền. | DEFERRED |
| D-05 | P2 | `[FIXTURE]` `/admin/dlq` và alias `/admin/system`: lọc, mở một event development đã biết. | Hiển thị đúng consumer/topic/error/history; không replay/close event dùng chung. Workflow replay cần ca được cấp riêng. | PASS |
| D-06 | P2 | `[FIXTURE]` Creator `/instructor/reviews`, `/instructor/learning-packs`, `/instructor/knowledge-mappings`, `/instructor/certificates`, `/instructor/communities`: kiểm từng màn còn giữ. | Dữ liệu/redirect/thông báo retired đúng theo trang; không tạo mới khả năng đã retired hoặc suy tick Item thành mastery/certificate. Ghi kết quả riêng từng route trong ghi chú. | FAIL |
| D-07 | P2 | `[FIXTURE]` Admin `/admin/knowledge`, `/admin/learning-foundation`, `/admin/learning-path-catalog`, `/admin/community`: mở dữ liệu lịch sử được chỉ rõ. | Xem được dữ liệu/phiên bản hoặc thông báo unavailable đúng thực tế; không tự chuyển đổi/xóa/republish lịch sử. Ghi kết quả riêng từng route. | NOT CONFIGURED |
| D-08 | P1 | Cả hai role: hồ sơ cá nhân/avatar, hộp thông báo và route hỗ trợ đang có; xem lại sau reload. | Chỉ sửa trường hiện được hỗ trợ; avatar/thông báo/ticket đúng tài khoản. Không yêu cầu đổi tên/email, 2FA hoặc theme chưa được triển khai. | PARTIAL |

## Thứ tự chạy đề xuất

1. AC-01 → AC-05: xác nhận tài khoản và phiên.
2. C-01, C-03, C-05 → C-10, C-14 → C-22 và A-06 → A-15: đi hết vòng ARTICLE Free ở X-01.
3. A-32, A-33, A-36, C-24 và các ca khóa/sở hữu dữ liệu có fixture: kiểm phân quyền phía server.
4. C-25 và X-04: sửa nội dung đã phát hành và bảo toàn version cũ.
5. Các ca quản trị user, hồ sơ Creator, support, audit; sau đó video, assessment, mapping, Roadmap draft đã xác định phạm vi.
6. AC-06 → AC-08 và các ca cấu hình/lịch sử đủ điều kiện. Những ca chưa có fixture/cấu hình giữ trạng thái tương ứng, không tự đánh PASS.

## Ghi lỗi và kết quả

Mỗi lỗi ghi: **ID ca | role/email development | URL | ID record UAT | bước tái hiện | kỳ vọng | thực tế | thời điểm | ảnh/video hoặc trace_id | kết quả sau reload**. Không đưa mật khẩu, token, URL database có credential vào ảnh hoặc ghi chú.

Sau lượt test, tổng hợp số `PASS`, `FAIL`, `NOT RUN`, `NOT CONFIGURED`, `DEFERRED` và danh sách lỗi P0. Giữ các failed attempt đã quan sát kể cả khi retry thành công. Dọn/archive đúng các record UAT đã tạo khi không còn cần giữ để tái hiện; không xóa lịch sử dùng chung.

## Kết quả kiểm thử development — 17/10/2026

Tổng hợp 89 hàng: **49 PASS · 8 FAIL · 14 PARTIAL · 0 NOT RUN · 14 NOT CONFIGURED · 4 DEFERRED**. Phát hiện lặp số chương được ghi riêng bên dưới; PARTIAL không được tính là PASS. Những ca authoring PASS dùng fixture đã được duyệt, không thay thế kết quả 403 của tài khoản Creator ổn định.

Đã khởi động web, Docker PostgreSQL/Kafka/Kong/Redis và năm backend Auth/Course/Learning/Media/Notification. Lần kiểm cuối, cả năm backend trả health 200 qua Kong; Payment trả 502 vì chưa đủ cấu hình SePay sandbox. Không đổi cơ chế SePay hoặc tạo giao dịch để vượt giới hạn này.

### Phát hiện cần xử lý

1. **Thiếu fixture tài khoản Creator ổn định:** `creator@nexedu.test` đăng nhập được nhưng không có hồ sơ APPLICATION đã được duyệt. Tạo Course trên UI và API đều trả 403, message `Creator account or credential is not eligible for mutation`. Đây là thiếu điều kiện tài khoản development; service đang áp dụng điều kiện eligibility hiện hành, không phải bằng chứng phải bỏ kiểm tra quyền. `pnpm dev:seed:accounts` đồng bộ user/role/password, không tạo hồ sơ Creator được duyệt. Chưa sửa role/approval của tài khoản ổn định trong lượt test. Các ca authoring PASS phía dưới dùng tài khoản scenario riêng đã qua luồng duyệt hồ sơ.
2. **Lỗi hiển thị lặp số chương:** tạo chương bằng tên `Kiểm thử vòng review` trong editor, rồi xem Admin submission Diff hoặc giáo trình public; hiển thị `Chương 1: Chương 1: Kiểm thử vòng review`. Tái hiện được trên Course riêng. Điểm hiển thị liên quan: `apps/web-client/src/components/admin/creator-submission-review.tsx` và `apps/web-client/src/app/courses/[slug]/page.tsx`. Ảnh local: `tmp/uat-admin-creator/chapter-prefix.png`. Lỗi này chưa sửa, không làm hỏng vòng review/publish đã chạy. C-14/A-08 chỉ được ghi PARTIAL; không coi phần nhãn chương là PASS.
3. **Catalog Roadmap local chưa có nội dung:** kiểm tra mới qua `/course/api/public/roadmaps` trả 200, dataset tồn tại nhưng có **0 Roadmap, 0 Item**. Không áp dụng claim lịch sử “20 PREVIEW” cho database trên máy này. Các ca cần Item/mapping/progress canonical chưa đủ fixture; không tự import/publish catalog để lấp kết quả test.
4. **Registry Knowledge cũ chưa có fixture:** `/admin/knowledge` mở được nhưng hiển thị `Knowledge Node Registry (0)`, revision 0 và hướng nội dung mới sang `/admin/roadmaps`. Regression lịch sử `knowledge-foundation.spec.ts` chờ nút Unit SQL nên timeout; source hiện tại đánh dấu đây là màn tương thích/lịch sử. Chưa có dữ liệu lịch sử để test các route còn lại, vì vậy D-07 là NOT CONFIGURED, không phải lỗi UI.
5. **Creator chưa có Course sở hữu để lọc analytics:** `GET /course/api/instructor/courses` bằng tài khoản `creator@nexedu.test` trả 200 nhưng danh sách có 0 Course. C-29 giữ NOT CONFIGURED cho đến khi có Course UAT riêng; không dùng số liệu rỗng để đánh PASS. Phần doanh thu vẫn thuộc nhóm Payment đã hoãn.
6. **D-06 FAIL — hai alias Creator gây lỗi client:** đăng nhập Creator, mở `/instructor/certificates` hoặc `/instructor/communities`; trang ở lại URL alias và phát sinh `Rendered more hooks than during the previous render`, có màn Application error. Kỳ vọng lần lượt chuyển về `/instructor/courses` và `/support?topic=community`. Tái hiện trong test riêng cho từng alias; lỗi certificates cũng đã xuất hiện ở lượt test kết hợp trước đó. Guest mở certificates bằng MCP về `/login` mà không ghi lỗi console, nên chưa kết luận lỗi xảy ra với mọi actor. Source alias nằm tại `apps/web-client/src/app/(instructor)/instructor/{certificates,communities}/page.tsx`; chưa xác định nguyên nhân gốc hoặc sửa source. Ba entry page reviews/learning-packs/knowledge-mappings vẫn mở được; Pack có thông báo retired. Đây không phải PASS các workflow có dữ liệu lịch sử.
7. **A-01 FAIL — dashboard Admin thiếu recovery khi thống kê không tải được:** sau khi đăng nhập và hydrate phiên, giả lập lỗi transport liên tục cho các server-action POST của `/admin` trong browser test, không ngắt backend hoặc request login. Có 10 action bị ngắt; sau 10 giây vẫn còn 3 nhãn `Đang tải`, không có alert/nút thử lại và browser ghi hai exception `Failed to fetch`. Dashboard và link support đã hoạt động trong baseline bình thường. Source `apps/web-client/src/app/(admin)/admin/page.tsx` có `fetchStats` dùng `Promise.all` nhưng không xử lý rejection. Đây là technical fault-injection evidence trên runtime thật; không claim Neon đang mất kết nối. Fault chỉ sống trong browser context của test.

### Phạm vi đã kiểm

- **Playwright MCP trên web thật:** tạo Course nhiều bài qua form; lưu category/language, mô tả/thumbnail/giá Free; thêm chương và bài ARTICLE; lưu bài, reload, khai báo cam kết và mapping outcome–lesson; kiểm readiness; submit và xác nhận field bị khóa; reviewer độc lập xem preview, yêu cầu sửa; Creator đọc góp ý, sửa bài/gửi lại; reviewer duyệt; Admin khác publish; Guest đọc đúng ARTICLE đã sửa qua reader gắn CourseVersion. Trước publish, Guest GET Course nhận 404; sau publish nhận 200/PUBLISHED. Reader ở 390 px không tràn ngang trong lần đo.
- **Playwright regression hiện hữu, một worker:** 5/5 PASS với tài khoản scenario Creator, Admin và Learner development. Các test: `Step 1 language preserves the saved promise and policy across reload, autosave, and stale writes`; `Creator ARTICLE draft survives refresh, stays frozen through review, then restores after changes or withdrawal`; `Admin accesses Course Submissions Review Queue and Mapping Moderation tabs`; hai ca `Non-admin student` và `Non-instructor student` trong `creator-resource-negative.spec.ts`. Test thực hiện UI login; phần dựng fixture/assertion API trong test vẫn được phân biệt với thao tác UI.
- **Ranh giới quyền qua Kong:** Creator không mở được bốn trang Admin trong A-32; GET Admin users và submissions trả 403; đọc Course của Creator khác trả 404; POST publish bằng Creator trả 403. Không gọi thẳng service để bỏ qua Gateway.
- **Các màn chỉ mới smoke, không phải acceptance toàn bộ chức năng:** `/admin/users`, `/admin/categories`, `/admin/support`, `/admin/notifications`, `/admin/audit-log`, `/admin/technology`, `/admin/reviews`, `/admin/roadmaps`. Ghi PARTIAL khi mới mở được danh sách hoặc tab; chưa coi tìm kiếm, mutation, lịch sử và recovery của cả màn là PASS.
- **Khóa/mở tài khoản và cleanup qua owner API:** account scenario BANNED → login 403; ACTIVE → login 200; khóa lại sau test. Chưa kiểm mọi hành động với access token cũ, nên A-03 vẫn PARTIAL. Course UAT đã archive và đọc lại còn đúng `activeVersionId`; chưa kiểm đầy đủ tất cả enrollment/order invariants của A-29.

### Bổ sung lượt kiểm tra sau khi rà lại phạm vi

- Chạy thêm 8 regression case hiện có, tất cả PASS: `profile-auth-restore.spec.ts`; bốn case trong `studio-entry-access.spec.ts`; ba case an toàn trong `creator-resource-negative.spec.ts` (không chạy case Payment). Kết quả củng cố AC-03 và A-33: guest giữ đúng return intent cho đường dẫn Admin/Creator, Learner không vào được workspace Creator/Admin, Admin đăng nhập vào workspace hợp lệ, và phiên hồ sơ vẫn được khôi phục sau reload.
- A-24 chạy `pre-m6-admin-support-recovery.spec.ts`: Admin UI gửi reply sau khi response bị làm rớt; reload không tạo reply trùng. Learner đọc lại cùng ticket qua API được trạng thái CLOSED và đúng một reply; Creator khác nhận 403. Ghi PARTIAL vì chưa kiểm thao tác reload bằng UI phía người gửi. Ticket development được giữ ở trạng thái CLOSED để truy vết: `f391ed7f-1fa4-4777-8ade-e9ec30ea5693`.
- Regression read-only `nextedu-simplification-consumer.spec.ts` (“Goal/Pack creation is retired…”) PASS: endpoint tạo GoalPlan trả 410 `LEGACY_AUTHORING_RETIRED`; alias `/dashboard/paths` giữ query và chuyển tới `/learning-packs`. Đây là kiểm tra bổ sung ngoài 89 hàng Admin/Creator.
- Lượt chạy đầu của A-24 dừng vì Gateway trả 502 khi Auth chưa listen; lượt tiếp theo trả 400 vì root `.env` thiếu ba biến email E2E. Sau khi Auth lên ổn định và thêm email development chuẩn vào `.env` local (file ignored; không đổi mật khẩu/secret), test chạy lại PASS. Đây là lỗi khởi động/cấu hình test được khắc phục, không tính FAIL của sản phẩm.
- Regression Admin cũ `knowledge-foundation.spec.ts` chạy tới `/admin/knowledge` rồi timeout khi chờ Unit SQL. Snapshot xác nhận registry 0 node và UI điều hướng nội dung mới sang `/admin/roadmaps`; ghi nhận D-07 NOT CONFIGURED như trên, không coi test fixture lịch sử là bằng chứng lỗi sản phẩm hiện hành.
- Tra cứu Creator `/course/api/instructor/courses` bằng identity development trả 200 với 0 Course sở hữu; C-29 được chuyển sang NOT CONFIGURED vì thiếu đối tượng để lọc. Không ghi nhận màn analytics rỗng là PASS.
- Thử thêm một regression lịch sử `pre-m6-product-journey.spec.ts` để kiểm logout. Test dừng trước bước logout vì nó chờ heading `Khám phá` tại `/search`; source hiện tại chuyển `/search` sang `/roadmaps`, nơi heading là `Khám phá Roadmap`. Vì test không tới thao tác logout, AC-04 vẫn NOT RUN; assertion cũ không còn khớp route hiện hành. Lúc chuyển route, browser cũng ghi một React runtime error `Rendered more hooks than during the previous render`; trang Roadmap vẫn render sau khi chuyển xong. Hiện tượng này chưa được khoanh vùng và không được tính PASS.
- Em đã dừng lượt đầu sau khi hoàn tất vòng review/publish chính và một nhóm regression; còn nhiều mục không cần SePay nhưng chưa được chạy. Đây là phần test em chưa làm, không phải mọi mục đều bị môi trường chặn. Những mục NOT CONFIGURED thiếu catalog Roadmap/Item hoặc fixture tương ứng; các mục Payment giữ DEFERRED theo yêu cầu hiện tại.

### Lượt tiếp tục — session và navigation Admin/Creator

- Thêm regression lâu dài [workspace-access-and-navigation.spec.ts](../../tests/e2e/workspace-access-and-navigation.spec.ts), dùng tài khoản development ổn định và normal Playwright config. Bộ 10 scenario có **7 PASS, 3 FAIL** theo lần thực thi mới nhất của từng scenario; ba FAIL là hai alias Creator và dashboard fault recovery. Case dashboard cuối được chạy riêng sau khi sửa cách inject fault và khôi phục backend.
- AC-02 PASS cho cả Admin/Creator: submit rỗng có lỗi theo field, email sai định dạng bị chặn, sai mật khẩu không tạo cookie xác thực. AC-04 PASS cho cả hai role: logout xóa cookie, Back/reload và mở lại workspace đều yêu cầu login. Test này không replay JWT cũ để chứng minh revocation của access token.
- AC-05 PASS: cùng browser context đi Creator → Admin → Creator, reload từng workspace, kiểm sidebar đúng role và email profile đúng actor trước mỗi lần logout. A-27 PASS: Auth config API trả 200, `/admin/settings` → `/admin/system-config` → `/admin/settings` cùng các nhóm cấu hình chỉ đọc; không lưu/thay provider, payout, SMTP hoặc bảo mật.
- Failed attempts của harness được giữ trong lịch sử phiên: đường dẫn `/admin/users` không thuộc allowlist login return intent nên đổi sang `/admin/courses`; không thay contract ứng dụng. Lượt fault đầu có thể ngắt auth restore; lượt ngắt một stats request vẫn nhận được số liệu từ request khác. Chỉ kết luận A-01 FAIL từ lượt cuối ngắt liên tục các stats action sau khi hydrate auth và điều hướng qua sidebar.
- Backend từng dừng trong lượt kiểm lại: log cho thấy Payment thiếu xác nhận sandbox, watcher sau đó gặp lỗi `taskkill ... process not found`, làm Turborepo kết thúc nhóm service. Lượt login timeout trong thời gian này không được tính thành lỗi chức năng dashboard. Đã khởi động Auth/Course/Learning/Media/Notification bằng các package `dev` script hiện có, giữ Web và Docker đang chạy; không đổi cấu hình SePay hoặc source orchestrator.
- Nhóm session/navigation không tạo Course/user/ticket nghiệp vụ mới. Các phiên test được logout; các browser context fault được hủy sau test. Giữ error-context của các FAIL để tái hiện. Source ứng dụng chưa được sửa; regression FAIL giữ nguyên, không skip.

### Bổ sung authoring một video chính

- [creator-single-video-draft.spec.ts](../../tests/e2e/creator-single-video-draft.spec.ts) chạy **1/1 PASS** bằng scenario Creator đã có APPLICATION `approved` từ vòng review trước. Chỉ tạm đưa account scenario từ BANNED sang ACTIVE; giữ approval hiện hữu, không sửa quyền của `creator@nexedu.test`. Kết thúc luôn trả account scenario về BANNED.
- C-04 PASS: chọn “Một video chính”, tạo nội dung Free, sửa metadata/tips, lưu và reload còn đúng; format SINGLE_VIDEO, status DRAFT, chưa có bản public (GET slug 404).
- C-08 PASS trong scenario single-video: title/summary quá ngắn và title trống bị chặn; URL ảnh bìa sai bị từ chối, nội dung đã nhập được giữ; sửa URL rồi lưu thành công. Bấm “Kiểm tra và gửi duyệt” khi chưa có video chính báo blocker và không xuất bản. Đây là bộ input đại diện, không phải exhaustive fuzzing mọi field/editor.
- A-12 PARTIAL: Admin gọi publish không có submission đã được duyệt nhận 403, message yêu cầu approved submission; public vẫn 404. Chưa test publish với ID một submission đang SUBMITTED/REJECTED.
- Course fixture `5b00a32b-e839-4b49-a193-b7bfc207736c` đã được archive qua owner API và read-back trong Course development DB xác nhận ARCHIVED. Không tạo enrollment/order hoặc gọi provider. Test đầu dừng vì locator alert trùng Next route announcer; đã scope đúng main rồi chạy lại PASS, không sửa behavior ứng dụng.
- Hai file regression mới được kiểm TypeScript bằng `tsc --noEmit` (ES2022/NodeNext), exit 0. Tổng các scenario mới trong lượt tiếp tục này: **8 PASS, 3 FAIL**; ba FAIL thuộc hai hàng checklist A-01 và D-06.

### Fixture và thu dọn

- Tài khoản scenario: `uat-ac-1792244418837@nexedu.test`, ID `205d63e9-f899-4949-acc1-38ad2947b091`; đi từ Learner → hồ sơ Creator → Admin duyệt → đăng nhập lại thành CREATOR. Không dùng scenario này làm bằng chứng reviewer chuyên môn hoặc human validation.
- Course UI: `d5434437-0c91-4a02-b129-3bd41f1460f2`; bản phát hành `e6036780-8e33-4958-a9a2-9c3e1687b591`; submission cuối `62ec2f91-2ca9-4506-8d61-89aacc7c19b1`. Kết thúc: Course ARCHIVED, version/history giữ nguyên; tài khoản scenario BANNED. Các draft do regression tạo được chính test archive. Không reset/reseed catalog hay database.
- State xác thực tạm dùng cho MCP đã xóa sau test; không đưa password/token vào checklist hoặc CSV. Các URL record được ghi để truy vết, không hứa record còn mở công khai sau cleanup.
- Lần regression đầu thiếu biến email E2E nên dừng ở cấu hình; đã truyền email tường minh rồi chạy lại. Lần chạy bằng Creator ổn định tái hiện 403 nói trên; sau khi chuyển sang scenario hợp lệ, năm regression chọn lọc PASS. Không xóa failed attempts để trình bày mọi lần chạy đều xanh.

Các kết quả phía trên ghi lại những lượt thực thi trước. Trạng thái hiện tại theo bảng checklist, CSV và phần tiếp tục dưới đây; PARTIAL vẫn chưa được nghiệm thu đầy đủ.

### Lượt tiếp tục — hoàn tất rà soát 89 hàng

Đã xử lý 19 hàng NOT RUN của lượt trước bằng browser/API thật hoặc ghi rõ điều kiện còn thiếu. **0 NOT RUN không có nghĩa là 89 ca đã chạy đầy đủ:** các hàng PARTIAL còn thiếu nhánh kiểm chứng; NOT CONFIGURED thiếu fixture/config phù hợp; bốn hàng SePay tiếp tục DEFERRED theo yêu cầu. Kết quả lấy từ lần thực thi phù hợp mới nhất của từng scenario, không phải một lần chạy toàn bộ suite cùng lúc.

Các regression bổ sung dùng normal Playwright config, Web/Kong/service/database development hiện có, tắt trace/video/screenshot để tránh ghi credential. Không đổi source ứng dụng, không tạo stack/database khác, không giao dịch Payment, không reset catalog để làm test xanh.

| Nhóm lỗi đã xác nhận | Hàng checklist | Cách tái hiện / kết quả thực tế |
|---|---|---|
| Alias Creator bị lỗi React | D-06 | `/instructor/certificates` và `/instructor/communities`: `Rendered more hooks than during the previous render`, không tới đích redirect. Hai điểm lỗi; chưa kết luận chung nguyên nhân. |
| Dashboard Admin không phục hồi stats | A-01 | Sau hydrate auth, ngắt liên tục stats action khi điều hướng sidebar: vẫn loading, không báo lỗi/retry phù hợp. |
| Lặp tiền tố chương | A-08, C-14 | Diff/public hiển thị `Chương 1: Chương 1: ...`; giữ phát hiện của vòng trước. |
| Lưu hồ sơ Creator trả 500 | C-28 | Form hợp lệ nhưng các URL tùy chọn để trống: `Invalid URL` từ `instructor.controller.ts` URL refinement. Không lưu metadata; URL javascript riêng bị từ chối 400 đúng. |
| Không sắp xếp được chương/bài | C-14 | PUT `/chapters/reorder` và `/chapters/:chapterId/lessons/reorder` với resource/revision hợp lệ đều 404. Source khai báo route tham số trước route `reorder`; cần sửa/kiểm lại route resolution. Xóa bài nháp riêng vẫn qua. |
| Bộ lọc Học viên bỏ sót role hiện hành | A-02 | Tạo riêng LEARNER, tìm theo email thấy user; chọn Học viên gửi `role=STUDENT`, owner API không trả user đó. Không dùng hàng cũ chưa tải xong làm PASS. |
| Hàng chờ Creator che lỗi bằng số 0 | C-02 | Abort review-queue server action `[25]`: UI hiển thị `0 bài nộp đang chờ`, không thể hiện chưa xác minh/lỗi/thử lại. Khác với nhánh lỗi danh sách Course đã có thông báo và reload phục hồi. |
| Editor không chịu được draft metadata chưa có promise | C-06 | Metadata-only PUT thành công, `authoringDraft={}`; mở owner editor lỗi `Cannot read properties of undefined (reading 'guidedLearningMinutes')`, main không dùng được. Course `cf20866c-825c-4c72-a114-3e6ba24a6dd9` đã archive sau tái hiện. |

Tám nhóm hiện tượng trên tác động tám hàng FAIL; có **10 điểm lỗi quan sát được** khi tính riêng hai alias và hai endpoint reorder. Đây không phải kết luận có đúng tám root cause độc lập.

- **Review/revision:** hai reviewer page cùng mở một submission; quyết định cũ bị chặn tại UI/API. Fault trước commit giữ dialog/lý do; retry bằng UI ghi đúng một quyết định, replay chính command đó trả kết quả cũ. Submission retry cùng command giữ ID, command khác khi đang active nhận 409. Publish SUBMITTED/REJECTED nhận 409; chưa approved vẫn không public. Bản public cũ giữ nguyên khi sửa draft; duyệt/publish lần sau đổi CourseVersion, frozen content cũ còn trong lịch sử. Preview của version RETIRED trả 404 theo contract public hiện hành, không phải mất version.
- **ARTICLE:** renderer thật hiển thị heading/list/code/link, giữ script/img-onerror/javascript-link dưới dạng text; không có dialog hoặc executable element. Reviewer frozen Preview được kiểm riêng với Learning progress 403 trước/sau để phát hiện cấp enrollment ngoài ý muốn.
- **Video:** file MIME sai bị chặn; abort byte upload không gắn media giả; chọn lại file demo upload thành công. Manual transcript PENDING → APPROVED giữ sau reload; independent review/publish rồi trang public phát, tua và tải caption WEBVTT. Transcript là synthetic fixture cho contract/state/transport, không chứng minh độ chính xác chép lời video demo. Media gắn Course nhận 409 khi xóa để bảo vệ version; giữ theo retention của owner.
- **Assessment:** lưu/reload câu hỏi/lựa chọn/đáp án rồi Publish assessment; policy trong draft là passScore 80, attemptLimit 3; đúng version đó thành PUBLISHED. Course vẫn DRAFT, chưa có active version/public. Policy không có input chỉnh tùy ý trong UI hiện tại.
- **Account/application:** Admin reject bằng UI, người gửi thấy lý do tại vùng trạng thái; cửa sổ stale không approve đè. Dialog Enter/Tab/Shift+Tab/Escape và focus return qua. BANNED chặn JWT đang có và login 403, ACTIVE cho login lại; cuối cùng BANNED. Cả Admin/Creator kiểm profile identity/reload, sidebar bằng bàn phím, notification popup Escape/focus return và route hỗ trợ đúng role. MCP kiểm thứ tự Tab/Shift+Tab Email → Quên mật khẩu → Password. Không đánh đồng với accessibility audit đầy đủ.
- **Support/operations:** Creator tạo ticket qua UI, Admin trả lời, Creator reload/gửi tiếp, Admin reload thấy đúng hai phản hồi; đóng ticket UAT sau test. Đối chiếu audit rejection với application/reviewedBy; đọc notification history, không claim email đến inbox. Roadmap draft export/diff không đổi public catalog; DLQ có 10 event, đọc/filter/detail qua cả hai alias, không replay/close event dùng chung.

### Điều kiện còn thiếu và giới hạn của lượt chạy

- Các hàng PARTIAL nêu rõ nhánh chưa xong trong CSV: responsive/native zoom đầy đủ; filter/metadata/editor bị ảnh hưởng C-06; readiness Premium và mapping assessment; transcript accuracy; catalog/roadmap có dữ liệu; notification recipient/channel cụ thể; archive có enrollment/order; Tech News và Back/filter continuity; lịch sử học qua nâng quyền/republish; avatar replacement. Không tự nâng PARTIAL thành PASS từ kiểm tra source hoặc màn trống.
- Q&A trả lời cần Course hỗ trợ Q&A và learner enrollment đã pin. Entry và POST không ghi danh 403 đã kiểm; không tạo enrollment giả để vượt owner Payment đang hoãn. Moderation review cần review UAT của learner được ghi danh; không sửa review lịch sử dùng chung. Hai hàng C-30/A-31 ghi NOT CONFIGURED cho nhánh tương tác tương ứng.
- Public Roadmap/Item và admin dataset đều trống tại thời điểm đọc. Export/diff trống có evidence riêng; không chứng minh mapping/progress trên graph có dữ liệu. SePay/SMTP và actual provider settlement không được nghiệm thu trong lượt này.
- Một số lần chạy dừng ở locator/contract cũ hoặc fixture, được sửa harness rồi kiểm lại; không cộng thành lỗi sản phẩm. Ví dụ: resource preview phải dùng LessonVersion ID; public preview RETIRED đúng là 404; API stale application đã xử lý trả 400, không phải 409; published assessment reference không expose passScore/attemptLimit nên kiểm policy từ authoring version và đối chiếu ID sau publish. Bộ lọc/focus dùng response hoặc trạng thái đã tải xong, tránh PASS do hàng cũ còn trên màn hình.
- Gateway từng trả 502 trong lượt revision, kể cả cleanup. Đã archive riêng Course `f5d1d6d1-7aa6-4f7f-bea8-5e71077c100c` qua owner API sau khi gateway phục hồi. Lỗi môi trường này không được tính thành lỗi review/publish mới.

### Runtime và thu dọn bổ sung

- Bổ sung local Media ENV: COURSE_SERVICE_URL 3002, LEARNING_SERVICE_URL 3006, AUTH_SERVICE_URL 3001; sửa Notification AUTH_SERVICE_URL từ cổng 3101 sang 3001. Chỉ restart hai package dev script tương ứng; không sửa secret/provider/SePay. Sau sửa, private notification API và media upload qua được. Đây là hai nhóm cấu hình development đã xử lý, không cộng vào tám hàng FAIL source.
- Fixture Auth cũ và category trước đó không còn tìm thấy khi kiểm lại giữa các lượt; không xác định nguyên nhân từ evidence hiện có. Tạo fixture mới qua register → APPLICATION → Admin approve và thêm category UAT qua owner API khi catalog category trống. Không tái tạo database hoặc phục hồi lịch sử bằng suy luận.
- Fixture mới: user `8dfe6baf-8431-4f4d-8496-b5f4b5269e80`, application `ec3bea43-58cd-42d9-a39b-eb3c84c42cd0`; cuối lượt trả BANNED. Các account rejection/filter/isolation riêng cũng BANNED; Course do test tạo được archive, ticket task-owned CLOSED. Giữ audit/notification/version/media theo retention của owner; category development giữ vì đã được các version tham chiếu.
- Kiểm tra thu dọn cuối phát hiện một draft isolation/account còn sót sau lượt bị ngắt: xác minh tên/email/ownership rồi archive Course `03450960-3cd3-48a9-b6da-113976eebd75` và BANNED user `eb0a3847-d50c-4700-a707-5eb61bfb92fb`, cả hai owner API trả 200. Lượt revision cuối chạy riêng PASS, cleanup thành công; không lấy lượt 502 trước đó làm technical PASS.
- Các regression mới được kiểm TypeScript ES2022/NodeNext. Test FAIL được giữ nguyên, không skip hoặc sửa assertion thành PASS cho behavior sai. Không commit/push; runtime development tiếp tục chạy cho người dùng.
