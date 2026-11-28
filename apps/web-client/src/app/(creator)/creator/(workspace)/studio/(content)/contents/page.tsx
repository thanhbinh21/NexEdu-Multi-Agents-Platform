'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, FileEdit, PlusCircle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';
import { scheduleTask } from '@/lib/schedule-task';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Pagination } from '@/components/ui/pagination';

const PAGE_SIZE = 10;

export default function CreatorContentsPage() {
  const router = useRouter();
  const [contents, setContents] = useState<CourseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const generation = useRef(0);

  const loadContents = useCallback(async () => {
    const requestId = ++generation.current;
    setLoading(true);
    setError('');
    try {
      const result = await getInstructorCoursesAction();
      if (requestId !== generation.current) return;
      if (!result.success || !result.data) {
        setError('Không thể tải danh sách nội dung. Hãy thử tải lại.');
        return;
      }
      setContents(result.data.filter((resource) => resource.creatorResourceKind === 'CONTENT'));
    } catch {
      if (requestId === generation.current) setError('Không thể kết nối để tải danh sách nội dung. Hãy thử tải lại.');
    } finally {
      if (requestId === generation.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const cancel = scheduleTask(() => void loadContents());
    return () => { generation.current += 1; cancel(); };
  }, [loadContents, retry]);

  const filteredContents = useMemo(() => contents.filter((content) =>
    content.title.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi'))
    && (status === 'ALL' || (content.status || 'DRAFT') === status)), [contents, search, status]);
  const pageCount = Math.ceil(filteredContents.length / PAGE_SIZE);
  const visibleContents = filteredContents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Creator Studio"
        title="Nội dung của tôi"
        description="Tạo một bài học video hoặc bài đọc, thêm thực hành rồi xuất bản thành nội dung độc lập."
        variant="workspace"
        actions={<Button onClick={() => router.push('/creator/studio/contents/create')}><PlusCircle className="mr-2 size-4" /> Tạo nội dung</Button>}
      />
      {loading && <LoadingState title="Đang tải nội dung..." />}
      {!loading && error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50/60 p-4 text-sm text-amber-900" role="alert">
          <span>{error}</span><Button type="button" variant="outline" onClick={() => setRetry((value) => value + 1)}>Thử tải lại</Button>
        </div>
      )}
      {!loading && !error && contents.length === 0 && (
        <EmptyState icon={BookOpen} title="Bạn chưa tạo nội dung nào" description="Bắt đầu bằng một bài học video hoặc bài đọc, rồi thêm bài thực hành khi cần." actionLabel="Tạo nội dung đầu tiên" onAction={() => router.push('/creator/studio/contents/create')} />
      )}
      {!loading && !error && contents.length > 0 && (
        <div className="space-y-4">
          <div className="grid gap-3 rounded-xl border border-white/70 bg-white/60 p-3 sm:grid-cols-[minmax(12rem,1fr)_200px]">
            <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><label htmlFor="creator-content-search" className="sr-only">Tìm theo tên nội dung</label><Input id="creator-content-search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} maxLength={120} placeholder="Tìm theo tên nội dung" className="pl-9" /></div>
            <Select aria-label="Lọc trạng thái nội dung" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} options={[{ value: 'ALL', label: 'Mọi trạng thái' }, { value: 'DRAFT', label: 'Bản nháp' }, { value: 'PUBLISHED', label: 'Đã dùng theo mô hình cũ' }, { value: 'ARCHIVED', label: 'Đã lưu trữ' }]} />
          </div>
          {visibleContents.length === 0 ? <EmptyState icon={BookOpen} compact title="Không tìm thấy nội dung phù hợp" description="Thử đổi từ khóa tìm kiếm hoặc trạng thái." /> : visibleContents.map((content) => (
            <Card key={content.id} className="glass-panel rounded-2xl border-white/70">
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2"><h2 className="truncate font-bold text-foreground">{content.title}</h2><StatusBadge status={content.status || 'DRAFT'} size="sm" /></div>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{content.description || 'Chưa có phần tóm tắt.'}</p>
                </div>
                <Button type="button" variant="outline" className="shrink-0" onClick={() => router.push(`/creator/studio/contents/${content.id}`)}><FileEdit className="mr-2 size-4" /> Mở Studio</Button>
              </CardContent>
            </Card>
          ))}
          <p className="text-center text-xs text-muted-foreground">Trang {page} · {filteredContents.length.toLocaleString('vi-VN')} nội dung</p>
          <Pagination page={page} totalPages={pageCount} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
