# Agent Core v1 — Final Acceptance & Handoff

> **Final functional campaign — 2026-11-06: TECHNICAL PASS (Development scope) — đề xuất PO đóng Agent Core v1.** Xem [§ Final E2E campaign 2026-11-06](#final-e2e-campaign-2026-11-06) cuối tài liệu. Các banner/verdict lịch sử bên dưới giữ nguyên làm provenance; verdict A4 lịch sử UNKNOWN không bị viết lại, nhưng hành trình READ → Compare → Select → Preview → Confirm → CLONE → Owner readback đã chạy thành công một lần trên Development bằng Gemini 3.5 Flash-Lite.

> **Remediation execution — 2026-11-06, IN PROGRESS:** PO authorized the [reviewed W1–W5 plan](implementation/AGENT-V1-FINAL-RELIABILITY-AND-FUNCTIONAL-REMEDIATION-PLAN-REVIEWED.md), focused regression, one bounded Development campaign and independent Luna 6 Extra High review. Planning-only restrictions below are historical. No fresh functional acceptance is claimed. The normal checkout runtime was started through verified owner Development guards; `pnpm.cmd dev:seed:accounts` exited 0 and synchronized reusable Development identities. Browser MCP opened the guest Agent entry; no new Gemini request has been dispatched in this execution. Routing-v1 remains disabled pending verified model eligibility/quota-bucket inputs; missing inputs were requested from PO while offline remediation continues. Campaign ceiling is 12 GENERATE / 16 COUNT_TOKENS, including failures/UNKNOWN; historical UNKNOWN requests remain lookup-only.

> **Final Reliability & Functional Remediation — planning update 2026-11-05:** theo yêu cầu PO mới, [một Implementation Plan thống nhất](implementation/AGENT-V1-FINAL-RELIABILITY-AND-FUNCTIONAL-REMEDIATION-PLAN.md) tổng hợp source-backed root causes, FIX/ACCEPT/DEFER/SAFE-OFF, W1–W5, A/B model routing, checkpoint/connection/encoding/UI fixes và một Functional Experiment cuối. **RESEARCH & PLANNING ONLY; implementation và experiment chưa được authorize bởi lượt này.** Không mở A8/A9 hoặc feature mới. Current source audit xác nhận thêm candidate pagination/title loss, requested-source binding gap, hai literal mojibake và read-purpose projection gap; chưa sửa source hoặc chạy runtime/provider/DB. Các verdict/evidence/UNKNOWN lịch sử bên dưới giữ nguyên; không có fresh acceptance PASS. Independent review toàn bản plan còn thiếu do Luna usage limit, được ghi rõ tại plan §11 và giữ gate trước acceptance.

Ngày cập nhật: 2026-11-05. **FINALIZATION HANDOFF UPDATED; LATEST BOUNDED A4 FOLLOW-UP UNKNOWN; A4 LIVE ACCEPTANCE PARTIAL / NOT ACCEPTED.** PO freeze implementation Agent v1 tại A5 và authorize finalization. Báo cáo này gom capability hiện có, evidence đã ghi ở các ledger, kết quả các lượt runtime theo đúng thời điểm và giới hạn còn mở; không nâng PARTIAL thành PASS. Final PO acceptance đối với các limitation và administrative closure A0–A7 chưa được ghi nhận.

Phiên bản trước của tài liệu này ghi PLAN ONLY vì lượt đó chỉ được phép rà soát tài liệu. Giới hạn đó là lịch sử, đã được thay thế bởi authorization finalization về sau; nó không biến evidence lịch sử thành fresh acceptance.

**Bounded follow-up — 2026-11-05:** The authorized bounded provider/Owner Development verification attempts are complete; the requested A4 READ → comparison → exact selection → preview → confirmation journey is not complete and remains PARTIAL / NOT ACCEPTED. This update does not permit replaying any UNKNOWN or FAILED turn, starting another stage, or expanding the completed bounded run. Historical I4 remains UNKNOWN / NOT ACCEPTED.

Source/evidence baseline được giữ theo từng mốc trong các ledger, trên a462c16 cùng working tree Agent đã có. Working tree có thay đổi chưa commit và không bị coi là defect chỉ vì chưa commit. Bản inventory ban đầu không rerun code suites hoặc provider flow; label correction có unit evidence riêng. Một bounded A4 READ attempt được thực hiện sau đó và được ghi riêng dưới đây; runtime/provider acceptance tổng thể của A2/A3/A4 vẫn PARTIAL hoặc NOT VERIFIED theo đúng scope.

## Kết luận handoff

- A0 vẫn **DEVELOPMENT CLOSED BY PO / TECHNICAL PARTIAL** theo [A0 §9.16](implementation/A0-IMPLEMENTATION-PLAN.md#916-po-development-closure--2026-11-03).
- A1 và A2 vẫn **TECHNICAL PARTIAL**. A1 có một CREATE Development journey bounded đã PASS; A2 có source/offline implementation nhưng live READ acceptance còn PARTIAL/NOT VERIFIED.
- A3 **DEVELOPMENT IMPLEMENTED / TECHNICAL ACCEPTANCE PARTIAL**. I3 deterministic APPEND có PASS riêng; CREATE còn UNKNOWN và CLONE chưa có fresh end-to-end acceptance.
- A4 **DEVELOPMENT COMPLETE / LIVE ACCEPTANCE PARTIAL**. Historical I4 remains UNKNOWN after HTTP 503. The latest bounded live comparison follow-up is UNKNOWN after provider HTTP 503; its successful READ checkpoint is retained, but there is no grounded comparison, correct selection, composition, confirmation, CLONE, or Owner-effect acceptance. Do not replay the UNKNOWN turn.
- A5 W5.0–W5.3 **CLOSED / TECHNICAL PASS trong Development scope đã duyệt** cho REMOVE_PLACEMENTS, RENAME_TITLE, REORDER_PLACEMENTS và một đường chuẩn bị RENAME bằng Gemini. Đây không phải production, full model matrix hoặc human PASS.
- A6/A7 không được mở thành implementation mới hoặc backlog tiếp nối. A4 giữ trạng thái PARTIAL như limitation được đề xuất chấp nhận trong final disposition; không chuyển thành việc cần tiếp tục Agent implementation sau freeze.
- G1 vẫn PARTIAL; G1–G4 là phạm vi system riêng trong [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md). Handoff Agent v1 không authorize G1–G4, production, R8/R9 serving, A8, provider-money operation, commit, push hay deploy.

**Historical administrative disposition criteria (not a current recommendation):** the earlier proposal conditioned any closure on PO review. This handoff makes no recommendation to close A0–A7; the PO has not accepted these limitations.

## Kiến trúc và quyền sở hữu hiện tại

/my-roadmaps/operator có Companion và Operator panel. Web gọi các BFF/route của Learning Companion và Learning Operator; Kong xác minh JWT và truyền identity đã xác thực tới Learning facade. Learning giữ façade/owner boundary. AI Service sở hữu conversation, turn, task, provider attempts/accounting và orchestration; AI gọi Course/Learning qua owner API đã xác thực. AI không đọc database của owner khác.

- **Provider:** Gemini đi qua central AiCapabilityService, registry, quota/accounting và transport. Request được pin trước dispatch; certainty và usage được settle theo attempt. Routing v1 có LIGHTWEIGHT/ADVANCED và trạng thái eligibility; có routing source không có nghĩa mọi project/model/capability đã qualified hoặc enabled. UNKNOWN không retry sang project/model khác. Không có Learner chat quota; technical bounds và provider safeguards vẫn giữ.
- **Tool registry:** services/ai-service/src/agent-core/tools/capability-definitions.ts là nguồn declaration và server decoding. READ gồm public/owned roadmap search/detail, Skill/Item reads, grounded answer/clarify/stop. Operator chỉ expose các prepare đã có owner boundary và presentation/ask/reply/stop. Server kiểm schema, actor, observed refs, quyền export, freshness và budget trước owner dispatch.
- **Execution:** decision đi theo READ → CHOOSE → PREPARE → CONFIRM → VERIFY → REPORT. Model không tự approve. CREATE/CLONE/APPEND sử dụng owner-native proposal/command, exact preview/confirmation, revision/hash/fence, receipt và readback. A5 chỉ cho ba edit operation được duyệt; không generic CRUD.
- **Memory/context:** có bounded history, owner-authorized context, provenance/current snapshot, selected refs và durable checkpoint. Không có long-term learner memory, embedding transcript hay hồ sơ suy luận learner.
- **Domain authority:** Learning giữ My Roadmap, permission, approval/fence/command/receipt; Course giữ canonical catalog. Agent không sở hữu grading, mastery, payment, entitlement, certificate hoặc publish decision.

Source anchors: [AI Service module guide](../../services/ai-service/README.md), [tool registry](../../services/ai-service/src/agent-core/tools/capability-definitions.ts), [central provider capability](../../services/ai-service/src/capabilities/ai-capability.service.ts), [Companion orchestration](../../services/ai-service/src/learning-companion/companion.service.ts), [Operator write boundary](../../services/ai-service/src/learning-operator/remote-operator-write.boundary.ts), [Learning facade](../../services/learning-service/src/agent-facade/agent-facade.controller.ts), [Learning owner](../../services/learning-service/src/agent-owner/agent-owner.service.ts).

## Capability và acceptance status

| Scope | Có trong source | Evidence/status được giữ |
|---|---|---|
| Chat, conversation history, consent, bounded context | Companion conversation/turn, grounded và general answer, short-term continuity | Có bounded technical evidence; A0/A1 vẫn PARTIAL, không phải universal answer-quality hoặc reliability PASS |
| Harness, provider calls, tool decoding, project/model routing | Central admission, attempt journal, provider profiles, shared tool declarations, Operator runner | A1 PARTIAL; routing/model qualification chưa đầy đủ, không suy enabled matrix từ source hoặc một Gemini response |
| Public/owned READ, Skill/Item detail, compare | Typed capability registry, owner-scoped reads, observations, citations, persisted continuity | A2 offline/scripted matrix 24/24 và 302 unit assertions đã ghi; live acceptance sau schema correction vẫn PARTIAL/NOT VERIFIED |
| CREATE | Native owner proposal/confirm/receipt/readback | A1 có một bounded fresh Gemini CREATE PASS; A3 CREATE khác kết thúc với GENERATE UNKNOWN trước proposal/effect. Không gộp hai scope |
| APPEND | Native deterministic Owner lane | A3 I3 APPEND có một guarded browser/Owner journey PASS; không chứng minh provider routing hoặc các operation khác |
| CLONE/composed action | Native CLONE cùng READ/compare/select flow | Có source, unit và native smoke evidence; A4 full Agent journey chưa PASS. Native smoke độc lập không thay thế A4 |
| A5 edits | REMOVE_PLACEMENTS, RENAME_TITLE, REORDER_PLACEMENTS qua native SAVE | W5.0–W5.3 CLOSED / TECHNICAL PASS trong Development scope; không mở generic UPDATE/CRUD |
| A6 qualification / A7 optimization | Chưa có package mới | Không mở stage, không tạo backlog Agent tiếp nối. A4 full E2E còn thiếu được giữ là PARTIAL limitation; không giao cho A6 |
| Long-term memory, MCP, RAG/vector, multi-agent, new tools | Không có trong Agent v1 | DEFERRED, không là backlog triển khai song song |

## Evidence hiện có — theo ledger, không phải fresh acceptance của báo cáo này

Chi tiết command, source/runtime identity, assertion count, IDs và limits nằm trong ledger gốc. Các kết quả dưới đây giữ đúng scope/ngày của ledger; không cộng các suite khác boundary thành một con số PASS chung.

| Stage/boundary | Kết quả đã ghi | Giới hạn |
|---|---|---|
| A0 | Source repair và focused checks cho F01–F04; PO đóng giai đoạn phát triển tại §9.16 | FC3 process, FC4 browser/API, FC6 final review còn PARTIAL; G-E/fresh CREATE của A0 NOT MET. Không mở lại A0 từ next-action lịch sử |
| A1 | Một bounded fresh Gemini 3.5 CREATE hoàn tất proposal, explicit confirmation, Owner verification, readback, reload và archive; Playwright 1/1 PASS | Không đóng A1; S1/S2 owner-deferred và S3 security-pending; không production hoặc security PASS |
| A2 | Offline/scripted 24/24 case, final scoped unit evidence 302 assertions across 18 files và independent review không còn Critical/High trong phạm vi đã xem | Live/browser READ matrix chưa đạt. Fresh Ambiguity sau adapter fix gặp COUNT_TOKENS 400; GENERATE NOT_SENT. Các case còn lại không chạy sau stop rule |
| A3 | I3 deterministic APPEND guarded browser/Owner journey PASS; focused source/unit/type evidence và bounded independent reviews | Fresh CREATE có 2 GENERATE SETTLED + 1 UNKNOWN, không tới proposal/effect. I3 CLONE chưa verified live; Routing v1/model/project/capability qualification PARTIAL |
| A4 | Source/composition/recovery work implemented; focused unit/review evidence recorded in the A3-A5 ledger | Historical I4 remains UNKNOWN after HTTP 503. The latest bounded comparison follow-up is UNKNOWN after provider HTTP 503; successful Course reads are retained in the checkpoint, but there is no grounded comparison, correct selection, composition, confirmation, CLONE, or Owner-effect acceptance. Do not replay the UNKNOWN turn. |
| A5 | Ba Owner/browser edit operations và representative Gemini RENAME_TITLE journey PASS, receipt/readback/replay/reload trong approved Development scope | Chỉ là scoped technical PASS; full model matrix, production/security, human validation không được chứng minh |
| Final handoff experiment | Discovery grounded và hiển thị đúng candidates; comparison tiếp nối trở thành UNKNOWN do GENERATE 503. Reload giữ discovery/UNKNOWN, không gửi lại. Read-only metadata cho thấy COUNT đã settle, GENERATE UNKNOWN; reservation UNKNOWN được giữ | Không chọn nguồn hoặc chạy Agent CLONE sau UNKNOWN. Đây không phải A4 full acceptance |
| Native smoke độc lập | Preview → native create → Owner readback/reload PASS cho một fixture riêng | Không qua Agent/A4; không được dùng để lấp comparison/selection/confirmation gap |

Trong final handoff experiment, ledger ghi nhận 38 GENERATE / 39 COUNT_TOKENS trước đó cộng thêm 4 / 4, tổng 42 GENERATE / 43 COUNT_TOKENS trên envelope 48 / 64. Aggregate Redis quota chưa được đối chiếu. Đây là phép cộng các physical attempts đã ghi, không phải quota availability hiện tại. Không reset, refund hoặc replay UNKNOWN.

### IDs và journal của final handoff experiment

- Conversation 14fcf40b-2e53-4735-9d66-073ea9da9574; discovery turn 2977426a-a24b-4a31-887b-c69c01726fea trả kết quả grounded, nguồn/candidates gồm Python và Kỹ sư Dữ liệu.
- Comparison turn 3b873675-56f1-4980-b734-cb4250a988d4 trở thành UNKNOWN. Reload giữ nguyên discovery và UNKNOWN; UI không gửi lại. Không có Choose hoặc Agent CLONE sau UNKNOWN.
- Read-only AI metadata đối chiếu 8 attempt rows với journal: discovery có 3 COUNT_TOKENS và 3 GENERATE SETTLED; comparison có 1 COUNT_TOKENS SETTLED và 1 GENERATE UNKNOWN. Model gemini-3.5-flash-lite; hai project được giữ pin theo từng request, không đổi project cho UNKNOWN.
- Độc lập với Agent flow: native smoke plan e343cb5f-0355-48b1-bb31-8d7041ee7583, command bb6b9e1c-81e6-432c-b7ce-d8c77a23e3d6. Read-only Learning evidence lúc đó ghi plan ACTIVE revision 1, title “Agent v1 final native smoke 20261105”, source roadmap.data-engineer, 6 placements / 6 source origins và CREATE receipt cùng plan/revision. Không dùng native smoke để lấp A4.
- Current UI follow-up chỉ đọc lại conversation/plan nói trên; không tạo turn, action hoặc fixture mới. Screenshot 06/07/08 được liệt kê bên dưới. Unscoped Pacific-day counts không thay thế hoặc viết lại phép tính lịch sử 42/43 ở trên; current usage attribution và Redis capacity NOT VERIFIED, không có provider/runtime investigation tiếp theo trong freeze.

### Checks đã có trước finalization

Đây là các lượt scoped checks trước steering, không phải kết quả của inventory này và không cộng vào tổng 302 assertions của A2:

- AI capability/policy/quota: 3 files / 74 passed.
- Composition/continuity/recovery/tools: 4 files / 43 passed / 1 skipped.
- Learning structure/service/owner-context: 3 files / 82 passed.
- git diff --check exit 0 tại lượt đó; không full suite hoặc campaign.

### Proposal trong phiên bản plan-only trước — historical, không còn là task list

Phiên bản trước của file này đề xuất một lượt bounded A4 READ → Compare → exact Choose → native CLONE để PO duyệt; lượt đó không được thực hiện theo proposal. Proposal đặt giới hạn tối đa 2 READ turns, 6 GENERATE mới, một conversation/một CLONE, trong tổng envelope 48/64; giới hạn đó là điều kiện lịch sử của proposal, không phải quota hiện tại hoặc authorization gọi provider.

Các gate đã nêu trong proposal và vẫn giải thích verdict A4 PARTIAL:

1. Xác minh owner Development targets và target của process thật trước mutation; đọc journal/accounting và project/model eligibility trước provider dispatch. Không reset DB/quota, đổi key/model để né uncertainty hoặc dùng stack/database khác.
2. Dùng displayed source refs để so sánh và chọn đúng candidate; tạo native CLONE preview; reload preview; explicit confirm; xác nhận Owner receipt, independent readback, My Roadmap và reload cùng plan/revision. Restart có kiểm soát chỉ sau turn terminal SETTLED; đối chiếu journal trước/sau để chứng minh no-redispatch.
3. UNKNOWN hoặc lost ACK giữ original identity/pin/reservation; chỉ status/receipt lookup hợp lệ rồi dừng. Provider 503 không tự chứng minh schema defect và không cho phép retry/replacement. Wrong-target write, disclosure, duplicate effect, false success hoặc consent/confirmation bypass phải dừng nhánh và xác minh safe-off phía server.
4. Giữ screenshot cạnh assertion/Owner evidence; cleanup chỉ run-owned fixture qua owner lifecycle. Screenshot không thay journal, receipt hoặc readback. Không cleanup fixture lịch sử/UNKNOWN không do lượt hiện tại tạo.

Proposal này đã được thay thế bởi finalization/freeze hiện tại. Các gate trên là evidence boundary để giải thích limitation, không giao A4 sang A6 và không mở lại Agent implementation loop.

### Ảnh bàn giao đã có

Các ảnh là screenshot tại thời điểm chụp; ảnh không thay Owner receipt/readback hoặc provider journal.

| Ảnh | Nội dung | Giới hạn |
|---|---|---|
| ![Trước thao tác](evidence/agent-v1-final/01-before.png) | Entry/operator panel trước thao tác | Không chứng minh consent/loading đầy đủ |
| ![Sau discovery](evidence/agent-v1-final/02-after-read.png) | Grounded discovery và candidates | Không tự chứng minh toàn corpus hoặc case matrix |
| ![UNKNOWN sau reload](evidence/agent-v1-final/03-unknown-reload.png) | UNKNOWN được giữ sau reload | Không phải retry/recovery PASS |
| ![Native preview độc lập](evidence/agent-v1-final/04-native-preview.png) | Preview của native smoke | Không phải Agent/A4 preview |
| ![Native đã lưu và reload](evidence/agent-v1-final/05-native-saved-reload.png) | Native smoke Owner state sau reload | Không phải Agent/A4 acceptance |
| ![Current reload của UNKNOWN](evidence/agent-v1-final/06-prior-unknown-reload-current.png) | Fresh read-only UI reload của conversation 14fc…; hiển thị discovery, UNKNOWN turn 3b87… và thông báo không gửi lại | Không tạo turn mới; không chứng minh A4 recovery/CLONE |
| ![Current native My Roadmap](evidence/agent-v1-final/07-existing-native-my-roadmap-readback-current.png) | Fresh UI view của native-only plan e343… với 6 placements | Visual evidence; current Owner GET/readback được ghi riêng, nhưng plan không phải Agent/A4 effect |
| ![Current chat entry](evidence/agent-v1-final/08-chat-entry-current.png) | Chat entry sau login trong finalization | Không nhập prompt hoặc tạo turn; không phải Agent/provider acceptance |
| ![Chat entry trước bounded A4 READ](evidence/agent-v1-final/09-chat-entry-before-a4.png) | UI entry point trước yêu cầu READ công khai về Python trong lượt mới | Chỉ xác nhận trạng thái UI trước gửi; không chứng minh provider hoặc grounded result |
| ![A4 READ đang chờ](evidence/agent-v1-final/10-a4-read-python-pending.png) | UI progress trong lúc yêu cầu READ được xử lý | Visual state; không chứng minh provider settlement hay usage |
| ![A4 READ UNKNOWN](evidence/agent-v1-final/11-a4-read-python-unknown.png) | UI terminal UNKNOWN với thông báo không tự gửi lại | Không xác định nguyên nhân provider hoặc central accounting |
| ![A4 READ UNKNOWN sau reload](evidence/agent-v1-final/12-a4-read-python-reload-unknown.png) | Cùng conversation/UNKNOWN sau reload | Visual evidence; GET-only network observation riêng xác nhận reload không POST lượt mới |

Native smoke history ghi fixture ACTIVE cho PO. Finalization read-only check xác nhận lại cùng native-only plan qua Learning Owner GET 200: ACTIVE revision 1, source roadmap.data-engineer, 6 placements; original CREATE có replayed=false. Không tạo lại fixture hoặc operation. Đây là current Owner readback cho native smoke, không phải Agent/A4 effect proof.

## Limitation, security và safe-off

- **Security:** S1 shared Upstash credential và S2 effective Gateway/Auth signer-verifier pair còn OWNER DEFERRED / SECURITY PENDING. S3 exposed AI SERVICE_CLIENT_AUTH_KEYS map được xem là compromised; chưa có misuse evidence trong hồ sơ, nhưng chưa có remediation/rejection proof để claim resolved. Đây là security closure blocker. Không dùng kết quả S1/G-F cũ ở A0 §9.15.4 làm security PASS.
- **Provider uncertainty:** A3/A4/A2 UNKNOWN hoặc provider 503 được giữ nguyên journal/pin/reservation. Không retry, đổi project/model, tạo replacement hoặc sửa schema nếu chưa có bằng chứng NexEdu contract defect.
- **Boundary bắt buộc:** owner authorization, exact consent, input/schema validation, private/premium export policy, exact target/revision/confirmation, truthfulness, idempotency, UNKNOWN fencing, Vietnamese safe errors và no raw diagnostics trên UI/log.
- **Safe-off control hiện có:** NEXEDU_OPERATOR_ALLOW_APPLY=false chặn Operator apply; NEXEDU_OPERATOR_ENABLED=false chặn Operator mới. Chúng không tự chặn native CLONE; nếu Companion/A4/native selection không an toàn, phải tắt Companion và xác minh server selection/confirmation cũng chặn. AI_PROVIDER_DISPATCH_ENABLED=false là global provider stop, ảnh hưởng AI ngoài Agent; chỉ dùng nếu phạm vi incident cần. Tắt UI đơn thuần không chứng minh safe-off. Báo cáo này không khẳng định các control đang bật hoặc đã được runtime xác minh.
- **Hạn chế chức năng:** Media attachment column mismatch từng được ghi nhận; multimodal không được nghiệm thu trong Agent v1. Không sửa schema ngoài scope.
- **Human/product:** usefulness, learning effectiveness, real reviewer workload/SLA và willingness-to-pay là HUMAN VALIDATION PENDING; fixture, Agent review và technical PASS không thay thế human evidence.
- **Product acceptance:** R8/R9 floors và G1–G4 system gates trong Master Product Plan giữ nguyên. A0–A7 administrative closure không đóng R8/R9, G1 hoặc production acceptance.

Không có confirmed source defect mới từ các review được trích ở trên ngoài các finding đã sửa và ghi trong ledger. Điều đó không đồng nghĩa full security audit, model qualification hoặc toàn bộ runtime boundary đã PASS. Nếu fresh finalization run phát hiện wrong-target write, disclosure, duplicate effect, false success hoặc bypass confirmation, dừng nhánh bị ảnh hưởng và ghi SAFE-OFF/BLOCKED đúng phạm vi.

## Hướng dẫn trải nghiệm Development

Dùng normal Development runtime của checkout hiện tại: pnpm dev:services và pnpm dev:web (hoặc lệnh kết hợp đã có trong README). Mở http://localhost:3000/login?returnTo=%2Fmy-roadmaps%2Foperator và dùng Student development identity đã cấu hình; không ghi password/token vào handoff.

Luồng bounded để PO trải nghiệm: chấp nhận consent, tìm roadmap công khai, so sánh đúng tên đã hiển thị, chọn source/target rõ ràng, đọc preview, xác nhận riêng và kiểm tra My Roadmap/reload. A5 chỉ hỗ trợ ba operation trong bảng. Không nhập secret hoặc nội dung private/premium ngoài quyền export. Nếu trạng thái UNKNOWN, chỉ kiểm tra trạng thái/receipt hợp lệ; không gửi lại hoặc tạo replacement.

Runtime dùng cho các evidence lịch sử là normal Development của checkout, không reset database/quota hoặc dùng mock làm integration evidence. Trong finalization, Auth/Course/Learning/AI owner guards đều PASS read-only, Browser MCP mở route hiện có để đọc conversation và plan; không tạo turn, action, fixture hoặc provider call. Console ghi nhận 0 errors. Tại lúc handoff, existing Development services và Web còn chạy; Browser MCP đã đóng. Các temporary scripts/artifacts được dọn. Startup cũ có SSL/Node/TimeoutNegative warnings và Notification/Payment Kafka CreateTopics errors; không điều tra trong scope Agent và không claim các module đó integration PASS.

## Điều kiện acceptance và closure

| Quyết định | Điều kiện / trạng thái |
|---|---|
| Administrative closure A0–A7 | Có thể đóng quản lý scope với accepted limitations nếu PO chấp nhận rõ handoff cuối. Hiện chưa ghi nhận acceptance đó trong tài liệu này. Không nâng stage status hoặc claim blanket Technical PASS |
| A4 TECHNICAL PASS | Cần fresh Chat → READ → Compare → exact Choose → preview → explicit confirmation → Owner receipt/readback, cùng restart/reload/no-redispatch đúng boundary. UNKNOWN/503, native-only success hoặc reload-only không đủ |
| Scoped Technical PASS | Chỉ claim cho assertion/capability thực chạy trên đúng boundary. A5 bounded Development PASS còn hiệu lực; A0–A4 và routing matrix vẫn giữ verdict ở trên |
| Security PASS | Cần owner disposition/remediation cho S1/S2/S3, xác minh old credential rejection/trust chain và review đúng scope. Hiện SECURITY PENDING/BLOCKER; safe-off đơn lẻ không chứng minh credential exposure đã được xử lý |
| Production / R8 / R9 | Chưa được nghiệm thu hoặc authorize bởi finalization này |
| Human/product validation | HUMAN VALIDATION PENDING cho tiêu chí cần người thật |

Điều kiện A4 ở bảng trên giải thích vì sao verdict hiện tại là PARTIAL; không tạo work package hoặc backlog cho giai đoạn sau. A4 gap được trình bày như limitation để PO disposition.

### Prior read-only finalization execution — result (before the subsequent functional attempt)

This subsection preserves the earlier read-only checkpoint; its no-provider-call statements apply only to that checkpoint and are superseded for current status by the bounded A4 READ result below.

- **Source correction:** nhãn context bị mojibake trong services/learning-service/src/roadmap/personal-roadmap-structure.ts đã được sửa thành “Ghi chú bối cảnh”; production caller duy nhất được rà là PersonalRoadmapService.prepareAgentEdit. Regression hiện có được mở rộng để giữ nguyên toàn bộ chuỗi. Reviewer chạy pnpm.cmd exec vitest run test/roadmap/personal-roadmap-structure.test.ts từ services/learning-service: exit 0, 16/16 PASS. Đây là unit evidence cho output text; không có browser/screenshot mới và không thay thế live acceptance.
- **Read-only UI/Owner evidence:** Auth, Course, Learning và AI Development target guards PASS. Existing Owner GET returned HTTP 200. Learning readback for native-only plan e343cb5f-0355-48b1-bb31-8d7041ee7583 is ACTIVE revision 1, source roadmap.data-engineer, with 6 placements; its original CREATE receipt is replayed=false. Screenshot 06 reloads existing conversation 14fc… with discovery turn 2977… and UNKNOWN turn 3b87…; UI states it will not resend. Screenshot 07 shows the existing native-only plan; screenshot 08 shows chat entry. Browser console had 0 errors. No new turn, action, fixture or provider call occurred; these are read-only checks and do not constitute A4 acceptance.
- **Accounting/provider boundary:** no new provider experiment was run. Historical 42 GENERATE / 43 COUNT_TOKENS remains tied to the earlier handoff ledger and cannot be reconciled to current conversation scope or Redis capacity. A separate unscoped Pacific-day query showed 9 COUNT_TOKENS / 9 GENERATE attempts across two pools, including 6 settled GENERATE and 3 UNKNOWN; it is not a trustworthy remaining-budget calculation. Redis capacity and current usage attribution are NOT VERIFIED. The fresh provider branch was safely stopped before dispatch; no further provider call or runtime investigation is planned under this freeze.
- **Runtime closeout:** Auth/Course/Learning/AI Development guards passed read-only, existing Owner GET returned HTTP 200, and Learning readback confirmed the existing native-only plan remains ACTIVE at revision 1 with six placements. The normal existing Development services and Web remain running; Browser MCP is closed. Temporary scripts and artifacts were cleaned. These checks establish current UI/Owner state only; no provider capacity, full integration, A4 recovery or A4/A5 blanket acceptance is claimed.

### Bounded A4 READ attempt (2026-11-05)

- **Target and preflight:** same normal Development checkout at HEAD `a462c16dbadec2510d306cf03fd925c7e5fa36cc`, UI route `/my-roadmaps/operator`; Auth/Course/Learning/AI owner guards exited 0 against the same approved targets. AI target was the restricted pooler `ep-red-resonance-a1s78pyx` (project/branch null). Fresh AI `GET /capabilities` returned HTTP 200 with dispatch enabled and Companion/Operator Gemini profiles configured and enabled; the configured model was `gemini-3.5-flash-lite`. This capability response checks its capacity path through Redis but did not establish a numeric remaining quota.
- **Live READ:** one UI request for public catalog keyword Python was submitted; the request `POST .../:conversationId/turns` returned HTTP 202 and polling GETs returned HTTP 200. Conversation `2d5d8b30-883f-4740-a5f0-bad2acb02b22`, turn `f422936f-8879-4410-a28f-759bade43166`, reached terminal `UNKNOWN` after approximately 63 seconds. UI showed that the system would not resend this turn. The READ result is unaccepted; this is not a functional acceptance PASS. No automated test command or suite count was recorded for this single live UI attempt.
- The run stopped at the UNKNOWN boundary. No retry, replay, replacement request, project/model switch, comparison, choose, preview, confirmation, restart, native CLONE, or Owner effect was performed. The downstream A4 journey is NOT RUN. No General Chat/context smoke was run.
- **Reload and browser evidence:** after reload the conversation detail GET returned HTTP 200 and network observation found no `/turns` POST. Screenshot 12 shows the same UNKNOWN. Browser console contained error/warning entries; a safe scan found no raw provider, key, or stack markers. No fresh Owner readback was performed because no action/effect was reached. Browser was closed; existing Development services remain running; the conversation and UNKNOWN record were retained.
- **Provider/accounting boundary:** exact-turn reconciliation ran through `node scripts/with-development-database.mjs --service ai -- node services/ai-service/.codex-read-agent-attempts-20261105.mjs` (AI target guard and wrapper exit 0; temporary query script removed), against AI Development target `ep-red-resonance-a1s78pyx`, `neondb/public`. It matched **3 COUNT_TOKENS SETTLED; 3 GENERATE total**: DECIDE request `49cbae62-bcdd-8a98-a83c-d2c7d6427c2e` SETTLED (no safe decision object in stored payload); REFINE request `dcb5fa30-543f-8704-ae6b-36e7f486dfa3` SETTLED with sanitized READ decision and two `read_public_roadmap` calls; SYNTHESIZE request `91f9e4fb-f78c-8827-a5bd-c72d064718e7` UNKNOWN with safe reason `UNAVAILABLE`, linked GENERATE attempt `3b36149a-7865-485b-a9ec-e05b26b3c7d7` UNKNOWN / `GENERATE_TRANSIENT_SERVER_ERROR` / HTTP 503; COUNT_TOKENS record `6ac1036a-72cf-4d70-b453-0a9efb1a1c1a` SETTLED. `turn.result` is null, so READ page/tool execution results remain NOT VERIFIED. The UNKNOWN remains charged and was not retried. Adding these 3/3 attempts to the earlier 42/43 checkpoint yields **45 GENERATE /46 COUNT_TOKENS of 48/64 only if** the earlier checkpoint is complete and non-overlapping; this is conditional ledger arithmetic, not current Redis capacity or remaining quota. Attempt-level provider `UNAVAILABLE` is verified; aggregate Redis/current capacity remains **NOT VERIFIED**. No broad/day/all-time query is substituted.
- No new source defect was proven by this run. Overall A4 remains **DEVELOPMENT COMPLETE / LIVE ACCEPTANCE PARTIAL**; the scoped READ attempt itself is **UNKNOWN / NOT ACCEPTED**. Security remains **PENDING/BLOCKER**, human validation remains **PENDING**, and administrative closure remains pending explicit PO acceptance of the listed limitations. No A6/A7 backlog, follow-up Agent run, or additional provider call is opened.

### Bounded post-UNKNOWN repair and Development diagnostics (2026-11-05)

This follow-up preserves the original A4 UNKNOWN and does not reopen an Agent stage. The current bounded live flow is separately authorized and is not a replay of that historical turn.

- **Source defect and repair:** `executeReadTurn` persists each successful, schema-validated READ observation into the existing `readCheckpoint` before SYNTHESIZE. When the later GENERATE became UNKNOWN, `finish()` then set both `result` and `input` to database NULL, erasing that checkpoint. The post-run row had `turn.result = null`; the attempt's READ page results are therefore unrecoverable and remain NOT VERIFIED. The minimal repair retains only `storedReadCheckpoint(turn.result)` when the terminal status is UNKNOWN and the existing `payloadExpiresAt` has not passed. It continues clearing input and cancel receipt, keeps UNKNOWN/reason/usage journal unchanged, does not expose a result through the UNKNOWN turn projection, and leaves existing expiry/deletion clearing in place. No replay, retry, project/model switch, answer synthesis, API/DTO, migration, or new recovery path was added.
- **Focused TDD and verification:** the targeted regression first failed because UNKNOWN finalization nulled `result` (RED: 1 failed, 49 filtered). The existing Companion READ test file then passed **50/50, 0 skipped**, exit 0 with `pnpm exec vitest run test/learning-companion/companion-read.test.ts --no-file-parallelism` from `services/ai-service`. `pnpm exec tsc --noEmit` from the same service exited 0; targeted `git diff --check` exited 0. This is unit/source verification with the existing local test harness, not provider, browser, or integration acceptance. The full service suite was not run.
- **Independent review and browser boundary:** the scoped review confirmed that the checkpoint passes the existing bounded READ-state validator, UNKNOWN remains unprojected as an answer, and expiry/deletion still clear payload. No source-level must-fix was reported. The updated source was loaded for the bounded browser run below, which remains PARTIAL / NOT ACCEPTED.
- **Login diagnostic chronology:** the first browser UI submission failed before `pnpm.cmd dev:seed:accounts`; seeding then exited 0, and a second submission of the same configured identity values also failed. Live diagnostics report four Next server-action `/login` POST entries returning HTTP 200, with the UI showing its generic invalid-credentials message. The identity values were read privately from root `.env`; a boolean-only check confirmed the PowerShell-read values matched Node `parseEnv` and that no process override was set. The raw form payload and server-action response body were not inspected, so the submitted bytes and precise historical Auth rejection reason are unknown.
- **Auth target and request path checks:** a guarded read-only Auth Development DB/Redis diagnostic exited 0 and found one case-insensitive email match for the canonical Student identity, matching canonical ID, `STUDENT` / `ACTIVE`, password hash matching the configured Development value, `CREDENTIALS` source, and `legacyAuthAllowed=true`. At that check, the login-failure counter was 2 with a 392-second TTL and one recent `AUTH_LOGIN_FAILURE` diagnostic; this was before the succeeding direct login. Runtime review found no Auth database URL process overrides; Auth loads `services/auth-service/.env`, the same file used by the seed target guard. Current Web config points server/public Gateway traffic to loopback port 8000 with `/auth`; Kong maps `/auth` to the Auth service on port 3001 with path stripping; direct Auth and Kong `/auth/readyz` both returned safe HTTP 200 readiness responses. These checks establish the current configured path, not the route/body of the earlier failed server actions.
- **Direct Gateway check:** one direct `GATEWAY_URL/auth/login` request using the current configured stable Student identity returned HTTP 200, envelope code 200, `success=true`, and a `trace_id`. The summary output omitted all token values and the request body. This normal Development login created one short-lived session; it did not change learner/business data. The successful current request confirms that the current seeded credentials work through Gateway → Auth, but does not identify why the earlier server-action submissions failed. At this diagnostic checkpoint, no further login request or routing change had been made; the subsequent UI login is part of the separately authorized live flow below.
- **First fresh live flow after the checkpoint repair (separate from the historical A4 UNKNOWN):** after UI login, one new public READ request was submitted from `/my-roadmaps/operator`. The request asked for a keyword search on Python and both the Python and Kỹ sư Dữ liệu roadmaps, without creating or changing data. Conversation `4f6f6180-4008-42c6-ba61-55f7619453d1`, turn `1f5dd39c-67bb-48f8-90f8-e3b1918635cf`, ended `FAILED / PROVIDER_RESPONSE_INVALID`; the UI showed its safe fallback. Reload returned the same failure and made no second turn POST. Screenshots 13–17 in `evidence/agent-v1-final/` record chat entry, consent, pending state, failure, and failure after reload. No answer, candidates, composition, or Owner write was produced.
- **Root cause of the fresh failure:** the exact settled DECIDE call searched with `{query: "Python", kind: "ROLE_BASED"}` (limit omitted, so the schema default applied). The settled REFINE decision then requested `read_public_roadmap` for `roadmap.python` and `roadmap.data-engineer`, each with limit 10. Both IDs were distinct and structurally valid, but `roadmap.python` is Skill-based and was not among the Role-based search's displayed refs. The service correctly rejected the unobserved detail before dispatching a detail read or making a SYNTHESIZE request; the search filter and later READ decision were inconsistent. Two COUNT_TOKENS and two GENERATE attempts settled through Gemini `gemini-3.5-flash-lite`; DECIDE used the configured `project-1` alias and REFINE used `project-2`, with the provider result matching each request's project. No routing snapshot or qualification pin was recorded. A current public Course search for Python returns both requested IDs and other matches, but the failed turn's search observations and original snapshot fingerprint were erased, so that current response does not prove the historical candidate set.
- **Repair for the failure and retained evidence:** the public search tool description now directs broad keyword/all-match requests to omit `kind` unless the learner explicitly restricts results to one type; explicit single-type filters remain supported. Finalization now retains only the existing schema-validated READ checkpoint for terminal UNKNOWN or FAILED/PROVIDER_RESPONSE_INVALID while the existing payload TTL is live. FAILED status/reason remain unchanged, input is not repurposed, the API projection still hides the checkpoint for non-COMPLETED turns, and there is no answer synthesis, replay, or retry. Existing TTL and deletion cleanup remain in force. The prior successful READ checkpoint regression remains in the same test file.
- **Focused verification for this repair:** the regression for a Role-based Python search followed by an unobserved Python Skill detail first failed because finalization cleared `result`; it passed after the retention change. The existing Companion READ file passed **51/51**, the Companion provider file passed **29/29**, `pnpm exec tsc --noEmit` exited 0, and targeted `git diff --check` exited 0 (Git emitted only LF-to-CRLF notices). An independent source review reported no must-fix; runtime watch confirms the service loaded the updated source. This is targeted unit/type/source evidence, not live acceptance.
- **Second fresh live attempt after broad-filter guidance:** one new READ request asked for public Python and Data Engineer roadmaps, with no changes. Conversation `e57cefd0-c285-46cb-8238-88b40f11cb49`, turn `29b15787-e2a6-4fbb-a7a3-b6f07b95557d`, ended `FAILED / PROVIDER_RESPONSE_INVALID`. Reload preserved the failure and sent no second turn POST. Screenshots 20 and 21 in `evidence/agent-v1-final/` show the failed turn and reload. No result, candidates, composition, Owner read, or write was produced.
- **Exact cause of the second fresh failure:** the only provider phase was settled `DECIDE`. Its initial `read_roadmaps` call contained two separate `search_public_roadmaps` calls, for `{query: "Python"}` and `{query: "Data Engineer"}`. The initial declaration allowed up to two calls, while the service invariant permits at most one distinct search query per read turn; `executeReadTurn` correctly rejected the batch before owner-tool execution, checkpoint creation, or synthesis. COUNT_TOKENS and GENERATE settled through `gemini-3.5-flash-lite` on the configured `project-1` alias. No retry, project switch, detail read, or SYNTHESIZE request occurred.
- **Minimal contract repair:** the initial Companion `read_roadmaps` declaration now allows one call (`calls.maxItems: 1`) and both its schema description and system instruction tell the model to issue one broad search and wait for results before follow-up reads. Dynamic REFINE declarations still allow up to two calls when the service exposes observed detail tools; the server continues to restrict those tools to observed refs. The one-distinct-search invariant, observed-reference validation, tool execution, and failure handling are unchanged.
- **Focused source verification:** the checkpoint-retention regression and the initial single-search declaration regression were both RED before their respective fixes. The final focused files passed **80/80 total, 0 skipped** (`companion-provider.test.ts` 29/29; `companion-read.test.ts` 51/51). `pnpm.cmd --filter @lms/ai-service exec tsc --noEmit` exited 0 and `git diff --check` exited 0. Independent source review reported no must-fix, and runtime confirmed the repaired source was loaded. Verification ran on checkout HEAD `bb618a8` with a dirty working tree; no commit was made. This is focused unit/type/source and bounded runtime evidence, not a full suite, model-routing matrix, production, or blanket A4 PASS.
- **Post-repair live READ, first turn:** conversation `669a5f08-b12f-4e08-828f-65f5f6b16c91`, turn `fa1d50c1-4ed6-4fd9-ab39-2affc8b67f48`, completed as `GEMINI / GENERAL`. DECIDE used one public search with query `Python`, no `kind`, on project-2; Course returned seven candidates including `roadmap.python` and `roadmap.data-engineer`. REFINE on project-1 read `roadmap.ai-ml-engineer` and `roadmap.data-analyst` instead. SYNTHESIZE on project-2 stopped. The answer had one GENERAL block and zero citation refs; no composition was created. BFF showed the seven candidate IDs, but screenshot 24's UI did not display the candidate list or source links, and the model did not return a grounded answer for the requested pair. No learner selection, preview, or Owner write occurred.
- **Follow-up READ/compare turn:** same conversation, turn `f1de2d13-d07a-4053-a983-918d0b23327d`, ended `UNKNOWN / UNKNOWN_OUTCOME`. DECIDE on project-1 requested two exact detail reads, `roadmap.python` and `roadmap.data-engineer`; both Course observations were `OK`. The retained source search observation is `OK` and contains seven candidates. REFINE counted 4,298 input tokens on project-2, then GENERATE ended with typed outcome `GENERATE_TRANSIENT_SERVER_ERROR_503`; dispatch is UNKNOWN, with no response payload. The request journal has no later phase or project retry. This is provider HTTP 503 evidence, not quota-exhaustion or remaining-capacity evidence.
- **Checkpoint and reload boundary:** the turn's backend result retains the schema-validated readState: successful search and both successful detail observations, exact refs, and context state. The UNKNOWN projection still withholds the answer/checkpoint from the client; BFF GET after reload still reports two turns (first COMPLETED/GENERAL, second UNKNOWN), with zero `/turns` POST after reload. This verifies checkpoint preservation without replay or answer synthesis. Screenshots 22-27 record consent, READ pending, GENERAL clarification UI, comparison pending, UNKNOWN, and UNKNOWN after reload. Screenshots 26 and 27 are identical error-state crops; BFF GET and the guarded journal, not the image, provide persisted-state evidence. Safe console scan found two message lines and no secret/token/password, stack, or raw-provider markers; a full UI surface scan was not run.
- **Remaining A4 gates:** no grounded comparison for the requested Python and Data Engineer pair, no successful answer, composition, learner selection, preview, explicit confirmation, CLONE, Learning receipt, or post-write Owner readback was reached. There was no Owner mutation. Earlier native smoke evidence is a separate native-only fixture and does not fill this Agent/A4 gap. Only `gemini-3.5-flash-lite` was exercised across project aliases 1 and 2; this does not qualify a routing/model matrix. Keep A4 **PARTIAL / NOT ACCEPTED**. The latest UNKNOWN cannot be resolved by another authorization or replay; reconcile any existing provider/turn result first. No further provider attempt is planned in this handoff.
- **Observed routing scope:** the two configured Gemini project aliases both received actual requests during the bounded conversation. The legacy `agentRoutingEnabled` flag was unset/false and per-project routing eligibility was absent; project keys were present, but only `gemini-3.5-flash-lite` was exercised. This does not establish a routing/qualification matrix or remaining quota, and the HTTP 503 is not evidence of quota exhaustion.
- **Runtime readiness snapshot:** Auth, Course, Payment, Media, Notification, Learning, and AI direct `/readyz` checks returned HTTP 200, code 200, `ready=true`; Kong `/auth/readyz` and Web `/login` returned HTTP 200. Existing Development services and Web remain running; none was restarted. The live agent closed Browser MCP. Readiness does not establish provider capacity or remaining quota.
- **PO review reference (no new provider request authorized):** current local Web route is `http://localhost:3000/my-roadmaps/operator`; the recorded conversation is `669a5f08-b12f-4e08-828f-65f5f6b16c91`. Reuse the stable Student Development identity through root `.env` keys `E2E_STUDENT_FREE_EMAIL` and `E2E_PASSWORD`; no values or credentials are included here. Read-only prompt template: “Tra cứu danh mục lộ trình công khai của NexEdu theo chủ đề Python, bao gồm cả lộ trình kỹ năng Python và lộ trình nghề nghiệp Kỹ sư Dữ liệu. Hiển thị hai lộ trình này và tóm tắt phạm vi của mỗi lộ trình. Chỉ dùng dữ liệu công khai; chưa so sánh, chọn, sao chép hoặc thay đổi lộ trình.” Follow-up template: “So sánh hai lộ trình ‘Python’ và ‘Kỹ sư Dữ liệu’ về phạm vi, thứ tự học và mức phù hợp cho người mới bắt đầu hướng tới nghề Data Engineer. Chưa chọn, sao chép hoặc thay đổi dữ liệu.” The current conversation already has an UNKNOWN turn; inspect it read-only and stop there. Never replay or continue the UNKNOWN action, and do not treat separate approval as clearing its uncertainty.

### Current live screenshots

| Screenshot | Evidence and limit |
|---|---|
| ![13 - chat entry](evidence/agent-v1-final/13-live-chat-entry.png) | Entry state before the fresh READ; no provider result. |
| ![14 - consent](evidence/agent-v1-final/14-vietnamese-consent.png) | Explicit Gemini consent dialog. |
| ![15 - READ pending](evidence/agent-v1-final/15-vietnamese-read-pending.png) | Earlier bounded READ pending state. |
| ![16 - first failure](evidence/agent-v1-final/16-vietnamese-read-failed.png) | First fresh turn's safe error UI; BFF/journal establish state. |
| ![17 - first failure after reload](evidence/agent-v1-final/17-vietnamese-read-failed-reload.png) | Reloaded first failure; network observation found no new turn POST. |
| [18 - current Python catalog BFF](evidence/agent-v1-final/18-current-python-catalog-bff.png) | Read-only catalog view; not the failed turn's historical snapshot. |
| ![19 - mixed search consent](evidence/agent-v1-final/19-mixed-search-consent.png) | Consent for the second fresh attempt. |
| ![20 - mixed search failure](evidence/agent-v1-final/20-mixed-read-failed.png) | Second fresh turn's error UI; journal shows two initial searches. |
| ![21 - mixed search failure after reload](evidence/agent-v1-final/21-mixed-read-failed-reload.png) | Reloaded failure; no second turn POST. |
| ![22 - final READ consent](evidence/agent-v1-final/22-single-keyword-consent.png) | Consent for the final bounded conversation. |
| ![23 - final READ pending](evidence/agent-v1-final/23-single-keyword-read-pending.png) | Final conversation's initial READ pending state. |
| ![24 - GENERAL response](evidence/agent-v1-final/24-single-keyword-read-general.png) | GENERAL clarification UI; it does not show the seven BFF candidate IDs. |
| ![25 - comparison pending](evidence/agent-v1-final/25-context-compare-pending.png) | Follow-up comparison pending state. |
| ![26 - comparison UNKNOWN](evidence/agent-v1-final/26-context-compare-unknown.png) | UNKNOWN error crop; no persisted-state proof by itself. |
| ![27 - comparison UNKNOWN after reload](evidence/agent-v1-final/27-context-compare-unknown-reload.png) | Same crop as 26; BFF GET plus zero post-reload turn POST establish reload state. |

## Nguồn status và evidence

- [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md) — product direction, canonical model, phase status và authority duy nhất.
- [Agent Architecture Standards](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) — invariants và PO Multi-Project Capacity.
- [Agent Audit & Development Master Plan](NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md) — A0–A7 architecture/evidence map.
- [A0 execution/closure ledger](implementation/A0-IMPLEMENTATION-PLAN.md#916-po-development-closure--2026-11-03).
- [A1/A2 implementation and live ledger](implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md).
- [A3–A5 implementation and final dispositions](implementation/A3-A5-UNIFIED-AGENT-IMPLEMENTATION-PLAN.md).
- [Agent docs index](README.md) and [AI Service module ownership](../../services/ai-service/README.md).

Các ledger giữ chronology, errors, UNKNOWNs, receipts, source diffs và test/runtime evidence nguyên trạng. Khi có final PO disposition, chỉ cập nhật banner/status/link một lần trong handoff cùng các authority/supporting docs được chỉ định; không viết lại history hoặc xóa evidence. Không tạo plan, phase hay backlog Agent song song.



## Final E2E campaign 2026-11-06

**Phạm vi:** một campaign Development duy nhất, chạy qua UI thật (Browser MCP) trên checkout hiện tại, model runtime `gemini-3.5-flash-lite` theo profile PO đã duyệt (không đổi sang 3.8/3.6). Technical/development evidence; **không** phải human validation, production, security hay model-matrix qualification.

### Root cause đã sửa (finding của Codex)

Yêu cầu "tìm Python và Kỹ sư Dữ liệu" bị model ghép thành một query `Python Kỹ sư Dữ liệu`; matcher yêu cầu nguyên cụm nằm trong một field nên trả `NO_MATCH`. Sửa gốc, không hardcode tên:

| Thay đổi | File |
|---|---|
| `resolveRoadmapSearchTargets`, `roadmapIdentityPhrases`, `hasRoadmapSearchWholePhrase`, `normalizeRoadmapSearchPhrase`: tách query thành nhiều target theo cụm identity thật của từng roadmap (title/alias/id), mỗi target match độc lập; một tên vẫn match như cũ | [roadmap.ts](../../packages/types/src/roadmap.ts) |
| Public catalog search dùng resolver trên | [course-public.client.ts](../../services/ai-service/src/integrations/course/course-public.client.ts) |
| Owned-roadmap search (`search_owned_roadmaps`) dùng cùng resolver | [personal-roadmap.service.ts](../../services/learning-service/src/roadmap/personal-roadmap.service.ts) |
| Continuity: alias trong ngoặc của title và liên từ "và" khi so sánh | [companion-read-continuity.ts](../../services/ai-service/src/learning-companion/companion-read-continuity.ts) |
| Gemini lặp lại passage `refId` UUID trong `answer.text`; UUID bị loại khỏi `modelNarrative` hiển thị, `citationRefs` và checkpoint/hash giữ nguyên | [companion.service.ts](../../services/ai-service/src/learning-companion/companion.service.ts) |
| Thẻ tiến độ composition hiển thị "Đã hoàn tất" khi và chỉ khi có RECEIPT clone khớp nguồn đã chọn (sau Owner readback) — trước đó kẹt "Chờ bạn xác nhận" sau khi đã lưu | [learning-companion-panel.tsx](../../apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx) |

### Hành trình thực tế (conversation `86882753-79d2-4ad4-84bf-db7b488cb467`, actor stable Development Student)

| Bước | Kết quả | Evidence |
|---|---|---|
| 1 READ | PASS — tìm đúng `roadmap.python` và `roadmap.data-engineer`, đọc detail cả hai, giải thích phạm vi tiếng Việt, citation [1][2] mở đúng nguồn. 3 GENERATE / 3 COUNT_TOKENS | ảnh 01, 02 |
| 2 COMPARE | PASS — so sánh từ observation đã đọc (nền tảng chung "Nền tảng Python", phạm vi, thứ tự). 1 GENERATE / 1 COUNT_TOKENS, không đọc lại Owner | ảnh 03 |
| 3 SELECT | PASS — chọn `Kỹ sư Dữ liệu` bằng nút gắn conversation/turn/composition revision/displayedSetFingerprint; 0 GENERATE | ảnh 04 |
| 4 PREVIEW | PASS — "4 giai đoạn và 6 môn học chuẩn", chưa có dữ liệu lưu | ảnh 05 |
| 5 CONFIRM | PASS — đặt tên "Kỹ sư Dữ liệu — Lộ trình cá nhân", xác nhận rõ ràng một lần | ảnh 06 |
| 6 CLONE | PASS — native CLONE, proposal `e2cf0306-2bce-4066-b358-518744a5a72d` CONFIRMED, command `d96a69f9-c996-4728-99bd-f9843e2e7505`, plan `0185e2d3-607b-48d8-9c1a-6cd52a4d5077` revision 1, `replayed=false`. Replay cùng `commandId`: HTTP 200, cùng plan/revision, `replayed=true` | ảnh 07 |
| 7 VERIFY | PASS — receipt COMMITTED, readback COMPLETE (committed = current revision 1); plan ACTIVE, source `roadmap.data-engineer`, 4 groups / 6 placements đúng 6 Item canonical; chỉ **một** plan mang tiêu đề đó sau replay (không trùng); My Roadmap mở được sau reload | ảnh 08 |

Ảnh nằm trong [evidence/agent-v1-final/](evidence/agent-v1-final/): `2026-11-06-e2e-01-assistant-ready.png` … `2026-11-06-e2e-08-my-roadmap-owner-readback.png`. Console Browser: 0 error; không raw error/stack/UUID nội bộ trong narrative hiển thị.

### Accounting của campaign

Codex turn lỗi (`2cc41f17…`/`df77d281…`): 2 GENERATE / 2 COUNT_TOKENS, đã settled, 0 UNKNOWN. Campaign này: READ 3/3 + COMPARE 1/1 + các bước SELECT–VERIFY 0/0 (native lane, không gọi LLM). **Tổng 6 GENERATE / 6 COUNT_TOKENS** trên ceiling 12/16; 0 UNKNOWN, không replay, không reset quota, không có 503 trong campaign. Redis capacity hiện tại vẫn NOT VERIFIED (không dùng phép cộng này làm remaining-quota).

### Verification (focused, không chạy full suite)

| Lệnh (từ repo root) | Kết quả |
|---|---|
| `pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-companion/companion-read.test.ts test/learning-companion/companion-read-continuity.test.ts --no-file-parallelism` | exit 0, 77/77, 0 skipped (đã gồm regression multi-target, thứ tự khác nhau, không tìm thấy, một tên; fixture thêm echo refId inline) |
| `pnpm.cmd --filter web-client exec vitest run --config vitest.config.ts src/components/roadmap/personal/operator/learning-companion-panel.continuity.test.tsx` | exit 0, 16/16, 0 skipped |
| `pnpm.cmd --filter @lms/ai-service exec tsc --noEmit` | exit 0 |
| `pnpm.cmd --filter web-client exec tsc --noEmit` | chỉ lỗi trong file sinh `.next/dev/types/validator.ts` (artifact của dev server đang chạy), không lỗi source; chưa claim PASS cho Web typecheck |

Unit/regression PASS không thay cho E2E; E2E PASS ở trên là bằng chứng độc lập trên Development target thật. Sandbox của công cụ không truy cập được Node trong Program Files nên các lệnh test chạy ở execution context có quyền, cùng checkout/DB target.

### Phân loại trạng thái

| Hạng mục | Trạng thái |
|---|---|
| Multi-target discovery (Python + Kỹ sư Dữ liệu) live | **PASS** |
| READ → Compare grounded, tiếng Việt, citations | **PASS** (chấm bởi người đọc transcript; không phải human validation) |
| Select → Preview → Confirm → native CLONE → Owner receipt/readback, idempotent replay | **PASS** |
| W1–W4 regression (types, AI read/continuity, web panel) | **PASS** (focused) |
| Provider 503/UNKNOWN recovery trên runtime | **NOT VERIFIED** live trong campaign này (503 không xảy ra); chỉ có regression/source evidence |
| Routing v1 3.8→3.6 / A-B qualification | **SAFE-OFF / NOT VERIFIED** — runtime giữ profile 3.5 Flash-Lite đã duyệt |
| Web `tsc --noEmit` | **PARTIAL** — chỉ bị artifact `.next` |
| Security S1/S2/S3, production, R8/R9 | **PENDING** (không đổi) |
| Human/product validation | **HUMAN VALIDATION PENDING** |

### Giới hạn còn lại và hạng mục đóng băng

- Một campaign, một conversation, một model profile; không chứng minh độ phủ model/câu hỏi.
- Narrative của model vẫn do Gemini 3.5 Flash-Lite sinh; chất lượng chưa được người thật đánh giá.
- Đóng băng, chuyển tương lai (không thuộc v1): qualification Routing v1/3.8/3.6, observability trace async đầy đủ, partial-UNKNOWN safe projection, long-term memory, A8/A9.

### Đề xuất đóng

Đề xuất PO nhận **scoped functional technical closure** cho Agent Core v1 (Development): hành trình đầy đủ đã chạy thật với Owner receipt/readback. Security/production/human validation giữ PENDING và không bị đóng bởi tài liệu này. Sau closure, freeze Agent feature work và chuyển trọng tâm về G1–G4 theo [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md). Dữ liệu Development do campaign tạo (plan `0185e2d3…`) được giữ làm evidence; chưa archive.

### Independent review (Gemini Flash subagent, read-only)

Findings và disposition: **fixed** — UI composition progress chỉ báo hoàn tất khi receipt khớp chính xác nguồn đã chọn (bỏ nhánh thiếu sourceRoadmapId); so sánh tiếng Việt chấp nhận liên từ ới. Sau sửa: AI 77/77, Web 16/16 (focused). **Accepted limitations (không phải regression của v1, không có title catalog hiện tại kích hoạt):** (1) title roadmap chứa liên từ à kèm tiền tố hội thoại có thể bị tách nhầm trong fallback split ([roadmap.ts](../../packages/types/src/roadmap.ts)) — kết quả là target dư/không match chứ không ghi sai dữ liệu; (2) search_owned_roadmaps giải target trên trang 100 dòng hiện tại; (3) stripInlinePassageRefIds giữ nguyên text khi block chỉ gồm trích dẫn (tránh block rỗng, hiếm). Không có finding P0; không phát hiện ReDoS. Review do model Flash theo yêu cầu PO là Gemini 3.8 Flash High-equivalent tier; không dùng Sonnet cho subagent.

