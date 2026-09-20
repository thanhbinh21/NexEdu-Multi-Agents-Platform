# Phase 24 readiness / defect registry

Registry này là snapshot của checkpoint P24-01. `OPEN` nghĩa là chưa đóng; `BLOCKED` nghĩa là chưa thể chạy hoặc kết luận; `CLOSED` chỉ áp dụng cho disposition đã có bằng chứng/ADR rõ ràng.

| ID | Khu vực | Status | Owner | Bằng chứng hiện có | Điều kiện đóng | Ảnh hưởng |
|---|---|---|---|---|---|---|
| B24-01 | Phase 20 runtime/recovery | `OPEN` | Phase 20, Course/Learning | Phase 20 record vẫn giữ runtime exit gate mở; evidence cũ chỉ là slice | Fresh authenticated recovery evidence qua Web → Kong → owner service, gồm replacement/withdrawal | Chặn A24-02/03/07/08 |
| B24-02 | Phase 21 product/accessibility | `OPEN` | Web/Product | Phase 21 có technical + authenticated local runtime pass; product validation còn pending | Role-complete keyboard, focus/error/status, 320/768/1280 và zoom 200% evidence | Chặn A24-04/08/10 |
| B24-03 | Phase 22 editorial review | `BLOCKED` | Content reviewer + Phase 22 | Canonical seed/technical verifier trong record; chưa có reviewer domain độc lập cho cả bốn pack | Ghi reviewer, ngày, source/rubric review và decision cho từng pack | Chặn A24-01/02/09 |
| B24-04 | Phase 22 four-pack runtime | `OPEN` | Phase 22, Learning, Course, Web | Có fresh verifier, four-pack Discovery/objective slice, retrieval correction và disposable practical-review slice; chưa có complete learner journey cho cả bốn pack trên frozen candidate | Fresh UI evidence cho activate → learning → assessment/practical → retrieval → next action của từng pack | Chặn A24-02/09/12 |
| B24-05 | Phase 22 negative/race/recovery | `OPEN` | Course/Learning/Web | Behavior tests đã đóng một số negative/race cases; chưa có full integrated matrix | Evidence cho withdrawn producer, duplicate submit/publish, dead-link và recovery qua service boundary | Chặn A24-06/07/08 |
| B24-06 | Local runtime verifier | `CLOSED` | Acceptance runner | Sau khi start Course/Learning đúng baseline, `pnpm verify:phase22:canonical` trả `READY`; health hai service HTTP `200` | Giữ output sanitized trong runtime evidence; mở lại nếu service/content revision thay đổi | Không còn chặn technical verifier |
| B24-07 | Toolchain reproducibility | `OPEN` | Repository owner | Node `v22.12.0`; root `package.json` yêu cầu Node `^24.0.0`; pnpm `8.15.0` | Chốt runtime Node phù hợp hoặc ghi accepted exception/reproduction rule; không chỉnh máy âm thầm | Chặn candidate freeze/rehearsal |
| B24-08 | Database target isolation | `OPEN` | Acceptance + service owners | Course/Learning trỏ Neon development `neondb`; disposable fixture prefix đã được giới hạn và user đã cấp quyền local development, nhưng target vẫn không phải local disposable PostgreSQL | Ghi environment identifier, quyền, cleanup boundary và approved fixture prefix; xác nhận cleanup coverage trước claim hoàn tất | Chặn destructive/mutating acceptance và cleanup claim |
| B24-09 | Course migration history | `OPEN` | Course DB/repository owner | Phase 22 record ghi một migration DB thiếu file repo; fresh status hiện báo up-to-date | Reconcile repo/database history bằng migration-safe procedure hoặc ghi accepted baseline discrepancy | Chặn reproducibility; không tự fake/reset |
| B24-10 | Evidence/artifact integrity | `OPEN` | Acceptance owner | Đã có sanitized runtime/readiness/browser artifacts và responsive screenshot; chưa có hash index và complete candidate result bundle cho toàn bộ matrix | Mỗi scenario có artifact tồn tại, readable, hash, timestamp, owner và candidate link | Chặn comparator/decision |
| B24-11 | Phase 23 AI disposition | `CLOSED` | Phase 23 | ADR-017 và protocol ghi `DEFER`, flag OFF, manual path không gọi provider | Chỉ reopen khi scope AI, provider, safety, kill switch và review được freeze riêng | Không chặn manual baseline hiện tại |
| B24-12 | Pilot handoff | `OPEN` | Acceptance/support/product | Chưa có coordinator, content reviewer/support window, pilot scope hoặc stopping-rule sign-off | Hoàn tất runbook, escalation, access provisioning và rollback/support boundary | Chặn `PILOT_READINESS` |

## Quy tắc xử lý

- Không xóa historical finding khi một test mới xanh; chỉ thêm evidence với source/candidate revision mới.
- Không dùng seed/disposable fixture để thay cho producer lineage, editorial sign-off hoặc participant outcome.
- Nếu phát hiện failure thực tế, decision phải là `REVISE` kèm evidence thiếu; nếu chỉ thiếu môi trường/evidence thì `HOLD`.
- Không chạy migration deploy hoặc cleanup trên target chưa được phân loại rõ là development/disposable.
