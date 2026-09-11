# Phase 14–15 walkthrough — Path → next action → goal closure

## 1. Policy path deterministic

`packages/types/src/goal-journey.ts` nhận published units, claim requirements và canonical claim projections. Policy dùng Kahn topological ordering với tie-break `order → key → id`. Cycle hoặc prerequisite không có trong pack fail-closed thành `BLOCKED`.

Một unit bị giữ lại khi learner chưa có claim evidence đủ điều kiện. Unit có tất cả claim liên quan ở trạng thái `DEMONSTRATED/VERIFIED`, evidence `SUFFICIENT` và freshness `CURRENT` được `SKIP`. Policy không dùng course completion, điểm tổng, `verifiedAt` đơn lẻ hoặc self-report để prune. Unit không có mapping vẫn hiển thị với reason `NO_CLAIM_MAPPING` để curator sửa content.

Entitlement, published definition và lifecycle được kiểm tra ở Learning Service bằng dữ liệu enrollment và snapshot do Course Service sở hữu. Learning Service không đọc database của Course Service.

## 2. Next action cùng context

`resolveGoalNextAction()` sử dụng chính `path`, `claims` và `requirements` vừa tính. Priority hiện tại là:

1. claim đạt demonstration nhưng cần sửa practical;
2. delayed verification đã đến hạn;
3. retrieval training đến hạn;
4. unit `KEEP` đầu tiên theo prerequisite order;
5. chờ delayed verification;
6. `GOAL_ACHIEVED` khi mọi requirement có achievement/evidence/freshness phù hợp;
7. `BLOCKED` nếu không còn action đủ điều kiện.

Mọi kết quả có `reasonCode`, target type/id, estimated minutes và policy version. Đây là rule-based baseline; chưa dùng ranking model, graph database, optimizer hay Agent.

## 3. Learning Service read path

`GoalJourneyService` đọc active goal plan của learner. Nếu chưa có pack, trả `RESELECT_PACK`; nếu pack đã retire hoặc Course snapshot không còn published, trả `PACK_RETIRED`. Với pack hợp lệ, service đọc song song:

- published goal-pack snapshot qua Course internal API;
- canonical knowledge state của Phase 13;
- entitlement enrollment;
- practical submission cần revision;
- delayed-recall và training retrieval đến hạn.

Service map các nguồn này vào pure policies rồi trả `GET /api/learning-journey/current`. Endpoint được bảo vệ bởi `AuthGuard`; frontend chỉ render server result.

## 4. Web surface

Dashboard gọi server action `getCurrentLearningJourneyAction()` cùng các foundation actions hiện có. Goal onboarding vẫn dùng access/entitlement flow cũ, nhưng sau khi lưu goal callback làm tăng `refreshKey` để panel đọc lại active context.

Card `Goal journey` hiển thị:

- action hiện tại và reason code;
- knowledge-state revision;
- từng unit với `KEEP`, `SKIP` hoặc `BLOCKED`;
- link mở unit trực tiếp;
- link `Mở ôn tập` hoặc `Sửa bài thực hành` tới surface đang có.

Course vẫn là content/commercial container. Goal completion không tự suy ra course completion, certificate hoặc mastery ngoài claim policy.

Mỗi foundation request được load độc lập ở client. Path, knowledge state, journey, retrieval và practical surface cập nhật khi response tương ứng hoàn tất; request chậm hoặc lỗi không làm mất các capability đã có dữ liệu. Admin foundation áp dụng cùng nguyên tắc cho framework, path versions và goal packs.

## 5. Playwright MCP verification

Flow đã chạy trên dev environment:

1. Mở `http://localhost:3000/login`.
2. Đăng nhập learner dev hiện hữu.
3. Mở dashboard và chọn `Đổi mục tiêu`.
4. Chọn published pack `Backend retry, idempotency and error reasoning · v2`.
5. Bấm `Lưu mục tiêu`.
6. Xác nhận card `Goal journey` hiển thị `DELAYED_VERIFICATION_DUE`, ba unit `KEEP` và các link unit.
7. Bấm `Mở ôn tập`; URL chuyển tới `#retrieval-practice`.
8. Đọc console qua Playwright MCP; không có error.

Flow này chứng minh vertical slice và UI wiring. Technical tests hiện bao phủ 9 policy cases và 21 service/controller cases; runtime Neon xác nhận active goal → published pack → `READY` journey → `RETRIEVAL_DUE` với `pathRevision`. Nó chưa chứng minh mọi producer/evidence scenario, full role/accessibility journey hoặc learning effectiveness; các gate đó thuộc Phase 16–19.
