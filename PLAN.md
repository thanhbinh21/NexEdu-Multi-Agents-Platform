# NexEdu — Hoàn thiện Phase 17–18 và xác lập gate mở Phase 19

## 1. Kết luận review

**Chưa nên mở Phase 19. Bước tiếp theo là hoàn thiện các phần còn thiếu của 18-A/B/C trên implementation hiện có.**

Review ban đầu dựa trên source tại `e3f91c0` và working tree hiện tại. Phần implementation corrective đã được thực hiện theo plan này; runtime Neon và authenticated browser acceptance vẫn là residual.

Những cải thiện nên giữ:

- CLI bắt buộc cung cấp manifest và population.
- Có Zod validation và tách báo cáo theo population class.
- Public population đã bỏ `userId` và `notes`.
- Heartbeat dùng time bucket từ server; observation cũ không bị update khi replay.
- Đã có Web hook, hợp nhất các khoảng effort chồng lặp và kiểm tra hash payload.

Tuy nhiên, một số sửa chữa mới chỉ đạt một phần; claim `TECHNICAL READY` hiện vượt quá evidence.

| ID | Finding còn lại | Ảnh hưởng và owner |
|---|---|---|
| **R18-01** | `product-readiness-rehearsal.test.ts` dựng events/evidence trong bộ nhớ; `study-rehearsal.test.ts` đưa điểm fixture vào metrics. `cli-e2e.test.ts` gọi functions với mock Prisma, không chạy CLI thật. | Chưa chứng minh Web journey, Neon extraction hoặc hai path policy. Owner **18-B/C**, kế thừa gate Phase 16. |
| **R18-02** | CLI report không truyền `outcomeSpecifications`. Held-out metrics vẫn lấy mọi record `OUTCOME` có điểm; chưa áp dụng expected ledger, first eligible attempt, window và independence. | Main execution path chưa dùng đúng outcome contract. Owner **17**, thực hiện tại **18-A**. |
| **R18-03** | Analysis unit thiếu requirement version; record không có goal được phép khớp nhiều goal. Capture còn fallback vào goal duy nhất và version `v1`. Reviewer metric chưa lọc theo population class. | Có thể trộn context, population và mẫu số. Owner **17/18-A**. |
| **R18-04** | Objective extraction lọc trạng thái `ACTIVE` hiện tại; practical lấy `standingReviews[0]`, dùng tổng điểm `>=70`, luôn ghi purpose `TRAINING`. | Correction sau cutoff có thể làm mất historical evidence; disagreement bị bỏ qua; practical held-out chưa đi qua capture đúng nghĩa. Owner **17**, phối hợp producer **10/11**. |
| **R18-05** | Exposure chưa kiểm tra ownership/context; heartbeat UNIT/PRACTICAL chưa kiểm tra đầy đủ target/access; reviewer chỉ được kiểm tra role và không tự chấm. Hook ngừng gửi vĩnh viễn sau ba lỗi. Unit page còn dùng course-version ID thay pack-version ID. | Telemetry có thể sai nguồn hoặc mất dữ liệu sau lỗi mạng. Owner observation/Web trong **18-A**. |
| **R18-06** | Journey coverage chấp nhận mọi producer `RETRIEVAL`. Một learner có heartbeat khiến mọi learner được đánh dấu observed. Reviewer effort đếm toàn bộ practical records. | Coverage, effort và missingness vẫn có thể báo tốt hơn thực tế. Owner **17/18-A**. |
| **R18-07** | Capture chưa chỉ định isolation level; reviewer query vẫn lấy mọi review heartbeat. Chưa có staging thật; kiểm tra tồn tại rồi ghi file vẫn có race. Integrity verifier tin danh sách hash đầu vào. CLI còn log bundle chứa private population. | Chưa bảo đảm snapshot, phạm vi extraction, publication nguyên vẹn và privacy của logs. Owner **17/18-A**. |
| **R18-08** | Chưa có phase records 17–18; Phase 16 vẫn ghi R6 open. `PROTOCOL.md` và `PROTOCOL-18.md` chưa thống nhất authority. Protocol mô tả intervention chỉ đổi thứ tự, chưa phản ánh pruning theo gap. | Người thực hiện vẫn phải tự phân xử trạng thái và research direction. Owner documentation/**18-C**. |

Source chính: [capture.ts](/F:/khoaluan_final/nexedu/services/learning-service/src/measurement/capture.ts:180), [metrics.ts](/F:/khoaluan_final/nexedu/services/learning-service/src/measurement/metrics.ts:102), [CLI](/F:/khoaluan_final/nexedu/services/learning-service/src/scripts/metrics-learning.ts:104), [observation controller](/F:/khoaluan_final/nexedu/services/learning-service/src/foundation/observation.controller.ts:245), [product rehearsal](/F:/khoaluan_final/nexedu/services/learning-service/test/measurement/product-readiness-rehearsal.test.ts:1).

**Disposition:** giữ các kết quả unit tests đã ghi như historical evidence; bổ sung correction cho gate 18-A/B/C. Không gọi các lỗi trên là lỗi mới của Phase 19.

## 2. Thứ tự thực hiện và documentation bắt buộc

```text
Chuẩn hóa records và tạo tasks
        ↓
18-A: Hoàn thiện measurement — owner Phase 17
        ↓
18-B: Full product/runtime acceptance — owner Phase 16
        ↓
18-C: Study mechanism và technical rehearsal thật
        ↓
TECHNICAL READY
        ↓
17-U: Formative usability với người tham gia
        ↓
18: Feasibility, analysis plan và freeze
        ↓
RESEARCH READY → 19: Evaluation
```

Không renumber lịch sử. Không yêu cầu người tham gia thật để hoàn thành 18-A/B/C.

### Task đầu tiên: chuẩn hóa phase records

Khi implementation bắt đầu:

- Bổ sung `docs/phases/phase-17/` và `docs/phases/phase-18/`.
- Mỗi phase có `PLAN.md`, `TASKS.md`, `README.md`, `WALKTHROUGH.md`.
- Phase 18 dùng một plan và một task list, chia checkpoint A/B/C; không tạo thêm registry cạnh tranh.
- Phase 16 tiếp tục dùng record và acceptance matrix hiện có.
- Đưa nội dung nghiên cứu hiện hành về `docs/research/PROTOCOL.md`; `PROTOCOL-18.md` trở thành pointer có supersession notice.
- Root `PLAN.md` là entry point tới phase đang thực hiện; canonical roadmap giữ authority về thứ tự/dependency.

### Quy tắc task và walkthrough từ đây trở đi

**Trước implementation mỗi phase:** tạo task list có ID, outcome, owner, dependency, acceptance, planned verification và evidence cần thu thập.

**Sau mỗi task:** cập nhật trạng thái và evidence thực tế. Test pass không tự chuyển task có UI gate sang done.

**Sau mỗi phase hoặc khi bàn giao giữa chừng:** cập nhật walkthrough gồm:

1. Behavior đã thay đổi và lý do.
2. Cách đi qua flow bằng tài khoản development.
3. Kiểm chứng đã chạy và artifact.
4. Implementation, runtime acceptance, product validation, research evidence.
5. Residual, owner và bước tiếp theo.

Walkthrough Phase 17–18 được bổ sung từ source/evidence hiện có; không dựng retrospective tasks rồi đánh dấu tất cả đã hoàn thành. Phase chưa đạt gate vẫn có walkthrough, ghi rõ `PARTIAL`.

## 3. Detailed plan 18-A — Measurement đủ tin cậy

### A1 — Khóa analysis context và outcome contract

**Outcome:** capture và report dùng cùng một định nghĩa đo lường.

- Chuẩn hóa analysis key thành `subjectId × goalPlanId × requirementVersion`.
- Validate từng quan hệ subject–goal bằng dữ liệu owner; phát hiện goal thiếu, sai owner và duplicate.
- Bỏ fallback goal duy nhất, version `v1` và việc cho evidence không goal khớp mọi goal.
- Thêm outcome specifications và expected outcome observations vào bundle; CLI report phải đọc chúng.
- Expected observation có specification, analysis key, anchor, window, source/version references và eligibility.
- Chưa cấu hình outcome thì report `NOT_AVAILABLE` với lý do; không tự quay lại denominator dựa trên attempts.

**Gate:** cùng learner có hai goals hoặc hai requirement versions không dùng chéo evidence; learner không submit vẫn có expected observation khi đủ eligibility.

### A2 — Observation có authorization và recovery

**Outcome:** measurement phản ánh đúng actor, target và context đang sử dụng.

- Dùng chung resolver cho heartbeat/exposure: kiểm tra goal ownership, target mapping, published version và access qua owner contracts.
- Reviewer effort dùng cùng authorization boundary với action review, không chỉ kiểm tra role.
- Creator preview không tạo learner effort; không dùng legacy Creator goal plan làm lý do tự mở lại learner journey.
- Resolve pack-version ID từ published pack; không thay bằng course-version ID hoặc chuỗi tự ghép.
- Dùng `clientOperationId` ổn định cho retry, được scope theo actor; server bucket và interval union tiếp tục chống double counting.
- Hook chỉ ghi khoảng hoạt động đã quan sát; reset khi đổi context, hidden/resume và unmount.
- Sau lỗi mạng, retry có giới hạn và phục hồi khi online; không ngừng instrumentation vĩnh viễn.
- Visibility/interaction tiếp tục được gọi là **client-reported signals**, không phải server xác minh người dùng thực sự học.

**Gate:** forged target/context bị từ chối; retry không tăng effort; đổi tab/goal không gán thời gian cho context sai; mạng phục hồi thì observation tiếp tục.

### A3 — Capture đúng cutoff và producer lineage

**Outcome:** correction hoặc thay đổi sau cutoff không làm sai trạng thái tại cutoff.

- Objective: resolve correction chain theo thời điểm; xuất item/criterion results và pinned mapping. Không lọc chỉ bằng trạng thái `ACTIVE` hiện tại.
- Practical: giữ các effective review cùng tồn tại; thể hiện conflict; áp dụng published criterion pass conditions thay ngưỡng tổng cố định.
- Retrieval: dùng attempt snapshots, source provenance, due time và purpose đã pin; thiếu dữ liệu phải có exclusion.
- Context từ producer/event phải có liên kết chính xác tới submission/attempt và requirement snapshot; không suy ra bằng “event cuối của entity”.
- Practical held-out cần purpose/specification context do server pin khi tạo submission. Dùng cùng submit/review flow; không để collector tự gắn `OUTCOME` theo tên task.
- Bổ sung provenance vào owner schema bằng migration additive nếu nguồn hiện tại chưa lưu được; legacy thiếu provenance được ghi nhận rõ, không backfill bằng suy đoán.

Capture dùng `RepeatableRead` cho các truy vấn Learning trong cùng snapshot; gọi service khác ngoài transaction. Prisma hỗ trợ isolation này; `$transaction` không tự đảm bảo mọi query thấy cùng snapshot khi dùng mặc định PostgreSQL. [Prisma transactions](https://www.prisma.io/docs/orm/v6/prisma-client/queries/transactions).

**Gate:** correction sau cutoff không đổi historical result; review disagreement không bị mất; practical outcome thực sự xuất hiện từ production producer.

### A4 — Tính metrics từ expected observation ledger

**Outcome:** numerator, denominator và missingness có thể giải thích từng dòng.

- Delayed và held-out dùng chung eligibility resolver: đúng goal/requirement, specification, item/rubric version, window, independence và cutoff.
- `requiresDemonstratedPrior` phải có demonstrated event hợp lệ; không thay bằng goal activation hoặc thời gian tạo report.
- Chọn attempt hợp lệ đầu tiên theo protocol; correction của attempt đó cập nhật quyết định effective, không chọn retry điểm cao nhất.
- Tách `expectedCount`, `observedValidCount`, `passedCount` và missing breakdown.
- Pass rate trên observed và coverage trên expected là hai metric riêng; missing không tự thành failed.
- Held-out mean dùng cùng rubric/scale đã khóa, một outcome hợp lệ cho mỗi expected observation.
- Journey coverage có stage definition rõ; TRAINING/PERSONAL không thay delayed verification.
- Effort tính missingness theo từng analysis unit. Không có observation hợp lệ trả `null/NOT_INSTRUMENTED`, không coi là zero effort.
- Reviewer metric lọc population, goal và submissions trước khi tính; đếm submission duy nhất, không đếm criterion records thành nhiều bài.

**Gate:** missing, contaminated, invalid và incomplete không biến thành observed; thêm fixture thuộc class khác không thay report hiện tại.

### A5 — Bundle reproducible, publication an toàn

**Outcome:** report chạy offline từ bundle hoàn chỉnh, có kiểm tra integrity và không lộ private mapping.

- Tách private capture input khỏi public return/log; CLI chỉ log run ID, counts, artifact path và hashes.
- Validate public population và mọi payload khi report.
- Hash manifest phải có danh sách file bắt buộc cố định; kiểm tra overall hash, format version và tên file hợp lệ.
- Dùng exclusive run reservation, staging directory và publish sau khi ghi đủ payload. Reader từ chối bundle chưa finalized.
- Không ghi đè bundle/report cũ; concurrent capture cùng run identity chỉ một tiến trình được publish.
- Sort bằng stable identifiers để output và reviewer pseudonyms không phụ thuộc thứ tự query tình cờ.
- Query reviewer events theo submission IDs trong scope ngay tại database.

Dùng `node:fs`/`node:crypto` hiện có; exclusive file creation bằng `wx` đã được Node hỗ trợ. Hash trong cùng bundle xác minh tính nhất quán, không được mô tả như chữ ký chống người có quyền thay toàn bộ bundle. [Node filesystem](https://nodejs.org/api/fs.html).

**Gate:** sửa/xóa payload hoặc hash entry bị phát hiện; hai capture cùng đích không ghi đè nhau; CLI logs không chứa user mapping/notes.

### A6 — Verification và walkthrough Phase 17

- Viết regression tái hiện R18-02…07 trước khi sửa từng behavior.
- Chạy CLI thật trên Neon development qua package script hiện có.
- Fixture chuẩn bị preconditions; attempts/reviews cần kiểm chứng được tạo qua production flows.
- Chạy capture → verify → report, rồi chạy report offline lần nữa và đối chiếu kết quả.
- Cập nhật Phase 17 tasks, closeout và walkthrough; Phase 18-A chỉ đóng khi production extraction/report path đạt gate.

## 4. Detailed plan 18-B/C và các tối ưu phù hợp

### 18-B — Full product acceptance

**Problem:** helper tests chưa chứng minh người dùng hoàn thành task trên website.

**Thực hiện:**

1. Đối chiếu UI01–UI15 trong Phase 16; giữ evidence còn phù hợp revision, chạy các scenario thiếu hoặc bị thay đổi bởi telemetry.
2. Dùng Playwright MCP qua Web → Kong → owner services → Neon cho learner/reviewer, correction, goal switch, retry, revoked access và version change.
3. Chạy tiếp Creator application → approved self-publish → learner access, cùng owner isolation và preview boundaries.
4. Kiểm tra network recovery đồng thời ở product mutation và observation.
5. Kế thừa keyboard/mobile/zoom/accessibility gate hiện có; sửa đúng owner capability.
6. Đưa các regression lặp lại được vào `tests/e2e` bằng config hiện có và một worker.

**Gate:** mỗi scenario có expected/actual, revision, content/policy references và artifact. Không dùng events tự dựng để thay UI acceptance.

**Closeout:** cập nhật Phase 16 README/TASKS/WALKTHROUGH; ghi rõ phần acceptance mới hỗ trợ 18-B. Không gọi technical acceptance là validation với learner thật.

### 18-C — Hai intervention thực sự chạy và rehearsal tái tạo

**Problem:** hai population fixture có điểm khác nhau chưa chứng minh control/treatment được triển khai.

**Thực hiện:**

1. Khóa mô tả intervention: control học fixed curated units; treatment chọn/bỏ units theo knowledge gap và giữ prerequisite. Không mô tả chỉ là đổi thứ tự.
2. Pin server-owned study assignment theo analysis context: arm, content, requirement và path-policy version. Browser không được tự chọn arm.
3. Reuse path service; chỉ thêm deterministic fixed-path branch cho study cohort. Product ngoài study giữ flow hiện hành.
4. Giữ cùng content pool, check, rubric, retrieval policy và mức hỗ trợ; ghi path/exposure thực tế của mỗi arm.
5. Cung cấp held-out task qua task/review flow hiện có với purpose và specification được pin. Không đưa nó vào training/recommendation/pruning.
6. Rehearsal bằng test users đi qua cả hai path thật, nộp outcome, nhận review, capture và report.
7. Thêm scenario result bằng nhau, treatment thấp hơn, thiếu outcome, contamination và protocol deviation.

**Protocol:** một primary outcome held-out transfer; effort là secondary. Không dùng câu “tương đương hoặc vượt trội với thời gian tối ưu hơn” làm claim mặc định. Non-inferiority, superiority, sample rationale và công cụ statistical inference chỉ được khóa tại feasibility gate tương ứng.

**Gate:** artifact truy được từ assignment → actual path/exposure → outcome → report; có thể kết luận pipeline hoạt động dù fixture treatment thấp hơn control.

**Closeout:** viết walkthrough Phase 18, tách `TECHNICAL READY` khỏi `RESEARCH READY`.

### Tối ưu nên thực hiện trong scope

| Tối ưu | Lý do |
|---|---|
| Typed Prisma payloads thay `any` ở capture boundary | Bắt sai tên field/context và giảm việc mock che lỗi query. |
| Index bằng `Map` theo analysis key/specification | Tránh lặp `.filter()` toàn dataset cho mỗi learner/goal; đồng thời làm scope rõ hơn. |
| Lọc reviewer/submission tại DB; select đúng columns | Giảm dữ liệu nạp và phạm vi có thể bị lẫn. |
| Một outcome resolver dùng cho cả report và tests | Ngăn helper tests dùng nhánh khác CLI thật. |
| Một observation authorization/context resolver | Ngăn heartbeat đã sửa nhưng exposure còn bỏ sót. |

Chưa cần Redis, streaming platform, queue, AI hoặc analytics infrastructure. Chỉ thêm pagination/index DB khi số liệu query/capture thực tế chứng minh cần; không tối ưu dựa trên giả định tải lớn.

## 5. Verification, exit gates và handoff

### Verification bắt buộc

- Regression cutoff trước/sau correction; mixed criterion pass/fail; reviewer conflict.
- Cùng learner nhiều goals/requirement versions; FORMATIVE/FIXTURE không tác động MAIN_STUDY report.
- Outcome không submit, ngoài window, thiếu due/provenance, contaminated, retries và correction.
- Không heartbeat so với heartbeat hợp lệ; overlap nhiều tab; context switch; offline → online.
- Bundle thiếu file/hash entry, corrupted payload, concurrent capture, private data trong stdout.
- CLI thật → owner Neon extraction → offline report.
- UI acceptance và hai intervention qua website thật.

Chạy focused tests trước, sau đó build/typecheck/lint đúng package bị sửa. Schema đổi mới chạy validate/generate và migration trên đúng owner Neon development. Không chạy toàn workspace hoặc dựng test stack mới theo mặc định.

### Gate cuối

| Gate | Điều kiện |
|---|---|
| **18-A / Phase 17 technical closure** | Context, lineage, expected outcomes, metrics và bundle được kiểm chứng trên production path. |
| **18-B / Phase 16 acceptance** | Matrix UI hiện hành đủ artifact; không còn defect chặn core tasks hoặc integrity/access. |
| **18-C / TECHNICAL READY** | Hai intervention và outcome pipeline chạy thực bằng synthetic/test users; protocol có authority duy nhất. |
| **RESEARCH READY** | Formative round, participant/reviewer capacity, consent, feasibility, analysis và freeze hoàn tất. |
| **Phase 19** | Thực hiện study theo gate đã chọn; kết luận phù hợp dữ liệu, kể cả kết quả âm. |

**Defaults:** giữ stack hiện hữu và Neon; không commit tự động; không thay dữ liệu production/shared. Dev fixtures được tạo/cleanup theo phạm vi đã cho phép, nhưng không seed trực tiếp measurement result hoặc achievement để làm gate pass.

Đợt implementation tiếp theo thực hiện **tasks/documentation → 18-A → 18-B → 18-C**. Người tham gia thật không chặn đợt này; Phase 19 nghiên cứu vẫn cần research gate riêng.

## Execution update — 2026-09-09

- Phase 17 task records và Phase 18 task records đã được tạo trước implementation.
- Measurement/context corrective slice đã được implement; practical capture theo rubric criterion đã được bổ sung; focused measurement/observation tests đạt `58 passed`.
- Shared types đạt `31 passed`; Learning Service build và Web Client typecheck đạt.
- Full Learning Service run đạt `45 files, 188 tests passed` khi cho phép child processes; CLI process tests đạt `2/2`.
- Playwright MCP smoke render của home/login đạt. Auth/Kong không chạy nên authenticated journey chưa được nghiệm thu.
- Phase 17/18 vẫn giữ trạng thái `PARTIAL`; chưa mở Phase 19 và chưa claim `TECHNICAL READY` mới.
