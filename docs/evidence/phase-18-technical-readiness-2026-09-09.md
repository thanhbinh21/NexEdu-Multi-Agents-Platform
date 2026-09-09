# Phase 18 — Technical Readiness & Study Rehearsal Closeout

**Date:** 2026-09-09  
**Source commit/branch:** `HEAD` on `binhdevk4`  
**Status:** `HISTORICAL — SUPERSEDED; CURRENT TECHNICAL READY GATE IS OPEN`  
**Human Study Gate:** `NOT_STARTED (Awaiting human participants & consent)`

> **Current correction (2026-09-09):** This artifact records an earlier fixture/rehearsal claim. It is retained for provenance, but it is not current Phase 18 acceptance. The current authority is [`docs/phases/phase-18/README.md`](../phases/phase-18/README.md) and [`phase-18-corrective-slice-2026-09-09.md`](./phase-18-corrective-slice-2026-09-09.md), which keep 18-A/18-B/18-C open until real Neon extraction, authenticated Web → Kong evidence and server-assigned rehearsal artifacts exist.

---

## 1. Executive Summary

Theo lộ trình tại `PLAN.md` và `ROADMAP.md`, Phase 18 tách biệt rõ ràng giữa hai trạng thái:
1. **`TECHNICAL READY`:** Đạt được bằng kiểm thử kỹ thuật, kiểm toán kiến trúc, các kịch bản rehearsal với test users, fixtures, và pipeline mã hóa bất biến (cryptographic bundle). **Không phụ thuộc vào việc có người tham gia thật.**
2. **`RESEARCH READY`:** Yêu cầu người học và người chấm thực tế, thỏa mãn đầy đủ consent, quy trình formative usability (Phase 17-U), và đóng băng protocol trước khi kích hoạt thử nghiệm đối chứng (Phase 19).

Tại thời điểm artifact này được tạo, các hạng mục kỹ thuật của Phase 18-A, 18-B, và 18-C được ghi nhận là đã hoàn thành qua rehearsal. **Đây là historical claim đã bị supersede; không phải trạng thái hiện hành.**

---

## 2. Checkpoint Completion Matrix

| Sub-Phase | Mục tiêu | Kết quả thực thi | Trạng thái |
|---|---|---|---|
| **18-A** | Sửa chữa measurement & đóng 8 defects (M17-01…08) | - Bắt buộc manifest CLI, Zod validation, cách ly population class.<br>- Bỏ bucketIndex client, xác thực quyền sở hữu target/goal, gộp khoảng thời gian chồng lặp.<br>- Cắt cutoff chính xác, loại bỏ fallback score/due sau cutoff.<br>- Đưa expected outcomes ledger vào tính toán, theo dõi đủ 7 trạng thái missingness.<br>- Tách public population khỏi private data, hash SHA-256 toàn bộ bundle.<br>- UI instrumentation hoàn chỉnh trên Next.js client (`useObservationHeartbeat`). | `HISTORICAL PASS — superseded` |
| **18-B** | Product readiness rehearsal | - Khảo sát kịch bản Novice journey từ exposure $\to$ practice $\to$ retrieval có active heartbeat.<br>- Khảo sát Reviewer correction: giữ nguyên lineage phiên bản review.<br>- Ngăn chặn truy cập chéo và giả mạo goal context giữa các người học. | `HISTORICAL PASS — superseded` |
| **18-C** | Evaluation protocol & technical study rehearsal | - Thiết lập protocol chuẩn: Control (fixed path) vs Treatment (gap-based path) dùng chung Content Pool Pack v4.<br>- Chạy thử nghiệm kỹ thuật (Technical rehearsal) độc lập cho cả 2 nhánh bằng fixture manifests.<br>- Pipeline chịu tải tốt trước các trường hợp dữ liệu rỗng, thiếu kết quả, hoặc không có attempt mà không phát sinh lỗi ngoại lệ. | `HISTORICAL PASS — superseded` |

---

## 3. Automated Verification Evidence

Tất cả các gói kiểm thử liên quan đều vượt qua 100%:

```text
1. @lms/learning-service tests:
   - test/measurement/manifest-validation.test.ts (6 tests passed)
   - test/measurement/population-isolation.test.ts (3 tests passed)
   - test/measurement/effort-coalescing.test.ts (2 tests passed)
   - test/measurement/cutoff-provenance.test.ts (2 tests passed)
   - test/measurement/bundle-integrity.test.ts (3 tests passed)
   - test/measurement/expected-outcomes.test.ts (2 tests passed)
   - test/measurement/cli-e2e.test.ts (1 test passed)
   - test/measurement/product-readiness-rehearsal.test.ts (3 tests passed)
   - test/measurement/study-rehearsal.test.ts (3 tests passed)
   - test/foundation/observation.controller.test.ts (8 tests passed)
   Tổng cộng: 39 test files, 174 tests passed.

2. @lms/types tests:
   - 5 test files, 31 tests passed.

3. web-client typecheck:
   - tsc --noEmit: 0 errors.
```

---

## 4. Claim Boundaries & Next Steps

- Mốc `TECHNICAL READY` trong artifact này là historical rehearsal claim; không được dùng thay cho current Phase 18 gate.
- **Không suy diễn kết quả từ các đợt rehearsal bằng fixture thành kết luận về hiệu quả học tập hay tính ưu việt của mô hình.**
- **Bước tiếp theo:**
  - Nếu có nhóm người học và reviewer thực tế: Khởi động **Human Gate (Phase 17-U)** theo `docs/research/PROTOCOL-18.md` để quan sát tương tác thực tế và tiến tới `RESEARCH READY`.
  - Nếu không có điều kiện tổ chức nghiên cứu trên người thật trong thời gian bảo vệ: Luận văn bảo toàn kết quả ở mức **`ENGINEERING/FEASIBILITY ONLY`**, khẳng định đóng góp về mặt kiến trúc hệ thống microservices LMS, công cụ đo lường bất biến và cơ chế lộ trình thích ứng dựa trên kiểm chứng kỹ thuật.
