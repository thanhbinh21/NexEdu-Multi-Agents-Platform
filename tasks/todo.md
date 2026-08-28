# Todo — Post-Phase-4 roadmap gate

## Roadmap review

- [x] Reconcile trạng thái Phase 1–4 với live source, walkthrough, finding registry và Git state.
- [x] Ghi Phase 1 `CLOSED`; Phase 2/3 `IMPLEMENTED — EXIT GATE OPEN`; Phase 4 `PARTIAL — SAFE-OFF`.
- [x] Tách sáu Product Core domain services khỏi `ops/evidence` operations/research plane.
- [x] Thay Phase 5+ cũ bằng Phase 5 foundation closure, Phase 6 constrained AI/Agent và Phase 7 thesis experiment/handoff.
- [x] Defer product AI, MCP, full replay/refund/alert/canary và broad UI polish khỏi thesis critical path.

## Phase 5 execution gate

- [x] Lập/review detailed Phase 5 plan từ live source và re-scope theo thesis critical path.
- [x] Harden runtime contracts, bounded read-only tools, D0, scorer, confidence và split leakage guard.
- [x] Thêm additive/idempotent Learning predecessor migration artifact và verify empty-chain.
- [x] Chạy Node 24 generate/build/test/lint/architecture và baseline smoke qua existing Kong/Kafka.
- [x] Chạy relevant empty-DB migrations trên run-labelled disposable PostgreSQL.
- [ ] Chạy/capture HJ1 và HJ2 trên disposable runtime, gồm retry/reorder/restart/cleanup.
- [ ] Freeze runtime-derived split/oracle và final clean source/checksum manifest.

## Historical planning stop conditions

- Không mở Phase 6 model/provider hoặc write/remediation path khi Phase 5 runtime/custody/freeze gate còn đỏ.
