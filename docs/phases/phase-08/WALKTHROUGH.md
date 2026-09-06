# Phase 8 — Walkthrough triển khai và kiểm chứng

**Ngày:** 2026-09-06  
**Trạng thái:** `IMPLEMENTED — DOCUMENTATION BASELINE CLOSED`  
**Phạm vi:** documentation, authority và provenance; không thay đổi runtime.

## Mục đích

Walkthrough này ghi lại cách Phase 8 được thực hiện và kiểm chứng sau khi baseline cũ bị mở lại. Nó bổ sung cho [`PLAN.md`](./PLAN.md) và không thay thế closeout chính trong [`README.md`](./README.md).

Phase 8 chỉ tạo điều kiện để mỗi phase sau có thể được research, lập detailed plan, implement, verify và close độc lập. Nó không đóng F1–F9 ở mức product, runtime hoặc research.

## Trình tự đã thực hiện

### 1. Xác nhận phạm vi và source hiện tại

Đã đối chiếu tài liệu canonical với source/runtime ownership hiện có, gồm:

- `services/*/prisma/schema.prisma` và service ownership;
- route/controller/client hiện hữu của learning, course, assessment, review và retrieval;
- frontend learning/admin flows;
- phase records, roadmap, thesis/research docs, ADR, README và runbook.

Source được dùng để mô tả behavior đã implement. Strategy, learning model và roadmap chỉ mô tả direction/semantics/gate; phần chưa implement được ghi là target hoặc residual.

### 2. Dựng lại authority và provenance

Đã chuẩn hóa authority theo mục đích trong [`docs/README.md`](../../README.md):

- source/schema/route/test: behavior đã implement;
- runtime evidence: behavior đã chạy, có revision, môi trường và scope;
- strategy/decision: product direction đã chấp thuận;
- learning model: semantics mục tiêu và phần chưa implement;
- roadmap: phase order, dependency và exit gate;
- capability/finding registers: current status, residual và handoff;
- charter/protocol: research direction và study design theo feasibility/freeze gate.

### 3. Tách bốn trục status

[`CAPABILITIES.md`](../../status/CAPABILITIES.md) hiện tách implementation, runtime acceptance, product validation và research evidence. Mỗi record có source/evidence reference, giới hạn kết luận và phase nhận handoff. `PARTIAL`, `NOT_VERIFIED`, `NOT_AVAILABLE` và `NOT_APPLICABLE` không bị quy đổi thành một PASS chung.

### 4. Đồng bộ semantics và roadmap

Đã ghi rõ sự khác nhau giữa goal, skill, concept, knowledge claim, learning unit, evidence và mastery; achievement, evidence sufficiency và freshness được xem là các chiều riêng. Objective deterministic grading được phép trong charter; AI grading và automated practical grading chưa được mở.

Roadmap hiện giữ các guardrail đã chốt: không dùng tổng điểm, `verifiedAt` hoặc course completion để suy diễn mastery toàn diện; budget không được cắt prerequisite bắt buộc; Phase 16 không nhận capability defect để phase trước đóng sớm; treatment đã freeze không bị optimization/Agent thay đổi.

### 5. Phân bổ finding và bảo toàn lịch sử

F1–F9 được gán một primary owner và handoff rõ ràng. Toàn bộ 38 legacy finding ID vẫn giữ nguyên; mỗi ID có disposition riêng trong [`FINDINGS.md`](../../status/FINDINGS.md), không mặc định đồng nghĩa với F1–F9 và không biến historical status thành evidence mới.

Các tài liệu discovery, idea, plan, Phase 1–7 và ADR cũ vẫn được giữ để truy nguyên. Những file không còn là authority có supersession pointer; pointer không làm tài liệu lịch sử trở lại canonical.

## Verification đã chạy

Các kiểm tra read-only cho documentation đã đạt:

1. Canonical files tồn tại và roadmap có đủ 12 phase từ Phase 8 đến Phase 19.
2. F1–F9 đều có trong finding register; 38 legacy IDs đều có disposition.
3. Local Markdown links resolve sau khi chuẩn hóa line suffix trong link lịch sử.
4. Không còn stale authority pattern thuộc nhóm đã audit.
5. Không còn trailing whitespace trong nhóm Markdown được quét; `git diff --check` không báo whitespace error.
6. Diff xác nhận không có thay đổi trong source, schema, config, test hoặc runtime artifact.

Không chạy build, test runtime, Docker, migration, seed hoặc participant study vì Phase 8 chỉ thay đổi documentation và không tạo claim runtime mới.

## Handoff

Phase 9 nhận baseline này để tạo goal pack đầu tiên về backend retry/idempotency/error reasoning và learning-unit content có thể mở trực tiếp. Phase 9 không được mặc định mở personalized path, Agent, taxonomy nhiều domain hoặc authoring platform mới.

Các phase sau phải cập nhật phần documentation mình sở hữu khi close. Nếu phát hiện mâu thuẫn mới, phải sửa authority/residual ở tài liệu canonical trước khi tiếp tục implementation.
