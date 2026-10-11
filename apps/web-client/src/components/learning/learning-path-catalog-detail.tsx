'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, BookOpen, Clock3, ExternalLink, Loader2, LockKeyhole, Target } from 'lucide-react';
import type { LearningPathCatalogDto, LearningPathCatalogModuleDto } from '@lms/types';
import { getPublicLearningPathAction, type GoalPlanDto } from '@/app/actions/learning';
import { GoalOnboarding } from '@/components/learning/goal-onboarding';
import { Button } from '@/components/ui/button';
import { PublicPageShell } from '@/components/shared/public-page';
import { normalizeReturnIntent, withReturnIntent } from '@/lib/return-intent';
import { useAppSelector } from '@/lib/redux/hooks';
import { buildLearningUnitHref } from '@/lib/goal-journey';
import { catalogCourseHref, catalogPathHref, catalogUnitHref, formatCatalogCoursePrice, learningPathCoverageLabel, matchesCatalogPlanContext } from '@/lib/learning-path-catalog-ui';

export function LearningPathCatalogDetail({ pathKey, requestedVersion, returnTo }: { pathKey: string; requestedVersion: number | null; returnTo: string | null }) {
  const origin = normalizeReturnIntent(returnTo);
  const searchParams = useSearchParams();
  const user = useAppSelector((state) => state.auth.user);
  const userId = user?.id;
  const [activePlan, setActivePlan] = useState<{ ownerUserId: string; plan: GoalPlanDto } | null>(null);
  const captureActivePlan = useCallback((plan: GoalPlanDto | null) => {
    setActivePlan(userId && plan ? { ownerUserId: userId, plan } : null);
  }, [userId]);
  const visibleActivePlan = userId && activePlan?.ownerUserId === userId ? activePlan.plan : null;
  const routeMode = searchParams.getAll('mode');
  const routeTopic = searchParams.getAll('topic');
  const routeRole = searchParams.getAll('role');
  const routeFocus = searchParams.getAll('focus');
  const routeFocusModuleKey = searchParams.getAll('focusModuleKey');
  const [loaded, setLoaded] = useState<{ requestKey: string; path?: LearningPathCatalogDto; error?: string } | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const requestKey = `${pathKey}\u0000${requestedVersion ?? 'invalid'}\u0000${retryKey}`;
  const result = loaded?.requestKey === requestKey ? loaded : null;
  const loadedPath = result?.path;
  const loadedMetadata = loadedPath?.version.selection;
  const routeSelection = routeSelectionContext(routeMode, routeTopic, routeRole, routeFocus, routeFocusModuleKey, loadedMetadata?.mode);
  const { focusModuleKey: routeModuleKey, ...routeSelectionBase } = routeSelection;
  const actionableModuleKeys = new Set(loadedPath?.version.sections.flatMap((section) => section.modules)
    .filter((module) => module.canStart && module.references.length > 0).map((module) => module.key) ?? []);
  const validatedRouteFocusModuleKey = routeModuleKey && (!loadedPath || actionableModuleKeys.has(routeModuleKey)) ? routeModuleKey : undefined;
  const requestedSelectionContext = {
    ...routeSelectionBase,
    ...(routeSelection.topicKey ? {} : loadedMetadata?.topicKey ? { topicKey: loadedMetadata.topicKey } : {}),
    ...(routeSelection.roleKey ? {} : loadedMetadata?.roleKey ? { roleKey: loadedMetadata.roleKey } : {}),
    ...(validatedRouteFocusModuleKey ? { focusModuleKey: validatedRouteFocusModuleKey } : {}),
  };
  const {
    mode: requestedMode,
    topicKey: requestedTopicKey,
    roleKey: requestedRoleKey,
    focus: requestedFocus,
    focusModuleKey: requestedFocusModuleKey,
  } = requestedSelectionContext;
  const savedSelection = visibleActivePlan?.catalogSelection;
  const savedFocus = savedSelection?.focus;
  const savedFocusModuleKey = savedSelection?.focusModuleKey;
  const savedSelectionMatchesPath = Boolean(loadedPath && savedSelection
    && savedSelection.catalogKey === loadedPath.key
    && savedSelection.catalogVersion === loadedPath.version.version
    && savedSelection.catalogVersionId === loadedPath.version.id
    && savedSelection.mode === requestedMode
    && (savedSelection.topicKey ?? undefined) === requestedTopicKey
    && (savedSelection.roleKey ?? undefined) === requestedRoleKey);
  const selectionFocus = routeFocus.length === 0 && savedSelectionMatchesPath && savedFocus
    ? savedFocus
    : requestedFocus;
  const selectionFocusModuleKey = routeFocusModuleKey.length === 0 && savedSelectionMatchesPath && savedFocusModuleKey
    && actionableModuleKeys.has(savedFocusModuleKey) ? savedFocusModuleKey : requestedFocusModuleKey;
  const selectionContext = {
    mode: requestedMode,
    ...(requestedTopicKey ? { topicKey: requestedTopicKey } : {}),
    ...(requestedRoleKey ? { roleKey: requestedRoleKey } : {}),
    ...(selectionFocus ? { focus: selectionFocus } : {}),
    ...(selectionFocusModuleKey ? { focusModuleKey: selectionFocusModuleKey } : {}),
  };
  useEffect(() => {
    let active = true;
    if (requestedVersion === null) return () => { active = false; };
    void getPublicLearningPathAction(pathKey, requestedVersion).then((result) => {
      if (!active) return;
      if (result.success && result.data) setLoaded({ requestKey, path: result.data });
      else setLoaded({ requestKey, error: result.message || 'Không thể tải phiên bản lộ trình học này.' });
    }).catch(() => {
      if (active) setLoaded({ requestKey, error: 'Dịch vụ lộ trình học hiện không khả dụng.' });
    });
    return () => { active = false; };
  }, [pathKey, requestedVersion, retryKey, requestKey]);

  if (requestedVersion === null) return <CatalogState message="Phiên bản lộ trình học không hợp lệ." returnTo={origin} selection={routeSelectionContext(routeMode, routeTopic, routeRole, routeFocus, routeFocusModuleKey)} />;
  if (result?.error) return <CatalogState message={result.error} onRetry={() => setRetryKey((value) => value + 1)} returnTo={origin} selection={routeSelectionContext(routeMode, routeTopic, routeRole, routeFocus, routeFocusModuleKey)} />;
  if (!result?.path) return <CatalogState loading returnTo={origin} selection={routeSelectionContext(routeMode, routeTopic, routeRole, routeFocus, routeFocusModuleKey)} />;

  const path = result.path;
  const version = path.version;
  const activePlanId = matchesCatalogPlanContext(visibleActivePlan?.catalogSelection, {
    catalogKey: path.key,
    catalogVersion: version.version,
    catalogVersionId: version.id,
    mode: selectionContext.mode,
    ...(selectionContext.topicKey ? { topicKey: selectionContext.topicKey } : {}),
    ...(selectionContext.roleKey ? { roleKey: selectionContext.roleKey } : {}),
    ...(selectionContext.focus ? { focus: selectionContext.focus } : {}),
    ...(selectionContext.focusModuleKey ? { focusModuleKey: selectionContext.focusModuleKey } : {}),
  }) ? visibleActivePlan?.id : undefined;
  const pathHref = catalogPathHref(path.key, version.version, origin, selectionContext);
  const isCurrent = version.status === 'PUBLISHED';
  const coverage = learningPathCoverageLabel(version.coverage.status, version.coverage.supportedModuleCount, version.coverage.totalModuleCount);
  const moduleTitles = new Map(version.sections.flatMap((section) => section.modules.map((module) => [module.key, module.title] as const)));

  return (
    <PublicPageShell mainClassName="space-y-7 py-8 md:py-10">
      <div className="mx-auto w-full max-w-5xl space-y-7">
        <Link href={withCatalogReturn(origin, selectionContext)} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"><ArrowLeft className="size-4" /> {origin ? 'Quay lại nhu cầu trước' : 'Danh mục lộ trình học'}</Link>
        <header className="rounded-3xl border border-slate-200 bg-white p-6 md:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary"><BookOpen className="size-4" /> {selectionContext.mode === 'INTERVIEW' ? 'Luyện phỏng vấn' : 'Học và ôn'} · bản {version.version}{!isCurrent && ' · lưu trữ'}</div>
          <p className="mt-4 inline-flex rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">{coverage}</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{version.titleVi || version.title}</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">{version.description}</p>
          <p className="mt-4 text-sm font-semibold text-emerald-800">Kiến thức nền miễn phí. Nội dung Creator là tài nguyên học sâu tùy chọn.</p>
          {(selectionContext.focusModuleKey || selectionContext.focus) && <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-slate-600"><Target className="size-4 text-primary" />Trọng tâm đã chọn: {selectionContext.focusModuleKey ? moduleTitles.get(selectionContext.focusModuleKey) ?? selectionContext.focusModuleKey : selectionContext.focus}</p>}
          {version.status !== 'PUBLISHED' && <div role="status" className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-semibold">Phiên bản này được giữ để xem lại lịch sử; nội dung không tự chuyển sang phiên bản khác.</p>
            {version.notice && <p className="mt-1">{version.notice}</p>}
          {version.replacement && <Link href={catalogPathHref(path.key, version.replacement.version, pathHref, selectionContext)} className="mt-2 inline-flex font-semibold underline">Xem lộ trình học bản {version.replacement.version}; tiến trình không tự chuyển</Link>}
          </div>}
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <TextList title="Kết quả hướng tới" items={version.outcomes} empty="Chưa công bố kết quả cụ thể." />
            <TextList title="Nên biết trước" items={version.prerequisites} empty="Không yêu cầu kiến thức nền thêm." />
          </div>
          {version.audience.length > 0 && <p className="mt-5 text-xs leading-5 text-slate-600"><span className="font-semibold">Phù hợp với:</span> {version.audience.join(' · ')}</p>}
        </header>

        {userId ? <GoalOnboarding
          key={JSON.stringify([userId, version.id, requestedMode, requestedTopicKey ?? '', requestedRoleKey ?? '', requestedFocus ?? '', selectionContext.focusModuleKey ?? ''])}
          userId={userId}
          returnTo={withCatalogReturn(origin, selectionContext)}
          onPlanChange={captureActivePlan}
          initialCatalogSelection={{
            catalogVersionId: version.id,
            mode: selectionContext.mode,
            ...(selectionContext.topicKey ? { topicKey: selectionContext.topicKey } : {}),
            ...(selectionContext.roleKey ? { roleKey: selectionContext.roleKey } : {}),
            ...(selectionContext.focus ? { focus: selectionContext.focus } : {}),
            ...(selectionContext.focusModuleKey ? { focusModuleKey: selectionContext.focusModuleKey } : {}),
          }}
        /> : isCurrent && version.sections.some((section) => section.modules.some((module) => module.canStart)) ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/[0.04] p-5">
          <div><p className="font-semibold text-slate-900">Lưu và tiếp tục lộ trình này</p><p className="mt-1 text-sm text-slate-600">Đăng nhập để lưu lựa chọn và tự luyện theo đúng phiên bản.</p></div>
          <Button asChild><Link href={withReturnIntent('/login', pathHref)}>Đăng nhập để lưu</Link></Button>
        </div> : null}

        <section aria-labelledby="catalog-sections-title" className="space-y-5">
          <div><h2 id="catalog-sections-title" className="text-xl font-bold text-slate-900">Các phần trong lộ trình</h2><p className="mt-1 text-sm text-slate-600">Mỗi mô-đun mở đúng nội dung nền được liên kết với phiên bản này. Nguồn học thêm mở riêng.</p></div>
          {version.sections.map((section) => <section key={section.key} aria-labelledby={`section-${section.key}`} className="space-y-3">
            <header className="border-b border-slate-200 pb-2"><p className="text-xs font-bold uppercase tracking-wide text-primary">Phần học {section.order + 1}</p><h3 id={`section-${section.key}`} className="mt-1 text-lg font-bold text-slate-900">{section.title}</h3><p className="mt-1 text-sm leading-6 text-slate-600">{section.summary}</p></header>
            {section.modules.map((module) => <CatalogModule key={module.key} module={module} canStart={isCurrent && module.canStart} pathHref={pathHref} moduleTitles={moduleTitles} goalPlanId={activePlanId ?? undefined} />)}
          </section>)}
        </section>
      </div>
    </PublicPageShell>
  );
}

function CatalogModule({ module, canStart, pathHref, moduleTitles, goalPlanId }: { module: LearningPathCatalogModuleDto; canStart: boolean; pathHref: string; moduleTitles: Map<string, string>; goalPlanId?: string }) {
  const coverage = module.coverage === 'SUPPORTED_LIVE' ? 'Được NEXEDU hỗ trợ' : module.coverage === 'PLANNED' ? 'Đang lên nội dung' : 'Nội dung khám phá';
  return <article id={`module-${module.key}`} className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Chủ đề kiến thức {module.order + 1}</p><h4 className="mt-1 text-lg font-bold text-slate-900">{module.title}</h4></div><span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700"><Clock3 className="size-3.5" /> {module.estimatedMinutes} phút · {coverage}</span></div>
    <p className="mt-2 text-sm leading-6 text-slate-600">{module.summary}</p>
    {module.prerequisites.length > 0 && <p className="mt-3 text-xs leading-5 text-slate-500"><span className="font-semibold">Học trước:</span> {module.prerequisites.map((key) => moduleTitles.get(key) ?? key).join(', ')}</p>}
    {module.references.length > 0 && <div className="mt-4 space-y-2" aria-label={`Nội dung nền của ${module.title}`}>
      {module.references.map((reference) => {
        const available = reference.status === 'PUBLISHED' || reference.status === 'RETIRED';
        return <div key={`${reference.packVersionId}-${reference.unitId}`} className="rounded-xl bg-slate-50 p-3">
          <p className="text-xs font-semibold text-slate-700">Nội dung nền: {reference.unitTitle}</p>
          {available ? <Link href={buildLearningUnitHref(reference.unitId, pathHref, goalPlanId)} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">{canStart ? 'Mở phần học' : 'Xem nội dung đã ghim'} <span className="sr-only">{reference.unitTitle}</span></Link> : <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-600"><LockKeyhole className="size-3.5" /> Nội dung chưa khả dụng cho phiên bản lộ trình này.</p>}
          {reference.notice && <p className="mt-1 text-xs leading-5 text-amber-800">{reference.notice}</p>}
          {reference.replacement && (reference.replacement.unitId ? <Link href={catalogUnitHref(reference.replacement.unitId, pathHref)} className="mt-2 inline-flex text-xs font-semibold text-primary underline">Xem nội dung thay thế · không đổi phiên bản lộ trình đã lưu</Link> : <p className="mt-1 text-xs leading-5 text-slate-600">Có nội dung thay thế; phiên bản đã học vẫn được giữ nguyên.</p>)}
        </div>;
      })}
    </div>}
    {module.learnMore.length > 0 && <div className="mt-4">
      <h5 className="text-xs font-bold uppercase tracking-wide text-slate-500">Nguồn học sâu hơn</h5>
      <ul className="mt-2 space-y-1.5">{module.learnMore.map((source) => <li key={`${source.uri}-${source.version}`}><a href={source.uri} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">{source.title}<ExternalLink className="size-3.5" /></a><p className="text-xs text-slate-500">{source.owner} · {source.version} · kiểm tra {new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(source.accessedAt))}</p></li>)}</ul>
    </div>}
    <div className="mt-5 border-t border-slate-200 pt-4">
      <h5 className="text-xs font-bold uppercase tracking-wide text-slate-500">Khóa học chuyên sâu tùy chọn</h5>
      <p className="mt-1 text-xs text-slate-600">Khóa học không phải điều kiện bắt buộc để học kiến thức nền của mô-đun này.</p>
      {module.optionalCourses.length === 0 ? <p className="mt-2 text-xs text-slate-500">Chưa có khóa học chuyên sâu nào được liên kết.</p> : <ul className="mt-3 space-y-2">{module.optionalCourses.map((course) => {
        const href = course.availability === 'AVAILABLE' ? catalogCourseHref(course.slug, course.courseId, course.courseVersionId, pathHref) : null;
        return <li key={course.courseVersionId} className="rounded-xl bg-slate-50 p-3">
          {href ? <Link href={href} className="font-semibold text-primary hover:underline">{course.title || 'Course của Creator'}{course.courseVersion ? ` · bản ${course.courseVersion}` : ''}</Link> : <p className="font-semibold text-slate-700">{course.title || 'Course không khả dụng'}</p>}
          {course.creatorName && <p className="mt-1 text-xs text-slate-600">Creator: {course.creatorName}</p>}
          <p className="mt-1 text-xs leading-5 text-slate-600">{course.reason}</p>
          <p className="mt-1 text-xs font-semibold text-slate-700">{course.availability === 'AVAILABLE' ? formatCatalogCoursePrice(course.access, course.price) : 'Hiện không khả dụng'}{course.availability === 'AVAILABLE' && course.access === 'PAID' ? ' · Giá có thể thay đổi tại trang Course' : ''}</p>
        </li>;
      })}</ul>}
    </div>
  </article>;
}

function TextList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return <div><h2 className="text-sm font-bold text-slate-800">{title}</h2>{items.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{items.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="mt-2 text-sm text-slate-600">{empty}</p>}</div>;
}

function CatalogState({ loading, message, onRetry, returnTo, selection }: { loading?: boolean; message?: string; onRetry?: () => void; returnTo: string | null; selection: { mode: 'KNOWLEDGE' | 'INTERVIEW'; topicKey?: string; roleKey?: string; focus?: string; focusModuleKey?: string } }) {
  return <PublicPageShell mainClassName="flex flex-1 items-center justify-center py-8 text-center">{loading ? <div role="status" className="flex items-center gap-2 text-sm font-semibold text-slate-600"><Loader2 className="size-5 animate-spin" /> Đang tải lộ trình học...</div> : <div role="alert"><p className="text-sm font-semibold text-rose-700">{message}</p>{onRetry && <Button type="button" variant="outline" className="mt-4" onClick={onRetry}>Thử tải lại</Button>}<Button asChild variant="outline" className="ml-2 mt-4"><Link href={withCatalogReturn(returnTo, selection)}>Xem lộ trình học</Link></Button></div>}</PublicPageShell>;
}

function routeSelectionContext(modeValues: string[], topicValues: string[], roleValues: string[], focusValues: string[], focusModuleValues: string[] = [], fallbackMode: 'KNOWLEDGE' | 'INTERVIEW' = 'KNOWLEDGE') {
  const validKey = (values: string[]) => values.length === 1 && /^[a-z0-9][a-z0-9-]{0,79}$/.test(values[0]) ? values[0] : undefined;
  const validFocus = focusValues.length === 1 && focusValues[0].trim().length > 0 && focusValues[0].trim().length <= 300 && !/[\u0000-\u001f\u007f]/.test(focusValues[0])
    ? focusValues[0].trim()
    : undefined;
  const validFocusModuleKey = focusModuleValues.length === 1 && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(focusModuleValues[0])
    ? focusModuleValues[0]
    : undefined;
  const mode = modeValues.length === 1 && ['KNOWLEDGE', 'INTERVIEW'].includes(modeValues[0]) ? modeValues[0] as 'KNOWLEDGE' | 'INTERVIEW' : fallbackMode;
  return {
    mode,
    ...(validKey(topicValues) ? { topicKey: validKey(topicValues) } : {}),
    ...(validKey(roleValues) ? { roleKey: validKey(roleValues) } : {}),
    ...(validFocus ? { focus: validFocus } : {}),
    ...(validFocusModuleKey ? { focusModuleKey: validFocusModuleKey } : {}),
  };
}

function withCatalogReturn(returnTo: string | null, selection: { mode: 'KNOWLEDGE' | 'INTERVIEW'; topicKey?: string; roleKey?: string; focus?: string; focusModuleKey?: string }): string {
  const params = new URLSearchParams({ mode: selection.mode });
  if (selection.topicKey) params.set('topic', selection.topicKey);
  if (selection.roleKey) params.set('role', selection.roleKey);
  if (selection.focus) params.set('focus', selection.focus);
  if (selection.focusModuleKey) params.set('focusModuleKey', selection.focusModuleKey);
  if (returnTo) params.set('returnTo', returnTo);
  return `/learning-packs?${params.toString()}`;
}
