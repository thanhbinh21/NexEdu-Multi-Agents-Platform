# Phase 24 walkthrough — P24-01/P24-07 checkpoint

## Kết quả checkpoint

Phase 24 đã đi từ readiness inventory, service runtime và candidate/scenario preparation sang candidate revision `phase24-candidate-2026-09-20-r1`. Candidate vẫn `NOT_FROZEN`; quyết định tổng hợp là `HOLD`.

Artifacts:

- [README.md](./README.md): scope, gate summary và quyết định hiện tại.
- [READINESS-REGISTRY.md](./READINESS-REGISTRY.md): blockers/owners/closure conditions.
- [CANDIDATE-MANIFEST.md](./CANDIDATE-MANIFEST.md): source, toolchain, environment identifier, content baseline và freeze rule.
- [scenario-manifest.json](./scenario-manifest.json): 13 mandatory/disposition rows với precondition, expected, owner, reset và evidence yêu cầu.
- [CANDIDATE-MANIFEST-r1.md](./CANDIDATE-MANIFEST-r1.md) và [scenario-manifest-r1.json](./scenario-manifest-r1.json): candidate revision và fresh disposition.
- [runtime evidence](../../evidence/phase-24/phase-24-runtime-2026-09-20.md): fresh verifier, learner correction, disposable Creator review, responsive smoke và validation.
- [final acceptance](../../evidence/phase-24/phase-24-final-acceptance-2026-09-20.md): kết quả fresh r1 và decision `HOLD`.

## Các lệnh đã chạy

Các lệnh read-only của checkpoint ban đầu dưới đây không có seed/migration mutation; runtime slice về sau dùng disposable fixture development và được ghi riêng trong runtime evidence:

```text
pnpm --filter @lms/course-service prisma:migrate:status
→ 22 migrations found; Database schema is up to date

pnpm --filter @lms/learning-service prisma:migrate:status
→ 24 migrations found; Database schema is up to date

pnpm verify:phase22:canonical
→ BLOCKED: fetch failed (Course/Learning service không lắng nghe ở local ports trong checkpoint)

Sau khi khởi động Course `3002`, Learning `3006`, Auth `3001` và Web `3000`:

GET http://localhost:3002/health
→ 200

GET http://localhost:3006/health
→ 200

pnpm verify:phase22:canonical
→ READY; 4/4 pack PUBLISHED; 4/4 producer READY; 4/4 opportunity PUBLISHED

Candidate r1 fresh UI slice:
→ disposable learner submit practical
→ disposable Creator mở queue, thấy `Aggregate: 100/100`
→ lưu review, queue trống, evidence trace được xác nhận

pnpm cleanup:phase22:disposable
→ remaining counters đều bằng 0
```

Lần `fetch failed` đầu tiên được giữ nguyên như một failed setup attempt; lần verifier sau khi service startup là technical readiness evidence. Disposable learner đã đăng nhập/enroll, mở Discovery thấy đủ 4 pack và hoàn thành objective check đầu tiên của cả 4 pack với `100% · Đạt`. Learner cũng đã thực hiện retrieval sai rồi sửa qua UI; disposable Creator đã nhận/chấm practical submission qua queue. Đây chưa phải full A24-02 vì full practical/review/retrieval/recovery journey cho từng canonical pack chưa chạy.

## Tại sao chưa chạy final matrix

Plan Phase 24 yêu cầu đóng upstream Phase 20–22, có editorial sign-off cho bốn pack, freeze candidate và xác định target/fixture isolation trước final runtime. Các điều kiện này hiện chưa đầy đủ. Chạy tiếp có thể tạo evidence không tái lập hoặc nhầm fixture với production path, vì vậy checkpoint dừng ở `HOLD` đúng theo plan.

## Cách tiếp tục

1. Đóng các row `B24-01` đến `B24-05`, xử lý toolchain/target ở `B24-07`/`B24-08` và reconcile migration note `B24-09`.
2. Chụp candidate revision mới với full working-tree inventory, source/config/content hashes và browser/service versions.
3. Chạy từng row trong [scenario-manifest.json](./scenario-manifest.json) tuần tự, ghi `PASS`, `FAIL`, `BLOCKED`, `NOT_RUN` hoặc `NOT_APPLICABLE` đúng theo observed evidence.
4. Lưu sanitized evidence/hash index, rehearsal và cleanup proof; chỉ sau đó lập decision/pilot handoff.
