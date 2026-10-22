# NexEdu — Final Product Direction & Master Plan

Ngày chốt hướng sản phẩm: **2026-10-10 — final reconciliation trước R1.1**. Direction trong tài liệu này đã khóa; trạng thái triển khai được cập nhật tại §0 và §10 sau từng work package được authorize. Task R0 ban đầu chỉ chốt product direction, không tự authorize implementation, production rollout, human study hoặc provider-money operation.

## 0. Đọc đầu tiên: authority và việc tiếp theo

**Ủy quyền bổ sung — SePay Test mode qua Dev Tunnel (2026-10-22):** người dùng yêu cầu triển khai kết nối sandbox: cấu hình tài khoản/token/webhook HMAC riêng trong Test mode, xác minh tài khoản qua API sandbox trước khi xác nhận ENV, khởi động Payment và kiểm tra qua Kong/Dev Tunnel; cho phép checkout development có giới hạn và giao dịch mô phỏng để kiểm chứng completion/outbox/enrollment/earning cùng replay/negative cases. Mã đơn mới dùng `NEX` + 30 ký tự hex viết hoa để khớp giới hạn nhận diện của SePay; mã đơn/lịch sử cũ giữ nguyên. Đây là ngoại lệ sandbox đối với các disposition SePay DEFERRED bên dưới, không mở thanh toán/settlement thật, payout, refund confirmation, toàn bộ Creator Plan 5, R8/R9, deploy, commit hoặc push. Chưa claim provider-backed sandbox acceptance cho đến khi có kết quả thực chạy; không dùng token/secret lịch sử đã lộ.

**Disposition SePay Test mode (2026-10-22):** bounded sandbox journey **TECHNICAL PASS**. Token được API sandbox xác thực và recipient được tìm thấy trước khi xác nhận ENV. Health/readyz qua Kong và health qua Dev Tunnel trả 200. SePay Test mode gửi webhook HMAC hợp lệ cho đơn development `f395a798-da34-4623-801c-6eca4166183c`, 49.000 VND: Order COMPLETED, một receipt, một completion event/outbox PUBLISHED, một enrollment ghim đúng CourseVersion và một earning AVAILABLE (Creator 34.300, platform 14.700). Synthetic replay của payload SePay đã lưu qua public tunnel trả ALREADY_CONFIRMED và không nhân đôi các record; đây không phải provider-originated replay. Synthetic signature-invalid trả 401; amount-invalid trả AMOUNT_INVALID, không cấp enrollment/earning trước giao dịch hợp lệ. Focused Payment tests 47/47 và build pass. Đã suspend learner scenario qua Auth owner, resolve các reconciliation item dự kiến qua Payment owner, giữ sandbox audit/ledger; checkout, refund confirmation và payout creation đều tắt sau thử nghiệm. Payment chạy bằng start script hiện có với NODE_ENV=development sau khi watcher từng tự recompile gây gián đoạn. Đây là provider-backed sandbox/development evidence, không chứng minh tiền thật/settlement, không đóng toàn bộ Creator Plan 5; HUMAN VALIDATION PENDING.

**Trạng thái hiện tại — 2026-10-13:** [checkpoint §8](../../tasks/audits/roadmap-centric/WORK-SESSION-CHECKPOINT.md#8-final-r5r6-resolution--r7-implementation-session--2026-10-13) và [R7 Implementation Plan](../../tasks/audits/roadmap-centric/R7-IMPLEMENTATION-PLAN.md) đã báo cáo R5–R6 technical resolution và R7 WP01–WP08 **IMPLEMENTED & TECHNICALLY ACCEPTED**. Các đoạn ngày 2026-10-12 bên dưới là checkpoint lịch sử, không còn chỉ dẫn tiếp tục R7 plan-only. Giữ acceptance đã báo cáo trong phạm vi development journeys được ghi nhận; không suy từ đó rằng original Historical Course V1/V2 đã khôi phục, provider đã settlement hoặc human validation đã đạt. **H1 PENDING ORIGINAL BACKUP/PROVENANCE; SePay real QR/webhook DEFERRED; HUMAN VALIDATION PENDING.** Badge/coverage của catalog phải theo published source/runtime, không tự promote từ tổng số roadmap hoặc checkbox trong báo cáo.

**Authorization hiện tại — Final Product Stabilization & Manual UAT Preparation:** ổn định R1–R7 trên `binhdevk4`, chuẩn hóa development accounts và demo dataset bằng scoped idempotent updates, sửa lỗi thực sự còn tồn tại, kiểm chứng delta và chuẩn bị [Manual Product UAT Guide](../testing/R1-R7-MANUAL-PRODUCT-UAT-GUIDE.md). Không audit/implement lại các phần đã PASS nếu không có thay đổi liên quan; không reset/reseed toàn DB, xóa nghĩa vụ lịch sử, commit, merge, deploy hoặc mở R8/R9. Sau bàn giao dừng để user thực hiện Manual UAT. Historical commit authorization ngày 2026-10-12 không áp dụng cho task này.

**Ủy quyền bổ sung — Creator Plan 3 (2026-10-21):** triển khai khóa học Creator trong phạm vi gap thực tế và bổ sung Creator Learning Paths theo addendum tại §10. Creator path là chuỗi nội dung tùy chọn riêng do Course sở hữu, tham chiếu Course đã publish của chính Creator, canonical Item đã publish hoặc link miễn phí HTTPS; đây không phải canonical Roadmap hay My Roadmap, không sao chép body Item, không áp thứ tự bắt buộc, không cấp entitlement và không thay đổi giá/quyền Course. Public path chỉ là bề mặt Creator phụ, không thêm mục top-level cạnh `/roadmaps`. Giữ nguyên các giới hạn Plan 3: không mở Plan 4–6, R6/R8/R9, không chạy SePay/thanh toán thật, deploy, human study, commit hoặc push.

**Ủy quyền bổ sung — Creator Skill và Course chứa Skill (2026-10-21):** theo yêu cầu người dùng, Creator có thể tạo Skill như một tài nguyên học đầy đủ, có các bài học và mức giá miễn phí/trả phí; Course có thể chứa snapshot của nhiều Skill đã publish của chính Creator. Dùng Course/CourseVersion, versioning/publish, Learning entitlement và Media binding hiện có; thêm discriminator/provenance additive. Skill Creator không phải Skill canonical, không tạo/sửa Item hoặc roadmap chuẩn. Một Skill standalone và Course chứa nó vẫn là hai tài nguyên Course với quyền mua/đăng ký độc lập; Course miễn phí không nhập nội dung từ Skill trả phí. Chỉ mở P3.7 trong Plan 3; giữ giới hạn Plan 3 phía trên và không mở Plan 4–6, R6/R8/R9 hoặc hoạt động production/provider/human.

**Quyết định sản phẩm bổ sung — Creator tự publish Course và Skill (2026-10-22):** khi Admin duyệt hồ sơ và cấp CreatorCredential ACTIVE, Creator có thể tự publish Course và Skill của mình mà không cần Admin duyệt riêng từng tài nguyên. Quyền này áp dụng cho các format Course hiện có, gồm `SINGLE_VIDEO`; Role vẫn là `CREATOR`, và publish luôn kiểm tra tài khoản hoạt động, credential hiện hành, ownership, readiness CourseVersion, media binding, giá và entitlement hiện có. Video vẫn phải thỏa hợp đồng transcript nguyên văn đã duyệt của CourseVersion/Media. Không mở quyền publish cho pending/rejected Creator, suspended/revoked credential, Creator khác hoặc Instructor legacy. Creator Learning Path và đề xuất mapping vào canonical Item vẫn có review riêng; không đổi canonical Roadmap/Item, publication hay quyền truy cập của nội dung khác.

**Ủy quyền bổ sung — Creator Plan 4 Q&A và FAQ (2026-10-22):** theo yêu cầu người dùng, triển khai P4.1–P4.4 trong [task plan](../../tasks/plans/creator/04-qa-and-faq.md). Quy tắc Q&A theo giá được bổ sung bên dưới. Giữ nguyên cam kết/version access hiện có. Course sở hữu policy; Learning sở hữu thread/FAQ; Notification tiếp tục dùng outbox/in-app path hiện hữu. Không thêm Q&A vào canonical Roadmap/Item. Không authorize production/provider-money operation, human study, commit/push hoặc work package tiếp theo.

**Quyết định sản phẩm bổ sung — Q&A theo giá Creator Course (2026-10-22):** Course miễn phí do Creator sở hữu cho phép bật hoặc tắt Q&A; Course trả phí phải publish với `QA_QUESTION` và support terms trong CourseVersion. Course owner kiểm tra policy giống nhau ở preflight và publish; Creator role lấy từ identity đã xác thực, không từ input client. Quy tắc áp dụng cho Creator `COURSE`, không đổi Skills hoặc legacy Instructor courses. Chỉ ảnh hưởng CourseVersion mới được publish; giữ nguyên phiên bản đã phát hành và enrollment pin lịch sử. Không thêm SLA phản hồi mặc định, không đổi entitlement/giá hoặc kiến trúc Q&A. Không mở Plan 5–6, R6/R8/R9, production/provider-money operation, human study, commit hoặc push.

**Disposition Creator Plan 4 (2026-10-22):** P4.1–P4.4 đạt technical acceptance bằng focused owner tests, migration Learning đã deploy/không còn pending, Course/Learning builds, Web TypeScript/production build và Playwright development journey đầy đủ. Chi tiết ở [Plan 4 checkpoint](../../tasks/plans/creator/04-qa-and-faq.md). **HUMAN VALIDATION PENDING** cho usefulness, workload, response capacity và response timing thực tế; technical PASS không chứng minh các tiêu chí đó hoặc đóng phase khác.

**Disposition bổ sung P4.5 (2026-10-22):** Course owner tests 37/37, Course service build, Web TypeScript/ESLint và focused Q&A tests pass cho policy giá miễn phí/trả phí. Authenticated Creator browser verification còn pending vì phiên Playwright hiện tại là guest và E2E safety guard không xác minh được Auth development database target; không tạo fixture hoặc thay đổi database trong lượt kiểm tra này. Human validation vẫn pending.

**Fresh published status:** Guest `/` và `/roadmaps` cùng Course public API ngày 2026-10-13 trả **20 PREVIEW**. R7/checkpoint WP07 claim “20 SUPPORTED” không khớp catalog hiện tại; Web badge đúng source. Giữ PREVIEW trong UAT và ghi outstanding trước R8/R9: phải có per-roadmap/outcome/branch editorial evidence và owner publication mới được promote; task này không tự đổi badge, republish toàn shared draft hoặc suy support PASS từ số test.

**Manual UAT configuration:** dùng mật khẩu development đã có trong local `NEXEDU_DEMO_PASSWORD` theo xác nhận user; không ghi giá trị vào source/tài liệu. Google OAuth giữ cơ chế hiện có, config Auth đã có đủ bốn trường cần thiết; start/capability không tự chứng minh callback thành công. Notification thiếu SMTP host/user/password; **user đã defer chức năng gửi email trong lượt này**, không yêu cầu thực hiện nhận reset email hoặc claim SMTP delivery PASS. Email/password login và các trạng thái validation/recovery khác tiếp tục trong technical scope.

Kết quả delta stabilization và disposition bàn giao tại [checkpoint §9](../../tasks/audits/roadmap-centric/WORK-SESSION-CHECKPOINT.md#9-final-product-stabilization--manual-uat-preparation--2026-10-13): **READY FOR MANUAL UAT WITH DOCUMENTED LIMITATIONS**. Guide có141 ca thực hành; các ca thiếu fixture/configuration được ghi riêng. Runtime cũ từng dừng trong phiên, đã khôi phục normal development services background và kiểm lại API/browser; trigger cũ còn chưa rõ. Manual UAT chưa phải human PASS hoặc authorization phase mới. Public Creator mapping demo còn thiếu fixture an toàn vì publication sẽ xuất bản toàn shared draft đang có thay đổi ngoài phạm vi; không dùng historical technical fixture ở §8 để suy rằng fixture public hiện tại đã sẵn sàng. Dừng sau bàn giao để user tự kiểm thử và gửi feedback; R8/R9 chưa mở.

### Checkpoint lịch sử — 2026-10-12

**Authorization bổ sung sau bàn giao UAT, 2026-10-13:** user yêu cầu commit local các thay đổi R1–R7 trên `binhdevk4`; không push, merge, deploy hoặc mở R8/R9. User bắt đầu Manual UAT từ Guest và sẽ gửi feedback theo role; lỗi UI sẽ giao Agent khác xử lý. Các giới hạn dữ liệu/provider và disposition UAT ở trên giữ nguyên. Prohibition commit trong lượt stabilization trước là lịch sử trước authorization này.

**Authorization bổ sung sau bàn giao UAT, 2026-10-13:** user yêu cầu commit local các thay đổi R1–R7 trên `binhdevk4`; không push, merge, deploy hoặc mở R8/R9. User bắt đầu Manual UAT từ Guest và sẽ gửi feedback theo role; lỗi UI sẽ giao Agent khác xử lý. Các giới hạn dữ liệu/provider và disposition UAT ở trên giữ nguyên. Prohibition commit trong lượt stabilization trước là lịch sử trước authorization này.

**Authorization bổ sung, 2026-10-12:** sau bounded stabilization, user yêu cầu commit local code/tài liệu trên `binhdevk4`, **không push**. Chỉ authorization commit được cập nhật; R5/R6 partial, H1 OPEN, SePay DEFERRED và R7 plan-only giữ nguyên. Các prohibition commit trong checkpoint phiên trước là lịch sử trước yêu cầu này.

Đây là **Master Plan duy nhất** cho product direction, target model, implementation phases và trạng thái tương lai. R1–R4 CLOSED trong technical scope lịch sử; Course development dùng PostgreSQL Docker local, năm owner database Neon còn lại giữ nguyên. **Authorization hiện tại (2026-10-12): NexEdu R1–R6 Final Stabilization & R7 Implementation Planning trên `binhdevk4`; được sửa source và chạy development tests, không reset/reseed, implement R7, mở R8/R9, commit, merge hoặc deploy.** Working tree chưa commit được bảo toàn; source/runtime mới quyết định behavior. Plan hoặc technical PASS không authorize closure phase khác, production operation hoặc human study. **SePay Real Webhook/QR Integration — DEFERRED** theo chỉ đạo bổ sung: không tunnel/provider calls/signed real webhook trong task này, chỉ safe unit/contract/mock/synthetic payment logic; sandbox credentials đã lộ phải rotate trước lần tích hợp provider tiếp theo, không sử dụng hoặc ghi lại giá trị.

- **Quyết định:** NexEdu là nền tảng học công nghệ lấy roadmap làm trung tâm, với tri thức cốt lõi miễn phí, tài nguyên được tuyển chọn, tiến độ tự quản lý và lộ trình cá nhân linh hoạt.
- **Đã có:** foundation và pipeline canonical R1 đã kiểm chứng trên development runtime; source modules và canonical corpus dùng cùng một model. Counts không chứng minh coverage.
- **Work package đã hoàn tất:** R1 trên một canonical model sạch, không compatibility/versioning Roadmap; dataset → validation → coverage → relations/branches → importer → editorial → runtime. R2 bổ sung Home/Explore/search, graph/sections và Item drawer/full page trên chính published catalog đó.
- **Trạng thái:** R0 direction finalized; R1–R4 giữ historical technical closures. Fresh stabilization đã chạy normal runtime/smoke, read-only R1 và selected R2–R4 owner/browser regression; không gọi đó là nghiệm thu lại mọi coverage/historical requirement. **R5 OPEN — PARTIAL RUNTIME VERIFIED / FULL TECHNICAL ACCEPTANCE PENDING; R6 STABILIZATION IN PROGRESS — FULL CUTOVER NOT VERIFIED**. Critical source/contract corrections có focused evidence, ARTICLE submission/revision/approval/publish và mapping moderation đã chạy; full public handoff, exact media bytes/caption matrix, changed-journey recovery/accessibility và preservation/rollback còn gate riêng. [R6 Plan §11](../../tasks/audits/roadmap-centric/R6-IMPLEMENTATION-PLAN.md#11-r1r6-final-stabilization--current-disposition) giữ current ledger; §1–10 là baseline gap review trước stabilization. **R7 BLUEPRINT COMPLETE / IMPLEMENTATION ENTRY NOT READY**, xem [R7 Implementation Plan](../../tasks/audits/roadmap-centric/R7-IMPLEMENTATION-PLAN.md); chưa triển khai. H1 actual Course V1/V2 recovery vẫn OPEN; không claim historical purchased delivery restored, không repin/fabricate. Public catalog vẫn PREVIEW/DRAFT; không tự promote SUPPORTED hoặc deploy.
- **Không cần reconcile lại ý tưởng cũ:** Goal, Pack, Knowledge catalog, Path và framework không còn là các hướng sản phẩm song song. Các disposition và cách bảo toàn lịch sử được chốt ở §8–9.
- **HUMAN VALIDATION PENDING:** usefulness, learning effectiveness, reviewer capacity/SLA thực tế và willingness-to-pay chưa được chứng minh. Điều đó không chặn development/technical acceptance bằng fixtures được ghi nhãn rõ.

**Latest resumed stabilization, 2026-10-12:** bounded ARTICLE recovery/language/freeze→unlock và generic Creator Step1 label accessibility đã sửa, actual Axe390/1440 verified. Selected browser/API11/11 exit0, sau final Creator-list/Admin cleanup narrow2/2 exit0; Web39 files/135 PASS, TS/build exit0, scoped ESLint0 errors/5 legacy warnings, safe synthetic Payment60/60 và gateway/six-service smoke12/12 PASS. Exact legacy alias giữ catalog context; GoalPlan/Community410 không tạo owner rows. Paused Course DRAFT revision4 giữ nguyên, resumed-task fixtures archive qua owner API. Bounded captured Learning/Payment/Media/Notification fingerprints và Course catalog state không đổi; không full before/after/rollback acceptance. [R6 ledger §11.6](../../tasks/audits/roadmap-centric/R6-IMPLEMENTATION-PLAN.md#116-resumed-stabilization--2026-10-12) giữ commands/failures/limitations. R5/R6 vẫn partial, public handoff/access/selection/caller/preservation gates và H1 còn OPEN; R7 plan bổ sung interface/test-cycle map, **chưa triển khai**.

Source/config và runtime quyết định behavior hiện tại; tài liệu này quyết định behavior đích. ADR tiếp tục bảo vệ invariant kỹ thuật trong phạm vi áp dụng (§11), không tạo một product roadmap khác. Khi phát hiện lệch source/target, ghi gap vào phase tương ứng; không sửa lịch sử thành “đã đạt”.

`docs/roadmap/MASTER-PRODUCT-ROADMAP.md`, `docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`, master plan/target model/reconciliation cũ trong `tasks/audits/roadmap-centric/`, các M-register và knowledge-first plans là **SUPERSEDED FOR PRODUCT DIRECTION**. Chỉ dùng chúng làm nguồn lịch sử. Báo cáo test, snapshot, fingerprint, migrations và research observations giữ nguyên giá trị bằng chứng trong phạm vi/ngày ghi nhận. Tài liệu implementation sau này chỉ chi tiết work package của Master Plan này; không được tự tạo authority hoặc phase order khác.

18 tài liệu direction/roadmap/blueprint/target/implementation-plan cũ đã được archive nguyên body thành `.historical.md` cùng thư mục; đường dẫn cũ chỉ là redirect ngắn tới Master Plan và historical copy. Các M-register/audit còn giữ nguyên đường dẫn được gắn banner historical trực tiếp. [Audit archive index](../../tasks/audits/README.md) chỉ giúp tìm bằng chứng, không có phase/model/status authority riêng. Skills còn trỏ old roadmap đi qua redirect này; không lấy archived assertions làm lệnh thực thi.

## 1. Sản phẩm cuối cùng và giới hạn cam kết

NexEdu giúp người học chọn một nghề hoặc kỹ năng, hiểu bức tranh kiến thức và thứ tự hợp lý, học từng chủ đề từ key content tiếng Việt hữu ích, có ví dụ/tự kiểm tra khi phù hợp, chọn tài nguyên bổ sung và quay lại đúng chỗ đang học. Người dùng có thể bắt đầu trực tiếp từ **Role-based** hoặc **Skill-based roadmap**; không phải chọn Goal/Pack, mua khóa học hay qua onboarding AI trước.

**Role roadmap** mô tả nền tảng và các nhánh thực hành của một vai trò. **Skill roadmap** đi sâu vào một công nghệ/kỹ năng; không phải con bắt buộc của Role. Cùng một kiến thức có thể được dùng trong nhiều roadmap với ngữ cảnh khác nhau. HTML, CSS, xác thực hay thống kê vẫn có Items đầy đủ dù chưa có roadmap riêng được quảng bá cho từng chủ đề.

Ba lớp giá trị trong mỗi Item:

1. **Key knowledge / Core Content:** platform chịu trách nhiệm biên soạn, rà soát và duy trì; miễn phí, đủ giải thích phạm vi đã hứa, không phải đoạn teaser ép mua.
2. **Free Resources:** nguồn học trực tiếp được tuyển chọn, ghi ngôn ngữ, tác giả/tổ chức, mức độ, phần kiến thức hỗ trợ và tình trạng truy cập. Link tới homepage không mặc nhiên là tài liệu học hợp lệ.
3. **Creator Resources:** tài nguyên bổ sung sâu hơn, có thể miễn phí hoặc Premium. Resource dùng để mở rộng một Item phải gắn đúng Item và Course selector. Theo ủy quyền bổ sung ngày 2026-10-21, Creator cũng có thể phát hành một Skill có nội dung học đầy đủ bằng Course aggregate và nhập snapshot Skill cùng tác giả vào Course khác; loại tài nguyên này không sửa canonical Item/roadmap. Creator origin và access tier là hai thuộc tính khác nhau; việc trả tiền không mua được mastery, thứ hạng canonical hay quyền đổi curriculum.

NexEdu có identity/UI riêng. roadmap.sh là nguồn tham khảo mạnh cho coverage, Items, relationships, order/branches, resource candidates và **content bootstrap trong development**. Theo chỉ đạo PO, Agent được dựa trên nội dung tham khảo để tạo tóm lược/paraphrase tiếng Việt ban đầu có provenance rõ; NexEdu/Admin rà soát, thay thế và bổ sung về sau. Không cần đợi tự viết lại mọi kiến thức từ đầu mới xây foundation. Monetization ban đầu kế thừa mua tài nguyên Course đã version hóa; không thêm subscription, quảng cáo hoặc phí bắt buộc cho core/tiến độ/My Roadmap trong kế hoạch này.

Đối tượng đầu tiên là người tự học công nghệ bằng tiếng Việt: sinh viên, người chuyển ngành và developer bổ sung kỹ năng. Phạm vi hỗ trợ phải công bố cụ thể là nền tảng/thực hành tương ứng, không hứa “job-ready”, bao phủ toàn bộ nghề, chứng nhận năng lực hay hiệu quả học tập từ việc tick tiến độ.

Roadmap chuẩn là **template hướng dẫn**, không curriculum cưỡng chế. Flow chính: **Role-based / Skill-based → Roadmap → Item → Key Content → Free Resources / Creator Premium Resources → Progress → My Roadmap linh hoạt**. User mở bất kỳ Item/nhánh nào, đánh dấu đã học hoặc bỏ qua theo nhu cầu; clone/customize là lựa chọn khi muốn thay cấu trúc, không điều kiện để được học tự do.

### Các phương án đã cân nhắc

| Phương án | Giá trị / chi phí | Quyết định |
|---|---|---|
| Course/Goal/Pack là đơn vị chính, thêm roadmap như lớp điều hướng | Tái sử dụng UI nhanh nhưng vẫn nhiều catalog, ép kiến thức phụ thuộc course/pack | Bỏ làm product target; giữ delivery/evidence cũ |
| Roadmap độc lập chứa bản sao toàn bộ bài học | Dễ author từng lộ trình; nội dung và tiến độ trùng, sửa một chủ đề phải sửa nhiều nơi | Không chọn |
| Canonical Items dùng chung + cấu trúc roadmap cục bộ + personal composition | Giải quyết reuse, curriculum có nhánh và quyền tự chủ; cần quản lý identity/coverage rõ | **Chọn**, phát triển từ foundation hiện có |

Không thêm graph database, knowledge-framework engine, service mới hay Agent orchestration để giải bài toán có thể đáp ứng bằng owners hiện có và dữ liệu có cấu trúc.

## 2. Hiện trạng đã kiểm tra và khoảng cách

Source được đối chiếu với working tree hiện tại, bao gồm thay đổi đã có trước task; không đồng nhất source chưa commit với lỗi hoặc phần phải làm lại. Các số DB bên dưới là checkpoint read-only đã xác minh trong lượt audit trước cùng ngày 2026-10-10, không phải query database mới trong lượt final reconciliation này. Source chính: [shared roadmap contract](../../packages/types/src/roadmap.ts), [Course owner](../../services/course-service/src/roadmap/roadmap.service.ts), [Learning owner](../../services/learning-service/src/roadmap/roadmap-progress.service.ts), [Course schema](../../services/course-service/prisma/schema.prisma), [Learning schema](../../services/learning-service/prisma/schema.prisma), [Web roadmap journey](../../apps/web-client/src/components/roadmap/roadmap-journey.tsx).

| Bằng chứng | Quan sát ngày 2026-10-10 | Ý nghĩa / giới hạn |
|---|---|---|
| DB development Course, aggregate-only `BEGIN READ ONLY`, target qua resolver hiện có | Draft/reviewed/published revision 7; 5 publications; snapshot có 20 roadmaps, 34 items, 119 placements, 78 resources, 111 sources | Foundation thật, không phải chỉ spec/seed; số lượng không chứng minh đủ coverage |
| Publication | Revision 7, hash `5f306c6093b89e815bb148ca6297cf86108ca6e5bdb1872890dbb9b5fc3146ae`, published `2026-10-10T10:01:06Z` | Khớp [technical acceptance lịch sử](../../tasks/audits/roadmap-centric/TECHNICAL-ACCEPTANCE.md); không chạy lại bộ E2E trong task planning |
| DB Course lịch sử | 30 GoalLearningPacks, 124 LearningUnits, 12 PlatformLearningPaths / 16 versions, 75 KnowledgeNodes / 1.578 node publications, 7 KnowledgeResourceMappings | Nhiều dòng lịch sử còn tồn tại; không thể cleanup bằng xóa taxonomy |
| DB Learning, read-only lịch sử | 0 RoadmapItemProgress rows; 3 progress states và 3 cursors trong model cũ | Đã được reset trong canonical development migration; không là compatibility requirement |
| Migrations development | Course: 40 applied, 0 failed, mới nhất `20261010160000_roadmap_editorial_audit`; Learning: 35 applied, 0 failed, mới nhất `20261010140000_roadmap_progress` | Không cần “tạo foundation revision 1” như plan cũ |
| Source Course tại checkpoint lịch sử | Draft JSON, global CAS revision, independent review, immutable publication; public/internal/admin API | Superseded cho Roadmap: hiện dùng một draft và một published canonical dataset; CAS chỉ chống ghi đè, không là content version |
| Source Web/Learning | Section/list viewer, item page, lựa chọn nhánh, progress, cursor, Admin JSON editor | Chưa có visual viewer/drawer hoàn chỉnh, My Roadmap composer và editorial UI đủ dùng hàng ngày |
| Corpus review lịch sử | 28 accepted-bounded / 40 families, 10 partial, 2 deferred; 34 Items | Chỉ là bounded technical/editorial checkpoint; **không phải 70% coverage của từng roadmap** |
| Progress contract | API: `NOT_STARTED`, `LEARNING`, `REVIEWED`, `COMPLETED`; DB bỏ row khi NOT_STARTED | Plan cũ dùng DONE/SKIP không đúng behavior; target giữ contract và bổ sung skip theo ngữ cảnh (§5) |

Giới hạn audit: query live chỉ đọc aggregate, không đọc dữ liệu cá nhân hoặc secret; không kiểm tra lại toàn bộ hành trình UI/backend trong task này. Kết quả test, số Q&A/nguồn và M-stage closures trước đây là historical evidence, không được nâng thành fresh runtime PASS hay human PASS.

## 3. Core user journey và information architecture

### Learner / guest

1. Mở Home: landing page giới thiệu định hướng học tập chuẩn hóa của NexEdu, triết lý đào tạo, hành trình 4 bước, Role/Skill roadmaps tiêu biểu và tài nguyên Creator. Mở `/roadmaps`: catalog tìm kiếm theo tên/alias, lọc Role và Skill, xem trạng thái hỗ trợ và phạm vi. Không số người học/thịnh hành giả.
2. Chọn roadmap: thấy mục tiêu, kiến thức đầu vào, scope, phần cốt lõi, khuyến nghị, lựa chọn thay thế, nhánh và chuyên đề tùy chọn. Graph và section view dùng cùng dữ liệu; đường nối có ý nghĩa được ghi rõ.
3. Click Item: mở drawer trên màn hình phù hợp, full page trên màn hình nhỏ/deep link; đọc key content, ví dụ/tự kiểm tra nếu có giá trị, Free Resources, tài nguyên Creator có thể dùng. Back/forward và URL giữ context và vị trí xem.
4. Đọc core/resources không cần login. Login chỉ khi lưu tiến độ, nhánh, notes hoặc My Roadmap; sau login quay lại đúng Item. Chưa chọn nhánh vẫn được mở nội dung; hệ thống chỉ giải thích vì sao chưa chọn được bước tiếp theo.
5. Đánh dấu đang học/đã xong, bỏ qua theo roadmap, tiếp tục học. Có thể dùng roadmap chuẩn ngay mà chưa cần clone.
6. Khi muốn tùy biến: clone hoặc tạo My Roadmap trống, thêm/bớt Items, thay nhánh, group/order/notes, thêm private item/link. Có cảnh báo thiếu nền tảng; không khóa người dùng khỏi nội dung.
7. Quay lại Home/My Roadmaps: mở đúng cursor trên catalog hiện tại. Mua tài nguyên Premium chỉ là một nhánh tùy chọn trong hành trình này.

### Navigation đích

Một entry landing: **Trang chủ** (`/`); một entry khám phá canonical: **Lộ trình** (`/roadmaps`); một entry học cá nhân: **Lộ trình của tôi** (`/my-roadmaps`, sau R4); **Tài nguyên đã mua/Lịch sử học** giữ trong tài khoản; **Creator Studio** theo capability; **Admin** theo quyền. Creator paths có public route `/creator-paths` như bề mặt phụ trong nội dung Creator, không thành mục top-level hay catalog canonical cạnh `/roadmaps`. Search canonical vẫn nằm trong `/roadmaps`. Không đồng thời quảng bá Goals, Packs, Knowledge Paths và Roadmaps trên menu chính.

Home cho guest là landing page giới thiệu giá trị nền tảng, sơ đồ mẫu chuẩn hóa, 4 bước học tập, Role/Skill roadmaps nổi bật, nội dung Creator và cam kết minh bạch. Home cho người quay lại ưu tiên Continue cùng khả năng khám phá. Khám phá và tìm kiếm toàn diện nằm tại `/roadmaps`. Các deep link course/enrollment/certificate/order cũ vẫn mở đúng tài sản/lịch sử; không redirect hàng loạt sang homepage hoặc roadmap không tương đương.

### Creator / Admin

Creator đăng ký một identity riêng với role `CREATOR` ngay từ đầu; không nâng cấp Learner/User thành Creator và không tạo tài khoản khi duyệt hồ sơ. Hai loại tài khoản dùng chung Auth service, User model, đăng nhập và cơ chế email duy nhất. Creator có thể học như learner bằng tài khoản Creator. Admin duyệt application để cấp `CreatorCredential`; role không đổi, và Creator chưa được duyệt chưa có quyền authoring/publish. Creator có `CreatorCredential` ACTIVE tự publish Course và Skill do mình sở hữu sau khi owner kiểm tra readiness; không cần Admin duyệt từng Course/Skill. Creator có thể xem preview và đề xuất mapping vào Items kèm phạm vi/giá trị bổ sung/quyền sử dụng; các mapping này và Creator Learning Path tiếp tục được Admin/editor rà soát riêng.

Creator có thể biên soạn **Creator Learning Path** như một chuỗi chặng tùy chọn tham chiếu Course đã publish của chính Creator, canonical Item đã publish và nguồn học ngoài miễn phí HTTPS. Path là thực thể độc lập do Course sở hữu, không sửa/sao chép canonical Roadmap hoặc nội dung Item, không biến thành My Roadmap của learner và không bắt buộc người học đi theo thứ tự. Public path được tìm trong bề mặt Creator phụ; Role/Skill Roadmap vẫn là catalog canonical và entry khám phá chính.

Admin quản lý canonical Roadmaps, Items, relationships, coverage, nguồn và mappings bằng form có preview/diff/validation. Editor và reviewer phải là actor khác cho cùng revision; dev có thể dùng hai development identities. Review fixture chứng minh separation of duties, không chứng minh có nhân lực biên tập thật.

## 4. Canonical model và ownership

Authority duy nhất: **Roadmap → Groups → Items → Relations/Branches/Choices → Resources + Coverage/Provenance**. Roadmap không có content version, schema version, historical publication registry hoặc adapter. Stable IDs giữ identity khi sửa nội dung/order. CAS revision chỉ chống ghi đè đồng thời, không thuộc identity nội dung hoặc progress.

Course sở hữu một catalog có draftDataset và publishedDataset. Draft → Review → Publish; reviewer phải khác mọi editor của bản nháp. Review bind hash của đúng draft, mọi save hủy review; publish thay bản public sau validation. Draft không xuất hiện ở public. Một Item có title/summary/content/provenance trực tiếp; nhiều roadmap dùng cùng Item ID. Groups và placements giữ ngữ cảnh/order/importance cục bộ. Relations phân biệt PREREQUISITE và RECOMMENDED_BEFORE; không khóa quyền đọc hay học. Branch membership và ChoiceSet explicit, mỗi offered route có prerequisite closure.

Core bắt buộc: scope, inScope/outOfScope, outcomes, coreIdeas có explanation/sourceIds/outcomeIds và provenance. Examples/reviewQuestions/practice optional, thiếu hoặc rỗng hợp lệ. Source ghi title/publisher/url/language/version của tài liệu bên ngoài/accessedAt/useBasis. Version của external source không phải version Roadmap. Resources và ItemResourceMappings dùng stable IDs/outcome IDs; coverage trỏ đúng outcome/core ideas/free resources, không suy từ số nodes. Links giữa roadmaps chỉ là further-learning guidance.

Admin forms/preview/diff/validation là workflow chính; JSON chỉ diagnostics/import. Invalid/network/409 giữ bản sửa. 409 tải bản hiện tại để đối chiếu và người dùng quyết định trước khi lưu tiếp. Seed/import dùng cùng validator và owner API; không bypass review/publish.

Premium selectors tiếp tục trỏ chính xác CourseVersion SECTION/LESSON/RESOURCE. Giá, entitlement, sale/revocation và protected delivery do Course/Payment/Learning/Media owner quyết định; mapping không cấp quyền mua/xem. Không thay Course, payment hoặc enrollment versioning.

Creator Learning Path là aggregate riêng trong Course owner: draft/review/public snapshot giữ metadata và stable references đến Course, canonical Item hoặc external free link. Course xác thực quyền sở hữu và published state của Course references; public read chỉ trả snapshot đã publish, rồi resolve Course availability/access/price bằng owner contract hiện có. Path không materialize vào `RoadmapCatalogState`, không lưu canonical Item body, không tạo purchase/enrollment/progress riêng.

Course: canonical/editorial/catalog/mapping; Learning: self-reported progress/cursor/choices và My Roadmap ở phase sau; Auth: identity/capability/session; Payment: commerce; Media: protected delivery. Web gọi qua Kong, ApiResponse giữ success/code/message/data/trace_id; identity từ Gateway, internal dùng x-internal-secret. Không đọc DB của service khác, không thêm service mới.

## 5. Progress và My Roadmap

Learning status dùng stable (userId,itemId), chia sẻ giữa roadmaps: NOT_STARTED, LEARNING, REVIEWED, COMPLETED. REVIEWED là tự khai báo, không là mastery. Cursor/choices dùng (userId,roadmapId); CAS progress revision chống lost update. Public luôn đọc catalog đã publish hiện tại. Không pin/adoption/migration progress giữa phiên bản Roadmap; development data cũ được reset.

R3 đã hoàn thiện local skip, notes, Continue và progress denominator. Skip cục bộ không đổi shared learning status. Core denominator là unique REQUIRED Items của route đã chọn; unresolved required choice không báo 100%, skipped không giả COMPLETED. Không có required Items thì báo chưa đặt mục tiêu, không báo hoàn tất. Recommended/optional counts tách rõ. Cursor user chọn vẫn được resume khi branch chưa chọn hoặc prerequisite chưa hoàn thành; gợi ý không là gate.

R4 đã hoàn tất PersonalRoadmap PRIVATE do Learning sở hữu: clone cấu trúc/stable Item references hoặc tạo blank, groups/placements/relations/choices/notes, reorder/add/remove/undo/archive/restore và CAS recovery. Không copy core thành canonical Item khác. Private custom item/link không sửa platform curriculum. Switching branch/remove/re-add không xóa shared progress. MY ROADMAP TECHNICAL PASS ngày 2026-10-11 trên Course PostgreSQL Docker local; phạm vi và giới hạn lịch sử ghi tại checkpoint R4.

## 6. Coverage: điều kiện được tuyên bố hỗ trợ

### 6.1 Không dùng số roadmap hoặc một tỷ lệ chung để che khoảng trống

Danh mục đích giữ **7 Role / 13 Skill** làm phạm vi phát triển, không nhận tất cả là supported ngay. Trạng thái scope tách workflow Draft → Review → Publish: `DRAFT`, `PREVIEW`, `SUPPORTED`, `RETIRED`. Canonical development publication hiện có **20 Master Plan roadmaps PREVIEW**; source/API/UI hiển thị đúng nhãn này. **50 roadmaps mở rộng cho testing vẫn được giữ dưới DRAFT**, có trong corpus/Admin/internal snapshot, chưa đưa vào public catalog hoặc coi là supported.

Branch có cùng support lifecycle, scope và coverage manifest riêng. Roadmap có thể SUPPORTED với một tập offered branches đã đạt gate (ví dụ Backend — Java/Spring/PostgreSQL); title/summary/filter phải nói rõ phạm vi đó, liệt kê branch PREVIEW/chưa cung cấp riêng. Branch chưa pass không được chọn vào supported route hoặc tự included trong progress. Nếu chưa có một route hoàn chỉnh với shared core và ít nhất một branch pass, parent roadmap vẫn PREVIEW. AI/ML hub luôn phân biệt ML và AI application, không dùng thành công của một track để quảng bá cả hai.

`SUPPORTED` nghĩa đủ **100% required và recommended knowledge/outcomes trong scope công bố**, trên từng offered branch, với key content hữu ích và free resources học được thực tế. Questions/examples/practice không là quota hay điều kiện mặc định. Optional extensions được ghi riêng, không dùng để bù lỗ core. Không lách gate bằng đổi toàn bộ chỗ thiếu thành optional: manifest phải đối chiếu benchmark và rationale scope được reviewer độc lập duyệt. Không gọi một branch-only roadmap là hỗ trợ toàn bộ nghề.

Mỗi requirement có ID ổn định, outcome có thể quan sát, mapping đến Item/key-content section/free resource và optional enrichment nếu có và trạng thái `ACCEPTED/PARTIAL/MISSING/OUT_OF_SCOPE`. Một family gồm nhiều outcomes chỉ accepted khi tất cả outcomes trong scope đạt. 40 families cũ là seed cho inventory, không là giới hạn knowledge hoặc mẫu số mới cho 20 roadmaps. Không đặt quota Items để thay chất lượng.

Giữ **crosswalk đầy đủ 40 families lịch sử** như invariant đối chiếu, không như tỷ lệ release: mỗi family phải map đến roadmap/branch requirements hoặc có OUT_OF_SCOPE rationale và independent approval, giữ status/evidence cũ song song với status mới. Không xóa một family khỏi checklist để tăng phần trăm. Minimum scopes §6.2–6.3 không được giảm bởi manifest cấp dưới; muốn đổi phải sửa Master Plan, và public scope/omissions phải phản ánh đúng thay đổi. Như vậy mẫu số mới sâu hơn mà không âm thầm hạ benchmark.

Các cổng bắt buộc cho từng roadmap:

1. Scope/audience/prerequisites/versions và exclusions rõ; so sánh roadmap.sh + ít nhất một nguồn curriculum/official phù hợp; snapshot nguồn theo ngày.
2. Mọi required/recommended topic/outcome có key content tiếng Việt đúng, giải thích bản chất, giới hạn và giá trị sử dụng; có thể là reviewed paraphrase bootstrap. Không chỉ là title/link hoặc generic filler. Examples/questions/practice chỉ thêm khi giúp hiểu/thực hành nội dung; không bắt buộc mỗi Item có bộ câu hỏi hoặc đáp án.
3. Mỗi required/recommended Item trong scope và mỗi offered choice candidate có nguồn free trực tiếp đã đọc kiểm tra; còn ít nhất một nguồn dùng được tại release, canonical core không phụ thuộc checkout/provider. Optional extension thiếu nguồn chỉ được giữ nhãn PREVIEW, không tính vào supported coverage.
4. Relations/order/branch/choice đúng và có reason: mỗi offered candidate đều có content/resources đủ, mọi valid route có prerequisite closure; kiểm một route đại diện mỗi branch cộng validator cho tất cả choice combinations để tránh dead end. Candidate thiếu vẫn PREVIEW, không quảng bá supported. Required foundation không trả phí; order/prerequisites chỉ hướng dẫn tự học.
5. Independent editorial review đúng draft + structural/content validation; review development/Agent được ghi nhãn đúng, không đổi thành human effectiveness.
6. R1 đạt CONTENT READY, R2 chứng minh guest đọc được, R3 chứng minh progress/resume và minimum mobile/keyboard mới public SUPPORTED. My Roadmap, Creator resources và full UI/UX polish không chặn một free roadmap đã đạt gate; final integrated UX ở R7.

### 6.2 Role coverage đã chốt

Mỗi cụm sau là một họ outcomes phải được phân rã thành requirement records trong R1 và các đợt coverage kế tiếp; không phải một Item khổng lồ. Tất cả cụm trước dấu “Mở rộng” là required/recommended cho scope công bố. Bảng này là minimum scope, không giao cho implementer tự chọn lại sản phẩm.

| Role / scope hỗ trợ | Knowledge và relationships tối thiểu | Nhánh và minh họa giá trị (không quota bài tập) |
|---|---|---|
| **Backend** — xây API có DB và deploy được | Programming/debugging; Git/Linux/HTTP/DNS/TLS; language/runtime; SQL/data modeling/transactions/indexes; APIs/validation/errors/pagination; auth/session/authorization/security; cache/invalidation; background work/queues/idempotency; tests; deploy/config/secrets/CI; logs/metrics/performance; distributed failure fundamentals | R1 chuẩn bị nhánh **Java + Spring Boot + PostgreSQL**. API có ownership, transaction, tests, deployment và diagnosis. Node/Python chỉ offered khi đủ riêng ở đợt B/D; Mở rộng: advanced distributed architecture, vendor breadth |
| **Frontend** — ứng dụng web responsive/accessibility | Semantic HTML/forms; CSS layout/responsive; JS/DOM/events/browser; HTTP/storage/security; TS; React/render/state/effects; routing/forms/data/loading/error; build/package tools; testing; accessibility; performance/SEO và deploy | Nhánh React/TypeScript; app fetch API, form validation, keyboard flow, performance diagnosis. Không yêu cầu học mọi framework; CSS/HTML core không thể thay bằng một Item React |
| **Full Stack** — delivery một web app end-to-end | Dùng chung Frontend + Backend foundations, auth/session across client/server, API contract, schema/migrations, data integrity, end-to-end testing, deployment/observability và recovery | Nhánh React/TypeScript + Node.js + PostgreSQL ở đợt B; project kết nối thật xuyên các lớp. Không cộng 2 roadmap và gọi tự động complete |
| **DevOps** — vận hành ứng dụng trên một stack rõ | Linux/shell/process/service/storage; networking/DNS/TLS; Git/scripting; cloud/IAM primitives; Docker; CI/CD/artifact/release/rollback; IaC/state; Kubernetes; secrets/security; telemetry/SLO basics; backup/restore và incident diagnosis | Một cloud/lab path có prerequisites/cost labels; build-deploy-rollback + restore. Mở rộng: multi-cloud, deep SRE/service mesh; không coi IaC và cloud chỉ là optional để pass |
| **QA** — kiểm thử có chiến lược và automation | SDLC/risk; test design/boundary/equivalence/state transitions; exploratory/bug reporting; HTTP/API/SQL; test data/environment; unit/integration/E2E concepts; browser automation; accessibility/performance/security basics; CI/reports/flaky-test diagnosis | Nhánh Playwright cho automation; test plan và suite phát hiện lỗi có chủ đích, report reproducible. Manual/exploratory là outcome thực hành, không chỉ danh sách tools |
| **Data Engineer** — pipeline đáng tin cậy | Python/SQL/Linux/Git; relational/data modeling; ingestion/ETL/ELT; warehouse/lake/storage formats; batch/stream semantics; orchestration/retries/idempotency; quality/lineage/schema evolution; distributed processing; privacy/security; monitoring/cost | Pipeline ingestion → transform → analytical model với quality checks, late/duplicate data và backfill. Một stack minh họa, không yêu cầu mọi vendor |
| **AI/ML Engineer** — hub có hai track phân biệt | Shared Python/data handling/math/statistics/experimental reasoning; **ML track:** feature engineering, baseline/model training, leakage/splits/metrics, generalization/error analysis, DL foundations, serving/versioning/drift; **AI application track:** model/API capabilities, prompting/structured outputs, retrieval/embeddings/RAG, evaluation, injection/privacy, latency/cost/monitoring | Hiển thị chọn ML hoặc AI application, không nói hai nghề tương đương. Dataset evaluation + serving cho ML; grounded app + evaluation cho AI app. Chỉ track đã pass được chọn; scope nhãn phải nói rõ. Việc dạy AI không mở AI Help/Agent runtime NexEdu |

### 6.3 Skill coverage đã chốt

| Skill | Minimum outcomes / deepening boundary | Quan hệ / ví dụ ứng dụng khi hữu ích |
|---|---|---|
| **Java** | setup/JDK/JVM; types/control/functions; OOP/interfaces/composition; collections/generics/equality; exceptions/resources; I/O; streams/lambdas; concurrency basics; JVM memory/debugging; Maven/Gradle concept; testing | Sau programming foundations; Spring là deep link, không bắt buộc để học Java. Viết/debug/test ứng dụng xử lý dữ liệu |
| **Python** | runtime/env/packages; types/control/functions; collections/iteration/generators; modules; exceptions/context managers; OOP/typing; files/data; dependency management/testing/debugging; async/concurrency distinctions | Dùng lại ở data/ML/backend; script/package có tests và reproducible environment |
| **JavaScript** | types/coercion/equality; scope/closures; functions/objects/prototypes; collections; modules; errors; promises/async/event loop; DOM/events khi browser; fetch; tooling/testing/debugging | Core language dùng chung React/Node; phân biệt host APIs; async task có error/cancellation handling |
| **TypeScript** | JS interop; inference; narrowing/unions; interfaces/type aliases; generics/constraints; utility/mapped types; structural typing; modules/tsconfig/build; runtime validation boundary | JS làm nền; type-safe API client, xử lý unknown data, không coi type annotation là validation |
| **SQL** | relational keys/modeling; SELECT/filter/null; joins; aggregation; subqueries/CTEs/window functions; DML/DDL/constraints; transactions/isolation; indexes/plans; injection/parameterization; migration basics | PostgreSQL làm dialect thực hành, ghi rõ khác portable SQL; thiết kế và kiểm tra query/transaction |
| **Git & GitHub** | working tree/index/commit; refs/history/diff; branches/merge; remotes/fetch/pull/push; conflicts; revert/reset/reflog; rebase và shared-history safety; PR/review; ignore/secrets/tags | Không cần Role; thao tác conflict và recovery có xác minh, không chỉ thuộc commands |
| **Linux** | shell/pipes/redirection; filesystem/permissions/users; process/signals; packages; services/logs; environment/scripting; storage; networking diagnostics; scheduling/resource inspection | Shell scripts an toàn; chẩn đoán service không chạy và permissions; kernel development ngoài scope |
| **Networking** | layered model; IP/subnets/routes/NAT; ports/TCP/UDP; DNS/caching; HTTP semantics/versions; TLS/certificates; proxies/load balancing; connection diagnostics; basic network security | Theo đường một request và phân biệt DNS/TCP/TLS/HTTP errors; routing protocol engineering ngoài scope |
| **React** | components/JSX/props; state/events/render identity; hooks/effects/lifecycle; composition/context; forms; routing/data/cache/server interaction; error/loading; testing/accessibility/performance; server/client rendering concepts | JS/DOM/CSS và TS khuyến nghị; app có async/error recovery; framework-specific APIs ghi rõ, không đánh đồng với React |
| **Node.js** | event loop/async; modules/packages; errors/process/config; filesystem/buffers/streams/backpressure; HTTP/APIs; validation/security; DB integration; tests; diagnostics/performance; deployment/shutdown | JS nền; streaming/API task có failure handling; chọn một framework minh họa, không ép tất cả |
| **Spring Boot** | Java/DI/config/profiles; MVC/validation/errors; persistence/JPA/transactions; security/auth; unit/integration tests; actuator/observability; packaging/deploy | Java/HTTP/SQL prerequisites; service transactional có authorization, tests; framework version pin rõ |
| **Docker** | container vs VM; image/layers/build/cache; Dockerfile/multistage; registry/tags/digests; lifecycle; volumes; networking; Compose; env/secrets; non-root/security; logs/resource/debugging | Sau Linux/process/network basics; build/run/restart app + DB với persistence, không nhúng secret |
| **Kubernetes** | control plane/reconciliation; Pods/Deployments/rollouts; Services/DNS/Ingress; ConfigMaps/Secrets; volumes/stateful basics; requests/limits/probes; RBAC/security; jobs/autoscaling; troubleshooting/upgrade basics | Docker/Linux/network làm nền; deploy/rollout/rollback + probe/config failure; advanced operators/service mesh ngoài scope |

### 6.4 Thứ tự mở coverage

- **Đợt A (R1 content, R2 viewer, R3 supported release):** Backend nhánh Java/Spring/PostgreSQL + Java, Spring Boot, SQL, Git/GitHub, Networking. Sáu roadmaps; dùng nền source hiện có và shared Items để đạt chiều sâu trước.
- **Đợt B (sau A, cùng content gate R1 và journey gate R2/R3):** JavaScript, TypeScript, React, Node.js; Frontend và Full Stack. Phải hoàn thiện HTML/CSS/browser Items dù chưa có Skill roadmap riêng.
- **Đợt C (sau B, cùng content/journey gates):** Linux, Docker, Kubernetes; DevOps và QA. Dùng lại Git/network/testing nhưng biên soạn đầy đủ operational/test-design gaps.
- **Đợt D (sau C, cùng content/journey gates):** Python; Data Engineer và AI/ML với track rõ. Reuse SQL/Linux, bổ sung math/statistics/data/ML/AI outcomes. Backend Node/Python chỉ xuất hiện dưới dạng offered branch khi các branch manifests tương ứng pass.

Chỉ đợt đã đạt gate mới được quảng bá SUPPORTED. Những roadmap còn lại ở PREVIEW hoặc DRAFT, không lấp bằng resources trả phí, link roadmap.sh hoặc disclaimer “sẽ bổ sung”. Mục tiêu 20 roadmap không ép launch cùng lúc; muốn thêm Go/C#/mobile/cybersecurity hoặc giảm scope cam kết phải cập nhật chính Master Plan này với rationale và coverage trước.

### 6.5 Danh mục mở rộng Roadmap và đối chiếu chuẩn hóa roadmap.sh (25 Role / 45 Skill)

Tham chiếu benchmark từ danh mục 31 Role-based và 59 Skill-based của roadmap.sh, NexEdu đã rà soát và cấu trúc hóa danh mục gồm **25 Role và 45 Skill** (tổng cộng 70 Roadmaps), ưu tiên công nghệ hiện đại và nền tảng Software Engineering:

- **20 Master Plan Roadmaps (PREVIEW — Pipeline nghiệm thu):**
  - **7 Role-based:** Backend, Frontend, Full Stack, DevOps, QA, Data Engineer, AI/ML Engineer.
  - **13 Skill-based:** Docker, Git & GitHub, Java, JavaScript, Kubernetes, Linux, Networking, Node.js, Python, React, Spring Boot, SQL, TypeScript.
  - **Wave A Content Ready (6 roadmaps):** `backend`, `java`, `spring-boot`, `sql`, `git-github`, `networking` đạt 100% key content và free resources đã xác minh.
- **50 Expanded Testing Roadmaps (DRAFT — Cấu trúc kiến thức và kiểm thử mở rộng):**
  - **18 Role-based mở rộng:** DevSecOps, Data Analyst, MLOps Engineer, Network Engineer, SRE, Database Administrator, API Designer, Android Developer, iOS Developer, Blockchain Developer, Embedded Systems, Game Developer, BI Analyst, AI Red Teaming, Software Architect, Security Engineer, Mobile Developer, Technical Writer.
  - **32 Skill-based mở rộng:** Angular, Ansible, Apache Kafka, Apache Spark, ASP.NET Core, AWS, Bash, CI/CD, C++, C#, CSS, Data Warehousing, Deep Learning (PyTorch), Django, FastAPI, Golang, GraphQL, HTML, Machine Learning, Microservices, MongoDB, MySQL, NestJS, Next.js, PostgreSQL, RAG Systems, Redis, Rust, System Design, Tailwind CSS, Terraform, Vue.js.

**Nguyên tắc cấu trúc và phân định trạng thái nội dung:**
1. **Reuse Canonical Items:** Tái sử dụng tối đa 139 canonical Items độc lập xuyên suốt 70 Roadmaps (`programming-foundations`, `git-github-workflow`, `linux-fundamentals`, `http-api-fundamentals`, `sql`, `backend-api-security`, `software-testing`,...), bảo đảm tính nhất quán dữ liệu và tối ưu hóa nỗ lực biên soạn.
2. **Bảo toàn DAG Ordering Invariant:** Mọi quan hệ ràng buộc (`PREREQUISITE`, `RECOMMENDED_BEFORE`) tuân thủ nghiêm ngặt tính thứ tự không chu trình (`fromPlacement.order < toPlacement.order`), loại bỏ hoàn toàn dead end hoặc xung đột thứ tự học.
3. **Phân biệt rõ Content Ready vs Pending Content:**
   - Topics Content Ready (Wave A): 6 roadmaps có bài học và tài nguyên đối chiếu đầy đủ.
   - Topics Pending Content: Tất cả 50 roadmaps mở rộng và các roadmaps còn lại được gắn nhãn `PARTIAL` / `DRAFT`. Tuyệt đối không tạo fake content/filler text để lấp chỗ trống.
4. **Bản quyền và Free Resources:** Free Resources chỉ được gắn khi đã kiểm chứng nguồn gốc hợp lệ; tôn trọng bản quyền roadmap.sh và tài liệu gốc; giữ nguyên biên giới bảo vệ quyền sở hữu trí tuệ.


## 7. Research và quyết định rút ra

Research mới ngày **2026-10-10** dùng public pages/source từ chính các sản phẩm; không đăng nhập hoặc mutate tài khoản benchmark. Số lượng/giá/allowances là thông tin thay đổi theo thời gian, không trở thành requirement của NexEdu.

Lượt final reconciliation mở trực tiếp Backend và drawer **What is HTTP?**: quan sát short key summary, status Learning/Done/Skip, Free Resources và Premium recommendations, không có mandatory question set. Legend alternative/opinion/learn-anytime và project/related-roadmap links vẫn hiện. Đây là observation mới cho content bootstrap/optional enrichment; không kiểm persistence tài khoản hoặc lesson bodies phía sau Premium. Những benchmark khác trong bảng giữ evidence research trước cùng ngày.

| Nguồn trực tiếp đã kiểm tra | Điều quan sát được | Quyết định cho NexEdu |
|---|---|---|
| roadmap.sh [Backend](https://roadmap.sh/backend), [Frontend](https://roadmap.sh/frontend), [DevOps](https://roadmap.sh/devops) | Breadth trải từ nền tảng đến vận hành; legend phân biệt alternative, opinion và learn anytime; related roadmaps/projects | Có core + nhánh + extensions, giữ nghĩa quan hệ; không coi mọi edge là prerequisite, không bắt học mọi tool |
| roadmap.sh [SQL](https://roadmap.sh/sql), [React](https://roadmap.sh/react), [catalog](https://roadmap.sh/roadmaps) | Skill roadmap đi sâu; React nêu nền JavaScript; catalog quan sát có 96 roadmap, nhiều hơn scope NexEdu | Skill có thể bắt đầu trực tiếp, cross-link tới nền tảng; tự xác định coverage, không chạy theo số lượng |
| roadmap.sh [Premium](https://roadmap.sh/premium), thao tác Personalize ở Backend | Public page quảng bá editor/custom/team roadmap; Personalize guest yêu cầu login; khả năng account persistence không được kiểm chứng ở research này | Core/free guest-readable; login khi lưu; không sao chép feature limits/pricing, không claim đã test editor/persistence |
| [Contributor guidance](https://github.com/nilbuild/developer-roadmap/blob/master/contributing.md), [repository README](https://github.com/nilbuild/developer-roadmap/blob/master/readme.md) | Topic content ngắn, links phân loại, contributor phải tự đánh giá nguồn; topic Markdown gắn node ID, review qua issue/PR | Có editorial review, exact mapping, ít nguồn có lý do; NexEdu viết nội dung sâu hơn đoạn tóm tắt khi scope cần |
| [MDN Curriculum](https://developer.mozilla.org/en-US/curriculum/) | Core và Extensions rõ: web standards, semantic HTML, CSS, JS, accessibility, design, version control; tài nguyên theo topic | Không bỏ foundational knowledge để chạy theo framework; minimum frontend outcomes ở §6 kế thừa nguyên tắc này |
| [The Odin Project paths](https://www.theodinproject.com/paths), [Full Stack JavaScript](https://www.theodinproject.com/paths/full-stack-javascript) | Foundations trước lựa chọn track, dự án xuyên HTML/CSS/JS/React/DB/Node | Nối kiến thức với practical checkpoints; project tự luyện không mặc nhiên cần reviewer marketplace hoặc certificate |
| [freeCodeCamp README](https://github.com/freeCodeCamp/freeCodeCamp/blob/main/README.md), [license](https://github.com/freeCodeCamp/freeCodeCamp/blob/main/LICENSE.md) | Interactive lessons/labs/projects và assessment/certification có quy trình riêng; software license không bao trùm curriculum | Bổ sung thực hành/self-check khi hữu ích, giữ formal assessment độc lập; không copy curriculum vì code license mở |

Research lịch sử [RESEARCH.md](../../tasks/audits/roadmap-centric/RESEARCH.md) và [SOURCE-VALIDATION.json](../../tasks/audits/roadmap-centric/SOURCE-VALIDATION.json) có inspection các roadmap Java/Python/JavaScript/TypeScript/Git/Linux/Node/Spring/Docker/Kubernetes, QA/Data/AI cùng drawer HTTP/Transactions/JOINs/Basic Syntax. Đó là **evidence được kế thừa**, không khẳng định đã thao tác lại mọi drawer trong research mới. Drawer có summary, nguồn free/promoted/premium, Learning/Done/Skip; một số node chuyển tới skill roadmap. Graph JSON/layout không phải lesson body và không chứng minh prerequisite semantics. Networking riêng chưa được xác nhận trên roadmap.sh; NexEdu thiết kế skill này dựa trên networking trong các role và RFC/official references.

Primary technical anchors để curriculum reviewer đối chiếu: [Dev.java](https://dev.java/learn/), [Python tutorial](https://docs.python.org/3/tutorial/), [MDN JavaScript](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide), [TypeScript handbook](https://www.typescriptlang.org/docs/handbook/intro.html), [PostgreSQL tutorial](https://www.postgresql.org/docs/current/tutorial.html), [Pro Git](https://git-scm.com/book/en/v2), [React Learn](https://react.dev/learn), [Node Learn](https://nodejs.org/en/learn), [Spring guides](https://spring.io/guides), [Docker Get Started](https://docs.docker.com/get-started/), [Kubernetes concepts](https://kubernetes.io/docs/concepts/), [HTTP RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html). Các URL living ở đây là anchors cho công việc biên tập; R1 và từng đợt coverage phải pin version/date và kiểm chapter cụ thể, không coi danh sách anchor là hoàn tất destination/content review.

**Development bootstrap quyết định theo yêu cầu PO:** dùng roadmap.sh làm nguồn mạnh cả về cấu trúc/topics lẫn key-content candidates. Agent được tạo tóm lược/paraphrase tiếng Việt ngắn theo ý hiểu, đối chiếu correctness với official sources, gắn provenance và đưa vào draft/development publication qua review bình thường. Không yêu cầu xin duyệt lại từng Item hoặc viết bộ Q&A để bootstrap; Admin có thể edit/replace/enrich sau mà giữ revision/history.

Provenance bắt buộc theo content: source URL + topic/node reference nếu có, source revision hoặc accessedAt, language, derivation `BOOTSTRAP_PARAPHRASE` hoặc `NEXEDU_AUTHORED`, editor/reviewer, review status và source basis. Không ghi bootstrap là fully original/human validated; không lấy related link/graph label làm bài học. Optional enrichments vắng mặt phải được render/validate hợp lệ.

[roadmap.sh Terms](https://roadmap.sh/terms) và [repository license](https://github.com/nilbuild/developer-roadmap/blob/master/license) vẫn là thông tin quyền sử dụng cần ghi nhận: chỉ đạo development/provenance không tạo third-party license. Development bootstrap không tự authorize public/commercial republishing protected text/assets. Trước public rollout, rà rights của derived material để thay bằng phần độc lập/nguồn có quyền phù hợp hoặc có permission khi cần; đó là release disposition, không blocker bắt đầu R1.1 hay một vòng product audit mới. Không bulk-copy toàn bộ prose/graph/assets hoặc dùng làm training corpus. UI/identity NexEdu được thiết kế riêng; không lấy code license của curriculum khác làm quyền blanket cho lesson text.

## 8. KEEP / REBUILD / MERGE / REMOVE / DEFER

Disposition áp dụng cho **hướng phát triển**. REMOVE không authorize drop table, xóa dữ liệu, ngắt entitlement hoặc xóa evidence.

| Thành phần | Disposition | Quyết định thực thi |
|---|---|---|
| Auth/session/current-account/ownership, Kong, six services, development runtime | **KEEP** | Kế thừa guards/invariants; một identity học và sáng tạo, không reset kiến trúc |
| Course versioning, enrollment pin, access, Media delivery, Payment ledger/outbox | **KEEP** | Delivery/commercial substrate cho tài nguyên và lịch sử; không làm curriculum spine |
| Roadmap catalog/draft/review/publication APIs, snapshot hashes/CAS | **KEEP + EXTEND** | Thêm scope/support/coverage/item revisions, editor; không xây foundation lần hai |
| 34 Items, core explanations, Q&A và references hiện có | **KEEP + REVIEW** | Reuse theo exact scope; split/expand/rewrite chỗ thiếu; không chấp nhận tất cả do đã có source hoặc test PASS |
| Discovery, viewer/drawer, Admin authoring | **REBUILD trên foundation** | Một journey/read model, visual + accessible section view, normal form editor; JSON editor chỉ diagnostic |
| Progress, resume, Personal Path/Knowledge Path UI | **MERGE + REBUILD** | Một learning surface; My Roadmap owner riêng với adapter/history, giữ legacy progress contracts |
| Role/Skill/Module/Unit hierarchy; framework như top-level catalog | **REMOVE khỏi target** | Role/Skill là roadmap kind; Module thành group cục bộ; Unit chỉ provenance khi map đúng; framework là topic/skill/tag |
| Goal/Pack/LearningPack, PlatformLearningPath, Knowledge registry như discovery song song | **MERGE** | Map nội dung còn giá trị vào canonical Items; ngừng new promotion sau cutover, retained reads có nhãn history |
| GoalPlan, attempts, assessment, mastery, certificates | **REMOVE khỏi active roadmap journey; KEEP historical compatibility** | Không convert thành roadmap completion; các course/assessment đã có vẫn đúng contract, không yêu cầu thi mới để học core |
| Creator Studio, application/moderation, Course resource authoring | **KEEP + SIMPLIFY** | Tái dùng capability/versions, thêm Item mapping proposal; không tạo marketplace ontology thứ hai |
| Creator project review/revision/Q&A/support promises | **REMOVE khỏi active roadmap product; KEEP compatibility nghĩa vụ hiện hữu** | Không biến thành điều kiện cho mọi Item; duy trì access/support đã cam kết của Course cũ |
| Paid resources | **KEEP adapter; REBUILD mapping workflow** | R5 technical integration; sale/access/refund/retention đúng owner; real-money gate riêng |
| Course/catalog search, Knowledge/Goal/Pack search | **MERGE** | Tìm roadmap/item trước, resource liên quan sau; deterministic search hiện có làm baseline |
| Home/dashboard/navigation/profile/notifications | **KEEP nền; MERGE flow** | Một Continue/My Roadmaps, truthful status, preference/recovery; loại redundant entry từ R2 |
| Community/feed/ranking/social discovery | **REMOVE khỏi active product direction** | Giữ dữ liệu/moderation/legacy obligations; bỏ khỏi critical path, không thành product pillar thứ hai |
| CV/JD/interview-first matching, recommendation framework, trend/radar expansion | **REMOVE khỏi active direction; reconsider only bằng Master amendment** | Không nằm trong R1–R9; học theo Role/Skill và tự chọn đủ cho core |
| AI draft/provider adapters, semantic retrieval experiments | **KEEP safe-off evidence; DEFER promotion** | Không mở provider chỉ vì source đã có; deterministic search vẫn usable |
| Contextual AI / Personal Roadmap Agent | **DEFER R8 / R9** | Có data/evaluation/permission gate; không quyền publish/grade/entitle |
| Standalone graph DB/new services/team collaboration/subscription engine | **DEFER** | Chưa có nhu cầu được chứng minh vượt owners/model hiện tại |
| Plans/specs/recaps cũ | **REMOVE khỏi active authority** | Banner/redirect, preserve nội dung evidence; chỉ Master Plan này quyết định next phase |

## 9. Development cleanup và ranh giới lịch sử

Roadmap development catalog, progress/cursors và fixtures cũ được phép xóa/reset, seed lại từ canonical dataset hiện tại. Không giữ revision 7, old Roadmap publications, version adapters hoặc migrations/tests chỉ bảo vệ model cũ. Migrations đã apply của owner có thể giữ như DB migration lineage, không là runtime model authority; migration canonical chỉ reset bảng Roadmap.

Course/Knowledge/Path/purchased assets, enrollment/evidence/mastery/payment/certificates ngoài Roadmap vẫn giữ owner policy và historical obligations. Không migrate mastery từ self-reported Roadmap status, không xóa dữ liệu ngoài development Roadmap scope. R6 consumer cleanup các sản phẩm cũ cần authorization riêng; không mở ở R1.

## 10. Phases triển khai và exit checkpoints

**Sequence đã chốt:** R1 Data/Coverage → R2 Core Roadmap → R3 Learner Experience → R4 My Roadmap → R5 Creator Resources → R6 Legacy Simplification → R7 UI/UX & integrated acceptance → R8 AI Help → R9 Personal Roadmap Agent.

R-prefix thay sequence R1–R7 của bản Master trước lượt final reconciliation này và Phase 1–8/M1–M9 lịch sử. Không dùng lại số phase trong archived documents. Dependency là kỹ thuật; phase chưa authorize không tự mở vì phase trước PASS. Coverage A–D là các đợt nội dung, **không phải phase sản phẩm song song**: dùng contract/editorial gate R1, read journey R2 và learner gate R3 cho từng đợt; được biên tập tiếp trong R2–R7. Chỉ quảng bá những roadmap/branches đã pass. Free learning không phụ thuộc Creator supply hoặc AI.

| Phase | Dependency / owner | Deliverable | Exit checkpoint |
|---|---|---|---|
| R1 Data/Coverage | Foundation source hiện có; Course/shared types/Admin | Một canonical catalog, coverage/provenance, editorial lifecycle, đợt A CONTENT READY | DATA & COVERAGE FOUNDATION READY |
| R2 Core Roadmap | R1; Web/Course | Role/Skill discovery, graph/sections, Item key content/resources/deep links | CORE ROADMAP EXPERIENCE TECHNICAL PASS |
| R3 Learner Experience | R2 và contract R1; Learning/Web | Free learning, stable-ID progress/skip/choices/continue/login-return | LEARNER JOURNEY TECHNICAL PASS |
| R4 My Roadmap | R3; Learning/Web | Clone/blank/customize/add/remove/reorder/branch/private Items | MY ROADMAP TECHNICAL PASS |
| R5 Creator Resources | R1 exact selectors + R3 access + R4 integration; Course/Payment/Media/Web | Proposal/review/version/preview/optional unlock | CREATOR RESOURCE WORKFLOW TECHNICAL PASS |
| R6 Legacy Simplification | R2–R5 replacement journeys; owners/Web | Consumer cutover, one navigation/catalog, historical compatibility | SINGLE PRODUCT MODEL CUTOVER VERIFIED |
| R7 UI/UX & integrated acceptance | R1–R6; Web/owners/editorial | Coherent responsive/accessibility/performance, coverage claims reviewed | PRODUCT TECHNICAL ACCEPTANCE READY |
| R8 AI Help | R7 + authorization/evaluation; Learning | Grounded contextual help, budgets/manual fallback | GROUNDED AI HELP TECHNICAL PASS |
| R9 Personal Roadmap Agent | R4/R7/R8 + authorization; Learning | Previewed proposed plan diff, user-controlled apply/undo | PERSONAL ROADMAP AGENT TECHNICAL PASS |

**UI timing:** design critical flows và Admin forms từ R1, usable mobile/keyboard theo mỗi phase có UI từ R2. R7 hoàn thiện identity/visual hierarchy/navigation/motion, kiểm integrated UX và hiệu năng; không đợi R7 mới có giao diện dùng được. Dùng NexEdu tokens/components, UI/taste/shadcn/React skills khi implementation; roadmap.sh không quy định UI NexEdu.

**Lộ trình UI/UX Refactoring ban đầu theo nhóm người dùng — lịch sử trước R7:**
- **Nhóm 1 — Public/Guest & Authentication (Đã hoàn tất):** Home landing page (`/`) giới thiệu toàn diện nền tảng, Catalog khám phá riêng biệt (`/roadmaps`), sơ đồ cây tri thức Roadmap trực quan (Zoom, Pan, lọc Importance, highlight kết nối có ý nghĩa), Item Reader Drawer/Full-page tập trung vào đọc học, cùng bộ form xác thực và khôi phục mật khẩu thống nhất chuẩn light-blue glass (`/login`, `/register`, `/forgot-password`, `/reset-password`).
- **Nhóm 2 — Learner Experience (Tiếp theo):** Bảng tổng quan học tập (`/dashboard`), đồng bộ tiến độ học tập trên các roadmap, thẻ Tiếp tục học (Continue) chính xác, danh sách khóa học/tài nguyên đã sở hữu và My Roadmap cá nhân hóa (`/my-roadmaps` ở R4).
- **Nhóm 3 — Creator Experience:** Chuẩn hóa giao diện Creator Studio (`/studio`), quản lý bài giảng và đề xuất ánh xạ tài nguyên vào lộ trình chuẩn, minh bạch chính sách hỗ trợ mà không tạo ra ontology rườm rà.
- **Nhóm 4 — Admin Experience:** Hoàn thiện biểu mẫu biên tập Roadmaps (`/admin/roadmaps`), đối chiếu bản nháp (diff/validation/preview), quản lý tài nguyên và quy trình kiểm duyệt vận hành tập trung.

### R1 — Canonical data, editorial và coverage

**Status: CLOSED — EDITORIAL WORKFLOW TECHNICAL PASS; DATA & COVERAGE FOUNDATION READY (2026-10-11).** [R1 checkpoint](../../tasks/audits/roadmap-centric/R1-TECHNICAL-CHECKPOINT.md) ghi evidence cuối. Canonical model là authority duy nhất; contract versioned cũ đã được thay thế theo chỉ dẫn PO.

Canonical corpus giữ đủ **70 roadmaps = 20 Master Plan + 50 expanded testing**, 139 Items, 305 placements, 191 relations, 213 resources, 284 sources; 82 Items được reuse giữa roadmaps. Sáu scopes Wave A và nhánh Backend Java/Spring/PostgreSQL đạt CONTENT READY trong phạm vi kỹ thuật. Expanded coverage vẫn PARTIAL; 40 historical families không được suy diễn thành accepted toàn bộ. Independent source review đã clear findings; runtime Kong/Course/Learning 4/4 và browser guest/learner/Admin 3/3 PASS. Development Roadmap data được reset/seed và review/publish trên cùng canonical corpus; Course/payment/enrollment versioning ngoài Roadmap không đổi.

R1.1: một shared canonical contract/validator, Course draft/review/publish/read, Learning stable-ID progress boundary, Roadmap-only development reset. Validate IDs/references/core/provenance/resource selectors/coverage/combined order DAG/branch closure. Không adapter hoặc content-version registry. Optional enrichments round-trip, stale CAS/self-review bị từ chối.

R1.2: Admin forms CRUD Roadmap/Item/core/sources/resources/mappings/relations/branches/choices/coverage, preview/diff; edit/replace bootstrap và provenance; independent reviewer actor → publish. Invalid input/network/409 giữ local edits. JSON diagnostics/import secondary. **Exit: EDITORIAL WORKFLOW TECHNICAL PASS.**

R1.3: current corpus và Data Agent additions map exact outcomes, không redesign vì thiếu data. Six minimum manifests §6 gồm Backend Java/Spring/PostgreSQL, Java, Spring Boot, SQL, Git & GitHub, Networking. Mỗi required/recommended outcome có useful Vietnamese core và direct free source inspected. Branch order/closure hợp lệ; crosswalk 20 roadmaps/40 historical families giữ accepted/partial/missing/exclusions trung thực. Candidate corpus ngoài sáu scopes không tự accepted. Import idempotent qua owner, review bind đúng draft, development publish và guest/Admin/progress runtime/browser verification. **Exit: DATA & COVERAGE FOUNDATION READY.** Đợt A CONTENT READY trong phạm vi kỹ thuật; public support vẫn PREVIEW đến R2/R3 gates.

Review và fixtures là technical/development evidence; không claim usefulness/human effectiveness. Tại checkpoint R1, R2 chưa authorize; yêu cầu R2 sau đó và acceptance hiện tại nằm ngay bên dưới. Không commit/deploy.

### R2 — Core roadmap experience

**Status: CLOSED — CORE ROADMAP EXPERIENCE TECHNICAL PASS (2026-10-11). Dependency R1; owner Web + Course.**

**Scope:** guest Home/Explore Role–Skill, deterministic search/aliases, template scope/status, graph + equivalent section view, legend/order/branches/alternatives, Item drawer/full page/deep links, key content/free resources/optional Creator references. Không hiển thị empty questions/examples panels hoặc prompts phải luyện trước khi mở nội dung. UI có loading/empty/error/retry, optional locked Premium không chặn core.

**Acceptance:** guest trực tiếp vào cả sáu routes đợt A; chọn Backend/Java rồi HTTP/SQL; mọi Item link trong roadmap resolve stable ID trong published catalog hiện tại; free-resource destination có metadata/context; direct Skill không cần Role; browser Back/forward/deep link giữ state. Chưa chọn branch/prerequisite hoặc không login vẫn mở được mọi published Item. Không source exposure/private media URL. Drawer focus/escape/restore, section keyboard, 390px và desktop không overflow; stale navigation responses không thay Item đang xem. Guest reading PASS chưa đồng nghĩa learner-progress gate đã pass.

**Exit: CORE ROADMAP EXPERIENCE TECHNICAL PASS. Next: R3.** Với đợt B–D thêm sau, chạy route smoke cho tất cả routes/branch offered, không suy PASS từ Backend.

**Development technical acceptance — 2026-10-11:** Home và `/roadmaps` dùng public snapshot; search xác định theo tên/stable ID/alias/tag, chuẩn hóa tiếng Việt, giữ query/filter. Graph và sections dùng cùng placements/groups/relations, phân biệt phần chung/nhánh, chú giải thứ tự/quan hệ; không lọc khóa Item theo lựa chọn. Drawer và full page dùng chung core/resources reader, metadata/context và nguồn công khai, chỉ hiện enrichments/Creator references khi có; URL giữ Item/view/choices, full-page return có anchor, phản hồi Item cũ bị bỏ qua. Drawer riêng có nền đọc rõ, content scroll, focus trap/Escape/restore và close 48px; xử lý CSS cascade và resize/scroll mà không đổi shared Dialog hoặc canonical model.

- **Checks actually run:** `pnpm --filter web-client test -- src/components/roadmap/roadmap-discovery.test.ts` 2/2; `pnpm exec vitest run packages/types/test/roadmap.test.ts tests/seed/roadmap-catalog.test.ts` 3/3; scoped ESLint, `pnpm exec tsc --noEmit -p apps/web-client/tsconfig.json` và `pnpm --filter web-client build` exit 0. Build vẫn ghi diagnostic dynamic cookies của Admin route hiện hữu, route được render dynamic và build hoàn tất; không phải bằng chứng triển khai production.
- **Real development Web/Kong/Neon + browser:** `E2E_SKIP_SEED=true` cùng normal `tests/e2e/playwright.config.ts`; `roadmap-experience.spec.ts` 7/7 gồm all 20 offered public routes, 145 placement links và 78 stable Item GETs (bao gồm sáu routes đợt A), discovery/query/filter/empty state, drawer/history, failed-load retry, held stale Item response, Axe và account-loading-choice race. Sau CSS resize fix cuối, chạy lại toàn bộ R2 regression: 7/7, exit 0. Existing `roadmap-centric.spec.ts` guest và shared learner progress đều PASS; development progress/choices được khôi phục. Playwright MCP kiểm Home, Backend HTTP/SQL, Frontend Vue/React alternatives, direct Skill/full page, refresh/deep links, keyboard, 390px/1440px và viewport 720×500; không overflow. Axe zero serious/critical trên changed discovery/graph/sections/drawer. Browser wheel scroll và nút đóng sau resize có regression riêng.
- **Invariants/review:** published public snapshot deep-equal `publicRoadmapDataset(ROADMAP_DATASET)`, vẫn 20 PREVIEW/78 Items; Draft route/Item 404 và guest Admin/internal 401. Không sửa Course/Learning schemas, owner APIs, canonical corpus hoặc quyền truy cập. Independent reviewer kiểm source và browser riêng; finding về branch chọn trước khi progress tải đã sửa và có deterministic regression. Không còn critical/high hoặc material finding trong scope review cuối. Guest progress 401 là expected authentication boundary; optional progress lỗi không chặn core/nhánh.
- **Interactive Roadmap Graph & Reader UI/UX Upgrade (2026-10-11):** Nâng cấp sơ đồ Roadmap Graph thành sơ đồ cây tri thức trực quan phân tầng theo Stage Milestone rõ rệt, kết nối Bézier SVG động có tính năng định tuyến và highlight luồng quan hệ (tiên quyết nét liền, khuyến nghị nét đứt). Hệ thống Theme công nghệ (`roadmap-tech-theme.tsx`) phân loại 10 domain kiến thức (AI/ML, DevOps, Database, Security, Networking, Frontend, Language, Architecture, Testing, Foundations) với icon, màu sắc và gradient nhận diện riêng biệt. Trang đọc chi tiết Item (`/roadmaps/[slug]/items/[itemId]`) bổ sung breadcrumb, thẻ ngữ cảnh tiên quyết/mở khóa tiếp theo và thanh tiến độ tương tác.
- **Disposition:** CORE ROADMAP EXPERIENCE TECHNICAL PASS trong bounded development scope. Actual usefulness, learning effectiveness, workload/SLA và WTP vẫn **HUMAN VALIDATION PENDING**. Không nâng PREVIEW thành SUPPORTED, không claim learner gate R3 đã đạt từ guest PASS. **Next: R3 chỉ sau authorization riêng; dừng tại R2, không commit/deploy.**

### R3 — Learner experience: free learning, progress và return

**Status: CLOSED — LEARNER JOURNEY TECHNICAL PASS (2026-10-11). Dependency R2 + R1 canonical contract; owner Learning/Web.** [R3 checkpoint](../../tasks/audits/roadmap-centric/R3-TECHNICAL-CHECKPOINT.md) và [ENV/database audit](../development/ENV-DATABASE-AUDIT.md) ghi evidence và giới hạn.

**Scope:** same identity/login-return, shared Item status, local skip/context CAS, choices, notes, Continue/history; free exploration. Không đổi mastery/certificates/entitlement từ progress.

**Acceptance:** login-return đúng Item; mark LEARNING/COMPLETED, refresh/session thấy state; stable Item reuse giữa roadmaps. Local skip không lan context, không giả COMPLETE; unresolved choice không báo 100%. Missing prerequisite không từ chối GET/progress. Branch swap giữ state; Learning unavailable vẫn đọc core. Two-tab 409/network retry giữ local edits, actor khác không đọc progress/notes.

**Acceptance tại thời điểm đóng R3 (historical):** logic tích hợp trên checkout chính/Web 3000, giữ visual changes của Agent UI. Sáu R3 maintained browser scenarios PASS; regression lựa chọn trong lúc loading/lưu/bỏ lựa chọn PASS. Final Kong/Neon integration + gateway/six-service smoke 16/16; focused contracts/state/owner + seed tests 146/146; Web typecheck/focused lint và independent review PASS. Dashboard history bind actor, giữ choice context, có saved-cursor action riêng và không báo 0% khi chưa chọn hướng. ENV cleanup lúc đó giữ Course V2/recovery/safe-off; active Course hiện đã chuyển local trong R4, không broad seed/reset.

**Giới hạn tại checkpoint R3:** đây là technical/development evidence, không human PASS hoặc R7 visual acceptance. Course historical recovery, SMTP delivery, full Google callback và real provider settlement không được claim PASS. Public support giữ PREVIEW. R4 khi đóng R3 chưa mở; authorization implementation tiếp theo đã cập nhật ở §0 và phần R4. Không commit/merge/deploy.

**Exit: LEARNER JOURNEY TECHNICAL PASS; đợt A có thể SUPPORTED khi content/read/learner gates đều đạt. Next: R4.** Corpus B–D tiếp tục dùng cùng gates, không tạo journey model khác.

### R4 — Flexible My Roadmap

**Status: CLOSED — MY ROADMAP TECHNICAL PASS (2026-10-11). Dependency R3; owner Learning/Web.** WP01–WP08 hoàn tất; Agent R4 tích hợp Course cutover sang một PostgreSQL Docker local với persistent volume,42 migrations và70 Roadmaps/139 Items exact canonical IDs. Năm owner Neon giữ nguyên; V1/V2 ngoài active ENV, recovery credentials được giữ, không xóa project/lịch sử. [Implementation plan](../../tasks/audits/roadmap-centric/R4-IMPLEMENTATION-PLAN.md) chi tiết dependencies; [technical checkpoint](../../tasks/audits/roadmap-centric/R4-TECHNICAL-CHECKPOINT.md) ghi evidence thực chạy và failed attempts.

**Technical acceptance:** unit/owner/tooling, typecheck/lint/build, real Kong/DB concurrency/CAS/idempotency/privacy/shared progress/recovery, Redis/outage/restarts, browser/accessibility50/200 và independent source/evidence review PASS. Final R1–R3 browser16/16; R4 main9 scenarios PASS và corrected composer/legacy2/2 PASS qua split runs (không claim full11-case exit0). Learning19 historical tables/Payment13/Media2 fingerprints unchanged; task fixtures cleaned. Startup/setup/E2E không tự seed/reset/import. Historical Course versions chưa khôi phục do53000/thiếu backup hợp lệ; references các owner khác giữ nguyên, purchased historical delivery không claim restored. Giới hạn này cần xét khi đánh giá R5; không chặn free R4 technical scope.

**Scope:** clone template hoặc from blank, add/remove/reorder/group/notes, change branch, private custom Items/links, cross-roadmap canonical reuse, archive/restore, undo trước save và multi-tab recovery. Canonical template không bị sửa bởi personal composition; một entry My Roadmaps. Cho migrate legacy plan tự nguyện với preview và giữ historical read.

**Acceptance:** clone và blank đều dùng được; add Item ngoài template, remove/re-add không mất shared learning state; stable personal placementId qua reorder; switching branch không xóa progress; stable Item references trong plan resolve đúng; private data không public. Missing prerequisite sau customization là cảnh báo, vẫn save/học được nếu IDs/ownership/graph không malformed. User có thể reorder khác template order; system không tự sắp lại. CAS/idempotency/undo/archive/restore hoạt động; empty plan có next action, không 100%. Keyboard reorder/small-screen editor dùng được.

**Exit đạt: MY ROADMAP TECHNICAL PASS. R5 sẵn sàng được đánh giá dependency/scope; vẫn PLANNED, chưa authorize/mở.** Không commit, merge hoặc deploy; human/product validation vẫn pending.

### R5 — Creator resources và optional Premium integration

**Status hiện tại: CURRENT-PRODUCT TECHNICAL RESOLUTION REPORTED (2026-10-13); H1 HISTORICAL RECOVERY PENDING ORIGINAL BACKUP/PROVENANCE.** Dependency R1 exact selectors + R3 access/progress + R4 personal references; owner Course/Studio/Admin, Learning access, Payment, Media. [Checkpoint §8](../../tasks/audits/roadmap-centric/WORK-SESSION-CHECKPOINT.md#8-final-r5r6-resolution--r7-implementation-session--2026-10-13) bổ sung public materialization/selection/withdrawal và real-owner runtime evidence. Technical acceptance được giữ theo phạm vi đã báo cáo, không claim original purchased historical delivery đã phục hồi. Các mô tả partial ngày 2026-10-12 bên dưới là lịch sử; H1 và SePay vẫn là giới hạn hiện tại.

**Scope:** same-account Creator capability, reuse existing Course authoring/versioning làm resource container, Item proposal theo exact outcomes/selectors, submit/reject/revise/approve/archive, preview/free/premium labels và owner-verified unlock. Creator không sửa canonical content/roadmap; price/access đến owner; không tạo marketplace model thứ hai. One resource có thể gắn nhiều Items mà không duplicate purchase.

**Acceptance:** development Creator submit → independent Admin review → đúng Item/My Roadmap context thấy optional resource → preview → development access/purchase scenario → protected delivery. Unentitled/private/draft/wrong-selector, revoked access, sale-pause, duplicates/webhook replay bị xử lý đúng; old purchaser/version/history giữ policy. Resource unavailable không khóa free core, progress hoặc My Roadmap. Mapping không cấp entitlement. Fixtures/provider-test-mode ghi đúng evidence; kiểm ENV hiện có trước khi hỏi credential thiếu.

**Checkpoint lịch sử đến 2026-10-12 — Exit chưa đạt: CREATOR RESOURCE WORKFLOW TECHNICAL PASS.** [R6 Plan §11](../../tasks/audits/roadmap-centric/R6-IMPLEMENTATION-PLAN.md#11-r1r6-final-stabilization--current-disposition) ghi corrections/fresh test evidence và pending gates tại thời điểm đó. Normal services/Kong/Web đã chạy và smoke12/12 PASS; trạng thái runtime-off trong baseline audit là lịch sử cùng ngày, không trạng thái hiện tại. C14 integrated current workflow/preservation khi đó vẫn PARTIAL; current-product resolution ngày 2026-10-13 nằm ở status đầu mục này. H1 historical compatibility vẫn OPEN. User defer SePay real QR/signed webhook/provider operation; safe synthetic Payment logic được kiểm riêng, không provider E2E PASS. Human usefulness/workload/SLA/WTP vẫn PENDING.

**Addendum được authorize 2026-10-21 — Creator Plan 3:** ngoài workflow Creator Resource đã được technical resolution báo cáo ở trên, người dùng mở riêng Plan 3 để triển khai Creator Learning Path như aggregate Course độc lập theo §§3–4. Addendum này có technical acceptance riêng; không thay đổi canonical Roadmap, My Roadmap, CourseVersion, enrollment, price/entitlement hoặc access lịch sử. Không mở R6/R8/R9 hoặc Creator Plans 4–6.

**Addendum được authorize 2026-10-21 — Creator Skill và Course chứa Skill (Plan 3, P3.7):** Creator Skill là Course aggregate có discriminator `SKILL`, đầy đủ bài học và giá free/premium; Creator Course giữ discriminator `COURSE`. Course chỉ nhập snapshot từ Skill đã publish, cùng Creator, giữ source version/fingerprint và stable target keys; thay đổi nguồn không làm đổi bản Course đã publish. Skill premium chỉ có thể nhập vào Course premium; free Skill có thể nằm trong Course free hoặc premium. Snapshot nội dung nhập không tạo entitlement chéo: quyền Skill standalone và Course đích độc lập theo chính Course version/selector đang học. Bài VIDEO upload chỉ nhận mediaAssetId từ snapshot owner đã xác minh; không nhận/copy protected URL từ Web. Skill không tự tạo mapping hoặc bản sao canonical Item, và không khôi phục Skill framework/hierarchy legacy. Dùng Course, Learning và Media owners hiện có, migration additive, ApiResponse<T>, actor từ Gateway và credential hiện hành; P3.7 được tự publish CourseVersion theo quyết định bổ sung ở §0. Chỉ acceptance P3.7 thuộc Plan 3, không mở phase/work package khác. HUMAN VALIDATION PENDING.

### R6 — Legacy simplification và single-model cutover

**Status hiện tại: CURRENT-PRODUCT TECHNICAL RESOLUTION REPORTED (2026-10-13); H1 HISTORICAL RECOVERY TRACKED SEPARATELY.** Dependency R2–R5 replacements; owner Web + owner services. [R6 Implementation Plan](../../tasks/audits/roadmap-centric/R6-IMPLEMENTATION-PLAN.md) §11 giữ lịch sử stabilization ngày 2026-10-12; [checkpoint §8](../../tasks/audits/roadmap-centric/WORK-SESSION-CHECKPOINT.md#8-final-r5r6-resolution--r7-implementation-session--2026-10-13) ghi technical disposition mới hơn. Giữ retained legacy obligation reads/writes và truthful unavailable khi thiếu original data; không suy historical recovery hoặc mọi caller/rollback permutation đã PASS từ retirement tests. Task hiện tại chỉ kiểm delta và chuẩn bị Manual UAT, không nghiệm thu lại R6.

**Scope:** chỉ Roadmap/Item/Resource + learner My Roadmap là active learning model. Hợp nhất Home/navigation/dashboard/search/Admin/Studio entry; retire new promotional/write flows Goal/Pack/Knowledge hierarchy/framework, Community và Certificate hub không phục vụ journey mới. Course/order/enrollment/evidence/certificate/old paths có obligations/pins giữ compatibility theo §8–9. Không blanket redirect/xóa bảng.

**Acceptance:** inventory normal callers trước retire; one discovery và Continue/My Roadmaps surface; không form mới yêu cầu Goal/Pack/Unit hierarchy. Exact legacy URLs/purchased content/history vẫn resolve hoặc có truthful unavailable/replacement; no entitlement leak/silent migration. Crosswalk ambiguous không đoán title; voluntary personal migration preview đúng; no writes thay immutable history/fingerprints. Owner APIs chưa cutover caller không bị drop. Rollback consumer mới giữ publications và personal revisions; nguyên hình content/graph không quay về product authority cũ.

**Exit: SINGLE PRODUCT MODEL CUTOVER VERIFIED. Next: R7.** Không backlog community/certificate/framework expansion còn trong active index.

### R7 — UI/UX hoàn thiện và integrated acceptance

**Status: IMPLEMENTED & TECHNICALLY ACCEPTED — REPORTED 2026-10-13.** Dependency R1–R6; owner Web/owners/editorial. [R7 Implementation Plan](../../tasks/audits/roadmap-centric/R7-IMPLEMENTATION-PLAN.md) WP01–WP08 và [checkpoint §8](../../tasks/audits/roadmap-centric/WORK-SESSION-CHECKPOINT.md#8-final-r5r6-resolution--r7-implementation-session--2026-10-13) ghi implementation/evidence đã báo cáo. Giữ acceptance này, không audit/implement lại phần PASS trong stabilization nếu không có delta liên quan. H1 original Course V1/V2 vẫn chưa khôi phục; SePay real QR/webhook DEFERRED và human validation PENDING. Không suy đầy đủ gate lịch sử/performance/rollback chỉ từ số test hoặc checkbox; chỉ giữ claims có evidence tương ứng. Work package hiện tại là Final Product Stabilization & Manual UAT Preparation, sau đó chờ user feedback; R8/R9 chưa authorize.

**Scope:** tự thiết kế UI/UX NexEdu; hierarchy, typography/tokens, responsive graph/list/drawer/composer, Creator/Admin editorial usability, accessibility, truthful states, performance. Hoàn thiện claims coverage A–D: mỗi roadmap tuyên bố SUPPORTED phải có full per-roadmap/branch manifest, useful key content và direct free resources; target 7 Role/13 Skill, thiếu scope phải PREVIEW công khai. Không dùng 40-family score hoặc Item count để thay gate. Full target catalog exit có 20 supported scoped roadmaps; mở rộng nghề/vendor ngoài minimum scopes phải sửa Master Plan, không tự scope creep.

**Acceptance:** guest/learner/Creator/Admin integrated journeys và negative permissions/access/retry/409; all offered alternatives không dead-end; historical/source fingerprints; no critical/high unresolved core defect. Optional questions/examples/practice vắng không lỗi hoặc empty panel; bootstrap-vs-editorial provenance review, nguồn bị gỡ còn free core/fallback. Mobile 390px/desktop 1440px/200% zoom/light-dark theo app; WCAG 2.2 AA cho changed journeys, Axe zero serious/critical cộng manual keyboard/focus/touch/motion checks.

Graph/personal plan 50 và 200 unique placements bằng development fixtures có nhãn, không đẩy vào official corpus: không crash/truncate, CRUD/resume/keyboard/collapse đúng. Timing smoke budget: 3 batches × 30 sequential warm catalog/detail/progress requests mỗi size, 5 warmups không tính; mỗi request ≤2s; cold first after task-owned service restart ≤5s, không flush shared DB caches. Ghi payload/environment/region/cache state; failures/timeouts tính fail. Browser local-data Item click ≤200ms trong 30 thao tác. Đây là bounded development gate, không p95/load/production SLA; gate fail được sửa hoặc phase chưa exit, không tự hạ để pass.

**Exit: PRODUCT TECHNICAL ACCEPTANCE READY. Next: R8 chỉ khi AI entry gate và authorization có đủ.** Human usefulness/effectiveness/WTP/capacity vẫn HUMAN VALIDATION PENDING; technical acceptance không authorize public rollout hoặc tiền thật.

### R8 — Grounded AI Learning Help

**Status: DEFERRED. Dependency R7 + explicit implementation authorization và evaluation/provider gate; owner Learning.**

**Scope:** contextual Item/key-content Q&A/explanation và hints khi có examples/practice; exact Item/sources/access-aware context, consent trước private data, manual content/search fallback khi off. Reuse safe adapters/policies; không bắt AI để học.

**Acceptance:** versioned eval ≥60 cases gồm supported Role/Skill, answerable/unanswerable, conflicting context, injection/access/privacy; independent rubric trước run, holdout không tune, recorded model/context/splits/cost/failures. Citation validity 100%, zero unauthorized disclosure/action; ≥90% answerable đạt correctness/grounding, ≥95% unanswerable abstain/mark missing evidence. Timeout ≤15s, cancel, per-user/request budget và manual fallback. Không provider config thì tự kiểm rồi hỏi input thật cần, không mock thành provider PASS. Không AI publish/grade/mastery/certificate/commerce mutation. Provenance bootstrap không đồng nghĩa permission AI training.

**Exit: GROUNDED AI HELP TECHNICAL PASS. Next: R9 khi separately authorized.** AI/ML kiến thức trong coverage R1 không tự mở runtime phase này.

### R9 — Personal Roadmap Agent

**Status: DEFERRED. Dependency R4 editing + R7 coverage + R8 grounded evaluation; owner Learning.**

**Scope:** user-selected mục tiêu/thời gian/nền tảng → proposed exact-Item personal-plan diff, reason/source/alternatives → user preview/edit/confirm → deterministic apply với CAS/idempotency → undo. Unsupported goal báo ngoài coverage; self-report không thành mastery. Agent không là canonical model khác.

**Acceptance:** ≥40 fixed scenarios gồm conflicting/stale/retired/missing IDs, unsupported goals, injection/unavailable resources; 100% referential/permission/choice/cycle checks, zero write trước confirmation, zero canonical/commerce/evidence mutation. Rejection giữ plan, retry không duplicate, stale diff compare/regenerate, undo structure không xóa shared learning history. So sánh cùng rubric với deterministic template/manual composer; chỉ promote khi measured usefulness of proposal/click-saving tốt hơn baseline mà không giảm coverage/safety. Đây là technical task evaluation, không human learning-effectiveness PASS.

**Exit: PERSONAL ROADMAP AGENT TECHNICAL PASS.** Autonomous background rewriting/purchases/team collaboration/multi-agent marketplace chưa thuộc kế hoạch; learner vẫn quyết định cấu trúc và thứ tự học.

## 11. Technical invariants, evidence và authority map

### Source và ADR cần đọc khi triển khai đúng work package

| Phạm vi | Authority kỹ thuật / source cần theo |
|---|---|
| Service ownership/read/events | ADR-001, ADR-002, ADR-003 trong [docs/decisions](../decisions/); `kong.yml`, owner modules/schemas; idempotency/outbox/DLQ đúng event scope, không yêu cầu Kafka cho mọi CRUD |
| Certificates/media/caption/AI lesson context | ADR-009/010; giữ completion authority, media access và transcript provenance; roadmap tick không invoke certificate |
| Payment/provider/OAuth | ADR-004/011; current actor, signature/idempotency, order/ledger/entitlement và owner-specific replay; configuration safe-off giữ nguyên đến task riêng |
| Knowledge/retrieval/AI draft | ADR-014/015/018; deterministic policies và claim/evidence boundaries còn áp dụng ở flows đã có; không ép Roadmap Item thành formal mastery claim |
| Evaluation/thesis | ADR-016 và [CHARTER](../research/CHARTER.md), [PROTOCOL](../research/PROTOCOL.md), [MEASUREMENT](../research/MEASUREMENT.md); technical fixtures không human/effectiveness/settlement evidence |
| UI | `apps/web-client/components.json`, `src/app/globals.css`, existing components/routes; NexEdu identity/token/API hơn upstream samples; áp dụng UI skills khi thực thi |

### Historical map: không cần đọc lại để quyết định phase tiếp

| Hồ sơ | Disposition và phần được giữ |
|---|---|
| `tasks/audits/next-stage/M1*`–`M5*` | Historical accepted scopes/limitations; M1–M3 closed theo registers; M4 closed selected development public-contribution, M5 closed bounded AI disposition. Không suy production/human PASS |
| `M6-product-optimization-register.md`, `M6-1*`–`M6-6*` | Latest 2026-10-09: M6-1–5 DONE bounded technical; M6-6 implemented, acceptance PARTIAL vì frozen 50/200-item gate NOT RUN; M6 NOT CLOSED. Giữ fixes/remaining risks, không tiếp tục M6 backlog như product target |
| `NEXTEDU-CORE-*`, Pre-M6, Simplification, `core-audit/` | Audit/ledgers/findings/tests có giới hạn source accounting; original whole-system audit PENDING không đổi thành PASS; old future backlog superseded |
| `tasks/audits/knowledge-first/` | Blueprint/implementation/target recommendations superseded; authored explanations, granularity research, source URLs, acceptance/reviews/fingerprints vẫn là historical inputs cần outcome mapping |
| `tasks/audits/core-product-workflows/` | Bounded technical acceptance của workflows cũ; không định nghĩa canonical model mới |
| `tasks/audits/roadmap-centric/` | Old master/target/reconciliation/40-family recommendation superseded; research observations, SOURCE-VALIDATION, RESOURCE-DESTINATIONS, COVERAGE-REVIEW, history-before, TECHNICAL-ACCEPTANCE là evidence theo ngày, giữ nguyên |
| `docs/testing/`, `docs/evidence/`, `docs/research/` | Giữ checkpoints/reports/raw measurements/research protocol; không dùng old status paragraphs để mở stage |

Audit đã inventory các nhóm spec/audit/ADR hiện có, đọc source owners và đối chiếu closure/status mới nhất; research/history review không phải semantic review mọi file source hoặc tái chạy mọi generated test artifact. Generated logs/JSON/error contexts không thành product requirement. Mọi “ACTIVE AUTHORITY” hoặc “next phase” trong body của bản .historical.md hoặc báo cáo historical là phát biểu lịch sử, không được override §0.

### Verification khi thực thi

Narrow checks theo delta trước: shared contract/validation tests, owner service tests, canonical migration, real Kong/Neon integration, Playwright MCP cho journey thay đổi và maintained E2E cho regression. Các file hiện có để tái sử dụng: `packages/types/test/roadmap.test.ts`, `services/course-service/test/roadmap/`, `services/learning-service/test/roadmap/`, `tests/seed/roadmap-catalog.test.ts`, `tests/integration/roadmap-centric-runtime.test.ts`, `tests/e2e/roadmap-centric.spec.ts`.

Lệnh baseline trong repo: `pnpm exec vitest run packages/types/test/roadmap.test.ts tests/seed/roadmap-centric-dataset.test.ts`; integration bật `ROADMAP_RUNTIME_TEST=true` theo file test; E2E `E2E_SKIP_SEED=true pnpm exec playwright test --config tests/e2e/playwright.config.ts roadmap-centric.spec.ts` sau khi xác nhận fixtures thích hợp. Dùng `pnpm dev:services` / `pnpm dev:web`, reusable development accounts và existing environment; không command nào ở đoạn này đã được chạy hoặc PASS trong task planning. Không chạy seed/reset để “verify” một doc-only change.

Mỗi phase acceptance cập nhật **ngay tại Master Plan này**: date/scope/source state, tests/runtime actually run, open risks, technical disposition, human/provider disposition và next authorized work package. Evidence artifact có thể link riêng nhưng không là roadmap thứ hai. Không mark phase CLOSED chỉ vì agent hết task hoặc docs có checkbox.

## 12. Rủi ro và cơ chế giữ hướng thống nhất

| Rủi ro | Kiểm soát và owner |
|---|---|
| Coverage rộng nhưng nông, 20 thẻ giả thành 20 chuyên môn | Per-roadmap outcomes/branch manifests; release A–D; Admin/editor chịu trách nhiệm scope và quality, R1/R7 gate |
| Canonical Items quá lớn/nhỏ hoặc reuse sai level | Rubric §4 + key-content/outcome review, enrichments khi hữu ích; split có crosswalk, giữ IDs/history, không dedup chỉ bằng title |
| Free link chết, trả phí lấn core, license sai | Platform-maintained core và reviewed bootstrap provenance; direct-source review/health/report queue; release rights disposition; access overlay; không monetize prerequisite |
| Creator không đủ supply, moderation/support không đủ người | Free journey độc lập; bounded contribution workflow; không hứa SLA/payout/supply; HUMAN VALIDATION PENDING |
| UX nhiều catalogue, graph đẹp nhưng khó dùng | Một navigation; graph/list tương đương; mobile/keyboard gates từ R2, normal Admin workflow từ R1 |
| Agent tương lai tiếp tục idea/M-stage cũ | Entry docs trỏ Master Plan, old docs banner; work package phải nêu phase/acceptance ở đây; thay direction sửa đúng file này |

Technical instrumentation sau implementation: roadmap selection, Item open, first saved progress, resume, free-resource click, failed save/retry, choice resolution, personal plan edit/adoption, resource access failures. Aggregate có privacy/retention, không log notes/secrets hoặc coi clicks là học hiệu quả. Human study, reviewer workload, WTP và production economics là validations riêng, không được điền bằng Agent fixtures.

## 13. Mốc hoàn tất product direction ban đầu

Master Plan chứa direction → journey → canonical model → coverage cho 7 Role/13 Skill → Learner/Creator/Admin → disposition → migration → dependencies/acceptance → UI timing → AI/Agent gates. Mốc dưới đây ghi nhận lần chốt R0 trước implementation; trạng thái hiện tại và work package tiếp theo luôn nằm ở §0 và §10.

Tại mốc R0, chỉ tài liệu, archive copies và entry-point authority được chỉnh; source, schema, migrations, database rows, provider settings, runtime services và lịch sử technical evidence không đổi bởi task planning. Đây là ghi nhận lịch sử của task planning, không phải trạng thái implementation hiện tại. Independent review khi đó kiểm tính nhất quán model/progress/coverage/phases/authority và link verification; các kiểm chứng đó không thay runtime acceptance của R1–R9.

**R0 checkpoint (historical): NEXEDU MASTER PLAN FINALIZED — READY TO START R1.1**
