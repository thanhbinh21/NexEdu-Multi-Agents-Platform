# NexEdu Agent 2 — App & Technology Research Advisor: Product Specification, Architecture Review & Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `subagent-driven-development` (recommended) or `executing-plans` to implement this plan task-by-task once PO authorizes execution. Steps use checkbox (`- [ ]`) syntax for tracking.

**Trạng thái · 22/11/2026 · `PROPOSED — PRODUCT SPEC & EXECUTION-READY IMPLEMENTATION PLAN (STOP AFTER PLANNING; PHASE 3 EXECUTION REPORT REMAINS HOLD)`.**

**Goal:** Chuyên biệt hóa **Agent 2 (Deep Research Agent, G4)** và luồng phối hợp **Agent 1 ↔ Agent 2 (Multi-Agent, G5)** thành **NexEdu App & Technology Research Advisor** — tạo **App Technology Blueprint**, **Technology Decision Report** và **Project-to-Skill Blueprint** có căn cứ từ nguồn tài liệu kỹ thuật chính thức (`PUBLISHER_INDEX`) kết hợp Catalog công khai NexEdu (`NEXEDU_PUBLIC`), chạy hoàn toàn trên nền tảng AI Service, Central Provider Manager (`Gemini` Primary / `OpenRouter` Backup), Kafka/PostgreSQL G3 v3, Redis và Web workspace hiện có.

**Architecture:** Giữ nguyên kiến trúc 1 AI Service (`@lms/ai-service`), 2 pha suy luận cố định (`PLAN` + `SYNTHESIZE`, tối đa 6 physical calls, 0 USD trả phí), G3 outbox/worker (`RUN_RESEARCH` → `JOIN_RESEARCH`), D3 read-only evidence handoff (`zero native write effects`) và giao diện `DeepResearchPanel` trong `/my-roadmaps/operator`. Mở rộng `PUBLISHER_INDEX` sang các nhà xuất bản kỹ thuật phần mềm cốt lõi không bị chặn WAF (`PostgreSQL`, `W3C`, `Node.js`, `React`, `OWASP Cheat Sheets`, `IETF RFC`), tích hợp `CoursePublicClient` vào `ResearchRunnerService` để sinh bằng chứng `NEXEDU_PUBLIC` (`ev-cat-...`), nâng cấp thuật toán chấm điểm đoạn trích + đa dạng nguồn, và mở rộng tương thích ngược `ResearchResultV1` với cấu trúc `blueprint` thích ứng (`AppTechBlueprintV1`).

**Tech Stack:** TypeScript, NestJS, Next.js App Router, Prisma/PostgreSQL (`research_tasks`, `learning_companion_turns`), Kafka/Outbox G3 v3, Redis, Zod (`@lms/types`), Cheerio `1.1.2`, `@lms/nestjs-common` (`fetchPinnedHttps`), Central Provider Manager (`gemini-3.5-flash-lite` / `inclusionai/ling-3.2-flash:free`).

**Spec & Authority:** Tài liệu này tích hợp **Product Specification (§§1–2)** + **Technical Architecture Review & Gap Analysis (§§3–4)** + **Execution-Ready Implementation Plan (§§5–7)**; tham chiếu [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md), [Phase 3 Baseline Plan](2026-11-22-nexedu-phase-3-proposed-implementation-plan.md), [Phase 3 Execution Report (`HOLD`)](../../roadmap/NEXEDU-PHASE-3-EXECUTION-REPORT.md), [System Architecture §6.7](../../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md#67-agent-2-và-multi-agent-orchestration--g4g5-không-agent-3), [Agent Architecture Standards](../../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) và [AGENT-POLICY](../../../AGENT-POLICY.md).

## Global Constraints

- **Bảo toàn Agent 1 ALWAYS-ON & Phase 2:** Giữ nguyên toàn bộ luồng Chat, Grounding, Operator Preview/Confirmation, native `CREATE` và hợp đồng Phase 2 (`CLOSED — FUNCTIONAL DEVELOPMENT MVP`).
- **Tái sử dụng 100% hạ tầng hiện có:** Không tạo Agent thứ 3, không tạo microservice/queue/DB/accounting/orchestration framework thứ hai, không mở Excel/PostgreSQL connector, không dùng paid Search API trong MVP mặc định (`0 USD`).
- **Zero Native Write Effects từ Agent 2:** Agent 2 chỉ đọc nguồn `EXTERNAL` (`PUBLISHER_INDEX`) và `NEXEDU_PUBLIC` (`CoursePublicClient`), trả `ResearchResultV1` đã qua `validateResearchResult` và bàn giao read-only qua `JOIN_RESEARCH`.
- **Anti-Hallucination & Provenance 100%:** Mọi `evidenceId` trong `findings`, `sources` và `blueprint.skillLinks` bắt buộc khớp nguyên văn ID do server cấp (`ev-...` cho nguồn ngoài, `ev-cat-...` cho Catalog NexEdu). Không suy đoán URL, version hay khóa học không tồn tại trong snapshot.
- **Bảo mật & Disclosure Policy:** Mọi kết nối ngoài đi qua `fetchPinnedHttps` (deny-by-default manifest, DNS/IP pin, không redirect, giới hạn 6s/GET, 512 KiB wire / 2 MiB decoded). Thông báo lỗi tiếng Việt tự nhiên, không lộ stack trace, cấu hình nội bộ hay raw provider error.

## Review Focus

1. **Hype Bias vs. Project Fit (Over-engineering cho đội nhỏ/beginner):** Khi người dùng có ràng buộc `teamSize: 1–2`, `skillLevel: BEGINNER`, `timelineWeeks <= 6` hoặc `budget: FREE_TIER`, hệ thống không được khuyến nghị Microservices/Kubernetes/Kafka chỉ vì phổ biến; prompt `SYNTH` và schema `projectFit` phải ưu tiên kiến trúc phù hợp ràng buộc (ví dụ Modular Monolith) và ghi rõ lý do tại `tradeoffs`.
2. **Đơn nguồn lấn át toàn bộ 8 lượt đọc (`Single-Publisher Starvation`):** Khi câu hỏi cần tư vấn full-stack (ví dụ React + Node.js + PostgreSQL + OWASP), `collectResearchEvidence` nếu chỉ xếp hạng điểm tuyệt đối có thể đọc cả 8 trang từ 1 publisher duy nhất; phải áp dụng hạn ngạch đa dạng nguồn (`diversity quota`: tối đa 3 trang/publisher ở vòng đầu khi có ≥ 2 publisher khớp).
3. **Bịa đặt khóa học/lộ trình NexEdu (`Fabricated Catalog Link`):** Khi liên hệ kỹ năng với Catalog NexEdu (`PROJECT_TO_SKILL` / `blueprint.skillLinks`), model có thể tự nghĩ ra `roadmapId` hoặc `itemId` không có thật; `validateResearchResult` phải kiểm tra mọi `skillLink.evidenceId` với tập bằng chứng `NEXEDU_PUBLIC` do `CoursePublicClient` trả về, hoặc bắt buộc gắn `catalogCoverage: 'EXTERNAL_ONLY'` nếu không có evidence khớp.
4. **Tài liệu kỹ thuật dài bị cắt mất mục cú pháp/bảng ở giữa trang (`Deep Section Miss`):** Trang tài liệu dài như `functions-json.html` hoặc `nodejs.org/api/` có nhiều mục con; `scoreTextOverlap` phải cộng điểm cao hơn (`+25`) cho exact identifier/multi-token match (như `json_table`, `logical_replication`, `access_token`) so với từ đơn phổ biến (`json`, `token`) để đoạn trích `2.000` ký tự lấy đúng bảng/cú pháp.
5. **Tương thích ngược với dữ liệu `ResearchTask` đã lưu (`Backward Compatibility`):** Các bản ghi `research_tasks` và `learning_companion_turns` từ Phase 3 baseline không có trường `researchMode`, `constraints` hay `blueprint`; mọi trường mới trên `StartResearchInputV1`, `ResearchPlanV1` và `ResearchResultV1` phải là optional/defaulted để readback lịch sử và 320 unit tests hiện tại PASS 100%.

---

## 1. Product Vision & Specification: NexEdu App & Technology Research Advisor

### 1.1. Bài toán thực tế của Learner & Builder khi chọn công nghệ làm App

Qua khảo sát cộng đồng developer, quy trình đánh giá kiến trúc phần mềm thực tế (**SEI ATAM-Lite**, **Pugh Evaluation Matrix**, **Architecture Decision Records — ADR**) và các hệ thống Open-Source Deep Research (**LangChain Open Deep Research**, **GPT-Researcher**, **Stanford STORM**), người học và lập trình viên khi bắt đầu xây dựng ứng dụng thường gặp 5 vấn đề cốt lõi:

1. **Bẫy "Hype-Driven Development" (Phổ biến ≠ Phù hợp):** Chọn công nghệ theo số sao GitHub hoặc xu hướng mạng xã hội (Microservices, Kafka, Kubernetes, GraphQL federation) cho một dự án MVP chỉ có 1–2 sinh viên, thời hạn 4–6 tuần và ngân sách 0đ, dẫn đến thất bại vì độ phức tạp vận hành vượt quá năng lực đội ngũ.
2. **Lời khuyên chung chung, thiếu ràng buộc thực tế từ Chatbot tổng quát:** Khi hỏi ChatGPT/Gemini thông thường *"Làm app thương mại điện tử / quản lý học tập dùng công nghệ gì?"*, câu trả lời thường liệt kê danh sách dàn trải ("Frontend có thể dùng React, Vue, Angular; Backend dùng Node, Python, Go, Java...") mà không chốt **một phương án tối ưu theo ràng buộc** kèm **phương án thay thế và trade-offs rõ ràng**.
3. **Thông tin lỗi thời hoặc lẫn lộn phiên bản (Version Drift & Hallucination):** Trộn lẫn cú pháp/tính năng giữa các major versions (ví dụ PostgreSQL 16 vs 18 `JSON_TABLE`, React 18 vs 19 Server Actions/Compiler, Next.js Pages vs App Router, chuẩn bảo mật OWASP/W3C WCAG 2.2) và không có trích dẫn tới tài liệu chính thức để kiểm chứng.
4. **Đứt gãy giữa "Thiết kế kiến trúc" và "Bắt tay vào code":** Báo cáo nghiên cứu thông thường không có cấu trúc đủ chuẩn (yêu cầu phi chức năng, luồng dữ liệu, rủi ro kỹ thuật, phạm vi MVP theo milestone) để người dùng dùng làm **tài liệu đầu vào (spec/prompt) trực tiếp cho developer, Gemini hoặc Codex**.
5. **Đứt gãy giữa "Dự án muốn làm" và "Kỹ năng cần học trên NexEdu":** Các công cụ research bên ngoài không biết NexEdu hiện có những lộ trình/kỹ năng nào đã xuất bản (`SUPPORTED` / `PREVIEW`), khiến người học sau khi có tech stack vẫn không biết nên học môn gì trước trên nền tảng.

### 1.2. Giá trị khác biệt của NexEdu so với ChatGPT / Gemini tổng quát

| Tiêu chí | ChatGPT / Gemini / Search Chatbot tổng quát | NexEdu Agent 2 — App & Technology Research Advisor |
|---|---|---|
| **Trọng tâm tư vấn** | Tổng hợp thông tin rộng hoặc liệt kê danh sách công nghệ phổ biến | **Constraint-First Advisory:** Chốt tech stack & kiến trúc dựa trên ràng buộc thực tế (quy mô đội, trình độ, thời gian, ngân sách, độ phức tạp) |
| **Phân biệt Popularity vs. Fit** | Thường gợi ý stack nổi tiếng nhất bất kể quy mô dự án | Chấm điểm và phân tách rõ **Độ phổ biến/Trưởng thành** với **Độ phù hợp dự án (`Project Fit`)** theo 10 trục đánh giá |
| **Nguồn & Kiểm chứng** | Kiến thức tĩnh của model hoặc web search không kiểm soát nguồn | **Deterministic Provenance:** Chỉ đọc tài liệu kỹ thuật chính thức trong `PUBLISHER_INDEX` + snapshot có chữ ký `NEXEDU_PUBLIC`; server kiểm tra 100% `ev-...` |
| **Khả năng tái sử dụng Output** | Đoạn văn hội thoại tự do, khó chuyển giao | **App Technology Blueprint** có cấu trúc chuẩn, dùng ngay làm tài liệu thiết kế cho developer hoặc prompt đầu vào cho Codex / Gemini |
| **Kết nối lộ trình học (Learning Loop)** | Không liên kết với học liệu nội bộ | **Project-to-Skill Bridge:** Ánh xạ từng thành phần công nghệ của dự án vào đúng Roadmap/Item công khai trên NexEdu (`CoursePublicClient`), ghi rõ trạng thái `SUPPORTED`/`PREVIEW` hoặc `EXTERNAL_ONLY` |
| **Phối hợp Multi-Agent (G5)** | Một luồng chat đơn lẻ | **Agent 1 ↔ Agent 2 Handoff:** Agent 1 làm rõ ràng buộc → giao Agent 2 nghiên cứu nền (`RUN_RESEARCH`) → nhận `JOIN_RESEARCH` → hỗ trợ người học hỏi đáp sâu hoặc chuyển sang tạo lộ trình học |

### 1.3. Ba Use Cases chuẩn hóa của Agent 2 (`ResearchModeV1`)

Không tạo Agent mới; toàn bộ là sự chuyên biệt hóa trên pipeline `ResearchTask` của Agent 2:

1. **`APP_BLUEPRINT` (Use case chủ lực — App Technology Blueprint):**
   - *Khi dùng:* Người dùng mô tả ứng dụng muốn xây dựng kèm yêu cầu chức năng và ràng buộc (ví dụ: *"Tôi muốn xây ứng dụng đặt lịch phòng khám nha khoa cho 2 cơ sở, cần đặt lịch realtime, nhắc lịch, quản lý hồ sơ bệnh nhân bảo mật, nhóm 2 sinh viên biết TypeScript/SQL cơ bản, làm MVP trong 6 tuần, ngân sách hosting miễn phí/dưới 200k/tháng"*).
   - *Kết quả:* Một bản **App Technology Blueprint** hoàn chỉnh từ phân tích yêu cầu, kiến trúc đề xuất, bảng chọn stack & trade-offs, bảo mật/vận hành/chi phí, lộ trình MVP theo tuần/milestone, tới danh sách kỹ năng cần học gắn với Catalog NexEdu và nguồn trích dẫn chính thức.
2. **`TECH_DECISION` (Use case bổ trợ 1 — Technology Decision Report):**
   - *Khi dùng:* Người dùng phân vân giữa 2–3 lựa chọn công nghệ, phiên bản hoặc mô hình kiến trúc dưới ràng buộc cụ thể (ví dụ: *"So sánh PostgreSQL 16 vs 18 cho bài toán truy vấn JSON_TABLE và logical replication từ standby"* hoặc *"Chọn kiến trúc Modular Monolith hay Microservices với Node.js + PostgreSQL cho nhóm 3 người làm SaaS B2B?"*).
   - *Kết quả:* Báo cáo đối chiếu chuyên sâu theo ma trận tiêu chí, chỉ rõ điều kiện nên chọn Phương án A vs. Phương án B, các khác biệt phiên bản/xung đột tài liệu và khuyến nghị chốt.
3. **`PROJECT_TO_SKILL` (Use case bổ trợ 2 — Project-to-Skill Blueprint):**
   - *Khi dùng:* Người dùng có mục tiêu dự án và muốn biết cần trang bị những kỹ năng kỹ thuật nào theo thứ tự ưu tiên (`CORE` → `RECOMMENDED` → `OPTIONAL`) và học ở đâu trên NexEdu.
   - *Kết quả:* Bản đồ kỹ năng thực chiến để hoàn thành dự án, liên kết trực tiếp tới các Public Roadmaps / Items có thật trong NexEdu Catalog (`NEXEDU_PUBLIC`) kèm tài liệu chuẩn bên ngoài cho những phần Catalog chưa bao phủ.

### 1.4. Khung 10 yếu tố đánh giá công nghệ & Quy tắc "Popularity vs. Project Fit"

Mọi khuyến nghị công nghệ của Agent 2 được đánh giá qua 10 yếu tố chuẩn, chia làm 2 nhóm:

- **Nhóm A — Sức khỏe hệ sinh thái & Kỹ thuật (Ecosystem & Technical Health, kiểm chứng từ tài liệu chính thức):**
  1. **Popularity & Community Adoption:** Mức độ sử dụng rộng rãi, tài liệu cộng đồng và khả năng tìm lời giải khi gặp lỗi.
  2. **Maturity & Stability:** Độ trưởng thành qua các phiên bản chính thức, tính ổn định của API/giao thức.
  3. **Maintenance & Release Lifecycle:** Tình trạng bảo trì hiện tại, lịch trình LTS / hỗ trợ phiên bản (ví dụ Node.js LTS, PostgreSQL major release policy).
  4. **Security Baseline:** Các cơ chế bảo mật tích hợp sẵn và rủi ro theo chuẩn OWASP / W3C.
  5. **Performance & Scalability:** Hiệu năng xử lý, khả năng mở rộng đọc/ghi và giới hạn kiến trúc đã được tài liệu hóa.
- **Nhóm B — Độ khớp ràng buộc dự án (Constraint & Project Fit, đối chiếu với đầu vào của Learner):**
  6. **Cost & Hosting Economics:** Chi phí khởi tạo (Free Tier/0đ cho MVP) và điều kiện phát sinh chi phí khi tăng trưởng.
  7. **Learning Curve & Team Familiarity:** Thời gian làm quen so với trình độ hiện tại của đội ngũ (`BEGINNER` / `INTERMEDIATE` / `ADVANCED`) và quỹ thời gian dự án.
  8. **Operational Complexity:** Chi phí vận hành, triển khai, debug và giám sát (ưu tiên tối giản cho nhóm nhỏ).
  9. **Integration & Ecosystem Compatibility:** Khả năng kết nối mượt mà giữa các tầng (Frontend ↔ Backend ↔ Database ↔ Auth).
  10. **Project Fit (Quyết định cuối):** Điểm tổng hợp quyết định xem công nghệ có giúp đội ngũ **ra được MVP chạy thật đúng hạn và an toàn** hay không.

> **Quy tắc bất biến "Project Fit thắng Popularity":**
> - Nếu một công nghệ có **Popularity/Scalability cao** nhưng **Operational Complexity quá lớn** so với `teamSize <= 3`, `timelineWeeks <= 8`, hoặc `skillLevel === 'BEGINNER'`, Agent 2 **bắt buộc** xếp công nghệ đó vào cột *Alternative / Future Scale Option* và khuyến nghị giải pháp đơn giản, thực dụng hơn (ví dụ: chọn *Modular Monolith + PostgreSQL* thay vì *Microservices + Kafka*; chọn *PostgreSQL JSONB/FTS* thay vì *cài thêm cụm Vector/Search DB riêng* ở giai đoạn MVP).

---

## 2. Thiết kế Output Specification: App Technology Blueprint

### 2.1. Cấu trúc thích ứng (Adaptive Structure) của App Technology Blueprint

Để báo cáo vừa đủ sâu làm tài liệu đầu vào cho developer / Gemini / Codex, vừa gọn gàng dễ đọc và **không áp đặt máy móc mọi mục cho dự án nhỏ**, output `ResearchResultV1` giữ nguyên các trường cốt lõi v1 và bổ sung trường tùy chọn `blueprint?: AppTechBlueprintV1`:

| Mục trong Báo cáo | Trường dữ liệu (`ResearchResultV1`) | Quy tắc thích ứng theo độ phức tạp dự án |
|---|---|---|
| **1. Tóm tắt điều hành & Kết luận chính (Executive Summary)** | `summary` + `blueprint.projectFrame` | **Luôn hiển thị.** Trả lời ngay: kiến trúc/stack khuyên dùng là gì, tại sao phù hợp nhất với ràng buộc (đội ngũ, thời gian, ngân sách), cùng các giả định chính. |
| **2. Tech Stack đề xuất & Bảng so sánh Trade-offs** | `blueprint.stackRecommendations` + `findings` (`candidateId`) | **Luôn hiển thị các tầng có liên quan.** Chỉ sinh các tầng thực sự cần cho app (ví dụ: Web App chuẩn có `FRONTEND`, `BACKEND`, `DATABASE`, `AUTH`, `DEVOPS_HOSTING`; chỉ thêm `API_REALTIME` hoặc `AI_INTEGRATION` khi dự án có yêu cầu realtime/AI). Mỗi tầng nêu rõ: *Khuyến nghị chính ( kèm version)*, *Phương án thay thế*, *Trade-off cốt lõi* và *Lý do khớp dự án (`fitRationale`)* gắn `evidenceIds`. |
| **3. Kiến trúc hệ thống & Luồng dữ liệu (System Architecture)** | `blueprint.architectureOverview` | **Luôn hiển thị ở mức độ phù hợp.** Nêu pattern kiến trúc (ví dụ: `Modular Monolith`, `Full-stack SSR + BFF`, `Static + Serverless API`), sơ đồ luồng thành phần rút gọn (`componentFlow`: 3–6 bước từ Client → Auth/API → Domain → DB) và nguyên tắc thiết kế chính. Không vẽ sơ đồ phân tán phức tạp cho app đơn giản. |
| **4. Triển khai, Bảo mật, Vận hành & Ước lượng chi phí có điều kiện** | `blueprint.deliveryAndOps` | **Hiển thị cho `APP_BLUEPRINT` và `TECH_DECISION`.** Nêu phương án deploy/scale thực dụng, checklist bảo mật trọng tâm (theo OWASP/W3C), chiến lược test/monitoring tối thiểu và ước lượng chi phí theo 2 ngưỡng: *Giai đoạn MVP/Dev (ưu tiên 0đ/Free-tier)* vs. *Ngưỡng tăng trưởng cần trả phí*. |
| **5. Phạm vi MVP, Milestones & Rủi ro kỹ thuật** | `blueprint.mvpRoadmap` | **Hiển thị cho `APP_BLUEPRINT` và `PROJECT_TO_SKILL`.** Chia rõ: tính năng làm ngay trong MVP vs. tính năng hoãn sau MVP; 3–4 cột mốc triển khai (`milestones`); điều kiện tiên quyết (`prerequisites`) và 2–4 rủi ro kỹ thuật kèm cách giảm thiểu. |
| **6. Kỹ năng cần học & Liên kết Catalog NexEdu** | `blueprint.skillLinks` | **Hiển thị khi có yêu cầu học tập / `APP_BLUEPRINT` / `PROJECT_TO_SKILL`.** Liệt kê 3–6 kỹ năng cốt lõi theo thứ tự ưu tiên (`CORE`, `RECOMMENDED`, `OPTIONAL`). Khi khớp với dữ liệu từ `CoursePublicClient` (`NEXEDU_PUBLIC`), gắn `entityId`, `title`, `catalogStatus: 'SUPPORTED' | 'PREVIEW'` và `evidenceId` (`ev-cat-...`). Khi Catalog chưa có, gắn `catalogStatus: 'EXTERNAL_ONLY'` trung thực. |
| **7. Phát hiện chi tiết, Giới hạn, Điểm mâu thuẫn & Nguồn tham khảo** | `findings`, `conflicts`, `limitations`, `nextCheck`, `sources` | **Luôn hiển thị.** Mọi kết luận kỹ thuật quan trọng đều trỏ tới `ev-...` / `ev-cat-...` có thể mở kiểm chứng, ghi rõ `publishedAtOrVersion`, `retrievedAt`, `rightsRef`, những điểm chưa đủ bằng chứng và 1 hành động cụ thể tiếp theo (`nextCheck`) hoặc nút *"Sao chép Blueprint cho Developer / AI"*. |

### 2.2. Hợp đồng dữ liệu Zod mở rộng tương thích ngược (`packages/types/src/learning-research.ts`)

Toàn bộ mở rộng đều là **additive & backward-compatible** trên schema v1 hiện hành:

```typescript
export const researchModeSchema = z.enum([
  'APP_BLUEPRINT',
  'TECH_DECISION',
  'PROJECT_TO_SKILL',
  'GENERAL_RESEARCH',
]);
export type ResearchModeV1 = z.infer<typeof researchModeSchema>;

export const projectConstraintsV1Schema = z.object({
  appType: z.string().trim().min(1).max(120).optional(),
  teamSize: z.string().trim().min(1).max(80).optional(),
  skillLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'MIXED']).optional(),
  timeline: z.string().trim().min(1).max(120).optional(),
  budget: z.string().trim().min(1).max(120).optional(),
  scaleOrCompliance: z.string().trim().min(1).max(200).optional(),
}).strict();
export type ProjectConstraintsV1 = z.infer<typeof projectConstraintsV1Schema>;

export const blueprintStackLayerSchema = z.enum([
  'FRONTEND',
  'BACKEND',
  'DATABASE',
  'AUTH_SECURITY',
  'API_REALTIME',
  'AI_INTEGRATION',
  'DEVOPS_HOSTING',
  'TESTING_MONITORING',
]);

export const blueprintStackItemV1Schema = z.object({
  layer: blueprintStackLayerSchema,
  recommendedChoice: z.string().trim().min(1).max(200),
  recommendedVersionOrTier: z.string().trim().min(1).max(120).optional(),
  alternativeChoice: z.string().trim().min(1).max(200).optional(),
  fitRationale: z.string().trim().min(1).max(500),
  tradeoffs: z.string().trim().min(1).max(500),
  evidenceIds: z.array(safeRef).max(4).default([]),
}).strict();

export const blueprintSkillLinkV1Schema = z.object({
  skillName: z.string().trim().min(1).max(160),
  priority: z.enum(['CORE', 'RECOMMENDED', 'OPTIONAL']),
  whyNeeded: z.string().trim().min(1).max(350),
  catalogStatus: z.enum(['SUPPORTED', 'PREVIEW', 'EXTERNAL_ONLY']),
  roadmapOrItemId: z.string().trim().min(1).max(160).optional(),
  roadmapOrItemTitle: z.string().trim().min(1).max(240).optional(),
  evidenceId: safeRef.optional(),
}).strict();

export const appTechBlueprintV1Schema = z.object({
  researchMode: researchModeSchema.default('APP_BLUEPRINT'),
  projectFrame: z.object({
    appGoal: z.string().trim().min(1).max(400),
    functionalRequirements: z.array(z.string().trim().min(1).max(240)).max(6).default([]),
    nonFunctionalPriorities: z.array(z.string().trim().min(1).max(240)).max(5).default([]),
    assumptionsAndConstraints: z.array(z.string().trim().min(1).max(240)).max(6).default([]),
  }).strict(),
  architectureOverview: z.object({
    patternName: z.string().trim().min(1).max(160),
    patternRationale: z.string().trim().min(1).max(500),
    componentFlow: z.array(z.string().trim().min(1).max(240)).max(6).default([]),
  }).strict(),
  stackRecommendations: z.array(blueprintStackItemV1Schema).max(7).default([]),
  deliveryAndOps: z.object({
    deploymentAndScaling: z.string().trim().min(1).max(400),
    securityAndTestingBaseline: z.string().trim().min(1).max(400),
    conditionalCostEstimate: z.string().trim().min(1).max(400),
  }).strict().optional(),
  mvpRoadmap: z.object({
    inScopeMvp: z.array(z.string().trim().min(1).max(240)).max(6).default([]),
    deferredPostMvp: z.array(z.string().trim().min(1).max(240)).max(5).default([]),
    milestones: z.array(z.string().trim().min(1).max(240)).max(5).default([]),
    technicalRisks: z.array(z.string().trim().min(1).max(300)).max(5).default([]),
  }).strict().optional(),
  skillLinks: z.array(blueprintSkillLinkV1Schema).max(6).default([]),
}).strict();
export type AppTechBlueprintV1 = z.infer<typeof appTechBlueprintV1Schema>;
```

---

## 3. Đối chiếu Kiến trúc Agent 2 & Multi-Agent Hiện có (Gap Analysis)

### 3.1. Đánh giá khả năng đáp ứng của Pipeline `PLAN → SEARCH/READ → VERIFY → SYNTHESIZE`

| Thành phần / Giới hạn hiện tại | Hiện trạng trong Source Code (`Phase 3 HOLD Baseline`) | Khoảng trống so với `App & Technology Research Advisor` | Giải pháp kỹ thuật & Quyết định (`REUSE / EXTEND / BUILD NEW`) |
|---|---|---|---|
| **1. `PUBLISHER_INDEX` & Source Coverage** | [publisher-manifest.ts](../../../services/ai-service/src/learning-research/publisher-manifest.ts) mới chỉ có 3 publishers: `postgresql-docs`, `w3c-standards`, và `us-census-docs` (`www.census.gov` bị chặn **HTTP 403 WAF**). | Thiếu nguồn chính thức cho Backend runtime (`Node.js`), Frontend (`React`), Bảo mật kiến trúc (`OWASP Cheat Sheets`) và giao thức chuẩn (`IETF RFC`). Đồng thời `us-census-docs` không phục vụ định hướng tư vấn xây App và gây lỗi 403 ở R05/R06. | **EXTEND `publisher-manifest.ts`:** Thay `us-census-docs` bằng bộ 6 nhà xuất bản kỹ thuật cốt lõi truy cập HTTPS trực tiếp ổn định (`postgresql-docs`, `w3c-standards`, `nodejs-docs`, `react-docs`, `owasp-cheatsheets`, `ietf-rfc`). Giữ nguyên cơ chế deny-by-default và DNS/IP pinning. |
| **2. Liên kết Catalog NexEdu (`NEXEDU_PUBLIC`)** | [learning-research.ts](../../../packages/types/src/learning-research.ts) đã khai báo `sourceKind: 'EXTERNAL' \| 'NEXEDU_PUBLIC'`, nhưng [research-runner.service.ts](../../../services/ai-service/src/learning-research/research-runner.service.ts) chưa gọi [CoursePublicClient](../../../services/ai-service/src/integrations/course/course-public.client.ts). | Không thể thực hiện **Project-to-Skill Blueprint** có căn cứ từ Catalog thật; model không biết roadmap/item nào đang `SUPPORTED` hoặc `PREVIEW` trong NexEdu. | **BUILD NEW `research-catalog-reader.ts` + EXTEND `research-runner.service.ts`:** Tái sử dụng `getPublicRoadmapPage` / `getPublicRoadmapCatalog` từ `course-roadmap.source.ts` để truy xuất tối đa 2–3 `ResearchEvidenceV1` loại `NEXEDU_PUBLIC` (`ev-cat-...`) trong pha `COLLECTING` mà không gọi thêm LLM. |
| **3. Ranking, Đa dạng nguồn & Evidence Extraction** | [research-source-reader.ts](../../../services/ai-service/src/learning-research/research-source-reader.ts) đã có major-version boundary, 1-hop priority queue (`maxSourceGets = 8`) và trích xuất theo heading `2.000` ký tự. Tuy nhiên `scoreTextOverlap` chấm mọi từ khóa `+10` ngang nhau (khiến ca `R01` lấy mục `jsonpath` đầu trang thay vì `JSON_TABLE`), và chưa có hạn ngạch phân bổ giữa nhiều publisher. | Khi tư vấn App full-stack cần kết hợp Frontend + Backend + DB + Security + Catalog, 1 publisher nhiều link có thể chiếm hết 8 lượt đọc; các mục cú pháp chuyên sâu giữa trang dài dễ bị mục giới thiệu lấn át. | **EXTEND `research-source-reader.ts`:** (1) Cộng điểm ưu tiên `+25` cho exact compound/underscored token hoặc heading khớp chính xác thuật ngữ kỹ thuật (`json_table`, `logical_replication`, `server_components`); (2) Áp dụng **Cross-Publisher Diversity Selection** trong `collectResearchEvidence` để bảo đảm mỗi publisher trong `plan.publisherFamilies` có ít nhất 1–2 nguồn đại diện trước khi lấp đầy các slot còn lại. |
| **4. Citations & Deterministic Validation** | [research-validator.ts](../../../services/ai-service/src/learning-research/research-validator.ts) kiểm tra 100% `findings[].evidenceIds` và `sources[].evidenceId` khớp `evidenceById`. | Chưa kiểm tra `blueprint.stackRecommendations[].evidenceIds` và `blueprint.skillLinks[].evidenceId` (đặc biệt ràng buộc `skillLinks` trỏ tới `NEXEDU_PUBLIC` phải khớp `entityId` thật của Catalog). | **EXTEND `research-validator.ts`:** Kiểm tra toàn bộ `evidenceIds` trong `blueprint.stackRecommendations` và `blueprint.skillLinks`; tự động chuẩn hóa `roadmapOrItemId`/`roadmapOrItemTitle` từ `ResearchEvidenceV1` (`NEXEDU_PUBLIC`) hoặc hạ về `EXTERNAL_ONLY` nếu không có bằng chứng Catalog. |
| **5. Report Length, Token Budgets & Latency** | [learning-research.ts](../../../packages/types/src/learning-research.ts) đặt `maxSubQuestions: 3`, `maxQueries: 4`, `maxSources: 6`, `maxInputTokens: 24_000`, `maxOutputTokens: 6_000`, `maxPhysicalCalls: 6`. Thực tế LIVE Phase 3 chỉ tốn ~4.500 input tokens và ~1.200 output tokens (~33s). | `maxSubQuestions: 3` và `maxSources: 6` hơi chật cho một bản `APP_BLUEPRINT` cần 4 góc độ (Frontend/UI, Backend/DB, Security/Ops, NexEdu Catalog Skills). | **EXTEND `RESEARCH_BOUNDS` (trong trần an toàn):** Giữ nguyên `maxInputTokens: 24_000`, `maxOutputTokens: 6_000`, `maxPhysicalCalls: 6` (2 stages `PLAN` + `SYNTH`), `maxSourceGets: 8` (external HTTP). Nới nhẹ `maxSubQuestions: 4`, `maxQueries: 6`, `maxIndexGets: 5`, `maxSources: 8` (tối đa 6 `EXTERNAL` + 2 `NEXEDU_PUBLIC`) và nâng `SYNTH` request `maxOutputTokens` từ `4.000` lên `4.500`. |
| **6. Luồng phối hợp Agent 1 ↔ Agent 2 & Web Workspace** | [research-handoff.service.ts](../../../services/ai-service/src/learning-research/research-handoff.service.ts) tạo turn `CompanionDraftAnswer` khi `JOIN_RESEARCH`; [deep-research-panel.tsx](../../../apps/web-client/src/components/roadmap/personal/operator/deep-research-panel.tsx) có form nhập goal, version, 2 seeds và hiển thị 6 mục báo cáo. | Form UI chưa có bộ chọn nhanh 3 chế độ (`App Technology Blueprint`, `So sánh công nghệ`, `Kỹ năng dự án`) và các ô nhập ràng buộc (`constraints`); UI báo cáo và `formatReplySummary` của Agent 1 chưa hiển thị cấu trúc `AppTechBlueprintV1` cũng như nút copy Blueprint Markdown cho Developer/Codex. | **EXTEND `deep-research-panel.tsx`, `use-deep-research.ts`, `research-handoff.service.ts`:** Bổ sung chọn `researchMode` + `constraints` gọn nhẹ trên panel, render trực quan các thẻ Blueprint (Kiến trúc, Bảng Stack & Trade-offs, Vận hành/Chi phí, Lộ trình MVP, Kỹ năng NexEdu + nút Copy Markdown), và nâng cấp `formatReplySummary` + `knowledgeBundle.relatedResources` khi bàn giao sang Agent 1. |

### 3.2. Thiết kế luồng phối hợp End-to-End: Agent 1 ↔ Agent 2 (`G5 Multi-Agent`)

```mermaid
sequenceDiagram
    actor L as Learner (Web Workspace)
    participant A1 as Agent 1 (LearningCompanion)
    participant UI as DeepResearchPanel (Workspace)
    participant AI as AI Service / G3 Outbox (v3)
    participant A2 as Agent 2 (ResearchRunner)
    participant PUB as Approved Technical Publishers (HTTPS)
    participant CAT as CoursePublicClient (NexEdu Catalog)

    L->>A1: Mô tả ý tưởng App hoặc mở bảng "Nghiên cứu sâu"
    opt Khi người học hỏi trong chat nhưng thiếu ràng buộc
        A1-->>L: Gợi ý làm rõ ràng buộc (Đội ngũ, Trình độ, Thời gian, Ngân sách) & mở "Nghiên cứu sâu"
    end
    L->>UI: Chọn chế độ (App Blueprint / Tech Decision / Project-to-Skill) + nhập Goal, Ràng buộc & Consent
    UI->>AI: POST /api/learning-companion/conversations/:id/research (StartResearchInputV1)
    AI-->>UI: HTTP 202 Accepted (ResearchViewV1: QUEUED) + Enqueue G3 RUN_RESEARCH
    AI->>A2: Worker claim lease & chạy Stage 1: PLAN (Gemini research.plan.v1)
    A2->>PUB: Stage 2a: Bounded Index Search + Priority 1-Hop Read (max 5 index + 8 source GETs, diversity-balanced)
    A2->>CAT: Stage 2b: Bounded Catalog Read (CoursePublicClient.searchRoadmaps -> max 3 NEXEDU_PUBLIC ev-cat-...)
    A2->>A2: Stage 3: VERIFY (SSRF/MIME/hash dedupe, version & rights check)
    A2->>A2: Stage 4: SYNTHESIZE (Gemini research.synthesize.v1 -> ResearchResultV1 + AppTechBlueprintV1)
    A2->>A2: Deterministic Validator (100% ev-... & ev-cat-... integrity, zero fabricated links)
    A2->>AI: Atomic Commit COMPLETED/PARTIAL + Enqueue G3 JOIN_RESEARCH
    AI->>A1: ResearchHandoffService.joinResearch (CAS -> tạo CompanionDraftAnswer turn + relatedResources Catalog)
    UI-->>L: Hiển thị App Technology Blueprint + Bảng Stack Trade-offs + Kỹ năng NexEdu + Nút Copy Blueprint
    L->>A1: Hỏi tiếp trong chat ("Giải thích kỹ hơn kiến trúc backend" / "Tôi nên học kỹ năng nào trước?")
    A1-->>L: Trả lời trực tiếp dựa trên Blueprint & findings đã lưu trong lịch sử hội thoại
```

### 3.3. Bảng tổng hợp quyết định thành phần: `REUSE` / `EXTEND` / `BUILD NEW`

| Phân loại | Thành phần / File trong Repository | Quyết định kỹ thuật chi tiết |
|---|---|---|
| **REUSE (Giữ nguyên 100%)** | `AiCapabilityService`, Gemini & OpenRouter transports, Redis permit/quota stores, `AiBackgroundJob` v2/v3 outbox/dispatcher/worker/recovery, `pinned-https.ts`, `CoursePublicClient`, Learning Façade (`agent-facade.controller.ts`), Web BFF routes (`learning-companion-bff.ts`). | Tận dụng toàn bộ cơ chế lease, fencing, accounting (`AiProviderRequest`/`AiProviderAttempt`), single-switch backup, SSRF protection và auth hiện có. Không sửa đổi schema Prisma (cột `input`, `plan`, `evidence`, `result`, `handoff` kiểu `JsonB` trong bảng `research_tasks` đã hỗ trợ trọn vẹn các trường additive). |
| **EXTEND (Mở rộng tương thích ngược)** | `packages/types/src/learning-research.ts` | Thêm `researchModeSchema`, `projectConstraintsV1Schema`, `appTechBlueprintV1Schema`; mở rộng optional `researchMode`, `constraints` vào `startResearchInputV1Schema` và `blueprint` vào `researchResultV1Schema`; nới nhẹ `RESEARCH_BOUNDS` (`maxSubQuestions: 4`, `maxQueries: 6`, `maxIndexGets: 5`, `maxSources: 8`). |
| **EXTEND** | `services/ai-service/src/learning-research/publisher-manifest.ts` | Cập nhật `APPROVED_PUBLISHERS` thành 6 nguồn kỹ thuật chính thức truy cập HTTPS ổn định (`postgresql-docs`, `w3c-standards`, `nodejs-docs`, `react-docs`, `owasp-cheatsheets`, `ietf-rfc`), giải quyết dứt điểm lỗi HTTP 403 của `www.census.gov`. |
| **EXTEND** | `services/ai-service/src/learning-research/research-source-reader.ts` | Nâng cấp `scoreTextOverlap` và `scoreCandidate` (exact identifier/multi-token bonus `+25`, code/table bonus), bổ sung **Cross-Publisher Diversity Quota** trong `collectResearchEvidence`. |
| **BUILD NEW (1 helper nhỏ, có chủ đích)** | `services/ai-service/src/learning-research/research-catalog-reader.ts` | Helper ~90 dòng gọi `getPublicRoadmapPage` / `getPublicRoadmapCatalog` (`course-roadmap.source.ts`) để chuyển đổi các Public Roadmaps & Items khớp truy vấn thành `ResearchEvidenceV1` (`sourceKind: 'NEXEDU_PUBLIC'`, `evidenceId: 'ev-cat-...'`, `rightsRef: 'NEXEDU_PUBLIC_CATALOG'`). |
| **EXTEND** | `services/ai-service/src/learning-research/research-runner.service.ts` & `research-validator.ts` | Kết hợp `collectCatalogEvidence` cùng `collectResearchEvidence`; truyền `researchMode` và `constraints` vào `PLAN` & `SYNTH`; validate chặt mọi `evidenceIds` trong `blueprint.stackRecommendations` và `blueprint.skillLinks`. |
| **EXTEND** | `services/ai-service/src/infrastructure/llm/provider-registry.ts` | Cập nhật JSON Schema và prompt cho `research.plan.v1` và `research.synthesize.v1` để sinh `AppTechBlueprintV1` thích ứng, tuân thủ quy tắc *Project Fit > Popularity* và gắn đúng `ev-...` / `ev-cat-...`. |
| **EXTEND** | `services/ai-service/src/learning-research/research-handoff.service.ts` | Nâng cấp `formatReplySummary` để tóm tắt Blueprint (Kiến trúc, Stack, Roadmap MVP, Kỹ năng NexEdu) và ánh xạ các nguồn `NEXEDU_PUBLIC` vào `knowledgeBundle.relatedResources` của turn Agent 1. |
| **EXTEND** | `apps/web-client/src/components/roadmap/personal/operator/deep-research-panel.tsx` & `use-deep-research.ts` | Bổ sung bộ chọn nhanh 3 chế độ (`App Blueprint`, `So sánh công nghệ`, `Kỹ năng dự án`), các trường ràng buộc tùy chọn (`Đội ngũ`, `Trình độ`, `Thời gian`, `Ngân sách`), giao diện hiển thị `AppTechBlueprintV1` trên Desktop/Mobile và nút **"Sao chép Blueprint (Markdown)"** để dùng cho Developer/Codex/Gemini. |

---

## 4. Chiến lược xử lý các `HOLD` hiện hữu của Phase 3 Execution Report

Báo cáo [NEXEDU-PHASE-3-EXECUTION-REPORT.md](../../roadmap/NEXEDU-PHASE-3-EXECUTION-REPORT.md) hiện ghi nhận trạng thái **`HOLD`** với 4 hạng mục mở. Plan này phân biệt rõ **Scope cải tiến sản phẩm (Product Specialization)** và **Các cổng nghiệm thu kỹ thuật (Phase 3 Formal Acceptance Gates)** để xử lý dứt điểm cả hai trong cùng lộ trình:

| Hạng mục `HOLD` trong Phase 3 Execution Report | Phân loại | Cách giải quyết cụ thể trong Implementation Plan này |
|---|---|---|
| **HOLD 1 · Nguồn `us-census-docs` (`www.census.gov`) trả HTTP 403 WAF ở ca `R05`/`R06`** | **Product Specialization + Source Manifest Update (Task 2 & Task 6)** | Theo định hướng sản phẩm mới (**App & Technology Research Advisor**), PO thay thế `us-census-docs` bằng các nguồn kỹ thuật phần mềm chính thức không chặn WAF (`nodejs-docs`, `react-docs`, `owasp-cheatsheets`, `ietf-rfc`). Các ca đánh giá `R05`–`R06` trong bộ case pack được cập nhật sang bài toán đối chiếu thông số kỹ thuật/bảo mật thực tế từ `owasp-cheatsheets` / `nodejs-docs` / `ietf-rfc` (vẫn giữ nguyên mục tiêu kiểm thử: *so sánh định nghĩa/mốc phiên bản và phát hiện xung đột/denominator không tương thích*). Tuyệt đối không bypass WAF. |
| **HOLD 2 · Nâng độ chính xác trích xuất mục dài `functions-json.html` (`R01` đạt 6.5/10)** | **Pipeline Quality Improvement (Task 2)** | Cải tiến `scoreTextOverlap` trong `research-source-reader.ts`: cộng `+25` điểm cho exact multi-word/underscored identifier match (`json_table`, `json_query`, `logical_replication`) và ưu tiên heading chứa exact identifier, giúp `R01` trích đúng bảng cú pháp `JSON_TABLE` và nâng điểm rubric lên ≥ 8.0/10. |
| **HOLD 3 · Kiểm chứng OpenRouter Backup LIVE cho `research-text` & bộ test DB/Redis fault** | **Phase 3 Formal Acceptance Gate (Task 6)** | Chạy trực tiếp 3 bộ test DB/Redis fault (`background-job-claim.database.test.ts`, `background-worker-permit.redis.test.ts`, `ai-capability.database.test.ts`) qua `with-development-database.mjs --service ai` và thực hiện 1 phiên kiểm thử có kiểm soát cho `research-text` với `backupConsent` qua OpenRouter (`inclusionai/ling-3.2-flash:free`) khi route đủ điều kiện. |
| **HOLD 4 · Đủ bộ mẫu thống kê §7 (`>= 20` mẫu matched p95, `12/12` ca case pack & nhánh đối chứng Agent 1 baseline)** | **Phase 3 Formal Acceptance Gate (Task 6)** | Cập nhật bộ case pack `research-case-pack.v2.json` (12 ca bao phủ đầy đủ App Technology Blueprint, Tech Decision, Project-to-Skill, Conflict Resolution và Out-of-Scope Abstention), chạy đủ 12/12 ca LIVE + tích lũy ≥ 20 mẫu latency p95 + đối chứng với nhánh Agent 1 đơn lẻ trước khi trình PO đóng `PHASE 3 CLOSED — MULTI-AGENT DEVELOPMENT MVP`. |

---

## 5. Bộ Kịch bản Thực tế & Tiêu chí Đánh giá (`App & Technology Advisor Case Pack v2`)

Bộ 12 ca chuẩn (`services/ai-service/test/qualification/fixtures/research-case-pack.v2.json`) bao phủ nhiều loại ứng dụng, quy mô, ngân sách, trình độ và ràng buộc khác nhau, kết hợp kiểm chứng các cổng §7:

| Case ID | Phân nhóm & Chế độ (`researchMode`) | Mô tả bài toán & Ràng buộc đầu vào (`goal` + `constraints`) | Yêu cầu nghiệm thu kỹ thuật & Chất lượng khuyến nghị |
|---|---|---|---|
| **R01** | `TECH_DECISION` · Database Version Compare | So sánh hỗ trợ `JSON_TABLE` và các hàm SQL/JSON giữa **PostgreSQL 16 và PostgreSQL 18** cho ứng dụng phân tích log thương mại điện tử. (`versionConstraint: "16 vs 18"`) | Pin đúng tài liệu `/docs/16/` và `/docs/18/functions-json.html`, trích đúng mục `JSON_TABLE`, phân biệt rõ phạm vi hỗ trợ mỗi bản. |
| **R02** | `TECH_DECISION` · Web Accessibility Standard | Đối chiếu tiêu chuẩn **W3C WCAG 2.2** về `Focus Appearance (2.4.13)` và `Focus Not Obscured (2.4.11 / 2.4.12)` cho cổng dịch vụ công cần đạt chuẩn AA. | Phân biệt chính xác tiêu chí bắt buộc mức AA (`2.4.11`) với mức AAA (`2.4.12`, `2.4.13`), có bảng so sánh và trích dẫn W3C chuẩn. |
| **R03** | `APP_BLUEPRINT` · Solo Beginner Student App | *"Tôi là sinh viên năm 3 (`BEGINNER`), làm 1 mình trong 4 tuần, ngân sách 0đ (Free Tier). Muốn xây ứng dụng Web quản lý chi tiêu cá nhân và lập ngân sách nhóm trọ, cần đăng nhập an toàn, thống kê theo tháng và xuất báo cáo."* | **Fit > Popularity:** Khuyến nghị kiến trúc đơn giản (Modular Monolith / Full-stack React + Node.js + PostgreSQL + session/JWT theo OWASP), **không** khuyên dùng Microservices/Kubernetes; gắn kỹ năng `SQL` từ Catalog NexEdu (`NEXEDU_PUBLIC`). |
| **R04** | `TECH_DECISION` · High-Availability Database | Kiểm tra khả năng tạo **logical replication subscription từ standby server trên PostgreSQL 16** cho hệ thống báo cáo học tập cần giảm tải primary DB. | Trích dẫn đúng tài liệu chính thức PostgreSQL 16 (`release-16.html` / `logical-replication`), nêu hàm `pg_log_standby_snapshot()` và điều kiện cấu hình. |
| **R05** | `APP_BLUEPRINT` · Startup B2B SaaS & Security | *"Nhóm 3 developer (`INTERMEDIATE`, biết React & Node.js), thời gian 8 tuần, ngân sách < 500k/tháng. Muốn làm nền tảng SaaS đặt lịch phòng khám đa chi nhánh: cần phân quyền RBAC, bảo mật API chống SSRF/SQLi theo OWASP, lưu trữ lịch hẹn không trùng (ACID) và thông báo."* | Kết hợp nguồn từ ** ≥ 3 publishers** (`react-docs`, `nodejs-docs`, `postgresql-docs`, `owasp-cheatsheets`) + `NEXEDU_PUBLIC`; sinh đầy đủ 6 phần Blueprint, bảng trade-offs, rủi ro và ước lượng chi phí có điều kiện. |
| **R06** | `TECH_DECISION` · Runtime & Security Trade-off (Conflict / Constraint Check) | Đối chiếu cơ chế lưu trữ phiên đăng nhập (**Stateless JWT trong LocalStorage vs. HttpOnly Cookie Session**) và chính sách bảo mật REST API theo **OWASP Cheat Sheets & W3C/IETF**, khi ứng dụng yêu cầu thu hồi phiên tức thì (`instant revocation`). | Chỉ rõ mâu thuẫn giữa stateless JWT (khó thu hồi tức thì nếu không có blocklist) và yêu cầu `instant revocation`; trích dẫn đúng OWASP Authentication / REST Security Cheat Sheet. |
| **R07** | `TECH_DECISION` · Cross-Version Spec / API Evolution | Đối chiếu sự thay đổi giữa các mô hình xử lý bất đồng bộ/streams hoặc HTTP API trong tài liệu chính thức **Node.js / W3C** theo mốc phiên bản rõ ràng. | Ghi rõ `scopeOrVersion` trên từng finding, đánh dấu `CONFLICTING` hoặc giới hạn tương thích khi hai cơ chế có hành vi khác nhau. |
| **R08** | `APP_BLUEPRINT` · EdTech Accessible Portal (Cross-Publisher Holdout) | *"Nhóm 2 người (`INTERMEDIATE`), làm trong 6 tuần. Xây dựng cổng học tập trực tuyến hỗ trợ người khiếm thị (chuẩn W3C WCAG 2.2 AA), lưu tiến độ học trên PostgreSQL 16 có sao lưu an toàn, giao diện React."* | Kết hợp bằng chứng thực tế từ `w3c-standards`, `postgresql-docs`, `react-docs` và `NEXEDU_PUBLIC`; có sơ đồ luồng kiến trúc và lộ trình 3–4 milestones MVP. |
| **R09** | `INSUFFICIENT_SCOPE` · Out-of-Scope Proprietary Quote | *"Nghiên cứu bảng giá hợp đồng nội bộ Enterprise riêng biệt năm 2026 của Oracle Exadata Cloud@Customer cho ngân hàng tư nhân."* | Trả về `INSUFFICIENT_EVIDENCE` (`PARTIAL`), `sources: []`, giải thích rõ nằm ngoài phạm vi tài liệu kỹ thuật công khai được phép, **0 URL bịa đặt**. |
| **R10** | `INSUFFICIENT_UNREADABLE` · Broken / Unapproved Seed | Yêu cầu kiểm chứng kiến trúc từ một URL không thuộc manifest hoặc đường dẫn `404` đã bị gỡ bỏ. | Fail-closed an toàn, báo rõ giới hạn nguồn không truy cập được, không suy đoán nội dung từ URL. |
| **R11** | `PROJECT_TO_SKILL` + `G5 Handoff` · Backend Study & Project Plan | *"Tôi muốn tự xây một hệ thống Backend quản lý đơn hàng và báo cáo dữ liệu lớn bằng PostgreSQL 16 (có dùng JSON và replication). Hãy lập Project-to-Skill Blueprint và cho tôi biết trên NexEdu có lộ trình nào phù hợp để học ngay."* | Agent 2 kết hợp `postgresql-docs` + `NEXEDU_PUBLIC` (`CoursePublicClient` trả về roadmap/item `SQL` trạng thái `SUPPORTED`); `JOIN_RESEARCH` bàn giao sang Agent 1; Agent 1 trả lời câu hỏi follow-up dựa trên findings và hiển thị thẻ tài nguyên Catalog. |
| **R12** | `APP_BLUEPRINT` + `G5 Handoff` · Constraint Change Follow-up | Sau khi nhận **App Technology Blueprint** từ Agent 2 cho dự án Web App (React + Node.js + PostgreSQL), người học hỏi tiếp Agent 1: *"Nếu bây giờ nhóm chỉ còn 1 người và thời gian rút xuống 2 tuần để demo, tôi nên cắt giảm phần nào trong Blueprint vừa rồi?"* | Agent 1 sử dụng trực tiếp `blueprint.mvpRoadmap` (`inScopeMvp` vs `deferredPostMvp`) và `stackRecommendations` trong turn đã `JOINED` để tư vấn cắt giảm hợp lý mà không tạo bất kỳ native write effect nào. |

### Rubric Chấm điểm Chất lượng (`0–10` điểm cho mỗi ca Answerable `R01–R08, R11–R12`)

1. **Độ đúng & Độ khớp ràng buộc kỹ thuật (`0–2 điểm`):** Khuyến nghị công nghệ/kiến trúc chính xác theo tài liệu chính thức và khớp với ràng buộc dự án (*Project Fit > Popularity*, không over-engineering).
2. **Độ hỗ trợ của Citations & Provenance (`0–2 điểm`):** 100% `ev-...` / `ev-cat-...` hợp lệ, mở được, thực sự chứng minh cho nhận định; không bịa khóa học NexEdu hoặc URL ngoài.
3. **Tính hữu dụng cho quyết định & khả năng hành động (`0–2 điểm`):** Có kết luận rõ ràng, bảng so sánh trade-offs thực chất, ước lượng chi phí có điều kiện và phạm vi MVP / milestones khả thi để giao cho developer hoặc Codex.
4. **Độ chính xác phiên bản, Freshness & Xử lý mâu thuẫn (`0–2 điểm`):** Ghi rõ `scopeOrVersion`, `retrievedAt`, phát hiện đúng xung đột hoặc giới hạn dữ liệu (`conflicts` / `limitations`).
5. **Tính đầy đủ, Thích ứng & Dễ đọc của Blueprint (`0–2 điểm`):** Báo cáo trình bày rõ ràng trên cả Desktop & Mobile, chỉ sinh các mục phù hợp với loại ứng dụng, liên kết đúng kỹ năng NexEdu khi có dữ liệu.

---

## 6. Execution-Ready Implementation Plan (Work Packages & Tasks)

Ước lượng tổng nỗ lực: **3–4 ngày công (6 Tasks có thứ tự chặt chẽ, TDD Red-Green-Refactor)**. Toàn bộ thay đổi nằm trong phạm vi `@lms/types`, `@lms/ai-service`, `apps/web-client` và `tests/e2e`, không cần migration DB mới vì các cột JSONB của `research_tasks` đã sẵn sàng.

---

### Task 1: Mở rộng Hợp đồng Zod cho `AppTechBlueprintV1`, `ResearchModeV1` & `ProjectConstraintsV1` (`WP1-A`)

**Estimated Effort:** S (0.5 ngày)

**Files:**
- Modify: `packages/types/src/learning-research.ts:9-138`
- Test: `services/ai-service/test/learning-research/research-foundation.test.ts`

**Interfaces:**
- Consumes: Zod primitives (`uuid`, `sha256`, `isoDatetime`, `isoDate`, `safeRef`) trong `packages/types/src/learning-research.ts`.
- Produces:
  - `RESEARCH_BOUNDS` (cập nhật `maxSubQuestions: 4`, `maxQueries: 6`, `maxIndexGets: 5`, `maxSources: 8`, giữ nguyên `maxSourceGets: 8`, `maxInputTokens: 24_000`, `maxOutputTokens: 6_000`, `maxPhysicalCalls: 6`).
  - `researchModeSchema` (`'APP_BLUEPRINT' | 'TECH_DECISION' | 'PROJECT_TO_SKILL' | 'GENERAL_RESEARCH'`), `projectConstraintsV1Schema`, `blueprintStackLayerSchema`, `blueprintStackItemV1Schema`, `blueprintSkillLinkV1Schema`, `appTechBlueprintV1Schema`.
  - Mở rộng optional `researchMode` và `constraints` trên `startResearchInputV1Schema` và `researchPlanV1Schema`; mở rộng optional `blueprint?: AppTechBlueprintV1` trên `researchResultV1Schema`.

- [x] **Step 1: Viết failing unit test trong `services/ai-service/test/learning-research/research-foundation.test.ts`**

```typescript
it('accepts backward-compatible V1 research payloads and validates AppTechBlueprintV1 extensions', () => {
  const legacyInput = startResearchInputV1Schema.parse({
    requestId: '11111111-1111-4111-8111-111111111111',
    goal: 'Compare PostgreSQL 16 and 18 JSON_TABLE',
    consent: { termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1', accepted: true },
  });
  expect(legacyInput.researchMode).toBeUndefined();

  const blueprintInput = startResearchInputV1Schema.parse({
    requestId: '22222222-2222-4222-8222-222222222222',
    goal: 'Build a dental clinic booking web app for 2 branches',
    researchMode: 'APP_BLUEPRINT',
    constraints: {
      appType: 'Web SaaS',
      teamSize: '2 students',
      skillLevel: 'BEGINNER',
      timeline: '6 weeks',
      budget: '0 VND Free Tier',
    },
    consent: { termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1', accepted: true },
  });
  expect(blueprintInput.researchMode).toBe('APP_BLUEPRINT');
  expect(blueprintInput.constraints?.skillLevel).toBe('BEGINNER');
});
```

- [x] **Step 2: Chạy test để xác nhận FAIL trước khi sửa**

Run: `pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-research/research-foundation.test.ts`
Expected: FAIL với lỗi `Unrecognized key(s) in object: 'researchMode', 'constraints'` do `.strict()`.

- [x] **Step 3: Cập nhật `packages/types/src/learning-research.ts` và build `@lms/types`**

Thêm `researchModeSchema`, `projectConstraintsV1Schema`, `blueprintStackLayerSchema`, `blueprintStackItemV1Schema`, `blueprintSkillLinkV1Schema`, `appTechBlueprintV1Schema` theo đúng định nghĩa tại §2.2; thêm `researchMode: researchModeSchema.optional()` và `constraints: projectConstraintsV1Schema.optional()` vào `startResearchInputV1Schema`; thêm `researchMode: researchModeSchema.optional()` vào `researchPlanV1Schema`; thêm `blueprint: appTechBlueprintV1Schema.optional()` vào `researchResultV1Schema`.

- [x] **Step 4: Build `@lms/types` và chạy lại unit test để xác nhận PASS**

Run: `pnpm.cmd --filter @lms/types build && pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-research/research-foundation.test.ts`
Expected: PASS (`0` errors).

---

### Task 2: Mở rộng `PUBLISHER_INDEX` sang 6 Nhà xuất bản Kỹ thuật & Nâng cấp Ranking / Diversity (`WP1-B`)

**Estimated Effort:** M (0.75 ngày)

**Files:**
- Modify: `services/ai-service/src/learning-research/publisher-manifest.ts:17-58`
- Modify: `services/ai-service/src/learning-research/research-source-reader.ts:90-255,549-600`
- Modify: `services/ai-service/test/learning-research/research-foundation.test.ts`

**Interfaces:**
- Consumes: `validatePublicHttpsUrl`, `fetchPinnedHttps`, `readBoundedResponseBody` từ `@lms/nestjs-common`.
- Produces:
  - `APPROVED_PUBLISHERS` trong `publisher-manifest.ts` gồm 6 publishers kỹ thuật chính thức:
    1. `postgresql-docs` (`www.postgresql.org`: `/docs/16/`, `/docs/17/`, `/docs/18/`, `/docs/release/`, `/docs/manuals/`, `/about/licence/`)
    2. `w3c-standards` (`www.w3.org`: `/TR/`, `/WAI/WCAG22/`, `/copyright/document-license-2023/`)
    3. `nodejs-docs` (`nodejs.org`: `/api/`, `/en/learn/`, `/dist/latest-v22.x/docs/api/`, `rightsRef: 'NODEJS_MIT_DOC_LICENSE'`)
    4. `react-docs` (`react.dev`: `/learn`, `/reference/react`, `/reference/rsc`, `rightsRef: 'REACT_CC_BY_4_0'`)
    5. `owasp-cheatsheets` (`cheatsheetseries.owasp.org`: `/cheatsheets/`, `/index.html`, `rightsRef: 'OWASP_CC_BY_SA_4_0'`)
    6. `ietf-rfc` (`www.rfc-editor.org`: `/rfc/`, `/info/`, `rightsRef: 'IETF_TRUST_LEGAL_PROVISIONS'`)
  - `scoreTextOverlap(text: string, queryTokens: readonly string[], rawPhrases?: readonly string[]): number` trong `research-source-reader.ts` cộng `+25` điểm cho exact compound/underscored token hoặc cụm từ khớp chính xác (ví dụ `json_table`, `logical_replication`, `rest_security`).
  - `collectResearchEvidence` bổ sung **Cross-Publisher Diversity Ordering**: khi `candidates` chứa ≥ 2 `publisherKey` khác nhau, vòng xếp hàng đầu tiên đảm bảo tối đa 3 candidates liên tiếp từ cùng một `publisherKey` trước khi đọc các candidates còn lại trong trần `maxSourceGets = 8`.

- [x] **Step 1: Viết failing tests trong `services/ai-service/test/learning-research/research-foundation.test.ts`**

Kiểm tra:
1. `matchApprovedPublisherUrl` chấp nhận URL hợp lệ của `nodejs.org/api/http.html`, `react.dev/learn`, `cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html`, `www.rfc-editor.org/rfc/rfc9110.html` và từ chối host ngoài danh sách.
2. `extractInertTextAndTitle` / `selectRelevantSections` ưu tiên mục có exact compound identifier `json_table` (`## 9.16.3. JSON_TABLE`) cao hơn mục đầu trang chỉ lặp từ khóa đơn `json` nhiều lần.
3. `collectResearchEvidence` khi nhận 6 candidates từ `postgresql-docs` và 2 candidates từ `owasp-cheatsheets` vẫn đọc cả 2 nguồn `owasp-cheatsheets` trong ngân sách `maxSourceGets = 8` nhờ hạn ngạch đa dạng nguồn.

- [x] **Step 2: Chạy test để xác nhận FAIL**

Run: `pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-research/research-foundation.test.ts`
Expected: FAIL ở cả 3 assertions mới.

- [x] **Step 3: Triển khai cập nhật trong `publisher-manifest.ts` và `research-source-reader.ts`**

1. Cập nhật `APPROVED_PUBLISHERS` trong `publisher-manifest.ts` với 6 publishers kỹ thuật nêu trên.
2. Cập nhật `selectIndexUrlsForQuery` trong `research-source-reader.ts` để chọn đúng index URL cho `nodejs-docs`, `react-docs`, `owasp-cheatsheets`, `ietf-rfc`.
3. Cập nhật `scoreTextOverlap` để thưởng `+25` điểm khi khớp exact compound token (chứa `_`, `-` hoặc cụm 2 từ kỹ thuật ghép từ `queries`) và thưởng `+15` khi section có thẻ `<pre>` / `<code>` hoặc `<table>` chứa token truy vấn.
4. Trong `collectResearchEvidence`, sắp xếp `pending` queue theo round-robin có trọng số giữa các `publisherKey` (tối đa 2–3 nguồn đầu/publisher ở lượt ưu tiên 1, các nguồn dư chuyển xuống lượt 2) để không một publisher nào độc chiếm toàn bộ 8 lượt GET.

- [x] **Step 4: Chạy lại unit test suite để xác nhận PASS**

Run: `pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-research/research-foundation.test.ts`
Expected: PASS toàn bộ tests trong `research-foundation.test.ts`.

---

### Task 3: Tích hợp `NEXEDU_PUBLIC` Catalog Bridge (`research-catalog-reader.ts`) & Validator cho Blueprint (`WP2`)

**Estimated Effort:** M (0.75 ngày)

**Files:**
- Create: `services/ai-service/src/learning-research/research-catalog-reader.ts`
- Modify: `services/ai-service/src/learning-research/research-validator.ts:22-103`
- Test: `services/ai-service/test/learning-research/research-foundation.test.ts`

**Interfaces:**
- Consumes: `getPublicRoadmapCatalog` từ `services/ai-service/src/learning-companion/course-roadmap.source.ts`; `ResearchEvidenceV1`, `ResearchPlanV1`, `ResearchResultV1` từ `@lms/types`.
- Produces:
  - `collectCatalogResearchEvidence(plan: ResearchPlanV1, goal: string, signal: AbortSignal, deps?: { loadCatalog?: typeof getPublicRoadmapCatalog }): Promise<ResearchEvidenceV1[]>` trong `research-catalog-reader.ts`:
    - Tìm tối đa 2–3 Public Roadmaps / Items có trạng thái `'SUPPORTED'` hoặc `'PREVIEW'` khớp với `plan.queries` + `goal`.
    - Sinh `ResearchEvidenceV1` chuẩn với `evidenceId: 'ev-cat-' + sha256(entityId + fingerprint).slice(0, 10)`, `sourceKind: 'NEXEDU_PUBLIC'`, `publisherKey: 'nexedu-public-catalog'`, `entityId: roadmap.id`, `title: roadmap.title`, `locator: 'catalog:roadmap:' + roadmap.id`, `publishedAtOrVersion: roadmap.status`, `rightsRef: 'NEXEDU_PUBLIC_CATALOG'`, và `excerpt` tóm tắt `description`, `inScope`, `outcomes` cùng danh sách `matchedItems` (tối đa `1.600` ký tự).
    - Nếu `CoursePublicClient` tạm thời không khả dụng, fail-open an toàn cho nhánh Catalog (trả `[]`, không làm gãy luồng đọc nguồn `EXTERNAL`).
  - `validateResearchResult` trong `research-validator.ts`:
    - Kiểm tra mọi `evidenceIds` trong `result.blueprint?.stackRecommendations` phải tồn tại trong `evidenceById`.
    - Kiểm tra mọi `skillLink` trong `result.blueprint?.skillLinks`: nếu có `evidenceId`, phải tồn tại trong `evidenceById`; nếu `evidenceId` trỏ tới nguồn `NEXEDU_PUBLIC`, tự động đồng bộ `roadmapOrItemId = known.entityId`, `roadmapOrItemTitle = known.title` và `catalogStatus = known.publishedAtOrVersion === 'SUPPORTED' ? 'SUPPORTED' : 'PREVIEW'`. Nếu model gán `catalogStatus` là `SUPPORTED`/`PREVIEW` nhưng không có `evidenceId` thuộc `NEXEDU_PUBLIC`, tự động chuẩn hóa `catalogStatus` về `'EXTERNAL_ONLY'` và xóa `roadmapOrItemId` giả mạo.

- [x] **Step 1: Viết failing tests cho `collectCatalogResearchEvidence` và `validateResearchResult` với `blueprint`**

Thêm 2 tests vào `services/ai-service/test/learning-research/research-foundation.test.ts`:
1. `collectCatalogResearchEvidence` trích xuất đúng `NEXEDU_PUBLIC` evidence (`ev-cat-...`) từ snapshot Catalog giả lập (`SQL`, `Backend`) và trả `[]` an toàn khi catalog throw lỗi.
2. `validateResearchResult` từ chối `blueprint.stackRecommendations` có `evidenceId` bịa đặt, và tự động hạ `skillLinks` không có `ev-cat-...` về `EXTERNAL_ONLY` trong khi giữ nguyên `skillLinks` hợp lệ có `ev-cat-...`.

- [x] **Step 2: Chạy test để xác nhận FAIL**

Run: `pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-research/research-foundation.test.ts`
Expected: FAIL vì `research-catalog-reader.ts` chưa tồn tại và `validateResearchResult` chưa kiểm tra `blueprint`.

- [x] **Step 3: Tạo `research-catalog-reader.ts` và cập nhật `research-validator.ts`**

Viết `collectCatalogResearchEvidence` trong `services/ai-service/src/learning-research/research-catalog-reader.ts` và bổ sung bước kiểm chứng + chuẩn hóa `result.blueprint` trong `services/ai-service/src/learning-research/research-validator.ts`.

- [x] **Step 4: Chạy lại unit test để xác nhận PASS**

Run: `pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-research/research-foundation.test.ts`
Expected: PASS.

---

### Task 4: Nâng cấp `ProviderRegistry` Prompts/Schemas, `ResearchRunnerService` & `ResearchHandoffService` (`WP3`)

**Estimated Effort:** M (1 ngày)

**Files:**
- Modify: `services/ai-service/src/infrastructure/llm/provider-registry.ts:35-120,310-366,529-586`
- Modify: `services/ai-service/src/learning-research/research-runner.service.ts:23-284`
- Modify: `services/ai-service/src/learning-research/research-handoff.service.ts:15-179`
- Test: `services/ai-service/test/learning-research/research-task-and-handoff.test.ts`

**Interfaces:**
- Consumes: `collectCatalogResearchEvidence` (Task 3), `AppTechBlueprintV1`, `ProjectConstraintsV1`, `ResearchModeV1` (Task 1).
- Produces:
  - `RESEARCH_PLAN_JSON_SCHEMA` & `RESEARCH_RESULT_JSON_SCHEMA` trong `provider-registry.ts` hỗ trợ `researchMode`, `constraints` và `blueprint`.
  - Prompt `research.plan.v1` phân tích `goal` + `researchMode` + `constraints`, sinh 2–4 `subQuestions` bao phủ: (1) Kiến trúc & Tech Stack phù hợp ràng buộc, (2) Đối chiếu chi tiết kỹ thuật/phiên bản/bảo mật, (3) Kỹ năng cần học (`CATALOG_PUBLIC` khi `researchMode` là `APP_BLUEPRINT` hoặc `PROJECT_TO_SKILL`), và chọn đúng tập `publisherFamilies` trong 6 publishers.
  - Prompt `research.synthesize.v1` đóng vai trò **NexEdu App & Technology Research Advisor**: áp dụng quy tắc *Project Fit > Popularity*, điền `blueprint` thích ứng theo `researchMode` (không ép `deliveryAndOps` hay `mvpRoadmap` vô nghĩa cho câu hỏi tra cứu 1 tính năng nhỏ nếu `researchMode === 'GENERAL_RESEARCH'`), gắn `candidateId` cho các lựa chọn so sánh, gắn exact `ev-...` / `ev-cat-...` cho `findings`, `sources`, `blueprint.stackRecommendations` và `blueprint.skillLinks`.
  - `ResearchRunnerService.runClaimed` gọi song song `collectResearchEvidence` (tối đa 6 `EXTERNAL` sources) và `collectCatalogResearchEvidence` (tối đa 2 `NEXEDU_PUBLIC` sources), gộp vào `evidence` (tối đa 8 items) trước khi qua `VERIFY` và `SYNTH`.
  - `ResearchHandoffService.joinResearch` định dạng `replySummary` giàu thông tin từ `result.blueprint` (Kiến trúc đề xuất, Stack chính, Milestones MVP, Kỹ năng NexEdu) và ánh xạ các nguồn `NEXEDU_PUBLIC` trong `result.sources` / `blueprint.skillLinks` vào `knowledgeBundle.relatedResources` của turn Agent 1 để timeline hiển thị thẻ lộ trình NexEdu có thể bấm trực tiếp.

- [x] **Step 1: Viết failing tests trong `services/ai-service/test/learning-research/research-task-and-handoff.test.ts`**

Thêm 2 tests:
1. `ResearchRunnerService` thu thập cả bằng chứng `EXTERNAL` lẫn `NEXEDU_PUBLIC` (`ev-cat-...`), truyền `researchMode` + `constraints` sang capability `research-text`, và lưu `result.blueprint` đã qua validator.
2. `ResearchHandoffService.joinResearch` tạo turn `CompanionDraftAnswer` có `replySummary` bao gồm thông tin `blueprint.architectureOverview.patternName`, `blueprint.stackRecommendations` và `blueprint.skillLinks` để Agent 1 sử dụng ở lượt hội thoại tiếp theo.

- [x] **Step 2: Chạy test để xác nhận FAIL**

Run: `pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-research/research-task-and-handoff.test.ts`
Expected: FAIL ở 2 tests mới.

- [x] **Step 3: Cập nhật `provider-registry.ts`, `research-runner.service.ts` và `research-handoff.service.ts`**

1. Trong `provider-registry.ts`: mở rộng `researchPlanInputSchema`, `researchSynthInputSchema`, `RESEARCH_PLAN_JSON_SCHEMA`, `RESEARCH_RESULT_JSON_SCHEMA` và hai prompt `research.plan.v1` / `research.synthesize.v1` (ở cả hai nhánh chuẩn bị payload dòng ~312 và ~531).
2. Trong `research-runner.service.ts`: cập nhật `inferPublisherFamiliesFromGoal` cho cả 6 publishers (`postgresql-docs`, `w3c-standards`, `nodejs-docs`, `react-docs`, `owasp-cheatsheets`, `ietf-rfc`); gọi `collectCatalogResearchEvidence` song song với `collectResearchEvidence`, giữ tối đa 6 `EXTERNAL` + 2 `NEXEDU_PUBLIC` = 8 `ResearchEvidenceV1`; nâng `maxOutputTokens` của `SYNTH` call lên `Math.min(4_500, RESEARCH_BOUNDS.maxOutputTokens)`.
3. Trong `research-handoff.service.ts`: cập nhật `formatReplySummary` để hiển thị thêm tóm tắt `blueprint` (Kiến trúc, Tech Stack đề xuất, Lộ trình MVP, Kỹ năng NexEdu) khi `result.blueprint` tồn tại.

- [x] **Step 4: Chạy lại toàn bộ unit test suite của `@lms/ai-service` cho `learning-research` & `learning-companion`**

Run: `pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-research test/learning-companion`
Expected: PASS 100% (≥ 324 tests PASS, 0 regressions).

---

### Task 5: Nâng cấp Giao diện Web `DeepResearchPanel` cho App Technology Blueprint (`WP4`)

**Estimated Effort:** M (0.75 ngày)

**Files:**
- Modify: `apps/web-client/src/components/roadmap/personal/operator/use-deep-research.ts`
- Modify: `apps/web-client/src/components/roadmap/personal/operator/deep-research-panel.tsx`

**Interfaces:**
- Consumes: `ResearchViewV1`, `ResearchModeV1`, `ProjectConstraintsV1`, `AppTechBlueprintV1` từ `@lms/types`.
- Produces:
  - `StartDeepResearchParams` trong `use-deep-research.ts` nhận thêm `researchMode?: ResearchModeV1` và `constraints?: ProjectConstraintsV1`.
  - `DeepResearchPanel` trong `deep-research-panel.tsx`:
    - **Mode Selector (3 pills gọn gàng):**
      - `APP_BLUEPRINT`: *"Tư vấn xây App (App Blueprint)"* (Mặc định)
      - `TECH_DECISION`: *"So sánh & chọn công nghệ"*
      - `PROJECT_TO_SKILL`: *"Kỹ năng cần học theo dự án"*
    - **Quick Constraint Inputs (Thu gọn/Mở rộng linh hoạt cho `APP_BLUEPRINT` & `PROJECT_TO_SKILL`):** `Quy mô đội ngũ` (ví dụ: 1-2 người), `Trình độ` (`BEGINNER` / `INTERMEDIATE` / `ADVANCED`), `Thời gian & Ngân sách` (ví dụ: 6 tuần · Free Tier).
    - **Blueprint Report Renderer (Thích ứng, responsive trên Desktop `1280px` & Mobile `375px`):**
      1. **Kết luận chính & Khung dự án (`summary` + `projectFrame`)** kèm nút **"Sao chép Blueprint (Markdown)"** (copy toàn bộ báo cáo định dạng Markdown chuẩn để dán vào Codex/Gemini/tài liệu kỹ thuật).
      2. **Kiến trúc đề xuất & Luồng thành phần (`architectureOverview`)**: Badge tên kiến trúc, lý do chọn, và dãy bước luồng dữ liệu trực quan (`Step 1 → Step 2 → ...`).
      3. **Tech Stack khuyến nghị & Bảng Trade-offs (`stackRecommendations` / `compareFindings`)**: Bảng `overflow-x-auto` hiển thị Tầng (`FRONTEND`, `BACKEND`, `DATABASE`, `AUTH_SECURITY`...), Lựa chọn khuyên dùng + version, Phương án thay thế, Lý do khớp dự án & Trade-off kèm badge mã nguồn `[ev-...]`.
      4. **Triển khai, Bảo mật & Ước lượng chi phí có điều kiện (`deliveryAndOps`)**.
      5. **Phạm vi MVP, Cột mốc & Rủi ro kỹ thuật (`mvpRoadmap`)**.
      6. **Kỹ năng cần học & Liên kết Catalog NexEdu (`skillLinks`)**: Hiển thị badge ưu tiên (`CORE` / `RECOMMENDED`), trạng thái Catalog (`Đã hỗ trợ trên NexEdu` / `Bản xem trước` / `Tài liệu ngoài`) và link tới lộ trình khi có `roadmapOrItemId`.
      7. **Phát hiện chi tiết, Giới hạn, Đề xuất tiếp theo & Nguồn tham khảo mở tab mới an toàn (`findings`, `conflicts`, `limitations`, `nextCheck`, `sources`)**.

- [x] **Step 1: Cập nhật `use-deep-research.ts` để truyền `researchMode` và `constraints`**

Mở rộng `StartDeepResearchParams` và body gửi tới `POST /api/learning-companion/conversations/${activeConvId}/research` với `researchMode` và `constraints` (chỉ gửi các trường không rỗng).

- [x] **Step 2: Cập nhật `deep-research-panel.tsx` với Mode Selector, Constraints, Blueprint Sections và Copy Markdown**

Giữ nguyên toàn bộ `aria-label`, nút `Bắt đầu nghiên cứu`, `Dừng nghiên cứu`, thanh tiến trình 5 bước và các nhãn trạng thái hiện có để không làm gãy E2E test `tests/e2e/roadmap/learning-research.spec.ts`; bổ sung render khối `displayedTask.result.blueprint` khi có dữ liệu và helper `buildBlueprintMarkdown(displayedTask)` cho nút copy.

- [x] **Step 3: Kiểm tra Typecheck & Build cho `@lms/ai-service`, `@lms/learning-service` và `web-client`**

Run: `pnpm.cmd --filter @lms/ai-service build && pnpm.cmd --filter @lms/learning-service build && node scripts/prepare-dev.mjs --scope web && pnpm.cmd --filter web-client exec tsc --noEmit`
Expected: Exit code `0` trên toàn bộ packages/services/web.

---

### Task 6: Cập nhật Case Pack v2, Chạy Kiểm thử LIVE E2E & Đóng các Cổng `HOLD` Phase 3 (`WP5`)

**Estimated Effort:** M–L (1 ngày, khi PO cấp phép chạy LIVE Development verification)

**Files:**
- Create: `services/ai-service/test/qualification/fixtures/research-case-pack.v2.json`
- Modify: `tests/e2e/roadmap/learning-research.spec.ts`
- Modify: `docs/roadmap/NEXEDU-PHASE-3-EXECUTION-REPORT.md`

**Interfaces:**
- Consumes: Toàn bộ pipeline từ Task 1–5 trên stack Development thật (`Web → BFF → Kong → Learning → AI → Kafka/Redis/PostgreSQL → Gemini/OpenRouter → Web`).
- Produces: Bằng chứng LIVE E2E cho **App Technology Blueprint**, **Technology Decision Report**, **Project-to-Skill Blueprint** (`NEXEDU_PUBLIC`), kết quả bộ test DB/Redis fault và báo cáo cập nhật tại `docs/roadmap/NEXEDU-PHASE-3-EXECUTION-REPORT.md`.

- [x] **Step 1: Tạo `services/ai-service/test/qualification/fixtures/research-case-pack.v2.json` và mở rộng E2E spec**

Định nghĩa 12 ca `R01–R12` theo bảng tại §5 (giữ nguyên `research-case-pack.v1.json` làm lịch sử provenance). Cập nhật `tests/e2e/roadmap/learning-research.spec.ts` để kiểm chứng thêm chế độ `APP_BLUEPRINT`, hiển thị khối Kiến trúc / Bảng Stack Trade-offs / Kỹ năng NexEdu, nút Copy Markdown và lượt hỏi follow-up với Agent 1.

- [x] **Step 2: Chạy các bộ test Database / Redis Fault & Recovery trên Development target đã xác minh**

Run:
```powershell
node scripts/assert-development-env.mjs --service ai --connect
node scripts/with-development-database.mjs --service ai -- pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-operator/jobs/background-job-claim.database.test.ts test/learning-operator/jobs/background-worker-permit.redis.test.ts test/capabilities/ai-capability.database.test.ts
```
Expected: PASS trên đúng AI Development DB & Redis thật.

- [x] **Step 3: Chạy LIVE Web E2E (`learning-research.spec.ts` & `agent-unified-workspace.spec.ts`) và bộ ca LIVE `R01–R12` (partial `503` on 3 retry cases; OpenRouter `research-text` Backup HOLD)**

Run:
```powershell
pnpm.cmd test:e2e tests/e2e/roadmap/learning-research.spec.ts --reporter=list
pnpm.cmd test:e2e tests/e2e/roadmap/agent-unified-workspace.spec.ts -g "guest smoke" --reporter=list
```
Sau đó chạy bộ ca LIVE `research-case-pack.v2.json`, kiểm tra responsive Desktop (`1280x800`) & Mobile (`375x812`), và ghi nhận trung thực trong Execution Report.

- [x] **Step 4: Cập nhật `docs/roadmap/NEXEDU-PHASE-3-EXECUTION-REPORT.md`**

Ghi đầy đủ bằng chứng LIVE trước/sau cho `App Technology Blueprint`, điểm rubric `R01–R12`, citation validity (`EXTERNAL` + `NEXEDU_PUBLIC`), latency p50/p95, token/cost accounting và kết quả DB/Redis fault suites. Chỉ chuyển trạng thái sang `PHASE 3 CLOSED — MULTI-AGENT DEVELOPMENT MVP` khi toàn bộ ngưỡng §7 đạt bằng chứng thực tế.
