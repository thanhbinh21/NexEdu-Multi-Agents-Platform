'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, BookOpen, Loader2, Search, Target } from 'lucide-react';
import { getPublicLearningPathCatalogAction } from '@/app/actions/learning';
import type { LearningMode } from '@lms/types';
import type { LearningPathCatalogDto } from '@lms/types';
import { GoalOnboarding } from '@/components/learning/goal-onboarding';
import { PublicPageShell } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { normalizeReturnIntent, withReturnIntent } from '@/lib/return-intent';
import { catalogPathHref, learningPathCoverageLabel } from '@/lib/learning-path-catalog-ui';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';

function isLearningMode(value: string | null): value is LearningMode {
  return value === 'KNOWLEDGE' || value === 'INTERVIEW';
}

function isTaxonomyKey(value: string | null): value is string {
  return Boolean(value && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value));
}

function isFocusValue(value: string | null): boolean {
  const focusValue = value?.trim() ?? '';
  return focusValue.length > 0 && focusValue.length <= 300 && !/[\u0000-\u001f\u007f]/.test(focusValue);
}

function readableTerm(value: string): string {
  const known: Record<string, string> = {
    java: 'Java', 'web-frontend': 'Web / Frontend', 'web-apis': 'Web API', http: 'HTTP',
    sql: 'SQL', 'system-design': 'Thiết kế hệ thống', 'java-backend': 'Backend Java',
  };
  return known[value] ?? value.replace(/[-_]+/g, ' ').replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase('vi-VN'));
}

export default function LearningPacksPage() {
  const searchParams = useSearchParams();
  const user = useAppSelector((state) => state.auth.user);
  const mounted = useHydrated();
  const hydratedUserId = mounted ? user?.id : null;
  const rawOrigin = normalizeReturnIntent(searchParams.get('returnTo'));
  const modeParam = searchParams.get('mode');
  const topicParam = searchParams.get('topic');
  const roleParam = searchParams.get('role');
  const focusParam = searchParams.get('focus');
  const catalogVersionParam = searchParams.get('catalogVersion');
  const focusModuleKeyParam = searchParams.get('focusModuleKey');
  const mode = isLearningMode(modeParam) ? modeParam : '';
  const topic = isTaxonomyKey(topicParam) ? topicParam : '';
  const role = isTaxonomyKey(roleParam) ? roleParam : '';
  const focus = isFocusValue(focusParam) ? focusParam!.trim() : '';
  const catalogVersion = catalogVersionParam && /^[1-9]\d{0,8}$/.test(catalogVersionParam) ? catalogVersionParam : '';
  const focusModuleKey = isTaxonomyKey(focusModuleKeyParam) ? focusModuleKeyParam : '';
  const [paths, setPaths] = useState<LearningPathCatalogDto[] | null>(null);
  const [pathsError, setPathsError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    void getPublicLearningPathCatalogAction().then((result) => {
      if (!active) return;
      if (result.success && result.data) {
        setPaths(result.data);
        setPathsError(null);
      } else {
        setPathsError(result.message || 'Chưa tải được danh sách lộ trình.');
      }
    }).catch(() => { if (active) setPathsError('Dịch vụ lộ trình học hiện không khả dụng.'); });
    return () => { active = false; };
  }, [retryKey]);

  const routeReturnTo = rawOrigin ?? '/learning-packs';
  const currentHref = useMemo(() => {
    const params = new URLSearchParams();
    if (mode) params.set('mode', mode);
    if (topic) params.set('topic', topic);
    if (role) params.set('role', role);
    if (focus) params.set('focus', focus);
    if (catalogVersion) params.set('catalogVersion', catalogVersion);
    if (focusModuleKey) params.set('focusModuleKey', focusModuleKey);
    if (rawOrigin) params.set('returnTo', rawOrigin);
    const query = params.toString();
    return `/learning-packs${query ? `?${query}` : ''}`;
  }, [catalogVersion, focus, focusModuleKey, mode, rawOrigin, role, topic]);
  const supportedPaths = (paths ?? []).filter((path) => path.version.selection?.mode === 'KNOWLEDGE' || path.version.selection?.mode === 'INTERVIEW');
  const modePaths = supportedPaths.filter((path) => path.version.status === 'PUBLISHED' && (!mode || path.version.selection?.mode === mode));
  const topicOptions = [...new Set(modePaths.flatMap((path) => path.version.selection?.topicKey ? [path.version.selection.topicKey] : []))].sort();
  const roleOptions = [...new Set(modePaths.flatMap((path) => path.version.selection?.roleKey ? [path.version.selection.roleKey] : []))].sort();
  const visiblePaths = supportedPaths.filter((path) => {
    const metadata = path.version.selection;
    if (mode && metadata?.mode !== mode) return false;
    if (topic && metadata?.topicKey !== topic) return false;
    if (role && metadata?.roleKey !== role) return false;
    return path.version.status === 'PUBLISHED';
  });
  const selectionContext = hydratedUserId ? <GoalOnboarding
    key={hydratedUserId}
    userId={hydratedUserId}
    catalogPaths={paths ?? undefined}
    returnTo={routeReturnTo}
    initialCatalogSelection={(() => {
      const versionNumber = catalogVersion;
      const matches = versionNumber && /^[1-9]\d{0,8}$/.test(versionNumber)
        ? visiblePaths.filter((candidate) => candidate.version.version === Number(versionNumber))
        : [];
      const path = matches.length === 1 ? matches[0] : undefined;
      const metadata = path?.version.selection;
      return path && metadata?.mode ? {
        catalogVersionId: path.version.id,
        mode: metadata.mode,
        ...(metadata.topicKey ? { topicKey: metadata.topicKey } : {}),
        ...(metadata.roleKey ? { roleKey: metadata.roleKey } : {}),
        ...(focus ? { focus } : {}),
        ...(focusModuleKey ? { focusModuleKey } : {}),
      } : undefined;
    })()}
  /> : null;

  return (
    <PublicPageShell mainClassName="space-y-8 py-8 md:py-10">
      <div className="space-y-8">
        <Link href={rawOrigin || '/'} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"><ArrowLeft className="size-4" /> {rawOrigin ? 'Quay lại nhu cầu trước' : 'Trang chủ'}</Link>
        <header className="max-w-4xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">NEXEDU Learning</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Lộ trình học</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">Chọn học và ôn kiến thức hoặc luyện phỏng vấn theo chủ đề hay vai trò. Nội dung nền miễn phí; khóa học của Creator là lựa chọn học sâu riêng.</p>
        </header>

        <form action="/learning-packs" method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          {rawOrigin && <input type="hidden" name="returnTo" value={rawOrigin} />}
          <div className="min-w-44 space-y-2"><label htmlFor="learning-mode" className="block text-sm font-semibold text-slate-700">Cách học</label><select id="learning-mode" name="mode" defaultValue={mode} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="">Mọi cách học</option><option value="KNOWLEDGE">Học và ôn kiến thức</option><option value="INTERVIEW">Luyện phỏng vấn</option></select></div>
          {mode === 'INTERVIEW' ? <CatalogTaxonomySelect key={`${mode}:${role}`} id="learning-role" name="role" label="Vai trò" value={role} emptyLabel="Mọi vai trò" options={roleOptions} /> : <CatalogTaxonomySelect key={`${mode}:${topic}`} id="learning-topic" name="topic" label="Chủ đề" value={topic} emptyLabel="Mọi chủ đề" options={topicOptions} />}
          <div className="min-w-44 space-y-2"><label htmlFor="learning-focus" className="block text-sm font-semibold text-slate-700">Trọng tâm (không bắt buộc)</label><input id="learning-focus" name="focus" defaultValue={focus} maxLength={300} placeholder="Ví dụ: xử lý retry an toàn trong API" className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></div>
          <Button type="submit" variant="outline">Lọc lộ trình</Button>
          {(mode || topic || role || focus) && <Button asChild variant="ghost"><Link href={rawOrigin ? `/learning-packs?returnTo=${encodeURIComponent(rawOrigin)}` : '/learning-packs'}>Xóa bộ lọc</Link></Button>}
        </form>

        {hydratedUserId ? selectionContext : <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/[0.04] p-5">
          <div><p className="font-semibold text-slate-900">Lưu và tiếp tục lộ trình của bạn</p><p className="mt-1 text-sm text-slate-600">Đăng nhập để lưu lựa chọn, theo dõi tự luyện và tiếp tục phiên bản đã chọn.</p></div>
          <Button asChild><Link href={withReturnIntent('/login', currentHref)}>Đăng nhập để lưu lộ trình</Link></Button>
        </div>}

        <section aria-labelledby="learning-paths-title" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="learning-paths-title" className="text-xl font-bold text-slate-900">Khám phá lộ trình đã phát hành</h2>
              <p className="mt-1 text-sm text-slate-600">Mỗi lộ trình mở đúng phiên bản và nội dung nền được liên kết.</p>
            </div>
            {rawOrigin && <Button asChild variant="outline"><Link href={rawOrigin}>Quay lại kết quả trước</Link></Button>}
          </div>
          {paths === null && !pathsError ? <ListState loading label="lộ trình học" /> : pathsError ? <ListState message={pathsError} onRetry={() => setRetryKey((value) => value + 1)} /> : visiblePaths.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-7 text-sm text-slate-600">{supportedPaths.length === 0 ? 'Chưa có lộ trình được phát hành.' : 'Chưa có lộ trình phù hợp với bộ lọc hiện tại.'}<div className="mt-3 flex flex-wrap gap-2">{(mode || topic || role || focus) && <Button asChild variant="outline"><Link href="/learning-packs">Xóa bộ lọc</Link></Button>}{!hydratedUserId && <Button asChild><Link href={withReturnIntent('/login', currentHref)}>Đăng nhập để lưu lộ trình</Link></Button>}</div></div> : (
            <div className="grid gap-4 md:grid-cols-2">
              {visiblePaths.map((path) => {
                const version = path.version;
                const moduleCount = version.sections.reduce((count, section) => count + section.modules.length, 0);
                const metadata = version.selection;
                const topicLabel = metadata?.topicKey ? readableTerm(metadata.topicKey) : null;
                const roleLabel = metadata?.roleKey ? readableTerm(metadata.roleKey) : null;
                const returnPath = rawOrigin ?? currentHref;
                const href = catalogPathHref(path.key, version.version, returnPath, {
                  mode: metadata?.mode ?? 'KNOWLEDGE',
                  ...(metadata?.topicKey ? { topicKey: metadata.topicKey } : {}),
                  ...(metadata?.roleKey ? { roleKey: metadata.roleKey } : {}),
                  ...(focus ? { focus } : {}),
                });
                return <article key={`${path.key}-${version.version}`} className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-primary/40">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary"><Target className="size-4" />{metadata?.mode === 'INTERVIEW' ? 'Luyện phỏng vấn' : 'Học và ôn'}</span>
                    {topicLabel && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{topicLabel}</span>}
                    {roleLabel && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{roleLabel}</span>}
                    <span className="ml-auto text-xs font-semibold text-slate-500">Bản {version.version}</span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-slate-900"><Link href={href} className="rounded-sm hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{version.titleVi || version.title}</Link></h3>
                  <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{version.description}</p>
                  <p className="mt-3 text-xs leading-5 text-slate-600">{learningPathCoverageLabel(version.coverage.status, version.coverage.supportedModuleCount, version.coverage.totalModuleCount)}</p>
                  {version.outcomes.length > 0 && <p className="mt-3 line-clamp-2 text-xs leading-5 text-slate-600"><span className="font-semibold">Sau lộ trình:</span> {version.outcomes.slice(0, 2).join(' · ')}</p>}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500"><BookOpen className="size-3.5" />{version.sections.length} phần · {moduleCount} mô-đun · kiến thức nền miễn phí</p>
                    <Button asChild size="sm" variant="outline"><Link href={href}><Search className="size-3.5" /> Xem lộ trình</Link></Button>
                  </div>
                </article>;
              })}
            </div>
          )}
          {paths === null && !pathsError && <div className="sr-only" role="status">Đang tải danh mục lộ trình…</div>}
        </section>
      </div>
    </PublicPageShell>
  );
}

function CatalogTaxonomySelect({ id, name, label, value, emptyLabel, options }: { id: string; name: string; label: string; value: string; emptyLabel: string; options: string[] }) {
  const [selected, setSelected] = useState(value);
  return <div className="min-w-44 space-y-2">
    <label htmlFor={id} className="block text-sm font-semibold text-slate-700">{label}</label>
    <select id={id} name={name} value={selected} onChange={(event) => setSelected(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">
      <option value="">{emptyLabel}</option>
      {options.map((key) => <option key={key} value={key}>{readableTerm(key)}</option>)}
    </select>
  </div>;
}

function ListState({ loading, label, message, onRetry }: { loading?: boolean; label?: string; message?: string; onRetry?: () => void }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-5" aria-live="polite">{loading ? <div className="flex items-center gap-2 text-sm font-semibold text-slate-600"><Loader2 className="size-5 animate-spin" /> Đang tải {label}...</div> : <div role="alert"><p className="text-sm font-semibold text-rose-700">{message}</p><Button type="button" variant="outline" className="mt-3" onClick={onRetry}>Thử tải lại</Button></div>}</div>;
}
