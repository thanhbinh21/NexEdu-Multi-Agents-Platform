# Phase 24 — Final acceptance và pilot handoff

**Trạng thái:** `BACKEND BASELINE PREPARED/NOT FROZEN; FULL FOUR-PACK ACCEPTANCE HOLD`
**Ngày checkpoint:** 2026-09-21
**Candidate:** backend baseline manifest — chưa freeze
**Quyết định hiện tại:** `HOLD`

## Cập nhật close-out 2026-09-21

Canonical backend runtime đã đi hết goal selection → unit → objective → practical → Creator review → delayed retrieval → knowledge state → `GOAL_ACHIEVED` → `NO_ACTION` cho development learner `phase7-pilot-student-free`. Bằng chứng chi tiết nằm tại [Phase 24 runtime gate](../../evidence/phase-24/phase-24-runtime-gate-2026-09-21.md), còn snapshot/hash/backend scope nằm tại [backend study baseline manifest](../../evidence/workstreams/w2/backend-study-baseline-manifest.json).

Đây là backend study baseline evidence. Full four-pack Phase 24, authenticated Web → Kong evidence, role-complete accessibility/recovery, independent editorial review và human study chưa được claim hoàn tất. Recruitment vẫn đóng; Practice Coach vẫn default-off.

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
| Toolchain | Node `v24.11.1`, pnpm `8.15.0`, Vitest `4.1.5`, Turbo `2.9.9` | Khớp root engine `^24.0.0` cho backend baseline; hash nằm trong manifest. |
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
- `P24-02`: **BACKEND BASELINE PREPARED / NOT FROZEN** — snapshot/hash nằm trong [backend-study-baseline-manifest.json](../../evidence/workstreams/w2/backend-study-baseline-manifest.json); source vẫn là working-tree patch, chưa có independent editorial PASS.
- `P24-03` đến `P24-05`: **PARTIAL / NOT COMPLETE** — backend journey đã đóng; full four-pack matrix, authenticated UI boundary, role-complete accessibility/recovery và editorial sign-off vẫn thiếu.
- `P24-06` đến `P24-07`: **NOT COMPLETE** — chưa có candidate freeze, rehearsal/handoff và pilot decision đủ điều kiện. Decision record fresh nằm trong [phase-24-final-acceptance-2026-09-20.md](../../evidence/phase-24/phase-24-final-acceptance-2026-09-20.md).
- `FINAL_ACCEPTANCE`: **HOLD**.
- `PRODUCT_VALIDATION`: **PENDING**.
- `PILOT_READINESS`: **PENDING**.
- Phase 23 AI: **DEFER / NOT APPLICABLE cho baseline manual hiện tại**, theo [ADR-017](../../decisions/ADR-017-defer-phase-23-ai-draft.md).

## Blocker chính trước khi chạy matrix

1. Independent editorial reviewer chưa thực hiện và ký backend pack; ba pack còn lại cũng chưa có reviewer sign-off.
2. Source/content/policy snapshot đã chuẩn bị nhưng working tree chưa clean/committed; full four-pack candidate chưa frozen.
3. Phase 20/21 role-complete accessibility/recovery và authenticated Web → Kong evidence chưa đủ để đóng full Phase 24.
4. Target Neon development và historical Course migration discrepancy vẫn cần disposition riêng nếu mở full Phase 24; không reset hoặc xóa migration history.
5. W3 coordinator/reviewer/data-custodian chưa được chỉ định; recruitment/human study chưa được phép bắt đầu.

Chi tiết owner và điều kiện mở lại nằm trong [READINESS-REGISTRY.md](./READINESS-REGISTRY.md). Chi tiết scenario, precondition, expected outcome, reset và evidence nằm trong [scenario-manifest.json](./scenario-manifest.json).

## Bước tiếp theo

Sau khi các blocker upstream đóng, cần tạo candidate revision mới, ghi hash/source/config/content versions, khởi động đúng service stack tuần tự theo resource budget, chạy từng scenario qua UI/service boundary, lưu sanitized evidence và chỉ sau đó lập decision record/pilot handoff. Không sửa lịch sử kết quả của candidate `r0`.
