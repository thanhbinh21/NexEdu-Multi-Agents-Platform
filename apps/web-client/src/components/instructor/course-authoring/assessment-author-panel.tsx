'use client';
import { scheduleTask } from '@/lib/schedule-task';

import { useEffect, useState } from 'react';
import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import {
  createAssessmentAction,
  listAssessmentDraftsAction,
  publishAssessmentAction,
  updateAssessmentDraftAction,
  type AssessmentDraft,
  type AssessmentDraftInput,
  type AssessmentDraftVersion,
  type AssessmentItemInput,
} from '@/app/actions/assessment';
import { Button } from '@/components/ui/button';
import { AssessmentDraftVersionSelect } from '@/components/instructor/course-authoring/assessment-draft-version-select';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';

const emptyItem = (index: number): AssessmentItemInput => ({
  itemKey: `Q${index + 1}`,
  prompt: '',
  choices: ['A', 'B', 'C', 'D'].map((key) => ({ key, text: '' })),
  correctKey: 'A',
  rationale: '',
  points: 1,
});

const addEmptyItem = (items: AssessmentItemInput[]): AssessmentItemInput[] => {
  const existingKeys = new Set(items.map((item) => item.itemKey));
  let index = items.length;
  while (existingKeys.has(`Q${index + 1}`)) index += 1;
  return [...items, emptyItem(index)];
};

export function AssessmentAuthorPanel({
  courseId,
  onPublished,
}: {
  courseId: string;
  onPublished: (assessmentVersionId: string) => void;
}) {
  const [drafts, setDrafts] = useState<AssessmentDraft[]>([]);
  const [assessmentId, setAssessmentId] = useState<string | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState('');
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<string | null>(null);
  const [title, setTitle] = useState('Bài đánh giá cuối khóa');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<AssessmentItemInput[]>([emptyItem(0)]);
  const [busy, setBusy] = useState(false);
  const [loadingDrafts, setLoadingDrafts] = useState(true);
  const [draftLoadFailed, setDraftLoadFailed] = useState(false);
  const [revisionConflict, setRevisionConflict] = useState(false);
  const [reloadDraftsKey, setReloadDraftsKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    const cancel = scheduleTask(() => {
    setLoadingDrafts(true);
    setDraftLoadFailed(false);
    void listAssessmentDraftsAction(courseId).then((response) => {
      if (!active) return;
      const loadedDrafts = response.success && response.data
        ? [...response.data].sort((left, right) => (right.versions[0]?.updatedAt ?? '').localeCompare(left.versions[0]?.updatedAt ?? ''))
        : [];
      setDrafts(loadedDrafts);
      const firstDraft = loadedDrafts[0]?.versions[0];
      if (firstDraft) {
        setAssessmentId(firstDraft.assessmentId);
        setSelectedVersionId(firstDraft.id);
        setExpectedUpdatedAt(firstDraft.updatedAt);
        setTitle(firstDraft.title);
        setDescription(firstDraft.description ?? '');
        setItems(firstDraft.items.length > 0 ? firstDraft.items : [emptyItem(0)]);
      } else if (!response.success) {
        setDraftLoadFailed(true);
        setMessage(safeCreatorActionError(response.code, 'Không tải được bản nháp đánh giá. Hãy thử lại.'));
      }
      setLoadingDrafts(false);
    }).catch(() => {
      if (!active) return;
      setDraftLoadFailed(true);
      setMessage('Không tải được bản nháp đánh giá. Hãy thử tải lại trang.');
      setLoadingDrafts(false);
    });
    });
    return () => { active = false; cancel(); };
  }, [courseId, reloadDraftsKey]);

  const updateItem = (index: number, update: Partial<AssessmentItemInput>) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...update } : item));
    setDirty(true);
  };

  const restoreDraft = (draft: AssessmentDraftVersion) => {
    setAssessmentId(draft.assessmentId);
    setSelectedVersionId(draft.id);
    setExpectedUpdatedAt(draft.updatedAt);
    setTitle(draft.title);
    setDescription(draft.description ?? '');
    setItems(draft.items.length > 0 ? draft.items : [emptyItem(0)]);
    setDirty(false);
    setRevisionConflict(false);
    setMessage('Đã mở lại bản nháp.');
  };

  const reloadSelectedDraft = async () => {
    if (!assessmentId) return;
    setBusy(true);
    try {
      const response = await listAssessmentDraftsAction(courseId);
      if (!response.success || !response.data) {
      setMessage(safeCreatorActionError(response.code, 'Không tải được phiên bản mới nhất. Hãy thử lại.'));
        return;
      }
      const latest = response.data.find((draft) => draft.id === assessmentId)?.versions[0];
      if (!latest) {
        setMessage('Bản nháp này đã được publish hoặc không còn tồn tại. Tải lại trang để xem trạng thái mới.');
        return;
      }
      restoreDraft(latest);
    } catch {
      setMessage('Không tải được phiên bản mới nhất. Hãy thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const buildInput = (): AssessmentDraftInput => ({
    purpose: 'COURSE_COMPLETION',
    conceptKeys: [],
    skillKeys: [],
    definitionVersion: 'v1',
    sourceReferences: [],
    title: title.trim(),
    description: description.trim() || undefined,
    passScore: 80,
    attemptLimit: 3,
    retryDelaySec: 0,
    feedbackPolicy: 'ON_SUBMIT',
    items: items.map((item) => ({
      ...item,
      prompt: item.prompt.trim(),
      choices: item.choices.map((choice) => ({ ...choice, text: choice.text.trim() })),
      rationale: item.rationale?.trim() || undefined,
    })),
  });

  const valid = title.trim().length > 0 && items.length > 0 && items.every((item) => item.prompt.trim()
    && item.choices.length >= 2
    && item.choices.every((choice) => choice.text.trim())
    && item.choices.some((choice) => choice.key === item.correctKey));

  const saveDraft = async (): Promise<{ id: string; version: AssessmentDraftVersion | null } | null> => {
    if (!valid) {
      setMessage('Hoàn thành tiêu đề, nội dung câu hỏi và các lựa chọn trước khi lưu.');
      return null;
    }
    const input = buildInput();
    if (!assessmentId) {
      const created = await createAssessmentAction({
        courseId,
        ...input,
      });
      if (!created.success || !created.data) {
        setMessage(safeCreatorActionError(created.code, 'Không lưu được bản nháp. Nội dung đang mở vẫn được giữ.'));
        return null;
      }
      const version = created.data.versions[0] as AssessmentDraftVersion | undefined;
      setAssessmentId(created.data.id);
      setSelectedVersionId(version?.id ?? '');
      setExpectedUpdatedAt(version?.updatedAt ?? null);
      setDrafts((current) => [{ id: created.data!.id, courseId, versions: version ? [version] : [] }, ...current]);
      setDirty(false);
      setMessage('Đã lưu bản nháp đánh giá.');
      return { id: created.data.id, version: version ?? null };
    }

    if (!dirty) return { id: assessmentId, version: null };
    if (!expectedUpdatedAt) {
      setMessage('Thiếu phiên bản bản nháp. Tải lại trang để đồng bộ trước khi lưu.');
      return null;
    }
    const updated = await updateAssessmentDraftAction(assessmentId, { ...input, expectedUpdatedAt });
    if (!updated.success || !updated.data) {
      setRevisionConflict(updated.code === 409);
      setMessage(safeCreatorActionError(updated.code, 'Không lưu được bản nháp. Nội dung đang mở vẫn được giữ; hãy thử lại.'));
      return null;
    }
    setExpectedUpdatedAt(updated.data.updatedAt);
    setSelectedVersionId(updated.data.id);
    setDirty(false);
    setRevisionConflict(false);
    setDrafts((current) => current.map((draft) => draft.id === assessmentId
      ? { ...draft, versions: [updated.data!, ...draft.versions.slice(1)] }
      : draft));
    setMessage('Đã lưu bản nháp đánh giá.');
    return { id: assessmentId, version: updated.data };
  };

  const persist = async () => {
    setBusy(true);
    try {
      await saveDraft();
    } catch {
      setMessage('Lưu bản nháp thất bại. Nội dung đang mở vẫn còn trên trang; hãy thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    setBusy(true);
    try {
      const saved = await saveDraft();
      if (!saved) return;
      const reviewedUpdatedAt = saved.version?.updatedAt ?? expectedUpdatedAt;
      if (!reviewedUpdatedAt) {
        setMessage('Thiếu phiên bản bản nháp. Tải lại trang để đồng bộ trước khi publish.');
        return;
      }
      const published = await publishAssessmentAction(saved.id, reviewedUpdatedAt);
      if (!published.success && published.code === 409) {
        setRevisionConflict(true);
        setMessage(safeCreatorActionError(published.code, 'Bản nháp đã đổi ở nơi khác. Hãy nạp bản mới nhất trước khi publish.'));
        return;
      }
      setMessage(published.success ? 'Đã publish bài đánh giá.' : safeCreatorActionError(published.code, 'Publish chưa thành công; bản nháp vẫn được giữ. Hãy thử lại.'));
      if (published.success && published.data) {
        setDrafts((current) => current.filter((draft) => draft.id !== saved.id));
        setAssessmentId(null);
        setSelectedVersionId('');
        setExpectedUpdatedAt(null);
        setDirty(false);
        onPublished(published.data.id);
      }
    } catch {
      setMessage('Publish thất bại. Bản nháp đã lưu; hãy thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const availableDraftVersions = drafts.flatMap((draft) => draft.versions.map((version) => ({ draft, version })));

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4" aria-label="Assessment authoring">
      <div>
        <p className="font-semibold">Bài đánh giá kết quả học tập</p>
        <p className="text-xs text-muted-foreground">Lưu và mở lại bản nháp trước khi publish. Thay đổi được kiểm revision để tránh ghi đè chỉnh sửa mới hơn.</p>
      </div>
      <AssessmentDraftVersionSelect
        versions={availableDraftVersions.map(({ version }) => ({ versionId: version.id, title: version.title, updatedAt: version.updatedAt }))}
        selectedVersionId={selectedVersionId}
        onSelect={(versionId) => {
          const selected = availableDraftVersions.find(({ version }) => version.id === versionId)?.version;
          if (selected) restoreDraft(selected);
        }}
      />
      <label className="block text-sm font-semibold">Tên bài đánh giá
        <input className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-normal" value={title} onChange={(event) => { setTitle(event.target.value); setDirty(true); }} />
      </label>
      <label className="block text-sm font-semibold">Mô tả (tùy chọn)
        <textarea className="mt-1 min-h-16 w-full rounded-lg border border-slate-200 p-2 font-normal" value={description} onChange={(event) => { setDescription(event.target.value); setDirty(true); }} />
      </label>
      {items.map((item, index) => (
        <fieldset key={item.itemKey} className="space-y-3 rounded-lg border border-slate-200 p-3">
          <legend className="px-1 text-sm font-semibold">Câu {index + 1}</legend>
          <textarea className="min-h-16 w-full rounded-lg border border-slate-200 p-2 text-sm" aria-label={`Nội dung câu ${index + 1}`} value={item.prompt} onChange={(event) => updateItem(index, { prompt: event.target.value })} />
          <div className="grid gap-2 md:grid-cols-2">
            {item.choices.map((choice, choiceIndex) => (
              <label key={choice.key} className="flex items-center gap-2 text-sm">
                <input type="radio" name={`correct-${item.itemKey}`} checked={item.correctKey === choice.key} onChange={() => updateItem(index, { correctKey: choice.key })} aria-label={`${choice.key} là đáp án đúng`} />
                <span className="font-semibold">{choice.key}</span>
                <input className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 px-2" aria-label={`Lựa chọn ${choice.key} câu ${index + 1}`} value={choice.text} onChange={(event) => {
                  const choices = [...item.choices];
                  choices[choiceIndex] = { ...choice, text: event.target.value };
                  updateItem(index, { choices });
                }} />
              </label>
            ))}
          </div>
          <label className="block text-sm">Giải thích đáp án (tùy chọn)
            <textarea className="mt-1 min-h-14 w-full rounded-lg border border-slate-200 p-2 text-sm" value={item.rationale ?? ''} onChange={(event) => updateItem(index, { rationale: event.target.value })} />
          </label>
          {items.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => { setItems((current) => current.filter((_, itemIndex) => itemIndex !== index)); setDirty(true); }}><Trash2 className="mr-1 size-3.5" /> Xóa câu</Button>}
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => { setItems((current) => addEmptyItem(current)); setDirty(true); }} disabled={busy}><Plus className="mr-1 size-4" /> Thêm câu</Button>
        {draftLoadFailed && <Button type="button" variant="outline" onClick={() => setReloadDraftsKey((current) => current + 1)} disabled={busy}>Thử tải bản nháp lại</Button>}
        {revisionConflict && <Button type="button" variant="outline" onClick={() => void reloadSelectedDraft()} disabled={busy}>Nạp bản mới nhất (thay nội dung đang mở)</Button>}
        <Button type="button" variant="outline" onClick={() => void persist()} disabled={busy || loadingDrafts || draftLoadFailed || revisionConflict || !valid}>
          {busy ? <Loader2 className="mr-1 size-4 animate-spin" /> : <Save className="mr-1 size-4" />} Lưu bản nháp
        </Button>
        <Button type="button" onClick={() => void publish()} disabled={busy || loadingDrafts || draftLoadFailed || revisionConflict || !valid}>
          {busy && <Loader2 className="mr-1 size-4 animate-spin" />} Publish assessment
        </Button>
      </div>
      {loadingDrafts && <p role="status" className="text-xs text-slate-600">Đang tải bản nháp…</p>}
      {revisionConflict && <p className="text-xs text-amber-800">Bản nháp đã đổi ở nơi khác. Hãy nạp bản mới nhất để tiếp tục; thao tác này thay nội dung đang mở.</p>}
      {message && <p role="status" className="text-xs text-slate-700">{message}</p>}
    </section>
  );
}
