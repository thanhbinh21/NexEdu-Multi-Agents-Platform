'use client';

import { useState, useTransition } from 'react';
import { RefreshCw } from 'lucide-react';
import type { ApiResponse, ContributionEditorialReview, ContributionFoundationRelation } from '@lms/types';
import {
  getAdminKnowledgeContributionDraft,
  getAdminKnowledgeContributionPacks,
  reviewAdminKnowledgeContribution,
  type AdminKnowledgeContributionDraft,
  type AdminKnowledgeContributionPackSummary,
} from '@/app/actions/knowledge/knowledge-foundation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';
import { Select } from '@/components/ui/select';

type PacksResult = ApiResponse<AdminKnowledgeContributionPackSummary[]>;
type RelationStatus = ContributionEditorialReview['relationDecisions'][number]['status'] | '';

async function recoverableAction<T>(action: () => Promise<ApiResponse<T>>): Promise<ApiResponse<T>> {
  try { return await action(); }
  catch {
    return { success: false, code: 503, message: 'Không tải hoặc lưu được dữ liệu. Nội dung đang nhập được giữ lại; hãy thử lại.', data: null, trace_id: '' };
  }
}

const decisionOptions: Array<{ value: Exclude<RelationStatus, ''>; label: string }> = [
  { value: 'ACCEPTED', label: 'Chấp nhận liên kết bổ sung' },
  { value: 'PENDING', label: 'Chờ xử lý' },
  { value: 'DISPUTED', label: 'Cần xác minh thêm' },
  { value: 'REJECTED', label: 'Từ chối liên kết' },
];

function relationTarget(relation: ContributionFoundationRelation): string {
  if (relation.knowledgeTarget) {
    const target = relation.knowledgeTarget;
    return `${target.nodeKind} · ${target.nodeId} · Knowledge revision r${target.graphRevision}`;
  }
  if (relation.foundationPackVersionId || relation.foundationUnitId) {
    return `Foundation ${relation.foundationPackVersionId ?? ''}${relation.foundationUnitId ? ` · Unit ${relation.foundationUnitId}` : ''}`;
  }
  return 'Chưa có Knowledge target';
}

function contributionDrafts(packs: AdminKnowledgeContributionPackSummary[]) {
  return packs.flatMap(pack => pack.versions
    .filter(version => version.status === 'DRAFT' && version.contributionMetadata?.author.kind === 'CREATOR')
    .map(version => ({ pack, version })));
}

function reviewDetail(label: string, value: unknown) {
  if (value === undefined || value === null || value === '' || Array.isArray(value) && value.length === 0) return null;
  const content = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  return <details key={label} className="rounded-md bg-muted/30 p-3"><summary className="cursor-pointer text-sm font-medium">{label}</summary><pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs leading-relaxed">{content}</pre></details>;
}

export function AdminKnowledgeContributionInbox({ initialResult }: { initialResult: PacksResult }) {
  const [packs, setPacks] = useState(initialResult.success ? initialResult.data ?? [] : []);
  const [draft, setDraft] = useState<AdminKnowledgeContributionDraft | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState('');
  const [relationDecisions, setRelationDecisions] = useState<Array<{ status: RelationStatus; note: string }>>([]);
  const [reviewNote, setReviewNote] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    initialResult.success ? null : { type: 'error', text: initialResult.message },
  );
  const [pending, startTransition] = useTransition();
  const drafts = contributionDrafts(packs);

  function acceptDraft(next: AdminKnowledgeContributionDraft) {
    const changed = Boolean(draft && (draft.id !== next.id || draft.updatedAt !== next.updatedAt));
    const sameRevision = draft?.id === next.id && draft.updatedAt === next.updatedAt;
    setSelectedVersionId(next.id);
    setDraft(next);
    if (!sameRevision) {
      setRelationDecisions(next.contributionMetadata!.relations.map(() => ({ status: '', note: '' })));
      setReviewNote('');
    }
    return changed;
  }

  function openDraft(versionId: string) {
    startTransition(async () => {
      const result = await recoverableAction(() => getAdminKnowledgeContributionDraft(versionId));
      if (!result.success || !result.data || result.data.status !== 'DRAFT' || !result.data.contributionMetadata || result.data.contributionMetadata.author.kind !== 'CREATOR') {
        setMessage({ type: 'error', text: result.success ? 'Bản nháp này không còn là đóng góp Creator.' : result.message });
        return;
      }
      const changedRevision = draft?.id === result.data.id && draft.updatedAt !== result.data.updatedAt;
      acceptDraft(result.data);
      setMessage(changedRevision ? { type: 'error', text: 'Draft đã đổi revision. Hãy đọc lại nội dung và nhập quyết định cho revision mới.' } : null);
    });
  }

  function reloadInbox() {
    startTransition(async () => {
      const result = await recoverableAction(getAdminKnowledgeContributionPacks);
      if (!result.success || !result.data) { setMessage({ type: 'error', text: result.message }); return; }
      setPacks(result.data);
      if (selectedVersionId) {
        const freshDraft = await recoverableAction(() => getAdminKnowledgeContributionDraft(selectedVersionId));
        if (!freshDraft.success || !freshDraft.data || !freshDraft.data.contributionMetadata || freshDraft.data.contributionMetadata.author.kind !== 'CREATOR') {
          setMessage({ type: 'error', text: freshDraft.success ? 'Draft đã bị thay đổi hoặc không còn là đóng góp Creator.' : freshDraft.message });
          return;
        }
        if (freshDraft.data.status !== 'DRAFT') {
          setDraft(null);
          setSelectedVersionId('');
          setMessage({ type: 'error', text: 'Nội dung này không còn là draft có thể đánh giá.' });
          return;
        }
        if (acceptDraft(freshDraft.data)) {
          setMessage({ type: 'error', text: 'Draft đã đổi revision. Hãy đọc lại nội dung và nhập quyết định cho revision mới.' });
          return;
        }
      }
      setMessage({ type: 'success', text: 'Đã tải lại danh sách và revision draft hiện tại.' });
    });
  }

  function saveReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || draft.status !== 'DRAFT' || !draft.contributionMetadata) return;
    if (reviewNote.trim().length < 10 || reviewNote.trim().length > 2000
      || relationDecisions.some(decision => !decision.status || !decision.note.trim() || decision.note.trim().length > 2000)) {
      setMessage({ type: 'error', text: 'Ghi chú đánh giá cần ít nhất 10 ký tự; mỗi liên kết cần quyết định và ghi chú.' });
      return;
    }
    const reviewDecisions: ContributionEditorialReview['relationDecisions'] = relationDecisions.map((decision, relationIndex) => ({
      relationIndex,
      status: decision.status as ContributionEditorialReview['relationDecisions'][number]['status'],
      note: decision.note.trim(),
    }));
    startTransition(async () => {
      const result = await recoverableAction(() => reviewAdminKnowledgeContribution(draft.id, {
        expectedUpdatedAt: draft.updatedAt,
        note: reviewNote.trim(),
        relationDecisions: reviewDecisions,
      }));
      if (!result.success || !result.data) {
        setMessage({ type: 'error', text: result.message });
        return;
      }
      setDraft(current => current ? { ...current, updatedAt: result.data!.updatedAt } : current);
      const refreshed = await recoverableAction(getAdminKnowledgeContributionPacks);
      if (refreshed.success && refreshed.data) setPacks(refreshed.data);
      setMessage({ type: 'success', text: 'Đã lưu đánh giá cho revision này. Creator cần tải lại draft, hoàn tất preflight rồi publish revision mới.' });
    });
  }

  return <section aria-labelledby="creator-contribution-heading" className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
      <h2 id="creator-contribution-heading" className="text-xl font-bold">Hộp thư đóng góp Creator</h2>
      <p className="mt-1 text-sm text-muted-foreground">Đánh giá từng liên kết bổ sung theo revision đã gửi. Chấp nhận liên kết không sửa Knowledge graph chuẩn.</p>
      </div>
      <Button variant="outline" onClick={reloadInbox} disabled={pending} aria-label="Tải lại hộp thư đóng góp Creator"><RefreshCw className="mr-2 size-4" />Tải lại hộp thư</Button>
    </div>
    {message ? <StatusMessage type={message.type} message={message.text} /> : null}
    <div className="grid gap-4 xl:grid-cols-[minmax(17rem,0.75fr)_minmax(0,1.5fr)]">
      <Card>
        <CardHeader><CardTitle>Draft chưa xuất bản ({drafts.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {drafts.map(({ pack, version }) => (
            <button
              key={version.id}
              type="button"
              aria-label={`Mở đánh giá ${version.title} phiên bản ${version.version}`}
              onClick={() => openDraft(version.id)}
              disabled={pending}
              className={`w-full rounded-lg border p-3 text-left transition-colors hover:bg-muted/40 ${draft?.id === version.id ? 'border-primary bg-primary/5' : ''}`}
            >
              <span className="block font-semibold">{version.title}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{pack.key} · v{version.version} · {version.contributionMetadata?.author.displayName}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{version.contributionMetadata?.relations.length ?? 0} liên kết · cập nhật {new Date(version.updatedAt).toLocaleDateString('vi-VN')}</span>
            </button>
          ))}
          {drafts.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Chưa có draft đóng góp Creator cần đánh giá.</p> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{draft ? `Đánh giá ${draft.title} · v${draft.version}` : 'Chi tiết đóng góp'}</CardTitle></CardHeader>
        <CardContent>
          {!draft || !draft.contributionMetadata ? <p className="text-sm text-muted-foreground">Chọn một draft Creator để xem nội dung và ghi nhận quyết định.</p> : <form onSubmit={saveReview} className="space-y-5">
            <section className="space-y-2 rounded-lg border bg-muted/20 p-4 text-sm">
              <p><span className="font-semibold">Creator:</span> {draft.contributionMetadata.author.displayName}</p>
              <p><span className="font-semibold">Goal:</span> {draft.goalId} · {draft.unitCount} unit</p>
              <p><span className="font-semibold">Mô tả đóng góp:</span> {draft.description}</p>
              <p><span className="font-semibold">Phạm vi đóng góp:</span> {draft.contributionMetadata.scopeSummary}</p>
              <p><span className="font-semibold">Cơ sở quyền:</span> {draft.contributionMetadata.rights.basis}</p>
              <p><span className="font-semibold">Bằng chứng quyền:</span> {draft.contributionMetadata.rights.evidenceReference || 'Chưa cung cấp'}</p>
              <p><span className="font-semibold">Điều khoản:</span> {draft.contributionMetadata.rights.terms || 'Chưa cung cấp'}</p>
              <p><span className="font-semibold">Lưu trữ:</span> {draft.contributionMetadata.rights.hostingGranted ? 'Được phép' : 'Chưa cho phép'} · <span className="font-semibold">Giữ revision đã publish:</span> {draft.contributionMetadata.rights.retainPublishedVersions ? 'Có' : 'Không'}</p>
              <p><span className="font-semibold">Platform được bảo trì nội dung:</span> {draft.contributionMetadata.rights.maintenanceAllowed ? 'Được phép' : 'Không được phép'}</p>
            </section>

            <section className="space-y-3">
              <h3 className="font-semibold">Các liên kết được đề xuất</h3>
              {draft.contributionMetadata.relations.map((relation, relationIndex) => (
                <article key={`${relationIndex}:${relation.kind}`} className="space-y-3 rounded-lg border p-4">
                  <div>
                    <h4 className="font-semibold">Liên kết {relationIndex + 1} · {relation.kind.replaceAll('_', ' ')}</h4>
                    <p className="mt-1 text-xs text-muted-foreground">{relationTarget(relation)}</p>
                    <p className="mt-2 text-sm leading-relaxed">{relation.rationale}</p>
                  </div>
                  <label className="block space-y-1 text-sm font-medium">
                    <span>Quyết định liên kết {relationIndex + 1}</span>
                    <Select
                      aria-label={`Quyết định liên kết ${relationIndex + 1}`}
                      value={relationDecisions[relationIndex]?.status ?? ''}
                      onChange={event => setRelationDecisions(current => current.map((decision, index) => index === relationIndex ? { ...decision, status: event.target.value as RelationStatus } : decision))}
                      disabled={pending}
                      className="h-10 w-full rounded-md border bg-background px-3"
                    >
                      <option value="">Chọn quyết định</option>
                      {decisionOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </Select>
                  </label>
                  <label className="block space-y-1 text-sm font-medium">
                    <span>Ghi chú liên kết {relationIndex + 1}</span>
                    <textarea
                      aria-label={`Ghi chú liên kết ${relationIndex + 1}`}
                      value={relationDecisions[relationIndex]?.note ?? ''}
                      onChange={event => setRelationDecisions(current => current.map((decision, index) => index === relationIndex ? { ...decision, note: event.target.value } : decision))}
                      rows={2}
                      maxLength={2000}
                      disabled={pending}
                      className="w-full rounded-md border bg-background p-3"
                    />
                  </label>
                </article>
              ))}
              {draft.contributionMetadata.relations.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Draft này không khai báo liên kết Knowledge.</p> : null}
            </section>

            <section className="space-y-3">
              <div><h3 className="font-semibold">Nội dung draft</h3><p className="text-sm text-muted-foreground">Revision được giữ nguyên trong lúc review: {draft.updatedAt}</p></div>
              {reviewDetail('Claims', draft.targetClaims)}
              {reviewDetail('Requirements', draft.requirements)}
              {reviewDetail('Prerequisites', draft.prerequisites)}
              {reviewDetail('Nguồn tham khảo dùng chung', draft.sourceReferences)}
              <ul className="space-y-2">{draft.units.map((unit, index) => <li key={unit.id} className="rounded-md border p-3"><span className="text-xs text-muted-foreground">Unit {index + 1} · {unit.key}</span><h4 className="font-medium">{unit.title}</h4><p className="mt-1 text-sm text-muted-foreground">{unit.summary}</p><details className="mt-3 rounded-md bg-muted/30 p-3"><summary className="cursor-pointer text-sm font-medium">Chi tiết nội dung Unit</summary><div className="mt-3 space-y-2">
                {reviewDetail('Cách hiểu cốt lõi', unit.mentalModel)}
                {reviewDetail('Ví dụ', unit.examples)}
                {reviewDetail('counterexamples', unit.counterexamples)}
                {reviewDetail('misconceptions', unit.misconceptions)}
                {reviewDetail('tradeoffs', unit.tradeoffs)}
                {reviewDetail('verificationCues', unit.verificationCues)}
                {reviewDetail('practice', unit.practiceItems)}
                {reviewDetail('Nguồn tham khảo', unit.sourceReferences)}
                {reviewDetail('workedExample', unit.workedExample)}
                {reviewDetail('assessmentBlueprint', unit.assessmentBlueprint)}
                {reviewDetail('studyGuide', unit.studyGuide)}
              </div></details></li>)}</ul>
            </section>

            <label className="block space-y-1 text-sm font-medium">
              <span>Ghi chú đánh giá</span>
              <textarea aria-label="Ghi chú đánh giá" value={reviewNote} onChange={event => setReviewNote(event.target.value)} rows={3} maxLength={2000} disabled={pending} className="w-full rounded-md border bg-background p-3" />
              <span className="block text-xs font-normal text-muted-foreground">Tối thiểu 10 ký tự; ghi chú được lưu cho đúng revision.</span>
            </label>
            <Button type="submit" disabled={pending || reviewNote.trim().length < 10 || relationDecisions.some(decision => !decision.status || !decision.note.trim())}>Lưu đánh giá biên tập</Button>
          </form>}
        </CardContent>
      </Card>
    </div>
  </section>;
}
