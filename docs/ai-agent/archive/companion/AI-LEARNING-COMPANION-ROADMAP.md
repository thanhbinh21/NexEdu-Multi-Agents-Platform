> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

# NexEdu AI Learning Companion — Master Roadmap

**Cập nhật:** 2026-10-24. **Trạng thái: IN PROGRESS — M1/Plan 1 PARTIAL (Gemini Live core verified GENERAL + NexEdu links; 7/9 turns completed, 2 UNKNOWN); Plan 2–4 NOT STARTED.** Kế thừa kiến trúc/scope đã đề xuất, không commit/deploy hoặc bật production.

## 1. Vision và phạm vi

NexEdu AI giúp learner hiểu vấn đề công nghệ rồi biết **học gì tiếp, ở đâu và vì sao** trong NexEdu. Lợi thế là câu trả lời hữu ích kết hợp Roadmap/Skill/Item có scope, quan hệ, provenance và đường đi vào nội dung thật; không cạnh tranh với ChatGPT/Claude/Gemini về trả lời tổng quát. Đây là giả thuyết giá trị, chưa là human learning-effectiveness hoặc superiority claim.

Trả lời tự nhiên bằng tiếng Việt, hỗ trợ so sánh/code/multi-turn và đổi ngôn ngữ theo yêu cầu; không bắt chọn goal/roadmap trước. Answer hiển thị trước, **nguồn hỗ trợ** và **tài nguyên học thêm** tách riêng; evidence phải được đọc trước khi sinh phần grounded. Thiếu nguồn NexEdu không đồng nghĩa ngoài công nghệ; câu hỏi phụ thuộc nội dung chưa đọc thì nói thiếu evidence. Không ép tạo roadmap/mua tài nguyên sau mọi câu trả lời.

| Nhóm | Phạm vi |
|---|---|
| **P0 — MVP bắt buộc = Plan 1 + Plan 2** | Chatbot công nghệ hữu ích + public canonical grounding, consent popup, UI tối giản, bounded multi-turn/server history/delete và handoff vào Agent Actions hiện có. |
| **P1 — sau MVP** | Explicit My Roadmap/Skill/Item/lesson context, informal practice; một ảnh/screenshot + text. Có thể nghiệm thu từng capability. |
| **P2 — cần evidence/approval riêng** | Preference memory do user kiểm soát; full-text/vector/hybrid experiments sau measured lexical misses. |
| **Ngoài phạm vi** | General assistant ngoài học công nghệ, web research/crawler, chạy code, voice/video/PDF OCR, AI grading/mastery/official assessment/publish/payment/entitlement/certificate, Agent 2/MCP, tự mua/ghi progress/sửa roadmap nền. |

MVP đề xuất cho Student đăng nhập; không tự mở guest/Creator/Admin inference. Học qua manual content/search vẫn độc lập với AI. Text/code user nhập không mặc nhiên là public data.

## 2. Kiến trúc thống nhất và trách nhiệm tài liệu

**Đọc:** Web chat → Next BFF → Kong `/learning` → Companion trong Learning → Course published APIs → Gemini → validated answer/cards. **Ghi:** chat handoff → Agent 1 task → native preview/exact confirm → PersonalRoadmap owner → receipt/proof/readback.

- Learning sở hữu Conversation/Turn, admission/usage, study context projection và informal practice; Course sở hữu published canonical content và CourseVersion; Media sở hữu private attachment/storage/delivery. Không đọc DB service khác.
- Reuse Agent Core/Gemini transport/quota/masking/budget primitives và native My Roadmap. Read-only turn không có write tools; task Operator giữ nguyên state machine, 8 decisions/12 tools/120s active, 15s/decision, 1–3 whole Skills theo manifest. Không reset counters theo message.
- Canonical Roadmap/Item dùng current published stable IDs/hash, **không content version registry**. Lesson dùng enrollment-pinned CourseVersion/selector và entitlement. Không hồi sinh legacy KnowledgeNode authoring.
- RAG MVP là deterministic lexical retrieval → bounded passages → typed answer; không mặc định framework/service/database/vector/graph mới. Chỉ tách transport chung khi consumer Companion thực sự cần, không clone provider.
- [Master Product Plan](../../../roadmap/MASTER-PRODUCT-PLAN.md) §0/§4/§10–11 là product/phase authority duy nhất. Các milestone dưới đây là delivery slices, không phải R-stage mới.
- [Implementation Plan Agent 1](../agent-1/IMPLEMENTATION-PLAN-AGENT-1.md) tiếp tục sở hữu closeout; **WP07 PARTIAL**. [Technical Architecture](../agent-1/TECHNICAL-ARCHITECTURE.md) mô tả implemented Agent 1; plan con mô tả proposed Companion. [Execution Ledger](../agent-1/WP00-EXECUTION-LEDGER.md), archive và historical evidence giữ nguyên, không đổ backlog mới vào đó.

## 3. Plans, dependencies và milestones

| Milestone / plan | Đầu ra nghiệm thu riêng | Dependency | Priority / effort / status |
|---|---|---|---|
| **M1 — [Plan 1: Chatbot Foundation & NexEdu Knowledge](IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md)** | Gemini Live GENERAL + reviewed NexEdu learning links hoạt động; các core use cases có actual evidence, 7/9 turns completed + 2 safe UNKNOWN. Retrieval frozen development Recall@5 8/8. | PO duyệt Free development 12/day và UNKNOWN retention exception; live source passages/citations deferred theo lựa chọn GENERAL-only. Availability/full acceptance còn PARTIAL; không mở Plan 2–4. | P0; **14–22 person-days**; **PARTIAL — GEMINI LIVE CORE VERIFIED — 2026-10-24** |
| **M2 — [Plan 2: Conversation & Agent Integration](IMPLEMENTATION-PLAN-COMPANION-2-CONVERSATION-AGENT.md)** | Owner history list/navigation, bounded conversation context và Goal → Preview → Confirm → My Roadmap trong chat; hoàn tất MVP product scope. | Contract/runtime M1; Agent 1 safety regression, không cần đóng WP07 hộ | P0; **7–11 person-days**; NOT STARTED |
| **M3 — [Plan 3: Contextual Learning & Practice](IMPLEMENTATION-PLAN-COMPANION-3-CONTEXT-PRACTICE.md)** | Attach My Roadmap/Skill/Item/enrolled lesson và informal questions/hints/explanations; context/practice có verdict riêng. | Technical nền M1; product release sau M2; D4. Không cần Plan 4 | P1; **6–11 person-days**; NOT STARTED |
| **M4 — [Plan 4: Multimodal & Personalization](IMPLEMENTATION-PLAN-COMPANION-4-MULTIMODAL-PERSONALIZATION.md)** | Image Q&A; explicit preference memory và retrieval experiments chỉ khi gate tương ứng đủ. Không buộc hoàn tất cả ba để nghiệm thu ảnh | Technical nền M1; product release sau M2; D4–D6. Không bắt buộc M3 | Ảnh P1 4–7d; memory P2 3–5d; retrieval spike P2 2–3d; NOT STARTED |

**Thứ tự mặc định:** Plan 1 → Plan 2 → Plan 3 → Plan 4. Sau MVP, PO có thể ưu tiên ảnh trước context; không có dependency vòng. M1 được technical acceptance riêng, không chờ history/action/context/image. **MVP tổng 21–33 person-days** kế thừa ước lượng cũ, gồm focused tests/review/cleanup; không gồm chờ PO/quota, editorial corpus, human study hoặc production rollout.

Không nhân bản work package: ALC-00/01/03 và phần foundation của ALC-02/04/06 thuộc Plan 1; phần history/UI/integrated acceptance còn lại của ALC-02/04/06 cùng ALC-05 thuộc Plan 2; ALC-07/08 thuộc Plan 3; ALC-09/10 thuộc Plan 4. Prefix WP trong plan con là `C1-*`…`C4-*`, không trùng WP Agent 1. Bảng contract tại Plan 1 là chuẩn chung; plan sau chỉ ghi additive delta.

## 4. Safety, acceptance và trạng thái phải giữ

1. Identity từ Gateway, active-account/owner checks trong service, internal secret/scope đúng owner; `ApiResponse<T>` giữ `success/code/message/data/trace_id`; BFF same-origin/no-store/strict schema/body limit. Model/user không cấp actor hoặc URL/capability tin cậy.
2. Consent có version trước provider dispatch; public/provenance/quyền xem không tự là quyền gửi/training. Source/useBasis và input/provider lane phải được duyệt. Masking không thay privacy approval; no raw prompt/code/lesson/image/error-body logs.
3. Shared actor/global admission/accounting và Redis project/model quota với Agent 1, không pool riêng để vượt cap. UNKNOWN sau ambiguous dispatch không resend/refund tự động; chat/delete/new session không vượt task/owner-effect fences. [Plan 1 §4](IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md#4-runtime-bounds-retention-và-budget) là owner duy nhất của bounds/retention mặc định.
4. Action chỉ ghi sau exact operation/revision/hash confirm; giữ source freshness, CAS, receipt/proof/readback. Delete chat không xóa task, roadmap/progress hoặc accounting/proof bắt buộc; rollback không reset/drop DB hoặc undo committed owner effect.
5. Các gate **formal R8** giữ nguyên Master: ≥60 frozen cases gồm supported Role/Skill, independent rubric/split trước run/holdout không tune; citation validity **100%**, zero unauthorized disclosure/action, ≥90% answerable correctness/grounding, ≥95% unanswerable abstain/mark missing, timeout ≤15s/cancel/budget/manual fallback. Cần supported corpus owner-published và per-roadmap/outcome/branch editorial evidence; PREVIEW/fixture chỉ là bounded development evidence, không tự promote/publish.
6. Formal **R9** vẫn ≥40 fixed scenarios, 100% referential/permission/choice/cycle checks, zero pre-confirm/canonical/commerce/evidence mutation; retry không duplicate, stale/reject an toàn, so với deterministic/manual composer cùng rubric và chỉ promote khi usefulness/click-saving tốt hơn không giảm safety/coverage. Không mở generic undo từ handoff; nghĩa vụ undo formal/native giữ theo Master, không xóa shared history.
7. Technical checks từng plan không cần người thật. Human usefulness/effectiveness/retention/WTP và real workload là **HUMAN VALIDATION PENDING**; không yêu cầu PO đóng vai learner/reviewer. Source/unit/mock/real DB/provider/browser/human evidence phải tách rõ.

Tắt riêng chat/handoff/context/practice/image/memory gates khi lỗi; giữ manual learning và readback. Mỗi plan có test/rollback/exit riêng; PASS development không tự authorize live input, serving, production hoặc closure R8/R9/Agent 1.

## 5. Các quyết định PO và rủi ro delivery

| ID / thời điểm | Đề xuất giữ từ roadmap trước | Owner chi tiết |
|---|---|---|
| **D1 — trước code** | Student tech Q&A + public sources; duyệt scope delta so với Operator/strict contextual R8, route hiện tại, không guest/Creator serving hoặc đổi phase order | Plan 1 |
| **D2 — trước live chat/eval** | Versioned consent; exact allowed non-sensitive input/lane, audience/region/terms/data use; payload 7d/minimal metadata 30d/delete sớm; Free không phù hợp private thì private OFF | Plan 1 |
| **D3 — trước admission/provider work** | Bounds, Free-only/no paid fallback, shared quotas/capacity; chốt caps theo account headroom và evaluation budget; real inference/fixture riêng | Plan 1 |
| **D4 — trước private context/ảnh** | Explicit minimal selection; không tự ingest notes/URLs/history; xem được không đồng nghĩa xuất được tới provider; protected assessment không dùng làm practice source | Plan 3 và phần ảnh Plan 4 |
| **D5 — sau MVP** | Context/practice rồi ảnh, PO có thể đổi thứ tự; Media binding/retention và từng capability được authorize riêng | Plan 3–4 |
| **D6 — trước personalization/retrieval experiment** | Explicit preference memory; lexical trước, vector/graph mới deferred, chỉ mở nhánh có evidence | Plan 4 |
| **D7 — trước serving/closure** | Giữ corpus/R8/R9/rollback floors và verdict riêng; không production/human study từ technical PASS | Mọi plan, qualification owner Plan 1–2 |

Rủi ro trọng yếu: citation đúng ID nhưng sai claim (semantic rubric ở Plan 1); corpus PREVIEW/editorial chưa đủ (formal gate riêng); Free quota/deadline/WP07 live failover chưa ổn (shared conservative accounting); private access/retention/lesson version (Plan 1–3); image injection/deletion và stale memory/index (Plan 4). Không để các nhánh P1/P2 chặn technical handoff của MVP.

## 6. Cách giao Agent và cập nhật tiến độ

Giao **một plan + Master này + source references của plan**. Bắt đầu từ work package đầu chưa làm, verify source/config liên quan trong phạm vi nhỏ; không audit lại toàn hệ thống hay dựng thêm spec/audit/plan. Dùng `executing-plans`, TDD cho behavioral changes, UI skills hiện hành, review/verification trước claim. Chỉ chạy provider/DB/live suite khi có authorization riêng; không tự commit/deploy.

Trong plan con cập nhật từng WP và disposition `NOT STARTED → IN PROGRESS → TECHNICAL PASS/PARTIAL`, case thực chạy/giới hạn/cleanup; Master chỉ cập nhật milestone và liên kết. Không sửa historical evidence hoặc Agent 1 ledger để ghi roadmap mới. Plan 1 đã hoàn tất foundation kỹ thuật, Gemini Live core và scripted journey (PARTIAL); Plan 2–4 hiện là proposal chưa triển khai.
