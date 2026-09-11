# Phase 16 — Full learning-loop runtime và UI acceptance

**Status:** `IMPLEMENTATION IN PROGRESS — R1–R5 IMPLEMENTED / R6 FINAL ACCEPTANCE OPEN`
**Ngày:** 2026-09-07  
**Baseline khảo sát:** `d228bbbbdd615d869baace018fe7c7243e715187`.  
**Dependency:** [Nhóm 14–15](../phase-14-15/PLAN.md) đạt exit gate; producer capabilities được sử dụng từ 9–13 có evidence tương ứng.  
**Authority:** [Roadmap](../../roadmap/ROADMAP.md); Phase 16 vẫn riêng, owner F9.

## 1. Problem, goal và giới hạn

API integration, render checks và capability tests chưa chứng minh learner/reviewer hoàn thành toàn learning loop bằng UI. Cần kiểm tra context, evidence và recovery qua các service thật để có baseline vận hành cho measurement/research.

**Outcome:** learner đi từ active goal → knowledge gap → minimal units → practice/review → knowledge update → verification → achievement/next goal; reviewer xử lý submission và correction bằng UI. Có evidence cho các failure paths quan trọng, không phải chỉ một happy path.

**Trong scope:** durable browser scenarios, fixture setup có provenance, cross-capability integration defects, retry/resume/access/version handling, task-blocking accessibility, reviewer/support handoff, candidate baseline record.

**Ngoài scope:** thêm capability learning engine, đổi mastery/path semantics, dashboard mới, measurement pipeline Phase 17, tuyển người/thesis protocol, retention/effectiveness claim, AI/Agent, career, coding sandbox hoặc ops infrastructure mới. Nếu thiếu capability, reopen owner; không dùng Phase 16 thành “fix everything”.

Phase 16 là acceptance của hệ thống đã có. Nó không dùng UI tests để hợp thức hóa các gate còn thiếu ở Phase 10–15.

## 2. Gate đầu vào và source sử dụng

| Dependency | Evidence phải có trước acceptance run |
|---|---|
| Phase 13 | Published criterion mappings; objective/practical/retrieval lineage; correction/conflict/freshness; unified revision; empty-state proof một mình không đủ. [Record hiện tại](../phase-13/README.md) vẫn ghi producer verification pending. |
| Checkpoint 14 | Unit path/prerequisites/eligibility/reasons và direct unit access hoạt động với knowledge states khác nhau. |
| Checkpoint 15 | Next actions có target thật, canonical context refresh, goal closure/correction và legacy cutover đã verify. |
| Owner 9–12 | Check submission, human review/revision và retrieval purposes chạy đúng; learner-authored/held-out evidence không tạo false-ready. |
| Dev environment | Xác nhận target Neon dev theo owner; test accounts/roles hợp lệ; published backend pack và access; không thiếu secrets bắt buộc. |

Source cần recheck đầu implementation: [E2E config](../../../tests/e2e/playwright.config.ts), [existing E2E](../../../tests/e2e/phase72.spec.ts), [root scripts](../../../package.json), [Foundation controller](../../../services/learning-service/src/foundation/foundation.controller.ts), [KnowledgeStateService](../../../services/learning-service/src/foundation/knowledge-state.service.ts), [Course goal pack](../../../services/course-service/src/goal-pack/goal-pack.controller.ts), [Web foundation panel](../../../apps/web-client/src/components/learning/learning-foundation-panel.tsx).

Existing Phase 7.2 browser suite có nhiều core operations qua `page.request`; có ích cho API verification nhưng không được đổi nhãn thành full UI acceptance. Ghi thiếu hụt theo scenario thay vì suy PASS từ tên file E2E.

## 3. Technical approach

| Phần | Reuse | Custom phần nhỏ | Lựa chọn và boundary |
|---|---|---|---|
| Browser journey | Playwright hiện có, config `tests/e2e/playwright.config.ts`, một worker | Capability-named specs và helpers nhỏ trong `tests/e2e` | Không test runner/server/toolchain theo phase; không thay production path bằng simulation. |
| Assertions | Role/label/test-id locators, auto-waiting assertions, trace/screenshot on failure | Assertions business outcome/context/evidence refs | Không fixed sleep hoặc `.nth()` phụ thuộc thứ tự DOM để chứng minh đúng target. |
| Accessibility | `@axe-core/playwright` đã cài | Keyboard/focus/error/zoom checklist | Automation cộng manual check; không tự gọi đạt WCAG toàn app. |
| Setup và isolation | Existing owner seed/authoring APIs/scripts, Neon dev | Scoped fixture manifest, repeatable cleanup theo IDs | Không mới DB/container chỉ để chạy E2E; không broad reset user data. |
| Security/recovery | Kong, owner guards, existing API test patterns | Supplemental negative API tests và network interruption | Không inject trusted headers thẳng service rồi gọi đó là gateway acceptance; không mock successful backend decisions. |
| Evidence | Existing `docs/evidence`, test artifacts và phase records | Scenario manifest expected/actual/revision/limits | Không analytics stack hoặc study collector mới. |

Playwright khuyến nghị kiểm tra hành vi người dùng, test isolation và locators/assertions có auto-wait. Áp dụng cho các specs mới thay cho delay theo cảm tính. [Playwright best practices](https://playwright.dev/docs/best-practices).

Axe phát hiện được một phần lỗi; accessibility cần kết hợp kiểm tra thủ công. Gate ở đây là các core tasks trong scope, không phải chứng nhận toàn hệ thống. [Playwright accessibility testing](https://playwright.dev/docs/accessibility-testing).

## 4. Environment và dữ liệu

### 4.1. Normal runtime path

```text
Learner / reviewer browser
        → Web và server actions → Kong
        → Auth / Course / Learning owner services → owner Neon databases
```

Reuse servers đang chạy. Chỉ khởi động services cần cho scenario; Kafka dùng khi normal enrollment/event flow cần, không bỏ production boundary để giảm tải. Media/payment/notification chỉ chạy nếu scenario thực sự dùng; không bắt optional ops stack hoặc external payment provider trở thành điều kiện cho learning pilot free container. Không tạo PostgreSQL local.

Xác nhận config bằng tên key và target metadata an toàn, không in connection strings/JWT/secrets. Missing credential là blocker của phần tích hợp đó, không tự tạo token hay tắt auth/TLS. Không stop service do user chạy khi cleanup.

### 4.2. Quyền dev/test và fixture manifest

User đã cho phép seed/sửa/xóa old dev/test data trong phạm vi development để phục vụ verification. Không cần giữ compatibility dữ liệu dev lỗi semantics. Trước mutation phải xác định exact Neon target, owner, IDs và cascade; ngoài phạm vi dev được phép thì dừng mutation và báo rõ.

Manifest tối thiểu:

- Run ID, source revision và dirty diff identity nếu có; versions của pack/content/requirements/policies.
- Target owner/database alias đã xác minh, account roles, entity IDs và seed provenance; không chứa credentials.
- Nhóm **system content**: backend pack/units/check definitions/tasks/rubrics dùng thật, có thể giữ lại.
- Nhóm **ephemeral learner fixtures**: novice, partially demonstrated, due verification, conflict/correction, other learner, no access. Ghi setup bằng seed hay API/UI.
- Cleanup plan: chỉ IDs của run/old dev fixtures đã xác nhận; giữ seed system content và dữ liệu người dùng không thuộc run. Không xóa migration history.

Seed qua existing entry points/owner flows; helper mới nếu cần nằm trong test/seed tree hiện có, không service mới. Seed đúng history là precondition của scenario, không là evidence rằng UI đã tạo history đó. Không insert projection/path/achievement mong muốn để làm assertion PASS.

### 4.3. Delayed verification mà không giả longitudinal evidence

- Novice flow chứng minh đến DEMONSTRATED và WAIT_UNTIL khi delay chưa đủ; không chờ nhiều ngày để close technical gate.
- Scenario tiếp nối dùng fixture có trusted, versioned prior evidence đủ tuổi và verification item đã due; **response/grading/achievement mới** phải được tạo qua Web và server thật.
- Fixture overdue/due/not-yet-due chuẩn bị trước scenario. Không sửa DB giữa core actions để làm clock/proof nhảy qua gate; không rút ngắn âm thầm delay của published pack.
- Playwright Clock kiểm soát browser timers/Date; suy ra nó không tự dịch thời gian của NestJS/Neon. Chỉ dùng cho UI timer behavior, không chứng minh server delayed gate. [Playwright Clock](https://playwright.dev/docs/clock).
- Kết quả chứng minh technical handling của delayed evidence, không chứng minh learner retention sau khoảng trì hoãn thực tế. Fixture/participant distinction chuyển rõ sang Phase 17.

## 5. Acceptance matrix

Tất cả rows bắt buộc trong scope phải có kết quả và artifact. “API only”, skipped hoặc fixture assertion không thay UI evidence. Chuẩn bị preconditions bằng API/seed được phép; cột “Thực thi” xác định phần phải làm qua browser.

| ID | Scenario / setup | Thực thi và expected outcome | Owner nếu fail |
|---|---|---|---|
| UI01 | Novice, published backend pack, valid free-course access | Login → chọn pack/goal → UNKNOWN → path có prerequisite/reasons → mở đúng unit trực tiếp, không cần xong course. UI chọn context được server lưu. | 9/13/14–15 |
| UI02 | Từ UI01 | Học/acknowledge → knowledge check qua UI → server feedback → updated claim/path/action. Không answer-key leak; browser correctness không authority; điểm tổng không chứng minh mọi criterion. | 10/13/14–15 |
| UI03 | Practical task mapped | Learner submit → reviewer account queue → rubric review → learner feedback → request revision/resubmit/correction. History còn, knowledge state cập nhật đúng. | 11/13/14–15 |
| UI04 | Đủ demonstrated, chưa due | Instruction đã biết được bỏ nhưng verification còn; UI WAIT_UNTIL hoặc next independent action, không false goal achieved. | 12/13/14–15 |
| UI05 | Prior trusted evidence đủ tuổi, delayed item due | Learner mở verification và submit qua UI → new server attempt → VERIFIED nếu đạt chuẩn → goal explanation → chọn next goal. Không tự complete course/certificate. | 12/13/14–15 |
| UI06 | TRAINING/PERSONAL/DELAYED_RECALL/OUTCOME fixtures | Training due → response → feedback → next schedule; personal không mastery; held-out OUTCOME không vào training/action/pruning; delayed/outcome không reschedule thành training. Ghi API supplemental nếu outcome không có product UI trong scope. | 12/13 |
| UI07 | Achieved/demonstrated fixture + new review correction/failure/conflict | Thực hiện correction bằng reviewer UI; refresh learner → state/path/action/achievement thay đổi; historical decision còn. Không lấy điểm cao nhất để xóa disagreement. | 11/13/14–15 |
| UI08 | Hai goals/packs, gồm cùng goal category | Switch bằng UI, back/forward, reload, hai tabs và response đến trễ → không hiển thị/mutate goal cũ thành goal mới. Retry stale context có recovery rõ. | 13/14–15 |
| UI09 | Pending review, unmet mapping/access, no eligible action | UI giải thích WAIT_REVIEW/BLOCKED; action độc lập vẫn dùng được; no-action không đồng nghĩa achievement. Resume không mắc vòng lặp instruction. | 14–15 |
| UI10 | Mutation đang gửi, double-click, network response mất | Submit/retry/resume qua UI không tạo attempts/reviews/achievement trùng; giữ user input thích hợp; feedback cùng operation, không silently success. Kiểm tra provenance/count bằng read-only/API bổ trợ. | Producer 10/11/12, consumer 14–15 |
| UI11 | Access bị revoke sau khi render; pack retire/new publish | Click stale action bị owner chặn; UI refresh/rebind rõ, không auto latest hoặc bypass quyền qua deep link. Version/action references không bị thay ngầm. | Course/access owner, 14–15 |
| UI12 | Owner/network unavailable rồi khôi phục | Loading/error/retry bằng UI, không giả thiếu năng lực hoặc mất enrollment; không dùng stale eligibility như quyền mới. Có thể abort request để tạo lỗi, không mock business success. | Integration 16 hoặc capability owner |
| UI13 | Learner khác và reviewer role giới hạn | UI không mở submission/evidence của người khác. Supplemental Kong API checks cho forged context/IDs/header, answer-key/raw data leakage; gắn nhãn API evidence riêng. | Auth/Course/Learning owner |
| UI14 | Core learner + reviewer surfaces | Axe + keyboard-only: tab/focus/dialog/error feedback, loading announcements, 200% zoom; screen-reader spot-check nếu có môi trường. Task-blocking lỗi phải sửa rồi retest. | UI capability owner; integration 16 |
| UI15 | Một tình huống blocked cần handoff | Learner thấy explanation/recovery, reviewer biết pending/revision; support tái hiện từ run/context/trace refs và runbook mà không sửa DB để giải quyết journey. | 14–15/16 |

UI02/03/05 cần producer → projection proof thật; read-only API/DB observations chỉ xác nhận lineage sau UI, không thay core actions. UI06 không mở held-out authoring feature mới chỉ để đóng Phase 16: exclusion khỏi learner flow và producer contract được kiểm tra đúng scope, full held-out measurement ở 17–18.

Screen-reader check chưa có môi trường phải ghi pending, không gọi AX tree dump là screen-reader acceptance. Mọi mandatory gate chưa có evidence đều ngăn close, trừ khi có quyết định thay scope minh bạch trước closeout.

## 6. Ordered execution slices

| Slice / dependency | Công việc và output | Gate |
|---|---|---|
| A00 — entry | Đọc closeout 13/14–15 và producer evidence, map matrix tới capabilities/routes/source. Ghi missing gate với owner. | Không bắt đầu acceptance run khi capability cần dùng còn thiếu; không đổi tiêu chí để chạy qua. |
| A01 — sau A00 | Environment/run manifest; verify exact dev targets; prepare scoped content/accounts/fixtures bằng current seed/owner flow. | Reproducible setup, versions đủ mapping; biết cái gì giữ/xóa, không secrets trong artifacts. |
| A02 — sau A01 | Viết durable tests trong `tests/e2e`, ví dụ `goal-learning-journey.spec.ts`; browser contexts learner/reviewer riêng. UI01–05 và relevant UI06. | Golden novice và due-resumption paths PASS qua normal runtime; không page.request thay core tasks. |
| A03 — sau A02 | Recovery/context tests, ví dụ `goal-learning-recovery.spec.ts`; UI07–13. Defect triage và sửa đúng owner. | Correct retry, correction, concurrent context, access/version and outage recovery; không false-ready hoặc leak. |
| A04 — sau A03 | Axe và manual core-task accessibility/reviewer-support handoff; UI14–15. | Không integrity/auth/accessibility defect chặn core task; manual record ghi người/công cụ/scope. |
| A05 — sau A04 | Chạy focused regression sau fix; final matrix trên candidate source/content/policy revisions đã chốt; cleanup ephemeral IDs và verify cleanup. | Evidence final state đầy đủ; không dùng stale pre-fix result; không cần chạy lại vô hạn những checks không bị ảnh hưởng. |
| A06 — sau A05 | Closeout, walkthrough, F9 disposition, capability status và measurement handoff. | Exit gate mục 8 đạt; candidate baseline đủ cho Phase 17, chưa freeze main study. |

Triage rule: harness assertion/fixture setup sai thì sửa test; actual integration wiring/recovery bug nhỏ thuộc 16; missing or incorrect learning capability reopen owner 9–15. Ghi defect → owner → fix revision → retest scenario. Không dùng raw DB patch/workaround để né lỗi product.

## 7. Verification commands và evidence contract

Các bước sau dành cho implementation/verification, **không chạy trong lượt lập plan**:

1. Read-only status/target/config check, kiểm tra service health normal routes. Reuse workspace/toolchain/servers.
2. Nếu có code fix, chạy test hẹp ở package owner trước; Prisma validate/generate/migrate status/deploy chỉ khi schema của owner đổi và exact dev target đã xác nhận. Phase 16 không mặc định có migration.
3. Chạy browser specs mới qua script có sẵn, một worker, theo slice:

   ```text
   pnpm test:e2e goal-learning-journey.spec.ts --workers=1
   pnpm test:e2e goal-learning-recovery.spec.ts --workers=1
   pnpm test:e2e --grep @goal-learning-a11y --workers=1
   ```

   Tên specs/tag là đề xuất sẽ tạo trong test tree hiện có. Manual checks có record riêng; script PASS không thay manual gate.
4. Build/typecheck/lint chỉ packages bị sửa; existing related regression cho access/completion/assessment/review/retrieval. Nếu stale compiled tests gây lỗi, phân loại và sửa/config scope có căn cứ; không che failure bằng đổi label PASS.
5. Capture final matrix, cleanup scope và trạng thái processes; stop những process task tự start khi không còn cần, giữ user servers và system seed được chỉ định.

Mỗi evidence record gồm scenario ID, timestamp, source commit + working-tree identity nếu có, versions, environment aliases, seed/preconditions, browser actions, expected/actual, trace/request/context/evidence refs, artifact path và limitations. Redact tokens/cookies/answer keys; traces có dữ liệu nhạy cảm giữ trong local ignored artifacts, không commit thô.

Source events/provenance phải đủ truy vết các quyết định; không dựng analytics trong 16. Nếu thiếu lineage tại producer, trả owner sửa trước khi acceptance. Phase 17 định nghĩa dataset/measurement, denominator/missingness và research-purpose export sau.

## 8. Exit gate và handoff

Phase 16 chỉ đóng khi:

- Entry gates đạt và toàn mandatory matrix có evidence đúng cấp UI/API/manual đã ghi; không skipped→PASS.
- Learner/reviewer hoàn thành core tasks qua UI, không cần API client hoặc DB edit trong main journey.
- Success, retry/resume, correction, stale context, revoked access/version và keyboard flow đều được chứng minh trên final relevant revisions.
- Không critical integrity/authorization hoặc task-blocking accessibility/capability defect trong scope; residual nonblocking có owner và ảnh hưởng cụ thể.
- Evidence/fixture versions và cleanup có thể kiểm toán; system content dùng thật được phân biệt với synthetic learner outcomes.
- Loop hoạt động không cần Agent, optional ops stack hay external technology mới.

Closeout tạo `README.md`, `WALKTHROUGH.md` trong thư mục này và evidence record dưới `docs/evidence`; cập nhật F9, capability register, phase index và roadmap. Ghi riêng bốn trục:

| Trục | Claim tối đa khi technical matrix PASS |
|---|---|
| Implementation | Capabilities/integration trong scope có source và checks tương ứng. |
| Runtime acceptance | UI/API/manual scope đã chứng minh, ghi residual rõ. |
| Product validation | Chưa được chứng minh chỉ bằng fixture; không tự suy learner thấy hữu ích. |
| Research evidence | Chỉ evidence vận hành/instrumentation readiness; không mastery validity, retention hoặc effectiveness result. |

**Mở khóa tiếp theo:** Phase 17 learning-outcome measurement. Candidate baseline 16 không phải Phase 18 study freeze. Agent/optimization chỉ mở proposal có problem/evidence/measurement riêng, không thuộc acceptance bắt buộc; không thay treatment đang freeze. Career không quay lại critical path. Closeout không tự triển khai Phase 17.

## 9. Decisions cần duyệt cùng plan

1. Giữ Phase 16 là gate riêng; thiếu capability trả owner, không hạ acceptance thành API-only.
2. Dùng normal runtime và scoped Neon dev fixtures theo quyền đã cấp; giữ system content, cleanup test IDs rõ ràng.
3. Tách novice-to-demonstrated và due-verification-resumption scenarios để đóng technical gate; không giả chúng là longitudinal learner outcome.
4. Kết hợp Playwright/axe và manual accessibility; chưa có evidence bắt buộc thì ghi pending, không gọi full acceptance.
5. Chỉ mở Phase 17 sau evidence gate; không thêm Agent/framework, protocol hoặc participant study trong Phase 16.
