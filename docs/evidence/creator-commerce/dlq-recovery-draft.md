# Learning DLQ Recovery Preparation Implementation Plan

> **DRAFT — NOT IMPLEMENTED / DO NOT ACTIVATE.** Work stopped at the PO's explicit STOPFIXNOW instruction before writing proxy or harness code. No proxy tests were created or run. Root review is required before any later implementation or runtime use.

> **For agentic workers:** Implement inline under the existing parent task. Do not spawn subagents or commit.

**Goal:** Prepare a bounded real Creator Path fulfillment recovery test that induces a Catalog read failure without stopping Catalog.

**Architecture:** A native Node HTTP proxy binds only to `127.0.0.1`, faults one immutable course-version GET until a short expiry, and streams every other request/response to the existing loopback Catalog. A separate Playwright journey stages one paid Creator Path order, waits for the real SePay Test Mode callback and Learning DLQ, then observes the parent operator's Admin2 requeue.

**Tech Stack:** Node built-in `http`, Vitest with ephemeral loopback HTTP servers, existing Playwright helpers, verified owner DB read helper.

**Spec:** Parent task delegation for C09/V19; real SePay and Admin2 operations remain parent-owned.

## Current status

- Prepared file: `docs/superpowers/plans/2026-11-28-learning-dlq-recovery-prep.md` only.
- Planned implementation files not created: `scripts/development/catalog-fault-proxy.mjs`, `tests/tooling/catalog-fault-proxy.test.ts`, `tests/e2e/helpers/creator-paid-content.ts`, `tests/e2e/creator/creator-sepay-dlq-recovery.spec.ts`.
- Existing files were not edited by this task. The separate `finish_studio_runtime` agent owns ongoing changes to `tests/e2e/helpers/creator-scenario.ts`.
- Proxy regression status: NOT STARTED; RED/GREEN not run. No E2E test was run.
- Runtime status: NOT STARTED. No process, listener, service restart, Auth session, browser, database, or provider operation was started by this task.

## Global Constraints

- No Catalog/Learning restart, database write, browser, Auth, or provider operation in this preparation slice.
- Never stop the Catalog database or run the existing unsafe bundle E2E.
- Fault only `GET /internal/course-versions/<one UUID>` before expiry; preserve all other request entity bytes and application headers.
- Allow only a fixed loopback upstream; bind the proxy to loopback and never log request headers/body.
- Keep Admin1 untouched; use the explicit secondary Admin identity and do not globally log it out.
- Preserve pending or unresolved order/history; archive or suspend scenario-owned fixtures only after resolved recovery.

## Review Focus

- A query, method change, different version, or expired fault must pass through unchanged. Cover in proxy HTTP regression tests.
- A remote or credentialed upstream must be rejected before listening. Cover in proxy config tests.
- Payment `COMPLETED` must not be reported as fulfillment while the Learning event is in DLQ. Cover in recovery journey checks.
- Replay must use the original failed event and produce one pinned grant, one Learning enrollment outbox event, and one earning. Cover with owner readbacks.
- Failure before recovery must retain the exact IDs and skip cleanup. Cover in the recovery journey's `finally` path.

---

### Task 1: Bounded Catalog fault proxy

**Files:**
- Create: `scripts/development/catalog-fault-proxy.mjs`
- Test: `tests/tooling/catalog-fault-proxy.test.ts`

**Interfaces:**
- Produces: `createCatalogFaultProxy({ courseVersionId, expiresAt, upstreamUrl })`, returning an HTTP server suitable for a loopback listener.
- CLI requires Development mode, exact target ID, expiry, loopback Catalog URL, and a local port; the bind address is fixed to `127.0.0.1`.

- [ ] Write offline HTTP tests for exact one-resource 503, expired-target passthrough, ordinary method/path passthrough with signed headers and entity bytes unchanged, and non-loopback upstream rejection.
- [ ] Run `pnpm exec vitest run tests/tooling/catalog-fault-proxy.test.ts --maxWorkers=1`; confirm expected assertions fail because the implementation is absent.
- [ ] Implement the minimum native HTTP proxy with strict loopback/expiry validation, exact route match, streaming forwarding, and generic upstream failure response.
- [ ] Re-run the same test command and confirm all proxy assertions pass.

### Task 2: Real SePay Creator Path recovery journey

**Files:**
- Create: `tests/e2e/helpers/creator-paid-content.ts` (extract existing published Content setup without weakening its checks)
- Modify: `tests/e2e/creator/creator-sepay-testmode.spec.ts` (reuse extracted helper)
- Create: `tests/e2e/creator/creator-sepay-dlq-recovery.spec.ts`

**Interfaces:**
- Consumes: existing `creatorScenario` and its `creatorAdminIdentity()` secondary-Admin selection, Creator Path purchase APIs, Admin DLQ read API, and owner-specific Development database target guard.
- Produces: per-run `pending.json` before simulation, then records the original failed event ID; the test never simulates SePay or requeues itself.

- [ ] Extract the existing paid Content creation/publish flow and use it from the original SePay test unchanged in behavior.
- [ ] Add a gated one-content Creator Path test using the existing secondary-Admin selector; assert it differs from Admin1.
- [ ] Before any callback, persist the pinned version/order/path IDs and `WAITING_FOR_SEPAY` phase.
- [ ] After the parent operator performs the real callback, require Payment `COMPLETED`, then poll for the original Learning Creator Path event with `retryCount === 2` and `PENDING`; assert no grant exists and persist `WAITING_FOR_ADMIN2_REQUEUE` with its event ID.
- [ ] Let the parent operator perform the real Admin2 replay. Poll for that same event to become `REPLAYED`, then verify one pinned grant, one Learning enrollment outbox event, and one Payment earning.
- [ ] Use the existing normal cleanup only after verified recovery; otherwise write an unresolved ledger and preserve all owner fixtures/history. Do not change session/logout semantics.
- [ ] Do not run this Playwright test in the preparation slice; the parent owns runtime window, browser callback, and requeue.

## Pending operator sequence (not executed)

1. Implement and independently review the proxy and offline tests. Keep this draft inactive until root accepts the reviewed source.
2. On the existing Development stack, create exactly one paid Content item and one Creator Path order through owner APIs. Record the immutable `courseVersionId`, `contentId`, `pathId`, and `orderId` in the per-run `pending.json` with `WAITING_FOR_SEPAY` before the operator simulates payment.
3. In a root-approved window, configure the proxy for only `GET /internal/course-versions/<courseVersionId>`, bound to loopback with the existing Catalog upstream. Restart only Learning under the existing owner process guard, setting `COURSE_SERVICE_URL` to the proxy and retaining all other environment values.
4. The root operator performs the actual SePay Test Mode callback. Wait for Payment order `COMPLETED`, then Learning's original Creator Path event to reach DLQ after the initial attempt and two retries (`retryCount: 2`, `status: PENDING`). Confirm no grant or enrollment outbox was created and persist the original failed-event ID.
5. Stop the proxy and restore Learning's original `COURSE_SERVICE_URL` before the parent operator requeues that same event in the real Admin2 owner UI. Never use Admin1, fabricate provider proof, or seed/replay through direct SQL.
6. Verify that the same failed event is `REPLAYED`, with one pinned `PATH_ORDER` grant, one Learning enrollment outbox event, one creator earning, and matching immutable version IDs. Only then archive/suspend run-owned fixtures; if any step remains unresolved, retain the order/history and write the exact IDs to an unresolved ledger.
7. Record health/PID and the original/temporary URL restoration in the parent evidence ledger. Do not claim real E2E acceptance from the planned offline proxy tests.
