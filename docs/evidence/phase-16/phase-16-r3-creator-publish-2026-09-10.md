# Phase 16 R3 — Creator draft to published learner content

**Date:** 2026-09-10  
**Status:** `RUNTIME ACCEPTED — development fixture`  
**Boundary:** Web → Kong → Auth/Course/Learning owner services → Neon development

## Scenario

An approved Creator account used the existing Creator Studio flow for the
development course `Backend Retry, Idempotency và Error Reasoning`:

1. Opened the draft from `/instructor`.
2. Saved course details and a controlled development thumbnail URL.
3. Created a chapter and one free lesson in the curriculum editor.
4. Saved the lesson description through the content editor.
5. Created and published one deterministic knowledge-check assessment.
6. Entered learning outcomes, target learners, prerequisites, workload and
   completion requirements.
7. Used the preview and confirmed the publish dialog.
8. The Creator publish command completed and redirected to the public course.

## Artifact

Playwright MCP snapshot:
`.playwright-mcp/page-2026-09-09T20-04-19-104Z.yml`

The public page rendered:

- course title and Vietnamese description;
- free price and Creator attribution;
- one published chapter and one lesson;
- learner outcome, intended audience, workload, completion and accessibility
  information;
- a public Creator Studio account without an Admin content-approval step.

The Creator account was an already approved development Creator. No direct DB
edit, SQL workaround or API-only publish was used. The attempted presigned
thumbnail upload returned an upstream development-storage error; the Creator
used the newly exposed controlled URL field and the same Course Service publish
validation then succeeded. This is recorded as a storage residual, not hidden as
a successful upload.

## Boundary and residual

- This closes the full-content Creator publish scenario for the development
  acceptance matrix.
- It does not validate payment settlement, payout or human learning outcomes.
- Storage upload reliability remains an operational residual for the owner of the
  media upload path.
- Cross-Creator ownership, pending Creator denial and Admin moderation remain in
  the broader role-isolation matrix.
