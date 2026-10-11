# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: nextedu-simplification-policy.spec.ts >> Admin Foundation StudyGuide create, edit and reload retains its saved content
- Location: tests\e2e\nextedu-simplification-policy.spec.ts:419:5

# Error details

```
Error: expect(received).toEqual(expected) // deep equality

- Expected  -  1
+ Received  + 23

- Array []
+ Array [
+   Object {
+     "id": "color-contrast",
+     "impact": "serious",
+     "targets": Array [
+       Array [
+         ".bg-background\\/35.border-border\\/60.space-y-3:nth-child(11) > .justify-between.gap-3.flex > .hover\\:bg-primary\\/10.h-9[type=\"button\"]",
+       ],
+     ],
+   },
+   Object {
+     "id": "label",
+     "impact": "critical",
+     "targets": Array [
+       Array [
+         ".space-y-1\\.5:nth-child(1) > input[type=\"datetime-local\"][value=\"2026-10-08T17:30\"]",
+       ],
+       Array [
+         "input[min=\"1\"]",
+       ],
+     ],
+   },
+ ]
```

# Page snapshot

```yaml
- generic [ref=f1e1]:
  - button "Open Next.js Dev Tools" [ref=f1e7] [cursor=pointer]
  - alert [ref=f1e11]
  - status "Thông báo"
  - generic [ref=f1e12]:
    - generic [ref=f1e13]:
      - link "NEXT Edu Logo NEXT Edu Admin" [ref=f1e14] [cursor=pointer]:
        - /url: /
        - img "NEXT Edu Logo" [ref=f1e15]
        - generic [ref=f1e16]: NEXT Edu Admin
      - button "Mở menu quản trị" [ref=f1e17]
    - complementary "Điều hướng quản trị" [ref=f1e18]:
      - generic [ref=f1e19]:
        - link [ref=f1e20] [cursor=pointer]:
          - /url: /
          - img "NEXT Edu Logo" [ref=f1e21]
          - generic [ref=f1e22]:
            - paragraph [ref=f1e23]: NEXT Edu Admin
            - paragraph [ref=f1e24]: Bảng vận hành LMS
        - navigation "Điều hướng quản trị" [ref=f1e25]:
          - generic [ref=f1e26]:
            - paragraph [ref=f1e27]: Tổng quan
            - link [ref=f1e28] [cursor=pointer]:
              - /url: /admin
              - generic [ref=f1e35]:
                - paragraph [ref=f1e36]: Bảng điều khiển
                - paragraph [ref=f1e37]: Chỉ số vận hành và việc cần xử lý
          - generic [ref=f1e38]:
            - paragraph [ref=f1e39]: Người dùng & Creator
            - link [ref=f1e40] [cursor=pointer]:
              - /url: /admin/users
              - generic [ref=f1e47]:
                - paragraph [ref=f1e48]: Người dùng
                - paragraph [ref=f1e49]: Vai trò, trạng thái, tài khoản
            - link [ref=f1e50] [cursor=pointer]:
              - /url: /admin/instructor-requests
              - generic [ref=f1e55]:
                - paragraph [ref=f1e56]: Đơn Creator
                - paragraph [ref=f1e57]: Duyệt hồ sơ trở thành Creator
            - link [ref=f1e58] [cursor=pointer]:
              - /url: /admin/support
              - generic [ref=f1e62]:
                - paragraph [ref=f1e63]: Hỗ trợ
                - paragraph [ref=f1e64]: Ticket từ học viên và Creator
          - generic [ref=f1e65]:
            - paragraph [ref=f1e66]: Nội dung học tập
            - link [ref=f1e67] [cursor=pointer]:
              - /url: /admin/courses
              - generic [ref=f1e71]:
                - paragraph [ref=f1e72]: Nội dung
                - paragraph [ref=f1e73]: Theo dõi và ẩn nội dung khi cần
            - link [ref=f1e74] [cursor=pointer]:
              - /url: /admin/technology
              - generic [ref=f1e79]:
                - paragraph [ref=f1e80]: Cập nhật công nghệ
                - paragraph [ref=f1e81]: Biên tập learning opportunities
            - link [ref=f1e82] [cursor=pointer]:
              - /url: /admin/categories
              - generic [ref=f1e88]:
                - paragraph [ref=f1e89]: Danh mục
                - paragraph [ref=f1e90]: Nhóm chủ đề và thứ tự hiển thị
            - link [ref=f1e91] [cursor=pointer]:
              - /url: /admin/reviews
              - generic [ref=f1e95]:
                - paragraph [ref=f1e96]: Đánh giá
                - paragraph [ref=f1e97]: Gắn cờ và xử lý review vi phạm
            - link [ref=f1e98] [cursor=pointer]:
              - /url: /admin/learning-path-catalog
              - generic [ref=f1e102]:
                - paragraph [ref=f1e103]: Learning path catalog
                - paragraph [ref=f1e104]: Soạn, review và publish catalog học tập
            - link [ref=f1e105] [cursor=pointer]:
              - /url: /admin/learning-foundation
              - generic [ref=f1e111]:
                - paragraph [ref=f1e112]: Learning foundation
                - paragraph [ref=f1e113]: Taxonomy, path version và freshness
          - generic [ref=f1e114]:
            - paragraph [ref=f1e115]: Thanh toán & doanh thu
            - link [ref=f1e116] [cursor=pointer]:
              - /url: /admin/revenue
              - generic [ref=f1e120]:
                - paragraph [ref=f1e121]: Doanh thu
                - paragraph [ref=f1e122]: GMV, phí nền tảng, top khóa học
            - link [ref=f1e123] [cursor=pointer]:
              - /url: /admin/orders
              - generic [ref=f1e128]:
                - paragraph [ref=f1e129]: Đơn hàng
                - paragraph [ref=f1e130]: Vận hành order và lịch sử lifecycle bất biến
          - generic [ref=f1e131]:
            - paragraph [ref=f1e132]: Vận hành hệ thống
            - link [ref=f1e133] [cursor=pointer]:
              - /url: /admin/settings
              - generic [ref=f1e138]:
                - paragraph [ref=f1e139]: Cấu hình
                - paragraph [ref=f1e140]: Phí, payout, thanh toán, bảo mật
            - link [ref=f1e141] [cursor=pointer]:
              - /url: /admin/notifications
              - generic [ref=f1e146]:
                - paragraph [ref=f1e147]: Thông báo
                - paragraph [ref=f1e148]: Lịch sử thông báo hệ thống
          - generic [ref=f1e149]:
            - paragraph [ref=f1e150]: Nhật ký & lỗi
            - link [ref=f1e151] [cursor=pointer]:
              - /url: /admin/audit-log
              - generic [ref=f1e156]:
                - paragraph [ref=f1e157]: Audit log
                - paragraph [ref=f1e158]: Dấu vết thao tác nhạy cảm
            - link [ref=f1e159] [cursor=pointer]:
              - /url: /admin/dlq
              - generic [ref=f1e163]:
                - paragraph [ref=f1e164]: DLQ
                - paragraph [ref=f1e165]: Retry hoặc resolve sự kiện lỗi
        - generic [ref=f1e166]:
          - button "Thoát Admin" [ref=f1e167]
          - generic [ref=f1e168]:
            - generic [ref=f1e169]: "N"
            - generic [ref=f1e170]:
              - paragraph [ref=f1e171]: NexEdu Admin
              - paragraph [ref=f1e172]: ADMIN
    - main [ref=f1e174]:
      - generic [ref=f1e176]:
        - generic [ref=f1e179]:
          - generic [ref=f1e180]: Khung năng lực & Lộ trình
          - heading "Nền tảng học tập" [level=1] [ref=f1e182]
          - paragraph [ref=f1e183]: Theo dõi taxonomy, mô tả hành vi, phiên bản lộ trình và ranh giới nội dung học viên đang tiếp cận.
        - status [ref=f1e184]: "Unit 1: mở Ánh xạ kỹ thuật và nhập Concept key (ít nhất 2 ký tự)."
        - generic [ref=f1e185]:
          - generic [ref=f1e187]:
            - generic [ref=f1e188]:
              - generic [ref=f1e189]: NEXT Edu Foundation
              - generic [ref=f1e190]: Nội dung nền tảng do NEXT Edu duy trì độc lập với Creator và Course. Admin có thể soạn draft, review nội bộ theo đúng revision, publish, sửa, rút và khôi phục.
            - button "Tạo nội dung Foundation" [ref=f1e191]
          - generic [ref=f1e192]:
            - generic [ref=f1e193]:
              - generic [ref=f1e194]:
                - generic [ref=f1e195]:
                  - 'heading "Bổ sung Java Backend: ba bài truy cập dữ liệu" [level=2] [ref=f1e196]'
                  - paragraph [ref=f1e197]: M6_BACKEND_DATA_ACCESS_CORRECTIONS · 2 phiên bản · Owner NEXT Edu Foundation
                - generic [ref=f1e198]:
                  - button "Tạo revision" [ref=f1e199]
                  - button "Xuất canonical history" [ref=f1e200]
              - generic [ref=f1e201]:
                - generic [ref=f1e203]:
                  - generic [ref=f1e204]:
                    - generic [ref=f1e205]: v2
                    - generic [ref=f1e206]: Đã xuất bản
                    - generic [ref=f1e208]: 3 unit · Clarify that EXPLAIN ANALYZE actual rows are per-loop averages and multiply by loops when a node executes repeatedly.
                  - button "Rút khỏi phục vụ" [ref=f1e210]
                - generic [ref=f1e211]:
                  - generic [ref=f1e212]:
                    - generic [ref=f1e213]:
                      - generic [ref=f1e214]: v1
                      - generic [ref=f1e215]: WITHDRAWN
                      - generic [ref=f1e217]: 3 unit · Add three source-backed lessons for common lookup, query-planning, and concurrent-write reasoning gaps; preserve all prior published pack versions.
                    - button "Khôi phục thành draft" [ref=f1e219]
                  - paragraph [ref=f1e220]: "Lý do rút: Withdraw the prior exact version after the reviewed replacement is published and both current learning paths pin the new version."
            - generic [ref=f1e221]:
              - generic [ref=f1e222]:
                - generic [ref=f1e223]:
                  - heading "Nền tảng Java Backend" [level=2] [ref=f1e224]
                  - paragraph [ref=f1e225]: JAVA_BACKEND_FOUNDATION · 2 phiên bản · Owner NEXT Edu Foundation
                - generic [ref=f1e226]:
                  - button "Tạo revision" [ref=f1e227]
                  - button "Xuất canonical history" [ref=f1e228]
              - generic [ref=f1e229]:
                - generic [ref=f1e231]:
                  - generic [ref=f1e232]:
                    - generic [ref=f1e233]: v2
                    - generic [ref=f1e234]: Đã xuất bản
                    - generic [ref=f1e236]: "16 unit · Simplified Java Foundation v2: concise source-backed knowledge, formative retrieval, and bounded study prompts; no mastery or interview-pass claims."
                  - button "Rút khỏi phục vụ" [ref=f1e238]
                - generic [ref=f1e240]:
                  - generic [ref=f1e241]:
                    - generic [ref=f1e242]: v1
                    - generic [ref=f1e243]: RETIRED
                    - generic [ref=f1e245]: 16 unit · Pre-M6 source-backed Java Backend core. Practice remains formative and grants no verified mastery.
                  - generic [ref=f1e246]:
                    - button "Rút khỏi phục vụ" [ref=f1e247]
                    - button "Khôi phục thành draft" [ref=f1e248]
            - generic [ref=f1e249]:
              - generic [ref=f1e250]:
                - generic [ref=f1e251]:
                  - 'heading "Nền tảng Web/API: đọc request, phản hồi và recovery" [level=2] [ref=f1e252]'
                  - paragraph [ref=f1e253]: GOAL_PUBLIC_WEB_API_FOUNDATION · 6 phiên bản · Owner NEXT Edu Foundation
                - generic [ref=f1e254]:
                  - button "Tạo revision" [ref=f1e255]
                  - button "Xuất canonical history" [ref=f1e256]
              - generic [ref=f1e257]:
                - generic [ref=f1e259]:
                  - generic [ref=f1e260]:
                    - generic [ref=f1e261]: v6
                    - generic [ref=f1e262]: Đã xuất bản
                    - generic [ref=f1e264]: "4 unit · M2 correction: làm rõ O2 recovery theo status/contract; bổ sung nguồn O3 request ordering và O4 idempotency/Retry-After, timeout trước commit và key conflict. Giữ producer/practice/requirements và lịch sử; không regrade hoặc chuyển mastery."
                  - button "Rút khỏi phục vụ" [ref=f1e266]
                - generic [ref=f1e268]:
                  - generic [ref=f1e269]:
                    - generic [ref=f1e270]: v5
                    - generic [ref=f1e271]: RETIRED
                    - generic [ref=f1e273]: 4 unit · Restored from v3 into v5; preserve old learner evidence and retain v4's O4 correction. When endpoint has no safe replay contract or documented reconciliation path, do not blindly retry; show the outcome as unknown and stop for safe reconciliation. Internal review checks this revision and deterministic answers.
                  - generic [ref=f1e274]:
                    - button "Rút khỏi phục vụ" [ref=f1e275]
                    - button "Khôi phục thành draft" [ref=f1e276]
                - generic [ref=f1e278]:
                  - generic [ref=f1e279]:
                    - generic [ref=f1e280]: v4
                    - generic [ref=f1e281]: RETIRED
                    - generic [ref=f1e283]: "4 unit · Sửa rõ recovery O4: khi endpoint không công bố contract idempotency hoặc cách đối soát trạng thái, không replay mutation mù; nêu outcome chưa biết và bước xử lý an toàn. History attempt trước giữ nguyên."
                  - generic [ref=f1e284]:
                    - button "Rút khỏi phục vụ" [ref=f1e285]
                    - button "Khôi phục thành draft" [ref=f1e286]
                - generic [ref=f1e287]:
                  - generic [ref=f1e288]:
                    - generic [ref=f1e289]:
                      - generic [ref=f1e290]: v3
                      - generic [ref=f1e291]: WITHDRAWN
                      - generic [ref=f1e293]: "4 unit · Rà soát lại nội dung O1–O4: làm rõ semantics retry theo RFC 9110 §9.2.2, giữ ví dụ và bài tự kiểm tra do NexEdu biên soạn, nguồn ngoài chỉ dùng để dẫn liên kết."
                    - button "Khôi phục thành draft" [ref=f1e295]
                  - paragraph [ref=f1e296]: "Lý do rút: v3 đã được thay bằng O4 correction ở v4; rút link cũ để không tiếp tục được chia sẻ như phiên bản hiện hành. Giữ history và chuyển learner sang v4."
                - generic [ref=f1e298]:
                  - generic [ref=f1e299]:
                    - generic [ref=f1e300]: v2
                    - generic [ref=f1e301]: RETIRED
                    - generic [ref=f1e303]: 4 unit · Không có change summary
                  - generic [ref=f1e304]:
                    - button "Rút khỏi phục vụ" [ref=f1e305]
                    - button "Khôi phục thành draft" [ref=f1e306]
                - generic [ref=f1e308]:
                  - generic [ref=f1e309]:
                    - generic [ref=f1e310]: v1
                    - generic [ref=f1e311]: RETIRED
                    - generic [ref=f1e313]: 3 unit · Không có change summary
                  - generic [ref=f1e314]:
                    - button "Rút khỏi phục vụ" [ref=f1e315]
                    - button "Khôi phục thành draft" [ref=f1e316]
            - generic [ref=f1e317]:
              - generic [ref=f1e318]:
                - generic [ref=f1e319]:
                  - heading "M3 Lifecycle Acceptance Fixture" [level=2] [ref=f1e320]
                  - paragraph [ref=f1e321]: M3_LIFECYCLE_ACCEPTANCE · 3 phiên bản · Owner NEXT Edu Foundation
                - button "Xuất canonical history" [ref=f1e323]
              - generic [ref=f1e324]:
                - generic [ref=f1e326]:
                  - generic [ref=f1e327]:
                    - generic [ref=f1e328]: v3
                    - generic [ref=f1e329]: Bản nháp
                    - generic [ref=f1e331]: "4 unit · Restored from v1: M3 S4 correction acceptance: restore withdrawn v1 only as a new draft to verify immutable history without resurrecting content."
                  - button "Sửa draft" [ref=f1e333]
                - generic [ref=f1e334]:
                  - generic [ref=f1e335]:
                    - generic [ref=f1e336]:
                      - generic [ref=f1e337]: v2
                      - generic [ref=f1e338]: WITHDRAWN
                      - generic [ref=f1e340]: 4 unit · M3-only correction to the test fixture description; O1–O4 unit content and requirements remain copied from v6.
                    - button "Khôi phục thành draft" [ref=f1e342]
                  - paragraph [ref=f1e343]: "Lý do rút: M3 S4 acceptance cleanup after explicit replacement adoption; preserve learner-pinned attempts and history unchanged."
                - generic [ref=f1e344]:
                  - generic [ref=f1e345]:
                    - generic [ref=f1e346]:
                      - generic [ref=f1e347]: v1
                      - generic [ref=f1e348]: WITHDRAWN
                      - generic [ref=f1e350]: 4 unit · M3-only lifecycle fixture copied from supported v6; no canonical v6 source data is modified.
                    - button "Khôi phục thành draft" [ref=f1e352]
                  - paragraph [ref=f1e353]: "Lý do rút: M3 acceptance correction: fixture version 2 clarifies its test-only purpose; v1 history and evidence remain pinned to v1."
            - paragraph [ref=f1e354]:
              - text: "Backup nguồn: tải canonical history sau khi publish, lưu JSON trong"
              - code [ref=f1e355]: scripts/seed/foundation-recovery/
              - text: và đưa vào source control. Reseed sẽ khôi phục revision cùng IDs/history; snapshot không chứa learner answers.
        - generic [ref=f1e356]:
          - generic [ref=f1e357]:
            - generic [ref=f1e358]: Biên tập Foundation draft
            - generic [ref=f1e359]: Chỉnh sửa bản nháp tạo revision mới. Review nội bộ chỉ áp dụng cho đúng content hash và cần thực hiện lại sau khi sửa.
          - generic [ref=f1e360]:
            - generic [ref=f1e361]:
              - generic [ref=f1e362]:
                - text: Pack key
                - textbox "Pack key" [ref=f1e363]:
                  - /placeholder: FOUNDATION_HTTP_REQUESTS
                  - text: FOUNDATION_558125B352
              - generic [ref=f1e364]:
                - text: Tiêu đề
                - textbox "Tiêu đề" [ref=f1e365]:
                  - /placeholder: Nền tảng HTTP request/response
                  - text: Technical StudyGuide persistence check
            - generic [ref=f1e366]:
              - text: Mô tả
              - textbox "Mô tả" [ref=f1e367]:
                - /placeholder: Phạm vi kiến thức và lợi ích cho người học.
                - text: Development-only Foundation draft used to verify StudyGuide editor persistence.
            - generic [ref=f1e368]:
              - text: Prerequisites
              - textbox "Prerequisites" [ref=f1e369]:
                - /placeholder: Mỗi dòng một kiến thức cần có hoặc được dạy trong path.
            - generic [ref=f1e370]:
              - text: Change summary
              - textbox "Change summary" [ref=f1e371]:
                - /placeholder: Lý do và tác động learner của revision này.
                - text: Verify StudyGuide editor create, edit and reload.
            - generic [ref=f1e372]:
              - generic [ref=f1e373]:
                - generic [ref=f1e374]:
                  - heading "Nội dung kiến thức public" [level=2] [ref=f1e375]
                  - paragraph [ref=f1e376]: Unit có thể xuất bản độc lập miễn phí; chỉ gắn Course khi nội dung thuộc một bài học cụ thể.
                - button "Thêm unit" [ref=f1e377]
              - generic [ref=f1e378]:
                - generic [ref=f1e379]: Nguồn tham khảo chung (tuỳ chọn)
                - button "Thêm nguồn" [ref=f1e382]
              - generic [ref=f1e383]:
                - generic [ref=f1e384]:
                  - generic [ref=f1e385]: Unit 1
                  - button "Xóa unit 1" [ref=f1e386]
                - generic [ref=f1e387]:
                  - generic [ref=f1e388]:
                    - text: Tiêu đề Unit
                    - 'textbox "Ví dụ: Khi nào nên thử lại request?" [ref=f1e389]': StudyGuide persistence boundary
                  - generic [ref=f1e391]:
                    - text: Course liên kết (tuỳ chọn)
                    - combobox "Course liên kết (tuỳ chọn)" [ref=f1e392]:
                      - option "Không gắn Course — public độc lập" [selected]
                    - paragraph [ref=f1e393]: Nội dung không gắn Course vẫn được đọc miễn phí khi xuất bản.
                  - group [ref=f1e394]:
                    - generic "Ánh xạ kỹ thuật (Concept key bắt buộc)" [ref=f1e395] [cursor=pointer]
                    - generic [ref=f1e396]:
                      - generic [ref=f1e397]:
                        - text: Unit key
                        - textbox "Unit key" [ref=f1e398]:
                          - /placeholder: HTTP_RETRY
                          - text: UNIT_1
                      - generic [ref=f1e399]:
                        - text: Thứ tự
                        - spinbutton "Thứ tự" [ref=f1e400]: "0"
                      - generic [ref=f1e401]:
                        - text: Concept key (bắt buộc)
                        - textbox "Concept key (bắt buộc)" [ref=f1e402]:
                          - /placeholder: http.retry
                          - text: study-guide.persistence
                        - paragraph [ref=f1e403]: Dùng key ổn định, tối thiểu 2 ký tự để nối nội dung theo đúng chủ đề.
                  - generic [ref=f1e404]:
                    - text: Nội dung chính
                    - textbox "Giải thích ý chính và điều người đọc sẽ hiểu." [ref=f1e405]: This technical scenario checks that Admin-authored StudyGuide content remains attached to the exact Foundation draft revision.
                  - generic [ref=f1e406]:
                    - text: Cách hiểu cốt lõi
                    - textbox "Mô hình tư duy giúp người đọc hiểu chủ đề." [ref=f1e407]: Persist authored study material in the owner revision and confirm it through a fresh read after reload.
                  - region "Hướng dẫn học tập cho unit 1" [ref=f1e408]:
                    - generic [ref=f1e409]:
                      - generic [ref=f1e410]:
                        - paragraph [ref=f1e411]: Hướng dẫn học tập
                        - paragraph [ref=f1e412]: Nội dung này được lưu cùng Unit. Để trống guide vẫn giữ nguyên mental model cũ.
                      - button "Xóa hướng dẫn" [ref=f1e413]
                    - generic [ref=f1e414]:
                      - text: Ý chính cần nắm
                      - textbox "Mỗi dòng một ý chính được giải thích trong bài" [ref=f1e415]: Reliable StudyGuide field survives an Admin draft reload. Use owner readback to validate saved content. Keep StudyGuide data in the versioned Unit. Reopen drafts before making the next edit.
                    - generic [ref=f1e416]:
                      - text: Câu hỏi đào sâu
                      - textbox "Mỗi dòng một câu hỏi giúp người học tự kiểm tra cách hiểu" [ref=f1e417]: Which read proves this guide belongs to the saved revision?
                    - generic [ref=f1e418]:
                      - text: Vì sao số câu practice phù hợp
                      - textbox "Giải thích khi bài có ít hơn 5 hoặc nhiều hơn 10 câu tự kiểm tra." [ref=f1e419]: This small development draft omits quiz items because its purpose is to exercise StudyGuide persistence.
                  - region "Ví dụ có lời giải cho unit 1" [ref=f1e420]:
                    - generic [ref=f1e421]:
                      - paragraph [ref=f1e422]: Ví dụ có lời giải
                      - paragraph [ref=f1e423]: Nêu đầu vào, kết quả mong đợi và lý do để người học đối chiếu từng bước.
                    - generic [ref=f1e424]:
                      - generic [ref=f1e425]:
                        - text: Đầu vào
                        - textbox "Request, trạng thái hoặc đoạn code mẫu" [ref=f1e426]
                      - generic [ref=f1e427]:
                        - text: Kết quả mong đợi
                        - textbox "Output hoặc trạng thái đúng" [ref=f1e428]
                    - generic [ref=f1e429]:
                      - text: Giải thích lời giải
                      - textbox "Giải thích vì sao kết quả đó đúng và giới hạn của nó." [ref=f1e430]
                  - region "Bài tự kiểm tra cho unit 1" [ref=f1e431]:
                    - generic [ref=f1e432]:
                      - generic [ref=f1e433]:
                        - paragraph [ref=f1e434]: Bài tự kiểm tra xác định
                        - paragraph [ref=f1e435]: Đáp án và lời giải được giữ cùng revision để runtime chấm nhất quán.
                      - button "Thêm bài" [ref=f1e436]
                    - paragraph [ref=f1e437]: Chưa có practice. Foundation cần ít nhất một bài tự kiểm tra cho mỗi unit.
                  - generic [ref=f1e438]:
                    - generic [ref=f1e439]:
                      - text: Ví dụ
                      - textbox "Mỗi dòng một ví dụ" [ref=f1e440]: A draft saved through the Admin editor can be reopened with its StudyGuide intact.
                    - generic [ref=f1e441]:
                      - text: Phản ví dụ
                      - textbox "Mỗi dòng một trường hợp không áp dụng" [ref=f1e442]: Do not treat a local editor state as persisted content.
                    - generic [ref=f1e443]:
                      - text: Hiểu lầm thường gặp
                      - textbox "Mỗi dòng một hiểu lầm" [ref=f1e444]: Seeing a field before navigation does not prove it was saved.
                    - generic [ref=f1e445]:
                      - text: Đánh đổi
                      - textbox "Mỗi dòng một đánh đổi" [ref=f1e446]: An owner readback verifies persistence at the cost of one reload.
                    - generic [ref=f1e447]:
                      - text: Cách tự kiểm tra
                      - textbox "Mỗi dòng một câu hỏi/cách kiểm tra" [ref=f1e448]: Reopen the saved revision and compare its authored fields.
                    - generic [ref=f1e449]:
                      - text: Nên học trước (tuỳ chọn)
                      - paragraph [ref=f1e450]: Thêm Unit khác để tạo thứ tự học.
                  - group [ref=f1e451]:
                    - generic "Thêm bằng chứng học tập (tuỳ chọn)" [ref=f1e452] [cursor=pointer]
                  - generic [ref=f1e453]:
                    - generic [ref=f1e454]:
                      - paragraph [ref=f1e455]: Nguồn cho Unit
                      - button "Thêm nguồn" [ref=f1e456]
                    - generic [ref=f1e457]:
                      - generic [ref=f1e458]:
                        - textbox "Tên nguồn" [ref=f1e459]: NexEdu StudyGuide persistence fixture
                        - textbox "URI nguồn" [ref=f1e460]:
                          - /placeholder: https://...
                          - text: https://example.org/nexedu-studyguide-persistence
                        - textbox "Version nguồn" [active] [ref=f1e461]:
                          - /placeholder: Version
                          - text: development-fixture-v1
                        - textbox "Ngày review nguồn" [ref=f1e462]: 2026-10-08T17:30
                        - button "Xóa source reference" [ref=f1e463]
                      - textbox "Vị trí đối chiếu trong nguồn" [ref=f1e464]:
                        - /placeholder: Mục hoặc đoạn đối chiếu
                      - generic [ref=f1e465]:
                        - generic [ref=f1e466]:
                          - text: Cơ sở sử dụng
                          - combobox "Cơ sở sử dụng" [ref=f1e467]:
                            - option "Chọn cơ sở sử dụng" [selected]
                            - option "Chỉ dẫn liên kết"
                            - option "Được cấp phép tái sử dụng"
                            - option "Có chấp thuận bằng văn bản"
                            - option "Nội dung nguyên gốc do Creator tạo"
                            - option "Nội dung NEXT Edu tự biên soạn"
                            - option "Chưa xác minh"
                        - generic [ref=f1e468]:
                          - text: Ghi nhận nguồn/quyền dùng
                          - textbox "Ghi nhận nguồn và cơ sở sử dụng" [ref=f1e469]:
                            - /placeholder: "Ví dụ: NEXT Edu tự biên soạn; nguồn ngoài chỉ được liên kết."
                  - generic [ref=f1e470]:
                    - generic [ref=f1e471]:
                      - text: Nội dung được rà soát lúc
                      - textbox [ref=f1e472]: 2026-10-08T17:30
                    - generic [ref=f1e473]:
                      - text: Thời gian đọc ước tính (phút)
                      - spinbutton [ref=f1e474]: "15"
              - group [ref=f1e475]:
                - generic "Thêm outcome và bằng chứng đánh giá (tuỳ chọn)" [ref=f1e476] [cursor=pointer]
            - generic [ref=f1e477]:
              - button "Lưu draft" [ref=f1e478]
              - button "Đóng editor" [ref=f1e479]
        - generic [ref=f1e480]:
          - generic [ref=f1e481]:
            - generic [ref=f1e482]:
              - generic [ref=f1e483]: Khung kỹ năng đã công bố
              - generic [ref=f1e488]: NexEdu competency framework · v1 · 3 kỹ năng
            - generic [ref=f1e489]:
              - group [ref=f1e490]:
                - generic "Web foundations nexedu.web-foundations" [ref=f1e491] [cursor=pointer]
              - group [ref=f1e492]:
                - generic "Application boundaries nexedu.application-boundaries" [ref=f1e493] [cursor=pointer]
              - group [ref=f1e494]:
                - generic "Data reasoning nexedu.data-reasoning" [ref=f1e495] [cursor=pointer]
              - paragraph [ref=f1e496]: "Quan hệ: nexedu.application-boundaries REQUIRES nexedu.web-foundations"
          - generic [ref=f1e497]:
            - generic [ref=f1e498]:
              - generic [ref=f1e499]: Phiên bản lộ trình học
              - generic [ref=f1e505]: Chỉ hiển thị lộ trình đã ghim framework và phiên bản khóa học.
            - generic [ref=f1e506]:
              - generic [ref=f1e507]:
                - generic [ref=f1e508]:
                  - paragraph [ref=f1e509]: Nền tảng phát triển web
                  - generic [ref=f1e510]: v1
                - paragraph [ref=f1e511]: FOUNDATION · framework v1 · 1 bài học
                - paragraph [ref=f1e512]: "HTML/CSS: Xây dựng website đầu tiên (PUBLISHED)"
              - generic [ref=f1e513]:
                - generic [ref=f1e514]:
                  - paragraph [ref=f1e515]: Ôn phỏng vấn backend
                  - generic [ref=f1e516]: v1
                - paragraph [ref=f1e517]: INTERVIEW · framework v1 · 1 bài học
                - paragraph [ref=f1e518]: "Node/Express: Xây dựng REST API (PUBLISHED)"
              - generic [ref=f1e519]:
                - generic [ref=f1e520]:
                  - paragraph [ref=f1e521]: Cập nhật công nghệ frontend
                  - generic [ref=f1e522]: v1
                - paragraph [ref=f1e523]: TECHNOLOGY_UPDATE · framework v1 · 1 bài học
                - paragraph [ref=f1e524]: "React Hooks: State, Effect và dữ liệu (PUBLISHED)"
        - generic [ref=f1e525]:
          - generic [ref=f1e526]:
            - generic [ref=f1e527]: Gói học tập theo mục tiêu (Goal Learning Packs)
            - generic [ref=f1e532]: Phiên bản gói là vùng chứa nội dung cho mục tiêu học tập; việc xuất bản không làm thay đổi lộ trình hoặc tiến độ của người học. Trạng thái sẵn sàng kiểm tra cấu trúc và mapping, không xác nhận độ chính xác, quyền sử dụng hoặc review chuyên môn của nội dung.
          - generic [ref=f1e533]:
            - generic [ref=f1e534]:
              - generic [ref=f1e535]:
                - generic [ref=f1e536]:
                  - paragraph [ref=f1e537]: "Worked example: join không nhân đôi báo cáo"
                  - paragraph [ref=f1e538]: DEMO_SQL_JOIN_REPORT · Dữ liệu demo phát triển NexEdu. Ví dụ SQL tùy chọn về grain, cardinality và aggregate; không trở thành prerequisite.
                - generic [ref=f1e539]: 1 phiên bản
              - generic [ref=f1e542]:
                - paragraph [ref=f1e543]: v1
                - generic [ref=f1e544]: · FOUNDATION · 1 bài ·
                - generic [ref=f1e545]: Đã xuất bản
            - generic [ref=f1e547]:
              - generic [ref=f1e548]:
                - generic [ref=f1e549]:
                  - paragraph [ref=f1e550]: Đọc Network trace theo từng lớp
                  - paragraph [ref=f1e551]: DEMO_HTTP_NETWORK_TRACE · Dữ liệu demo phát triển NexEdu. Ví dụ tự luyện tách request, response, parser và state; không phải Network Observatory.
                - generic [ref=f1e552]: 1 phiên bản
              - generic [ref=f1e555]:
                - paragraph [ref=f1e556]: v1
                - generic [ref=f1e557]: · FOUNDATION · 1 bài ·
                - generic [ref=f1e558]: Đã xuất bản
            - generic [ref=f1e560]:
              - generic [ref=f1e561]:
                - generic [ref=f1e562]:
                  - paragraph [ref=f1e563]: Debug request race bằng trace nhỏ
                  - paragraph [ref=f1e564]: DEMO_WEB_REQUEST_RACE · Dữ liệu demo phát triển NexEdu. Worked example về response đến sai thứ tự và state giao diện hiện hành.
                - generic [ref=f1e565]: 1 phiên bản
              - generic [ref=f1e568]:
                - paragraph [ref=f1e569]: v1
                - generic [ref=f1e570]: · FOUNDATION · 1 bài ·
                - generic [ref=f1e571]: Đã xuất bản
            - generic [ref=f1e573]:
              - generic [ref=f1e574]:
                - generic [ref=f1e575]:
                  - paragraph [ref=f1e576]: "Khi POST timeout: trạng thái nào đã biết?"
                  - paragraph [ref=f1e577]: DEMO_HTTP_OUTCOME_UNCERTAINTY · Dữ liệu demo phát triển NexEdu. Bài đọc độc lập về kết quả chưa xác định sau mutation; không phải điều kiện hoặc bằng chứng mastery.
                - generic [ref=f1e578]: 1 phiên bản
              - generic [ref=f1e581]:
                - paragraph [ref=f1e582]: v1
                - generic [ref=f1e583]: · FOUNDATION · 1 bài ·
                - generic [ref=f1e584]: Đã xuất bản
            - generic [ref=f1e586]:
              - generic [ref=f1e587]:
                - generic [ref=f1e588]:
                  - paragraph [ref=f1e589]: E2E S2 · Private idempotency contribution draft
                  - paragraph [ref=f1e590]: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_B67D811E · Private technical draft for validating Creator contribution metadata persistence.
                - generic [ref=f1e591]: 1 phiên bản
              - generic [ref=f1e593]:
                - generic [ref=f1e594]:
                  - paragraph [ref=f1e595]: v1
                  - generic [ref=f1e596]: · TECHNOLOGY_UPDATE · 0 bài ·
                  - generic [ref=f1e597]: Bản nháp
                - generic [ref=f1e599]:
                  - button "Review baseline nguồn công khai" [ref=f1e601]
                  - button "Xuất bản" [ref=f1e602]
            - generic [ref=f1e603]:
              - generic [ref=f1e604]:
                - generic [ref=f1e605]:
                  - paragraph [ref=f1e606]: E2E S2 · Private idempotency contribution draft
                  - paragraph [ref=f1e607]: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_32C2B47B · Private technical draft for validating Creator contribution metadata persistence.
                - generic [ref=f1e608]: 1 phiên bản
              - generic [ref=f1e610]:
                - generic [ref=f1e611]:
                  - paragraph [ref=f1e612]: v1
                  - generic [ref=f1e613]: · TECHNOLOGY_UPDATE · 0 bài ·
                  - generic [ref=f1e614]: Bản nháp
                - generic [ref=f1e616]:
                  - button "Review baseline nguồn công khai" [ref=f1e618]
                  - button "Xuất bản" [ref=f1e619]
            - generic [ref=f1e620]:
              - generic [ref=f1e621]:
                - generic [ref=f1e622]:
                  - paragraph [ref=f1e623]: E2E S2 · Private idempotency contribution draft
                  - paragraph [ref=f1e624]: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_B511ECF9 · Private technical draft for validating Creator contribution metadata persistence.
                - generic [ref=f1e625]: 1 phiên bản
              - generic [ref=f1e627]:
                - generic [ref=f1e628]:
                  - paragraph [ref=f1e629]: v1
                  - generic [ref=f1e630]: · TECHNOLOGY_UPDATE · 0 bài ·
                  - generic [ref=f1e631]: Bản nháp
                - generic [ref=f1e633]:
                  - button "Review baseline nguồn công khai" [ref=f1e635]
                  - button "Xuất bản" [ref=f1e636]
            - generic [ref=f1e637]:
              - generic [ref=f1e638]:
                - generic [ref=f1e639]:
                  - paragraph [ref=f1e640]: Comment đã gửi hay chưa? Đọc outcome trước khi retry
                  - paragraph [ref=f1e641]: "CREATOR_MUTATION_OUTCOME_COMPANION · Ví dụ bổ sung miễn phí cho Foundation O4: giữ bản nháp comment và chọn recovery khi phản hồi POST bị mất. Không thêm coverage, không Course/enrollment/producer, không mastery hoặc evidence equivalence."
                - generic [ref=f1e642]: 1 phiên bản
              - generic [ref=f1e645]:
                - paragraph [ref=f1e646]: v1
                - generic [ref=f1e647]: · FOUNDATION · 1 bài ·
                - generic [ref=f1e648]: Đã xuất bản
            - generic [ref=f1e650]:
              - generic [ref=f1e651]:
                - generic [ref=f1e652]:
                  - paragraph [ref=f1e653]: "Request race / cancel-retry-recovery: giải thích bổ sung O3/O4"
                  - paragraph [ref=f1e654]: NEXEDU_REQUEST_RACE_RECOVERY_COMPANION · NexEdu companion explanation miễn phí cho Foundation O3/O4, phạm vi Web/JavaScript/HTTP. Chờ human editorial review; không Course prerequisite hoặc mastery/evidence equivalence.
                - generic [ref=f1e655]: 1 phiên bản
              - generic [ref=f1e658]:
                - paragraph [ref=f1e659]: v1
                - generic [ref=f1e660]: · FOUNDATION · 1 bài ·
                - generic [ref=f1e661]: Đã xuất bản
            - generic [ref=f1e663]:
              - generic [ref=f1e664]:
                - generic [ref=f1e665]:
                  - paragraph [ref=f1e666]: E2E S2 · Private idempotency contribution draft
                  - paragraph [ref=f1e667]: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_A0821235 · Private technical draft for validating Creator contribution metadata persistence.
                - generic [ref=f1e668]: 1 phiên bản
              - generic [ref=f1e670]:
                - generic [ref=f1e671]:
                  - paragraph [ref=f1e672]: v1
                  - generic [ref=f1e673]: · TECHNOLOGY_UPDATE · 0 bài ·
                  - generic [ref=f1e674]: Bản nháp
                - generic [ref=f1e676]:
                  - button "Review baseline nguồn công khai" [ref=f1e678]
                  - button "Xuất bản" [ref=f1e679]
            - generic [ref=f1e680]:
              - generic [ref=f1e681]:
                - generic [ref=f1e682]:
                  - paragraph [ref=f1e683]: E2E S2 · Private idempotency contribution draft
                  - paragraph [ref=f1e684]: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_09501B6E · Private technical draft for validating Creator contribution metadata persistence.
                - generic [ref=f1e685]: 1 phiên bản
              - generic [ref=f1e687]:
                - generic [ref=f1e688]:
                  - paragraph [ref=f1e689]: v1
                  - generic [ref=f1e690]: · TECHNOLOGY_UPDATE · 0 bài ·
                  - generic [ref=f1e691]: Bản nháp
                - generic [ref=f1e693]:
                  - button "Review baseline nguồn công khai" [ref=f1e695]
                  - button "Xuất bản" [ref=f1e696]
            - generic [ref=f1e697]:
              - generic [ref=f1e698]:
                - generic [ref=f1e699]:
                  - paragraph [ref=f1e700]: E2E S2 · Private idempotency contribution draft
                  - paragraph [ref=f1e701]: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_98174A4B · Private technical draft for validating Creator contribution metadata persistence.
                - generic [ref=f1e702]: 1 phiên bản
              - generic [ref=f1e704]:
                - generic [ref=f1e705]:
                  - paragraph [ref=f1e706]: v1
                  - generic [ref=f1e707]: · TECHNOLOGY_UPDATE · 0 bài ·
                  - generic [ref=f1e708]: Bản nháp
                - generic [ref=f1e710]:
                  - button "Review baseline nguồn công khai" [ref=f1e712]
                  - button "Xuất bản" [ref=f1e713]
            - generic [ref=f1e714]:
              - generic [ref=f1e715]:
                - generic [ref=f1e716]:
                  - paragraph [ref=f1e717]: E2E S2 · Private idempotency contribution draft
                  - paragraph [ref=f1e718]: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_F4D6BB8B · Private technical draft for validating Creator contribution metadata persistence.
                - generic [ref=f1e719]: 1 phiên bản
              - generic [ref=f1e721]:
                - generic [ref=f1e722]:
                  - paragraph [ref=f1e723]: v1
                  - generic [ref=f1e724]: · TECHNOLOGY_UPDATE · 0 bài ·
                  - generic [ref=f1e725]: Bản nháp
                - generic [ref=f1e727]:
                  - button "Review baseline nguồn công khai" [ref=f1e729]
                  - button "Xuất bản" [ref=f1e730]
            - generic [ref=f1e731]:
              - generic [ref=f1e732]:
                - generic [ref=f1e733]:
                  - paragraph [ref=f1e734]: E2E S2 · Private idempotency contribution draft
                  - paragraph [ref=f1e735]: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_660FB4A7 · Private technical draft for validating Creator contribution metadata persistence.
                - generic [ref=f1e736]: 1 phiên bản
              - generic [ref=f1e738]:
                - generic [ref=f1e739]:
                  - paragraph [ref=f1e740]: v1
                  - generic [ref=f1e741]: · TECHNOLOGY_UPDATE · 0 bài ·
                  - generic [ref=f1e742]: Bản nháp
                - generic [ref=f1e744]:
                  - button "Review baseline nguồn công khai" [ref=f1e746]
                  - button "Xuất bản" [ref=f1e747]
            - generic [ref=f1e748]:
              - generic [ref=f1e749]:
                - generic [ref=f1e750]:
                  - paragraph [ref=f1e751]: E2E S2 · Private idempotency contribution draft
                  - paragraph [ref=f1e752]: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_AE104A87 · Private technical draft for validating Creator contribution metadata persistence.
                - generic [ref=f1e753]: 1 phiên bản
              - generic [ref=f1e755]:
                - generic [ref=f1e756]:
                  - paragraph [ref=f1e757]: v1
                  - generic [ref=f1e758]: · TECHNOLOGY_UPDATE · 0 bài ·
                  - generic [ref=f1e759]: Bản nháp
                - generic [ref=f1e761]:
                  - button "Review baseline nguồn công khai" [ref=f1e763]
                  - button "Xuất bản" [ref=f1e764]
            - generic [ref=f1e765]:
              - generic [ref=f1e766]:
                - generic [ref=f1e767]:
                  - paragraph [ref=f1e768]: E2E S2 · Private idempotency contribution draft
                  - paragraph [ref=f1e769]: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_EC12706D · Private technical draft for validating Creator contribution metadata persistence.
                - generic [ref=f1e770]: 1 phiên bản
              - generic [ref=f1e772]:
                - generic [ref=f1e773]:
                  - paragraph [ref=f1e774]: v1
                  - generic [ref=f1e775]: · TECHNOLOGY_UPDATE · 0 bài ·
                  - generic [ref=f1e776]: Bản nháp
                - generic [ref=f1e778]:
                  - button "Review baseline nguồn công khai" [ref=f1e780]
                  - button "Xuất bản" [ref=f1e781]
            - generic [ref=f1e782]:
              - generic [ref=f1e783]:
                - generic [ref=f1e784]:
                  - paragraph [ref=f1e785]: E2E S2 · Private idempotency contribution draft
                  - paragraph [ref=f1e786]: KNOWLEDGE_E2E_S2_PRIVATE_IDEMPOTENCY_CONTRIBUTION_DRAFT_01924E54 · Private technical draft for validating Creator contribution metadata persistence.
                - generic [ref=f1e787]: 1 phiên bản
              - generic [ref=f1e789]:
                - generic [ref=f1e790]:
                  - paragraph [ref=f1e791]: v1
                  - generic [ref=f1e792]: · TECHNOLOGY_UPDATE · 0 bài ·
                  - generic [ref=f1e793]: Bản nháp
                - generic [ref=f1e795]:
                  - button "Review baseline nguồn công khai" [ref=f1e797]
                  - button "Xuất bản" [ref=f1e798]
            - generic [ref=f1e799]:
              - generic [ref=f1e800]:
                - generic [ref=f1e801]:
                  - paragraph [ref=f1e802]: "M4 technical draft: request race"
                  - paragraph [ref=f1e803]: M4_PUBLIC_ONLY_TECHNICAL_DRAFT · Technical contract rehearsal; not editorial acceptance.
                - generic [ref=f1e804]: 1 phiên bản
              - generic [ref=f1e806]:
                - generic [ref=f1e807]:
                  - paragraph [ref=f1e808]: v1
                  - generic [ref=f1e809]: · FOUNDATION · 0 bài ·
                  - generic [ref=f1e810]: Bản nháp
                - generic [ref=f1e812]:
                  - button "Review baseline nguồn công khai" [ref=f1e814]
                  - button "Xuất bản" [ref=f1e815]
            - generic [ref=f1e816]:
              - generic [ref=f1e817]:
                - generic [ref=f1e818]:
                  - paragraph [ref=f1e819]: Frontend async state và recovery
                  - paragraph [ref=f1e820]: GOAL_FRONTEND_ASYNC_RECOVERY · Xử lý request race, cancellation, lỗi network và retry mà không làm mất input hoặc ghi response stale.
                - generic [ref=f1e821]: 3 phiên bản
              - generic [ref=f1e822]:
                - generic [ref=f1e824]:
                  - paragraph [ref=f1e825]: v3
                  - generic [ref=f1e826]: · TECHNOLOGY_UPDATE · 3 bài ·
                  - generic [ref=f1e827]: Đã xuất bản
                - generic [ref=f1e830]:
                  - paragraph [ref=f1e831]: v2
                  - generic [ref=f1e832]: · TECHNOLOGY_UPDATE · 3 bài ·
                  - generic [ref=f1e833]: RETIRED
                - generic [ref=f1e836]:
                  - paragraph [ref=f1e837]: v1
                  - generic [ref=f1e838]: · TECHNOLOGY_UPDATE · 3 bài ·
                  - generic [ref=f1e839]: RETIRED
            - generic [ref=f1e841]:
              - generic [ref=f1e842]:
                - generic [ref=f1e843]:
                  - paragraph [ref=f1e844]: SQL query reasoning, indexes và transaction basics
                  - paragraph [ref=f1e845]: GOAL_SQL_QUERY_REASONING · Đọc query shape, đánh giá index bằng evidence và chọn transaction boundary có thể kiểm chứng.
                - generic [ref=f1e846]: 3 phiên bản
              - generic [ref=f1e847]:
                - generic [ref=f1e849]:
                  - paragraph [ref=f1e850]: v3
                  - generic [ref=f1e851]: · FOUNDATION · 3 bài ·
                  - generic [ref=f1e852]: Đã xuất bản
                - generic [ref=f1e855]:
                  - paragraph [ref=f1e856]: v2
                  - generic [ref=f1e857]: · FOUNDATION · 3 bài ·
                  - generic [ref=f1e858]: RETIRED
                - generic [ref=f1e861]:
                  - paragraph [ref=f1e862]: v1
                  - generic [ref=f1e863]: · FOUNDATION · 3 bài ·
                  - generic [ref=f1e864]: RETIRED
            - generic [ref=f1e866]:
              - generic [ref=f1e867]:
                - generic [ref=f1e868]:
                  - paragraph [ref=f1e869]: Authentication, session và authorization boundaries
                  - paragraph [ref=f1e870]: GOAL_AUTH_SESSION_BOUNDARIES · Phân biệt identity, session, permission và resource ownership để thiết kế access flow có recovery.
                - generic [ref=f1e871]: 3 phiên bản
              - generic [ref=f1e872]:
                - generic [ref=f1e874]:
                  - paragraph [ref=f1e875]: v3
                  - generic [ref=f1e876]: · FOUNDATION · 3 bài ·
                  - generic [ref=f1e877]: Đã xuất bản
                - generic [ref=f1e880]:
                  - paragraph [ref=f1e881]: v2
                  - generic [ref=f1e882]: · FOUNDATION · 3 bài ·
                  - generic [ref=f1e883]: RETIRED
                - generic [ref=f1e886]:
                  - paragraph [ref=f1e887]: v1
                  - generic [ref=f1e888]: · FOUNDATION · 3 bài ·
                  - generic [ref=f1e889]: RETIRED
            - generic [ref=f1e891]:
              - generic [ref=f1e892]:
                - generic [ref=f1e893]:
                  - paragraph [ref=f1e894]: Backend retry, idempotency và error reasoning
                  - paragraph [ref=f1e895]: GOAL_BACKEND_RETRY_REASONING · Phân loại failure, thiết kế boundary cho side effect và kiểm chứng retry bằng evidence quan sát được.
                - generic [ref=f1e896]: 3 phiên bản
              - generic [ref=f1e897]:
                - generic [ref=f1e899]:
                  - paragraph [ref=f1e900]: v3
                  - generic [ref=f1e901]: · FOUNDATION · 3 bài ·
                  - generic [ref=f1e902]: Đã xuất bản
                - generic [ref=f1e905]:
                  - paragraph [ref=f1e906]: v2
                  - generic [ref=f1e907]: · FOUNDATION · 3 bài ·
                  - generic [ref=f1e908]: RETIRED
                - generic [ref=f1e911]:
                  - paragraph [ref=f1e912]: v1
                  - generic [ref=f1e913]: · FOUNDATION · 3 bài ·
                  - generic [ref=f1e914]: RETIRED
            - generic [ref=f1e916]:
              - generic [ref=f1e917]:
                - generic [ref=f1e918]:
                  - paragraph [ref=f1e919]: Cập nhật công nghệ frontend
                  - paragraph [ref=f1e920]: nexedu-canonical-pack-technology-update · Goal pack TECHNOLOGY_UPDATE dành cho development journey.
                - generic [ref=f1e921]: 2 phiên bản
              - generic [ref=f1e922]:
                - generic [ref=f1e924]:
                  - paragraph [ref=f1e925]: v2
                  - generic [ref=f1e926]: · TECHNOLOGY_UPDATE · 1 bài ·
                  - generic [ref=f1e927]: Đã xuất bản
                - generic [ref=f1e930]:
                  - paragraph [ref=f1e931]: v1
                  - generic [ref=f1e932]: · TECHNOLOGY_UPDATE · 1 bài ·
                  - generic [ref=f1e933]: RETIRED
            - generic [ref=f1e935]:
              - generic [ref=f1e936]:
                - generic [ref=f1e937]:
                  - paragraph [ref=f1e938]: Ôn phỏng vấn backend
                  - paragraph [ref=f1e939]: nexedu-canonical-pack-interview · Goal pack INTERVIEW dành cho development journey.
                - generic [ref=f1e940]: 2 phiên bản
              - generic [ref=f1e941]:
                - generic [ref=f1e943]:
                  - paragraph [ref=f1e944]: v2
                  - generic [ref=f1e945]: · INTERVIEW · 1 bài ·
                  - generic [ref=f1e946]: Đã xuất bản
                - generic [ref=f1e949]:
                  - paragraph [ref=f1e950]: v1
                  - generic [ref=f1e951]: · INTERVIEW · 1 bài ·
                  - generic [ref=f1e952]: RETIRED
            - generic [ref=f1e954]:
              - generic [ref=f1e955]:
                - generic [ref=f1e956]:
                  - paragraph [ref=f1e957]: Nền tảng phát triển web
                  - paragraph [ref=f1e958]: nexedu-canonical-pack-foundation · Goal pack FOUNDATION dành cho development journey.
                - generic [ref=f1e959]: 2 phiên bản
              - generic [ref=f1e960]:
                - generic [ref=f1e962]:
                  - paragraph [ref=f1e963]: v3
                  - generic [ref=f1e964]: · FOUNDATION · 1 bài ·
                  - generic [ref=f1e965]: Đã xuất bản
                - generic [ref=f1e968]:
                  - paragraph [ref=f1e969]: v1
                  - generic [ref=f1e970]: · FOUNDATION · 1 bài ·
                  - generic [ref=f1e971]: RETIRED
            - generic [ref=f1e973]:
              - generic [ref=f1e974]:
                - generic [ref=f1e975]:
                  - paragraph [ref=f1e976]: Xử lý an toàn khi request bị timeout
                  - paragraph [ref=f1e977]: P2_CREATOR_PUBLIC_HTTP_RETRY · Cách phân biệt lỗi kết nối với kết quả nghiệp vụ chưa rõ, rồi quyết định có nên thử lại request hay không.
                - generic [ref=f1e978]: 3 phiên bản
              - generic [ref=f1e979]:
                - generic [ref=f1e981]:
                  - paragraph [ref=f1e982]: v3
                  - generic [ref=f1e983]: · FOUNDATION · 1 bài ·
                  - generic [ref=f1e984]: Đã xuất bản
                - generic [ref=f1e987]:
                  - paragraph [ref=f1e988]: v2
                  - generic [ref=f1e989]: · FOUNDATION · 1 bài ·
                  - generic [ref=f1e990]: RETIRED
                - generic [ref=f1e993]:
                  - paragraph [ref=f1e994]: v1
                  - generic [ref=f1e995]: · FOUNDATION · 1 bài ·
                  - generic [ref=f1e996]: RETIRED
```

# Test source

```ts
  395 |     });
  396 |     expect(reorderedPath.response.status()).toBe(200);
  397 |     expect(reorderedPath.body.data.revision).toBe(2);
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
  494 |       .map(violation => ({ id: violation.id, impact: violation.impact, targets: violation.nodes.map(node => node.target) })))
> 495 |       .toEqual([]);
      |        ^ Error: expect(received).toEqual(expected) // deep equality
  496 | 
  497 |     await page.getByRole('button', { name: 'Lưu draft', exact: true }).click();
  498 |     await expect(page.getByRole('heading', { name: `Biên tập ${packKey} · v1`, exact: true })).toBeVisible({ timeout: 30_000 });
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
```