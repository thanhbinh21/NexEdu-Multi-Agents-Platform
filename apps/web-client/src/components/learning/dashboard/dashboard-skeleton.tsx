'use client';

export function DashboardSkeleton() {
  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2.5">
          <div className="skeleton-shimmer h-3 w-32 rounded-md" />
          <div className="skeleton-shimmer h-8 w-64 max-w-full rounded-xl" />
          <div className="skeleton-shimmer h-4 w-96 max-w-full rounded-lg" />
        </div>
        <div className="flex gap-2">
          <div className="skeleton-shimmer h-10 w-36 rounded-xl" />
          <div className="skeleton-shimmer h-10 w-40 rounded-xl" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="glass-panel rounded-2xl border-white/60 p-4">
            <div className="flex items-start gap-3">
              <div className="skeleton-shimmer size-10 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="skeleton-shimmer h-4 w-32 rounded-md" />
                <div className="skeleton-shimmer h-3 w-full rounded-md" />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="glass-panel rounded-2xl border-white/60 p-5 space-y-4">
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
    </div>
  );
}

export function MyCoursesGridSkeleton() {
  return (
    <div className="space-y-6 animate-fade-up">
      {/* Filter bar skeleton */}
      <div className="flex flex-wrap items-center gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="skeleton-shimmer h-9 w-24 rounded-full" />
        ))}
        <div className="ml-auto skeleton-shimmer h-9 w-36 rounded-lg" />
      </div>

      {/* Course grid skeleton */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="glass-panel rounded-2xl overflow-hidden">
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
              <div className="skeleton-shimmer h-10 w-full rounded-xl mt-2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
