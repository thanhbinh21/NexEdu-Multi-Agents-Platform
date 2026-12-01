'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, FileEdit, PlusCircle, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { deleteCreatorContentAction, getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';
import { scheduleTask } from '@/lib/schedule-task';
import { formatVnd } from '@/lib/format';

export default function CreatorContentsPage() {
  const router = useRouter();
  const [contents, setContents] = useState<CourseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CourseDto | null>(null);
  const [deleteError, setDeleteError] = useState('');

  const loadContents = async () => {
    setLoading(true);
    const result = await getInstructorCoursesAction();
    if (!result.success || !result.data) {
      setError('Chưa tải được danh sách Content. Vui lòng thử lại.');
      setLoading(false);
      return;
    }
    setContents(result.data.filter((resource) => resource.creatorResourceKind === 'CONTENT'));
    setError('');
    setLoading(false);
  };

  const closeDeleteConfirmation = () => {
    setDeleteTarget(null);
    setDeleteError('');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return false;

    const result = await deleteCreatorContentAction(deleteTarget.id);
    if (!result.success) {
      setDeleteError(result.message || 'Chưa xóa được Content. Vui lòng thử lại sau.');
      return false;
    }

    setContents((current) => current.filter((content) => content.id !== deleteTarget.id));
    setDeleteError('');
    return true;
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
                <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row">
                  <Button type="button" variant="outline" onClick={() => router.push(`/creator/studio/contents/${content.id}`)}><FileEdit className="mr-2 size-4" /> Mở Studio</Button>
                  {(content.status === 'DRAFT' || content.status === 'ARCHIVED') && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      aria-label={`Xóa Content: ${content.title}`}
                      onClick={() => { setDeleteError(''); setDeleteTarget(content); }}
                    >
                      <Trash2 aria-hidden="true" />
                      Xóa
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <ConfirmDialog
        isOpen={deleteTarget !== null}
        onClose={closeDeleteConfirmation}
        onConfirm={confirmDelete}
        title="Xóa Content này?"
        message={`Bạn sắp xóa “${deleteTarget?.title ?? ''}”. Lịch sử học tập và thanh toán đã phát sinh vẫn được giữ nguyên.`}
        confirmLabel="Xóa Content"
        loadingLabel="Đang xóa Content..."
        variant="danger"
      >
        {deleteError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{deleteError}</p>}
      </ConfirmDialog>
    </div>
  );
}
