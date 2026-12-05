'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { CreatorLearningPathOwnerDto } from '@lms/types';
import { getCreatorLearningPathAction, getPublicCreatorLearningPathAction } from '@/app/actions/creator-learning-path';
import { getQuestionAction } from '@/app/actions/qa';
import { createCreatorPathFaqAction, listCreatorPathFaqsAction, updateCreatorPathFaqAction, type CreatorPathFaqDto } from '@/app/actions/course-faq';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { scheduleTask } from '@/lib/schedule-task';

export function CreatorPathFaqEditor({ pathId, initialDraft }: {
  pathId: string;
  initialDraft?: { creatorPathRevision: number; question: string; sourceQuestionId: string; sourceAnswerId: string };
}) {
  const [path, setPath] = useState<CreatorLearningPathOwnerDto | null>(null);
  const [faqs, setFaqs] = useState<CreatorPathFaqDto[]>([]);
  const [selected, setSelected] = useState<CreatorPathFaqDto | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [order, setOrder] = useState(0);
  const [published, setPublished] = useState(false);
  const [targetContentId, setTargetContentId] = useState('');
  const [pinScope, setPinScope] = useState<'PATH' | 'CONTENT'>('PATH');
  const [contentOptions, setContentOptions] = useState<Array<{ id: string; title: string }>>([]);
  const [contentLoadError, setContentLoadError] = useState(false);
  const [source, setSource] = useState<{ sourceQuestionId: string; sourceAnswerId: string } | null>(null);
  const [draftRevision, setDraftRevision] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const command = useRef<{ fingerprint: string; id: string } | null>(null);
  const initialApplied = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const pathResult = await getCreatorLearningPathAction(pathId);
      if (!pathResult.success || !pathResult.data) { setFailed(true); return; }
      setPath(pathResult.data);
      if (!pathResult.data.publicRevision) { setFaqs([]); return; }
      const [faqResult, publishedPath] = await Promise.all([
        listCreatorPathFaqsAction(pathId),
        getPublicCreatorLearningPathAction(pathResult.data.slug).catch(() => null),
      ]);
      setContentLoadError(!publishedPath?.success || !publishedPath.data);
      const contents = new Map<string, string>();
      publishedPath?.data?.stages.forEach((stage) => stage.entries.forEach((entry) => {
        if (entry.kind === 'CONTENT' && entry.contentId) contents.set(entry.contentId, entry.title);
      }));
      setContentOptions(Array.from(contents, ([id, title]) => ({ id, title })));
      if (!faqResult.success || !faqResult.data) { setFailed(true); return; }
      setFaqs(faqResult.data);
      if (initialDraft && !initialApplied.current) {
        const result = await getQuestionAction(initialDraft.sourceQuestionId, undefined, { page: 1, limit: 50 });
        const reply = result.data?.answers?.find((item) => item.id === initialDraft.sourceAnswerId && item.isOfficialAnswer);
        if (result.success && result.data?.creatorPathId === pathId && reply) {
          setQuestion(initialDraft.question);
          setAnswer(reply.content);
          setDraftRevision(initialDraft.creatorPathRevision);
          setSource({ sourceQuestionId: initialDraft.sourceQuestionId, sourceAnswerId: initialDraft.sourceAnswerId });
          setMessage('Đã chọn nguồn hỏi đáp. Hãy rà soát nội dung trước khi lưu FAQ.');
        } else setMessage('Không thể dùng nguồn hỏi đáp này. Bạn vẫn có thể tự soạn FAQ.');
        initialApplied.current = true;
      }
    } catch { setFailed(true); }
    finally { setLoading(false); }
  }, [pathId, initialDraft]);
  useEffect(() => scheduleTask(() => void load()), [load]);

  const selectFaq = (faq: CreatorPathFaqDto) => {
    setSelected(faq); setQuestion(faq.question); setAnswer(faq.answer); setOrder(faq.displayOrder); setPublished(faq.isPublished);
    setTargetContentId(faq.targetContentId ?? ''); setPinScope(faq.targetContentId ? 'CONTENT' : 'PATH');
    setSource(faq.sourceQuestionId && faq.sourceAnswerId ? { sourceQuestionId: faq.sourceQuestionId, sourceAnswerId: faq.sourceAnswerId } : null);
    setMessage(faq.isHidden ? 'FAQ đang được Admin ẩn để xem xét.' : faq.sourceAvailable === false ? 'Nguồn hỏi đáp không còn hợp lệ. Hãy rà soát hoặc bỏ liên kết nguồn trước khi ghim.' : '');
  };
  const startNew = () => {
    setSelected(null); setQuestion(''); setAnswer(''); setOrder(0); setPublished(false); setSource(null); setDraftRevision(null); setMessage(''); command.current = null;
    setTargetContentId(''); setPinScope('PATH');
  };
  const save = async () => {
    const pathRevision = selected?.creatorPathRevision ?? draftRevision ?? path?.publicRevision;
    if (saving || !pathRevision || (pinScope === 'CONTENT' && !targetContentId)) return;
    setSaving(true);
    try {
      const fields = { question: question.trim(), answer: answer.trim(), targetContentId: pinScope === 'CONTENT' ? targetContentId : null, sourceQuestionId: source?.sourceQuestionId ?? null, sourceAnswerId: source?.sourceAnswerId ?? null };
      const fingerprint = JSON.stringify([pathRevision, fields]);
      if (command.current?.fingerprint !== fingerprint) command.current = { fingerprint, id: crypto.randomUUID() };
      const result = selected
        ? await updateCreatorPathFaqAction(pathId, selected.id, { ...fields, expectedRevision: selected.revision, displayOrder: order, isPublished: published })
        : await createCreatorPathFaqAction(pathId, { ...fields, commandId: command.current.id, creatorPathRevision: pathRevision });
      if (!result.success || !result.data) {
        setMessage(result.code === 409 ? 'FAQ hoặc nguồn hỏi đáp đã thay đổi. Bản đang soạn vẫn được giữ; hãy tải lại bản đã lưu để đối chiếu.' : 'Chưa lưu được FAQ. Nội dung đang soạn vẫn được giữ.');
        return;
      }
      const saved = result.data;
      setFaqs((current) => [...current.filter((item) => item.id !== saved.id), saved].sort((a, b) => a.displayOrder - b.displayOrder));
      selectFaq(saved); command.current = null;
      setMessage(saved.isPublished ? 'Đã ghim FAQ cho học viên của lộ trình.' : 'Đã lưu bản nháp FAQ. Bạn có thể ghim sau khi rà soát.');
    } catch { setMessage('Chưa xác minh được trạng thái lưu. Nội dung đang soạn vẫn được giữ; hãy tải lại bản đã lưu trước khi thử lại.'); }
    finally { setSaving(false); }
  };
  const reloadSelected = async () => {
    if (!selected || !window.confirm('Tải lại bản đã lưu sẽ thay thế nội dung đang sửa và bỏ các thay đổi chưa lưu. Tiếp tục?')) return;
    try {
      const result = await listCreatorPathFaqsAction(pathId);
      if (!result.success || !result.data) { setMessage('Chưa tải lại được bản đã lưu. Nội dung đang soạn vẫn được giữ.'); return; }
      setFaqs(result.data);
      const latest = result.data.find((item) => item.id === selected.id);
      if (latest) selectFaq(latest);
      else setMessage('FAQ không còn trong danh sách. Nội dung đang soạn vẫn được giữ.');
    } catch { setMessage('Chưa tải lại được bản đã lưu. Hãy thử lại.'); }
  };

  if (loading) return <LoadingState title="Đang tải FAQ lộ trình" />;
  if (failed || !path) return <ErrorState title="Chưa tải được FAQ lộ trình" onRetry={() => void load()} />;
  const visible = faqs.filter((faq) => `${faq.question} ${faq.answer}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')));
  return <div className="flex flex-col gap-5">
    <PageHeader title="FAQ của lộ trình" description={path.document.title} variant="workspace" actions={<Button asChild variant="outline"><Link href="/creator/studio/qa/faqs">Về kho FAQ</Link></Button>} />
    {message ? <p role="status" className="rounded-xl border border-border bg-background p-3 text-sm">{message}</p> : null}
    {!path.publicRevision ? <EmptyState title="Lộ trình chưa xuất bản" description="Xuất bản lộ trình trước khi tạo FAQ cho học viên." /> : <div className="grid gap-5 lg:grid-cols-[minmax(16rem,0.8fr)_minmax(0,1.4fr)]">
      <section className="space-y-3 rounded-xl border border-border bg-background/80 p-4" aria-label="Danh sách FAQ">
        <Button type="button" variant="outline" onClick={startNew} disabled={saving}>FAQ mới</Button>
        <Input aria-label="Tìm FAQ" placeholder="Tìm câu hỏi, câu trả lời..." value={query} onChange={(event) => setQuery(event.target.value)} />
        {visible.length ? visible.map((faq) => <button key={faq.id} type="button" disabled={saving} aria-current={selected?.id === faq.id ? 'true' : undefined} onClick={() => selectFaq(faq)} className="block w-full rounded-lg border border-border p-3 text-left hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><span className="block text-sm font-semibold">{faq.question}</span><span className="text-xs text-muted-foreground">{faq.targetContentId ? `Content: ${contentOptions.find((item) => item.id === faq.targetContentId)?.title ?? 'Đã gắn trước đây'}` : 'Toàn lộ trình'} · {faq.isHidden ? 'Ẩn kiểm duyệt' : faq.isPublished ? 'Đã ghim' : 'Bản nháp'}</span></button>) : <p className="text-sm text-muted-foreground">Chưa có FAQ phù hợp.</p>}
      </section>
      <section className="space-y-4 rounded-xl border border-border bg-background/80 p-4" aria-label="Biên tập FAQ">
        <h2 className="font-semibold">{selected ? 'Biên tập FAQ' : 'Soạn FAQ mới'}</h2>
        <div className="space-y-2"><label htmlFor="faq-question" className="text-sm font-semibold">Câu hỏi</label><Input id="faq-question" value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={2000} /></div>
        <div className="space-y-2"><label htmlFor="faq-answer" className="text-sm font-semibold">Câu trả lời</label><Textarea id="faq-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={10000} rows={7} /></div>
        <div className="space-y-2"><label htmlFor="faq-order" className="text-sm font-semibold">Thứ tự hiển thị</label><Input id="faq-order" type="number" min={0} max={100000} value={order} onChange={(event) => setOrder(Number(event.target.value))} disabled={!selected} /></div>
        <div className="space-y-2">
          <label htmlFor="faq-pin-scope" className="text-sm font-semibold">Phạm vi hiển thị</label>
          <Select id="faq-pin-scope" value={pinScope} disabled={saving || Boolean(selected?.isHidden)} onChange={(event) => { setPinScope(event.target.value as 'PATH' | 'CONTENT'); }}>
            <option value="PATH">Toàn lộ trình</option><option value="CONTENT">Một Content trong lộ trình</option>
          </Select>
          {pinScope === 'CONTENT' ? <>
            <label htmlFor="faq-target-content" className="block text-sm font-semibold">Content áp dụng</label>
            <Select id="faq-target-content" value={targetContentId} disabled={saving || Boolean(selected?.isHidden)} onChange={(event) => setTargetContentId(event.target.value)}>
              <option value="">Chọn Content...</option>
              {targetContentId && !contentOptions.some((item) => item.id === targetContentId) ? <option value={targetContentId}>Content đã gắn trước đây</option> : null}
              {contentOptions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </Select>
            {contentLoadError ? <p role="status" className="text-sm text-destructive">Chưa tải được Content của lộ trình đã xuất bản. Hãy tải lại trang trước khi chọn Content mới.</p> : null}
          </> : null}
          <p className="text-xs text-muted-foreground">{pinScope === 'PATH' ? 'FAQ đã ghim xuất hiện khi học bất kỳ Content nào trong lộ trình.' : 'FAQ đã ghim chỉ xuất hiện khi học Content đã chọn trong lộ trình này.'}</p>
        </div>
        {source ? <div className="flex items-center justify-between gap-3 text-sm"><span>Đang gắn nguồn hỏi đáp của lộ trình.</span><Button type="button" variant="ghost" onClick={() => setSource(null)}>Bỏ liên kết nguồn</Button></div> : null}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={published} disabled={!selected || selected.isHidden} onChange={(event) => setPublished(event.target.checked)} />Ghim cho học viên</label>
        {!selected ? <p className="text-sm text-muted-foreground">Lưu bản nháp trước, sau đó rà soát và ghim cho học viên.</p> : null}
        <div className="flex flex-wrap gap-2"><Button type="button" loading={saving} disabled={saving || Boolean(selected?.isHidden) || (pinScope === 'CONTENT' && !targetContentId) || question.trim().length < 5 || answer.trim().length < 5 || !Number.isSafeInteger(order) || order < 0 || order > 100000} onClick={() => void save()}>{published ? 'Lưu và ghim' : 'Lưu bản nháp'}</Button>{selected ? <Button type="button" variant="outline" disabled={saving} onClick={() => void reloadSelected()}>Tải lại bản đã lưu</Button> : null}</div>
      </section>
    </div>}
  </div>;
}
