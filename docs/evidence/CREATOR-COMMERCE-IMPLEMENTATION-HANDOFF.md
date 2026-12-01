# Creator & Commerce — checkpoint handoff

## Decision and scope

PO requested stopping further fixes, documenting the current work, integrating code and cleaning the isolated worktree. This handoff supersedes autonomous continuation. **This is a partial implementation checkpoint, not acceptance of all14 Work Packages or V01–V28.** No additional bug fixing or runtime campaign is authorized by this handoff itself.

Source was developed on `codex/creator-commerce-lifecycle` from `e0369d1855eac96157150b8d6b4e02b01895b00e` and progressively integrated into the existing `F:/khoaluan_final/nexedu` Development checkout. Concurrent AI Plan1 changes remain separate and must be preserved. Local integration is requested; no push or Production deployment.

## Implemented and verified

- Public Content route, Directory/Profile improvements, SQL filtering/count/sort/pagination, bounded Path card hydration and URL state. Auth's500-Creator projection now fails closed when truncated instead of silently returning incomplete totals. Positive Public browser coverage was strengthened to compare actual owner API card titles with rendered cards.
- Studio navigation, truthful metrics, current-page CSV formula protection, stale-response fences, assessment CourseVersion selection, review error recovery and Creator-owned sales API/UI.
- Publication revision checks under the owner lock, readiness tied to its snapshot revision, canonical saved thumbnails, and preservation of existing published versions/pins. A read-only server draft comparison was restored before explicitly loading a conflicting revision.
- Payout UNKNOWN reconciliation with independent manual bank-evidence attestation, exact scoped reauthentication and durable replay receipt. VERIFIED_SENT blocks rejection/new transfer and reserves its original bank reference. Original initiator, reservation and one-time settlement are preserved. Admin transaction records distinguish manual evidence from provider verification. Drawer target changes clear revealed account and reauthentication state.
- Three nullable PayoutAttempt fields and indexes applied through guarded migration `20261128000100_payout_attempt_reconciliation`; migration SQL SHA256 `153604379A09D8524927E5DA901E22AA668DCBB1FF4780DB5FBB6D5A2271D1B7`.

| Verification | Actual result and limits |
|---|---|
| Full Catalog regression |531/531,71files; later small Public guard/render changes have focused verification |
| Full Web worktree regression |657/657,136files; shared-checkout compatibility typecheck also passed |
| Payment regression |259/259 including guarded real database concurrency; Auth proof adapters in those DB cases were mocked |
| Publication |106 focused offline tests and2 guarded DB cases preserving an existing version |
| Two-Admin payout browser |3/3 through real Auth/Kong/Payment/Web; synthetic finance fixtures, no bank transfer |
| Actual SePay provider E2E |1/1: COURSE1000VND then partially-owned Path2000VND; signed callbacks, one earning/order, real outbox/Kafka/Learning grants |
| Provider recovery |Original transaction55308 recovered through SePay Test Mode replay; same receipt replay stayed idempotent; old unmatched item resolved through authenticated owner action |
| Public positive-card browser |Target journey1/1 and profile1/1 in separate final runs; populated cards, URL/history/reload, responsive overflow and Axe assertions |
| Final Path card regression |Component5/5, independent review; corrected API facet predicate that hid all cards |

See [detailed verification](CREATOR-COMMERCE-VERIFICATION-2026-11-28.md), [Public final review](final-public-fix-review.md), and [Master Plan](../roadmap/NEXEDU-CREATOR-EXPERIENCE-AND-COMMERCE-MASTER-PLAN.md).

## Incomplete or failing at stop

1. **C03 activation:** offline Auth80/80 passed. Latest real browser case failed because `/contribute` did not show the application submit button after login. Login and eligibility API requests ran; no application was submitted. Owner cleanup requested suspension of applicant fixture `nexedu-scenario-ed4817c0671527ecd8d2a1906a8f8fe2`; that final suspension was not independently read back. Actual invitation/OTP activation remains unverified; no ticket/OTP was fabricated in a database.
2. **C07 Q&A/FAQ:** the old spec expected question cards at Path analytics. Preparation changes direct it to the existing `/creator/studio/qa` surface while preserving privacy/FAQ assertions. The corrected full journey has not passed. This is not a proven Learning backend defect.
3. **C06 composer:** earlier real tests reached revision conflict/publication. The latest two cases failed on a five-second draft-save status assertion. The test wait budget was subsequently adjusted for Development, but that final change was not rerun. Do not count the complete composer journeys as passing.
4. **C09 fault recovery:** only a DRAFT preparation plan exists. No fault proxy/harness was implemented, no Learning proxy was activated, and no real three-attempt DLQ/requeue campaign ran. Plain COURSE fulfillment does not read Catalog; a future fault lane must use an unowned Creator Path Content and exactly `/internal/course-versions/{id}`. Never stop the shared Catalog database to exercise it.
5. **Media/legacy:** video/manual transcript/PDF recovery spec was audited but not executed. Its preparation-only secondary-Admin lookup needs validation, and an existing duplicate manual transcript POST was identified. No further fix was made after PO's stop instruction. Legacy fixture coverage requires an exact existing manifest; no protected historical row may be rewritten to fabricate it.
6. **Further finance/support:** broader Creator payout creation, confirmed refund/source-revocation, missing-earning repair, support CLOSED/privacy and remaining negative cases in V01–V28 are not fully accepted. A legacy reconciliation test's destructive financial cleanup was removed in preparation; it was only discovered/listed, not run afterward.
7. **Performance/scale:** measurements are Development navigation/API samples, not production p95/CWV. Current Directory had9 Creators. The Auth500 projection limitation is explicit/fail-closed, not eliminated. True browser200% zoom was not verified; responsive CSS widths are recorded separately.

## Runtime, fixtures and shared ownership

- One existing Development stack remains. Reviewed Payment/Catalog code was built and their specific children replaced. AI's latest Learning restart remains owner-controlled; no Creator fault proxy or second stack was started.
- SePay B browser remains authenticated at the last check, in Test Mode. NEX recognition is first, enabled with30 suffix characters; the other two rules remain. This final priority change was saved/read back but not followed by another simulation. Existing Test webhook uses HMAC, NEX filter, retry and callback-only HTTPS tunnel. Tunnel URL is temporary; validate it before resuming.
- Callback ingress is loopback-only and rate-bounded; no whole Gateway/internal service was publicly exposed. Its CLI/tunnel were started from the F: checkout, so removing the isolated source worktree does not remove the runtime source.
- Development `PAYOUT_MANUAL_APPROVAL_ENABLED=true` was enabled for synthetic manual-settle acceptance. No automatic transfer, Live payment setting, billing or production receiver was enabled. Other gates were not silently opened.
- Successful provider run fixtures and original recovery receipts are listed in the detailed verification record. Financial evidence, outboxes, grants and synthetic payout histories were retained. No database reset/reseed or protected history deletion.
- Existing Auth logout revokes all sessions for that user. AI reserves Admin1; ordinary Creator scenarios now select an existing secondary Admin privately. Runtime checks must be serialized for shared Admin2 or their logout cleanup can interrupt another run. No Auth logout/security semantics were changed.
- A previous subagent printed an existing Development test password in tool output. It was not written to these documents/source, and no external compromise was established. No rotation/reseed was performed; credential changes remain outside this checkpoint.

## Integration receipt

Creator checkpoint commit `39da2327` was fast-forward merged into local `binhdevk4`. Its104 owned files were staged explicitly. The shared index and Creator paths were verified clean; hashes of95 pre-existing non-Creator tracked dirty files were unchanged across integration. No AI changes were included in that commit and nothing was pushed.

The `codex/creator-commerce-lifecycle` branch was removed after merge. Git no longer registers the isolated worktree and its original path no longer exists. Native Git cleanup left residual files; a recursive deletion attempt was rejected by automatic policy review without a more specific reason. The safer reversible disposition renamed the residue to `C:/Users/iambi/.codex/worktrees/d719/nexedu-archived-creator-39da2327`. This is an unregistered archived remainder, not an active worktree. Scoped task logs/evidence were preserved privately under `F:/khoaluan_final/nexedu/.superpowers/sdd/creator-worktree-handoff` without copying environment files or browser profiles. Disk residue was not claimed as deleted.

## Resume boundaries

Resume only from the remaining items above and the current owner/runtime state. Reuse valid passing evidence. Do not repeat provider transactions, overwrite AI work, open new financial attempts while UNKNOWN, or treat draft tests/plans as implemented capability. Perform additional independent review for new fixes rather than attributing acceptance to this checkpoint.
