# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: nextedu-simplification-policy.spec.ts >> Admin Foundation StudyGuide create, edit and reload retains its saved content
- Location: tests\e2e\nextedu-simplification-policy.spec.ts:419:5

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Biên tập FOUNDATION_D3BA663225 · v1', exact: true })
Expected: visible
Timeout: 30000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 30000ms
  - waiting for getByRole('heading', { name: 'Biên tập FOUNDATION_D3BA663225 · v1', exact: true })

```

```yaml
- alert
- status "Thông báo"
- link "NEXT Edu Logo NEXT Edu Admin":
  - /url: /
  - img "NEXT Edu Logo"
  - text: NEXT Edu Admin
- button "Mở menu quản trị"
- complementary "Điều hướng quản trị":
  - link "NEXT Edu Logo NEXT Edu Admin Bảng vận hành LMS":
    - /url: /
    - img "NEXT Edu Logo"
    - paragraph: NEXT Edu Admin
    - paragraph: Bảng vận hành LMS
  - navigation "Điều hướng quản trị":
    - paragraph: Tổng quan
    - link "Bảng điều khiển Chỉ số vận hành và việc cần xử lý":
      - /url: /admin
      - paragraph: Bảng điều khiển
      - paragraph: Chỉ số vận hành và việc cần xử lý
    - paragraph: Người dùng & Creator
    - link "Người dùng Vai trò, trạng thái, tài khoản":
      - /url: /admin/users
      - paragraph: Người dùng
      - paragraph: Vai trò, trạng thái, tài khoản
    - link "Đơn Creator Duyệt hồ sơ trở thành Creator":
      - /url: /admin/instructor-requests
      - paragraph: Đơn Creator
      - paragraph: Duyệt hồ sơ trở thành Creator
    - link "Hỗ trợ Ticket từ học viên và Creator":
      - /url: /admin/support
      - paragraph: Hỗ trợ
      - paragraph: Ticket từ học viên và Creator
    - paragraph: Nội dung học tập
    - link "Nội dung Theo dõi và ẩn nội dung khi cần":
      - /url: /admin/courses
      - paragraph: Nội dung
      - paragraph: Theo dõi và ẩn nội dung khi cần
    - link "Cập nhật công nghệ Biên tập learning opportunities":
      - /url: /admin/technology
      - paragraph: Cập nhật công nghệ
      - paragraph: Biên tập learning opportunities
    - link "Danh mục Nhóm chủ đề và thứ tự hiển thị":
      - /url: /admin/categories
      - paragraph: Danh mục
      - paragraph: Nhóm chủ đề và thứ tự hiển thị
    - link "Đánh giá Gắn cờ và xử lý review vi phạm":
      - /url: /admin/reviews
      - paragraph: Đánh giá
      - paragraph: Gắn cờ và xử lý review vi phạm
    - link "Learning path catalog Soạn, review và publish catalog học tập":
      - /url: /admin/learning-path-catalog
      - paragraph: Learning path catalog
      - paragraph: Soạn, review và publish catalog học tập
    - link "Learning foundation Taxonomy, path version và freshness":
      - /url: /admin/learning-foundation
      - paragraph: Learning foundation
      - paragraph: Taxonomy, path version và freshness
    - paragraph: Thanh toán & doanh thu
    - link "Doanh thu GMV, phí nền tảng, top khóa học":
      - /url: /admin/revenue
      - paragraph: Doanh thu
      - paragraph: GMV, phí nền tảng, top khóa học
    - link "Đơn hàng Vận hành order và lịch sử lifecycle bất biến":
      - /url: /admin/orders
      - paragraph: Đơn hàng
      - paragraph: Vận hành order và lịch sử lifecycle bất biến
    - paragraph: Vận hành hệ thống
    - link "Cấu hình Phí, payout, thanh toán, bảo mật":
      - /url: /admin/settings
      - paragraph: Cấu hình
      - paragraph: Phí, payout, thanh toán, bảo mật
    - link "Thông báo Lịch sử thông báo hệ thống":
      - /url: /admin/notifications
      - paragraph: Thông báo
      - paragraph: Lịch sử thông báo hệ thống
    - paragraph: Nhật ký & lỗi
    - link "Audit log Dấu vết thao tác nhạy cảm":
      - /url: /admin/audit-log
      - paragraph: Audit log
      - paragraph: Dấu vết thao tác nhạy cảm
    - link "DLQ Retry hoặc resolve sự kiện lỗi":
      - /url: /admin/dlq
      - paragraph: DLQ
      - paragraph: Retry hoặc resolve sự kiện lỗi
  - button "Thoát Admin"
  - text: "N"
  - paragraph: NexEdu Admin
  - paragraph: ADMIN
- main:
  - text: Khung năng lực & Lộ trình
  - heading "Nền tảng học tập" [level=1]
  - paragraph: Theo dõi taxonomy, mô tả hành vi, phiên bản lộ trình và ranh giới nội dung học viên đang tiếp cận.
  - text: NEXT Edu Foundation Nội dung nền tảng do NEXT Edu duy trì độc lập với Creator và Course. Admin có thể soạn draft, review nội bộ theo đúng revision, publish, sửa, rút và khôi phục.
  - button "Tạo nội dung Foundation"
  - heading "Technical StudyGuide persistence check" [level=2]
  - paragraph: FOUNDATION_D3BA663225 · 1 phiên bản · Owner NEXT Edu Foundation
  - button "Xuất canonical history"
  - text: v1 Bản nháp 1 unit · Verify StudyGuide editor create, edit and reload.
  - button "Sửa draft"
  - 'heading "Bổ sung Java Backend: ba bài truy cập dữ liệu" [level=2]'
  - paragraph: M6_BACKEND_DATA_ACCESS_CORRECTIONS · 2 phiên bản · Owner NEXT Edu Foundation
  - button "Tạo revision"
  - button "Xuất canonical history"
  - text: v2 Đã xuất bản 3 unit · Clarify that EXPLAIN ANALYZE actual rows are per-loop averages and multiply by loops when a node executes repeatedly.
  - button "Rút khỏi phục vụ"
  - text: v1 WITHDRAWN 3 unit · Add three source-backed lessons for common lookup, query-planning, and concurrent-write reasoning gaps; preserve all prior published pack versions.
  - button "Khôi phục thành draft"
  - paragraph: "Lý do rút: Withdraw the prior exact version after the reviewed replacement is published and both current learning paths pin the new version."
  - heading "Nền tảng Java Backend" [level=2]
  - paragraph: JAVA_BACKEND_FOUNDATION · 2 phiên bản · Owner NEXT Edu Foundation
  - button "Tạo revision"
  - button "Xuất canonical history"
  - text: "v2 Đã xuất bản 16 unit · Simplified Java Foundation v2: concise source-backed knowledge, formative retrieval, and bounded study prompts; no mastery or interview-pass claims."
  - button "Rút khỏi phục vụ"
  - text: v1 RETIRED 16 unit · Pre-M6 source-backed Java Backend core. Practice remains formative and grants no verified mastery.
  - button "Rút khỏi phục vụ"
  - button "Khôi phục thành draft"
  - 'heading "Nền tảng Web/API: đọc request, phản hồi và recovery" [level=2]'
  - paragraph: GOAL_PUBLIC_WEB_API_FOUNDATION · 6 phiên bản · Owner NEXT Edu Foundation
  - button "Tạo revision"
  - button "Xuất canonical history"
  - text: "v6 Đã xuất bản 4 unit · M2 correction: làm rõ O2 recovery theo status/contract; bổ sung nguồn O3 request ordering và O4 idempotency/Retry-After, timeout trước commit và key conflict. Giữ producer/practice/requirements và lịch sử; không regrade hoặc chuyển mastery."
  - button "Rút khỏi phục vụ"
  - text: v5 RETIRED 4 unit · Restored from v3 into v5; preserve old learner evidence and retain v4's O4 correction. When endpoint has no safe replay contract or documented reconciliation path, do not blindly retry; show the outcome as unknown and stop for safe reconciliation. Internal review checks this revision and deterministic answers.
  - button "Rút khỏi phục vụ"
  - button "Khôi phục thành draft"
  - text: "v4 RETIRED 4 unit · Sửa rõ recovery O4: khi endpoint không công bố contract idempotency hoặc cách đối soát trạng thái, không replay mutation mù; nêu outcome chưa biết và bước xử lý an toàn. History attempt trước giữ nguyên."
  - button "Rút khỏi phục vụ"
  - button "Khôi phục thành draft"
  - text: "v3 WITHDRAWN 4 unit · Rà soát lại nội dung O1–O4: làm rõ semantics retry theo RFC 9110 §9.2.2, giữ ví dụ và bài tự kiểm tra do NexEdu biên soạn, nguồn ngoài chỉ dùng để dẫn liên kết."
  - button "Khôi phục thành draft"
  - paragraph: "Lý do rút: v3 đã được thay bằng O4 correction ở v4; rút link cũ để không tiếp tục được chia sẻ như phiên bản hiện hành. Giữ history và chuyển learner sang v4."
  - text: v2 RETIRED 4 unit · Không có change summary
  - button "Rút khỏi phục vụ"
  - button "Khôi phục thành draft"
  - text: v1 RETIRED 3 unit · Không có change summary
  - button "Rút khỏi phục vụ"
  - button "Khôi phục thành draft"
  - heading "M3 Lifecycle Acceptance Fixture" [level=2]
  - paragraph: M3_LIFECYCLE_ACCEPTANCE · 3 phiên bản · Owner NEXT Edu Foundation
  - button "Xuất canonical history"
  - text: "v3 Bản nháp 4 unit · Restored from v1: M3 S4 correction acceptance: restore withdrawn v1 only as a new draft to verify immutable history without resurrecting content."
  - button "Sửa draft"
  - text: v2 WITHDRAWN 4 unit · M3-only correction to the test fixture description; O1–O4 unit content and requirements remain copied from v6.
  - button "Khôi phục thành draft"
  - paragraph: "Lý do rút: M3 S4 acceptance cleanup after explicit replacement adoption; preserve learner-pinned attempts and history unchanged."
  - text: v1 WITHDRAWN 4 unit · M3-only lifecycle fixture copied from supported v6; no canonical v6 source data is modified.
  - button "Khôi phục thành draft"
  - paragraph: "Lý do rút: M3 acceptance correction: fixture version 2 clarifies its test-only purpose; v1 history and evidence remain pinned to v1."
  - paragraph:
    - text: "Backup nguồn: tải canonical history sau khi publish, lưu JSON trong"
    - code: scripts/seed/foundation-recovery/
    - text: và đưa vào source control. Reseed sẽ khôi phục revision cùng IDs/history; snapshot không chứa learner answers.
  - text: Biên tập FOUNDATION_D3BA663225 · v1 Chỉnh sửa bản nháp tạo revision mới. Review nội bộ chỉ áp dụng cho đúng content hash và cần thực hiện lại sau khi sửa. Pack key
  - textbox "Pack key" [disabled]:
    - /placeholder: FOUNDATION_HTTP_REQUESTS
    - text: FOUNDATION_D3BA663225
  - text: Tiêu đề
  - textbox "Tiêu đề":
    - /placeholder: Nền tảng HTTP request/response
    - text: Technical StudyGuide persistence check
  - text: Mô tả
  - textbox "Mô tả":
    - /placeholder: Phạm vi kiến thức và lợi ích cho người học.
    - text: Development-only Foundation draft used to verify StudyGuide editor persistence.
  - text: Prerequisites
  - textbox "Prerequisites":
    - /placeholder: Mỗi dòng một kiến thức cần có hoặc được dạy trong path.
  - text: Change summary
  - textbox "Change summary":
    - /placeholder: Lý do và tác động learner của revision này.
    - text: Verify StudyGuide editor create, edit and reload.
  - heading "Nội dung kiến thức public" [level=2]
  - paragraph: Unit có thể xuất bản độc lập miễn phí; chỉ gắn Course khi nội dung thuộc một bài học cụ thể.
  - button "Thêm unit"
  - text: Nguồn tham khảo chung (tuỳ chọn)
  - button "Thêm nguồn"
  - text: Unit 1
  - button "Xóa unit 1"
  - text: Tiêu đề Unit
  - 'textbox "Ví dụ: Khi nào nên thử lại request?"': StudyGuide persistence boundary
  - text: Course liên kết (tuỳ chọn)
  - combobox "Course liên kết (tuỳ chọn)":
    - option "Không gắn Course — public độc lập" [selected]
  - paragraph: Nội dung không gắn Course vẫn được đọc miễn phí khi xuất bản.
  - group:
    - text: Ánh xạ kỹ thuật (Concept key bắt buộc) Unit key
    - textbox "Unit key":
      - /placeholder: HTTP_RETRY
      - text: UNIT_1
    - text: Thứ tự
    - spinbutton "Thứ tự": "0"
    - text: Concept key (bắt buộc)
    - textbox "Concept key (bắt buộc)":
      - /placeholder: http.retry
      - text: study-guide.persistence
    - paragraph: Dùng key ổn định, tối thiểu 2 ký tự để nối nội dung theo đúng chủ đề.
  - text: Nội dung chính
  - textbox "Giải thích ý chính và điều người đọc sẽ hiểu.": This technical scenario checks that Admin-authored StudyGuide content remains attached to the exact Foundation draft revision.
  - text: Cách hiểu cốt lõi
  - textbox "Mô hình tư duy giúp người đọc hiểu chủ đề.": Persist authored study material in the owner revision and confirm it through a fresh read after reload.
  - region "Hướng dẫn học tập cho unit 1":
    - paragraph: Hướng dẫn học tập
    - paragraph: Nội dung này được lưu cùng Unit. Để trống guide vẫn giữ nguyên mental model cũ.
    - button "Xóa hướng dẫn"
    - text: Ý chính cần nắm
    - textbox "Mỗi dòng một ý chính được giải thích trong bài": Reliable StudyGuide field survives an Admin draft reload. Use owner readback to validate saved content. Keep StudyGuide data in the versioned Unit. Reopen drafts before making the next edit.
    - text: Câu hỏi đào sâu
    - textbox "Mỗi dòng một câu hỏi giúp người học tự kiểm tra cách hiểu": Which read proves this guide belongs to the saved revision?
    - text: Vì sao số câu practice phù hợp
    - textbox "Giải thích khi bài có ít hơn 5 hoặc nhiều hơn 10 câu tự kiểm tra.": This small development draft omits quiz items because its purpose is to exercise StudyGuide persistence.
  - region "Ví dụ có lời giải cho unit 1":
    - paragraph: Ví dụ có lời giải
    - paragraph: Nêu đầu vào, kết quả mong đợi và lý do để người học đối chiếu từng bước.
    - text: Đầu vào
    - textbox "Request, trạng thái hoặc đoạn code mẫu"
    - text: Kết quả mong đợi
    - textbox "Output hoặc trạng thái đúng"
    - text: Giải thích lời giải
    - textbox "Giải thích vì sao kết quả đó đúng và giới hạn của nó."
  - region "Bài tự kiểm tra cho unit 1":
    - paragraph: Bài tự kiểm tra xác định
    - paragraph: Đáp án và lời giải được giữ cùng revision để runtime chấm nhất quán.
    - button "Thêm bài"
    - paragraph: Chưa có practice. Foundation cần ít nhất một bài tự kiểm tra cho mỗi unit.
  - text: Ví dụ
  - textbox "Mỗi dòng một ví dụ": A draft saved through the Admin editor can be reopened with its StudyGuide intact.
  - text: Phản ví dụ
  - textbox "Mỗi dòng một trường hợp không áp dụng": Do not treat a local editor state as persisted content.
  - text: Hiểu lầm thường gặp
  - textbox "Mỗi dòng một hiểu lầm": Seeing a field before navigation does not prove it was saved.
  - text: Đánh đổi
  - textbox "Mỗi dòng một đánh đổi": An owner readback verifies persistence at the cost of one reload.
  - text: Cách tự kiểm tra
  - textbox "Mỗi dòng một câu hỏi/cách kiểm tra": Reopen the saved revision and compare its authored fields.
  - text: Nên học trước (tuỳ chọn)
  - paragraph: Thêm Unit khác để tạo thứ tự học.
  - group: Thêm bằng chứng học tập (tuỳ chọn)
  - paragraph: Nguồn cho Unit
  - button "Thêm nguồn"
  - textbox "Tên nguồn": NexEdu StudyGuide persistence fixture
  - textbox "URI nguồn":
    - /placeholder: https://...
    - text: https://example.org/nexedu-studyguide-persistence
  - textbox "Version nguồn":
    - /placeholder: Version
    - text: development-fixture-v1
  - text: Ngày review nguồn
  - textbox "Ngày review nguồn": 2026-10-08T17:33
  - button "Xóa source reference"
  - textbox "Vị trí đối chiếu trong nguồn":
    - /placeholder: Mục hoặc đoạn đối chiếu
  - text: Cơ sở sử dụng
  - combobox "Cơ sở sử dụng":
    - option "Chọn cơ sở sử dụng" [selected]
    - option "Chỉ dẫn liên kết"
    - option "Được cấp phép tái sử dụng"
    - option "Có chấp thuận bằng văn bản"
    - option "Nội dung nguyên gốc do Creator tạo"
    - option "Nội dung NEXT Edu tự biên soạn"
    - option "Chưa xác minh"
  - text: Ghi nhận nguồn/quyền dùng
  - textbox "Ghi nhận nguồn và cơ sở sử dụng":
    - /placeholder: "Ví dụ: NEXT Edu tự biên soạn; nguồn ngoài chỉ được liên kết."
  - text: Nội dung được rà soát lúc
  - textbox "Nội dung được rà soát lúc": 2026-10-08T17:33
  - text: Thời gian đọc ước tính (phút)
  - spinbutton "Thời gian đọc ước tính (phút)": "15"
  - group: Thêm outcome và bằng chứng đánh giá (tuỳ chọn)
  - button "Lưu draft"
  - button "Review nội bộ"
  - button "Publish version" [disabled]
  - button "Đóng editor"
  - paragraph: Chưa có internal review trên nội dung đã lưu.
  - text: Review note
  - textbox "Review note": Đã đối chiếu nội dung, ví dụ, đáp án và cơ sở sử dụng nguồn trên revision này.
  - text: Khung kỹ năng đã công bố NexEdu competency framework · v1 · 3 kỹ năng
  - group: Web foundations nexedu.web-foundations
  - group: Application boundaries nexedu.application-boundaries
  - group: Data reasoning nexedu.data-reasoning
  - paragraph: "Quan hệ: nexedu.application-boundaries REQUIRES nexedu.web-foundations"
  - text: Phiên bản lộ trình học Chỉ hiển thị lộ trình đã ghim framework và phiên bản khóa học.
  - paragraph: Nền tảng phát triển web
  - text: v1
  - paragraph: FOUNDATION · framework v1 · 1 bài học
  - paragraph: "HTML/CSS: Xây dựng website đầu tiên (PUBLISHED)"
  - paragraph: Ôn phỏng vấn backend
  - text: v1
  - paragraph: INTERVIEW · framework v1 · 1 bài học
  - paragraph: "Node/Express: Xây dựng REST API (PUBLISHED)"
  - paragraph: Cập nhật công nghệ frontend
  - text: v1
  - paragraph: TECHNOLOGY_UPDATE · framework v1 · 1 bài học
  - paragraph: "React Hooks: State, Effect và dữ liệu (PUBLISHED)"
  - text: Gói học tập theo mục tiêu (Goal Learning Packs) Phiên bản gói là vùng chứa nội dung cho mục tiêu học tập; việc xuất bản không làm thay đổi lộ trình hoặc tiến độ của người học. Trạng thái sẵn sàng kiểm tra cấu trúc và mapping, không xác nhận độ chính xác, quyền sử dụng hoặc review chuyên môn của nội dung.
  - paragraph: "Worked example: join không nhân đôi báo cáo"
  - paragraph: DEMO_SQL_JOIN_REPORT · Dữ liệu demo phát triển NexEdu. Ví dụ SQL tùy chọn về grain, cardinality và aggregate; không trở thành prerequisite.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · FOUNDATION · 1 bài · Đã xuất bản
  - paragraph: Đọc Network trace theo từng lớp
  - paragraph: DEMO_HTTP_NETWORK_TRACE · Dữ liệu demo phát triển NexEdu. Ví dụ tự luyện tách request, response, parser và state; không phải Network Observatory.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · FOUNDATION · 1 bài · Đã xuất bản
  - paragraph: Debug request race bằng trace nhỏ
  - paragraph: DEMO_WEB_REQUEST_RACE · Dữ liệu demo phát triển NexEdu. Worked example về response đến sai thứ tự và state giao diện hiện hành.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · FOUNDATION · 1 bài · Đã xuất bản
  - paragraph: "Khi POST timeout: trạng thái nào đã biết?"
  - paragraph: DEMO_HTTP_OUTCOME_UNCERTAINTY · Dữ liệu demo phát triển NexEdu. Bài đọc độc lập về kết quả chưa xác định sau mutation; không phải điều kiện hoặc bằng chứng mastery.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · FOUNDATION · 1 bài · Đã xuất bản
  - paragraph: E2E S2 · Private idempotency contribution draft
  - paragraph: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_B67D811E · Private technical draft for validating Creator contribution metadata persistence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: E2E S2 · Private idempotency contribution draft
  - paragraph: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_32C2B47B · Private technical draft for validating Creator contribution metadata persistence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: E2E S2 · Private idempotency contribution draft
  - paragraph: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_B511ECF9 · Private technical draft for validating Creator contribution metadata persistence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: Comment đã gửi hay chưa? Đọc outcome trước khi retry
  - paragraph: "CREATOR_MUTATION_OUTCOME_COMPANION · Ví dụ bổ sung miễn phí cho Foundation O4: giữ bản nháp comment và chọn recovery khi phản hồi POST bị mất. Không thêm coverage, không Course/enrollment/producer, không mastery hoặc evidence equivalence."
  - text: 1 phiên bản
  - paragraph: v1
  - text: · FOUNDATION · 1 bài · Đã xuất bản
  - paragraph: "Request race / cancel-retry-recovery: giải thích bổ sung O3/O4"
  - paragraph: NEXEDU_REQUEST_RACE_RECOVERY_COMPANION · NexEdu companion explanation miễn phí cho Foundation O3/O4, phạm vi Web/JavaScript/HTTP. Chờ human editorial review; không Course prerequisite hoặc mastery/evidence equivalence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · FOUNDATION · 1 bài · Đã xuất bản
  - paragraph: E2E S2 · Private idempotency contribution draft
  - paragraph: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_A0821235 · Private technical draft for validating Creator contribution metadata persistence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: E2E S2 · Private idempotency contribution draft
  - paragraph: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_09501B6E · Private technical draft for validating Creator contribution metadata persistence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: E2E S2 · Private idempotency contribution draft
  - paragraph: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_98174A4B · Private technical draft for validating Creator contribution metadata persistence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: E2E S2 · Private idempotency contribution draft
  - paragraph: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_F4D6BB8B · Private technical draft for validating Creator contribution metadata persistence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: E2E S2 · Private idempotency contribution draft
  - paragraph: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_660FB4A7 · Private technical draft for validating Creator contribution metadata persistence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: E2E S2 · Private idempotency contribution draft
  - paragraph: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_AE104A87 · Private technical draft for validating Creator contribution metadata persistence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: E2E S2 · Private idempotency contribution draft
  - paragraph: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_EC12706D · Private technical draft for validating Creator contribution metadata persistence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: E2E S2 · Private idempotency contribution draft
  - paragraph: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_01924E54 · Private technical draft for validating Creator contribution metadata persistence.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: "M4 technical draft: request race"
  - paragraph: M4_PUBLIC_ONLY_TECHNICAL_DRAFT · Technical contract rehearsal; not editorial acceptance.
  - text: 1 phiên bản
  - paragraph: v1
  - text: · FOUNDATION · 0 bài · Bản nháp
  - button "Review baseline nguồn công khai"
  - button "Xuất bản"
  - paragraph: Frontend async state và recovery
  - paragraph: GOAL_FRONTEND_ASYNC_RECOVERY · Xử lý request race, cancellation, lỗi network và retry mà không làm mất input hoặc ghi response stale.
  - text: 3 phiên bản
  - paragraph: v3
  - text: · TECHNOLOGY_UPDATE · 3 bài · Đã xuất bản
  - paragraph: v2
  - text: · TECHNOLOGY_UPDATE · 3 bài · RETIRED
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 3 bài · RETIRED
  - paragraph: SQL query reasoning, indexes và transaction basics
  - paragraph: GOAL_SQL_QUERY_REASONING · Đọc query shape, đánh giá index bằng evidence và chọn transaction boundary có thể kiểm chứng.
  - text: 3 phiên bản
  - paragraph: v3
  - text: · FOUNDATION · 3 bài · Đã xuất bản
  - paragraph: v2
  - text: · FOUNDATION · 3 bài · RETIRED
  - paragraph: v1
  - text: · FOUNDATION · 3 bài · RETIRED
  - paragraph: Authentication, session và authorization boundaries
  - paragraph: GOAL_AUTH_SESSION_BOUNDARIES · Phân biệt identity, session, permission và resource ownership để thiết kế access flow có recovery.
  - text: 3 phiên bản
  - paragraph: v3
  - text: · FOUNDATION · 3 bài · Đã xuất bản
  - paragraph: v2
  - text: · FOUNDATION · 3 bài · RETIRED
  - paragraph: v1
  - text: · FOUNDATION · 3 bài · RETIRED
  - paragraph: Backend retry, idempotency và error reasoning
  - paragraph: GOAL_BACKEND_RETRY_REASONING · Phân loại failure, thiết kế boundary cho side effect và kiểm chứng retry bằng evidence quan sát được.
  - text: 3 phiên bản
  - paragraph: v3
  - text: · FOUNDATION · 3 bài · Đã xuất bản
  - paragraph: v2
  - text: · FOUNDATION · 3 bài · RETIRED
  - paragraph: v1
  - text: · FOUNDATION · 3 bài · RETIRED
  - paragraph: Cập nhật công nghệ frontend
  - paragraph: nexedu-canonical-pack-technology-update · Goal pack TECHNOLOGY_UPDATE dành cho development journey.
  - text: 2 phiên bản
  - paragraph: v2
  - text: · TECHNOLOGY_UPDATE · 1 bài · Đã xuất bản
  - paragraph: v1
  - text: · TECHNOLOGY_UPDATE · 1 bài · RETIRED
  - paragraph: Ôn phỏng vấn backend
  - paragraph: nexedu-canonical-pack-interview · Goal pack INTERVIEW dành cho development journey.
  - text: 2 phiên bản
  - paragraph: v2
  - text: · INTERVIEW · 1 bài · Đã xuất bản
  - paragraph: v1
  - text: · INTERVIEW · 1 bài · RETIRED
  - paragraph: Nền tảng phát triển web
  - paragraph: nexedu-canonical-pack-foundation · Goal pack FOUNDATION dành cho development journey.
  - text: 2 phiên bản
  - paragraph: v3
  - text: · FOUNDATION · 1 bài · Đã xuất bản
  - paragraph: v1
  - text: · FOUNDATION · 1 bài · RETIRED
  - paragraph: Xử lý an toàn khi request bị timeout
  - paragraph: P2_CREATOR_PUBLIC_HTTP_RETRY · Cách phân biệt lỗi kết nối với kết quả nghiệp vụ chưa rõ, rồi quyết định có nên thử lại request hay không.
  - text: 3 phiên bản
  - paragraph: v3
  - text: · FOUNDATION · 1 bài · Đã xuất bản
  - paragraph: v2
  - text: · FOUNDATION · 1 bài · RETIRED
  - paragraph: v1
  - text: · FOUNDATION · 1 bài · RETIRED
```

# Test source

```ts
  398 | 
  399 |     const ownerPath = await api<any>(request, learner, 'get', `/learning/api/goal-plans/${plan.id}/personal-path`);
  400 |     expect(ownerPath.response.status()).toBe(200);
  401 |     const nextItem = ownerPath.body.data.items.find((item: any) => item.itemId === ownerPath.body.data.nextAction.itemId);
  402 |     expect(nextItem?.kind).toBe('KNOWLEDGE');
  403 | 
  404 |     await page.goto(route(2));
  405 |     await expect(page.getByText(/Đã lưu lần gần nhất.*bản 1/)).toBeVisible();
  406 |     await expect(page.getByRole('heading', { name: 'Bước tiếp theo trong lộ trình đã lưu', exact: true })).toBeVisible();
  407 |     await expect(page.getByRole('heading', { name: 'Tiếp tục khám phá', exact: true })).toHaveCount(0);
  408 |     await expect(page.getByRole('heading', { name: 'Thử kiểm chứng rồi chọn bước tiếp theo', exact: true })).toHaveCount(0);
  409 |     const nextLinkName = nextItem.unitId === unitId ? 'Đọc lại Unit trong lộ trình' : 'Mở Unit tiếp theo';
  410 |     const nextLink = page.getByRole('link', { name: nextLinkName, exact: true });
  411 |     await expect(nextLink).toHaveAttribute('href', new RegExp(`${nextItem.unitId}.*goalPlanId=${plan.id}.*personalPathRevision=2`));
  412 |     await expect(page.getByRole('link', { name: 'Chọn phần tiếp theo', exact: true })).toHaveAttribute('href', '/dashboard?resume=goal');
  413 |   } finally {
  414 |     await page.context().clearCookies();
  415 |     await cleanupIdentity(learner);
  416 |   }
  417 | });
  418 | 
  419 | test('Admin Foundation StudyGuide create, edit and reload retains its saved content', async ({ page }) => {
  420 |   test.setTimeout(120_000);
  421 |   page.setDefaultTimeout(8_000);
  422 |   page.setDefaultNavigationTimeout(15_000);
  423 |   let packKey: string | undefined;
  424 |   let courseDb: Awaited<ReturnType<typeof ownerDb>> | undefined;
  425 |   try {
  426 |     await page.goto('/login');
  427 |     await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
  428 |     await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  429 |     await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  430 |     await page.waitForURL(url => url.pathname.startsWith('/admin'), { timeout: 60_000 });
  431 | 
  432 |     await page.setViewportSize({ width: 390, height: 844 });
  433 |     await page.goto('/admin/learning-foundation');
  434 |     await expect(page.getByRole('heading', { name: 'Nền tảng học tập', exact: true })).toBeVisible();
  435 |     await page.getByRole('button', { name: 'Tạo nội dung Foundation', exact: true }).click();
  436 |     packKey = await page.getByLabel('Pack key', { exact: true }).inputValue();
  437 |     expect(packKey).toMatch(/^FOUNDATION_[A-F0-9]{10}$/);
  438 |     courseDb = await ownerDb('course');
  439 |     const readStoredCoreIdeas = async () => {
  440 |       const result = await courseDb!.query<{ coreIdeas: string[] | null }>(
  441 |         `SELECT u.study_guide -> 'coreIdeas' AS "coreIdeas"
  442 |          FROM learning_units u
  443 |          JOIN goal_learning_pack_versions v ON v.id = u.pack_version_id
  444 |          JOIN goal_learning_packs p ON p.id = v.pack_id
  445 |          WHERE p.key = $1
  446 |          LIMIT 1`,
  447 |         [packKey],
  448 |       );
  449 |       return result.rows[0]?.coreIdeas ?? null;
  450 |     };
  451 |     const title = 'Technical StudyGuide persistence check';
  452 |     await page.getByLabel('Tiêu đề', { exact: true }).fill(title);
  453 |     await page.getByLabel('Mô tả', { exact: true }).fill('Development-only Foundation draft used to verify StudyGuide editor persistence.');
  454 |     await page.getByRole('textbox', { name: 'Change summary', exact: true }).fill('Verify StudyGuide editor create, edit and reload.');
  455 |     await page.getByRole('button', { name: 'Thêm unit', exact: true }).click();
  456 |     await expect(page.getByPlaceholder('Ví dụ: Khi nào nên thử lại request?')).toBeVisible({ timeout: 5_000 });
  457 | 
  458 |     await page.getByPlaceholder('Ví dụ: Khi nào nên thử lại request?').fill('StudyGuide persistence boundary');
  459 |     await page.getByRole('button', { name: 'Lưu draft', exact: true }).focus();
  460 |     await page.keyboard.press('Enter');
  461 |     await expect(page.getByText('Unit 1: mở Ánh xạ kỹ thuật và nhập Concept key (ít nhất 2 ký tự).', { exact: true })).toBeVisible();
  462 |     const conceptKey = page.getByLabel('Concept key (bắt buộc)', { exact: true });
  463 |     await expect(conceptKey).toBeFocused();
  464 |     await page.keyboard.type('study-guide.persistence');
  465 |     await expect(conceptKey).toHaveValue('study-guide.persistence');
  466 |     await page.getByPlaceholder('Giải thích ý chính và điều người đọc sẽ hiểu.').fill('This technical scenario checks that Admin-authored StudyGuide content remains attached to the exact Foundation draft revision.');
  467 |     await page.getByPlaceholder('Mô hình tư duy giúp người đọc hiểu chủ đề.').fill('Persist authored study material in the owner revision and confirm it through a fresh read after reload.');
  468 |     await page.getByPlaceholder('Mỗi dòng một ví dụ').fill('A draft saved through the Admin editor can be reopened with its StudyGuide intact.');
  469 |     await page.getByPlaceholder('Mỗi dòng một trường hợp không áp dụng').fill('Do not treat a local editor state as persisted content.');
  470 |     await page.getByPlaceholder('Mỗi dòng một hiểu lầm').fill('Seeing a field before navigation does not prove it was saved.');
  471 |     await page.getByPlaceholder('Mỗi dòng một đánh đổi').fill('An owner readback verifies persistence at the cost of one reload.');
  472 |     await page.getByPlaceholder('Mỗi dòng một câu hỏi/cách kiểm tra').fill('Reopen the saved revision and compare its authored fields.');
  473 |     const guideRegion = page.getByRole('region', { name: 'Hướng dẫn học tập cho unit 1' });
  474 |     await guideRegion.getByRole('button', { name: 'Tạo hướng dẫn', exact: true }).click();
  475 |     const originalCoreIdeas = 'Reliable StudyGuide field survives an Admin draft reload.';
  476 |     await page.getByPlaceholder('Mỗi dòng một ý chính được giải thích trong bài').fill([
  477 |       originalCoreIdeas,
  478 |       'Use owner readback to validate saved content.',
  479 |       'Keep StudyGuide data in the versioned Unit.',
  480 |       'Reopen drafts before making the next edit.',
  481 |     ].join('\n'));
  482 |     await page.getByPlaceholder('Mỗi dòng một câu hỏi giúp người học tự kiểm tra cách hiểu').fill('Which read proves this guide belongs to the saved revision?');
  483 |     await page.getByPlaceholder('Giải thích khi bài có ít hơn 5 hoặc nhiều hơn 10 câu tự kiểm tra.').fill('This small development draft omits quiz items because its purpose is to exercise StudyGuide persistence.');
  484 |     await page.getByRole('button', { name: 'Thêm nguồn', exact: true }).last().click();
  485 |     await page.getByLabel('Tên nguồn', { exact: true }).last().fill('NexEdu StudyGuide persistence fixture');
  486 |     await page.getByLabel('URI nguồn', { exact: true }).last().fill('https://example.org/nexedu-studyguide-persistence');
  487 |     await page.getByLabel('Version nguồn', { exact: true }).last().fill('development-fixture-v1');
  488 | 
  489 |     const mainWidth = await page.locator('main').evaluate(element => ({ clientWidth: element.clientWidth, scrollWidth: element.scrollWidth }));
  490 |     expect(mainWidth.scrollWidth).toBeLessThanOrEqual(mainWidth.clientWidth);
  491 |     const accessibility = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  492 |     expect(accessibility.violations
  493 |       .filter(violation => violation.impact === 'serious' || violation.impact === 'critical')
  494 |       .map(violation => ({ id: violation.id, impact: violation.impact, targets: violation.nodes.map(node => ({ target: node.target, failureSummary: node.failureSummary })) })))
  495 |       .toEqual([]);
  496 | 
  497 |     await page.getByRole('button', { name: 'Lưu draft', exact: true }).click();
> 498 |     await expect(page.getByRole('heading', { name: `Biên tập ${packKey} · v1`, exact: true })).toBeVisible({ timeout: 30_000 });
      |                                                                                                ^ Error: expect(locator).toBeVisible() failed
  499 |     await expect.poll(readStoredCoreIdeas, { timeout: 30_000, intervals: [500, 1_000, 2_000] }).toEqual([
  500 |       originalCoreIdeas,
  501 |       'Use owner readback to validate saved content.',
  502 |       'Keep StudyGuide data in the versioned Unit.',
  503 |       'Reopen drafts before making the next edit.',
  504 |     ]);
  505 | 
  506 |     await page.reload();
  507 |     const packRow = page.locator('section').filter({ hasText: `${packKey} · 1 phiên bản · Owner NEXT Edu Foundation` });
  508 |     await expect(packRow.getByRole('button', { name: 'Sửa draft', exact: true })).toBeVisible();
  509 |     await packRow.getByRole('button', { name: 'Sửa draft', exact: true }).click();
  510 |     const persistedCoreIdeas = page.getByPlaceholder('Mỗi dòng một ý chính được giải thích trong bài');
  511 |     await expect(persistedCoreIdeas).toHaveValue(new RegExp(originalCoreIdeas));
  512 |     const updatedCoreIdea = 'Edited StudyGuide field survives a second owner readback.';
  513 |     await persistedCoreIdeas.fill([
  514 |       updatedCoreIdea,
  515 |       'Use owner readback to validate saved content.',
  516 |       'Keep StudyGuide data in the versioned Unit.',
  517 |       'Reopen drafts before making the next edit.',
  518 |     ].join('\n'));
  519 |     await page.getByRole('button', { name: 'Lưu draft', exact: true }).click();
  520 |     await expect.poll(readStoredCoreIdeas, { timeout: 30_000, intervals: [500, 1_000, 2_000] }).toEqual([
  521 |       updatedCoreIdea,
  522 |       'Use owner readback to validate saved content.',
  523 |       'Keep StudyGuide data in the versioned Unit.',
  524 |       'Reopen drafts before making the next edit.',
  525 |     ]);
  526 |     await page.reload();
  527 |     const updatedPackRow = page.locator('section').filter({ hasText: `${packKey} · 1 phiên bản · Owner NEXT Edu Foundation` });
  528 |     await updatedPackRow.getByRole('button', { name: 'Sửa draft', exact: true }).click();
  529 |     await expect(page.getByPlaceholder('Mỗi dòng một ý chính được giải thích trong bài')).toHaveValue(new RegExp(updatedCoreIdea));
  530 |   } finally {
  531 |     if (packKey) {
  532 |       const course = courseDb ?? await ownerDb('course');
  533 |       try {
  534 |         const versions = await course.query<{ id: string; packId: string; status: string }>(
  535 |           'SELECT v.id, v.pack_id AS "packId", v.status FROM goal_learning_pack_versions v JOIN goal_learning_packs p ON p.id = v.pack_id WHERE p.key = $1',
  536 |           [packKey],
  537 |         );
  538 |         for (const version of versions.rows) {
  539 |           await course.query('DELETE FROM goal_learning_pack_versions WHERE id = $1 AND pack_id = $2 AND status = \'DRAFT\'', [version.id, version.packId]);
  540 |         }
  541 |         await course.query('DELETE FROM goal_learning_packs p WHERE p.key = $1 AND NOT EXISTS (SELECT 1 FROM goal_learning_pack_versions v WHERE v.pack_id = p.id)', [packKey]);
  542 |       } finally {
  543 |         await course.end();
  544 |         courseDb = undefined;
  545 |       }
  546 |     } else if (courseDb) {
  547 |       await courseDb.end();
  548 |     }
  549 |     await page.context().clearCookies();
  550 |   }
  551 | });
  552 | 
  553 | test('A10-A12 NONE support stays separate from voluntary Community and safe-off paid access', async ({ request }) => {
  554 |   test.setTimeout(120_000);
  555 |   const data = fixture();
  556 |   const learner = await registerLearner(request, 'support-policy');
  557 |   let enrollmentId: string | undefined;
  558 |   let communityThreadId: string | undefined;
  559 |   try {
  560 |     const freeCourse = await request.get(`${gateway}/course/api/courses/${encodeURIComponent(data.courses.free.slug)}`);
  561 |     expect(freeCourse.status()).toBe(200);
  562 |     const free = (await freeCourse.json()).data;
  563 |     expect(free.activeVersionId).toBe(data.courses.free.versionId);
  564 |     expect(free.creatorContent.support.mode).toBe('NONE');
  565 |     expect(free.completionPolicy.completionMode).toBe('CONTENT_ONLY');
  566 |     expect(free.completionPolicy.requiredAssessmentKeys).toEqual([]);
  567 | 
  568 |     const enrolled = await api<null>(request, learner, 'post', `/learning/api/courses/${data.courses.free.id}/enroll`);
  569 |     expect(enrolled.response.status()).toBe(201);
  570 |     const enrollmentStatus = await api<any>(request, learner, 'get', `/learning/api/courses/${data.courses.free.id}/enrollment-status`);
  571 |     expect(enrollmentStatus.response.status()).toBe(200);
  572 |     expect(enrollmentStatus.body.data).toMatchObject({ status: 'ACTIVE', enrolled: true, courseVersionId: data.courses.free.versionId });
  573 |     const learning = await ownerDb('learning');
  574 |     try {
  575 |       const created = await learning.query(
  576 |         'SELECT id, course_version_id FROM enrollments WHERE user_id = $1 AND course_id = $2',
  577 |         [learner.id, data.courses.free.id],
  578 |       );
  579 |       expect(created.rowCount).toBe(1);
  580 |       expect(created.rows[0].course_version_id).toBe(data.courses.free.versionId);
  581 |       enrollmentId = created.rows[0].id;
  582 |     } finally {
  583 |       await learning.end();
  584 |     }
  585 | 
  586 |     const qna = await api<any>(request, learner, 'post', `/learning/api/courses/${data.courses.free.id}/qa`, {
  587 |       title: `Policy gate ${learner.id}`, content: 'Direct Course Q&A must honor the pinned NONE support contract.', lessonId: data.courses.free.lessonId,
  588 |     });
  589 |     expect(qna.response.status()).toBe(403);
  590 |     const qnaList = await api<any[]>(request, learner, 'get', `/learning/api/courses/${data.courses.free.id}/qa`);
  591 |     expect(qnaList.response.status()).toBe(200);
  592 |     expect(qnaList.body.data.some((question: any) => question.title === `Policy gate ${learner.id}`)).toBe(false);
  593 | 
  594 |     const voluntary = await api<any>(request, learner, 'post', '/learning/api/community/threads', {
  595 |       title: `Voluntary Community ${learner.id}`, content: 'Public peer discussion remains available outside Course support.',
  596 |       kind: 'DISCUSSION', topicKey: 'java', tags: [], contextType: null, contextId: null,
  597 |     });
  598 |     expect(voluntary.response.status()).toBe(201);
```