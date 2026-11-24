export default function Loading() {
  return (
    <div role="status" aria-label="Đang tải quản lý hỗ trợ" className="min-w-0 space-y-5 pb-2 pt-12 md:pt-0">
      <div className="h-8 w-full max-w-64 animate-pulse rounded-lg bg-card/70" />
      <div className="h-4 w-full max-w-96 animate-pulse rounded-lg bg-card/70" />
      <div className="h-36 w-full animate-pulse rounded-2xl bg-card/70" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((key) => <div key={key} className="h-36 min-w-0 animate-pulse rounded-2xl bg-card/70" />)}</div>
      <div className="h-80 w-full animate-pulse rounded-2xl bg-card/70" />
    </div>
  );
}

