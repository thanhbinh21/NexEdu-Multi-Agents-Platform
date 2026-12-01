# NexEdu — Frontend Architecture & Organization Standards

## 1. App Router & Folder Structure (`apps/web-client/src`)

- `app/(public)/`: Guest & public discovery routes (`/`, `/roadmaps`, `/creator-content`, `/creators`, `/courses/[slug]`). Uses `PublicPageShell` + `PublicPageHeader`.
- `app/(auth)/`: Authentication routes (`/login`, `/register`, `/forgot-password`, `/reset-password`).
- `app/(learning)/`: Authenticated Learner workspace (`/dashboard/*`, `/learn/*`, `/my-roadmaps/*`, `/research/*`). Uses `LearnerWorkspaceShell`.
- `app/(creator)/creator/(workspace)/studio/`: Authenticated Creator Studio (`/creator/studio/*`). Protected by `CreatorLayout` + Auth `CreatorCredential` check.
- `app/(admin)/admin/`: Authenticated Admin workspace (`/admin/*`). Protected by `AdminLayout` (`getServerAdminSession` + `AdminSessionRefreshGate`) + `AdminShell`.
- `app/actions/`: Next.js Server Actions grouped by domain (`auth.ts`, `learning.ts`, `payment.ts`, `admin/*`, `instructor/*`). Every action goes through Kong (`GATEWAY_URL`) via `callApi` / `protectedAuthRequest`.
- `components/`: Domain-organized UI components (`ui/`, `shared/`, `layout/`, `admin/`, `creator-content/`, `creator-directory/`, `discovery/`, `auth/`, `roadmap/`, `learning/`).
- `hooks/`: Shared client hooks (`use-hydrated.ts`, `use-reduced-motion.ts`).
- `lib/`: Pure utilities, Zod schemas (`lib/schemas/`), Redux store (`lib/redux/`), auth helpers (`lib/auth/`), and server BFF utilities (`lib/server/`).

## 2. Component Reuse Hierarchy

1. **Existing NexEdu UI primitives** (`components/ui/*`, `components/shared/public-page.tsx`, `components/admin/admin-primitives.tsx`).
2. **shadcn/ui** components adapted to NexEdu's light blue-glass tokens (`globals.css`).
3. **Composition** of existing primitives before creating new custom components.
4. **Custom components** only for a demonstrated domain gap.

All surfaces must use `EmptyState`/`ErrorState`/`LoadingState`, `PublicState`, or `AdminDataState` consistently, with safe Vietnamese error messages (no raw backend/provider errors).

## 3. State Ownership

- **Redux (`lib/redux/store.ts`)**: Reserved strictly for global client auth session state (`authSlice`: `user`, `isAuthenticated`, `isLoading`, `sessionRevision`, `accessTokenExpiresAt`, `authGeneration`). Never store server data, lists, or local UI/form state in Redux. Never store plaintext credentials or tokens in Redux or `localStorage`.
- **URL `searchParams`**: Source of truth for public discovery filters, search queries, sorting, and pagination (`/creator-content`, `/creators`, `/roadmaps`).
- **Local React state / Context**: Component-scoped UI state, form state (`react-hook-form` + Zod), and bounded draft contexts (`RoadmapDraftProvider`).

## 4. Data Fetching, Caching & Performance Conventions

- **Server Components by default**: Fetch initial public and workspace reads on the server via Server Actions / `callApi` so HTML arrives ready and client bundle size stays minimal.
- **No global polling on idle or hidden tabs**: Background indicators (`FloatingResearchIndicator`, `NotificationBell`) must gate initial fetches on active hints and pause polling when `document.visibilityState === 'hidden'`.
- **Bundle hygiene**: Keep `experimental.optimizePackageImports` enabled in `next.config.ts` (`lucide-react`, `date-fns`). Avoid heavy animation or utility packages when native CSS or a small hook suffices.
- **Development vs Built**: Measure production-representative performance (`TTFB`, bundle size, hydration requests) on `next build && next start`, not `next dev` alone.
