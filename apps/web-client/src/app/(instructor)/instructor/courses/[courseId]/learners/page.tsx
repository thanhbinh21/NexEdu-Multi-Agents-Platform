'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Download,
  GraduationCap,
  Loader2,
  RefreshCw,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { StatusMessage } from '@/components/ui/status-message';
import {
  getInstructorCourseLearnersAction,
  type InstructorCourseLearnersResponseDto,
} from '@/app/actions/instructor';

function csvCell(value: unknown) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

export default function InstructorCourseLearnersPage() {
  const params = useParams();
  const courseId = String(params.courseId);

  const [data, setData] = useState<InstructorCourseLearnersResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [attention, setAttention] = useState('all');

  const loadLearners = useCallback(async (targetPage = 1) => {
    setLoading(true);
    setErrorMessage('');
    const res = await getInstructorCourseLearnersAction(courseId, targetPage, 20, { search, status, attention, inactiveDays: 14 });
    if (res.success && res.data) {
      setData(res.data);
      setPage(targetPage);
    } else {
      setErrorMessage(res.message || 'Không thể tải danh sách học viên.');
    }
    setLoading(false);
  }, [attention, courseId, search, status]);

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      void loadLearners(1);
    }, 250);
    return () => window.clearTimeout(timerId);
  }, [loadLearners]);

  const handleExportCSV = () => {
    if (!data || !data.learners.length) return;

    const headers = [
      'ID Học viên',
      'Họ và tên',
      'Email',
      'Phiên bản khóa học',
      'Ngày ghi danh',
      'Bài học bắt buộc',
      'Bài học đã hoàn thành',
      'Tiến độ (%)',
      'Bài kiểm tra đã đạt',
      'Trạng thái hoàn thành',
      'Mã chứng chỉ',
      'Hoạt động gần nhất',
    ];

    const rows = data.learners.map((learner) => [
      csvCell(learner.userId),
      csvCell(learner.name),
      csvCell(learner.email),
      csvCell(`V${learner.versionNumber ?? 1}`),
      csvCell(new Date(learner.enrolledAt).toLocaleDateString('vi-VN')),
      csvCell(learner.totalRequiredLessons),
      csvCell(learner.completedLessons),
      csvCell(`${learner.progressPercent}%`),
      csvCell(learner.passedAssessmentCount),
      csvCell(learner.completionOutcome),
      csvCell(learner.certificateNumber || 'N/A'),
      csvCell(new Date(learner.lastActivityAt).toLocaleString('vi-VN')),
    ]);

    const csvContent = '﻿' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Bao-cao-hoc-vien-${courseId.slice(0, 8)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const learners = data?.learners || [];
  const completedCount = learners.filter((l) => l.completionOutcome === 'COMPLETED').length;
  const certifiedCount = learners.filter((l) => Boolean(l.certificateNumber)).length;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Gradebook"
        title="Báo cáo học viên & Tiến độ"
        description={data?.courseTitle || 'Đang tải khóa học...'}
        variant="workspace"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="rounded-xl font-semibold gap-2 bg-white/70 shadow-xs"
              onClick={() => loadLearners(page)}
              disabled={loading}
            >
              <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
              Làm mới
            </Button>
            <Button
              variant="default"
              className="rounded-xl font-bold gap-2 shadow-xs"
              onClick={handleExportCSV}
              disabled={loading || learners.length === 0}
            >
              <Download className="size-4" />
              Xuất file CSV
            </Button>
          </div>
        }
      />

      {errorMessage && <StatusMessage type="error" message={errorMessage} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Tổng học viên"
          value={loading ? '...' : (data?.totalLearners ?? 0).toLocaleString('vi-VN')}
          hint="Đã ghi danh khóa học"
          icon={<Users className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Đã hoàn thành"
          value={loading ? '...' : completedCount.toLocaleString('vi-VN')}
          hint="Đạt đủ yêu cầu bài học & quiz"
          icon={<CheckCircle2 className="size-5" />}
          tone="success"
        />
        <MetricCard
          label="Đã cấp chứng chỉ"
          value={loading ? '...' : certifiedCount.toLocaleString('vi-VN')}
          hint="Chứng chỉ hợp lệ được ghi nhận"
          icon={<Award className="size-5" />}
          tone="primary"
        />
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="text-base font-bold text-foreground">Danh sách học viên theo phiên bản nội dung</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Tiến độ tính toán trung thực theo versioned LessonCompletionEvidence và chính sách hoàn thành (CompletionPolicy).
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <div className="mb-5 grid gap-3 rounded-xl border border-white/70 bg-white/60 p-3.5 md:grid-cols-[minmax(0,1fr)_180px_180px_auto] md:items-end">
            <div className="space-y-1.5">
              <label htmlFor="learner-search" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tìm theo tên, email hoặc user ID</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="learner-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ví dụ: vana@example.com" className="h-10 rounded-xl pl-9" />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="learner-status" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Trạng thái</label>
              <Select
                id="learner-status"
                aria-label="Lọc trạng thái học viên"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                options={[
                  { label: 'Tất cả', value: 'all' },
                  { label: 'Đang học', value: 'in-progress' },
                  { label: 'Bị ngắt quãng', value: 'stalled' },
                  { label: 'Thiếu assessment', value: 'assessment-needed' },
                  { label: 'Hoàn thành', value: 'completed' },
                  { label: 'Đã thu hồi', value: 'revoked' },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="learner-attention" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Attention</label>
              <Select
                id="learner-attention"
                aria-label="Lọc attention học viên"
                value={attention}
                onChange={(event) => setAttention(event.target.value)}
                options={[
                  { label: 'Tất cả', value: 'all' },
                  { label: 'Bị ngắt quãng', value: 'stalled' },
                  { label: 'Thiếu assessment', value: 'assessment-needed' },
                ]}
              />
            </div>
            {(search || status !== 'all' || attention !== 'all') && (
              <Button type="button" variant="ghost" className="h-10 rounded-xl font-semibold hover:bg-white/60" onClick={() => { setSearch(''); setStatus('all'); setAttention('all'); }}>
                Xóa lọc
              </Button>
            )}
          </div>
          {loading ? (
            <LoadingState title="Đang tải dữ liệu học tập..." />
          ) : learners.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="Chưa có học viên nào ghi danh"
              description="Khi học viên ghi danh và bắt đầu học khóa học này, tiến độ và kết quả bài kiểm tra sẽ được hiển thị chi tiết tại đây."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/70">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/50 hover:bg-transparent">
                    <TableHead className="font-bold text-muted-foreground">Học viên</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Phiên bản</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Bài học</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Tiến độ</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Quiz đạt</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Trạng thái</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Chứng chỉ</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Hoạt động cuối</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {learners.map((learner) => (
                    <TableRow key={learner.enrollmentId} className="border-b border-white/40 hover:bg-white/50">
                      <TableCell>
                        <p className="font-bold text-foreground">{learner.name}</p>
                        <p className="text-xs text-muted-foreground">{learner.email}</p>
                      </TableCell>
                      <TableCell>
                        <span className="rounded-md bg-secondary/80 px-2 py-0.5 text-xs font-semibold text-foreground">
                          V{learner.versionNumber ?? 1}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        <span className="font-bold text-foreground">{learner.completedLessons}</span>
                        <span className="text-muted-foreground"> / {learner.totalRequiredLessons}</span>
                      </TableCell>
                      <TableCell>
                        <div className="w-28 space-y-1">
                          <div className="flex justify-between text-[11px] font-bold">
                            <span>{learner.progressPercent}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full rounded-full transition-all ${
                                learner.progressPercent === 100 ? 'bg-emerald-500' : 'bg-primary'
                              }`}
                              style={{ width: `${learner.progressPercent}%` }}
                            />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs font-bold text-foreground">
                        {learner.passedAssessmentCount}
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={
                            learner.completionOutcome === 'REVOKED'
                              ? 'REVOKED'
                              : learner.completionOutcome === 'COMPLETED'
                                ? 'COMPLETED'
                                : 'IN_PROGRESS'
                          }
                          size="sm"
                        />
                      </TableCell>
                      <TableCell>
                        {learner.certificateNumber ? (
                          <Link
                            href={`/certificates/${encodeURIComponent(learner.certificateNumber)}`}
                            className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 hover:underline"
                            target="_blank"
                          >
                            <Award className="size-3.5 text-amber-600" />
                            {learner.certificateNumber}
                          </Link>
                        ) : (
                          <span className="text-xs text-muted-foreground/60">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(learner.lastActivityAt).toLocaleDateString('vi-VN')}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {data && data.totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between border-t border-white/50 pt-4 text-xs font-semibold">
              <span className="text-muted-foreground">
                Trang {data.page} / {data.totalPages} ({data.totalLearners} học viên)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl text-xs bg-white/70 shadow-xs"
                  disabled={page <= 1 || loading}
                  onClick={() => loadLearners(page - 1)}
                >
                  Trang trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl text-xs bg-white/70 shadow-xs"
                  disabled={page >= data.totalPages || loading}
                  onClick={() => loadLearners(page + 1)}
                >
                  Trang tiếp
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
