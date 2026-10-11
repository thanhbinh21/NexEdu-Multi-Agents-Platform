# Core Product Workflows — reconciliation và technical acceptance

> **STATUS: HISTORICAL EVIDENCE & TECHNICAL ACCEPTANCE (SUPERSEDED FOR PRODUCT DIRECTION)**  
> **Authority mới:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../../../docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md).  
> **Lưu ý:** Bằng chứng kỹ thuật về các luồng Core Workflows (Admin review, Creator mapping, Learner path, Auth continuation) được bảo toàn nguyên vẹn. Tuy nhiên, giả định kiến trúc `Role → Skill → Module → Unit` đã được thay thế hoàn toàn bởi **Roadmap-Centric Product Direction** theo PO Direction ngày 2026-10-10. Không dùng tài liệu này làm target product architecture.

Ngày: 2026-10-10. Môi trường: development Web → Kong → owner services/Neon hiện hữu. **CORE PRODUCT WORKFLOWS READY FOR PO UAT** — technical acceptance PASS; human/product validation chờ PO UAT.

Authority: Knowledge Foundation Blueprint mới nhất, Technical Acceptance và source/runtime; đối chiếu Master Product Roadmap và ADR theo domain. Giữ foundation Role → Skill → Module → Unit. Content lane hiện hành: 22 canonical Units, 59 learning references. Không mở rộng corpus hoặc đánh giá lại chất lượng nguồn trong lane này.

## Reconciliation

| Feature / nhu cầu | Quyết định | Kết quả / phạm vi |
|---|---|---|
| Canonical graph/content và reuse | KEEP | Một registry, một canonical Unit body; Contains/Requires/Optional/Alternative; Role là competency template. |
| Discovery và entry Role/Skill/Module/Unit | IMPROVE | Tìm trực tiếp không cần Role, entry CTA, required/optional/alternative/prerequisite rõ. |
| Personal Learning Path và technology track | IMPROVE | Roleless/custom composer; thêm/bỏ Module hoặc Unit, dedup, reorder, saved editing, track preview retained/added/removed, explicit graph adoption, resume. |
| Learning/review/evidence | KEEP / IMPROVE | Canonical content miễn phí; MCQ/reflection/history theo learner và revision. Self-review luôn SELF_REPORTED, affectsMastery=false. Đọc/completion không trở thành mastery. |
| Course/Chapter/Section/Lesson/media và commercial policy | KEEP / IMPROVE | Giữ version/publish/completion/entitlement. Entry tạo Course nhiều bài bên cạnh Single-video Studio qua chooser chung, reuse wizard hiện hữu. |
| Creator mapping | IMPROVE | FULL/PARTIAL/CONTEXT; nhiều targets; exact-version sources, loading/retry/partial-success recovery. Creator sửa/rút own mapping; Admin review/correct/withdraw. |
| Canonical contribution/correction proposals | ADD | Target Module/Unit ghim publication qua metadata hiện hữu. Proposal không tự sửa canonical body; Admin review và Creator publish riêng. |
| Admin Knowledge operations | MERGE / IMPROVE | Registry/content editor, relationships/reuse, contribution inbox và mapping review trong /admin/knowledge; giữ route mapping cũ để compatibility. Không hardcode 22 Units. |
| Editorial lifecycle | KEEP / IMPROVE | Draft → independent Review → Publish → Correct/Archive; revision guard/public snapshot; giữ reviewer input khi refresh/retry lỗi, reset rõ khi draft mới hơn. |
| Learning Path/Goal/Pack/Catalog legacy | MERGE / REMOVE active duplication | Home/catalog cards, navbar/footer và learner menu ưu tiên Knowledge/personal paths; dashboard tiếp tục path chuẩn và giữ GoalPlan history ở mục phụ có nhãn. Search phân biệt canonical Knowledge với học phần theo mục tiêu, giữ query khi quay lại. Admin dùng một entry Knowledge; Foundation/catalog cũ ở nhóm bảo trì mục tiêu đã có. Giữ routes/API/history còn consumer; không xóa backend hay dữ liệu lịch sử để cleanup. |
| Skill/framework cũ | KEEP compatibility / DEFER migration | Giữ consumers assessment/evidence/goal hiện hữu; không dùng thành canonical taxonomy song song. |
| AI/JD-CV/recommendation/vector search; corpus gaps; UI redesign | DEFER | Ngoài phạm vi. Coverage/nguồn tiếng Việt/video là backlog. Human/product validation chờ PO UAT. |

## Gap đã sửa

- Learner composer Module/Unit, entry points, saved path/track preview/apply, pinned-revision editing, canonical Unit dedup, cursor/resume và review history xuyên path/revision.
- Creator canonical target proposals, multi-target mapping recovery và Course nhiều bài entry; resource supplement không cấp quyền sửa canonical Unit hoặc entitlement.
- Admin graph/content/relationship management, reuse branches và inbox; exact-source correction reset review, reject reason validation; form recovery và archive recovery.
- Database CHECK FULL/CONTEXT bằng migration additive; graph publish deadline phù hợp bounded owner operation; study → review navigation; credential form chờ hydration.
- Auth continuation nhận đúng canonical catalog filters và personal-path list/detail/review: guest chọn Unit giữ entry sau đăng nhập. Search → canonical detail → search giữ query qua validated returnTo; unknown/unsafe queries vẫn bị từ chối.
- Mapping v1 giữ nguyên khi Course publish v2; không tự rebind. History vẫn hiển thị archived/retired source; edit/resubmit chỉ current published source; historical mapping còn withdraw được.
- Unit → trình tạo path dùng document navigation để response Server Action tải lịch sử ôn tập về muộn không khôi phục trang Unit cũ. Regression đầu phát hiện race này; independent source/trace review xác nhận. Self-prerequisite vẫn bị UI loại khỏi lựa chọn.

## Verification ledger

Tất cả là **technical/development evidence**, không chứng minh human usefulness, learning effectiveness, capacity, willingness-to-pay hoặc real settlement. Không replay frozen evidence runners hoặc publish lại retained Course fixtures.

| Nhóm | Evidence đã chạy trong task |
|---|---|
| Shared types final regression | 191/191, 16 files; shared build đạt. |
| Course owner final focused regression | 62/62, 7 files Knowledge/mapping/contribution metadata/publication; 125/125, 8 files contribution review/publish và Course publish/preflight/version/commercial. |
| Learning owner final focused regression | 22/22, 2 files Knowledge/client; 56/56, 4 files knowledge-state/grading/assessment/legacy personal path. |
| Web | Latest whole maintained unit suite 73/73, 21 files; Web TSC và focused lint đạt. |
| Gateway | Knowledge 9/9, Learner 19/19; mapping 5/5, gồm permission/revision/reject reason. |
| Browser trước final regression | Roleless path; Backend Java → Go; mapping/withdraw và lookup retry; canonical contribution/reviewer recovery; Admin mapping correction; Unit publish/correct/archive + pinned learner history: đã PASS. |
| Fresh generic Course v1/v2 | PASS 1.5m: UI tạo nhiều bài → publish v1 → mapping/review → publish v2 → retired-history/archived withdrawal; fixture riêng đã cleanup. |
| Final browser regression | **15/15 PASS (7.8m)** qua cả 8 maintained specs trên source cuối. Regression đầu 12/15; một route race và test assumptions/locators đã sửa, focused rerun đã đạt trước final run. |
| Historical preservation / fixture cleanup | Final read-only fingerprint: **16 bảng, changed:[]**, không ghi lại baseline. Dashboard technical journey từng tạo 4 derived projections theo ngày mới; 100 rows lịch sử có hash nguyên bản. Đã dọn đúng 4 artifact với ID/actor/goal-plan/time/hash guards. Maintained navigation journey bổ sung cleanup: xác nhận rows cũ byte-equivalent, chỉ dọn rows mới của dev actor/pre-existing plans; timestamp giữ đầy đủ precision và so sánh trong PostgreSQL. Final rerun **1/1 PASS (29.1s)**, TypeScript spec đạt, fingerprint sau rerun vẫn 16 bảng unchanged. |
| Independent review | Subagent gpt-6-luna/max đối chiếu source, route-race trace, cleanup provenance, DB timestamp guards và ledger. **PASS cho bounded technical scope; không còn finding cần sửa.** Đây là technical review, không human validation. |
| Public serving | Read-only Gateway observation cuối: **54 nodes, 22 Units, 59 learning references; graph r95**. Publication fixture được rút, corpus baseline được giữ. |
| Mobile MCP | Knowledge catalog 390×844: không tràn ngang; menu mở/click Knowledge/đóng đúng, header không có duplicate learning-packs link; console không có error. |

Whole Web lint có 8 lỗi tồn tại ngoài phạm vi; không claim whole-repository lint PASS.

Maintained journeys: `tests/e2e/knowledge-learning.spec.ts`, `knowledge-foundation.spec.ts`, `knowledge-resource-mapping.spec.ts`, `core-product-contribution.spec.ts`, `core-product-admin-mapping.spec.ts`, `core-product-knowledge-lifecycle.spec.ts`, `core-product-integration.spec.ts`, `navigation-reconciliation.spec.ts`. Chạy tuần tự E2E_SKIP_SEED=true. Task-owned Course fixtures normal API archive rồi exact-owner/title/status guarded cleanup; canonical publication/path fixtures archive; không sửa evidence cũ.

## Cross-role acceptance

| Scenario | Invariant | Evidence |
|---|---|---|
| A: Admin publish → Learner tìm/thêm/học/ôn | Draft không public; published Unit dùng được trong path | `core-product-knowledge-lifecycle.spec.ts` |
| B: Backend Java → Go | SQL/Testing/Docker giữ; Units đặc thù thay đúng, không duplicate/cursor mất | `knowledge-learning.spec.ts` |
| C: Creator → Admin → Learner | Approved exact-version supplements; paid resource không khóa canonical | Mapping và generic Course journeys |
| D: reused Unit | Một canonical ID/body; path dedup, review activity theo learner/Unit/revision | Shared expansion/owner suites, Learner browser |
| E: canonical correction | Public body mới; pinned path/body/reviews cũ giữ nguyên | Canonical lifecycle journey |
| F: Creator withdraw/unavailable | Supplement biến mất; canonical body/questions còn học được | Mapping/contribution/generic Course journeys |

## PO UAT

1. `/knowledge`: chọn Role/Skill/Module/Unit hoặc tìm thẳng, hiểu required/optional/alternative/prerequisite.
2. `/dashboard/knowledge-paths`: custom path, thêm/bỏ Module/Unit, Java → Go, reorder, học/ôn, quay lại resume.
3. `/instructor/courses/create`, `/instructor/knowledge-mappings`: Course nhiều bài hoặc Single-video, publish/update, nhiều targets, sửa/rút/history.
4. `/admin/knowledge`: draft/content/relationships/reuse, review/publish/correct/archive; contribution và mapping review.
5. PO kiểm tra logic, thuật ngữ và độ dễ hiểu. **HUMAN VALIDATION PENDING.**

Không tự chuyển sang UI/UX Full Audit & Polish hoặc đóng roadmap stage từ technical acceptance.

Disposition roadmap giữ nguyên: M6-6 acceptance partial, M6 IMPLEMENTATION AUTHORIZED / IN PROGRESS, M7–M9 NOT OPENED. Workflow readiness của task này không thay thế các acceptance gates còn lại hoặc historical registers.
