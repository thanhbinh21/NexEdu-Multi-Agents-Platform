> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

> **HISTORICAL RECORD — archived 2026-10-23.** Giữ quyết định, kết quả và giới hạn tại từng checkpoint; không thực thi checklist hoặc lấy status trong body làm trạng thái hiện tại. Đọc [điểm vào hiện hành](../../README.md) và [plan cuối](IMPLEMENTATION-PLAN-AGENT-1.md).

# Reconciliation, disposition và quyết định PO

**CURRENT PROPOSAL — PO REVIEW · 2026-10-20.** [README](../../README.md) là entry; [Master](../../../roadmap/MASTER-PRODUCT-PLAN.md) giữ authority. BUILD/MERGE/DROP dưới đây chỉ là đề xuất hướng phát triển, không authorize sửa/xóa code, data hoặc evidence.

## 1. Phần đã biết và phần đang đề xuất

**PO đã xác định trong yêu cầu hiện tại:** Personal Learning Operator; ngữ cảnh cá nhân + dữ liệu NexEdu + action thật; goal-to-roadmap, quản lý roadmap, interview preparation/results, nguồn trong/ngoài được phép, private additions; không tự sửa/publish canonical; tối đa hai Agent và không bắt xây đủ hai; docs-only, không đổi Master/runtime/phase.

**Người thiết kế đề xuất để PO review:** một Operator trước; UC01 goal-to-created-plan là task đầu; all durable writes qua exact review; archive/restore trước hard-delete; private practice artifact/result là capability cần xây; Researcher thay Designer làm ứng viên thứ hai có điều kiện; cho phép private generated drafts theo quality policy; retention/undo/budget/gates mới chưa chốt.

**Phản hồi PO trong lượt architecture tiếp theo:** yêu cầu hoàn thiện automation/confirmation, Agent-vs-workflow, delegation boundary và personal storage; chỉ định thứ tự **Goal-to-My-Roadmap → Quản lý My Roadmap → Research & Personal Practice**; yêu cầu architecture/diagrams để reviewer độc lập phản biện trước chốt và implementation plan. Đây là authorization **thiết kế**, không approval các lựa chọn bên dưới hoặc mở R8/R9.

Khuyến nghị kỹ thuật mới ở [Technical Architecture](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md): một Nest module trong Learning, bounded local tool-calling, durable run/step state, owner transaction cùng exact grant/receipt, typed private artifacts ở nhóm thứ ba; không Agent 2/framework/service mới. Chốt responsibilities ở đây và [Functional Design](FUNCTIONAL-DESIGN.md); không tạo thêm Master Plan.

## 2. So sánh với Learning Companion và Practice Designer

| Khía cạnh | Đề xuất cũ | Hướng mới và lý do |
|---|---|---|
| Lời hứa | Hiểu chỗ vướng → thử vận dụng → biết bước tiếp → chỉnh plan | Giao một công việc → Agent tìm và thực hiện → kết quả đã lưu/áp dụng hoặc chưa hoàn tất rõ; comprehension là capability hỗ trợ |
| Agent 1 | Learning Companion với Navigator/Coach/Researcher modes, planning và adaptive tutoring | Personal Learning Operator giữ intent và điều phối công việc; reuse modes/tools đúng task, không xây Companion thứ hai |
| Lát cắt ưu tiên | Grounded explanation/teach-back trước; planning Agent có điều kiện; interview thường defer | Đề xuất goal-to-saved-My-Roadmap trước, sau đó management/research/save và interview từ plan. Grounding vẫn là gate; thứ tự Master chưa đổi |
| Action | Nhiều action explain/present/hint; plan/note writes có confirm | Catalog explicit create/edit/archive/restore/save resources/notes/practice/results và recovery; thành công qua owner readback |
| Agent 2 | Practice Designer, chủ yếu chọn bài/rubric/biến thể đã duyệt | Knowledge & Practice Researcher: nghiên cứu nguồn + chuẩn bị tài nguyên/questions/practice; Operator giữ coaching/user writes |
| Researcher riêng từng bị hoãn | Chưa thấy bottleneck research, dễ trùng mode trong Companion | Nhu cầu mới nâng nghiên cứu thành công việc trọng tâm nên đáng xét lại; **chưa chứng minh cần tách** |
| Generation | Designer không tự sáng tác/ghép bài mới | Đề xuất cho private sourced drafts có nhãn và quality gates; không canonical/assessment. Đây là thay đổi cần PO duyệt D06, không tự coi đã có quyền release |
| Số Agent | 16/10 từng giả định phải đến hai; 19/10 khuyến nghị một + Designer conditional | Tối đa hai, một là cấu hình lâu dài hợp lệ; không quota/supervisor/Verifier thứ ba |
| Memory | Có đề xuất memory/review/coaching history rộng hơn | Bắt đầu bằng context đã chọn, saved notes/artifacts; long-term inferred profile/background preparation defer |
| Thước đo | Answer/help quality, session/next-action và learning hypotheses | Task success/readback, correctness/source support, intervention/edit burden, recovery, cost/latency; human learning claims vẫn riêng |

Tên **A1/A2** trong proposal 15–19/10 từng là *task modes planning/adaptive coaching*, không phải hai Agent mới. Trong bộ hiện tại dùng **Agent 1/Agent 2** cho Operator/Researcher, **UC** cho use case và **A01–A25** cho actions để tránh nhập nhằng.

## 3. Những xung đột cần reconcile, chưa sửa authority

| Xung đột/nguồn | Đề xuất xử lý | Trạng thái hiện tại |
|---|---|---|
| Master R8 Q&A rồi R9 Personal Roadmap Agent, so với Operator có nhiều action | PO chọn scope/dependency amendment riêng sau review; giữ grounding, confirmation, recovery và evaluation floors | R8/R9 **DEFERRED**, không mở phase/sửa Master trong task này |
| Master §8 loại CV/JD/interview-first, nhưng §0 authorize bảo trì và source đã có CV/JD | Giữ current behavior/task authorization; đề nghị ghi CV/JD là input tùy chọn, interview là công việc từ My Roadmap | Không suy maintenance authorization thành Career Agent hoặc full AI program |
| Proposal cũ top-3/base-roadmap/Học–Ôn/unsupported nodes so current SKILLS select–skip | Dùng current source + report 19/10: whole Skill composition, dedup, provenance, unsupported không fake learning node | Không khôi phục UI/base selection cũ hoặc âm thầm prune curriculum |
| Source có create/save/CAS nhưng chưa exact Agent proposal/durable undo | Reuse owner commands; BUILD missing confirmation/recovery, revalidate relevant source; report partial operations | Không claim Agent-safe writes đã hoàn tất |
| User muốn “xóa”, source chỉ archive/restore và giữ private definitions | Phân biệt ba intent; khuyến nghị defer hard-delete, không gọi archive là delete; quyết định deletion/retention riêng | Chưa có hard-delete tool; không purge definitions/command history qua generic save |
| Source note ngắn vs gói interview/results cần lưu đầy đủ | Reuse notes cho recap ngắn; BUILD private practice artifact/result, không biến formal attempts thành kho AI feedback | Chưa có integrated persisted interview flow được xác nhận |
| “Có AI” vs M5 closed REJECT/SAFE-OFF, CV provider trial NOT QUALIFIED | Reuse transport/guards có chọn lọc sau audit purpose; fresh evaluation riêng khi authorize | Không bật legacy flags, không reuse test count/provider HTTP200 làm AI quality PASS |
| Research frozen treatment pruning vs Operator/My Roadmap self-directed | Giữ old protocol/results; extension đánh giá task completion riêng nếu authorize | Không sửa nghiên cứu/held-out outcomes hoặc suy mastery từ progress |
| Counts/coverage thay đổi theo ngày, schema có questions nhưng chưa practice bank đầy đủ | Dùng source cho capability, runtime đúng build cho serving, semantic review cho support | Không promote PREVIEW, không lấy catalog size/142 question arrays làm quality certification |

## 4. BUILD / REUSE / MERGE / DEFER / DROP

Các mã U dưới đây theo Unified Vision lịch sử (`82063e0:docs/NEXEDU-UNIFIED-AI-AGENT-PRODUCT-VISION.md`); C01–C12 theo Vision 15/10 (`82063e0:docs/research/AI-AGENT-VISION-PROPOSAL.md`). Hai proposal đã bỏ bản sao trong repo; crosswalk giữ đủ nhóm ý tưởng để không lặng lẽ bỏ chức năng.

| Disposition | Chức năng / liên hệ cũ | Đầu ra và lý do |
|---|---|---|
| **BUILD** | Operator task framing/context/tool selection + goal planning (U05; C05) | UC01 hoàn tất bằng plan thật, đổi hướng khi constraints/nguồn thay đổi; không generic chat platform |
| **BUILD** | Exact proposal/confirmation, readback/partial recovery và durable structural undo (U05/U04) | Owner writes đúng phần duyệt, undo không mất learning history; CRUD/CAS không thay authorization |
| **REUSE** | Roadmap/Item/core/sources/coverage, public filtering, discovery (U21) | Nền chọn nội dung thật và giới hạn support; không rebuild knowledge engine |
| **REUSE** | My Roadmap preview/create/save/title/archive/restore, notes/private links/resources, progress/cursor/Continue (U04/U13) | Một personal space hiện hữu; Agent adapters còn cần xây, không tự nhận integration PASS |
| **REUSE** | CV/JD deterministic extraction, reviewed skills, SKILLS composition, support requests (U06/U13/U14; C06) | Input optional và baseline; không tự bật provider extraction hoặc làm CV Agent |
| **MERGE** | Planner/Navigator/A1, bridge (U05/U09; C05/C09) | Một Operator quản lý mục tiêu/plan; share IDs/constraints/context, không hai chủ intent |
| **MERGE** | CV/JD gap explanation (U07; C07) | Capability giúp chọn nhu cầu học trong task; missing mention là UNKNOWN, không năng lực yếu |
| **BUILD + REUSE** | Source research và private resource/note save (learner part U17/U21) | Dùng refs/notes hiện có; bổ sung research provenance/rights và confirmed actions; không mở Creator research program |
| **BUILD** | Interview question set/session/result lifecycle (U08; C08) | Chuyển từ defer thành nhóm use case trọng tâm được đề xuất; private/formative, gắn My Roadmap; ưu tiên sau task đầu để tránh mở rộng đồng loạt |
| **MERGE / BUILD hẹp** | Item explain, teach-back, practice, recap (U01–U04; C01–C04) | AI features/workflows dùng khi task cần; giữ source/feedback eval, không bắt tutoring engine hoàn chỉnh trước Operator |
| **DEFER** | Adaptive pedagogy sâu, snippet troubleshooting, design rehearsal (U10/U12; C10/C12) | Không loại capability, nhưng không dependency task đầu; không code execution/repo access |
| **DEFER** | Knowledge & Practice Researcher Agent 2; thay slot Practice Designer | Candidate có artifact riêng; chỉ xây khi hơn Operator/workflow. Preparation workflow có thể tồn tại trước |
| **MERGE** | Practice Designer preparation scope | Thành nhóm nhiệm vụ của workflow/Researcher candidate; không Agent thứ ba hoặc roadmap riêng |
| **DEFER** | Long-term AI memory, adaptive return/review và background runs (phần U04) | Notes/resume reuse trước; không tự lưu inferred weaknesses, đổi formal due policy hoặc scheduled rewriting |
| **DEFER** | Hard-delete My Roadmap/private-definition purge | Chưa có owner business policy/recovery, không giả reuse archive |
| **DEFER** | Change brief/version watch (U11; C11) | Research theo yêu cầu có thể nằm UC06; monitoring/feed tự động là scope khác |
| **DEFER** | Creator drafts/rewrite/digest, assessment engineering, transcript/caption, curriculum maintenance, private support AI (U15–U20/U23/U24) | Giữ nền/evidence và domain boundaries; không learner Operator authority, không reuse M5 rejected quality như ready |
| **DEFER** | Semantic/hybrid/vector, external connectors/MCP/frameworks (U22) | Chọn theo measured search/integration gap ở technical baseline sau; không điều kiện để gọi là Agent |
| **DEFER ngoài learner product** | Ops/incident/recovery hypotheses (U28) | Không dùng slot Agent 2 cho money/certificate remediation; evidence vẫn giữ |
| **REUSE invariant / DROP AI authority** | Deterministic progress/evidence/retrieval/knowledge policy (U29) | Agent được đọc đúng mapping, không grade/mastery/prune tự động hoặc revive GoalPlan |
| **DROP khỏi hướng này** | Generic chatbot/global paid-content bot; mandatory two/three Agent/persona-per-feature | Không có outcome/ranh giới riêng hoặc vượt trần; không xóa lịch sử |
| **DROP khỏi ưu tiên AI** | Course-first composer, Community auto-reply, mass AI news/trends, thumbnail-first program (U18/U25–U27) | Không giải công việc learner trọng tâm; retained compatibility không bị xóa |
| **DROP quyền** | Auto-publish/canonical edits/official grading/mastery/hiring score/commerce/certificate, làm bài hộ | Vi phạm authority hoặc làm sai ý nghĩa việc học; không phải lựa chọn cần PO mở lại |

22 candidates M5 và các tên incident MAS được map đầy đủ trong Unified Vision archive §6.3/§7. Giữ nguyên negative results và lineage; crosswalk ở đây thay **ưu tiên đề xuất**, không viết lại acceptance lịch sử hoặc tiếp tục M-stage.

## 5. Quyết định quan trọng trước khi lập implementation roadmap

Các lựa chọn thiết kế dưới đây **PENDING — PO CHƯA DUYỆT THIẾT KẾ**; riêng thứ tự ưu tiên trong D02 đã được PO chỉ định cho lượt thiết kế. Khuyến nghị không phải selected default được tính là consent; chỉ lựa chọn làm đổi sản phẩm mới cần PO, các chi tiết kỹ thuật nhỏ giao builder sau.

| ID | Quyết định PO cần chốt | Khuyến nghị cụ thể | Ảnh hưởng |
|---|---|---|---|
| **D01** | Scope/authority reconciliation | Chốt slice native SKILLS. Khuyến nghị authorize amendment task riêng trên chính Master: giữ R8 grounding/evaluation floors làm prerequisite R9 slice, làm rõ không bắt chatbot UI nếu PO chọn đổi deliverable; không xóa dependency bằng G-label | **PENDING PO**; §17 Architecture có phương án giữ nguyên Master nếu không amend. Không sửa authority hoặc mở phase trong lượt này |
| **D02** | Serving/pilot scope | **CONFIRMED priority only:** G1 → G2 → G3. **Đề xuất chờ duyệt:** Student/Learner; Goal→1–3 public SKILL_BASED roadmaps trong exact manifest→native SKILLS create/readback; không CV/private planning context, CLONE/BLANK/custom batch hoặc research | Yêu cầu mới chốt đề xuất slice, chưa PO approval serving/manifest. Existing manual features giữ nguyên |
| **D03** | Cấu hình Agent | Một Operator; Researcher là candidate conditional; không bắt xây đủ hai hoặc thêm supervisor | Trách nhiệm, comparison baseline và chi phí phối hợp |
| **D04** | Effect/confirmation/recovery scope | Frozen native recipe + full owner effective projection, current hash/grant/fence/effect/receipt một transaction. Slice chỉ create và learner-requested archive plan của run; generic inverse/restore/selected-route writes defer | **PENDING PO**. F01/F02 contract đóng bằng design, integration chưa có; future Save phải reuse cùng owner prepare/reconcile cho toàn preservation effects |
| **D05** | Research ngoài NexEdu | Cho bounded user-requested research từ approved public/primary sources; query đã giảm PII, rights/access rõ; không authenticated browser/crawl | Mở tool/source policy; không tự authorize provider/network operations trong phiên này |
| **D06** | Personal generated questions/content | Cho private sourced drafts với nhãn/rubric/gaps; không canonical/official key/quality certification; thiếu căn cứ trả insufficient | Thay restriction Designer cũ; quyết định có cần chỉ dùng reviewed bank cho đợt đầu |
| **D07** | Đích lưu research/interview và ranh giới kết quả | Short notes/links reuse; BUILD typed private research/question-set/result artifacts gắn plan/Items, giữ question revision/snapshot và learner chọn answers giữ; không official score | Saved artifacts mở cạnh My Roadmap, không fields lạ trong document/canonical bank/formal attempts; plan archive không cascade-delete result |
| **D08** | Provider data/retention/recovery | Slice chỉ reviewed goal/public context; opt-in đúng purpose. Đề xuất live task 24h, working payload 7 ngày, confirmation≤task expiry/24h, dedup/outcome metadata ≥30 ngày; không xóa owner receipts theo run TTL. Không inverse store trong pilot; future inverse ≤30 ngày không là undo guarantee | **PENDING PO**, gồm provider/backup retention. Artifact/answer deletion policy xét trước G3, không dependency storage của slice đầu |
| **D09** | Quality/budget/capacity | Giữ Master floors; profile đề xuất §15: 1 replica/2 active runs/1 live task mỗi actor/20 live tasks; 8 model decisions/12 tools/120s active, mỗi call≤15s. Required task/actor/global financial caps và pricing profile; thiếu thì provider off. So same-tools workflow với Agent | **PENDING PO/capacity gate**; monetary values và qualification chưa có PASS. Không tự coi 120s thay timeout Master; Agent2 comparative gate vẫn scope sau |
| **D10** | Pilot scope/PREVIEW/rollout và human claims | Exact reviewed Item/source manifest; không promote badge; PREVIEW pilot cần authorization phù hợp; public rollout/human study riêng | Technical PASS không closure/production/human PASS; không yêu cầu PO đóng vai learner để hoàn tất technical scope |

D05–D07 không chặn Implementation Plan của slice đầu nếu research/generation/artifacts vẫn defer. Chỉ sau PO chốt phần liên quan D01–D04/D08–D10 và separately authorize planning mới lập Implementation Plan; giữ phần còn lại pending/defer. Task này dừng ở bàn giao tài liệu, không tự gọi `writing-plans` hoặc đề xuất một implementation plan giả định đã được thông qua.

## 6. Tiêu chí sản phẩm cần giữ khi đánh giá sau này

- **Task completion:** plan/note/resource/practice được lưu đúng owner/target/nội dung và đọc lại được; từ chối đúng hoặc báo thiếu là kết quả hợp lệ theo task rubric. Cancel trước commit không write, sau commit báo thật.
- **Personal context:** dùng đúng dữ liệu hiện hành được chọn; CV/progress không mastery; correction/revoke/account-switch không tái xuất dữ liệu cũ.
- **Grounding/research:** đúng source support/locator/version/access; external findings giữ nhãn; không fake Item, nguồn hoặc coverage; không đủ nguồn thì abstain/partial.
- **Control/recovery:** zero unauthorized/pre-confirmation mutations trong bộ kiểm; relevant stale proposals review lại; duplicate/lost ACK không duplicate; undo không mất notes/progress/evidence/later edits.
- **Practice:** gói hợp mục tiêu/Items, câu hỏi và feedback có căn cứ, learner tự trả lời; gói/result mở lại sau save; không leak official/held-out keys hoặc ghi official attempts.
- **Agent value:** so manual/template, workflow và một Operator trước khi hai Agent; cùng tasks/tools/permissions/model access/tổng budget; tính failures/retries/handoff/cancel, không đo bằng answer length.

Master R8 hiện yêu cầu ≥60 cases, citation validity 100%, ≥90% correctness/grounding cho answerable, ≥95% abstain/mark missing cho unanswerable, zero unauthorized disclosure/action, ≤15s/cancel/budget/manual fallback. R9 có ≥40 scenarios với refs/permissions/choice/cycle/confirmation/retry/stale/undo. **Giữ các floors này cho đúng phạm vi**, chưa chạy hoặc claim PASS; mở rộng Operator/practice/research cần gate riêng được duyệt, không hạ gate hoặc tự áp timeout Q&A cho toàn nhiệm vụ đa bước.

Human usefulness, learning effectiveness, capacity/WTP/interview outcomes vẫn **HUMAN VALIDATION PENDING**. Development accounts/fixtures và Agent review có thể kiểm kỹ thuật; không tuyển người, sửa protocol đã freeze hoặc gán human PASS trong task này.

## 7. Disposition sau independent review — design closure

[Architecture Final Review for PO](../reviews/ARCHITECTURE-FINAL-REVIEW-FOR-PO.md) là bản tổng hợp để duyệt; không Master hoặc implementation roadmap. F01/F02/F04/F06 **CLOSED BY DESIGN** trong contract/diagram đã cập nhật; mode create ngoài SKILLS và Save lane vẫn defer. F03/F05 **DEFERRED BY SCOPE** với undo/branch capability policy rõ. Không finding nào được ghi runtime PASS; các PO decisions, integration và qualification còn pending. Báo cáo independent review gốc giữ nguyên để trace nhận xét ban đầu.
