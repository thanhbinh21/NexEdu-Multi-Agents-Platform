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
  coursePrice,
  draftRevision,
  composition,
  onImported,
}: {
  courseId: string;
  coursePrice: number;
  draftRevision: number;
  composition?: CreatorSkillComposition | null;
  onImported: () => Promise<void>;
}) {
  const [skills, setSkills] = useState<CourseDto[]>([]);
  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingRemove, setPendingRemove] = useState('');
  const [removing, setRemoving] = useState(false);

  const loadSkills = async () => {
    setLoading(true);
    setError('');
    const result = await getInstructorCoursesAction();
    if (!result.success || !result.data) {
      setError(result.message || 'Không thể tải các Skill đã xuất bản.');
      setLoading(false);
      return;
    }
    const publishedSkills = result.data.filter((item) => item.id !== courseId
      && item.creatorResourceKind === 'SKILL'
      && item.status === 'PUBLISHED'
      && Boolean(item.activeVersionId));
    setSkills(publishedSkills);
    setSelectedSkillId((current) => publishedSkills.some((item) => item.id === current) ? current : publishedSkills[0]?.id || '');
    setLoading(false);
  };

  useEffect(() => scheduleTask(() => void loadSkills()), [courseId]);

  const selectedSkill = useMemo(() => skills.find((item) => item.id === selectedSkillId), [skills, selectedSkillId]);
  const priorImport = composition?.imports.find((item) => item.sourceSkillId === selectedSkillId);
  const sourceIsSameVersion = Boolean(priorImport && selectedSkill?.activeVersionId === priorImport.sourceVersionId);
  const priceAllowsImport = !selectedSkill || Number(selectedSkill.price) <= 0 || coursePrice > 0;

  const importSkill = async () => {
    if (!selectedSkill?.activeVersionId || submitting || !priceAllowsImport || sourceIsSameVersion) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    const result = await importCreatorSkillIntoCourseAction(courseId, {
      commandId: crypto.randomUUID(),
      expectedRevision: draftRevision,
      sourceSkillId: selectedSkill.id,
      sourceVersionId: selectedSkill.activeVersionId,
      ...(priorImport ? { replaceExisting: true } : {}),
    });
    if (!result.success || !result.data) {
      setError(result.message || 'Không thể thêm snapshot Skill vào bản nháp Course.');
      setSubmitting(false);
      return;
    }
    setNotice(`Đã thêm ${result.data.importedLessonCount} bài học từ “${selectedSkill.title}”.`);
    await onImported();
    setSubmitting(false);
  };

  const removeSkill = async (entry: CreatorSkillComposition['imports'][number]) => {
    if (!entry.targetSectionKeys[0] || removing) return;
    setRemoving(true);
    setError('');
    const firstSectionId = entry.targetSectionKeys[0].replace(/^section:/, '');
    const result = await deleteChapterAction(courseId, firstSectionId, draftRevision);
    if (!result.success) {
      setError(result.message || 'Không thể gỡ Skill khỏi bản nháp Course.');
      setRemoving(false);
      return;
    }
    setPendingRemove('');
    setNotice(`Đã gỡ “${entry.sourceSkillTitle}” khỏi bản nháp Course.`);
    await onImported();
    setRemoving(false);
  };

  return (
    <Card className="glass-panel rounded-2xl border-white/70">
      <CardHeader className="border-b border-white/50 pb-4">
        <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground">
          <BookOpen className="size-5 text-primary" /> Ghép Skill vào Course
        </CardTitle>
        <CardDescription className="text-sm leading-relaxed text-muted-foreground">
          Course lưu một snapshot độc lập của Skill đã xuất bản. Chỉnh sửa Skill sau này không tự thay đổi nội dung Course.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        {composition?.imports.length ? (
          <ul className="space-y-2" aria-label="Skill đã ghép trong Course">
            {composition.imports.map((entry) => (
              <li key={entry.sourceSkillId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/10 bg-white/65 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold text-foreground">{entry.sourceSkillTitle}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Bản {entry.sourceVersionNumber} · {entry.targetLessonKeys.length} bài</p>
                  {pendingRemove === entry.sourceSkillId && (
                    <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={`Xác nhận gỡ ${entry.sourceSkillTitle}`}>
                      <span className="text-xs text-amber-800">Gỡ Skill sẽ bỏ toàn bộ chương snapshot khỏi bản nháp.</span>
                      <Button type="button" size="sm" variant="destructive" disabled={removing} onClick={() => void removeSkill(entry)}>
                        {removing ? 'Đang gỡ...' : 'Xác nhận gỡ'}
                      </Button>
                      <Button type="button" size="sm" variant="outline" disabled={removing} onClick={() => setPendingRemove('')}>Hủy</Button>
                    </div>
                  )}
                </div>
                {pendingRemove !== entry.sourceSkillId && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setPendingRemove(entry.sourceSkillId)}>
                    Gỡ Skill
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white/45 p-4 text-sm text-muted-foreground">
            Course chưa ghép Skill nào. Bạn cũng có thể soạn chương và bài học riêng ở bên dưới.
          </p>
        )}

        {loading ? <LoadingState title="Đang tải Skill đã xuất bản..." /> : error && skills.length === 0 ? (
          <div className="space-y-3" role="alert">
            <p className="text-sm text-destructive">{error}</p>
            <Button type="button" variant="outline" onClick={() => void loadSkills()}>
              <RefreshCw className="mr-2 size-4" /> Thử tải lại
            </Button>
          </div>
        ) : skills.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            compact
            title="Chưa có Skill để ghép"
            description="Hãy xuất bản một Skill của chính tài khoản Creator này trước."
            actionLabel="Mở danh sách Skill"
            onAction={() => { window.location.href = '/creator/studio/skills'; }}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="space-y-2">
              <label htmlFor="creator-skill-source" className="text-sm font-semibold text-foreground">Skill đã xuất bản</label>
              <Select
                id="creator-skill-source"
                value={selectedSkillId}
                onChange={(event) => { setSelectedSkillId(event.target.value); setNotice(''); }}
                aria-label="Chọn Skill để ghép vào Course"
                options={skills.map((skill) => ({
                  value: skill.id,
                  label: `${skill.title} · bản ${skill.activeVersionNumber ?? '?'} · ${Number(skill.price) > 0 ? 'trả phí' : 'miễn phí'}`,
                }))}
              />
              <p className="text-xs text-muted-foreground">Skill trả phí chỉ ghép được vào Course trả phí.</p>
            </div>
            <Button type="button" onClick={() => void importSkill()} disabled={submitting || !selectedSkill || !priceAllowsImport || sourceIsSameVersion}>
              {submitting ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              {sourceIsSameVersion ? 'Đã dùng đúng bản này' : priorImport ? 'Cập nhật snapshot' : 'Thêm snapshot'}
            </Button>
          </div>
        )}
        {!loading && error && skills.length > 0 && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {notice && <p role="status" aria-live="polite" className="text-sm font-medium text-emerald-700">{notice}</p>}
        {!priceAllowsImport && <p role="alert" className="text-sm text-amber-800">Skill này trả phí. Hãy đặt Course thành trả phí ở bước “Chi tiết” trước khi ghép.</p>}
      </CardContent>
    </Card>
  );
}
