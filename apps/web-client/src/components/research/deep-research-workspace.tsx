'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Check,
  Loader2,
  MessageSquare,
  Monitor,
  Moon,
  PanelLeft,
  Plus,
  ShieldAlert,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { ResearchViewV1 } from '@lms/types';
import { Agent2Avatar } from '@/components/ai/agent-identities';
import {
  AiWorkspaceAuthLoading,
  AiWorkspaceCrossLinks,
  AiWorkspaceFrame,
} from '@/components/ai/ai-workspace-shell';
import {
  AI_WORKSPACE_THEME_LABELS,
  useAiWorkspaceTheme,
} from './ai-workspace-theme';
import { useResearchActivity } from './use-research-activity';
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
  seeds?: string[];
  researchMode?: 'APP_BLUEPRINT' | 'TECH_DECISION';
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
  {
    label: 'SSRC Demo: PostgreSQL 17 vs 16 (JSON_TABLE)',
    goal: '[SSRC Demo] Kiểm tra cấu trúc hỗ trợ JSON_TABLE giữa PostgreSQL 17 và PostgreSQL 16 theo tài liệu chính thức.',
    seeds: [
      'https://www.postgresql.org/docs/17/functions-json.html',
      'https://www.postgresql.org/docs/16/functions-json.html',
    ],
    researchMode: 'TECH_DECISION',
  },
  {
    label: 'SSRC Demo: Hoãn kết luận khi thiếu bằng chứng (DEFER)',
    goal: '[SSRC Demo] Kiểm tra cấu trúc tiêu chí bắt buộc chưa có bằng chứng khớp phạm vi (DEFER).',
    seeds: ['https://www.postgresql.org/docs/17/functions-json.html'],
    researchMode: 'TECH_DECISION',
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
  const { preference: themePreference, cyclePreference } = useAiWorkspaceTheme();
  const researchActivity = useResearchActivity();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [composingNew, setComposingNew] = useState(!initialTaskId);
  const [preferredFormat, setPreferredFormat] = useState<'PDF' | 'MARKDOWN'>('PDF');
  const [copiedTaskId, setCopiedTaskId] = useState<string | null>(null);
  const [prefillDraft, setPrefillDraft] = useState<ResearchRetryDraft | null>(null);
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);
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

  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), []);
  const handleOpenSidebar = useCallback(() => setSidebarOpen(true), []);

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
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedTaskId((curr) => (curr === task.id ? null : curr));
      }, 2_500);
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

  const sidebarContent = (
    <>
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
          onClick={handleCloseSidebar}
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
            {research.tasks.map((item) => (
              <ResearchHistoryItem key={item.id} task={item} selected={shownTask?.id === item.id} onSelect={handleSelectTask} />
            ))}
            {research.nextCursor && (
              <Button type="button" variant="ghost" size="sm" loading={research.loadingMore} onClick={() => void research.loadMore()}>
                Tải thêm
              </Button>
            )}
          </div>
        )}
      </div>

      <AiWorkspaceCrossLinks current="research" />
    </>
  );

  return (
    <AiWorkspaceFrame
      sidebarOpen={sidebarOpen}
      onOpenSidebar={handleOpenSidebar}
      onCloseSidebar={handleCloseSidebar}
      sidebarId="research-workspace-sidebar"
      sidebarLabel="Lịch sử nghiên cứu công nghệ"
      sidebarContent={sidebarContent}
      sidebarToggleRef={sidebarToggleRef}
      headerAvatar={<Agent2Avatar className="size-8" />}
      headerTitle={shownTask ? shownTask.goal : 'Không gian Nghiên cứu Công nghệ'}
      headerSubtitle="Tổng hợp bằng chứng từ tài liệu chính thức & Catalog NexEdu"
      headerActions={
        <div className="flex items-center gap-1.5">
          {researchActivity.activeTasks.length > 1 && (
            <span
              data-testid="research-other-active-badge"
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-info/35 bg-info/10 px-2.5 text-xs font-semibold text-info"
            >
              <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Đang chạy: {researchActivity.activeTasks.length}</span>
            </span>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="workspace-theme-toggle"
            aria-label={`Giao diện: ${AI_WORKSPACE_THEME_LABELS[themePreference]}. Bấm để đổi giao diện`}
            title={`Giao diện: ${AI_WORKSPACE_THEME_LABELS[themePreference]}`}
            onClick={cyclePreference}
            className="h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            {themePreference === 'dark' ? (
              <Moon className="size-3.5" aria-hidden="true" />
            ) : themePreference === 'system' ? (
              <Monitor className="size-3.5" aria-hidden="true" />
            ) : (
              <Sun className="size-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Giao diện</span>
          </Button>
          {shownTask?.conversationId && (
            <Button asChild variant="outline" size="sm" className="h-8 shrink-0 gap-1.5 text-xs">
              <Link href={`/my-roadmaps/operator?conversation=${encodeURIComponent(shownTask.conversationId)}`}>
                <MessageSquare className="size-3.5 text-primary" aria-hidden="true" />
                <span>Quay lại hội thoại</span>
              </Link>
            </Button>
          )}
          {actorId && !activeTask && !showForm ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={cn('h-8 shrink-0 gap-1.5 text-xs', sidebarOpen && 'md:hidden')}
              onClick={handleNewResearch}
            >
              <Plus className="size-3.5 text-primary" aria-hidden="true" />
              <span>Nghiên cứu mới</span>
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8 md:py-10">
        <div className={cn('mx-auto w-full max-w-4xl space-y-6', showForm && !pendingRequest && 'my-auto')}>
          {!actorId ? (
            <div className="mx-auto max-w-2xl rounded-2xl border border-border/70 bg-card/90 p-6 shadow-xs backdrop-blur-md md:p-8">
              <div className="flex items-start gap-3.5">
                <Agent2Avatar className="size-11" />
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
                    Trợ lý Nghiên cứu Công nghệ &amp; Kiến trúc
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    Tra cứu tài liệu kỹ thuật chính thức, so sánh lựa chọn công nghệ có dẫn chứng và xây dựng định hướng kiến trúc theo ràng buộc thực tế.
                  </p>
                </div>
              </div>

              <ul className="mt-5 space-y-2 border-t border-border/60 pt-4 text-sm text-foreground/90">
                {[
                  'Đề xuất kiến trúc ứng dụng, tech stack và phạm vi MVP theo đội ngũ & ngân sách.',
                  'So sánh công nghệ có dẫn chứng rõ ràng, phân biệt sự thật đã xác minh và khuyến nghị.',
                  'Gắn kết kỹ năng cần học trực tiếp với hệ thống Catalog NexEdu.',
                ].map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>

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
                          try {
                            const created = await research.startResearch(params);
                            if (created) {
                              setComposingNew(false);
                              setPrefillDraft(null);
                              syncTaskUrl(created.id);
                            }
                            return created;
                          } finally {
                            setPendingRequest(null);
                          }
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
                                researchMode: preset.researchMode ?? 'APP_BLUEPRINT',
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
                                seeds: preset.seeds ?? [],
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
    </AiWorkspaceFrame>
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
    return <AiWorkspaceAuthLoading />;
  }

  return (
    <DeepResearchWorkspaceForActor
      key={actorId ?? 'guest'}
      actorId={actorId}
      initialTaskId={taskParam}
    />
  );
}
