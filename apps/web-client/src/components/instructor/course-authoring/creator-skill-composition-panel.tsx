'use client';

import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Loader2, RefreshCw } from 'lucide-react';
import type { CreatorSkillComposition } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { deleteChapterAction, getInstructorCoursesAction, importCreatorSkillIntoCourseAction, type CourseDto } from '@/app/actions/instructor';
import { scheduleTask } from '@/lib/schedule-task';

export function CreatorSkillCompositionPanel({
  courseId,
  draftRevision,
  composition,
  onImported,
}: {
  courseId: string;
  draftRevision: number;
  composition?: CreatorSkillComposition | null;
  onImported: () => Promise<void>;
}) {
  const [sources, setSources] = useState<CourseDto[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingRemove, setPendingRemove] = useState('');
  const [removing, setRemoving] = useState(false);

  const loadSources = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getInstructorCoursesAction();
      if (!result.success || !result.data) throw new Error();
      const contents = result.data.filter((item) => item.id !== courseId
        && item.creatorResourceKind === 'CONTENT' && item.status !== 'ARCHIVED'
        && typeof item.draftRevision === 'number');
      setSources(contents);
      setSelectedSourceId((current) => contents.some((item) => item.id === current) ? current : contents[0]?.id || '');
    } catch {
      setError('Không thể tải thư viện nội dung.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => scheduleTask(() => void loadSources()), [courseId]);

  const selectedSource = useMemo(() => sources.find((item) => item.id === selectedSourceId), [sources, selectedSourceId]);
  const priorImport = composition?.imports.find((item) => item.sourceSkillId === selectedSourceId);
  const currentSourceAlreadyAdded = Boolean(priorImport
    && 'sourceDraftRevision' in priorImport
    && priorImport.sourceDraftRevision === selectedSource?.draftRevision);
  const [confirmUpdate, setConfirmUpdate] = useState(false);

  const importSource = async () => {
    if (typeof selectedSource?.draftRevision !== 'number' || submitting || removing || currentSourceAlreadyAdded) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const result = await importCreatorSkillIntoCourseAction(courseId, {
        commandId: crypto.randomUUID(),
        expectedRevision: draftRevision,
        sourceKind: 'CONTENT',
        sourceContentId: selectedSource.id,
        expectedSourceRevision: selectedSource.draftRevision,
        ...(priorImport ? { replaceExisting: true } : {}),
      });
      if (!result.success || !result.data) {
        setError(result.code === 409 ? 'Nội dung hoặc bản nháp đã thay đổi. Tải lại trước khi thử lại.' : 'Không thể thêm nội dung. Kiểm tra bài học đã lưu rồi thử lại.');
        return;
      }
      setConfirmUpdate(false);
      setNotice(`Đã lưu “${selectedSource.title}” vào bản nháp.`);
      await onImported();
    } catch {
      setError('Không thể tải lại bản nháp. Hãy kiểm tra trước khi thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const removeSource = async (entry: CreatorSkillComposition['imports'][number]) => {
    if (!entry.targetSectionKeys[0] || removing || submitting) return;
    setRemoving(true);
    setError('');
    try {
      const firstSectionId = entry.targetSectionKeys[0].replace(/^section:/, '');
      const result = await deleteChapterAction(courseId, firstSectionId, draftRevision);
      if (!result.success) {
        setError('Không thể gỡ nội dung khỏi bản nháp.');
        return;
      }
      setPendingRemove('');
      setNotice(`Đã gỡ “${entry.sourceSkillTitle}” khỏi bản nháp khóa học.`);
      await onImported();
    } catch {
      setError('Không thể gỡ nội dung khỏi bản nháp.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Card className="glass-panel rounded-2xl border-white/70">
      <CardHeader className="border-b border-white/50 pb-4">
        <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground">
          <BookOpen className="size-5 text-primary" /> Thêm nội dung từ thư viện
        </CardTitle>
        <CardDescription className="text-sm leading-relaxed text-muted-foreground">
          Nội dung được lưu vào bản nháp khóa học này. Khi sửa bài trong thư viện, bạn có thể chọn cập nhật lại tại đây.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        {composition?.imports.length ? (
          <ul className="space-y-2" aria-label="Nội dung đã thêm">
            {composition.imports.map((entry) => (
              <li key={entry.sourceSkillId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/10 bg-white/65 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold text-foreground">{entry.sourceSkillTitle}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{entry.targetLessonKeys.length} bài</p>
                  {pendingRemove === entry.sourceSkillId && (
                    <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={`Xác nhận gỡ ${entry.sourceSkillTitle}`}>
                      <span className="text-xs text-amber-800">Thao tác này sẽ gỡ các chương đã thêm khỏi bản nháp.</span>
                      <Button type="button" size="sm" variant="destructive" disabled={removing} onClick={() => void removeSource(entry)}>
                        {removing ? 'Đang gỡ...' : 'Xác nhận gỡ'}
                      </Button>
                      <Button type="button" size="sm" variant="outline" disabled={removing} onClick={() => setPendingRemove('')}>Hủy</Button>
                    </div>
                  )}
                </div>
                {pendingRemove !== entry.sourceSkillId && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setPendingRemove(entry.sourceSkillId)}>
                    Gỡ nội dung
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white/45 p-4 text-sm text-muted-foreground">
            Bạn có thể thêm nội dung đã lưu hoặc soạn bài học mới ngay trong khóa học.
          </p>
        )}

        {loading ? <LoadingState title="Đang tải nội dung…" /> : error && sources.length === 0 ? (
          <div className="space-y-3" role="alert">
            <p className="text-sm text-destructive">{error}</p>
            <Button type="button" variant="outline" onClick={() => void loadSources()}>
              <RefreshCw className="mr-2 size-4" /> Thử tải lại
            </Button>
          </div>
        ) : sources.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            compact
            title="Thư viện chưa có nội dung"
            description="Tạo và lưu một bài học trong thư viện trước."
            actionLabel="Mở thư viện nội dung"
            onAction={() => { window.location.href = '/creator/studio/contents'; }}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="space-y-2">
              <label htmlFor="creator-skill-source" className="text-sm font-semibold text-foreground">Nội dung của tôi</label>
              <Select
                id="creator-skill-source"
                value={selectedSourceId}
                onChange={(event) => { setSelectedSourceId(event.target.value); setNotice(''); setConfirmUpdate(false); }}
                aria-label="Chọn nội dung để thêm vào khóa học"
                options={sources.map((source) => ({
                  value: source.id,
                  label: source.title,
                }))}
              />
            </div>
            <Button type="button" onClick={() => priorImport ? setConfirmUpdate(true) : void importSource()} disabled={submitting || removing || !selectedSource || confirmUpdate || currentSourceAlreadyAdded}>
              {submitting ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              {currentSourceAlreadyAdded ? 'Đã dùng nội dung này' : priorImport ? 'Cập nhật nội dung' : 'Thêm vào khóa học'}
            </Button>
          </div>
        )}
        {!loading && error && sources.length > 0 && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {notice && <p role="status" aria-live="polite" className="text-sm font-medium text-emerald-700">{notice}</p>}
        {confirmUpdate && (
          <div role="group" aria-label="Xác nhận cập nhật" className="space-y-2">
            <p className="text-sm">Thay nội dung đã thêm bằng bản lưu trong thư viện. Các chỉnh sửa riêng ở phần này sẽ bị ghi đè.</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={submitting} onClick={() => void importSource()}>Xác nhận cập nhật</Button>
              <Button type="button" variant="outline" disabled={submitting} onClick={() => setConfirmUpdate(false)}>Hủy</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
