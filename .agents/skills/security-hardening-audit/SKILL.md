---
name: security-hardening-audit
description: Use this for security audits and hardening including auth boundary, role checks, ownership checks, IDOR, internal secrets, CORS, rate limiting, payment trust boundary, VNPay verification, audit logs, and secret leakage.
---
# Skill: Security Hardening Audit

## 1. Purpose

Use this skill to audit or harden security for a service, route, feature, integration, or frontend flow.

## 2. When to Use

Use this skill for auth issues, admin routes, role checks, ownership checks, IDOR risk, internal API protection, CORS, rate limiting, payment trust boundaries, audit logging, secret leakage, PII/token leakage, input validation, or XSS risk.

## 3. Required Inputs

- Target path, service, endpoint, route group, or feature.
- Expected actor roles and permissions.
- Sensitive data or payment behavior involved.
- Whether the task is audit-only or patch-and-validate.

## 4. Enterprise Rules

- Repository source code is the source of truth. Before modifying anything, inspect the target files, package.json, framework setup, route registration, Prisma schema, env examples, and relevant tests. If any `.agents` guidance conflicts with source code, follow the source code and report the mismatch.
- Inspect route registration, middleware/guards, controller/service logic, validation, database queries, logs, env examples, and tests before editing.
- Produce a short plan before modifying files.
- Keep changes minimal and scoped.
- Preserve existing contracts unless the user explicitly asks to change them.
- Never print or modify real secrets. Use `.env.example`, docs, or config schemas instead of real `.env`.
- Never print real secrets.
- Never modify real secrets.
- Never weaken auth to make tests pass.
- Never trust client-provided `userId`, `role`, `price`, or `paymentStatus`.
- Normal protected routes must use Gateway-injected identity headers.
- Internal APIs under `/internal/*` must require `x-internal-secret`.
- Payment flows must verify price, amount, order state, and provider checksum according to current service conventions.
- Avoid logging PII, tokens, cookies, authorization headers, or payment secrets.
- Report changed files.
- Report validation commands run and their results.
- If unable to run validation, explain why and provide manual validation steps.

## 5. Procedure

1. Inspect protected routes, admin-only routes, route registration, auth middleware, role checks, ownership checks, validation, service logic, Prisma queries, logs, and tests.
2. Check identity source. Services should trust Gateway-injected headers for normal protected routes, not client body/query identity.
3. Check authorization:
   - Admin-only routes.
   - Instructor ownership.
   - Student ownership.
   - IDOR risks on path parameters.
4. Check internal APIs for `x-internal-secret`.
5. Check CORS, rate limiting, secret handling, and log redaction.
6. Check payment boundary when relevant:
   - Price is verified from the owning service.
   - Amount and order state are verified.
   - VNPay checksum is verified.
   - Audit log is recorded without leaking secrets.
7. Check user-generated content rendering for XSS risk.
8. Classify risks:
   - P0: critical exploit or payment/auth bypass.
   - P1: serious authorization or data exposure issue.
   - P2: moderate security weakness.
   - P3: hardening or improvement.
9. Produce a short patch plan before modifying files if changes are needed.
10. Patch minimal code and validate targeted behavior.

## 6. Output Format

```md
## Security Audit Result

| Risk | File | Issue | Impact | Patch Plan | Test |
|---|---|---|---|---|---|
```

For patch-and-validate work, add:

```md
## Changes

Changed files:

Validation:

Remaining risk:
```

## 7. Validation Checklist

- Protected routes checked.
- Admin-only routes checked.
- Role checks checked.
- Ownership checks checked.
- IDOR risk checked.
- User identity source checked.
- Internal API secret checked.
- CORS checked.
- Rate limiting checked where relevant.
- Payment trust boundary checked where relevant.
- VNPay checksum, amount, and order verification checked where relevant.
- Audit logging checked.
- Secret leakage checked.
- PII/token leakage in logs checked.
- Input validation checked.
- XSS risk checked where user content is rendered.

## 8. Example Invocation

```txt
Use `.agents/skills/security-hardening-audit/SKILL.md`.
Task: audit instructor payout routes for role bypass, ownership issues, secret leakage, and missing audit logs. Patch P0/P1 findings only after reporting the plan.
```

