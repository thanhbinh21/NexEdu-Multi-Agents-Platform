# Phase 24 — Final acceptance và pilot handoff

**Trạng thái:** `IMPLEMENTED — P24-01 COMPLETE; P24-02 PREPARED/NOT FROZEN; P24-03/P24-05 PARTIAL; FINAL ACCEPTANCE HOLD`  
**Ngày checkpoint:** 2026-09-20  
**Candidate:** `phase24-candidate-2026-09-20-r1` — chưa freeze  
**Quyết định hiện tại:** `HOLD`

## Phạm vi checkpoint

Checkpoint này triển khai readiness, candidate preparation và fresh technical acceptance slice của Phase 24:

1. Tổng hợp readiness/defect registry từ Phase 20–23, migration status, toolchain và source-of-truth.
2. Chuẩn bị candidate manifest và scenario manifest cho acceptance matrix A24-01 đến A24-13.
3. Tạo candidate revision `r1`, chạy lại service/UI technical gates và ghi final acceptance decision.

Đây chưa phải là final acceptance, chưa phải `PROMOTE_DEV_BASELINE` và chưa mở pilot. Ở checkpoint P24-01/P24-02 ban đầu không có migration deploy, seed, cleanup hay database mutation; runtime slice về sau dùng disposable fixture development đã được cho phép và được ghi riêng trong runtime evidence.

Evidence chi tiết của checkpoint được lưu tại [phase-24-readiness-2026-09-20.md](../../evidence/phase-24/phase-24-readiness-2026-09-20.md). Evidence runtime bổ sung nằm tại [phase-24-runtime-2026-09-20.md](../../evidence/phase-24/phase-24-runtime-2026-09-20.md).

## Bằng chứng đã kiểm tra

| Kiểm tra | Kết quả | Ý nghĩa |
|---|---|---|
| Course `prisma migrate status` | `22 migrations; Database schema is up to date` | Technical status hiện tại đạt; không đóng historical migration investigation chỉ bằng status này. |
| Learning `prisma migrate status` | `24 migrations; Database schema is up to date` | Technical status hiện tại đạt. |
| `pnpm verify:phase22:canonical` | Lần đầu `BLOCKED — fetch failed`; sau khi start stack `READY` cho 4/4 pack | Lần đầu là failed setup attempt; kết quả sau startup là technical readiness, không thay thế full acceptance. |
| Toolchain | Node `v22.12.0`, pnpm `8.15.0`; package yêu cầu Node `^24.0.0` | Mismatch phải được xử lý trước candidate freeze; không tự đổi toolchain máy. |
| Working tree | Dirty, có thay đổi liên quan Phase 21–24 | Candidate chưa thể coi là frozen hoặc reproducible release snapshot. |

Evidence runtime bổ sung sau khi khởi động stack development:

- Course health `200`, Learning health `200` và canonical verifier trả `READY` cho cả bốn pack, producer `READY`, opportunity `PUBLISHED`.
- Disposable learner đăng nhập qua Web, enroll free access course, mở Discovery và thấy đủ bốn canonical pack.
- Objective knowledge check đầu tiên của cả bốn pack đạt `100% · Đạt` qua UI; đây chỉ là objective slice, chưa thay thế practical/retrieval/recovery journey.
- Browser console không có error trong lượt kiểm tra; service logs ghi Redis local `ECONNREFUSED` nhưng service fallback thành công, vì vậy operations/session-cache gate vẫn cần ghi limitation.

Artifacts browser: [four-pack discovery](../../evidence/phase-24/phase-24-discovery-four-packs-2026-09-20.png), [learner objective result](../../evidence/phase-24/phase-24-learner-objective-pass-2026-09-20.png).

Evidence runtime mới nhất:

- Learner đã đi qua objective slice của cả bốn pack và thực hiện retrieval `fail → correction → next prompt` bằng UI thật.
- Disposable Creator đã nhận practical submission, chấm và lưu review qua `/instructor/reviews`. Trong quá trình đó đã sửa compatibility bug khi rubric cũ không có `weight`; chi tiết ở [runtime evidence](../../evidence/phase-24/phase-24-runtime-2026-09-20.md).
- Responsive smoke ở 320/768/1280 không có horizontal overflow; browser console có 0 error và 0 warning.
- Redis local vẫn unavailable nên session-cache/operations recovery chưa được đóng.

## Gate summary

- `P24-01`: **COMPLETE** — blocker, owner, closure condition và evidence gap đã được ghi trong [READINESS-REGISTRY.md](./READINESS-REGISTRY.md).
- `P24-02`: **PREPARED / NOT FROZEN** — revision `r1` nằm trong [CANDIDATE-MANIFEST-r1.md](./CANDIDATE-MANIFEST-r1.md) và [scenario-manifest-r1.json](./scenario-manifest-r1.json); `r0` được giữ làm historical baseline.
- `P24-03` đến `P24-05`: **PARTIAL / NOT COMPLETE** — đã có fresh learner objective slice, retrieval correction và disposable practical-review proof; full canonical matrix, negative/race/recovery và editorial sign-off vẫn thiếu.
- `P24-06` đến `P24-07`: **NOT COMPLETE** — chưa có candidate freeze, rehearsal/handoff và pilot decision đủ điều kiện. Decision record fresh nằm trong [phase-24-final-acceptance-2026-09-20.md](../../evidence/phase-24/phase-24-final-acceptance-2026-09-20.md).
- `FINAL_ACCEPTANCE`: **HOLD**.
- `PRODUCT_VALIDATION`: **PENDING**.
- `PILOT_READINESS`: **PENDING**.
- Phase 23 AI: **DEFER / NOT APPLICABLE cho baseline manual hiện tại**, theo [ADR-017](../../decisions/ADR-017-defer-phase-23-ai-draft.md).

## Blocker chính trước khi chạy matrix

1. Phase 20 runtime/recovery và Phase 21 product/accessibility validation chưa có close evidence role-complete.
2. Phase 22 chưa có human editorial sign-off độc lập cho cả bốn canonical packs; full four-pack learner/Discovery/recovery journey cũng chưa được chứng minh trên một candidate freeze.
3. Runtime verifier đã có một lần `READY` sau khi start đúng Course/Learning baseline; lần `fetch failed` ban đầu được giữ như failed setup attempt. Redis fallback và full runtime matrix vẫn là limitation.
4. Candidate cần xử lý Node engine mismatch và xác nhận target Neon development database là môi trường có kiểm soát cho acceptance, không nhầm với disposable local database.
5. Historical Course migration discrepancy được Phase 22 ghi nhận cần reconciliation giữa repo và database; không được sửa bằng fake migration, reset hoặc xóa migration history.

Chi tiết owner và điều kiện mở lại nằm trong [READINESS-REGISTRY.md](./READINESS-REGISTRY.md). Chi tiết scenario, precondition, expected outcome, reset và evidence nằm trong [scenario-manifest.json](./scenario-manifest.json).

## Bước tiếp theo

Sau khi các blocker upstream đóng, cần tạo candidate revision mới, ghi hash/source/config/content versions, khởi động đúng service stack tuần tự theo resource budget, chạy từng scenario qua UI/service boundary, lưu sanitized evidence và chỉ sau đó lập decision record/pilot handoff. Không sửa lịch sử kết quả của candidate `r0`.
