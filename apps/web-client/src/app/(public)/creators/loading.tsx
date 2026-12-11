import { PublicPageShell } from '@/components/shared/public-page';

export default function CreatorsLoading() {
  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="flex flex-col gap-6 py-6 md:py-8">
      <div role="status" aria-label="Đang tải danh sách Creator" className="flex flex-col gap-6">
        <section aria-hidden="true" className="glass-panel flex min-h-60 animate-pulse flex-col justify-center gap-4 rounded-3xl border-white/75 p-7">
          <div className="h-3 w-20 rounded bg-primary/10" />
          <div className="h-9 w-64 max-w-full rounded-lg bg-primary/15" />
          <div className="h-4 w-96 max-w-full rounded bg-muted" />
          <div className="mt-2 h-11 w-full max-w-lg rounded-full bg-white/70" />
        </section>
        <div aria-hidden="true" className="grid items-start gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
          <div className="glass-panel hidden h-96 animate-pulse rounded-2xl border-white/75 p-4 lg:block">
            <div className="h-5 w-24 rounded bg-primary/10" />
            {Array.from({ length: 7 }, (_, index) => <div key={index} className="mt-5 h-3 rounded bg-muted" />)}
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="h-9 animate-pulse rounded-xl bg-white/60" />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 12 }, (_, index) => (
                <div key={index} className="glass-panel flex min-h-64 animate-pulse flex-col gap-3 rounded-2xl border-white/75 p-4">
                  <div className="size-12 rounded-full bg-primary/10" />
                  <div className="h-4 w-3/4 rounded bg-muted" />
                  <div className="h-3 w-1/2 rounded bg-muted" />
                  <div className="h-10 rounded bg-muted/70" />
                  <div className="mt-auto h-8 rounded-xl bg-primary/10" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </PublicPageShell>
  );
}
