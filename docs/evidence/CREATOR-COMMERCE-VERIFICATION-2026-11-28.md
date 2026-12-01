# Creator Experience & Commerce — Development verification

Date: 28/11/2026 ICT. This record tracks the authorized implementation of [Master Plan2](../roadmap/NEXEDU-CREATOR-EXPERIENCE-AND-COMMERCE-MASTER-PLAN.md). It is an execution checkpoint, not a blanket completion claim.

## Actual SePay Test Mode evidence

The persistent B browser was authenticated by PO. Test Mode remained selected. Existing HMAC configuration and selected sandbox account were preserved; only Test Mode recognition/filter/retry/callback configuration changed. A free temporary HTTPS tunnel exposes only `POST /payment/api/sepay/webhook` through the reviewed loopback ingress. Other routes returned404; unsigned callbacks401. Tunnel URL is temporary and must be checked after any tunnel restart. No new credentials, Live settings, billing or real funds were used.

The first simulation, provider transaction55308, exposed an overlapping old payment prefix: its extracted code had10 characters while the signed memo contained a valid NEX33 code. Payment correctly left the order PENDING and retained unmatched evidence. A focused parser regression reproduced the issue; the corrected parser accepts the matching truncated prefix and rejects conflicting instructions. HMAC/raw-body/amount/account/timestamp checks remain in the Payment owner.

After the guarded Payment source integration/restart, SePay's Test Mode bulk replay selected exactly the original transaction, accepted202, then delivered it successfully. Owner readback:

| Fact | Observed result |
|---|---|
| Original order | `cc47aab9-2f46-42a4-b031-663d6b4ba8db`, COMPLETED,1000VND |
| Provider receipt | SePay55308; signed completion audit retained |
| Earnings | Exactly one row for the original order |
| Outbox | `payment.order.completed`, PUBLISHED |
| Learning source | Active, pinned to `1b067cbc-1d13-4fc8-b921-c18429389f01` |
| Same receipt replay | Signed DUPLICATE_COMPLETED; no second earning |
| Original unmatched item | `fe422724-7b77-4fd8-a2be-43de8952ab50`, resolved by authenticated owner command as OWNER_REVIEWED with actual receipt/order/amount reference |

The fresh browser/operator E2E `tests/e2e/creator/creator-sepay-testmode.spec.ts` then passed1/1 (3.8minutes), with traces/video/screenshots disabled:

| Journey | Order / result |
|---|---|
| Paid Content through COURSE commerce | `813e249e-b992-49f9-a7e2-6baab6533a5f`,1000VND, actual Test Mode callback, COMPLETED and one attributed earning |
| Partially owned Path | `a63b06fc-866f-40d3-8215-b2d6548218a9`,2000VND, provider55314, COMPLETED and one attributed earning |
| Quote before purchases |3000VND for two Content items |
| Quote after first purchase |2000VND, owned line charged0 |
| Quote after Path purchase |0VND; original enrollment count remains1 |
| Path fulfillment | `payment.creator-path.order.completed.v1` PUBLISHED; active new Content entitlement pins `b754e9d6-70dd-49ed-80ba-5cee7692c35d` |

Fresh fixture Creator `nexedu-scenario-3047390c76eaf3d387e56c5b16ec275f`, Learner `nexedu-scenario-dfa1b2aec25810c8a69301472a1f9402`, Path `613f462a-aa28-4742-96c7-bf3b02923986`. Owner cleanup archived the run's Content/Path and suspended its identities after successful verification. Orders, provider receipts, earnings, grants and outboxes were retained. The initial test harness failure and recognizer failure were not counted as passing E2E runs.

## Source and transaction verification

- C05 owner entry point and immutable snapshot checks:106 offline Catalog tests;2 guarded real Catalog database cases. Test guards verify the configured and connected Development target before fixture creation. Existing published versions remain readable after conflict/retry.
- C10 Payment regression:259 tests across30 files, including real database races, exact command replay, one reservation/settlement and cross-payout bank reference collisions. Auth/proof adapters in those database cases were in-process; they do not replace the subsequent real Auth/Kong/two-Admin acceptance.
- Payment parser/receipt/refund focused39/39; independent owner review73/73. Refund retry keeps the original case reason and records the new retry reason in its event.
- Public/Studio source typechecks passed. Public query regressions and existing affected tests were corrected rather than removing visibility, paging or avatar assertions. Full-suite and browser results are tracked as they finish.
- Payout bank evidence is explicitly manual operational attestation. No provider-verified bank transfer or real payout is claimed. Development manual-settle gate alone was enabled for synthetic finance acceptance; transfer automation and Live settings were not enabled.

## Remaining acceptance at this checkpoint

### Additional runtime checkpoint

The two-Admin payout browser suite passed **3/3** using real existing Admin grants and real scoped reauthentication through Kong. It verified revealed-account isolation, removal of typed reauthentication fields on target change, delayed drawer responses, SENT settlement of the original attempt, and definitive NOT_SENT followed by one new intended attempt. Synthetic records were retained under run `01a21ea0-b413-454a-93ce-80d7e561a4ce`: payout A `668c57a5-b4b8-4c51-8ef6-c91733723887`, payout B `f5ccbe39-f70a-46cb-89cb-d2fae97d422e`. No bank transfer was sent. The first run exposed an obsolete test label; the selector was corrected to the actual reauthentication field before the successful run.

The final full Catalog regression passed **531/531 across71 files**; full Web worktree regression **657/657 across136 files**. Source compatibility typecheck in the shared F: checkout passed. Later browser checks exposed a real Path discovery render regression: an incorrect `!priceCounts` predicate discarded every server-filtered card. The predicate is corrected and targeted regression/review is underway. The Path editor also regained an accessible read-only server-document comparison before explicitly loading a conflicting revision; unsaved local input remains intact.

Studio/Path browser failures are tracked separately from passing unit/provider/finance evidence; no blanket browser completion is claimed. Ordinary Creator fixtures will use the second existing Admin where possible to avoid login/logout collisions with AI's reserved Admin1 browser session.

C03 invitation OTP delivery/observation, Studio real operations and stale-filter/export interaction, full financial browser/reauth journeys, failure/DLQ recovery, broader learning/media/version regressions and final compatibility/handoff remain open. Public browser acceptance passed the initial2 cases; extra zoom/performance checks are being completed under controlled Development conditions. Auth's existing500-Creator eligibility projection is a capacity boundary under review; the current observed Directory has9 Creators.

Technical fixture success is not human usability, learning effectiveness, production performance or real bank transfer verification. No Production deployment, reset/rebuild/reseed or protected history deletion occurred.
