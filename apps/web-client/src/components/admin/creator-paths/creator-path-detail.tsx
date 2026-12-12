'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import type {
  CreatorLearningPathAdminDetailDto,
  CreatorLearningPathAdminListItemDto,
  CreatorLearningPathDocument,
  CreatorLearningPathEntry,
  CreatorLearningPathSubmissionHistoryDto,
  CreatorPathFeedbackThreadDto,
} from '@lms/types';
import { getAdminCreatorPath, moderateAdminCreatorPath } from '@/app/actions/admin/creator-paths';
import { CreatorPathFeedback } from '@/components/admin/creator-paths/creator-path-feedback';
import { Button, LinkButton } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusMessage } from '@/components/ui/status-message';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { scheduleTask } from '@/lib/schedule-task';

type DetailTab = 'content' | 'feedback' | 'history';
type ModerationAction = 'HIDE' | 'UNHIDE';
const FALLBACK_LIST_HREF = '/admin/courses?tab=creatorPaths';
const SAFE_LIST_QUERY_KEYS = [
  'tab', 'pathSearch', 'pathStatus', 'pathModeration', 'pathFeedback', 'pathFrom', 'pathTo', 'pathPage',
] as const;

function safeListHref(value: string | null): string {
  if (!value) return FALLBACK_LIST_HREF;
  try {
    const url = new URL(value, 'https://nexedu.invalid');
    if (url.origin !== 'https://nexedu.invalid' || url.pathname !== '/admin/courses') return FALLBACK_LIST_HREF;
    const params = new URLSearchParams();
    params.set('tab', 'creatorPaths');
    for (const key of SAFE_LIST_QUERY_KEYS) {
      if (key === 'tab') continue;
      const entry = url.searchParams.get(key);
      if (entry !== null) params.set(key, entry);
    }
    return `/admin/courses?${params.toString()}`;
  } catch {
    return FALLBACK_LIST_HREF;
  }
}

function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return 'Chưa ghi nhận';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa ghi nhận';
  return date.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

function formatPrice(value: number | null): string {
  if (value === null) return 'Chưa có dữ liệu giá';
  if (value === 0) return 'Miễn phí';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value);
}

function creatorWorkflowLabel(status: CreatorLearningPathAdminListItemDto['status']): string {
  switch (status) {
    case 'DRAFT': return 'Có bản nháp mới';
    case 'SUBMITTED': return 'Bản mới đang chờ duyệt';
    case 'CHANGES_REQUESTED': return 'Bản mới cần chỉnh sửa';
    case 'REJECTED': return 'Bản gửi mới đã từ chối';
    case 'APPROVED': return 'Bản mới đã duyệt';
    case 'PUBLISHED': return 'Creator đang xuất bản';
    case 'ARCHIVED': return 'Creator đã lưu trữ';
    case 'DELETED': return 'Creator đã xóa';
  }
}

function pathDisplayStatus(path: CreatorLearningPathAdminListItemDto): string {
  if (path.publishedAt === null) return 'Chưa có bản xuất bản khả dụng';
  if (path.moderationStatus === 'HIDDEN') return 'Admin đã ẩn khỏi khám phá và lượt mua mới';
  if (path.archivedAt) return 'Creator đã lưu trữ lộ trình';
  return 'Bản xuất bản đang hiển thị';
}

function submissionStatusLabel(status: CreatorLearningPathSubmissionHistoryDto['status']): string {
  if (status === 'SUBMITTED') return 'Đã gửi duyệt';
  if (status === 'APPROVED') return 'Đã duyệt';
  if (status === 'REJECTED') return 'Đã từ chối';
  if (status === 'CHANGES_REQUESTED') return 'Yêu cầu chỉnh sửa';
  return 'Cập nhật khác';
}

function entryTypeLabel(entry: CreatorLearningPathEntry): string {
  switch (entry.kind) {
    case 'CONTENT': return 'Creator Content';
    case 'COURSE': return 'Khóa học';
    case 'SYSTEM_ITEM': return 'Mục tri thức';
    case 'EXTERNAL_FREE': return 'Tài nguyên miễn phí';
  }
}

function safeExternalHref(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPathDocument(value: unknown): value is CreatorLearningPathDocument {
  if (!isRecord(value) || typeof value.title !== 'string' || !Array.isArray(value.stages)) return false;
  return value.stages.every((stage) => isRecord(stage)
    && typeof stage.id === 'string'
    && typeof stage.title === 'string'
    && Array.isArray(stage.entries)
    && stage.entries.every((entry) => isRecord(entry)
      && typeof entry.id === 'string'
      && ['CONTENT', 'COURSE', 'SYSTEM_ITEM', 'EXTERNAL_FREE'].includes(String(entry.kind))));
}

function isAdminDetail(value: unknown): value is CreatorLearningPathAdminDetailDto {
  if (!isRecord(value) || !isRecord(value.path)) return false;
  const path = value.path;
  if (typeof path.id !== 'string' || typeof path.title !== 'string'
    || !['DRAFT', 'SUBMITTED', 'CHANGES_REQUESTED', 'REJECTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED', 'DELETED'].includes(String(path.status))
    || !['VISIBLE', 'HIDDEN'].includes(String(path.moderationStatus))
    || !(path.publicSnapshot === null || isPathDocument(path.publicSnapshot))) return false;
  if (!Array.isArray(value.publicationHistory) || !value.publicationHistory.every((publication) => isRecord(publication)
    && typeof publication.id === 'string'
    && typeof publication.revision === 'number'
    && isPathDocument(publication.snapshot))) return false;
  if (!Array.isArray(value.submissionHistory) || !value.submissionHistory.every((submission) => isRecord(submission)
    && typeof submission.id === 'string'
    && typeof submission.status === 'string'
    && typeof submission.createdAt === 'string'
    && isPathDocument(submission.snapshot))) return false;
  if (!Array.isArray(value.moderationHistory) || !value.moderationHistory.every((entry) => isRecord(entry)
    && typeof entry.id === 'string'
    && ['HIDE', 'UNHIDE'].includes(String(entry.action))
    && typeof entry.reason === 'string'
    && typeof entry.createdAt === 'string')) return false;
  if (!Array.isArray(value.feedbackThreads) || !value.feedbackThreads.every((thread) => isRecord(thread)
    && typeof thread.id === 'string'
    && typeof thread.subject === 'string'
    && ['WAITING_CREATOR', 'WAITING_ADMIN', 'RESOLVED'].includes(String(thread.status))
    && Array.isArray(thread.messages)
    && thread.messages.every((message) => isRecord(message)
      && typeof message.id === 'string'
      && typeof message.message === 'string'
      && ['ADMIN', 'CREATOR'].includes(String(message.authorRole))))) return false;
  return true;
}

function PathStateBadges({ path }: { path: CreatorLearningPathAdminListItemDto }) {
  const creatorArchived = Boolean(path.archivedAt);
  return (
    <div className="flex flex-wrap gap-1.5">
      <StatusBadge
        status={path.moderationStatus === 'HIDDEN' ? 'ARCHIVED' : 'ACTIVE'}
        customLabel={path.moderationStatus === 'HIDDEN' ? 'Admin đã ẩn' : 'Admin không ẩn'}
        size="sm"
      />
      <StatusBadge
        status={creatorArchived ? 'ARCHIVED' : 'PUBLISHED'}
        customLabel={creatorArchived ? (path.status === 'DELETED' ? 'Creator đã xóa' : 'Creator đã lưu trữ') : `Bản xuất bản v${path.publicRevision ?? '—'}`}
        size="sm"
      />
    </div>
  );
}

export function CreatorPathSnapshotPanel({ path, snapshot }: { path: CreatorLearningPathAdminListItemDto; snapshot: CreatorLearningPathDocument | null }) {
  if (!snapshot) {
    return <EmptyState title="Chưa có bản xuất bản khả dụng" description="Lịch sử này chưa có snapshot để xem." compact />;
  }

  const entryCount = snapshot.stages.reduce((count, stage) => count + stage.entries.length, 0);
  const learningOutcomes = snapshot.learningOutcomes?.filter((outcome) => outcome.trim().length > 0) ?? [];
  return (
    <div className="flex flex-col gap-4">
      <Card className="rounded-2xl border-border/70 bg-card/80">
        <CardHeader className="pb-3">
          <CardTitle className="break-words text-lg font-bold">{snapshot.title}</CardTitle>
          <p className="text-sm leading-6 text-muted-foreground">Bản xuất bản v{path.publicRevision ?? '—'} · {formatDate(path.publishedAt, true)}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {snapshot.description && <p className="whitespace-pre-wrap break-words text-sm leading-6 text-foreground">{snapshot.description}</p>}
          <dl className="grid grid-cols-1 gap-3 border-t border-border/60 pt-4 sm:grid-cols-2">
            <div><dt className="text-xs font-medium text-muted-foreground">Mục tiêu</dt><dd className="mt-1 break-words text-sm text-foreground">{snapshot.goal || 'Chưa ghi mục tiêu'}</dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">Đối tượng</dt><dd className="mt-1 break-words text-sm text-foreground">{snapshot.targetAudience || 'Chưa ghi đối tượng'}</dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">Chế độ học</dt><dd className="mt-1 text-sm text-foreground">{snapshot.learningMode === 'SEQUENTIAL' ? 'Tuần tự' : 'Tự do'}</dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">Thời lượng dự kiến</dt><dd className="mt-1 text-sm text-foreground">{snapshot.estimatedHours === null ? 'Chưa ước lượng' : `${snapshot.estimatedHours} giờ`}</dd></div>
          </dl>
          {snapshot.prerequisites.length > 0 && (
            <div className="border-t border-border/60 pt-4">
              <h3 className="text-sm font-semibold text-foreground">Điều kiện đầu vào</h3>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-6 text-muted-foreground">
                {snapshot.prerequisites.map((prerequisite, index) => <li key={`${index}-${prerequisite}`} className="break-words">{prerequisite}</li>)}
              </ul>
            </div>
          )}
          {learningOutcomes.length > 0 && (
            <div className="border-t border-border/60 pt-4">
              <h3 className="text-sm font-semibold text-foreground">Người học sẽ nhận được gì?</h3>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-6 text-muted-foreground">
                {learningOutcomes.map((outcome, index) => (
                  <li key={`${index}-${outcome}`} className="break-words">{outcome.trim()}</li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="creator-path-stages-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h3 id="creator-path-stages-heading" className="text-base font-bold text-foreground">Nội dung theo chặng</h3>
          <p className="text-sm text-muted-foreground">{snapshot.stages.length} chặng · {entryCount} mục</p>
        </div>
        {snapshot.stages.length === 0 ? (
          <EmptyState title="Bản xuất bản chưa có chặng" description="Snapshot hiện tại không chứa mục học nào." compact />
        ) : (
          <ol className="flex flex-col gap-3">
            {snapshot.stages.map((stage, index) => (
              <li key={stage.id}>
                <Card className="rounded-2xl border-border/70 bg-card/80">
                  <CardHeader className="pb-3">
                    <CardTitle className="break-words text-base font-bold">{index + 1}. {stage.title}</CardTitle>
                    {stage.description && <p className="break-words text-sm leading-6 text-muted-foreground">{stage.description}</p>}
                  </CardHeader>
                  <CardContent>
                    {stage.entries.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Chặng này chưa có mục học.</p>
                    ) : (
                      <ol className="flex flex-col gap-2">
                        {stage.entries.map((entry) => {
                          const externalHref = entry.kind === 'EXTERNAL_FREE' ? safeExternalHref(entry.url) : null;
                          return (
                            <li key={entry.id} className="rounded-xl border border-border/60 bg-background/70 p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-primary">{entryTypeLabel(entry)}</span>
                                {externalHref && <a href={externalHref} target="_blank" rel="noreferrer" className="text-xs font-semibold text-primary underline underline-offset-4">Mở nguồn</a>}
                              </div>
                              <p className="mt-1 break-words text-sm leading-6 text-foreground">
                                {entry.kind === 'EXTERNAL_FREE' ? entry.title : entry.context}
                              </p>
                              {entry.kind === 'EXTERNAL_FREE' && <p className="mt-1 break-all text-xs text-muted-foreground">{entry.url}</p>}
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ol>
        )}
        <p className="text-xs leading-5 text-muted-foreground">Bản xuất bản giữ thứ tự và tham chiếu nội dung tại thời điểm phát hành. Quyền truy cập của người học được xác định theo giao dịch và bản đăng ký hiện có.</p>
      </section>
    </div>
  );
}

function HistoryPanel({ detail }: { detail: CreatorLearningPathAdminDetailDto }) {
  const publications = [...detail.publicationHistory].sort((a, b) => b.revision - a.revision);
  const submissions = [...detail.submissionHistory].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const moderation = [...detail.moderationHistory].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="creator-path-publications-heading" className="flex flex-col gap-3">
        <h3 id="creator-path-publications-heading" className="text-base font-bold text-foreground">Lịch sử xuất bản</h3>
        {publications.length === 0 ? (
          <EmptyState title="Chưa ghi nhận lần xuất bản" description="Lịch sử phát hành sẽ xuất hiện tại đây." compact />
        ) : (
          <ol className="flex flex-col gap-2">
            {publications.map((publication) => (
              <li key={publication.id}>
                <Card className="rounded-xl border-border/70 bg-card/80">
                  <CardContent className="flex flex-wrap items-start justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="break-words font-semibold text-foreground">Bản v{publication.revision}: {publication.snapshot.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{publication.snapshot.stages.length} chặng · {publication.snapshot.stages.reduce((count, stage) => count + stage.entries.length, 0)} mục · bản nháp v{publication.draftRevision}</p>
                    </div>
                    <time className="shrink-0 text-xs text-muted-foreground" dateTime={publication.publishedAt}>{formatDate(publication.publishedAt, true)}</time>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="creator-path-submission-history-heading" className="flex flex-col gap-3">
        <h3 id="creator-path-submission-history-heading" className="text-base font-bold text-foreground">Lịch sử bản gửi duyệt</h3>
        {submissions.length === 0 ? (
          <EmptyState title="Chưa có bản gửi duyệt" description="Các lần gửi và quyết định review sẽ xuất hiện tại đây." compact />
        ) : (
          <ol className="flex flex-col gap-2">
            {submissions.map((submission) => (
              <li key={submission.id}>
                <Card className="rounded-xl border-border/70 bg-card/80">
                  <CardContent className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={submission.status} customLabel={submissionStatusLabel(submission.status)} size="sm" />
                        <span className="text-xs text-muted-foreground">Bản nháp v{submission.draftRevision} · {submission.snapshot.title}</span>
                      </div>
                      {submission.reason && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground">{submission.reason}</p>}
                    </div>
                    <div className="text-xs leading-5 text-muted-foreground">
                      <p>Gửi: {formatDate(submission.createdAt, true)}</p>
                      {submission.reviewedAt && <p>Rà soát: {formatDate(submission.reviewedAt, true)}</p>}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="creator-path-moderation-history-heading" className="flex flex-col gap-3">
        <h3 id="creator-path-moderation-history-heading" className="text-base font-bold text-foreground">Lịch sử ẩn và hiển thị</h3>
        {moderation.length === 0 ? (
          <EmptyState title="Chưa có lần thay đổi hiển thị" description="Các quyết định ẩn hoặc hiện lại của Admin sẽ xuất hiện tại đây." compact />
        ) : (
          <ol className="flex flex-col gap-2">
            {moderation.map((entry) => (
              <li key={entry.id}>
                <Card className="rounded-xl border-border/70 bg-card/80">
                  <CardContent className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-start">
                    <div>
                      <p className="font-semibold text-foreground">{entry.action === 'HIDE' ? 'Admin đã ẩn lộ trình' : 'Admin đã hiển thị lại lộ trình'}</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{entry.reason}</p>
                    </div>
                    <time className="text-xs text-muted-foreground" dateTime={entry.createdAt}>{formatDate(entry.createdAt, true)}</time>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

export function CreatorPathDetail() {
  const params = useParams<{ pathId: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const pathId = typeof params?.pathId === 'string' ? params.pathId : '';
  const returnHref = safeListHref(searchParams.get('returnTo'));
  const tabParam = searchParams.get('tab');
  const activeTab: DetailTab = tabParam === 'feedback' || tabParam === 'history' ? tabParam : 'content';
  const selectedThreadId = activeTab === 'feedback' ? searchParams.get('threadId') : null;
  const [detail, setDetail] = useState<CreatorLearningPathAdminDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [moderationError, setModerationError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pendingAction, setPendingAction] = useState<ModerationAction | null>(null);
  const [reason, setReason] = useState('');
  const [moderating, setModerating] = useState(false);
  const hasData = useRef(false);
  const moderationCommand = useRef<{ key: string; id: string } | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    let active = true;
    const cancel = scheduleTask(() => {
      if (hasData.current) setRefreshing(true);
      else setLoading(true);
      setLoadError(null);
      void (async () => {
        try {
          const result = await getAdminCreatorPath(pathId);
          if (!active) return;
          if (!result.success || !result.data) {
            setLoadError(result.message || 'Không tải được thông tin lộ trình. Hãy thử lại.');
            return;
          }
          if (!isAdminDetail(result.data)) {
            setLoadError('Thông tin lộ trình chưa tải đúng định dạng. Hãy tải lại sau ít phút.');
            return;
          }
          setDetail(result.data);
          hasData.current = true;
        } catch {
          if (active) setLoadError('Không kết nối được để tải thông tin lộ trình. Hãy thử lại.');
        } finally {
          if (active) {
            setLoading(false);
            setRefreshing(false);
          }
        }
      })();
    }, 0);
    return () => {
      active = false;
      cancel();
    };
  }, [attempt, pathId]);

  function openModeration(action: ModerationAction) {
    setReason('');
    setModerationError(null);
    setPendingAction(action);
  }

  async function confirmModeration() {
    if (!detail || !pendingAction) return false;
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5 || trimmedReason.length > 1000) return false;
    const key = `${pathId}:${detail.path.moderationVersion}:${pendingAction}:${trimmedReason}`;
    const commandId = moderationCommand.current?.key === key
      ? moderationCommand.current.id
      : crypto.randomUUID();
    moderationCommand.current = { key, id: commandId };
    setModerating(true);
    setModerationError(null);
    try {
      const result = await moderateAdminCreatorPath(pathId, {
        commandId,
        expectedModerationVersion: detail.path.moderationVersion,
        action: pendingAction,
        reason: trimmedReason,
      });
      if (!result.success) {
        setModerationError(result.code === 409
          ? 'Trạng thái lộ trình vừa thay đổi. Đang tải lại dữ liệu; hãy kiểm tra rồi xác nhận lại.'
          : result.message || 'Chưa cập nhật được trạng thái hiển thị. Hãy thử lại.');
        if (result.code === 409) setAttempt((value) => value + 1);
        return false;
      }
      moderationCommand.current = null;
      setPendingAction(null);
      setReason('');
      toast('success', pendingAction === 'HIDE' ? 'Đã ẩn lộ trình' : 'Đã hiển thị lại lộ trình', pendingAction === 'HIDE'
        ? 'Lộ trình không còn xuất hiện trong khám phá và lượt mua mới. Quyền hiện có của người học vẫn được giữ.'
        : 'Trạng thái lưu trữ do Creator đặt vẫn được giữ nguyên.');
      setAttempt((value) => value + 1);
      return true;
    } catch {
      setModerationError('Chưa cập nhật được trạng thái hiển thị. Hãy thử lại.');
      return false;
    } finally {
      setModerating(false);
    }
  }

  function updateThread(thread: CreatorPathFeedbackThreadDto) {
    setDetail((current) => {
      if (!current) return current;
      const exists = current.feedbackThreads.some((item) => item.id === thread.id);
      const previous = current.feedbackThreads.find((item) => item.id === thread.id);
      const openFeedbackCount = current.path.openFeedbackCount
        + (!previous && thread.status !== 'RESOLVED' ? 1 : 0)
        + (previous?.status === 'RESOLVED' && thread.status !== 'RESOLVED' ? 1 : 0)
        - (previous && previous.status !== 'RESOLVED' && thread.status === 'RESOLVED' ? 1 : 0);
      return {
        ...current,
        feedbackThreads: exists
          ? current.feedbackThreads.map((item) => item.id === thread.id ? thread : item)
          : [thread, ...current.feedbackThreads],
        path: {
          ...current.path,
          openFeedbackCount,
        },
      };
    });
  }

  const tabs: Array<{ key: DetailTab; label: string }> = [
    { key: 'content', label: 'Bản xuất bản' },
    { key: 'feedback', label: 'Góp ý riêng' },
    { key: 'history', label: 'Lịch sử' },
  ];

  function selectTab(tab: DetailTab) {
    const next = new URLSearchParams(searchParams.toString());
    next.set('tab', tab);
    if (tab !== 'feedback') next.delete('threadId');
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? tabs.length - 1
        : (currentIndex + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
    selectTab(tabs[nextIndex].key);
    tabRefs.current[nextIndex]?.focus();
  }

  if (loading && !detail) {
    return <LoadingState title="Đang tải lộ trình Creator..." description="Đang lấy bản xuất bản và lịch sử vận hành." />;
  }

  if (!detail) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader eyebrow="Nội dung Creator" title="Chi tiết lộ trình" actions={<LinkButton href={returnHref} variant="outline"><ArrowLeft aria-hidden="true" />Quay lại danh sách</LinkButton>} />
        <ErrorState title="Chưa tải được lộ trình" description={loadError || 'Không tìm thấy lộ trình này.'} onRetry={() => setAttempt((value) => value + 1)} />
      </div>
    );
  }

  const { path } = detail;
  const snapshotTitle = path.publicSnapshot?.title || path.title;
  const creatorArchived = Boolean(path.archivedAt);
  const feedbackCount = detail.feedbackThreads.filter((thread) => thread.status !== 'RESOLVED').length;

  return (
    <div className="flex min-w-0 flex-col gap-5" aria-busy={refreshing}>
      <PageHeader
        eyebrow="Vận hành nội dung Creator"
        title={snapshotTitle}
        description={pathDisplayStatus(path)}
        variant="workspace"
        status={<PathStateBadges path={path} />}
        actions={(
          <>
            <LinkButton href={returnHref} variant="outline"><ArrowLeft aria-hidden="true" />Quay lại danh sách</LinkButton>
            {path.moderationStatus === 'HIDDEN' ? (
              <Button type="button" variant="outline" onClick={() => openModeration('UNHIDE')} disabled={moderating || refreshing}>
                <Eye aria-hidden="true" />Hiện lại lộ trình
              </Button>
            ) : (
              <Button type="button" variant="destructive" onClick={() => openModeration('HIDE')} disabled={moderating || refreshing}>
                <EyeOff aria-hidden="true" />Ẩn lộ trình
              </Button>
            )}
          </>
        )}
      />

      {refreshing && <p role="status" className="text-xs font-medium text-muted-foreground">Đang cập nhật trạng thái…</p>}
      {loadError && <div className="flex flex-wrap items-center justify-between gap-2"><StatusMessage type="error" message={loadError} /><Button type="button" variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)}>Tải lại</Button></div>}

      <Card className="rounded-2xl border-border/70 bg-card/80">
        <CardContent className="grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
          <div><p className="text-xs font-medium text-muted-foreground">Creator</p><p className="mt-1 break-words text-sm font-semibold text-foreground">{path.creatorName?.trim() || 'Creator chưa cập nhật tên'}</p></div>
          <div><p className="text-xs font-medium text-muted-foreground">Số nội dung</p><p className="mt-1 text-sm font-semibold text-foreground">{path.contentCount} mục</p></div>
          <div><p className="text-xs font-medium text-muted-foreground">Chế độ</p><p className="mt-1 text-sm font-semibold text-foreground">{path.learningMode === 'SEQUENTIAL' ? 'Tuần tự' : 'Tự do'}</p></div>
          <div><p className="text-xs font-medium text-muted-foreground">Giá</p><p className="mt-1 text-sm font-semibold text-foreground">{formatPrice(path.priceVnd)}</p></div>
          <div><p className="text-xs font-medium text-muted-foreground">Ngày xuất bản</p><p className="mt-1 text-sm text-foreground">{formatDate(path.publishedAt, true)}</p></div>
          <div><p className="text-xs font-medium text-muted-foreground">Góp ý đang mở</p><p className="mt-1 text-sm font-semibold text-foreground">{feedbackCount}</p></div>
          {path.adminHiddenAt && <div><p className="text-xs font-medium text-muted-foreground">Admin đã ẩn từ</p><p className="mt-1 text-sm text-foreground">{formatDate(path.adminHiddenAt, true)}</p></div>}
          {path.moderationReason && <div className="sm:col-span-2"><p className="text-xs font-medium text-muted-foreground">Lý do ẩn gần nhất</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{path.moderationReason}</p></div>}
          {creatorArchived && <div className="sm:col-span-2 lg:col-span-3"><p className="text-sm leading-6 text-muted-foreground">Creator đã lưu trữ lộ trình. Hiện lại trên Admin không khôi phục trạng thái lưu trữ do Creator đặt.</p></div>}
          {path.status !== 'PUBLISHED' && path.status !== 'ARCHIVED' && <div className="sm:col-span-2 lg:col-span-3"><p className="text-xs leading-5 text-muted-foreground">Trạng thái bản chỉnh sửa mới: {creatorWorkflowLabel(path.status)}. Thông tin bên dưới vẫn đọc từ bản xuất bản v{path.publicRevision ?? '—'}.</p></div>}
        </CardContent>
      </Card>

      <div role="tablist" aria-label="Thông tin lộ trình" className="flex flex-wrap gap-1 border-b border-border/70">
        {tabs.map((tab, index) => (
          <button
            key={tab.key}
            ref={(element) => { tabRefs.current[index] = element; }}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            aria-controls={`creator-path-tabpanel-${tab.key}`}
            id={`creator-path-tab-${tab.key}`}
            tabIndex={activeTab === tab.key ? 0 : -1}
            onClick={() => selectTab(tab.key)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
            className={`min-h-11 rounded-t-lg border-b-2 px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeTab === tab.key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            {tab.label}{tab.key === 'feedback' ? ` (${detail.feedbackThreads.length})` : ''}
          </button>
        ))}
      </div>

      <section
        role="tabpanel"
        id="creator-path-tabpanel-content"
        aria-labelledby="creator-path-tab-content"
        tabIndex={0}
        hidden={activeTab !== 'content'}
        className="min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CreatorPathSnapshotPanel path={path} snapshot={path.publicSnapshot} />
      </section>
      <section
        role="tabpanel"
        id="creator-path-tabpanel-feedback"
        aria-labelledby="creator-path-tab-feedback"
        tabIndex={0}
        hidden={activeTab !== 'feedback'}
        className="min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CreatorPathFeedback path={path} threads={detail.feedbackThreads} selectedThreadId={selectedThreadId} onThreadChange={updateThread} onReload={() => setAttempt((value) => value + 1)} />
      </section>
      <section
        role="tabpanel"
        id="creator-path-tabpanel-history"
        aria-labelledby="creator-path-tab-history"
        tabIndex={0}
        hidden={activeTab !== 'history'}
        className="min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <HistoryPanel detail={detail} />
      </section>

      <Dialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open && !moderating) {
            setPendingAction(null);
            setReason('');
            setModerationError(null);
          }
        }}
        aria-labelledby="creator-path-moderation-title"
        aria-describedby="creator-path-moderation-description"
      >
        <DialogContent onClose={!moderating ? () => {
          setPendingAction(null);
          setReason('');
          setModerationError(null);
        } : undefined}>
          <DialogHeader>
            <DialogTitle id="creator-path-moderation-title">{pendingAction === 'HIDE' ? 'Ẩn lộ trình khỏi khám phá' : 'Hiển thị lại lộ trình'}</DialogTitle>
            <DialogDescription id="creator-path-moderation-description">
              {pendingAction === 'HIDE'
                ? 'Lộ trình sẽ không xuất hiện trong khám phá và lượt mua mới. Quyền học, manifest và tiến độ người học đã có vẫn được giữ nguyên.'
                : creatorArchived
                  ? 'Lộ trình sẽ không còn bị ẩn bởi Admin. Trạng thái lưu trữ do Creator đặt vẫn giữ nguyên.'
                  : 'Lộ trình sẽ được hiển thị lại cho khám phá và lượt mua mới.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 py-4">
            <label htmlFor="creator-path-moderation-reason" className="text-sm font-semibold text-foreground">
              {pendingAction === 'HIDE' ? 'Lý do ẩn' : 'Lý do hiển thị lại'}
            </label>
            <Textarea
              id="creator-path-moderation-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={5}
              maxLength={1000}
              required
              disabled={moderating}
              rows={3}
              placeholder="Ghi rõ lý do để lưu lịch sử vận hành."
            />
            <p className="text-xs text-muted-foreground">Nhập từ 5 đến 1.000 ký tự.</p>
          </div>
          {moderationError && <StatusMessage type="error" message={moderationError} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingAction(null)} disabled={moderating}>Hủy</Button>
            <Button
              type="button"
              variant={pendingAction === 'HIDE' ? 'destructive' : 'default'}
              onClick={() => void confirmModeration()}
              disabled={moderating || reason.trim().length < 5 || reason.trim().length > 1000}
              loading={moderating}
            >
              {pendingAction === 'HIDE' ? 'Ẩn lộ trình' : 'Hiện lại lộ trình'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
