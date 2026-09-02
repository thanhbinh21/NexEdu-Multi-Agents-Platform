# NexEdu Discovery & Planning Baseline

**Trạng thái:** CANONICAL historical baseline + strategic master plan hiện hành

**Mốc khảo sát:** 2026-08-19

**Phạm vi:** product, architecture, education domain, AI/Agent research, NFR và roadmap

**Giới hạn:** audit và planning; chưa cho phép triển khai feature, migration hay thay đổi contract

> **Roadmap authority update — 2026-08-30:** [`00-strategic-master-plan.md`](./00-strategic-master-plan.md) là strategic master plan cấp dự án và chưa có plan mới hơn thay thế. Phase 0–6 tiếp tục là historical record; Phase 7 được quản lý tại [`../phases/phase-07/PLAN.md`](../phases/phase-07/PLAN.md), với Role-complete Pilot LMS tại [Phase 7.1](../phases/phase-07/phase-01/PLAN.md).

> **Lifecycle update — 2026-08-28:** baseline evidence trong bộ `01`–`05` được chụp trước Phase 1 và phải được giữ như historical evidence. Live status/next direction nằm tại [master roadmap §0](./06-master-roadmap.md#0-canonical-roadmap-sau-review-phase-4--2026-08-25): Phase 1 `CLOSED`; Phase 2/3 `IMPLEMENTED — EXIT GATE OPEN`; Phase 4 `PARTIAL — SAFE-OFF`; Phase 5 `IMPLEMENTED SUBSTRATE — RUNTIME GATES BLOCKED`; Phase 6 vẫn `NOT STARTED`. Roadmap không tự mở Phase 6 implementation.

## 1. Cách đọc baseline

Baseline này tách ba lớp sự thật:

1. **Intended:** mục tiêu/ý định được nêu trong README, ADR, thesis và plan.
2. **Implemented:** hành vi có thể chứng minh từ source, schema, route, test và config tại `HEAD e68ec45`.
3. **Observed:** hành vi đã chạy hoặc gọi thực tế trong môi trường audit ngày 2026-08-19.

Không được suy luận `Implemented = production-ready`. Một capability chỉ được coi là end-to-end khi đủ contract, authorization, lifecycle, persistence, UI state, test và đường vận hành.

## 2. Bộ tài liệu canonical

| Tài liệu | Vai trò |
|---|---|
| [01-current-state-and-journeys.md](./01-current-state-and-journeys.md) | System map, capability map, actor journeys và broken journeys |
| [02-domain-and-business-rules.md](./02-domain-and-business-rules.md) | Domain lifecycle hiện tại, invariant thiếu và target domain model |
| [03-non-functional-audit.md](./03-non-functional-audit.md) | Security, reliability, data integrity, scale, observability, delivery và UX |
| [04-finding-registry.md](./04-finding-registry.md) | Registry chuẩn hóa cho mọi finding và quyết định KEEP/IMPROVE/REPLACE/REMOVE |
| [05-ai-agent-thesis-opportunities.md](./05-ai-agent-thesis-opportunities.md) | Product thesis, AI/Agent/MCP opportunity map và research gates |
| [06-master-roadmap.md](./06-master-roadmap.md) | Canonical post-Phase-4 roadmap, phase dependencies, scope defer và reusable planning protocol |
| [00-strategic-master-plan.md](./00-strategic-master-plan.md) | Strategic master plan cấp dự án, source of truth cho product direction và phase governance |

Detailed plans: [Phase 1](../phases/phase-01/README.md) `CLOSED`; [Phase 2](../phases/phase-02/README.md) và [Phase 3](../phases/phase-03/README.md) đã implement nhưng Exit Gates còn mở; [Phase 4](../phases/phase-04/README.md) partial safe-off; [Phase 5](../phases/phase-05/README.md) đã được harden ở source và empty-chain nhưng runtime Exit Gates còn mở. Phase 6 vẫn chỉ là treatment-only plan dependency-locked.

## 3. Canonicality của tài liệu cũ

| Khu vực | Trạng thái sau audit | Quy tắc sử dụng |
|---|---|---|
| `README.md` | PARTIAL / cần đồng bộ | Dùng để onboarding kỹ thuật sau khi đã đối chiếu baseline này |
| `plan/audit/*` | HISTORICAL snapshot 2026-08-13 | Giữ làm provenance; không dùng để mô tả current state |
| `plan/01-*`, `02-*`, `03-*` | SUPERSEDED as execution plan | Các quyết định đã làm một phần; backlog còn lại phải đi qua roadmap mới |
| `plan/ke_hoach_phan_tich_va_roadmap_de_tai.md` | SUPERSEDED | Chỉ dùng tham khảo lịch sử phân tích thesis |
| `ideas/DETAI_*` | ACTIVE research charter, PARTIAL current-state drift | Thesis direction còn giá trị; current-state claims được thay bởi tài liệu 05 |
| `ideas/THESIS_PHASE_REFERENCE_MAP.md` | REFERENCE | Không phải execution roadmap; dùng tra cứu research artifacts |
| `docs/decisions/ADR-*` | ACTIVE decision record | ADR vẫn có hiệu lực nếu không mâu thuẫn source; baseline ghi rõ phần thực thi dang dở |
| `docs/discovery/00-strategic-master-plan.md` | ACTIVE strategic master plan | Authority cấp dự án; mọi phase plan phải trace về đây |
| `docs/phases/phase-07/PLAN.md` | ACTIVE master plan | Source of truth cho Phase 7 |
| `docs/phases/phase-07/phase-01/PLAN.md` | ACTIVE sub-phase plan | Source of truth cho Phase 7.1 |
| `tasks/plan.md` | Compatibility pointer | Không chứa plan cạnh tranh; trỏ tới Phase 7/7.1 canonical |
| `tasks/todo.md` | Historical/operational task record | Không phải roadmap authority hoặc authorization để code |

Khi có mâu thuẫn: **source/schema/runtime evidence → ADR còn hiệu lực → baseline này → README/plan lịch sử**.

## 4. Kết luận điều hành

NexEdu hiện là monorepo buildable với một Next.js web client, sáu NestJS services, sáu database owner và bảy shared packages. Payment/enrollment đã có nền tảng outbox + retry/DLQ đáng giữ; assessment đã được nhập vào Learning đúng hướng ADR. Tuy nhiên sản phẩm chưa có một core learning journey đáng tin cậy từ đầu đến cuối.

Năm root problem chi phối roadmap:

1. **Product surface lớn hơn capability thật:** 64 page, 30 action module và nhiều menu cho Community/Q&A/settings, nhưng backend/gateway tương ứng thiếu hoặc là UI giả lập.
2. **Core learning invariants chưa được model hóa:** curriculum không versioned, assessment không lưu answer evidence, completion dựa trên mutable counters và certificate có trigger không đầy đủ.
3. **Trust boundary có lỗ hổng:** role escalation, paid-content access và public media metadata/URL thiếu authorization đúng resource.
4. **Delivery truth không thống nhất:** docs/env/deploy vẫn gọi service đã xóa; CI workflow không tồn tại; smoke runtime không có môi trường self-contained.
5. **Edu/product loop chưa hoàn chỉnh:** course promise thiếu outcomes/completion contract; assessment không có author/start/review/retry flow; transcript pipeline chưa thành learner caption; admin thiếu casework cho core incidents; AI marketing đi trước capability.

Vì vậy recommendation là **reliability-first product core**, chưa mở rộng feature surface và chưa đưa autonomous agent vào write path.

Finding registry sau final delta audit có **38 findings**: giữ nguyên 31 finding technical/domain trước đó và thêm 7 finding product/Edu/AI có repository evidence. Notes/bookmark, wishlist, clone/content library, Question Bank/QTI, LTI và Open Badges không bị biến thành defect; chúng được defer/reject theo evidence hiện có.

## 5. Evidence và mức xác minh

Đã chạy mới tại current state:

- `pnpm inventory`: 14 workspaces; 1 app, 6 services, 7 packages.
- `pnpm test:architecture`: 1 file, 3/3 tests pass.
- `pnpm test`: 21 test files trong workspace packages/services, 114 tests pass; không có frontend test.
- `pnpm lint`: exit 0, 0 errors, 238 warnings (toàn bộ được báo từ web client).
- `pnpm build`: 14/14 Turbo tasks pass; Next.js sinh 64 page routes.
- `pnpm test:smoke`: 1/9 pass; service ports `3001/3002/3003/3004/3006` không chạy, và hai gateway 401 responses thiếu `data`.
- Gateway trực tiếp: `/community/...` = 404, `/qa/...` = 404, `/ai/...` = 401, `/course/...` và `/learning/...` = 502 do upstream không chạy.
- Compose merge/config chưa xác minh được vì `APP_ORIGIN` bắt buộc nhưng thiếu trong audit environment. Không đọc `.env` thật.

Runtime behavior cần database, Kafka, storage provider và SePay sandbox được ghi là **NOT OBSERVED**, dù source/test có thể chứng minh phần triển khai.

Final delta audit còn dùng official LMS/Edu docs, WCAG, 1EdTech standards, learning-science papers và UNESCO/NIST AI guidance để tìm capability category; external feature không được dùng làm bằng chứng rằng NexEdu có defect hoặc để tự động tăng priority.

## 6. Historical freeze rule và current gate

Freeze rule dưới đây là rule tại thời điểm baseline trước Phase 1. Nó đã được thay về execution control bởi [Reusable phase extraction protocol](./06-master-roadmap.md#8-reusable-phase-extraction-protocol) và review/stop conditions của từng phase plan.

Cho tới khi Phase 1 được phê duyệt:

- Không bổ sung feature mới.
- Không thêm service, database, topic hay agent tool.
- Không dùng AI để che failure mode của deterministic core.
- Không chạy migration.
- Mọi thay đổi tương lai phải liên kết finding ID, phase, invariant và verification gate trong baseline này.
