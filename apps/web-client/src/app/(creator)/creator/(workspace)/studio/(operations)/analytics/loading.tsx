import { Skeleton } from '@/components/ui/empty-state';

export default function AnalyticsLoading() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Đang tải phân tích thu nhập">
      <span className="sr-only">Đang tải phân tích thu nhập...</span>
      <div className="flex flex-col gap-2 py-1">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="glass-panel flex items-start gap-3 rounded-2xl border-white/80 p-3.5">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-3 w-20 max-w-full" />
              <Skeleton className="h-6 w-24 max-w-full" />
              <Skeleton className="h-3 w-full" />
            </div>
          </div>
        ))}
      </div>
      {['lg:grid-cols-[1.65fr_1fr]', 'lg:grid-cols-[1.05fr_1fr]', 'lg:grid-cols-[1.8fr_1fr]'].map((layout, row) => (
        <div key={layout} className={`grid gap-4 ${layout}`}>
          {[0, 1].map((column) => (
            <div key={column} className="glass-panel flex min-w-0 flex-col gap-3 rounded-2xl border-white/80 p-4">
              <Skeleton className="h-4 w-40 max-w-full" />
              <Skeleton className="h-3 w-64 max-w-full" />
              <Skeleton className={row === 0 ? 'h-48 w-full' : row === 1 ? 'h-28 w-full' : 'h-40 w-full'} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
