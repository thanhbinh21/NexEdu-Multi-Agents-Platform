import { Skeleton } from '@/components/ui/empty-state';

export default function InstructorProfileLoading() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Đang tải hồ sơ Creator">
      <div className="flex flex-col gap-2 py-5">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2.3fr)_minmax(260px,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="glass-panel flex flex-col gap-4 rounded-2xl border-white/80 p-4">
            <Skeleton className="h-9 w-48 max-w-full" />
            <Skeleton className="size-20 rounded-full" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <div className="glass-panel flex flex-col gap-4 rounded-2xl border-white/80 p-4">
            <Skeleton className="h-9 w-48 max-w-full" />
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-12 w-full" />
              ))}
            </div>
          </div>
        </div>
        <div className="glass-panel flex min-w-0 flex-col gap-4 rounded-2xl border-white/80 p-4">
          <Skeleton className="h-9 w-44 max-w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="mx-auto size-20 rounded-full" />
          <Skeleton className="mx-auto h-5 w-40 max-w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      </div>
    </div>
  );
}
