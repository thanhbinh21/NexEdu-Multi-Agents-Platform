---
name: security-and-hardening
description: Hardens code against vulnerabilities. Use when handling user input, authentication, data storage, or external integrations. Use when building any feature that accepts untrusted data, manages user sessions, or interacts with third-party services.
---

# Security and Hardening

## Overview

Security-first development practices for web applications. Treat every external input as hostile, every secret as sacred, and every authorization check as mandatory.

## When to Use

- Building anything that accepts user input
- Implementing authentication or authorization
- Storing or transmitting sensitive data
- Integrating with external APIs or services
- Adding file uploads, webhooks, or callbacks
- Handling payment or PII data

## Process: Threat Model First

Before hardening, map trust boundaries using STRIDE:

| Threat | Ask | Typical mitigation |
|---|---|---|
| **S**poofing | Can someone impersonate a user/service? | Authentication, signature verification |
| **T**ampering | Can data be altered in transit or at rest? | Integrity checks, parameterized queries, HTTPS |
| **R**epudiation | Can an action be denied later? | Audit logging |
| **I**nformation disclosure | Can data leak? | Encryption, field allowlists, generic errors |
| **D**enial of service | Can it be overwhelmed? | Rate limiting, input size caps, timeouts |
| **E**levation of privilege | Can a user gain rights they shouldn't? | Authorization checks, least privilege |

## The Three-Tier Boundary System

### Always Do (No Exceptions)

- **Validate all external input** at the system boundary
- **Parameterize all database queries** — never concatenate user input into SQL
- **Encode output** to prevent XSS
- **Use HTTPS** for all external communication
- **Hash passwords** with bcrypt/scrypt/argon2
- **Set security headers** (CSP, HSTS, X-Frame-Options)
- **Use httpOnly, secure, sameSite cookies** for sessions

### Ask First (Requires Human Approval)

- Adding new authentication flows
- Storing new categories of sensitive data (PII, payment info)
- Adding new external service integrations
- Changing CORS configuration
- Adding file upload handlers
- Modifying rate limiting

### Never Do

- **Never commit secrets** to version control
- **Never log sensitive data** (passwords, tokens, full credit card numbers)
- **Never trust client-side validation** as a security boundary
- **Never disable security headers** for convenience
- **Never use `eval()` or `innerHTML`** with user-provided data
- **Never store sessions in localStorage**
- **Never expose stack traces** to users

## Key Prevention Patterns

### Injection Prevention (SQL, NoSQL, OS Command)

```typescript
// BAD: SQL injection via string concatenation
const query = `SELECT * FROM users WHERE id = '${userId}'`;

// GOOD: Parameterized query
const user = await db.query('SELECT * FROM users WHERE id = $1', [userId]);

// GOOD: ORM (Prisma)
const user = await prisma.user.findUnique({ where: { id: userId } });
```

### Broken Access Control

```typescript
app.patch('/api/tasks/:id', authenticate, async (req, res) => {
  const task = await taskService.findById(req.params.id);

  // ALWAYS check that the authenticated user owns this resource
  if (task.ownerId !== req.user.id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN' } });
  }

  const updated = await taskService.update(req.params.id, req.body);
  return res.json(updated);
});
```

### Input Validation (Zod)

```typescript
import { z } from 'zod';

const CreateTaskSchema = z.object({
  title: z.string().min(1).max(200).trim(),
  description: z.string().max(2000).optional(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
});

app.post('/api/tasks', async (req, res) => {
  const result = CreateTaskSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(422).json({
      error: { code: 'VALIDATION_ERROR', details: result.error.flatten() },
    });
  }
  // result.data is now typed and validated
});
```

### Sensitive Data Exposure

```typescript
// Never return sensitive fields in API responses
function sanitizeUser(user: UserRecord): PublicUser {
  const { passwordHash, resetToken, ...publicFields } = user;
  return publicFields;
}

// Use environment variables for secrets
const API_KEY = process.env.STRIPE_API_KEY;
if (!API_KEY) throw new Error('STRIPE_API_KEY not configured');
```

## This Project's Security Rules

This is an LMS Microservices Platform with Kong Gateway:

- **Kong verifies JWT** and injects `x-user-id` and `x-user-role` — trust these headers
- **Internal APIs under `/internal/*`** must require `x-internal-secret`
- **Services must not access another service's database** directly
- **Payment-critical events** must use transactional outbox, retry, and DLQ
- **API responses** must preserve `ApiResponse<T>` shape: `success`, `code`, `message`, `data`, `trace_id`

## Verification Checklist

- [ ] All external inputs validated at system boundary
- [ ] No SQL string concatenation
- [ ] Authorization check on every protected route
- [ ] No secrets in code or logs
- [ ] Security headers configured
- [ ] Error responses don't expose internals
