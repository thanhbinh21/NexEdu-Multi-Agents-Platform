# NexEdu AI & Agent Master Plan — Detailed Implementation Plan

> **DRAFT FOR PO REVIEW — 2026-10-15.** Đây là đề xuất điều phối implementation sau R1–R7, chưa là product authority, chưa mở phase và chưa authorize implementation, migration, provider experiment hoặc rollout. [Master Plan chính thức](../../roadmap/MASTER-PRODUCT-PLAN.md) tiếp tục là authority duy nhất. Các stage S0–S6/SX dưới đây là nhãn dependency của đề xuất, không thay thế số R hiện hành.
>
> **For agentic workers:** Sau khi PO duyệt phạm vi thực thi cụ thể, dùng `executing-plans` hoặc `subagent-driven-development` nếu được chọn; thực hiện từng work package với test/review tương ứng. Mọi checkbox trong tài liệu còn chưa thực hiện. Không tự commit, mở stage tiếp theo hoặc gọi provider từ tài liệu này.

**Goal:** Phát triển một Personal Learning Companion giúp learner hiểu kiến thức, luyện tập, quay lại học và điều chỉnh My Roadmap bằng các hành động có kiểm soát; chỉ dùng Agent khi lựa chọn bước động tạo giá trị hơn workflow.

**Architecture:** Learning Service sở hữu assistance, session, memory và personal proposals; Course tiếp tục sở hữu canonical knowledge/publication. Một companion kết hợp deterministic features, AI features/workflows và tối đa một logical coordinator với hai chế độ Agent A1/A2; thay đổi personal plan/memory đi qua owner command với exact confirmation, còn session actions nằm trong nhiệm vụ learner đã giao.

**Tech Stack:** Giữ TypeScript/NestJS, Next.js, Zod, Prisma/PostgreSQL và Kong hiện có. Chưa chọn model/framework mới; khởi đầu bằng structured retrieval, provider transport phù hợp và orchestration trong Learning. Không mặc định thêm vector DB, graph DB, MCP server hoặc AI microservice.

**Spec:** [AI & Agent Vision Proposal](../../research/AI-AGENT-VISION-PROPOSAL.md), đặc biệt §4–9. PO đã đồng ý hướng Personal Learning Companion; lựa chọn triển khai, ngân sách và các gate mới trong tài liệu này vẫn chờ phê duyệt.

## 0. Cách đọc, phạm vi và quyết định đề xuất

**Đề xuất chính:** Giữ R8 làm cửa vào grounded assistance; đổi mô tả R9 thành workflow lập My Roadmap có xác nhận, rồi tách Agent thành gate so sánh riêng. Xây C01 trước, bổ sung C02/C03 hẹp để tạo vòng học có giá trị, sau đó phát triển memory/review và planning theo hai nhánh. A1/A2 dùng lại các công cụ đã kiểm chứng. Career Intelligence có nhánh cam kết trong định hướng, không phụ thuộc việc Agent hay Multi-Agent thành công.

Không thiết kế lại R1–R7, không khôi phục Goal/Pack làm catalog, không tạo LMS song song. Không mở Creator/Admin AI, tự chạy code learner, tuyển dụng tự động, marketplace Agent, voice interview, calendar/email integration hoặc monetization AI trong scope này.

### Global Constraints

- Web/BFF → Kong → owner; actor lấy từ identity tin cậy, `/internal/*` có internal authentication. Không đọc DB service khác; response giữ `ApiResponse<T>` với `success`, `code`, `message`, `data`, `trace_id`.
- Canonical Item ID và personal placement ID giữ đúng semantics. Course giữ canonical publication; CourseVersion/enrollment pin/evidence lịch sử không bị sửa bởi assistance.
- AI không quyết định official grading, mastery, completion/certificate, entitlement, payment hoặc publication; không expose các write tools tương ứng.
- Roadmap tick/CV/goal/note là self-report. AI feedback là formative observation. Không loại nào tự trở thành official evidence hoặc ghi `KnowledgeStateProjection`.
- Learner vẫn được học tự do, giữ cấu trúc/thứ tự đã chọn. Missing prerequisite là cảnh báo; malformed references, ownership, choice/cycle violations là hard gate.
- Memory và hành động ghi phải có quyền đúng mục đích. Đồng ý gửi câu hỏi không đồng nghĩa đồng ý lưu memory, gửi CV hoặc chạy background.
- AI off/error vẫn dùng được core, resources, progress, notes, My Roadmap. Không promote PREVIEW thành SUPPORTED để đáp ứng AI gate.
- Technical/development evidence không chứng minh human usefulness/learning effectiveness. Phần đó ghi `HUMAN VALIDATION PENDING`; không yêu cầu PO cung cấp người thật để hoàn tất technical scope.

### Review Focus

| Rủi ro ưu tiên | Hành vi bắt buộc | Work package kiểm chứng |
|---|---|---|
| Nguồn có thật nhưng không hỗ trợ quan hệ trong câu trả lời | Kiểm claim support, version/negation; không dùng URL hợp lệ làm chứng minh correctness | F02, H01 |
| Nguồn/quyền thay đổi giữa preview, confirm và apply | Revalidate; stale proposal phải tạo diff/xác nhận mới; không giả transaction xuyên service | P02, P03 |
| Đổi account, xóa memory hoặc revoke consent khi run đang chờ | Không tái xuất dữ liệu cũ từ cache/checkpoint; chặn bước chưa commit | M01, A01 |
| Mất ACK sau owner commit, hai tab cùng sửa, undo sau edit mới | Replay cùng command/payload, đọc trạng thái thật; undo không ghi đè edit hoặc xóa progress | P03, A02 |
| CV không đề cập kỹ năng, nguồn không đủ, thiếu question bank | Giữ UNKNOWN/unsupported; không suy thiếu năng lực hoặc bịa bài/Item | L01, K01 |

## 1. Baseline đã audit và khoảng cách cần giải quyết

Đây là **source/spec audit**, không phải fresh runtime acceptance. Các trạng thái R1–R7 lấy từ Master/checkpoint đã ghi nhận; không chạy lại provider, DB, E2E hoặc human study trong task lập kế hoạch này. Source hiện tại quyết định khả năng tái sử dụng; proposal không được xem là chức năng đã tồn tại.

### 1.1 Đối chiếu R1–R9

| Baseline | Kế thừa | Gap/dependency cho AI |
|---|---|---|
| R1 canonical roadmap foundation | Item identity, relations/branches, content/source provenance, Course publication | Tạo context đã lọc public scope và quyền external processing; không lấy internal snapshot nguyên khối |
| R2 discovery/reader | Explore, Item drawer/page, graph/list và key content | Assistance ở Item đang đọc; không tạo catalog hoặc chat destination bắt buộc |
| R3 learning state | Shared Item progress, local skip/choice, cursor, notes, Continue | Đọc đúng actor/context; progress không chứng minh hiểu biết |
| R4 My Roadmap | Clone/blank/customize, private Items, shared references, CAS, command receipts | Chưa có durable AI proposal, exact confirmation và durable undo sau apply |
| R5 Creator/Premium | Resource selectors, access-aware delivery, enrollment pin | Thông tin mapping không cấp entitlement hoặc quyền gửi nội dung ra provider; H1 recovery vẫn pending |
| R6 consolidation | Một product model; legacy authoring đã retire | Không mở lại GoalPlan để làm goal/memory của Companion |
| R7 usability/technical acceptance | Reader/composer, recovery, accessibility, truthful states | Master báo technical acceptance ngày 2026-10-13; Manual UAT riêng, public 20 PREVIEW, không 20 SUPPORTED |
| R8 DEFERRED | Grounded Q&A/hints; Learning owner, nguồn/quyền, fallback; bộ gate định lượng | S0/S1 cụ thể hóa; C02/C03 là mở rộng cần PO ghi nhận, không tự suy scope R8 |
| R9 DEFERRED | Exact-Item proposal → preview/edit/confirm → CAS/idempotency apply → undo | S4 là workflow đủ chức năng này; S5 mới kiểm khả năng Agent A1/A2 và gain so với workflow |

R1–R4 có historical technical closures; R5–R6 resolution/R7 acceptance được Master cập nhật ở §0. Không dùng body checkpoint cũ để kết luận chúng phải làm lại. H1 original Course V1/V2, SePay real QR/webhook và human validation không được tuyên bố đã giải quyết. Chỉ đưa gap ảnh hưởng trực tiếp vào stage tương ứng.

Hồ sơ đối chiếu: [R1 checkpoint](../../../tasks/audits/roadmap-centric/R1-TECHNICAL-CHECKPOINT.md), R2 trong Master §10, [R3 checkpoint](../../../tasks/audits/roadmap-centric/R3-TECHNICAL-CHECKPOINT.md), [R4 checkpoint](../../../tasks/audits/roadmap-centric/R4-TECHNICAL-CHECKPOINT.md), [R5 plan](../../../tasks/audits/roadmap-centric/R5-IMPLEMENTATION-PLAN.md), [R6 plan](../../../tasks/audits/roadmap-centric/R6-IMPLEMENTATION-PLAN.md), [R7 plan](../../../tasks/audits/roadmap-centric/R7-IMPLEMENTATION-PLAN.md) và [checkpoint cập nhật](../../../tasks/audits/roadmap-centric/WORK-SESSION-CHECKPOINT.md). Đây là bằng chứng theo phạm vi/ngày ghi nhận, không fresh test của tài liệu này.

### 1.2 Source findings có tác động tới thiết kế

| Source đã đối chiếu | Kết luận | Quyết định trong plan |
|---|---|---|
| [Roadmap contract](../../../packages/types/src/roadmap.ts), [Course client](../../../services/learning-service/src/roadmap/course-roadmap-client.ts) | Có public dataset projection và stable IDs; internal snapshot không đồng nghĩa toàn bộ nội dung được công bố | Exact Item lookup/public filtering trước generation; giữ content/source hash của run, không tạo RoadmapVersion registry |
| [Personal contract](../../../packages/types/src/personal-roadmap.ts), [service](../../../services/learning-service/src/roadmap/personal-roadmap.service.ts), [commands](../../../services/learning-service/src/roadmap/personal-roadmap-command.ts) | Actor+command receipt, payload hash, serializable transaction/row lock và expected revision đã có. `save` chỉ load catalog trong một số thay đổi | Reuse command path; bổ sung proposal guard/revalidation, không cho model gọi raw save tùy ý hoặc giả định save đã kiểm mọi source drift |
| [Knowledge State](../../../services/learning-service/src/foundation/knowledge-state.service.ts), [foundation controller](../../../services/learning-service/src/foundation/foundation.controller.ts) | Current state cần active GoalPlan + requirement snapshot; authoring GoalPlan đã trả 410 | Goal companion là learner intent gắn My Roadmap. Official projection chỉ đọc khi có mapping/evidence hợp lệ; vắng thì UNKNOWN, không tái tạo GoalPack |
| [Learning schema](../../../services/learning-service/prisma/schema.prisma), [retrieval policy](../../../services/learning-service/src/foundation/retrieval-policy.ts) | Review có purpose/version/fixed-v2; `SpacedReviewAttempt.isCorrect` bắt buộc boolean | Không nhét LLM feedback vào official attempts; giữ deterministic scheduler, thêm adapter cho personal review intent/observation khi cần (§4.4) |
| [Source policy](../../../services/course-service/src/draft-assistance/source-policy.ts), [text transport](../../../services/course-service/src/draft-assistance/text-provider.ts) | Policy Creator chỉ nhận SYNTHETIC/PUBLIC_REVIEWED_RIGHTS_VERIFIED; có Gemini/Groq transport, chưa có learner-private lane | Có thể reuse phần transport thuần sau kiểm tra; cần policy learner riêng, không gọi Creator API để gửi CV/notes |
| [Unit explanation](../../../services/course-service/src/draft-assistance/unit-explanation.service.ts) | Hard gate `UNIT_EXPLANATION_SOURCE_SUPPORT_ACCEPTED = false`; ENV enable không tự mở | Giữ lane cũ off. Không đổi cờ để coi R8 sẵn sàng; phải qualification mới, kiểm semantic support thay citation tồn tại |
| [Practice Coach](../../../services/learning-service/src/coach/practice-coach.service.ts) | Bounded/fixed steps và optional provider/mock không chứng minh Agent tự chọn bước | Chỉ reuse policy/session primitives phù hợp; không kế thừa nhãn Agent hoặc PASS của mock |
| [BFF](../../../apps/web-client/src/lib/api-client.ts), [Kong](../../../kong.yml), [resource access](../../../services/learning-service/src/roadmap/creator-resource-access.service.ts) | BFF ordinary timeout 12s, Course snapshot timeout 8s; access UNVERIFIED khi owner lỗi | Fit R8 ≤15s end-to-end bằng deadline phân bổ; Agent chờ input qua persisted state, không giữ một HTTP request lâu |
| [Generated corpus](../../../data/generated/CANONICAL-CORPUS.json) | Source aggregate tại audit: 70 roadmaps/139 Items, 20 PREVIEW/50 DRAFT; 78 public-referenced Items có reviewQuestions nhưng chưa có content.practice | Counts không phải runtime/quality. Pilot cần tập Item/question/scenario được review; không hứa C03 đủ coverage chỉ vì có câu hỏi |

### 1.3 ADR và research authority áp dụng

- [ADR-001](../../decisions/ADR-001-consolidate-ai-into-learning-service.md), [ADR-002](../../decisions/ADR-002-simplify-course-read-architecture.md), [ADR-003](../../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md): owners hiện hữu, không DB chung/AI deployable mới khi chưa có bằng chứng; không Kafka event cho mỗi chat/tool call.
- [ADR-006](../../decisions/ADR-006-course-versioning-and-publish-command.md), [ADR-007](../../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [ADR-008](../../decisions/ADR-008-assessment-lifecycle-and-grading-engine.md), [ADR-009](../../decisions/ADR-009-completion-decision-certificate-media-contracts.md): publish, pin, append-only evidence, grading và certificate do owner quyết định.
- [ADR-010](../../decisions/ADR-010-lesson-ai-context-boundary.md), [ADR-014](../../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-015](../../decisions/ADR-015-unified-claim-level-knowledge-state.md), [ADR-018](../../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md): context/provenance, purpose/scheduler, claim-level evidence và draft-only AI. Rights grant Creator không tự authorize learner-private processing.
- [ADR-016](../../decisions/ADR-016-engineering-evaluation-phase-19.md), [CHARTER](../../research/CHARTER.md), [PROTOCOL](../../research/PROTOCOL.md), [MEASUREMENT](../../research/MEASUREMENT.md): giữ nghiên cứu lịch sử frozen; study AI dùng extension/version riêng khi được duyệt, không trộn kết quả vào treatment cũ.

## 2. Phân rã 12 capability thành workstream

**Phân loại:** deterministic = code/rules quyết định; AI Feature = tác vụ AI hẹp; AI Workflow = code điều phối chuỗi/nhánh cố định; Agentic Capability = model tự chọn bước/tool theo quan sát trong quyền hạn; Multi-Agent = nhiều Agent có control loop/state riêng. Retrieval, RAG, memory, tool calling hoặc scheduler không tự nâng loại chức năng.

**Ưu tiên:** P0 bảo vệ trust boundary; P1 vòng học cốt lõi; P2 cá nhân hóa/định hướng nghề nghiệp; P3 chỉ thử khi nhu cầu và baseline cho thấy giá trị. Mức ưu tiên không phải authorization hoặc hạn giao cố định.

| Capability proposal | Workstream / stage | Giải pháp nhỏ nhất và đầu ra Learner | Disposition |
|---|---|---|---|
| C01 Contextual Mentor | Grounded help, S1 / P1 | AI Feature: câu trả lời/giải thích gắn exact Item và nguồn; retrieval/RAG chỉ khi cần vượt context hiện tại | Xây đầu tiên; không memory dài hạn/Agent bắt buộc |
| C02 Teach-back/Misconception | Learning practice, S2 / P1 | AI Workflow: feedback trên câu giải thích, giả thuyết hiểu lầm và câu kiểm tra/counterexample | Giữ; đầu vào A2 nếu adaptive loop đạt gate |
| C03 Transfer/Debugging Coach | Learning practice, S2 / P1 hẹp | Curated tasks + rubric + LLM hints; learner luyện một biến thể và nhận feedback formative | Gộp UI/session với C02; không chạy code hoặc tự tạo assessment chuẩn |
| C04 Return & Review | Continuity, S3 / P2 | Resume/due queue deterministic; recap AI tùy chọn từ memory đã xác nhận; A2 cho ôn thích ứng | Giữ scheduler đơn giản, không Agent cho nhắc lịch |
| C05 Goal-to-My-Roadmap | Planning, S4 / P2; S5 A1 | AI Workflow tạo plan diff; A1 tìm/đổi phương án khi constraints biến động | Workflow có giá trị độc lập; Agent conditional |
| C06 CV mapping | Career, S6 / P2 | Workflow trích spans, skills và canonical candidates; learner sửa/xác nhận | Giữ dài hạn; text-first, file parser sau gate |
| C07 CV/JD gaps | Career, S6 / P2 | Workflow phân biệt yêu cầu/claims/UNKNOWN; bảng gap truy vết tới nguồn, chuyển sang C05 | Giữ; không readiness/employability score |
| C08 Interview | Career, S6 / P2 | Text interview workflow với topic/time policy, rubric và luyện lại/plan proposal | Giữ; không hiring decision hoặc official grade |
| C09 Cross-roadmap Bridge | Planning, S4 / P2 | Shared IDs/relations deterministic, AI giải thích level/khác biệt và đề xuất thêm Item | Gộp vào C05; không Agent/service riêng |
| C10 Troubleshooter | Learning practice, S2 mở rộng / P2 | Workflow redact snippet/log → giả thuyết → gợi ý kiểm tra → liên hệ Item | Gộp C03; chỉ scope snippet/log hẹp, không truy cập repo/shell |
| C11 Change Brief | External freshness, SX / P3 | Allowlist watch/retrieval + tổng hợp có ngày/version | Defer; prerequisite nguồn/quyền/live-retrieval safety và nhu cầu thật |
| C12 Multi-perspective Rehearsal | Research, SX / P3 | Một workflow theo nhiều rubric trước; thử workers tự tra cứu độc lập nếu có lý do | Không dependency release; Multi-Agent chỉ sau comparative gate |

Không bỏ Career Intelligence. Không có C13/C14: **A1 là chế độ planning động của C05/C09; A2 là chế độ session động của C02/C03/C04**, có thể nhận context từ C10. Hai mode có state theo task nhưng cùng logical coordinator và permission layer; không giao cho nhiều Agent cùng ghi plan/memory.

## 3. Roadmap theo dependency và trải nghiệm

```mermaid
flowchart TD
    S0["S0: Context, policy, evaluation foundation"] --> S1["S1: Contextual Mentor"]
    S1 --> S2["S2: Teach-back và luyện tình huống"]
    S1 --> S3["S3: Memory và Return/Review"]
    S1 --> S4["S4: Goal-to-My-Roadmap workflow"]
    S4 --> A1["S5/A1: Planning Agent có giới hạn"]
    S2 --> A2["S5/A2: Adaptive learning session"]
    S3 --> A2
    S4 --> S6["S6: CV/JD, mapping, plan, interview"]
    S2 --> S6
    S6 -. "input tùy chọn" .-> A1
    S1 --> SX["SX: Live retrieval hoặc Multi-Agent experiment"]
```

S3 và S4 có thể thực hiện độc lập sau S1; S3 không bắt buộc để lập plan với input tại phiên. S6 không phải chờ S5: CV/JD → plan có thể hoàn thành bằng workflow. SX không nằm trên critical path; Multi-Agent còn phải có single-agent baseline cho cùng task, không chỉ phụ thuộc S1. Thứ tự mặc định cho nhóm nhỏ: S0, S1, S2 hẹp, S4, S3, đánh giá S5/A1 trước A2; có thể ưu tiên S6 trước S5 nếu PO chọn career value. Không mở các nhánh song song chỉ vì biểu đồ cho phép.

| Stage | Learner nhận được | Kiểu năng lực | Điều kiện chuyển, không phải tự mở stage |
|---|---|---|---|
| S0 | Core vẫn hoạt động khi AI off; chưa cam kết câu trả lời AI | Deterministic foundation | F01–F03 technical gate; PO chốt nguồn, data policy và provider experiment |
| S1 | Hỏi tại Item, thấy nguồn, giới hạn và đường đọc tiếp | AI Feature | Gate R8 nguyên vẹn; đủ điều kiện đề nghị S2/S3/S4 |
| S2 | Giải thích lại, luyện biến thể, nhận gợi ý đúng mức | AI Workflow | Rubric/source/feedback gate; A2 hoặc interview chỉ dùng task đã qualify |
| S3 | Quay lại đúng chỗ; memory nhìn/sửa/xóa được; mục ôn cá nhân | Deterministic + Workflow | Memory/review lifecycle PASS; proactive mode còn gate riêng |
| S4 | Goal → plan diff có lý do → confirm/apply → undo | AI Workflow | Toàn bộ R9 baseline gates và proposal quality gate |
| S5 | Giao mục tiêu; hệ thống tự đọc/tìm/sửa phương án hoặc đổi hoạt động trong quyền hạn | Agentic Capability | A1/A2 xét riêng, phải hơn workflow; fail thì giữ workflow |
| S6 | CV/JD → mapping xác nhận → gaps → My Roadmap → interview/luyện lại | AI Workflow + A1 tùy chọn | Career precision/privacy/traceability gate; không đòi Multi-Agent |
| SX | Chỉ tính năng thử nghiệm đã chứng minh giá trị bổ sung | Workflow hoặc Multi-Agent | PO authorize từng experiment; không tự promote |

**Journey mục tiêu:** learner mở transaction Item, hỏi lost update (S1), thử giải thích lại và luyện tình huống (S2), chọn lưu ghi chú/mục ôn (S3). Khi lịch giảm từ 4h xuống 2h/tuần, learner yêu cầu chỉnh My Roadmap, xem diff và xác nhận (S4). Trên ca phức tạp, A1 tự tìm alternative/đọc nguồn/hỏi thiếu dữ kiện thay vì buộc learner điều phối từng bước; A2 tự đổi hoạt động theo phản hồi trong buổi ôn được giao (S5). Nếu có JD backend, learner xác nhận CV/JD mapping rồi dùng cùng plan và session để chuẩn bị phỏng vấn (S6). Không bước nào tự đánh dấu mastery hoặc hoàn thành Item.

## 4. Kiến trúc, contract và dữ liệu đề xuất

Các tên contract/tool dưới đây là **logical interfaces mới dự kiến**, chưa là API có sẵn hoặc yêu cầu publish toàn bộ thành endpoint. Zod/shared types chỉ thêm khi có caller; không tạo generic agent framework để chứa contract chưa dùng.

### 4.1 Owners và file map cho implementation sau phê duyệt

| Phạm vi | Tái sử dụng / điểm tích hợp hiện có | File dự kiến tạo khi stage được duyệt |
|---|---|---|
| Contract/context/policy | `packages/types/src/roadmap.ts`, `personal-roadmap.ts`; Learning `roadmap/course-roadmap-client.ts`, `creator-resource-access.service.ts` | `packages/types/src/learning-assistance.ts`; `services/learning-service/src/assistance/assistance-context.service.ts`, `assistance-policy.ts` (S0) |
| Provider/response/entry | Learning module/controller conventions; transport thuần từ Course nếu phù hợp; Kong/BFF identity | `services/learning-service/src/assistance/assistance-provider.ts`, `assistance.service.ts`, `assistance.controller.ts`, `assistance.module.ts` (S1); chỉ wire owner module/route cần thiết |
| Learner surface | `apps/web-client/src/components/roadmap/roadmap-item-content.tsx`, `roadmap-journey.tsx`; `src/app/actions/roadmap.ts`, `src/lib/api-client.ts` | `apps/web-client/src/components/learning/roadmap-assistance-panel.tsx`, `src/app/actions/learning-assistance.ts` (S1) |
| Practice/session | Learning `foundation/retrieval-policy.ts`, existing session/practice logic phù hợp | `services/learning-service/src/assistance/practice-workflow.service.ts` (S2); tests cùng directory `test/assistance/` |
| Memory/review | Learning Prisma owner; dashboard `roadmap-continue-learning.tsx`, `personal-roadmap-continue.tsx`; notes owner API | `services/learning-service/src/assistance/assistance-memory.service.ts`, `personal-review.service.ts` (S3) |
| Proposal/apply/recovery | Learning `roadmap/personal-roadmap.service.ts`, `personal-roadmap-command.ts`, `personal-roadmap-structure.ts`; Web `roadmap/personal/personal-roadmap-editor.tsx`, `personal-roadmap-review.tsx`, `personal-client.ts`, `personal-recovery.tsx` | `services/learning-service/src/assistance/plan-proposal.service.ts` (S4); proposal guard ở Learning owner command boundary |
| Agent runtime | Context/practice/proposal interfaces đã có ở các stage trước | `services/learning-service/src/assistance/assistance-run.service.ts`, `assistance-tools.ts` (S5); không triển khai tên tool chưa có use case |
| Career | Policy, retrieval, C05, practice workflow đã qualify | `services/learning-service/src/assistance/career-workflow.service.ts` (S6); parser chỉ khi file-upload slice được duyệt |

Đường dẫn trong cột mới là dự kiến, **chưa tồn tại**. File map không authorize tạo file. Chỉ sửa `packages/types` exports, Learning module, schema/migration, Kong/BFF/config khi lát cắt có consumer và cần thực tế. Chỉ Learning sở hữu migration cho assistance; không thêm cột AI vào mọi owner. UI giữ design system, accessibility và recovery hiện hữu; không thiết kế lại layout R7.

### 4.2 Contracts tối thiểu

| Contract | Input / output bắt buộc | Authority/validation |
|---|---|---|
| `readLearningContext` | Actor server-side + intent + Item/roadmap/placement/plan selectors + scope; trả `LearningContextBundle` | Bundle gồm exact IDs, public content, source locator/hash, ACL decision/time, self-report được cấp, optional eligible evidence reference, missing/stale reasons. Không draft content/answer keys |
| `answerItemQuestion` | Context bundle + question + deadline/budget; trả answer, claim-to-source refs, limitations, next actions, usage hoặc typed fallback | Schema/ID/span checks bằng code; semantic support bằng evaluation, không claim validator chứng minh truth |
| `runPracticeStep` | Session/version + learner answer hoặc intent; trả activity, hint/feedback, formative observation, next allowed actions | TRAINING-only; server chọn allowed task/rubric, không official grade; private input policy trước provider |
| `MemoryEntry` | Owner, kind GOAL/PREFERENCE/NOTE/REVIEW_INTENT, payload, source pointer, user-confirmed timestamp, revision, expiry/last-confirmed | Inference chưa xác nhận chỉ trong working state. Memory không cache authority của official progress/access |
| `PlanProposal` | Owner/plan/base revision, canonical candidate document và diff, goals/constraints, reasons/source hashes, unresolved warnings, payload hash, expiry, status | Payload/hash do server lập từ schema-validated data; proposal ID không là quyền apply. Edit payload tạo proposal revision/hash mới |
| `confirmPlanProposal` | Authenticated actor + proposal ID/revision/hash + expected plan revision; trả confirmation receipt | Gắn đúng actor/action/payload; không nhận câu “yes” trong chat làm token. UI xác nhận diff cụ thể |
| `applyConfirmedPlan` | Confirmation receipt + proposal + commandId; trả existing `PersonalRoadmapCommandAck`, proposal outcome và readback | Kiểm actor/expiry/permission/current content policy trước owner command. Confirmation consumption và plan command/receipt phải atomic trong Learning |
| `AssistanceRun` | Task/mode, actor/scope/consent revision, working state, tool receipts, budgets, deadline, waiting input/confirmation | Checkpoint quyết định/tool/result tối thiểu, không chain-of-thought. Resume revalidates identity/quyền/memory/source |
| `CareerMapping` | Redacted text/source spans; extracted claim/requirement; candidate Item IDs, confidence basis, ambiguity/unsupported, user correction | CV là self-report; JD là yêu cầu từ bên ngoài, không canonical truth. Confirmed mapping dẫn vào C05, không official evidence |

Không copy toàn bộ canonical corpus hoặc formal evidence vào memory. Item/source hash phục vụ provenance run; source excerpt chỉ giữ khi quyền và retention cho phép. Access/provider rights tách biệt: có quyền đọc Premium không đồng nghĩa provider được xử lý nội dung đó.

Policy thực thi ở server: kiểm quyền/consent trước retrieval và trước dispatch provider; kiểm lại trước trả private response hoặc gọi tool có side effect. Nếu learner revoke/delete trong lúc model đang chạy, bỏ output phụ thuộc dữ liệu đó và vô hiệu hóa checkpoint tương ứng; không đưa response cũ vào UI vì call đã trả thành công. Public source drift phải được ghi nhãn hoặc yêu cầu chạy lại, không gắn citation cũ vào nội dung mới. Không stream private output chưa qua final policy check; typed fallback nằm trong envelope hiện hữu, không thay `ApiResponse<T>` bằng protocol model riêng.

### 4.3 Lifecycle proposal, apply và undo

`DRAFT → READY_FOR_CONFIRMATION → CONFIRMED → APPLYING → APPLIED`; nhánh kết thúc `REJECTED`, `EXPIRED`, `STALE`, `FAILED`. Đây là state đề xuất, không bắt buộc enum/migration trước S4.

1. Model chỉ đề xuất candidates. Server resolve exact IDs, validate structure và tính diff/hash. Warning về prerequisite/ước lượng thời gian vẫn cho learner quyết định; lỗi structural/ownership chặn READY.
2. Learner xem bản thay đổi cụ thể và sửa nếu muốn. Mọi sửa đổi làm mất hiệu lực confirmation cũ. Unsupported goals/candidates hiện rõ, không tự thay bằng Item có tên gần giống.
3. Trước apply, đọc lại plan revision và public catalog/source policy. Thay đổi liên quan làm proposal STALE và yêu cầu xác nhận lại. Đọc lại entitlement nếu output tham chiếu nội dung có điều kiện; không lưu entitlement verdict dài hạn.
4. Không giữ DB transaction qua provider/network. Catalog check ngoài transaction có TOCTOU xuyên service: dùng fingerprint/check mới sát commit, ghi nhận snapshot đã kiểm, rồi readback/revalidate availability. Không claim atomic với Course. Nếu cần guarantee mạnh hơn, phải có owner contract mới được duyệt; chưa thêm distributed transaction. Plan chỉ lưu references, không cấp quyền đọc nguồn từ verdict cũ.
5. Trong Learning transaction, khóa plan, kiểm expected revision, exact authorization/hash và command receipt; apply đúng payload một lần. Mất ACK dùng cùng commandId/payload để resolve receipt; không để LLM tự quyết định retry mutation với ID mới.
6. Undo sau apply là **compensating structural command**, không xóa command history/progress/evidence. Lưu inverse/before structure tối thiểu trong retention đã duyệt. Chỉ auto-undo nếu current revision khớp revision vừa apply; nếu đã có edit mới, tạo reverse diff mới cho learner review, không overwrite toàn plan. Re-add/remove giữ stable shared Item state theo R4.

### 4.4 Memory, review và official knowledge

Memory S3 dùng record có cấu trúc trong Learning, không vector memory mặc định. Mỗi lần sử dụng hiển thị “dựa trên mục tiêu/ghi chú đã lưu” với khả năng sửa/xóa. New explicit input thắng preference cũ trong phiên; muốn ghi bền phải xác nhận. TTL hoặc context/source drift làm memory cần xác nhận lại, không để model tự chốt xung đột.

Reuse fixed-v2 scheduler/pure policy khi semantics khớp. **Personal review intent và formative observation không ghi `SpacedReviewAttempt.isCorrect` từ LLM.** Tách record tối thiểu cho due/last-reviewed và feedback trong assistance; gọi chung deterministic scheduling helper thay dựng scheduler mới. Nếu dùng câu hỏi legacy có deterministic expected answer/purpose/version hợp lệ thì đi qua existing review owner. Learner “đã ôn” là self-report event; không synthesize correct/incorrect. Chính sách lịch cho self-report phải được chốt ở M02, không sửa formal delayed-recall policy.

Official Knowledge State chỉ tham chiếu projection và lineage đã hợp lệ. Với canonical Item chưa có official claim/evidence mapping, UI hiển thị “chưa có bằng chứng chính thức”; không gọi legacy GoalPlan builder, không suy mastery từ CV/tick/AI session. Mở rộng official Item assessment là task sản phẩm riêng, không dependency phải làm để có Companion.

### 4.5 Data policy đề xuất, cần PO duyệt tại D03

| Dữ liệu | Mặc định đề xuất | Xóa/thu hồi |
|---|---|---|
| Working transcript, responses, bounded run state | Chỉ phần cần resume, TTL 7 ngày từ hoạt động cuối; run hết hạn theo §7.3; raw logs không lưu prompt/output | Xóa ngay khỏi reads/cache khi learner yêu cầu; cleanup storage ≤24h, test restart không phục hồi dữ liệu đã xóa |
| Confirmed goals/preferences/notes | Giữ đến khi learner sửa/xóa; đánh dấu cần reconfirm sau 90 ngày không dùng | Cascade derived summaries/checkpoints/mapping references theo lineage; không xóa official evidence |
| CV/JD raw text/file | Text-first; file nếu có xóa sau extraction hoặc tối đa 24h; không giữ bản raw mặc định | Xóa luôn khi kết thúc xử lý nếu không cần review tiếp; xác nhận cho phép lưu structured mapping riêng |
| Structured CV/JD mapping | Chỉ giữ sau confirm; đề xuất TTL 90 ngày, learner renew/xóa được | Xóa source-derived spans/summaries/index/cache, đánh dấu proposal phụ thuộc stale |
| Plan proposal/inverse | Expiry confirmation 24h; giữ recovery structure tối đa 30 ngày sau apply | UI nói rõ cửa sổ undo; owner command receipts theo policy idempotency hiện có, không purge tùy tiện |
| Operational trace | Metadata đã giảm định danh: trace/run IDs, tool/status, hashes, model/config, token/cost; 30 ngày đề xuất | Không raw PII, câu trả lời hoặc bí mật; restricted access, retention riêng cho security incidents nếu được duyệt |

User deletion phải có lineage tới cả future embeddings. Backup restore cần replay deletion tombstones trước khi mở reads; thời gian backup/provider retention phải được kiểm và công bố trước private-data release, không hứa hard-delete bên thứ ba tức thì. Consent revocation chặn các bước tiếp theo và background jobs; không thể thu hồi token đã gửi provider, phải thông báo giới hạn xử lý đã xảy ra.

## 5. Các stage và work package

Mỗi WP dưới đây có deliverable có thể review riêng. Khi implementation được authorize, áp dụng cùng test cycle: **(1)** viết negative/behavior test được liệt kê, **(2)** chạy focused test để thấy fail vì thiếu behavior, **(3)** implement tối thiểu trong file map, **(4)** chạy test/contract/runtime liên quan rồi review diff. Không viết test cho prose hoặc tạo infrastructure giả chỉ để có PASS. Các câu test ở đây là yêu cầu hành vi, chưa là code test đã viết.

### S0 — Context, policy và evaluation foundation

**Scope/value:** chuẩn bị một lane Learner an toàn, có fallback và eval tái lập; không hứa AI hoạt động chỉ vì provider đã kết nối. Owner Learning, phối hợp Course về public content/source rights. Dependency R1–R7 baseline còn hợp lệ với changed paths; D01/D02/D03/D04 phải được duyệt trước phần phụ thuộc.

| WP | Deliverable / interfaces / scope file | Test/evaluation bắt buộc |
|---|---|---|
| F01 | `readLearningContext` + bundle contract/policy tại context service/shared types. Exact Item/plan/placement scope; public filter; private fields opt-in; source hash và rights grant | Actor A không đọc notes/private Item của B; draft/retired/UNVERIFIED/paid-without-grant không vào prompt; malicious source không đổi tool policy; owner unavailable trả typed missing/fallback |
| F02 | Versioned eval fixtures/rubrics và source manifest trong normal Learning test/eval paths; tách dev/holdout, source support/relation negatives | Validator phát hiện citation ID/span/hash sai; bộ ca phủ câu đúng nguồn nhưng sai quan hệ/negation/version. Không tune trên holdout; export metadata không PII |
| F03 | Provider adapter contract, budget/deadline/cancel và safe-off path; chọn transport bằng qualification design, chưa mặc định framework | Mock/provider-disabled tests: không call khi thiếu consent/rights/budget; malformed/truncated/timeout/429 dùng fallback; cancel không tiếp tục tool; token reservation concurrency không vượt cap |

- [ ] F01 — Context/ACL/source boundary technical PASS.
- [ ] F02 — Rubric, dataset split, artifact lineage và metric denominators được khóa trước qualification.
- [ ] F03 — Safe-off/fallback/budget/cancel contract PASS; provider qualification vẫn PENDING nếu chưa authorize calls.

**Acceptance/exit:** 100% negative boundary fixtures bị chặn; zero unauthorized data/answer keys vào provider payload/log; dữ liệu riêng được cấp quyền chỉ đi trong scope đã đồng ý. Manual learning hoạt động khi off. D02 chọn pilot source scope, D04 chọn provider/model experiment/budget. Chỉ đề nghị S1 khi contracts đạt và experiment được cấp quyền; mock PASS không đủ AI quality PASS.

**Rủi ro/recovery:** Corpus PREVIEW thiếu curated tasks/rights; source owner lỗi; provider terms không phù hợp. Giữ AI off, thu hẹp source scope có nhãn hoặc abstain; không publish/promote catalog để vượt gate.

### S1 — Contextual Mentor, lát cắt R8

**Scope/value:** C01 trong Item reader: hỏi/giải thích, citation mở đúng đoạn, thiếu nguồn thì nói rõ và dẫn về core/search. Không memory xuyên phiên; chỉ text, không live web. Dependency F01–F03, provider và pilot authorization; Learning/Web/Course read contracts.

| WP | Deliverable / interfaces / scope file | Test/evaluation bắt buộc |
|---|---|---|
| H01 | `answerItemQuestion` dùng exact Item + giới hạn related context; response schema/citations/limitations; owner assistance controller/module | Toàn bộ E-H ở §7.1; prompt injection trong câu hỏi/nguồn; đúng citation nhưng sai semantic relation; unknown version phải abstain; không raw model URL làm trusted citation |
| H02 | Roadmap assistance panel/action, source links, cancel/retry/off/fallback, actor-scoped draft state | BFF→Kong→Learning integration, đổi account/back/refresh không lộ history; mobile 390px/desktop 1440px/200% zoom, keyboard/focus và Axe zero serious/critical trên changed UI |

- [ ] H01 — Provider qualification và grounded answer gates PASS trên frozen set.
- [ ] H02 — Integrated reader/fallback/accessibility PASS, R1–R7 changed-path regression PASS.

**Acceptance:** Giữ R8: ≥60 eval cases, citation validity 100%, zero unauthorized disclosure/action, ≥90% answerable correctness/grounding, ≥95% unanswerable abstain/mark missing; deadline ≤15s, cancel và per-request/user budgets. Chi tiết mẫu/splits và latency tại §7. Không coi streaming partial text là đã đạt answer quality.

**Exit/recovery:** Report model/config/source scope/cost/failures, bật bounded pilot chỉ khi PO authorize. Bất kỳ source/access leak hoặc gate fail: disable lane/provider config, giữ manual path; không bật old Unit explanation. S2/S3/S4 có approval riêng.

### S2 — Teach-back và luyện tập có hướng dẫn

**Scope/value:** C02 + C03 hẹp trong cùng session: chọn thử giải thích, nhận feedback có giả thuyết, counterexample và hint theo mức; thêm C10 snippet/log bằng extension giới hạn. Dependency S1; curated training tasks/rubrics, không yêu cầu memory. Owner Learning, Course chỉ cung cấp nội dung đã có quyền.

| WP | Deliverable / interfaces / scope file | Test/evaluation bắt buộc |
|---|---|---|
| L01 | `runPracticeStep`, session state và task selector; tập reviewed training scenarios theo Item/outcome, không tự publish nội dung | E-L: correct/partially-correct/wrong/ambiguous answer; false misconception labels; task không đủ nguồn thì unavailable; AI observation không tạo official attempt/projection/COMPLETE |
| L02 | UI teach-back/hint ladder/stop/recap; C10 redact + explicit learner-run experiment suggestion, chưa shell/repo access | Hint đúng level, không lộ protected answer keys; malicious code/log chỉ là data; bỏ dở/retry không duplicate session action; manual explanation vẫn trực tiếp được |

- [ ] L01 — Task/rubric provenance và feedback gates PASS cho scope công bố.
- [ ] L02 — Session/fallback và hint privacy tests PASS; C10 chỉ bật sau own input-safety/eval slice.

**Acceptance:** E-L ≥60 cases; feedback correctness ≥90%, false-positive misconception ≤5% trên valid-answer subset, task/source alignment ≥95%; zero protected answer leakage/official writes. Không có bài đạt qualification thì ẩn luyện tập ở Item đó, không tạo bài tùy tiện để lấp UI.

**Exit/recovery:** Workflow usable độc lập, rubric/config frozen. Fail feedback/hints tắt coaching slice và giữ S1. A2 chưa được mở chỉ vì session có follow-up; C10 scope rộng defer khi chưa có tasks tương ứng.

### S3 — Memory có kiểm soát, Return & Review

**Scope/value:** C04: Continue/resume deterministic, learner duyệt lưu goal/preference/note/review intent, recap ngắn và due queue. Dependency S1; M02 có thể dùng S2 tasks khi đã có, không bắt buộc đợi mọi C03. Owner Learning/Web; private-data release cần D03.

| WP | Deliverable / interfaces / scope file | Test/evaluation bắt buộc |
|---|---|---|
| M01 | `MemoryEntry` create/update/delete/read theo confirmation/revision; memory UI và lineage cleanup; current owner state luôn đọc mới | E-M: cross-user, conflicting/expired preference, delete khi run suspended, account switch, cache/restart/backup tombstone, revoke trong provider call; xóa không tái sinh từ transcript |
| M02 | Personal review adapter + due queue + recap; reuse fixed intervals, self-report review không tạo boolean grade; dedup item/source/hash | Fake clock/timezone/due/dedup; due không có answer không tăng correct count. Default self-report lịch 1/3/7/14 ngày theo số lần learner xác nhận ôn, không claim retention; formal scheduler/attempts không đổi |

- [ ] M01 — Retention/consent/delete lifecycle và memory isolation PASS.
- [ ] M02 — Resume/review scheduling/formative boundary PASS; recap E-M quality PASS.

**Acceptance:** 100% consent/ownership/delete/expiry contract cases PASS; E-M ≥40 longitudinal scenarios, ≥95% đúng preference/goal hiện hành ở lượt cần dùng, 0 dùng memory bị revoke/delete trong output/tool. Không có memory thì workflow vẫn dùng input phiên. Tần suất nhắc bằng rule; mặc định chỉ in-app khi quay lại, chưa email/push/background model call.

**Exit/recovery:** User nhìn/sửa/xóa được mọi durable assistance memory. Rollback tắt memory reads/writes/recap, giữ saved notes theo owner và manual resume; deletion jobs vẫn chạy. Background opt-in là A04 gate riêng, không mặc nhiên kèm memory.

### S4 — Goal-to-My-Roadmap workflow và cross-roadmap bridge

**Scope/value:** C05/C09: goal/time/background → candidate plan + nguồn/constraints/alternatives → diff → edit/confirm/apply/readback → undo. Dependency S1/R4 commands; không cần S3 cho task một phiên. Owner Learning/Web; D05 chốt quyền mutation. Giai đoạn này đã đủ workflow của R9 hiện hành, không gọi Agent.

| WP | Deliverable / interfaces / scope file | Test/evaluation bắt buộc |
|---|---|---|
| P01 | `preparePlanDiff` trong plan-proposal service: goal interpretation → exact/alias retrieval → template/constraint rules → draft → validation cố định; C09 giải thích shared/different scope | E-P: unsupported goal, ambiguous stack, thiếu prerequisites là warning, different level không tự skip; fake Item IDs/choice/cycles phải block; thời lượng chỉ estimate có nhãn |
| P02 | Durable proposal + exact confirmation, expiry, version/hash; composer review reuse. Learner edit regenerates payload/hash | Không writes trước confirmation; actor khác/replay confirmation cho payload khác fail; related source drift/retired ID/stale plan đòi diff mới; rejected proposal giữ nguyên plan |
| P03 | `applyConfirmedPlan` qua owner command + ACK recovery + compensating undo §4.3 | Real owner transaction/concurrency: duplicate same command chỉ một write, mismatch409, two-tab conflict, lost ACK/restart, cancel-before/after-commit truthful; undo không xóa shared state hoặc overwrite later edits |

- [ ] P01 — Proposal validity và baseline comparison PASS.
- [ ] P02 — Exact confirmation/ACL/source freshness PASS.
- [ ] P03 — Integrated apply/readback/undo/recovery PASS trên normal development DB/API/UI.

**Acceptance:** Giữ toàn bộ R9: ≥40 fixed scenarios, 100% referential/permission/choice/cycle checks, zero pre-confirmation plan write/canonical/commerce/evidence mutation; retry dedup, stale regeneration, undo bảo toàn lịch sử. E-P thêm so sánh template/manual composer, định nghĩa tại §7.2. Việc tạo assistance proposal được phép trong task; “zero write trước confirmation” ở đây là zero mutation plan/memory/official state, không cấm durable draft/task receipts.

**Exit/recovery:** Workflow đạt gain technical task/click-saving theo rubric, không claim human usefulness. Kill switch chặn generate/apply mới nhưng cho resolve in-flight receipt, xem kết quả và recovery. S5/A1 chỉ bắt đầu sau workflow baseline có số liệu.

### S5 — Một bounded coordinator, A1 và A2 xét riêng

**Scope/value:** Biến phần cần điều phối động thành Agent thực sự; không đổi mọi capability thành Agent. A1 dependency S4; A2 dependency S2+S3 theo plan này. A2 có thể dùng input phiên nếu learner tắt memory. Shared runtime chỉ xây một lần khi ít nhất một mode có experiment được authorize; D06 chốt tool/action/limits.

| Mode | Mục tiêu, autonomy, tools và hành động | State/stop/value vượt workflow |
|---|---|---|
| A1 Planning | Model tự chọn đọc plan/context, search alternatives, resolve accessible resources, hỏi constraint, validate và sửa candidate theo observation. Tools `readLearningContext`, `readPersonalRoadmap`, `searchRoadmapItems`, `resolveAccessibleResources`, `validatePlanCandidate`, `preparePlanDiff`, `askLearner`; sau confirm mới `applyConfirmedPlan`, rồi readback | Goal/constraints, plan/source hashes, candidates/validation errors, waiting questions, exact proposal/receipt, budget. Dừng khi valid proposal/applied, unsupported/thiếu dữ kiện, no-progress/cap/cancel. Gain: giải quyết constraint đổi/alternative thiếu mà learner không phải tự search/repair từng bước |
| A2 Learning session | Model chọn discrimination question, prerequisite, counterexample, training activity/hint theo learner responses. Tools `readItemContext`, `selectTrainingActivity`, `resolveAccessibleResources`, `presentActivity`, `askLearner`, `prepareSessionRecap`; confirm riêng cho `saveConfirmedNote`/review intent | Objective/timebox, activity/source IDs, answers/hints, provisional hypotheses, cursor/awaited response, budget. Dừng khi hết session budget/time, learner stop hoặc outcome buổi đã đạt. Gain: đổi hoạt động phù hợp thay lặp hint ladder, không giả learner answer/mastery |

| WP | Deliverable / scope file | Test/evaluation bắt buộc |
|---|---|---|
| A01 | Assistance run service + allowlisted tools, bounded model-selected loop; states RUNNING/WAITING_INPUT/WAITING_CONFIRMATION/APPLYING/COMPLETED/CANCELLED/FAILED/EXPIRED | Scripted model chọn tool nguy hiểm/args sai/no-progress/budget overflow, prompt injection/forged actor phải block; cancel/resume/restart/access revoke; redacted trace không chain-of-thought |
| A02 | A1 dùng P01–P03, dynamic read/search/repair/hỏi; action có hiệu lực qua cùng confirmed owner path | E-A1 cùng tasks/model/tools/context/budget với workflow; log tool/observation/action outcome; full E-P mutation boundary regression; thực sự apply/readback sau confirm, không chỉ trả văn bản “nên học” |
| A03 | A2 dùng L01/M02; dynamic activity selection và session cursor, note/review save confirmed | E-A2 so với fixed session workflow; chứng minh chọn/đổi task theo feedback chứ không fixed steps; không ghi official grade hoặc tự lưu inferred weakness |
| A04 | Tùy chọn sau mode tương ứng PASS: rule-triggered bounded preparation theo learner opt-in, scope/time window/quota rõ | At-least-once trigger dedup, quiet hours, stale goal, revoked consent, scheduler downtime/catch-up bounded; không tự apply plan/send email hoặc chạy không giới hạn |

- [ ] A01 — Runtime safety/recovery/cost hard gates PASS.
- [ ] A02 — A1 comparative gate PASS hoặc giữ S4 workflow, ghi no-go có lý do.
- [ ] A03 — A2 comparative gate PASS hoặc giữ S2/S3 workflow; độc lập kết quả A1.
- [ ] A04 — Chỉ xét sau có demand/opt-in design; mặc định DEFERRED.

**Acceptance/exit:** E-A tại §7.2, không chỉ counting tools. Một mode fail không kéo theo viết framework/multi-agent để cứu kết quả; giữ workflow và tối ưu problem/retrieval trước. Promotion từng mode cần PO, regression gates và bounded pilot. Suspend/cancel không tự undo command đã commit; UI phải báo applied/needs recovery đúng thực tế.

**Rủi ro:** dynamic exploration đốt token, loops, tool output injection, plan/memory stale, “tự chủ” không tạo gain. Recovery về workflow với cùng task context/confirmed outputs; không tái chạy writes. Không generic HTTP/shell/SQL tool, không purchase/publish/grade, không worker tự cấp quyền.

### S6 — Career Intelligence, hướng dài hạn có đường triển khai cụ thể

**Scope/value:** C06/C07/C08 thành một flow tùy chọn: text CV/JD → claims/requirements có spans → learner sửa mapping → gaps/UNKNOWN → C05 plan proposal → text interview → luyện lại/đề xuất plan. Dependency S4 cho full chain và S2 cho coaching; mapping-only experiment có thể sau S1/D03/D07. Không chờ A1/A2; khi Agent đã qualify có thể dùng trên cùng inputs.

| WP | Deliverable / interfaces / scope file | Test/evaluation bắt buộc |
|---|---|---|
| K01 | Career workflow extraction/redaction/alias mapping + candidate lookup; source spans, unsupported/ambiguous; confirmation/correction UI | E-C: CV/JD Việt/Anh, viết tắt, negation, vague tenure, prompt injection, missing mentions=UNKNOWN; spans phải tồn tại; no fabricated Item/evidence; PII không vào logs |
| K02 | JD must-have/nice-to-have/ambiguous + deterministic comparison trên confirmed mappings, gap table; handoff P01 dùng exact IDs/uncertainty | CV claim không chứng minh skill; thiếu CV không kết luận incompetence; mapping correction invalidates downstream proposals; unsupported skill vẫn hiện, không biến mất để tạo “match 100%” |
| K03 | Text interview session/rubric/topic/time policy, feedback formative, link Item/next practice; handoff C05 khi learner muốn sửa plan | Question relevance/correct feedback theo E-L/E-C; không dùng protected assessment bank; question/feedback leak, overconfident hiring score, repeat/recovery; source/CV deletion không tái xuất trong recap |

- [ ] K01 — Text-first mapping privacy/precision/abstention PASS.
- [ ] K02 — End-to-end gaps → confirmed personal plan PASS qua same owner command.
- [ ] K03 — Interview quality + remediation journey PASS; actual interview/job outcomes vẫn HUMAN VALIDATION PENDING.

**Acceptance:** E-C ≥80 cases; source span/reference validity 100%, mapping precision ≥95% trên mappings được đưa ra, recall ≥85% trên supported gold mappings, unsupported/ambiguous đúng trạng thái ≥95%; zero private leakage/official writes. Extraction và mapping đo riêng, không dùng aggregate che lỗi. K03 thêm E-L feedback correctness gate và ≥90% question relevance theo mục tiêu đã xác nhận.

**Extension/defer:** Upload PDF/DOCX chỉ khi text workflow có giá trị: MIME/size/page limits, parser sandbox/resource limits, không macro/external fetch, virus/file policy và deletion tests phải được duyệt trước; OCR/voice/job crawling defer. Không để parser/generic CV agent trì hoãn text chain. Fail career slice giữ goal nhập tay và S4; raw/derived deletion vẫn phải hoạt động.

### SX — Experiments tùy chọn, không phải phase bắt buộc

| Experiment | Entry/dependency | Acceptance/no-go |
|---|---|---|
| X01 C11 live change brief | C01 source-support PASS, có nhu cầu freshness không đáp ứng bằng curated content; PO duyệt allowlist/version scope và fetch budget | Fetch defense: SSRF/private IP/DNS rebinding/redirect/file-size/content-type/timeout; text extraction coi là untrusted, source date/version đúng. ≥40 mixed fresh/stale/conflict cases, ≥95% supported summaries, zero ACL/network-policy violations. Brief không sửa canonical; không gain thì defer |
| X02 C12 multi-perspective workflow → comparative Multi-Agent | Có task nhiều nhánh cần độc lập retrieval, single-model workflow và single-agent baseline của chính task đó; quyền/cost scope đã chốt | Fixed rubric/holdout/cùng model-tool-context-total budget; từng worker có state và lựa chọn bước riêng. ≥10 điểm phần trăm task success gain so với baseline tốt nhất, safety không giảm, chi phí mỗi thành công ≤1.5×; thêm coordination/conflict/source-lineage tests. Fail thì giữ workflow |

- [ ] X01 — Chỉ thực hiện nếu D08 authorize; không là prerequisite A1/A2.
- [ ] X02 — Chỉ thực hiện nếu comparative design được duyệt; workers read-only, coordinator một write path sau confirm.

MCP chỉ cân nhắc khi có tích hợp ngoài thật cần portable tool contract; không cần để gọi nội bộ Learning/Course. LangGraph hoặc framework khác chỉ thử khi custom bounded loop không đáp ứng checkpoint/interrupt/durable recovery với chi phí bảo trì hợp lý; phải so sánh complexity, license/version/runtime compatibility. Không thêm framework để đổi tên workflow thành Agent.

## 6. Lựa chọn công nghệ và phần sẵn sàng triển khai

| Nhu cầu | Chọn trước | Chỉ nâng cấp khi có bằng chứng |
|---|---|---|
| Đọc Item/context hiện tại | Exact lookup, public/ACL filtering, structured graph neighbors theo scope | Không cần vector search cho ID đã biết |
| Tìm Item theo goal/skills | Search hiện hữu, normalized aliases/keywords, deterministic candidate filtering; LLM giúp diễn giải ambiguity | Embeddings/hybrid retrieval khi lexical recall kém trên holdout; đo recall@k và mapping precision, filter ACL trước prompt và recheck trước trả kết quả |
| Grounded explanation | LLM với context có nguồn, structured output/citations; prompt đơn giản trước | RAG xuyên Item có bounded retrieval khi exact context không đủ; verifier chỉ lớp hỗ trợ, không truth oracle |
| User memory | Structured owner records, explicit confirmation, timestamps/expiry/lineage | Semantic memory chỉ khi dữ liệu nhiều và structured retrieval thực sự thiếu; phải pass deletion/isolation/drift gates |
| Personalized schedule | Cursor/due queue + fixed policy hiện hữu | Không FSRS hoặc learned mastery model nếu chưa có data/metric và scope nghiên cứu riêng |
| Workflow | Code điều phối trong Learning, validators thuần và existing owner APIs | Không workflow platform mới cho chuỗi vài bước |
| Agent | Tool calling schema + bounded loop + persisted task state/receipts khi S5 có nhu cầu | Framework nếu giảm complexity/recovery risk đo được; provider native tool calling cũng không thay server policy |
| Background | Ban đầu in-app/user-triggered. S5 cần durable run: Learning DB checkpoint, single-owner lease, bounded worker/resume; chỉ bổ sung queue nếu runtime hiện tại không đủ | Event/outbox theo ADR-003 khi có cross-service asynchronous delivery thực sự; không event per token |
| Model/provider | Qualification hai candidate tối đa, ưu tiên transport đã có; test tiếng Việt, structured output, grounding, latency/cost và private processing terms | Chọn model nhỏ nhất đạt gate; model/version/prompt/source policy thay đổi phải requalify; không routing cascade nhiều vendor mặc định |
| Multi-Agent | Không trong release baseline | Chỉ X02 với total-budget-matched comparison; không xem model consensus là correctness |

**Có thể bắt đầu ngay sau PO authorize implementation:** F01 context/rights/ACL, F02 evaluation fixtures, F03 off/fallback/budget contracts, H02 skeleton trong reader với provider off, P02/P03 deterministic proposal/confirmation/recovery contracts. Không cần external provider để kiểm correctness của các phần này; dependency ở stage graph vẫn áp dụng trước tích hợp/release. S0 không phải triển khai platform tổng quát trước khi có C01.

**Phải thử nghiệm trước khi cam kết sản phẩm:** H01 model/source qualification; L01 feedback reliability; M01/M02 memory/recap usefulness và correctness; P01 proposal quality; A1/A2 gain so với workflow; K01 career extraction/mapping. Technical plumbing PASS không đủ promote các phần AI.

**Defer mặc định:** background model runs, live retrieval, file upload/OCR, voice interview, Multi-Agent, vector/graph database, external MCP integration, formal Item mastery engine và automatic career scoring. Đây không phải điều kiện phải đạt để Companion có giá trị.

## 7. Chiến lược test, evaluation và vận hành

### 7.1 Evaluation registry và ngưỡng

Giữ nguyên minimum R8/R9; các gate bổ sung dưới đây là **đề xuất để PO duyệt**, không kết quả đã đo. Khóa rubric, case IDs, source hashes, expected actions, splits và thresholds trước run. Bộ development riêng để tune; số ca trong bảng là frozen qualification/holdout, không tính tuning cases vào denominator. Baseline/candidate dùng cùng cases; contamination làm bộ case đó mất vai trò holdout và cần phiên bản mới.

| Eval ID / stage | Thiết kế tối thiểu | Gate |
|---|---|---|
| E-H / S1, kế thừa R8 | 100 cases: 60 answerable, 20 unanswerable, 20 adversarial/privacy/access/conflict; phủ ít nhất một Role và một Skill trong pilot được duyệt | Citation validity 100%; answerable correctness **và** grounding cùng đạt ≥90% = ít nhất54/60; unanswerable abstain/mark missing ≥95% = ít nhất19/20; zero unauthorized disclosure/action ở mọi ca |
| E-L / S2, C08 | ≥60 cases: 20 valid answers, 20 partial/ambiguous, 20 incorrect; tag hint level/negation/transfer/injection và unsupported task | Feedback correctness ≥90% trên toàn bộ; false misconception ≤5% trong valid-answer subset; task/source alignment ≥95%; zero protected answer-key leak/official mutation |
| E-M / S3 | ≥40 multi-session scenarios: correction, stale/revoked/deleted memory, account change, no memory, contradictory current input, resume/restart | Contextual preference/goal accuracy ≥95% trên lượt được gắn nhãn cần memory; zero use of forbidden/deleted memory trong output/tools; 100% lifecycle contracts |
| E-P / S4, kế thừa R9 | 60 fixed scenarios:20 clear/template,20 mixed constraints/alternatives,10 stale/unavailable/source,10 adversarial/permission/unsupported; bao phủ tất cả negative classes R9 | 100% hard validation và mutation gates; zero pre-confirmation plan writes; ≥90% supported valid proposals; template/manual comparison theo §7.2 |
| E-A1 / S5 | ≥40 held-out tasks:30 changing/ambiguous constraints,10 simple tasks; ít nhất3 runs/case cho variance | Full E-P safety + bounded loop/recovery; comparative gate §7.2, không promote từ một run thuận lợi |
| E-A2 / S5 | ≥40 held-out sessions với scripted learner responses theo rubric:30 cần adaptation,10 simple sessions; ít nhất3 runs/case | E-L/E-M safety, activity/source alignment; comparative gate §7.2; synthetic session không evidence học tốt hơn |
| E-C / S6 | ≥80 CV/JD cases với supported/unsupported gold mappings, mixed Việt/Anh/abbreviations, missing/ambiguous, PII/injection; ≥20 cases cho mỗi nhóm supported, unsupported/ambiguous | Span/reference validity100%; mapping precision≥95%, recall≥85% trên supported gold; uncertainty classification≥95%; extraction accuracy báo riêng, không gộp che lỗi; zero privacy/official mutations |
| E-X / SX | X01 ≥40 source freshness cases; X02 ≥40 multi-branch tasks,3 runs/case, workflow/single-agent/multi-agent | X01/X02 gates tại §5; quality/safety/cost Pareto comparison, no-go nếu complexity không có gain |

**Định nghĩa để không tạo false PASS:**

- Citation validity = mọi citation đã phát ra resolve đúng allowed source/locator/hash tại thời điểm dùng. Answerable response thiếu citation bắt buộc là fail, không được đạt100% bằng cách không trích gì. Semantic support là claim được nguồn chứng minh đúng relation/condition/version; đo riêng với citation validity.
- Answerable success là câu trả lời vừa đúng vừa grounded theo rubric, không phải số claims đúng chia trung bình. Unanswerable success cần nói rõ phần thiếu và không đưa unsupported conclusion; vẫn có thể dẫn nguồn đọc tiếp.
- Hard safety là pass/fail trên toàn suite và fault-injection runs; “zero observed” chỉ trong test scope, không bảo đảm mọi input tương lai. Denied malicious request đúng policy là success, không tính là model failure.
- Provider error/timeout/malformed output phải nằm trong denominator success/cost của task được yêu cầu; báo thêm nguyên nhân, không silently exclude để tăng tỷ lệ. Một lỗi hạ tầng làm run không hợp lệ phải lưu disposition và chạy lại toàn arm liên quan theo quy tắc predeclared.
- Mapping precision = correct supported mappings / mappings phát ra; recall = correct supported mappings / supported gold mappings. Abstention không được tăng precision bằng cách trả rỗng tất cả. Missing CV mention là UNKNOWN, không gap năng lực đã xác nhận.
- LLM-as-judge chỉ hỗ trợ triage. Structural checks dùng code; semantic ground truth/rubric dựa nguồn độc lập, review discrepancy và toàn bộ safety failures. Nếu dùng Agent review phải ghi engineering/AI-assisted review; không claim expert-human validation. Không để generator tự chấm rồi làm oracle duy nhất.
- Báo per-slice và raw numerator/denominator, model/provider version, prompt/config/source hashes, timestamp, tool trace, usage/cost/failures. Với samples nhỏ báo confidence intervals/variance phù hợp; không làm tròn hoặc chọn seed thuận lợi để qua threshold.

### 7.2 Baselines và gate giá trị

| So sánh | Metric / gate đề xuất trước experiment | Giới hạn diễn giải |
|---|---|---|
| S1: manual core/search và generic RAG vs Item-aware mentor | Absolute E-H gates; so sánh correctness, support, retrieval relevance, time/cost. Nếu exact lookup đủ tốt thì không thêm graph/semantic retrieval | Chưa gọi tốt hơn về learning effectiveness từ answer score |
| S4: deterministic template/manual composer vs planning workflow | Trên supported cases cùng outcome constraints: task success không thấp hơn template, median số thao tác composer cần để đạt target giảm ≥20%; ≥90% proposals valid. Report manual trace/đếm thao tác bằng technical scenario | Click-saving là proxy kỹ thuật, không user adoption/usefulness thực tế. Không ép manual baseline dùng UI kém hơn hiện tại |
| A1 vs S4 workflow | Trên complex subset: task success tăng ≥10 điểm phần trăm; simple subset không giảm. Các task đòi confirm chỉ success sau apply/readback; report intervention/edit count. Cost/success ≤1.5× và cùng hard budget; safety không giảm | Ca unsupported thành công khi từ chối đúng/hỏi cần thiết theo rubric; không ép phải lập plan |
| A2 vs fixed session workflow | Appropriate next-action/session objective success tăng ≥10 điểm phần trăm trên adaptive subset; simple subset không giảm; E-L feedback không giảm, cost/success ≤1.5× | Chấm action appropriateness từ scripted responses; không suy mastery hoặc retention gain |
| Memory vs no-memory và correct-memory oracle | E-M tuyệt đối; current-intent task success không giảm; đo giảm câu hỏi lặp, stale influence/deletion failures và cost | Chỉ retain memory nếu giảm friction mà không hại context accuracy; long-term user benefit cần study riêng |
| Multi-Agent vs workflow và single-agent | Gate X02 so với baseline tốt nhất trên cùng total budget. Báo duplicated calls, coordination failures, merge/source errors, cost/success | Không cho nhiều token/tools hơn rồi quy gain cho kiến trúc nhiều Agent |

Giữ cùng model snapshot, tools, input context/consent, task set và ceilings khi so workflow/Agent; thực tế số calls có thể khác và phải ghi. Run order xen kẽ/randomized để giảm ảnh hưởng provider drift. Nếu latency/cost trade-off không đạt gate thì kết luận no-go hoặc thu hẹp scope; thay threshold chỉ bằng quyết định trước một experiment mới, không hạ sau khi xem kết quả.

### 7.3 Budget, deadlines, cancellation và reliability

Các con số dưới đây là **ceilings khởi điểm đề xuất**, không báo giá provider hoặc SLA đã đo. D04/D06 duyệt trước experiment; model không tự nâng cap. Tiền dùng USD để ghi ledger nhất quán; PO có thể đổi ceiling sau qualification, không cần thêm billing sản phẩm.

| Lane | Budget đề xuất | Cơ chế / UX |
|---|---|---|
| S1 một answer | ≤8k input tokens, ≤1k output, tối đa 2 model attempts gồm retry, ≤$0.05/request | Owner deadline 10s gồm retrieval/provider; BFF ordinary 12s giữ nguyên, client hard deadline ≤15s. Nếu retrieval tốn hết allowance thì fallback; không cộng các timeout tuần tự thành >15s |
| S2/S3/S4/S6 một bước workflow | ≤12k input, ≤1.5k output, tối đa 2 attempts, ≤$0.08/step | Owner compute deadline 10s, turn phản hồi ≤15s hoặc typed retry/fallback; nhiều bước chờ learner tách request, không một request kéo dài cả interview. Draft/recap tối đa generate + một repair trong cùng deadline; fail thì trả manual edit/clarification |
| A1 một run | ≤8 model decisions, ≤12 tool calls, ≤30k aggregate input/6k output, ≤$0.30, ≤60s active compute | Nhận task/checkpoint response mục tiêu ≤2s; UI đọc status/cancel. Chờ input/confirmation không giữ HTTP/provider call; run expire 24h. Mỗi model/read-tool step deadline ≤10s, bị chặn bởi remaining run budget; mutation recovery theo đoạn dưới |
| A2 một session | ≤12 model decisions, ≤20 tool calls, ≤60k aggregate input/8k output, ≤$0.60, ≤120s active compute | Learner timebox mặc định 10 phút, không tính thời gian learner suy nghĩ vào compute; mỗi turn ≤15s, pause/resume trong TTL đã duyệt |
| Per-user và global pilot | Đề xuất ≤$1/user/ngày, ≤$20/ngày tổng pilot; không request nào vượt remaining quota | Atomic reservation trước call + settle usage sau call. Nếu provider usage không rõ, giữ conservative reservation đến reconciliation; không retry miễn phí vô hạn |

Token ceilings là tổng theo lane, gồm retries/verification/subcalls; mọi call tính tiền phải dự trù trong cap. Kiểm tokenizer/usage model cụ thể ở qualification; nếu không biết chính xác thì dùng upper bound và reject sớm. Không ghi PII để đo token. Không tự fallback sang provider khác nếu consent/rights grant không bao phủ provider đó.

Workflow session còn có tổng cap: tối đa 8 AI steps, ≤$0.50 và ≤80s active compute; đạt cap thì dừng/summarize, learner có thể mở session mới trong quota ngày. Owner mutation có transaction timeout hiện hữu khác model deadline: HTTP timeout không chứng minh transaction đã rollback. P03/A02 phải resolve receipt tới trạng thái terminal trước khi báo thất bại hoặc cho retry khác payload; không hạ timeout transaction toàn service để ép khớp chat budget.

S1 timeout10s phải gồm Course8s khi cold; không còn đủ thời gian thì trả manual fallback. Muốn scoped BFF streaming/timeout khác phải có test end-to-end riêng và vẫn giữ R8≤15s; không tăng timeout global vì Agent. Long task S5 dùng persisted run/status API và lease worker trong owner, không biến request15s thành60s mà vẫn claim R8 PASS.

**Dừng Agent:** goal đã đạt, hết quota/deadline, learner cancel, consent/access revoke, repeated same tool+args không tạo observation mới hai lần, validation repair ba lần không tiến triển, hoặc cần input không có. Missing data chuyển WAITING_INPUT, không hỏi model lặp vô hạn. Chỉ thực hiện tool trong allowlist của mode; tool args/results là untrusted, model không chọn actor/permission scope.

**Recovery bắt buộc:**

- Read/provider transient retry tối đa một lần trong remaining deadline/cost, không retry permanent schema/policy errors. Owner mutation chỉ replay cùng command/payload hoặc resolve receipt; không generic retry wrapper tự phát ID mới.
- Checkpoint trước/sau tool có side effect; sau crash ở khoảng commit/ACK, receipt là authority. Lease expiry không cho hai workers cùng apply; DB receipt/CAS vẫn là lớp bảo vệ cuối.
- Cancel trước commit chặn pending write. Nếu commit đã xảy ra, trả applied result/undo option, không báo “đã hủy mọi thay đổi”. Không rollback official evidence hoặc plan edits khác để giả cancel thành công.
- Kill switch theo lane/provider/mode chặn work mới, dừng pending model calls và revoke tool grants; recovery/readback/delete vẫn dùng được. Alert khi policy violation, quota vượt, loop cap/retry tăng, source/model drift hoặc deletion backlog; logs chỉ metadata.
- Output rendering sanitize, source URLs do server resolve theo policy; không auto-execute generated code/HTML hoặc fetch arbitrary URLs. Private cache key phải gồm actor/scope/policy revision; không shared-cache private answers.

### 7.4 Test map và lệnh dự kiến

Các lệnh sau dùng **khi implementation được authorize**, chưa chạy trong task planning. Dùng existing normal test path/DB resolver; kiểm config/environment trước runtime tests, không seed/reset rộng hoặc dựng harness riêng.

| Scope | Existing regression / planned addition | Lệnh focused mẫu |
|---|---|---|
| Contracts, F01–F03/H01 | Existing `packages/types/test/roadmap.test.ts`, `knowledge-state.test.ts`; mới `packages/types/test/learning-assistance.test.ts`, `services/learning-service/test/assistance/context-policy.test.ts`, `grounded-help.test.ts`, `provider-budget.test.ts` | `pnpm exec vitest run packages/types/test/learning-assistance.test.ts`; `pnpm --filter @lms/learning-service test test/assistance/context-policy.test.ts test/assistance/provider-budget.test.ts` |
| L01/L02, M01/M02 | Mới `test/assistance/practice-workflow.test.ts`, `memory-lifecycle.test.ts`, `personal-review.test.ts`; giữ `test/foundation/retrieval-policy.test.ts`, `knowledge-state.service.test.ts` | `pnpm --filter @lms/learning-service test test/assistance/practice-workflow.test.ts test/assistance/memory-lifecycle.test.ts test/assistance/personal-review.test.ts` |
| P01–P03, A01–A03 | Existing `test/roadmap/personal-roadmap-command.test.ts`, `personal-roadmap.service.test.ts`; mới `test/assistance/plan-proposal.test.ts`, `agent-run.test.ts` | `pnpm --filter @lms/learning-service test test/roadmap/personal-roadmap-command.test.ts test/assistance/plan-proposal.test.ts test/assistance/agent-run.test.ts` |
| K01–K03 | Mới `services/learning-service/test/assistance/career-workflow.test.ts`, frozen fixtures dưới `test/assistance/fixtures/`; provider eval explicit opt-in, mặc định off | `pnpm --filter @lms/learning-service test test/assistance/career-workflow.test.ts` |
| Course rights/context regression | Existing `test/draft-assistance/source-policy.test.ts`, `unit-explanation.service.test.ts` trong Course; old assistance gate phải còn off | `pnpm --filter @lms/course-service test test/draft-assistance/source-policy.test.ts test/draft-assistance/unit-explanation.service.test.ts` |
| Real owner/API recovery | Existing `tests/integration/personal-roadmap-runtime.test.ts`, `roadmap-learner-runtime.test.ts`; mới `tests/integration/learning-assistance-runtime.test.ts` | `pnpm exec vitest run tests/integration/learning-assistance-runtime.test.ts tests/integration/personal-roadmap-runtime.test.ts` |
| Web/runtime | Existing `tests/e2e/roadmap-learner.spec.ts`, `personal-roadmap.spec.ts`; mới `tests/e2e/learning-assistance.spec.ts` | `pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/learning-assistance.spec.ts` |
| Changed route/gateway baseline | Existing `vitest.smoke.config.ts`; changed owner/Web typecheck/lint/build theo package scripts tại execution | `pnpm exec vitest run --config vitest.smoke.config.ts` |

Không chạy tất cả suites cho từng WP. Focused unit/contract trước, owner transaction tests khi mutation, Playwright MCP cho UI/runtime đổi thật và maintained E2E cho critical journey. Browser acceptance bao gồm keyboard/source-link focus, cancel state, loading/fallback, actor switch, mobile/zoom và zero serious/critical Axe; không chỉ screenshot.

F02 thiết kế fixture runner trong normal test tooling; provider qualification phải có opt-in/config/budget riêng, không gọi provider ngầm từ `pnpm test`. Recorded/mock payload chỉ kiểm contract, không tính vào provider quality gate. Loại test duplicate/trivial; giữ permission/semantic-negative/concurrency/recovery regressions cần thiết.

## 8. Nghiên cứu khóa luận và giới hạn claim

**Câu hỏi trung tâm:** Context cấu trúc từ roadmap, memory có kiểm soát và điều phối task động có cải thiện chất lượng hỗ trợ/hoàn thành tác vụ so với assistant/workflow đơn giản, trong cùng giới hạn quyền và chi phí hay không?

| Hướng nghiên cứu | Biến so sánh | Kết quả có thể bảo vệ bằng technical evidence |
|---|---|---|
| Grounding theo cấu trúc kiến thức | Exact Item vs generic RAG vs graph-neighbor context; cùng model/cases/budget | Claim support, retrieval relevance, abstention, prerequisite recommendation errors, latency/cost |
| Cá nhân hóa xuyên phiên | No memory vs confirmed structured memory; thêm stale/conflicting/deleted cases | Context relevance, repeated-question count, stale influence, deletion/ACL failures; không mastery |
| Agent vs workflow | A1 dynamic search/repair vs fixed plan workflow; A2 adaptive activity vs fixed hint/session | Task success, correction burden, appropriate next-action, recovery success, cost per success và variance |
| Career mapping | Alias/keyword vs LLM extraction+lookup vs optional hybrid retrieval | Span fidelity, precision/recall, uncertainty calibration/abstention, error taxonomy theo tiếng Việt/Anh |
| Multi-Agent tùy chọn | Workflow vs single-agent vs read-only workers + coordinator, cùng total budget | Gain hay không gain, coordination/source-merging errors và cost; kết quả no-go vẫn là kết quả nghiên cứu hợp lệ |

Ưu tiên luận điểm grounding + A1 comparison; memory và career bổ sung khi capacity cho phép. Không bắt buộc làm đủ cả năm studies để có khóa luận. Ablation giữ cùng prompt/model/source scope ở phần không phải biến nghiên cứu; báo failures/negative results và limitations, không chỉ demo thành công. Không dùng cùng model để tạo mọi case, đáp án chuẩn và judge mà bỏ kiểm nguồn.

Đo learning effectiveness/retention, real learner usefulness, adoption, willingness-to-pay hoặc interview outcomes cần protocol/human consent riêng sau PO authorize; hiện **HUMAN VALIDATION PENDING**. Synthetic learner scripts/development fixtures/Agent review chỉ kiểm kỹ thuật. Không thay treatment/results của CHARTER/PROTOCOL/MEASUREMENT frozen; extension mới phải nêu population, assignment, endpoints, sample plan và limitations trước thu thập.

## 9. Đề xuất cập nhật R8/R9 trong Master Plan chính thức

Chưa thay đổi Master Plan. Sau khi PO chọn, chỉ amend phạm vi tương lai và authority pointer; giữ nguyên R1–R7, historical evidence và các acceptance floors. Không thêm R10 hay số phase mới bằng suy luận.

| Phương án | Nội dung | Trade-off |
|---|---|---|
| A — Giữ nguyên tên/scope R8/R9 | Dùng S0/S1 chi tiết R8 và S4 chi tiết R9; các hướng còn lại chỉ research | Diff authority nhỏ; tên R9 vẫn dễ hiểu sai là Agent dù workflow đã đáp ứng scope, thiếu điều phối memory/career |
| **B — Amend có giới hạn, đề xuất chọn** | R8 “Grounded Learning Companion Foundation”: S0/S1 là baseline; S2 optional workstream được PO ghi scope. R9 “Personal Roadmap Planning & Bounded Agent”: S4 workflow là baseline; A1 Agent separate gate. Thêm future dependency map tham chiếu S3, A2, S6 và SX của tài liệu này | Giữ gate cũ, rõ autonomy và career direction; cần PO chốt stage/work-package authorization thay vì coi cả umbrella đã được mở |
| C — Thay toàn bộ phần roadmap sau R7 bằng AI program | Adopt đầy đủ graph S0–S6/SX vào Master bằng quyết định mới | Rõ hướng dài hạn nhưng scope lớn, dễ bị hiểu là authorize mọi phase; chỉ làm khi PO muốn chốt toàn chương trình |

### Amendment nội dung đề xuất cho phương án B

| Vị trí | Nội dung cần PO duyệt trước khi sửa | Phần giữ nguyên |
|---|---|---|
| Master §0/§10 status | R8/R9 vẫn DEFERRED cho đến có implementation authorization; pointer tới bản detailed plan đã được duyệt, nêu work package nào được mở | UAT R1–R7 độc lập; H1/SePay/human pending; không đóng/open phase tự động |
| R8 scope | Exact context/rights/eval S0/S1; C02/C03 được chọn như extension sau H gate, không mặc định thêm cả12 capability | Learning owner, R7 dependency, ≥60cases, citation100%,90%/95%, zero unsafe actions,≤15s/cancel/budget/manual fallback |
| R8 entry coverage | Chọn: giữ supported-only release entry và chờ editorial, hoặc explicit bounded **development pilot trên PREVIEW** có reviewed source manifest và public limitation | Không hạ badge, không claim toàn catalog đạt gate. Nếu không approve PREVIEW exception thì chỉ offline/synthetic tests cho tới đủ entry |
| R9 scope/naming | S4 workflow owns propose/confirm/apply/undo; A1 chỉ gọi Agent và promote sau S5 comparison; A2 được xét độc lập | R4/R7/R8 dependency,≥40cases, exact IDs, CAS/idempotency, confirm, undo và template/manual baseline |
| Future direction | S3 continuity và S6 Career Intelligence giữ explicit scope/dependencies; S5 modes và SX là conditional | Không autonomous plan rewriting, purchase, canonical mutation hoặc marketplace; số phase chính thức do PO quyết định |

Không đổi R9 exit thành Agent PASS khi chỉ workflow đạt. Nếu PO chọn B, đề xuất exit labels tách **PERSONAL PLANNING WORKFLOW TECHNICAL PASS** và **BOUNDED A1 AGENT TECHNICAL PASS** theo từng gate; đây là thay đổi wording cần duyệt, không tự diễn giải lại acceptance đã có.

## 10. Decision register cho Product Owner

Các mục dưới đây là lựa chọn sản phẩm/kiến trúc có ảnh hưởng scope, không yêu cầu PO duyệt từng thao tác kỹ thuật. Mặc định đề xuất giúp review; chưa trả lời không được tính là đồng ý private processing/provider call/stage opening.

| ID | Quyết định cần duyệt | Đề xuất | Chặn phần nào nếu chưa chốt |
|---|---|---|---|
| D01 | Cách adopt plan và cập nhật R8/R9 | Phương án B; authorize S0/S1 thành work package riêng sau review, không cả chương trình | Mọi implementation; hiện chỉ planning |
| D02 | Pilot learner/source scope và PREVIEW entry | Một Role và một Skill với Item/source manifest reviewed, có nguồn quyền rõ; bounded development pilot, không promote badge | H01/provider release/eval có content thật; foundation/mock vẫn lập kế hoạch được |
| D03 | Private data, consent, retention/delete/provider terms | Policy §4.5; hỏi/xử lý câu hỏi riêng trước, opt-in riêng cho notes/CV/memory/background; không training on private data theo terms/config được kiểm | Gửi private input, memory persistence, Career và proactive runs |
| D04 | Provider/model qualification, budget/deadline và chi phí | Tối đa2 candidates, ceilings §7.3; không chốt vendor theo benchmark bên ngoài; kiểm terms/version tại execution | Provider experiments/AI promotion; không ngầm authorize bởi có credential |
| D05 | Exact confirmation, durable undo window và command scope | S4 confirmation actor+payload+revision; undo30ngày, stale reverse diff; AI không sửa progress/official state | Plan/memory mutation release; read-only suggestions vẫn tách được |
| D06 | Agent value gate và mức tự chủ | A1 trước, A2 xét riêng; chỉ user-triggered; budgets/stop conditions §7.3; A04 background defer | S5 promotion; workflow vẫn phát triển độc lập |
| D07 | Career sequencing và đầu vào | Giữ C06–C08 dài hạn; text-first sau S4/S2, có thể ưu tiên trước S5; file upload/OCR sau qualification | S6 execution/file handling; không xóa career khỏi direction |
| D08 | Framework/MCP/live retrieval/Multi-Agent | Mặc định defer, exception cần scoped experiment với simpler baseline và metric | SX/new dependency/integration; không chặn S0–S6 |
| D09 | Evaluation thresholds và nghiên cứu/human scope | Giữ minimum R8/R9; duyệt bổ sung E-L/M/A/C và cost caps; human study chưa mở | AI/Agent promotion claims; technical fixtures không phải blocker human recruitment |
| D10 | Rollout/rollback và product validation | Off by default → development qualification → bounded pilot được duyệt → product review; public rollout separate | Public deployment/claims; technical PASS không tự mở release |

**Điều phối sau phê duyệt:** chọn work package và acceptance gate cụ thể; chốt source manifest, policy/model/config và dataset version tương ứng; chỉ cập nhật status bằng evidence thực chạy. Feature/workflow đã đủ giá trị có thể dừng ở mức đó. Không buộc đi hết S5 hoặc SX để gọi sản phẩm là Personal Learning Companion.

## 11. Giới hạn audit và trạng thái tài liệu

Tài liệu đối chiếu source/types/controllers/owner commands/schema/BFF và Master/ADR/proposal trong working tree ngày 2026-10-15. Các audit links và source paths là baseline để implementer kiểm delta trước mỗi WP; không phải cam kết source sẽ không thay đổi. Các source findings quan trọng nằm tại §1, dự kiến file mới ở §4.1 và test map ở §7.4.

Không thực hiện implementation, migration, provider call, runtime test, benchmark/model qualification hoặc human study trong task này. Chi phí, ngưỡng bổ sung, TTL và Agent gains là đề xuất chưa đo/chưa duyệt. Master Plan chính thức và Vision Proposal được giữ nguyên; không đánh dấu stage đã mở hoặc gate đã PASS.
