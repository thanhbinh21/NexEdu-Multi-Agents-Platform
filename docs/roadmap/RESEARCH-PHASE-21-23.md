# Research cho Phase 21–23

**Ngày đối chiếu:** 2026-09-19. **Source revision:** `36e0ea1`.
**Trạng thái:** `PLANNING ONLY — đề xuất, chưa triển khai hoặc xác nhận runtime`.
**Authority:** [ROADMAP.md](ROADMAP.md). Research này giải thích lựa chọn cho [Phase 21](../phases/phase-21/PLAN.md), [Phase 22](../phases/phase-22/PLAN.md), [Phase 23](../phases/phase-23/PLAN.md), không thay đổi historical status.

## 1. Kết luận đề xuất

Giữ chuỗi **learning correctness → goal-first workspace → nội dung và Creator workflow dùng được → AI draft feasibility**. Các hướng hiện đại có ích ở đây là learner agency, competency-linked content, accessibility ngay trong workflow và đánh giá AI bằng baseline thực tế. Chưa có bằng chứng cần Agent, Multi-Agent, MCP, vector database hoặc một service AI mới.

```text
Phase 20 runtime gate
        ↓
21: một workspace, đúng goal và next action
        ↓
22: bốn pack đủ chất lượng + Creator tự xuất bản + Discovery có đường học
        ├────────────────────────────────────────→ 24
        └→ 23: đo AI draft → PROMOTE / HOLD / DEFER → 24
```

Đây là lựa chọn thiết kế từ source và tài liệu dưới đây, không phải khẳng định về mức độ phổ biến của toàn thị trường hoặc hiệu quả học tập của NexEdu.

## 2. Hiện trạng đã quan sát trong repository

| Bằng chứng | Hiện trạng và hệ quả cho plan |
|---|---|
| [Phase 20 record](../phases/phase-20/README.md), [task registry](../phases/phase-20/TASKS.md) | Phase 20 còn runtime/recovery gate. Có thể lập kế hoạch 21–23 ngay; chưa được coi các dependency là PASS. |
| [Dashboard overview](../../apps/web-client/src/app/dashboard/overview/page.tsx), [navigation](../../apps/web-client/src/components/dashboard/dashboard-nav.tsx) | Đã đặt goal onboarding/journey lên dashboard nhưng navigation còn course-first. Số course đang học được trình bày với hint “Mục tiêu chưa hoàn tất”; cần sửa đúng ngữ nghĩa trước khi thêm chỉ số. |
| [LearningFoundationPanel](../../apps/web-client/src/components/learning/learning-foundation-panel.tsx) | Có next action nhưng vẫn tải riêng journey/path/practice/retrieval/knowledge state; shared error và mutation refresh cần được kiểm chứng khi đổi goal, partial failure, response đến trễ. Đây là nguy cơ quan sát từ code, chưa phải bug đã tái hiện trong phiên này. |
| [Goal journey policies](../../packages/types/src/goal-journey.ts), [service](../../services/learning-service/src/foundation/goal-journey.service.ts) | Đã có deterministic path/action. Phase 21 cần trình bày đúng projection, không xây recommender hoặc tính mastery ở browser. |
| [Goal pack controller](../../services/course-service/src/goal-pack/goal-pack.controller.ts) | Có create version, list, publish, owner check và Creator eligibility. POST tạo version tăng dần, không phải endpoint autosave draft; input đang yêu cầu một pack khá đầy đủ. Chưa thấy edit/read draft đầy đủ cho Creator trong controller này. |
| [Admin pack screen](../../apps/web-client/src/app/(admin)/admin/learning-foundation/page.tsx), [Studio entry](../../apps/web-client/src/app/studio/page.tsx) | Admin có list/publish pack; Creator có cửa vào draft course. Chưa thấy editor pack trọn vẹn ở các surface đã kiểm tra. Không thể chỉ thêm nút “self-publish” và coi authoring đã xong. |
| [Multi-domain seed](../../services/course-service/src/scripts/seed-phase16-multi-domain.ts), [readiness evidence](../evidence/phase-20/phase-20-content-readiness-2026-09-11.md) | Bốn pack có historical Course-local `READY`; ba pack mở rộng dùng nhiều example/counterexample dạng template và cùng access-course container. Chưa chứng minh chất lượng nội dung hoặc journey đủ producer. |
| [Content verifier](../../services/course-service/src/scripts/verify-phase20-content-readiness.ts), [Learning seed](../../services/learning-service/src/scripts/seed-phase16-foundation.ts) | Verifier chỉ kiểm tra Course-local structure/source. Learning seed này tạo practical/retrieval cho backend pack và learner đã có enrollment; không chứng minh learner mới hoặc ba pack còn lại được provision qua production path. |
| [Learning foundation controller](../../services/learning-service/src/foundation/foundation.controller.ts), [Learning schema](../../services/learning-service/prisma/schema.prisma) | Retrieval item gắn user; API tạo item cho actor hiện tại. Phải phân biệt reusable producer definition với learner queue, không dùng seed mỗi learner làm workflow sản phẩm. |
| [Technology controller](../../services/course-service/src/technology/technology.controller.ts) | Có source, impact, audience, learning need, filters, pagination, ownership, eligibility và mapping check. Publish hiện chỉ kiểm tra unit khi danh sách không rỗng; mục không có mapping chưa bảo đảm một đường học thực thi được. |
| [Lesson AI context](../../services/course-service/src/lib/lesson-ai-context.ts), [transcript worker](../../services/course-service/src/workers/transcript.worker.ts), [env example](../../services/course-service/.env.example) | Có provenance/fallback và tích hợp STT; không đồng nghĩa đã có AI pack authoring. Model mặc định của STT không được kế thừa làm lựa chọn model cho Phase 23. Không đọc secret hoặc gọi provider trong research này. |
| [Web package](../../apps/web-client/package.json), [API client](../../apps/web-client/src/lib/api-client.ts), [E2E config](../../tests/e2e/playwright.config.ts) | Next.js 16.1.4, React 19.2.3, Zod, component primitives và Server Actions đã có; backend là NestJS. Reuse Web → Kong → owner service, Playwright suite một worker; không cần framework hoặc stack mới. |

Một số prose cũ, ví dụ phần “Product truth after Phase 19/20” trong [STRATEGY.md](../product/STRATEGY.md), còn ghi content readiness chưa đóng. Plan dùng evidence ngày 2026-09-11 để ghi nhận **Course-local readiness**, đồng thời giữ nguyên runtime gate mở; không suy diễn thành full readiness hoặc sửa lại lịch sử.

## 3. Research và cách áp dụng

Các nguồn được truy cập ngày 2026-09-19. Phiên bản thư viện/provider cụ thể phải kiểm tra lại khi triển khai; một tài liệu mới không tự tạo lý do nâng cấp dependency.

| Hướng / nguồn chính thức | Điều nguồn hỗ trợ | Quyết định riêng cho NexEdu |
|---|---|---|
| [CAST UDL Guidelines 3.0](https://udlguidelines.cast.org/) | Learner agency, mục tiêu rõ và feedback hướng tới hành động. | Workspace làm rõ “đang hướng tới đâu, đã có bằng chứng gì, cần làm gì tiếp”; explanation mở theo nhu cầu. Không dùng UDL để claim learning effectiveness. |
| [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) | Tiêu chí kiểm chứng cho keyboard, focus, reflow, target size, status/error và accessible authentication. | Chọn WCAG 2.2 AA cho các journey trong scope; đánh giá cả manual lẫn automated, không coi axe pass là chứng nhận toàn ứng dụng. |
| [Next.js — Updating Data](https://nextjs.org/docs/app/getting-started/updating-data), [React — useEffect](https://react.dev/reference/react/useEffect) | Server Actions hỗ trợ mutation/pending; effect cleanup giúp ngăn stale response trong fetch. | Reuse stack hiện có; explicit mutation lifecycle và context identity. Không optimistic mastery/publish; chỉ phản ánh thành công sau kết quả owner service. |
| [1EdTech CASE 1.1](https://standards.1edtech.org/case/), [công bố 2025](https://www.1edtech.org/1edtech-article/new-case-11-standard-empowers-educators-to-connect-learning-standards-with-courses) | Chuẩn trao đổi competency, association và rubric giúp nối nội dung với năng lực. | Giữ claim/concept/unit/criterion có stable identity và version. Chỉ tham khảo hướng thiết kế; CASE import/export/certification chưa có nhu cầu và ngoài scope. |
| [Anthropic — Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) | Bắt đầu bằng giải pháp đơn giản; workflow xác định phù hợp tác vụ có bước rõ. | Một model call trên nguồn đã chọn, structured draft, human review. Không thêm orchestration theo tên dự án. |
| [Gemini — Structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) | JSON Schema hỗ trợ cấu trúc output; vẫn cần kiểm tra ngữ nghĩa ở ứng dụng. | Schema validation và citation validation là hai gate khác nhau. Gemini là một ứng viên vì code có provider integration, không mặc định được chọn hoặc có credential. |
| [Anthropic — Demystifying evals](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | Evaluation cần task set, grader và xem xét biến thiên giữa các lần chạy. | Dùng human-reviewed benchmark riêng cho draft; đo sửa lỗi, thời gian review và chi phí, không chỉ số JSON hợp lệ. Không cần xây agent để áp dụng nguyên tắc eval. |
| [OWASP — Prompt Injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/) | Dữ liệu đầu vào có thể điều khiển output; RAG không loại bỏ rủi ro này. | Source text là untrusted data; model không có tool hay quyền ghi, apply/publish được backend kiểm soát độc lập. |
| [Google — Web Vitals](https://web.dev/articles/vitals) | LCP, INP, CLS cần phân biệt field measurement với lab diagnostics. | Đo performance cho workspace trong verification; không gọi một lần chạy local là field p75 PASS. |

## 4. Các lựa chọn đã cân nhắc

| Bài toán | Phương án chọn | Phương án chưa chọn và trade-off |
|---|---|---|
| Phase 21 workspace | Tái tổ chức route/component hiện tại quanh canonical journey; Server Actions tiếp tục qua Kong. | Chỉ đổi màu/layout nhanh nhưng giữ fragmentation. Viết lại app/BFF lớn tăng migration, auth và cache risk khi chưa cần. |
| Phase 22 authoring | Editor theo trường, save/resume DRAFT, references chọn từ owner APIs; publish preflight có version. | Tiếp tục JSON/CLI ít code nhưng không đáp ứng Creator. Headless CMS mới tăng DB, đồng bộ và vận hành, chưa giải quyết Learning producer ownership. |
| Phase 22 Discovery | Curated source + explicit concept/unit mapping + đường học hợp lệ. | News feed thuần túy không đóng learning loop. Crawler/RAG/ranking cá nhân hóa tạo thêm freshness, SSRF, cost và evaluation scope. |
| Phase 23 draft | Baseline template trước; thử một lời gọi LLM giới hạn vào unit text với source bundle cố định. | Template-only vẫn là fallback hợp lệ. Multi-step/RAG/agent chỉ đáng cân nhắc sau khi chứng minh simple workflow thiếu khả năng, ngoài roadmap này. |

Các hướng chọn giữ khả năng rollback bằng route/component hoặc feature flag, tránh thay service/database ownership. Tính năng bổ sung trong Phase 22/23 phải additive, giữ `ApiResponse<T>` và contract hiện hành.

## 5. Dependency, giả định và mốc quyết định

- **Giả định làm việc:** ưu tiên đồ án/development baseline, giao diện tiếng Việt, một người triển khai tuần tự; chưa có deadline, ngân sách AI hay cam kết reviewer từ user.
- **Blocker triển khai 21:** runtime correctness gate Phase 20 chưa đóng. UX-only residual chuyển 21 với owner cụ thể; evidence/producer bug vẫn thuộc owner cũ.
- **Blocker đóng 22:** learner mới phải đi hết workflow bằng production path, Creator không cần SQL/CLI để soạn và publish, từng claim có producer hợp lệ. Thiếu reusable retrieval definition/provisioning phải được chốt ở task contract, không che bằng seed.
- **Blocker chạy AI thật:** Phase 22 manual baseline, reviewer đủ chuyên môn, nguồn được phép dùng, provider/model còn hỗ trợ, credential hợp lệ và quota/cost cap được xác định. Nếu thiếu, ghi `DEFER`; không cản đường 22 → 24.
- **Ước lượng sơ bộ, không phải cam kết:** 21 khoảng 6–9 ngày công; 22 khoảng 10–16; 23 khoảng 4–7 sau khi có baseline và quyền chạy thử. Không gồm sửa blocker Phase 20, thời gian chờ reviewer hoặc nghiên cứu người học. Đánh giá lại sau task đầu mỗi phase.

## 6. Ranh giới kiểm chứng

Phiên lập kế hoạch chỉ đọc source/config example/schema/tests và tra cứu tài liệu. Không chạy test/build/lint/browser/server/database, không seed/migration, không gọi model; không có runtime PASS mới.

Các plan con quy định verification cho giai đoạn sau. Evidence khi thực hiện phải ghi revision, environment, role, pack/producer/policy versions, scenario, expected/actual và artifact truy cập được. Tách `IMPLEMENTED`, `RUNTIME_ACCEPTED`, `PRODUCT_VALIDATION`, `RESEARCH_EVIDENCE`; trạng thái này không thay thế nhau. Phase 19 vẫn `HOLD`, human learning effectiveness vẫn `NOT_EVALUATED`.
