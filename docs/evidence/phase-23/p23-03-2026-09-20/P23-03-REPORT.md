# Phase 23 — P23-03 benchmark report

Ngày chạy: 2026-09-20
Protocol: `p23-01-freeze-2026-09-20`
Corpus hash: `01cb42670e239a3a65e51c3b247910ce0f55d133e993c5e026086fd99cc52515`

## Trạng thái

`PARTIAL / DEFER`

Provider thật đã được gọi qua `DraftAssistanceService` với model `gemini-3.5-flash`. Persistence boundary được mock; benchmark không ghi proposal vào database.

## Evidence hiện có

| Hạng mục | Kết quả |
|---|---:|
| Frozen cases | 24: 16 development + 8 held-out |
| Planned provider runs | 40 |
| Recorded runs | 32 |
| Successful runs | 9 |
| Failed runs | 23 |
| Provider rate-limit failures | 21 |
| Other provider failures | 2 |
| Negative suite | 8/8 pass |
| Human review | Pending |
| Manual timing | Pending |
| Verified USD cost | Unknown |
| Disposition | `DEFER` |

Các run thành công ghi được normalized fields, source citation, usage metadata và latency. Các run lỗi được giữ nguyên trong `runs.jsonl`; không retry tự động và không chọn best-of-three.

## Vì sao chưa thể promote

- Provider quota/rate limit chặn phần còn lại của frozen run matrix.
- Held-out human review và manual baseline timing chưa có người chấm; không được tự tạo score.
- Provider usage chưa cung cấp giá USD đã xác minh.

## Protocol và raw evidence

[Active contract và frozen criteria](../../../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md#frozen-benchmark-boundary--migrated-2026-10-02). [manifest.json](manifest.json) giữ corpus hash, split, budget và rubric; [cases.json](cases.json), [runs.jsonl](runs.jsonl), [summary.json](summary.json), [negative-results.json](negative-results.json) và [review-template.csv](review-template.csv) giữ inputs/results/missing human review. Không tự resume benchmark; provider/evaluation cần authorization riêng, M5 chưa mở.
