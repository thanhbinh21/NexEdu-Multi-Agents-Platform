# SePay local webhook test

The NexEdu callback is `POST /payment/api/sepay/webhook` at Kong (`http://localhost:8000/payment/api/sepay/webhook` locally). The payment-service owner route behind Kong is `POST /api/sepay/webhook` on port `3003`.

The webhook destination is configured in SePay Dashboard, not in this service's `.env`. For Test Mode, set it to the current public Dev Tunnel URL ending in `/payment/api/sepay/webhook`; SePay cannot reach `localhost`. Update the Test Mode webhook URL if the tunnel hostname changes. Keep the Live webhook separate and unchanged. To test the local service without provider delivery, use the signed development helper below.

## Authorized Test mode integration

The 2026-10-22 authorization in Master Plan §0 permits a bounded provider-backed sandbox journey through the existing Kong runtime. Real transfers, settlement, payout and refund confirmation remain outside this scope.

1. Enable **Test mode** in SePay. Under bank accounts, create a test account or copy the Live account into Test mode. Create a separate API token under Test mode → API Access and a separate JSON inbound webhook with HMAC-SHA256. Store the token and Test Mode webhook secret only in the payment-service local `.env`.
2. Verify the token using `GET https://userapi-sandbox.sepay.vn/v2/bank-accounts` with server-side Bearer authorization. Confirm the configured recipient appears before setting `SEPAY_SANDBOX_ACCOUNT` and `SEPAY_SANDBOX_CONFIRMED=true`. A matching number alone does not establish Test mode; Live tokens do not authenticate against the sandbox API.
3. In Test mode → Configuration, enable payment-code recognition and add an active structure with prefix `NEX`, minimum and maximum suffix length **30**, and alphanumeric characters. New orders use 15 cryptographically random bytes as 30 uppercase hex characters; existing order codes are not rewritten.
4. Reuse a persistent Dev Tunnel to Kong, with anonymous access for provider delivery:

   ```powershell
   devtunnel create nexedu-sepay --allow-anonymous
   devtunnel port create nexedu-sepay -p 8000 --protocol http
   devtunnel host nexedu-sepay
   ```

   Create the tunnel/port once; subsequently run only `devtunnel host nexedu-sepay`. Copy the HTTPS URL printed by the CLI and append `/payment/api/sepay/webhook` in the Test mode webhook. Keep the host process running.
5. Start/restart Payment using the existing development runtime. Require HTTP 200 from `/payment/health` through both local Kong and the tunnel. Enable `PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED` only for the authorized sandbox journey. Leave payout and development refund confirmation disabled.
6. Create a development order through Kong for a published paid CourseVersion. Use Test mode → Simulate transaction with the exact amount and payment code; verify SePay extracted the entire code, the webhook result, order completion, pinned Learning enrollment and one earning. **Do not scan the development QR or make a real bank transfer:** a copied Test mode account can still be a real bank destination, while the sandbox transaction ledger is isolated from Live. Replay must not duplicate those effects. Use existing contract tests for invalid signatures/amounts and retry boundaries. Clean up scenario data through owner workflows and disable development checkout after the bounded check.

Reference: [SePay Test mode accounts](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/tai-khoan-ngan-hang), [sandbox API token](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/api-access), [payment-code structure](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/cau-hinh), [Dev Tunnel CLI](https://learn.microsoft.com/en-us/azure/developer/dev-tunnels/cli-commands).

### Verified checkpoint — 2026-10-22

The bounded 49,000 VND development order completed from an actual SePay Test mode webhook through Dev Tunnel/Kong. HMAC was valid; the completion outbox was PUBLISHED, Learning enrolled the isolated learner against the purchased CourseVersion, and Payment created one AVAILABLE earning (34,300 VND Creator / 14,700 VND platform). A locally signed synthetic replay of the stored provider payload returned ALREADY_CONFIRMED; receipt, completion event, outbox, enrollment and earning counts remained one. Synthetic wrong-signature and wrong-amount probes were rejected without granting access. Focused Payment tests passed 47/47 and the service build passed.

The initial provider failures were distinguished from successful delivery: HTTP 502 while Payment was stopped; then HTTP 400 when SePay's configured `DH` pattern left `code` empty. Saving the `NEX` + 30 alphanumeric suffix structure and sending a new simulation resolved extraction. Replaying an already-invalid payload does not populate its missing code.

Cleanup suspended the scenario learner through Auth and resolved the expected negative/replay reconciliation records through Payment. Sandbox ledger/audit history remains retained. Checkout, development refund confirmation and payout creation are disabled afterward. Payment runs the existing `start` script with `NODE_ENV=development`; rebuild/restart after source or ENV changes. The development watcher had caused intermittent recompilation during verification. This checkpoint establishes sandbox delivery, not Live payment or settlement qualification.

## SePay dashboard authentication

For the Test Mode webhook, select **HMAC-SHA256** and enter the same value configured as `SEPAY_TEST_WEBHOOK_SECRET` in `services/payment-service/.env`. `SEPAY_WEBHOOK_SECRET` is reserved for Live and is never used as the development fallback. SePay sends `X-SePay-Timestamp` as Unix seconds and `X-SePay-Signature` as `sha256=<hex HMAC>`, calculated over `<timestamp>.<exact raw request body>`. NexEdu accepts timestamps within five minutes. Keep both secrets private and do not paste them into logs or source files.

Configure the payment-service development environment with:

- `NODE_ENV=development`
- `SEPAY_WEBHOOK_MODE=test`
- `SEPAY_ACCOUNT_NUMBER` and `SEPAY_BANK_ACCOUNT` set to the same sandbox recipient account
- `SEPAY_SANDBOX_ACCOUNT` equal to that account and `SEPAY_SANDBOX_CONFIRMED=true`
- `SEPAY_BANK_NAME` and `SEPAY_ACCOUNT_NAME` for the displayed VietQR instructions
- `SEPAY_TEST_WEBHOOK_SECRET` matching the Test Mode webhook's HMAC-SHA256 key
- `SEPAY_API_URL=https://userapi-sandbox.sepay.vn/v2` and a configured `SEPAY_API_TOKEN` field; the current webhook handler does not use this token
- `SEPAY_VERIFY_TIMEOUT` as a positive duration such as `30s`

`SEPAY_API_TOKEN` is not used to authenticate callbacks or complete orders. Keep development checkout and refund confirmation flags false unless a separately authorized development scenario needs them. A placeholder `SEPAY_TEST_WEBHOOK_SECRET` is rejected at startup. Never copy the Live secret into `SEPAY_TEST_WEBHOOK_SECRET`.

Provider-backed checkout is not qualified merely by saving ENV or starting the service. Readiness probes below keep `PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED` unset/false. The authorized Test mode journey above may temporarily enable it after sandbox account verification; turn it off again afterward. No probe below creates a provider transfer or treats a callback as real settlement.

## Send one local development callback

Start the existing NexEdu development services. From the payment-service directory run one of these safe synthetic probes:

```powershell
node scripts/sepay-local-webhook.mjs --probe invalid-signature
node scripts/sepay-local-webhook.mjs --probe unknown-order
node scripts/sepay-local-webhook.mjs --probe unknown-order-replay
```

The helper reads the payment-service `.env`, enforces development plus the confirmed sandbox host/account, creates a synthetic provider transaction ID and random unmatched payment code, signs the exact JSON body, and posts through `http://localhost:8000/payment/api/sepay/webhook`. `invalid-signature` expects HTTP `401`; `unknown-order` expects HTTP `200` with `NOT_FOUND`; `unknown-order-replay` posts the same transaction twice and expects `NOT_FOUND` both times. The unknown-order cases persist webhook audit and reconciliation records, but do not change any order or grant access. The HMAC key is never printed.

The helper intentionally cannot complete orders. Exact amount match, completed-order replay, out-of-order and expiry handling, and the atomic payment-completion/outbox path are covered by the payment-service regression suite. A wrong payment code returns `NOT_FOUND`; an amount mismatch returns `AMOUNT_INVALID`; an expired order returns `IGNORED_STATUS`; none grants enrollment.

This exercises NexEdu's local HMAC contract with a synthetic callback. It is technical development evidence, not a real SePay delivery, transfer, settlement, or human validation.
