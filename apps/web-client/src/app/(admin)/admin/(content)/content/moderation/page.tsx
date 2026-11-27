'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  MessageSquareText,
  ShieldAlert,
  Star,
  Unlock,
} from 'lucide-react';
import {
  getAdminQaDetailAction,
  getAdminQaQuestionsAction,
  moderateAdminQaAnswerAction,
  moderateAdminQaQuestionAction,
  type AdminQaDetailDto,
  type AdminQaQuestionItemDto,
} from '@/app/actions/admin/learning';
import type { PaginationDto } from '@/app/actions/admin/types';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDataState, AdminDrawer, AdminToolbar } from '@/components/admin/admin-primitives';
import { CourseFaqReportQueue } from '@/components/admin/course-faq-report-queue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';

type ModerationTab = 'qa' | 'faq' | 'reviews';
type QaActionType = 'HIDE' | 'UNHIDE' | 'LOCK' | 'UNLOCK';

const ICT_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

const ACTION_LABELS: Record<QaActionType, string> = {
  HIDE: 'Ẩn câu hỏi',
  UNHIDE: 'Hiện lại câu hỏi',
  LOCK: 'Khóa thảo luận',
  UNLOCK: 'Mở khóa thảo luận',
};

export default function AdminContentModerationPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: ModerationTab = rawTab === 'faq' || rawTab === 'reviews' ? rawTab : 'qa';

  const [questions, setQuestions] = useState<AdminQaQuestionItemDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [pendingModeration, setPendingModeration] = useState<{
    item: AdminQaQuestionItemDto;
    action: QaActionType;
  } | null>(null);
  const [reason, setReason] = useState('');
  const [moderating, setModerating] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailQuestionId, setDetailQuestionId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<AdminQaDetailDto | null>(null);
  const [answerModTarget, setAnswerModTarget] = useState<{ answerId: string; action: 'HIDE' | 'UNHIDE' } | null>(null);
  const [answerReason, setAnswerReason] = useState('');

  async function openQaDetail(item: AdminQaQuestionItemDto) {
    setDetailQuestionId(item.id);
    setDetailOpen(true);
    setDetailData(null);
    setDetailError(null);
    setDetailLoading(true);
    const res = await getAdminQaDetailAction(item.id);
    setDetailLoading(false);
    if (res.success && res.data) {
      setDetailData(res.data);
    } else {
      setDetailError(res.message || 'Chưa tải được chi tiết Hỏi đáp.');
    }
  }

  const loadQuestions = useCallback(async () => {
    if (activeTab !== 'qa') return;
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminQaQuestionsAction({
        page,
        limit: 20,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      });
      if (res.success && res.data) {
        setQuestions(res.data.items);
        setPagination(res.data.pagination);
      } else {
        setError(res.message || 'Chưa thể tải danh sách Hỏi đáp.');
      }
    } catch {
      setError('Chưa thể tải danh sách Hỏi đáp.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, search, statusFilter]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  function switchTab(nextTab: ModerationTab) {
    const next = new URLSearchParams(searchParams.toString());
    if (nextTab === 'qa') next.delete('tab');
    else next.set('tab', nextTab);
    const qs = next.toString();
    router.replace(`/admin/content/moderation${qs ? `?${qs}` : ''}`, { scroll: false });
  }

  async function handleConfirmModeration() {
    if (!pendingModeration || moderating) return false;
    setModerating(true);
    try {
      const res = await moderateAdminQaQuestionAction(pendingModeration.item.id, {
        action: pendingModeration.action,
        reason: reason.trim(),
      });
      if (res.success) {
        toast('success', 'Đã cập nhật kiểm duyệt Q&A', ACTION_LABELS[pendingModeration.action]);
        setReason('');
        await loadQuestions();
        return true;
      }
      toast('error', 'Kiểm duyệt thất bại', res.message || 'Vui lòng thử lại.');
      return false;
    } finally {
      setModerating(false);
    }
  }

  const isFiltered = Boolean(search.trim() || statusFilter);

  return (
    <div className="space-y-5 pb-4">
      <AdminPageHeader
        eyebrow="Nội dung & Chất lượng"
        title="Kiểm duyệt chất lượng & Q&A"
        description="Kiểm duyệt câu hỏi/thảo luận học tập (Q&A), xử lý báo cáo FAQ và theo dõi đánh giá khóa học."
      />

      <nav
        aria-label="Phân mục kiểm duyệt chất lượng"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-white/80 bg-card/85 p-1 shadow-xs"
      >
        {[
          { id: 'qa' as const, label: 'Hỏi đáp (Q&A)', icon: MessageSquareText },
          { id: 'faq' as const, label: 'Báo cáo FAQ', icon: ShieldAlert },
          { id: 'reviews' as const, label: 'Đánh giá', icon: Star },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'
              }`}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {activeTab === 'qa' && (
        <>
          <AdminToolbar
            searchValue={search}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            searchPlaceholder="Tìm tiêu đề, nội dung, mã người dùng hoặc khóa học..."
            filters={
              <SoftSelect
                aria-label="Lọc trạng thái câu hỏi"
                size="sm"
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                options={[
                  { label: 'Tất cả trạng thái', value: '' },
                  { label: 'Đang hiển thị', value: 'VISIBLE' },
                  { label: 'Đã ẩn', value: 'HIDDEN' },
                  { label: 'Đã khóa thảo luận', value: 'LOCKED' },
                ]}
              />
            }
            activeChips={[
              ...(search.trim()
                ? [{ key: 'search', label: `Từ khóa: ${search.trim()}`, onRemove: () => setSearch('') }]
                : []),
              ...(statusFilter
                ? [{ key: 'status', label: `Trạng thái: ${statusFilter}`, onRemove: () => setStatusFilter('') }]
                : []),
            ]}
            onReset={() => {
              setSearch('');
              setStatusFilter('');
              setPage(1);
            }}
          />

          <AdminDataState
            loading={loading}
            error={error}
            onRetry={() => void loadQuestions()}
            empty={!loading && !error && questions.length === 0}
            isFiltered={isFiltered}
            onClearFilters={() => {
              setSearch('');
              setStatusFilter('');
              setPage(1);
            }}
          >
            <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
              <CardContent className="p-0">
                <Table className="min-w-[880px]" aria-label="Danh sách câu hỏi Q&A">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Câu hỏi & Nội dung</TableHead>
                      <TableHead className="text-xs">Người hỏi</TableHead>
                      <TableHead className="text-xs">Tương tác</TableHead>
                      <TableHead className="text-xs">Trạng thái</TableHead>
                      <TableHead className="text-xs">Ngày tạo</TableHead>
                      <TableHead className="text-right text-xs">Kiểm duyệt</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {questions.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="max-w-md text-xs">
                          <p className="font-semibold text-foreground">{item.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-muted-foreground">{item.content}</p>
                          {item.courseId && (
                            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                              Course: {item.courseId.slice(0, 10)}…
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          <Link href={`/admin/users/${item.userId}`} className="font-semibold text-primary hover:underline">
                            {item.userId.slice(0, 12)}…
                          </Link>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {item._count.answers} trả lời · {item._count.reports} báo cáo
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1.5">
                            <StatusBadge status={item.isHidden ? 'HIDDEN' : 'VISIBLE'} size="sm" />
                            {item.lockedAt && <StatusBadge status="LOCKED" size="sm" />}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {ICT_DATE_TIME.format(new Date(item.createdAt))}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void openQaDetail(item)}
                              className="h-8 px-2.5 text-xs"
                            >
                              Chi tiết ({item._count.answers})
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setReason('');
                                setPendingModeration({
                                  item,
                                  action: item.isHidden ? 'UNHIDE' : 'HIDE',
                                });
                              }}
                              className="h-8 gap-1 px-2.5 text-xs"
                            >
                              {item.isHidden ? (
                                <>
                                  <Eye className="size-3.5" aria-hidden="true" />
                                  Hiện
                                </>
                              ) : (
                                <>
                                  <EyeOff className="size-3.5" aria-hidden="true" />
                                  Ẩn
                                </>
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setReason('');
                                setPendingModeration({
                                  item,
                                  action: item.lockedAt ? 'UNLOCK' : 'LOCK',
                                });
                              }}
                              className="h-8 gap-1 px-2.5 text-xs"
                            >
                              {item.lockedAt ? (
                                <>
                                  <Unlock className="size-3.5" aria-hidden="true" />
                                  Mở khóa
                                </>
                              ) : (
                                <>
                                  <Lock className="size-3.5" aria-hidden="true" />
                                  Khóa
                                </>
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>

              {pagination && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-5 py-3.5">
                  <p className="text-xs text-muted-foreground">
                    Trang {pagination.page} / {pagination.totalPages} ·{' '}
                    {pagination.total.toLocaleString('vi-VN')} câu hỏi
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pagination.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                      Trước
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pagination.page >= pagination.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Sau
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          </AdminDataState>
        </>
      )}

      {activeTab === 'faq' && <CourseFaqReportQueue />}

      {activeTab === 'reviews' && (
        <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
          <CardHeader className="border-b border-border/60 pb-3">
            <CardTitle className="text-sm font-bold">Hàng đợi kiểm duyệt Đánh giá khóa học</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-4">
            <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
              Xem xét các đánh giá bị gắn cờ, ẩn hoặc khôi phục đánh giá theo quyết định kiểm duyệt của Catalog owner.
            </p>
            <Link
              href="/admin/reviews"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Mở hàng đợi Đánh giá
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingModeration)}
        onClose={() => {
          if (!moderating) setPendingModeration(null);
        }}
        onConfirm={handleConfirmModeration}
        title={pendingModeration ? ACTION_LABELS[pendingModeration.action] : 'Kiểm duyệt Q&A'}
        message={
          pendingModeration
            ? `Xác nhận ${ACTION_LABELS[pendingModeration.action].toLowerCase()} cho "${pendingModeration.item.title}". Hành động được ghi vào lịch sử kiểm duyệt.`
            : ''
        }
        variant={
          pendingModeration?.action === 'HIDE' || pendingModeration?.action === 'LOCK'
            ? 'danger'
            : 'default'
        }
        confirmLabel={pendingModeration ? ACTION_LABELS[pendingModeration.action] : 'Xác nhận'}
        loading={moderating}
        confirmationReason={{
          value: reason,
          onChange: setReason,
          label: 'Lý do kiểm duyệt (tối thiểu 5 ký tự)',
          minLength: 5,
        }}
      />

      <AdminDrawer
        open={detailOpen}
        onOpenChange={setDetailOpen}
        title={detailData?.title ?? 'Chi tiết Hỏi đáp'}
        subtitle={detailData ? `Tác giả câu hỏi · #${detailData.userId.slice(0, 8)}` : undefined}
        entityId={detailData?.id}
      >
        <AdminDataState
          loading={detailLoading}
          error={detailError}
          onRetry={detailQuestionId ? () => void openQaDetail({ id: detailQuestionId } as AdminQaQuestionItemDto) : undefined}
        >
          {detailData && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <StatusBadge status={detailData.isHidden ? 'HIDDEN' : 'VISIBLE'} size="sm" />
                  {detailData.lockedAt && <StatusBadge status="LOCKED" size="sm" />}
                </div>
                <p className="whitespace-pre-wrap text-foreground leading-relaxed">{detailData.content}</p>
              </div>

              <div className="space-y-2">
                <p className="font-semibold">Câu trả lời ({detailData.answers.length})</p>
                {detailData.answers.length === 0 ? (
                  <p className="text-muted-foreground">Chưa có câu trả lời nào.</p>
                ) : (
                  detailData.answers.map((ans) => (
                    <div key={ans.id} className="rounded-xl border border-border/70 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-muted-foreground">{ans.userId.slice(0, 12)}…</span>
                        <div className="flex items-center gap-2">
                          <Badge variant={ans.isHidden ? 'danger' : 'outline'}>
                            {ans.isHidden ? 'Đã ẩn' : 'Hiển thị'}
                          </Badge>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setAnswerReason('');
                              setAnswerModTarget({ answerId: ans.id, action: ans.isHidden ? 'UNHIDE' : 'HIDE' });
                            }}
                          >
                            {ans.isHidden ? 'Hiện trả lời' : 'Ẩn trả lời'}
                          </Button>
                        </div>
                      </div>
                      <p className="whitespace-pre-wrap text-foreground">{ans.content}</p>
                    </div>
                  ))
                )}
              </div>

              {(detailData.moderationHistory ?? []).length > 0 && (
                <div className="space-y-2 border-t border-border/70 pt-3">
                  <p className="font-semibold">Lịch sử kiểm duyệt ({(detailData.moderationHistory ?? []).length})</p>
                  {(detailData.moderationHistory ?? []).map((h) => (
                    <div key={h.id} className="rounded-xl border border-border/60 p-2.5">
                      <p className="font-semibold">{h.action}</p>
                      <p className="text-muted-foreground">{h.reason || '—'} · {ICT_DATE_TIME.format(new Date(h.createdAt))}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </AdminDataState>
      </AdminDrawer>

      <ConfirmDialog
        isOpen={Boolean(answerModTarget)}
        onClose={() => setAnswerModTarget(null)}
        onConfirm={async () => {
          if (!answerModTarget || !detailData) return false;
          const res = await moderateAdminQaAnswerAction(answerModTarget.answerId, {
            action: answerModTarget.action,
            reason: answerReason.trim(),
          });
          if (!res.success) {
            toast('error', 'Không cập nhật được câu trả lời', res.message);
            return false;
          }
          toast('success', answerModTarget.action === 'HIDE' ? 'Đã ẩn câu trả lời' : 'Đã hiện lại câu trả lời');
          const refreshed = await getAdminQaDetailAction(detailData.id);
          if (refreshed.success && refreshed.data) setDetailData(refreshed.data);
          return true;
        }}
        title={answerModTarget?.action === 'HIDE' ? 'Ẩn câu trả lời' : 'Hiện lại câu trả lời'}
        message="Nhập lý do kiểm duyệt tối thiểu 5 ký tự."
        variant={answerModTarget?.action === 'HIDE' ? 'danger' : 'default'}
        confirmationReason={{ value: answerReason, onChange: setAnswerReason, minLength: 5 }}
      />
    </div>
  );
}
