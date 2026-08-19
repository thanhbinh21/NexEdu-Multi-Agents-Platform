# Todo — Phase 2/3 planning gate

- [x] Confirm Phase 1 is closed from live source/Git and closeout evidence.
- [x] Reconcile Phase 2/3 roadmap assumptions with schemas, routes, runtime modules, frontend, tests and config.
- [x] Mark discovery audits as historical snapshots and add post-Phase-1 finding status overlay.
- [x] Create detailed Phase 2 plan at `docs/phases/phase-02/README.md`.
- [x] Create detailed dependency-locked Phase 3 plan at `docs/phases/phase-03/README.md`.
- [x] Review/amend Phase 2 scope, P2-D1…D10, owners, test evidence and rollback.
- [x] Cut over Course publish sang immutable CourseVersion snapshot và versioned reads.
- [x] Pin free/paid enrollment vào published version thật, không fallback `v1`.
- [x] Cut over assessment, lesson evidence, CompletionDecision và certificate khỏi legacy runtime.
- [x] Additive migration/backfill/cutover artifacts có checksum, quarantine và rollback plan.
- [ ] Close Phase 2 với full verification và linked evidence.
- [x] Hoàn thiện server draft revision/autosave/conflict và admin evidence/command UI Phase 3.
- [x] Hoàn thiện canonical Q&A notification qua Learning outbox và Notification eventId dedupe.
- [ ] Verify migrated browser/a11y/SLO golden journeys Phase 3.
- [x] Viết walkthrough Phase 2/3 và plan Phase 4 từ live source.
- [x] Audit và thay VNPay → SePay, giữ order/outbox/enrollment/audit invariants.
- [x] Hoàn thiện Google OAuth qua Kong canonical callback và account-link policy.
- [x] Chuẩn hóa transcript/lesson AI context contract và ghi decision record; không triển khai ASR/STT lớn.
