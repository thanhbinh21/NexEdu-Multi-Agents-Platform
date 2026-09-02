# Evidence log — thực thi `docs/discovery/00-strategic-master-plan.md`

Ngày ghi nhận: 2026-08-29  
Database runtime: các Neon database hiện hữu của từng service. Không dùng disposable database và không tắt Neon.

## Phase 0 — Product Truth & Acceptance Recovery

**PASS.**

- **Historical infrastructure evidence (superseded 2026-08-29):** evidence cũ ghi `lms-kafka`, `lms-zookeeper`, `lms-kafka-ui`, `lms-kong-gateway`. ZooKeeper và Kafka UI đã được loại khỏi runtime; topology chuẩn hiện tại là KRaft single-node với `lms-kafka` và `lms-kong-gateway`.
- Migration status trên Neon: Auth 10, Course 17, Learning 14, Media 2, Notification 3, Ops Evidence 9, Payment 12; tất cả báo `Database schema is up to date`.
- Backfill apply đã chạy: Course tạo 15 `CourseVersion` legacy-partial và pin 116 enrollment signals; Learning pin 117 enrollments, tạo 1.044 resume states và 462 completion evidence; Payment không còn order pending cần xử lý, 69 historical orders được quarantine đúng policy không suy diễn purchase-time version.
- Runtime qua Kong: free/paid learning, progress, completion/certificate, order history và role boundaries đã được kiểm tra trên service đang chạy.
- Payment acceptance: signature sai trả `401`; valid webhook lần đầu `CONFIRM_SUCCESS`; gửi lại cùng webhook trả `ALREADY_CONFIRMED`; admin refund order đã pin trả `200 REFUNDED` và xuất entitlement reversal.
- Kafka reversal acceptance: sau refund, `my-enrollments` trả `accessStatus=REVOKED`, còn `GET /learning/api/learn/:courseId` trả `403 Quyền truy cập khóa học đã bị thu hồi`.
- Verification: `pnpm test:smoke` với `RUN_SERVICE_SMOKE=true` đạt 13/13; `pnpm test` đạt 16/16 tasks; `pnpm build` đạt 15/15; `pnpm test:architecture` đạt 6/6.

### Current Phase 0 continuation — 2026-08-30

- Runtime hiện tại giữ Neon làm database; `pnpm docker:up` + `pnpm docker:health` xác nhận Kafka KRaft single-node và Kong healthy. Kafka runtime có đủ 17 declared topics và 5 consumer groups; `ensureKafkaTopics()` được gọi trước consumer subscription để startup trên broker mới không gặp `UNKNOWN_TOPIC_OR_PARTITION`.
- Đã sửa service dev workflow để sáu persistent services có đủ concurrency (`dev:services --concurrency=7`) và bổ sung regression test `INV-08`.
- Acceptance qua Kong và Neon: free course enrollment/access, paid order creation/continue, SePay invalid signature `401`, valid webhook `CONFIRM_SUCCESS`, replay `ALREADY_CONFIRMED`, order `COMPLETED` với pinned `CourseVersion`, refund idempotent → access `403`/`REVOKED`, sau đó repurchase → entitlement được cấp lại đúng pinned version. Negative authorization trả `401/403`; dashboard, order history, learning progress, certificates và public certificate verification nhất quán. Không có developer data intervention; state được tạo/cập nhật qua các API runtime bình thường.
- Browser acceptance: login, student dashboard, free course detail → learner workspace, paid course detail, order history và certificates page đã render qua web app; browser console không có error/exception.
- Fresh verification: `pnpm test:smoke` mặc định đạt `5 passed, 8 skipped`; `RUN_SERVICE_SMOKE=true pnpm test:smoke` đạt `13/13`; `pnpm test:architecture` đạt `8/8`; Kafka client test đạt `4/4`; `pnpm test` đạt `16/16 tasks`; `pnpm build` đạt `15/15`; `pnpm lint` exit `0` với `0 errors` (còn 225 legacy warnings); toàn bộ 7 Neon databases báo `Database schema is up to date`.

**Phase 0 exit gate: PASS. Không mở hoặc triển khai Phase 1/2/3 trong continuation này.**

## Phase 1 — Role-complete Pilot LMS

**PASS trong scope của roadmap.**

- Student browser flow: login, dashboard, free learning/progress, paid learning, certificates, orders và unauthorized instructor redirect.
- Instructor browser flow: studio/course list, learner report/gradebook + CSV action, Q&A inbox và unanswered filter.
- Admin browser flow: orders/event-sourcing list, support, course moderation; order mới có pinned version được refund bằng form UI và list cập nhật sang `Hoàn tiền`.
- Scoped Chrome accessibility tree audit sau bổ sung accessible names: Admin Orders, Student Dashboard, Instructor Learners và Instructor Q&A đều có 0 unnamed actionable nodes. Các nút/icon/select thiếu name trong scope đã được sửa.
- Baseline activation/first-practice/completion/retention/support snapshot được thu thập bằng `collect-phase2-metrics.ts` từ dữ liệu Neon trước mốc `2026-08-29T14:00:00Z`.

## Phase 2 — High-value Learning Foundation

**Implementation PASS; exit gate metrics CHƯA PASS.**

- Đã triển khai goal onboarding cho ba goal, controlled skill taxonomy, topic/path mapping, practical task + manual review → mastery evidence, spaced retrieval và content freshness metadata.
- Đã seed idempotent: 4 skill domains, 9 skills, 3 published paths, 3 practical tasks và cohort `SPACED_RETRIEVAL_V1` gồm 10 treatment/10 control với delayed-recall window 24 giờ.
- Runtime cả ba goal đều save thành công, mỗi goal có path/task; mọi path có skill, prerequisite ở sequence (item đầu có thể không cần prerequisite), outcome và evidence mapping.
- Practical task runtime: submission `SUBMITTED` → hai Instructor review độc lập → aggregate score `83`, `reviewCount=2`, `agreementReady=true` → mastery evidence tạo cho các skill mapping.
- Spaced review runtime: queue trả item, answer đúng trả `200`, `repetitions=1`, `intervalDays=1`, due date được dời về tương lai; controller phân biệt `TRAINING` và `DELAYED_RECALL` theo cohort window.
- Test mới cho learning/course foundation đã pass; full test/build/lint/smoke cũng pass.
- Metric snapshot lúc `2026-08-29T15:39:11.575Z`: baseline 117 enrollments, activation 100%, first-practice 91,45%, completion 3,42%; Phase 2 có 1 practical submission approved, 1/1 spaced review đúng, 20 cohort assignments và rubric agreement 100% trên 2 reviewer.

### Exit-gate còn mở

- `time-to-first-practice`: baseline hiện đo lesson evidence còn Phase 2 đo practical submission, chưa phải cùng định nghĩa/cohort nên không được claim cải thiện 15%.
- `delayed recall`: control cohort và delayed-recall window 24 giờ đã được pre-register/seed; gate hiện `NOT_AVAILABLE` vì window chưa elapsed và chưa có outcome đủ tối thiểu 5 learner mỗi arm.
- `rubric agreement`: gate hiện PASS ở evidence runtime: 2 reviewer độc lập, agreement `100%` (target `>=80%`, max rubric gap `15`).
- `support incidents`: hiện 0 action trong Phase 2 và guardrail chưa tăng, nhưng chưa dùng dữ liệu này để bù cho các gate còn thiếu.
- Vì time-to-first-practice chưa comparable và delayed recall chưa có outcome đủ window, Phase 2 chưa được đánh dấu `PASS/CLOSED`; Phase 3 chưa được triển khai.

Lệnh tái tạo metric snapshot:

```text
pnpm --filter @lms/learning-service exec tsx src/scripts/collect-phase2-metrics.ts --baseline-before=2026-08-29T14:00:00.000Z
```

## Runtime handoff sau Kafka optimization (2026-08-29)

Phase 2 vẫn mở với status **Implementation PASS; exit gate metrics CHƯA PASS** và các blocker hiện có ở trên. Task tối ưu runtime này **không resume Phase 2, không thu thập metrics, không chạy migration/seed/browser acceptance và không thay đổi product evidence**.

Khi tiếp tục Phase 2, áp dụng runtime assumptions mới:

1. Dọn process/container cũ, sau đó chạy `pnpm docker:up` (chỉ Kafka KRaft + Kong).
2. Chạy `pnpm docker:health`; chỉ khi Kafka/Kong healthy mới start từng service cần cho scenario.
3. Chạy narrow test/smoke trước, smoke API/event luôn đi qua Kong; mở rộng verification tuần tự sau khi PASS.
4. Chạy `pnpm docker:down` và `pnpm dev:kill-ports` ngay khi scenario kết thúc.

Không quay lại Kafka/ZooKeeper topology, Kafka UI mặc định, `docker-compose` command cũ hoặc workflow mở toàn bộ service/process. Global Working Rule trong `AGENTS.md` và `CLAUDE.md` là mặc định cho mọi phase tiếp theo.
