> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

> **HISTORICAL RECORD — archived 2026-10-23.** Giữ quyết định, kết quả và giới hạn tại từng checkpoint; không thực thi checklist hoặc lấy status trong body làm trạng thái hiện tại. Đọc [điểm vào hiện hành](../../README.md) và [plan cuối](IMPLEMENTATION-PLAN-AGENT-1.md).

# Use cases và AI Actions

**CURRENT PROPOSAL — PO REVIEW · 2026-10-20, bổ sung architecture review.** [Authority](../../README.md), [source baseline](SOURCES-AND-DOCUMENT-MAP.md), [architecture và mapping 12 UC / 25 actions](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#12-phạm-vi-ưu-tiên-và-traceability). Action dưới đây là hành vi sản phẩm logic, chưa phải tool/endpoint đã triển khai; không cần một function cho mỗi action ID.

## 1. Quy ước

- **REUSE:** có nghiệp vụ/source để dùng lại; chưa chứng minh Agent integration hoặc fresh runtime.
- **BUILD:** cần capability mới sau phê duyệt; không có nghĩa đã authorize implementation.
- **R:** đọc/nghiên cứu trong task và scope đã giao; **W:** chuẩn bị/trao đổi trong phiên; **C:** thay đổi bền vững chỉ sau review/xác nhận cụ thể; **X:** không cấp cho Agent.
- Agent 1 gọi owner actions; Agent 2 chỉ R/W qua delegation. Confirm một bản thay đổi hữu hạn, không confirm mỗi tool đọc. Lưu raw CV, gửi provider và lưu kết quả là các purpose khác nhau.

Thứ tự PO yêu cầu: **G1 Goal-to-My-Roadmap → G2 Quản lý My Roadmap → G3 Research & Personal Practice**. G1/G2 reuse CV/JD, progress/context và notes đúng phạm vi; UC12 và A08/A22–A24 là năng lực an toàn xuyên nhóm, không hoãn đến G3. A13 vẫn defer; A25 hiện chỉ là boundary, không Multi-Agent implementation. G-label không là phase/work package mới.

**Scope sau review:** slice đầu chỉ native SKILLS create và recovery hẹp ở §7; CV/JD/private context/notes vẫn trong vision nhưng không dependency của slice. [Architecture §14–§17](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#14-contract-preview--confirmation--execution--readback-sau-review) phân biệt recipe, effective effects và owner metadata. Mọi action ngoài allowlist slice trả unsupported/manual handoff, không tự bật vì owner có API.

Confirmation bảo vệ **saved personal effects**, không yêu cầu user duyệt riêng mỗi checkpoint/usage receipt tối thiểu để thực thi task theo policy đã công bố. Model chỉ chuẩn bị commit intent; server executor dùng approved operations, không cho model gọi raw owner mutation. Thao tác user bấm Save trên đúng preview đã là xác nhận, không hỏi lại để apply/replay cùng lệnh.

## 2. Những công việc người dùng giao

| ID / lời giao việc | Input và bước chính | Kết quả cuối / nơi lưu | Reuse, gap và điều kiện kết thúc |
|---|---|---|---|
| **UC01 — Tạo lộ trình từ mục tiêu**: “Tạo plan Backend Java phù hợp thời gian của tôi” | Slice đầu: A01/A03 tìm/chọn public Skills → A06–A08 native SKILLS effective preview/review → A09/A23 create/readback | My Roadmap PRIVATE, có tên/Items/nguồn/coverage gaps và link mở | REUSE native SKILLS. BUILD goal interpretation/dynamic selection/owner effective gate; A04/CLONE/BLANK/custom create→save là future option, không dependency đầu |
| **UC02 — Dùng CV/JD/kỹ năng** | Learner chọn nguồn và đồng ý xử lý → A05 extraction/review → chọn skills → A06 preview → A08/A09 | Một My Roadmap SKILLS; CV/JD raw không chèn vào plan | REUSE current deterministic flow. Không tự re-enable AI extraction, không chọn base bắt buộc hoặc tự cắt basic/advanced. Unsupported trả kết quả thiếu, không fake node |
| **UC03 — Tìm và quản lý plan**: “Tìm plan Java và đổi tên” | A02 resolve đúng owner/plan; nếu nhiều kết quả hỏi chọn → A07 title diff → A08/A10 | Cùng plan với tên mới, receipt/readback | REUSE list/search/get/save/title-conflict suggestion; BUILD Agent command scope. Không chọn “plan mới nhất” khi target còn mơ hồ |
| **UC04 — Thêm/chỉnh/sắp xếp/bỏ nội dung** | Đọc plan/progress → search Items hoặc private content → A07 diff nhóm/order/choice/placement/context → review/apply | Plan được sửa; canonical refs và placement identity giữ đúng; notes/shared progress bảo toàn | REUSE composer/owner save. Bỏ placement không purge private definition hoặc shared Item progress. Đổi thời gian không tự đánh dấu đã học/skip |
| **UC05 — Archive/restore hoặc yêu cầu xóa** | Resolve đúng plan(s) → trình ảnh hưởng → A11/A12; hard-delete đi A13 | ARCHIVED/ACTIVE có thể đọc lại; hoặc thông báo hard-delete chưa hỗ trợ | REUSE archive/restore, uniqueness/CAS. Agent không tự thay “xóa vĩnh viễn” thành archive; đề nghị phương án và chờ learner chọn |
| **UC06 — Tìm, so sánh và lưu tài nguyên** | Item/plan/goal + constraints ngôn ngữ/level → A03/A04 nghiên cứu → A14 đối chiếu → A15 lưu nội dung đã chọn | Link riêng dưới private item; note có source/context; hoặc Creator selection đúng selector | REUSE private link/note/selection. BUILD research policy/result provenance và confirmed save. Premium selection không cấp access; link ngoài không là canonical mapping |
| **UC07 — Chuẩn bị câu hỏi phỏng vấn** | Chọn My Roadmap/Items + chủ đề/level/thời lượng → A16 đọc content/câu hỏi đã có; bổ sung có nguồn → review A17 | Gói câu hỏi cá nhân mở lại được, gắn plan/Item và nguồn | REUSE context/reviewQuestions; **BUILD private practice artifact và save**. Chat text/note tóm tắt không được gọi là đã lưu trọn gói |
| **UC08 — Luyện và lưu kết quả** | Gói UC07 → learner tự trả lời → A18 formative feedback → A17/A19 review và lưu | Kết quả riêng: câu hỏi, câu trả lời đã chọn giữ, feedback, nguồn, mức trợ giúp và phần chưa rõ | BUILD session/result persistence. Không ghi AssessmentAttempt/SpacedReviewAttempt/mastery/COMPLETED. Thiếu câu trả lời thì ghi chưa thực hiện, không bịa kết quả |
| **UC09 — Ghi chú hoặc nội dung bổ sung** | Learner chỉ định plan/placement và nội dung, hoặc chọn bản draft A20 → A08/A15 | planNote/placement note/private content đúng vị trí | REUSE notes/private item; BUILD exact mutation wrapper/provenance. Append/update phải rõ, không overwrite note cũ ngầm; vượt giới hạn báo không lưu |
| **UC10 — Tiếp tục/đổi kế hoạch sau luyện** | Đọc progress/cursor/notes/kết quả được phép → A20 recap; A07 diff nếu learner muốn sửa plan → A08/A10 | Resume đúng chỗ, note hoặc plan đã chỉnh có link | REUSE Continue/state; AI synthesis là feature/workflow. Không biến observation “cần ôn” thành mastery gap hoặc tự sửa lịch formal retrieval |
| **UC11 — Thiếu nội dung trong NexEdu** | A03/A14 chỉ rõ phạm vi thiếu → ngoài nguồn được phép hoặc A21 request | Private references đã chọn và/hoặc support request có trạng thái | REUSE support request/lookup. Không tự resolve request, hứa SLA hoặc publish để hoàn tất |
| **UC12 — Hủy, mất ACK, xung đột, hoàn tác** | A22 stop → A23 resolve kết quả thật → A24 undo được hỗ trợ; A25 delegation khi cần | Applied/not applied/partial/unknown rõ, giữ thay đổi đã commit và đường recovery | REUSE receipts/CAS/archive/restore; BUILD durable Agent recovery/undo và multi-operation receipt. Không khẳng định rollback nếu owner đã commit |

## 3. Action catalog: đọc và chuẩn bị

| ID / action | Input → hành động → output | Quyền / nền nghiệp vụ và phần thiếu |
|---|---|---|
| **A01 — Hiểu task và làm rõ** | Yêu cầu + context chọn → xác định outcome/constraints/target còn thiếu → task scope hoặc một câu hỏi cần thiết | W; BUILD Operator task framing; không suy goal từ CV thay learner |
| **A02 — Tìm/đọc personal context** | Actor server-side + plan/placement selectors → list/search/get/progress/notes đúng quyền → exact targets/current revisions/missingness | R; REUSE PersonalRoadmapService và getProgress theo plan đã chọn; BUILD context selection. Không tự đọc canonical-roadmap history hoặc toàn bộ notes/CV/history; broader history integration DEFER |
| **A03 — Tìm nội dung NexEdu** | Goal/query/IDs → tìm catalog Role/Skill/Item, đọc scope/core/questions/resources → candidates/coverage/access state | R; REUSE public dataset/item reads + deterministic discovery/aliases; BUILD tool-facing search nếu existing search chưa có server contract. Không gửi internal draft snapshot cho model |
| **A04 — Tìm/đọc nguồn ngoài được phép** | Câu hỏi đã giảm dữ liệu riêng + source policy/version → search/fetch bounded → source/locator/date/findings/limitations | R; **BUILD general research capability**. JD importer chỉ là REUSE primitives an toàn sau audit, không general browser đã có. Không login/cookie/paywall bypass/crawl hàng loạt |
| **A05 — Phân tích và review CV/JD–SKILLS** | Nguồn learner chọn → deterministic extract/spans/priority/ambiguity → skills learner rà soát | R/W; REUSE current flow `useAi:false`. External provider processing cần purpose/consent riêng; không coi API consent hiện tại là đã cấp cho Operator mọi nguồn |
| **A06 — Compose phương án** | Skills/template/constraints đã rõ → clone/SKILLS hoặc personal draft → preview + exact IDs/nguồn/gaps | W; REUSE composition; BUILD goal-to-candidate reasoning. Full Skill composition mặc định giữ hiện hữu; tỉa nội dung do thời gian chỉ thành diff riêng được learner duyệt |
| **A07 — Chuẩn bị diff** | Current plan + yêu cầu add/remove/rename/reorder/group/choice/private content → target diff + ảnh hưởng notes/resources/structure | W; REUSE structure/validation rules; BUILD Agent proposal. Không retarget stable placement, sửa origin/skill provenance hoặc canonical content |
| **A08 — Kiểm và review bản thay đổi** | Preview/diff + current state/source → validate refs/ownership/structure/coverage → learner xem/sửa/chấp nhận/từ chối đúng bản | W/C; validator và composer REUSE; exact confirmation scope/expiry/revision BUILD. Prerequisite là advice, không khóa tự do reorder của My Roadmap |
| **A14 — Đối chiếu nghiên cứu** | Candidates + sources + constraints → phân biệt internal/external, version/contradiction/fit → findings/artifact draft hoặc insufficient | W; BUILD synthesis/evidence support. URL hợp lệ không đủ chứng minh claim; hai AI đồng ý không là quality authority |
| **A16 — Chuẩn bị gói câu hỏi/bài luyện** | Plan/Items + mục tiêu luyện + constraints → ưu tiên reviewed questions; nếu được duyệt, soạn private draft có nguồn/rubric → gói kèm gaps | W; REUSE content reads, BUILD preparation quality/personal artifact. Không đọc official/held-out keys, không tự certify hoặc publish |
| **A18 — Hướng dẫn và feedback luyện** | Câu trả lời learner + question/rubric/nguồn → feedback có uncertainty và bước luyện tiếp | W; AI workflow trước; Operator dùng động nếu cần. BUILD integrated personal practice; legacy Coach không là interview service hoặc Agent đã qualified |
| **A20 — Recap/giải thích/next action** | Context đã cấp + việc đã thử + kết quả owner → recap hoặc giải thích hẹp có nguồn | W; feature/workflow; không bắt Agent cho một summary. Muốn lưu đi A15/A19; không tự lưu inferred weakness |
| **A25 — Giao/nhận research task** | Operator brief revision + scoped tools/rights + budget/deadline/cancel → workflow hiện tại hoặc future Agent 2 → artifact/status/clarification/usage bound đúng brief | W; thiết kế boundary ngay cho workflow, **DEFER Agent 2 implementation**; chỉ giao agent sau gate/authorization. Operator kiểm stale/source/constraints và quyết định dùng/sửa/bỏ, không trao write grant |

## 4. Action catalog: tác động thực tế

Mọi dòng C đều cần **đúng actor + target + nội dung + trạng thái hiện hành + confirmation còn hiệu lực**. User xác nhận một batch hữu hạn có thể cho phép nhiều bước đã mô tả; không cho Agent tự thêm bước ghi ngoài batch.

| ID / action | Input → thao tác → kết quả lưu/áp dụng | Reuse, xác nhận và recovery |
|---|---|---|
| **A09 — Tạo My Roadmap** | Approved preview → owner create → plan ID/revision/receipt + GET readback/link | C; create BLANK/CLONE/SKILLS REUSE. Arbitrary goal draft không có generic one-command create; create rồi save phải báo từng kết quả, không giả atomic. BUILD exact proposal/recovery |
| **A10 — Áp dụng chỉnh sửa plan** | Approved exact diff → owner save → same plan/current revision/readback | C; REUSE save/CAS/receipt/uniqueness. Catalog/source relevant drift cần re-review; không bắt re-analysis vì nội dung không liên quan đổi |
| **A11 — Archive** | Approved target(s) + ảnh hưởng → archive → trạng thái ARCHIVED đọc lại | C; REUSE lifecycle. Undo là restore có thể conflict tên; không xóa lịch sử hoặc báo “đã xóa vĩnh viễn” |
| **A12 — Restore** | Approved archived target + tên hợp lệ → restore → ACTIVE/readback | C; REUSE restore/title suggestion. Nếu rename khi restore, learner phải thấy tên cuối |
| **A13 — Yêu cầu hard-delete** | Target + intent vĩnh viễn → báo chưa có capability/đưa lựa chọn archive → không delete | **DEFER**, không có owner DELETE hiện tại. Nếu PO chọn xây: cần product policy riêng về recovery/retention/references; chưa cấp tool xóa vĩnh viễn |
| **A15 — Lưu/sửa/bỏ phần bổ sung cá nhân** | Approved note/link/private content/Creator selection → đúng owner save/progress-note path → dữ liệu đọc lại đúng plan/placement | C; REUSE planNote/notes/privateItems/resourceSelections. Notes xóa bằng clear theo contract; bỏ placement/link hiển thị không đồng nghĩa purge retained private definition. **BUILD** provenance/confirmed handling; quyền xóa sâu theo D04/D08 |
| **A17 — Lưu/cập nhật gói luyện** | Learner review bộ câu hỏi + nguồn/nhãn/target → lưu artifact PRIVATE → mở lại đúng gói | C; **BUILD** personal practice storage/read surface ở Learning, không dùng canonical question bank hoặc official evidence. Không nhét full session vào note 5.000 ký tự rồi claim complete |
| **A19 — Lưu/xóa kết quả luyện** | Learner chọn phần câu trả lời/feedback được giữ → lưu kết quả gắn gói/plan; hoặc xóa đúng kết quả đã chọn | C; **BUILD** personal result lifecycle/retention/delete/recovery. Chỉ formative; xóa không sửa official history; không mặc định lưu raw transcript toàn phiên |
| **A21 — Gửi/theo dõi yêu cầu hỗ trợ** | Skill chưa hỗ trợ + approved label → owner request/lookup → request ID/status | Gửi C, lookup R; REUSE. Không kèm raw CV/notes vào request; Admin triage/publish không thuộc Agent |
| **A22 — Dừng/hủy/abstain** | Cancel, thiếu nguồn/quyền, cap hoặc task xong → ngừng bước chưa commit → outcome thật + manual fallback | Guard BUILD cho Agent; manual core REUSE. Cancellation không tự reverse owner commit |
| **A23 — Readback/replay/recovery** | Command/target known → tra/readback hoặc replay cùng command/payload → applied/not applied/unknown | REUSE receipt path; BUILD user-facing task outcome. Không sinh command mới vì ACK bị mất, không báo thành công nếu chưa xác minh được |
| **A24 — Hoàn tác thay đổi đã lưu** | Learner chọn action đã áp dụng → reverse diff/restore phù hợp current state → owner command/readback | C; archive↔restore REUSE; draft Undo REUSE trong draft. **BUILD durable structural undo**; undo create bằng archive nếu được chọn, giữ shared progress/evidence, không overwrite later edits |

## 5. Dữ liệu và giới hạn lưu

| Output | Đích hiện hữu/đề xuất | Giới hạn cần nói thật |
|---|---|---|
| Plan structure/title/groups/order | Existing PersonalRoadmap document | REUSE; stable refs và current CAS; không copy canonical core để tạo knowledge model khác |
| Note ngắn, goal learner chọn giữ | planNote hoặc placement notes hiện hữu | Mỗi phần text tối đa 5.000 ký tự theo source; tổng document có limit. Không silently truncate/overwrite |
| Link/tài nguyên riêng | Private item/link hoặc Creator resource selection hiện hữu | External private reference không promote canonical; selection không unlock. Retained private definitions chưa purge được qua save |
| Question set, answers, feedback/source links | **Đề xuất private practice artifact/result gắn My Roadmap**, Learning owner | BUILD G3, xem [persistence design](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#8-persistence-và-personal-artifacts). Giữ question-set revision/snapshot khi có result; learner chọn phần answers giữ, plan archive không public/cascade-delete artifact |
| Research chưa chọn lưu | Working context hoặc private draft theo task policy | Không tự thành long-term memory; durable resume nếu có phải có retention/visibility rõ, không gọi nó là saved learner artifact |
| CV/JD và private context | Current input xử lý theo scope; mapping learner đã chọn | Không lưu raw CV vào plan, không gửi provider/search query chứa PII mặc định |

Nếu lưu thất bại hoặc vượt limit, task trả “đã chuẩn bị, chưa lưu” cùng nội dung còn giữ được; chỉ báo “đã lưu” khi readback thành công. Nếu tạo plan rồi bước bổ sung thất bại, trả link plan đã tạo và phần còn thiếu; retry không tạo plan thứ hai.

## 6. Không cấp cho Agent

**X:** canonical write/review approval/publish; role/credential changes; payment/refund/payout/purchase/entitlement; certificate/completion decisions; official grade/mastery/retrieval policy; submit assessment hộ; tự tick progress/skip; raw SQL/shell/generic HTTP proxy; external messages hoặc uploads không trong scope. Notes endpoint có khả năng đổi progress không có nghĩa Agent được cấp toàn bộ payload đó: tool chỉ cho đúng trường đã authorize, owner tiếp tục validate.

Người học vẫn thực hiện progress và các thao tác manual hiện hữu. “Operator làm thay” áp dụng công việc tổ chức/chuẩn bị/lưu hợp lệ, không làm bài hay chứng nhận việc học thay người dùng.

## 7. Allowlist slice đầu và phạm vi giữ cho tương lai

| Use case / action | Slice đầu | Ngoài slice, vẫn thuộc vision |
|---|---|---|
| UC01; A01/A03/A06/A08/A09 | Goal từ learner → public Skill lookup/read/compare → 1–3 exact Skill roadmap refs trong manifest → native preview/confirm/create/readback | CLONE/BLANK/custom plan composition, raw CV, arbitrary Items, trimming full Skill |
| A07 | Chỉ effective preview của plan mới, gồm owner-generated fields và init state | Existing-plan structure diff/Save; cần cùng owner prepare/effective contract theo F02 |
| A02/A20 | Chỉ resolve/read plan của run để verify và recap outcome; không tự đọc notes/progress/CV cho planning | Broad selected personal context, resume/replan và giải thích/recap độc lập |
| UC11 | Chỉ báo gap/ask/abstain, không fake Items | A21 lookup/request, A04 external research; không dependency G1 |
| UC12; A22/A23 | Cancel, expiry, conflict, dedup/replay cùng command, current-state readback | General multi-operation recovery |
| A11/A24 | Chỉ learner-requested archive đúng plan do run tạo, fresh current-state review/grant/receipt | General archive, restore A12, structural inverse. Không hứa undo 30 ngày hoặc auto archive sau cancel |
| UC02; A05 | Ngoài slice; manual CV/JD–SKILLS hiện hữu vẫn dùng | Optional reviewed-input entry sau authorization |
| UC03/UC04/UC05/UC09/UC10; A10/A12/A13/A15 | Ngoài slice; không edit/note/selected-route writes | Management/notes/conditional undo; hard-delete tiếp tục defer. Sửa branch structure khác selectedChoices, phải có contract riêng |
| UC06/UC07/UC08; A04/A14/A16/A17/A18/A19 | Ngoài slice; không cần artifact/session persistence hoặc provider web tools | G3 research, private question set/result lifecycle |
| A25 | Không instantiate Agent 2 | Giữ scoped brief/result boundary để Researcher có thể thay preparation workflow sau gate |

Fingerprint của nguồn, recipe hash và effective output hash là ba binding khác nhau. Preview/commit phải dùng cùng owner composition/reconciliation; raw document diff không bao phủ mọi preservation effects của Save. Receipt/commit proof bind generated planId/revision, rồi readback kiểm exact projection hoặc báo applied-then-changed/unverified. F01–F06 và runtime acceptance conditions ở [Final Review for PO](../reviews/ARCHITECTURE-FINAL-REVIEW-FOR-PO.md).
