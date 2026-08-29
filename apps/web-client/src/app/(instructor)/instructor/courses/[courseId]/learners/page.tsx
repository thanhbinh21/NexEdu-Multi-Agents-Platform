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
  UserCheck,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';
import {
  getInstructorCourseLearnersAction,
  type InstructorCourseLearnersResponseDto,
} from '@/app/actions/instructor';

export default function InstructorCourseLearnersPage() {
  const params = useParams();
  const courseId = String(params.courseId);

  const [data, setData] = useState<InstructorCourseLearnersResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [page, setPage] = useState(1);

  const loadLearners = useCallback(async (targetPage = 1) => {
    setLoading(true);
    setErrorMessage('');
    const res = await getInstructorCourseLearnersAction(courseId, targetPage, 20);
    if (res.success && res.data) {
      setData(res.data);
      setPage(targetPage);
    } else {
      setErrorMessage(res.message || 'Không thể tải danh sách học viên.');
    }
    setLoading(false);
  }, [courseId]);

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      void loadLearners(1);
    }, 0);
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
      `"${learner.userId}"`,
      `"${learner.name.replace(/"/g, '""')}"`,
      `"${learner.email}"`,
      `"V${learner.versionNumber ?? 1}"`,
      `"${new Date(learner.enrolledAt).toLocaleDateString('vi-VN')}"`,
      learner.totalRequiredLessons,
      learner.completedLessons,
      `${learner.progressPercent}%`,
      learner.passedAssessmentCount,
      `"${learner.completionOutcome}"`,
      `"${learner.certificateNumber || 'N/A'}"`,
      `"${new Date(learner.lastActivityAt).toLocaleString('vi-VN')}"`,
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
    <div className="workspace-page space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/instructor/courses">
            <Button variant="ghost" size="icon" className="rounded-xl" aria-label="Quay lại danh sách khóa học">
              <ArrowLeft className="size-5" />
            </Button>
          </Link>
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-0.5 text-xs font-bold uppercase tracking-wide text-primary">
              <GraduationCap className="size-3.5" />
              Gradebook
            </div>
            <h1 className="workspace-page-title mt-1">Báo cáo học viên & Tiến độ</h1>
            <p className="text-sm font-medium text-muted-foreground">
              {data?.courseTitle || 'Đang tải khóa học...'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="rounded-xl font-semibold gap-2"
            onClick={() => loadLearners(page)}
            disabled={loading}
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
          <Button
            variant="default"
            className="rounded-xl font-semibold gap-2 shadow-md"
            onClick={handleExportCSV}
            disabled={loading || learners.length === 0}
          >
            <Download className="size-4" />
            Xuất file CSV
          </Button>
        </div>
      </div>

      {errorMessage && <StatusMessage type="error" message={errorMessage} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="rounded-2xl border-white/60 bg-white/50 backdrop-blur-md">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-[11px] font-bold uppercase tracking-wider">Tổng học viên</CardDescription>
            <Users className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{data?.totalLearners ?? 0}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Đã ghi danh khóa học</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-white/60 bg-white/50 backdrop-blur-md">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-[11px] font-bold uppercase tracking-wider">Đã hoàn thành</CardDescription>
            <CheckCircle2 className="size-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-emerald-700">{completedCount}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Đạt đủ yêu cầu bài học & quiz</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-white/60 bg-white/50 backdrop-blur-md">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-[11px] font-bold uppercase tracking-wider">Đã cấp chứng chỉ</CardDescription>
            <Award className="size-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-amber-700">{certifiedCount}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Chứng chỉ hợp lệ được ghi nhận</p>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl border-white/60 bg-white/50 backdrop-blur-md shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Danh sách học viên theo phiên bản nội dung</CardTitle>
          <CardDescription className="text-xs">
            Tiến độ tính toán trung thực theo versioned LessonCompletionEvidence và chính sách hoàn thành (CompletionPolicy).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="mb-3 size-8 animate-spin text-primary" />
              <p className="text-sm font-medium">Đang tải dữ liệu học tập...</p>
            </div>
          ) : learners.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-white/40 py-12 text-center">
              <UserCheck className="mb-3 size-10 text-muted-foreground/50" />
              <p className="text-base font-bold">Chưa có học viên nào ghi danh</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                Khi học viên ghi danh và bắt đầu học khóa học này, tiến độ và kết quả bài kiểm tra sẽ được hiển thị chi tiết tại đây.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border/60 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    <th className="pb-3 pr-4">Học viên</th>
                    <th className="pb-3 pr-4">Phiên bản</th>
                    <th className="pb-3 pr-4">Bài học</th>
                    <th className="pb-3 pr-4">Tiến độ</th>
                    <th className="pb-3 pr-4">Quiz đạt</th>
                    <th className="pb-3 pr-4">Trạng thái</th>
                    <th className="pb-3 pr-4">Chứng chỉ</th>
                    <th className="pb-3">Hoạt động cuối</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 font-medium">
                  {learners.map((learner) => (
                    <tr key={learner.enrollmentId} className="hover:bg-white/40 transition-colors">
                      <td className="py-3.5 pr-4">
                        <p className="font-bold text-foreground">{learner.name}</p>
                        <p className="text-xs text-muted-foreground">{learner.email}</p>
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className="rounded-md bg-secondary/80 px-2 py-0.5 text-xs font-semibold">
                          V{learner.versionNumber ?? 1}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 text-xs">
                        <span className="font-bold text-foreground">{learner.completedLessons}</span>
                        <span className="text-muted-foreground"> / {learner.totalRequiredLessons}</span>
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="w-28 space-y-1">
                          <div className="flex justify-between text-[11px] font-bold">
                            <span>{learner.progressPercent}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary/60">
                            <div
                              className={`h-full rounded-full transition-all ${
                                learner.progressPercent === 100 ? 'bg-emerald-500' : 'bg-primary'
                              }`}
                              style={{ width: `${learner.progressPercent}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 text-xs font-bold text-foreground">
                        {learner.passedAssessmentCount}
                      </td>
                      <td className="py-3.5 pr-4">
                        {learner.completionOutcome === 'REVOKED' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                            <Clock className="size-3" /> Đã thu hồi
                          </span>
                        ) : learner.completionOutcome === 'COMPLETED' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="size-3" /> Hoàn thành
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                            <Clock className="size-3" /> Đang học
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4">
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
                      </td>
                      <td className="py-3.5 text-xs text-muted-foreground">
                        {new Date(learner.lastActivityAt).toLocaleDateString('vi-VN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data && data.totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between border-t border-border/60 pt-4 text-xs font-semibold">
              <span className="text-muted-foreground">
                Trang {data.page} / {data.totalPages} ({data.totalLearners} học viên)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-lg text-xs"
                  disabled={page <= 1 || loading}
                  onClick={() => loadLearners(page - 1)}
                >
                  Trang trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-lg text-xs"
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
