'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import {
  Archive,
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  Compass,
  FolderKanban,
  Pencil,
  PlayCircle,
  Plus,
  RotateCcw,
  Route,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { ApiResponse, PersonalRoadmapListEntry, PersonalRoadmapListResult, PersonalRoadmapOrigin, PersonalRoadmapView } from '@lms/types';
import { normalizePersonalRoadmapTitle, personalRoadmapNextPlacement } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Agent1Avatar, CareerRoadmapAvatar } from '@/components/ai/agent-identities';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { PageHeader } from '@/components/ui/page-header';
import { personalApi } from '../personal-client';
import { usePersonalActorId, usePersonalDraft } from '../editor/personal-draft-provider';
import { useAppSelector } from '@/lib/redux/hooks';
import { hasUnresolvedPersonalDraft } from '../editor/personal-draft-state';
import { useHydrated } from '@/hooks/use-hydrated';
import { getRoadmapKindTheme, getTechTheme, type RoadmapKindThemeConfig } from '../../reader/roadmap-tech-theme';
import { ROLE_ROADMAP_ICONS, SEMANTIC_SKILL_ICONS, getCanonicalTechnologyKey } from '@/lib/technology-icons';
import { personalRoadmapListHref, type PersonalRoadmapListStatus } from './personal-roadmap-list-state';
import { personalRoadmapConflictSuggestion, suggestOwnerPersonalRoadmapTitle } from '../personal-roadmap-title-suggestion';

const PERSONAL_SUMMARY_CONCURRENCY = 5;
const GROUP_PAGE_SIZE = 4;

export function resolveEntryOrigin(entry: PersonalRoadmapListEntry, view?: PersonalRoadmapView): PersonalRoadmapOrigin {
  if (entry.origin) return entry.origin;
  const doc = view?.document;
  if (doc && (
    (doc.skillSources?.length ?? 0) > 0
    || doc.privateItems.some((item) => item.purpose === 'UNSUPPORTED_SKILL')
    || doc.groups.some((group) => group.title === 'Mục tiêu bổ sung')
  )) {
    return 'CV_JD';
  }
  if (entry.sourceRoadmapId) return 'LIBRARY';
  return 'MANUAL';
}

function resolveCatalogThemeForEntry(entry: PersonalRoadmapListEntry, view?: PersonalRoadmapView): RoadmapKindThemeConfig | null {
  const rawSlug = entry.sourceRoadmapId?.replace(/^roadmap\./, '')
    ?? view?.document.skillSources?.find((s) => s.roadmapId)?.roadmapId?.replace(/^roadmap\./, '');
  if (rawSlug) {
    const kind = ROLE_ROADMAP_ICONS[rawSlug] ? 'ROLE_BASED' : 'SKILL_BASED';
    return getRoadmapKindTheme(rawSlug, kind);
  }
  const lowerTitle = entry.title.toLowerCase();
  const tokens = lowerTitle.match(/[a-z0-9.+#-]+/g) ?? [];
  for (const token of tokens) {
    const clean = token.replace(/^[.,()]+|[.,()]+$/g, '');
    if (!clean) continue;
    if (ROLE_ROADMAP_ICONS[clean]) return getRoadmapKindTheme(clean, 'ROLE_BASED');
    if (SEMANTIC_SKILL_ICONS[clean]) return getRoadmapKindTheme(clean, 'SKILL_BASED');
    const canonical = getCanonicalTechnologyKey(clean);
    if (canonical) return getRoadmapKindTheme(canonical, 'SKILL_BASED');
  }
  if (lowerTitle.includes('spring boot')) return getRoadmapKindTheme('spring-boot', 'SKILL_BASED');
  if (lowerTitle.includes('node.js') || lowerTitle.includes('nodejs')) return getRoadmapKindTheme('nodejs', 'SKILL_BASED');
  if (lowerTitle.includes('kỹ sư dữ liệu') || lowerTitle.includes('data engineer')) return getRoadmapKindTheme('data-engineer', 'ROLE_BASED');
  if (lowerTitle.includes('full stack') || lowerTitle.includes('fullstack')) return getRoadmapKindTheme('full-stack', 'ROLE_BASED');
  if (lowerTitle.includes('backend')) return getRoadmapKindTheme('backend', 'ROLE_BASED');
  if (lowerTitle.includes('frontend')) return getRoadmapKindTheme('frontend', 'ROLE_BASED');
  return null;
}

const ORIGIN_GROUPS: ReadonlyArray<{
  origin: PersonalRoadmapOrigin;
  title: string;
  description: string;
  emptyLabel: string;
  ctaLabel?: string;
  ctaHref?: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  hideWhenEmpty?: boolean;
}> = [
  {
    origin: 'LIBRARY',
    title: 'Từ thư viện NexEdu',
    description: 'Lộ trình bạn đã chọn theo học từ danh mục chuẩn của NexEdu.',
    emptyLabel: 'Bạn chưa chọn lộ trình nào từ thư viện NexEdu.',
    ctaLabel: 'Khám phá thư viện',
    ctaHref: '/roadmaps',
    icon: BookOpen,
  },
  {
    origin: 'CV_JD',
    title: 'Tạo từ CV / JD',
    description: 'Lộ trình cá nhân hóa được ghép từ kỹ năng CV hoặc mô tả công việc (JD).',
    emptyLabel: 'Chưa có lộ trình nào được tạo từ CV/JD.',
    ctaLabel: 'Tạo từ CV/JD',
    ctaHref: '/my-roadmaps/intelligence',
    icon: CareerRoadmapAvatar,
  },
  {
    origin: 'AI_ASSISTANT',
    title: 'Tạo qua Trợ lý AI',
    description: 'Lộ trình được đề xuất và tạo qua phiên làm việc với Trợ lý học tập AI.',
    emptyLabel: 'Chưa có lộ trình nào được tạo qua Trợ lý AI.',
    ctaLabel: 'Mở Trợ lý AI',
    ctaHref: '/my-roadmaps/operator',
    icon: Agent1Avatar,
  },
  {
    origin: 'MANUAL',
    title: 'Lộ trình tự tạo & khác',
    description: 'Lộ trình tự tạo thủ công hoặc các bản ghi cá nhân khác.',
    emptyLabel: 'Không có lộ trình thủ công nào.',
    icon: FolderKanban,
    hideWhenEmpty: true,
  },
];

function LearningOperatorEntry({ actorId }: { actorId: string | null }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!actorId) return;
    const controller = new AbortController();
    void personalApi<{ enabled: boolean }>('/api/learning-operator/capabilities', { signal: controller.signal }, actorId)
      .then((result) => { if (!controller.signal.aborted) setEnabled(result.success && result.data?.enabled === true); });
    return () => controller.abort();
  }, [actorId]);
  return enabled ? (
    <Button asChild variant="outline" className="rounded-xl border-border/75 bg-card/85 font-medium hover:border-primary/35 hover:bg-primary/5">
      <Link prefetch={false} href="/my-roadmaps/operator">
        <Agent1Avatar className="size-4.5" />
        <span>Tạo bằng Trợ lý AI</span>
      </Link>
    </Button>
  ) : null;
}

export function filterPersonalRoadmapEntries(entries: PersonalRoadmapListEntry[], query: string): PersonalRoadmapListEntry[] {
  const trimmed = query.trim();
  if (!trimmed) return entries;
  const normalizedQuery = normalizePersonalRoadmapTitle(trimmed);
  return entries.filter((entry) => normalizePersonalRoadmapTitle(entry.title).includes(normalizedQuery));
}

export function hasPersonalRoadmapTitleConflict(targetTitle: string, existingEntries: PersonalRoadmapListEntry[], excludeId?: string): boolean {
  const normalized = normalizePersonalRoadmapTitle(targetTitle);
  if (!normalized) return false;
  return existingEntries.some((entry) => entry.status === 'ACTIVE' && entry.id !== excludeId && normalizePersonalRoadmapTitle(entry.title) === normalized);
}

export function personalRoadmapListProgress(summary: PersonalRoadmapView['summary']) {
  return { completed: summary.requiredCompleted, total: summary.requiredTotal, percent: summary.percent };
}

export async function loadPersonalSummaries(entries: PersonalRoadmapListEntry[], actorId: string) {
  const summaries: Record<string, PersonalRoadmapView> = {};
  const failures: string[] = [];
  let cursor = 0;
  const workers = Array.from({ length: Math.min(PERSONAL_SUMMARY_CONCURRENCY, entries.length) }, async () => {
    while (cursor < entries.length) {
      const entry = entries[cursor++];
      try {
        const result = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(entry.id)}`, undefined, actorId);
        if (result.success && result.data) summaries[entry.id] = result.data;
        else failures.push(entry.id);
      } catch { failures.push(entry.id); }
    }
  });
  await Promise.all(workers);
  return { summaries, failures };
}

function PersonalRoadmapSearchEmpty({ query, onClear }: { query: string; onClear: () => void }) {
  return <div className="rounded-2xl border border-dashed border-border p-8 text-center">
    <p className="text-sm text-muted-foreground">Không tìm thấy lộ trình phù hợp với từ khóa &quot;{query}&quot;.</p>
    <Button type="button" variant="link" size="sm" className="mt-2" onClick={onClear}>Xóa bộ lọc tìm kiếm</Button>
  </div>;
}

export function PersonalRoadmapList({ variant = 'public', initialStatus = 'ACTIVE', initialPage = 1 }: { variant?: 'public' | 'workspace'; initialStatus?: PersonalRoadmapListStatus; initialPage?: number } = {}) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapListPage key={actorId ?? 'guest'} actorId={actorId} variant={variant} initialStatus={initialStatus} initialPage={initialPage} />;
}

function PersonalRoadmapListPage({ actorId, variant = 'public', initialStatus, initialPage }: { actorId: string | null; variant?: 'public' | 'workspace'; initialStatus: PersonalRoadmapListStatus; initialPage: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const draft = usePersonalDraft();
  const pendingCreate = draft.state.pendingCreate !== null;
  const hasHeldDraft = hasUnresolvedPersonalDraft(draft.state);
  const [status, setStatus] = useState<PersonalRoadmapListStatus>(initialStatus);
  const [page, setPage] = useState(initialPage);
  const [total, setTotal] = useState(0);
  const [entries, setEntries] = useState<PersonalRoadmapListEntry[]>([]);
  const [entriesScope, setEntriesScope] = useState('');
  const [summaries, setSummaries] = useState<Record<string, PersonalRoadmapView>>({});
  const [summaryLoading, setSummaryLoading] = useState<Record<string, boolean>>({});
  const [summaryFailures, setSummaryFailures] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [pending, setPending] = useState<Record<string, { action: 'archive' | 'restore'; body: { commandId: string; expectedRevision: number } }>>({});
  const [lifecycleTarget, setLifecycleTarget] = useState<{ entry: PersonalRoadmapListEntry; action: 'archive' | 'restore' } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyScope, setBusyScope] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [groupPages, setGroupPages] = useState<Record<PersonalRoadmapOrigin, number>>({ LIBRARY: 1, CV_JD: 1, AI_ASSISTANT: 1, MANUAL: 1 });
  const [groupShowAll, setGroupShowAll] = useState<Record<PersonalRoadmapOrigin, boolean>>({ LIBRARY: false, CV_JD: false, AI_ASSISTANT: false, MANUAL: false });
  const [renamingEntry, setRenamingEntry] = useState<PersonalRoadmapListEntry | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameError, setRenameError] = useState('');
  const [renameSuggestion, setRenameSuggestion] = useState<string | null>(null);
  const [restoreConflictEntry, setRestoreConflictEntry] = useState<PersonalRoadmapListEntry | null>(null);
  const [restoreConflictActiveTitles, setRestoreConflictActiveTitles] = useState<string[]>([]);
  const [restoreNewTitle, setRestoreNewTitle] = useState('');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [restoreSuggestion, setRestoreSuggestion] = useState<string | null>(null);
  const listRequestSequence = useRef(0);
  const lifecycleSequence = useRef(0);
  const focusRefreshAt = useRef(0);
  const mounted = useRef(true);
  const searchTerm = searchQuery.trim();
  const scopeKey = `${actorId ?? ''}:${status}:${page}:${searchTerm}`;
  const scopeRef = useRef(scopeKey);
  const initialUrlScopeRef = useRef(`${initialStatus}:${initialPage}`);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; listRequestSequence.current += 1; lifecycleSequence.current += 1; };
  }, []);
  useEffect(() => {
    const nextUrlScope = `${initialStatus}:${initialPage}`;
    if (initialUrlScopeRef.current === nextUrlScope) return;
    initialUrlScopeRef.current = nextUrlScope;
    const expectedScope = `${actorId ?? ''}:${initialStatus}:${initialPage}:${searchTerm}`;
    if (scopeRef.current === expectedScope && status === initialStatus && page === initialPage) return;
    scopeRef.current = expectedScope;
    listRequestSequence.current += 1;
    lifecycleSequence.current += 1;
    setStatus(initialStatus);
    setPage(initialPage);
  }, [actorId, initialPage, initialStatus, page, searchTerm, status]);
  const refresh = useCallback(async (isActive: () => boolean = () => true) => {
    if (!actorId) { setLoading(false); return; }
    const sequence = ++listRequestSequence.current;
    const requestScope = `${actorId}:${status}:${page}:${searchTerm}`;
    const isCurrent = () => mounted.current && isActive() && sequence === listRequestSequence.current && scopeRef.current === requestScope;
    setLoading(true);
    const query = new URLSearchParams({ status, page: String(page), pageSize: '50' });
    if (searchTerm) query.set('search', searchTerm);
    const result = await personalApi<PersonalRoadmapListResult>(`/api/my-roadmaps?${query}`, undefined, actorId);
    if (!isCurrent()) return;
    if (result.success && result.data) {
      setEntries(result.data.entries); setEntriesScope(requestScope); setTotal(result.data.total); setSummaries({}); setSummaryFailures({}); setSummaryLoading({}); setError(''); setActionError(''); setLoading(false);
      if (status === 'ACTIVE') {
        setSummaryLoading(Object.fromEntries(result.data.entries.map((entry) => [entry.id, true])));
        const loaded = await loadPersonalSummaries(result.data.entries, actorId);
        if (isCurrent()) {
          setSummaries(loaded.summaries);
          setSummaryFailures(Object.fromEntries(loaded.failures.map((id) => [id, true])));
          setSummaryLoading({});
        }
      } else setSummaryLoading({});
    }
    else { setError('Không tải được danh sách lộ trình. Hãy thử lại.'); setLoading(false); }
  }, [actorId, page, searchTerm, status]);
  useEffect(() => { let active = true; const timer = window.setTimeout(() => void refresh(() => active), 0); return () => { active = false; window.clearTimeout(timer); }; }, [refresh]);
  useEffect(() => {
    const hint = (event: Event) => {
      const detail = (event as CustomEvent<{ planId: string; kind?: string }>).detail;
      if (detail.kind === 'progress' || detail.kind === 'lifecycle' || detail.kind === 'structure' && entries.some((entry) => entry.id === detail.planId)) void refresh();
    };
    const focus = () => {
      if (document.visibilityState !== 'visible' || Date.now() - focusRefreshAt.current < 1000) return;
      focusRefreshAt.current = Date.now();
      void refresh();
    };
    window.addEventListener('personal-roadmap-refresh-hint', hint);
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', focus);
    return () => {
      window.removeEventListener('personal-roadmap-refresh-hint', hint);
      window.removeEventListener('focus', focus);
      document.removeEventListener('visibilitychange', focus);
    };
  }, [entries, refresh]);

  async function lifecycle(entry: PersonalRoadmapListEntry, action: 'archive' | 'restore') {
    if (!actorId || busyId && busyScope === scopeKey) return;
    const actor = actorId;
    const requestScope = scopeRef.current;
    const sequence = ++lifecycleSequence.current;
    const command = pending[entry.id] ?? { action, body: { commandId: crypto.randomUUID(), expectedRevision: entry.revision } };
    if (command.action !== action) return;
    setPending((current) => ({ ...current, [entry.id]: command }));
    setBusyId(entry.id); setBusyScope(requestScope); setActionError('');
    const result = await personalApi(`/api/my-roadmaps/${entry.id}/${command.action}`, { method: 'POST', body: JSON.stringify(command.body) }, actor);
    if (!mounted.current || actorId !== actor) return;
    if (scopeRef.current !== requestScope || sequence !== lifecycleSequence.current) {
      if (result.success || result.code >= 400 && result.code < 500) setPending((current) => { const next = { ...current }; delete next[entry.id]; return next; });
      return;
    }
    setBusyId(null);
    if (!result.success) {
      if (result.code >= 400 && result.code < 500) setPending((current) => { const next = { ...current }; delete next[entry.id]; return next; });
      const suggestedTitle = personalRoadmapConflictSuggestion(result);
      if (action === 'restore' && suggestedTitle) {
        const activeTitles = entries.filter((e) => e.status === 'ACTIVE').map((e) => e.title);
        setLifecycleTarget(null);
        setRestoreConflictEntry(entry);
        setRestoreConflictActiveTitles(activeTitles);
        setRestoreNewTitle(suggestedTitle);
        setRestoreSuggestion(suggestedTitle);
        setRestoreError('');
        return;
      }
      setActionError(result.code === 409
        ? 'Lộ trình đã thay đổi. Hãy tải lại danh sách rồi thử lại.'
        : 'Chưa thực hiện được thao tác. Hãy kiểm tra danh sách rồi thử lại.');
      return;
    }
    setPending((current) => { const next = { ...current }; delete next[entry.id]; return next; });
    await refresh();
  }

  function startRename(entry: PersonalRoadmapListEntry) {
    setRenamingEntry(entry);
    setRenameTitle(entry.title);
    setRenameError('');
    setRenameSuggestion(null);
  }

  async function submitRename() {
    if (!actorId || !renamingEntry) return;
    const trimmed = renameTitle.trim();
    if (!trimmed) { setRenameError('Tên lộ trình không được để trống.'); return; }
    setRenameBusy(true);
    setRenameError('');
    const actor = actorId;
    try {
      let doc = summaries[renamingEntry.id]?.document;
      if (!doc) {
        const viewRes = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(renamingEntry.id)}`, undefined, actor);
        if (viewRes.success && viewRes.data) {
          doc = viewRes.data.document;
        } else {
          setRenameError('Không thể tải lộ trình để đổi tên. Hãy thử lại.');
          setRenameBusy(false);
          return;
        }
      }
      const saveRes = await personalApi(`/api/my-roadmaps/${encodeURIComponent(renamingEntry.id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          commandId: crypto.randomUUID(),
          expectedRevision: renamingEntry.revision,
          title: trimmed,
          document: doc,
        }),
      }, actor);
      if (!mounted.current || actorId !== actor) return;
      setRenameBusy(false);
      if (!saveRes.success) {
        setRenameError('Chưa lưu được tên mới. Hãy kiểm tra tên rồi thử lại.');
        setRenameSuggestion(personalRoadmapConflictSuggestion(saveRes));
        return;
      }
      setRenamingEntry(null);
      await refresh();
    } catch {
      if (mounted.current) {
        setRenameError('Đã xảy ra lỗi khi lưu tên mới.');
        setRenameBusy(false);
      }
    }
  }

  async function submitRestoreWithNewTitle() {
    if (!actorId || !restoreConflictEntry) return;
    const trimmed = restoreNewTitle.trim();
    if (!trimmed) { setRestoreError('Tên lộ trình không được để trống.'); return; }
    setRestoreBusy(true);
    setRestoreError('');
    setRestoreSuggestion(null);
    const actor = actorId;
    try {
      const result = await personalApi(`/api/my-roadmaps/${restoreConflictEntry.id}/restore`, {
        method: 'POST',
        body: JSON.stringify({
          commandId: crypto.randomUUID(),
          expectedRevision: restoreConflictEntry.revision,
          title: trimmed,
        }),
      }, actor);
      if (!mounted.current || actorId !== actor) return;
      setRestoreBusy(false);
      if (!result.success) {
        setRestoreError('Chưa khôi phục được lộ trình. Hãy kiểm tra tên rồi thử lại.');
        setRestoreSuggestion(personalRoadmapConflictSuggestion(result));
        return;
      }
      setRestoreConflictEntry(null);
      await refresh();
    } catch {
      if (mounted.current) {
        setRestoreError('Đã xảy ra lỗi khi khôi phục.');
        setRestoreBusy(false);
      }
    }
  }

  async function retrySummary(entry: PersonalRoadmapListEntry) {
    if (!actorId || summaryLoading[entry.id]) return;
    const actor = actorId;
    const requestScope = scopeRef.current;
    setSummaryLoading((current) => ({ ...current, [entry.id]: true }));
    setSummaryFailures((current) => { const next = { ...current }; delete next[entry.id]; return next; });
    let result: ApiResponse<PersonalRoadmapView> | null = null;
    try {
      result = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(entry.id)}`, undefined, actor);
    } catch {
      result = null;
    }
    if (!mounted.current || actorId !== actor || scopeRef.current !== requestScope) return;
    setSummaryLoading((current) => { const next = { ...current }; delete next[entry.id]; return next; });
    if (result?.success && result.data) setSummaries((current) => ({ ...current, [entry.id]: result.data! }));
    else setSummaryFailures((current) => ({ ...current, [entry.id]: true }));
  }

  const visibleEntries = entriesScope === scopeKey ? entries : [];
  const scopeLoading = loading || entriesScope !== scopeKey;

  function changeScope(nextStatus: 'ACTIVE' | 'ARCHIVED', nextPage: number) {
    scopeRef.current = `${actorId ?? ''}:${nextStatus}:${nextPage}:${searchTerm}`;
    lifecycleSequence.current += 1;
    setBusyScope('');
    setStatus(nextStatus);
    setPage(nextPage);
    setGroupPages({ LIBRARY: 1, CV_JD: 1, AI_ASSISTANT: 1, MANUAL: 1 });
    setGroupShowAll({ LIBRARY: false, CV_JD: false, AI_ASSISTANT: false, MANUAL: false });
    router.push(personalRoadmapListHref(nextStatus, nextPage, pathname || '/my-roadmaps'), { scroll: false });
  }

  function changeSearch(value: string) {
    scopeRef.current = `${actorId ?? ''}:${status}:1:${value.trim()}`;
    lifecycleSequence.current += 1;
    setBusyScope('');
    setSearchQuery(value);
    setPage(1);
    setGroupPages({ LIBRARY: 1, CV_JD: 1, AI_ASSISTANT: 1, MANUAL: 1 });
    setGroupShowAll({ LIBRARY: false, CV_JD: false, AI_ASSISTANT: false, MANUAL: false });
    router.replace(personalRoadmapListHref(status, 1, pathname || '/my-roadmaps'), { scroll: false });
  }

  function clearSearch() { changeSearch(''); }

  const isWorkspace = variant === 'workspace';

  if (!hydrated || authLoading) {
    if (isWorkspace) return <PublicState variant="loading" title="Đang kiểm tra phiên đăng nhập" />;
    return <PublicPageShell mainClassName="py-6"><PublicState variant="loading" title="Đang kiểm tra phiên đăng nhập" /></PublicPageShell>;
  }

  if (!actorId) {
    const guestState = (
      <PublicState
        title="Đăng nhập để tiếp tục"
        description="Lộ trình cá nhân chỉ hiển thị cho tài khoản của bạn."
        action={
          <Button asChild>
            <Link href={`/login?returnTo=${encodeURIComponent(isWorkspace ? '/dashboard/my-roadmaps' : '/my-roadmaps')}`}>Đăng nhập</Link>
          </Button>
        }
      />
    );
    if (isWorkspace) {
      return (
        <div className="space-y-6">
          <PageHeader
            eyebrow="Học tập"
            title="Lộ trình của tôi"
            description="Các roadmap bạn đã chọn theo học. Lượt xem roadmap chuẩn gần đây vẫn nằm trong lịch sử học riêng."
            variant="workspace"
          actions={<Button asChild variant="outline" className="rounded-xl border-border/75 bg-card/85 font-medium hover:border-primary/35 hover:bg-primary/5"><Link prefetch={false} href="/my-roadmaps/intelligence"><CareerRoadmapAvatar className="size-4.5" />Tạo từ CV/JD</Link></Button>}
          />
          {guestState}
        </div>
      );
    }
    return (
      <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
        <PublicPageHeader title="Lộ trình của tôi" description="Đăng nhập để xem, lưu và tiếp tục các lộ trình riêng." actions={<Button asChild variant="outline" className="rounded-xl border-border/75 bg-card/85 font-medium hover:border-primary/35 hover:bg-primary/5"><Link href="/my-roadmaps/intelligence"><CareerRoadmapAvatar className="size-4.5" />Tạo từ CV/JD</Link></Button>} />
        {guestState}
      </PublicPageShell>
    );
  }

  const pageHeader = isWorkspace ? (
    <PageHeader
      eyebrow="Học tập"
      title="Lộ trình của tôi"
      description="Các roadmap bạn đã chọn theo học. Lượt xem roadmap chuẩn gần đây vẫn nằm trong lịch sử học riêng."
      variant="workspace"
      actions={<>
        <LearningOperatorEntry actorId={actorId} />
        <Button asChild variant="outline" className="rounded-xl border-border/75 bg-card/85 font-medium hover:border-primary/35 hover:bg-primary/5"><Link prefetch={false} href="/my-roadmaps/intelligence"><CareerRoadmapAvatar className="size-4.5" />Tạo từ CV/JD</Link></Button>
        {hasHeldDraft ? (
          <Button type="button" disabled>
            <Plus aria-hidden="true" />Xử lý yêu cầu đang chờ
          </Button>
        ) : (
          <Button asChild className="rounded-xl font-bold shadow-xs">
            <Link prefetch={false} href="/my-roadmaps/new">
              <Plus aria-hidden="true" />Chọn theo học
            </Link>
          </Button>
        )}
      </>}
    />
  ) : (
    <PublicPageHeader
      title="Lộ trình của tôi"
      description="Các roadmap bạn đã chọn theo học. Lượt xem roadmap chuẩn gần đây vẫn nằm trong lịch sử học riêng."
      actions={<>
        <LearningOperatorEntry actorId={actorId} />
        <Button asChild variant="outline" className="rounded-xl border-border/75 bg-card/85 font-medium hover:border-primary/35 hover:bg-primary/5"><Link prefetch={false} href="/my-roadmaps/intelligence"><CareerRoadmapAvatar className="size-4.5" />Tạo từ CV/JD</Link></Button>
        {hasHeldDraft ? (
          <Button type="button" disabled>
            <Plus aria-hidden="true" />Xử lý yêu cầu đang chờ
          </Button>
        ) : (
          <Button asChild>
            <Link prefetch={false} href="/my-roadmaps/new">
              <Plus aria-hidden="true" />Chọn theo học
            </Link>
          </Button>
        )}
      </>}
    />
  );

  const stats = (() => {
    const activeEntries = entries.filter((e) => e.status === 'ACTIVE');
    const loadedList = Object.values(summaries);
    let totalCompleted = 0;
    let totalRequired = 0;
    let inProgress = 0;
    for (const item of loadedList) {
      if (item.summary.requiredCompleted > 0) inProgress++;
      totalCompleted += item.summary.requiredCompleted;
      totalRequired += item.summary.requiredTotal;
    }
    const percent = totalRequired > 0 ? Math.round((totalCompleted / totalRequired) * 100) : 0;
    return {
      activeCount: activeEntries.length,
      inProgressCount: inProgress,
      totalCompleted,
      totalRequired,
      avgPercent: percent,
    };
  })();

  const mainContent = (
    <>
      {pageHeader}
      {hasHeldDraft && (
        <aside
          id="personal-draft-navigation-status"
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/90 p-4 text-sm text-amber-950 shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="size-5 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              {pendingCreate
                ? 'Một yêu cầu tạo chưa được xác nhận; hãy thử lại cùng yêu cầu trước khi tạo lộ trình khác.'
                : 'Bạn còn bản nháp hoặc yêu cầu lưu đang chờ ở một lộ trình. Hãy xử lý trước khi mở lộ trình khác.'}
            </span>
          </div>
          <Button asChild variant="outline" className="rounded-xl border-amber-300 bg-white hover:bg-amber-100 text-amber-900 font-semibold">
            <Link prefetch={false} href={pendingCreate ? '/my-roadmaps/new' : `/my-roadmaps/${encodeURIComponent(draft.state.planId!)}`}>
              {pendingCreate ? 'Mở yêu cầu tạo đang chờ' : 'Mở lộ trình đang giữ bản nháp'}
            </Link>
          </Button>
        </aside>
      )}

      {/* Overview Stat Highlights */}
      {status === 'ACTIVE' && visibleEntries.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5" aria-label="Tổng quan lộ trình cá nhân">
          <div className="glass-panel flex items-center gap-3.5 rounded-2xl border-white/70 p-4 shadow-2xs">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Compass className="size-5.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Lộ trình đã lưu</p>
              <p className="text-xl font-bold tracking-tight text-foreground tabular-nums">
                {stats.activeCount} <span className="text-xs font-normal text-muted-foreground">lộ trình</span>
              </p>
            </div>
          </div>

          <div className="glass-panel flex items-center gap-3.5 rounded-2xl border-white/70 p-4 shadow-2xs">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
              <Route className="size-5.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Đang có vị trí đọc</p>
              <p className="text-xl font-bold tracking-tight text-foreground tabular-nums">
                {stats.inProgressCount} <span className="text-xs font-normal text-muted-foreground">lộ trình</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-border/70 bg-card/60 p-2.5 backdrop-blur-xs shadow-2xs" aria-label="Bộ lọc và tìm kiếm lộ trình">
        <div className="flex flex-wrap gap-1.5" aria-label="Lọc lộ trình">
          <Button
            type="button"
            variant={status === 'ACTIVE' ? 'default' : 'ghost'}
            size="sm"
            className="rounded-xl font-semibold gap-1.5"
            aria-pressed={status === 'ACTIVE'}
            onClick={() => changeScope('ACTIVE', 1)}
          >
            <Route className="size-3.5" aria-hidden="true" />
            Đã chọn theo học
            {status === 'ACTIVE' && visibleEntries.length > 0 && (
              <span className="ml-1 rounded-full bg-primary-foreground/20 px-1.5 py-0.2 text-[10px] font-bold">
                {total}
              </span>
            )}
          </Button>
          <Button
            type="button"
            variant={status === 'ARCHIVED' ? 'default' : 'ghost'}
            size="sm"
            className="rounded-xl font-semibold gap-1.5"
            aria-pressed={status === 'ARCHIVED'}
            onClick={() => changeScope('ARCHIVED', 1)}
          >
            <Archive className="size-3.5" aria-hidden="true" />
            Đã lưu trữ
            {status === 'ARCHIVED' && visibleEntries.length > 0 && (
              <span className="ml-1 rounded-full bg-primary-foreground/20 px-1.5 py-0.2 text-[10px] font-bold">
                {total}
              </span>
            )}
          </Button>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
          <Input
            type="search"
            placeholder="Tìm theo tên lộ trình..."
            className="pl-9 pr-8 h-9 rounded-xl bg-background/80"
            maxLength={100}
            value={searchQuery}
            aria-label="Tìm theo tên lộ trình"
            onChange={(e) => changeSearch(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={clearSearch}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Xóa từ khóa tìm kiếm"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && visibleEntries.length > 0 && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3.5 text-sm text-destructive">
          Không làm mới được danh sách: {error} <Button type="button" variant="link" size="sm" className="h-auto p-0 font-semibold" onClick={() => void refresh()}>Thử lại</Button>
        </p>
      )}
      {actionError && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3.5 text-sm text-destructive">
          {actionError}
        </p>
      )}

      {scopeLoading && visibleEntries.length === 0 ? (
        <PublicState variant="loading" title="Đang tải roadmap đã theo dõi" />
      ) : error && visibleEntries.length === 0 ? (
        <PublicState variant="error" title="Không tải được roadmap" description={error} action={<Button onClick={() => void refresh()}>Thử lại</Button>} />
      ) : visibleEntries.length === 0 ? (
        searchTerm ? (
          <PersonalRoadmapSearchEmpty query={searchQuery} onClear={clearSearch} />
        ) : (
          <PublicState
            icon={Route}
            title={status === 'ACTIVE' ? 'Chưa theo dõi roadmap nào' : 'Chưa có lộ trình lưu trữ'}
            description={
              status === 'ACTIVE'
                ? 'Chọn roadmap chuẩn để theo dõi. Chỉ roadmap đã lưu mới xuất hiện trong danh sách này.'
                : 'Roadmap đã lưu trữ sẽ xuất hiện ở đây.'
            }
            action={
              status === 'ACTIVE' ? (
                <div className="flex flex-wrap justify-center gap-3">
                  <Button asChild className="rounded-xl font-bold shadow-xs">
                    <Link prefetch={false} href="/my-roadmaps/operator">
                      <span className="flex size-5 items-center justify-center rounded-full bg-white/95 p-0.5">
                        <Agent1Avatar className="size-4" />
                      </span>
                      <span>Tạo bằng Trợ lý AI</span>
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="rounded-xl font-bold shadow-xs">
                    <Link prefetch={false} href="/my-roadmaps/new">
                      <Plus aria-hidden="true" />
                      Chọn roadmap thủ công
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" className="rounded-xl font-semibold">
                    <Link href={isWorkspace ? '/dashboard/roadmaps' : '/roadmaps'}>
                      Khám phá roadmap chuẩn
                      <ArrowRight aria-hidden="true" className="ml-1.5 size-4" />
                    </Link>
                  </Button>
                </div>
              ) : undefined
            }
          />
        )
      ) : filterPersonalRoadmapEntries(visibleEntries, searchQuery).length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center bg-card/40">
          <p className="text-sm text-muted-foreground">Không tìm thấy lộ trình phù hợp với từ khóa &quot;{searchQuery}&quot;.</p>
          <Button type="button" variant="link" size="sm" className="mt-2 font-semibold" onClick={() => changeSearch('')}>
            Xóa bộ lọc tìm kiếm
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {ORIGIN_GROUPS.map((group) => {
            const filteredEntries = filterPersonalRoadmapEntries(visibleEntries, searchQuery);
            const groupEntries = filteredEntries.filter((entry) => resolveEntryOrigin(entry, summaries[entry.id]) === group.origin);
            if (groupEntries.length === 0 && (group.hideWhenEmpty || status === 'ARCHIVED' || Boolean(searchTerm))) {
              return null;
            }
            const GroupIcon = group.icon;
            const totalGroupPages = Math.max(1, Math.ceil(groupEntries.length / GROUP_PAGE_SIZE));
            const currentGroupPage = Math.min(groupPages[group.origin] ?? 1, totalGroupPages);
            const isShowAll = Boolean(groupShowAll[group.origin]);
            const pagedGroupEntries = isShowAll
              ? groupEntries
              : groupEntries.slice((currentGroupPage - 1) * GROUP_PAGE_SIZE, currentGroupPage * GROUP_PAGE_SIZE);

            return (
              <section key={group.origin} aria-labelledby={`origin-group-${group.origin}`} className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
                  <div className="flex items-start gap-3">
                    <GroupIcon className="mt-0.5 size-7 shrink-0 text-primary" aria-hidden={true} />
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 id={`origin-group-${group.origin}`} className="text-base sm:text-lg font-bold tracking-tight text-foreground">
                          {group.title}
                        </h2>
                        <Badge variant="outline" className="border-border/70 bg-white/80 text-xs font-semibold">
                          {groupEntries.length}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">{group.description}</p>
                    </div>
                  </div>

                  {groupEntries.length > GROUP_PAGE_SIZE && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-xl text-xs font-semibold"
                      onClick={() => setGroupShowAll((prev) => ({ ...prev, [group.origin]: !isShowAll }))}
                    >
                      {isShowAll ? 'Thu gọn' : `Xem tất cả (${groupEntries.length})`}
                    </Button>
                  )}
                </div>

                {groupEntries.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border/80 bg-card/50 p-4 text-sm text-muted-foreground">
                    <span>{group.emptyLabel}</span>
                    {group.ctaHref && group.ctaLabel && (
                      <Button asChild variant="outline" size="sm" className="rounded-xl font-semibold">
                        <Link prefetch={false} href={group.ctaHref}>
                          {group.ctaLabel}
                          <ArrowRight aria-hidden="true" className="ml-1.5 size-3.5" />
                        </Link>
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="grid gap-4.5 sm:grid-cols-2">
                      {pagedGroupEntries.map((entry) => (
                        <Card
                          key={entry.id}
                          role="article"
                          aria-label={entry.title}
                          className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/90 shadow-2xs transition-all duration-300 hover:border-primary/40 hover:shadow-md hover:-translate-y-0.5"
                        >
                          <CardContent className="flex h-full flex-col gap-4.5 p-5 sm:p-6">
                            {(() => {
                              const view = summaries[entry.id];
                              const nextId = view && view.status === 'ACTIVE' ? personalRoadmapNextPlacement(view.document, view.progress, view.resolutions) : null;
                              const next = nextId ? view?.document.placements.find((placement) => placement.id === nextId) : null;
                              let nextTitle = next?.context ?? 'mục tiếp theo';
                              const nextRef = next?.ref;
                              if (view && nextRef && 'privateItemId' in nextRef) {
                                nextTitle = view.document.privateItems.find((item) => item.id === nextRef.privateItemId)?.title ?? nextTitle;
                              } else if (view && nextRef && 'itemId' in nextRef) {
                                nextTitle = view.resolutions.find((resolution) => resolution.itemId === nextRef.itemId)?.title ?? nextTitle;
                              }
                              const canNavigate = !hasHeldDraft || draft.state.planId === entry.id;
                              const catalogTheme = resolveCatalogThemeForEntry(entry, view);
                              const fallbackTheme = getTechTheme(view?.sourceRoadmapId ?? entry.id, entry.title);
                              const CatalogIcon = catalogTheme?.icon;
                              const FallbackIcon = fallbackTheme.icon;
                              const actionBusy = busyId === entry.id && busyScope === scopeKey;

                              return (
                                <>
                                  {/* Card Header */}
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="flex min-w-0 items-start gap-3.5">
                                      {catalogTheme && CatalogIcon ? (
                                        <span
                                          className="mt-0.5 flex size-12 shrink-0 items-center justify-center rounded-2xl border border-white/90 bg-white/95 shadow-xs transition-transform duration-200 group-hover:scale-105"
                                          style={{ backgroundImage: catalogTheme.quarterCircleBg }}
                                        >
                                          <CatalogIcon size={28} aria-hidden="true" className="shrink-0" />
                                        </span>
                                      ) : (
                                        <span className={`mt-0.5 flex size-12 shrink-0 items-center justify-center rounded-2xl ${fallbackTheme.iconStyles} shadow-xs border border-white/20 transition-transform duration-200 group-hover:scale-105`}>
                                          <FallbackIcon aria-hidden="true" className="size-6" />
                                        </span>
                                      )}
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 mb-1.5">
                                          <Badge variant="outline" className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/90 py-0.5 px-2 rounded-md border-border/80 bg-muted/40">
                                            {fallbackTheme.domainLabel}
                                          </Badge>
                                        </div>
                                        <h3 className="text-base sm:text-lg font-bold tracking-tight text-foreground line-clamp-2">
                                          {canNavigate ? (
                                            <Link
                                              className="rounded-sm underline-offset-4 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                              prefetch={false}
                                              href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}
                                            >
                                              {entry.title}
                                            </Link>
                                          ) : (
                                            entry.title
                                          )}
                                        </h3>
                                        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                                          <Calendar className="size-3 text-muted-foreground/70" />
                                          Cập nhật {new Date(entry.updatedAt).toLocaleDateString('vi-VN')}
                                        </p>
                                      </div>
                                    </div>

                                    {entry.status === 'ACTIVE' ? (
                                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-500/20">
                                        <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                        Đang theo học
                                      </span>
                                    ) : (
                                      <Badge variant="outline" className="shrink-0 text-xs font-semibold text-muted-foreground">
                                        Đã lưu trữ
                                      </Badge>
                                    )}
                                  </div>

                                  {/* Reading Anchor & Topic Summary */}
                                  {view ? (
                                    <div className="space-y-2 rounded-2xl border border-border/60 bg-white/55 p-3.5 transition-colors group-hover:bg-white/75" aria-label="Thông tin lộ trình">
                                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                                        <span className="font-semibold text-foreground">{view.document.placements.length} chủ đề trong lộ trình</span>
                                        <span>Cập nhật {new Date(entry.updatedAt).toLocaleDateString('vi-VN')}</span>
                                      </div>

                                      {/* Next Lesson Callout */}
                                      {next && (
                                        <div className="flex items-center gap-2 rounded-xl border border-primary/15 bg-primary/[0.06] px-3 py-2 text-xs">
                                          <PlayCircle className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                                          <span className="shrink-0 font-medium text-muted-foreground">Đọc tiếp:</span>
                                          <span className="truncate font-semibold text-foreground">{nextTitle}</span>
                                        </div>
                                      )}
                                    </div>
                                  ) : summaryFailures[entry.id] ? (
                                    <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-xs text-destructive flex items-center justify-between">
                                      <span>Không tải được thông tin lộ trình.</span>
                                      <Button
                                        type="button"
                                        variant="link"
                                        size="sm"
                                        className="h-auto p-0 text-xs font-semibold"
                                        disabled={summaryLoading[entry.id]}
                                        onClick={() => void retrySummary(entry)}
                                      >
                                        {summaryLoading[entry.id] ? 'Đang thử lại…' : 'Thử lại'}
                                      </Button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground p-3">
                                      <Clock className="size-3.5 animate-spin text-primary" />
                                      <span>Đang tải thông tin…</span>
                                    </div>
                                  )}

                                  {/* Card Footer Actions */}
                                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-3 border-t border-border/50">
                                    {!canNavigate ? (
                                      <Button type="button" size="sm" disabled aria-describedby="personal-draft-navigation-status" className="rounded-xl w-full">
                                        Xử lý bản nháp trước
                                      </Button>
                                    ) : next ? (
                                      <Button asChild size="sm" className="rounded-xl shadow-xs font-semibold flex-1 min-w-[140px] truncate bg-primary hover:bg-primary/90">
                                        <Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}/items/${encodeURIComponent(next.id)}`}>
                                          <PlayCircle className="mr-1.5 size-4 shrink-0" aria-hidden="true" />
                                          <span className="truncate">Học tiếp: {nextTitle}</span>
                                          <ArrowRight aria-hidden="true" className="ml-1 size-3.5 shrink-0" />
                                        </Link>
                                      </Button>
                                    ) : (
                                      <Button asChild size="sm" className="rounded-xl shadow-xs font-semibold flex-1 bg-primary hover:bg-primary/90">
                                        <Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}>
                                          <Route className="mr-1.5 size-4" aria-hidden="true" />
                                          {entry.status === 'ACTIVE' ? 'Mở sơ đồ học' : 'Xem lộ trình'}
                                          <ArrowRight aria-hidden="true" className="ml-1 size-3.5" />
                                        </Link>
                                      </Button>
                                    )}

                                    {entry.status === 'ACTIVE' && canNavigate && (
                                      <Button asChild variant="outline" size="sm" className="rounded-xl font-medium">
                                        <Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}>
                                          <Route aria-hidden="true" className="mr-1 size-3.5 text-muted-foreground" />
                                          Sơ đồ
                                        </Link>
                                      </Button>
                                    )}

                                    {entry.status === 'ACTIVE' && canNavigate && (
                                      <Button type="button" variant="outline" size="sm" className="rounded-xl font-medium" disabled={actionBusy} onClick={() => startRename(entry)}>
                                        <Pencil aria-hidden="true" className="mr-1 size-3.5 text-muted-foreground" />
                                        Đổi tên
                                      </Button>
                                    )}

                                    {entry.status === 'ACTIVE' ? (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted"
                                        disabled={actionBusy}
                                        title="Lưu trữ lộ trình này"
                                        onClick={() => setLifecycleTarget({ entry, action: 'archive' })}
                                      >
                                        <Archive aria-hidden="true" className="size-3.5" />
                                        <span className="sr-only">Lưu trữ</span>
                                      </Button>
                                    ) : (
                                      <Button type="button" variant="outline" size="sm" className="rounded-xl font-medium" disabled={actionBusy} onClick={() => setLifecycleTarget({ entry, action: 'restore' })}>
                                        <RotateCcw aria-hidden="true" className="mr-1 size-3.5" />
                                        Khôi phục
                                      </Button>
                                    )}
                                  </div>
                                </>
                              );
                            })()}
                          </CardContent>
                        </Card>
                      ))}
                    </div>

                    {groupEntries.length > GROUP_PAGE_SIZE && !isShowAll && (
                      <nav aria-label={`Phân trang ${group.title}`} className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-white/60 px-4 py-2.5 text-xs">
                        <span className="text-muted-foreground">
                          Trang {currentGroupPage} / {totalGroupPages} · {groupEntries.length} lộ trình
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 rounded-lg text-xs"
                            disabled={currentGroupPage <= 1}
                            onClick={() => setGroupPages((prev) => ({ ...prev, [group.origin]: Math.max(1, currentGroupPage - 1) }))}
                          >
                            Trang trước
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 rounded-lg text-xs"
                            disabled={currentGroupPage >= totalGroupPages}
                            onClick={() => setGroupPages((prev) => ({ ...prev, [group.origin]: Math.min(totalGroupPages, currentGroupPage + 1) }))}
                          >
                            Trang sau
                          </Button>
                        </div>
                      </nav>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
      {!scopeLoading && total > 50 && (
        <nav aria-label="Trang lộ trình" className="flex items-center justify-between gap-3">
          <Button type="button" variant="outline" disabled={page <= 1} onClick={() => changeScope(status, Math.max(1, page - 1))}>
            Trang trước
          </Button>
          <p className="text-sm text-muted-foreground">
            Trang {page} / {Math.ceil(total / 50)}
          </p>
          <Button type="button" variant="outline" disabled={page >= Math.ceil(total / 50)} onClick={() => changeScope(status, Math.min(Math.ceil(total / 50), page + 1))}>
            Trang sau
          </Button>
        </nav>
      )}

      <ConfirmDialog isOpen={!!lifecycleTarget} onClose={() => setLifecycleTarget(null)}
        title={lifecycleTarget?.action === 'archive' ? 'Lưu trữ lộ trình?' : 'Khôi phục lộ trình?'}
        message={lifecycleTarget?.action === 'archive'
          ? `“${lifecycleTarget.entry.title}” sẽ chuyển vào danh sách đã lưu trữ. Bạn có thể khôi phục khi cần.`
          : `“${lifecycleTarget?.entry.title ?? ''}” sẽ trở lại danh sách lộ trình đang học.`}
        confirmLabel={lifecycleTarget?.action === 'archive' ? 'Xác nhận lưu trữ' : 'Xác nhận khôi phục'}
        onConfirm={() => lifecycleTarget ? lifecycle(lifecycleTarget.entry, lifecycleTarget.action) : undefined} />

      <Dialog aria-labelledby="personal-list-rename-title" aria-describedby="personal-list-rename-description" open={!!renamingEntry} onOpenChange={(open) => { if (!open && !renameBusy) setRenamingEntry(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle id="personal-list-rename-title">Đổi tên lộ trình</DialogTitle>
            <DialogDescription id="personal-list-rename-description">Tên mới sẽ được lưu trong Lộ trình của tôi.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="rename-input-title">Tên lộ trình</label>
              <Input
                id="rename-input-title"
                value={renameTitle}
                maxLength={200}
                disabled={renameBusy}
                onChange={(e) => { setRenameTitle(e.target.value); setRenameSuggestion(null); }}
                placeholder="Nhập tên lộ trình"
              />
              {hasPersonalRoadmapTitleConflict(renameTitle, entries, renamingEntry?.id) && (
                <div className="flex items-center justify-between text-xs text-amber-800 bg-amber-50 rounded-lg p-2 border border-amber-200">
                  <span>Tên này đã trùng với lộ trình khác đang theo học.</span>
                  <button
                    type="button"
                    className="font-semibold underline hover:text-amber-950 ml-2"
                    onClick={() => { if (actorId && renamingEntry) void suggestOwnerPersonalRoadmapTitle(renameTitle, actorId).then(setRenameTitle); }}
                  >
                    Dùng gợi ý
                  </button>
                </div>
              )}
            </div>
            {renameError && (
              <p role="alert" className="text-xs text-destructive rounded-lg bg-destructive/10 p-2.5">{renameError}</p>
            )}
            {renameSuggestion && <Button type="button" variant="outline" size="sm" onClick={() => { setRenameTitle(renameSuggestion); setRenameSuggestion(null); setRenameError(''); }}>Dùng tên gợi ý: {renameSuggestion}</Button>}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={renameBusy} onClick={() => setRenamingEntry(null)}>Hủy</Button>
            <Button type="button" disabled={renameBusy || !renameTitle.trim() || hasPersonalRoadmapTitleConflict(renameTitle, entries, renamingEntry?.id)} onClick={() => void submitRename()}>
              {renameBusy ? 'Đang lưu…' : 'Lưu tên mới'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog aria-labelledby="personal-list-restore-title" aria-describedby="personal-list-restore-description" open={!!restoreConflictEntry} onOpenChange={(open) => { if (!open && !restoreBusy) setRestoreConflictEntry(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle id="personal-list-restore-title">Chọn tên để khôi phục</DialogTitle>
            <DialogDescription id="personal-list-restore-description">
              Lộ trình &quot;{restoreConflictEntry?.title}&quot; trùng tên với một lộ trình đang theo học. Vui lòng chọn tên mới để khôi phục.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="restore-input-title">Tên lộ trình mới</label>
              <Input
                id="restore-input-title"
                value={restoreNewTitle}
                maxLength={200}
                disabled={restoreBusy}
                onChange={(e) => { setRestoreNewTitle(e.target.value); setRestoreSuggestion(null); }}
                placeholder="Nhập tên mới để khôi phục"
              />
              {restoreConflictActiveTitles.some((t) => normalizePersonalRoadmapTitle(t) === normalizePersonalRoadmapTitle(restoreNewTitle)) && (
                <div className="flex items-center justify-between text-xs text-amber-800 bg-amber-50 rounded-lg p-2 border border-amber-200">
                  <span>Tên này cũng đang được dùng.</span>
                  <button
                    type="button"
                    className="font-semibold underline hover:text-amber-950 ml-2"
                    onClick={() => { if (actorId && restoreConflictEntry) void suggestOwnerPersonalRoadmapTitle(restoreConflictEntry.title, actorId).then(setRestoreNewTitle); }}
                  >
                    Dùng tên gợi ý
                  </button>
                </div>
              )}
            </div>
            {restoreError && (
              <p role="alert" className="text-xs text-destructive rounded-lg bg-destructive/10 p-2.5">{restoreError}</p>
            )}
            {restoreSuggestion && <Button type="button" variant="outline" size="sm" onClick={() => { setRestoreNewTitle(restoreSuggestion); setRestoreSuggestion(null); setRestoreError(''); }}>Dùng tên gợi ý: {restoreSuggestion}</Button>}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={restoreBusy} onClick={() => setRestoreConflictEntry(null)}>Hủy</Button>
            <Button type="button" disabled={restoreBusy || !restoreNewTitle.trim()} onClick={() => void submitRestoreWithNewTitle()}>
              {restoreBusy ? 'Đang khôi phục…' : 'Khôi phục với tên mới'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );

  if (isWorkspace) {
    return <div className="space-y-6">{mainContent}</div>;
  }

  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">{mainContent}</PublicPageShell>;
}
