'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Compass,
  GitCompare,
  Layers,
  Loader2,
  PanelLeft,
  Plus,
  Route,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { ResearchViewV1 } from '@lms/types';
import { AppShell } from '@/components/layout/AppShell';
import { Agent1Avatar, Agent2Avatar } from '@/components/ai/agent-identities';
import { Button } from '@/components/ui/button';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import { cn } from '@/lib/utils';
import { usePersonalActorId } from '../roadmap/personal/editor/personal-draft-provider';
import { useDeepResearch, type StartDeepResearchParams } from '../roadmap/personal/operator/use-deep-research';
import { ResearchRequestMessage } from './research-request-message';
import { ResearchHistoryItem } from '../roadmap/personal/operator/research/research-history-list';
import { dismissTerminalTask, isActiveResearchStatus } from './research-background-bus';
import { ResearchForm } from '../roadmap/personal/operator/research/research-form';
import { ResearchProgress } from '../roadmap/personal/operator/research/research-progress';
import {
  buildBlueprintMarkdown,
  ResearchResultSummary,
} from '../roadmap/personal/operator/research/research-result-summary';
import {
  buildRetryDraftFromTask,
  type ResearchRetryDraft,
} from '../roadmap/personal/operator/research/research-labels';

const STARTER_RESEARCH_PROMPTS: ReadonlyArray<{
  label: string;
  goal: string;
}> = [
  {
    label: 'SQLite hay PostgreSQL cho ứng dụng nhỏ?',
    goal: 'So sánh PostgreSQL 16 và SQLite cho hệ thống quản lý học tập quy mô nhỏ với ngân sách miễn phí.',
  },
  {
    label: 'Ứng dụng đặt lịch nên có kiến trúc nào?',
    goal: 'Thiết kế kiến trúc ứng dụng đặt lịch học tập trực tuyến cho nhóm 2 người trong 6 tuần.',
  },
  {
    label: 'Xây REST API cần những kỹ năng gì?',
    goal: 'Xác định các kỹ năng cốt lõi và lộ trình học để xây dựng REST API an toàn theo chuẩn OWASP.',
  },
];

function DeepResearchWorkspaceForActor({
  actorId,
  initialTaskId,
}: {
  actorId: string | null;
  initialTaskId: string | null;
}) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [composingNew, setComposingNew] = useState(!initialTaskId);
  const [preferredFormat, setPreferredFormat] = useState<'PDF' | 'MARKDOWN'>('PDF');
  const [copiedTaskId, setCopiedTaskId] = useState<string | null>(null);
  const [prefillDraft, setPrefillDraft] = useState<ResearchRetryDraft | null>(null);
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const [mobile, setMobile] = useState(false);
  const [pendingRequest, setPendingRequest] = useState<StartDeepResearchParams | null>(null);

  const research = useDeepResearch({
    enabled: Boolean(actorId),
    mode: 'standalone',
    conversationId: null,
    actorId,
    initialTaskId,
  });

  useEffect(() => {
    if (!actorId || composingNew) return;
    const viewed = research.activeTask ?? research.displayedTask;
    if (viewed && !isActiveResearchStatus(viewed.status)) {
      dismissTerminalTask(actorId, viewed.id);
    }
  }, [actorId, composingNew, research.activeTask, research.displayedTask]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const syncDrawer = (matches: boolean) => {
      setMobile(!matches);
      if (!matches) setSidebarOpen(false);
    };
    syncDrawer(mq.matches);
    const onChange = (event: MediaQueryListEvent) => syncDrawer(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!mobile || !sidebarOpen) return;
    const drawer = sidebarRef.current;
    if (!drawer) return;
    const focusable = () => [...drawer.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled)')];
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setSidebarOpen(false); }
      if (event.key !== 'Tab') return;
      const items = focusable();
      const first = items[0];
      const last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    drawer.addEventListener('keydown', onKeyDown);
    return () => {
      drawer.removeEventListener('keydown', onKeyDown);
      sidebarToggleRef.current?.focus();
    };
  }, [mobile, sidebarOpen]);

  const syncTaskUrl = useCallback(
    (taskId: string | null) => {
      router.replace(taskId ? `/research?task=${encodeURIComponent(taskId)}` : '/research', { scroll: false });
    },
    [router],
  );

  const handleSelectTask = (taskId: string) => {
    setComposingNew(false);
    setPendingRequest(null);
    research.setSelectedTaskId(taskId);
    syncTaskUrl(taskId);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const handleNewResearch = () => {
    setPendingRequest(null);
    setPrefillDraft(null);
    setComposingNew(true);
    research.setSelectedTaskId(null);
    syncTaskUrl(null);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const handleCopyMarkdown = async (task: ResearchViewV1) => {
    try {
      await navigator.clipboard.writeText(buildBlueprintMarkdown(task, research.capabilities));
      setCopiedTaskId(task.id);
      setTimeout(() => setCopiedTaskId((curr) => (curr === task.id ? null : curr)), 2_500);
    } catch {
      // Clipboard API may be denied in non-focused frames.
    }
  };

  const handleRetryWithConfig = (task: ResearchViewV1) => {
    setPrefillDraft(buildRetryDraftFromTask(task, Date.now()));
    setComposingNew(true);
  };

  const handleFollowUpResearch = (task: ResearchViewV1) => {
    const baseDraft = buildRetryDraftFromTask(task, Date.now());
    const nextHint = task.result?.nextCheck ? `\nTrọng tâm cần làm rõ thêm: ${task.result.nextCheck}` : '';
    const goalText = `${task.goal}${nextHint}`.slice(0, 2_000);
    setPrefillDraft({
      ...baseDraft,
      goal: goalText,
    });
    setComposingNew(true);
  };

  const activeTask = research.activeTask;
  const shownTask = composingNew ? null : research.displayedTask;
  const showForm = Boolean(actorId && (composingNew || !shownTask));

  return (
    <AppShell constrainedViewport withFooter={false}>
      <div className="relative flex h-full min-h-0 w-full flex-1 overflow-hidden rounded-2xl border border-border/60 bg-card/70 shadow-lg backdrop-blur-xl">
        {/* Sidebar */}
        {openSidebarOverlay(sidebarOpen, () => setSidebarOpen(false))}
        <aside
          ref={sidebarRef}
          role={mobile && sidebarOpen ? 'dialog' : undefined}
          aria-modal={mobile && sidebarOpen ? true : undefined}
          id="research-workspace-sidebar"
          aria-label="Lịch sử nghiên cứu công nghệ"
          aria-hidden={!sidebarOpen}
          inert={!sidebarOpen}
          className={cn(
            'fixed inset-y-0 left-0 z-50 flex h-full min-h-0 w-72 shrink-0 flex-col border-r border-border bg-card p-3.5 shadow-xl transition-all duration-200 md:relative md:inset-auto md:z-auto md:bg-card/55 md:shadow-none md:backdrop-blur-md',
            sidebarOpen ? 'translate-x-0 md:w-72' : '-translate-x-full md:hidden',
          )}
        >
          <div className="flex items-center justify-between border-b border-border/50 pb-3">
            <div className="flex items-center gap-2.5">
              <Agent2Avatar className="size-8" />
              <div>
                <p className="text-sm font-bold tracking-tight text-foreground">Nghiên cứu công nghệ</p>
                <p className="text-[11px] font-medium text-muted-foreground">Phân tích &amp; Kiến trúc</p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-9 text-muted-foreground hover:text-foreground"
              aria-label="Đóng thanh bên"
              title="Đóng thanh bên"
              aria-expanded={sidebarOpen}
              aria-controls="research-workspace-sidebar"
              onClick={() => setSidebarOpen(false)}
            >
              <PanelLeft className="size-4" />
            </Button>
          </div>

          <div className="pt-3 pb-2">
            <Button
              type="button"
              className="h-9 w-full justify-start gap-2 text-xs font-semibold shadow-xs"
              disabled={!actorId}
              onClick={handleNewResearch}
            >
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              <span>Nghiên cứu mới</span>
            </Button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto py-1 pr-0.5 text-xs">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Phiên nghiên cứu
              </span>
              {research.loading && <Loader2 className="size-3 animate-spin text-muted-foreground" aria-hidden="true" />}
            </div>

            {!actorId ? (
              <p className="px-2 py-2 text-muted-foreground">Đăng nhập để lưu và xem lại các báo cáo nghiên cứu.</p>
            ) : research.tasks.length === 0 && !research.loading ? (
              <p className="px-2 py-2 text-muted-foreground">Chưa có phiên nghiên cứu nào.</p>
            ) : (
              <div className="space-y-1">
                {research.tasks.map(item => <ResearchHistoryItem key={item.id} task={item} selected={shownTask?.id === item.id} onSelect={handleSelectTask} />)}
                {research.nextCursor && <Button type="button" variant="ghost" size="sm" loading={research.loadingMore} onClick={() => void research.loadMore()}>Tải thêm</Button>}
              </div>
            )}
          </div>

          <div className="space-y-1 border-t border-border/50 pt-2.5 text-xs">
            <Link
              href="/my-roadmaps/operator"
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-foreground/80 transition-colors hover:bg-muted/60 hover:text-foreground"
            >
              <Agent1Avatar className="size-4" />
              <span>Trợ lý học tập</span>
            </Link>
            <Link
              href="/my-roadmaps"
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-foreground/80 transition-colors hover:bg-muted/60 hover:text-foreground"
            >
              <Compass className="size-3.5 text-primary" aria-hidden="true" />
              <span>My Roadmap của tôi</span>
            </Link>
          </div>
        </aside>

        {/* Main Research Canvas */}
        <section inert={mobile && sidebarOpen} className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background/45">
          <header className="z-10 flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-card/85 px-3.5 py-2.5 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-2.5">
              {!sidebarOpen && (
                <Button
                  ref={sidebarToggleRef}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Mở thanh bên"
                  title="Mở thanh bên"
                  aria-expanded={sidebarOpen}
                  aria-controls="research-workspace-sidebar"
                  className="size-8 shrink-0"
                  onClick={() => setSidebarOpen(true)}
                >
                  <PanelLeft className="size-4" />
                </Button>
              )}
              <Agent2Avatar className="size-8" />
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold text-foreground">
                  {shownTask ? shownTask.goal : 'Không gian Nghiên cứu Công nghệ'}
                </h1>
                <p className="truncate text-[11px] text-muted-foreground">
                  Tổng hợp bằng chứng từ tài liệu chính thức &amp; Catalog NexEdu
                </p>
              </div>
            </div>

            {actorId && !activeTask && !showForm && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 shrink-0 gap-1.5 text-xs"
                onClick={handleNewResearch}
              >
                <Plus className="size-3.5 text-primary" aria-hidden="true" />
                <span>Nghiên cứu mới</span>
              </Button>
            )}
          </header>

          <div className="flex min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8 md:py-10">
            <div className={cn("mx-auto w-full max-w-4xl space-y-6", showForm && !pendingRequest && "my-auto")}>
              {!actorId ? (
                <div className="rounded-3xl border border-primary/20 bg-card/90 p-6 shadow-sm backdrop-blur-md md:p-8">
                  <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
                    <Agent2Avatar className="size-14" />
                    <div>
                      <h2 className="text-xl font-bold tracking-tight text-foreground">
                        Trợ lý Nghiên cứu Công nghệ &amp; Kiến trúc
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        Tra cứu nguồn tài liệu kỹ thuật chính thức, so sánh lựa chọn công nghệ có dẫn chứng và lập blueprint dự án phù hợp ràng buộc thực tế.
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 grid gap-3 sm:grid-cols-3">
                    {[
                      { icon: Layers, title: 'Kiến trúc ứng dụng', detail: 'Đề xuất pattern, tech stack và phạm vi MVP theo đội ngũ & ngân sách.' },
                      { icon: GitCompare, title: 'So sánh công nghệ', detail: 'Ma trận ưu/nhược điểm với bằng chứng rõ ràng, không suy diễn khi thiếu dữ liệu.' },
                      { icon: Route, title: 'Dự án → Kỹ năng', detail: 'Ánh xạ các kỹ năng cần học trực tiếp với Catalog NexEdu.' },
                    ].map((card) => (
                      <div key={card.title} className="rounded-2xl border border-border/70 bg-background/75 p-4">
                        <card.icon className="size-5 text-primary" aria-hidden="true" />
                        <h3 className="mt-2.5 text-sm font-semibold text-foreground">{card.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{card.detail}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <Button asChild>
                      <Link href="/login?returnTo=%2Fresearch">
                        Đăng nhập để bắt đầu nghiên cứu
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link href="/roadmaps">Khám phá Roadmap công khai</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  {research.error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs text-destructive"
                    >
                      <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <span className="flex-1">{research.error}</span>
                      <Button type="button" variant="outline" size="sm" disabled={research.loading}
                        onClick={() => void Promise.all([research.refreshList(), research.reloadCapabilities()])}>
                        Tải lại trạng thái
                      </Button>
                    </div>
                  )}

                  {actorId && (
                    <div hidden={!showForm || research.submitting} className="mx-auto max-w-3xl space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Bạn muốn tìm hiểu điều gì?</h2>
                          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                            Mô tả yêu cầu bằng lời của bạn. Trợ lý tự xác định cách nghiên cứu và tổng hợp báo cáo có trích dẫn nguồn.
                          </p>
                        </div>
                      </div>

                      <ResearchForm
                        key={prefillDraft ? `prefill-${prefillDraft.key}` : 'default'}
                        actorId={actorId}
                        preferredFormat={preferredFormat}
                        onPreferredFormatChange={setPreferredFormat}
                        capabilities={research.capabilities}
                        capabilitiesLoading={research.capabilitiesLoading}
                        capabilitiesError={research.capabilitiesError}
                        onReloadCapabilities={research.reloadCapabilities}
                        submitting={research.submitting}
                        disabledByActiveTask={Boolean(activeTask)}
                        prefillDraft={prefillDraft}
                        onStart={async (params) => {
                          setPendingRequest(params);
                          const created = await research.startResearch(params);
                          if (created) {
                            setPendingRequest(null);
                            setComposingNew(false);
                            setPrefillDraft(null);
                            syncTaskUrl(created.id);
                          }
                          return created;
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                          <Sparkles className="size-3 text-primary" aria-hidden="true" />
                          Gợi ý:
                        </span>
                        {STARTER_RESEARCH_PROMPTS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              setPrefillDraft({
                                key: Date.now(),
                                researchMode: 'APP_BLUEPRINT',
                                goal: preset.goal,
                                appType: '',
                                teamSize: '',
                                skillLevel: '',
                                timeline: '',
                                budget: '',
                                scaleOrCompliance: '',
                                versionConstraint: '',
                                language: 'vi',
                                customFields: [],
                                seeds: [],
                              })
                            }
                            className="rounded-full border border-border/80 bg-card/85 px-2.5 py-1 text-[11px] font-medium text-foreground/85 transition-colors hover:border-primary/40 hover:text-primary"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                    </div>
                  )}

                  {showForm && pendingRequest && <>
                    <ResearchRequestMessage goal={pendingRequest.goal} language={pendingRequest.language} inputSnapshot={{ seeds: pendingRequest.seeds, additionalContext: pendingRequest.additionalContext, constraints: pendingRequest.constraints, versionConstraint: pendingRequest.versionConstraint }} />
                    {research.submitting && <p role="status" className="flex items-center gap-3 text-sm text-muted-foreground"><Agent2Avatar className="size-8" /><Loader2 aria-hidden="true" className="size-3.5 animate-spin motion-reduce:animate-none" />Đang phân tích yêu cầu...</p>}
                  </>}

                  {shownTask && (
                    <div className="space-y-7">
                      <ResearchRequestMessage goal={shownTask.goal} language={shownTask.language} inputSnapshot={shownTask.inputSnapshot} />
                      {(!shownTask.result || isActiveResearchStatus(shownTask.status) || shownTask.executionState === 'RECOVERING' || shownTask.reason === 'PROVIDER_OUTCOME_UNCERTAIN' || shownTask.status === 'FAILED' || shownTask.status === 'EXPIRED') && <ResearchProgress
                        task={shownTask}
                        isRunning={Boolean(activeTask && activeTask.id === shownTask.id)}
                        cancelling={research.cancelling}
                        onCancel={research.cancelResearch}
                        onRetryWithConfig={handleRetryWithConfig}
                      />}

                      {shownTask.result && (
                        <ResearchResultSummary
                          task={shownTask}
                          capabilities={research.capabilities}
                          copied={copiedTaskId === shownTask.id}
                          downloadingPdf={research.downloadingPdf}
                          onCopy={handleCopyMarkdown}
                          onDownloadPdf={research.downloadPdf}
                          onAskFollowUp={shownTask.result.sources.length > 0 ? handleFollowUpResearch : undefined}
                          preferredFormat={preferredFormat}
                        />
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function openSidebarOverlay(open: boolean, onClose: () => void) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm md:hidden"
      onClick={onClose}
      aria-hidden="true"
    />
  );
}

export function DeepResearchWorkspace({ initialTaskId = null }: { initialTaskId?: string | null }) {
  const actorId = usePersonalActorId();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const searchParams = useSearchParams();
  const taskParam = searchParams.get('task') ?? initialTaskId;
  const authReady = hydrated && !authLoading;

  if (!authReady) {
    return (
      <AppShell constrainedViewport withFooter={false}>
        <div className="m-auto flex items-center gap-2 rounded-2xl border border-border/60 bg-card/70 px-5 py-4 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
          <p role="status">Đang kiểm tra phiên đăng nhập…</p>
        </div>
      </AppShell>
    );
  }

  return (
    <DeepResearchWorkspaceForActor
      key={actorId ?? 'guest'}
      actorId={actorId}
      initialTaskId={taskParam}
    />
  );
}
