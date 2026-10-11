# SePay local webhook test

The NexEdu callback is `POST /payment/api/sepay/webhook` at Kong (`http://localhost:8000/payment/api/sepay/webhook` locally). The payment-service owner route behind Kong is `POST /api/sepay/webhook` on port `3003`.

For SePay's dashboard, set the webhook destination to the public HTTPS Kong URL ending in `/payment/api/sepay/webhook`. SePay cannot reach `localhost`; this task does not establish a tunnel or public ingress. To test the local service without provider delivery, use the signed development helper below.

## SePay dashboard authentication

In SePay's webhook security settings, select **HMAC-SHA256** and enter the same value configured as `SEPAY_WEBHOOK_SECRET` in `services/payment-service/.env`. SePay sends `X-SePay-Timestamp` as Unix seconds and `X-SePay-Signature` as `sha256=<hex HMAC>`, calculated over `<timestamp>.<exact raw request body>`. NexEdu accepts timestamps within five minutes. Keep this value private and do not paste it into logs or source files.

Configure the payment-service development environment with:

- `NODE_ENV=development`
- `SEPAY_ACCOUNT_NUMBER` and `SEPAY_BANK_ACCOUNT` set to the same sandbox recipient account
- `SEPAY_SANDBOX_ACCOUNT` equal to that account and `SEPAY_SANDBOX_CONFIRMED=true`
- `SEPAY_BANK_NAME` and `SEPAY_ACCOUNT_NAME` for the displayed VietQR instructions
- `SEPAY_WEBHOOK_SECRET` matching the SePay HMAC-SHA256 key
- `SEPAY_API_URL=https://userapi-sandbox.sepay.vn/v2` and a configured `SEPAY_API_TOKEN` field; the current webhook handler does not use this token
- `SEPAY_VERIFY_TIMEOUT` as a positive duration such as `30s`

`SEPAY_API_TOKEN` is not used to authenticate callbacks or complete orders. Keep development checkout and refund confirmation flags false unless a separately authorized development scenario needs them. A placeholder `SEPAY_WEBHOOK_SECRET` is rejected at startup.

Provider-backed checkout has not been qualified in the current local environment: `PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED` is unset/false and the sandbox credentials are not verified against a real SePay transaction. Do not enable checkout for this readiness check. If a later authorized sandbox-order test needs it, set `PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED=true` in the payment-service development `.env` and restart that service; turn it off again afterward. No step here creates a provider transfer or treats a callback as real settlement.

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
