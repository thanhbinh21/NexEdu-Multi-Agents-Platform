# Creator onboarding verification brief

Date: 2026-11-28 (source and offline unit-test review; no runtime/browser/DB mutation)

## Current flow and ownership

1. Learner submits the full application through Web `/contribute`; Auth stores the application under the current user and requires the requested Creator email to be distinct from a registered identity. Existing Learner role/history are not promoted or replaced.
2. Admin reviews the application in the Admin Creator application UI. Auth’s guarded approval path rechecks applicant state and email, serializes the decision, creates/updates the versioned invitation and OTP delivery record, and records the decision in Auth’s audit trail. Concurrent/stale decisions fail closed.
3. The applicant validates the invitation code plus OTP, receives a short-lived registration ticket, and completes Creator registration. Auth rechecks invitation/application status and version during the transaction; successful activation creates a separate `CREATOR` identity and active `CreatorCredential`. It does not require a second application approval.
4. Creator workspace and each owner write remain gated on current role, active account, and active credential. A stale client role or revoked credential must not authorize Catalog/Learning writes.
5. Auth owns its durable notification intent/outbox; Platform owns notification delivery/inbox. Tests that mock Auth `notificationOutbox` exercise the dispatch intent contract, not persisted Platform notifications or real delivery.

## Existing focused tests to reuse

| Test | Existing coverage useful for C03 |
|---|---|
| `services/auth-service/test/instructor-request/creator-application.service.test.ts` | Alternate unused email for a Learner; private Media evidence ownership/type/status/access checks; own application status; approval does not promote Learner; active Creator credential grant; revoked credential is not reactivated; evidence updates do not grant credentials; inactive applicant and stale concurrent Admin decision rejection. |
| `services/auth-service/test/auth/creator-access.service.test.ts` | Email normalization/deduplication and existing-account conflict; invitation OTP hashing/verification, attempt caps and expiry; OTP consumption into a short-lived ticket; versioned reissue invalidates old code; revocation and legacy approval rejection; approved application checks before invite issue/reissue. |
| `services/auth-service/test/auth/email-verification.service.test.ts` | Creator registration denied without valid invitation; email binding; approved-application recheck; successful account/session creation in one transaction; duplicate claim and revoked/stale invitation rejection. |
| `services/auth-service/test/auth/creator-invitation-outbox.test.ts` | Auth durable delivery dispatch contract, confirmed receipt vs unknown timeout, lease expiry, explicit pre-send retry and legacy email-only cancellation. Uses mocked Notification responses; not real Platform/browser email evidence. |
| `apps/web-client/src/app/actions/instructor/requests.test.ts` | Web application/status API paths and actor identity forwarding. |
| `apps/web-client/src/lib/creator/creator-application-snapshot.test.ts` | Account-bound, one-time local handoff snapshot behavior; does not establish authorization. |
| `tests/e2e/admin-creator-application-decision`, `creator-evidence-review`, `creator-application-file-picker` | Plan-designated real UI journeys to extend/reuse during integrated acceptance; not run in this lane. |

## Offline check run

`pnpm exec vitest run services/auth-service/test/instructor-request/creator-application.service.test.ts services/auth-service/test/auth/creator-access.service.test.ts services/auth-service/test/auth/email-verification.service.test.ts services/auth-service/test/auth/creator-invitation-outbox.test.ts --config vitest.config.ts --maxWorkers=1` from checkout root: **4 files, 80 tests passed**. These suites use Prisma mocks and mocked HTTP; this proves only the asserted Auth logic and notification-intent dispatch behavior. It does not prove current DB state, actual Platform delivery, Kong forwarding, or the full Web activation journey.

## Fixtures and preservation boundaries

- The Auth application suite has hand-built Prisma transaction fixtures with `notificationOutbox` and `writeAuditLog` mocks. `notificationOutbox` remains an Auth dispatch-intent model in current source; Platform owns delivery/inbox. Keep that distinction when updating fixtures or selecting cleanup owner.
- Audit calls in these unit tests are mocked/asserted. Never remove audit rows from shared Development data as test cleanup. No ledger, invitation, receipt, audit, or historical application data should be broadly deleted; cleanup must be limited to exact disposable IDs created through an authorized owner flow.
- No test in this lane accessed a database or changed owner data. No stale fixture cleanup or Auth source change was made.

## Remaining verification cases

1. Run the existing Web action/snapshot tests above with the relevant Creator form/status UI tests, then exercise the authorized technical journey: Learner applies using a distinct unused Creator email → Admin approves once → invitation is validated → new Creator activates → existing Learner identity/history is unchanged → Creator reaches Studio.
2. Verify wrong-owner/private evidence reads and forged/stale/revoked identity writes are denied at Auth and affected owner APIs; distinguish Auth invitation delivery from Platform inbox/email readback.
3. Reuse the existing Admin decision/evidence/file-picker browser specs with controlled, individually owned fixtures. Capture current API/browser evidence and exact fixture IDs; do not infer live delivery or database state from these offline mocks.

Disposition: existing Auth coverage is substantial and reusable; C03 full technical acceptance remains **NOT VERIFIED** until the current integrated owner/browser journey and boundary denials are observed. Human workload/usefulness validation is separate and remains pending if the product plan requires it.
