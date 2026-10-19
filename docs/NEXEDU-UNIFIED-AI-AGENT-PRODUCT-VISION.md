# NexEdu — Unified AI & Agent Product Vision

**Ngày tổng hợp:** 2026-10-19. **Source baseline:** checkout tại `869dde238e34337c2c6f4f1dcd88c3cd8e92423e`, cộng tài liệu chưa commit được giữ nguyên.

**Trạng thái: PROPOSAL FOR PRODUCT OWNER REVIEW.** Đây là nguồn tổng hợp để PO phản biện và quyết định sản phẩm, chưa là product authority, quyết định chính thức hoặc authorization triển khai. [Master Product Plan](roadmap/MASTER-PRODUCT-PLAN.md) tiếp tục là authority duy nhất. Tài liệu không sửa Master, mở phase, khởi động provider experiment, thay nghiên cứu đã freeze hoặc phê duyệt rollout.

## 1. Khuyến nghị tổng thể

**NexEdu nên phát triển một trải nghiệm Learning Companion trên Roadmap/My Roadmap hiện hữu, gồm các AI Features/Workflows dùng độc lập và tối đa một Agent điều phối giới hạn. Chưa cam kết xây Agent thứ hai.**

Lời hứa sản phẩm đề xuất:

> Bạn chọn điều muốn học, NexEdu giúp bạn hiểu chỗ đang vướng, thử vận dụng và chọn bước tiếp theo có căn cứ; bạn giữ quyền quyết định lộ trình và dữ liệu cá nhân của mình.

Phương án khuyến nghị gồm năm quyết định có liên hệ:

1. **Giữ Core làm nền:** Roadmap → Item → kiến thức/tài nguyên → tự ôn → progress/resume; My Roadmap dùng canonical references. Không dựng lại learning engine hay bắt dùng AI để học.
2. **Giữ CV/JD là entry tùy chọn, dùng đúng luồng mới nhất:** nhập → chọn kỹ năng đã rà soát → preview một My Roadmap tổng hợp → lưu/học. Hiện UI dùng deterministic analysis, không cần Agent, không bắt chọn roadmap nền và không suy năng lực từ CV.
3. **Ưu tiên AI phục vụ học ngay tại Item:** giải thích có nguồn, teach-back, hints/feedback trên bài đã được thẩm định, rồi recap và next action. Đầu tư chất lượng hỗ trợ trước mở rộng số lượng capability.
4. **Agent đầu tiên, nếu vượt baseline, là Learning Companion:** một Agent có Navigator/Coach/Researcher modes; điều chỉnh kế hoạch và điều phối phiên học là hai loại nhiệm vụ, không phải hai Agent. Tác vụ rõ vẫn gọi feature/workflow trực tiếp.
5. **Practice Designer chỉ là ứng viên Agent thứ hai có điều kiện:** chuyên chuẩn bị gói luyện, không coaching/planning/grading. Chỉ tách khi vượt workflow chuẩn bị bài và Companion dùng cùng tools/nguồn/budget. Một Agent là cấu hình đích hợp lệ lâu dài.

Đây là **khuyến nghị của Agent trong lượt tổng hợp**, kế thừa có phản biện S02–S05, không phải diễn giải rằng PO đã duyệt toàn bộ. Hiện chưa có bằng chứng một Companion Agent hoàn chỉnh hoặc cặp Companion–Designer được triển khai/qualified trong source đã đối chiếu. Mức có thể chứng minh hôm nay vẫn là Core, các workflows hiện hữu và các thử nghiệm AI có giới hạn.

## 2. Người học cần gì, trước khi cần tên Agent?

| Vấn đề thực tế | Tương tác tự nhiên | Kết quả NexEdu nên cung cấp | Vai trò AI cần thiết |
|---|---|---|---|
| Không biết học gì từ một nhu cầu/kỹ năng | Explore, CV/JD/mục tiêu hoặc chọn catalog thủ công | My Roadmap có nội dung thật, nguồn kỹ năng rõ và phần chưa hỗ trợ | Không bắt buộc AI; deterministic composition hiện có là baseline |
| Đọc nhưng chưa hiểu vì sao | Hỏi tại Item hoặc đoạn đang đọc | Giải thích có nguồn, ví dụ và giới hạn | AI Feature có giá trị trực tiếp |
| Tưởng hiểu nhưng giải thích/áp dụng chưa được | Tự giải thích lại, thử bài ngắn | Feedback chỉ ra chi tiết cụ thể và hoạt động nên thử tiếp | Workflow trước; Agent khi cần tự đổi hoạt động |
| Gặp lỗi code/log và không biết thiếu khái niệm nào | Gửi snippet/log đã chọn trong phiên học | Giả thuyết có điều kiện, bước tự kiểm tra, Item để quay lại | Workflow hẹp; không cần autonomous coding |
| Quay lại sau gián đoạn | Continue/My Roadmap/Review | Đúng vị trí cũ, một hoạt động ôn và next action | Resume deterministic; AI recap/coaching tùy nhu cầu |
| Thời gian/mục tiêu đổi, cần chỉnh lộ trình | Yêu cầu điều chỉnh ngay trong My Roadmap | Alternatives và diff để xem/sửa/xác nhận, không mất lịch sử | Workflow khi rõ; Agent khi phải khám phá và sửa phương án |

Giá trị thống nhất là **giảm khoảng cách giữa “tôi đang vướng gì” và “tôi làm được bước nào tiếp theo”**. Số Agent, số model calls hoặc lượng nội dung sinh không là thước đo sản phẩm. S01 §1/§5, S02 §4–5 và S10 là căn cứ; usefulness/learning effectiveness còn cần kiểm chứng.

## 3. Nguồn và nguyên tắc đối chiếu

### 3.1 Bản đồ tài liệu đã dùng

Các mã dưới đây được dùng trong bảng ý tưởng và reconciliation. Tham chiếu một tài liệu là tham chiếu đúng scope/ngày, không kế thừa mọi status cũ trong body.

| Mã | Nguồn và phần liên quan | Giá trị khi ra quyết định |
|---|---|---|
| **S01** | [Master Product Plan](roadmap/MASTER-PRODUCT-PLAN.md), §0, §1, §5, §8, §10–11 | Direction/authority hiện hành; authorization WP0–WP6 ngày 18/10; R8/R9 DEFERRED; invariants |
| **S02** | [AI & Agent Vision Proposal](research/AI-AGENT-VISION-PROPOSAL.md), 15/10, §4–11 | Định vị Companion, 12 capability, A1/A2, quyền Actions, alternatives và comparative evaluation |
| **S03** | [AI & Agent Detailed Implementation Plan](superpowers/plans/2026-10-15-nexedu-ai-agent-master-plan.md), §2, §4, §5, §7, §9–10 | Một coordinator, catalog Actions, workflow baseline; chỉ lấy chức năng/boundary, không adopt implementation plan |
| **S04** | [AI Agent Master Plan Proposal](research/NEXEDU-AI-AGENT-MASTER-PLAN.md), 16/10, §1–9 | Companion + Practice Designer; nhiều ứng viên Agent thứ hai; giả định đích hai Agent của lượt đó |
| **S05** | [Final Agent Selection Proposal](NEXEDU-FINAL-AGENT-SELECTION-PROPOSAL.md), 19/10 | Đề xuất một Companion, Designer conditional; inventory lịch sử. Không phải PO approval; phần hiện trạng cần cập nhật bằng S10 |
| **S06** | [CV/JD Implementation Plan](superpowers/plans/2026-10-16-cv-jd-intelligence-personalized-my-roadmap.md) | Baseline yêu cầu và phương án top-3/base roadmap cũ; không dùng thay source/implementation mới |
| **S07** | [CV/JD Feature Documentation](product/CV-JD-INTELLIGENCE-FEATURE.md), 16/10 | Giải thích sản phẩm ở checkpoint cũ; UI AI toggle/base roadmap không còn là luồng mới nhất |
| **S08** | [CV/JD Implementation Report](testing/CV-JD-INTELLIGENCE-IMPLEMENTATION-REPORT.md), 16/10 | Implementation ban đầu, provider thật, giới hạn nghiệm thu; được S09/S10 cập nhật theo scope |
| **S09** | [CV/JD Refinement Report](testing/CV-JD-INTELLIGENCE-REFINEMENT-REPORT.md), 16/10 | Diagnostic evaluation v2: AI không hơn deterministic; strict mapping/scope chưa qualified; không suy từ UI tests thành AI PASS |
| **S10** | [CV/JD → Personal My Roadmap Implementation](../tasks/audits/NEXEDU-CV-JD-PERSONAL-ROADMAP-IMPLEMENTATION.md), 19/10 | Luồng mới nhất: `useAi:false`, SKILLS composition, select/skip, không chọn base, không tạo learning node cho kỹ năng chưa hỗ trợ; acceptance và CI caveat |
| **S11** | [Admin & My Roadmap Improvement Plan](../tasks/audits/NEXEDU-ADMIN-MY-ROADMAP-IMPROVEMENT-PLAN.md), 18/10 | Context lỗi extraction/filter/empty output, canonical reuse, title/restore, editor, content expansion; authority ở S01 §0 |
| **S12** | [Roadmap Ecosystem Final Review](../tasks/audits/NEXEDU-ROADMAP-ECOSYSTEM-FINAL-REVIEW.md), 18/10 | Runtime catalog 45 PREVIEW, 0 SUPPORTED; public 102 Items ở checkpoint đó; giới hạn read-only và findings theo ngày |
| **S13** | [Full Stabilization Report](../tasks/audits/2026-10-18-my-roadmap-full-stabilization-report.md), [Stabilization Report](../tasks/audits/2026-10-18-my-roadmap-stabilization-report.md), [hai audit gốc](../tasks/audits/2026-10-18-my-roadmap-final-product-audit.md), [vòng 2](../tasks/audits/2026-10-18-my-roadmap-deep-audit-round-2.md) | Chuỗi audit → sửa → reported technical acceptance; không dùng “FEATURE COMPLETE” bao phủ mọi thay đổi/qualification sau đó |
| **S14** | [M5 AI Capability Platform](../tasks/audits/next-stage/M5-ai-capability-platform.md), §5, §14–21; [tooling history](../scripts/M5-HISTORY.md) | 22 candidates; lịch sử provider/grounding failures; **§21** là final bounded disposition, không §20 hoặc intro cũ |
| **S15** | [P23-03 Report](evidence/phase-23/p23-03-2026-09-20/P23-03-REPORT.md), [ADR-018](decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md) | Safe draft proposal bảy field; provider đã chạy nhưng PARTIAL/DEFER; không phải chưa từng có integration |
| **S16** | [CHARTER](research/CHARTER.md), [PROTOCOL](research/PROTOCOL.md), [MEASUREMENT](research/MEASUREMENT.md), [ADR-016](decisions/ADR-016-engineering-evaluation-phase-19.md), [P24 runtime gate](evidence/phase-24/phase-24-runtime-gate-2026-09-21.md) | Frozen deterministic research khác Agent evaluation; fixtures không chứng minh human learning effect |
| **S17** | [R1–R7 checkpoint](../tasks/audits/roadmap-centric/WORK-SESSION-CHECKPOINT.md), [R4](../tasks/audits/roadmap-centric/R4-TECHNICAL-CHECKPOINT.md), [R7 plan](../tasks/audits/roadmap-centric/R7-IMPLEMENTATION-PLAN.md), [R5](../tasks/audits/roadmap-centric/R5-IMPLEMENTATION-PLAN.md)/[R6](../tasks/audits/roadmap-centric/R6-IMPLEMENTATION-PLAN.md) | Nền commands, learning, rights/recovery và acceptance được báo cáo; đọc correction PREVIEW và checkpoint mới trước trạng thái cũ |
| **S18** | [M1](../tasks/audits/next-stage/M1-product-commitment-and-platform-responsibility.md), [M2](../tasks/audits/next-stage/M2-knowledge-foundation.md), [M3](../tasks/audits/next-stage/M3-continuous-learning-journey-and-grounded-personalization.md), [M4](../tasks/audits/next-stage/M4-creator-ecosystem-with-additive-value.md), [M6-6 historical](../tasks/audits/next-stage/M6-6-runtime-regression-and-cleanup-implementation-plan.historical.md), [old Roadmap](roadmap/MASTER-PRODUCT-ROADMAP.historical.md) | Historical responsibility/learning/content lineage; không khôi phục Goal/Pack hoặc tiếp tục M7–M9/Phase 7–8 cũ |

**“AI Actions Implementation Plan”:** không tìm thấy một tệp/tiêu đề độc lập đúng tên trong checkout và lịch sử local Git đã tra cứu. Nguồn đối chiếu Actions là S03 §4/§5, S02 §6.4, S06 và các action contracts trong hồ sơ lịch sử. Không giả định tài liệu gần tên là bản riêng chưa có trong repo; không suy thêm quyền từ tên “AI Actions”.

### 3.2 Lịch sử Git đã mở lại để tránh bỏ sót ý tưởng

Các file đã bị xóa không được phục hồi. Có thể đọc bằng `git show <commit>:<path>`.

| Mã | Git locator | Ý tưởng được giữ để đánh giá |
|---|---|---|
| **H01** | `4f8731d8a2097eacee98f3cbd9f0f0d603f356c0:ideas/reliable_assessment_and_incident_mas_thesis.md`, §5–9 | Assessment Engineering/Author, Quality Challenger, Incident Investigator, Recovery Coordinator, Independent Verifier; lifecycle QA/recovery nhiều Agent |
| **H02** | `b57bccc4f4fbac2ff8789df45278f9fff9dece04:ideas/DETAI_reliable_assessment_and_incident_mas_thesis.md` | Thu hẹp sang Investigator + optional Challenger; deterministic simulator/executor/oracle; không quota Agent |
| **H03** | Cùng commit H02: `docs/discovery/05-ai-agent-thesis-opportunities.md` | Course Composer, assessment/practice, transcript/caption/chapter, alignment, Q&A reply, progress explanation; coordinator/domain investigators/verifier |
| **H04** | Cùng commit H02: `docs/decisions/ADR-013-goal-oriented-learning-and-staged-agent-direction.md` | Từng chuyển critical path từ incident MAS sang learner loop; Agent conditional. Product model/phase cũ nay theo S01 |
| **H05** | `4c5368520cc2e4428ed60c734b34e6317bccf846:docs/decisions/ADR-017-defer-phase-23-ai-draft.md` | Entry DEFER trước foundation ADR-018; STT credential không cấp quyền text generation |
| **H06** | Commit H02: `docs/evidence/workstreams/w4/w4-ai-experiment-plan.md` | Checklist vs single-call vs diagnosis→hint; tên `BOUNDED_AGENT` không chứng minh autonomous Agent |
| **H07** | [Sơ đồ ba Agent ngày 16/10](../.archify/architecture-nexedu-ai-20261016-130000/nexedu-ai.html) | Navigator + Coach + Researcher; S04 đã ghi đây là phương án lịch sử |

Đã tra cứu theo họ AI/Agent/Actions/capability/research/checkpoint, các nguồn được dẫn qua lại và lịch sử tên file. Phân tích tập trung nội dung sản phẩm/quyết định; không đọc lại mọi dòng generated logs, raw provider outputs hoặc toàn bộ codebase. Artifact/raw measurements được dùng qua register/report có lineage, không biến thành product requirements mới. Không khẳng định bao phủ lịch sử chưa có trong local Git hoặc tài liệu ngoài repository.

### 3.3 Thứ tự ưu tiên bằng chứng

1. **Yêu cầu hiện tại và authorization được ghi rõ** xác định scope được phép; đề xuất này chỉ nghiên cứu.
2. **S01** định hướng/canonical model/phases; các lời “authority” trong tài liệu superseded không thắng banner redirect.
3. **Source hiện tại** xác định behavior có thể có; **runtime đúng build/config** mới chứng minh behavior đang phục vụ.
4. **Báo cáo mới nhất theo đúng scope** cập nhật evidence cũ; không dùng tổng số tests hoặc tên “final” để thay qualification cụ thể.
5. **Proposal chưa duyệt** là input để phản biện; việc user yêu cầu tạo/sắp xếp tài liệu không đồng nghĩa duyệt nội dung.

## 4. Hiện trạng: cái gì đã có, cái gì chỉ là ý tưởng?

### 4.1 Bốn trục trạng thái phải tách

**Có source ≠ đang bật ≠ đã qualified ≠ được phê duyệt mở rộng.** Một workflow có thể đã triển khai và được kiểm kỹ thuật nhưng chưa có AI quality PASS hoặc human usefulness evidence.

| Khu vực | Hiện trạng có nguồn | Tái sử dụng được | Phần chưa được chứng minh/không được suy ra |
|---|---|---|---|
| **Roadmap/Item/Core** | Source có public projection, graph/sections, reader, nguồn/resources, editorial review/publish; S12 báo 45 public PREVIEW, 17 Role/28 Skill ngày 18/10 | Exact IDs, content/outcomes/sources, public filtering và presentation | Không phải 45 SUPPORTED; có nguồn/câu hỏi không chứng minh đủ curriculum hay quyền gửi provider |
| **My Roadmap** | Clone/manual và SKILLS composition; Customize, save, title uniqueness, archive/restore, learning/review/notes/resources, shared progress; S10/S13/S17 có bounded technical evidence | Một personal document/owner, CAS/replay, refs, stable identity, Continue | Undo bản nháp không là durable undo mọi thay đổi đã lưu; chưa có Agent proposal/confirmed mutation lifecycle hoàn chỉnh |
| **CV/JD hiện tại** | Source UI gửi `useAi:false`; chọn/bỏ kỹ năng, catalog-only add, preview một SKILLS plan; server dựng lại composition/fingerprint. S10 báo flow 19/10 đã kiểm kỹ thuật | PDF local, JD public importer, extraction/aliases, source spans/context, priority, composition, support requests, save/recovery | Không phải “AI Agent đang hiểu CV”; không bắt base roadmap; không mastery/readiness score; unsupported không là bài học giả |
| **CV/JD AI backend** | Provider lane, consent/redaction/quota/fallback còn source; S08/S09 ghi provider thật trên synthetic data | Selected transport/policy primitives sau audit đúng purpose | UI hiện tại không dispatch lane này. S09 NOT QUALIFIED; current ENV/provider serving không được kiểm trong lượt tổng hợp |
| **Review/progress** | My Roadmap Questions và progress tự khai; formal retrieval/assessment có owners/purpose/policy riêng | Questions, resume, due-policy primitives khi semantics khớp | Tự xem đáp án/tick COMPLETED không là official verified mastery; không gắn LLM feedback vào official correct/incorrect |
| **Contextual AI learner** | S14 §21: legacy Unit assistance REJECT/SAFE-OFF; current `UnitAssistancePanel` chỉ dẫn đọc; Unit explanation controller/service đã bị xóa ở `ac435db` | Bài học về source support, exact context, fail-closed, rights và evaluation | Không có grounded Item Companion được qualified chỉ bằng bật ENV hoặc phục hồi file legacy |
| **Creator AI draft/rewrite** | Course còn guarded proposal/rewrite code và UI; S15 từng PARTIAL; S14 §21 giữ serving SAFE-OFF, không model retained | Proposal/review separation, selected-field guard, provenance, provider transport thuần | Không mặc định bật được dùng; không nhầm rewrite success cũ với final reliability PASS; không dùng GoalPack API cũ làm lane learner |
| **Practice Coach** | Checklist, single-call và `generateBoundedAgent()` diagnosis→hint còn source/module; có mock branch | Concepts hint levels, role/ownership, baseline workflow | Không là Agent có dynamic tool loop; chưa có comparative Agent value hoặc evidence mapping đầy đủ sang canonical Item |
| **Knowledge State** | Legacy `getCurrent()` cần active GoalPlan + requirement snapshot; deterministic claim/evidence policy | Nguyên tắc missingness, lineage, freshness, conflict | Không phải learner model tự hoạt động cho mọi Roadmap Item; không khôi phục Goal/Pack để có Companion |
| **Search/retrieval** | Catalog search/mapping deterministic và public discovery có source; S14 S3 KEEP_DETERMINISTIC, S4 semantic DEFER | Search theo ID/title/alias, filters, links/resources | RAG/vector/hybrid không là sẵn có toàn sản phẩm hoặc dependency phải thêm |
| **Memory/Agents** | Notes/cursor/progress đã có; chưa thấy end-to-end learner conversation/confirmed long-term AI memory hoặc Companion/Designer task loops | Context người dùng chọn trong phiên; notes/resume có chủ sở hữu | Có notes không đồng nghĩa đã có memory policy; không có Agent chỉ vì có tool name/strategy/model |

Source đối chiếu chính: [roadmap contract/projection](../packages/types/src/roadmap.ts), [Course owner](../services/course-service/src/roadmap/roadmap.service.ts), [personal owner](../services/learning-service/src/roadmap/personal-roadmap.service.ts), [command/replay](../services/learning-service/src/roadmap/personal-roadmap-command.ts), [SKILLS composition](../packages/types/src/career-skill-composition.ts), [Intelligence UI](../apps/web-client/src/components/roadmap/personal/personal-roadmap-intelligence.tsx), [career service](../services/learning-service/src/career-intelligence/career-intelligence.service.ts), [Practice Coach](../services/learning-service/src/coach/practice-coach.service.ts), [Knowledge State](../services/learning-service/src/foundation/knowledge-state.service.ts), [draft service](../services/course-service/src/draft-assistance/draft-assistance.service.ts), [Unit fallback UI](../apps/web-client/src/components/learning/unit-assistance-panel.tsx).

### 4.2 Những thay đổi mới nhất không được bỏ qua

**CV/JD ngày 19/10 khác proposal 16/10:** learner chọn kỹ năng → server lấy **toàn bộ phần công khai của Skill roadmap phù hợp**, kể cả khi đi vào qua Item có Skill roadmap tương ứng; gộp canonical IDs, giữ provenance nhiều nguồn, NICE vẫn optional nhưng không bị bỏ khỏi composition. Không tự cắt basic/advanced theo CV hoặc suy learner đã biết. Thêm Item mới bằng catalog picker; unsupported/ambiguous là kết quả thiếu cần xử lý, không tạo một Node học rồi giả completion. Existing clone/manual và dữ liệu lịch sử vẫn theo owner contracts. (S10; source composition/UI.)

**Snapshot không đồng nhất:** source corpus đọc mới trong lượt này có **70 Roadmap = 45 PREVIEW + 25 DRAFT, 142 Items**, 142 Items có review questions, **0 có trường `content.practice`**. Đây là đếm cấu trúc [file corpus](../data/generated/CANONICAL-CORPUS.json), không runtime/publication hoặc semantic review. Không suy không có practical tasks ở mọi owner. S12 từng ghi tổng 139/public 102 Items; S10 ghi catalog revision 47/PUBLISHED. Những số đó là checkpoint lịch sử, không ghi đè source mới hoặc chứng minh public hiện có 142 Items.

**Fresh runtime trong lượt tổng hợp:** chỉ probe GET public catalog qua Kong; nhận **HTTP 502**. Không restart services, login, seed hoặc chỉnh runtime để viết proposal. Chưa xác minh publication live mới; lỗi này không là kết luận hệ thống mất dữ liệu hoặc lý do mở task sửa backend.

**Quality AI CV/JD:** S09 ghi diagnostic v2 cùng 80 ca: deterministic strict mapping precision/recall **11,81%/26,32%**, AI+fallback **10,62%/21,05%**; scope **0/17**; AI có 65 provider-used, 14 fallback và 1 ca không chấm được. Đây là snapshot catalog/model/policy cũ, không benchmark mới của SKILLS flow; không gộp với v1 hoặc chuyển thành chất lượng catalog hiện nay. Nó đủ phản biện việc mặc định bật AI, chưa đủ kết luận AI luôn vô ích. (S08–S10.)

**Technical acceptance mới nhất:** S10 báo đã chạy CV/JD 9/9 và selected core journeys, đồng thời còn một historical holdout test lỗi vì snapshot cũ 20 Roadmap/78 Item không khớp corpus mở rộng. Không viết lại hash/gold để tạo PASS, không gọi toàn suite/CI deployment-ready. Đó là hạn chế được báo cáo, chưa tái chạy hoặc sửa trong lượt này.

## 5. Phân loại bản chất AI thống nhất

| Loại | Tiêu chí áp dụng | Ví dụ NexEdu |
|---|---|---|
| **Deterministic Feature (D)** | Rule/query/code xác định dữ liệu và bước xử lý; không cần LLM suy luận ngôn ngữ | SKILLS composition, dedup IDs, permissions, progress, due queue, confirm/apply/replay |
| **AI Feature (F)** | Một nhiệm vụ ngôn ngữ hẹp với context/output được kiểm soát | Giải thích một Item, diễn đạt lại một field, recap |
| **AI Workflow (W)** | App quy định thứ tự/nhánh/retry/confirmation, có thể chứa nhiều AI calls/tools và nhiều lượt hội thoại | Extract → review → map; retrieve → explain; bài → hint → feedback; generate → verify |
| **AI Agent (A)** | Nhận mục tiêu hữu hạn; model chọn action/tool theo observations, đổi hướng, hỏi lại hoặc dừng; có task state riêng | Tìm alternative khi plan không phù hợp; đổi từ bài luyện sang kiểm nền tảng từ câu trả lời |

Multi-Agent là tổ hợp từ hai Agent có vòng xử lý/trạng thái riêng, không là một loại thứ năm để đổi nhãn mọi workflow. Hai model calls/personas, RAG, memory, scheduler, tool calling hoặc **có quyền thực hiện Action sau confirmation** đều chưa đủ để gọi Agent. D/F/W/A là cơ chế, không là cấp chất lượng; Agent vẫn có thể kém workflow. (S02 §4/§6, S03 §2; [nguồn nguyên tắc](https://www.anthropic.com/engineering/building-effective-agents).)

Một capability có nhiều phần: model **đề xuất**, code **kiểm tra/quyết định quyền**, learner **duyệt thay đổi**, owner **thực thi**. Phân loại theo phần đang xét, không dán nhãn Agent cho cả màn hình có một tính năng AI.

## 6. Danh mục ý tưởng đã hợp nhất

### 6.1 Learner capabilities: đủ 12 capability của Vision và các phần mới hiện hữu

Mã **U** là nhóm ý tưởng sau hợp nhất, không là work package hay API. C01–C12 trong cột nguồn thuộc **Vision S02**, khác số C của M5.

| ID / ý tưởng và nguồn | Vấn đề, chức năng và đầu ra có giá trị | Bản chất tối thiểu / hiện trạng | Hướng lựa chọn |
|---|---|---|---|
| **U01 Contextual Mentor / AI Learning Help** — S01 R8; S02 C01; S14 C07/C08; H03 | Learner hỏi vì sao/so sánh/ví dụ tại Item; nhận answer có claim-source links và giới hạn, thay vì tự tìm rời rạc | F; thêm retrieval/verification cố định là W. Legacy Unit trial không đạt; grounded Item help chưa qualified | **BUILD hẹp** trên nguồn được review; không phục hồi global paid-content chatbot |
| **U02 Teach-back / Misconception Coach** — S02 C02; S03 S2 | Learner tự giải thích; AI chỉ ra chi tiết có thể nhầm, hỏi phân biệt/counterexample; đầu ra là feedback và phép thử tiếp | W đủ cho một hoạt động; A chỉ ở chọn/đổi hoạt động. Chưa có integrated capability qualified | **BUILD** sau grounded help; giả thuyết không trở thành nhãn năng lực |
| **U03 Transfer/Debugging Practice** — S02 C03; S04 Designer; H03; H06 | Không vận dụng được kiến thức; chọn bài/tình huống đã duyệt, hints tăng dần, feedback; learner tự làm và biết điểm còn vướng | W trước; A khi chuyển bài/prerequisite theo kết quả. Historical coach không là nền task bank hoàn chỉnh | **BUILD giới hạn theo bài/rubric thật**, không engine chấm code |
| **U04 Return/Review/Memory** — S02 C04; S03 S3 | Quay lại đúng chỗ, ôn điều cần nhớ; cursor/due queue + recap + note/review intent có thể sửa/xóa | D cho resume/schedule/store; F/W cho recap; A cho buổi ôn thích ứng. Notes/Review có, AI continuity chưa đủ | **REUSE + BUILD phần thiếu**, memory xuyên phiên opt-in, không Memory Agent |
| **U05 Goal-to-Plan / Personal Roadmap Planner** — S01 R9; S02 C05/A1; S03 S4–5 | Mục tiêu/thời gian thay đổi; alternatives → exact diff → learner sửa/duyệt → apply/readback/undo; giảm tự tìm và sửa từng mục | W khi yêu cầu rõ; A khi cần chọn bước tìm/hỏi/sửa động. Personal CRUD/composition có, Agent proposal chưa hoàn chỉnh | **MERGE trong Companion**, workflow baseline trước Agent |
| **U06 CV-to-Knowledge Mapping** — S02 C06; S06–S10 | Đọc CV/text/PDF, giữ span/context/claims và chọn kỹ năng trong catalog; đầu ra là kỹ năng learner chọn, không inferred mastery | Hiện D extraction/composition; optional LLM extraction là F trong W ở backend thử nghiệm | **REUSE luồng hiện tại**; không xây CV Agent, không tự bật provider |
| **U07 JD/CV Gap Explorer** — S02 C07; S06–S10 | Phân biệt JD requirement, CV mention, missing/unknown và điều muốn học; đầu ra là nhu cầu được rà soát và coverage limits | D comparison + F/W diễn giải nếu qualified. Chưa có evidence gap-to-ability/readiness engine | **MERGE với U06/U13**; không gọi thiếu mention là thiếu năng lực |
| **U08 Interview/Knowledge Coach** — S02 C08; S03 S6 | Diễn tập phỏng vấn text, câu hỏi/rubric, feedback và link về Item cần ôn; giá trị là luyện lập luận | W; chưa có qualified end-to-end flow trong source được kiểm | **DEFER mở rộng**, không ATS/hiring score, không dependency Companion |
| **U09 Cross-roadmap/Stack Bridge** — S02 C09; S03 S4 | Đổi stack mà chưa biết kiến thức dùng lại; đối chiếu shared Items/level và khác biệt, trả phần liên quan và lựa chọn bổ sung | D mapping + F/W explanation; A dùng kết quả khi replan động | **MERGE U05**, không Bridge Agent hoặc tự bỏ nền tảng từ tick/CV |
| **U10 Learning Troubleshooter** — S02 C10 | Snippet/log khó hiểu; giảm dữ liệu nhạy cảm, nêu hypotheses và việc learner tự kiểm, nối về khái niệm | W hẹp; A nằm ở điều phối nhiều hoạt động theo observations. Chưa integrated qualified | **DEFER tới sau U02/U03**, không shell/repo/autonomous repair |
| **U11 Knowledge Change Brief** — S02 C11; S03 SX | Cần hiểu tác động thay đổi phiên bản; watch/filter + source/date/version + summary, không tự đổi học liệu | D ingestion/filter + W synthesis; chưa phải năng lực theo dõi cá nhân được qualified | **DEFER**, chỉ khi freshness là nhu cầu cụ thể; không mass-news inference |
| **U12 Multi-perspective Design Rehearsal** — S02 C12; S04 | Learner tập giải thích trade-offs security/reliability/performance; rubric và phản biện giúp tìm điều chưa xét | W với nhiều góc nhìn; A/Multi-Agent chỉ khi mỗi nhánh thực sự phải tự tra cứu độc lập | **DEFER mở rộng/nghiên cứu**, không tạo một Agent theo mỗi perspective |
| **U13 Skills-to-My-Roadmap Composition** — S10; source `career-skill-composition` | Tổng hợp nhiều kỹ năng thành một plan đủ canonical content công khai; dedup IDs, provenance, preview/save; không phải tự ghép nhiều catalog | **D đã có**; source/UI dùng SKILLS. Không cần LLM hoặc Agent để làm việc này | **REUSE làm baseline và đích Actions**, không xây AI Roadmap Engine |
| **U14 Unsupported Skill → Support Request** — S06/S10/S11 | Không có nội dung phù hợp; nêu rõ thiếu, chọn catalog cụ thể nếu ambiguous, gửi request có thể theo dõi; không học nội dung giả | **D đã có**; request/Admin triage có scope/receipt/revision. Luồng mới không sinh learning node cho unsupported | **REUSE**, quyết định biên tập/publish vẫn ngoài AI |

### 6.2 Creator, chất lượng nội dung, search và vận hành

Các ý tưởng này được kiểm kê đầy đủ để PO thấy chi phí cơ hội; không vì xuất hiện trong inventory mà được đưa hết vào phạm vi sản phẩm đề xuất.

| ID / ý tưởng và nguồn | Người dùng/vấn đề → chức năng → đầu ra/giá trị | Phân loại và hiện trạng | Hướng lựa chọn |
|---|---|---|---|
| **U15 Grounded Content Draft/Examples** — S14 C01; S15; H03 | Creator cần nháp summary/mental model/examples/counterexamples/misconceptions/trade-offs/verification cues → proposal có nguồn, review rồi apply DRAFT | F trong W; source legacy foundation có, trials PARTIAL/REJECT/SAFE-OFF; không qualification trên canonical Items | **DEFER promotion**; reuse guards/transport khi có scope riêng; không coi bootstrap development là authoring Agent đã ship |
| **U16 Selected-field Rewrite/Summary** — S14 C02, §20–21 | Creator chỉnh diễn đạt với ít thay đổi → diff đúng field, giữ field khác, giảm công sửa nếu đo được | Rewrite F + W review; final serving SAFE-OFF. Rewrite và summary generation có final dispositions khác nhau | **REUSE foundation, DEFER release**; không hứa tiết kiệm thời gian từ một success cũ |
| **U17 Source Research/Digest** — S14 C03/C21; H03 | Creator có nhiều nguồn/mâu thuẫn → đọc nguồn được chọn, trả findings/citations/gaps; investigation động có thể tự chọn nguồn tiếp | Fixed digest W; adaptive investigation A giả thuyết. M5 digest REJECT, không live browsing mặc định | **DEFER ngoài learner core**, không tách Researcher chỉ để tạo summary |
| **U18 Course Composer/Outline/Command Bar** — H03; S14 C04 | Creator tổ chức video/text thành outline/outcomes/lesson mapping → structured draft, missing-content flags | F/W; chưa có value đủ so manual/templates; không cần Agent nếu chuỗi cố định | **DROP khỏi active AI scope**, không hồi sinh Course-first hoặc outline engine |
| **U19 Assessment Engineering/Quality Lifecycle** — H01/H03; S14 C05 | Author chuẩn bị blueprint/items/keys/rationale/coverage → draft được review; ý tưởng cũ còn theo dõi dấu hiệu câu sai/mơ hồ sau sử dụng, báo attempts bị ảnh hưởng và đề xuất correction/regrade cho owner | F/W cho draft/flags; A chỉ cho investigation mở. Không tự grade/publish/regrade; chưa qualified | **DEFER scope riêng**, tách hoàn toàn khỏi bài TRAINING của U03/Designer và khỏi approval chính thức |
| **U20 Transcript/Caption/Chapter Assistant** — H03; ADR-009/010 | Creator/learner cần accessibility và media context thật → transcript verbatim có provenance, corrected captions/chapter proposals | ASR là F theo nghĩa inference; orchestration/review W, không Agent. Có media/context substrate, chưa xác minh provider operation mới | **REUSE substrate khi đúng nhu cầu media**, không dependency cho Item text help; metadata fallback không là transcript |
| **U21 Public Search/Reference Finder** — S14 C09/C11; S01/S11 | Learner tìm đúng Item/tài nguyên → results đúng quyền, links trực tiếp; giảm tìm kiếm trước khi dùng AI | D baseline đang có; không cần inference cho mọi query | **REUSE/MERGE một discovery**, không second AI catalog |
| **U22 Semantic/Hybrid Search, Expansion/Rerank** — S14 C09/C10/S4 | Query paraphrase/tiếng Việt chưa tìm đúng → cải thiện relevance sau phân tích lỗi baseline | F trong W, không Agent; S4 DEFER/OFF; chưa có accepted semantic foundation toàn app | **DEFER theo error buckets**, không mặc định vector/graph database |
| **U23 Curriculum Alignment/Duplicate/Stale Review** — H03; S14 C19 | Admin/editor cần biết thiếu outcome, gần trùng, nguồn cũ → flags/diff/gap report có căn cứ, họ quyết định sửa | D URL/hash/date/refs trước; F/W semantic flags; A chỉ khi investigation động có lợi. Chưa broad AI reviewer qualified | **REUSE kiểm xác định, DEFER AI**, không auto-merge/delete/publish |
| **U24 Admin Support Case Summary** — S14 C17/C18 | Operator đọc case dài → redacted summary/evidence và suggestion; giảm handoff nếu không mất thông tin quan trọng | F trong W, không Agent; M5 S6 private/free-tier REJECT. Triage nghiệp vụ D có sẵn | **REUSE manual triage, DEFER AI theo privacy/value**, không tự close/ban/dispute/refund |
| **U25 Community/Q&A Summary/Draft Reply** — H03; S14 C15 | Creator đọc/reply lặp → tóm chủ đề, gợi ý trả lời có review | F/W; chưa gain so read/filter/search, Community không active pillar | **DROP khỏi chương trình AI hiện tại**; không auto-send hoặc xóa lịch sử/nghĩa vụ cũ |
| **U26 Tech News Enrichment/Dedup/Trend** — S14 C16; S01 §8 | Tìm tin/thay đổi liên quan → ingestion/dedup/filter, brief tùy nhu cầu | D đủ baseline; mass model enrichment chưa justified | **DROP mass AI/trend expansion**; U11 là brief hẹp có điều kiện, không feed mới |
| **U27 Thumbnail/Course Visual Generation** — S14 C06 | Creator cần ảnh minh họa → asset được review rights/quality | F, không Agent; chưa value/cost/rights evidence | **DROP khỏi ưu tiên AI**, không chặn hành trình học |
| **U28 Incident Investigation/Recovery Proposal** — H01–H04; S14 C22 | Ops điều tra enrollment/certificate/state mismatch → causal hypotheses/evidence, blast radius và recovery proposal | Summary W, investigation có thể A; multi-role là nghiên cứu. Không agentic qualification hiện tại | **DEFER ngoài learner product**, không cho learner Agent chạy money/replay/certificate commands |
| **U29 Progress/Gap/Next-action/Grading Authority** — S14 C12/C14; ADR-008/014/015 | Người học cần biết trạng thái; owners đọc evidence/policy → quyết định có lineage và explanation | D; prose explanation có thể F. Legacy claim projection không phủ mọi canonical Item | **REUSE đúng semantics**, DROP AI inference thay authority; không reintroduce mastery engine |

### 6.3 Crosswalk để không thất lạc 22 candidates của M5

| M5 candidate | Nhóm thống nhất | Xử lý trùng/tên cũ |
|---|---|---|
| C01 draft; C02 rewrite; C03 source digest | U15/U16/U17 | Cùng authoring proposal boundary, không ba Agent |
| C04 outline; C05 assessment; C06 thumbnail | U18/U19/U27 | Ba use case độc lập, không tự chuyển sang “future Agent” khi thiếu value |
| C07 public Unit Q&A; C08 global/paid assistant | U01 | Giữ ý tưởng help, bỏ scope global/paid mặc định; không kế thừa legacy Unit identity làm canonical Item |
| C09 semantic search; C10 expansion/rerank; C11 reference finder | U21/U22 | Một discovery baseline; augmentation có điều kiện, không ba catalog |
| C12 coverage/next action; C14 retrieval/grading | U29 | Policy/authority deterministic; AI chỉ giải thích khi đủ context |
| C13 historical `BOUNDED_AGENT` coach | U03 | Hai bước cố định, không Agent sẵn có |
| C15 community; C16 news; C17 support; C18 moderation | U25/U26/U24 | Không auto reply/ban/dispute; summary không đồng nghĩa quyền xử lý case |
| C19 content maintenance; C20 learning assistance | U23; U01–U05/U10 | Maintenance khác learning; C20 hội tụ thành Companion đề xuất |
| C21 Creator Investigation; C22 Admin/Ops Triage | U17/U28 | Agent hypotheses khác đối tượng phục vụ; không tranh slot thứ hai của learner |

## 7. Inventory Agent và loại bỏ chồng chéo vai

| Tên/alias từng đề xuất — nguồn | Nhiệm vụ và tự chủ thực sự | Quyết định hợp nhất |
|---|---|---|
| **Personal Learning Companion / adaptive Learning Assistance / Goal-oriented Companion** — S02–05, S14 C20 | Giữ mục tiêu phiên, chọn hỏi/đọc/giải thích/luyện/replan từ observations; đầu ra là hoạt động đã thử, recap/next action hoặc plan diff đúng | **Một Agent khuyến nghị**, không chatbot toàn quyền |
| **Personal Roadmap Agent / Planner / Navigator / A1** — S01 R9, S02–04, H07 | Tìm alternative/constraint, thử và sửa đề xuất, trình xác nhận khi plan/ràng buộc đổi | **Navigator mode của Companion**; yêu cầu rõ vẫn W |
| **Coach / Teach-back / Transfer-Debugging / A2** — S02–04, H07 | Chọn câu phân biệt/prerequisite/bài/hint, đổi hoạt động từ phản hồi learner | **Coach mode của Companion**; một bài/feedback đơn lẻ vẫn W |
| **Researcher / Source-Version Researcher** — S02–04, H07 | Tìm/đối chiếu thêm căn cứ khi thiếu hoặc mâu thuẫn, quyết định tìm tiếp/hỏi/dừng | **Researcher mode**, tools đọc hẹp; chưa đáng tách riêng |
| **Practice Designer** — S04, S05 | Nhận brief luyện, tự tìm/loại/so sánh bài/biến thể đã duyệt, trả gói đề–hints–rubric–nguồn/giới hạn | **Ứng viên thứ hai conditional**; workflow chuẩn bị bài trước |
| **Career Advisor / CV Agent / Interview Coach** — S02–04 | Extraction/mapping/interview chủ yếu có workflow rõ; phần lập/đổi kế hoạch đã thuộc Navigator | **Không Agent riêng**; dùng workflows độc lập, handoff learner chọn |
| **Memory / Review / Return Agent** — S02–04 | Store/schedule/resume xác định; chỉ điều phối ôn thích ứng mới động | **Không Agent riêng**; D/F/W + Coach mode |
| **Contextual Mentor / Q&A Assistant** — S01/S02, S14 | Giải thích câu hỏi/context hẹp; không cần vòng mục tiêu mở | **Feature/Workflow dùng trực tiếp**, không Agent thứ hai |
| **Verifier / Critic / Reviewer** — S04, H01–03 | Review output hoặc tìm phản chứng; task cố định là W, investigation mở có thể A | **Không quality authority hoặc Agent bắt buộc**; validators/eval độc lập và editorial review giữ vai riêng |
| **Assessment Engineering / Author Agent** — H01 §6.1 | Blueprint/outcome/context, tạo/sửa draft items theo phản biện | **Không trong learner architecture**; U19 là draft-only nếu mở riêng |
| **Quality Challenger / Quality Agent** — H01 §6.2 | Tìm ambiguity/factuality/leak/alignment, counterexample, yêu cầu revision | **Không chọn**, không kế thừa quyền AI accept/reject thành official approval |
| **Incident Investigator / Reliability Investigator** — H01 §6.3, H02 | Nhận signal, severity/blast radius, chọn evidence, cập nhật causal hypotheses, handoff recovery | **Ngoài learner scope**, U28 có giá trị nghiên cứu riêng |
| **Recovery Coordinator** — H01 §6.4 | So sánh retry/compensate/freeze/regrade/escalate theo preconditions; bản cũ còn đề xuất gọi low-risk action được policy cho phép | **Không chọn**, không kế thừa low-risk execution thành quyền learner AI; domain policy/approval quyết định quyền thực hiện |
| **Independent Verifier** — H01 §6.5 | Kiểm assessment trước publish và end-state/side effects sau recovery; đề nghị mở lại incident | **Không chọn**, có chồng quality review với Challenger; AI verdict không thay oracle/publish/grading |
| **Incident coordinator + domain investigators + Challenger** — H02/H03 | Phân nhánh evidence và tìm phản chứng độc lập, tổng hợp diagnosis | **Không chọn hệ nhiều vai**, khác learner objective và thường vượt trần hai |
| **Creator Investigation** — S14 C21 | Đổi hướng research theo nguồn hỏng/mâu thuẫn, trả evidence-gap report | **DEFER ngoài learner scope**, không sở hữu editorial publish |
| **Admin/Ops Triage** — S14 C22 | Chọn owner/evidence tiếp theo từ diagnostic observations | **DEFER ngoài learner scope**, không financial/credential/remediation authority |
| **Simulator / Recovery Executor / Oracle** — H02/H03 | Dry-run, command được duyệt, kiểm invariant có expected state | **D không mặc nhiên là Agent**, không thêm tên Agent cho tool |
| **Historical Practice Coach `BOUNDED_AGENT`** — H06, S14 C13 | Diagnosis → hint cố định, mock fallback | **W**, không tính là một Agent đã ship |

**Ba sự hợp nhất quan trọng:** Planner–Coach–Researcher cùng cần mục tiêu/khó khăn/thời gian nên giữ một đầu điều phối; CV/JD không tạo mục tiêu học hoặc mastery thứ hai; chuẩn bị bài và hướng dẫn learner là hai nhiệm vụ phân biệt nhưng chưa nhất thiết hai Agent. Names/personas có thể chuyên hóa cách xử lý mà không cần independent agent loops.

## 8. AI Actions: từ lời tư vấn đến đầu ra dùng được

### 8.1 Nguyên tắc

AI Action là **hành động hữu ích trong sản phẩm**, không phải synonym của Agent hoặc endpoint. Một workflow có thể tạo/lưu proposal hoặc thực hiện lệnh sau xác nhận. Danh mục dưới đây thống nhất S02/S03/S06 với action pattern H03: **intent → scoped context → proposal/validation → review → owner action → kiểm kết quả**; không adopt API/database design cũ.

Ký hiệu quyền: **R** đọc/chuẩn bị trong scope; **S** tương tác/working state trong phiên learner đã giao; **C** thay đổi bền vững phải có yêu cầu/xác nhận đúng nội dung; **X** không thuộc quyền learner AI.

| ID / Action và nguồn | Đầu ra cụ thể | Ai chọn, ai giữ quyền / trạng thái |
|---|---|---|
| **AC01 Đọc Item/plan/context** — S02/S03 | Exact IDs, nội dung/nguồn và dữ liệu learner cho phép; phần thiếu/cũ rõ | R; workflow hoặc Companion chọn. Context APIs có thể reuse; assistant bundle mới chưa hoàn chỉnh |
| **AC02 Search/resolve nguồn và tài nguyên truy cập được** — S02/S03/S14 | Candidates đúng public/access scope, source/version/locator và lý do phù hợp | R; code kiểm quyền; model không mở rộng quyền hoặc đọc paid body vì có mapping |
| **AC03 Import PDF/JD, extract/review skill** — S06/S10 | Văn bản chọn để xử lý, skills/spans/priority/uncertainty để learner chọn | R cho xử lý trong task; D hiện có. Gửi API và gửi external provider là hai boundary/consent khác nhau |
| **AC04 Compose/preview My Roadmap theo kỹ năng** — S10 | Một plan preview với toàn nội dung Skill phù hợp, IDs gộp và thiếu coverage | R; D đã có. Không tự suy mastery hoặc cắt curriculum từ CV |
| **AC05 Hỏi làm rõ/teach-back/câu phân biệt** — S02 | Câu hỏi đúng mục tiêu, trạng thái chờ learner, giả thuyết có thể bác bỏ | S; Coach chọn khi được giao task; không giả learner answer hoặc submit assessment |
| **AC06 Explain/compare/counterexample** — S02/S03 | Explanation có căn cứ và giới hạn | S/F hoặc W; chưa qualified cho canonical Item; thiếu nguồn thì abstain/manual read |
| **AC07 Chọn/chuẩn bị/trình bài và hint** — S02/S04 | Training activity/gói luyện, progressive hints và feedback formative | S; Companion chọn lúc dùng; workflow/Designer chỉ chuẩn bị. Không lấy formal keys hoặc sinh rồi tự certify |
| **AC08 Đề nghị kiểm tra snippet/log** — S02 C10 | Hypothesis, điều kiện cần kiểm và Item liên quan | S; learner tự làm và trả kết quả. Không execution/shell/repo access |
| **AC09 Prepare/validate plan diff** — S01 R9/S03 | Exact thay đổi/add/remove/order/group/options, lý do, alternatives và warnings | R; W/A đề xuất; code kiểm IDs/owner/structure; chưa mutate plan |
| **AC10 Review/edit/confirm/reject diff** — S03 | Quyết định đúng bản thay đổi learner nhìn thấy | C do learner; Agent không tự approve. Payload/plan đổi thì confirmation cũ hết giá trị |
| **AC11 Apply confirmed change/create/save** — S03/S10 | Owner ghi đúng thay đổi, có ACK/receipt/readback | C; owner thực thi. Existing save/create không đồng nghĩa exact AI proposal authorization đã hoàn tất |
| **AC12 Replay/readback/recovery/undo** — S01/S03/S17 | Biết lệnh trước đã commit hay chưa, retry không duplicate; reverse change không xóa history | D; learner yêu cầu undo, owner kiểm current state. Durable Agent undo chưa được suy từ draft Undo |
| **AC13 Recap/next action/bridge** — S02 | Việc đã thử, mức hint, điều chưa rõ, một lựa chọn học tiếp | S; F/W, Agent chỉ chọn theo quan sát; không claim “đã thành thạo” |
| **AC14 Lưu/sửa/xóa note/goal/preference/review intent** — S02/S03 | Memory cá nhân learner đọc/sửa/xóa được, đúng phần đã duyệt | C; owner. Notes có, confirmed AI memory/lineage/retention vẫn cần scope; không tự lưu inferred weakness |
| **AC15 Nhắc/chuẩn bị buổi ôn** — S02 C04 | Due queue hoặc recap/session draft opt-in | D schedule; background AI preparation là mở rộng riêng. Không tự apply plan hoặc giả lập bài làm |
| **AC16 Request unsupported skill/Admin triage** — S10/S11 | Request/status/resolution references rõ, không hứa lịch cung cấp | C theo thao tác learner/Admin; D hiện có. AI không tự resolve/publish/thay plan |
| **AC17 Rewrite/draft/source-gap proposal** — S14/S15/H03 | Creator draft/diff/evidence-gap report để review | C chỉ explicit apply DRAFT; release generative đang defer/safe-off theo scope. Publish là owner command riêng, không AI Action được cấp tự do |
| **AC18 Incident diagnosis/recovery proposal** — H01–03 | Evidence, hypotheses/uncertainty, blast radius và proposed remediation class | R/proposal trong nghiên cứu riêng; **X** cho learner Companion. Không raw DB/SQL hoặc replay money |
| **AC19 Stop/cancel/abstain/fallback** — S02/S03 | Task dừng đúng lúc, trả phần có căn cứ/manual path, state applied/not-applied trung thực | D guard + A chọn dừng. Cancel sau owner commit không giả rollback |

**Luôn X đối với learner AI:** chấm chính thức/ghi mastery, tự tick completion/skip, làm/nộp assessment hộ, cấp certificate, payment/refund/payout/entitlement, role/credential changes, canonical publication, tự đổi formal retrieval policy. Những thao tác nghiệp vụ hợp lệ tiếp tục qua người dùng/owner hiện hữu, không lách bằng generic write tool. (S01; ADR-006/007/008/009/014/015.)

### 8.2 Bốn loại dữ liệu không được trộn

| Loại | Ví dụ | Cách dùng |
|---|---|---|
| Canonical knowledge | Item/content/outcomes/sources | Course là owner; resolve theo public/access/source policy, không tự sửa bởi AI |
| User-declared context | CV, mục tiêu, thời gian, notes, tick progress | Cá nhân hóa có điều kiện; không proof. Learner có quyền sửa lựa chọn |
| AI formative observation | “Có thể nhầm isolation”, feedback phỏng vấn | Giả thuyết có context/thời điểm/mức hỗ trợ; có thể sai; không official state |
| Official evidence | Assessment/review result đủ eligibility/lineage | Deterministic owners quyết định; chỉ dùng khi mapping/version đúng; missing vẫn missing |

Quyền đọc nguồn không tự cấp quyền external processing; provenance không là blanket license/training consent. Caption/transcript phải giữ bản chất/provenance, không biến metadata fallback thành lời nói trong video. Áp dụng [ADR-010](decisions/ADR-010-lesson-ai-context-boundary.md), [ADR-014](decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-015](decisions/ADR-015-unified-claim-level-knowledge-state.md), [ADR-018](decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md).

## 9. Những hành trình nối liền chức năng

Các phần “đề xuất” dưới đây là scenario thiết kế, không human study hoặc runtime PASS mới. Mỗi entry vẫn dùng cùng reader/resources/review/progress/composer.

### J1 — Từ Roadmap chuẩn đến học và tự ôn

**Đã có:** learner chọn Role/Skill, mở Item, đọc content/free resources, tự chọn thứ tự, theo dõi thành My Roadmap nếu muốn, lưu progress/note và resume. Questions hiện hữu phục vụ tự ôn, không chấm mastery.

**Bổ sung đề xuất:** tại Item, “Giải thích chỗ này” gọi U01/AC06 trực tiếp; không mở Agent task chỉ để paraphrase. Nếu learner muốn thử hiểu, U02 hỏi teach-back rồi đưa feedback/counterexample. Kết quả: câu trả lời có nguồn và một phép thử cụ thể; core vẫn hoạt động khi AI tắt. (S01/S02/S10/S17.)

### J2 — CV/JD hoặc kỹ năng → một My Roadmap cá nhân

**Đã có theo S10:** PDF đọc local/text/JD public URL → đồng ý gửi phần văn bản đã chọn tới NexEdu → deterministic extraction → chọn/bỏ kỹ năng, xem CV/JD context và MUST/NICE → chọn catalog cụ thể nếu cần → preview SKILLS tổng hợp → xem thiếu coverage → lưu → học/Review/Customize/Resume. Không cần chọn base, raw CV không là nội dung plan; nếu không có canonical Item thì không Save một plan rỗng/giả. Unsupported có thể gửi request riêng.

**Ví dụ có evidence kỹ thuật tại S10:** SQL 7 Items + MySQL 3 Items → 9 canonical Items duy nhất; đây là count của catalog lúc test, không con số cố định cho mọi lần sau. Value nằm ở reuse/dedup và plan học được, không chứng minh hiểu mọi JD.

**Bổ sung đề xuất:** U07 giải thích phần chưa rõ khi đã đủ quyền/quality, U05 tiếp nhận yêu cầu đổi kế hoạch sau này. Không thêm Career Agent, không bật lại provider chỉ vì tên route có “intelligence”. Nếu muốn lọc/tỉa plan theo thời gian, phải là diff learner chọn; không làm âm thầm trong bước SKILLS composition hiện hữu.

### J3 — Đang vướng → hiểu → thử → next action

Learner hỏi trong Item về atomicity/isolation → U01 giải thích có nguồn → learner chọn teach-back → câu trả lời gợi khả năng nhầm → Companion có thể hỏi câu phân biệt, dùng counterexample, đọc prerequisite hoặc chuyển bài đã duyệt → learner tự làm → feedback → recap/mục ôn đề nghị lưu.

**Điểm Agent:** chọn bước tiếp từ câu trả lời vừa có, không chạy cùng chuỗi với mọi learner. **Workflow baseline:** một teach-back hoặc hint ladder đã đủ thì dùng workflow. **Đầu ra:** việc đã thử, mức trợ giúp, điều còn chưa rõ và bước tiếp; không ghi mastery/progress tự động. Thiếu task/rubric thì báo thiếu và quay về content, không tự sinh một bài “đạt chuẩn”. (S02 C01–C03/A2, S04.)

### J4 — Quay lại sau gián đoạn hoặc đổi lịch

Continue đưa về cursor/Item hiện tại (**đã có**). Learner giao “ôn lại 15 phút” → workflow đọc notes/context được phép, AI recap nếu cần → Coach chọn hoạt động theo phản hồi (**đề xuất**). Nếu learner nói “tuần này chỉ còn hai giờ”, Navigator đọc current plan, hỏi điều còn thiếu, tìm alternatives, đưa diff và warnings → learner sửa/duyệt → owner apply/readback, giữ lịch sử.

Lịch ôn/resume không cần Agent. Memory xuyên phiên không bắt buộc để làm task một phiên; chỉ lưu phần learner duyệt. Không tự cắt basic/advanced, xóa shared progress hoặc áp dụng plan lúc learner chưa thấy diff. (S01 R9; S02 C04/C05; S03.)

### J5 — Bài cần chuẩn bị kỹ hoặc câu hỏi nhiều góc nhìn

Learner cần tình huống khác, tránh bài đã xem và prerequisite chưa học. Companion gọi **workflow chuẩn bị bài** trước; nếu sau này Designer được duyệt, giao brief tối thiểu để nó tự so sánh/loại candidates, trả gói hoặc phần thiếu. Companion kiểm với mục tiêu hiện tại rồi quyết định trình bài/hints và nhận câu trả lời.

Khi đổi stack/diễn tập thiết kế, U09/U12 trả mapping/trade-offs và nguồn; không tách Agent theo từng góc nhìn. Designer không thay Researcher cho mọi câu hỏi và không tạo bài mới ngoài phạm vi đã thẩm định. Nếu gói về muộn hoặc mục tiêu đổi, bỏ/hủy gói cũ; bài có thể chuẩn bị song song chỉ khi learner có việc độc lập để tiếp tục. (S02/S04/S05.)

### J6 — Nội dung chưa hỗ trợ → feedback cho nền nội dung

Learner thấy unsupported/ambiguous → chọn catalog hoặc gửi support request → Admin triage, editorial quyết định có bổ sung Item/resource không → review/publish qua owner workflow hiện hữu → learner có thể chọn nội dung phù hợp. AI có thể đề xuất source-gap summary trong tương lai nhưng không tự resolve request, publish hoặc sửa plan người dùng. Hành trình này tạo vòng cải thiện content có kiểm soát, không dùng generation che khoảng thiếu coverage. (S10/S11; U14/U23/U24.)

## 10. So sánh 0, 1 và tối đa 2 Agent

| Cấu hình | Giá trị/điểm phù hợp | Chi phí/rủi ro | Kết luận |
|---|---|---|---|
| **0 Agent: D + AI Features/Workflows** | Đủ luồng SKILLS, Q&A, teach-back hẹp, chọn bài, recap, interview text và một plan draft có xác nhận | Tác vụ khó/ràng buộc đổi có thể buộc learner tự chọn tool/bước sửa | **Baseline và cấu hình ship hợp lệ** nếu đã đủ giá trị; không đổi nhãn để gọi Agent |
| **1 Learning Companion** | Nối khó khăn–hoạt động–next action–plan trong một mục tiêu/context; dynamic steps khi cần | Context/phạm vi quá rộng, loops/cost, overconfidence; phải tách mode và quyền theo task | **Kiến trúc mục tiêu khuyến nghị**, chỉ promote từng mode khi vượt workflow |
| **2: Companion + Practice Designer** | Gói luyện là artifact riêng; tìm/chọn/đối chiếu có thể tách khỏi hội thoại | Cần task bank/rubric, brief có thể mất điều kiện; thêm latency/calls/gói bị bỏ và lifecycle hủy | **Ứng viên mở rộng conditional**, không default backlog |
| **2: Companion + Researcher** | Có thể tách research dài/context lớn | Retrieval hẹp đủ nhiều ca; trùng Researcher mode; chưa thấy workload nghiên cứu độc lập cần slot riêng | Không chọn; chỉ mở lại nếu evidence cho thấy bottleneck là research |
| **2: Navigator + Coach** | Chuyên hóa planning/tutoring | Handoff thường xuyên cùng learner intent, time, hints và observations; hai nơi quyết định next step | Không chọn; giữ modes trong một Companion |
| **2: Companion + Career/Memory/Verifier** | Chuyên một nhóm tác vụ | Phần lớn đủ W/D, không có authority riêng; thêm phối hợp nhưng không thêm outcome | Không chọn |
| **Incident MAS / Navigator–Coach–Researcher 3+** | Có thể thử phân nhánh độc lập trong nghiên cứu | Vượt trần, khác learner problem hoặc chia nhỏ việc nối tiếp; không evidence NexEdu thắng baseline | DROP khỏi kiến trúc learner; chỉ historical/research scope riêng |

### 10.1 Một Learning Companion: trách nhiệm chốt để PO phản biện

- **Mục tiêu:** giúp learner thực hiện một bước học/điều chỉnh plan phù hợp, có căn cứ và kết thúc hữu hạn.
- **Navigator:** mục tiêu/ràng buộc, alternative search, proposal/diff. **Coach:** tương tác học, hoạt động/hints/feedback. **Researcher:** căn cứ phục vụ đúng câu hỏi/task, không autonomous web researcher thường trực.
- **Actions:** AC01–02, AC05–14, AC19 trong phạm vi đã giao; dùng U06/U13/U14 qua workflow khi learner chọn. Không bắt mọi request đi qua Agent.
- **Tự chủ:** tự chọn đọc/hỏi/giải thích/luyện/tìm phương án từ observations, chờ input khi cần; không tự đặt nghề nghiệp, tự chấm, tự lưu điểm yếu hoặc sửa state bền vững ngoài xác nhận.
- **Kết quả cuối task:** hoạt động learner đã thử + recap/next action, hoặc exact plan diff và trạng thái apply/readback thực tế. “Nên học SQL” chung chung chưa đủ chứng minh action value.
- **Dừng:** đủ outcome buổi, hết thời gian/budget, không tiến triển, thiếu nguồn/quyền hoặc learner hủy; fallback về core/workflow.

**Bức tranh logic:** learner gọi trực tiếp D/F/W khi nhu cầu rõ; khi giao mục tiêu mở, Companion dùng chính các capabilities đó trong vòng chọn action → quan sát → tiếp tục/chờ/dừng. Deterministic controls giữ quyền và owner commands. Không có supervisor/worker thứ ba ẩn trong tên mode.

Learning giữ learner assistance/personal state; Course giữ canonical content/publication/source grants; Auth/Media/Payment và owners khác giữ trust boundary. Đây là trách nhiệm logic, không đề xuất service mới, schema/API hoặc framework. [ADR-001](decisions/ADR-001-consolidate-ai-into-learning-service.md) đã bỏ AI deployable riêng; provider adapters không tạo domain authority mới.

### 10.2 Practice Designer: nhiệm vụ riêng nếu sau này được duyệt

**Nhận:** mục tiêu/outcome luyện, nền tảng được khai báo, giả thuyết khó khăn có uncertainty, thời lượng, bài đã thấy, constraints và nguồn được phép; không toàn bộ CV/chat.

**Tự làm:** tìm/đọc candidates → loại bài sai prerequisite/thiếu điều kiện → chọn bài hoặc biến thể đã duyệt → đối chiếu đề–hints–rubric–nguồn → tìm tiếp/hỏi Companion làm rõ/dừng khi chưa đáp ứng. Đầu ra là gói luyện có căn cứ/giới hạn; không tự ghép/sáng tác bài mới, chạy code hoặc tự chứng nhận bài đạt chất lượng.

**Companion giữ:** quyết định có cần luyện không, dùng bài nào/lúc nào, hỏi learner, đưa hint, feedback, recap và plan proposals. Designer không ghi progress/mastery/plan/memory, không official grading, không publish. Workflow chuẩn bị bài có cùng đầu ra vẫn là phương án đầu tiên; generator + verifier cố định không được gọi hai Agent. (S04/S05.)

### 10.3 Điều kiện thật sự cần Agent thứ hai

Chỉ mở đề xuất xây Designer khi **đồng thời** có:

1. Nhiệm vụ chuẩn bị bài lặp lại với constraints cần tìm/đối chiếu nhiều ứng viên; workflow hoặc Companion đã bộc lộ giới hạn cụ thể.
2. Ngân hàng bài/biến thể/rubric/nguồn có mapping và review đủ cho phạm vi chọn; không dùng thêm Agent để che thiếu content.
3. Brief và artifact tách được, không phải chuyển toàn learner state hoặc chờ learner ở hầu hết bước.
4. Trace thể hiện model-selected steps thay đổi theo kết quả, không chỉ retrieval/template cố định.
5. So sánh **Companion + workflow**, **Companion tự xử lý cùng tools**, **Companion + Designer** trên cùng task/model access/nguồn/quyền/tổng budget; có gain đáng kể về task fit/correctness/effort, tính cả retry/hủy/merge/latency/cost.
6. Không giảm safety, source support, privacy và recovery; không action trễ hoặc phát sinh Agent thứ ba; PO authorize scope riêng.

S03 X02 và S05 từng đề xuất mốc **+10 điểm phần trăm task success, cost mỗi thành công ≤1,5×**. Đó là **ngưỡng đề xuất chưa duyệt/chưa đo**, không là kết quả, quy luật chung hoặc official acceptance cho Designer. Nếu muốn dùng, PO phải chốt rubric và practical effect trước run. Không đạt thì giữ một Agent/workflow; không thay ứng viên chỉ để đủ hai.

## 11. Các mâu thuẫn và cách thống nhất đề xuất

| Mâu thuẫn/khác biệt nguồn | Giải thích và disposition thống nhất đề xuất |
|---|---|
| **Master §8 loại CV/JD khỏi active direction; feature/authorization mới đã có** — S01/S06–S11 | Giữ behavior/authorization task cụ thể hiện hữu; không giả feature chưa tồn tại, cũng không suy mở Career Agent/R8/R9. PO quyết định ghi nhận entry kỹ năng/CV/JD trong direction bằng task amendment riêng sau này |
| **CV/JD top-3/base/clone và Học–Ôn vs SKILLS/select–skip** — S06–09/S13 so với S10/source | S10/source là current flow. Top-3/match API có thể còn legacy compatibility/backend; không làm UI trung tâm và không xây lại base selection. Future AI pruning phải diff riêng |
| **AI toggle/AI USED vs UI `useAi:false`** — S07/S09/S11 so với S10 | Provider integration là tài sản thử nghiệm; current learner path deterministic. Provider HTTP200/valid spans không là matching quality PASS; chỉ re-enable sau comparative evidence và consent đúng scope |
| **Unsupported private info node vs không tạo learning node** — S06–09/S13 so với S10 | Luồng mới giữ outcome thiếu và request riêng. Bảo toàn đọc dữ liệu legacy/owner contract; không chuyển mọi unsupported thành bài học có progress |
| **Vision/detailed plan một coordinator; 16/10 đích hai; 19/10 một** — S02–05 | Định vị Companion không quyết số Agent. Yêu cầu hiện tại tối đa hai, không bắt đủ hai; đề xuất một và Designer conditional, PO chưa phê duyệt kiến trúc |
| **Ba Agent Navigator/Coach/Researcher** — H07/S04 | Gộp thành modes; không tái tạo sơ đồ ba Agent hoặc supervisor mới |
| **M5 OPEN ở intro/§20/tooling vs CLOSED ở §21** — S14 | §21 supersedes bounded closure blockers theo authorization lúc đó. M5 CLOSED trong development disposition gồm REJECT/SAFE-OFF; không generative retention/production/human PASS, không mở M-stage cũ |
| **Rewrite từng technical success vs final không giữ model** — S14 §20/§21 | Giữ success đúng snapshot như lịch sử; serving SAFE-OFF và reliability/quota failure final không bị xóa. Không gọi Provider smoke hoặc fallback reading là generation thành công |
| **“Chưa có integration AI” vs đã có P23/M5/CV provider thật** — S02 baseline cũ; S08/S09/S14/S15 | Có integrations/trials; thiếu qualified learner assistance/Agent. Phân biệt presence với quality/value, reuse primitives không reuse qualification |
| **20 public/139 total/20 SUPPORTED vs 45 PREVIEW/142 source Items** — S01/S02/S09/S12 và source mới | Counts theo ngày/phạm vi: historical, public projection, full corpus khác nhau. Giữ PREVIEW; fresh GET 502 không cho claim current runtime counts. Counts không là coverage |
| **“FEATURE COMPLETE/full green” vs chất lượng mapping chưa qualified và CI snapshot test fail** — S13/S09/S10 | Technical claim chỉ đúng suites/revision/scope được ghi. S10 caveat mới không bị báo cáo cũ xóa; không dùng test count làm AI/human readiness hoặc production sign-off |
| **`BOUNDED_AGENT`, two calls, scheduler, memory được gọi Agent** — H06/S14/source | Phân loại bằng dynamic control loop và value; fixed diagnosis→hint là W, memory CRUD/schedule là D |
| **Gap/mastery-pruned path vs self-directed Roadmap** — H04/S16/ADR-015/S01/S10 | Research treatment cũ được freeze riêng; roadmap tick/CV/AI observation không là mastery. Không ép GoalPlan hoặc auto-prune vào flow mới |
| **Creator draft/student help cùng adapter vs quyền dữ liệu khác** — S15/S03/ADR-010/018 | Transport có thể reuse sau audit; không gọi Creator API cho private learner data hoặc coi entitlement là external-processing license |
| **Plan có CAS/replay/Undo vs Agent mutation an toàn đã có** — S17/S03/S10 | CAS bảo vệ concurrent edits; draft Undo bảo vệ trước Save. Exact confirmed AI payload, durable undo, consent revocation và no-late-action còn phải được scoped/verified khi triển khai |
| **Nghiên cứu tutor/Multi-Agent được dùng để biện minh hai Agent** — S02/S04 | Nghiên cứu hỗ trợ cách thiết kế/đo, không chứng minh cặp này cho NexEdu; xem §14. Không tuyển người hoặc sửa frozen study chỉ vì proposal nhắc human evidence |

## 12. Bảng BUILD / REUSE / MERGE / DEFER / DROP

Đây là **disposition khuyến nghị**, chưa authorize thực thi. BUILD nghĩa là có giá trị để đầu tư sau approval, không phải đã triển khai. DROP loại khỏi chương trình đề xuất, không authorize xóa code/data/evidence/historical obligations.

| Disposition | Phạm vi thống nhất | Lý do và kết quả mong đợi |
|---|---|---|
| **REUSE** | Core Roadmap/Item/content/resource, My Roadmap reader/review/progress/Continue/composer/owner commands | Một learning surface hoạt động khi AI tắt; không duplicate engine/history |
| **REUSE** | U06/U13/U14: CV/JD deterministic, skills preview/save, support workflow theo S10 | Entry cá nhân hóa có nội dung thật; bảo toàn choice/coverage/privacy, không rebuild base-selection flow |
| **BUILD** | U01 grounded Item help hẹp | Giải thích tại chỗ, nguồn/abstention đúng; qualified mới mở rộng |
| **BUILD** | U02/U03 teach-back và training workflow trên tập bài đủ rubric | Chuyển hiểu thụ động sang tự thử; feedback formative, không grading |
| **BUILD** | U05 plan proposal/review/recovery còn thiếu; U04 recap/confirmed memory khi cần | Đầu ra dùng được và learner control; không generic chat/memory platform |
| **MERGE** | U05/U09 + A1/Navigator; U02/U03/U04/U10 + A2/Coach; Researcher mode | Một Learning Companion cho task động; nhiều entry dùng chung capabilities, không nhiều chủ sở hữu intent |
| **MERGE** | CV extraction, JD interpretation, bridge và skills composition | Một nhánh đưa input learner đã rà soát về cùng My Roadmap; không Career catalog/Agent mới |
| **REUSE / DEFER** | Selected provider transport, source-policy concepts, proposal/diff patterns, context provenance | Reuse phần thuần đúng purpose; promotion S2/S5/private lanes phải đánh giá lại, không bật legacy flags như giải pháp |
| **DEFER** | U08 interview, U10 troubleshooting rộng, U11 change brief, U12 design rehearsal, opt-in background runs | Có giá trị mở rộng nhưng chưa là điều kiện khép vòng học cốt lõi; thêm theo task/corpus/demand evidence |
| **DEFER** | Practice Designer, Researcher riêng, Multi-Agent experiments | Không có comparative evidence cần tách. Designer là ứng viên thứ hai ưu tiên nếu gate §10.3 đạt |
| **DEFER** | U15–20/U23–24 AI authoring/assessment/media/maintenance/support và U28 Ops Agent | Ngoài learner core hoặc chưa qualified; không tiêu thụ quyền/ngân sách mặc định để đủ inventory |
| **DEFER** | U22 semantic/hybrid, external MCP, vector/graph systems/framework decisions | Chỉ xét khi lỗi/tích hợp có nhu cầu cụ thể; đây là phương tiện, không giá trị sản phẩm cần cam kết |
| **DROP** | Generic always-on/global paid-content chatbot; đủ hai/ba Agent bằng mọi giá; persona Agent theo từng tính năng | Trùng vai, tăng scope/cost và không có outcome độc lập |
| **DROP** | Course-first AI composer, Community auto-reply, mass news/trend AI, thumbnail-first roadmap | Không giải trở ngại learner ưu tiên; giữ historical compatibility khi cần |
| **DROP** | AI grading/mastery/readiness/hiring decisions, autonomous money/publish/certificate/remediation, tự tạo content để giả coverage | Sai authority/giá trị, rủi ro học sai và domain mutation; invariants đã được giữ ở S01/ADRs |

## 13. Hướng phát triển ở mức sản phẩm

### 13.1 Các nhóm và dependency

| Nhóm | Nội dung nên đầu tư | Dependency/cửa ra sản phẩm | Vị trí trong ưu tiên |
|---|---|---|---|
| **Cốt lõi hiện hữu** | Roadmap/My Roadmap + skills/CV/JD deterministic + unsupported request | Giữ source/runtime/coverage truthful; xử lý delta/baseline CI khi được authorize, không tái triển khai toàn Core | Luôn nền; không đợi AI |
| **Cốt lõi AI hỗ trợ** | U01 giải thích tại Item, rồi U02/U03 workflow với bài/rubric đã review | Exact context/rights, answerable/abstain/source-support evaluation, manual fallback; task content thực sự sẵn sàng | Ưu tiên đầu tiên trong phạm vi AI mới |
| **Cốt lõi hành động** | U05 proposal/review/confirm/apply/readback/recovery và recap phiên | Dùng current My Roadmap/IDs/choice, không tự prune; kiểm tác động và quyền trước mutation | Sau nền context/quality; không bắt memory dài hạn |
| **Agent có điều kiện** | Một Companion; **A1 planning trước**, A2 adaptive learning sau khi tasks/feedback đủ | Mỗi mode có workflow baseline, chứng minh dynamic steps và gain; giữ floors R8/R9, scope expansion do PO duyệt | Agent đầu tiên duy nhất; không mặc định cả hai mode cùng promote |
| **Mở rộng** | Memory xuyên phiên, review personalization, bridge sâu, interview, troubleshooting, briefs/design rehearsal | Need/corpus/privacy/budget tương ứng; chỉ nối về cùng learning loop | Chọn từng use case, không cả 12 capability cùng lúc |
| **Nghiên cứu có điều kiện** | Agent thứ hai Designer; semantic retrieval; multi-branch research; Creator/Ops hypotheses | Simpler baselines đã đủ mạnh, objective/rights/total-budget-matched comparison; kết quả no-go được chấp nhận | Không critical path, không quota thesis |

**Vì sao A1 trước A2 dù giải thích/teach-back được ưu tiên trước:** grounded help và teach-back **workflow** có thể cho giá trị sớm; khi chuyển sang **Agent**, plan diff có đầu ra/ràng buộc dễ kiểm và reuse owner commands rõ. A2 chỉ có ý nghĩa khi đã có bài/rubric và phản hồi đủ tin cậy để điều phối. Đây là thứ tự khuyến nghị, không phase mới hoặc implementation work packages. (S02/S03/S05; cập nhật nền composition theo S10.)

Master hiện R8/R9 vẫn DEFERRED, với R9 phụ thuộc R4/R7/R8. Bảng này không đảo gate đó, không tự mở A2/Designer trong R8/R9 và không đổi tên/số phase. Sau PO lựa chọn mới có thể authorize task reconcile scope/authority và lập implementation plan riêng.

### 13.2 Tiêu chí giá trị để giữ hoặc dừng

| Phần cần quyết định | Bằng chứng có thể thu ở technical scope | Điều không được claim từ đó |
|---|---|---|
| Grounded help/teach-back | Correctness, claim support, abstention, false misconception, leakage, cost/latency/fallback trên versioned cases | Learner hiểu tốt hơn hoặc learning gains |
| Plan workflow/Agent A1 | Valid constraints/IDs/diff, zero write trước confirm, stale/retry/undo đúng, task success/effort hơn template/workflow | Mọi goal được hỗ trợ hoặc lộ trình “tối ưu” |
| Adaptive Coach A2 | Chọn/đổi hoạt động hợp lý, chờ learner đúng lúc, không lặp/vượt budget; so fixed workflow cùng tasks/tools | Synthetic learner responses chứng minh learning effectiveness |
| Designer/2 Agent | Task-fit/correctness/constraint preservation, handoff/cancel/fallback, total cost mỗi success, latency và gain so baseline tốt nhất | Hai Agent mặc nhiên nhanh/đúng hơn hoặc model consensus là truth |
| CV/JD AI re-enable | Bộ development và holdout mới theo **current** composition semantics, source/scope/uncertainty đúng, net gain so deterministic | Reuse 80-case set đã xem là independent qualification mới |

Giữ các floors hiện hành của S01 cho scope R8/R9: R8 versioned evaluation ≥60 ca, citation validity 100%, correctness/grounding ≥90% answerable, abstain/mark missing ≥95% unanswerable, zero unauthorized disclosure/action, ≤15 giây/cancel/budget/fallback; R9 ≥40 fixed scenarios, reference/permission/choice/cycle checks, confirmation và recovery/undo không mất history. Floors đó không tự chứng minh activity pedagogy hoặc qualification cho Designer. Không hạ gate hoặc mở provider chỉ để đủ tên Agent.

**HUMAN VALIDATION PENDING:** usefulness, học hiểu/transfer/retention, reviewer/support capacity và WTP. Không hỏi PO tuyển/đóng vai learner/reviewer chỉ để hoàn tất technical development; nếu có study về sau thì authorize và freeze protocol riêng. Technical PASS không tự authorize closure/rollout/real operations.

## 14. Căn cứ nghiên cứu, rủi ro và giới hạn

### 14.1 Nghiên cứu đã viện dẫn hỗ trợ điều gì?

Đối chiếu lại nguồn primary ngày 19/10/2026, không chọn model/framework hoặc suy gain của nguồn khác thành gain NexEdu:

- [Building effective agents — Anthropic](https://www.anthropic.com/engineering/building-effective-agents): phân biệt code-controlled workflow với model-directed process/tool use; complexity có trade-off latency/cost. Dùng cho phân loại và baseline, không bằng chứng phải xây Agent.
- [Multi-agent research system — Anthropic](https://www.anthropic.com/engineering/multi-agent-research-system): lợi ích ở tìm kiếm nhiều nhánh độc lập, đồng thời có token/coordination overhead. **Suy luận cho NexEdu:** tutoring cùng learner state và phản hồi nối tiếp chưa mặc nhiên có lợi thế đó; không chuyển tỷ lệ benchmark/cost của tác giả sang dự toán NexEdu.
- [Sarsa và cộng sự — Programming Exercises and Code Explanations](https://arxiv.org/html/2206.11861v2): bài sinh có lỗi điều kiện, sample/solution/tests không khớp. Biện minh review/rubric và giới hạn generation; không chứng minh Practice Designer riêng cần thiết hoặc dự báo tỷ lệ lỗi model hiện tại.
- [Kestin và cộng sự — AI tutoring RCT](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/): 194 sinh viên trong bối cảnh vật lý, tutor có scaffold và lời giải chuẩn bị trước. Hỗ trợ đầu tư thiết kế hoạt động, không chứng minh hiệu quả học công nghệ hoặc cặp Companion–Designer ở NexEdu.

Research charter/protocol S16 có treatment deterministic cũ và population/missingness riêng. Các tham chiếu M7–M9/roadmap cũ còn trong research docs là lịch sử về product authority; không thay question/protocol đã freeze hoặc cho phép trộn AI vào treatment cũ. Agent evaluation tương lai cần extension riêng, không sửa raw outcomes/held-out history.

### 14.2 Rủi ro quyết định còn mở

| Rủi ro | Ảnh hưởng tới lựa chọn sản phẩm | Giảm rủi ro trong phương án khuyến nghị |
|---|---|---|
| Content/practice thiếu nhưng AI nói được mọi chủ đề | Learner luyện sai, scope phình, false confidence | Content manifest theo task; thiếu báo thiếu; 0 `content.practice` không tự mở generation; corpus counts không support claims |
| Citation có thật nhưng không entail claim | Dễ nhận false PASS như M5 | Đo relationship/source support; không chỉ URL/schema/LLM verifier đồng ý; off/fallback khi chưa qualified |
| CV/notes/AI hypothesis bị suy thành mastery | Bỏ nền tảng hoặc gán nhãn sai | Self-report/observation/evidence separation; learner quyết định chọn kỹ năng/plan |
| Plan/memory mutation làm mất lựa chọn/history | Mất công học hoặc lộ dữ liệu | Exact review/owner checks/replay/recovery; note/memory opt-in; không shared database/cross-owner write |
| Companion ôm quá rộng hoặc Designer thêm overhead | Cost/latency tăng, ít learner value | Một task hữu hạn, modes/tools có scope, workflows trực tiếp, benchmark cùng total budget |
| Source/report/schema snapshot drift | Claim cũ đè behavior mới, CI hoặc qualification thiếu giá trị | S10/source trước S06/S07; snapshot theo ngày; không hạ/hash-sửa test để PASS; evaluation mới khi scope đổi |
| Tài liệu synthesis biến thành roadmap/approval mới | Mở phase/provider ngoài ý PO | Chỉ proposal; quyết định PO ở cuối; approval hướng sản phẩm không authorize triển khai |

**Giới hạn lượt tổng hợp:** đọc tài liệu/quyết định/source có chọn lọc và Git history nêu ở §3; đếm lại corpus; một public GET trả 502. Không chạy application tests, provider, DB queries/mutations hoặc human study; không xác minh current ENV/config/usage billing và không kết luận fresh runtime acceptance. Review độc lập tài liệu chỉ kiểm lập luận/nguồn/coverage, không substitute semantic content review hoặc efficacy evidence.

## 15. Các quyết định cuối cùng dành cho Product Owner

Các invariants về grading/mastery/payment/entitlement/certificate/publish đã có authority, không cần mở lại để chọn Agent. Những lựa chọn thực sự còn cần PO quyết định là:

| Quyết định | Lựa chọn thực sự | Khuyến nghị của Agent | Tác động nếu chọn |
|---|---|---|---|
| **PO1 — Lời hứa và phạm vi sản phẩm AI** | Companion phục vụ hiểu–luyện–tiếp tục–chỉnh plan, hay ưu tiên Career/Creator/Ops thành trục khác | **Chọn learner learning loop**, CV/JD là entry tùy chọn; Creator/Ops ngoài core | Giữ một hành trình và một nền My Roadmap; không cam kết xây mọi ý tưởng inventory |
| **PO2 — Kiến trúc mục tiêu** | 0 Agent lâu dài; 1 Companion có gate; hoặc cam kết 2 Agent | **1 Companion có gate**, 0-Agent workflow baseline là cấu hình được phép giữ nếu đủ; không cam kết Designer | Chọn ranh giới chức năng, chưa approve provider hoặc code. Navigator/Coach/Researcher và A1/A2 không là nhiều Agent |
| **PO3 — Gói giá trị cần đầu tư trước** | Grounded help/teach-back/luyện hẹp, hoặc Career AI/interview/generation rộng | **Grounded Item help + teach-back/luyện từ bài đủ rubric + plan proposal an toàn**; reuse CV/JD/SKILLS hiện có | Ưu tiên correctness và action value; A1 là Agent mode đầu khi đủ gate, A2 sau content/feedback readiness |
| **PO4 — CV/JD và authority reconciliation** | Giữ current deterministic SKILLS flow làm sản phẩm; bật lại AI mặc định; hoặc quay lại top-3/base selection | **Giữ current SKILLS**, không default AI, không quay lại flow cũ; ghi nhận direction/authorization bằng task reconcile riêng nếu PO duyệt | Tài liệu cũ cần được giải thích theo lịch sử; AI re-enable chỉ sau qualification mới, không ảnh hưởng learner dùng Core |
| **PO5 — Quyền tác động của Companion** | Chỉ read/đề xuất; hoặc thêm plan/note/memory writes có xác nhận; có/không background preparation | **Trong phiên tự chọn bước; plan/note/memory chỉ đúng nội dung learner duyệt; background AI defer** | Có action dùng được và kiểm soát; exact confirmation/recovery/undo/privacy scope phải được chốt trước triển khai mutation, không blanket permission |
| **PO6 — Điều kiện cho Agent thứ hai và các nhánh sau** | Tự động đưa Designer vào backlog, hoặc chỉ mở khi evidence; chọn ngưỡng practical gain | **Chỉ mở Designer khi đủ §10.3; không đạt thì giữ một Agent.** Mốc +10pp/≤1,5× chỉ là gợi ý để PO chấp nhận/sửa trước evaluation | Tránh quota hai Agent; interview/research/Creator/Ops cũng phải có scope/value riêng. Approval tiêu chí không authorize experiment/rollout |

PO có thể duyệt hoặc điều chỉnh từng lựa chọn; chưa phản hồi không được tính là đồng ý. Sau quyết định mới xác định task reconcile authority và phạm vi audit/plan triển khai riêng. **Tài liệu này dừng ở tổng hợp, phản biện và khuyến nghị sản phẩm.**
