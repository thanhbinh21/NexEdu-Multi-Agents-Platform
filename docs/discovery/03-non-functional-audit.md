# Non-Functional Audit

> **Historical snapshot notice:** số liệu và gap trong tài liệu này thuộc baseline `HEAD e68ec45`. Phase 1 tại `HEAD 0f40953` đã đóng các trust/delivery gaps được ghi trong closeout, khôi phục CI và disposable smoke. Các gap còn mở cho Phase 2/3 phải lấy từ [finding status overlay](./04-finding-registry.md#2-post-phase-1-status-overlay) và detailed phase plans, không suy từ bảng pre-Phase-1 bên dưới.

## 1. Security & privacy

### Trust boundaries

| Boundary | Current control | Gap | Priority |
|---|---|---|---|
| Browser → Kong | JWT verification, injected identity/role, rate limit trên route | Kong error body thiếu `data`; route inventory drift | P1 |
| Kong → service | Services trust injected headers | Đúng với architecture; phải ngăn direct public exposure của service ports | P1 operational |
| Service → internal API | `x-internal-secret` guard | Shared coarse secret, chưa scoped caller/action; internal response shape không đều | P2 |
| Student → instructor role | Instructor request + direct self-upgrade | Elevation of privilege/product policy bypass | P0 |
| Learner → paid content | Enrollment checks phân tán | Learning curriculum và public media có bypass | P0 |
| Uploader → course/lesson | user auth + client-supplied IDs | Không verify instructor ownership/existence | P1 |
| SePay → Payment | Webhook signature/amount/order state | Nền tảng tốt; thiếu full reconciliation/refund policy | P1 |
| Admin → payout | role guard | Transition/allocation integrity không đủ; bank data plaintext | P0/P1 |

Threat categories nổi bật:

- **Elevation of privilege:** direct instructor role upgrade.
- **Information disclosure/IDOR:** paid curriculum/media by guessed course/lesson/media ID.
- **Tampering/integrity:** payout allocation ambiguity; client-declared upload MIME/size.
- **Repudiation:** payout settlement thiếu external reference/evidence; một số internal writes không idempotent.
- **Denial of service:** Kafka retry delay `sleep` giữ consumer partition; upload không resumable.

Không đọc `.env` thật. Example env không chứa real secrets nhưng còn biến service đã xóa, làm tăng nguy cơ cấu hình nhầm.

## 2. Reliability & consistency

Điểm mạnh cần giữ:

- Database-per-service được tôn trọng.
- Payment completion và paid enrollment dùng transactional outbox.
- Consumer enrollment/earning có unique/idempotency layers.
- Retry topics + DLQ tồn tại; health/trace/log helpers được chuẩn hóa một phần.

Gap hệ thống:

- Không có end-to-end reconciliation cho payment → enrollment → earning → notification.
- Completion/certificate không event-complete và không có reconciler.
- Course counters/curriculum mutable tạo eventual inconsistency không thể tự chứng minh.
- Outbox polling status claim tốt, nhưng `FAILED` tiếp tục retry vô hạn theo tick sau khi đạt max attempts; semantics “terminal failed” không rõ.
- Kafka retry thực hiện `sleep` trong handler, khóa partition 5–60 giây và giảm throughput.
- Course/Media multi-write và cross-service reference cleanup thiếu atomicity/compensation.
- Gateway hoạt động khi upstream tắt trả 502; chưa có local runtime orchestration được smoke test tự khởi động.

## 3. Scalability & performance

Chưa có production telemetry/load baseline, vì vậy đây là risk assessment, không phải measured bottleneck.

| Area | Static observation | Scale risk | Needed evidence |
|---|---|---|---|
| Web | 64 pages, 90 client components, page authoring >1k lines | JS/state complexity, rerender, maintainability | Bundle/CWV/browser profile |
| Search/catalog | Prisma pagination/cache có tồn tại | ILIKE/offset and cache invalidation under growth | Query plans, p95, hit rate |
| DB | Nhiều index/unique hợp lý, nhưng projections mutable | Hot rows on counters; transaction contention | DB metrics, explain plans |
| Kafka retry | Handler sleeps per failed message | Partition head-of-line blocking | Lag/throughput test |
| Outbox | Polling batches 20, serial publish | Backlog recovery chậm | backlog drain benchmark |
| Upload/video | 100 MB single direct upload, no multipart/transcode | Large video failure, poor adaptive playback | upload success and playback QoE |
| Community helpers | Client/server action lấy 50 posts rồi sort aggregate | Không scale; hiện capability đã xóa | Remove/defer |

Không tối ưu trước khi có SLO/baseline. Phase 1 chỉ thêm instrumentation và fix correctness-bound performance risks.

## 4. Observability & operations

Hiện có:

- `trace_id` và structured logger ở nhiều paths.
- Auth AuditLog, Payment OrderEvent, FailedEvent/DLQ admin surfaces.
- Health endpoints.

Thiếu:

- Metrics chuẩn cho request latency/error, Kafka lag/retry/DLQ, outbox backlog/age, payment-enrollment lag, certificate blocks, media processing.
- Distributed trace propagation được chứng minh end-to-end.
- Correlation view từ order → event → enrollment → earning.
- Alert thresholds/SLO/error budget.
- Runbook cho broker outage, SePay mismatch, stuck outbox, missing enrollment, payout reconciliation và certificate repair.
- CI workflow; `.github/workflows` hiện không có file.

Minimum SLO candidates cần product/ops phê duyệt:

- Protected API availability ≥ 99.9% theo tháng (loại planned maintenance).
- p95 catalog/read API < 500 ms; command API < 1 s, không gồm provider latency.
- 99% completed payment tạo entitlement trong 60 s; 100% được reconcile trong 15 phút.
- 99% eligible completion nhận certificate trong 60 s; 100% được reconcile trong 15 phút.
- DLQ/outbox oldest age alert theo criticality; không để payment/enrollment silent failure.

## 5. Testability & delivery

Observed baseline:

| Gate | Result | Interpretation |
|---|---|---|
| Architecture fitness | 3/3 pass | Enforces no cross-DB import, internal guards/Kong basics ở mức tĩnh |
| Unit/workspace tests | 114 pass | Strong nhất ở Media, Learning assessment và Payment; Auth/Course domain coverage rất mỏng |
| Frontend tests | 0 | 64 routes không có automated behavioral coverage |
| Lint | 0 errors, 238 warnings | Gate không fail trên warnings; hook/dead import debt tập trung web |
| Build | 14/14 tasks pass | Compile/type/build health tốt |
| Smoke | 1/9 pass | Runtime services không chạy; Kong contract mismatch được quan sát |
| CI | Missing | Không có automated merge quality gate trong repository |
| Compose config | Not verified | Required `APP_ORIGIN` thiếu; audit không đọc secret env |

Test gaps critical:

- Auth status enforcement và role transition.
- Course publish/version/counter invariants.
- Paid-content authorization ở Learning/Media.
- Assessment concurrent submit và evidence history.
- Completion trigger từ assessment + reconciliation + certificate race.
- Payout concurrent allocations/transitions.
- Contract tests cho mọi Kong route/ApiResponse.
- Browser golden paths và accessibility.

## 6. UX quality as NFR

- Capability visibility phải dựa trên enabled backend contract; không build-visible menu cho route 404.
- Mọi command cần deterministic pending/success/error/retry state; không “đã lưu” giả lập.
- User-facing errors không nhắc tên microservice.
- Student phải thấy entitlement/payment/assessment/certificate state và remediation cụ thể.
- Instructor publish guard phải nói rõ blocker theo domain rule.
- Admin cần queue/action evidence thay vì dashboard breadth.
- Static source xác nhận learner `VideoPlayer` chưa render caption `<track>` hoặc transcript dù Course có transcript jobs/artifacts. Với prerecorded instructional video có audio, caption đồng bộ là accessibility gate theo [WCAG 2.2 SC 1.2.2](https://www.w3.org/WAI/WCAG22/Understanding/captions-prerecorded); browser/screen-reader conformance vẫn **NOT OBSERVED**.
- `AUTO_CONTEXT` phục vụ AI grounding không phải accessible transcript. UI/API phải giữ content-kind/provenance label và không silently substitute.

## 7. Delivery risk summary

NexEdu compile được nhưng chưa deployable/releasable theo nghĩa production: deploy script vẫn yêu cầu env của service đã xóa, production compose cần env chưa được validate trong audit, CI bị xóa, smoke không self-contained và P0 trust/integrity findings chưa được xử lý. Không nên gọi current state là MVP-ready trước Phase 1 exit criteria.
