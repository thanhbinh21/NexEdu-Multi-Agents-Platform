> **HISTORICAL AUDIT / REGISTER ONLY - final reconciliation 2026-10-10.**
> Current product direction, phase dependencies and next work package are defined only in [NexEdu Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md). Old authority/status/model/backlog statements below describe their dated scope; do not resume them. Historical technical findings, acceptance limitations and closure evidence are preserved.

# M1 — Product Commitment & Platform Responsibility

> **Current reference reconciliation — 2026-10-04:** M1 CLOSED và D01–D11/closure/evidence giữ nguyên. [Master Roadmap §4](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md#4-progression-và-dependency) giữ progression M1–M9: M4 closure reconciliation/NOT CLOSED; M5–M9 chưa mở. M5 AI/Agent optional và M7 evaluation trong record dưới là stage mapping lịch sử: nay M5 audit AI, M7 Agent decision, M8 selected Agents, M9 conditional coordination/evaluation; M6 vẫn cohesion nhưng thêm hardening toàn M1–M5. Research/claim responsibility đi xuyên stage, không chờ M9 nếu Agent bị reject/defer. Không đổi product invariants, residual obligations hoặc closure M1; chỉ đạo mới không mở stage.

> **Historical authority note — cleanup 2026-10-02:** record này giữ audit/implementation/evidence đúng ngày và closure của stage; baseline/checkpoint cũ không phải current product state. Current progression: [Master Roadmap](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md#authority-map), M1–M3 CLOSED, M4/M5 chưa mở. References tới tài liệu superseded đã chuyển sang phần tối thiểu còn giữ; historical acceptance/residual nằm tại M1 §16.

Ngày audit: **2026-09-29**. Baseline: `b57bccc` + working tree chưa commit.

**Implementation: CLOSED.** D01–D11 là product contract được chấp thuận cho M1 theo chỉ đạo implementation ngày 2026-09-29. Exit Gate đạt cho product commitment và platform responsibility theo completion record bên dưới; current authenticated runtime acceptance vẫn là handoff R09.

Đầu vào: [Master Product Roadmap](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md). Implementation M1 đồng bộ contract giữa tài liệu, source/UI wording và canonical-data policy. Không đổi API response/schema shape hay historical acceptance; public discovery có thể loại acceptance/development records theo policy M1, còn direct detail và history được giữ. Không mở M2 và không tiếp tục Plan 3.

## 1. Kết luận audit

**NexEdu hiện là nền tảng Course và learning evidence đã có một vòng knowledge-first hữu hạn, chưa phải knowledge platform bao phủ rộng hay đã được chứng minh hiệu quả học.** Plan 1–2 đã đóng các luồng kỹ thuật quan trọng; vấn đề M1 là chốt những gì NexEdu thực sự chịu trách nhiệm cung cấp, không làm lại các luồng đó.

### Long-term Product Direction — adopted in M1

> NexEdu là một **knowledge-first personalized learning platform cho kiến thức công nghệ**, có knowledge foundation do platform/Admin quản lý. Người dùng tìm phần kiến thức cần học, học từ nguồn có trách nhiệm, thử áp dụng và nhận bước tiếp theo dựa trên nhu cầu/evidence. Creator trước hết là user, sau đó mở rộng kiến thức và trải nghiệm học. Free foundation là giá trị cốt lõi; Course là một resource/container, không phải knowledge authority.

Định hướng này không khóa NexEdu vào JavaScript, Web hoặc corpus hiện có. Audience khởi đầu là **người đã có nền lập trình cơ bản**; language/domain và prerequisite cụ thể thuộc từng phạm vi knowledge. Các domain có thể tăng dần theo nhu cầu, coverage, chất lượng và năng lực duy trì thực tế. Tầm nhìn rộng không đồng nghĩa mọi domain đã được hỗ trợ ngay.

### Initial Supported/Validation Scope — adopted for validation, not yet supported-live

Phạm vi đầu tiên được chọn để kiểm chứng model, evaluation và journey là **Web/request-response với ví dụ JavaScript**: đọc HTTP exchange, phân biệt thành công/rỗng/lỗi, nhận biết request race và cancel/retry có giới hạn. Prerequisite JavaScript chỉ áp dụng cho phạm vi này. Đây không phải giới hạn dài hạn hoặc danh mục foundation đã khóa. Chỉ gọi là supported-live sau khi quality, free path, response promise và runtime của scope được xác minh.

Chỉ được quảng bá phạm vi này là supported-live sau khi coverage, chất lượng, khả năng phản hồi và runtime được kiểm chứng. Source dùng để xác định baseline và chi phí kiểm chứng ban đầu; không dùng để suy ra NexEdu chỉ nên phục vụ nội dung đang có. M2 có quyền audit và đề xuất mở rộng sang Java Core, HTTP, Backend, Database, Web hoặc cụm khác khi product value và coverage cho thấy hợp lý; không bắt buộc phải có nội dung sẵn mới được xem xét.

Ba phân biệt cần giữ:

1. Giới hạn claim hỗ trợ/kiểm chứng ban đầu ở những tình huống đã chọn; giữ định hướng dài hạn cho kiến thức công nghệ. Bốn miền backend/auth/SQL/frontend đang có chưa chứng minh một chương trình Web/API đầy đủ, nhưng sự thiếu đó không loại chúng khỏi foundation tương lai.
2. “Không cần Creator” phải hiểu là không phụ thuộc tuyển được Creator bên ngoài hoặc bán được Course. Platform vẫn cần người có chuyên môn chịu trách nhiệm nội dung và phần review đã hứa.
3. Phân biệt **học hữu ích**, **đã có bằng chứng cho một yêu cầu**, và **đã được kiểm chứng độc lập**. Không buộc mọi lượt khám phá phải kết thúc bằng mastery, cũng không hứa verification vượt khả năng reviewer hiện tại.

M1 không lấy AI/Agent, graph hay marketplace lớn làm tiền đề giải quyết các vấn đề này. M1 giữ M5 thành quyết định riêng, tùy chọn và có thể `DEFER/REJECT`; M1 không tạo AI/Agent commitment hoặc claim về value. Các kết luận dưới đây chỉ mô tả capability và bằng chứng hiện có.

## 2. Phạm vi evidence và trạng thái thực tế

Đã đọc source quyết định audience/entry, public foundation, goal placement/path, resource discovery, Creator application, Admin foundation, practical review và commercial promise; đối chiếu Plan 1–3, strategy, learning model, capability register và các ADR/evaluation liên quan. Đây không phải security audit, content review từng bài hoặc nghiệm thu runtime toàn hệ thống.

Implementation đã chạy source/UI review, Playwright MCP và các API/health check mới; runtime ban đầu `ERR_CONNECTION_REFUSED` không còn là trạng thái hiện tại. Web, Course Service và Learning Service trả health/readiness thành công; Auth health trả `200` nhưng Auth readiness trả `503` với `Auth database is not ready`. Prisma Auth ghi `P1011: No credentials are available in the security package` khi kiểm tra development database, nên authenticated journey và direct DB parity chưa được nghiệm thu. `pnpm verify:canonical` hiện trả `READY`; chi tiết và giới hạn nằm ở E16/§15. Không chạy production operation, migration, seed hoặc reseed.

Quy ước dùng xuyên tài liệu:

- **SOURCE:** behavior hoặc điều kiện hiện diện trong source; chưa đồng nghĩa chạy đúng trên runtime hiện tại.
- **HISTORICAL ACCEPTANCE:** kết quả có ngày và phạm vi trong register, không phải kết quả chạy lại ở M1.
- **CURRENT RUNTIME (LIMITED):** kiểm tra chạy mới trên revision hiện tại cho đúng route/journey được nêu; không đại diện cho toàn hệ thống hoặc persona chưa được xác thực.
- **PRODUCT GAP:** phần trách nhiệm/value còn thiếu hoặc chưa được chứng minh, kể cả khi feature đã pass kỹ thuật.
- **PROPOSED:** quyết định sản phẩm cần review; chưa phải policy đã triển khai.
- **UNKNOWN:** thiếu bằng chứng để kết luận, không diễn giải thành fail hoặc pass.

### Evidence register

| ID | Evidence và vị trí | Kết luận sử dụng được |
|---|---|---|
| E01 | [M1 product contract (migrated)](M1-product-commitment-and-platform-responsibility.md), [research charter](../../../docs/research/CHARTER.md), [Master product direction](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md) | Direction trước ưu tiên người đã biết code, backend reasoning, Course là container. Đây là định hướng, chưa chứng minh nhu cầu thị trường. |
| E02 | [Homepage](../../../apps/web-client/src/app/page.tsx), [goal onboarding](../../../apps/web-client/src/components/learning/goal-onboarding.tsx), [login](../../../apps/web-client/src/app/login/page.tsx) | UI phân biệt nhu cầu tự nhập với published coverage; timeframe là kế hoạch, không đảm bảo outcome. `INTERVIEW`, `BEGINNER` hoặc free-text không chứng minh coverage tương ứng. Login copy được thu hẹp theo published scope trong M1. |
| E03 | [Canonical corpus](../../../scripts/seed/canonical-content.ts) — `GOAL_PUBLIC_WEB_API_FOUNDATION` và bốn pack chuyên biệt | Corpus định nghĩa 5 pack: backend retry, auth/session, SQL, frontend async và public Web/API. Public pack có 4 standalone Unit với prerequisite JavaScript cơ bản và HTTP; các pack còn lại dùng Course references. Đây là số lượng trong source corpus, không phải inventory database/live catalog. |
| E04 | [Canonical publisher resolution](../../../scripts/seed/canonical.ts) — `resolvePackUnitPin`; [Goal Pack controller](../../../services/course-service/src/goal-pack/goal-pack.controller.ts) | Standalone content không cần Course để truy cập nhưng seed vẫn lấy owner từ Creator của một Course. Admin có quyền publish. Chưa thể suy ra platform editorial ownership độc lập. |
| E05 | [Placement/path policy](../../../packages/types/src/goal-journey.ts) — `projectGoalPlacement`; [journey service](../../../services/learning-service/src/foundation/goal-journey.service.ts) — `getCurrent` | Path dùng published pack được chọn; placement xác định coverage theo key và tách foundation-first/evidence-first. Không phải hệ thống hiểu mọi goal tự do hoặc tìm lộ trình tối ưu toàn platform. |
| E06 | [Resource ranking](../../../packages/types/src/goal-resource-discovery.ts), [discovery](../../../apps/web-client/src/components/learning/goal-resource-discovery.tsx), [learning bridge](../../../apps/web-client/src/lib/learning-resource-bridge.ts) | Đã có mapping đa resource, eligibility/reason và lọc stale/unavailable; giá không là đầu vào ranking. Không đủ để claim hiệu quả recommendation. |
| E07 | [Auth signup](../../../services/auth-service/src/auth/auth.service.ts), [Creator application](../../../services/auth-service/src/instructor-request/instructor-request.service.ts), [Creator application UI](../../../apps/web-client/src/app/creator/apply/page.tsx), [Creator registration UI](../../../apps/web-client/src/app/register/creator/page.tsx), [dashboard layout](../../../apps/web-client/src/app/dashboard/layout.tsx) | Auth vẫn tách `LEARNER/CREATOR`; UI nói rõ Learner chưa gửi application trên cùng account và cảnh báo không tạo account thứ hai vì history/access chưa chuyển. Creator có thể học và đóng góp free, Course proposal là optional, approval không chứng nhận nội dung. |
| E08 | [Admin foundation](<../../../apps/web-client/src/app/(admin)/admin/learning-foundation/page.tsx>), [readiness validator](../../../services/course-service/src/goal-pack/goal-pack.controller.ts) — `validateGoalPackReadiness` | Admin surface đọc framework/path/pack và có publish. Validator kiểm cấu trúc, nguồn và requirements; không chứng minh nguồn đúng, quyền sử dụng hợp lệ hoặc đã được chuyên gia review. |
| E09 | [Practical review](../../../services/learning-service/src/foundation/foundation.controller.ts) — `reviewSubmission` | Source chặn Admin review trực tiếp, chỉ cho tác giả task review; đồng thời có logic independent verification dựa số reviewer. Không có bằng chứng luồng này cung cấp được nhiều reviewer độc lập cho task mới. Đây là capacity/claim gap cần audit sau, không sửa quyền trong M1. |
| E10 | [M1 product contract (migrated)](M1-product-commitment-and-platform-responsibility.md), [knowledge policy](../../../packages/types/src/knowledge-state.ts), [ADR-015](../../../docs/decisions/ADR-015-unified-claim-level-knowledge-state.md), [ADR-007](../../../docs/decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [ADR-009](../../../docs/decisions/ADR-009-completion-decision-certificate-media-contracts.md) | Self-report, reading, completion, certificate và verified knowledge có ý nghĩa khác nhau; lịch sử và quyền học cần được bảo toàn. |
| E11 | [Support promise](../../../packages/types/src/phase2.ts), [Course detail](../../../apps/web-client/src/app/courses/[slug]/page.tsx), [Plan 2 acceptance (migrated)](M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries) | Có value/support promise, public contribution không Course, authoring/version và earnings đã được nghiệm thu ở phạm vi kỹ thuật. Capacity support và willingness-to-pay chưa được chứng minh. |
| E12 | [Plan 1 closeout (migrated)](M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), [purchase closeout](M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), [Master product authority](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md) | Plan 1 CLOSED gồm public/free, goal/evidence, multi-resource, purchase/access và bridge. Provider settlement và human outcomes bị loại khỏi acceptance này. Không mở lại toàn bộ finding trước implementation. |
| E13 | [Plan 3 residual / M1 §16](M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), [scoped guard](../../../packages/nestjs-common/src/guards/internal.guard.ts), [eligibility helper](../../../services/course-service/src/lib/auth-client.ts), [Auth readiness](../../../services/auth-service/src/health/health.controller.ts), [Payment reconciliation](../../../services/payment-service/src/reconciliation/reconciliation.service.ts) | Plan 3 có code từng phần và handoff chưa closed. Không gọi mọi finding cũ là “chưa implement”, cũng không nhận helper/build là full acceptance. |
| E14 | [Payout controller](../../../services/payment-service/src/payout/payout.controller.ts), [ADR-004](../../../docs/decisions/ADR-004-payment-model-reframing-reconciliation.md), [ADR-011](../../../docs/decisions/ADR-011-sepay-and-google-oauth-boundaries.md) | Có điều kiện bật payout và settlement surface; callback/access acceptance không chứng minh tiền đã đến/hoàn/rút thật. |
| E15 | [ADR-016](../../../docs/decisions/ADR-016-engineering-evaluation-phase-19.md), [Inherited W2 acceptance / M1 §16](M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), [P23 benchmark](../../../docs/evidence/phase-23/p23-03-2026-09-20/P23-03-REPORT.md) | Engineering fixture khác human outcome. W2 giữ independent acceptance mở; AI benchmark là `PARTIAL / DEFER`, không có human review/manual timing đầy đủ. |
| E16 | Current M1 checks in §15: Web, Kong, Course/Learning/Auth health, public APIs, `pnpm verify:canonical` và selected Playwright MCP journeys | Có runtime evidence mới cho public/guest paths và canonical serving state. Auth readiness/DB đang fail; authenticated learner/Creator/Admin, direct DB parity, end-to-end paid operation và broad runtime acceptance vẫn chưa được xác minh. |

### Current product state

| Nhóm | Trạng thái có căn cứ | M1 không được suy ra |
|---|---|---|
| Học và khám phá public | SOURCE + HISTORICAL ACCEPTANCE Plan 1/2 + CURRENT RUNTIME (LIMITED) cho pack/API public và course catalog. | Toàn knowledge nền đã đủ, mọi prerequisite đều free hoặc platform có editorial team sẵn sàng. |
| Goal/evidence/personalization | SOURCE + HISTORICAL ACCEPTANCE cho curated mapping; CURRENT RUNTIME (LIMITED) cho guest intent được giữ tới login và public-pack scope. | Goal ngoài coverage đã được lưu bởi account, hiểu mọi mục tiêu, đảm bảo học ít nhất hoặc hiệu quả hơn Course/search. |
| Creator/public contribution/Course | SOURCE + HISTORICAL ACCEPTANCE Plan 2; CURRENT RUNTIME chỉ xác nhận wording public của application/registration. | User lifecycle đã thống nhất, authenticated submission, review/support đủ capacity hay ecosystem có demand thật. |
| Commerce/access | SOURCE + HISTORICAL ACCEPTANCE cho development boundary. | Sẵn sàng vận hành marketplace/settlement thật. |
| Admin/governance/operations | SOURCE review; Admin wording phân biệt publish readiness với editorial/rights/expert review. Authenticated Admin runtime chưa được xác minh do Auth readiness fail. | Admin có thể thay chuyên gia hoặc toàn residual đã giải quyết. |
| Product validation/research | Có preparation và rehearsal; human effectiveness chưa có bằng chứng trong hồ sơ đã đọc. | Product-market fit, retention lift, tối ưu personalization hoặc Agent hiệu quả. |

## 3. Contradictions và product gaps

| ID / ưu tiên | Mâu thuẫn hoặc gap | Evidence và tác động | Quyết định liên quan |
|---|---|---|---|
| F01 / MUST | Chưa tách audience/direction dài hạn khỏi coverage ban đầu: vừa có nguy cơ hứa quá rộng, vừa có nguy cơ khóa vision vào corpus JavaScript hiện có. | E01–E03 xác định baseline và prerequisite của nội dung hiện tại, không xác định trần product vision. Cần công bố scope đang hỗ trợ mà vẫn cho phép mở domain có căn cứ. | D01–D03. |
| F02 / MUST | Public access bị đồng nhất với platform foundation. | E04/E08: có quyền và nội dung không chứng minh accountability, review hay continuity nếu tác giả rời đi. | D04–D05. |
| F03 / MUST | “Học khi chưa có Creator” chưa giải quyết người phản hồi practical. | E09/E15: tác giả task là reviewer, independent review chưa được chứng minh. Foundation có nguy cơ kết thúc ở hàng chờ không ai xử lý. | D05/D08. |
| F04 / MUST | “Creator là user” chưa đi hết lifecycle. | E07: Creator học được nhưng learner phải tạo account khác để apply. Mất continuity danh tính/lịch sử và gây hiểu nhầm contributor phải là người bán Course. | D06. |
| F05 / MUST | Nhập goal tự do dễ bị hiểu thành hỗ trợ goal đó. | E05: coverage có phạm vi cụ thể. Không nên hứa job-ready/interview-ready hoặc thời hạn đạt goal từ một lựa chọn trên form. | D02/D03/D08. |
| F06 / MUST | Free foundation dễ thiếu phần cuối cần để hoàn thành lời hứa. | E03/E09: phần chuyên sâu gắn Course và practical cần người; đọc miễn phí không đồng nghĩa vòng học nền miễn phí đã đủ. | D07/D08. |
| F07 / HIGH | Đã có bridge nhưng chưa có tiêu chuẩn chung để giữ/bỏ entry point. | E02/E06/E12: goal, Course, news, community có liên kết nhưng vẫn có copy/cam kết không đồng nhất. Không nên kết luận toàn bộ chúng rời rạc hoặc đều đã coherent. | D09; disposition C01–C14. |
| F08 / MUST | Publish readiness có thể bị diễn giải là knowledge đáng tin. | E08/E15: URI/version và rubric đủ field không thay editorial correctness hoặc quyền tái sử dụng. | D04/D05. |
| F09 / MUST | Plan 3 cũ dễ trở thành toàn backlog mới hoặc bị bỏ sạch. | E13/E14: implementation đã có một phần, acceptance còn thiếu. Cần carry forward theo outcome, không restart Plan 3. | D10; dependency R01–R10. |
| F10 / MUST | Technical success dễ trở thành claim hiệu quả học/AI/commercial readiness. | E10–E15: các record có scope khác nhau, không có cơ sở suy rộng. | D11; claim matrix. |

## 4. Product decisions accepted for M1

D01–D11 là policy được chấp thuận cho M1 implementation theo yêu cầu của lượt này. Chúng chốt responsibility và acceptance; không chốt schema, API, graph, storage, framework hay exact UI.

### D01 — Audience khởi đầu theo nền tảng lập trình, không theo một ngôn ngữ cố định

**Chọn:** ưu tiên người đã có nền lập trình cơ bản, như sinh viên đã làm bài tập/app nhỏ hoặc junior cần củng cố kiến thức công nghệ. Audience dài hạn không bị khóa vào JavaScript; mỗi domain công bố điều kiện vào riêng. “Mới bắt đầu” trong audience khởi đầu có thể là mới với một chủ đề, không nhất thiết chưa từng lập trình. Guest có thể đọc mà chưa cần tài khoản.

**Phạm vi kiểm chứng đầu:** người biết JavaScript cơ bản và các thao tác bất đồng bộ phù hợp với ví dụ Web/request-response hiện có. E01/E03 hỗ trợ lựa chọn baseline này; không chứng minh người dùng Java hoặc domain khác nằm ngoài vision. Lý do ưu tiên người có nền lập trình là họ có thể sử dụng mental model/practical để lấp khoảng hổng mà chưa cần một chương trình nhập môn toàn diện.

**Chưa cam kết trong scope đầu:** học code từ zero, chuyển nghề toàn diện hoặc hỗ trợ ngay mọi stack/ngôn ngữ. Đây là giới hạn phục vụ hiện tại, không phải loại trừ vĩnh viễn. Senior vẫn có thể dùng nhưng không là chuẩn thiết kế ban đầu. Nhu cầu nhóm đích cần được kiểm chứng, chưa là market validation.

### D02 — Mở rộng foundation theo coverage; kiểm chứng trước bằng một cụm nhu cầu hữu hạn

**Direction:** foundation có thể bao gồm nhiều cụm kiến thức công nghệ. Mỗi cụm được nhận vào cam kết hỗ trợ khi có nhu cầu/outcome rõ, prerequisite phù hợp, đường học free đủ dùng, chất lượng, phản hồi và người duy trì. Không cố định foundation bằng danh sách pack đang có.

**Initial scope đề xuất:** hiểu request/response, phân biệt thành công/rỗng/lỗi, tránh response cũ ghi đè context mới và cancel/retry có giới hạn. Không hứa toàn bộ Web reliability. Basic JavaScript là prerequisite của lát kiểm chứng này; prerequisite chuyên đề thiết yếu bên trong nó phải có đường free.

**Căn cứ và quyền mở rộng:** E03 có bốn standalone Unit nên lát này giúp kiểm chứng sớm với ít khoảng trống hơn; đó là lý do chọn thứ tự, không phải lý do giới hạn vision. M2 được audit và đề xuất Java Core, HTTP, Backend, Database, Web… kể cả chưa có corpus. Ưu tiên dựa trên nhu cầu, giá trị nền tảng/prerequisite, coverage gap và capacity biên tập/review; scope mới chỉ thành supported-live khi đạt gate tương ứng. Không mặc định mở tất cả các cụm cùng lúc.

Backend retry/idempotency tiếp tục là ứng viên evaluation vì E01/E15 có baseline; auth/SQL hiện là resource mở rộng nhưng có thể trở thành foundation khi audit cho thấy phù hợp. Không xóa nội dung hữu ích hoặc đổi research baseline âm thầm. Mở coverage sản phẩm và thay phạm vi evaluation là hai quyết định riêng.

### D03 — Giá trị khác Course/search nằm ở vòng học có trách nhiệm

**Chọn:** NexEdu tuyển chọn kiến thức vừa đủ cho nhu cầu, chỉ rõ prerequisite/phạm vi, nối practice với phản hồi và dùng bằng chứng để giải thích bước tiếp theo. Search Internet vẫn là nguồn bổ sung; Course vẫn phù hợp người muốn lộ trình chuyên sâu. NexEdu không cần tuyên bố thay thế hai lựa chọn đó.

Đây là giá trị dài hạn có thể áp dụng cho nhiều language/domain. Web/request-response chỉ là nơi kiểm chứng đầu tiên được đề xuất; khi M2 mở rộng foundation, mỗi cụm mới phải phục vụ cùng vòng học có trách nhiệm, không chỉ làm catalog lớn hơn.

**Căn cứ:** E05/E06/E10 có nền để giữ context và evidence qua nhiều lượt học. **Trade-off:** curated coverage nhỏ hơn search nhưng trách nhiệm chất lượng rõ hơn. Đây là khác biệt thiết kế cần kiểm chứng bằng khả năng giải quyết nhu cầu và công sức người học; chưa được quảng cáo “nhanh hơn/tốt hơn”.

### D04 — Foundation là một cam kết nội dung được platform duy trì

**Chọn:** “NexEdu Knowledge Foundation” gồm những kiến thức cốt lõi platform nhận trách nhiệm tuyển chọn, giải thích, kiểm tra chất lượng, công bố phạm vi và sửa sai. Có thể tự biên soạn, thuê chuyên gia hoặc dùng nguồn ngoài hợp lệ; không đồng nghĩa platform sở hữu mọi tri thức hay phải viết lại tài liệu chính thức.

**Căn cứ:** E03/E04/E08. Source của Unit, người viết, bên chịu trách nhiệm phục vụ và reviewer là các trách nhiệm khác nhau về mặt sản phẩm. **Không chọn:** coi seed là sản phẩm hoàn chỉnh; publish qua Admin đồng nghĩa “được chuyên gia bảo chứng”; khóa knowledge foundation vào tài khoản một Creator. M2 chọn cách tổ chức và vận hành, không phải M1.

### D05 — Platform chịu trách nhiệm cuối; Admin điều phối, chuyên gia chịu trách nhiệm chuyên môn

**Chọn:** mỗi phạm vi foundation có content owner và người đủ chuyên môn review. Admin quản lý trạng thái, nhận báo lỗi, điều phối sửa/gỡ/tái công bố và giải quyết quyền/support. Một người có thể kiêm nhiệm trong quy mô nhỏ, nhưng phải nói rõ khi chưa có review độc lập. Không tự tạo role kỹ thuật mới chỉ để phản ánh trách nhiệm.

**Vòng trách nhiệm tối thiểu:** trước công bố phải kiểm nguồn/quyền sử dụng, scope, prerequisite và phương thức phản hồi; khi có lỗi nghiêm trọng phải hạn chế phần gây hại, thông báo ảnh hưởng và đưa đường thay thế; khi sửa phải review tác động lên người đang học và kết luận cũ. Có owner và mốc review theo tốc độ thay đổi của chủ đề, không lấy một timestamp làm cam kết tự động cập nhật.

**Căn cứ:** E08–E10. Không hứa knowledge luôn đúng hoặc cập nhật tức thì. Trường hợp thiếu người review không được tự nâng Admin thành người chấm hoặc dùng AI làm người xác nhận. Platform phải thu hẹp/tạm dừng promise cần reviewer, đồng thời giữ đường học có ích và nói rõ giới hạn.

### D06 — Contributor là hành vi đóng góp; Creator là trách nhiệm xuất bản

**Chọn:** một user có thể học, báo lỗi, góp giải thích, rồi xin chịu trách nhiệm xuất bản nội dung hoặc cung cấp trải nghiệm. Không bắt buộc từng mua Course, đạt mastery, có doanh thu hay tốt nghiệp một lộ trình để làm contributor/Creator. Creator có thể đóng góp free hoàn toàn.

**Căn cứ:** E07/E11 đã bỏ Course proposal bắt buộc nhưng còn account split. **Lifecycle đích:** học/khám phá → đóng góp có phạm vi → xét năng lực/trách nhiệm phù hợp → publish và duy trì → sửa/cập nhật hoặc dừng đóng góp; learning history của cùng người cần liên tục. Contributor không tự có quyền publish, chấm hoặc truy cập dữ liệu learner khác. Thiết kế eligibility và hợp nhất account để M3/M4 audit riêng.

### D07 — Creator bổ sung giá trị; Course không phải knowledge authority

**Chọn:** public knowledge là nội dung học truy cập được; learning resource là bất kỳ nguồn phù hợp giúp giải quyết nhu cầu; Course là gói cấu trúc/nội dung với outcome, version và quyền truy cập; Creator experience là phần chuyên môn, feedback, project hoặc hỗ trợ do người đóng góp chịu trách nhiệm. Course có thể free, trả phí hoặc nằm ngoài foundation.

**Căn cứ:** E06/E10/E11. Creator bổ sung ví dụ, góc nhìn, kinh nghiệm, chuyên sâu và hỗ trợ; không bắt mọi đóng góp lặp lại foundation để được bán. Nội dung ngoài foundation được phép có giá trị riêng nhưng không tự trở thành platform-endorsed hay tự mở rộng coverage. Mâu thuẫn kiến thức cần đối chiếu nguồn và phạm vi; attribution/quyền sử dụng phải rõ trước reuse. Không hứa platform tiếp quản bản quyền nội dung Creator khi họ rời đi.

### D08 — Free đủ cho lời hứa nền; paid mua phần tăng thêm

**Chọn:** kiến thức cốt lõi, ví dụ, nguồn, prerequisite chuyên đề, luyện tập/phản hồi chuẩn và lưu tiến trình của cụm foundation phải free. Đọc không cần account; account có thể cần để lưu và nhận feedback theo actor. Không coi đăng ký là paywall và không dùng mua hàng làm bằng chứng hiểu biết.

**Review chuyên gia:** nếu kết luận foundation đã hứa bắt buộc human review, platform phải bố trí capacity free trong phạm vi đã công bố. Nếu chưa có capacity, chỉ cam kết học/thử áp dụng với phản hồi chuẩn và ghi “chưa được review”, không hứa verified goal rồi bán bước cuối. Phải giữ nguyên chuẩn đạt khi báo trạng thái chưa đủ; không hạ rubric để giả hoàn tất.

**Căn cứ:** E03/E09–E12. Paid hợp lý cho project sâu, feedback cá nhân, mentoring hoặc support được mô tả rõ, có người cung cấp. Không mặc định mọi Course trả phí đều có các dịch vụ đó. Giá trị và willingness-to-pay cần bằng chứng sau, không suy từ giá hoặc số order fixture.

### D09 — Một promise, nhiều điểm vào; không ép mọi resource thành goal

**Chọn:** explore public trước, theo goal khi cần theo dõi tiến bộ; assessment phục vụ feedback/kết luận cụ thể; discovery tìm resource có liên hệ; community giải quyết vướng mắc/chia sẻ cách hiểu; technology giải thích thay đổi liên quan; commerce mở quyền phần bổ sung. Không hoạt động nào tự tạo mastery chỉ vì đã xem, thảo luận hoặc trả tiền.

**Căn cứ:** E05/E06/E12. Một bài technology ngoài scope có thể tồn tại trong discovery nhưng không được diễn giải là lộ trình được hỗ trợ. Có một bước tiếp theo ưu tiên trong goal, còn resource khác là lựa chọn có lý do; không để catalog/news/purchase cạnh tranh làm authority cho việc cần học.

### D10 — Carry forward trách nhiệm thiết yếu của Plan 3, không tiếp tục Plan 3 riêng

**Chọn:** Plan 3 đã dừng tại execution line hiện tại; giữ lịch sử `PAUSED / NOT CLOSED`. Residual được đánh giá lại theo promise mới và giao M2/M3/M4/M6, chỉ xử lý khi stage đó được duyệt. Không chép nguyên P3-A–P3-K thành một backlog phải chạy lại.

**Căn cứ:** E13/E14. Code đã có phải được kiểm phạm vi/acceptance trước khi tạo việc mới. Safe-off chỉ hợp lệ cho capability chưa hứa cung cấp; không được dùng để bỏ trách nhiệm với quyền học, dữ liệu hay giao dịch đã phát sinh.

### D11 — Claim theo evidence, không theo tên capability

**Chọn:** thesis có thể mô tả mô hình tích hợp goal–knowledge–evidence và prototype có traceability; acceptance kỹ thuật phải ghi đúng revision/scenario. Chưa claim tối ưu học, hiệu quả retention, được chuyên gia thẩm định độc lập, marketplace vận hành thật hoặc Agent tốt hơn baseline khi thiếu dữ liệu.

**Căn cứ:** E10–E15. Baseline nghiên cứu backend có thể hẹp hơn product foundation nhưng phải ghi rõ quan hệ và giới hạn khái quát hóa. M1 không đổi corpus/nhánh nghiên cứu đã freeze. AI-assisted content hoặc nhánh tên Agent không tự chứng minh agentic value; số service/graph/framework không là đóng góp học thuật tự thân.

## 5. Supported vs unsupported scope

Long-term Product Direction bao trùm kiến thức công nghệ và cho phép mở rộng từng domain. Bảng dưới mô tả **Initial Supported/Validation Scope và các ứng viên mở rộng**, không phải danh sách giới hạn lâu dài. “Validation scope” là phạm vi sản phẩm được chọn để kiểm chứng; “đã có” là source/history, không thay runtime/editorial evidence. Chỉ nâng thành supported-live sau verification của stage tương ứng; chưa hỗ trợ hiện tại không đồng nghĩa loại khỏi vision.

| Nhu cầu / đối tượng | Disposition sản phẩm | Đã có / còn thiếu trước khi hứa |
|---|---|---|
| Người biết JS muốn đọc HTTP exchange và phân biệt status/body | ỨNG VIÊN FOUNDATION FREE / VALIDATION ĐẦU TIÊN | E03 có Unit; cần review chất lượng, prerequisite và end-to-end free journey. JS là điều kiện của lát này, không của mọi user NexEdu. |
| Phân biệt loading/empty/error, request race và cancel/retry | CÙNG INITIAL SCOPE ĐỀ XUẤT | E03 có ba Unit tiếp nối; không suy thành năng lực thiết kế mọi distributed system hoặc trần coverage dài hạn. |
| Người đã biết một phần muốn học đúng gap | CAM KẾT TRONG COVERAGE | E05 có placement/evidence; phải giải thích thiếu evidence khác thiếu kiến thức, learner được chọn cách học khác. |
| Chỉ tìm một giải thích, chưa muốn đặt goal | CAM KẾT KHÁM PHÁ PUBLIC | Standalone path đã nghiệm thu; không bắt assessment hoặc Course completion. |
| Backend retry/idempotency và verification | ỨNG VIÊN EVALUATION VÀ MỞ RỘNG FOUNDATION | Có corpus/rehearsal; M2 có thể đưa outcome phù hợp vào foundation sau audit coverage/free path. Không đổi study baseline âm thầm. |
| Auth/session, SQL, frontend rộng hơn | RESOURCE HIỆN CÓ; CÓ THỂ PHÁT TRIỂN FOUNDATION | Có pack/Course references; M2 đánh giá outcome, prerequisite và trách nhiệm phục vụ, không mặc định chỉ dành cho chuyên sâu/paid. |
| Java Core, HTTP, Backend, Database, Web và các cụm công nghệ phù hợp khác | THUỘC HƯỚNG MỞ RỘNG; CHƯA CLAIM SUPPORTED-LIVE | M2 được audit/đề xuất theo nhu cầu và coverage, kể cả corpus chưa có; cần free foundation đủ dùng, chất lượng, owner và capacity trước cam kết phục vụ. |
| Phỏng vấn, sẵn sàng đi làm, chuyển nghề | CHƯA CAM KẾT | `INTERVIEW`/career copy không chứng minh interview program. Có thể đọc tài nguyên liên quan nhưng không hứa outcome nghề nghiệp. |
| Học lập trình từ zero | NGOÀI AUDIENCE KHỞI ĐẦU, CHƯA CAM KẾT JOURNEY | Có thể xem lại khi có nhu cầu, prerequisite program và capacity; không loại trừ dài hạn. |
| Goal thuộc language/domain chưa có coverage đã kiểm chứng | CHƯA HỖ TRỢ GOAL ĐÓ Ở HIỆN TẠI | Báo giới hạn trung thực; có thể trở thành ứng viên mở rộng. Không yêu cầu đổi sang JavaScript để được tính là user mục tiêu dài hạn. |
| Review chuyên gia không giới hạn, cập nhật mọi công nghệ tức thì | KHÔNG CAM KẾT | Capacity chưa biết; phải công bố phạm vi support và trách nhiệm freshness. |
| Public contribution không bán Course | CAM KẾT HƯỚNG CREATOR | Plan 2 đã có workflow; user-to-Creator continuity cần hội tụ. |
| Giao dịch/payout thật, certification nghề nghiệp | KHÔNG CLAIM TỪ BASELINE NÀY | Payment boundary/certificate kỹ thuật không đủ. Chỉ mở phạm vi thương mại khi điều kiện vận hành được chứng minh. |

## 6. Responsibilities by role

Đây là phân công trách nhiệm sản phẩm, không phải thiết kế role/permission. “Platform owner”, “content owner” và “reviewer” có thể là trách nhiệm kiêm nhiệm; không mặc định thêm account type.

| Chủ thể | Chịu trách nhiệm | Giới hạn | Bằng chứng trách nhiệm cần có |
|---|---|---|---|
| Platform/product owner | Chọn coverage, cam kết free/paid, cung cấp nguồn lực biên tập/review, quyết định rút bớt promise khi không đáp ứng. | Không tuyên bố “platform chỉ hosting” để thoái trách nhiệm foundation. | Danh mục outcome được cam kết, owner và disposition phần chưa đủ. |
| Content owner của foundation | Tuyển chọn nguồn hợp lệ, nội dung/prerequisite, theo dõi freshness, xử lý lỗi và impact lên learner. | Không tự gọi nội dung đúng/độc lập chỉ vì mình publish. | Review nội dung và lịch/trigger cập nhật; quyết định sửa/rút có rationale. |
| Reviewer chuyên môn | Đánh giá đúng phạm vi chuyên môn, phản hồi dựa tiêu chí, chỉ rõ uncertainty/conflict. | Không tự cấp quyền thương mại, không giả reviewer độc lập khi cùng người/thiếu evidence. | Nhận xét/decision truy được về nội dung hoặc bài làm và giới hạn đánh giá. |
| Admin/operations | Tiếp nhận báo lỗi, moderation, phân công xử lý, support/access, vận hành và escalation đúng trách nhiệm. | Không mặc nhiên là chuyên gia mọi domain hoặc người có quyền sửa mọi kết luận. | Case có người xử lý, reason, kết quả và cách learner theo dõi; privacy được giữ. |
| Learner/user | Chọn nhu cầu, cung cấp context, tự làm practice khi dùng làm evidence; báo lỗi/challenge kết luận. | Không cần trả phí để báo lỗi; không tự khai là được verified. | Có thể biết đang học gì, còn thiếu evidence nào và hành động tiếp theo. |
| Contributor | Góp ví dụ, source, thảo luận hoặc báo lỗi trong phạm vi cho phép. | Đóng góp không tự thành knowledge chuẩn hoặc quyền review learner. | Attribution và trạng thái contribution rõ. |
| Creator | Chịu trách nhiệm nội dung/trải nghiệm của mình, nguồn/quyền dùng, cập nhật và support đã hứa; có thể chỉ đóng góp free. | Không bắt learner mua để lấp phần nền đã hứa; approval hồ sơ không chứng nhận mọi nội dung. | Promise và thực tế phục vụ khớp nhau, có phương án khi ngừng hỗ trợ. |

Khi Creator rời đi: platform vẫn duy trì foundation mình đã nhận trách nhiệm; nội dung Creator xử lý theo quyền sử dụng và quyền học đã cam kết. Có phương án thay thế/thông báo/hỗ trợ, không mặc định lấy lại toàn bộ nội dung hoặc xóa lịch sử learner.

## 7. FREE/PAID boundary

| Thành phần | Boundary đề xuất | Điều không được làm |
|---|---|---|
| Foundation trong scope D02 | Free: giải thích, ví dụ/phản ví dụ, nguồn, prerequisite chuyên đề, practice và phản hồi chuẩn. | Chỉ mở preview, giấu phần thiết yếu rồi gọi đường học đó hoàn chỉnh. |
| Goal/progress/evidence cá nhân | Free trong foundation; đăng nhập để lưu trạng thái được phép. | Bán quyền thấy mình còn thiếu gì hoặc dùng chi trả để nâng knowledge state. |
| Review bắt buộc để đạt lời hứa nền | Platform bảo đảm trong giới hạn đã công bố, hoặc chưa hứa kết luận đó. | Đổi “cần reviewer” thành mua Course ngầm; hạ chuẩn đạt vì thiếu người. |
| Public Creator knowledge | Giữ access theo lời hứa publication; attribution và nguồn rõ. | Đồng nhất public với platform-endorsed; tùy tiện đổi quyền nội dung người học đang dựa vào. |
| Course free | Một hình thức gói nội dung; quyền học/tiến trình có boundary riêng. | Bắt mọi public Unit phải ghi danh Course. |
| Course paid/project chuyên sâu | Có thể bán chiều sâu, trình tự/project chất lượng, nội dung nguyên bản hoặc phương pháp chuyên môn. | Bán cùng lời hứa nền thiếu phần cuối; suy giá trị chỉ từ số giờ/số bài. |
| Feedback/mentoring/support cá nhân | Paid nếu phạm vi, người cung cấp, capacity, thời gian và giới hạn rõ. | Ngầm hứa support trên mọi Course hoặc vô hạn. |
| Báo lỗi, tranh chấp quyền học, sửa kết luận sai | Trách nhiệm platform/owner, không là upsell. | Thu phí để sửa lỗi platform hoặc phục hồi quyền đã có. |
| Certificate | Chứng nhận theo chính sách Course đã công bố. | Bán mastery hoặc tự quảng cáo tương đương năng lực nghề nghiệp được công nhận. |

Knowledge foundation không bắt buộc phải tặng mọi nội dung chuyên sâu. Một resource paid vẫn có thể phù hợp nhất cho nhu cầu ngoài free scope; phải nói rõ đó là scope khác và phần tăng thêm, không tạo nhu cầu giả bằng cách rút thiếu foundation.

## 8. Capability disposition và coherence

`KEEP` giữ giá trị và boundary đã có; `IMPROVE` thay phần chưa đáp ứng promise; `MERGE` hội tụ trải nghiệm/trách nhiệm, chưa quyết định gộp code; `SAFE-OFF` chưa cho hoạt động nhạy cảm khi chưa đủ bằng chứng; `DEFER` chưa đưa vào scope; `REMOVE` bỏ lời hứa/flow không còn giá trị sau kiểm tra impact. Dispositions dưới đây được chấp thuận ở cấp product contract; M1 không tự xóa code, bật capability nhạy cảm hoặc thay historical acceptance.

| ID / capability | Disposition | Vai trò trong promise / lý do | Điều kiện và stage nhận |
|---|---|---|---|
| C01 Public Pack/Unit và foundation | KEEP + IMPROVE | Có giá trị trước mua; thiếu platform accountability/coverage. E03/E04/E08. | M2: đủ outcome D02, editorial ownership và lifecycle. |
| C02 Goal/placement/knowledge state | KEEP + IMPROVE | Evidence định hướng học; wording phải giới hạn coverage. E05/E10. | M3: ngoài scope không giả match; labels không hứa nghề nghiệp. |
| C03 Multi-resource discovery và next action | KEEP + MERGE ở journey | Discovery bổ sung lựa chọn; canonical next action điều phối goal. E06. | M3: không hai nơi đưa chỉ dẫn mâu thuẫn, lý do và quyền truy cập rõ. |
| C04 Assessment/practical/retrieval | KEEP + IMPROVE | Feedback và evidence có provenance; không dùng mọi loại cho mọi kết luận. E09/E10. | M2 chốt mức kiểm chứng; M3 xử lý continuity/reviewer gap; không mở exact quiz redesign tại M1. |
| C05 Course/catalog/authoring/version | KEEP | Gói chuyên sâu có giá trị, history cần bảo toàn. E10/E11. | M3/M4: Course là resource/container, không bắt đầu mọi journey bằng mua/ghi danh. |
| C06 Creator profile/eligibility/Studio | KEEP + IMPROVE | Public-only contribution đã có; profile approval không là content endorsement. E07/E11. | M4: responsibility đúng phạm vi; M3/M4 continuity cùng user. |
| C07 Learner/Creator account-intent trải nghiệm | MERGE ở lifecycle | Application hiện đòi tài khoản riêng; không cần duy trì mental model hai con người. E07. | M3/M4: giữ history/access, audit cách chuyển riêng; chưa quyết định role model. |
| C08 Community và Course Q&A | KEEP + MERGE ở context | Một bên thảo luận kiến thức, một bên hỗ trợ theo Course. Có bridge thật. E06/E12. | M3/M4: context và escalation rõ; không ép gộp hai domain, không mở social feed lớn. |
| C09 Technology discovery | KEEP có giới hạn + IMPROVE | Cập nhật có nguồn dẫn về nhu cầu học; không là news product độc lập. E06. | M3: relevance/freshness/ngoài scope rõ; trend không tự thành recommendation. |
| C10 Admin foundation/moderation/support | IMPROVE + MERGE trách nhiệm điều phối | Có surface nhưng trách nhiệm biên tập và remediation chưa đầy đủ. E08/E13. | M2 nội dung, M3 quyền/evidence, M4 contributor/commercial; không xây Admin Agent mặc định. |
| C11 Commerce/order/enrollment/earnings | KEEP boundary + IMPROVE lời hứa | Giữ quyền đã có; transparent paid value. E11/E14. | M4 trước vận hành paid thật; M3 bảo vệ learner/access hiện có. |
| C12 Payout/refund execution và recovery hàng loạt chưa accepted | SAFE-OFF cho activation chưa đủ gate | Không biến trạng thái nội bộ thành tiền thực hoặc repair đúng. E13/E14. | M4/M6: verification theo tác vụ; không trì hoãn nghĩa vụ với giao dịch đã có. |
| C13 Media/notification/session/recovery | KEEP + IMPROVE cần thiết | Hỗ trợ truy cập nội dung và tiếp tục đúng việc; notification không là authority. E10/E13. | M2/M3 trước acceptance liên quan; M6 kiểm tổng thể. |
| C14 Completion/certificate | KEEP, giới hạn claim | Có giá trị completion/history; không thay proof of understanding. E10. | M3/M7: diễn giải đúng trên journey/demo/thesis. |
| C15 Course-path/skill-path/goal-path trùng mục đích | MERGE ngôn ngữ và điểm vào; DEFER quyết định loại code | Chưa chứng minh không còn caller/history. E05/E08. | M3 xác định authority trải nghiệm; M6 mới quyết remove tương thích dựa evidence. |
| C16 Career-ready/interview-ready và mastery marketing không có evidence | REMOVE lời hứa quá phạm vi | E02/E03/E15 không chứng minh các kết quả đó. Không yêu cầu xóa category hoặc resource hữu ích. | M1 implementation đồng bộ promise; surface thay đổi cụ thể qua stage phù hợp. |
| C17 AI draft/coach hiện có | SAFE-OFF rollout chưa qualified; DEFER quyết định giá trị | E15 chưa chứng minh lợi ích; không là dependency M1–M4. | Candidate audit sau theo mandate được duyệt; không nhầm feature AI với Agent. |
| C18 Graph/framework mới, marketplace rộng, gamification/career subsystem | DEFER | Không giải quyết prerequisite của promise đầu; chưa có demand/capacity. | Chỉ xét lại khi có vấn đề và baseline cụ thể. |

Coherence target: **goal ghi nhu cầu; published coverage xác định phần NexEdu đang hỗ trợ; foundation/resource cung cấp kiến thức; learning/practice tạo cơ hội áp dụng; assessment diễn giải evidence; discovery/community/technology hỗ trợ tìm và tháo gỡ; Creator mở rộng giá trị; commerce chỉ phục vụ quyền phần bổ sung; Admin điều phối remediation và operations.** Feature không chứng minh vai trò trong chuỗi này phải được thu hẹp hoặc defer, không giữ chỉ vì đã có.

### Responsibility assignment and stage ownership

M1 assigns accountability by named function so that “Admin lo” không thay cho content responsibility. Vì chưa có evidence về staffing/capacity, M1 không hứa independent human review hoặc supported-live outcome cần người review.

| Responsibility / receiving stage | Accountable owner | Trigger and acceptance before the promise becomes active |
|---|---|---|
| M1 product direction, initial validation scope, free/paid promise | NexEdu Product Owner | Product scope and claim are recorded here. Product Owner must authorize any later supported-live scope; M1 does not claim user/market validation. |
| Foundation outcome, source rights, scope, correction and freshness | Platform Knowledge Owner (accountable function; individual is assigned per outcome before M2 supported-live) | Before an outcome is advertised as supported-live, record source/use basis, prerequisite, content owner, review trigger and correction route. Until then, no independent/expert review claim. |
| Domain-specific human review | Named Domain Reviewer for that outcome; currently no reviewer capacity is evidenced | Before promising a human-reviewed result, assign an eligible reviewer and response capacity. Otherwise hold that result, state that it is not reviewed, and keep the standard-feedback/free-exploration boundary. Never upsell to clear a review queue. |
| Report intake, access/support case, moderation and escalation | NexEdu Admin/Support Operations | Admin records the case, routes it to the accountable content/domain owner, and communicates status. Admin does not self-approve expertise or alter learner evidence without the applicable owner decision. |
| Creator-authored content and Creator support | The Creator for the published contribution/Course | Before publish, state attribution, scope, source/use rights, maintenance and any direct support promise. Creator approval does not endorse every item or transfer rights to NexEdu. |
| M2 content/coverage/rights/freshness work | Product Owner + Platform Knowledge Owner | Trigger: M2 separately authorized. Exit: each selected outcome has a free path, rights/source/scope, feedback promise, accountable content owner and correction/freshness route. |
| M3 learner journey/goal coverage/history/recovery | Learning Product Owner + Learning Platform Owner | Trigger: M3 separately authorized or an active journey defect threatens existing access/history. Exit: unsupported outcomes are not mapped as supported, progress is evidence-bounded, and history/access survive goal or role changes. |
| M4 Creator lifecycle/commercial operation | Creator Product Owner + Commercial Operations Owner | Trigger: M4 separately authorized or a real commercial obligation exists. Exit: contributor and Creator paths preserve user continuity; paid value/support is explicit; actual payment/payout operations are independently accepted. |
| M6 cross-service/runtime recovery | Platform Operations Owner | Trigger: M6 or an active safety/access incident. Exit: current integrated recovery/runtime evidence; no historical build or helper is substituted. |
| M7 claims and measurement | Thesis/Research Owner | Trigger: study/evaluation freeze. Exit: claim scope matches fresh evidence and limitations; no generalization to all domains. |

Individual names and capacity are not evidenced in this workspace. Each receiving owner above must be assigned by name before that stage starts; M1 narrows the currently visible product promise so this staffing gap is not hidden behind Admin, a Creator account, AI, or an unreviewed seed.

## 9. Residual dependencies từ Plan 3

Giữ P3-Fxx làm trace tới finding lịch sử, không coi là trạng thái defect hiện tại. Trước implementation mỗi residual phải kiểm phần code đã có và bằng chứng còn thiếu. M1 chỉ giao trách nhiệm, không chạy bất kỳ slice Plan 3 nào.

| ID / nguồn | Điều bắt buộc ở cấp sản phẩm | Stage nhận / thời điểm cần | Phần chưa cần mở lại |
|---|---|---|---|
| R01 — F01/F02, P3-B | Credential/suspension có tác động rõ lên đóng góp; không tùy tiện mất quyền học/lịch sử. | M4 trước mở contribution rộng; M3 bảo vệ người học hiện có. | Orchestration mọi role và mọi tình huống không thuộc scope; không xem helper eligibility là đã accepted. |
| R02 — F03/F04/F06/F20, P3-C/J | Báo lỗi, tạm hạn chế, sửa và khôi phục nội dung; phân biệt ngừng bán với ngừng phục vụ; giữ evidence/rights. | M2 foundation, M3 learner access, M4 Creator. | Moderation automation diện rộng, retention automation mọi loại tài nguyên. |
| R03 — F05, P3-C | Có trách nhiệm xử lý bài review sai/tranh chấp; không để Admin giả reviewer chuyên môn. | M2 chốt verification promise; M3/M4 trước claim review độc lập. | Review board lớn, nhiều tầng appeal và SLA automation chưa có volume. |
| R04 — F07/F08, P3-D/G | Learner báo mất quyền/sai trạng thái có nơi xử lý bằng facts được xác minh. | M3 trước integrated acceptance; M4 khi giao dịch thật. | Generic support super-system; raw/manual override không chứng minh đúng quyền. |
| R05 — F09–F13, P3-E/F | Fee/earnings/refund/payout và support promise trung thực; đủ recovery nếu nhận tiền thật. | M4 trước paid operation thật; M6 đối chiếu release claims. | Payout automation, batch accounting/report mở rộng khi commerce chỉ ở development boundary. Không defer xử lý tiền thực đã nhận. |
| R06 — F14–F16, P3-G/H | Trễ/lặp/lỗi không gây mất/nhân đôi quyền, kết luận hoặc tiền; có phục hồi có kiểm soát. | M3 cho learner facts; M4 commercial; M6 integrated recovery. | Auto-heal tổng quát, bulk replay và dashboard ops chuyên sâu ngoài use case. |
| R07 — F17, P3-I | Thông báo quan trọng không nhầm người/context; user vẫn kiểm được trạng thái khi notification thất bại. | M3 review/correction/access; M4 support/commercial. | Campaign, đa kênh nâng cao, preference engine nếu chưa có nhu cầu. |
| R08 — F18–F20, P3-J | Identity/ownership/privacy được bảo vệ trên đường phục vụ đã chọn, gồm bài làm và media private. | M2/M3/M4 trước runtime acceptance tương ứng. | Không defer protection của đường active; audit infrastructure ngoài scope chọn riêng theo risk. |
| R09 — F21, P3-K | Runtime thật phải sẵn sàng và degraded state trung thực trước claim acceptance. | M2/M3 trước verification; M6 baseline toàn hệ thống. | Không restart/repair stack trong audit M1; không lấy historical build pass thay live evidence. |
| R10 — F22, P3-K | Ngôn ngữ/docs/compatibility không tạo authority sai. | M1 đồng bộ promise sau review; M6 cleanup có impact check. | Không xóa legacy route/event/column chỉ do tên cũ; bảo toàn caller và history. |

**Không residual nào yêu cầu Plan 3 phải CLOSED mới thông qua M1.** M1 cần owner, phạm vi, gate và điều kiện defer rõ. Stage triển khai tương ứng vẫn không được exit nếu residual thiết yếu của promise stage đó còn thiếu acceptance.

### R01–R10 handoff trigger and acceptance

Stage owners are assigned by the function table above. Names are required before the receiving stage starts; these handoffs do not authorize Plan 3 execution.

| Residual | Trigger | Acceptance before stage exit |
|---|---|---|
| R01 | M3 changes learner/Creator access or M4 expands contribution/suspension | Demonstrate role/credential changes do not remove unrelated learning history or valid entitlement; publishing/review authority follows the explicit eligibility boundary. |
| R02 | M2 advertises or updates a foundation outcome; M3 changes pinned content access; M4 changes Creator content status | Source/use rights, owner, impact, replacement or withdrawal path are recorded. Existing learners receive the access/notice promised; old evidence/version remains traceable. |
| R03 | Any outcome claims human or independent review | A named qualified reviewer, independence boundary, rubric/task assignment and response capacity are evidenced. Otherwise the result remains unreviewed/held and no verified claim is made. |
| R04 | M3 accepts support/access recovery; M4 handles real commerce | Case resolution uses verified owner facts and leaves an auditable reason; a manual override alone is not proof of entitlement or completion. |
| R05 | Any real paid operation, refund or payout is offered | Provider receipt/settlement, ledger reconciliation, refund/payout authority, support and failure recovery are accepted for that operation. Development/demo order success is insufficient. |
| R06 | An active learning/commercial path relies on retries, events, DLQ or replay | Exercise duplicate, delay and failure recovery against the invariant for that path; prove no lost/duplicated access, evidence or money. Bulk replay/auto-heal is not required without a use case. |
| R07 | Notifications carry an access, correction, review or commercial update | The notification has correct user/context and the canonical status remains readable if delivery fails. |
| R08 | A runtime path reads private work/media or changes identity/ownership | Verify ownership, authorization and privacy at the owner service and preserve valid learner access/history; no active path is exempted. |
| R09 | Before M2/M3 runtime or browser acceptance and before any supported-live promotion | Run the normal Web → Kong → owner service → development DB journey on current revision, capture health/errors, and exercise the claimed behavior. M1 has no fresh runtime acceptance; see §15. |
| R10 | Product copy, canonical docs or implementation names change | Update the current authority/pointer; preserve callers, historical acceptance and old records unless an impact-reviewed stage authorizes migration/removal. |

## 10. Claim boundary cho sản phẩm và khóa luận

| Claim | Được nói ở baseline này | Chưa được nói / bằng chứng cần thêm |
|---|---|---|
| Knowledge-first platform | “Prototype có public knowledge độc lập Course và journey goal/evidence trong phạm vi curated.” E03–E06/E12. | “Nền kiến thức toàn diện/đã được duy trì độc lập” trước M2 governance/coverage evidence. |
| Personalization | “Có placement và lựa chọn dựa evidence, với lý do và phạm vi cụ thể.” E05/E06. | “Tối ưu thời gian học”, “tốt hơn search/Course”, “hiểu mọi goal” nếu thiếu so sánh và human outcome phù hợp. |
| Learning evidence/mastery | “Hệ thống diễn giải evidence theo yêu cầu/version trong prototype.” E10. | “Đảm bảo thành thạo/nghề nghiệp”, “independently verified” khi review capacity/provenance không đủ. |
| Creator ecosystem | “Public contribution và Course authoring đã có technical acceptance.” E11. | “Creator có thu nhập bền vững”, “support luôn đáp ứng” khi chưa có operating evidence. |
| Payments | “Development callback/access boundaries đã được kiểm trong Plan 1/2.” E12/E14. | Provider delivery, refund/payout settlement hay production readiness không được suy ra từ fixture. |
| Hiệu quả học/usability | Có thể mô tả phương pháp dự định đo và limitation. E15. | Learning/retention lift, willingness-to-pay, usability với người thật chưa có dữ liệu thì `NOT_EVALUATED`. |
| AI/Agent | Có prototype/benchmark chưa qualified; ghi kết quả và giới hạn đúng phạm vi. E15. | Không claim agentic value từ tên `BOUNDED_AGENT`, draft/quiz/summary hoặc pipeline cố định. |
| Đóng góp đề tài | Mô hình tích hợp, prototype có thể truy vết và evaluation kỹ thuật trong phạm vi đo. | Không tự claim novelty cho microservices, graph hoặc thuật toán đã biết; không gọi seeded outcome là participant outcome. |

Nếu nghiên cứu vẫn dùng backend retry, đề tài phải nói rõ đó là **phạm vi evaluation riêng**, không suy kết quả lên mọi domain hoặc toàn bộ foundation Web. Đổi domain nghiên cứu cần quyết định và baseline mới ở stage evaluation, không được thực hiện ngầm trong M2 vì thay product copy.

## 11. M1 implementation slices — completed status at §15

Implementation M1 chốt và đồng bộ **product contract**, không sản xuất corpus M2 hoặc thiết kế kỹ thuật. Bảng dưới giữ nguyên acceptance criteria của audit; §15 ghi status/evidence thực tế. Behavior/identity changes vượt product copy được giao stage tương ứng.

| Slice / priority | Problem và scope | Output/owner đề xuất | Dependency | Acceptance và cách kiểm | Handoff |
|---|---|---|---|---|---|
| M1-A / MUST — Audience & promise | F01/F05: chốt riêng Long-term Product Direction và Initial Supported/Validation Scope theo D01–D03; audience khởi đầu có nền lập trình, prerequisite theo domain, nguyên tắc mở rộng và khác biệt với Course/search. | Product owner duyệt hai lớp promise/scope và nguyên tắc mở rộng trong tài liệu này; đồng bộ strategy khi được triển khai. | Review M1. | Người đọc phân biệt được vision công nghệ dài hạn, scope đầu đề xuất và supported-live; không khóa audience vào JS hoặc hứa mọi domain đã có. Walkthrough ngoài coverage không có claim nghề nghiệp/thời hạn bảo đảm; M2 được đề xuất cụm mới dù chưa có corpus. | M2 audit coverage/mở rộng; M3 entry/copy theo coverage thật. |
| M1-B / MUST — Foundation responsibility | F02/F03/F08: chốt D04/D05, quality/freshness/correction và reviewer capacity. | Product/content owner nhận trách nhiệm từng outcome, hoặc đánh dấu chưa có người và hạn chế promise tương ứng. | M1-A. | Tabletop một nguồn sai, một nguồn outdated, một tác giả rời đi và một bài chờ review đều có người chịu trách nhiệm, action và giới hạn claim. Không cần chọn storage/UI. | M2 editorial lifecycle; M3/M4 review. |
| M1-C / MUST — User, Creator & free/paid | F04/F06: chốt D06–D08 và boundaries trong mục 6–7. | Product + người phụ trách content/commercial duyệt lifecycle và value distinction. | M1-A/B. | Walkthrough guest free, learner-to-contributor, public-only Creator và paid support; không bắt mua hoặc tạo lịch sử người học mới như yêu cầu sản phẩm. Không có bước cuối foundation bị paywall. | M3 continuity; M4 contribution/commercial. |
| M1-D / MUST — Capability & residual ownership | F07/F09: rà disposition C01–C18, R01–R10 theo scope đã chọn. | Product/owner stage xác nhận KEEP/IMPROVE/MERGE/SAFE-OFF/DEFER/REMOVE và gate. | M1-A–C. | Mỗi capability active có user value, owner và boundary; mỗi residual bắt buộc có stage/deadline theo gate; không lặp lại P3-A–K nguyên khối. | M2/M3/M4/M6 theo bảng. |
| M1-E / MUST — Claims & canonical alignment | F10: đồng bộ strategy/learning terminology/roadmap pointers/capability reading rules và claim matrix, giữ historical acceptance. | Product + thesis owner; không rewrite record PASS/HOLD cũ. | M1-D. | Đối chiếu tài liệu sống không còn “mọi goal”, career-ready, độc lập review, production settlement hay hiệu quả AI thiếu evidence. M5 mandate được xử lý riêng nếu còn mâu thuẫn, không ngầm quyết trong M1. | M7 measurement; stage sau cho copy/runtime. |
| M1-F / MUST — Exit review & M2 handoff | Chốt các quyết định được accept/revise/defer và checklist đầu vào M2. | Product review ghi decision và người chịu trách nhiệm; M1 chỉ CLOSED sau gate. | M1-A–E. | Chạy decision scenarios ở mục 12 bằng policy/contract đã duyệt; mọi blocker có disposition hợp lệ. Không gọi tabletop là user validation hoặc runtime acceptance. | Chỉ mở audit M2 sau review/ủy quyền tiếp theo. |

### Slice completion

| Slice | Evidence thực tế | Status |
|---|---|---|
| M1-A | D01–D03 accepted; Strategy, Master Product Roadmap, homepage and goal onboarding distinguish broad technology direction, scoped validation and unsupported outcome. | DONE |
| M1-B | D04–D05 accepted; platform/content/reviewer/operations ownership and capacity gates recorded; Admin publish copy distinguishes structural readiness from editorial review. | DONE |
| M1-C | D06–D08 accepted; foundation/free boundary and Creator lifecycle policy recorded; paid Course value remains separate. Identity/role migration remains M3/M4. | DONE |
| M1-D | C01–C18 dispositions and R01–R10 triggers, receiving owner functions and stage acceptance recorded. | DONE |
| M1-E | Strategy, Learning Model, README, Master/engineering roadmap pointers and capability/finding overlays aligned. Historical acceptance untouched. | DONE |
| M1-F | Nine responsibility scenarios dispositioned; M2 handoff is complete but M2 is not authorized/opened. | DONE |

### Additional M1 scope rationale — catalog integrity

The pre-fix runtime review found two acceptance-only Courses in the public 12-item Course response and homepage; an acceptance Course also appeared in related recommendations. These are acceptance evidence, not public catalog commitments. The current public Course API returns 10 records, excludes acceptance Courses from discovery and related recommendations, and preserves direct detail access and all stored history. The three development-only Goal Pack fixtures and Plan 2's `P2_CREATOR_PUBLIC_HTTP_RETRY` acceptance pack are excluded from public discovery and new goal selection; direct pack detail remains available. No seed/data deletion, entitlement change, or migration was needed.

The homepage renders two instances of the guest goal dialog. Browser review found that their shared hard-coded textarea ID made label associations ambiguous; both now use React `useId`. A guest out-of-coverage goal remains intent in session storage through the login handoff and is not represented as a published match. Live review also found broad login copy about seeing knowledge gaps and the “right” next action; that copy now limits the promise to published scope and an available matching resource. These are small accessibility and claim-boundary corrections directly needed for M1.

Creator flow review confirmed that Auth currently accepts Creator/Instructor roles only for Creator applications, while approval changes publish eligibility without changing account type. Supporting an existing Learner through approval therefore requires an identity/authorization transition that could affect existing access. M1 keeps that role/data behavior unchanged and hands same-account continuity to M3/M4; the UI warns that a Learner cannot submit on the same account and says not to create a second account because history/access do not transfer. Creator contribution remains free and does not require Course sales. This is a bounded honesty/recovery fix, not a role migration.

No API response/schema shape, evidence state, entitlement, assessment, or canonical knowledge definition changed. Public API list membership was corrected to keep acceptance/development records out of discovery while retaining direct detail routes. UI copy is source-reviewed; browser/runtime evidence and current DB state are recorded separately in §15.

## 12. M1 exit gate và decision scenarios

### Scenarios phải trả lời được trước khi M1 CLOSED

| Scenario | Kết quả sản phẩm bắt buộc | M1 policy answer | Quyết định bảo vệ |
|---|---|---|---|
| Guest biết JS, gặp HTTP 200 nhưng body sai | Có entry kiến thức free, scope/nguồn và bước thử áp dụng; chưa ép Course/goal. | Guest được đọc resource public, xem scope/source/prerequisite và thử ví dụ nếu outcome nằm trong coverage. Nếu chưa có resource phù hợp, nêu gap; không điều hướng mua Course. | D01–D04/D08. |
| User có nền Java muốn học Java Core hoặc Database chưa có coverage được duyệt | Vẫn phù hợp audience; scope chưa hỗ trợ có thể được audit để mở rộng. | Không yêu cầu học JS. Domain thuộc long-term direction; M2 được phép xem xét dù corpus chưa có. | D01–D03. |
| Người chưa biết code muốn “đi làm fullstack trong một tháng” | Nói rõ ngoài cam kết/điều kiện vào; không giả match từ category/timeframe. | Goal text và timeframe chỉ ghi intent/kế hoạch; hiện không có career-ready hoặc deadline guarantee. Có thể browse public resources phù hợp. | D01/D02/D09. |
| Learner biết một phần, chưa có evidence | Có quyền khám phá/kiểm tra; UNKNOWN không bị gọi là thiếu năng lực. | Cho đọc resource hoặc làm check nếu có; phân biệt thiếu evidence với GAP. Chỉ published claims đã pin mới ảnh hưởng goal status. | D03/D09/D11. |
| Không có Creator bên ngoài, foundation nhận bài cần human review | Platform owner có trách nhiệm; thiếu reviewer thì không hứa verified outcome, không auto-approve/upsell để hết chờ. | Assign Platform Knowledge Owner; giữ item cần review khỏi supported-live đến khi Domain Reviewer/capacity được chỉ định. Giữ free exploration/feedback chuẩn còn phù hợp. | D05/D08. |
| Learner chỉ muốn góp phản ví dụ, không muốn bán Course | Có contribution path/review; monetization không bắt buộc; continuity là policy. | Contribution free; Creator eligibility/publish review là bước riêng. Không bắt bán Course; identity merge implementation được giao M3/M4. | D06/D07. |
| Creator muốn bán chuyên đề dùng cùng kiến thức nền | Phần tăng thêm/support rõ; foundation không mất phần thiết yếu. | Creator có thể bán project/depth/mentoring/support đã nêu. Foundation prerequisite và feedback đã hứa giữ free; Course không authority cho platform coverage. | D07/D08. |
| Foundation có lỗi ảnh hưởng kết luận đã ghi | Owner đánh giá impact, sửa/thông báo/review lại có lịch sử; không xóa evidence/sửa score vô căn cứ. | Platform Knowledge Owner tiếp nhận; hạn chế phần sai, giữ version/evidence cũ, thông báo người bị ảnh hưởng và chỉ ghi kết luận mới qua policy review ở M2/M3. | D05/D10/D11. |
| Provider chưa accepted nhưng demo có order thành công | Gọi đúng development boundary; không claim tiền thật/settlement/marketplace ready. | Demo/test order là development evidence; không suy ra giao dịch hoặc payout production. Real paid operations chờ R05/M4 acceptance. | D10/D11. |

### Checklist exit

- [x] D01–D11 có verdict được review theo chỉ đạo M1; không còn mâu thuẫn product-policy về audience, foundation ownership, Creator lifecycle hoặc free/paid. Evidence: §§4–7, 15.
- [x] Long-term Product Direction tách khỏi Initial Supported/Validation Scope; audience không khóa vào JS; outcome/timeframe không bảo đảm kết quả nghề nghiệp. Evidence: §§1, 5, 15.
- [x] M2 được giao quyền audit domain/outcome mới theo nhu cầu, coverage, quality, free path và capacity; corpus hiện có không khóa danh mục. Evidence: §§5, 13, 15.
- [x] Platform, content, reviewer và operations accountabilities được giao theo function. Reviewer capacity chưa có evidence nên independent review không được hứa. Evidence: §§6, 8, 15.
- [x] C01–C18 và R01–R10 có disposition, receiving owner function, trigger, boundary và stage acceptance; Plan 3 không thành execution plan. Evidence: §§8–9, 15.
- [x] Canonical docs/source/UI được đồng bộ; historical Plan 1/2/Phase PASS/HOLD không bị sửa lại. Evidence: §15 and current doc links.
- [x] Claim matrix tách source, runtime, editorial, human outcome, commercial và research. Evidence: §§2, 10, 15.
- [x] Chín decision scenarios có policy answer nhất quán; M2 handoff có scope, ownership, acceptance và chưa được authorization. Evidence: §§12–13, 15.

**M1 exit decision:** product contract và policy scenarios đạt gate theo evidence tại §15. Điều này không khẳng định runtime/user validation hoặc reviewer capacity; các phần đó có receiving stage và boundary.

## 13. Handoff requirements cho M2

M2 chỉ nhận sau khi M1 được review và gate phù hợp được đóng; mục này là yêu cầu đầu vào/đầu ra, không mở audit M2 trong lượt này. **M2 không chỉ hoàn thiện bốn Unit Web hiện có:** M2 có quyền audit và đề xuất các cụm Java Core, HTTP, Backend, Database, Web… theo nhu cầu, giá trị prerequisite, coverage gap và khả năng duy trì. Domain mới không cần có corpus sẵn để được xét; phải đạt quality/free-path/capacity gates trước khi công bố supported-live. Mở rộng foundation không tự thay đổi phạm vi evaluation đã freeze.

| Handoff | M1 phải giao | M2 cần xác minh/quyết định sau |
|---|---|---|
| Direction, audience và outcome | Vision kiến thức công nghệ; audience khởi đầu có nền lập trình; D01/D02 và initial validation scope đã duyệt, prerequisite riêng của lát Web/JS. | Chọn cụm/outcome phù hợp audience, gồm domain/language mới; kiểm điều kiện vào và khoảng trống, không lấy prerequisite JS làm điều kiện toàn platform. |
| Foundation scope và quyền mở rộng | Free promise, scope hiện tại/ứng viên/unsupported và nguyên tắc mở rộng; phân biệt foundation với chuyên sâu theo giá trị, không theo danh sách pack sẵn có. | Audit coverage phục vụ thật và nhu cầu chưa được đáp ứng; đề xuất ưu tiên Java Core, HTTP, Backend, Database, Web… khi hợp lý, kèm effort, owner/capacity và gate công bố. Không mặc định mở tất cả hoặc giới hạn ở seed. |
| Responsibility | Content owner, chuyên môn review, correction/escalation và capacity boundary. | Vòng biên tập/cập nhật/sửa sai thực hiện được; sau đó mới chọn công cụ/model/UI phù hợp. |
| Verification promise | Mức tự học/phản hồi chuẩn/review đã hứa cho từng outcome; chưa hứa independent mastery nếu không đủ. | Chất lượng nội dung/practice/feedback và review path; giải quyết gap E09 trong stage phù hợp, không hạ learning standard. |
| Creator relationship | Attribution, quyền dùng, nội dung bổ sung/ngoài scope và continuity khi ngừng đóng góp. | Cách nhận/duy trì foundation không phụ thuộc tuyển Creator; không lấy nội dung Creator làm của platform mặc định. |
| Capability/residual boundaries | C01–C18 và R01–R10 được chốt; những phần đã acceptance không làm lại vô cớ. | Chỉ audit dependency thực sự của M2, kiểm code/acceptance còn thiếu trước tạo task. |
| Claim và evaluation | Claim matrix; backend research baseline nếu tiếp tục dùng phải tách scope. | Editorial readiness và evidence cần thu để M7 không suy rộng sai. |

Định nghĩa “knowledge đủ dùng” bàn giao: với **mọi outcome thuộc phạm vi hỗ trợ được duyệt**, người đúng prerequisite có thể tìm phần học liên quan, hiểu giải thích và giới hạn, thử áp dụng, nhận phản hồi đã hứa, biết trạng thái/bước tiếp theo; có owner sửa/cập nhật; không có prerequisite thiết yếu hoặc verification đã hứa bị giấu sau paywall. Áp dụng tiêu chuẩn này cho từng cụm hiện tại hoặc mở rộng, không đặt quota domain và không yêu cầu phủ toàn kiến thức công nghệ trước khi phục vụ một phạm vi hữu ích.

## 14. Risks và open questions

| Vấn đề | Mức ảnh hưởng / giả định đề xuất | Người chốt và gate |
|---|---|---|
| Initial scope có nhu cầu thật hay chỉ thuận tiện vì corpus hiện có? | M1 chọn Web/request-response với ví dụ JavaScript làm validation scope; corpus không chứng minh market fit hoặc ưu tiên domain dài hạn. | Product Owner; M2 audit ưu tiên/coverage, validation M3/M7. |
| Mở rộng domain nhanh hơn năng lực biên tập/review | Vision cho phép nhiều cụm; supported-live phải tăng theo chất lượng, free path và capacity đã chứng minh. Chưa biết coverage không phải lý do loại domain khỏi vision. | M2 đề xuất thứ tự/phạm vi; owner phê duyệt trước công bố hỗ trợ. |
| Ai thực sự chịu trách nhiệm foundation và review? | Product Owner/Platform Knowledge Owner chịu accountability; reviewer theo domain chưa được chỉ định. Item cần review không thành supported-live. | Stage owner chỉ định reviewer bằng tên trước supported-live/M2; Admin nhận và route case, không thay chuyên môn. |
| Free outcome nào cần human review? | M1 không hứa expert verification mặc định; chỉ hứa standard feedback/chức năng được công bố. Formal human verification cần người/capacity rõ và giữ evidence standard. | Chốt tại D05/D08; M2 xác minh theo outcome. |
| Public Web foundation và backend research có cần cùng domain? | Không bắt buộc, nhưng tách quá xa làm demo/thesis khó hiểu. Giữ baseline backend hiện có như ứng viên, chưa đổi study. | Thesis owner tại M1-E/M7; ghi giới hạn khái quát hóa. |
| Rights/freshness của nguồn ngoài | URI không chứng minh giấy phép hoặc chất lượng; link nguồn có thể đổi/mất. | Content owner M2, trước công bố theo foundation promise. |
| Chi phí platform duy trì free foundation | Chưa có số đo biên tập/review. Giới hạn scope/capacity, không tự tạo subscription hoặc ép Course để bù. | Product owner M1-B; đo workload M2/M4. |
| Hợp nhất learner/Creator ảnh hưởng tài khoản cũ | Product continuity được chọn, phương án identity/migration chưa chốt. | M3/M4 audit riêng; bảo toàn history và access. |
| Authenticated runtime và direct DB acceptance chưa đạt | Fresh Web, Course/Learning health và readiness cùng public API checks trả `200`; Auth health trả `200` nhưng `/auth/readyz` trả `503` (`Auth database is not ready`). Prisma Auth báo `P1011: No credentials are available in the security package`. Public/guest checks không chứng minh signed-in Learner, Creator submission hoặc Admin operation. | R09: trước M2/M3 runtime acceptance hoặc supported-live promotion, chạy normal Web → Kong → owner service → development DB journey trên revision hiện tại. M1 product-policy gate không biến partial runtime thành full acceptance; không mở lại Plan 3 trong M1. |
| Mandate AI/Agent | M1 không tạo commitment hoặc value claim; M5 remain optional/separate. Candidate/model evidence không chứng minh agentic value. | Product/Thesis review tại M5/M7 theo mandate riêng; không chặn hoặc mở AI trong M1. |

**Điểm dừng:** M1 `CLOSED` sau khi §15 completion evidence được ghi. M2 chỉ nhận handoff, chưa được mở/ủy quyền; không chạy Plan 3, không xây Agent, không mass-seed Course/content.

## 15. M1 implementation completion record — 2026-09-29

### Review and evidence boundary

**M1 status: CLOSED for product contract, responsibility assignment by function, canonical documentation and source/UI wording alignment.** D01–D11 are accepted for this product contract under the user's explicit M1 implementation direction. This is not a claim of external market review, participant validation, full authenticated runtime acceptance, supported-live validation or human learning effectiveness. M2 is not opened or authorized.

At the start of implementation, the working tree already contained uncommitted changes across 170 files, including Plan 1/2 source, service, seed, test and acceptance-register work. This implementation preserved those changes and edited only M1-related files; it did not reset, revert or rewrite prior acceptance evidence.

| Slice | Completed work and evidence | Boundary retained |
|---|---|---|
| M1-A | D01–D03 adopted. [M1 product contract (migrated)](M1-product-commitment-and-platform-responsibility.md), [MASTER-PRODUCT-ROADMAP.md](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md), homepage, goal onboarding and login separate technology direction, Web/request-response validation scope, user intent and published coverage. | JavaScript is prerequisite only for this validation slice. No full Web curriculum, job/interview readiness, every-goal support or market-fit claim. |
| M1-B | D04–D05 adopted. Platform Knowledge Owner, Product Owner, Domain Reviewer and Admin/Support responsibilities are distinct. Admin publish/readiness wording does not imply subject-matter or rights review. | Individual reviewer/capacity is not evidenced. Human/independent review is not promised; an outcome requiring it remains held until a named qualified reviewer and capacity are assigned. |
| M1-C | D06–D08 adopted. Free foundation and optional paid value are separated; Creator contribution does not require Course sales; Course outcome/access/support are CourseVersion-specific. [M1 product contract (migrated)](M1-product-commitment-and-platform-responsibility.md) and public copy describe Course as resource/container, not knowledge authority. Creator apply/register pages state the account split and continuity limit. | Same-person learning/contribution continuity remains the product requirement. Existing auth/application still uses separate Learner/Creator account intent; no role, migration or entitlement change was made. M3/M4 must solve continuity without losing history/access. |
| M1-D | C01–C18 dispositions and R01–R10 handoff triggers, receiving owner functions and stage exit conditions are recorded in §§8–9. | No Plan 3 slice is reopened. Safe-off/defer does not waive obligations to existing learners or real transactions. |
| M1-E | README, Strategy, Learning Model, Master Product Roadmap, engineering roadmap pointers, docs index, capability status, finding overlay, M1 register and affected public copy now agree with M1. | Dated Plan 1/2 and phase PASS/HOLD history was not rewritten. M5 remains a separate optional decision; M1 makes no AI/Agent value or capability claim. |
| M1-F | All nine scenarios in §12 have a policy answer; selected guest/out-of-coverage and public-scope journeys were checked with Playwright MCP; §13 carries scope, free-path, owner, review and claim requirements for M2. | This is not participant evidence or authenticated end-to-end acceptance. Auth/DB readiness failure prevents signed-in Learner, Creator submission and Admin runtime checks. No M2 audit/work was started. |

### Canonical data and serving state

- `scripts/seed/canonical-content.ts` is the source-controlled definition for the five canonical learning packs and their source, prerequisite, scope and unit mappings. This knowledge is a product asset, not disposable test fixture data.
- `scripts/seed/canonical.ts` resolves those definitions to versioned Course Service serving records and pins producer/evidence references. Its seed fingerprint avoids creating a duplicate published version for an unchanged source definition. The database is serving state; Admin UI changes do not automatically become a reviewed source-file diff.
- `pnpm verify:canonical` was run against the current development services and returned `READY`: all five source-controlled packs are `PUBLISHED`, all five producer preflights are `READY`, and four mapped technology opportunities are `PUBLISHED`. This verifies canonical source-to-serving API mappings; it is not a direct database query or an editorial/rights review.
- The current standalone-pack seed still resolves `ownerId` through `publisherOwnerCourseSlug` and requires an active Creator/Instructor. This is not accepted as platform ownership. M2 must decouple platform foundation accountability/ownership from a Creator's Course before promoting a durable supported-live foundation promise. The source file remains the recoverable canonical baseline; Admin must not re-enter it after a development database reset.
- Current Course Service APIs return 10 public Courses, with the Plan 2 acceptance Course absent from discovery and its direct detail still available (`200`). Public Pack APIs return five canonical packs; the Plan 2 acceptance pack is absent from the public list while its direct detail returns `200`. The stored data was not deleted. Auth readiness and configured/direct development DB queries fail with Prisma `P1011`, so full direct DB/API parity remains unverified. No canonical source or seed was changed, no Course/content was mass-seeded, and no migration, reset or reseed occurred in M1.

### Runtime and browser evidence

- Current health checks returned Web `:3000` `200`; Course `:3002/health` and `/readyz` `200`; Learning `:3006/health` and `/readyz` `200`; Kong and Kafka containers healthy; `/auth/health` `200`; `/auth/readyz` `503` with `Auth database is not ready`. Auth Prisma reports `P1011: No credentials are available in the security package`; direct queries using configured and direct development URLs also failed. The development target was checked read-only; no migration or seed ran.
- Playwright MCP confirmed the homepage's goal dialogs have unique IDs and correctly associated labels; the public pack list has five items and describes the Web/request-response validation scope as not yet an end-to-end support commitment. The public Web/API pack page shows free access, outcomes, prerequisites and unit sequence. A guest entered `Đi làm Fullstack trong một tháng bằng Kubernetes`; the exact text remained session intent through `/login?returnTo=%2Fdashboard%3Fresume%3Dgoal`, and the session draft was cleared after verification. No saved goal or authenticated journey was created. Free Git and paid Web Security Course details state their own outcomes/access boundaries; the paid page says the added value is its CourseVersion structure/completion policy, public packs remain free, and it makes no direct-support or mastery promise. Creator application/registration pages say contribution can be free without Course sales and explain the current Learner/Creator account split; Admin readiness wording was source-reviewed but Admin runtime was not authenticated.
- Public API checks returned five Packs (without `P2_CREATOR_PUBLIC_HTTP_RETRY`, direct detail `200`) and 10 Courses (five free, five paid; acceptance Course absent, direct detail `200`). Browser console had no errors; auth-page renders produced a Next Image logo aspect-ratio warning.
- Focused verification recorded for this implementation: Course/Goal Pack tests `34/34` passed, Creator application tests `7/7` passed, Course Service build and changed-goal-prompt ESLint passed, and web-client ESLint passed for the updated login page. The Playwright Test worker for `tests/e2e/core-product-journeys.spec.ts` could not start (`spawn EPERM`, including with `E2E_SKIP_SEED=true`), so that spec was not run in the test runner; root ESLint also lacks a root flat config. The selected journeys above were checked through Playwright MCP. This is recorded against R09; authenticated runtime acceptance and direct DB parity remain deferred to the receiving stage.

### M1 exit gate verdict

The eight checklist items in §12 are checked against product policy, source/UI wording, current documentation, canonical API verification and the selected live journeys above. All nine decision scenarios have consistent product answers; capacity gaps narrow the promise and remain explicit; canonical knowledge is preserved as source data; C01–C18 and R01–R10 have disposition and handoff; M2 remains unopened; Plan 3 remains paused/not closed. Authenticated runtime acceptance, direct DB parity, named domain-reviewer capacity and human outcome validation are not M1 product-policy gate criteria and remain explicit receiving-stage work.

**Exit Gate: PASSED for M1 product commitment and platform responsibility. M1: CLOSED.** Auth readiness and direct DB access remain a current blocker for authenticated runtime acceptance under R09; the initial Web/request-response validation scope is not promoted to supported-live by this record. Outstanding identity continuity, editorial/ownership implementation, per-domain reviewer assignment and any AI/research decision remain deferred to their named stage/gate. This record does not authorize M2 or restart Plan 3.

## 16. Inherited acceptance and residual boundaries

Cleanup migration 2026-10-02: phần dưới giữ kết luận tối thiểu từ các audit/execution records đã superseded; không nghiệm thu lại runtime, không sửa status lịch sử và không mở stage mới. M1–M3 là implementation/evidence/closure authority; source và evidence đúng ngày quyết định giới hạn từng kết luận.

| Record / ngày | Acceptance được kế thừa | Evidence và giới hạn |
|---|---|---|
| Purchase/learning S1–S6 / 2026-09-28 | DONE: learner giữ CourseVersion đã pin; SePay fail-closed config và callback idempotency; seed order/enrollment parity; server-saved video/article completion; guest/free/paid/revoked/session recovery; QR expiry và reopen. | Kong/UI/Neon; SePay focused 9/9, seed stale-refund 10/10. Invalid HMAC 401; valid synthetic development callback tạo đúng một provider transaction/completion outbox và pinned enrollment; duplicate `ALREADY_CONFIRMED`; expired callback không tạo entitlement. Không gọi SePay/bank thật, không chứng minh provider delivery/settlement. Test rows/artifacts đã được dọn theo owner record. |
| Plan 1 P1-A–P1-F / 2026-09-28 | CLOSED / PASS: evidence-driven next action; standalone public/free Unit/Pack; intent/placement không tạo mastery; exact multi-resource mapping; FREE/PAID access/value; community/technology bridge không ghi mastery. | Cross-journey regression 8 files / 50 tests PASS, Web typecheck và Payment build PASS; dated MCP/API/Neon acceptance. Không chứng minh integrated M3 O1–O4 v6 progression, human effectiveness hoặc commerce settlement. |
| Plan 2 P2-A–P2-G, D1–D6 / 2026-09-28 | CLOSED / PASS: Course-free Creator entry/evidence; public authoring/recovery/preview/preflight/publish; durable Course draft và CAS; immutable republish/old learner pin; versioned support promise/work queue; pricing/earnings với payout disabled; public-only Creator improvement signals. D1–D6 bảo toàn public contract, exact mapping/producer identity, value/access và learning bridges. | Focused 10 files / 120 tests PASS; public contribution 1/1, Course draft 1/1, price/version 2/2, technology boundary 1/1, earnings/payout-disabled 2/2, overview 1/1; Kong/Neon snapshots. Không tạo payout/money transfer; không claim provider media E2E, support capacity, willingness-to-pay hay human usefulness. |
| Backend W2 runtime / 2026-09-21 | Backend baseline runtime CLOSED; independent acceptance OPEN, candidate freeze PARTIAL. Three backend claims reached VERIFIED under the dated formal policy, with objective/practical/eligible delayed retrieval lineage. | [Runtime gate](../../../docs/evidence/phase-24/phase-24-runtime-gate-2026-09-21.md) giữ IDs, environment, controlled time advances và command results. Một Creator reviewer, chưa second-reviewer agreement/independent editorial sign-off; dirty source chưa formal freeze. Không suy sang M2 self-check, mọi domain hay human effectiveness. |
| Engineering / 2026-09-10 | Phase 17 FIXTURE instrumentation; Phase 19 HOLD, 8/9 scenarios, authenticated recovery/access/version artifact missing. Human learning effectiveness NOT_EVALUATED. | [Raw measurement bundle](../../../docs/evidence/phase-17/engineering-bundle-2026-09-10/manifest.json), [report](../../../docs/evidence/phase-17/engineering-report-2026-09-10/report.md), [evaluation disposition](../../../docs/evidence/phase-19/phase-19-engineering-evaluation-2026-09-10.json). Không đổi historical HOLD thành PASS từ các acceptance sau. |

**Plan 3 pause:** IMPLEMENTATION PAUSED FOR REVIEW / NOT CLOSED. Chỉ resume khi người dùng yêu cầu rõ. Đã có DB-aware readiness cho sáu owner services, fail-closed Creator eligibility helpers Course/Learning/Payment và Course main mutation wiring; targeted builds PASS, không có full runtime acceptance ở handoff.

Residual cần audit theo stage liên quan, không tự nhập lại toàn bộ backlog:

- P3-A: sensitive role/status duplicate/precondition behavior và Kong/runtime evidence.
- P3-B: eligibility trên remaining Course, Community và Payment mutations; token revocation/downstream checks; suspended/reactivated user vẫn bảo toàn learner history/access.
- P3-K: critical/optional aggregate readiness, Course consumer heartbeat/last event, unavailable-vs-zero Admin presentation và migration parity.
- Compatibility cleanup chỉ sau caller/data evidence: legacy Course DLQ, Auth commercial-control reads và historical replay mappings không được xóa theo tên cũ.
- Full closeout cần normal UI → Kong → owner service → Neon → Kafka/outbox/projection verification; helper/build PASS không thay thế gate đó. M1 R01–R10 và các scoped dispositions M2/M3 quyết định phần đã nhận, phần còn deferred.
