# ADR-018: Phase 23 safe draft-assistance foundation

## Current Creator authoring extension — 2026-10-23

Theo authorization hiện hành tại Master Plan và [Creator Plan 6](../../tasks/plans/creator/06-ai-authoring-assistance.md), Creator metadata được mở Gemini Free Tier trong development/test với brief có cấu trúc và explicit provider consent. Đây là extension riêng; không promote unit assistance, R8/R9 hoặc image generation. Các checkpoint mock-only/no-provider phía dưới là lịch sử đối với extension này.

- Reuse text transport với chế độ `singleAttempt` riêng: đúng một candidate, không retry/fallback, deadline tối đa 30s; default timeout/retry của các consumer cũ không đổi. Cấu hình/key metadata riêng, flag mặc định off, model có Free Tier và xác nhận project chưa billing bắt buộc. Quyền hiện hành và owner boundary giữ nguyên; không tự gửi nội dung riêng tư hoặc fetch URL/media.
- `CourseMetadataProposal` có thêm GENERATING/FAILED qua additive CHECK migration. Course commit reservation + receipt + quota trước network rồi thả khóa; tối đa 10 lượt/actor/ngày UTC, kể cả lỗi. Replay không dispatch lại. Lỗi/gián đoạn không sinh text giả; manual authoring luôn dùng được.
- Snapshot `sourceContext` giữ brief/source text theo định dạng có version và source hash; đọc được proposal v1 cũ. Strict output giới hạn đúng field/Chapter ID đã chọn. Creator có thể gửi edited `overrides` đúng tập Apply; receipt hash gồm các giá trị chỉnh, original AI patch bất biến, creatorEdits giữ lineage owner-only. CAS/atomic partial Apply/one revision/immutable published snapshots không đổi.
- Thumbnail chỉ upload/crop ở Web trong scope này; xác nhận trước upload, kiểm độ phân giải crop nguồn và giữ crop khi lỗi. Media tiếp tục sở hữu file, Course sở hữu draft/version. Không thêm quyền cho AI quyết định publish, price, grading hoặc entitlement.

Bounded Gemini/API/browser evidence đã chạy; usefulness/tiết kiệm thời gian vẫn **HUMAN VALIDATION PENDING**. Contract, test commands và giới hạn cụ thể ở Creator Plan 6.

## Status

Accepted for implementation; provider evaluation remains `DEFER`.

## Date

2026-09-20

## Context

Phase 23 cần thử nghiệm một proposal cho một learning unit từ source excerpt mà Creator đã review. Phase 22 đã có draft/version contract và preflight, nhưng chưa có provider budget, credential, reviewer assignment hoặc corpus đủ để tuyên bố AI feasibility.

Entry disposition ban đầu là `DEFER`: provider call cần corpus, reviewed sources, reviewer, credential/model/quota và approved budget riêng; implementation default-off không tự cấp quyền chạy evaluation. Cần một implementation slice có thể ship an toàn mà không làm đường manual authoring phụ thuộc AI.

## Decision

Triển khai foundation trong Course Service với các ranh giới sau:

- `DraftAssistanceProposal` được lưu tách khỏi `LearningUnit`; proposal có source bundle metadata/hash, schema/prompt version, provider/model, usage và trạng thái review.
- API chỉ chạy qua Web → Kong → Course, kiểm tra owner/role, DRAFT status, optimistic `updatedAt` và source bundle phải pin vào source reference của unit.
- Model output chỉ được phép bảy field nội dung: `summary`, `mentalModel`, `examples`, `counterexamples`, `misconceptions`, `tradeoffs`, `verificationCues`.
- Source citations phải tham chiếu source ID do server derive; provider không được cấp URL, quyền apply, assessment, requirement hoặc publish command.
- Creator có diff/review, chỉnh sửa, Reject hoặc explicit Apply vào DRAFT. Publish vẫn là thao tác riêng qua Phase 22 preflight.
- Feature flag `DRAFT_ASSISTANCE_ENABLED=false` và provider `disabled` là mặc định. Credential draft assistance tách khỏi credential STT.
- Gemini adapter chỉ là provider implementation được cấu hình riêng; không dùng credential STT suy ra quyền, không retry vô hạn, không log source excerpt/raw model payload.
- Migration/deployment status phải kiểm tra ở owner schema và development runtime; record thiết kế 2026-09-20 không chứng minh trạng thái apply hiện tại.

## Alternatives Considered

### Giữ hoàn toàn tài liệu DEFER

- Ưu điểm: không thêm schema/API/UI.
- Nhược điểm: không đóng được implementation contract, không kiểm tra được revision/source/safety boundary.
- Bị loại: foundation default-off cung cấp giá trị engineering mà không giả mạo benchmark AI.

### Gọi provider thật ngay và dùng STT credential hiện có

- Ưu điểm: có thể có demo nhanh.
- Nhược điểm: sai data-policy boundary, chưa có cost cap/reviewer/corpus và dễ biến demo thành evidence giả.
- Bị loại: không đạt entry conditions của quyết định này.

### Tạo AI service/queue/vector database mới

- Ưu điểm: mở rộng được sau này.
- Nhược điểm: tăng attack surface, latency và operational scope cho một one-call experiment.
- Bị loại: giữ adapter trong Course Service theo baseline Phase 23.

## Consequences

Manual authoring và publish Phase 22 không bị phụ thuộc migration/provider khi flag tắt. Khi đủ credential, quota, cost cap, reviewer và corpus, team có thể bật provider ở development, chạy P23-03 benchmark, rồi mới quyết định mở rộng UI rollout. Hiện tại chưa có cơ sở để `PROMOTE_LIMITED`.

## Creator metadata design amendment — 2026-10-23

**Disposition: Creator Plan 6 P6.1/P6.2 TECHNICAL ACCEPTANCE PASS (2026-10-23).** Đây là extension thiết kế riêng; không nới allowlist bảy field, GoalPack/unit foreign keys, API hoặc provider authorization của unit-content assistance lịch sử. Không phải R6 Legacy Simplification, R8 AI Help hoặc R9 Agent. Runtime/test evidence và giới hạn còn mở được ghi tại [Creator Plan 6](../../tasks/plans/creator/06-ai-authoring-assistance.md).

- Course sở hữu model `CourseMetadataProposal` riêng, API và migration additive; Web → Kong → Course giữ identity và `ApiResponse<T>`. Reuse `runCreatorWorkflowCommand`, canonical hashing và khóa draft Course, không gọi adapter unit/provider hoặc tạo AI service riêng.
- Actor phải có current account ACTIVE, Gateway/Auth role chính xác CREATOR, credential row ACTIVE và sở hữu Course/proposal; không dùng INSTRUCTOR alias hoặc Admin bypass để mở assistance. Kiểm quyền trước read/create/reject/apply và receipt replay; Auth outage fail closed. Proposal bind actor/course/base revision, selected context/targets/base values/hash và mock/prompt/schema/usage lineage.
- Chỉ cho `courseTitle`, `courseDescription`, `sectionTitles` của Chapter ID đã tồn tại, đúng Course và chưa removed. Strict schema ở mọi cấp; không cho field/ID ngoài target, không sửa cấu trúc, lessons, giá, support, grading, entitlement hoặc publish state. Giới hạn proposal V1 riêng: Course title 3–120, description 10–4.000, section title 2–120; tối đa 50 section và context được chọn tối đa 8.000 ký tự. Không thay contract manual authoring cũ vốn chưa có upper bound thống nhất.
- Chỉ dùng context text Creator chủ động chọn và xác nhận; không tự fetch URL, dump whole draft hoặc lấy CV/application, learner Q&A, payment, secret/private media/video. Raw context/patch không vào logs/command receipt; Course-owned proposal snapshot phục vụ review có access control. Text diff được render như text, không thực thi HTML/lệnh trong context hoặc output. Không claim phát hiện được mọi secret người dùng tự dán.
- `COURSE_METADATA_ASSISTANCE_ENABLED=false` và `COURSE_METADATA_ASSISTANCE_MODE=disabled` là mặc định. V1 chỉ có disabled/mock; mock cần flag true và environment development/test. Mọi config khác fail closed. Không fallback sang config/adapter cũ, không đọc credential provider cho mock; zero provider calls/usage là test invariant. Provider evaluation P6.3 chưa authorize.
- Creator xem diff, chọn từng target (mặc định chưa chọn) và explicit Apply. Một proposal có một terminal Apply cho tập target đã chọn, kể cả chỉ chọn một phần; target chưa chọn giữ nguyên, muốn dùng thêm cần proposal mới. Không nhận text patch tùy ý từ client. Cancel chỉ đóng UI; explicit Reject lưu audit, không sửa draft.
- Apply mới bắt buộc expected revision khớp proposal và current draft, source/base values/IDs còn đúng. Reuse Course lock/transaction và primitive ghi draft phù hợp để cập nhật metadata overlay/selected Chapter titles, tăng đúng một revision, chuyển proposal APPLIED và lưu receipt trong cùng transaction. Không gọi nối tiếp HTTP saves hoặc nested transactions. Lỗi bất kỳ rollback toàn bộ; immutable published CourseVersion giữ nguyên.
- Receipt theo actor/command ID: cùng operation/course/proposal/revision/selection canonical trả acknowledgement cũ với `replayed=true`, không mutation; cùng key khác ý định trả 409 `COMMAND_REUSED`. Kiểm exact replay sau authorization/ownership nhưng trước terminal-state, revision và feature-mode gate để mất response sau commit vẫn recovery được ngay cả khi flag đã tắt. New apply off hoặc key mới trên terminal proposal bị chặn.
- Stale revision trả 409, giữ proposal/context/local input để so sánh, không tự merge/rebase. UI không Generate trên unsaved draft hoặc Apply đè local edits/autosave; unknown network outcome phải retry nguyên command/đọc kết quả, không sinh key mới tự động. Closing UI không hủy một command đã commit.
- CreatorCredential ACTIVE cho phép Creator tự publish Course/Skill sau Course readiness bằng command riêng theo Master Plan 2026-10-22; metadata assistance không yêu cầu Admin duyệt từng tài nguyên. Creator Learning Path/canonical mapping vẫn có review riêng. Manual authoring/publish không phụ thuộc flag, model hoặc provider.

P6.1/P6.2 được nghiệm thu trong development bằng 90/90 Course focused tests, Course/Web builds, Prisma validation, Playwright MCP trên owner flows và Browser → Kong → Course API trên development DB. Mixed metadata Apply ghi Course title và tên Chapter hiện có trong cùng revision; CAS stale, exact replay và same-key/different-selection được kiểm chứng riêng. Kill switch thật trả mode disabled, từ chối create và giữ nguyên proposal count. Plan 3 tiếp tục **TECHNICAL ACCEPTANCE PARTIAL** ngoài các dependency liên quan đã kiểm chứng; provider evaluation/API calls trong P6.3 vẫn cần authorization riêng. **HUMAN VALIDATION PENDING.** Historical benchmark phía dưới không cấp quyền provider cho metadata.

## G1 provider ownership amendment — 2026-10-30

Provider transport, credential lookup, routing, Redis quota and durable provider request/attempt usage now belong to independent AI Service and its own Neon database. Course retains input/source-rights validation, proposals, explicit Apply, CAS and publish decisions. Learning metadata endpoint remains a keyless compatibility proxy; neither caller owns a fallback provider key. This changes the transport topology, not Creator consent, source-use, domain validation or benchmark/promotion gates. See [ADR-001 G1 amendment](ADR-001-consolidate-ai-into-learning-service.md#g1-topology-amendment--2026-10-30) and [Final Review & Closure](../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md). Current G1 disposition is **PARTIAL**; no production/provider-money/phase authorization follows.

## Frozen benchmark boundary — migrated 2026-10-02

Historical P23-01/P23-03 protocol `p23-01-freeze-2026-09-20`: 24 cases (16 development + 8 held-out), 3 repeats mỗi held-out, 8 negative cases; cùng claim/source/rubric với manual/template baseline. Rubric correctness/source support/alignment/clarity/usefulness, mỗi chiều 0–2. Report mọi run, không best-of-three; source/prompt/schema/model/run/reviewer lineage bắt buộc, không PII/submission/secret/answer key.

Historical development override đã authorize Gemini `gemini-3.5-flash`: 30s timeout, 4,000 output tokens, 40-call cap, USD 2 cap, no retry; persistence mock, không DB write. [Report và raw bundle](../evidence/phase-23/p23-03-2026-09-20/P23-03-REPORT.md) ghi 32/40 runs, 9 successful, 23 failed (21 rate-limit), 8/8 negatives PASS; human review/manual timing/verified USD cost missing. Disposition vẫn PARTIAL/DEFER, không diễn giải là chưa từng gọi provider.

Frozen promotion criteria: all mandatory safety cases PASS, no fabricated citation/critical factual defect, ≥80% held-out outputs usable after light edit, median rubric ≥8/10, median total time ≥20% lower than manual/template within approved cost cap. Không đổi threshold theo held-out results. Mọi tiếp tục provider/evaluation cần authorization và revalidation credential/quota/budget/reviewer; cleanup không mở M5 hoặc feature rollout.
