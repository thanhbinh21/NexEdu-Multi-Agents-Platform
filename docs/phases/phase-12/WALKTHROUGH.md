# Phase 12 walkthrough — Retrieval evidence và fixed scheduler

## Tạo và phân loại item

1. Item được tạo với `purpose` và `itemVersion`.
2. Legacy item được map từ `outcomeItem`/`cohortId` trong migration.
3. Queue chỉ lấy `PERSONAL`/`TRAINING` item đến hạn và `DELAYED_RECALL` item đã tới delayed window.
4. `OUTCOME` item không vào training queue.

## Submit và server grading

1. Learner gửi response cùng `x-idempotency-key`.
2. Learning Service đọc answer key server-side.
3. `deterministic-v1` normalize rồi so sánh exact; browser không cung cấp `isCorrect`.
4. Attempt được tạo append-only với purpose/item/scheduler/grader snapshots.
5. Public response loại `expectedAnswer` và trả typed grading feedback.

## Scheduling

- Training/personal: `fixed-v2` đặt lịch 1, 3, 7 hoặc 14 ngày; câu sai quay về 1 ngày.
- Delayed recall: ghi attempt, không chạy training scheduler; item đã có delayed attempt sẽ không xuất hiện lại trong queue và feedback không gán next due training.
- Outcome: ghi attempt, không thay đổi training schedule.
- Replay cùng idempotency key: trả kết quả cũ, không tạo attempt mới.

## Technical boundary

- Dùng NestJS, Prisma, PostgreSQL, Zod, Next.js/React và Vitest hiện có.
- Không thêm FSRS, `ts-fsrs`, AI, Agent, Redis hoặc queue framework.
- FSRS chỉ là candidate optimization sau khi có baseline review history, workload và held-out outcome.

## Runtime verification trên Neon

Migration được apply bằng `prisma migrate deploy` trên Learning Neon database sau khi `prisma migrate status` xác nhận đúng target. Flow qua Kong dùng JWT dev fixture và đi qua các bước queue → server grading → fixed-v2 scheduling → idempotency replay. Database query xác nhận attempt lineage; không có expected answer trong public response.

Runtime này chỉ chứng minh technical/product flow. Nó không claim retention lift, FSRS superiority, mastery validity, learning effectiveness hoặc AI value.
