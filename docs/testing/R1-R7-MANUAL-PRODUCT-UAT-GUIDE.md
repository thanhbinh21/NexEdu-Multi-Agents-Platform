# Hướng dẫn UAT sản phẩm thủ công R1–R7

> Checklist cho development UAT tại `http://localhost:3000`. Chỉ đánh dấu PASS sau khi quan sát kết quả trên màn hình và tải lại để xác nhận dữ liệu còn được lưu. Ghi FAIL khi lỗi tái hiện được, NOT CONFIGURED khi thiếu cấu hình/fixture, NOT RUN khi chưa thử. Kết quả kỹ thuật không chứng minh hiệu quả học tập, độ hữu ích, năng lực vận hành reviewer hay willingness-to-pay; các mục đó vẫn là **HUMAN VALIDATION PENDING**.

**Sẵn sàng UAT có giới hạn:** bắt đầu với Guest, đăng nhập email, Roadmap/Item, Learner, My Roadmap và vòng ARTICLE riêng qua Creator → Reviewer → Admin. Các ca thiếu fixture hoặc đang hoãn được chỉ rõ trong bảng Outstanding Issues; chưa thể hoàn tất toàn bộ checklist bằng bộ demo hiện tại. Guide có 141 ca thực hành, tất cả chờ bạn đánh dấu.

## Tài khoản và cách chạy

Dùng bốn tài khoản development ổn định dưới đây với mật khẩu dễ nhớ đã thống nhất, tương ứng giá trị `NEXEDU_DEMO_PASSWORD` trong root `.env` local. Đăng nhập thủ công dùng email và mật khẩu đã lưu trong Auth DB; không cần bật E2E hoặc chạy seed trước mỗi lần đăng nhập. `pnpm dev:seed:accounts` là công cụ đồng bộ dành cho development, không phải bước UAT. Không ghi mật khẩu hoặc token vào guide hay ảnh chụp. Dùng tài khoản hoặc bản nháp riêng của ca UAT khi cần sửa dữ liệu.

| Vai trò | Tên hiển thị | Email |
|---|---|---|
| Học viên | Nguyễn Minh Anh | `learner@nexedu.test` |
| Creator | Trần Hoàng Nam | `creator@nexedu.test` |
| Admin | Lê Thu Hà | `admin@nexedu.test` |
| Reviewer độc lập | Phạm Quang Huy | `knowledge-reviewer@nexedu.test` |

1. Mở `http://localhost:3000` bằng cửa sổ Guest. Đăng nhập lần lượt từng tài khoản; đăng xuất trước khi đổi người dùng.
2. Ví dụ đường dẫn đăng nhập quay về tab Bảo mật: `/login?returnTo=%2Fprofile%3Ftab%3Dsecurity`.
3. Reviewer độc lập là tài khoản Admin thứ hai, không phải vai trò đăng nhập riêng. Dùng tài khoản này để duyệt nội dung do Creator gửi.
4. Chỉ thử dữ liệu/route được ghi là đã có fixture. Không sửa Roadmap dùng chung, không publish nội dung ngoài ca được cấp, không refund, không gửi payout và không gọi provider thanh toán thật.

Google OAuth hiện có cấu hình Auth; callback cần kiểm thủ công nếu bạn muốn dùng Google cho tài khoản UAT riêng. Giữ cơ chế liên kết hiện có và không liên kết Google vào bốn tài khoản dùng chung. Email gửi reset mật khẩu đã **DEFERRED** theo yêu cầu của bạn: không chờ inbox hoặc chấm gửi mail PASS. Có thể kiểm thông báo chung của form quên mật khẩu và link reset không hợp lệ.

Catalog hiện có **20 Roadmap PREVIEW**. Có thể đọc, lưu tiến độ và tạo My Roadmap; không cần chờ nhãn SUPPORTED để thử các flow này. Những mục DRAFT trong Admin không được mặc định xuất bản. Ghi NOT RUN khi bỏ qua một ca; ghi “THIẾU DỮ LIỆU UAT” khi cần bản ghi chưa được cung cấp. Không coi hai trạng thái đó là PASS.

**Cách hiểu trạng thái:** chức năng đang hỗ trợ có checklist bên dưới; **RETIRED** nghĩa là đã dừng tạo mới nhưng còn giữ lịch sử; **NOT CONFIGURED** là thiếu cấu hình hoặc dữ liệu để thử; **DEFERRED** là chủ động hoãn ngoài lượt này. **CourseVersion** là bản nội dung đã phát hành; **entitlement** là quyền truy cập Course. Quyền hoặc đơn hàng synthetic chỉ là dữ liệu development, không phải thanh toán thật.

## Điểm bắt đầu bằng dữ liệu có sẵn

| Nội dung | Mở ở đâu | Dùng cho ca nào |
|---|---|---|
| Roadmap Backend | `/roadmaps/backend` | Guest graph/list, chọn nhánh, Learner progress/notes/skip và clone My Roadmap. Trạng thái PREVIEW. |
| Item HTTP và API | `/roadmaps/backend/items/http-api-fundamentals` | Đọc core và tài nguyên miễn phí, lưu tiến độ/ghi chú, quay lại Roadmap. |
| Item Danh tính phiên và quyền trên API | `/roadmaps/backend/items/backend-api-security` | Đọc kiến thức API, thử cùng Item khi chuyển ngữ cảnh/lộ trình. |
| Hồ sơ Trần Hoàng Nam | `/instructors/tran-hoang-nam` | Hồ sơ Creator công khai; vào `/instructor/profile` bằng Creator để đối chiếu. |
| Course miễn phí: HTTP và API | `/courses/http-v-api-c-mt-request-t-trnh-duyt` | Giới thiệu, ảnh bìa, giá miễn phí và ghi danh. Learner demo đã ghi danh bản 1. |
| Bài đọc miễn phí | `/courses/http-v-api-c-mt-request-t-trnh-duyt/resources/4fe3bd68-1d2e-4817-b491-9298bac528dd?lessonId=bd198435-a586-435c-a51a-ef8ca2e4f46b&returnTo=%2Froadmaps%2Fbackend` | Guest đọc bài, thử quay lại Backend; đây là ARTICLE, không có video/phụ đề. |
| My Roadmap của Minh Anh | `/my-roadmaps/f1d9921a-ad7f-4c85-8bc2-03192a5626ce` bằng Learner | Bản clone Backend để mở/đọc; dùng bản riêng tạo ở M-01/M-02 cho ca archive hoặc chỉnh sửa nhiều bước. |
| Course Premium: Thiết kế API | `/courses/thit-k-api-c-kim-tra-quyn-v-x-l-li` | Giới thiệu, ảnh bìa, giá 149.000đ và nội dung khóa. Guest/Learner demo chưa có quyền Premium; dừng trước tạo giao dịch. |
| File video tự tạo | `/demo/media/http-request-overview.mp4` — file local `apps/web-client/public/demo/media/http-request-overview.mp4` | Tải file hoặc chọn file local để upload vào bản nháp VIDEO riêng ở C-02/C-05; thử phát/tua/xử lý upload. Video 20 giây, 4 slide giải thích request HTTP, không có âm thanh. |

Ảnh đại diện và thumbnail trong bộ demo được tự tạo cho NexEdu, không dùng ảnh Pinterest hoặc ảnh chưa rõ quyền sử dụng. Hai Course đều là bài viết tiếng Việt có nguồn học thêm; Course miễn phí là bản 1, Course Premium có bản 1 cùng bài kiểm tra hoàn thành đã phát hành. Chưa có quyền Premium cho Learner demo. Các ca sửa/publish nội dung dùng Course riêng do bạn tạo trong C-01/C-02; không sửa Course demo dùng chung.

Video cũng được tự tạo cho NexEdu bằng nội dung và slide gốc trong phiên này; dùng được cho development UAT. Đây là video im lặng, **không có transcript lời nói hoặc caption VERBATIM**. Không nhập chữ trên slide rồi đánh dấu đó là lời nói đã được duyệt. Ca caption/transcript cần video có lời và bản chép đúng nguồn; file MP4 này chỉ phục vụ upload, xử lý media và phát/tua trong bản nháp riêng.

## Guest — tìm và đọc nội dung

### G-01. Trang chủ và danh sách Roadmap

- **Bắt đầu:** mở `/` khi đã đăng xuất.
- **Thao tác:** xem giới thiệu rồi mở danh sách Roadmap.
- **Kỳ vọng:** giới thiệu mô hình học theo Roadmap; link mở `/roadmaps`. Nhãn trạng thái khớp với card đang hiển thị; không suy ra phạm vi hỗ trợ từ số card.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### G-02. Tìm và lọc Roadmap

- **Bắt đầu:** `/roadmaps`.
- **Thao tác:** tìm `Backend`, `Java`, `SQL` hoặc `Git`; thử lọc Role và Skill; xóa bộ lọc.
- **Kỳ vọng:** kết quả khớp từ khóa/loại Roadmap; tìm kiếm và lọc được giữ trên địa chỉ trang; nhãn “Bản xem trước” hoặc “Đã hỗ trợ” giữ nguyên như card đang hiển thị.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### G-03. Sơ đồ, danh sách và nội dung Item

- **Bắt đầu:** chọn một Roadmap từ `/roadmaps`.
- **Thao tác:** xem sơ đồ, chuyển sang dạng danh sách, mở một nhánh, chọn Item rồi dùng quay lại/tiến tới của trình duyệt.
- **Kỳ vọng:** sơ đồ và danh sách thể hiện cùng nội dung; đọc được Item khi chưa chọn nhánh; quay lại đưa tới đúng Roadmap. Link mở toàn trang của Item cũng đọc được khi Guest.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### G-04. Nội dung miễn phí và tài nguyên Creator

- **Bắt đầu:** mở một Item có nội dung miễn phí.
- **Thao tác:** đọc nội dung chính; mở tài nguyên miễn phí; nếu Item có tài nguyên Creator đã xuất bản thì mở tài nguyên đó.
- **Kỳ vọng:** nội dung miễn phí đọc được khi chưa đăng nhập. Tài nguyên Creator chỉ hiện nếu đã duyệt và xuất bản; thiếu đúng fixture thì ghi NOT CONFIGURED, không thay bằng dữ liệu khác.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### G-05. Catalog Course và hồ sơ Creator công khai

| Feature | Điểm bắt đầu → thao tác | Kết quả mong đợi | Kết quả và ghi chú |
|---|---|---|---|
| Course discovery | `/courses` → tìm Course demo, thử bộ lọc đang hiển thị, mở card và quay lại. | Giá/ảnh/Creator đúng; giữ ngữ cảnh tìm kiếm; bản nháp không xuất hiện. | [ ] PASS [ ] FAIL — ______ |
| Creator discovery | `/instructors` → tìm Trần Hoàng Nam → mở hồ sơ và Course đã public. | Tên, avatar, giới thiệu và Course khớp; quay lại đúng danh sách. | [ ] PASS [ ] FAIL — ______ |
| Không có kết quả | Tìm một từ khóa không khớp trong hai catalog. | Có màn hình trống và cách xóa lọc; không hiện card lỗi/ảnh hỏng. | [ ] PASS [ ] FAIL — ______ |

### G-06. Điều hướng sơ đồ và reader

| Feature | Điểm bắt đầu → thao tác | Kết quả mong đợi | Kết quả và ghi chú |
|---|---|---|---|
| Zoom/pan và quan hệ | Roadmap dạng sơ đồ → phóng to/thu nhỏ, kéo vùng xem; chọn một Item và xem liên kết/chú giải. | Vẫn tìm/mở được Item; quan hệ tiên quyết/khuyến nghị dễ phân biệt, không khóa quyền đọc. | [ ] PASS [ ] FAIL — ______ |
| Filter Importance | Thử bộ lọc mức độ quan trọng đang có, rồi bỏ lọc và chuyển dạng danh sách. | Chỉ đổi cách hiển thị; không mất Item hoặc sửa progress/lựa chọn. | [ ] PASS [ ] FAIL — ______ |
| Drawer/full page | Mở Item → cuộn nội dung → đóng bằng Escape; mở toàn trang → quay về Roadmap. | Focus trở lại Item đã chọn, đúng URL/ngữ cảnh; reader có breadcrumb/nguồn/link đọc được. | [ ] PASS [ ] FAIL — ______ |

## Tài khoản, đăng nhập và hồ sơ

### L-01. Đăng ký bằng email

- **Bắt đầu:** `/register` bằng email disposable chưa dùng.
- **Thao tác:** thử email sai định dạng, mật khẩu không đạt yêu cầu và xác nhận mật khẩu không khớp; sau đó gửi đăng ký hợp lệ một lần.
- **Kỳ vọng:** từng lỗi được báo cạnh trường nhập; đăng ký hợp lệ tạo tài khoản Học viên và mở trang phù hợp. Không đăng ký lại email của tài khoản ổn định.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### L-02. Đăng ký bằng email đã tồn tại

- **Bắt đầu:** `/register`.
- **Thao tác:** nhập email một tài khoản development đã có.
- **Kỳ vọng:** không tạo tài khoản thứ hai; thông báo chỉ dẫn người dùng đăng nhập hoặc thử email khác. Không đổi thông tin tài khoản sẵn có.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### L-03. Đăng nhập thành công và quay lại đúng trang

- **Bắt đầu:** mở `/login?returnTo=%2Fprofile%3Ftab%3Dsecurity` khi đã đăng xuất.
- **Thao tác:** đăng nhập bằng tài khoản development.
- **Kỳ vọng:** sau đăng nhập mở `/profile?tab=security`; tab Bảo mật được chọn. Chỉ quay về đường dẫn trong NexEdu.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### L-04. Đăng nhập với mật khẩu sai

- **Bắt đầu:** `/login`.
- **Thao tác:** nhập email development đúng và mật khẩu sai một lần.
- **Kỳ vọng:** không đăng nhập; có thông báo rõ và form còn dùng được để thử lại. Không gửi lặp nhiều lần làm khóa tài khoản.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### L-05. Bắt đầu đăng nhập Google

- **Bắt đầu:** `/login`.
- **Thao tác:** kiểm tra trạng thái nút Google; nếu sẵn sàng, bấm một lần.
- **Kỳ vọng:** nút cho biết đang chuyển tới Google hoặc nêu rõ chưa sẵn sàng; bấm lặp không tạo nhiều luồng. Nếu capability báo chưa sẵn sàng, ghi NOT CONFIGURED.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### L-06. Hoàn tất đăng nhập Google

- **Bắt đầu:** sau L-05, chỉ khi có development Google identity được phép.
- **Thao tác:** hoàn tất xác thực Google rồi quay về NexEdu.
- **Kỳ vọng:** vào đúng tài khoản và trang quay lại đã chọn; hủy/lỗi xác thực có thông báo và vẫn cho dùng email. Chỉ dùng Google cho tài khoản UAT riêng nếu bạn chọn thực hiện ca này; không đổi identity của bộ tài khoản dùng chung.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### L-07. Quên mật khẩu — phản hồi trên màn hình

- **Bắt đầu:** `/forgot-password`.
- **Thao tác:** gửi email hợp lệ; có thể thử một địa chỉ không đăng ký.
- **Kỳ vọng:** thông báo không tiết lộ email có tài khoản hay không. Gửi email hướng dẫn đặt lại đang **DEFERRED**; không chờ inbox và không đánh dấu gửi mail là PASS.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### L-08. Link đặt lại thiếu hoặc sai token

- **Bắt đầu:** mở `/reset-password` không có token hợp lệ.
- **Thao tác:** thử gửi form nếu trang cho phép.
- **Kỳ vọng:** trang báo link không hợp lệ/hết hạn và không đổi mật khẩu. Đặt lại bằng link hợp lệ chờ cấu hình gửi email; không đổi mật khẩu bộ tài khoản dùng chung.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### L-09. Hồ sơ cá nhân và bảo mật

- **Bắt đầu:** đăng nhập Học viên; mở `/profile`.
- **Thao tác:** xem Hồ sơ cá nhân và Bảo mật & Mật khẩu; xem vai trò; thử tab Thông báo và Tùy chọn hiển thị; đăng xuất rồi mở lại `/profile`.
- **Kỳ vọng:** tên/email chỉ đọc; ảnh đại diện cập nhật được trên tài khoản disposable và còn sau khi tải lại. Đổi mật khẩu ngay trong tab và xác thực hai lớp chưa hỗ trợ; trang nêu rõ giới hạn. Tùy chọn giao diện cũ chỉ hiển thị trạng thái đã lưu, chưa đổi giao diện; không kỳ vọng dark mode. Sau đăng xuất, `/profile` yêu cầu đăng nhập.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### L-10. Hộp thông báo

- **Bắt đầu:** `/profile?tab=notifications` bằng tài khoản có thông báo development chưa đọc.
- **Thao tác:** xem Tất cả/Chưa đọc; mở một thông báo chưa đọc hoặc chọn “Đánh dấu tất cả đã đọc”; tải lại trang.
- **Kỳ vọng:** danh sách và trạng thái đọc được lưu; khi tải danh sách lỗi có nút thử lại. Nếu chưa có thông báo phù hợp, kiểm tra màn hình trống và ghi NOT CONFIGURED cho phần đánh dấu đã đọc.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### L-11. Gửi hồ sơ Creator bằng cùng tài khoản

- **Bắt đầu:** đăng nhập Học viên disposable; mở `/creator/apply`.
- **Thao tác:** điền hồ sơ thử nghiệm và gửi một lần; xem lại trạng thái yêu cầu trong trang cá nhân.
- **Kỳ vọng:** yêu cầu thuộc tài khoản hiện tại; tài khoản vẫn giữ quyền Học viên trong lúc chờ duyệt. Không tạo identity Creator thứ hai để thay cho yêu cầu này.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

## Học tập và My Roadmap

### L-12. Lưu tiến độ, ghi chú và nhánh

- **Bắt đầu:** đăng nhập Học viên; mở một Item trong Roadmap.
- **Thao tác:** lần lượt chọn “Đang học”, “Đã ôn”, “Đã hoàn thành”; ghi ghi chú riêng; chọn một nhánh nếu có; tải lại trang.
- **Kỳ vọng:** trạng thái, ghi chú và lựa chọn còn sau tải lại, chỉ thuộc người dùng đang đăng nhập. Bỏ qua Item không tự biến thành đã hoàn thành.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### L-13. Tiếp tục học

- **Bắt đầu:** sau L-12, mở Dashboard hoặc Trang chủ.
- **Thao tác:** chọn tiếp tục học; quay về trang chủ rồi mở lại Dashboard.
- **Kỳ vọng:** đường dẫn đưa tới vị trí học gần nhất còn hợp lệ; nếu lịch sử không tải được, có thông báo và nút thử lại.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### L-14. Tiến độ dùng chung, skip và riêng tư

| Feature | Điểm bắt đầu → thao tác | Kết quả mong đợi | Kết quả và ghi chú |
|---|---|---|---|
| Cùng Item ở hai Roadmap | Mở cùng một Item trong hai Roadmap; lưu “Đang học” ở một nơi rồi mở nơi còn lại. | Trạng thái kiến thức được dùng chung; cấu trúc Roadmap không thay đổi. | [ ] PASS [ ] FAIL — ______ |
| Skip theo lộ trình | Đánh dấu bỏ qua một Item; mở Item đó ở Roadmap khác. | Skip chỉ thuộc lộ trình đang dùng, không tự ghi “Đã hoàn thành” ở nơi khác. | [ ] PASS [ ] FAIL — ______ |
| Chuyển lựa chọn | Chọn một nhánh, học một Item, đổi sang nhánh khác rồi quay lại. | Lựa chọn mới được lưu; tiến độ cũ vẫn còn. Không chọn nhánh vẫn đọc được core. | [ ] PASS [ ] FAIL — ______ |
| Phần trăm tiến độ | Mở Roadmap chưa chọn đủ nhánh hoặc My Roadmap trống. | Không báo hoàn tất giả; phần cần chọn và bước tiếp theo được nêu rõ. | [ ] PASS [ ] FAIL — ______ |
| Ghi chú riêng | Lưu ghi chú ở Item, logout rồi mở cùng Item bằng Creator. | Creator không thấy ghi chú của Học viên; đăng nhập lại Học viên vẫn thấy đúng ghi chú. | [ ] PASS [ ] FAIL — ______ |
| Hai tab/lỗi lưu | Sửa cùng ghi chú ở hai tab, lưu lần lượt; nếu lỗi mạng, dùng nút thử lại. | Không mất âm thầm bản đã lưu; nội dung chưa lưu được giữ để xử lý. | [ ] PASS [ ] FAIL — ______ |
| Dashboard và lịch sử | `/dashboard` → xem các Roadmap đã học, vị trí gần nhất; mở `/dashboard/activity` nếu có link lịch sử. | Mỗi người thấy lịch sử của mình; empty state có hành động tiếp theo. | [ ] PASS [ ] FAIL — ______ |
| Logout và đổi người | Logout Học viên, login Creator, sau đó login lại Học viên. | Menu/role/history đổi theo người hiện tại; không hiện dữ liệu riêng của người trước. | [ ] PASS [ ] FAIL — ______ |

### M-01. Tạo My Roadmap trống

- **Bắt đầu:** `/my-roadmaps`.
- **Thao tác:** tạo lộ trình; thêm nhóm và Item có sẵn; lưu rồi tải lại trang.
- **Kỳ vọng:** lộ trình chỉ thuộc tài khoản hiện tại; tiêu đề, nhóm, Item và thứ tự được giữ. Nội dung Item dùng chung không bị sửa.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### M-02. Tùy chỉnh từ Roadmap có sẵn

- **Bắt đầu:** mở một Roadmap chuẩn.
- **Thao tác:** chọn “Tùy chỉnh roadmap này”; xem trước, lưu rồi chuyển Item sang nhóm khác.
- **Kỳ vọng:** thay đổi chỉ nằm trong My Roadmap; Roadmap chuẩn vẫn giữ nguyên.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### M-03. Mục riêng và thứ tự

- **Bắt đầu:** mở My Roadmap do M-01/M-02 tạo.
- **Thao tác:** thêm mục riêng có link HTTPS development; đổi thứ tự; bỏ một Item khỏi lộ trình; tải lại.
- **Kỳ vọng:** link và mục riêng còn sau khi tải lại; bỏ khỏi lộ trình không xóa Item chuẩn hay tiến độ. Link tự thêm không được ghi như tài nguyên đã được NexEdu duyệt.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### M-04. Lưu thay đổi từ hai tab

- **Bắt đầu:** mở cùng một My Roadmap trong hai tab.
- **Thao tác:** đổi cùng một nội dung ở tab A và B; lưu A trước rồi lưu B.
- **Kỳ vọng:** tab B báo có thay đổi mới; không âm thầm xóa nội dung đã lưu ở A. Tải lại hoặc giải quyết theo lựa chọn trên màn hình để xem kết quả cuối.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### M-05. Lưu trữ và khôi phục My Roadmap

- **Bắt đầu:** dùng My Roadmap tạo bởi M-01/M-02.
- **Thao tác:** lưu trữ, mở danh sách đã lưu trữ, khôi phục rồi tải lại trang.
- **Kỳ vọng:** lộ trình rời danh sách đang dùng rồi xuất hiện lại khi khôi phục; nội dung và tiến độ không mất.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### M-06. Mở tài nguyên Creator từ Item

- **Bắt đầu:** chọn Item có tài nguyên Creator đã xuất bản.
- **Thao tác:** mở tài nguyên; chọn nó vào My Roadmap nếu có nút; tải lại và mở lại.
- **Kỳ vọng:** đúng tài nguyên đã chọn và màn hình nêu rõ trạng thái truy cập. Thiếu tài nguyên xuất bản tương ứng thì ghi NOT CONFIGURED.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### M-07. Chỉnh sửa và khôi phục chi tiết

| Feature | Điểm bắt đầu → thao tác | Kết quả mong đợi | Kết quả và ghi chú |
|---|---|---|---|
| Tìm Item ngoài template | My Roadmap → thêm Item từ Roadmap khác. | Item được thêm đúng nhóm, không tạo bản sao kiến thức/progress. | [ ] PASS [ ] FAIL — ______ |
| Đổi tên/mô tả/nhóm | Chỉnh tên, mô tả, ghi chú nhóm; thêm/xóa nhóm riêng rồi lưu. | Dữ liệu còn sau reload; nội dung chuẩn không bị sửa. | [ ] PASS [ ] FAIL — ______ |
| Bỏ và thêm lại Item | Bỏ một Item đã học, lưu rồi thêm lại Item đó. | Tiến độ kiến thức vẫn còn; cấu trúc mới lưu đúng. | [ ] PASS [ ] FAIL — ______ |
| Sắp xếp và Undo | Đổi thứ tự Item/nhóm, thử nút bàn phím lên/xuống; Undo trước lưu. | Thứ tự theo lựa chọn của bạn; Undo khôi phục chỉnh sửa local. | [ ] PASS [ ] FAIL — ______ |
| Cảnh báo prerequisite | Đưa một Item về trước kiến thức nền rồi lưu. | Có cảnh báo dễ hiểu khi phù hợp; thứ tự không bị tự sửa lại. | [ ] PASS [ ] FAIL — ______ |
| Quan hệ giữa các mục | Bản riêng → thêm quan hệ tiên quyết hoặc khuyến nghị giữa hai mục, nhập lý do → lưu/reload → bỏ quan hệ đó. | Quan hệ và lý do hiển thị đúng; bỏ quan hệ không xóa Item hay progress, không sửa Roadmap chuẩn. | [ ] PASS [ ] FAIL — ______ |
| Reader và Continue | Mở Item từ My Roadmap, lưu tiến độ, quay lại và chọn Continue. | Giữ đúng lộ trình riêng, Item và vị trí đang học. | [ ] PASS [ ] FAIL — ______ |
| Chọn/bỏ tài nguyên Creator | Lưu một tài nguyên đã public vào My Roadmap, reload, mở lại rồi bỏ lựa chọn. | Đúng tài nguyên còn được chọn; bỏ chọn không xóa core hay cấu trúc. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Tài nguyên không còn public | Nếu có bản ghi đã bị rút, mở selection cũ rồi bỏ lựa chọn đó. | Báo không còn khả dụng; vẫn xóa lựa chọn được, không mất phần khác của roadmap. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Quyền sở hữu | Copy URL My Roadmap của Học viên; logout và mở bằng Creator. | Không đọc/sửa được dữ liệu riêng của Học viên. | [ ] PASS [ ] FAIL — ______ |
| Chuyển lịch sử cũ | Nếu tài khoản có lộ trình legacy, mở chức năng chuyển sang My Roadmap → preview → hủy hoặc xác nhận. | Preview rõ mục được chuyển; hủy không đổi dữ liệu; lịch sử cũ vẫn được giữ. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |

Khi thử offline hoặc xung đột, dùng bản nháp UAT riêng; bật lại mạng sau ca. Không yêu cầu đóng service hoặc sửa DB để thử giao diện.

## Creator — tạo và gửi nội dung

Hai cách tạo Course đang hỗ trợ là **Một video chính** và **Khóa học nhiều bài**. Bài trong Course có thể là **ARTICLE (bài viết)** hoặc **VIDEO**. Mapping có thể chọn section, lesson hoặc resource do Course cung cấp; RESOURCE là lựa chọn tài nguyên, không phải một loại khóa học mới. Chỉ kiểm những lựa chọn thực sự có trong editor; không yêu cầu audio-only, livestream hoặc format chưa xuất hiện.

### C-01. Tạo bản nháp video chính

- **Bắt đầu:** đăng nhập Creator; mở `/instructor/courses/create`; chọn “Một video chính”.
- **Thao tác:** tạo Course riêng với tiêu đề dễ nhận biết, lưu rồi tải lại; xem trước.
- **Kỳ vọng:** bản nháp còn sau khi tải lại; màn hình phân biệt bản nháp với nội dung xuất bản. Creator không có nút tự xuất bản.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### C-02. Tạo Course nhiều bài

- **Bắt đầu:** `/instructor/courses/create`; chọn “Khóa học nhiều bài”.
- **Thao tác:** thêm một bài viết và một bài video từ file fixture; lưu; phát video, tua tới giữa và bật phụ đề nếu có.
- **Kỳ vọng:** bài viết hiển thị đúng; video phát/tua được; phụ đề hiển thị đúng câu/đoạn. Thiếu file/phụ đề fixture thì ghi NOT CONFIGURED cho phần đó.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### C-03. Gửi để duyệt, nhận góp ý và sửa lại

Lần đầu nên dùng Course bài viết miễn phí riêng để thử vòng duyệt. Nếu chọn Premium, hoàn thiện bài đánh giá và mapping điều kiện hoàn thành ở C-05 trước khi gửi.

- **Bắt đầu:** mở bản nháp riêng do C-01/C-02 vừa tạo; giữ nguyên hai Course demo đã xuất bản.
- **Thao tác:** ở Bước 5, điền kết quả học, người học phù hợp, thời lượng, ngôn ngữ, điều kiện hoàn thành và hỗ trợ; gắn từng kết quả với bài học, lưu rồi kiểm readiness. Khi đủ điều kiện, gửi duyệt; đăng nhập Reviewer độc lập yêu cầu sửa với lý do; quay lại cùng Creator, sửa nội dung rồi gửi lại.
- **Kỳ vọng:** Creator thấy góp ý; trong lúc chờ duyệt không thể vô tình sửa nội dung đã gửi; sau khi được mở lại có thể sửa và gửi lại. Cùng tài khoản Creator vẫn đọc Roadmap và lưu tiến độ học.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### C-04. Gắn nội dung Creator với Item

- **Bắt đầu:** Course demo có nội dung đã xuất bản và Item đích được chỉ rõ trong fixture.
- **Thao tác:** chọn bài/tài nguyên cụ thể, chọn Item tương ứng, gửi đề xuất rồi mở lại để xem trạng thái.
- **Kỳ vọng:** đề xuất trỏ tới đúng nội dung; Creator không thể tự duyệt hoặc đưa tài nguyên ra catalog. Thiếu Item/fixture chính xác thì ghi NOT CONFIGURED.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### C-05. Các thao tác Studio cần thử riêng

| Feature | Điểm bắt đầu → thao tác | Kết quả mong đợi | Kết quả và ghi chú |
|---|---|---|---|
| Danh sách và filter | `/instructor/courses` → tìm bản nháp UAT; lọc trạng thái nếu có. | Mỗi bản nháp/đã xuất bản có trạng thái đúng; không nhầm publish với approve. | [ ] PASS [ ] FAIL — ______ |
| Metadata và ảnh bìa | Bản nháp riêng → đổi tiêu đề, category, level và language ở Bước 1; lưu hoặc chờ tự lưu rồi reload. Đổi mô tả/thumbnail ở bước tương ứng và lưu. | Các trường còn đúng sau reload; ảnh tải được. Chỉ đổi language vẫn được lưu, không ghi kèm nội dung chưa lưu ở bước cam kết. | [ ] PASS [ ] FAIL — ______ |
| ARTICLE preview | Thêm heading, đoạn văn, danh sách, code và link vào bài viết rồi xem trước. | Nội dung rõ, code đọc được; không chạy HTML/script do người nhập. | [ ] PASS [ ] FAIL — ______ |
| VIDEO upload | Bản nháp riêng → upload file video bạn có quyền sử dụng; chờ xử lý rồi xem trước. | Có trạng thái xử lý/thất bại và thử lại; video sẵn sàng phát được. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Transcript manual | Bài VIDEO → nhập transcript bằng tay → lưu → duyệt cho học viên. | Trạng thái transcript rõ; chỉ caption đã được duyệt xuất hiện ở bản phát hành phù hợp. Không yêu cầu gọi dịch vụ STT chưa cấu hình. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Nội dung và thứ tự | Khóa nhiều bài → thêm/sửa/sắp xếp chapter và lesson; bỏ một lesson riêng chưa phát hành. | Thứ tự và nội dung còn sau reload; không đụng bản đã phát hành. | [ ] PASS [ ] FAIL — ______ |
| Free/Premium và preflight | Đặt free hoặc giá development trên bản nháp; chạy kiểm tra trước gửi. | Thiếu nội dung/ảnh/quyền thì báo cụ thể; không tự publish hoặc tạo entitlement. | [ ] PASS [ ] FAIL — ______ |
| Cam kết và mapping kết quả học | Bước 5 → điền kết quả học, đối tượng, điều kiện đầu vào, thời lượng, ngôn ngữ, hỗ trợ; gắn mỗi kết quả với lesson rồi lưu/reload. | Cam kết và liên kết còn đúng; thiếu bài/đánh giá cần thiết thì readiness báo rõ. Mapping này khác đề xuất tài nguyên tới Item. | [ ] PASS [ ] FAIL — ______ |
| Tạo bài đánh giá | Bản nháp riêng → khu vực Assessment → tạo câu hỏi/lựa chọn/đáp án, ngưỡng đạt và số lượt; lưu, phát hành bản đánh giá theo nút hiện có, gắn vào kết quả hoàn thành. | Câu hỏi và policy còn sau reload; đúng bản đánh giá được chọn. Course Premium cần điều kiện đánh giá hợp lệ; phát hành assessment không tự xuất bản Course, cấp quyền học hay tạo chứng chỉ. | [ ] PASS [ ] FAIL — ______ |
| Draft recovery | Sửa nội dung chưa lưu, reload; nếu có bản khôi phục, xem/khôi phục rồi lưu. | Nêu rõ dữ liệu local/server; không khôi phục bản của account hay Course khác. | [ ] PASS [ ] FAIL — ______ |
| Rút submission | Gửi bản nháp riêng, sau đó rút trước khi publish. | Trạng thái thay đổi đúng; mở sửa lại khi owner cho phép, không thay snapshot đã review. | [ ] PASS [ ] FAIL — ______ |
| Sửa bản đã publish | Dùng Course riêng của ca C-03 đã được Admin publish → tạo sửa đổi/draft → preview. | Người đọc vẫn nhận bản đã phát hành; sửa đổi phải review trước lần publish tiếp. Giữ nguyên hai Course demo dùng chung. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Mapping feedback và rút | Đề xuất riêng → xem góp ý → sửa/gửi lại → rút khi phù hợp. | Trạng thái/lý do rõ; rút không cấp hoặc xóa quyền mua. Không publish catalog dùng chung để thử tùy ý. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Creator vẫn học được | Cùng Creator → `/roadmaps`, `/my-roadmaps` → lưu tiến độ/lộ trình riêng. | Quyền đóng góp dùng cùng identity; dữ liệu của Học viên không hiện sang Creator. | [ ] PASS [ ] FAIL — ______ |

### C-06. Hồ sơ kênh và các chức năng Creator còn giữ

| Feature | Điểm bắt đầu → thao tác | Kết quả mong đợi | Kết quả và ghi chú |
|---|---|---|---|
| Studio entry | `/studio` → mở danh sách/draft; thử bằng Learner chưa được duyệt. | Creator vào đúng Studio; Learner nhận hướng dẫn gửi/xem hồ sơ, không nhận quyền tác giả. | [ ] PASS [ ] FAIL — ______ |
| Hồ sơ Creator | `/instructor/profile` → xem headline/bio/avatar/slug; với tài khoản riêng, sửa và lưu rồi mở hồ sơ public. | Dữ liệu hợp lệ còn sau reload; link sai được báo rõ. Không đổi slug bộ demo dùng chung. | [ ] PASS [ ] FAIL — ______ |
| Learners và analytics | `/instructor/analytics` và trang Học viên của Course demo → đổi filter đang có. | Số liệu/empty state đúng dữ liệu owner; không tạo doanh thu hoặc học viên giả. | [ ] PASS [ ] FAIL — ______ |
| Thu nhập và payout history | `/instructor/settings` → xem số dư, earnings, capability và lịch sử payout. | Giá trị/trạng thái rõ; không nhập ngân hàng thật hoặc gửi yêu cầu payout trong UAT này. | [ ] PASS [ ] FAIL — ______ |
| Q&A còn giữ | `/instructor/qa` → mở thread riêng của Course nếu có, phản hồi câu hỏi UAT rồi reload. | Đúng Course/Learner, phản hồi còn; đây là hỗ trợ Course, không điều kiện học core Roadmap. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Review bài thực hành còn giữ | `/instructor/reviews` → xem submission lịch sử đúng quyền nếu có. | Evidence/rubric/version hiện theo Course; không coi tick Item là chấm điểm, mastery hoặc certificate. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |

## Admin và reviewer — duyệt, catalog và vận hành

### A-01. Duyệt nội dung Creator

- **Bắt đầu:** Creator đã gửi bản nháp riêng của ca C-03; đăng nhập tài khoản Reviewer độc lập.
- **Thao tác:** mở `/admin/courses`; xem nội dung và thay đổi; yêu cầu sửa hoặc duyệt. Sau khi được duyệt, dùng Admin xuất bản đúng nội dung đó.
- **Kỳ vọng:** lý do và trạng thái được lưu; Creator thấy trạng thái mới; nội dung công khai khớp bản đã duyệt. Creator không thể tự duyệt/xuất bản.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### A-02. Duyệt tài nguyên Roadmap

- **Trạng thái lượt này:** THIẾU DỮ LIỆU UAT. Không duyệt/publish shared draft revision 32 để tạo fixture; draft còn chứa thay đổi khác chưa được xác định phạm vi. Chỉ thực hiện ca này sau khi có bản catalog đã được xử lý và cho phép xuất bản an toàn.
- **Bắt đầu:** có đề xuất Creator và Item demo được chỉ rõ.
- **Thao tác:** reviewer khác người tạo xem, duyệt và xuất bản thay đổi đúng fixture; mở Item trong cửa sổ Guest.
- **Kỳ vọng:** tài nguyên chỉ xuất hiện sau khi được duyệt và xuất bản; trỏ tới đúng bài của Course. Không xuất bản thay đổi khác trong catalog dùng chung. Thiếu fixture chính xác thì ghi NOT CONFIGURED.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### A-03. Nội dung Roadmap và nhãn phạm vi

- **Bắt đầu:** `/admin/roadmaps`.
- **Thao tác:** mở Roadmap/Item; xem trước; đối chiếu nhãn ở trang Guest.
- **Kỳ vọng:** thay đổi chỉ được xuất bản theo luồng review hiện có; nhãn ngoài Guest khớp trạng thái. Không publish draft dùng chung hoặc đổi nhãn để làm UAT xanh.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### A-04. Đơn yêu cầu Creator

- **Bắt đầu:** có yêu cầu disposable từ L-11; mở `/admin/instructor-requests`.
- **Thao tác:** mở chi tiết; duyệt hoặc từ chối với lý do; đăng nhập lại đúng tài khoản đã gửi.
- **Kỳ vọng:** trạng thái và ghi chú được lưu; khi duyệt, quyền Creator được cấp cho chính tài khoản đó và lịch sử Học viên còn nguyên. Không sửa hồ sơ tài khoản ổn định.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### A-05. Kiểm tra từng màn Admin

Với mọi thao tác sửa, chỉ dùng record disposable được tạo riêng trong ca. Không thay đổi tài khoản ổn định, đơn hàng lịch sử, payout, cấu hình dùng chung hay sự kiện lỗi đang chờ.

| Màn hình | Bắt đầu và thao tác | Kỳ vọng | Kết quả và ghi chú |
|---|---|---|---|
| Người dùng — `/admin/users` | Tìm user disposable; lọc vai trò/trạng thái; chỉ thử khóa/mở tài khoản riêng đã tạo cho ca. | Danh sách khớp; trạng thái còn sau reload; cấp quyền Creator đi qua hồ sơ Creator, không nâng quyền tùy ý. Giữ nguyên tài khoản demo. | [ ] PASS [ ] FAIL — ______ |
| Danh mục — `/admin/categories` | Mở danh sách và tìm một danh mục. | Danh sách tải; không cần sửa/xóa danh mục đang dùng. | [ ] PASS [ ] FAIL — ______ |
| Đơn hàng — `/admin/orders` | Mở order development; xem chi tiết và lịch sử. | Trạng thái/lịch sử đọc được; không bấm hoàn tiền. | [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — ______ |
| Hỗ trợ — `/admin/support` | Mở ticket disposable; gửi phản hồi test nếu cần. | Ticket và phản hồi hiện đúng sau tải lại. | [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — ______ |
| Thông báo — `/admin/notifications` | Mở lịch sử thông báo. | Nội dung, kênh và trạng thái bản ghi đọc được; không dùng đây làm bằng chứng email tới inbox. | [ ] PASS [ ] FAIL — ______ |
| Audit log — `/admin/audit-log` | Mở log sau thao tác demo có audit. | Tìm được hành động vừa làm; actor và đối tượng khớp. Màn này chỉ để xem. | [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — ______ |
| Cấu hình — `/admin/settings` | Mở nhóm cài đặt. `/admin/system-config` là đường tương đương. | Cấu hình đọc được; không đổi provider, email, thanh toán, bảo mật hay payout. | [ ] PASS [ ] FAIL — ______ |
| Sự kiện lỗi — `/admin/dlq` | Mở danh sách và xem chi tiết nếu có. `/admin/system` là alias cũ. | Bộ lọc/chi tiết hoạt động; không thử lại hoặc đóng event dùng chung. | [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — ______ |
| Doanh thu — `/admin/revenue` | Mở báo cáo. | Số liệu và lỗi tải (nếu có) hiển thị rõ; màn này chỉ để xem. | [ ] PASS [ ] FAIL — ______ |
| Payout — `/admin/payouts` | Mở yêu cầu development nếu có. | Có thể xem trạng thái/lịch sử; không duyệt, từ chối hoặc đánh dấu đã thanh toán. | [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — ______ |
| Nội dung Creator — `/admin/courses` | Tìm Course demo; xem trạng thái và lịch sử. | Course demo đúng; chỉ ẩn/archive record thuộc riêng ca được cấp. Không xóa enrollment/order/lịch sử. | [ ] PASS [ ] FAIL — ______ |
| Technology — `/admin/technology` | Mở danh sách cập nhật. | Có thể đọc/tìm nội dung; không sửa dữ liệu dùng chung. | [ ] PASS [ ] FAIL — ______ |
| Đánh giá — `/admin/reviews` | Mở danh sách và trạng thái gắn cờ. | Trạng thái đọc được; chỉ xử lý review disposable được cấp. | [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — ______ |
| Knowledge cũ — `/admin/knowledge` | Mở tri thức/liên kết cũ nếu có. | Có thể xem trạng thái nội dung còn lưu; không xóa dữ liệu lịch sử. | [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — ______ |
| Foundation đã lưu — `/admin/learning-foundation` | Mở catalog/phiên bản hiện có. | Có thể tra cứu; không sửa dữ liệu dùng chung. | [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — ______ |
| Learning paths đã lưu — `/admin/learning-path-catalog` | Mở một catalog có sẵn. | Bản và trạng thái hiển thị đúng; không rút hoặc publish phiên bản lịch sử. | [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — ______ |
| Community đã lưu — `/admin/community` | Tìm thread/report development có sẵn, xem chi tiết. | History và moderation còn truy cập theo quyền; không tạo Community mới. | [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — ______ |

### A-06. Tài khoản không phải Admin bị chặn

- **Bắt đầu:** đăng xuất Admin; đăng nhập Học viên hoặc Creator.
- **Thao tác:** mở trực tiếp `/admin/users`, `/admin/support`, `/admin/courses` và `/admin/roadmaps`.
- **Kỳ vọng:** mỗi trang từ chối truy cập hoặc đưa tới trang phù hợp; không hiển thị nội dung Admin.
- **Kết quả:** [ ] PASS [ ] FAIL — Ghi chú: ____________________

### A-07. Catalog, moderation và recovery

| Feature | Điểm bắt đầu → thao tác | Kết quả mong đợi | Kết quả và ghi chú |
|---|---|---|---|
| Catalog Course | `/admin/courses` → Catalog → tìm Course demo, xem trạng thái, giá và bản phát hành. | Dữ liệu khớp trang public; bản nháp chưa review không bị đưa ra public. | [ ] PASS [ ] FAIL — ______ |
| Xem snapshot và diff | Mở submission → lần lượt Nội dung/Thay đổi/Lịch sử. | Nội dung đã gửi được giữ nguyên; diff và lịch sử chỉ đúng Course/submission đó. | [ ] PASS [ ] FAIL — ______ |
| Lý do review và lỗi thao tác | Bản nháp UAT → mở dialog quyết định; nhập lý do, hủy; thử lại khi lỗi. | Hủy không đổi trạng thái; lỗi không làm mất lý do, dialog vẫn xử lý được. | [ ] PASS [ ] FAIL — ______ |
| Review stale | Hai cửa sổ reviewer → cùng một submission; quyết định ở cửa sổ đầu, thao tác ở cửa sổ còn lại. | Cửa sổ cũ yêu cầu tải trạng thái mới; không duyệt lại snapshot cũ. | [ ] PASS [ ] FAIL — ______ |
| Mapping moderation | `/admin/courses` → tab mapping → tìm đề xuất UAT, xem nội dung/Item/lý do/quyền sử dụng. | Request changes/approve/withdraw có trạng thái rõ; mapping không tự cấp quyền học Premium. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Roadmap editor | `/admin/roadmaps` → xem các tab Roadmap, Item, resources, sources, branches/coverage, preview/diff và export đang có. | Tham chiếu/scope hiện đúng; export/preview không đổi public catalog. Chỉ sửa bản nháp riêng đã được xác định phạm vi. | [ ] PASS [ ] FAIL — ______ |
| Moderation riêng của ca | Course hoặc review chỉ thuộc ca UAT → ẩn/archive/report theo action đang có. | Có confirm/lý do; record biến mất khỏi discovery phù hợp nhưng lịch sử/version/order không bị xóa. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Quyền Admin và whitelist | `/admin/users` → xem hai tài khoản Admin trong bộ demo; thử role/Admin bằng Learner qua URL. | Chỉ tài khoản có role DB hợp lệ và email được cấu hình được dùng quyền Admin; Learner không tự nâng quyền. Không sửa whitelist/role tài khoản dùng chung để thử. | [ ] PASS [ ] FAIL — ______ |

## Independent Reviewer — tài khoản độc lập

Dùng `knowledge-reviewer@nexedu.test`. Đây là một Admin độc lập với Creator và Admin đã chỉnh draft, phục vụ kiểm phân tách người biên tập/người duyệt.

| Feature | Điểm bắt đầu → thao tác | Kết quả mong đợi | Kết quả và ghi chú |
|---|---|---|---|
| Queue và frozen preview | `/admin/courses` → mở submission do Creator gửi. | Xem được đúng nội dung đã gửi và lịch sử; mở preview không làm phát sinh tiến độ của Learner. | [ ] PASS [ ] FAIL — ______ |
| Yêu cầu sửa | Submission riêng → nhập góp ý cụ thể → yêu cầu sửa. | Creator nhận đúng góp ý và được sửa/gửi lại khi trạng thái cho phép. | [ ] PASS [ ] FAIL — ______ |
| Duyệt độc lập | Mở submission đã gửi lại → so sánh nội dung → duyệt. | Chỉ snapshot hiện tại được duyệt; trạng thái approve phân biệt với publish. | [ ] PASS [ ] FAIL — ______ |
| Không tự duyệt catalog | Nếu có draft riêng do reviewer này biên tập, thử review bằng chính tài khoản đó. | Từ chối self-review; phải có tài khoản Admin khác không tham gia biên tập. Không sửa catalog dùng chung chỉ để tạo ca. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Review Roadmap | `/admin/roadmaps` → xem preview/diff của thay đổi đúng phạm vi UAT đã được chuẩn bị. | Review gắn với nội dung hiện tại; sửa tiếp làm review cũ hết hiệu lực. Không tự publish thay đổi khác. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |

## Course, video, quyền truy cập và lịch sử

### P-01. Course miễn phí

- **Bắt đầu:** mở Course demo miễn phí ở cửa sổ Guest.
- **Thao tác:** mở bài miễn phí; phát video nếu có, tua tới giữa và bật phụ đề; đăng nhập Học viên rồi tiếp tục học.
- **Kỳ vọng:** nội dung miễn phí mở được; video/phụ đề chạy đúng; đăng nhập không làm mất Course đang xem.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### P-02. Nội dung Premium khi chưa có quyền

- **Bắt đầu:** mở Course Premium demo trước bằng Guest rồi bằng Học viên chưa có quyền.
- **Thao tác:** xem giới thiệu/preview; thử mở nội dung khóa; đăng nhập nếu màn hình yêu cầu.
- **Kỳ vọng:** người chưa có quyền chỉ xem được phần được phép và nhận hướng dẫn rõ; nội dung khóa vẫn đóng. Không xác nhận thanh toán thật.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### P-03. Course đã được cấp quyền trong development

- **Bắt đầu:** chỉ dùng Học viên có quyền demo đã chuẩn bị sẵn.
- **Thao tác:** mở Course và tiếp tục học; đăng xuất/đăng nhập lại rồi mở lại.
- **Kỳ vọng:** nội dung đã cấp quyền tiếp tục mở và quay lại đúng Course. Không có quyền demo thì ghi NOT CONFIGURED; không sửa order lịch sử.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### P-04. Nội dung bị dừng hoặc không còn quyền

- **Bắt đầu:** chỉ khi có Course/media demo được đánh dấu dừng hoặc có fixture thu hồi quyền.
- **Thao tác:** mở từ trang Course, Roadmap và My Roadmap; thử phát/tua nội dung.
- **Kỳ vọng:** UI báo rõ không thể truy cập; không hiện video/đường dẫn riêng tư; nội dung miễn phí khác vẫn dùng được. Thiếu fixture thì ghi NOT CONFIGURED.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### P-05. Purchase interface và bản nội dung đã mua

| Feature | Điểm bắt đầu → thao tác | Kết quả mong đợi | Kết quả và ghi chú |
|---|---|---|---|
| Giới thiệu và giá | Mở Course Premium demo từ Item hoặc `/courses` → xem giới thiệu, giá, preview. | Giá/trạng thái lấy từ Course; core của Item vẫn miễn phí. | [ ] PASS [ ] FAIL — ______ |
| Lối vào mua | Xem action mua/đăng nhập và trang giải thích quyền; dừng trước thao tác tạo giao dịch/provider QR. | Giữ đúng Course và đường quay lại; không tự cấp quyền khi chỉ mở offer. Không chuyển tiền hoặc tạo SePay order thật. | [ ] PASS [ ] FAIL — ______ |
| Quyền development | Nếu có entitlement synthetic được chuẩn bị sẵn, mở Course bằng đúng Learner đó. | Nội dung được cấp quyền mở đúng; không cần hoặc thực hiện payment thật. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| CourseVersion | Từ lịch sử Course/order có pin → mở lại bản nội dung đã mua. | Giữ bản đã pin; bản mới không thay lịch sử ngầm. Nếu bản cũ thiếu, báo không khả dụng, không fallback giả. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Return navigation | Mở tài nguyên từ Roadmap/My Roadmap → login/reader → quay lại. | Về đúng Item, lựa chọn nhánh và lộ trình nguồn; không về trang chủ hoặc bản Course khác. | [ ] PASS [ ] FAIL — ______ |
| Media và caption | Với video UAT hợp lệ → play/pause/seek, bật/tắt caption, reload. | Đúng video và ngôn ngữ đã được duyệt; Premium không lộ nội dung trước quyền. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |

### P-06. Học trong Course đã ghi danh

| Feature | Điểm bắt đầu → thao tác | Kết quả mong đợi | Kết quả và ghi chú |
|---|---|---|---|
| Vào lại bài đang học | `/dashboard/courses` → mở Course miễn phí đã ghi danh → chọn một bài trong mục lục → reload. | Đúng CourseVersion và bài; mục lục mở/đóng được trên mobile. Vào lại Course đưa tới bài phù hợp với lịch sử học. | [ ] PASS [ ] FAIL — ______ |
| Hoàn thành bài | Bài riêng của ca → chọn “Xong” → reload → kiểm mục lục và Dashboard. | Trạng thái bài và tổng tiến độ được lưu; không tự coi progress Course là mastery hoặc chứng chỉ. | [ ] PASS [ ] FAIL — ______ |
| Trước/tiếp theo và quay lại | Course nhiều bài riêng → chuyển bài bằng nút dưới reader; dùng Back, rồi quay về trang Course/nguồn mở ban đầu. | Đúng thứ tự và ngữ cảnh; không mở bản nháp hoặc đổi version pin. Course một bài không có nút sang bài không tồn tại. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Hướng dẫn phím tắt | Trong reader → mở nút hướng dẫn phím tắt hoặc `?` → dùng Tab/Shift+Tab → Escape. | Hướng dẫn đọc được; focus ở trong dialog khi mở và trở về nút khi đóng; phím không làm mất nội dung đang nhập. | [ ] PASS [ ] FAIL — ______ |
| Transcript đã duyệt | VIDEO có transcript → mở “Transcript đã duyệt” → phát và tua video. | Đúng lời/nội dung và thời gian của bản đang học; không hiển thị transcript chưa duyệt hoặc của version khác. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Q&A của Course | Chỉ khi Course cho phép hỗ trợ Q&A → gửi câu hỏi riêng của ca → Creator phản hồi → reload. | Câu hỏi/đáp đúng Course và account; Course không hứa hỗ trợ trực tiếp không tự hiện capability này. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |

### H-01. Lịch sử Course, đơn hàng và chứng chỉ

- **Bắt đầu:** dùng record development sẵn có; mở `/dashboard/orders`, `/dashboard/courses` và `/dashboard/certificates`.
- **Thao tác:** mở chi tiết/link trực tiếp nếu có; quay lại danh sách.
- **Kỳ vọng:** record hiện tại mở theo đúng trạng thái. Course lịch sử không phục vụ được thì ghi “không khả dụng”; không gọi là đã khôi phục lịch sử.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### H-02. Đường dẫn learning-pack cũ

- **Bắt đầu:** mở `/dashboard/paths`.
- **Thao tác:** theo đường dẫn được chuyển tới; nếu tài khoản có lịch sử learning-pack thì mở một mục đã lưu.
- **Kỳ vọng:** trang cũ đưa tới nội dung phù hợp; không biến nó thành My Roadmap và không tự đổi bản đã lưu.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### H-03. Chức năng đã dừng tạo mới nhưng còn lịch sử

- **Bắt đầu:** mở link cộng đồng hoặc learning-pack/Goal cũ nếu tài khoản có.
- **Thao tác:** thử chức năng tạo mới từ link cũ; mở lại bài đăng/lịch sử đã tồn tại.
- **Kỳ vọng:** chức năng đã dừng không tạo nội dung mới; lịch sử còn được xem theo giới hạn trên màn hình. Không xóa record để thử.
- **Kết quả:** [ ] PASS [ ] FAIL [ ] NOT CONFIGURED — Ghi chú: ____________________

### H-04. Hỗ trợ, quản trị tài khoản và nghĩa vụ còn giữ

| Feature | Điểm bắt đầu → thao tác | Kết quả mong đợi | Kết quả và ghi chú |
|---|---|---|---|
| Support account | `/support` hoặc `/dashboard/support` → gửi ticket riêng của ca, xem phản hồi Admin. | Ticket thuộc account hiện tại, phản hồi còn sau reload; không thấy ticket riêng của account khác. | [ ] PASS [ ] FAIL — ______ |
| Order history | `/dashboard/orders` → xem trạng thái và mở chi tiết nếu có record. | Empty/history/error rõ; không tạo order hoặc settlement giả từ UI chỉ để có dữ liệu. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Enrollment/history | `/dashboard/courses` → mở Course đã ghi danh nếu có. | Giữ bản đã đăng ký và progress; thiếu dữ liệu gốc được nêu rõ. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Certificate còn tồn tại | `/dashboard/certificates` → mở `/certificates/{id}` từ record có thật. | Chứng chỉ còn tra cứu theo owner policy; tick roadmap không tự tạo chứng chỉ mới. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Alias legacy | `/dashboard/paths?catalogVersion=1&mode=KNOWLEDGE` → xem URL sau redirect. | Đến `/learning-packs`, giữ query hợp lệ; không tự chuyển sang My Roadmap. | [ ] PASS [ ] FAIL — ______ |
| Retired Community | `/community/new` → xem thông báo; mở thread cũ nếu có. | Không có composer tạo mới; history/report/moderation được giữ theo quyền. | [ ] PASS [ ] FAIL — ______ |
| Retired Goal/Pack/Path | Mở link cũ nếu tài khoản có; xem thông báo/thay thế và lịch sử. | Không yêu cầu tạo Goal/Pack mới để học Roadmap; không xóa hoặc ghép lại dữ liệu cũ theo tên. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |
| Activity và Q&A account | `/dashboard/activity`, `/dashboard/qa` → lọc lịch sử; mở thread nếu có. | Dữ liệu thuộc account hiện tại, đúng bài/nguồn; empty/error có cách tiếp tục. | [ ] PASS [ ] FAIL — ______ |
| Assessment còn giữ | Nếu Course demo/đã sở hữu có bài kiểm tra → đọc hướng dẫn, làm một lượt theo UI, xem kết quả/lịch sử. | Chấm theo version/rule của bài kiểm tra; retry theo policy; không tự cấp mastery/certificate chỉ từ progress Roadmap. | [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — ______ |

## Workflow nối giữa các vai trò

1. **Guest → Learner:** mở Item miễn phí → chọn lưu tiến độ → login → quay lại đúng Item → lưu → reload. **Kỳ vọng:** không mất ngữ cảnh, progress thuộc Learner. [ ] PASS [ ] FAIL — Ghi chú: ______
2. **Learner → Creator cùng tài khoản:** tài khoản UAT riêng gửi hồ sơ → Admin duyệt → đăng nhập lại → vào Studio và mở lại lịch sử học. **Kỳ vọng:** cùng identity, dữ liệu học còn nguyên. [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — Ghi chú: ______
3. **Creator → Reviewer → Creator → Admin → Guest:** tạo ARTICLE riêng → submit → reviewer góp ý → sửa/gửi lại → reviewer approve → Admin publish → Guest đọc. **Kỳ vọng:** nội dung public đúng bản được duyệt, reason/status xuyên suốt. [ ] PASS [ ] FAIL — Ghi chú: ______
4. **Creator resource → Item → My Roadmap:** dùng mapping và public fixture đã chuẩn bị → Guest thấy tài nguyên → Learner lưu selection → reload → mở rồi quay lại. **Kỳ vọng:** đúng tài nguyên, giữ nguồn; Premium chưa có quyền vẫn khóa; core không bị khóa. [ ] PASS [ ] FAIL [ ] THIẾU DỮ LIỆU UAT — Ghi chú: ______
5. **Learner → Admin support → Learner:** gửi ticket riêng → Admin phản hồi → Learner tải lại. **Kỳ vọng:** đúng ticket/account, không rơi return path hoặc lộ dữ liệu người khác. [ ] PASS [ ] FAIL — Ghi chú: ______

## Responsive và khả năng sử dụng

Lặp lại một ca reader, My Roadmap editor, Creator editor và review dialog ở cửa sổ hẹp khoảng 390 px; sau đó desktop và zoom 200%. Dùng Tab/Shift+Tab/Enter/Escape cho menu, Item, dialog và sắp xếp Item bằng bàn phím.

**Kỳ vọng:** đọc được nội dung/nút, không tràn ngang cả trang, không mất dữ liệu; focus vào dialog rồi quay lại đúng chỗ khi đóng; lỗi đọc được và có cách tiếp tục. Giao diện hiện là light theme, không yêu cầu chuyển dark mode chưa hỗ trợ. [ ] PASS [ ] FAIL — Ghi chú: ______

## Outstanding Issues / Known Limitations

| Vấn đề / trạng thái | Mức ảnh hưởng | Ảnh hưởng đến UAT | Lý do và điều kiện giải quyết | Trước R8/R9 |
|---|---|---|---|---|
| Catalog: 20 Roadmap **PREVIEW** | Cao: claim coverage | Đọc, progress và My Roadmap dùng được; chưa được coi là 20 phạm vi SUPPORTED. | Báo cáo WP07 trước đây ghi SUPPORTED không khớp public catalog. Cần evidence theo từng Roadmap/outcome/branch, review và owner publication; không đổi nhãn chỉ để đạt mục tiêu. | **Cần giải quyết mâu thuẫn coverage/exit trước khi xác nhận đủ điều kiện phase sau.** |
| Demo Creator Resource trong Item — **CHƯA PUBLIC** | Vừa: ca mapping/selection | Catalog public hiện chưa có tài nguyên Creator; các ca mở/chọn tài nguyên Creator từ Item cần ghi THIẾU DỮ LIỆU UAT. Vẫn thử được core/free resources và Course trực tiếp. | Shared draft revision 32 có 70 Roadmap/139 Item, khác public 20/78; chứa thay đổi ngoài demo. Publication hiện xuất bản cả draft, nên không thể đưa riêng mapping demo ra public mà vẫn giữ nguyên công việc đang chờ. Cần biên tập viên xác định phạm vi, xử lý draft và duyệt độc lập trước publication. | **Cần giải quyết fixture/handoff trước khi claim UAT workflow này PASS hoặc mở phase phụ thuộc nó.** |
| H1 Historical Course V1/V2 — **PENDING ORIGINAL BACKUP/PROVENANCE** | Cao: nghĩa vụ lịch sử | Một số nội dung đã mua hoặc version pin lịch sử có thể báo không khả dụng. Course demo mới không chứng minh lịch sử đã phục hồi. | Cần backup gốc hợp lệ và đối chiếu exact IDs/version/pins. Không đoán theo tên, tạo lịch sử giả hoặc repin. | Theo dõi độc lập; phải giải quyết trước khi claim phục hồi nghĩa vụ lịch sử. |
| Gửi email — **DEFERRED** | Vừa: reset/email | Không nhận email reset mật khẩu hoặc email thông báo; chỉ thử phản hồi form và thông báo trong app. | User yêu cầu làm sau; SMTP development hiện chưa cấu hình. Khi mở lại cần config và kiểm delivery thực tế. | Không chặn UAT phần còn lại; chưa có bằng chứng delivery. |
| SePay QR/webhook/thanh toán thật — **DEFERRED** | Cao nếu vận hành thật | Không thử chuyển tiền, tạo QR/provider order hoặc settlement thật. | Chỉ có technical synthetic/contract evidence trong phạm vi hiện tại. Tích hợp thật cần authorization/config riêng và xử lý credential remediation còn được ghi ở checkpoint lịch sử. | Không mở provider operation trong R8/R9; không claim real payment PASS. |
| Google callback — **CHƯA KIỂM CHỨNG THỦ CÔNG** | Vừa: login tùy chọn | Có cấu hình và lối vào Google; có thể thử bằng tài khoản Google UAT riêng. | Config/start flow không chứng minh callback thành công; cần hoàn tất một vòng Google và kiểm đúng identity/return path. | Ghi FAIL nếu lỗi thực tế; sửa lỗi login trước khi mở phase phụ thuộc nó. |
| Development services gián đoạn — **ĐÃ KHÔI PHỤC, TÁC NHÂN CŨ CHƯA RÕ** | Vừa: login/API | Một lượt login gặp 502; kiểm tra sau đó phát hiện các backend cũ đã dừng. Runtime được khôi phục bằng launcher development background, không reset dữ liệu. Nếu tái diễn, ghi giờ/route và FAIL cho lần đó. | Log và process cho thấy khoảng khởi động lại Auth lúc 20:28 ngày 13/10/2026 (UTC+7), nhưng chưa xác định tác nhân dừng các tiến trình cũ. Sau khôi phục, health/readiness và login/permission đã kiểm lại; retry thành công không xóa failed attempt trước đó. | Cần điều tra nếu tái diễn; chưa claim runtime không bao giờ gián đoạn. |
| Quyền mở Course Premium demo — **THIẾU DỮ LIỆU UAT** | Vừa: ca truy cập đã mua | Thử được giới thiệu, giá và nội dung khóa với Guest/Learner chưa có quyền; chưa có fixture để thử mở nội dung Premium sau khi được cấp quyền. | Luồng hiện có chỉ cấp hoặc khôi phục quyền từ bằng chứng đơn đã hoàn tất; bật checkout không mô phỏng thanh toán thành công. Bộ demo không tạo settlement giả hoặc sửa entitlement lịch sử. Cần entitlement development có provenance phù hợp hoặc cơ chế fixture được phép qua owner; không thực hiện SePay thật để lấp ca này. | Cần fixture trước khi claim ca truy cập Premium đã cấp quyền PASS; không dùng negative-access PASS thay thế. |
| VIDEO đã xuất bản và caption | Vừa: dữ liệu media | Có MP4 tự tạo để thử upload/phát/tua trong bản nháp riêng; hai Course đã xuất bản là ARTICLE. Chưa có video đã phát hành kèm transcript/caption trong bộ này. | MP4 demo im lặng; không tạo transcript lời nói giả. Ca caption cần file có lời và transcript đúng nguồn qua luồng review hiện có. | Cần dữ liệu phù hợp trước khi claim Manual UAT caption hoặc video đã phát hành PASS; technical evidence R7 đã báo cáo vẫn giữ phạm vi cũ. |
| Fixture lịch sử, thu hồi quyền, certificate, payout hoặc DLQ | Vừa: giới hạn ca thử | Các ca cần record cụ thể phải ghi THIẾU DỮ LIỆU UAT khi chưa có; không coi màn hình trống là PASS cho workflow đó. | Không fabricate dữ liệu có historical obligations để lấp checklist. Chỉ bổ sung fixture riêng qua đúng owner khi đủ provenance và phạm vi. | Không phải lỗi core tự động; giữ giới hạn coverage của từng ca. |
| Danh mục cũ còn tên development thiếu ý nghĩa | Thấp: catalog/filter | Một số lựa chọn danh mục có tên từ ca thử trước, không dùng làm nội dung demo mới. | Chưa đủ bằng chứng ownership và không có nghĩa vụ lịch sử để xóa. Cần đối chiếu Course/version đang tham chiếu trước khi dọn hoặc đổi tên. | Cần dọn an toàn trước khi coi catalog là dữ liệu trình diễn hoàn chỉnh. |
| Profile: đổi tên/email, đổi mật khẩu trực tiếp, 2FA và đổi theme | Thấp: phạm vi hiện có | Không yêu cầu thao tác chưa hỗ trợ. Avatar và các phần đang có vẫn được thử. | Tên/email chỉ đọc; đổi mật khẩu qua reset flow; 2FA/theme chưa có workflow hiện hành. | Không tự mở feature mới trong stabilization. |
| Quay lại sau login ở một số màn Admin | Thấp: điều hướng | Roadmap, Course/submission và đơn Creator có đường quay lại được hỗ trợ; URL như `/admin/users?status=disabled&search=demo` về trang mặc định sau login. | Bộ kiểm tra đường dẫn hiện tại chỉ giữ các route/query được cho phép. Không coi mọi URL quản trị là continuation được hỗ trợ. | Chưa chặn UAT; cải thiện khi có yêu cầu mở rộng đường quay lại. |
| Hiệu quả học, usefulness, reviewer workload/SLA, WTP — **HUMAN VALIDATION PENDING** | Giới hạn claim sản phẩm | Checklist này ghi trải nghiệm do bạn quan sát; tài khoản demo/Agent review không thay nghiên cứu người thật. | Cần phạm vi và evidence human validation riêng khi được authorize. | Technical PASS không tự mở phase, triển khai production hoặc quảng bá hiệu quả. |

R8 AI Help và R9 Personal Roadmap Agent chưa được mở. Sau lượt UAT này, ghi feedback trước khi quyết định công việc tiếp theo.

## Phiếu ghi kết quả

- Ngày/giờ và múi giờ: ____________________
- URL development: ____________________
- Tên/email tài khoản theo vai trò (không ghi mật khẩu): ____________________
- Ca PASS / FAIL / NOT CONFIGURED / NOT RUN: ____________________
- Lỗi tái hiện được (route, bước, mong đợi/thực tế): ____________________
- Fixture/record disposable đã tạo và trạng thái dọn dẹp: ____________________
- HUMAN VALIDATION PENDING: ____________________
