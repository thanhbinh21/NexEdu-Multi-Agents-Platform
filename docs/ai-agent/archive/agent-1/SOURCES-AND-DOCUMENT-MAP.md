> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

> **HISTORICAL RECORD — archived 2026-10-23.** Giữ quyết định, kết quả và giới hạn tại từng checkpoint; không thực thi checklist hoặc lấy status trong body làm trạng thái hiện tại. Đọc [điểm vào hiện hành](../../README.md) và [plan cuối](IMPLEMENTATION-PLAN-AGENT-1.md).

# Sources, baseline và bản đồ tài liệu

**INDEX / SOURCE AUDIT · 2026-10-20, bổ sung architecture review.** Entry: [README](../../README.md), [source integration audit](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#3-source-audit-và-integration-seams). Không là Master Plan, runtime acceptance report hoặc quyết định kiến trúc đã duyệt.

## 1. Phạm vi và độ chắc chắn

Baseline checkout: `82063e0514db9204f2cad6ca9295ab0351a5b9c0`, ngày môi trường 20/10/2026. Working tree lúc đầu có `.claude/settings.local.json` untracked, không thuộc task và không chỉnh sửa. Git dùng cấu hình `safe.directory` **chỉ cho từng lệnh** vì sandbox ownership khác; không thay machine/global Git settings.

Ở đầu lượt architecture, bộ `docs/ai-agent/` và ba redirect vẫn chưa commit; hai file gốc Unified Vision/Final Selection ở `docs/` đã được xóa khỏi working tree. Giữ nguyên các thay đổi có trước và archive bytes, không tái tạo file đã bị xóa. Source code/owner/schema dùng cho audit không có delta tracked ngoài phạm vi tài liệu đã ghi nhận.

Rà toàn bộ Master Product Plan và năm proposal/plan AI chính ở bảng di chuyển; đối chiếu action sections, ADR/research contracts, báo cáo implementation/refinement mới nhất theo scope liên quan và source owners/types/BFF. Inventory mở rộng tìm các họ AI/Agent/Actions và lịch sử Git; không semantic-audit toàn repository hoặc đọc lại mọi raw provider output/generated log. Các báo cáo implementation chỉ là evidence lịch sử đúng revision/scope.

**Không kiểm NexEdu runtime mới, provider, ENV/credential, DB hoặc application tests trong task này.** Không start/stop service, seed/reset, migration, code change, phase opening hoặc commit. Browser chỉ dùng kiểm standalone SVG của bộ sơ đồ, không product acceptance. Source audit xác lập reuse/gap; không tuyên bố existing features vừa được nghiệm thu lại.

Audit bổ sung đọc module exports/wiring, active-account guard, owner transaction/replay, note-only progress mutation, usage reservation, BFF timeout, recovery UI và dependency manifests. [Architecture §3](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#3-source-audit-và-integration-seams) ghi seam cụ thể; §7 phân biệt local grant/effect atomicity với Course/Auth remote freshness, §8 ghi persistence gap, §11 ghi pattern/declared versions. Không áp Prisma latest-major API vào source6 hiện có.

## 2. Source hiện tại và hệ quả thiết kế

| Nguồn đọc/đối chiếu | Quan sát có căn cứ source | Dùng cho thiết kế / giới hạn |
|---|---|---|
| [Personal controller](../../../../services/learning-service/src/roadmap/personal-roadmap.controller.ts), [service](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts) | List/search/get, BLANK/CLONE/SKILLS/LEGACY preview/create, save, archive/restore, progress/notes, support request/triage. Không có owner DELETE trong controller | A02/A06/A09–A13/A21 reuse nghiệp vụ; không claim hard-delete hoặc Agent integration |
| [Personal shared contract](../../../../packages/types/src/personal-roadmap.ts) | Stable canonical/private refs, planNote, groups/placements/branches/choices, privateItems/link, resourceSelections, skillSources; text nhiều trường ≤5.000 ký tự, document ≤250 KB, tối đa500 placements | Lưu private content có giới hạn; không coi note là full interview database; không silently truncate |
| [Personal structure](../../../../services/learning-service/src/roadmap/personal-roadmap-structure.ts) | Không retarget retained placement refs, không sửa origin/skill provenance tùy ý; retained private definitions không được xóa; new canonical refs phải public | Remove placement khác purge; Agent không có generic arbitrary document authority |
| [Command/replay](../../../../services/learning-service/src/roadmap/personal-roadmap-command.ts), [Learning schema](../../../../services/learning-service/prisma/schema.prisma) | Owner+command payload hash/receipt, Serializable transaction, CAS/row lock; PersonalRoadmap/commands giữ state | Có nền dedup/recovery; chưa exact AI confirmation hoặc general durable undo. Generic BLANK create rồi SAVE không atomic một workflow |
| [Progress controller](../../../../services/learning-service/src/roadmap/roadmap-progress.controller.ts), [progress service](../../../../services/learning-service/src/roadmap/roadmap-progress.service.ts) | Shared Item status và context/cursor/notes thuộc actor; personal progress output SELF_REPORTED/affectsMastery:false | Context cá nhân hóa, không AI mastery; note tool phải giới hạn fields, không expose toàn progress write |
| [Course roadmap client](../../../../services/learning-service/src/roadmap/course-roadmap-client.ts), [Course owner](../../../../services/course-service/src/roadmap/roadmap.service.ts), [roadmap types](../../../../packages/types/src/roadmap.ts) | Learning dùng owner API, public projection từ catalog; canonical draft/publish và personal structure khác nhau | Không đưa raw internal catalog cho model; public PREVIEW không là SUPPORTED; không copy canonical model |
| [Web BFF](../../../../apps/web-client/src/lib/server/personal-roadmap-bff.ts), [API client](../../../../apps/web-client/src/lib/server/api-client.ts), [Kong](../../../../kong.yml) | Same-origin/JSON/body limits, private no-store, proxy qua Kong; owner AuthGuard/active account và ApiResponse | Agent path phải giữ CSRF/identity/access, không gọi service/DB trực tiếp thay người dùng |
| [SKILLS composition](../../../../packages/types/src/career-skill-composition.ts), [intelligence UI](../../../../apps/web-client/src/components/roadmap/personal/intelligence/personal-roadmap-intelligence.tsx) | UI gửi `useAi:false`, chọn skills rồi SKILLS preview/create, không chọn base bắt buộc; fingerprint và source-free recovery | REUSE deterministic baseline; NLP goal Agent là gap, không “đã có Career Agent” |
| [Career service/controller](../../../../services/learning-service/src/career-intelligence/career-intelligence.service.ts), [controller](../../../../services/learning-service/src/career-intelligence/career-intelligence.controller.ts) | AI backend có consent/config/quota/redaction/schema/fallback; controller giới hạn canonical learner/admin role; không tự cấp cùng quyền cho mọi role | Presence không quality/serving PASS; phải audit capability theo actor thực, không mượn Admin để bypass |
| [JD importer](../../../../services/learning-service/src/career-intelligence/public-jd-import.ts) | Public HTTPS import có DNS/socket/redirect/body/time defenses | Reuse phù hợp sau scope audit; chưa phải general research search/browser |
| [Creator access resolver](../../../../services/learning-service/src/roadmap/creator-resource-access.service.ts), [creator types](../../../../packages/types/src/creator-resource.ts) | Exact Course/version selectors và owner enrollment/access quyết định resource access | Lưu/recommend selection không unlock; quyền đọc không tự là provider processing grant |
| [Practice Coach](../../../../services/learning-service/src/coach/practice-coach.service.ts), [practice types](../../../../packages/types/src/practice-coach.ts) | `BOUNDED_AGENT` là fixed diagnosis→hint; practical-task entitlement theo legacy course/goal, có mock branch | Không reuse qualification/nhãn Agent hoặc coi là My Roadmap interview-result system |
| [Knowledge state](../../../../services/learning-service/src/foundation/knowledge-state.service.ts), [knowledge types](../../../../packages/types/src/knowledge-state.ts), [retrieval policy](../../../../services/learning-service/src/foundation/retrieval-policy.ts) | Official state có deterministic lineage/purpose, legacy GoalPlan requirements; không automatic Item mastery projection | Không revive Goal/Pack hoặc ghi AI feedback vào official attempts/projection |
| [Course draft assistance](../../../../services/course-service/src/draft-assistance/draft-assistance.service.ts), [source policy](../../../../services/course-service/src/draft-assistance/source-policy.ts), [Unit reading fallback](../../../../apps/web-client/src/components/learning/lesson/unit-assistance-panel.tsx) | Creator source-policy/selected-field proposal khác learner-private purpose; legacy Unit generative path bị retire/safe-off trong lịch sử | Chỉ reuse guard/transport thuần sau audit, không gọi Creator privileges cho learner hoặc bật flag để nhận grounded-help PASS |

Source/schema scan chưa xác nhận được integrated Operator/Researcher loop, exact Agent confirmation, durable Agent undo, general external research, hoặc persisted interview package/result gắn My Roadmap. Đây là **gap trong các paths đã audit**, không khẳng định mọi thử nghiệm ngoài repo đều không tồn tại.

## 3. Hồ sơ có authority riêng — giữ nguyên vị trí

| Hồ sơ | Vai trò / cách đọc |
|---|---|
| [Master Product Plan](../../../roadmap/MASTER-PRODUCT-PLAN.md), §0/§4/§5/§8/§10/§11 | Authority duy nhất; WP0–WP6 authorization có scope; R8/R9 deferred. Direction/canonical model/phases không được thay bởi bộ proposal |
| [ADR-001](../../../decisions/ADR-001-consolidate-ai-into-learning-service.md), [ADR-002](../../../decisions/ADR-002-simplify-course-read-architecture.md), [ADR-003](../../../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md) | Service ownership/read/events; không resurrect AI deployable hoặc Kafka cho mọi tool call |
| [ADR-006](../../../decisions/ADR-006-course-versioning-and-publish-command.md), [ADR-007](../../../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [ADR-008](../../../decisions/ADR-008-assessment-lifecycle-and-grading-engine.md), [ADR-009](../../../decisions/ADR-009-completion-decision-certificate-media-contracts.md) | Immutable Course versions/evidence/official grading/completion/media; không áp CourseVersion registry lên canonical Roadmap |
| [ADR-004](../../../decisions/ADR-004-payment-model-reframing-reconciliation.md), [ADR-011](../../../decisions/ADR-011-sepay-and-google-oauth-boundaries.md) | Commerce/entitlement/provider trust boundaries; không learner Agent authority |
| [ADR-010](../../../decisions/ADR-010-lesson-ai-context-boundary.md), [ADR-014](../../../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-015](../../../decisions/ADR-015-unified-claim-level-knowledge-state.md), [ADR-018](../../../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md) | Context provenance, deterministic retrieval/evidence, draft-only AI. ADR-018 provider acceptance không được suy từ implementation foundation |
| [ADR-016](../../../decisions/ADR-016-engineering-evaluation-phase-19.md), [CHARTER](../../../research/CHARTER.md), [PROTOCOL](../../../research/PROTOCOL.md), [MEASUREMENT](../../../research/MEASUREMENT.md) | Research/frozen treatment/populations/missingness; old M-stage links là historical product authority, không override Master mới; human NOT_EVALUATED |

## 4. Reports/evidence và lịch sử liên quan — chỉ tham chiếu

| Nguồn | Điều được kế thừa / điều không suy ra |
|---|---|
| [CV/JD Implementation Report 16/10](../../../testing/CV-JD-INTELLIGENCE-IMPLEMENTATION-REPORT.md), [Refinement 16/10](../../../testing/CV-JD-INTELLIGENCE-REFINEMENT-REPORT.md) | Có provider trials và safety plumbing; diagnostic AI mapping NOT QUALIFIED. Flow top-3/base cũ không current UI; không áp metric cũ lên SKILLS mới |
| [CV/JD → Personal My Roadmap 19/10](../../../../tasks/audits/NEXEDU-CV-JD-PERSONAL-ROADMAP-IMPLEMENTATION.md) | Current SKILLS flow, no fake unsupported node, whole Skill contents/dedup/provenance, technical acceptance được báo cáo; caveat historical snapshot test/CI vẫn giữ, không fresh rerun ở đây |
| [Admin/My Roadmap Improvement Plan](../../../../tasks/audits/NEXEDU-ADMIN-MY-ROADMAP-IMPROVEMENT-PLAN.md), [Full Stabilization](../../../../tasks/audits/2026-10-18-my-roadmap-full-stabilization-report.md) | Authorize/fix scope theo Master, preserved progress/notes/resources; “feature complete” chỉ đúng checkpoint/scope |
| [Ecosystem Final Review 18/10](../../../../tasks/audits/NEXEDU-ROADMAP-ECOSYSTEM-FINAL-REVIEW.md), [Implementation F01–F20](../../../../tasks/audits/NEXEDU-ROADMAP-ECOSYSTEM-IMPLEMENTATION-REPORT.md) | Review ghi findings và runtime PREVIEW; implementation sau ghi disposition/fixes. Không dùng audit trước fix làm current defect, cũng không dùng test count thành toàn hệ thống/AI PASS |
| [R4 technical checkpoint](../../../../tasks/audits/README.md#r4), [R4 implementation](../../../../tasks/audits/README.md#r4), [R1–R7 session checkpoint](../../../../tasks/audits/README.md#stabilization), [R7 plan](../../../../tasks/audits/README.md#r7) | Personal commands/learning nền và acceptance lịch sử; progress/notes không official mastery, Undo draft khác durable undo |
| [M5 register §21](../../../../tasks/audits/next-stage/M5-ai-capability-platform.md), [tooling history](../../../../scripts/M5-HISTORY.md) | M5 CLOSED bounded development disposition có REJECT/SAFE-OFF, không retained generative model/production/human PASS; §21 mới hơn intro/§20 |
| [P23-03 report](../../../evidence/phase-23/p23-03-2026-09-20/P23-03-REPORT.md), [P24 runtime gate](../../../evidence/phase-24/phase-24-runtime-gate-2026-09-21.md) | Actual attempts/negative results/limits; không xóa evidence hoặc sửa frozen outcomes để hợp direction mới |
| [CV/JD feature documentation](../../../product/CV-JD-INTELLIGENCE-FEATURE.md), [CV/JD implementation plan](../../../superpowers/plans/2026-10-16-cv-jd-intelligence-personalized-my-roadmap.md) | Feature-specific docs ở checkpoint cũ, không AI future-direction authority; giữ nguyên để trace implementation, current behavior theo source/report 19/10 |
| Sơ đồ ba Agent cũ (đã xóa trong cleanup 2026-10-23) | Historical alternative Navigator/Coach/Researcher đã superseded; kiến trúc hiện hành ở [Technical Architecture](TECHNICAL-ARCHITECTURE.md). Không là runtime/evaluation evidence. |

### Historical Git locators

Git local được tra theo họ tên AI/Agent/Actions và các paths được dẫn trong proposal. Không tìm thấy tài liệu độc lập đúng tên **“AI Actions Implementation Plan”** trong checkout/tên lịch sử đã tra; action source là detailed plan 15/10 §4–5, Vision §6.4 và action contracts lịch sử. Không giả thiếu tên file là thiếu nghiệp vụ, không bịa một tài liệu đã phê duyệt. Catalog mới hợp nhất ở file [Use Cases & Actions](USE-CASES-AND-ACTIONS.md).

| Git locator | Nội dung lịch sử / cách dùng |
|---|---|
| `4f8731d8a2097eacee98f3cbd9f0f0d603f356c0:ideas/reliable_assessment_and_incident_mas_thesis.md` | Early Assessment Author/Quality Challenger/Incident Investigator/Recovery Coordinator/Independent Verifier; giữ qua inventory archive, không chọn làm learner architecture |
| `b57bccc4f4fbac2ff8789df45278f9fff9dece04:docs/discovery/05-ai-agent-thesis-opportunities.md` | Đã mở lại product opportunities và prompt→proposal→review→owner action pattern; Course/incident-first là historical input |
| `b57bccc4f4fbac2ff8789df45278f9fff9dece04:ideas/DETAI_reliable_assessment_and_incident_mas_thesis.md` | Investigator + optional Challenger; được traced từ archived proposals, không phục hồi research direction |
| Cùng commit: `docs/decisions/ADR-013-goal-oriented-learning-and-staged-agent-direction.md`, `docs/evidence/workstreams/w4/w4-ai-experiment-plan.md` | Historical learner-loop shift và fixed diagnosis→hint experiment; không current ADR/Agent authority |

Không phục hồi các file đã xóa hoặc sửa lịch sử Git. Dùng `git show <commit>:<path>` để xem nội dung lịch sử; inventory không bao phủ tài liệu/remote history chưa có local.

### Historical source locators

Ba liên kết trong hai proposal 15/10 đã hỏng **trước task này** do legacy Unit generative code bị xóa ở `ac435db`. Trong archive chúng trỏ mục này để người đọc có đường truy vết, giữ nguyên câu/label và nội dung lịch sử:

- `6ae6695:services/course-service/src/draft-assistance/unit-explanation.service.ts`
- `6ae6695:services/course-service/test/draft-assistance/unit-explanation.service.test.ts`

Cả hai object đã được kiểm có trong local Git. Đây là source lịch sử tại checkpoint trước retirement, không bảo đảm current behavior. Không khôi phục code để làm link resolve.

<a id="ban-do-di-chuyen"></a>

## 5. Bản đồ di chuyển

**Cleanup 2026-10-23:** năm proposal superseded bên dưới đã bỏ bản sao archive. Git baseline `82063e0` giữ original content; bảng/hash bên dưới là lịch sử di chuyển, không khẳng định các bản sao còn tồn tại.

Lượt tổ chức tài liệu trước relocate năm proposal/plan AI future-direction và tạo redirect; Markdown links được rebase đến đúng target cũ hoặc peer archive, mỗi archive có banner ngoài body. Ở đầu lượt architecture mới chỉ ba redirect còn tồn tại; hai root files absent như ghi ở §1. Archive giữ nguyên, current links dùng archive trực tiếp. Các hồ sơ Master/ADR/evidence/research contracts/implementation reports không bị di chuyển hoặc chỉnh body.

| Đường dẫn gốc | Đích archive trong thư mục này | Disposition |
|---|---|---|
| `docs/NEXEDU-UNIFIED-AI-AGENT-PRODUCT-VISION.md` | `NEXEDU-UNIFIED-AI-AGENT-PRODUCT-VISION.md` (removed 2026-10-23; Git locator below) | 19/10 synthesis; historical proposal, replaced as recommendation for this review |
| `docs/NEXEDU-FINAL-AGENT-SELECTION-PROPOSAL.md` | `NEXEDU-FINAL-AGENT-SELECTION-PROPOSAL.md` (removed 2026-10-23; Git locator below) | 19/10 Companion + conditional Designer; tên “Final” không PO approval |
| `docs/research/AI-AGENT-VISION-PROPOSAL.md` | `AI-AGENT-VISION-PROPOSAL.md` (removed 2026-10-23; Git locator below) | 15/10 vision; giữ cả ghi nhận direction đã đồng ý lúc đó, không biến scope mới thành approved |
| `docs/research/NEXEDU-AI-AGENT-MASTER-PLAN.md` | `NEXEDU-AI-AGENT-MASTER-PLAN.md` (removed 2026-10-23; Git locator below) | 16/10 two-agent target assumption; DRAFT lịch sử, không Master thứ hai |
| `docs/superpowers/plans/2026-10-15-nexedu-ai-agent-master-plan.md` | `2026-10-15-nexedu-ai-agent-master-plan.md` (removed 2026-10-23; Git locator below) | DRAFT technical plan/chưa authorize; giữ nội dung/checklist, không tiếp tục S0–S6/SX |

SHA-256 trước di chuyển để kiểm giữ nội dung; rebasing hyperlinks và ba historical-source link repairs là các thay đổi duy nhất trong body archive:

| Tệp gốc (basename) | SHA-256 original bytes |
|---|---|
| `NEXEDU-UNIFIED-AI-AGENT-PRODUCT-VISION.md` | `80bad552874a6fd0639ae27b8b437db5244064b36dab5a1a02db49eef13df9e0` |
| `NEXEDU-FINAL-AGENT-SELECTION-PROPOSAL.md` | `f185acfa3cfb136a5db6f1a540785ecc35a3826e99a4001444fd9bd3bc392ff5` |
| `AI-AGENT-VISION-PROPOSAL.md` | `f21a7c5ac4fe889e3f1a089ff268c0cc708eb4f3640d769480c6c265b1016f2a` |
| `NEXEDU-AI-AGENT-MASTER-PLAN.md` | `a49e44fc7b0ee0a43ec31f4ddffc4e5177f5e32956f10cf1d238d00e440e0bb1` |
| `2026-10-15-nexedu-ai-agent-master-plan.md` | `a3222fc91a57d9553cea313bc28ad3b7d50da30bb28cfc58a230cc3f396f1a6e` |

Nội dung nguyên bản còn trong Git tại baseline `82063e0:<đường dẫn gốc>`. Không commit hoặc rewrite history trong task này; khi review có thể so archive với nguyên bản sau khi bỏ phần destination URL của Markdown links. Ba remaining redirects giữ inbound refs tương ứng; refs bên ngoài đến hai root files đã absent cần tra map/archive này, không sửa lịch sử hoặc tự phục hồi file. Anchors mở archive cùng heading gốc; redirect Markdown không phải HTTP fragment redirect.

## 6. Nguồn ngoài đã đọc lại ngày 20/10/2026

| Primary source | Dùng hỗ trợ quyết định | Giới hạn |
|---|---|---|
| [Anthropic — Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) | Phân biệt workflow/Agent, complexity theo task value | Bài 2024, tooling có cảnh báo thay đổi; không chọn SDK/model hoặc chứng minh gain NexEdu |
| [Anthropic — Multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system) | Research có nhánh độc lập là ứng viên phân việc, có coordination/context/cost trade-offs | Suy luận ứng dụng cho Researcher là của người thiết kế; không chuyển tỷ lệ benchmark/token của tác giả sang NexEdu |
| [Sarsa et al. — Programming exercises and explanations](https://arxiv.org/html/2206.11861v2) | Sinh bài có thể sai/thiếu điều kiện; cần source/rubric và đánh giá độc lập | Nghiên cứu 2022 với model/bối cảnh khác; không current error rate, không bằng chứng phải có Practice Designer |

Không thực hiện market survey/giá/model/framework benchmark mới hoặc khẳng định hiệu quả học tập từ nguồn trên. Research cũ khác được giữ qua archive như historical citation, không claim tất cả đã được mở lại ở lượt này.

## 7. Tài liệu và sơ đồ architecture hiện tại

- [Technical Architecture](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md): một recommended architecture, audit source-to-tool mapping, transaction/continuation/recovery, artifact ownership và technology rationale; chưa implementation plan.
- [Diagram index](diagrams/README.md): một `.drawio` nhiều trang làm nguồn chỉnh sửa, năm SVG derive từ source đó. Phân biệt reuse/build/control/future ngay trên sơ đồ, không thay diagram ba-Agent lịch sử hoặc thêm logic model thứ hai.
- Official references mới: [Nest modules](https://docs.nestjs.com/modules), [Prisma6 transactions](https://www.prisma.io/docs/orm/v6/prisma-client/queries/transactions), [Node AbortController](https://nodejs.org/api/globals.html#class-abortcontroller), [Groq local tool calling](https://console.groq.com/docs/tool-use/overview). Đã đọc 20/10/2026; chỉ hỗ trợ patterns, không provider/model/quality/cost qualification.

## 8. Design correction sau independent review

[Independent Review](../reviews/INDEPENDENT-ARCHITECTURE-REVIEW.md) là record giữ nguyên. [Final Review for PO](../reviews/ARCHITECTURE-FINAL-REVIEW-FOR-PO.md) tổng hợp disposition mới; [Architecture §14–§17](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md#14-contract-preview--confirmation--execution--readback-sau-review) chứa contract có authority đề xuất cho native SKILLS slice, owner effective preparation, capacity/admission, undo/branch scope và Master reconciliation. Không copy review thành Master hoặc sửa kết quả lịch sử.

Source tiếp tục chỉ ra: SKILLS resolve/compose được reuse; CLONE/BLANK local UUID có thể đổi giữa preview/create; Save bảo toàn/restores nhiều dữ liệu ngoài raw input; selectedChoices có progress contract riêng; command transaction chưa có Agent grant hook. Các contracts mới là thiết kế integration cần xây, không claim source đã có effective-preview/gate/runner.

Lượt correction chỉ sửa current docs và canonical `.drawio`/derive SVG; thêm một Final Review for PO, không thay review record/archive/Master/ADR/source/runtime. Không chạy lại database/provider/tests hoặc đổi ENV; test-wrapper limitation trong review giữ đúng checkpoint trước. Structural/render/link checks của tài liệu không thay runtime, cost, race hoặc human acceptance.
