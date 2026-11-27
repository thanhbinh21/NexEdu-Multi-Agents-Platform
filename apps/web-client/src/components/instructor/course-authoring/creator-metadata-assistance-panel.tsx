'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { SoftSelect } from '@/components/ui/soft-select';
import { formatDateTimeVi } from '@/lib/format';
import {
  applyCreatorMetadataProposalAction,
  createCreatorMetadataProposalAction,
  getCreatorMetadataAssistanceCapabilityAction,
  getCreatorMetadataProposalAction,
  listCreatorMetadataProposalsAction,
  rejectCreatorMetadataProposalAction,
  type CreatorMetadataProposalDto,
  type CreatorMetadataTarget,
  type CreatorMetadataBrief,
} from '@/app/actions/instructor';

interface MetadataChapter {
  id: string;
  title: string;
}

interface Props {
  courseId: string;
  draftRevision: number;
  courseTitle: string;
  courseDescription: string;
  chapters: MetadataChapter[];
  blocked: boolean;
  onApplied: () => Promise<unknown>;
}

type CreateAttempt = {
  brief?: CreatorMetadataBrief;
  providerConsent?: { accepted: true; termsVersion: string; profileVersion: string };
  commandId: string;
  expectedRevision: number;
  context: string;
  targets: CreatorMetadataTarget[];
};

type ApplyAttempt = {
  commandId: string;
  expectedRevision: number;
  targets: CreatorMetadataTarget[];
  overrides?: CreatorMetadataProposalDto['patch'];
};

function targetKey(target: CreatorMetadataTarget): string {
  return target.field === 'sectionTitle' ? `sectionTitle:${target.sectionId}` : target.field;
}

function targetLabel(target: CreatorMetadataTarget, chapterTitles: Map<string, string>): string {
  if (target.field === 'courseTitle') return 'Tiêu đề khóa học';
  if (target.field === 'courseDescription') return 'Mô tả khóa học';
  return `Tên chương: ${chapterTitles.get(target.sectionId) ?? 'Chương không còn khả dụng'}`;
}

function targetBefore(proposal: CreatorMetadataProposalDto, target: CreatorMetadataTarget): string {
  return proposal.baseValues[targetKey(target)] ?? '';
}

function targetAfter(proposal: CreatorMetadataProposalDto, target: CreatorMetadataTarget): string {
  const applied = proposal.status === 'APPLIED' ? proposal.appliedPatch : null;
  if (target.field === 'courseTitle') return applied?.courseTitle ?? proposal.patch.courseTitle ?? '';
  if (target.field === 'courseDescription') return applied?.courseDescription ?? proposal.patch.courseDescription ?? '';
  return applied?.sectionTitles?.find((section) => section.sectionId === target.sectionId)?.title ?? proposal.patch.sectionTitles?.find((section) => section.sectionId === target.sectionId)?.title ?? '';
}

export function CreatorMetadataAssistancePanel({
  courseId,
  draftRevision,
  courseTitle,
  courseDescription,
  chapters,
  blocked,
  onApplied,
}: Props) {
  const [capability, setCapability] = useState<{ enabled: boolean; mode: 'disabled' | 'mock' | 'gemini'; mockOnly: boolean; message: string; termsVersion?: string; profileVersion?: string; disclosure?: string } | null>(null);
  const [proposals, setProposals] = useState<CreatorMetadataProposalDto[]>([]);
  const [proposal, setProposal] = useState<CreatorMetadataProposalDto | null>(null);
  const [hiddenProposalId, setHiddenProposalId] = useState('');
  const [context, setContext] = useState('');
  const [brief, setBrief] = useState<CreatorMetadataBrief>({ topic: courseTitle, audience: '', outcomes: '', language: 'vi', instructions: '' });
  const [createTargets, setCreateTargets] = useState<CreatorMetadataTarget[]>([]);
  const [applyTargets, setApplyTargets] = useState<string[]>([]);
  const [editsByProposal, setEditsByProposal] = useState<Record<string, Record<string, string>>>({});
  const edits = proposal ? editsByProposal[proposal.id] ?? {} : {};
  const [contextConfirmed, setContextConfirmed] = useState(false);
  const [createAttempt, setCreateAttempt] = useState<CreateAttempt | null>(null);
  const [applyAttempt, setApplyAttempt] = useState<ApplyAttempt | null>(null);
  const [rejectCommandId, setRejectCommandId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const chapterTitles = useMemo(() => new Map(chapters.map((chapter) => [chapter.id, chapter.title])), [chapters]);

  const refreshProposals = useCallback(async (preferProposalId?: string) => {
    const result = await listCreatorMetadataProposalsAction(courseId);
    if (!result.success || !result.data) return;
    setProposals(result.data);
    const next = (preferProposalId ? result.data.find((item) => item.id === preferProposalId) : null)
      ?? result.data.find((item) => item.status === 'PROPOSED')
      ?? result.data[0]
      ?? null;
    setProposal(next);
    setApplyTargets([]);
    setApplyAttempt(null);
    setHiddenProposalId('');
  }, [courseId]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getCreatorMetadataAssistanceCapabilityAction(courseId),
      listCreatorMetadataProposalsAction(courseId),
    ]).then(([nextCapability, nextProposals]) => {
      if (!active) return;
      if (nextCapability.success && nextCapability.data) setCapability(nextCapability.data);
      if (nextProposals.success && nextProposals.data) {
        setProposals(nextProposals.data);
        setProposal(nextProposals.data.find((item) => item.status === 'PROPOSED') ?? nextProposals.data[0] ?? null);
      }
    }).catch(() => {
      if (active) setError('Không tải được trạng thái hỗ trợ metadata. Bạn vẫn có thể soạn và lưu thủ công.');
    });
    return () => { active = false; };
  }, [courseId]);

  const displayedProposal = proposal?.id === hiddenProposalId ? null : proposal;
  const hasOpenProposal = displayedProposal?.status === 'PROPOSED';
  const selectedApplyTargets = displayedProposal?.targets.filter((target) => applyTargets.includes(targetKey(target))) ?? [];
  const generationAllowed = capability?.enabled === true && !blocked && !busy;
  const canRetryApply = Boolean(applyAttempt && hasOpenProposal && !busy);
  const applyAllowed = canRetryApply || Boolean(
    hasOpenProposal && capability?.enabled === true && !blocked && !busy && !displayedProposal.stale && selectedApplyTargets.length > 0,
  );

  const changeCreateTarget = (target: CreatorMetadataTarget, checked: boolean) => {
    setCreateTargets((current) => {
      const next = new Map(current.map((item) => [targetKey(item), item]));
      if (checked) next.set(targetKey(target), target);
      else next.delete(targetKey(target));
      return [...next.values()];
    });
    setCreateAttempt(null);
    setError('');
  };

  const sendCreate = async (attempt: CreateAttempt) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await createCreatorMetadataProposalAction(courseId, attempt);
      if (!result.success || !result.data) {
        setError(result.message || 'Không thể tạo proposal. Context và lựa chọn vẫn được giữ để thử lại.');
        return;
      }
      setCreateAttempt(null);
      if (capability?.mode === 'mock') { setContext(''); setCreateTargets([]); setContextConfirmed(false); }
      setApplyAttempt(null);
      const loaded = await getCreatorMetadataProposalAction(courseId, result.data.proposalId);
      if (loaded.success && loaded.data) {
        setProposal(loaded.data);
        setProposals((current) => [loaded.data!, ...current.filter((item) => item.id !== loaded.data!.id)].slice(0, 20));
        setApplyTargets([]);
      } else {
        await refreshProposals(result.data.proposalId);
      }
      setNotice(result.data.status === 'FAILED' ? 'AI chưa tạo được nội dung. Đầu vào vẫn được giữ; bạn có thể chủ động tạo lượt mới hoặc soạn thủ công.' : result.data.status === 'GENERATING' ? 'Yêu cầu đã được ghi nhận. Kiểm tra kết quả để xem tiến trình; thử lại cùng command không gọi AI lần nữa.' : 'Đã tạo đề xuất. Hãy đọc nội dung và chọn từng trường muốn áp dụng.');
    } catch {
      setCreateAttempt(attempt);
      setError('Không rõ yêu cầu đã tới server hay chưa. Thử lại sẽ gửi nguyên command ID để tránh tạo proposal trùng.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = () => {
    if (createAttempt) {
      void sendCreate(createAttempt);
      return;
    }
    const attempt: CreateAttempt = {
      commandId: crypto.randomUUID(),
      expectedRevision: draftRevision,
      context: context.trim(),
      targets: createTargets,
      ...(capability?.mode === 'gemini' && capability.termsVersion && capability.profileVersion ? {
        brief,
        providerConsent: { accepted: true as const, termsVersion: capability.termsVersion, profileVersion: capability.profileVersion },
      } : {}),
    };
    setCreateAttempt(attempt);
    void sendCreate(attempt);
  };

  const sendApply = async (attempt: ApplyAttempt) => {
    if (!displayedProposal) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await applyCreatorMetadataProposalAction(courseId, displayedProposal.id, attempt);
      if (!result.success || !result.data) {
        if (result.code === 409) {
          const latest = await getCreatorMetadataProposalAction(courseId, displayedProposal.id);
          if (latest.success && latest.data) {
            setProposal(latest.data);
            setProposals((current) => current.map((item) => item.id === latest.data!.id ? latest.data! : item));
          }
        }
        setError(result.message || 'Không thể áp dụng proposal. Bản nháp chưa bị thay đổi.');
        return;
      }
      setApplyAttempt(null);
      setNotice(`Đã áp dụng ${result.data.selectedTargets.length} trường vào revision r${result.data.appliedDraftRevision}.`);
      const loaded = await getCreatorMetadataProposalAction(courseId, displayedProposal.id);
      if (loaded.success && loaded.data) {
        setProposal(loaded.data);
        setProposals((current) => current.map((item) => item.id === loaded.data!.id ? loaded.data! : item));
      }
      await onApplied();
    } catch {
      setApplyAttempt(attempt);
      setError('Không rõ Apply đã được ghi nhận hay chưa. Thử lại sẽ gửi nguyên command ID và lựa chọn.');
    } finally {
      setBusy(false);
    }
  };

  const handleApply = () => {
    if (applyAttempt) {
      void sendApply(applyAttempt);
      return;
    }
    if (!displayedProposal || selectedApplyTargets.length === 0) return;
    const attempt: ApplyAttempt = {
      commandId: crypto.randomUUID(),
      expectedRevision: displayedProposal.baseDraftRevision,
      targets: selectedApplyTargets,
      ...(Object.keys(edits).length ? { overrides: selectedApplyTargets.reduce<CreatorMetadataProposalDto['patch']>((patch, target) => {
        const value = edits[targetKey(target)] ?? targetAfter(displayedProposal, target);
        if (target.field === 'courseTitle') patch.courseTitle = value;
        else if (target.field === 'courseDescription') patch.courseDescription = value;
        else (patch.sectionTitles ??= []).push({ sectionId: target.sectionId, title: value });
        return patch;
      }, {}) } : {}),
    };
    setApplyAttempt(attempt);
    void sendApply(attempt);
  };

  const handleReject = async () => {
    if (!displayedProposal) return;
    const commandId = rejectCommandId || crypto.randomUUID();
    setRejectCommandId(commandId);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await rejectCreatorMetadataProposalAction(courseId, displayedProposal.id, commandId);
      if (!result.success) {
        setError(result.message || 'Không thể từ chối proposal.');
        return;
      }
      setRejectCommandId('');
      setNotice('Proposal đã được từ chối; bản nháp không thay đổi.');
      await refreshProposals(displayedProposal.id);
    } catch {
      setError('Không rõ thao tác từ chối đã được ghi nhận hay chưa. Thử lại sẽ dùng cùng command ID.');
    } finally {
      setBusy(false);
    }
  };

  const setApplyTarget = (key: string, checked: boolean) => {
    setApplyTargets((current) => checked ? [...new Set([...current, key])] : current.filter((item) => item !== key));
    setApplyAttempt(null);
    setError('');
  };

  return (
    <Card className="border-primary/20 bg-white/80 shadow-xs">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Sparkles className="size-4 text-primary" /> Hỗ trợ soạn metadata
            </CardTitle>
            <CardDescription className="mt-1">
              Chỉ đề xuất tiêu đề, mô tả và tên các chương hiện có. Bạn xem diff và xác nhận từng trường trước khi sửa bản nháp.
            </CardDescription>
          </div>
          <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
            {capability?.mode === 'gemini' ? 'NexEdu AI · provider được ủy quyền' : 'Mock development · không gọi AI provider'}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {capability && !capability.enabled && (
          <div role="status" className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
            {capability.message} Soạn và lưu nội dung thủ công vẫn dùng được.
          </div>
        )}
        {blocked && (
          <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            Hãy lưu các thay đổi local hoặc xử lý xung đột bản nháp trước khi tạo proposal hay Apply.
          </div>
        )}

        {error && <div role="alert" className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" /><p>{error}</p></div>}
        {notice && <div role="status" aria-live="polite" className="flex gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950"><CheckCircle2 className="mt-0.5 size-4 shrink-0" /><p>{notice}</p></div>}

        {displayedProposal ? (
          <section aria-labelledby="creator-metadata-review-title" className="space-y-4 rounded-xl border border-border/70 bg-background/70 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 id="creator-metadata-review-title" className="font-semibold">Diff proposal · {displayedProposal.status}</h3>
                <p className="mt-1 text-xs text-muted-foreground">Revision nguồn r{displayedProposal.baseDraftRevision} · {displayedProposal.model} · schema {displayedProposal.schemaVersion}</p>
              </div>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setHiddenProposalId(displayedProposal.id)} aria-label="Đóng phần xem proposal">
                <X className="mr-1 size-4" /> Đóng
              </Button>
            </div>

            <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <p className="mb-1 text-xs font-semibold text-muted-foreground">{displayedProposal.mode === 'gemini' ? 'Nội dung nguồn đã xác nhận gửi AI' : 'Context do Creator chủ động nhập · không có provider call'}</p>
              {displayedProposal.brief && <dl className="mb-3 grid gap-2 text-sm">
                <div><dt className="font-semibold">Chủ đề</dt><dd>{displayedProposal.brief.topic}</dd></div>
                <div><dt className="font-semibold">Người học</dt><dd>{displayedProposal.brief.audience}</dd></div>
                <div><dt className="font-semibold">Đầu ra</dt><dd className="whitespace-pre-wrap">{displayedProposal.brief.outcomes}</dd></div>
                <div><dt className="font-semibold">Ngôn ngữ</dt><dd>{displayedProposal.brief.language === 'vi' ? 'Tiếng Việt' : 'English'}</dd></div>
                <div><dt className="font-semibold">Yêu cầu viết</dt><dd>{displayedProposal.brief.instructions || 'Không có yêu cầu bổ sung.'}</dd></div>
              </dl>}
              <p className="whitespace-pre-wrap break-words">{displayedProposal.context || 'Không thêm nội dung nguồn.'}</p>
            </div>

            {displayedProposal.status === 'FAILED' && <div role="alert" className="text-sm text-destructive">AI hiện tạm thời không khả dụng. Vui lòng thử lại sau. Bản nháp không đổi. Đóng phần xem để chỉnh đầu vào hoặc chủ động tạo lượt mới; soạn thủ công vẫn dùng được.</div>}
            {displayedProposal.status === 'GENERATING' && <div role="status" className="flex flex-wrap items-center gap-3 text-sm"><span>AI đang xử lý. Nếu yêu cầu bị gián đoạn, kết quả sẽ báo lỗi sau một phút; không tự gọi lại.</span><Button type="button" variant="outline" onClick={() => void refreshProposals(displayedProposal.id)}>Kiểm tra kết quả</Button></div>}
            {displayedProposal.stale && (
              <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                Proposal dựa trên r{displayedProposal.baseDraftRevision}, còn bản nháp hiện tại là r{displayedProposal.currentRevision}. Không thể Apply hoặc tự rebase; hãy so sánh và tạo proposal mới sau khi đồng bộ nội dung.
              </div>
            )}

            <div className="space-y-3">
              {[...displayedProposal.targets].sort((a, b) => { const rank = (t: CreatorMetadataTarget) => t.field === 'courseTitle' ? -2 : t.field === 'courseDescription' ? -1 : chapters.findIndex(c => c.id === t.sectionId); return rank(a) - rank(b); }).map((target) => {
                const key = targetKey(target);
                const before = targetBefore(displayedProposal, target);
                const after = edits[key] ?? targetAfter(displayedProposal, target);
                const unchanged = before === after;
                return (
                  <article key={key} className="rounded-lg border border-border/70 p-3">
                    <label className="flex cursor-pointer items-start gap-2 font-semibold">
                      <input
                        type="checkbox"
                        className="mt-1 size-4 accent-primary"
                        checked={applyTargets.includes(key)}
                        disabled={displayedProposal.status !== 'PROPOSED' || busy || displayedProposal.stale || blocked || unchanged}
                        onChange={(event) => setApplyTarget(key, event.target.checked)}
                        aria-label={`Chọn áp dụng ${targetLabel(target, chapterTitles)}`}
                      />
                      <span>{targetLabel(target, chapterTitles)}</span>
                    </label>
                    <div className="mt-3 grid gap-2 md:grid-cols-2">
                      <div>
                        <p className="mb-1 text-xs font-semibold text-muted-foreground">Hiện tại</p>
                        <del className="block min-h-16 whitespace-pre-wrap break-words rounded-md border border-border bg-muted/40 p-2 text-sm text-muted-foreground">{before || 'Chưa có nội dung.'}</del>
                      </div>
                      <div>
                        <p className="mb-1 text-xs font-semibold text-primary">{displayedProposal.mode === 'mock' ? 'Proposal · mocked' : 'Đề xuất từ AI'}</p>
                        {displayedProposal.status === 'PROPOSED' ? <textarea
                          aria-label={`Sửa đề xuất ${targetLabel(target, chapterTitles)}`}
                          value={after} rows={target.field === 'courseDescription' ? 6 : 3}
                          maxLength={target.field === 'courseDescription' ? 4000 : 120}
                          disabled={busy || Boolean(applyAttempt)}
                          onChange={(event) => setEditsByProposal((current) => ({ ...current, [displayedProposal.id]: { ...current[displayedProposal.id], [key]: event.target.value } }))}
                          className="min-h-16 w-full rounded-md border border-input bg-background p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        /> : <p className="min-h-16 whitespace-pre-wrap break-words rounded-md border border-border p-2 text-sm">{after || 'Chưa có nội dung.'}</p>}
                        {edits[key] !== undefined && <p className="mt-1 text-xs text-muted-foreground">Đã chỉnh từ đề xuất AI. Bản gốc được giữ để đối chiếu.</p>}
                      </div>
                    </div>
                    {unchanged && <p className="mt-2 text-xs text-muted-foreground">Proposal không đổi trường này so với draft; không cần Apply.</p>}
                  </article>
                );
              })}
            </div>

            {displayedProposal.status === 'PROPOSED' && (
              <div className="flex flex-wrap gap-2 border-t border-border/60 pt-4">
                <Button type="button" onClick={handleApply} disabled={!applyAllowed}>
                  {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                  {applyAttempt ? 'Thử lại Apply cùng command' : `Apply ${selectedApplyTargets.length ? `(${selectedApplyTargets.length} trường)` : 'các trường đã chọn'}`}
                </Button>
                <Button type="button" variant="outline" onClick={() => void handleReject()} disabled={busy || (blocked && !rejectCommandId)}>
                  {rejectCommandId ? 'Thử lại từ chối' : 'Từ chối proposal'}
                </Button>
                <p className="basis-full text-xs text-muted-foreground">Apply là một thao tác kết thúc proposal. Trường chưa chọn giữ nguyên; muốn dùng thêm, hãy tạo proposal mới.</p>
              </div>
            )}
          </section>
        ) : (
          <>
            {proposals.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="creator-metadata-proposal-history" className="text-sm font-medium">Proposal đã lưu</label>
                <SoftSelect
                  id="creator-metadata-proposal-history"
                  size="sm"
                  className="h-9 min-w-48 text-sm"
                  value=""
                  placeholder="Mở proposal cần đối chiếu…"
                  disabled={busy}
                  onValueChange={(value) => {
                    const next = proposals.find((item) => item.id === value);
                    if (next) { setProposal(next); setApplyTargets([]); setApplyAttempt(null); setHiddenProposalId(''); }
                  }}
                  options={[
                    { value: '', label: 'Mở đề xuất cần đối chiếu…' },
                    ...proposals.map((item) => {
                      const statusLabel = item.status === 'APPLIED' ? 'Đã áp dụng' : item.status === 'REJECTED' ? 'Đã từ chối' : item.status === 'FAILED' ? 'Thất bại' : item.status === 'GENERATING' ? 'Đang tạo' : 'Đề xuất';
                      return { value: item.id, label: `${statusLabel} · bản ${item.baseDraftRevision} · ${formatDateTimeVi(item.createdAt)}` };
                    }),
                  ]}
                />
              </div>
            )}

            <div className="space-y-3">
              <fieldset disabled={!generationAllowed || Boolean(createAttempt)} className="space-y-3">
                <legend className="text-sm font-semibold">1. Chọn trường muốn đề xuất</legend>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={createTargets.some((target) => target.field === 'courseTitle')} onChange={(event) => changeCreateTarget({ field: 'courseTitle' }, event.target.checked)} />Tiêu đề khóa học · “{courseTitle}”</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={createTargets.some((target) => target.field === 'courseDescription')} onChange={(event) => changeCreateTarget({ field: 'courseDescription' }, event.target.checked)} />Mô tả khóa học · {courseDescription.slice(0, 90)}{courseDescription.length > 90 ? '…' : ''}</label>
                {chapters.length > 0 && <fieldset className="space-y-2 rounded-lg border border-border/70 p-3"><legend className="px-1 text-xs font-semibold">Tên chương hiện có</legend>{chapters.map((chapter) => <label key={chapter.id} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={createTargets.some((target) => target.field === 'sectionTitle' && target.sectionId === chapter.id)} onChange={(event) => changeCreateTarget({ field: 'sectionTitle', sectionId: chapter.id }, event.target.checked)} />{chapter.title}</label>)}</fieldset>}
              </fieldset>

              {capability?.mode === 'gemini' && <fieldset className="grid gap-3 rounded-lg border border-border p-3 md:grid-cols-2" disabled={!generationAllowed || Boolean(createAttempt)}>
                <legend className="px-1 text-sm font-semibold">Brief để AI viết đúng nội dung</legend>
                <label className="flex flex-col gap-1 text-sm" htmlFor="metadata-topic">Chủ đề *<input id="metadata-topic" value={brief.topic} maxLength={200} onChange={e => setBrief(v => ({ ...v, topic: e.target.value }))} className="rounded-md border border-input bg-background p-2" /></label>
                <label className="flex flex-col gap-1 text-sm" htmlFor="metadata-language">Ngôn ngữ đầu ra<Select id="metadata-language" value={brief.language} onChange={e => setBrief(v => ({ ...v, language: e.target.value as 'vi' | 'en' }))} className="rounded-md border border-input bg-background p-2"><option value="vi">Tiếng Việt</option><option value="en">English</option></Select></label>
                <label className="flex flex-col gap-1 text-sm md:col-span-2" htmlFor="metadata-audience">Ai sẽ học, đã biết những gì? *<textarea id="metadata-audience" value={brief.audience} maxLength={600} onChange={e => setBrief(v => ({ ...v, audience: e.target.value }))} className="rounded-md border border-input bg-background p-2" placeholder="Ví dụ: người mới đã biết HTML, CSS và JavaScript cơ bản." /></label>
                <label className="flex flex-col gap-1 text-sm md:col-span-2" htmlFor="metadata-outcomes">Sau khóa học, người học làm được gì? *<textarea id="metadata-outcomes" value={brief.outcomes} maxLength={2000} onChange={e => setBrief(v => ({ ...v, outcomes: e.target.value }))} className="rounded-md border border-input bg-background p-2" placeholder="Nêu đầu ra và dự án thực hành có thật trong khóa học." /></label>
                <label className="flex flex-col gap-1 text-sm md:col-span-2" htmlFor="metadata-instructions">Yêu cầu cách viết<textarea id="metadata-instructions" value={brief.instructions} maxLength={1000} onChange={e => setBrief(v => ({ ...v, instructions: e.target.value }))} className="rounded-md border border-input bg-background p-2" placeholder="Ví dụ: rõ ràng, ngắn gọn; không hứa hẹn việc làm." /></label>
              </fieldset>}
              <div>
                <label htmlFor="creator-metadata-context" className="mb-1 block text-sm font-semibold">{capability?.mode === 'gemini' ? 'Nội dung nguồn bổ sung (tùy chọn)' : '2. Nhập context ngắn do bạn chủ động chọn'}</label>
                <textarea
                  id="creator-metadata-context"
                  value={context}
                  onChange={(event) => { setContext(event.target.value); setCreateAttempt(null); setError(''); }}
                  disabled={!generationAllowed || Boolean(createAttempt)}
                  maxLength={8_000}
                  rows={4}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                  placeholder="Mục tiêu khóa học, đối tượng học và nội dung bạn muốn làm rõ…"
                  aria-describedby="creator-metadata-context-help"
                />
                <p id="creator-metadata-context-help" className="mt-1 text-xs text-muted-foreground">Không nhập dữ liệu cá nhân, secret hoặc nội dung chưa có quyền sử dụng. {capability?.mode === 'gemini' ? 'Chỉ brief, nguồn ở đây và giá trị của trường đã chọn được gửi để tạo đề xuất; không tự đọc toàn bộ khóa học.' : 'Hiện chỉ chạy deterministic mock; context cần tối thiểu 20 ký tự.'}</p>
                <p className="mt-1 text-right text-xs text-muted-foreground">{context.length}/8.000</p>
              </div>
              {capability?.mode === 'gemini' && capability.disclosure && (
                <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm" role="note">
                  <p>{capability.disclosure}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Điều khoản {capability.termsVersion} · cấu hình {capability.profileVersion}</p>
                </div>
              )}
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={contextConfirmed} onChange={(event) => { setContextConfirmed(event.target.checked); setCreateAttempt(null); }} disabled={!generationAllowed || Boolean(createAttempt)} />
                <span>{capability?.mode === 'gemini' ? 'Tôi có quyền sử dụng brief, nguồn và các trường đã chọn. Tôi đã đọc thông tin trên và đồng ý gửi nội dung đó theo phiên bản điều khoản đang hiển thị.' : 'Tôi đã chọn nội dung context ở trên và xác nhận gửi nội dung đó để tạo proposal. Khi bật, development chỉ dùng mock, không gọi AI provider.'}</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" onClick={handleCreate} disabled={!createAttempt && (!generationAllowed || (capability?.mode === 'gemini' ? brief.topic.trim().length < 3 || brief.audience.trim().length < 5 || brief.outcomes.trim().length < 10 : context.trim().length < 20) || context.trim().length > 8_000 || createTargets.length === 0 || !contextConfirmed)}>
                  {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Sparkles className="mr-2 size-4" />}
                  {createAttempt ? 'Thử lại cùng command' : capability?.mode === 'gemini' ? 'Tạo đề xuất bằng AI' : 'Tạo proposal mock'}
                </Button>
                {createAttempt && <Button type="button" variant="outline" disabled={busy} onClick={() => { setCreateAttempt(null); setNotice('Đã hủy lần thử mới. Không xóa proposal nào đã được server ghi nhận.'); }}>Hủy lần thử</Button>}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
