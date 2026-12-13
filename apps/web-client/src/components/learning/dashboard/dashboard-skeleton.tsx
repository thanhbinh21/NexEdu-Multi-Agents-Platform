'use client';

export function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 pb-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-3 w-32 rounded-md" />
          <div className="skeleton-shimmer h-7 w-64 max-w-full rounded-lg" />
          <div className="skeleton-shimmer h-4 w-96 max-w-full rounded-md" />
        </div>
        <div className="flex gap-2">
          <div className="skeleton-shimmer h-10 w-36 rounded-xl" />
          <div className="skeleton-shimmer h-10 w-40 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-slate-200/85 bg-white p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="skeleton-shimmer size-10 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <div className="skeleton-shimmer h-4 w-36 rounded-md" />
                    <div className="skeleton-shimmer h-3 w-20 rounded-md" />
                  </div>
                </div>
                <div className="skeleton-shimmer h-9 w-full rounded-xl" />
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-slate-200/85 bg-white p-5 space-y-4">
            <div className="skeleton-shimmer h-5 w-48 rounded-md" />
            <div className="skeleton-shimmer h-20 w-full rounded-xl" />
          </div>
        </div>
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200/85 bg-white p-5 space-y-3">
            <div className="skeleton-shimmer h-4 w-36 rounded-md" />
            <div className="skeleton-shimmer h-14 w-full rounded-xl" />
            <div className="skeleton-shimmer h-14 w-full rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function MyCoursesGridSkeleton() {
  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200/85 bg-white p-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="skeleton-shimmer h-8 w-24 rounded-lg" />
        ))}
        <div className="ml-auto skeleton-shimmer h-9 w-56 rounded-xl" />
      </div>

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-slate-200/85 bg-white overflow-hidden">
            <div className="skeleton-shimmer w-full aspect-video" style={{ borderRadius: 0 }} />
            <div className="p-5 space-y-3">
              <div className="skeleton-shimmer h-4 w-full rounded-md" />
              <div className="skeleton-shimmer h-4 w-2/3 rounded-md" />
              <div className="space-y-2 pt-2">
                <div className="flex justify-between">
                  <div className="skeleton-shimmer h-3 w-24 rounded-md" />
                  <div className="skeleton-shimmer h-3 w-10 rounded-md" />
                </div>
                <div className="skeleton-shimmer h-2 w-full rounded-full" />
              </div>
              <div className="skeleton-shimmer h-9 w-full rounded-xl mt-2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
