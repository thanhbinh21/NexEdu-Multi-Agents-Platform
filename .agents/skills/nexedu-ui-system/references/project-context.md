# shadcn project context

Source paths are relative to repo root. Recheck source and CLI info when dependencies/config change; this is routing context, not a frozen architecture.

| Concern | Authority |
| --- | --- |
| Framework | `apps/web-client/package.json`: Next.js 16.1.4 App Router, React 19.2.3; `src/app/layout.tsx` has Vietnamese lang, session bootstrap, Redux provider, ToastContainer |
| Package manager | Root `package.json` pnpm@8.15.0; `pnpm-workspace.yaml`, `pnpm-lock.yaml`; run CLI inside `apps/web-client` |
| Tailwind | v4, `postcss.config.mjs` uses @tailwindcss/postcss; `src/app/globals.css` has @import tailwindcss and @theme inline; components.json tailwind.config is empty intentionally |
| Registry config | `apps/web-client/components.json`: new-york, rsc/tsx true, CSS variables true, zinc registry base color; actual NexEdu primary is blue from CSS |
| Primitive/icon | CLI infers radix from new-york; source uses selected @radix-ui packages plus custom implementations. iconLibrary lucide matches lucide-react imports; no base migration |
| Aliases | `tsconfig.json` maps @/* to ./src/*; components/ui, components, lib/utils, lib, hooks match components.json aliases |
| Foundation components | `src/components/ui`: alert, badge, breadcrumb, button, card, checkbox, dialog, form, input, label, pagination, popover, scroll-area, select, separator, sheet, switch, table, tabs, textarea, toast |
| NexEdu additions | page-header (PageHeader/SectionHeader), empty-state (EmptyState/ErrorState/LoadingState/Skeleton), status-message, status-badge, metric-card, scroll-reveal; CLI inventory does not list every custom component |

`pnpm dlx shadcn@latest docs button` supplies current registry docs. Read local source and consumers before adapting those examples. Local Button.loading, custom Dialog/ConfirmDialog, existing RHF Form and custom ToastContainer take precedence over generic upstream Spinner/Field/Sonner instructions. Keep official skill unchanged; project rules live here and in AGENTS.md.

Installed official sources (2026-10-03): shadcn-ui/ui `skills/shadcn` at `295a1f114a138f23b5dfee0e0c6812394dfeb90c`; vercel-labs/agent-skills `skills/react-best-practices` at `063bee94c3f4df8453406c830b0a7df0f2860278`. The latter's frontmatter name is `vercel-react-best-practices`; retain upstream name/content.
