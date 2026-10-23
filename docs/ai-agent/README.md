# NexEdu Agent 1 — điểm đọc chính

**Cập nhật 2026-10-23 — final audit và documentation closeout.** Agent 1 là Personal Learning Operator trong Learning Service: mục tiêu học công nghệ → tìm 1–3 public Skill → native SKILLS preview → learner xác nhận → My Roadmap. Gemini-first là hướng hiện hành; dừng benchmark/tuning Groq. Agent 2, MCP và các chức năng mới không thuộc closeout này.

## Đọc theo thứ tự

| File | Vai trò duy nhất |
|---|---|
| [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md) §0, §10–11 | Authority cho product model, phạm vi được authorize và phase/qualification gates. |
| [Technical Architecture](TECHNICAL-ARCHITECTURE.md) | Mô tả implementation hiện tại, owner boundary, API/state/config và quyết định còn hiệu lực; thay bộ proposal 20/10 trong vai trò giải thích kiến trúc hiện hành. |
| [Implementation Plan Agent 1](IMPLEMENTATION-PLAN-AGENT-1.md) | **Plan active duy nhất:** final findings, bằng chứng, ưu tiên, dependency, acceptance, Manual UAT và điều kiện đóng Agent 1. Cập nhật tiến độ tại đây, không tạo plan/audit tiếp theo. |
| [Execution Ledger](WP00-EXECUTION-LEDGER.md) | Hồ sơ thực thi theo ngày; đọc Part 15 cho checkpoint Gemini ngày 23/10. Các Part cũ giữ đúng trạng thái tại thời điểm ghi nhận. Không là backlog hoặc authorization mới. |
| [Historical audit](archive/AGENT-1-END-TO-END-AUDIT.md) và [raw evidence](../evidence/agent1/) | Truy vết kết quả, thất bại, provenance và giới hạn; không thay verdict của final plan hoặc viết lại kết quả cũ. |

**Trạng thái bàn giao:** native Learning/Gemini development slice có live/API và database acceptance đã báo cáo; chưa đủ điều kiện tuyên bố toàn bộ Agent 1 hoặc R8/R9 CLOSED. Manual UAT có provider cần xử lý các mục P1 được chỉ rõ trong [plan](IMPLEMENTATION-PLAN-AGENT-1.md#uat-closeout). Flow tạo My Roadmap thủ công tiếp tục độc lập.

## Các quyết định giữ nguyên

- Một Operator trong Learning, dùng native owner commands, không thêm service, orchestration framework hoặc database riêng.
- Route Gemini hiện cấu hình theo thứ tự `gemini-3.5-flash-lite → gemini-3.1-flash-lite → gemini-3.8-flash`. Failover diễn ra trong task; multi-project dùng key riêng đã được authorize và profile/consent binding. Khả năng thực tế và lỗi còn lại theo source/plan, không theo tên model.
- Model chỉ search/read/prepare, ask/present/stop; chỉ deterministic owner lane sau explicit confirmation mới ghi My Roadmap. Giữ transaction, receipt/idempotency, source freshness, CAS và readback.
- Không private-input serving, AI grading/mastery/publish/payment/entitlement/certificate decisions. Các feature/provider flags tiếp tục fail closed khi thiếu cấu hình.
- Giữ riêng source, unit/mock, real database, real provider, browser và human evidence. Đặc biệt multi-project cascade hiện **MOCK-VERIFIED**, không phải live hai project; provider DB test dùng catalog fixture và không đi qua Auth/Kong/BFF.
- Human usefulness/effectiveness/WTP là **HUMAN VALIDATION PENDING**. Development accounts/scenarios đủ cho technical acceptance; không yêu cầu PO tuyển người hoặc đóng vai learner để tiếp tục công việc kỹ thuật.

## Retained archive and evidence

Cleanup 2026-10-23 removes five superseded early proposals/plans and the duplicate README snapshot. Their originals remain in Git at baseline `82063e0`; [source/history index](archive/SOURCES-AND-DOCUMENT-MAP.md) retains original paths and historical hashes. Existing redirects point to the current entry and Git locators.

- [Audit 21-23/10](archive/AGENT-1-END-TO-END-AUDIT.md) and [plan snapshot](archive/IMPLEMENTATION-PLAN-AGENT-1-through-2026-10-23.md) retain acceptance, capacity failures, WP09/WP10 evidence and contracts referenced by the active plan.
- [Architecture proposal 20/10](archive/TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md), [functional design](archive/FUNCTIONAL-DESIGN.md), [use cases](archive/USE-CASES-AND-ACTIONS.md) and [product vision](archive/PRODUCT-VISION.md) retain definitions/source mappings used by the audit; current implementation follows the architecture outside archive.
- [Decision register](archive/RECONCILIATION-AND-DECISIONS.md), [independent review](archive/INDEPENDENT-ARCHITECTURE-REVIEW.md), [final design review](archive/ARCHITECTURE-FINAL-REVIEW-FOR-PO.md) and [diagrams](archive/diagrams/README.md) retain decision/review provenance referenced by those records.

Residual cleanup removed the unused Gemini pending profile/preflight manifest/status and stopped-process list; the bounded-v2 offline-only freezes; the superseded stabilization freeze, checkpoints, review paths and duplicate score; and the unbound smoke verifier, initial acknowledgement and duplicate terminal task payload. All attempted checkpoint rows remain byte-identical in the final `ready/` run; review-v2 changes only source/evidence references, and the removed score equals `execution-summary.json.groundingScore`. Executed evidence and conclusions were not rewritten.

| Retained WP09 files | Concrete dependency / verification purpose |
|---|---|
| `wp09-20261021/public-catalog.json` | Read directly by `operator-provider.test.ts` and `operator-evaluation.test.ts`; both evaluator manifests and all five executed bundle manifests bind its SHA-256. Current catalog cannot replace this frozen input. |
| Quality-v2/C1 A/D run + freeze files and manifests | `operator-evaluation.test.ts` imports these exact predecessors and checks source/profile lineage. Original D60 FAIL and mixed-revision A outcomes remain independently inspectable. |
| Original v1 run/review/score, final stabilization `ready/` run/review-v2/freeze, Gemini diagnostic and execution summaries | The audit's D34/60 incomplete, later D31/60 FAIL, A7/60 incomplete and Gemini G037 false-refusal conclusions depend on different case-level records; later happy-path acceptance does not replace them. |
| Quota proofs/configs, usage/transport journals, before/after DB and cleanup evidence | Later quota configs reference earlier journals; these prove request/token accounting, UNKNOWN attempts, zero owner writes and released slots. The Gemini `groq-reference.json` binds the final Groq run/review hashes. |
| 25 archived source/script files and eight executed profile ENV files | The five executed manifests and freezes name/hash these exact paths; `archived-source/operator-provider.ts` preserves the C1 predecessor implementation. Removing or editing them would break verification of the recorded execution inputs. They are source snapshots, not maintained launch commands. |
| Original v1 `profile-A.env`/`profile-D.env` and bounded-v2 `profile-A-smoke-pending.env` | The v1 profiles retain the original non-secret operator configuration values alongside profile-context hashes; the bounded template is read by the hash-bound smoke/quality launchers. None is an active runtime ENV or contains provider keys/passwords. |
| Smoke `single-start-latch.json` | The retained scenario creates this file exclusively to prevent a second task start. It is replay-safety state, not disposable run metadata. |

These bundles do not establish qualification PASS or authorize replay. ADRs, research contracts and other evidence retain their existing locations.

## Duy trì sau bàn giao

Chỉ sửa kiến trúc khi implementation đổi và cập nhật disposition của task trong plan active sau kiểm chứng thực tế. Append kết quả thực thi vào ledger hiện có; giữ lịch sử và liên kết thay vì tạo “final audit/plan” mới. Audit tài liệu này không authorize code changes, provider calls, migration/reset, commit, deploy, serving hoặc phase closure.

