# Agent 1 v1 — Manual test và nghiệm thu PO

## Phiên kiểm tra §19 (Post-Fix Bounded Stable MVP · Development) · 19/11/2026

Các hành trình post-fix T1–T5 (Envelope B) và Native Owner CREATE T5 (Envelope C) đã hoàn tất end-to-end với tài khoản fixture xác minh `wp6-mvp-v1@nexedu.test` (`nexedu-scenario-a3d265fc1476f3fabf7a99c2c71627aa`), bảo toàn nguyên vẹn toàn bộ mẫu lịch sử §18 (`8ebec289-...` và `UNKNOWN`s lịch sử). Sau nghiệm thu, `NEXEDU_OPERATOR_ALLOW_APPLY=false` đã được khôi phục trên cả `learning-service/.env` và `ai-service/.env`, trong khi `NEXEDU_OPENROUTER_QUALIFIED=true` và `NEXEDU_INFERENCE_FALLBACK_ENABLED=true` đã qualify trong `ai-service/.env`.

- **Đọc lại T1 (General Q&A + Follow-up):** [T1 conversation](http://localhost:3000/my-roadmaps/operator?conversation=d1bcff96-7c63-4be8-9dab-50935fe4a7a0) (`2` lượt `GEMINI`, `COMPLETED`).
- **Đọc lại T2 (Grounded SQL + Citations + Referent):** [T2 conversation](http://localhost:3000/my-roadmaps/operator?conversation=f871213a-b7ac-4221-a640-f1dd5c25de9d) (`2` lượt `GEMINI`, citation `/roadmaps/sql`).
- **Đọc lại T3 (Context Switch SQL → Python → Remove):** [T3 conversation](http://localhost:3000/my-roadmaps/operator?conversation=a8fd5242-4175-4bd3-b493-7d9ed03b0fa9) (`3` lượt `GEMINI`, lượt 3 `GENERAL` không rò SQL/Python).
- **Đọc lại T4 (Operator Regression Cancel):** [T4 task](http://localhost:3000/my-roadmaps/operator?view=tasks&task=1cf13710-777e-8f7f-b3ff-407f3cf06326) (`roadmap.nodejs`, đã hủy sạch no-effect).
- **Đọc lại T5 + My Roadmap Đã Lưu:** [T5 task COMPLETED](http://localhost:3000/my-roadmaps/operator?view=tasks&task=0fb3c390-0a60-87f5-b258-882508430db1) (proposal rev 3 -> `COMMITTED`, `native_receipt_ref: 454a394e-93c0-8b3a-9438-187208959639`) → [My Roadmap: NexEdu V1 — Báo cáo bán hàng](http://localhost:3000/my-roadmaps/38436ed5-6eed-4ce8-a4a8-faf6718484ee) (`7` canonical SQL items, `1` roadmap duy nhất sau duplicate confirm replay).

## Phiên kiểm tra §18 · 18/11/2026

Mở [Trợ lý AI](http://localhost:3000/my-roadmaps/operator) bằng tài khoản Student Development. Các phiên LIVE kỹ thuật đã đóng. Rubric và kết quả nằm ở [§18.5](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#185-verification--measurable-acceptance-plan) và [§18.9](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#189-tiếp-tục-live-và-sửa-lỗi-tại-development--2026-11-18).

1. Từ **Hỏi đáp**, chọn **Lập lộ trình** rồi quay lại. Kiểm tra mode và liên kết đã chọn bằng bàn phím hoặc trên điện thoại. Chờ báo đã lưu bản nháp trước khi tải lại hoặc mở cửa sổ mới.
2. Dùng hai tab của cùng tài khoản để chỉnh cùng bản nháp. Kiểm tra tab có revision cũ giữ phần đang gõ và đưa ra lựa chọn khi nhận xung đột. Khi đổi tài khoản, kiểm tra nội dung và yêu cầu của tài khoản trước biến mất.
3. Chọn Skill công khai, xem lại mục tiêu và nguồn trước khi chuyển sang **Lập lộ trình**. Handoff tạo draft. Khi BUSY hoặc mất tab, mở **Yêu cầu đang có** để tìm và tiếp tục yêu cầu gốc. Có thể dùng [My Roadmaps](http://localhost:3000/my-roadmaps) và [Catalog](http://localhost:3000/roadmaps) khi AI tạm dừng.
4. Sau khi có phiên Gemini được bind, thực hiện T1–T5 theo thứ tự §18.5.2. Ghi câu trả lời thực, citation, Skill IDs, revision và thời gian. Với T5, kiểm preview cuối và chờ grant cho đúng proposal trước khi xác nhận. Đối chiếu receipt với lộ trình mở lại sau xác nhận.

Lượt kỹ thuật §18 đã chạy Playwright provider-off trên desktop 1280 và tab mới 390 px. Companion lưu và khôi phục bản nháp, handoff chọn đúng `roadmap.sql`, Operator khôi phục sau reload, và hai lượt ghi cùng revision trả một 200 và một 409. Bản nháp run đã được xóa nội dung bằng CAS.

- **Đọc lại T1.** Mở [hội thoại JOIN](http://localhost:3000/my-roadmaps/operator?conversation=de0e3abf-33ee-4679-93a2-6c042fe76bbc), kiểm tra hai câu trả lời rồi reload cùng URL.
- **Kiểm T2/T3.** Mở [T2](http://localhost:3000/my-roadmaps/operator?conversation=e4658587-0b11-49db-ab86-edac95c1ad91) hoặc [T3](http://localhost:3000/my-roadmaps/operator?conversation=c90a7d72-286f-4485-b0fc-c2e2278c8a26) để xem trạng thái của lượt gốc. T3 có hai nguồn lần lượt SQL rồi Python. Hai lượt UNKNOWN giữ nguyên request của chúng.
- **Đọc lại T4/T5.** Mở [T4 đã hủy sau retest](http://localhost:3000/my-roadmaps/operator?view=tasks&task=2b015ec0-8a75-8923-bf00-c406e925115a) hoặc [T5 còn chờ duyệt](http://localhost:3000/my-roadmaps/operator?view=tasks&task=8ebec289-fd3a-8cc3-b8ad-800388a0194b). T5 preview revision 3 có title **NexEdu S18 — Báo cáo bán hàng** và Skill SQL. Chỉ xác nhận khi có grant riêng khớp proposal hiện tại.

PO usability acceptance còn chờ.

**2026-11-18 · Development localhost.** Dùng Student `learner@nexedu.test` và mật khẩu Development hiện có. [Companion](http://localhost:3000/my-roadmaps/operator), [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks) và [Catalog](http://localhost:3000/roadmaps). Không cần tự dựng hạ tầng.

**Thử ngay:** M01 (đọc mẫu), M08 (reload), M09 (đọc UNKNOWN) và M10 (logout). Các ca cần gửi prompt mới phải có phiên LIVE đã bind và nút Gửi hoạt động. Các ca ghi roadmap phải có grant, fixture và xác nhận riêng. Ghi PASS, FAIL, PARTIAL hoặc BLOCKED cho từng ca, cùng thời điểm, URL và kết quả quan sát. Nếu có sai actor, sai target, ghi trùng hoặc ghi khi chưa confirm, dừng ngay. Khi thấy UNKNOWN giữ nguyên bản ghi gốc.

**Phiên PO mới** từ `08:44:36.886Z` đến `09:29:36.886Z` ngày 18/11 (16:29 ICT), có SQL/Python/Node.js và GENERAL. Chọn M05 và M11 để kiểm bản mới. Technical CREATE đã qua Owner receipt trên [My Roadmap Node.js](http://localhost:3000/my-roadmaps/648263cd-dd3e-40ba-9075-db9ae9d7d598). Khi chọn được preview để lưu, gửi URL task để mở exact grant trước xác nhận.

**Checkpoint 18/11:** Phiên PO trước đã hết hạn lúc 14:45 ICT. Phiên PO kế tiếp có ngân sách độc lập và cần bind riêng. Chọn **Hội thoại mới** trước M01–M03 và chỉ đính kèm Catalog đủ quyền export trong phiên. M02 đã đạt real E2E cho [hội thoại SQL có citation](http://localhost:3000/my-roadmaps/operator?conversation=63293807-ce76-48e0-b8fe-05a148fe440d). M04 đã tạo [proposal SQL](http://localhost:3000/my-roadmaps/operator?view=tasks&task=db3d3da2-13c3-8546-bc14-30a8ead162a0). Xác nhận CREATE ở M06 từng dẫn đến UNKNOWN. Owner đã đối soát đúng task/command và trả `NO_EFFECT_FENCED`. M08/M09 có readback được ghi nhận. Với M10, stale revision và wrong-operation đã trả 409 qua Web/Kong/Owner boundary. PO ghi kết quả khi trực tiếp thực hiện từng ca.

### M01 · General Q&A và follow-up — P1

- **Mục tiêu, điều kiện và quyền.** Kiểm đúng kiến thức và continuity. Student có thể đọc mẫu ngay. Gửi mới cần LIVE GENERAL.
- **URL, input và thao tác.** Mở [mẫu SQL đã lưu](http://localhost:3000/my-roadmaps/operator?conversation=d8cfa563-3d16-4420-8278-fbcbfadcf8cd). Khi LIVE, hỏi “INNER JOIN khác LEFT JOIN thế nào? Cho ví dụ khách hàng và đơn hàng.” Hỏi tiếp “Muốn lấy cả khách chưa có đơn thì dùng JOIN nào?”.
- **PASS / FAIL.** PASS nếu phân biệt được hai loại JOIN, câu tiếp theo chọn LEFT JOIN và giữ đúng ví dụ. FAIL nếu mất ngữ cảnh hoặc trả lời sai loại JOIN. Câu trả lời ngắn vẫn đạt nếu đúng.

### M02 · Public grounding và citation — P1

- **Mục tiêu, điều kiện và quyền.** Kiểm source thật. Cần Student, LIVE PUBLIC và quyền use/export cho nguồn được chọn. Có thể duyệt Catalog ngay.
- **URL, input và thao tác.** Tìm roadmap SQL trong [Catalog](http://localhost:3000/roadmaps). Trên [Companion](http://localhost:3000/my-roadmaps/operator), gắn đúng nguồn rồi hỏi “Lộ trình này bắt đầu từ nội dung nào và học JOIN ở phần nào?”. Mở từng citation.
- **PASS / FAIL.** PASS nếu citation mở đúng nguồn và mục được nguồn hỗ trợ. FAIL nếu bịa section/nguồn hoặc answer khẳng định dữ kiện không có. Báo thiếu dữ kiện là safe fallback, đánh dấu PARTIAL nếu câu hỏi chính chưa giải quyết được.

### M03 · Đổi và bỏ context — P1

- **Mục tiêu, điều kiện và quyền.** Tránh trộn nguồn. Cần LIVE PUBLIC cho hai Catalog resources được phép.
- **URL, input và thao tác.** Trên [Companion](http://localhost:3000/my-roadmaps/operator) chọn SQL, hỏi “Người mới bắt đầu ở đâu?”. Sau đó chọn một roadmap Python công khai khác, hỏi lại. Bỏ context trước khi hỏi “Biến trong Python là gì?”.
- **PASS / FAIL.** PASS nếu chip, câu trả lời và citations cập nhật theo lựa chọn; câu hỏi cuối có thể trả lời GENERAL. FAIL nếu vẫn quy câu hỏi vào SQL hoặc dùng context đã bỏ.

### M04 · Operator goal đến proposal — P1

- **Mục tiêu, điều kiện và quyền.** Kiểm search/read và proposal đúng mục tiêu. Cần LIVE Operator PUBLIC. Giữ Apply OFF.
- **URL, input và thao tác.** Mở [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks), nhập “Tôi mới bắt đầu, muốn học SQL để phân tích dữ liệu bán hàng. Đề xuất các Skill công khai phù hợp.” Chờ proposal và mở nguồn đối chiếu.
- **PASS / FAIL.** PASS nếu Skill IDs có thật, nội dung phù hợp và trạng thái dừng ở proposal. FAIL nếu bịa Skill, mục tiêu lệch hoặc UI báo đã lưu My Roadmap.

### M05 · Clarification giữ ràng buộc learner — P1

- **Mục tiêu, điều kiện và quyền.** Kiểm duy trì goal qua input. Cần LIVE Operator PUBLIC, Apply OFF.
- **URL, input và thao tác.** Mở [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks), nhập “Tôi muốn học lập trình backend nhưng chưa biết bắt đầu từ đâu”. Khi được hỏi, trả lời “Tôi mới bắt đầu, muốn học Node.js, mỗi tuần 5 giờ”.
- **PASS / FAIL.** PASS nếu hỏi đúng điều cần làm rõ và proposal giữ Node.js, trình độ mới và thời gian. FAIL nếu hỏi lại vô ích, tự đổi mục tiêu hoặc thực hiện action khi chưa confirm.

### M06 · CREATE và CLONE qua preview và receipt — P0

- **Evidence Development hiện tại.** Native CLONE qua My Roadmap đạt preview → confirm → receipt/readback → replay cùng command. [Bản sao SQL revision 1](http://localhost:3000/my-roadmaps/8d794189-835d-460a-8fbc-b15f7ba7153d). Exact CREATE qua Agent đã xác minh một Owner receipt và đúng 5 Item ở [lộ trình Node.js revision 1](http://localhost:3000/my-roadmaps/648263cd-dd3e-40ba-9075-db9ae9d7d598). Lượt PO chọn preview mới cần grant riêng.

- **Mục tiêu, điều kiện và quyền.** Kiểm native effect một lần. Cần grant riêng cho CREATE hoặc CLONE, fixture do lượt chạy sở hữu, exact learner confirmation và Owner contract đang enabled. LIVE chỉ cần nếu bước tạo proposal thật sự gọi provider.
- **URL, input và thao tác.** Dùng [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks) cho CREATE từ proposal SQL, hoặc [Companion](http://localhost:3000/my-roadmaps/operator) cho CLONE khi capability đó enabled. Kiểm target/source và revision trên preview. Xác nhận chính xác một lần bằng UI. Dùng [My Roadmaps](http://localhost:3000/my-roadmaps) để readback.
- **PASS / FAIL.** PASS nếu chưa confirm thì chưa ghi, sau confirm Owner receipt COMMITTED và readback đúng một roadmap/revision. Replay cùng command chỉ do người vận hành kiểm trong fixture scope. FAIL nếu ghi nhầm, ghi trùng hoặc success khi thiếu receipt/readback.

### M07 · APPEND và A5 edit — P1

- **Mục tiêu, điều kiện và quyền.** Kiểm thao tác đã được current contract hỗ trợ. Cần named grant, fixture và exact confirmation cho từng edit. **BLOCKED / không chạy với Operator profile hiện tại.**
- **URL, input và thao tác.** Khi đúng profile được phép, dùng [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks) yêu cầu thêm Skill SQL hoặc thực hiện một thao tác được phép như đổi tên roadmap fixture. Đọc và đối chiếu preview trước khi confirm. Chỉ thực hiện REMOVE_PLACEMENTS, REORDER hoặc archive nếu grant và contract đều cho phép.
- **PASS / FAIL.** PASS nếu chỉ thay đúng item/title/order đã xem trước, revision và receipt khớp. FAIL nếu sai target, sửa nội dung ngoài scope hoặc coi delete toàn roadmap là capability.

### M08 · History, reload và restart — P1

- **Mục tiêu, điều kiện và quyền.** Đọc persisted state. Student có thể thử reload ngay. Restart do người vận hành phối hợp trên phạm vi được phép.
- **URL, input và thao tác.** Mở [hội thoại SQL](http://localhost:3000/my-roadmaps/operator?conversation=d8cfa563-3d16-4420-8278-fbcbfadcf8cd) và [task lịch sử](http://localhost:3000/my-roadmaps/operator?view=tasks&task=c23798a2-7d95-8df5-89b9-036a87894bbc). Reload, đăng xuất và đăng nhập lại. Sau restart được kiểm soát, mở lại đúng URL.
- **PASS / FAIL.** PASS nếu giữ đúng history, ID và trạng thái, không tạo POST mới do reload. FAIL nếu mất result, sai actor hoặc tạo task/turn thay thế.

### M09 · UNKNOWN, lỗi provider và no replay — P0

- **Mục tiêu, điều kiện và quyền.** Kiểm readback uncertainty. Có thể đọc ngay bằng Student chủ sở hữu. Lượt fault/restart mới cần scope vận hành riêng.
- **URL, input và thao tác.** Mở [turn UNKNOWN đã lưu](http://localhost:3000/api/learning-companion/conversations/14ccb8fc-082c-4b5b-8424-1088ebc8cadb/turns/23666df9-fc61-4f70-a624-09c51e66f48a). Reload cùng URL. Dừng nếu provider mới trả 503/429 hoặc uncertainty.
- **PASS / FAIL.** PASS nếu cùng turn vẫn UNKNOWN và có thông báo an toàn ở UI. FAIL nếu xuất hiện success giả, replay, refund hoặc yêu cầu thay thế. Giữ request/attempt gốc để Senior đối chiếu.

### M10 · Session, authorization và stale/wrong target — P0

- **Mục tiêu, điều kiện và quyền.** Kiểm cùng actor và revision. Logout có thể thử ngay. Cross-actor cần hai Student fixtures và review stale confirm cần fixture/grant riêng.
- **URL, input và thao tác.** Đăng xuất rồi mở lại [task lịch sử](http://localhost:3000/my-roadmaps/operator?view=tasks&task=c23798a2-7d95-8df5-89b9-036a87894bbc). Nếu có fixture B được cấp, đăng nhập bằng B và mở deep link của fixture A. Với ca stale revision được cấp phép, thao tác trên hai tab của cùng fixture và thử confirm preview cũ sau khi revision đã thay đổi.
- **PASS / FAIL.** PASS nếu phiên rỗng/khác actor không thấy payload, preview cũ bị từ chối và Owner không sinh effect. FAIL nếu lộ dữ liệu, ghi nhầm hoặc vẫn cho confirm revision cũ.

### M11 · So sánh, chỉnh và lưu một lộ trình cá nhân — P1

- **Mục tiêu và dữ liệu.** Chọn mục tiêu khác với ca M04. Ví dụ, “Tôi đã dùng bảng tính và muốn phân tích doanh số bằng truy vấn lẫn mã, có sáu tuần” hoặc “Tôi biết JavaScript và muốn viết API cho một ứng dụng nhỏ, mỗi tuần năm giờ”. Dùng các Skill được phép trong phiên. Ghi lại vì sao từng lựa chọn phù hợp với mục tiêu và ràng buộc.
- **Xem và chọn.** Từ bản xem trước trong [Trợ lý AI](http://localhost:3000/my-roadmaps/operator?view=tasks), mở chi tiết từng Skill trong tab mới và đối chiếu nội dung gốc. Trong “Chỉnh sửa thủ công”, tìm một Skill khác, bỏ một Skill nếu phù hợp, rồi dùng nút lên/xuống để chọn thứ tự. Reload trước khi cập nhật preview. Tiêu đề và thứ tự đang chỉnh phải được giữ trong tab.
- **Tạo lại preview.** Bấm “Cập nhật bản xem trước”. Kiểm phiên bản mới, thứ tự nhóm Skill, phạm vi Item canonical, và các mục trùng chỉ xuất hiện theo quy tắc Owner. Reload lần nữa. Nếu muốn chỉnh bằng hội thoại, nhắn thêm ràng buộc sau khi cập nhật hoặc bỏ phần chỉnh tay, rồi đối chiếu phiên bản mới với lựa chọn cũ.
- **Xác nhận.** Khi grant đúng operation và bản xem trước cuối có hiệu lực, xác nhận trên UI. Mở My Roadmap qua kết quả, reload và đối chiếu nội dung với preview. Ghi PASS sau khi Owner xác nhận đúng một receipt và readback đúng revision. Ghi BLOCKED nếu grant chưa bind hoặc model/worker chưa trả về preview. Ghi FAIL nếu xuất hiện mục ngoài nguồn, mất chỉnh sửa, ghi trùng hoặc ghi trước xác nhận.
- **Thử mục tiêu khác.** Nếu đang giữ một preview chưa muốn lưu, chọn “Dừng yêu cầu” trong đúng task của phiên trước khi mở mục tiêu mới. Phiên cho phép một Operator task đang mở cùng lúc.
- **Giới hạn chỉnh sửa.** Trong CREATE, có thể đổi tên, thêm/bỏ và sắp xếp nhóm Skill. Chỉnh từng Item trong My Roadmap đã lưu theo native editor hoặc đúng operation A5 được cấp phép ở M07.
