'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, FileEdit, PlusCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';
import { scheduleTask } from '@/lib/schedule-task';
import { formatVnd } from '@/lib/format';

export default function CreatorContentsPage() {
  const router = useRouter();
  const [contents, setContents] = useState<CourseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadContents = async () => {
    setLoading(true);
    const result = await getInstructorCoursesAction();
    if (!result.success || !result.data) {
      setError(result.message || 'Không thể tải danh sách Content.');
      setLoading(false);
      return;
    }
    setContents(result.data.filter((resource) => resource.creatorResourceKind === 'CONTENT'));
    setError('');
    setLoading(false);
  };

  useEffect(() => scheduleTask(() => void loadContents()), []);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Creator Studio"
        title="Content của tôi"
        description="Tạo một bài học video hoặc bài đọc, thêm thực hành rồi xuất bản thành Content độc lập."
        variant="workspace"
        actions={<Button onClick={() => router.push('/creator/studio/contents/create')}><PlusCircle className="mr-2 size-4" /> Tạo Content</Button>}
      />
      {loading && <LoadingState title="Đang tải Content..." />}
      {!loading && error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50/60 p-4 text-sm text-amber-900" role="alert">
          <span>{error}</span><Button type="button" variant="outline" onClick={() => void loadContents()}>Thử tải lại</Button>
        </div>
      )}
      {!loading && !error && contents.length === 0 && (
        <EmptyState icon={BookOpen} title="Bạn chưa tạo Content nào" description="Bắt đầu bằng một bài học video hoặc bài đọc, rồi thêm bài thực hành khi cần." actionLabel="Tạo Content đầu tiên" onAction={() => router.push('/creator/studio/contents/create')} />
      )}
      {!loading && !error && contents.length > 0 && (
        <div className="space-y-3">
          {contents.map((content) => (
            <Card key={content.id} className="glass-panel rounded-2xl border-white/70">
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2"><h2 className="truncate font-bold text-foreground">{content.title}</h2><StatusBadge status={content.status || 'DRAFT'} size="sm" /></div>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{content.description || 'Chưa có phần tóm tắt.'}</p>
                  <p className="text-xs font-medium text-muted-foreground">{content.authoringDraft?.creatorContentFormat === 'ARTICLE' ? 'Bài đọc' : 'Video'} · {(content.activeVersionNumber ? `Bản ${content.activeVersionNumber} · ` : '')}{formatVnd(content.price, { freeLabel: 'Miễn phí' })}</p>
                </div>
                <Button type="button" variant="outline" className="shrink-0" onClick={() => router.push(`/creator/studio/contents/${content.id}`)}><FileEdit className="mr-2 size-4" /> Mở Studio</Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
