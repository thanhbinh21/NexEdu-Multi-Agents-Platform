# NexEdu — Master Product Roadmap

Ngày lập: **2026-09-29**. Cập nhật: **2026-10-02**. Trạng thái thực thi: **M1 CLOSED; M2 CLOSED (O1–O4 v6 supported-live); M3 CLOSED; M4–M7 chưa mở**. M4 ready for separate audit/authorization; các stage sau vẫn cần authorization riêng.

Phạm vi: roadmap/product direction duy nhất. M1–M3 đã được authorize và CLOSED theo M-registers; M4–M7 chưa mở. Tài liệu này không tự mở stage tiếp theo hoặc resume Plan 3.


## Authority map

**Master Roadmap → [M-stage registers](../../tasks/audits/next-stage/) → [active ADRs](../decisions/) → [necessary thesis evidence](../research/CHARTER.md#necessary-thesis-evidence).**

Roadmap này là product direction duy nhất; M1–M3 giữ decisions/implementation/evidence/closure, M4+ tiếp tục cùng cấu trúc khi được authorize. Active ADRs: 001–004, 006–011, 014–016, 018. Research chỉ giữ thesis question, measurement/study-design contracts và raw evidence; không mở stage/study. Source/config và fresh runtime là chuẩn cho behavior hiện tại. **M1–M3 CLOSED; M4–M7 chưa mở.**

## 1. Quyết định tổng thể

**NexEdu nên trở thành nền tảng học công nghệ lấy kiến thức làm trung tâm: người dùng tìm được điều cần hiểu, học và kiểm chứng trong phạm vi platform thực sự hỗ trợ; Creator mở rộng chiều sâu, cách học và hỗ trợ trên nền đó.**

NexEdu hiện đã vượt khỏi LMS chỉ bán Course. Source có kiến thức public độc lập Course, mục tiêu học, diễn giải evidence, gợi ý tài nguyên và đóng góp Creator. Tuy nhiên, tập hợp capability này chưa đủ chứng minh một nền kiến thức được platform duy trì lâu dài, coverage đáp ứng lời hứa sản phẩm, hoặc hiệu quả cá nhân hóa với người học thật.

Ưu tiên tiếp theo là **hoàn thiện một phạm vi học có ích và vận hành được**, không tăng số feature, Course, chủ đề hay Agent. Nền kiến thức của platform là một cam kết nội dung và trách nhiệm duy trì; không mặc định cần một hệ thống mới.

Audience khởi đầu là người đã có nền lập trình; prerequisite được công bố theo từng domain. Product Owner duyệt O1–O4 v6 ngày 2026-10-01 là supported-live scope đầu tiên: HTTP exchange, success/empty/error UI states, request race và cancel/retry/reconciliation có giới hạn. Người học đọc được biến/điều kiện/array cơ bản; path có bridge HTTP/JavaScript/JSON/Promise miễn phí. Knowledge, examples, practice, feedback và replacement miễn phí; account lưu deterministic self-check history, không VERIFIED/mastery hoặc chấm cá nhân theo SLA. Acceptance/promotion ghi tại [M2](../../tasks/audits/next-stage/M2-knowledge-foundation.md#18-m2-exit-gate--pass--closed-2026-10-01). Đây không phải evidence nhu cầu thị trường, human learning effectiveness, independent/expert verification hoặc Web/backend production/job-ready. Scope này không khóa platform vào Web/JavaScript; domain khác cần coverage/acceptance và authorization riêng.

Thành công sản phẩm là người học hoàn thành được một nhu cầu kiến thức có bằng chứng phù hợp, hiểu giới hạn kết luận và biết bước tiếp theo. Lượt xem, số Unit, số tài khoản Creator, doanh thu hoặc số lần gọi AI không thay thế kết quả đó.

## 2. Baseline audit 2026-09-29 và cách đọc bằng chứng

**Historical baseline:** phần audit dưới đây mô tả thời điểm lập roadmap, trước M2/M3 closure; current scope/status đọc M-registers và bảng progression §4. Baseline là working tree tại revision `b57bccc`, có nhiều thay đổi chưa commit từ các lượt trước. Đánh giá dựa trên source hiện tại cùng các acceptance record có ngày; không coi HEAD riêng lẻ là toàn bộ sản phẩm đang được đánh giá.

Đã khảo sát cấu trúc toàn repository và đối chiếu các miền sản phẩm ở Web, sáu service, shared learning policies, content/seed, tests, roadmap, ADR và research records. Đọc sâu các luồng quyết định nhận định bên dưới; đây là audit chiến lược, không phải xác minh từng dòng code hoặc nghiệm thu lại toàn hệ thống.

**Giới hạn runtime của lượt này:** Playwright mở `http://localhost:3000/learning-packs` trả `net::ERR_CONNECTION_REFUSED`. Không có xác nhận UI/runtime mới, không truy vấn lại số lượng nội dung đang phục vụ trong database, không chạy lại test suite. Không suy lỗi sản phẩm từ việc Web chưa truy cập được. Acceptance lịch sử được giữ đúng ngày và phạm vi, không nâng thành trạng thái runtime hiện tại.

### NexEdu đang có gì, và chưa thể kết luận gì

| Miền sản phẩm | Điều có căn cứ hiện tại | Khoảng thiếu ở cấp sản phẩm |
|---|---|---|
| Học không mua Course | Public standalone Unit/Pack đã có source và acceptance Plan 1/2; Web/API foundation có nội dung trong canonical corpus. | Chưa chứng minh nền public đủ cho toàn bộ mục tiêu quảng bá, hoặc được duy trì độc lập với việc tuyển Creator. |
| Goal và personalization | Goal path dựa trên evidence trong published pack; discovery bổ sung Unit, Pack, Course, technology và discussion qua mapping có lý do. | Chưa tương đương hiểu mọi goal tự do, chọn lộ trình tối ưu xuyên toàn bộ platform hay chứng minh tăng hiệu quả học. Coverage và lựa chọn hợp lệ vẫn giới hạn journey. |
| Learning và assessment | Có knowledge check, practical review, retrieval, knowledge state, next action; completion/certificate được tách khỏi mastery. | Cần bảo đảm mức kiểm chứng phù hợp từng lời hứa, feedback đủ hữu ích và có năng lực review thực tế. Không ép mọi nội dung khám phá vào cùng một quy trình đánh giá nặng. |
| Creator | Có public contribution không cần Course, profile/evidence, draft/publish/update, Course promise và support queue. | Signup/application vẫn theo intent Creator riêng. Dashboard đã cho Creator vào học, nên đây là hội tụ một vòng đời người dùng còn thiếu, không phải Creator hoàn toàn bị cấm học. |
| Nền kiến thức do platform chịu trách nhiệm | Admin có quyền quản lý/publish pack; Unit có nguồn, prerequisite và version. | Quyền Admin và dữ liệu canonical chưa tạo thành mô hình biên tập platform. Canonical standalone seed vẫn tìm owner từ Course của Creator. |
| Free/paid | Có free knowledge, free/paid Course, access/version boundary, mô tả outcome/support và earnings. | Cần chứng minh giá trị tăng thêm và khả năng thực hiện lời hứa paid; settlement/payout thật chưa được chứng minh bởi acceptance Plan 1/2. |
| Community và technology | Có public discussion, moderation surfaces, editorial mapping về kiến thức. | Chỉ có giá trị khi giải quyết nhu cầu học hoặc cập nhật kiến thức; số bài/news feed tự nó không chứng minh contribution. |
| Admin và operations | Có user/Creator governance, moderation, support, payment/reconciliation, notification và recovery surfaces; Plan 3 có implementation dở dang. | Chưa có closeout Plan 3. Công cụ phải giúp người vận hành xử lý đúng trường hợp, không đẩy trách nhiệm về một Admin “biết làm mọi thứ”. |
| AI | Có draft assistance và practice coach. Benchmark draft từng gọi provider thật nhưng kết quả `PARTIAL / DEFER`; không phải chưa từng tích hợp AI. | Chưa có bằng chứng đủ để promote. Nhánh `BOUNDED_AGENT` trong coach là hai bước cố định; tên nhánh chưa chứng minh một Agent có giá trị vượt workflow LLM. |
| Evaluation | Có charter, instrumentation, baseline và rehearsal lịch sử. | Technical acceptance, editorial quality, usability và hiệu quả học là các kết luận khác nhau; không suy learning effectiveness từ fixture. |

### Điều chỉnh cách hiểu tài liệu cũ

- **Plan 1 và Plan 2:** giữ `CLOSED` theo acceptance register ngày 2026-09-28. Các finding trước implementation không tự động trở thành backlog mới.
- **Plan 3:** phần handoff cuối audit 04 ghi `IMPLEMENTATION PAUSED FOR REVIEW; NOT CLOSED`, mới hơn lời mở đầu “ready for implementation” ở audit roadmap. Roadmap này không tiếp tục hoặc đóng Plan 3.
- **Phase 20–24 và audit 2026-09-22:** giữ như lịch sử theo baseline của chúng. Kết luận “product core complete / stop expansion” không chứng minh đã đạt product direction mới. Mô tả community retired hoặc topology cũ không được dùng thay source hiện tại.
- **Strategy hiện hành sau M1:** goal/evidence giữ vai trò khi outcome có published coverage; Course là resource/container; foundation là trách nhiệm platform và free trong scope được nhận. Creator là user trước khi là contributor; continuity được chọn ở cấp sản phẩm. Identity/role migration vẫn cần thiết kế M3/M4, không thay đổi lịch sử Plan 1/2.
- **ADR:** kế thừa nguyên tắc bảo toàn learning history, quyền truy cập, nội dung đáng tin và giới hạn kết luận. Roadmap chưa tự thay ADR hoặc quyết định cách sửa kiến trúc.
- **Authority sau cleanup 2026-10-02:** roadmap/strategy/status/plan cũ đã được loại bỏ. Historical Plan 1/2 acceptance và Plan 3 pause/residual tối thiểu nằm tại M1 §16; không có execution roadmap song song.

## 3. Hình thái sản phẩm đích

### Một journey với nhiều điểm vào

Người dùng có thể đến từ câu hỏi, chủ đề, goal, Course, Creator, discussion hoặc technology update. Không bắt buộc có goal chính thức mới được học. Khi muốn theo dõi tiến bộ, platform giúp chuyển nhu cầu thành mục tiêu vừa sức và có coverage rõ.

Journey chung: **nhu cầu → điều đã biết/chưa rõ → kiến thức cần học → tài nguyên phù hợp → học và thử áp dụng → phản hồi/evidence → hiểu biết được cập nhật → tiếp tục, ôn lại hoặc đổi mục tiêu**.

Một người có thể chỉ khám phá, học có mục tiêu, rồi đóng góp. Không bắt buộc hoàn thành Course, đạt mastery hay mua hàng để trở thành ứng viên Creator; quyền xuất bản và cam kết chuyên môn cần tiêu chuẩn riêng.

### Quan hệ giữa các lớp giá trị

| Thành phần | Vai trò sản phẩm đề xuất |
|---|---|
| Knowledge foundation của NexEdu | Phần kiến thức cốt lõi platform cam kết phục vụ và duy trì: nguồn rõ, phạm vi rõ, đường học free hữu ích, bước kiểm tra phù hợp. Có thể tuyển chọn nguồn ngoài có quyền sử dụng; không phải tự viết lại toàn bộ tri thức. |
| Creator knowledge | Cách giải thích khác, ví dụ thực tế, chuyên môn sâu, nội dung bổ sung hoặc sửa sai. Ghi rõ tác giả và quan hệ với foundation; không tự trở thành kiến thức chuẩn chỉ vì được publish. |
| Course/experience trả phí | Cấu trúc học sâu, project, feedback, review hoặc support có cam kết thực hiện được. Có thể dùng cùng nền kiến thức nhưng phải có giá trị tăng thêm rõ. |
| Assessment/evidence | Giúp biết đã hiểu gì và còn cần gì trong mục tiêu cụ thể. Cường độ kiểm chứng tương xứng với kết luận; đọc một bài hữu ích không bắt buộc phải tạo mastery. |
| Discovery/community/technology | Tìm kiến thức, giải quyết vướng mắc, phát hiện thay đổi cần học. Các mục không có liên hệ học tập có thể ở lớp khám phá, không tự chen vào lộ trình chính. |
| Admin/platform operations | Biên tập, chất lượng, quyền, hỗ trợ, vận hành và thương mại đáng tin. Có trách nhiệm và công cụ thích hợp; không mặc định một trải nghiệm Agent. |

Foundation không được biến thành preview để buộc mua Course. Tuy vậy, “free” cũng không hứa mọi review chuyên gia hoặc hỗ trợ cá nhân đều miễn phí và vô hạn. Nếu một mục tiêu free cần reviewer, platform phải có năng lực đáp ứng hoặc công bố đúng giới hạn kiểm chứng; không âm thầm khóa bước cuối sau paywall.

Creator có thể đề xuất kiến thức ngoài coverage hiện tại. Nội dung đó phải ghi rõ phạm vi, nguồn và trạng thái; platform quyết định có nhận vào foundation hay giữ như đóng góp chuyên biệt. Không ép mọi nội dung vào taxonomy sẵn có và cũng không coi mọi đóng góp là tương đương để tái sử dụng evidence.

### Quyết định với các direction ban đầu

| Direction | Quyết định | Lý do |
|---|---|---|
| Platform có knowledge foundation riêng | **GIỮ, làm rõ trách nhiệm** | Giải quyết giá trị khi chưa có Creator; ưu tiên độ đủ trong phạm vi hẹp thay vì thư viện vô hạn. |
| Admin bổ sung/cập nhật nền kiến thức | **GIỮ, tách trách nhiệm chuyên môn và vận hành** | Admin có quyền chưa đồng nghĩa có chuyên môn duyệt mọi chủ đề. Chưa cần tạo role kỹ thuật mới. |
| Nối Goal, learning, assessment, discovery, Course | **GIỮ, đơn giản hóa journey** | Kế thừa bridge hiện có; không thêm một flow song song cho từng resource. |
| Creator trước hết là user | **GIỮ, sửa vòng đời sản phẩm** | Một người giữ continuity khi vừa học vừa đóng góp; không bắt họ đổi danh tính hay học lại onboarding. |
| Creator content nối foundation | **GIỮ, cho phép mở rộng có kiểm soát** | Hỗ trợ nhiều cách học, attribution và chuyên môn; tránh foundation trở thành rào cản đóng góp. |
| Data/knowledge coverage là product | **ĐƯA LÊN CRITICAL PATH** | Personalization không thể chọn kiến thức chưa có hoặc không có chất lượng. Seed chỉ là công cụ tái lập. |
| AI tạo nội dung/câu hỏi/tìm kiếm/personalization | **TÁCH THÀNH CÁC GIẢ THUYẾT** | Các tác vụ có lợi ích và rủi ro khác nhau; không duyệt cả gói AI. |
| Agent | **DEFER, không đặt quota** | Chỉ xem xét sau baseline đơn giản và bằng chứng nhu cầu; có thể kết luận không cần. |
| Final cohesion và thesis-ready | **GIỮ; đo lường chuẩn bị sớm** | Cần một kết luận toàn sản phẩm, nhưng không chờ cuối mới biết phải thu bằng chứng nào. |

## 4. Progression và dependency

| Thứ tự | Master Plan | Kết quả chính | Dependency |
|---|---|---|---|
| M1 | Cam kết sản phẩm và trách nhiệm nền tảng | Chốt audience, validation scope, free/paid boundary, trách nhiệm knowledge và vai trò user/Creator/Admin. | `CLOSED` theo [M1 implementation register](../../tasks/audits/next-stage/M1-product-commitment-and-platform-responsibility.md), 2026-09-29. |
| M2 | Knowledge foundation đủ dùng và duy trì được | O1–O4 v6 supported-live scope đầu tiên; NexEdu-owned, free path, internal review, correction và continuity có acceptance. | M1 đạt. `CLOSED` theo [M2 register](../../tasks/audits/next-stage/M2-knowledge-foundation.md), Product Owner approval 2026-10-01. |
| M3 | Journey học liên tục và cá nhân hóa có căn cứ | Nhiều điểm vào hội tụ thành vòng học thống nhất, khác biệt theo nhu cầu/evidence và có recovery. | **CLOSED 2026-10-02.** Product Owner approved integrated D01–D06/§14 with final §17 limitations. [Closure register và Exit Gate](../../tasks/audits/next-stage/M3-continuous-learning-journey-and-grounded-personalization.md). |
| M4 | Creator ecosystem có giá trị bổ sung | Người dùng đóng góp/học liên tục; Creator mở rộng kiến thức, trải nghiệm và paid value có trách nhiệm. | M2/M3 CLOSED; ready for separate audit/authorization, **chưa authorize/chưa mở**; các điều kiện governance/thương mại liên quan vẫn cần review. |
| M5 | Quyết định AI/Agent bằng giá trị đo được | Promote phạm vi nhỏ hoặc defer/reject với lý do; không bắt buộc thêm capability. | Baseline của tác vụ đã ổn định ở M2/M3/M4. |
| M6 | Final product cohesion | Toàn sản phẩm có chức năng, nội dung, role và flow phục vụ cùng lời hứa; xử lý phần lạc lõng. | M2–M4 hoàn tất trong phạm vi chọn; M5 có disposition. |
| M7 | Evaluation, demo và thesis-ready | Baseline tái lập được, demo đúng sự thật và kết luận khóa luận phù hợp bằng chứng. | M6; đo lường và editorial preparation bắt đầu từ M1–M3. |

Đường bắt buộc là **M1 → M2 → M3 → M4 → M6 → M7**. M5 là nhánh quyết định tùy chọn, có thể đóng bằng `DEFER` rồi đi tiếp. Một thử nghiệm tác vụ biên tập có thể đủ điều kiện sau M2; không cần chờ Creator ecosystem hoàn chỉnh nếu không phụ thuộc nó. Điều này không cho phép AI làm điều kiện để M2 hoàn tất.

M2 và M3 tiến theo phạm vi học: hoàn thiện một vòng nhỏ rồi dùng phản hồi để bổ sung nội dung, thay vì sản xuất kho lớn trước khi biết journey có ích. M4 “trưởng thành” trong phạm vi đó, không đồng nghĩa phải có marketplace đông người.

**Governance, reliability và evaluation đi xuyên suốt.** Residual Plan 3 được giữ làm dependency có chọn lọc cho stage liên quan, không gom thành một cuộc “làm lại Plan 3” và không đợi M6 mới xử lý điều kiện tin cậy. Sau review phải có quyết định phạm vi riêng trước khi tiếp tục phần đang pause. Capability chưa đủ điều kiện có thể safe-off và loại khỏi lời hứa release; phần thiết yếu cho journey đã chọn phải được giải quyết trước exit.

Progression này chốt product lifecycle ở M1 nhưng giữ việc hợp nhất identity/role cho M3/M4; đưa governance và kế hoạch đo lường lên sớm; AI/Agent không phải commitment và M5 có thể defer/reject. Không xây nhiều nội dung theo vai trò sai, không trì hoãn trust và không để nghiên cứu Agent chặn khóa luận.

## 5. Các Master Plan

### M1 — Cam kết sản phẩm và trách nhiệm nền tảng — CLOSED 2026-09-29

- **Vấn đề hiện tại:** nhiều tài liệu mô tả các thời kỳ khác nhau; scope từ backend reasoning đến knowledge platform rộng hơn. Public content tồn tại nhưng chưa có cam kết platform rõ; intent account riêng chưa thống nhất với user vừa học vừa đóng góp.
- **Trạng thái đạt:** direction kiến thức công nghệ dài hạn tách khỏi validation scope Web/request-response; coverage chưa được công bố không được giả match; foundation free và do platform chịu trách nhiệm; Creator là user trước khi là contributor; Course không phải knowledge authority; Admin điều phối chứ không thay reviewer chuyên môn.
- **Giá trị:** tránh đầu tư nội dung và feature sai mục tiêu; tạo tiêu chuẩn để giữ/gộp/bỏ capability và đánh giá khóa luận.
- **Scope lớn:** audience ưu tiên; phạm vi kiến thức đầu tiên; vai trò foundation/Course/Creator; nguyên tắc free/paid; vòng đời học–đóng góp; trách nhiệm nội dung/chất lượng/support; mục tiêu evaluation và giới hạn claim.
- **Dependency:** review roadmap mới và baseline Plan 1–3. Không yêu cầu đóng toàn bộ Plan 3 để chốt định hướng.
- **Kết quả:** D01–D11 được chốt; C01–C18 có disposition; R01–R10 có receiving stage, trigger, boundary và exit evidence trong M1 register. Identity migration, editorial workflow, runtime acceptance và capacity tăng thêm ở lại handoff stage tương ứng.
- **Exit condition:** đạt theo M1 register và decision scenarios. Product-policy close không đồng nghĩa supported-live coverage, user validation, runtime acceptance, human learning effectiveness hoặc production settlement. Chỉ mở audit M2 sau ủy quyền riêng.

### M2 — Knowledge foundation đủ dùng và duy trì được

- **Disposition 2026-10-01: CLOSED.** Product Owner duyệt O1–O4 v6 supported-live theo [M2 Exit Gate và evidence](../../tasks/audits/next-stage/M2-knowledge-foundation.md). Pack `GOAL_PUBLIC_WEB_API_FOUNDATION`, version `0b4a8f5d-b0c4-4abc-a481-3574fe930b5b`, owner `nexedu-foundation-platform`, độc lập Creator/Course. S1–S7 DONE; guest/learner/Admin MCP, Kong negatives, DB history/pin parity và 90 focused tests PASS. Không mở M3 trong lượt closure.
- **Vấn đề đầu vào đã xử lý trong scope O1–O4:** standalone NexEdu ownership, nội dung/ví dụ/feedback, review đúng revision, correction/withdraw/restore và history continuity. Coverage ngoài scope chưa được promotion; metadata nguồn riêng lẻ không thay review nội dung.
- **Trạng thái mong muốn:** platform cung cấp một đường học free hữu ích ngay cả khi chưa có Creator bên ngoài; kiến thức, prerequisite, ví dụ, luyện tập và bước tiếp theo đủ cho các nhu cầu đã chọn, có người chịu trách nhiệm duy trì.
- **Giá trị:** giải quyết giá trị ban đầu cho learner, tạo nền tin cậy để personalization và Creator dùng chung; giảm phụ thuộc vào số lượng người bán Course.
- **Scope lớn:** tuyển chọn và biên tập foundation; coverage theo nhu cầu/outcome; nguồn và quyền sử dụng/attribution; chất lượng thực hành/feedback; cập nhật, sửa sai, thay thế nội dung; công cụ Admin/curator cần cho công việc đó; capacity review và ranh giới public/paid.
- **Dependency:** M1; governance tối thiểu cho nội dung và quyền học được đưa vào phạm vi công việc sau review. Không phụ thuộc AI hoặc tuyển đủ Creator thương mại.
- **Kết quả cần đạt:** một phạm vi knowledge đã review và phục vụ được qua normal product path; coverage được công bố rõ, gồm phần chưa hỗ trợ; lifecycle biên tập có thể lặp lại mà không dựa vào sửa dữ liệu thủ công cho từng demo.
- **Exit condition:** mỗi outcome nền được quảng bá có đường học free hoàn chỉnh trong phạm vi đã chốt, prerequisite thiết yếu và cách kiểm tra tương xứng; không có ngõ cụt buộc mua ngoài lời hứa. Platform thực hiện được một vòng bổ sung/sửa/cập nhật và giữ continuity người đang học. Có reviewer hoặc giới hạn rõ cho phần cần con người. Không lấy tổng số seed/Unit hoặc `reviewedAt` làm bằng chứng chất lượng.

### M3 — Journey học liên tục và cá nhân hóa có căn cứ

- **Disposition 2026-10-02: CLOSED.** Product Owner approved integrated M3 theo D01–D06, toàn bộ Exit Gate §14 và giới hạn final §17; S1–S9 DONE. Acceptance covers canonical progression/next action, immutable history/version/lifecycle, grounded resource choices, free/paid continuation, same-ID capability/recovery và private Media delivery-time authorization trên actual Cloudinary. Human usefulness/learning effectiveness giữ **HUMAN VALIDATION PENDING**; không claim independent reviewer capacity hoặc real settlement/refund/payout production; không mở rộng supported-live ngoài phạm vi đã chứng minh; Course completion/purchase/self-check không là mastery. M1/M2 historical records và technical evidence giữ nguyên. M4 ready for separate audit/authorization; M4/M5 chưa authorize/chưa mở.
- **Vấn đề hiện tại:** các bridge và deterministic policy đã có, nhưng path chính vẫn dựa trên pack đã chọn; discovery rộng hơn chưa chứng minh mọi tài nguyên đều nối thành một journey dễ hiểu. Goal, explore, assessment, Course và cập nhật công nghệ có nguy cơ trở thành nhiều lối học cạnh tranh.
- **Trạng thái mong muốn:** người dùng bắt đầu từ nhu cầu phù hợp, hiểu tại sao nên học phần này, dùng tài nguyên thích hợp, nhận phản hồi và trở lại đúng việc tiếp theo. Người mới và người đã biết một phần có hành trình khác nhau khi có căn cứ.
- **Giá trị:** giảm tìm kiếm/lặp học không cần thiết, tránh cảm giác chỉ điền goal rồi nhận một catalog khác; giữ learner quay lại vì nhu cầu được giải quyết.
- **Scope lớn:** explore không ép onboarding; goal/placement/coverage; lựa chọn đa resource và quyền lựa chọn của learner; học–practice–feedback–review; đổi goal, quay lại sau gián đoạn, cập nhật nội dung; continuity free/paid; community/technology như điểm vào và hỗ trợ; ngôn ngữ, accessibility, recovery và thông báo hữu ích.
- **Dependency:** M1 và một phạm vi M2 đủ dùng. Các vấn đề quyền, mất trạng thái hoặc recovery ảnh hưởng trực tiếp journey là dependency bắt buộc, không đợi final polish.
- **Kết quả cần đạt:** một hành trình chung cho người mới, người biết một phần, người chỉ khám phá và người quay lại; lý do gợi ý và giới hạn kết luận rõ; foundation, Course và resource bổ sung có vai trò nhất quán.
- **Exit condition:** các persona trên đi hết nhu cầu thuộc coverage mà không có bước chuyển rời rạc hoặc mất context; evidence thích hợp làm thay đổi bước tiếp theo, self-report/đọc/mua không tự tạo mastery. Ngoài coverage, thiếu reviewer, thiếu quyền hoặc tài nguyên không còn dùng được đều có trạng thái và bước xử lý trung thực. Kiểm tra kỹ thuật chứng minh continuity; kết quả với người dùng thật, nếu chưa có, được ghi riêng thay vì giả định validated.

### M4 — Creator ecosystem có giá trị bổ sung

- **Vấn đề hiện tại:** Plan 2 đã đóng authoring/publishing/paid presentation trong phạm vi kỹ thuật. Khoảng thiếu mới là vị trí Creator trong một nền knowledge do platform duy trì, continuity của cùng người học–đóng góp, và khả năng thực hiện support/quality/commercial promise lâu dài.
- **Trạng thái mong muốn:** người dùng có thể học rồi đóng góp bằng cùng lịch sử sản phẩm; Creator có thể xây uy tín qua kiến thức public, mở rộng chuyên môn và cung cấp trải nghiệm paid đáng giá. Platform duy trì foundation kể cả khi một Creator rời đi.
- **Giá trị:** tăng lựa chọn và chiều sâu mà không làm nền học phụ thuộc marketplace; tạo lý do đóng góp và trả phí gắn với chất lượng thực tế.
- **Scope lớn:** user-to-contributor journey; eligibility theo trách nhiệm; quan hệ contribution với foundation và nội dung ngoài coverage; attribution, quyền tái sử dụng, xử lý khác biệt/chỉnh sửa; cập nhật theo learner feedback; support capacity; paid value, earnings transparency, khiếu nại và continuity khi Creator ngừng hỗ trợ.
- **Dependency:** M2/M3; governance, moderation và thương mại tương ứng từ residual Plan 3 phải có disposition sau review. Không yêu cầu bật payout tự động để chứng minh giá trị đóng góp public.
- **Kết quả cần đạt:** một vòng đóng góp public và một vòng giá trị chuyên sâu có thể thực hiện, đo chất lượng và duy trì; learner hiểu vì sao chọn Creator/Course đó, đâu là platform knowledge và đâu là góc nhìn/chuyên môn của tác giả.
- **Exit condition:** cùng một user giữ continuity khi học và đóng góp; public-only Creator không bị ép tạo Course. Contribution được khám phá và sử dụng trong journey có quan hệ rõ với kiến thức. Một trường hợp paid có giá trị tăng thêm và cam kết support thực hiện được, không lấy knowledge nền làm con tin. Update, lỗi nội dung, tranh chấp và Creator ngừng hoạt động có phương án bảo vệ learner/history. Money movement chỉ được claim ở mức đã kiểm chứng; nếu chưa vận hành thật thì trạng thái phải rõ.

### M5 — Quyết định AI/Agent bằng giá trị đo được

- **Vấn đề hiện tại:** có AI prototype, benchmark chưa đủ và tên “Agent” trong source, nhưng chưa có quyết định product chứng minh tác vụ nào đáng tự động hóa. Có nguy cơ dùng AI bù coverage, chất lượng nội dung hoặc journey chưa rõ.
- **Trạng thái mong muốn:** chỉ thêm hỗ trợ làm giảm công sức hoặc tăng chất lượng ở một điểm đã quan sát; sản phẩm vẫn dùng được khi không có AI. Có thể kết luận không cần Agent hoặc không cần AI trong release này.
- **Giá trị:** tập trung chi phí vào vấn đề thật; tránh tạo thêm màn hình chat, thao tác và burden review mà không cải thiện kết quả.
- **Scope lớn:** chọn tác vụ từ friction thực tế như biên tập nội dung/câu hỏi, tìm kiến thức, giải thích gợi ý hoặc feedback; so sánh cách làm thủ công, deterministic, LLM đơn/workflow cố định và Agent chỉ khi cần; chất lượng, thời gian, chi phí, lỗi, công sửa và fallback.
- **Dependency:** nội dung/context đáng tin, người dùng và baseline tác vụ ổn định từ M2/M3/M4. Prototype hoặc synthetic rehearsal không tự đáp ứng điều kiện giá trị người dùng.
- **Kết quả cần đạt:** `PROMOTE_LIMITED`, `DEFER` hoặc `REJECT` cho từng candidate được xét, kèm bằng chứng và giới hạn; không đặt trước số Agent hay hình thức runtime. Candidate chưa được chọn vẫn nằm trong Future Ideas.
- **Exit condition:** nếu promote, lợi ích phải tính cả thời gian review/sửa, chất lượng và cost/latency, với tiêu chí thành công/dừng được chốt trước thử nghiệm. Agent phải chứng minh cần chọn/điều chỉnh bước theo evidence mới và vượt baseline chatbot/LLM workflow trong outcome hoặc công sức của user; thêm hai prompt không đủ. Có fallback, quyền quyết định rõ và không tự cấp mastery/publish/thay đổi quyền học hoặc tiền. Nếu chưa chứng minh lợi ích, đóng bằng defer/reject và đi tiếp M6.

### M6 — Final product cohesion

- **Vấn đề hiện tại:** lịch sử nhiều phase, audit và experiment tạo ra capability chồng lấn, thuật ngữ cũ, role intent và flow có thể không còn phục vụ lời hứa mới. Acceptance từng phần không đảm bảo sản phẩm tổng thể coherent.
- **Trạng thái mong muốn:** toàn NexEdu kể cùng một câu chuyện và mỗi phần đang hoạt động có vai trò rõ trong học, đóng góp hoặc vận hành; phần không phục vụ được gộp, loại khỏi trải nghiệm hoặc deferred có chủ đích.
- **Giá trị:** giảm tải nhận thức và chi phí duy trì; demo và khóa luận phản ánh một sản phẩm hoàn chỉnh trong phạm vi, không phải bộ sưu tập tính năng.
- **Scope lớn:** rà lại toàn bộ feature, role, navigation/flow, content, notification, Course/certificate, community, technology, Admin/ops, commerce và AI/experiment; consistency free/paid và vocabulary; lifecycle/error/recovery; tài liệu và lời hứa public; disposition phần legacy/duplicate/safe-off.
- **Dependency:** M2–M4 đạt outcome trong phạm vi release, M5 có disposition; các residual thiết yếu ảnh hưởng release phải được giải quyết. Các kiểm tra cohesion cục bộ vẫn làm ở stage trước.
- **Kết quả cần đạt:** mỗi capability/content family có quyết định giữ, cải thiện, gộp, bỏ hoặc defer dựa trên user value; một baseline toàn sản phẩm nhất quán, các phần ngoài scope không gây hiểu nhầm là active.
- **Exit condition:** không còn feature/role/flow/content active không giải thích được phục vụ ai và việc gì; critical journey xuyên role đạt acceptance và recovery/accessibility phù hợp; không còn blocker về trust, access hoặc learning truth trong phạm vi phát hành. History và quyền đã có được bảo toàn khi hợp nhất. Technical acceptance, content review, product validation và research claims được ghi riêng; residual ngoài scope có lý do, trách nhiệm và điều kiện mở lại.

### M7 — Evaluation, demo và thesis-ready

- **Vấn đề hiện tại:** evidence cũ trải trên nhiều baseline, có engineering rehearsal và human validation còn thiếu; demo chạy được chưa đồng nghĩa có kết luận học tập đáng tin.
- **Trạng thái mong muốn:** phiên bản sản phẩm có thể tái lập và trình diễn, corpus được review, câu hỏi đánh giá phù hợp với phạm vi, kết luận khóa luận vừa đủ bằng chứng.
- **Giá trị:** biến work thành sản phẩm có thể nghiệm thu và đóng góp học thuật có thể bảo vệ, kể cả khi không triển khai Agent hoặc chưa đủ điều kiện nghiên cứu hiệu quả học.
- **Scope lớn:** chốt baseline nội dung/sản phẩm; evaluation theo outcome; demo learner–Creator–Admin gắn một câu chuyện; reproducibility, recovery và giới hạn provider/AI; tài liệu khóa luận, threat to validity, handoff và residual.
- **Dependency:** M6; phương án đo lường từ M1 và evidence thu ở M2–M4. Nghiên cứu với người thật cần reviewer/participant và quy trình tương ứng; không dùng thiếu participant để chặn technical completion.
- **Kết quả cần đạt:** demo một learner học được từ foundation không mua, bằng chứng làm đổi bước tiếp theo, Creator bổ sung giá trị, Admin duy trì/correct vấn đề; evaluation và khóa luận dùng cùng baseline và mô tả đúng phần active/deferred.
- **Exit condition:** demo và kết quả kỹ thuật tái lập được; nội dung được review cho claim đã chọn; mỗi kết luận có evidence và limitation. Nếu chỉ đủ engineering/feasibility, khóa luận kết luận ở mức đó và ghi hiệu quả học `NOT_EVALUATED`. Nếu claim learning effectiveness, phải có dữ liệu người thật và thiết kế so sánh hợp lệ; fixture không được tính vào outcome. AI chỉ xuất hiện trong đóng góp chính khi vượt gate riêng. Không còn backlog bắt buộc bị giấu dưới nhãn “future work”.

## 6. Tiêu chuẩn giá trị và kiểm soát scope

Không đặt quota Course, Unit, Creator hay Agent. Ngưỡng đo cụ thể sẽ được chốt trong audit/evaluation của stage phù hợp, trước khi đo, dựa trên phạm vi và năng lực thực tế.

| Câu hỏi quyết định | Bằng chứng cần hướng tới | Không dùng thay thế |
|---|---|---|
| Có giá trị trước Creator/mua hàng không? | Hoàn thành nhu cầu nền đã hứa bằng đường free; bước kiểm tra và giới hạn rõ. | Có trang public, nhiều seed hoặc một bài preview. |
| Coverage đã đủ chưa? | Outcome và prerequisite thiết yếu có nội dung, practice/feedback thích hợp và người duy trì. | Tổng số topic hoặc phần trăm field điền đủ. |
| Personalization có ích không? | Lựa chọn khác nhau có lý do theo nhu cầu/evidence; đo tiến triển, phần học dư và quyết định sai trong phạm vi đánh giá. | Chỉ đổi tiêu đề goal hoặc số card gợi ý. |
| Creator/paid tăng giá trị gì? | Chất lượng bổ sung, project/review/support thực hiện được; learner hiểu khác biệt và giới hạn. | Giá cao, profile được duyệt hoặc doanh thu fixture. |
| AI/Agent có đáng giữ không? | Lợi ích ròng so với baseline, gồm lỗi, công sửa, thời gian và chi phí; journey đơn giản hơn. | Nhiều prompt/tool hoặc tên Agent trong source. |
| Thesis-ready chưa? | Baseline, demo, phép đo và kết luận cùng phạm vi; phân biệt engineering và human outcomes. | Một báo cáo PASS cũ hoặc demo happy path. |

Nếu nguồn lực hoặc thời gian khóa luận không đủ, giảm **bề rộng domain, số hình thức contribution và nhánh AI** trước. Không cắt tính đúng của knowledge/evidence, đường free đã hứa, bảo vệ quyền học, critical recovery hoặc tính trung thực của evaluation. Một hệ sinh thái nhỏ có vòng đời đầy đủ tốt hơn catalog rộng không có người duy trì.

## 7. Future Ideas / Deferred Questions

Các mục dưới đây được giữ để xem lại, không phải backlog mặc nhiên phải implement. Chỉ mở khi trigger xuất hiện và outcome đủ rõ; quyết định có thể là giữ nguyên hoặc bỏ.

| Idea / câu hỏi | Vì sao chưa chốt | Khi nào mở lại / stage chịu trách nhiệm |
|---|---|---|
| Mở rộng beginner hoàn toàn, career/interview, domain ngoài Web/API | Audience và coverage có chi phí nội dung/review khác nhau; goal category hiện có không chứng minh readiness. | M1/M2: nhu cầu có evidence, foundation hiện tại đủ và có người duy trì phạm vi mới. |
| Foundation rộng đến đâu; “đủ” theo chiều rộng hay chiều sâu? | Chưa nên chọn quota content trước outcome. | M1 chốt phạm vi, M2 đánh giá thiếu coverage theo journey. |
| Platform tự viết, tuyển chọn nguồn ngoài hay cộng tác chuyên gia? | Cần cân bằng chất lượng, quyền sử dụng, freshness và capacity. | M2: quyết định theo từng nhóm kiến thức; không buộc một phương án cho toàn corpus. |
| Curator/reviewer là trách nhiệm hay role riêng? | Trách nhiệm cần rõ sớm, cấu trúc role không nên khóa khi chưa biết workload. | M1/M2/M4: có khối lượng và ranh giới công việc cụ thể. |
| Identity/eligibility Learner–Creator mở rộng | M3 đã nghiệm thu same-ID apply/reject/resubmit/approve và suspension/recovery; không còn coi identity continuity là chưa implement. | M4 chỉ audit phần contribution/value còn lại khi được authorize; giữ M3 history/access boundaries. |
| Knowledge cùng nghĩa giữa nhiều Creator, nội dung mâu thuẫn, reuse evidence xuyên goal | Không thể coi cùng nhãn hoặc cùng từ khóa là tương đương năng lực. | M2/M3/M4: có trường hợp thật cần giải quyết; chốt semantics trước giải pháp. |
| Nội dung chuyên biệt chưa nối foundation có được publish? | Có giá trị khám phá nhưng dễ phóng đại coverage/personalization. | M4: phân biệt contribution chuyên biệt với foundation đã được platform cam kết. |
| Hỗ trợ người học mắc kẹt khi chưa có Creator/reviewer | Cam kết free phải phù hợp năng lực cung cấp feedback. | M2: chốt mức phản hồi tối thiểu và giới hạn verification trước khi quảng bá goal. |
| Assessment phong phú hơn, chấp nhận diễn đạt tương đương, lịch ôn tối ưu | Chưa có lý do khóa exact quiz model hoặc thuật toán ở roadmap. | M3: dữ liệu friction/validity cho thấy baseline không đủ; đánh giá riêng. |
| Search tự nhiên, cá nhân hóa đa goal, gợi ý xuyên domain | Coverage, relevance và explainability phải đi trước lời hứa tổng quát. | M3/M5: người dùng không tìm được điều có sẵn bằng đường hiện tại. |
| AI draft nội dung hoặc câu hỏi | Draft nội dung và câu hỏi có chuẩn kiểm chứng khác nhau; benchmark trước còn thiếu quality/time evidence. | M5 sau M2: nguồn đã review, corpus và người duyệt phù hợp; từng candidate có baseline riêng. |
| Practice coach/Agent và hỗ trợ freshness | Friction rehearsal chưa phải nhu cầu đã xác nhận; workflow hai bước chưa chứng minh cần Agent. | M5: có nhiệm vụ cần thích ứng theo evidence và lợi ích vượt giải pháp đơn giản. |
| Admin intelligence/automation | Công cụ quản trị đúng việc có thể đã đủ; không cần ép chat vào nghiệp vụ. | M5: lặp lại nhiều case có chi phí điều tra đáng kể sau khi workflow chuẩn ổn định. |
| Graph/vector, MCP, framework, số Agent và Agent runtime | Đây là phương tiện triển khai chưa được problem chứng minh. | Chỉ audit kỹ thuật sau khi candidate sản phẩm được duyệt; không có commitment tại đây. |
| Subscription, mentoring/live cohort, certification rộng hơn, payout tự động | Tăng cam kết support, commerce và trust vượt phạm vi hiện tại. | M4: có demand, capacity và điều kiện vận hành; không chặn thesis core. |
| Gamification, social feed, portfolio và tuyển dụng | Dễ tạo mục tiêu engagement lệch khỏi học; chưa có bằng chứng cần. | Sau M6 nếu chứng minh phục vụ outcome đã chọn. |
| Human study lớn hoặc so sánh nhiều phương pháp AI | Phụ thuộc participant, reviewer, thời gian và validity. | M7: feasibility rõ; cho phép kết thúc ở engineering/feasibility mà không giả hiệu quả học. |

## 8. Nguồn quyết định và ranh giới evidence

Các link source là vị trí kiểm tra capability hoặc limitation, không phải thiết kế implementation được roadmap yêu cầu.

| Nhận định | Nguồn đối chiếu |
|---|---|
| Plan 1/2 CLOSED, Plan 3 PAUSED / NOT CLOSED | [Inherited acceptance và scoped residual — M1 §16](../../tasks/audits/next-stage/M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries). |
| Purchase/learning acceptance có giới hạn provider | [Purchase audit (migrated)](../../tasks/audits/next-stage/M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), [SePay controller](../../services/payment-service/src/sepay/sepay.controller.ts), [enrollment](../../services/learning-service/src/enrollment/enrollment.controller.ts). |
| Public Unit và NexEdu-owned foundation; ownership acceptance tại M2 | [Goal Pack controller](../../services/course-service/src/goal-pack/goal-pack.controller.ts), [canonical corpus](../../scripts/seed/canonical-content.ts), [canonical publisher resolution](../../scripts/seed/canonical.ts). |
| Journey dựa pack và evidence, discovery đa resource bổ sung | [Goal journey service](../../services/learning-service/src/foundation/goal-journey.service.ts), [resource ranking](../../packages/types/src/goal-resource-discovery.ts), [discovery component](../../apps/web-client/src/components/learning/goal-resource-discovery.tsx). |
| Knowledge truth khác completion/self-report | [Knowledge state policy](../../packages/types/src/knowledge-state.ts), [knowledge state service](../../services/learning-service/src/foundation/knowledge-state.service.ts), [ADR-015](../decisions/ADR-015-unified-claim-level-knowledge-state.md), [ADR-007](../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [ADR-009](../decisions/ADR-009-completion-decision-certificate-media-contracts.md). |
| Identity/contribution continuity; current closure tại M3 | [Auth signup](../../services/auth-service/src/auth/auth.service.ts), [Creator application](../../services/auth-service/src/instructor-request/instructor-request.service.ts), [dashboard layout](../../apps/web-client/src/app/dashboard/layout.tsx). |
| Community/technology có learning bridge | [Community controller](../../services/learning-service/src/community/community.controller.ts), [technology controller](../../services/course-service/src/technology/technology.controller.ts), [learning bridge](../../apps/web-client/src/lib/learning-resource-bridge.ts). |
| Governance và vận hành cần kế thừa, không làm lại toàn bộ | [Plan 3 residual / M1 §16](../../tasks/audits/next-stage/M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), [support](../../services/auth-service/src/support/support.service.ts), [reconciliation](../../services/payment-service/src/reconciliation/reconciliation.service.ts), [Media](../../services/media-service/src/media/media.controller.ts), [Notification](../../services/notification-service/src/notification/notification.controller.ts). |
| AI đã có code và provider experiment nhưng chưa có product promotion | [Draft assistance](../../services/course-service/src/draft-assistance/draft-assistance.service.ts), [ADR-018](../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md), [P23 benchmark](../evidence/phase-23/p23-03-2026-09-20/P23-03-REPORT.md), [practice coach](../../services/learning-service/src/coach/practice-coach.service.ts), [Deferred AI hypotheses / Master Roadmap](MASTER-PRODUCT-ROADMAP.md#7-future-ideas--deferred-questions). |
| Engineering evidence không chứng minh learning effectiveness | [Research charter](../research/CHARTER.md), [ADR-016](../decisions/ADR-016-engineering-evaluation-phase-19.md), [Inherited W2 acceptance / M1 §16](../../tasks/audits/next-stage/M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), [historical system audit (migrated)](../../tasks/audits/next-stage/M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries). |

## 9. Ghi chú lịch sử khi tạo roadmap (2026-09-28)

Khi roadmap được tạo, M1 audit/implementation và đồng bộ strategy chưa bắt đầu. Trạng thái đó đã được thay thế bởi M1 implementation register ngày 2026-09-29. Plan 3 vẫn giữ nguyên trạng thái handoff/pause; tài liệu này không resume Plan 3 hoặc mở M4/M5.
