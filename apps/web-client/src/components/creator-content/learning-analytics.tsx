'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock3, Route } from 'lucide-react';
import type { CreatorPathLearningAnalyticsDto } from '@lms/types';
import { getCreatorPathAnalyticsAction } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { scheduleTask } from '@/lib/schedule-task';
import { CreatorLearnersPanel } from '@/components/creator-content/creator-learners-panel';

const ranges = [7, 30, 90] as const;
export function CreatorLearningAnalytics() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<CreatorPathLearningAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const pathResult = await getCreatorPathAnalyticsAction(days);
      if (!pathResult.success || !pathResult.data) {
        setError('Chưa thể tải hoạt động học. Hãy thử lại.');
        setData(null);
        return;
      }
      setData(pathResult.data);
    } catch {
      setError('Chưa thể tải hoạt động học. Hãy thử lại.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => scheduleTask(() => void reload()), [reload]);

  const totals = useMemo(() => {
    const paths = data?.paths ?? [];
    return {
      started: paths.reduce((total, path) => total + path.startedLearners, 0),
      completed: paths.reduce((total, path) => total + path.completedLearners, 0),
    };
  }, [data]);

  return (
    <main className="workspace-page max-w-7xl space-y-6 py-6 md:py-8">
      <PageHeader
        eyebrow="Creator Studio"
        title="Hoạt động học viên theo lộ trình"
        description="Theo dõi học viên và tiến độ theo từng phiên bản lộ trình Creator."
        variant="workspace"
        actions={(
          <div className="flex rounded-xl border border-border bg-white/70 p-1" aria-label="Khoảng thời gian">
            {ranges.map((range) => (
              <Button key={range} type="button" size="sm" variant={days === range ? 'default' : 'ghost'} aria-pressed={days === range} onClick={() => setDays(range)}>
                {range} ngày
              </Button>
            ))}
          </div>
        )}
      />

      {loading ? <LoadingState title="Đang tổng hợp hoạt động học" description="Lượt học được nhóm theo lộ trình Creator." /> : null}
      {!loading && error ? <ErrorState title="Chưa tải được analytics" description={error} action={<Button variant="outline" onClick={() => void reload()}>Thử lại</Button>} /> : null}

      {!loading && !error && data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <MetricCard label="Lượt bắt đầu" value={totals.started.toLocaleString('vi-VN')} hint="Theo người học và phiên bản lộ trình" icon={<Route className="size-5" />} tone="default" />
            <MetricCard label="Lượt hoàn thành" value={totals.completed.toLocaleString('vi-VN')} hint="Theo chứng nhận hoàn thành lộ trình" icon={<Clock3 className="size-5" />} tone="success" />
          </div>

          <CreatorLearnersPanel />

          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader>
              <CardTitle className="text-lg">Hoạt động theo lộ trình</CardTitle>
              <CardDescription>Một học viên được tính một lần cho mỗi phiên bản lộ trình. Lượt bắt đầu cũ chưa lưu ngữ cảnh lộ trình nên không được gán ngược.</CardDescription>
            </CardHeader>
            <CardContent>
              {data.paths.length === 0 ? (
                <EmptyState icon={Route} title="Chưa có hoạt động học theo lộ trình" description="Khi học viên bắt đầu học Content từ một lộ trình đã mở, số liệu sẽ xuất hiện tại đây." actionLabel="Quản lý lộ trình" actionHref="/creator/studio/learning-paths" />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border/70 bg-white/70">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Lộ trình</TableHead>
                        <TableHead className="whitespace-nowrap">Phiên bản</TableHead>
                        <TableHead className="text-right">Bắt đầu</TableHead>
                        <TableHead className="text-right">Hoàn thành</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.paths.map((path) => (
                        <TableRow key={`${path.pathId}:${path.pathRevision}`}>
                          <TableCell className="min-w-56 font-medium">{path.title}</TableCell>
                          <TableCell className="whitespace-nowrap">Bản {path.pathRevision}</TableCell>
                          <TableCell className="text-right tabular-nums">{path.startedLearners.toLocaleString('vi-VN')}</TableCell>
                          <TableCell className="text-right tabular-nums">{path.completedLearners.toLocaleString('vi-VN')}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

        </>
      ) : null}
    </main>
  );
}
