> **HISTORICAL AUDIT / REGISTER ONLY - final reconciliation 2026-10-10.**
> Current product direction, phase dependencies and next work package are defined only in [NexEdu Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md). Old authority/status/model/backlog statements below describe their dated scope; do not resume them. Historical technical findings, acceptance limitations and closure evidence are preserved.

# Web source audit continuation

This is a source-only coverage ledger for the 313 paths under `apps/web-client`. The per-file ledger records 67 FULL, 0 SECTION, and 246 UNKNOWN. FULL records source-body review only; it does not mean runtime acceptance. The 40 server-action files are marked FULL from the previous handoff's 39/40 count plus the complete read of `goal-packs.ts` in this continuation. The 10 colocated tests are marked FULL from the previous source review; no tests were run here. The remaining FULL paths are the explicitly named routes/layouts from the handoff or files read completely in this continuation.

Confirmed findings:

- `apps/web-client/src/app/actions/learning.ts:1004` retains `getLearningPathVersionsAction` on the legacy endpoint (F16). No Web caller for catalog mutation was established; owner API support and persistence remain unknown.
- `apps/web-client/src/app/studio/page.tsx:18-24` maps a failed application-status request to `not_submitted`; an approved status redirects to `/creator`.
- `apps/web-client/src/app/(admin)/layout.tsx:194,200` and `apps/web-client/src/app/(instructor)/layout.tsx:94-109` gate rendered layouts using client user role; these checks do not establish owner API authorization.
- `apps/web-client/src/lib/return-intent.ts` has no direct import-time browser storage operation. `google-register-draft.test.ts` supplies an in-memory storage fixture; browser storage behavior was not tested here.

No tests, browser, service, API, database, schema, or owner-controller code were inspected or executed in this continuation. Existing supplemental test results are historical evidence only. The named partial route bodies in the handoff were read completely during this continuation, so no files are marked SECTION. Other paths remain UNKNOWN because the handoff did not preserve per-file full-body coverage for them.
