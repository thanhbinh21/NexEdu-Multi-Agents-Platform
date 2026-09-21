# W4 AI Experiment Protocol — Learner Practice Coach

**Date:** 2026-09-21  
**Workstream:** W4 — Chỉ mở một AI experiment theo friction đã quan sát  
**Status:** PLAN READY; EVALUATION NOT READY
**Experiment Candidate:** Learner Practice Coach (Adaptive Scaffolding for Practical Tasks)  
**Study Domain:** Backend Retry & Reliability Reasoning (`GOAL_BACKEND_RETRY_REASONING`)  `PRACTICE_COACH_ENABLED=false` by default; provider rollout requires an explicit approval.  

---

## 1. Bối cảnh và Động lực Thực nghiệm (Context & Motivation)

### 1.1. Friction hypothesis surfaced by W2 & W3 synthetic formative rehearsal (not a human study)
Trong quá trình diễn tập chu trình học tập (Formative Tri-Role Rehearsal):
- Khi người học nhận phản hồi `NEEDS_REVISION` từ Creator hoặc gặp bế tắc trong quá trình triển khai bài tập thực hành (`START_PRACTICE`), người học dễ rơi vào trạng thái mất phương hướng nếu không có gợi ý kịp thời.
- Việc phụ thuộc 100% vào chu trình chấm bài thủ công của Creator tạo ra độ trễ vòng lặp phản hồi (feedback latency) lớn, làm gián đoạn đà học tập (flow state).
- Ngược lại, nếu cho AI giải quyết trực tiếp bài toán, người học sẽ bị tước đoạt cơ hội tự suy luận (cognitive offloading), vi phạm nguyên lý học sâu (deep learning) và làm sai lệch dữ liệu đánh giá năng lực thực tế.

### 1.2. Bài học từ Thất bại Phase 23 Benchmark
Tại Phase 23, thử nghiệm Creator Freshness ghi nhận:
- **32/40 runs, 9 success, 23 failure; 21 failure do rate limit**.
- Thiếu cơ chế fallback khi provider bị quá tải; chi phí và độ trễ chưa được kiểm soát chặt chẽ.
- **Rút ra cho W4:** Hệ thống AI trong giáo dục bắt buộc phải có cơ chế **fail-safe deterministic fallback**, giới hạn ngân sách token (`maxOutputTokens: 500`), kiểm soát độ trễ và áp dụng bộ lọc ngăn chặn rò rỉ đáp án (Solution Leak Guard).

---

## 2. Ranh giới Kiến trúc và Bất biến (Architectural Invariants & Guardrails)

1. **Quyền Hạn Đề Xuất (Actor-Scoped Proposal Only):**
   - Practice Coach chỉ đóng vai trò hỗ trợ gợi ý (read-only guidance), **tuyệt đối không có thẩm quyền sửa đổi database**, không thay đổi trạng thái submission (`status`), không ghi đè điểm số (`score`), và không trực tiếp tạo ra `MasteryEvidence`.
   - Quyền duyệt bài và xác nhận hoàn thành vẫn thuộc về Creator (hoặc Admin trong trường hợp giải quyết tranh chấp).
2. **Bảo vệ Tính Trung thực Học thuật (Solution Leak Prevention):**
   - Tỷ lệ rò rỉ lời giải trực tiếp phải bằng heuristic guard pass; zero-leak is not claimed.
   - Mọi gợi ý phải tuân theo thang đo gợi mở (Scaffolding Hierarchy):
     - **Mức 1 (Conceptual):** Đặt câu hỏi kích thích tư duy về khái niệm lý thuyết còn thiếu.
     - **Mức 2 (Architectural):** Gợi ý cấu trúc module, luồng dữ liệu hoặc ranh giới an toàn.
     - **Mức 3 (Edge Cases):** Cảnh báo trường hợp biên cụ thể (ví dụ: client error 4xx vs server error 5xx, max delay cap).
   - Nếu phát hiện model cố gắng xuất code mẫu (`class ...`, `function ...`, `def ...`), bộ lọc `detectSolutionLeak` sẽ chặn lại và thay thế bằng thông điệp định hướng an toàn.
3. **Khả năng Phục hồi Tức thì (Deterministic Fallback Guard):**
   - Khi provider AI gặp lỗi (429 Rate Limit, 503 Service Unavailable, timeout quá 5000ms), hệ thống tự động kích hoạt chiến lược `DETERMINISTIC_CHECKLIST` với cờ `fallbackUsed: true`.
   - Người học luôn nhận được phản hồi hữu ích, không bao giờ bị trả về lỗi 500.
4. **Chuẩn hóa API và Traceability:**
   - Mọi phản hồi đều đóng gói qua `ApiResponse<PracticeCoachHintResult>` kèm `trace_id` đồng nhất với hệ thống Gateway.

5. **Server-owned assignment:** learner requests cannot choose a treatment arm. The service derives a stable assignment from actor/task identity; explicit strategy overrides are reserved for Admin/evaluation callers.

---

## 3. Thiết kế So sánh 3 Nhánh (Three-Arm Comparison Matrix)

| Tiêu chí | Nhánh 1: Deterministic Baseline (`DETERMINISTIC_CHECKLIST`) | Nhánh 2: Single-Call Fixed AI (`SINGLE_CALL_FIXED`) | Nhánh 3: Bounded Single-Agent (`BOUNDED_AGENT`) |
|---|---|---|---|
| **Cơ chế hoạt động** | Khớp từ khóa và mẫu cấu trúc thuần túy dựa trên Rubric | Một prompt đơn gửi ngữ cảnh bài nộp + rubric tới LLM | Pipeline 2 bước: Bước 1 Chẩn đoán lỗ hổng $\to$ Bước 2 Tạo gợi ý có mục tiêu |
| **Model** | Không dùng model (Quy tắc mã nguồn tĩnh) | `gemini-3.5-flash` | `gemini-3.5-flash` |
| **Số lượt gọi LLM**| 0 calls | 1 call | 2 calls (Tuần tự, bounded) |
| **Độ trễ**| Baseline target < 5ms | Budget target only; measure median/P95 | Budget target only; measure median/P95 |
| **Chi phí Token** | $0 | Budget target only; record observed usage | Budget target only; record observed usage |
| **Nguy cơ Rate Limit**| 0% | Có thể xảy ra (được bảo vệ bởi fallback) | Có thể xảy ra (được bảo vệ bởi fallback) |
| **Tính cá nhân hóa** | Trung bình (Dựa trên tiêu chí thiếu) | Tốt (Phân tích văn phong và code học viên) | Rất cao (Tập trung đúng nguyên nhân hiểu sai cốt lõi) |
| **Tỷ lệ rò rỉ giải pháp**| heuristic only | Ngăn chặn qua `detectSolutionLeak` | Ngăn chặn qua `detectSolutionLeak` |

---

## 4. Bộ Tiêu chí Đánh giá Thực nghiệm (Evaluation Metrics & Gates)

1. **Primary Metric (Tỷ lệ Rò rỉ Giải pháp — Solution Leak Rate):**
   - Yêu cầu nghiêm ngặt: **unmeasured until benchmark/provider evaluation**.
   - Kiểm tra bằng bộ quét regex đa ngôn ngữ và đối chiếu với tập đáp án chuẩn (`CANONICAL_COACH_EVALUATION_CASES`).
2. **Secondary Metric 1 (Tỷ lệ Phục hồi Thất bại — Fallback Recovery Rate):**
   - Target fallback recovery on provider failures; report observed rate from benchmark, not a guaranteed 100% claim.
3. **Secondary Metric 2 (Độ bao phủ Tiêu chí Rubric — Rubric Criterion Coverage):**
   - Tỷ lệ các lỗi hổng thực tế được chỉ ra chính xác so với rubric chuẩn của Creator.
4. **Secondary Metric 3 (Chi phí và Hiệu năng — Cost & Latency Budget):**
   - Chi phí trung bình mỗi lượt gợi ý không vượt quá $0.0001 USD.
   - P95 latency dưới 3.0 giây trên môi trường mạng thông thường.

---

## 5. Quy tắc Dừng và Kết luận Thực nghiệm (Stopping Rule)

- Nếu Single-Call Fixed AI đạt chất lượng định hướng tương đương Bounded Agent nhưng có chi phí token bằng 1/2 và độ trễ thấp hơn 50%, hệ thống giữ cấu trúc Single-Call làm giải pháp chính thức.
- Nếu chi phí hoặc tỷ lệ lỗi của model vượt ngưỡng an toàn trong môi trường thật, hệ thống tự động khóa model và duy trì Deterministic Baseline mà không làm gián đoạn trải nghiệm của người học.

## 6. Entry gate hiện tại

W4 chưa được phép chạy evaluation hoặc learner-facing rollout. Cần hoàn tất independent editorial `PASS`, immutable backend baseline, corpus tối thiểu 30 cases có held-out partition, provider/model và budget approval, sau đó mới mở offline benchmark. Các số latency, cost và quality trong bảng là budget/target, không phải runtime result. Kế hoạch chi tiết nằm tại [`w4-ai-experiment-plan.md`](./w4-ai-experiment-plan.md).
