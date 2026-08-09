---
name: frontend-nextjs-workflow
description: Use this for Next.js App Router frontend work including Server Actions, Server Components, Client Components, UI state, forms, accessibility, role-aware UI, and frontend refactors.
---
# Skill: Frontend Next.js Workflow

## 1. Purpose

Use this skill for frontend features, bug fixes, refactors, and UI quality work in the Next.js web client.

## 2. When to Use

Use this skill for Next.js App Router routes, layouts, pages, Server Actions, Server Components, Client Components, forms, navigation, role-based UI, loading states, error states, empty states, and UI refactors.

## 3. Required Inputs

- Target route, page, component, or user flow.
- Desired user behavior and acceptance criteria.
- Existing design system or nearby screens to match.
- Auth or role requirements if relevant.
- Data mutation and cache revalidation expectations if relevant.

## 4. Enterprise Rules

- Repository source code is the source of truth. Before modifying anything, inspect the target files, package.json, framework setup, route registration, Prisma schema, env examples, and relevant tests. If any `.agents` guidance conflicts with source code, follow the source code and report the mismatch.
- Inspect current route structure, nearby components, shared UI primitives, actions, hooks, and tests before editing.
- Produce a short plan before modifying files.
- Keep changes minimal and scoped.
- Preserve existing contracts unless the user explicitly asks to change them.
- Use Next.js App Router conventions.
- Keep Server Components as the default. Use small Client Components only for local interactivity, browser APIs, or hooks.
- Do not move server-only logic into Client Components.
- Do not expose tokens, real secrets, internal service URLs, or service-to-service endpoints to the browser.
- API calls should go through Gateway-facing Server Actions or existing API utilities.
- Preserve existing route structure unless the user requests a route change.
- Keep UI text consistent with existing language, tone, and product vocabulary.
- Prefer existing Shadcn UI components and local shared components.
- Never print or modify real secrets. Use `.env.example`, docs, or config schemas instead of real `.env`.
- Report changed files.
- Report validation commands run and their results.
- If unable to run validation, explain why and provide manual validation steps.

## 5. Procedure

1. Inspect the target route segment, layout, page, related components, Server Actions, API utilities, and design tokens or shared styles.
2. Identify whether data should be fetched in a Server Component, Server Action, route handler, or small Client Component.
3. Identify loading, error, empty, disabled, and success states.
4. Check auth-aware navigation and role-based visibility requirements.
5. Produce a short plan, including component reuse and any new component boundaries.
6. Implement scoped changes:
   - Keep Client Components small.
   - Validate forms with the existing validation approach.
   - Use cache revalidation after mutations when existing data can become stale.
   - Avoid hydration risks from unstable server/client values.
7. Validate TypeScript, lint, and focused runtime behavior when possible.
8. Report changed files, commands run, remaining risks, and manual checks.

## 6. Output Format

```md
## Frontend Result

Changed files:

Behavior implemented:

Validation:

Manual checks:

Risks:
```

## 7. Validation Checklist

- TypeScript pass.
- Lint pass.
- No obvious hydration issue.
- Loading, error, and empty states are covered.
- Accessibility basics checked: labels, focus, keyboard behavior, image alt text, and contrast.
- Auth-aware and role-based UI checked if relevant.
- Mutation revalidation checked if data changes.
- No browser exposure of tokens, internal URLs, or server-only secrets.

## 8. Example Invocation

```txt
Use `.agents/skills/frontend-nextjs-workflow/SKILL.md` for `apps/web-client`.
Task: implement loading, error, and empty states for the instructor earnings page. Reuse existing dashboard components and keep API calls in Server Actions.
```

