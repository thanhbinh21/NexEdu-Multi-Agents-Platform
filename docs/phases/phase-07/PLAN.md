# Phase 7 Master Plan — Evidence-gated Product Evolution (historical predecessor)

> **Current authority — 2026-09-06:** Phase 7 remains historical implementation/provenance. The current execution roadmap is [`../../roadmap/ROADMAP.md`](../../roadmap/ROADMAP.md), with product direction in [`../../product/STRATEGY.md`](../../product/STRATEGY.md). Do not open Phase 7.3 automatically; career expansion is conditional after foundation evidence.

**Trạng thái Phase 7:** `7.1 IMPLEMENTED — EXIT GATE BLOCKED; 7.2 IMPLEMENTED — EXIT GATE BLOCKED`
**Ngày rà soát:** 2026-09-05
**Historical strategic authority at the time:** [`../../discovery/00-strategic-master-plan.md`](../../discovery/00-strategic-master-plan.md)
**Historical phase authority:** tài liệu này từng là source of truth cho cấu trúc, thứ tự, dependency, status và opening gate của Phase 7.
**Historical implementation authority:** Phase 7.1 và Phase 7.2 plans từng là authority cho implementation tương ứng. Các claim này không mở lại Phase 7; residual hiện thuộc roadmap Phase 8–19.

## 1. Vai trò của Phase 7

Phase 7 là phase lớn nằm dưới project strategic master plan. Nó chuyển các directional decisions trong strategic master thành một chuỗi outcome có thể mở tuần tự, mỗi sub-phase có scope, dependency, acceptance evidence và exit gate riêng.

Phase 7 tập trung đưa Core LMS hiện có tới một sản phẩm học công nghệ hiện đại, nhất quán và có bằng chứng sử dụng thực tế. Ưu tiên chung là:

- learner value và meaningful learning outcome;
- role-complete journeys cho Student, Instructor và Admin;
- product truth, data integrity và operational supportability;
- evidence-gated delivery thay vì mở rộng feature theo danh sách;
- reuse Core LMS, Neon, Kong và các owner service hiện có trước khi cân nhắc capability mới.

Phase 7 không tự thay thế strategic thesis, feature scorecard, north-star hoặc research guardrails trong [strategic master plan](../../discovery/00-strategic-master-plan.md). Không tạo service, database, topic, framework, AI/ML hoặc infrastructure mới nếu strategic evidence và sub-phase plan chưa chứng minh cần.

## 2. Phase map tổng thể

Phase 0–6 là historical predecessor record và không bị thay đổi bởi master plan này. Phase 0 đã cung cấp baseline Product Truth/Acceptance Recovery làm entry evidence cho Phase 7; nó không phải một sub-phase mới bên trong Phase 7.

```text
Historical Phase 0 baseline — CLOSED/PASS
              |
              v
Phase 7.1 — Role-complete Pilot LMS       IMPLEMENTED / EXIT GATE BLOCKED
              |
              v
Phase 7.2 — High-value Learning Foundation IMPLEMENTED / EXIT GATE BLOCKED
              |
              v
Phase 7.3 — Conditional Career Expansion  CANDIDATE / NOT OPENED

Research / Experimental lane              CANDIDATE / NOT OPENED
(independent promotion gate; not in the committed sequence)
```

| ID / nhóm | Mục tiêu cấp phase | Status | Dependency / thứ tự | Điều kiện mở | Canonical plan |
|---|---|---|---|---|---|
| Historical Phase 0 | Khôi phục core product truth, runtime acceptance và role boundary làm predecessor evidence | `CLOSED/PASS` — historical prerequisite | Có trước Phase 7 | Không mở lại trong Phase 7; chỉ reopen nếu Phase 7.1 chứng minh regression blocker | Historical execution record |
| **Phase 7.1** | Role-complete pilot usable qua UI cho Student, Instructor và Admin | **`IMPLEMENTED — EXIT GATE BLOCKED`** | Bước đầu tiên của Phase 7; dựa trên Phase 0 baseline, Core LMS, Kong và Neon hiện có | Hoàn tất code/local gates; còn thiếu runtime browser/a11y/migration evidence để đóng gate | [`phase-01/PLAN.md`](./phase-01/PLAN.md) |
| **Phase 7.2** | Học theo goal/topic với skill taxonomy, curated path, practice/mastery evidence, spaced retrieval và content freshness | **`IMPLEMENTED — EXIT GATE BLOCKED`** | Technical implementation đã chạy; closure vẫn cần predecessor resolution và controlled pilot outcome | Browser/Kong, accessibility, migration/seed và rollback evidence đã có; learning outcome/control evidence còn thiếu | [`phase-02/PLAN.md`](./phase-02/PLAN.md), [`phase-02/WALKTHROUGH.md`](./phase-02/WALKTHROUGH.md) |
| **Phase 7.3** | Conditional career expansion: interview sprint, role readiness gap, project evidence/portfolio và rules-first career recommendation | **`CANDIDATE — NOT OPENED`** | Phụ thuộc learning foundation evidence và một target role đủ content/rubric | Đạt demand gate, content/skill/rubric readiness và 7.2 outcome; phải có plan 7.3 riêng được approve | Chưa tạo |
| Research / Experimental lane | Thử nghiệm độc lập như diagnostic, mastery challenge, instructor analytics, grounded AI hoặc practice workflow khi có hypothesis hợp lệ | **`CANDIDATE — NOT OPENED`** | Không nằm trong committed 7.1 → 7.2 → 7.3 sequence; cần evidence/promotion gate riêng | Evidence tối thiểu E3, scorecard actual cost, primary learning outcome, guardrails và kill criteria đã được pre-register | Không tạo trong Phase 7 hiện tại |

`PLANNED` trong bảng nghĩa là đã được đặt vào thứ tự roadmap và có plan đủ để review. `CANDIDATE — NOT OPENED` vẫn áp dụng cho các hướng chưa mở như 7.3/research lane. Phase 7.2 là exception đã được user authorize implementation; trạng thái này không có nghĩa exit gate đã pass.

## 3. Phase 7.1 — Role-complete Pilot LMS

**Status:** `IMPLEMENTED — EXIT GATE BLOCKED`.

7.1 là sub-phase đầu tiên và duy nhất đã được phân tích đủ sâu. Mục tiêu là đóng các gaps giữa capability backend hiện có và một pilot có thể vận hành qua UI:

- Student learning, assessment, completion, certificate, Q&A, notification và support continuity;
- Instructor publish guard, learner actionability, gradebook/CSV và Q&A triage;
- Admin context-driven support, order/refund, content quality và moderation history;
- browser E2E qua Kong, accessibility, responsive behavior và first-party pilot metrics.

Toàn bộ scope, technical direction, implementation order, browser matrix, verification strategy và exit gate của 7.1 nằm tại [`phase-01/PLAN.md`](./phase-01/PLAN.md). Master này không lặp lại hoặc thay thế chi tiết đó.

**7.1 opening gate:**

- strategic master vẫn xác định role-complete pilot là ưu tiên hiện hành;
- Phase 0 predecessor evidence và current source/runtime được xác minh không có regression blocker;
- [`phase-01/PLAN.md`](./phase-01/PLAN.md) được review/approve;
- user đã ủy quyền implementation; các thay đổi Phase 7.1 phải tiếp tục bám `phase-01/PLAN.md`. Phase 7.2 có canonical plan và authorization riêng, nhưng không được coi là đã đạt exit gate chỉ vì đã triển khai.

**7.1 exit handoff:** chỉ khi toàn bộ 7.1 exit gate `PASS/CLOSED`, evidence được ghi nhận và không còn blocker critical thì mới được phân tích việc mở 7.2. Việc 7.1 pass không tự mở 7.2.

## 4. Phase 7.2 — High-value Learning Foundation

**Status:** `IMPLEMENTED — EXIT GATE BLOCKED`.

Đây là candidate được rút ra từ strategic direction “High-value Learning Foundation”, không phải plan implementation. Mục tiêu định hướng là giúp learner học theo goal/topic và tạo mastery evidence sớm hơn qua:

1. Goal onboarding.
2. Skill taxonomy v1.
3. Topic learning overlay.
4. Curated learning paths.
5. Practical task/project MVP.
6. Spaced retrieval.
7. Content freshness metadata.
8. Rules-first recommendation sau khi có mastery/path data.

7.2 không mặc định cần adaptive AI. Canonical plan đã được mở và implementation đã được user authorize. [Canonical plan](./phase-02/PLAN.md) được giữ nguyên; technical evidence, handoff và accessibility review được hợp nhất tại [phase-02/WALKTHROUGH.md](./phase-02/WALKTHROUGH.md). Controlled learning outcome và predecessor closure vẫn là blocker.

## 5. Phase 7.3 — Conditional Career Expansion

**Status:** `CANDIDATE — NOT OPENED`.

Đây là candidate có điều kiện từ strategic direction “Conditional Career Expansion”. Mục tiêu định hướng là giảm thời gian từ goal selection tới verified interview/job evidence trong một role pilot, không đưa ra claim job guarantee.

Candidate capability hiện được giữ ở mức direction:

- interview sprint cho một role;
- role readiness gap;
- project evidence/portfolio view;
- rules-first career recommendation.

7.3 chỉ có thể được phân tích để mở planning sau khi learning-foundation evidence đủ mạnh và đạt toàn bộ entry signal trong strategic master:

- interview/career là một trong hai goal có demand cao nhất trong learning-foundation evidence;
- ít nhất 20% activated learners chọn goal này hoặc user research E3 chứng minh pain mạnh;
- có content, skill taxonomy và practical rubric đủ cho một target role;
- 7.2 đã có outcome/guardrail evidence và một plan 7.3 được review/approve.

Không tạo directory `phase-03/` hoặc implementation scope cho 7.3 hiện tại.

## 6. Research / Experimental lane

**Status:** `CANDIDATE — NOT OPENED` và không phải committed sub-phase sequence của Phase 7.

Strategic master giữ các hướng như short diagnostic, mastery challenges, instructor learning analytics, Trend Brief → learning, prompt/AI-assisted practice, grounded AI tutor, AI author/update, AI-generated practice, AI mock interview, adaptive path, agent workflow labs và topic-specific playground feasibility trong research backlog.

Mỗi experiment phải có hypothesis, fixed scope, owner, actual-cost scorecard, primary learning outcome, safety/privacy guardrails, kill criteria và evidence promotion. Không promote experiment thành phase/sub-phase chỉ vì prototype chạy được. Research lane cũng không trở thành dependency để đóng 7.1.

## 7. Dependency và thứ tự mở phase

Thứ tự committed của Phase 7 là tuần tự:

```text
7.1 plan approval
      ↓
7.1 implementation + exit evidence
      ↓ normal dependency; current implementation exception is recorded
7.2 implementation + exit evidence
      ↓ only if 7.2 is later opened and PASS/CLOSED
7.3 planning audit + separate approval
```

Các nguyên tắc dependency:

- 7.1 dùng Core LMS owner boundaries hiện có; không được coi optional ops/research plane là startup dependency.
- 7.2 phải kế thừa baseline activation/first-practice/completion/retention và support từ 7.1, với definition comparable trước khi claim improvement.
- 7.3 phải kế thừa learning foundation, skill taxonomy, practical rubric và demand evidence; không mở career surface chỉ từ assumption.
- Research lane có thể có promotion review riêng, nhưng không bypass 7.1 và không trở thành critical dependency của committed product sequence.
- Phase 7 master không authorize migration, seed, backfill, package install, service start hoặc deployment; các hành động đó chỉ nằm trong plan implementation đã approve.

## 8. Gate mở sub-phase tiếp theo

Một candidate chỉ được chuyển từ `NOT OPENED` sang `PLANNED` khi có đủ evidence sau:

1. Sub-phase trước đã `PASS/CLOSED` nếu dependency graph yêu cầu.
2. Strategic problem và learner/business outcome được xác nhận từ source, runtime evidence hoặc research evidence phù hợp.
3. Scope được giới hạn trong capability tạo giá trị trực tiếp; non-goals và stop conditions rõ.
4. Domain/data ownership, API boundary, UX journey, migration impact và operational risk đã được phân tích.
5. Acceptance matrix, metric definitions, security/accessibility requirements và rollback/capability plan đã được viết.
6. Không cần service đọc database của service khác; không có dependency mới chưa được approve.
7. Có một canonical plan riêng được review/approve. Chỉ sau bước này mới tạo directory sub-phase và bắt đầu implementation.

### Không đạt gate

Nếu thiếu một điều kiện, sub-phase giữ `CANDIDATE — NOT OPENED`. Không đổi status chỉ vì có prototype, unit test, mock UI, source stub hoặc roadmap pressure. Nếu evidence cho thấy outcome không còn đáng giá, candidate bị loại hoặc quay lại strategic master để review.

## 9. Phase 7 exit condition

Phase 7 chưa thể `PASS/CLOSED` ở thời điểm lập master này. Phase 7 chỉ được đóng khi:

- mọi sub-phase đã chính thức mở trong master đều `PASS/CLOSED`;
- committed product sequence có đầy đủ runtime/browser/acceptance evidence theo từng plan;
- không còn cross-sub-phase blocker hoặc source-of-truth conflict;
- north-star và guardrail evidence trong strategic master được cập nhật bằng snapshot có denominator/cohort rõ;
- các candidate chưa được mở vẫn được giữ ngoài committed scope, không bị tính là thiếu implementation.

## 10. Approval boundary

Tài liệu này là master plan của Phase 7 và không tự authorize code. Phase 7.2 đã có canonical plan riêng và được user authorize trong phiên implementation hiện tại; 7.3 và research lane vẫn chưa mở, chưa có directory/PLAN implementation.

Không thay đổi Phase 0–6 hoặc mở 7.3/research lane; các thay đổi Phase 7.2 phải tiếp tục bám canonical plan, evidence log và các exit gate đã nêu.
