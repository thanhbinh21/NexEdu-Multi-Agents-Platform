> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

> **HISTORICAL RECORD — archived 2026-10-23.** Giữ quyết định, kết quả và giới hạn tại từng checkpoint; không thực thi checklist hoặc lấy status trong body làm trạng thái hiện tại. Đọc [điểm vào hiện hành](../../README.md) và [plan cuối](../agent-1/IMPLEMENTATION-PLAN-AGENT-1.md).

# Architecture Final Review for PO

**2026-10-20 · READY FOR PO DESIGN REVIEW · APPROVAL / IMPLEMENTATION PLAN AUTHORIZATION PENDING.** Đây là bản tổng hợp của cùng proposal tại [README](../../README.md), không Master Plan, architecture approval hoặc runtime acceptance. [Independent Review](INDEPENDENT-ARCHITECTURE-REVIEW.md) giữ nguyên như nhận xét tại checkpoint trước; disposition mới dưới đây không viết lại kết luận lịch sử.

## 1. Kiến trúc và chức năng Agent 1 được khuyến nghị

**Một Operator module trong Learning Service**, một bounded tool-calling loop, typed tool dispatcher, durable task/proposal/grant state, owner execution + receipt/readback. Model tự chọn search/read/compare/ask/re-preview từ observations; code giữ actor, limits, exact confirmation và commit. Reuse My Roadmap/SKILLS owner; không thêm service, framework orchestration hoặc composition engine.

**Vertical slice đầu:** Goal learner tự nhập → Agent tìm/chọn Skill → native SKILLS preview → learner confirmation → owner create → receipt/readback → link My Roadmap PRIVATE thực tế. Đề xuất Student/Learner, 1–3 public Skill roadmaps trong pilot manifest; giữ toàn Skill composition, PREVIEW/gaps thật. Time/background là self-report giúp lựa chọn, không mastery hoặc lời hứa hoàn thành trong hạn.

Owner prepare bind **frozen recipe + source fingerprint + full effective projection**. Commit tính lại bằng cùng owner logic, kiểm hash/grant/run fence và ghi effect/receipt/commit proof cùng transaction. Owner-assigned planId/timestamps được bind từ receipt, không giả chúng có trước preview. Later user edit hoặc readback outage phải báo applied-then-changed/unverified, không ghi sửa để ép khớp. Chi tiết tại [Architecture §14](../agent-1/TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#14-contract-preview--confirmation--execution--readback-sau-review).

Task rõ đã chọn Skill có thể dùng workflow hiện hữu; không bắt chạy Agent cho đủ tên. Value của Agent chỉ được công nhận sau comparison cùng tools/rights/model budget, tính cả failures, retries và can thiệp learner.

## 2. Disposition F01–F06

**CLOSED BY DESIGN** nghĩa contract/diagram đã giải quyết tại mức tài liệu, còn integration/test. **DEFERRED BY SCOPE** nghĩa capability không được expose trong slice; không coi lỗi đã được implement-fix. **OPEN** dành cho finding chưa có giải pháp thiết kế hoặc ranh giới; hiện không còn OPEN finding trong slice đã đề xuất. PO decisions và runtime gates vẫn pending riêng.

| Finding | Disposition hiện tại | Bằng chứng thay đổi thiết kế | Điều kiện kiểm chứng khi implementation |
|---|---|---|---|
| **F01 — identity** | **CLOSED BY DESIGN cho SKILLS**; CLONE/BLANK/custom create deferred | Architecture §14.1–§14.3: frozen ordered recipe, full effective hash, owner-assigned metadata riêng, ack→actual plan binding; document revision khác learning progress epoch. Không dùng raw CLONE UUID hoặc source fingerprint thay full projection | Preview/confirm/create/readback cùng semantics; đổi title/order/Item/origin phải stale/re-review; duplicate/lost ACK không duplicate. Concurrent local learning edit và shared status từ roadmap khác không false integrity failure; before other modes phải có deterministic ID map |
| **F02 — effective changes** | **CLOSED BY DESIGN**; Save/notes lane **DEFERRED BY SCOPE** | Architecture §14.2/§14.4: owner preparation dùng lại resolve/compose/reconcile; requested + automatic preservation effects trong cùng preview/grant; relevant local state recheck trong transaction | SKILLS full projection check trước commit; future Save cases re-add Creator selection, remove context→note, replacement note/cursor, limit/conflict và concurrent note edits. Không copy owner rules vào Agent |
| **F03 — undo** | **DEFERRED BY SCOPE** cho generic structural undo; narrow recovery đã định nghĩa | Architecture §16, Functional §4/§11: chỉ learner-requested archive đúng plan của run; current-state review/grant mới; không inverse store/undo guarantee trong pilot | Cancel trước/sau commit, archive sau later edits, archived current state, duplicate archive. Future reverse retired refs/retained private definitions/note conflict phải needs-review/unavailable, không bypass validator |
| **F04 — capacity** | **CLOSED BY DESIGN**, profile chờ PO/capacity approval | Architecture §15: atomic admission, per-actor/global backlog cap, bounded worker/provider/tools, persisted counters/expiry, conservative unknown-cost reservation, manual-path capacity gate | Concurrent admission/replica/restart/lease expiry không vượt caps; waiting không spin/giữ worker; overload busy; unknown charge không refund giả; manual latency/error dưới load theo allowance chốt trước run |
| **F05 — route/structure** | **DEFERRED BY SCOPE** cho cả hai write lanes; semantics đã tách | Architecture §16 và catalog §7: document branch/choice structure khác selectedChoices; SKILLS init selectedChoices rỗng; future route adapter chỉ choiceChanges + hai revisions | Pilot không gọi progress/route/status/skip writes. Trước mở route change phải readback selectedChoices/Continue/denominator và chứng minh không tick/skip hoặc đổi shared status |
| **F06 — diagram boundary** | **CLOSED BY DESIGN** | Overview `.drawio`/SVG đặt provider adapter và research preparation/tools trong Learning; remote provider/source là box ngoài riêng; future Researcher là logical module boundary, không service mới được duyệt | Canonical parent/geometry, SVG labels/edges khớp text; code wiring sau này đúng owner module, không remote vendor tool execution vòng permission ngoài NexEdu |

Không dùng việc hoãn Save/CLONE để claim toàn vision đã ready implementation. Khi mở scope đó, phải re-open acceptance của mode/lane tương ứng dù contract template đã có.

## 3. Thành phần cần xây/tái sử dụng và scope fence

| Nhóm | Slice đầu |
|---|---|
| **REUSE** | Public catalog/Item scope và aliases; native SKILLS resolve/compose/preview/create; validators/provenance/limits, identity/BFF/Kong, owner transaction/CAS/receipts; manual composer/lifecycle |
| **BUILD hẹp** | Goal/task surface, bounded discovery loop/typed adapters, durable run/admission/usage/grant state, shared owner effective preparation + atomic execution gate/commit proof, read-only receipt lookup, readback/status/cancel và archive recovery đúng plan |
| **KHÔNG dependency** | CV/JD extraction/private history for planning, CLONE/BLANK/custom create→save, full management/notes/branch or route changes, support request writes, external research, research/question/result artifacts, generic structural undo, Agent 2 |
| **Không xây** | New Roadmap engine, AI service, agent bus/supervisor, vector/graph DB hoặc framework orchestration khi chưa có measured need |

12 UC / 25 Actions vẫn giữ trong [catalog](../agent-1/USE-CASES-AND-ACTIONS.md#7-allowlist-slice-đầu-và-phạm-vi-giữ-cho-tương-lai). Slice dùng UC01, UC11 honest gaps và phần hẹp UC12. A11/A24 chỉ archive recovery sau yêu cầu learner; không mở general management. Các action còn lại trả outside-scope/manual handoff, không bị xóa khỏi vision.

Agent 2 Knowledge & Practice Researcher tiếp tục **candidate conditional**: nhận brief/revision/scope/budget, tự nghiên cứu/chuẩn bị artifact, trả structured result; không UI/intent/owner writes. Boundary đủ tách ở logical module; chưa cần instantiate, deploy hoặc build research infrastructure trong slice này.

## 4. Rủi ro còn lại

- Owner effective preparation, atomic grant/fence/receipt và runner **chưa implement**. Cần chứng minh manual contracts/preservation không bị regression; source có nghiệp vụ không đồng nghĩa Agent integration đã có.
- Course/Auth freshness là remote TOCTOU, không distributed transaction. Recheck sát dispatch/commit, fail closed khi quyền chưa xác minh; local revoke/cancel được fence, không hứa remote ban có zero TOCTOU.
- Provider/model/tool-call quality, token/cost profile và usefulness chưa qualified. Cap pilot là đề xuất, không measured capacity. Unknown provider billing giữ reservation, không hứa exactly-once charge.
- Private goal có thể chứa dữ liệu riêng; consent/redaction/provider terms/retention phải chốt trước release. Pilot không tự đọc CV/notes nhưng không vì thế được bỏ privacy policy cho goal.
- Generic reverse, selected-route writes và G3 artifact deletion/snapshots còn cần scope-specific acceptance trước khi mở; defer không là blanket approval sau này.

## 5. PO cần quyết định gì trước khi lập Implementation Plan?

| Quyết định | Khuyến nghị / điều kiện |
|---|---|
| D01 — authority/dependency | Chọn giữ nguyên R8→R9 hoặc authorize amendment task riêng trên chính Master. Khuyến nghị làm rõ R8 grounded context/source-policy/evaluation prerequisite cho R9 slice, không bắt chatbot UI nếu PO đổi deliverable; giữ ≥60 R8/≥40 R9 và safety/holdout floors. Chưa sửa Master ở đây |
| D02/D03 — scope/serving/Agent count | Duyệt native SKILLS slice, Student/Learner, 1–3 Skill manifest và một Operator. Agent 2/G2/G3 chưa là dependency |
| D04 — confirmation/recovery | Duyệt frozen recipe + full effective projection và một exact confirm; create→archive chỉ theo yêu cầu/xác nhận mới. Generic undo/route/Save defer |
| D08 — data/retention | Chốt goal/public context processing; proposed live 24h / working 7 ngày / metadata ≥30 ngày, expiry/recovery và provider/backup policy. Không có inverse store trong pilot; owner receipt lifetime riêng |
| D09 — evaluation/capacity/budget | Duyệt profile 1 replica/2 active runs/1 live task mỗi actor/20 live; 8 decisions/12 tools/120s active và per-call≤15s như **proposal**. Chốt monetary caps/task/actor/global, provider-selection/qualification criteria và regression allowance trước experiment; thiếu financial config thì off |
| D10 — manifest/pilot/claims | Chốt exact public Skill/Item/source manifest và PREVIEW disclosure; không promote badge hoặc suy human effectiveness từ technical fixtures |

D05–D07 external research/private generation/artifact semantics có thể tiếp tục pending vì chưa thuộc slice. Architecture approval, authorization lập Implementation Plan, authorization implementation và provider experiment là các quyết định khác nhau. Yêu cầu chỉnh thiết kế hiện tại chưa cấp các authorization đó.

**Điều kiện để lập Implementation Plan:** PO chốt các lựa chọn liên quan ở bảng trên, chọn cách reconcile authority/dependencies và explicitly authorize planning cho scope đó. Plan sau này phải giữ R8/R9 qualification gates, dependency/authorization chưa đạt được ghi rõ, không cần giả có runtime PASS trước khi viết plan. Không lập plan hoặc mở phase trong lượt này.

## 6. Hồ sơ và kiểm chứng

[Năm sơ đồ](../agent-1/diagrams/README.md) dùng một `.drawio` canonical và SVG derive; overview sửa containment, request/tools/recovery cập nhật SKILLS/effective-projection/narrow archive, delegation vẫn là G3 future. Independent Review và archive/Master/ADR/evidence giữ nguyên. Technical Architecture giữ detailed contracts; Functional Design giữ product behavior; register giữ PO pending decisions; file này chỉ tổng hợp disposition.

Builder-check source-only bổ sung quy tắc tách plan revision với progress epoch ở readback và đã kiểm lại: không còn câu hỏi làm đổi implementation ngoài các lựa chọn PO đã ghi pending. Đây là technical design check, không PO approval. Lượt này chỉ kiểm source/contracts, liên kết, canonical XML/SVG geometry/render và consistency. **Không code, migration, provider call, runtime acceptance hoặc phase opening.** Design closure không là runtime PASS; human usefulness/effectiveness/WTP vẫn **HUMAN VALIDATION PENDING**.
