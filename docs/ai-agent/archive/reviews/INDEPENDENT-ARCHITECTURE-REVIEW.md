> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

> **HISTORICAL RECORD — archived 2026-10-23.** Giữ quyết định, kết quả và giới hạn tại từng checkpoint; không thực thi checklist hoặc lấy status trong body làm trạng thái hiện tại. Đọc [điểm vào hiện hành](../../README.md) và [plan cuối](../agent-1/IMPLEMENTATION-PLAN-AGENT-1.md).

# Personal Learning Operator — architecture review

**Ngày: 2026-10-20 · Disposition: CONDITIONAL GO cho hướng kiến trúc; chưa sẵn sàng authorize implementation.**

Review theo vai trò Principal Software Architect & AI Agent Reviewer. Baseline: working tree tại HEAD `82063e0514db9204f2cad6ca9295ab0351a5b9c0`, gồm các tài liệu chưa commit đã có khi bắt đầu lượt review. Đối chiếu trực tiếp source, không lấy kết luận audit hoặc builder-check trước làm bằng chứng thay thế. Đây là lượt phản biện trong cùng phiên với assistant từng hỗ trợ thiết kế, **không phải xác nhận của một reviewer bên ngoài hoặc human validation**.

Phạm vi: [Technical Architecture](../agent-1/TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md), [Functional Design](../agent-1/FUNCTIONAL-DESIGN.md), [12 use case / 25 actions](../agent-1/USE-CASES-AND-ACTIONS.md), [Vision](../agent-1/PRODUCT-VISION.md), [D01–D10](../agent-1/RECONCILIATION-AND-DECISIONS.md), README/source map và năm sơ đồ. Archive chỉ là historical input; không dùng để nâng authority. Báo cáo này là review artifact duy nhất được thêm; không sửa thiết kế, source, Master, ADR hoặc lập implementation plan.

## 1. Kết luận và mức độ nghiêm trọng

**Giữ kiến trúc một Operator trong Learning Service, dùng typed tools và deterministic owner execution. Chưa cần service, framework orchestration hoặc Agent 2 mới.** Vòng quyết định → tool → observation có thể là Agent thực sự; việc apply sau confirmation bằng code không làm nó trở thành workflow cố định. Tuy nhiên, chưa có evidence rằng vòng Agent này đã chạy hoặc tạo gain so workflow cùng tools.

Có **0 P0, 2 P1 và 4 P2** trong phạm vi audit. Hai P1 là khoảng trống contract giữa thiết kế và behavior owner hiện hữu, không phải kết luận Agent runtime đã gây lỗi. Chúng cần được giải quyết trong thiết kế trước khi builder quyết định cách bind confirmation và verify effect.

| ID | Mức | Vấn đề ảnh hưởng quyết định | Disposition tối thiểu |
|---|---|---|---|
| F01 | P1 | CLONE/BLANK không giữ nguyên mọi ID giữa preview và create; thiếu quy tắc ánh xạ/equivalence | Chốt identity binding/readback, ưu tiên native SKILLS cho lát cắt đầu |
| F02 | P1 | Save có effect do owner tự sinh ngoài document đầu vào; chưa có đường tính cùng effective diff trước confirm | Reuse owner reconciliation để preview/validate effect; không duplicate rules trong Agent |
| F03 | P2 | Durable undo chưa phân loại thao tác không thể đảo bằng business contract hiện tại | Undo có điều kiện; không bypass retired-ref/provenance/retained-definition rules |
| F04 | P2 | Bounded runner chưa nêu admission/concurrency bảo vệ Learning khi nhiều run cùng tồn tại | Chốt worker/in-flight limits và overload behavior; không thêm queue/service mặc định |
| F05 | P2 | “Chỉnh nhánh/choice” chưa tách sửa structure với chọn route trong learningState | Chốt write scope; defer route-choice write nếu chưa cần |
| F06 | P2 | Overview đặt provider adapter/research tools ngoài Learning boundary, khác text | Phân biệt adapter nội bộ với remote provider/source, sửa containment/label |

P0 = thiết kế có đường vi phạm authority/ghi hoặc lộ dữ liệu nghiêm trọng đã xác định, không thể chấp nhận. P1 = contract thiếu có thể làm sai confirmation/result hoặc chặn core task. P2 = thiếu giới hạn/capability semantics cần làm rõ trước scope liên quan, chưa buộc thay topology.

**CONDITIONAL GO** là khuyến nghị reviewer cho hướng thiết kế sau khi đóng F01/F02 và chốt điều kiện liên quan; không phải PO approval, phase opening hoặc technical acceptance. Với yêu cầu bắt đầu triển khai ngay toàn bộ bộ này: **NO-GO tại thời điểm review**, vì thiết kế còn P1 và Master R8/R9 vẫn DEFERRED.

## 2. Findings

### F01 — P1: thiếu identity/equivalence contract giữa preview và native create

**Bằng chứng thiết kế:** Architecture §4 bước 5–8 yêu cầu immutable effects hash, exact IDs, apply đúng bản đã review và readback khớp effect; A06/A08/A09 trong catalog cũng dựa vào preview. Native CLONE được khuyến nghị là đường một operation.

**Bằng chứng source:** [preview/create](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts#L181), dòng 183–196 và 210–227 gọi composition riêng ở hai lần. [clonePersonalTemplate](../../../../services/learning-service/src/roadmap/personal-roadmap-structure.ts#L16), dòng 23–50 cấp `randomUUID()` mới cho group/branch/choice/candidate/relation mỗi lần; chỉ placement canonical có ID theo Item. BLANK cũng sinh group UUID mới tại dòng 6–7. Create DTO chỉ nhận recipe/selector, không nhận document/ID map đã preview; [CreateInput](../../../../packages/types/src/personal-roadmap.ts#L226). Không áp phát hiện UUID này sang native SKILLS: đó là composition khác.

**Tình huống:** learner xem preview CLONE và chọn nhánh; owner create tái compose cùng source/fingerprint nhưng các local structural IDs đổi. Byte/hash comparison của document hoặc selectedChoices từ preview sẽ không khớp bản đã lưu dù nghiệp vụ clone đúng. Follow-up save dùng IDs của preview cũng có thể trỏ structure khác.

**Tác động:** verifier có thể báo unverified mọi lần, hoặc builder bỏ bớt kiểm quá rộng để task “thành công”. Sai assumption này còn làm yếu ràng buộc immutable proposal và custom create→save. Đây không phải bug của manual clone: manual flow không hứa giữ các UUID preview này.

**Điều chỉnh tối thiểu đề nghị:** phân biệt IDs do learner chọn của canonical source với IDs owner cấp khi tạo. Với native create, bind confirmation vào immutable recipe + selected source IDs + source fingerprint + nội dung/ảnh hưởng đã chuẩn hóa; định nghĩa ánh xạ structural IDs hoặc equivalence có giới hạn, rồi lưu mapping từ readback cho bước sau. Không cho model tự quyết hai document là “tương đương”. Nếu cần exact generated IDs cho custom draft, đó là seam phải chốt riêng; không giả current create đã nhận frozen draft. Lát cắt đầu có thể chỉ dùng native SKILLS, chưa mở custom create→save/CLONE-choice phức tạp.

**Điều kiện đóng:** cùng source, preview và create khác local UUID vẫn verify đúng semantics; đổi Item/route/order/constraint liên quan phải bị phát hiện. Replay không tạo mapping hoặc plan mới. Đối chiếu ít nhất một CLONE có choice và một BLANK/custom case trước khi mở các mode đó.

### F02 — P1: confirmed input diff chưa chắc là effective owner diff

**Bằng chứng thiết kế:** Architecture §4/§6/§7 đặt quyền ghi trên exact effects và readback; A07/A08/A10/A15 yêu cầu trình ảnh hưởng notes/resources trước khi apply. Source audit liệt kê preservation nhưng chưa chỉ ra cách prepare cùng effective result của Save.

**Bằng chứng source:** [save](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts#L431) làm nhiều việc ngoài ghi `input.document`:

- Dòng 444–464 tự thêm lại Creator selections đã archive khi canonical Item được re-add, từ command history đọc tại 549–555.
- Dòng 506–515 chuyển context của placement bị bỏ vào notes đang lưu; có thể từ chối nếu note gộp vượt 5.000 ký tự.
- Dòng 518–535 chuyển/gộp note, skip/cursor khi thay unsupported placement bằng canonical placement.
- Dòng 493–494 reconcile rồi tạo origin từ source; [reconciliation](../../../../services/learning-service/src/roadmap/personal-roadmap-structure.ts#L105) còn enforce retained definitions/provenance.

Preview hiện tại chỉ có các mode tạo tại service dòng 181–200; chưa có owner dry-run Save bao phủ những effect này. Các behavior trên còn được mô tả trong [service tests](../../../../services/learning-service/test/roadmap/personal-roadmap.service.test.ts#L249), ca restore selection và ca preserve context tại dòng 593.

**Tình huống:** Agent trình “thêm lại Item SQL” với candidate không có selection, owner tự khôi phục selection cũ; hoặc trình “bỏ placement” nhưng Save còn ghi note context. Hash của raw input không mô tả trọn effective state. State được bảo toàn là chủ ý đúng của owner; vấn đề nằm ở contract preview/confirmation/verifier của Agent.

**Tác động:** có thể báo sai kết quả, trình thiếu ảnh hưởng hoặc builder vô tình duplicate/bỏ preservation rules để ép khớp preview. Lỗi note-limit có thể chỉ lộ sau confirm; custom batch sau bước create trở thành partial ngoài dự tính. Việc restore selection không tự cấp entitlement, nhưng vẫn là effect cần được mô tả đúng.

**Điều chỉnh tối thiểu đề nghị:** reuse một đường owner prepare/reconcile cho effective preview và commit validation. Có thể là pure helper/read-only preparation seam hẹp, không cần API/service mới hoặc viết lại CRUD. Proposal phải phân biệt user-requested changes với deterministic preservation effects, bind state liên quan gồm plan revision, note/progress state và selection history cần thiết; commit re-evaluate với cùng rules, drift liên quan thì re-review. Note-only adapter phải dùng đúng progress revision, không mở `statusChange`/`skipped` ngoài scope.

**Điều kiện đóng:** preview/readback thống nhất ở re-add có archived selection, remove có context, unsupported replacement có note/cursor, note-limit và concurrent note edit. Không bắt user xác nhận riêng từng preservation step nếu cùng effect batch đã được mô tả.

### F03 — P2: durable undo không phải nghịch đảo tổng quát của mọi edit

**Bằng chứng:** Architecture §7 recovery/§13 và A24 đề xuất structural reverse diff giữ later edits. Source [reconcilePersonalDocument](../../../../services/learning-service/src/roadmap/personal-roadmap-structure.ts#L114) không cho xóa retained private definitions, sửa retained origin hoặc thêm mới canonical ref ngoài public catalog (dòng 114–133). Save dòng 471–484 không nhận origin giả cho placement mới; origin request cần source hiện còn public.

**Tình huống:** remove canonical Item, sau đó Item/source bị retired trước lúc Undo; thao tác re-add không còn hợp lệ theo business contract. Undo add private link bằng cách xóa toàn private definition cũng không hợp lệ. Restore plan có title conflict đã được thiết kế nói rõ, nhưng chưa có ma trận tương tự cho structural undo.

**Tác động:** UX có thể hứa “Undo trong 30 ngày” trong khi chỉ giữ inverse data, không bảo đảm reverse còn hợp lệ. Không được sửa validators hoặc lịch sử để thực hiện lời hứa đó.

**Điều chỉnh tối thiểu:** phân loại reversible / needs-new-review / unavailable; thời hạn giữ inverse không là bảo đảm undo thành công. Đợt đầu chỉ hứa create→archive và những edit đã có reverse contract rõ. Khi private placement bị bỏ, nói rõ definition vẫn giữ; khi source retired, trả unavailable hoặc một alternative mới cần confirm, không revive canonical ref. Không cần snapshot toàn catalog hoặc thêm RoadmapVersion.

**Điều kiện đóng:** mô tả kết quả mong đợi cho retired source, retained private definition, note/later-edit conflict và title conflict. Quyết định product nằm trong D04/D08.

### F04 — P2: lease của từng run chưa bảo vệ capacity của Learning Service

**Bằng chứng:** Architecture §2/§9 nêu bounded work pump, one-writer lease/fencing và atomic budget nhưng chưa nêu giới hạn run đang active/pending, concurrency provider/tools mỗi process/actor, hoặc overload disposition. Lease chống hai worker giữ cùng run; không tự giới hạn nhiều run khác nhau. [Outbox hiện hữu](../../../../services/learning-service/src/lib/outbox.ts#L21) có batch size, lease và `isPublishing`; nó không phải Agent runner. [Career quota](../../../../services/learning-service/src/career-intelligence/career-intelligence.service.ts#L450) có actor/global financial reservation; giới hạn tiền không đồng nghĩa giới hạn in-flight work.

**Tác động:** nhiều task rẻ/đang chờ hoặc context/fetch calls có thể chiếm capacity, ảnh hưởng progress/My Roadmap và các nghiệp vụ Learning khác dù từng task còn trong cap. Restart/replica mới cũng có thể cùng recover nhiều eligible runs.

**Điều chỉnh tối thiểu:** chốt admission + số worker/in-flight hữu hạn cho mỗi process và actor, pending/expiry/backpressure behavior, bounded tool output/context và cách capacity tính khi tăng replica. Quota tài chính cần tính attempt có outcome unknown theo conservative reservation pattern hiện hữu. Không mặc định cần global scheduler, distributed semaphore framework hoặc deployable mới; queue chỉ sau evidence capacity/recovery thực.

**Điều kiện đóng:** overload trả busy/wait/cancel rõ, không unbounded backlog hoặc đánh thức mọi run cùng lúc; manual Learning path còn capacity. Các con số do technical capacity/PO budget gate chốt trước experiment, không cần điền số tùy ý vào review này.

### F05 — P2: “chỉnh nhánh” đang có hai nghĩa với hai write contracts

**Bằng chứng thiết kế:** Vision bảng phạm vi nói “chỉnh nhóm/thứ tự/nhánh”; UC04/A07 nói choice/branch diff. A10 chỉ ánh xạ sang `save`; A15 mô tả notes/private content/selection, chưa nêu quyền đổi learner-selected route. Catalog §6 cấm tự tick/skip, nhưng chưa nói rõ selected route được phép thay khi learner giao việc hay luôn manual.

**Bằng chứng source:** [SaveInput](../../../../packages/types/src/personal-roadmap.ts#L263) sửa document/structure; [ProgressInput](../../../../packages/types/src/personal-roadmap.ts#L351) có `choiceChanges`, `expectedPlanRevision` và `expectedProgressRevision`. [updateProgress](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts#L565), dòng 569–583 claim progress revision rồi kiểm choice membership; đó không phải Save document. Denominator/Continue dùng selectedChoices tại [progress summary/next](../../../../packages/types/src/personal-roadmap.ts#L619).

**Tác động:** sửa cấu trúc choice không đồng nghĩa đổi route đang chọn; task có thể báo đổi nhánh nhưng Continue vẫn theo route cũ. Ngược lại, reuse raw progress payload để sửa route có thể vô tình mở status/skip writes bị cấm.

**Điều chỉnh tối thiểu:** ghi rõ capability nào thuộc scope: sửa branch structure, chọn route, hay cả hai. Nếu chưa cần route-choice mutation thì defer minh bạch và giữ thao tác manual; nếu có, dùng adapter giới hạn đúng `choiceChanges`, exact confirmation và cả hai revisions, không tạo business engine mới. Đây là clarification của D01/D04, không lý do đổi topology.

**Điều kiện đóng:** có outcome rõ cho “đổi sang nhánh B” trên plan đã có; readback cả selected route và Continue/denominator liên quan, không đổi learning status hoặc skip.

### F06 — P2: overview không nhất quán về nơi đặt adapter và research tools

**Bằng chứng:** Architecture §2 đặt Provider adapter tại Learning và tool adapters trong/cạnh owner; §1/§9 khuyến nghị một module/process, không thêm deployable. Nhưng [01 Overview](../agent-1/diagrams/01-overview.svg) vẽ box “Provider adapter” và “Research tools / G3” ngoài khung “Learning Service hiện hữu / module Operator cần xây”. Trong [canonical XML](../agent-1/diagrams/personal-learning-operator.drawio), page 01 có cells `provider` và `research` với `parent="1"`, nằm ngoài geometry của container `learning`; `entry`/`operator` mới có parent `learning`. Đây là containment thật, không chỉ vị trí label.

**Tác động:** reviewer/builder có thể hiểu nhầm adapter là service ngoài, hoặc external provider giữ tool execution/source-policy. Điều này làm mờ đúng trust/deployment boundary cần chốt dù text đang khuyến nghị hợp lý. Không có source chứng minh deployable adapter mới; đây là bất nhất của diagram với recommendation, không runtime defect.

**Điều chỉnh tối thiểu:** giữ code adapter/tool execution trong Learning; nếu box ngoài biểu diễn remote endpoint thì đổi rõ tên thành provider/model API hoặc approved external sources, thể hiện adapter ở phần Learning. Không cần thêm component/service thật hoặc đổi kiến trúc. Agent 2 tương lai có thể để vị trí triển khai chưa quyết định, phải ghi rõ không suy box ngoài thành service được duyệt.

**Điều kiện đóng:** một người chỉ đọc overview vẫn phân biệt được adapter do NexEdu kiểm soát, remote model/source, và vị trí thực thi tools. Kiểm canonical source cùng SVG sau khi author sửa; lượt review này giữ nguyên cả hai.

## 3. Đánh giá bảy câu hỏi chính

| Câu hỏi | Đánh giá độc lập |
|---|---|
| Agent thật và end-to-end? | **Có thể, chưa được chứng minh runtime.** Dynamic search/read/ask/recompose/validate → owner effect/readback là Agent hợp lý. Fixed SKILLS/rename vẫn nên dùng workflow. F01/F02 là các contract cần đóng để completion thật đáng tin |
| Learning/tools/runner/provider có phù hợp? | **Giữ topology.** Nest module + typed dispatcher + local provider calls phù hợp source/ownership; không cần Python service, vector DB, Kafka agent bus hoặc orchestration framework. Runner bền vững có lý do vì ACK ngắn/crash/retry; giới hạn nó theo F04 |
| Confirmation/transaction/cancel/recovery? | Hướng atomic grant + run fence + owner effect/receipt đúng. Source hiện chưa có hook đó; thiết kế đã thừa nhận, không ghi lại thành finding mới. Resolve receipt trước freshness đúng cho committed effect; receipt không có thì replay vẫn phải qua current grant/fence, không được biến recovery thành new write sau cancel |
| My Roadmap/data preservation? | Source có validators/CAS/idempotency/retained definitions/shared status và note preservation để reuse. **Không xây lại.** F01/F02/F03/F05 chỉ ra những semantics không thể suy từ tên create/save/undo |
| Operator–Researcher có trùng lặp? | Boundary hiện tại hợp lý: một owner intent/write path, Researcher read/prepare adaptive subtask. Gate so workflow/Operator cùng tools trước pair là đúng. Chỉ có persona hoặc fixed generation pipeline thì chưa là Agent 2; hiện defer là phù hợp |
| Privacy/security/dependencies? | Actor từ gateway, current-account recheck, least-context/source-policy, không paid-content processing grant từ entitlement, no official grading/publish là đúng direction. Chưa thấy P0 trong paths đã audit; không phải pentest hoặc security qualification. Artifact deletion/revoke/in-flight resurrection và unknown provider usage vẫn phải là negative acceptance cases của scope tương ứng |
| Có nên thu nhỏ scope đầu? | **Có.** Chọn một native-create vertical slice; hoãn arbitrary create→save, generic structural undo, full management/research/practice artifacts và Agent 2. Không hoãn safety/recovery của chính slice đó |

## 4. Traceability 12 use case và 25 actions

“Có source để reuse” khác “tool/Agent đã integrated”. Bảng này là review disposition, không phải backlog hoặc implementation order mới.

| Use case | Đối chiếu / kết luận |
|---|---|
| UC01 Goal→plan | Có native SKILLS/CLONE/create nền; dynamic goal selection mới. Đóng F01/F02; external A04 trong bước UC01 không được thành dependency bắt buộc G1 khi Architecture đặt A04 ở G3 |
| UC02 CV/JD–SKILLS | Có deterministic `useAi:false` flow. Reuse như optional input, không cần bật AI extraction để chứng minh Operator |
| UC03 tìm/rename | Có list/search/get/save/title uniqueness; Agent target resolution và confirmation mới. Rename không cần LLM multi-step khi target đã rõ |
| UC04 customize | Có save/reconcile; chịu F02/F03/F05. Không suy mọi edit là exact patch hoặc generic progress write |
| UC05 lifecycle | Có archive/restore + CAS/title conflict. Hard-delete chưa có; defer đúng. Create→archive là recovery nhỏ nhất cho slice đầu |
| UC06 research/resources | Short links/notes/selections có source; general search/fetch/research policy chưa có. Không nhập mục này vào G1 bằng JD-importer shortcut |
| UC07 questions | Có Item content/reviewQuestions để đọc, không có integrated personal question-set artifact. BUILD G3 là phân loại đúng |
| UC08 practice/results | Cần learner-private formative lifecycle mới; không reuse formal attempts/mastery làm persistence. Chưa thuộc pilot đầu |
| UC09 notes/private content | Có planNote/progress-note/private content. F02 và strict field allowlist là điều kiện; note path có global progress revision cần giữ |
| UC10 resume/replan | Có scoped personal get/getProgress và Continue logic; recap mới là workflow. F05 quan trọng nếu hứa đổi route đang chọn |
| UC11 coverage gap/support | Read missingness đúng; requestSkillSupport có command table/transaction riêng, không đi qua `runPersonalCommand`. Trước mở A21 write phải có cùng grant/fence invariant tại đường đó hoặc chỉ cho lookup/manual request |
| UC12 stop/recover/undo | Receipts/CAS có nền; durable run/grant/cancel/reverse không có sẵn. F01–F04 ảnh hưởng; không claim exactly-once provider hoặc tự rollback committed effect |

| Actions đã rà | Disposition |
|---|---|
| A01, A02, A03 | Cần task/context/search adapters; personal progress chỉ plan đã chọn qua exported service là đúng; không tự đọc global history |
| A04 | General bounded external research là BUILD G3, không có browser Agent sẵn |
| A05, A06 | Deterministic extraction/composition reuse; chọn động khác fixed workflow; create identity theo F01 |
| A07, A08 | Cần effective diff/binding theo F01/F02; validators không thay user confirmation |
| A09, A10 | Owner create/save reuse, nhưng transactional Agent gate còn thiếu; readback theo effective semantics |
| A11, A12, A13 | Lifecycle reuse; hard-delete deferred/unsupported là đúng, không map lén sang archive |
| A14, A16 | Research/question preparation mới; provenance và correctness cần evaluation, không lấy hai model đồng thuận làm authority |
| A15 | Notes/private links/selections reuse; F02/F05 giới hạn effect và trường được phép |
| A17, A18, A19 | Private artifact/session/result mới; G3. Mọi create/update/delete cần ownership, CAS/idempotency và deletion/revoke fencing riêng; PersonalRoadmap command helper có plan FK, không generic artifact store |
| A20 | Feature/workflow recap phù hợp; không tự lưu inferred weakness |
| A21 | Lookup/request owner có nền, nhưng transaction khác PersonalRoadmap; không coi hook của A09/A10 tự bao phủ action này |
| A22, A23, A24 | Cancel/resolve/reverse phải phân biệt outcome unknown với failure; undo theo F03, không phát lệnh mới để thoát recovery |
| A25 | Chỉ brief/result boundary lúc này; không triển khai Multi-Agent hoặc supervisor trước comparative gate |

Hai transaction-family khác nhau ở A21 và artifacts tương lai không tự là lỗi nếu từng action được giữ unavailable cho tới khi có atomic grant/fence integration. Không được mở chúng chỉ vì cùng nằm trong Learning Service. [Support request source](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts#L280) dùng `SkillSupportRequestCommand`; [schema](../../../../services/learning-service/prisma/schema.prisma#L1038) gắn `PersonalRoadmapCommand` với plan, không với mọi object cá nhân.

## 5. Review năm sơ đồ

Đã đọc nodes/edges/labels của cả năm page `.drawio`, đối chiếu SVG cùng tên và xem cả năm SVG bằng browser; kiểm XML/SVG parse và source/target của mọi edge. Intent/write ownership nhìn chung thống nhất; containment ở overview có bất nhất F06. Diagram chỉ là target, không source/runtime PASS.

| View | Đánh giá |
|---|---|
| [01 Overview](../agent-1/diagrams/01-overview.svg) | Operator/owner API hợp lý, nhưng adapter/research-tool containment cần sửa theo F06. Runner/lease không được vẽ riêng; text §9 bổ sung được. Màu REUSE của DB không có nghĩa run/artifact tables đã có |
| [02 Request](../agent-1/diagrams/02-request.svg) | Có loop observations và wait/resume; task rõ đi workflow. “Exact diff → apply → readback” cần semantics F01/F02, sơ đồ hiện chưa giải quyết được hai khoảng trống đó |
| [03 Tools](../agent-1/diagrams/03-tools.svg) | Tách raw model intent khỏi executor đúng. Node owner “bổ sung gate” là integration chưa có, không chỉ wrapper đủ quyền |
| [04 Recovery](../agent-1/diagrams/04-recovery.svg) | Unknown ACK, receipt/replay, cancel trước/sau commit và undo mới được phân biệt đúng. Reverse lane phải đọc là conditional theo F03; không mọi reverse diff đều hợp lệ |
| [05 Delegation](../agent-1/diagrams/05-delegation.svg) | Workflow→Researcher là alternative future backend theo dashed label/legend, không bắt buộc chạy nối tiếp hai tầng. Intent/review/owner write vẫn ở Operator; chưa cần sửa topology |

Không cần thiết kế lại năm sơ đồ. Sau quyết định, chỉ sửa containment/label theo F06 và bổ sung note/effect contract tương ứng, giữ một canonical source.

## 6. Phạm vi đầu tiên đề nghị để PO xem xét

**Một learner giao mục tiêu trong một catalog scope đã chọn → Operator tự tìm/đọc/làm rõ/chọn Skill hoặc tổ hợp nhỏ → native SKILLS preview → một confirmation → create → receipt/readback → link My Roadmap.** Cho phép empty/unsupported và hỏi lại thay vì nghiên cứu ngoài hoặc tạo content để lấp gap. Không hứa thời gian thành thạo từ “4 giờ/tuần”; dùng constraint để chọn/giải thích scope.

Read tools có thể được chọn thích ứng, nhưng commit lane chỉ có một native create recipe. Dynamic discovery vẫn phải được chứng minh bằng cases có observations khác nhau dẫn đến tools/alternative khác nhau; không bắt task rõ đi qua Agent. Nếu baseline workflow tạo cùng kết quả nhanh/rẻ hơn, giữ workflow là kết quả hợp lệ.

Trong slice này vẫn cần current actor/consent, typed tools/output limits, bounded run/budget/admission, exact preview, native-create identity semantics, atomic grant/fence/receipt, duplicate/lost ACK/crash recovery và cancel/readback thật. Recovery user-visible nhỏ nhất là create→archive khi learner yêu cầu, không hứa generic structural undo. Không cần question/result tables hoặc Agent 2 để đạt task đầu.

Để ngoài slice đầu: raw CV/JD provider lane, external A04/research synthesis, arbitrary blank→save batch, broad multi-plan edits, learner-selected route writes, generic structural undo, private research/practice persistence và A25 Agent implementation. Manual CV/JD/management hiện hữu vẫn dùng bình thường. Đây là thu hẹp scope đề nghị, không loại khỏi vision hoặc tự sửa catalog.

## 7. Authority, quyết định và điều kiện trước implementation

[Master §10 R8/R9](../../../roadmap/MASTER-PRODUCT-PLAN.md#r8--grounded-ai-learning-help) vẫn yêu cầu authorization/evaluation riêng; R9 phụ thuộc R8 grounded evaluation. Chỉ đổi tên initiative thành G1 không bỏ dependency đó. [Master §8 disposition](../../../roadmap/MASTER-PRODUCT-PLAN.md#8-keep--rebuild--merge--remove--defer) còn loại CV/JD/interview-first khỏi active direction nếu chưa có amendment. Bộ đề xuất đã ghi conflict này qua D01, vì vậy không coi là hành vi vi phạm đã xảy ra; cần PO quyết định trước implementation.

[ADR-001](../../../decisions/ADR-001-consolidate-ai-into-learning-service.md) ủng hộ reuse owner topology; [ADR-003](../../../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md) không ủng hộ bus cho mọi Agent step. [ADR-014](../../../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md)/[ADR-015](../../../decisions/ADR-015-unified-claim-level-knowledge-state.md) giữ deterministic official grading/evidence, khác formative private feedback. [ADR-018](../../../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md) là Creator source/provider foundation có purpose riêng, không learner consent hoặc model qualification mới. [ADR-006](../../../decisions/ADR-006-course-versioning-and-publish-command.md)/[ADR-007](../../../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md)/[ADR-008](../../../decisions/ADR-008-assessment-lifecycle-and-grading-engine.md)/[ADR-009](../../../decisions/ADR-009-completion-decision-certificate-media-contracts.md) không cấp publish/assessment/completion authority cho Operator. Không thấy proposal yêu cầu phá các ranh giới này.

Các điều kiện để reviewer đề nghị chuyển sang thiết kế implementation sau authorization:

1. **Đóng F01/F02 trong contract**; không cần triển khai code để PO/reviewer hiểu được approved identity/effects sẽ kiểm thế nào.
2. **D01/D02/D03/D04:** PO chốt scope nhỏ, serving roles, một Operator, confirmation/undo; resolve dependency/authority bằng task riêng nếu cần. F03/F05 có thể đóng bằng việc defer rõ capability ngoài slice.
3. **D08/D09/D10 và F04:** chốt private processing/retention/recovery window, model/tool-call qualification, budgets/caps và pilot source manifest/evaluation. Không đòi phê duyệt D05–D07 ngay nếu external research/private generation/artifacts đều chưa thuộc scope được chọn.
4. Sửa F06 để bộ gửi builder có một deployment/trust-boundary interpretation rõ. Bảo toàn Master evaluation floors theo scope. Các cases đóng F01–F05 và negative cases grant/cancel/duplicate/in-flight revoke là bổ sung vào acceptance, không thay ≥60 R8/≥40 R9 hoặc tự giảm gate. “Task completed” không được thay cho claim quality/human usefulness.

**Quyết định cuối: CONDITIONAL GO cho architecture direction và đề nghị scope nhỏ; không approval triển khai.** Không có cơ sở bắt buộc xây Agent 2, dựng service/framework mới hoặc xây lại My Roadmap. Không có runtime/quality/human PASS từ báo cáo này.

## 8. Bằng chứng đã kiểm và giới hạn

- Đã đọc lại current design/case/action/decision docs; trace owner controller → service → command transaction → schema/types và composition/reconciliation; kiểm current-account guard, Course public projection/client, Career usage/JD-import boundaries, outbox pattern và các ADR liên quan. Source cho biết behavior được viết, không chứng minh deployed state.
- Đã kiểm structural XML/SVG cho năm view, tổng 67 edges có source/target hợp lệ; đối chiếu dynamic loop, confirmation/recovery và future Researcher ownership. Đã xem cả năm SVG bằng Playwright MCP/browser và kiểm text bounds: không có text ngoài canvas. Phát hiện containment mismatch F06; không tạo lại hoặc sửa diagram, không kiểm draw.io Desktop round-trip.
- Thử chạy normal test command: `pnpm.cmd --filter @lms/learning-service test test/roadmap/personal-roadmap-command.test.ts test/roadmap/personal-roadmap-structure.test.ts test/roadmap/personal-roadmap.service.test.ts`. **Exit 1 ở development-database wrapper: không xác minh được read-only Learning target; Vitest chưa chạy.** Không bypass guard, đổi ENV, tạo database hoặc kết luận assertion fail. Lệnh `pnpm` PowerShell shim trước đó bị execution policy chặn; đã dùng `.cmd` mà không đổi machine settings.
- Các service tests đọc để đối chiếu dùng Prisma mocks; dù chạy PASS cũng không chứng minh Serializable/lock races, cross-owner TOCTOU hoặc durable runner correctness. Không chạy API/browser/runtime/provider, migration, seed, benchmark hay thao tác tiền thật; không có Agent implementation mới để acceptance.
- Review không mở lại external provider documentation/model-price benchmark, frozen evidence hoặc human study. Privacy/security kết luận giới hạn ở paths/contracts đã đọc, không là pentest. Human usefulness/effectiveness/WTP vẫn **HUMAN VALIDATION PENDING**; thiếu người thật không bị dùng làm technical blocker.
- Chỉ thêm báo cáo này; giữ nguyên byte nội dung bộ thiết kế/sơ đồ hiện có và các thay đổi có trước. Không nâng tài liệu nào thành approved authority, không cập nhật Master hoặc tạo implementation plan.
