'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layers3 } from 'lucide-react';
import type { CreatorPathLearningAnalyticsDto } from '@lms/types';
import { getCreatorPathAnalyticsAction } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { scheduleTask } from '@/lib/schedule-task';
import { CreatorLearnersPanel, type CreatorLearnersOverview } from '@/components/creator-content/creator-learners-panel';
import { useAppSelector } from '@/lib/redux/hooks';

const ranges = [7, 30, 90] as const;
export function CreatorLearningAnalytics() {
  const accountId = useAppSelector((state) => state.auth.user?.id ?? '');
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<CreatorPathLearningAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loadedScope, setLoadedScope] = useState('');
  const [errorScope, setErrorScope] = useState('');
  const requestGeneration = useRef(0);
  const scope = JSON.stringify([accountId, days]);

  const reload = useCallback(async () => {
    const generation = ++requestGeneration.current;
    const requestScope = scope;
    setLoading(true);
    setError('');
    setErrorScope('');
    setData(null);
    setLoadedScope('');
    try {
      const pathResult = await getCreatorPathAnalyticsAction(days);
      if (generation !== requestGeneration.current) return;
      if (!pathResult.success || !pathResult.data) {
        setError('Chưa thể tải hoạt động học. Hãy thử lại.');
        setErrorScope(requestScope);
        return;
      }
      setData(pathResult.data);
      setLoadedScope(requestScope);
    } catch {
      if (generation === requestGeneration.current) {
        setError('Chưa thể tải hoạt động học. Hãy thử lại.');
        setErrorScope(requestScope);
      }
    } finally {
      if (generation === requestGeneration.current) setLoading(false);
    }
  }, [days, scope]);

  useEffect(() => {
    const cancel = scheduleTask(() => void reload());
    return () => {
      requestGeneration.current += 1;
      cancel();
    };
  }, [reload]);

  const visibleData = loadedScope === scope ? data : null;
  const currentError = errorScope === scope ? error : '';
  const currentLoading = loading || (!visibleData && !currentError);
  const totals = useMemo(() => {
    const paths = visibleData?.paths ?? [];
    return {
      started: paths.reduce((total, path) => total + path.startedLearners, 0),
      completed: paths.reduce((total, path) => total + path.completedLearners, 0),
    };
  }, [visibleData]);
  const overview: CreatorLearnersOverview = {
    days,
    startedLearners: visibleData ? totals.started : null,
    completedLearners: visibleData ? totals.completed : null,
    loading: currentLoading,
    error: Boolean(currentError),
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        className="py-0 md:py-0"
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

      <CreatorLearnersPanel overview={overview} />

      {currentLoading ? <LoadingState title="Đang tổng hợp hoạt động học" description="Lượt học được nhóm theo lộ trình Creator." /> : null}
      {!currentLoading && currentError ? <ErrorState title="Chưa tải được hoạt động học" description={currentError} action={<Button variant="outline" onClick={() => void reload()}>Thử lại</Button>} /> : null}
      {!currentLoading && !currentError && visibleData ? (
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader>
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden="true"><Layers3 className="size-5" /></span>
              <div>
                <CardTitle className="text-lg">Hoạt động theo lộ trình</CardTitle>
                <CardDescription>Một học viên được tính một lần cho mỗi phiên bản lộ trình. Lượt bắt đầu cũ chưa lưu ngữ cảnh lộ trình nên không được gán ngược.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {visibleData.paths.length === 0 ? (
              <EmptyState icon={Layers3} title="Chưa có hoạt động học theo lộ trình" description="Khi học viên bắt đầu học Content từ một lộ trình đã mở, số liệu sẽ xuất hiện tại đây." actionLabel="Quản lý lộ trình" actionHref="/creator/studio/learning-paths" />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border/70 bg-white/70">
                <Table className="min-w-[640px] [&_th]:px-3 [&_td]:px-3 [&_td]:py-3 [&_td]:text-xs">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Lộ trình</TableHead>
                      <TableHead className="whitespace-nowrap">Phiên bản</TableHead>
                      <TableHead className="text-right">Bắt đầu</TableHead>
                      <TableHead className="text-right">Hoàn thành</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleData.paths.map((path) => (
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
      ) : null}
    </div>
  );
}
