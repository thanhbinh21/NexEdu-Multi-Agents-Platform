'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ArrowLeft, BookOpen, Clock3, Lock, Loader2, Target } from 'lucide-react';
import { getGoalLearningPackAction, getPublicGoalLearningPackAction, type GoalLearningPackDto } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { ContributionProvenance } from '@/components/learning/lesson/contribution-provenance';
import { LearningPathCatalogDetail } from '@/components/learning/learning-path-catalog-detail';
import { PublicPageShell } from '@/components/shared/public-page';
import { normalizeReturnIntent, withNestedReturnIntent } from '@/lib/return-intent';

function coverageLabel(pack: GoalLearningPackDto): string {
  if (pack.coverage?.support === 'SUPPORTED_LIVE') return `Được NEXEDU hỗ trợ trong phạm vi đã công bố · bản ${pack.version}`;
  if (pack.coverage?.support === 'EXPLORATION') return `Khám phá · bản ${pack.version}`;
  return `Chưa có nhãn hỗ trợ · bản ${pack.version}`;
}

export default function LearningPackPage() {
  const params = useParams<{ packKey: string }>();
  const searchParams = useSearchParams();
  const catalogVersions = searchParams.getAll('catalogVersion');
  if (catalogVersions.length > 0) {
    const rawVersion = catalogVersions[0];
    const version = catalogVersions.length === 1 && searchParams.getAll('versionId').length === 0 && rawVersion && /^\d{1,8}$/.test(rawVersion) && Number(rawVersion) > 0 ? Number(rawVersion) : null;
    return <LearningPathCatalogDetail pathKey={String(params.packKey || '')} requestedVersion={version} returnTo={searchParams.get('returnTo')} />;
  }
  return <LegacyLearningPackPage />;
}

function LegacyLearningPackPage() {
  const params = useParams<{ packKey: string }>();
  const searchParams = useSearchParams();
  const packKey = String(params.packKey || '');
  const origin = normalizeReturnIntent(searchParams.get('returnTo'));
  const requestedVersions = searchParams.getAll('versionId');
  const versionId = requestedVersions[0];
  const invalidVersion = requestedVersions.length > 1 || (versionId !== undefined && !/^[A-Za-z0-9:_-]{1,160}$/.test(versionId));
  const [pack, setPack] = useState<GoalLearningPackDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      await Promise.resolve();
      if (!active) return;
      setPack(null);
      setError(null);
      if (invalidVersion) { setError('Phiên bản gói không hợp lệ.'); return; }
      try {
        const authenticated = await getGoalLearningPackAction(packKey, versionId);
        if (!active) return;
        if (authenticated.success && authenticated.data) {
          setPack(authenticated.data);
          return;
        }
        if (authenticated.code !== 401 && authenticated.code !== 403) {
          setError(authenticated.message || 'Không thể tải gói kiến thức.');
          return;
        }
        const publicResult = await getPublicGoalLearningPackAction(packKey, versionId);
        if (!active) return;
        if (publicResult.success && publicResult.data) setPack(publicResult.data);
        else setError(publicResult.message || 'Không thể tải gói kiến thức.');
      } catch {
        if (active) setError('Dịch vụ gói kiến thức hiện không khả dụng.');
      }
    })();
    return () => { active = false; };
  }, [packKey, versionId, invalidVersion, retryKey]);

  if (error) return <PackState message={error} onRetry={() => setRetryKey((value) => value + 1)} returnTo={origin} />;
  if (!pack) return <PackState loading returnTo={origin} />;

  const outcomeLabels = pack.outcomes?.map((outcome) => outcome.label).filter(Boolean) ?? [];
  const hasOutcomes = outcomeLabels.length > 0;
  const displayedClaims = hasOutcomes ? outcomeLabels : pack.units.map((unit) => unit.summary).filter(Boolean);
  const claimsTitle = hasOutcomes ? 'Kết quả được mô tả trong phạm vi gói' : 'Nội dung và phạm vi kiến thức';
  const unitTitles = new Map(pack.units.map((unit) => [unit.key, unit.title]));
  const catalogHref = withNestedReturnIntent('/learning-packs', origin);
  const packHref = withNestedReturnIntent(`/learning-packs/${encodeURIComponent(pack.key)}?versionId=${encodeURIComponent(pack.versionId)}`, origin);

  return (
    <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <Link href={catalogHref} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"><ArrowLeft className="size-4" /> {origin ? 'Quay lại nhu cầu trước' : 'Gói kiến thức'}</Link>
        <header className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary"><Target className="size-4" /> {pack.contributionMetadata ? 'Nội dung Creator' : 'Nội dung kiến thức'} · bản {pack.version}</div>
          <p className="mt-3 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{coverageLabel(pack)}</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{pack.title}</h1>
          {pack.status === 'WITHDRAWN' && <div role="status" className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">Phiên bản này đã được rút khỏi phục vụ.</p>
            <p className="mt-1">{pack.notice}</p>
            {pack.replacementVersionId && <Link href={withNestedReturnIntent(`/learning-packs/${encodeURIComponent(pack.key)}?versionId=${encodeURIComponent(pack.replacementVersionId)}`, origin)} className="mt-2 inline-flex font-semibold underline">Xem phiên bản thay thế · cần xác nhận riêng</Link>}
          </div>}
          {pack.status === 'RETIRED' && <p role="status" className="mt-4 text-sm text-slate-600">Bản đã được thay thế. Lịch sử giữ phiên bản này; mở bản mới không tự chuyển mục tiêu hoặc bằng chứng.</p>}
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">{pack.description || 'Nội dung kiến thức theo phạm vi và phiên bản đã phát hành.'}</p>
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{claimsTitle}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {displayedClaims.length > 0 ? (
                  displayedClaims.map((claim) => <li key={claim}>{claim}</li>)
                ) : (
                  <li>Nội dung tham khảo và đọc hiểu.</li>
                )}
              </ul>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Nên biết trước</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{pack.prerequisites.length ? pack.prerequisites.map((item) => <li key={item}>{item}</li>) : <li>Không yêu cầu thêm.</li>}</ul></div>
          </div>
        </header>
        {pack.status !== 'WITHDRAWN' && pack.contributionMetadata && <ContributionProvenance metadata={pack.contributionMetadata} review={pack.contributionReview} version={pack.version} versionId={pack.versionId} returnTo={packHref} />}
        <section aria-labelledby="learning-units-title" className="space-y-3">
          <div className="flex items-center gap-2"><BookOpen className="size-5 text-primary" /><h2 id="learning-units-title" className="text-xl font-bold text-slate-900">Các mô-đun kiến thức</h2></div>
          {pack.units.map((unit) => {
            const access = unit.courseId
              ? (unit.access ?? 'ENROLLMENT_REQUIRED')
              : 'AVAILABLE';
            const isGated = access !== 'AVAILABLE';
            const prerequisiteTitles = (unit.prerequisiteKeys ?? []).flatMap((key) => {
              const title = unitTitles.get(key);
              return title ? [title] : [];
            });
            const prerequisiteText = prerequisiteTitles.length > 0 ? `Học trước: ${prerequisiteTitles.join(', ')}` : null;
            if (isGated) {
              return (
                <div key={unit.id} className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm opacity-80">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-primary">Mô-đun {unit.order + 1}</p>
                      <h3 className="mt-1 text-lg font-bold text-slate-900">{unit.title}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-700">
                        <Lock className="size-3" /> {access === 'UNAVAILABLE' ? 'Quyền truy cập đang gián đoạn' : 'Cần ghi danh đúng phiên bản'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600"><Clock3 className="size-3.5" /> {unit.estimatedMinutes} phút</span>
                    </div>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{unit.summary}</p>
                  {prerequisiteText && <p className="mt-3 text-xs leading-5 text-slate-500">{prerequisiteText}</p>}
                  {access === 'ENROLLMENT_REQUIRED' && unit.courseId && <Link href={withNestedReturnIntent(`/courses/${encodeURIComponent(unit.courseId)}`, packHref)} className="mt-3 inline-flex text-sm font-semibold text-primary hover:underline">Xem khóa học và điều kiện ghi danh</Link>}
                  {access === 'UNAVAILABLE' && <p role="status" className="mt-3 text-xs leading-5 text-amber-800">Nội dung hiện không khả dụng; gói không tự đổi sang phiên bản khác.</p>}
                </div>
              );
            }
            return (
                <Link key={unit.id} href={withNestedReturnIntent(`/learn/unit/${encodeURIComponent(unit.id)}`, packHref)} className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-primary">Mô-đun {unit.order + 1}</p><h3 className="mt-1 text-lg font-bold text-slate-900">{unit.title}</h3></div><span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600"><Clock3 className="size-3.5" /> {unit.estimatedMinutes} phút</span></div>
                <p className="mt-2 text-sm leading-6 text-slate-600">{unit.summary}</p>
                {prerequisiteText && <p className="mt-3 text-xs leading-5 text-slate-500">{prerequisiteText}</p>}
              </Link>
            );
          })}
        </section>
      </div>
    </PublicPageShell>
  );
}

function PackState({ loading, message, onRetry, returnTo }: { loading?: boolean; message?: string; onRetry?: () => void; returnTo?: string | null }) {
  return <PublicPageShell mainClassName="flex flex-1 items-center justify-center py-8 text-center">{loading ? <div role="status" className="flex items-center gap-2 text-sm font-semibold text-slate-600"><Loader2 className="size-5 animate-spin" /> Đang tải gói kiến thức...</div> : <div role="alert"><p className="text-sm font-semibold text-rose-700">{message}</p><Button type="button" variant="outline" className="mt-4" onClick={onRetry}>Thử tải lại</Button><Button asChild variant="outline" className="ml-2 mt-4"><Link href={withNestedReturnIntent('/learning-packs', returnTo)}>Xem gói kiến thức</Link></Button></div>}</PublicPageShell>;
}
