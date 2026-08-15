---
name: api-and-interface-design
description: Guides stable API and interface design. Use when designing APIs, module boundaries, or any public interface. Use when creating REST or GraphQL endpoints, defining type contracts between modules, or establishing boundaries between frontend and backend.
---

# API and Interface Design

## Overview

Design stable, well-documented interfaces that are hard to misuse. Good interfaces make the right thing easy and the wrong thing hard.

## When to Use

- Designing new API endpoints
- Defining module boundaries or contracts between teams
- Creating component prop interfaces
- Changing existing public interfaces

## Core Principles

### Hyrum's Law

> With a sufficient number of users of an API, all observable behaviors of your system will be depended on by somebody, regardless of what you promise in the contract.

Design implications:
- **Be intentional about what you expose** — every observable behavior is a potential commitment
- **Don't leak implementation details**
- **Plan for deprecation at design time**

### 1. Contract First

Define the interface before implementing it.

### 2. Consistent Error Semantics

Pick one error strategy and use it everywhere:

```typescript
// This project uses ApiResponse<T> shape — ALWAYS follow it:
interface ApiResponse<T> {
  success: boolean;
  code: string;
  message: string;
  data: T;
  trace_id: string;
}

// Error response
interface APIError {
  success: false;
  code: string;        // Machine-readable: "VALIDATION_ERROR"
  message: string;     // Human-readable
  data: null;
  trace_id: string;
}

// HTTP status codes
// 400 → Client sent invalid data
// 401 → Not authenticated
// 403 → Authenticated but not authorized
// 404 → Resource not found
// 422 → Validation failed
// 500 → Server error (never expose internal details)
```

### 3. Validate at Boundaries

```typescript
import { z } from 'zod';

const CreateTaskSchema = z.object({
  title: z.string().min(1).max(200).trim(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
});

app.post('/api/tasks', async (req, res) => {
  const result = CreateTaskSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(422).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Invalid input',
      data: null,
      trace_id: req.headers['x-trace-id'],
    });
  }
});
```

### 4. Prefer Addition Over Modification

Extend interfaces without breaking existing consumers:

```typescript
// Good: Add optional fields
interface CreateTaskInput {
  title: string;
  description?: string;
  priority?: 'low' | 'medium' | 'high';  // Added later, optional
}

// Bad: Change existing field types or remove fields
```

### 5. Predictable Naming

| Pattern | Convention | Example |
|---------|-----------|---------| 
| REST endpoints | Plural nouns, no verbs | `GET /api/tasks`, `POST /api/tasks` |
| Query params | camelCase | `?sortBy=createdAt&pageSize=20` |
| Response fields | camelCase | `{ createdAt, updatedAt }` |
| Boolean fields | is/has/can prefix | `isComplete`, `hasAttachments` |

## REST API Patterns

### Resource Design

```
GET    /api/tasks              → List tasks
POST   /api/tasks              → Create a task
GET    /api/tasks/:id          → Get a single task
PATCH  /api/tasks/:id          → Update a task (partial)
DELETE /api/tasks/:id          → Delete a task
```

### Pagination

```typescript
// Request
GET /api/tasks?page=1&pageSize=20&sortBy=createdAt&sortOrder=desc

// Response
{
  "data": [...],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "totalItems": 142,
    "totalPages": 8
  }
}
```

## This Project's API Rules

- Kong verifies JWT and injects `x-user-id` and `x-user-role`
- Internal APIs under `/internal/*` must require `x-internal-secret`
- Services must not access another service's database directly
- **ALL responses must use `ApiResponse<T>` shape**

## Verification

- [ ] Every endpoint has typed input and output schemas
- [ ] Error responses follow `ApiResponse<T>` format
- [ ] Validation happens at system boundaries
- [ ] List endpoints have pagination
- [ ] No verbs in REST URLs
