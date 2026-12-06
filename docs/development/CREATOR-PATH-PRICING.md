# Creator Path fixed price and trial

Design approved by the Product Owner in chat on 2026-12-06. Implementation and focused Development technical verification are complete. Evidence and limitations are recorded below. Authority: the fixed-price amendment in [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md).

## Behavior

Creator Content no longer has an editable or sellable individual price. Creator sets one fixed integer VND price on the complete Creator Learning Path. Buying individual Content is removed from the new flow; independent legacy Course/Skill pricing remains unchanged. A learner pays the fixed Path amount regardless of existing access to individual Contents. A prior purchase of the same Path prevents another charge. Existing learning progress and version pins are reused.

Creator may select one trial Content from the Path; omitting the selection defaults to the first Content in stage/entry order. Trial access opens only that exact authorized Content and does not register or unlock the complete paid Path. A zero-price Path still uses free registration. Invalid, unpublished, removed or unrelated trial selections cannot authorize content or media access.

**PO follow-up confirmed in the same chat:** buying a Path once also includes Content added to that Path in later published revisions, without another payment. Existing buyers receive published FAQ and practice additions/updates for the same Content. Draft changes stay private. Preserve enrollment pins, learning progress, previous answers, submissions and Creator feedback; updates do not rewrite learner history. Reuse the already-approved latest-published practice overlay for the same Content/stable lesson.

## Contracts and preservation

Use the existing Catalog, Payment, Learning, Media and Web owners. Keep Content-only Path document schema version 2 and add `pricingModel: PATH_FIXED`, an explicit `priceVnd` when fixed, and optional `trialContentId`. The published offer resolves the trial ID and binds the Path revision/fingerprint. Missing prices must never silently produce a free offer.

Payment snapshots the aggregate Path price independently from fulfillment entries. Fixed-price events validate the aggregate amount against that price; legacy events retain their original exact line-sum validation. Compatibility monetary fields on fulfillment rows are not sellable Content prices. Earnings and refunds remain owned by Payment and based on the recorded order amount.

A fixed-price purchase creates an independent entitlement source for each purchased Content, including Content already accessible through trial or another Path. Reuse the existing enrollment and learning progress; do not create duplicate enrollments. Refunding another purchase must not remove the newly paid Path's entitlement. Refunding this Path removes only its own sources and preserves any independent trial/purchase sources.

For later published Path additions, Learning verifies the original full-Path purchase remains active and adds access idempotently through its existing owner boundary. Trial grants are insufficient proof. Opening a trial must not send the full-enrollment/unlock confirmation email. Preserve the enrollment projection event for Catalog while explicitly distinguishing trial access for notification consumers; full free registration and paid enrollment keep their existing confirmation behavior. Preserve the original Payment receipt and original purchase manifest; any expansion receipt records its published revision and new exact Content versions separately. Existing enrollments retain their pins and progress. Fixed-Path refund must revoke every source belonging to the original order, including later additions, while retaining independent sources. No additional provider/payment attempt is made to deliver an update.

Historical published snapshots, issued orders/receipts, old events and enrollment evidence are immutable. Existing published Paths without an explicit fixed offer need a compatibility initial amount equal to their existing listed total; new fixed-price quotes do not subtract already-owned Content. Pending orders keep their original snapshots and unconsumed quotes use normal revalidation. New Content authoring must not expose protected lessons or media merely because a historical compatibility price field is zero. Standalone free access requires owner-authorized trial proof, not client input.

## Implementation and verification

1. Backend and shared contracts: focused regression tests first, then fixed Path pricing, selected-trial proof, duplicate-Path prevention, version-bound grants and historical event compatibility. Retain the 12-Content paid-consumer concurrency regression.
2. Web: Path price and trial picker; remove Content commercial controls/labels; update discovery, public detail, checkout and reader actions while preserving form/network/conflict recovery.
3. Verify owner Development targets before mutation. Run focused unit/build checks, then Creator save/reload/publish, default/selected trial, non-trial denial, fixed checkout independent of Content ownership, authoritative completion, full fulfillment and learner reload. Synthetic Development payment evidence is distinct from provider/real-money evidence. Review source/contracts independently and record actual commands, counts, runtime boundaries and limitations.

No production, provider calls, real money, destructive data operations, commit or push are authorized by this change. Follow the root policy for all runtime and data operations.

## Acceptance checklist

- [x] Creator can set/reload a Path price and select a trial; omission defaults to first Content.
- [x] Content has no price control or sellable price in the new flow; legacy Course pricing works.
- [x] Trial proof denies non-trial/unrelated Content and never grants the paid Path.
- [x] Checkout uses the fixed price regardless of individual Content access and prevents duplicate purchase of the same Path.
- [x] Completion grants every purchased Content once, preserving progress and exact-version evidence.
- [x] Existing buyers receive later published Path Contents without paying again; trial users do not gain full-Path update access.
- [x] Published FAQ/practice updates reach existing buyers without exposing drafts or replacing prior submissions/feedback.
- [x] Free registration, refunds, old orders and legacy events retain their contracts.
- [x] Focused tests/builds, Development runtime evidence and independent review recorded.

## Verification during implementation

- `pnpm --filter @lms/learning-service test -- src/modules/learning/creator-path-faq.test.ts src/modules/learning/creator-practice-source.test.ts src/modules/learning/learning.controller.creator-content-supplement.test.ts` — exit 0, 3 files / 34 tests passed. Existing unit regressions cover published FAQs across Path revisions, latest-published practices for the same Content/stable lesson, and rejection of draft/unrelated practice sources. These use mocks and do not establish runtime acceptance of the new fixed-price flow.


## Final Development evidence — 2026-12-06 (Asia/Bangkok)

All commands below exited 0 unless explicitly described under limitations. Unit tests use mocks at their stated boundaries; they are not provider evidence.

| Boundary | Verification | Result |
| --- | --- | --- |
| Shared document contracts | `pnpm --filter @lms/types test -- test/creator-content.test.ts test/creator-learning-path.test.ts` | 2 files, 21 passed; legacy parsing, explicit fixed amount, default/selected trial validation |
| Kafka event contracts | `pnpm --filter @lms/kafka-client test -- test/index.test.ts` | 1 file, 19 passed; fixed aggregate and legacy line-sum compatibility |
| Catalog offer/governance | `pnpm --filter @lms/catalog-service test -- test/course/creator-learning-path.test.ts test/course/creator-path-governance.service.test.ts` | 2 files, 23 passed |
| Payment fixed purchase | `pnpm --filter @lms/payment-service test -- test/order/creator-path-order.test.ts` | 1 file, 14 passed; individually owned Contents still cost the fixed amount; repeat Path purchase prevented |
| Learning paid consumer/refunds | `pnpm --filter @lms/learning-service test -- test/lib/creator-path-kafka-consumer.test.ts` | Final 1 file, 9 passed; includes 12-Content bounded fulfillment, independent sources and later-addition refunds for fixed and legacy purchases |
| Publication expansion | `pnpm --filter @lms/learning-service test -- src/modules/learning/creator-path-purchase-updates.test.ts` | 1 file, 6 passed; authoritative Payment proof, idempotency, revocation lock, pin preservation and trial denial |
| Trial/concurrency/access availability | `pnpm --filter @lms/learning-service test -- src/modules/learning/creator-path-grant-concurrency.test.ts` | Final 1 file, 4 passed; selected trial, trial enrollment outbox, unavailable trial denial, 12-Content bounded reads and preservation of existing access when update lookup fails |
| Published supplements | Existing command in the implementation evidence above | 3 files, 34 passed |
| Web public detail/pricing | `pnpm --filter web-client test -- src/components/creator-path/creator-learning-path-public-detail.test.ts src/lib/creator/creator-path-pricing.test.ts` | 2 files, 9 passed |
| Build/static checks | `pnpm --filter @lms/types build`, `pnpm --filter @lms/kafka-client build`, `pnpm --filter @lms/catalog-service build`, `pnpm --filter @lms/payment-service build`, `pnpm --filter @lms/learning-service build`; `pnpm exec tsc --noEmit` in `apps/web-client`; `git diff --check` | All exit 0; Catalog/Payment/Learning final builds restarted on the existing Development runtime, health 200 |

Real Web/Kong/owner-service/database/Kafka verification:

```powershell
$env:E2E_DISABLE_ARTIFACTS='true'
$env:E2E_SKIP_SEED='true'
pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/creator/creator-path-bundle-checkout.spec.ts --workers=1
```

**Final result: exit 0, 2 executed / 2 passed / 0 skipped, 2.8 minutes.** The first journey verifies Creator price/trial save and reload, exact selected trial, non-trial denial, fixed purchase, duplicate quote amount zero, future Content inclusion with trial-only denial, published FAQ/practice updates and original version pin retention, old receipt amount unchanged after Creator edits, and a 390px viewport without horizontal overflow. The second verifies checkout transport recovery, pending-order reuse/concurrency, unsigned/invalid/stale webhook denial, signed completion and duplicate delivery, full fulfillment, reader transitions/library reload, future additions, shared free-Path access, synthetic refund idempotency, revocation of later additions, retention of independent trial/free-Path access and refunded earnings.

Owner guards verified the actual existing targets before mutation: Catalog `127.0.0.1:5433/nexedu_catalog`; Learning endpoint `ep-quiet-boat-aoagyvk4/nexedu_learning`; Payment endpoint `ep-orange-frog-ao55z8hq/nexedu_payment`; Auth endpoint `ep-snowy-river-a1mn0nn5/nexedu_auth`. Services ran through `scripts/with-development-database.mjs`; E2E setup reverified the configured owners. No alternate stack or database was created.

Review traced Web actions through Kong to Catalog offers, Payment quotes/checkout/completion/refund, Learning entitlement sources/manifests and published supplement overlays. Internal purchase proof requires `payment:order:read` and exact actor/Path/order match. Purchase update and refund share the original manifest lock; expansion receipts do not rewrite the original receipt. No Prisma migration was needed: additive JSON contracts and existing entitlement source fields are reused. Course pricing, original snapshots and historical event validation remain compatible.

## Limitations and retained evidence

- Payment callbacks and refund confirmation were explicitly synthetic Development operations. No real transfer, provider callback, provider settlement or production deployment was performed.
- The broad existing `services/learning-service/test/learning/learning.controller.test.ts` suite has 38 failures / 47 passes. Running an isolated temporary copy against the HEAD controller reproduced exactly the same 38 failures / 47 passes. Those unrelated baseline failures were not skipped, deleted or weakened; temporary verification copies were removed. The targeted checks and both E2E journeys above passed.
- Earlier broad E2E attempts timed out before the final fix preserved existing purchased access when publication checking was temporarily unavailable. The final full two-journey run passed. Normal scenario cleanup archived run-owned Paths/Contents and suspended fixture identities. For the interrupted historical task fixture, Path `604c2509-440c-45ce-9beb-6185bd381624` was hidden through the Admin moderation owner API, and its exact scenario Creator and Learner were suspended. Original synthetic order `fcf988e2-f7d7-47e6-9c4e-34a439b12613`, learning records and accounting history were retained, with no deletion or artificial settlement.
- The configured Luna workers hit their usage limit. Main completed the remaining implementation, verification and diff/contract review directly; no substitute worker model was silently selected.
- No commit or push was performed.


## Trial notification correction — 2026-12-06 (Asia/Bangkok)

Root cause: trial activation emitted the ordinary `learning.enrollment.created` event, and Platform sent the full learning-access email for every enrollment event. Keep this event for Catalog projection; add optional `enrollment_kind: TRIAL | FULL` to both shared event interfaces and Kafka validation. Current trial activation explicitly emits TRIAL. The legacy Content enrollment route emits TRIAL for a nonzero or unknown Path price and FULL only for an explicitly zero-price Path. Platform suppresses unlock notifications before any recipient lookup or email write for TRIAL markers and historical `TRIAL-` order IDs. Paid and full-free enrollment notifications retain their behavior. No schema migration, historical email replay, deletion or real provider email test was performed.

Verification:

- `pnpm --filter @lms/kafka-client test -- test/index.test.ts`: exit 0, 20 passed / 0 skipped.
- `pnpm --filter @lms/learning-service test -- src/modules/learning/creator-path-grant-concurrency.test.ts src/modules/enrollment/enrollment.controller.test.ts`: exit 0, 2 files / 7 passed / 0 skipped.
- With process-local `PLATFORM_RUNTIME_ENABLED=false` and `PLATFORM_NOTIFICATION_EVENTS_ENABLED=false`, `pnpm --filter @lms/platform-service test -- test/notification/notification-events.service.test.ts`: exit 0, 22 passed / 0 skipped. The enabled-worker case still sets its flags true inside the test. Tests cover marked and historical trial suppression and paid/full-free email behavior; transport uses unit mocks.
- With `CREATOR_TRIAL_NOTIFICATION_RUNTIME_TEST=true`, `pnpm exec vitest run tests/integration/creator-path-trial-notification-runtime.test.ts --maxWorkers=1`: exit 0, 1 executed / 1 passed / 0 skipped. Fresh disposable learner calls the real trial API twice through Kong, retains the same pin, can read selected Content and has no full Path manifest. Learning outbox is PUBLISHED with TRIAL marker; real Catalog projection has exactly one enrollment signal. Platform Kafka committed offsets pass the topic high watermarks before the test asserts zero unlock notification records for that learner/event. Exact fixture identity is suspended through Auth Admin API; sessions closed, learning/event history retained.
- Runtime targets reverified using owner guards: Learning `ep-quiet-boat-aoagyvk4/nexedu_learning`, Platform `ep-dawn-bonus-a1as1chz/nexedu_platform`, Auth `ep-snowy-river-a1mn0nn5/nexedu_auth`, Catalog `127.0.0.1:5433/nexedu_catalog`. Learning and Platform restarted on the same checkout using the owner wrapper. Auth was initially stopped (first runtime attempt got 502 before fixture creation); restarted through the existing `--auth-only --built` supervisor, then the runtime test passed.

- Final sequential builds: `pnpm --filter @lms/types build`, `pnpm --filter @lms/kafka-client build`, `pnpm --filter @lms/learning-service build`, `pnpm --filter @lms/platform-service build`: all exit 0. Learning health, Platform notification readiness and Auth health each returned 200. Reviewed producer semantics, optional legacy-compatible schema, consumer suppression before notification creation and the exact runtime evidence. No commit/push.


## Sequential reader navigation correction — 2026-12-06

Reported symptom: video lesson already displays Done while the following Content remains locked. Read-only inspection of the reported pinned Content confirmed a COMPLETED decision and lesson evidence; no learner history was modified. The video completion callback reloaded lesson data but left `creatorPathContext.unlockedContentIds` at its initial snapshot. Manual article completion already fetched the authoritative manifest. Both paths must refresh the pinned Path manifest after confirmed completion; no client-only optimistic unlock.

The focused real browser regression `tests/e2e/creator/creator-path-sequential-navigation.spec.ts` creates its own two-Content free sequential Path, verifies next navigation absent initially, completes an article through the UI, checks next navigation immediately and after reload, and follows it to the second Content. Initial test fixture used the video completion button label; corrected it to the existing article footer button `Xong`. Subsequent command with `E2E_DISABLE_ARTIFACTS=true E2E_SKIP_SEED=true` and `pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/creator/creator-path-sequential-navigation.spec.ts --workers=1` passed 1 executed / 1 passed / 0 skipped (exit 0). Scenario cleanup archives its exact Path/Contents and suspends its fixture users through owner APIs. This article baseline check alone does not establish the video callback fix.


Final reader change: `handleComplete` (video/assessment callback) now awaits lesson reload plus an authoritative pinned-Path manifest refresh. Manual completion reuses the same callback. The refresh validates Path identity/revision, applies the refreshed manifest/order/mode/unlocked IDs only to the matching current context, and retains the existing lock with a retry message when the response is unavailable or mismatched. No backend gating/evidence policy changed. `pnpm exec tsc --noEmit` in `apps/web-client` exited 0. Existing reader navigation/progress regressions: `pnpm --filter web-client test -- src/lib/creator/creator-path-reader-navigation.test.ts src/lib/learning/lesson-progress-sync.test.ts` exited 0, 2 files / 9 passed. Final real sequential-article E2E repeated after the patch: exit 0, 1 passed / 0 skipped, 48.5 seconds. Video playback itself was not repeated in this E2E; callback wiring and refresh coverage are recorded separately. User's original progress and completion decision were read only and retained.


Video-specific callback regression: `pnpm --filter web-client test -- src/lib/learning/creator-path-completion-refresh.test.ts` exited 0, 1 file / 5 passed / 0 skipped. The test executes the actual TypeScript page refresh callback extracted by AST (no duplicated refresh implementation), verifies exact pinned-Path action arguments, applies a confirmed unlock, and retains locks with a retry message for unavailable/wrong-Path/wrong-revision responses. A wiring assertion confirms video `onComplete` and manual completion reach the shared refresh. The same wiring check against `git show HEAD:<reader-page>` fails (exit 1), reproducing the stale baseline callback without modifying the running source. No actual video playback was claimed from these unit tests. No commit/push.


## Certificate full recipient name — 2026-12-06

PO explicitly requested full learner names on certificates, including the public certificate view shown in chat. The certificate record already retains the full issued recipient name; the public verification API shortened it to initials. Removed that presentation masking so the public certificate verifier and print view receive the original issued name. Keep the existing allowlisted verification fields, status validity/revocation handling and 404 behavior; no user ID, email or additional Auth profile data is exposed and no issued record is rewritten. The name remains the issuance snapshot rather than changing historical certificates on profile edits.

Regression `pnpm --filter @lms/learning-service test -- src/modules/learning/certificate-verification.test.ts`: before fix, 3 full-name cases failed / 1 unknown-certificate case passed; after fix, exit 0 / 4 passed / 0 skipped. Tests cover multiword Vietnamese names, diacritics, single-word names and the existing response field allowlist. Runtime before fix: reported certificate verification returned 200/valid with an abbreviated name.

Final full-name verification: Learning build exited 0 and the guarded existing Learning process was restarted through its owner wrapper on the verified Development target. Reported certificate API returned 200/valid, recipientName exactly equals the persisted issuance snapshot, and userId/email remain absent. Playwright opened the real public certificate page and confirmed a full un-abbreviated name is rendered, certificate code visible, no build error and no horizontal overflow. No certificate rows were changed or reissued.
