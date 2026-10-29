---
name: nexedu-ui-system
description: "Use when building, modifying, styling, or reviewing user interfaces in NexEdu (apps/web-client). Ensures compliance with NexEdu's light blue-glass design system, AppShell layout, semantic tokens, role-based navigation (Student/Instructor/Admin), and existing component contracts (Button, ConfirmDialog, EmptyState, Form with Zod schemas, DataTables). Use for page layouts, modal dialogs, loading/error states, and responsive UI."
---

# NexEdu UI system

Read root `AGENTS.md` and the affected route/component first. Paths below are relative to repo root. Use global Impeccable, frontend-design-review and web-design-guidelines for the design/accessibility work relevant to the task; this skill supplies NexEdu context. Use shadcn for component foundation and vercel-react-best-practices for React/Next.js implementation. Verify changed journeys through Playwright MCP; use Chrome DevTools MCP for deeper console/network/runtime inspection.

## Source-derived identity

- `apps/web-client/src/app/globals.css`: light-only blue glass identity; semantic HSL tokens, primary `221 83% 53%`, neutral foreground, success/warning/info/destructive. Preserve token meanings and existing `@theme inline`; do not install a preset or replace the stylesheet. Existing background gradients are shell identity, not permission to decorate every block.
- Typography uses Segoe UI/Noto Sans/Arial and Cascadia Mono fallbacks. Reuse `text-display`, `text-h1/h2/h3`, body/caption and workspace title styles by context; `PageHeader` already owns page heading scale. Keep Vietnamese copy and meaningful heading order.
- Radius scale is 6/8/12/16/20px plus full. Existing Button defaults to rounded-xl, smaller actions rounded-lg. Reuse variants; large radii and glass/elevated shadows belong to existing surfaces, not every item.
- `apps/web-client/src/components/layout/AppShell.tsx` owns public/workspace shells. Public width is max-w-7xl with px-4/md:px-8; workspace max is 1280px (tight 1120px), padding 24px then 32px at 768px, content space-y-6. Reuse PageHeader/SectionHeader slots, breadcrumb/actions and existing navbar/footer. Read actual route layout before inserting a second shell.
- `apps/web-client/src/components/shared/shared-navbar.tsx`, `apps/web-client/src/components/dashboard/dashboard-nav.tsx`, `apps/web-client/src/app/dashboard/layout.tsx` and instructor/admin layouts own navigation and role handling. Preserve mobile menu behavior, active routes, return intent and same-ID learning/Creator continuity. Read `tasks/audits/next-stage/M3-continuous-learning-journey-and-grounded-personalization.md` for current product claims.

## Reuse and contracts

All component paths are under `apps/web-client/src`. Prefer existing NexEdu component, suitable shadcn component, composition/customization, then new custom component only for a demonstrated gap. Search consumers before changing public props.

- `components/ui/button.tsx`: Button supports `loading`; IconButton requires aria-label; LinkButton is navigation. One clear primary action, outline/secondary/ghost for subordinate actions, destructive for destructive operations. Do not nest interactive controls.
- `components/ui/form.tsx`: React Hook Form FormField/FormItem/FormLabel/FormControl/FormDescription/FormMessage; schemas in `lib/schemas`, Zod already installed. Preserve associated labels, inline validation, aria-invalid/describedby, pending/disabled behavior and input on failure. Do not add upstream Field/InputGroup simply to satisfy a newer example.
- `components/ui/empty-state.tsx` exports EmptyState, ErrorState, LoadingState and Skeleton; `components/shared/empty-state.tsx` re-exports the same API. Use meaningful next action/retry, distinguish empty from failure, and preserve partial content. `status-message.tsx`, `toast.tsx`, `lib/ui-notification.ts` handle feedback; no unsolicited Sonner migration.
- Reuse table/list/card, tabs, pagination and status-badge exports. Tables suit comparisons and operational records; lists suit sequential work; cards suit independently actionable resources. Avoid every-block cards, repeated dashboard grids, redundant pills/badges, decorative heroes and excessive shadows.
- `components/ui/dialog.tsx` is a custom portal API, not stock Radix Dialog. ConfirmDialog uses isOpen/onClose/onConfirm, pending protection and optional reason. Sheet/select/tabs may also differ upstream. Inspect implementations; verify accessible naming, focus trap/restore, Escape, keyboard navigation and busy behavior rather than assuming primitives provide them. Current Dialog alone does not prove focus management or title association.

ConfirmDialog currently closes when onConfirm resolves; an action returning `{success:false}` does not automatically keep it open. Adapt error handling deliberately and verify failure retention. Reuse does not excuse an accessibility/behavior defect in the affected flow.

## shadcn compatibility and verification

Run `pnpm dlx shadcn@latest info --json` with cwd `apps/web-client`. Source: components.json (new-york, RSC/TSX, Radix foundation, Lucide), Next.js 16/React 19, pnpm workspace, Tailwind 4 CSS-first, `@/*` resolves src. Read [project context](references/project-context.md) when installing or updating components. Codex does not automatically execute upstream shell interpolation; explicitly run info. Upstream composition examples are adapted to NexEdu contracts; do not overwrite customized components or migrate base/theme during unrelated work.

Verify desktop and narrow viewport, loading/empty/error/success, long Vietnamese text, form keyboard/focus and recovery through real UI/API. Check contrast on translucent surfaces and reduced motion. Existing visual patterns are evidence of identity, not proof of accessibility. Report observed behavior and remaining limitations; screenshots or mocked responses alone do not prove a flow.

Mandatory: apply the canonical **Global User-Facing Error & Information Disclosure Policy** in root `AGENTS.md` for implementation and review, including UI states, raw API/provider errors and logs. Do not duplicate the policy.
