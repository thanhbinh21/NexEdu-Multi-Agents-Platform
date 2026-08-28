# Task Plan — Post-Phase-4 roadmap pointers

> Canonical roadmap: [docs/discovery/06-master-roadmap.md §0](../docs/discovery/06-master-roadmap.md#0-canonical-roadmap-sau-review-phase-4--2026-08-25)
>
> File này là status/pointer index. Phase 5 audit remediation đã được thực hiện trong working tree; nó không authorize Phase 6 treatment/model access.

## Current state — 2026-08-28

| Phase | Status | Evidence/plan | Gate còn mở |
|---|---|---|---|
| Phase 1 | `CLOSED` | [Phase 1 closeout](../docs/phases/phase-01/README.md) | Payout production enablement là approval riêng, không reopen Phase 1 |
| Phase 2 | `IMPLEMENTED — EXIT GATE OPEN` | [Plan](../docs/phases/phase-02/README.md) · [Walkthrough](../docs/phases/phase-02/WALKTHROUGH.md) | Clean migration/backfill/checksum/migrated-stack/rollback |
| Phase 3 | `IMPLEMENTED — EXIT GATE OPEN` | [Plan](../docs/phases/phase-03/README.md) · [Walkthrough](../docs/phases/phase-03/WALKTHROUGH.md) | Phase 2 handoff, browser/a11y/actor/SLO evidence |
| Phase 4 | `PARTIAL — SAFE-OFF; EXIT GATE OPEN` | [Plan](../docs/phases/phase-04/README.md) · [Walkthrough](../docs/phases/phase-04/WALKTHROUGH.md) | Owner E2E, fault harness, migrated stack, observation/rollback proof |
| Phase 5 | `IMPLEMENTED SUBSTRATE — RUNTIME EXIT GATES BLOCKED` | [Implementation status](../docs/phases/phase-05/IMPLEMENTATION-STATUS.md) | HJ1/HJ2 runtime capture, fault/recovery evidence, custody/split và clean revision freeze |
| Phase 6 | `NOT STARTED` | [Canonical roadmap §0.6](../docs/discovery/06-master-roadmap.md#06-phase-6--constrained-aiagent-treatments) | Phase 5 phải `CLOSED`; tool/case/protocol freeze |
| Phase 7 | `NOT STARTED` | [Canonical roadmap §0.7](../docs/discovery/06-master-roadmap.md#07-phase-7--controlled-thesis-experiment--handoff) | Phase 6 treatment freeze và held-out evaluation gate |

## Current planning decision

1. Dừng Phase 4 implementation tại safe-off review checkpoint; không mở repair/replay write.
2. Phase 5 audit remediation đã harden source contracts/toolchain và đã chứng minh empty-chain trên disposable PostgreSQL; runtime exit gate vẫn mở.
3. Phase 5 đóng/re-scope residual Phase 2–4 và freeze deterministic research baseline; không chứa AI/LLM.
4. Phase 6 mới bắt đầu A1 và conditional A2 trên read-only evidence tools.
5. Phase 7 chạy held-out experiment, phân tích và reproducibility/thesis handoff.
6. Product AI, MCP, full refund/replay/alert/canary và broad product polish không nằm trên critical path.

## Tooling/reproducibility evidence cần mang sang Phase 5

Node 24 local forced generate/build/test/architecture/research/lint gates pass. `pnpm research:migration:empty` pass cho bốn owner databases trên run-labelled `postgres:16-alpine`; no credentials are emitted. Existing Kong/Kafka smoke is 5 pass/8 skip without `RUN_SERVICE_SMOKE=true`. Clean CI/source manifest, HJ1/HJ2 runtime traces, sealed custody/split and security negative matrix remain open.

## Next required action

Giữ Phase 6/A1/A2 đóng. Hoàn tất HJ1/HJ2 runtime capture và fault/recovery evidence trên verified disposable runtime, sau đó seal custody/split và chạy clean Node 24 CI trước khi xem xét mở Phase 6.
