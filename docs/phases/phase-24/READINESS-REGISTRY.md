# Phase 24 readiness / defect registry

Registry này là snapshot của checkpoint P24-01. `OPEN` nghĩa là chưa đóng; `BLOCKED` nghĩa là chưa thể chạy hoặc kết luận; `CLOSED` chỉ áp dụng cho disposition đã có bằng chứng/ADR rõ ràng.

| ID | Khu vực | Status | Owner | Bằng chứng hiện có | Điều kiện đóng | Ảnh hưởng |
|---|---|---|---|---|---|---|
| B24-01 | Phase 20 runtime/recovery | `OPEN` | Phase 20, Course/Learning | Phase 20 record vẫn giữ runtime exit gate mở; evidence cũ chỉ là slice | Fresh authenticated recovery evidence qua Web → Kong → owner service, gồm replacement/withdrawal | Chặn A24-02/03/07/08 |
| B24-02 | Phase 21 product/accessibility | `OPEN` | Web/Product | Phase 21 có technical + authenticated local runtime pass; product validation còn pending | Role-complete keyboard, focus/error/status, 320/768/1280 và zoom 200% evidence | Chặn A24-04/08/10 |
| B24-03 | Phase 22 editorial review | `OPEN` | Content reviewer + Phase 22 | Backend editorial package đã sẵn sàng; chưa có reviewer domain độc lập thực hiện và ký PASS cho backend pack hoặc ba pack còn lại | Ghi reviewer, ngày, source/rubric review và decision cho từng pack | Chặn study release/A24-01/02/09 |
| B24-04 | Phase 22 four-pack runtime | `PARTIAL` | Phase 22, Learning, Course, Web | Backend study baseline đã có full learner journey; ba pack còn lại, authenticated Web → Kong evidence và full role/accessibility matrix chưa hoàn tất | Fresh UI evidence cho activate → learning → assessment/practical → retrieval → next action của từng pack | Chặn full Phase 24 freeze |
| B24-05 | Phase 22 negative/race/recovery | `OPEN` | Course/Learning/Web | Behavior tests đã đóng một số negative/race cases; chưa có full integrated matrix | Evidence cho withdrawn producer, duplicate submit/publish, dead-link và recovery qua service boundary | Chặn A24-06/07/08 |
| B24-06 | Local runtime verifier | `CLOSED` | Acceptance runner | Sau khi start Course/Learning đúng baseline, `pnpm verify:phase22:canonical` trả `READY`; health hai service HTTP `200` | Giữ output sanitized trong runtime evidence; mở lại nếu service/content revision thay đổi | Không còn chặn technical verifier |
| B24-07 | Toolchain reproducibility | `CLOSED_FOR_BACKEND_BASELINE` | Repository owner | Runtime evidence dùng Node `v24.11.1`, pnpm `8.15.0`, Vitest `4.1.5`, Turbo `2.9.9`; phù hợp root engine `^24.0.0` | Giữ toolchain hash trong backend baseline; full Phase 24 mở lại nếu environment khác được dùng | Không chặn backend baseline |
| B24-08 | Database target isolation | `OPEN` | Acceptance + service owners | Course/Learning trỏ Neon development `neondb`; disposable fixture prefix đã được giới hạn và user đã cấp quyền local development, nhưng target vẫn không phải local disposable PostgreSQL | Ghi environment identifier, quyền, cleanup boundary và approved fixture prefix; xác nhận cleanup coverage trước claim hoàn tất | Chặn destructive/mutating acceptance và cleanup claim |
| B24-09 | Course migration history | `OPEN` | Course DB/repository owner | Phase 22 record ghi một migration DB thiếu file repo; fresh status hiện báo up-to-date | Reconcile repo/database history bằng migration-safe procedure hoặc ghi accepted baseline discrepancy | Chặn reproducibility; không tự fake/reset |
| B24-10 | Evidence/artifact integrity | `PARTIAL` | Acceptance owner | Backend baseline manifest, runtime hash, editorial package và study handoff đã có; complete four-pack result bundle và independent sign-off còn thiếu | Mỗi scenario có artifact tồn tại, readable, hash, timestamp, owner và candidate link | Chặn full comparator/decision |
| B24-11 | Phase 23 AI disposition | `CLOSED` | Phase 23 | ADR-017 và protocol ghi `DEFER`, flag OFF, manual path không gọi provider | Chỉ reopen khi scope AI, provider, safety, kill switch và review được freeze riêng | Không chặn manual baseline hiện tại |
| B24-12 | Pilot handoff | `PARTIAL` | Acceptance/support/product | Backend study handoff đã chuẩn bị; coordinator, independent reviewer, support window và pilot authorization chưa có | Hoàn tất runbook, escalation, access provisioning và rollback/support boundary | Chặn `PILOT_READINESS` |

## Quy tắc xử lý

- Không xóa historical finding khi một test mới xanh; chỉ thêm evidence với source/candidate revision mới.
- Không dùng seed/disposable fixture để thay cho producer lineage, editorial sign-off hoặc participant outcome.
- Nếu phát hiện failure thực tế, decision phải là `REVISE` kèm evidence thiếu; nếu chỉ thiếu môi trường/evidence thì `HOLD`.
- Không chạy migration deploy hoặc cleanup trên target chưa được phân loại rõ là development/disposable.
