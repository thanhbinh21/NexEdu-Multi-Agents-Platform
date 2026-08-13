---
name: frontend-ui-engineering
description: Guides frontend UI development. Use when building React/Next.js components, implementing UI features, working on responsive design, accessibility, or optimizing frontend performance. Triggered automatically for frontend and Next.js work.
---

# Frontend UI Engineering

## Overview

Build accessible, performant, and maintainable frontend interfaces. The best UI code is invisible to the user — it just works, loads fast, and responds immediately.

## When to Use

- Building React or Next.js components
- Implementing responsive layouts
- Adding animations or transitions
- Working on accessibility compliance
- Optimizing frontend performance

## Component Design Principles

### 1. Single Responsibility

Each component does one thing:

```tsx
// BAD: One component does too much
function TaskPage({ taskId }) {
  // Fetches data, handles errors, renders everything
}

// GOOD: Concerns separated
function TaskPage({ taskId }) {
  return <TaskDetail taskId={taskId} />;
}

function TaskDetail({ taskId }) {
  const { task, isLoading, error } = useTask(taskId);
  if (isLoading) return <Skeleton />;
  if (error) return <ErrorState error={error} />;
  return <TaskView task={task} />;
}
```

### 2. Composition over Prop-Drilling

```tsx
// BAD: Prop drilling
<TaskList tasks={tasks} onEdit={handleEdit} onDelete={handleDelete} userId={userId} />

// GOOD: Composition with context or compound components
<TaskContext.Provider value={{ onEdit, onDelete, userId }}>
  <TaskList tasks={tasks} />
</TaskContext.Provider>
```

### 3. Controlled State

```tsx
// Prefer lifting state to the appropriate level
// Not too high (causes unnecessary re-renders)
// Not too low (causes prop drilling)
```

## Next.js Patterns (App Router)

```tsx
// Server Component (default — no 'use client')
// Fetch data server-side, no client JS for this component
async function TaskList({ userId }: { userId: string }) {
  const tasks = await getTasks(userId);
  return (
    <ul>
      {tasks.map(task => (
        <li key={task.id}>{task.title}</li>
      ))}
    </ul>
  );
}

// Client Component — only when needed
'use client';
import { useState } from 'react';

function TaskFilter() {
  const [filter, setFilter] = useState('all');
  return <select onChange={e => setFilter(e.target.value)}>...</select>;
}
```

**Use Server Components by default** — only add `'use client'` when you need:
- `useState` or `useReducer`
- `useEffect` or lifecycle hooks
- Browser APIs (window, document)
- Event handlers that need client-side state

## Accessibility Checklist

Every interactive component must:

- [ ] Be keyboard navigable (Tab, Enter, Escape, Arrow keys where appropriate)
- [ ] Have appropriate ARIA labels if visual context is unclear
- [ ] Meet color contrast requirements (4.5:1 for text, 3:1 for UI components)
- [ ] Show visible focus indicators
- [ ] Have associated labels for all form inputs
- [ ] Use semantic HTML elements (`<button>`, `<nav>`, `<main>`, `<header>`)

```tsx
// BAD: Div as button
<div onClick={handleClick}>Submit</div>

// GOOD: Semantic button
<button type="button" onClick={handleClick}>Submit</button>

// Form with proper labels
<label htmlFor="task-title">Task Title</label>
<input id="task-title" name="title" type="text" required />
```

## Performance Patterns

### Image Optimization (Next.js)

```tsx
import Image from 'next/image';

// GOOD: Next.js Image handles sizing, formats, lazy loading
<Image
  src="/hero.jpg"
  width={1200}
  height={600}
  priority   // Add for LCP image (above the fold)
  alt="Description"
/>
```

### Code Splitting

```tsx
// Dynamic import for heavy, rarely-used components
import dynamic from 'next/dynamic';

const HeavyChart = dynamic(() => import('./HeavyChart'), {
  loading: () => <Skeleton />,
  ssr: false,  // If component uses browser APIs
});
```

### Avoiding Unnecessary Re-renders

```tsx
// Stable references
const DEFAULT_FILTERS = { sortBy: 'date', order: 'desc' };

// Memoize expensive computations
const sortedTasks = useMemo(
  () => tasks.sort(compareByDate),
  [tasks]
);

// Memoize callbacks passed to child components
const handleDelete = useCallback(
  (id: string) => deleteTask(id),
  [deleteTask]
);
```

## Error Handling

Every page needs an error boundary:

```tsx
// app/error.tsx (Next.js App Router)
'use client';

export default function Error({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div role="alert">
      <h2>Something went wrong</h2>
      <button onClick={reset}>Try again</button>
    </div>
  );
}
```

## Loading States

```tsx
// app/loading.tsx (Next.js App Router)
export default function Loading() {
  return <PageSkeleton />;
}

// Skeleton components prevent layout shift
function TaskSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading tasks">
      {[...Array(5)].map((_, i) => (
        <div key={i} className="skeleton-row" />
      ))}
    </div>
  );
}
```

## Red Flags

- `div` or `span` used where semantic HTML would work
- Missing `alt` attributes on images
- Color as the only means of conveying information
- Fixed pixel sizes instead of relative units for text
- Components with more than ~300 lines (extract sub-components)
- `useEffect` used for things that could be computed during render
