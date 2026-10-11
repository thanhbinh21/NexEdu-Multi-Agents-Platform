'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, FilePlus2, Pencil, Plus, RotateCcw, Save, Send, ShieldCheck, X } from 'lucide-react';
import { scheduleTask } from '@/lib/schedule-task';
import type { CatalogSelectionMetadata, CatalogSourceUseBasis } from '@lms/types';
import {
  createAdminLearningPathCatalogAction,
  createAdminLearningPathCatalogVersionAction,
  getAdminFoundationDraftAction,
  getAdminGoalPacksAction,
  getAdminLearningPathCatalogAction,
  getAdminLearningPathCatalogVersionAction,
  publishAdminLearningPathCatalogAction,
  reviewAdminLearningPathCatalogAction,
  updateAdminLearningPathCatalogAction,
  withdrawAdminLearningPathCatalogAction,
  type AdminFoundationDraftDto,
  type AdminGoalPackDto,
  type AdminLearningPathCatalogDto,
  type AdminLearningPathCatalogVersionDto,
} from '@/app/actions/admin';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { Textarea } from '@/components/ui/textarea';
import {
  catalogEditorId as editorId,
  catalogInputFromDraft as toCatalogInput,
  emptyCatalogDraft as emptyDraft,
  emptyCatalogModule as emptyModule,
  emptyCatalogSection as emptySection,
  hydrateCatalogDraft as hydrateDraft,
  type DraftModule,
  type DraftState,
} from '@/lib/learning-path-catalog-editor';

type UnitOption = { packKey: string; packTitle: string; packVersionId: string; packVersion: number; unitId: string; unitKey: string; unitTitle: string };
type PendingReadback = { key: string; versionId: string; preserveDraft: boolean };

function splitLines(value: string) { return value.split('\n').map((item) => item.trim()).filter(Boolean); }
function joinLines(value: string[]) { return value.join('\n'); }
function selectionFor(input: DraftState): CatalogSelectionMetadata {
  const selection = input.selection ?? { mode: 'KNOWLEDGE' as const };
  return selection.mode === 'INTERVIEW'
    ? { mode: 'INTERVIEW', ...(selection.roleKey ? { roleKey: selection.roleKey } : {}) }
    : { mode: 'KNOWLEDGE', ...(selection.topicKey ? { topicKey: selection.topicKey } : {}) };
}

export default function AdminLearningPathCatalogPage() {
  const [catalogs, setCatalogs] = useState<AdminLearningPathCatalogDto[]>([]);
  const [units, setUnits] = useState<UnitOption[]>([]);
  const [draft, setDraft] = useState<DraftState>(() => emptyDraft());
  const [activeVersion, setActiveVersion] = useState<AdminLearningPathCatalogVersionDto | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [replacementVersion, setReplacementVersion] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [unitLoadError, setUnitLoadError] = useState<string | null>(null);
  const [unitLoading, setUnitLoading] = useState(false);
  const [pendingReadback, setPendingReadback] = useState<PendingReadback | null>(null);
  const [reuseVersionId, setReuseVersionId] = useState('');
  const [reuseSectionId, setReuseSectionId] = useState('');
  const [reuseModules, setReuseModules] = useState<DraftModule[]>([]);
  const [reuseModuleId, setReuseModuleId] = useState('');
  const [reuseError, setReuseError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const refreshCatalogs = useCallback(async () => {
    try {
      const result = await getAdminLearningPathCatalogAction();
      if (result.success && result.data) {
        setCatalogs(result.data);
        return { success: true as const };
      }
      return { success: false as const, message: result.message || 'Không tải lại được danh sách catalog.' };
    } catch {
      return { success: false as const, message: 'Không tải lại được danh sách catalog.' };
    }
  }, []);

  const loadFoundationUnits = useCallback(async (isActive: () => boolean = () => true) => {
    setUnitLoading(true);
    setUnitLoadError(null);
    try {
    const packResult = await getAdminGoalPacksAction();
    if (!isActive()) return;
    if (!packResult.success || !packResult.data) {
      setUnitLoadError(packResult.message || 'Không tải được danh sách Unit Foundation.');
      setUnitLoading(false);
      return;
    }
    const foundationPacks = packResult.data.filter((pack) => pack.isFoundation);
    const publishedVersions = foundationPacks.flatMap((pack) => pack.versions.filter((version) => version.status === 'PUBLISHED').map((version) => ({ pack, version })));
    const details = await Promise.allSettled(publishedVersions.map(({ version }) => getAdminFoundationDraftAction(version.id)));
    if (!isActive()) return;
    const options: UnitOption[] = [];
    let failedDetails = 0;
    details.forEach((result, index) => {
      if (result.status !== 'fulfilled' || !result.value.success || !result.value.data) { failedDetails += 1; return; }
      const candidate = publishedVersions[index];
      if (candidate) options.push(...foundationUnitOptions(candidate.pack, candidate.version.id, candidate.version.version, result.value.data));
    });
    setUnits(options);
    setUnitLoadError(failedDetails > 0 ? `Không tải được nội dung của ${failedDetails} phiên bản Foundation. Hãy thử tải lại để tránh bỏ sót Unit.` : null);
    } catch {
      if (isActive()) setUnitLoadError('Không tải được danh sách Unit Foundation. Hãy thử tải lại.');
    } finally {
      if (isActive()) setUnitLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const cancel = scheduleTask(() => {
      void Promise.all([getAdminLearningPathCatalogAction(), loadFoundationUnits(() => active)]).then(([catalogResult]) => {
        if (!active) return;
        if (catalogResult.success && catalogResult.data) setCatalogs(catalogResult.data);
        else if (!catalogResult.success) setMessage(catalogResult.message || 'Không tải được catalog.');
        setLoading(false);
      }).catch(() => {
        if (active) { setMessage('Dịch vụ catalog hiện không khả dụng.'); setLoading(false); }
      });
    });
    return () => {
      active = false;
      cancel();
    };
  }, [loadFoundationUnits]);
  const unitByReference = useMemo(() => new Map(units.map((unit) => [referenceKey(unit.packVersionId, unit.unitKey), unit])), [units]);

  async function readVersion(key: string, versionId: string, options: { preserveDraft?: boolean } = {}) {
    const result = await getAdminLearningPathCatalogVersionAction(key, versionId);
    if (!result.success || !result.data) return null;
    setActiveVersion(result.data);
    if (!options.preserveDraft) setDraft(inputFromVersion(result.data));
    setPendingReadback(null);
    return result.data;
  }

  async function openVersion(key: string, versionId: string) {
    setBusy(true);
    try {
      const version = await readVersion(key, versionId);
      if (!version) { setMessage('Không tải được phiên bản catalog. Hãy thử mở lại.'); return; }
      setReviewNote('');
      setWithdrawReason('');
      setReplacementVersion('');
      setMessage(null);
    } catch {
      setMessage('Không tải được phiên bản catalog. Hãy thử mở lại.');
    } finally {
      setBusy(false);
    }
  }

  async function retryReadback() {
    if (!pendingReadback) return;
    setBusy(true);
    try {
      const version = await readVersion(pendingReadback.key, pendingReadback.versionId, { preserveDraft: pendingReadback.preserveDraft });
      if (!version) { setMessage('Chưa tải được trạng thái phiên bản. Nội dung và ghi chú vẫn được giữ.'); return; }
      const refreshed = await refreshCatalogs();
      setMessage(refreshed.success ? 'Đã tải lại trạng thái phiên bản.' : 'Đã tải trạng thái phiên bản; danh sách catalog chưa được cập nhật.');
    } catch {
      setMessage('Chưa tải được trạng thái phiên bản. Nội dung và ghi chú vẫn được giữ.');
    } finally {
      setBusy(false);
    }
  }

  async function loadReusableModules() {
    const source = catalogs.flatMap((catalog) => catalog.versions.map((version) => ({ key: catalog.key, version })))
      .find(({ version }) => version.id === reuseVersionId);
    if (!source) return;
    setBusy(true);
    setReuseError(null);
    try {
      const result = await getAdminLearningPathCatalogVersionAction(source.key, source.version.id);
      if (!result.success || !result.data) {
        setReuseModules([]);
        setReuseError(result.message || 'Không tải được mô-đun từ lộ trình đã chọn.');
        return;
      }
      const modules = result.data.sections.flatMap((section) => section.modules.map((module) => ({
        ...module,
        editorId: editorId(),
        learnMore: module.learnMore.map((item) => ({ ...item, editorId: editorId() })),
      })));
      setReuseModules(modules);
      setReuseModuleId(modules[0]?.editorId ?? '');
      if (modules.length === 0) setReuseError('Lộ trình đã chọn chưa có mô-đun để tái sử dụng.');
    } catch {
      setReuseModules([]);
      setReuseError('Không tải được mô-đun từ lộ trình đã chọn.');
    } finally {
      setBusy(false);
    }
  }

  function addReusableModule() {
    const source = reuseModules.find((module) => module.editorId === reuseModuleId);
    const sectionIndex = draft.sections.findIndex((section) => section.editorId === (reuseSectionId || draft.sections[0]?.editorId));
    if (!source || sectionIndex < 0) return;
    if (draft.sections.some((section) => section.modules.some((module) => module.key === source.key))) {
      setReuseError(`Mã mô-đun ${source.key} đã có trong lộ trình này.`);
      return;
    }
    const copy: DraftModule = { ...source, editorId: editorId(), order: draft.sections[sectionIndex]!.modules.length, prerequisites: [...source.prerequisites], references: source.references.map((reference) => ({ ...reference })), learnMore: source.learnMore.map((item) => ({ ...item, editorId: editorId() })), optionalCourses: source.optionalCourses.map((course) => ({ ...course, outcomeKeys: [...course.outcomeKeys] })) };
    updateSection(sectionIndex, { modules: [...draft.sections[sectionIndex]!.modules, copy] }, draft, updateDraft);
    setReuseError(null);
  }

  function beginNew() {
    if (pendingReadback) return;
    setActiveVersion(null);
    setDraft(emptyDraft());
    setReviewNote('');
    setWithdrawReason('');
    setReplacementVersion('');
    setPendingReadback(null);
    setMessage(null);
  }

  async function beginNext(key: string) {
    setBusy(true);
    try {
      const result = await createAdminLearningPathCatalogVersionAction(key);
      if (!result.success || !result.data) { setMessage(result.message || 'Không tạo được revision mới.'); return; }
      const refreshed = await refreshCatalogs();
      const version = await readVersion(key, result.data.id);
      if (!version) {
        setPendingReadback({ key, versionId: result.data.id, preserveDraft: false });
        setMessage('Revision đã được tạo nhưng chưa tải lại được. Hãy thử tải revision; không tạo lại.');
      } else setMessage(refreshed.success ? null : 'Đã mở revision; danh sách catalog chưa tải lại được.');
    } catch {
      setMessage('Không xác nhận được việc tạo revision. Hãy tải lại danh sách trước khi thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    if (pendingReadback) return;
    const selection = selectionFor(draft);
    const input = toCatalogInput({
      ...draft,
      key: draft.key.trim().toLowerCase(),
      selection,
    });
    setBusy(true);
    try {
      const result = activeVersion
        ? await updateAdminLearningPathCatalogAction(input.key, activeVersion.id, { ...input, expectedUpdatedAt: activeVersion.updatedAt })
        : await createAdminLearningPathCatalogAction(input);
      if (!result.success || !result.data) { setMessage(result.message || 'Không lưu được draft. Dữ liệu đang sửa vẫn được giữ.'); return; }
      const refreshed = await refreshCatalogs();
      const version = await readVersion(input.key, result.data.id);
      if (!version) {
        setPendingReadback({ key: input.key, versionId: result.data.id, preserveDraft: false });
        setMessage('Draft đã được lưu nhưng chưa tải lại được. Nội dung đang giữ; thử tải revision, không gửi lại lệnh lưu.');
      } else setMessage(refreshed.success ? 'Bản nháp đã lưu và tải lại.' : 'Bản nháp đã lưu và tải lại; danh sách catalog chưa được cập nhật.');
    } catch {
      setMessage('Không xác nhận được việc lưu draft. Nội dung đang sửa vẫn được giữ; hãy tải revision trước khi gửi lại.');
    } finally {
      setBusy(false);
    }
  }

  async function reviewDraft(decision: 'APPROVED' | 'REJECTED') {
    if (!activeVersion || pendingReadback || activeVersion.status !== 'DRAFT' || reviewNote.trim().length < 10) return;
    setBusy(true);
    try {
      const version = activeVersion;
      const result = await reviewAdminLearningPathCatalogAction(version.key, version.id, { expectedUpdatedAt: version.updatedAt, decision, note: reviewNote.trim() });
      if (!result.success || !result.data) { setMessage(result.message || 'Review chưa được ghi nhận. Draft và ghi chú vẫn được giữ.'); return; }
      const refreshed = await readVersion(version.key, version.id, { preserveDraft: true });
      if (!refreshed) {
        setPendingReadback({ key: version.key, versionId: version.id, preserveDraft: true });
        setMessage('Review đã được ghi nhận nhưng chưa tải lại được revision. Draft và ghi chú vẫn được giữ.');
      } else {
        const catalogList = await refreshCatalogs();
        const listNotice = catalogList.success ? '' : ' Danh sách catalog chưa được cập nhật.';
        setMessage(`${decision === 'APPROVED' ? 'Review APPROVED đã gắn với phiên bản hiện tại.' : 'Review REJECTED đã gắn với phiên bản hiện tại.'}${listNotice}`);
      }
    } catch {
      setMessage('Không xác nhận được trạng thái review. Draft và ghi chú vẫn được giữ; hãy tải revision trước khi thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function publishDraft() {
    if (!activeVersion || pendingReadback || activeVersion.status !== 'DRAFT' || activeVersion.reviewStatus !== 'APPROVED') return;
    const version = activeVersion;
    setBusy(true);
    try {
      const result = await publishAdminLearningPathCatalogAction(version.key, version.id, version.updatedAt);
      const catalogList = await refreshCatalogs();
      const readback = await getAdminLearningPathCatalogVersionAction(version.key, version.id);
      if (readback.success && readback.data) {
        const published = readback.data.status === 'PUBLISHED';
        if (result.success && published) {
          setActiveVersion(readback.data);
          setMessage(catalogList.success
            ? `Đã publish ${version.key} v${readback.data.version} và xác nhận trạng thái.`
            : `Đã publish ${version.key} v${readback.data.version} và xác nhận trạng thái; danh sách catalog chưa được cập nhật.`);
        } else if (!result.success) {
          if (published) setActiveVersion(readback.data);
          setMessage(`${result.message || 'Kết quả publish chưa được xác nhận.'} Trạng thái hiện tại: ${readback.data.status}. Nội dung và ghi chú được giữ; hãy kiểm tra trước khi thử lại.${catalogList.success ? '' : ' Danh sách catalog chưa được cập nhật.'}`);
        } else {
          setPendingReadback({ key: version.key, versionId: version.id, preserveDraft: true });
          setMessage('Đã gửi yêu cầu publish nhưng chưa xác nhận được trạng thái. Nội dung và ghi chú được giữ; hãy tải lại phiên bản.');
        }
      } else {
        setPendingReadback({ key: version.key, versionId: version.id, preserveDraft: true });
        setMessage(`${result.success ? 'Yêu cầu publish đã được gửi.' : result.message || 'Chưa xác nhận được publish.'} Không tải được phiên bản; nội dung và ghi chú được giữ. Hãy tải lại trạng thái trước khi thử lại.`);
      }
    } catch {
      setPendingReadback({ key: version.key, versionId: version.id, preserveDraft: true });
      setMessage('Chưa xác nhận được publish. Nội dung và ghi chú được giữ; hãy tải lại phiên bản trước khi thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function withdrawVersion() {
    if (!activeVersion || pendingReadback || activeVersion.status !== 'PUBLISHED' || withdrawReason.trim().length < 10) return;
    const version = activeVersion;
    const parsedReplacement = replacementVersion.trim() ? Number(replacementVersion) : undefined;
    setBusy(true);
    try {
      const result = await withdrawAdminLearningPathCatalogAction(version.key, version.id, {
        expectedUpdatedAt: version.updatedAt,
        reason: withdrawReason.trim(),
        ...(parsedReplacement ? { replacementVersion: parsedReplacement } : {}),
      });
      const catalogList = await refreshCatalogs();
      const readback = await getAdminLearningPathCatalogVersionAction(version.key, version.id);
      if (readback.success && readback.data) {
        const withdrawn = readback.data.status === 'WITHDRAWN';
        if (result.success && withdrawn) {
          setActiveVersion(readback.data);
          setMessage(catalogList.success
            ? 'Phiên bản đã rút và trạng thái đã được xác nhận. Nội dung và lý do được giữ.'
            : 'Phiên bản đã rút và trạng thái đã được xác nhận. Nội dung và lý do được giữ; danh sách catalog chưa được cập nhật.');
        } else if (!result.success) {
          if (withdrawn) setActiveVersion(readback.data);
          setMessage(`${result.message || 'Kết quả rút phiên bản chưa được xác nhận.'} Trạng thái hiện tại: ${readback.data.status}. Nội dung và lý do được giữ; hãy kiểm tra trước khi thử lại.${catalogList.success ? '' : ' Danh sách catalog chưa được cập nhật.'}`);
        } else {
          setPendingReadback({ key: version.key, versionId: version.id, preserveDraft: true });
          setMessage('Đã gửi yêu cầu rút phiên bản nhưng chưa xác nhận được trạng thái. Nội dung và lý do được giữ; hãy tải lại phiên bản.');
        }
      } else {
        setPendingReadback({ key: version.key, versionId: version.id, preserveDraft: true });
        setMessage(`${result.success ? 'Yêu cầu rút phiên bản đã được gửi.' : result.message || 'Chưa xác nhận được việc rút.'} Không tải được phiên bản; nội dung và lý do được giữ. Hãy tải lại trạng thái trước khi thử lại.`);
      }
    } catch {
      setPendingReadback({ key: version.key, versionId: version.id, preserveDraft: true });
      setMessage('Chưa xác nhận được việc rút phiên bản. Nội dung và lý do được giữ; hãy tải lại phiên bản trước khi thử lại.');
    } finally {
      setBusy(false);
    }
  }

  function updateDraft(patch: Partial<DraftState>) { setDraft((current) => ({ ...current, ...patch })); }

  return (
    <div className="flex w-full flex-col gap-6">
      <PageHeader eyebrow="Biên tập kiến thức" title="Learning Path Catalog" description="Tổ chức lộ trình theo chủ đề, mục tiêu và kiến thức nền đã phát hành." variant="workspace" />
      {message && <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">{message}</div>}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div><CardTitle>Catalog và lịch sử phiên bản</CardTitle><CardDescription>Xem nội dung, kết quả review và trạng thái của từng phiên bản.</CardDescription></div>
          <Button type="button" onClick={beginNew} disabled={busy || Boolean(pendingReadback)}><FilePlus2 data-icon="inline-start" />Tạo catalog</Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {loading ? <p role="status" className="text-sm text-muted-foreground">Đang tải catalog và Foundation Unit đã phát hành…</p> : catalogs.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có catalog. Tạo một draft để bắt đầu taxonomy và các phần học.</p> : catalogs.map((catalog) => <section key={catalog.key} className="flex flex-col gap-3 border-t pt-4 first:border-0 first:pt-0">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">{catalog.key}</h2><p className="text-xs text-muted-foreground">{catalog.versions.length} revision · mã chủ đề/nhóm phỏng vấn thuộc metadata catalog</p></div>
              {catalog.versions[0]?.status !== 'DRAFT' && <Button type="button" variant="outline" size="sm" disabled={busy || Boolean(pendingReadback)} onClick={() => void beginNext(catalog.key)}><RotateCcw data-icon="inline-start" />Tạo phiên bản mới</Button>}
            </div>
            <div className="flex flex-col gap-2">{catalog.versions.map((version) => <div key={version.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-3">
              <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">v{version.version} · {version.title}</span><StatusBadge status={version.status} size="sm" /><span className="text-xs text-muted-foreground">Review {version.reviewStatus}{version.reviewedBy ? ` · reviewer ${version.reviewedBy}` : ''}</span></div>
              <Button type="button" variant="outline" size="sm" disabled={busy || Boolean(pendingReadback)} onClick={() => void openVersion(catalog.key, version.id)}><Pencil data-icon="inline-start" />{version.status === 'DRAFT' ? 'Mở bản nháp' : 'Xem phiên bản'}</Button>
            </div>)}</div>
          </section>)}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{activeVersion ? `${activeVersion.key} · v${activeVersion.version}` : 'Lộ trình mới'}</CardTitle><CardDescription>{activeVersion ? `${activeVersion.status} · cập nhật ${activeVersion.updatedAt}` : 'Tạo lộ trình từ các Unit nền đã phát hành.'}</CardDescription></CardHeader>
        <CardContent className="flex flex-col gap-6">
          {pendingReadback && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"><span>Chưa xác nhận được trạng thái. Nội dung và ghi chú vẫn được giữ đến khi tải lại thành công.</span><Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void retryReadback()}>Tải lại trạng thái</Button></div>}
          <fieldset disabled={busy || Boolean(pendingReadback) || (activeVersion !== null && activeVersion.status !== 'DRAFT')} className="flex flex-col gap-5 disabled:opacity-70">
            <legend className="sr-only">Thông tin catalog</legend>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Mã catalog" htmlFor="catalog-key"><Input id="catalog-key" value={draft.key} disabled={activeVersion !== null} onChange={(event) => updateDraft({ key: event.target.value.toLowerCase() })} placeholder="java-backend" /></Field>
              <Field label="Chế độ học" htmlFor="catalog-mode"><select id="catalog-mode" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={draft.selection?.mode ?? 'KNOWLEDGE'} onChange={(event) => updateDraft({ selection: event.target.value === 'INTERVIEW' ? { mode: 'INTERVIEW', roleKey: '' } : { mode: 'KNOWLEDGE', topicKey: '' } })}><option value="KNOWLEDGE">Học và ôn kiến thức</option><option value="INTERVIEW">Ôn luyện phỏng vấn</option></select></Field>
              <Field label="Tên catalog" htmlFor="catalog-title"><Input id="catalog-title" value={draft.title} onChange={(event) => updateDraft({ title: event.target.value })} /></Field>
              <Field label="Tên tiếng Việt" htmlFor="catalog-title-vi"><Input id="catalog-title-vi" value={draft.titleVi ?? ''} onChange={(event) => updateDraft({ titleVi: event.target.value || null })} /></Field>
              {draft.selection?.mode === 'INTERVIEW'
                ? <Field label="Nhóm nghề phỏng vấn (không phải role tài khoản)" htmlFor="catalog-role"><Input id="catalog-role" value={draft.selection.roleKey ?? ''} onChange={(event) => updateDraft({ selection: { mode: 'INTERVIEW', roleKey: event.target.value.toLowerCase() } })} placeholder="java-backend" /></Field>
                : <Field label="Chủ đề kiến thức" htmlFor="catalog-topic"><Input id="catalog-topic" value={draft.selection?.topicKey ?? ''} onChange={(event) => updateDraft({ selection: { mode: 'KNOWLEDGE', topicKey: event.target.value.toLowerCase() } })} placeholder="backend" /></Field>}
              <ArrayField label="Tên gọi khác" value={draft.aliases} onChange={(aliases) => updateDraft({ aliases })} />
              <ArrayField label="Đối tượng phù hợp" value={draft.audience} onChange={(audience) => updateDraft({ audience })} />
              <ArrayField label="Điều kiện tiên quyết" value={draft.prerequisites} onChange={(prerequisites) => updateDraft({ prerequisites })} />
              <ArrayField label="Kết quả hướng tới" value={draft.outcomes} onChange={(outcomes) => updateDraft({ outcomes })} />
              <ArrayField label="Công nghệ liên quan" value={draft.technologyKeys} onChange={(technologyKeys) => updateDraft({ technologyKeys })} />
              <Field label="Mô tả" htmlFor="catalog-description"><Textarea id="catalog-description" value={draft.description} onChange={(event) => updateDraft({ description: event.target.value })} rows={4} /></Field>
            </div>
          </fieldset>

          <section className="flex flex-col gap-4" aria-labelledby="catalog-sections-heading">
            <fieldset disabled={!canEdit(activeVersion) || busy || Boolean(pendingReadback)} className="flex flex-col gap-4 disabled:opacity-70">
              <legend className="sr-only">Catalog sections and reusable modules</legend>
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 id="catalog-sections-heading" className="font-semibold">Phần học và mô-đun</h3><p className="text-xs text-muted-foreground">Giữ cùng module key và chọn đúng cùng PackVersion/Unit ở template khác để tái sử dụng knowledge; thứ tự và prerequisite thuộc từng catalog.</p></div>
              {canEdit(activeVersion) && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => updateDraft({ sections: [...draft.sections, emptySection(draft.sections.length)] })}><Plus data-icon="inline-start" />Thêm phần học</Button>}
            </div>
            {canEdit(activeVersion) && <div className="flex flex-col gap-3 rounded-lg border bg-muted/15 p-3"><p className="text-sm font-semibold">Tái sử dụng mô-đun đã lưu</p><div className="grid gap-3 md:grid-cols-[2fr_2fr_1fr_auto]"><Field label="Nguồn lộ trình" htmlFor="reuse-catalog-version"><select id="reuse-catalog-version" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={reuseVersionId} disabled={busy || Boolean(pendingReadback)} onChange={(event) => { setReuseVersionId(event.target.value); setReuseModules([]); setReuseModuleId(''); setReuseError(null); }}><option value="">Chọn phiên bản đã phát hành</option>{catalogs.flatMap((catalog) => catalog.versions.filter((version) => version.status === 'PUBLISHED' || version.status === 'RETIRED').map((version) => <option key={version.id} value={version.id}>{catalog.key} · v{version.version} · {version.title}</option>))}</select></Field><div className="flex items-end gap-2"><Button type="button" variant="outline" disabled={busy || Boolean(pendingReadback) || !reuseVersionId} onClick={() => void loadReusableModules()}><Pencil data-icon="inline-start" />Tải mô-đun</Button>{reuseModules.length > 0 && <Field label="Mô-đun" htmlFor="reuse-module"><select id="reuse-module" className="h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm" value={reuseModuleId} onChange={(event) => setReuseModuleId(event.target.value)}>{reuseModules.map((module) => <option key={module.editorId} value={module.editorId}>{module.key} · {module.title}</option>)}</select></Field>}</div><Field label="Thêm vào phần" htmlFor="reuse-target-section"><select id="reuse-target-section" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={reuseSectionId || draft.sections[0]?.editorId || ''} onChange={(event) => setReuseSectionId(event.target.value)}>{draft.sections.map((section, index) => <option key={section.editorId} value={section.editorId}>Phần học {index + 1} · {section.title || section.key}</option>)}</select></Field><Button type="button" disabled={busy || Boolean(pendingReadback) || !reuseModuleId || draft.sections.length === 0} onClick={addReusableModule}><Copy data-icon="inline-start" />Dùng lại mô-đun</Button></div>{reuseError && <p role="alert" className="text-sm text-destructive">{reuseError}</p>}<p className="text-xs text-muted-foreground">Mô-đun giữ nguyên mã, nội dung, nguồn và đúng PackVersion/Unit đã ghim.</p></div>}
            {unitLoadError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"><span>{unitLoadError}</span><Button type="button" size="sm" variant="outline" disabled={unitLoading} onClick={() => void loadFoundationUnits()}>{unitLoading ? 'Đang tải…' : 'Thử tải lại Unit'}</Button></div>}
            {draft.sections.map((section, sectionIndex) => <Card key={section.editorId} className="border-primary/15 bg-muted/10">
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3"><div><CardTitle className="text-base">Phần học {sectionIndex + 1}</CardTitle><CardDescription>Nhóm các mô-đun theo thứ tự học và điều kiện tiên quyết.</CardDescription></div><div className="flex gap-1"><MoveButton label={`Chuyển phần ${sectionIndex + 1} lên`} disabled={!canEdit(activeVersion) || sectionIndex === 0 || busy} onClick={() => moveSection(sectionIndex, -1, draft, updateDraft)} direction="up" /><MoveButton label={`Chuyển phần ${sectionIndex + 1} xuống`} disabled={!canEdit(activeVersion) || sectionIndex === draft.sections.length - 1 || busy} onClick={() => moveSection(sectionIndex, 1, draft, updateDraft)} direction="down" />{canEdit(activeVersion) && <Button type="button" variant="ghost" size="icon" disabled={busy || draft.sections.length < 2} aria-label={`Xóa phần học ${sectionIndex + 1}`} onClick={() => updateDraft({ sections: draft.sections.filter((_, index) => index !== sectionIndex) })}><X /></Button>}</div></CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="grid gap-3 md:grid-cols-2"><Field label="Section key" htmlFor={`section-${sectionIndex}-key`}><Input id={`section-${sectionIndex}-key`} value={section.key} onChange={(event) => updateSection(sectionIndex, { key: event.target.value.toLowerCase() }, draft, updateDraft)} /></Field><ArrayField label="Prerequisites (section key)" value={section.prerequisites} onChange={(prerequisites) => updateSection(sectionIndex, { prerequisites }, draft, updateDraft)} /><Field label="Tên phần học" htmlFor={`section-${sectionIndex}-title`}><Input id={`section-${sectionIndex}-title`} value={section.title} onChange={(event) => updateSection(sectionIndex, { title: event.target.value }, draft, updateDraft)} /></Field><Field label="Mô tả phần học" htmlFor={`section-${sectionIndex}-summary`}><Textarea id={`section-${sectionIndex}-summary`} value={section.summary} onChange={(event) => updateSection(sectionIndex, { summary: event.target.value }, draft, updateDraft)} rows={2} /></Field></div>
                {section.modules.map((module, moduleIndex) => <div key={module.editorId} className="flex flex-col gap-4 rounded-xl border bg-background p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">Mô-đun {sectionIndex + 1}.{moduleIndex + 1}</h4><div className="flex gap-1"><MoveButton label={`Chuyển mô-đun ${moduleIndex + 1} lên`} disabled={!canEdit(activeVersion) || moduleIndex === 0 || busy} onClick={() => moveModule(sectionIndex, moduleIndex, -1, draft, updateDraft)} direction="up" /><MoveButton label={`Chuyển mô-đun ${moduleIndex + 1} xuống`} disabled={!canEdit(activeVersion) || moduleIndex === section.modules.length - 1 || busy} onClick={() => moveModule(sectionIndex, moduleIndex, 1, draft, updateDraft)} direction="down" />{canEdit(activeVersion) && <Button type="button" variant="ghost" size="icon" disabled={busy || section.modules.length < 2} aria-label={`Xóa mô-đun ${moduleIndex + 1}`} onClick={() => updateSection(sectionIndex, { modules: section.modules.filter((_, index) => index !== moduleIndex) }, draft, updateDraft)}><X /></Button>}</div></div>
                  <div className="grid gap-3 md:grid-cols-2"><Field label="Shared module key" htmlFor={`module-${sectionIndex}-${moduleIndex}-key`}><Input id={`module-${sectionIndex}-${moduleIndex}-key`} value={module.key} onChange={(event) => updateModule(sectionIndex, moduleIndex, { key: event.target.value.toLowerCase() }, draft, updateDraft)} /></Field><ArrayField label="Prerequisites (module key)" value={module.prerequisites} onChange={(prerequisites) => updateModule(sectionIndex, moduleIndex, { prerequisites }, draft, updateDraft)} /><Field label="Tên mô-đun" htmlFor={`module-${sectionIndex}-${moduleIndex}-title`}><Input id={`module-${sectionIndex}-${moduleIndex}-title`} value={module.title} onChange={(event) => updateModule(sectionIndex, moduleIndex, { title: event.target.value }, draft, updateDraft)} /></Field><Field label="Mô tả và phạm vi" htmlFor={`module-${sectionIndex}-${moduleIndex}-summary`}><Textarea id={`module-${sectionIndex}-${moduleIndex}-summary`} value={module.summary} onChange={(event) => updateModule(sectionIndex, moduleIndex, { summary: event.target.value }, draft, updateDraft)} rows={2} /></Field><Field label="Thời gian ước tính (phút)" htmlFor={`module-${sectionIndex}-${moduleIndex}-minutes`}><Input id={`module-${sectionIndex}-${moduleIndex}-minutes`} type="number" min={1} value={module.estimatedMinutes} onChange={(event) => updateModule(sectionIndex, moduleIndex, { estimatedMinutes: Number(event.target.value) }, draft, updateDraft)} /></Field></div>
                  <UnitReferencePicker module={module} units={units} unitByReference={unitByReference} disabled={!canEdit(activeVersion) || busy} onChange={(references) => updateModule(sectionIndex, moduleIndex, { references }, draft, updateDraft)} />
                  <SourceEditor module={module} disabled={!canEdit(activeVersion) || busy} onChange={(learnMore) => updateModule(sectionIndex, moduleIndex, { learnMore }, draft, updateDraft)} />
                </div>)}
                {canEdit(activeVersion) && <Button type="button" variant="outline" size="sm" className="self-start" disabled={busy} onClick={() => updateSection(sectionIndex, { modules: [...section.modules, emptyModule(section.modules.length)] }, draft, updateDraft)}><Plus data-icon="inline-start" />Thêm mô-đun</Button>}
              </CardContent>
            </Card>)}
            </fieldset>
          </section>

          {activeVersion && <div className="rounded-xl border bg-muted/20 p-4 text-sm" role="status"><p><strong>Review:</strong> {activeVersion.reviewStatus}{activeVersion.reviewedBy ? ` · reviewer ${activeVersion.reviewedBy}` : ''}</p>{activeVersion.reviewNote && <p className="mt-1 text-muted-foreground">{activeVersion.reviewNote}</p>}{activeVersion.reviewContentHash && <p className="mt-1 break-all text-xs text-muted-foreground">Hash đã review: {activeVersion.reviewContentHash}</p>}</div>}

          <div className="flex flex-col gap-3 border-t pt-4">
            {canEdit(activeVersion) && <div className="flex flex-wrap gap-2"><Button type="button" onClick={() => void saveDraft()} disabled={busy || Boolean(pendingReadback)}><Save data-icon="inline-start" />Lưu lộ trình</Button><Field label="Ghi chú review (ít nhất 10 ký tự)" htmlFor="catalog-review-note" className="min-w-[260px] flex-1"><Input id="catalog-review-note" value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} disabled={busy || Boolean(pendingReadback)} /></Field><Button type="button" variant="outline" disabled={busy || Boolean(pendingReadback) || !activeVersion || reviewNote.trim().length < 10} onClick={() => void reviewDraft('APPROVED')}><ShieldCheck data-icon="inline-start" />Approve review</Button><Button type="button" variant="outline" disabled={busy || Boolean(pendingReadback) || !activeVersion || reviewNote.trim().length < 10} onClick={() => void reviewDraft('REJECTED')}>Reject review</Button><Button type="button" disabled={busy || Boolean(pendingReadback) || activeVersion?.reviewStatus !== 'APPROVED'} onClick={() => void publishDraft()}><Send data-icon="inline-start" />Publish đúng revision</Button></div>}
            {activeVersion?.status === 'PUBLISHED' && <div className="flex flex-wrap items-end gap-3 rounded-xl border border-destructive/30 p-3"><Field label="Lý do rút phiên bản (ít nhất 10 ký tự)" htmlFor="catalog-withdraw-reason" className="min-w-[260px] flex-1"><Input id="catalog-withdraw-reason" value={withdrawReason} onChange={(event) => setWithdrawReason(event.target.value)} disabled={busy || Boolean(pendingReadback)} /></Field><Field label="Version thay thế cùng catalog (tuỳ chọn)" htmlFor="catalog-replacement-version"><Input id="catalog-replacement-version" type="number" min={1} value={replacementVersion} onChange={(event) => setReplacementVersion(event.target.value)} disabled={busy || Boolean(pendingReadback)} /></Field><Button type="button" variant="destructive" disabled={busy || Boolean(pendingReadback) || withdrawReason.trim().length < 10} onClick={() => void withdrawVersion()}>Rút phiên bản</Button></div>}
            {activeVersion?.status === 'WITHDRAWN' && activeVersion.lifecycleNotice && <p className="text-sm text-muted-foreground">Lý do rút: {activeVersion.lifecycleNotice}</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function foundationUnitOptions(pack: AdminGoalPackDto, versionId: string, versionNumber: number, draft: AdminFoundationDraftDto): UnitOption[] {
  return draft.units.flatMap((item) => {
    const unit = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    if (typeof unit.id !== 'string' || typeof unit.key !== 'string' || typeof unit.title !== 'string') return [];
    return [{ packKey: pack.key, packTitle: draft.title, packVersionId: versionId, packVersion: versionNumber, unitId: unit.id, unitKey: unit.key, unitTitle: unit.title }];
  });
}

function inputFromVersion(version: AdminLearningPathCatalogVersionDto): DraftState {
  return hydrateDraft({
    key: version.key, title: version.title, titleVi: version.titleVi ?? null, description: version.description,
    aliases: version.aliases, audience: version.audience, prerequisites: version.prerequisites, outcomes: version.outcomes,
    technologyKeys: version.technologyKeys, selection: version.selection, sections: version.sections,
  });
}

function canEdit(version: AdminLearningPathCatalogVersionDto | null) { return version === null || version.status === 'DRAFT'; }
function referenceKey(packVersionId: string, unitKey: string) { return `${packVersionId}\u0000${unitKey}`; }

function moveSection(index: number, direction: -1 | 1, draft: DraftState, update: (patch: Partial<DraftState>) => void) {
  const sections = [...draft.sections]; const target = index + direction;
  [sections[index], sections[target]] = [sections[target]!, sections[index]!];
  update({ sections: sections.map((section, order) => ({ ...section, order })) });
}
function moveModule(sectionIndex: number, index: number, direction: -1 | 1, draft: DraftState, update: (patch: Partial<DraftState>) => void) {
  const sections = [...draft.sections]; const modules = [...sections[sectionIndex]!.modules]; const target = index + direction;
  [modules[index], modules[target]] = [modules[target]!, modules[index]!];
  sections[sectionIndex] = { ...sections[sectionIndex]!, modules: modules.map((module, order) => ({ ...module, order })) };
  update({ sections });
}
function updateSection(index: number, patch: Partial<DraftState['sections'][number]>, draft: DraftState, update: (patch: Partial<DraftState>) => void) {
  update({ sections: draft.sections.map((section, sectionIndex) => sectionIndex === index ? { ...section, ...patch } : section) });
}
function updateModule(sectionIndex: number, moduleIndex: number, patch: Partial<DraftState['sections'][number]['modules'][number]>, draft: DraftState, update: (patch: Partial<DraftState>) => void) {
  updateSection(sectionIndex, { modules: draft.sections[sectionIndex]!.modules.map((module, index) => index === moduleIndex ? { ...module, ...patch } : module) }, draft, update);
}

function Field({ label, htmlFor, children, className = '' }: { label: string; htmlFor: string; children: React.ReactNode; className?: string }) {
  return <div className={`flex flex-col gap-1.5 ${className}`}><Label htmlFor={htmlFor}>{label}</Label>{children}</div>;
}

function ArrayField({ label, value, onChange }: { label: string; value: string[]; onChange: (value: string[]) => void }) {
  const id = `array-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return <Field label={`${label} · mỗi dòng một mục`} htmlFor={id}><Textarea id={id} value={joinLines(value)} onChange={(event) => onChange(splitLines(event.target.value))} rows={3} /></Field>;
}

function MoveButton({ label, disabled, onClick, direction }: { label: string; disabled: boolean; onClick: () => void; direction: 'up' | 'down' }) {
  const Icon = direction === 'up' ? ArrowUp : ArrowDown;
  return <Button type="button" variant="ghost" size="icon" aria-label={label} disabled={disabled} onClick={onClick}><Icon /></Button>;
}

function UnitReferencePicker({ module, units, unitByReference, disabled, onChange }: { module: DraftState['sections'][number]['modules'][number]; units: UnitOption[]; unitByReference: Map<string, UnitOption>; disabled: boolean; onChange: (references: typeof module.references) => void }) {
  return <fieldset disabled={disabled} className="flex flex-col gap-3 rounded-lg border p-3 disabled:opacity-70"><legend className="px-1 text-sm font-semibold">Unit nền ghim theo phiên bản</legend><p className="text-xs text-muted-foreground">Chọn các Unit đã publish. Cùng pack version + Unit key là một tham chiếu chính xác, có thể tái dùng ở catalog khác.</p>
    <div className="grid gap-3 md:grid-cols-2">{module.references.map((reference, index) => {
      const current = unitByReference.get(referenceKey(reference.packVersionId, reference.unitKey));
      return <div key={`${reference.packVersionId}-${reference.unitKey}`} className="flex items-end gap-2"><Field label={`Unit ${index + 1}`} htmlFor={`unit-ref-${module.key}-${index}`} className="min-w-0 flex-1"><select id={`unit-ref-${module.key}-${index}`} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={referenceKey(reference.packVersionId, reference.unitKey)} onChange={(event) => {
        const selected = unitByReference.get(event.target.value);
        if (!selected) return;
        onChange(module.references.map((candidate, candidateIndex) => candidateIndex === index ? { packVersionId: selected.packVersionId, unitKey: selected.unitKey } : candidate));
      }}><option value={referenceKey(reference.packVersionId, reference.unitKey)}>{current ? `${current.packKey} v${current.packVersion} · ${current.unitTitle}` : `${reference.packVersionId} · ${reference.unitKey} (không còn trong danh sách đang phát hành)`}</option>{units.filter((unit) => !module.references.some((candidate, candidateIndex) => candidateIndex !== index && candidate.packVersionId === unit.packVersionId && candidate.unitKey === unit.unitKey)).map((unit) => <option key={referenceKey(unit.packVersionId, unit.unitKey)} value={referenceKey(unit.packVersionId, unit.unitKey)}>{unit.packKey} v{unit.packVersion} · {unit.unitTitle}</option>)}</select></Field><Button type="button" variant="ghost" size="icon" aria-label={`Gỡ Unit ${index + 1}`} onClick={() => onChange(module.references.filter((_, candidateIndex) => candidateIndex !== index))}><X /></Button></div>;
    })}</div>
    <Field label="Thêm Unit từ Foundation đã phát hành" htmlFor={`unit-add-${module.key}`}><select id={`unit-add-${module.key}`} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value="" onChange={(event) => {
      const selected = unitByReference.get(event.target.value);
      if (!selected || module.references.some((reference) => reference.packVersionId === selected.packVersionId && reference.unitKey === selected.unitKey)) return;
      onChange([...module.references, { packVersionId: selected.packVersionId, unitKey: selected.unitKey }]);
    }}><option value="">Chọn nội dung đã publish</option>{units.filter((unit) => !module.references.some((reference) => reference.packVersionId === unit.packVersionId && reference.unitKey === unit.unitKey)).map((unit) => <option key={referenceKey(unit.packVersionId, unit.unitKey)} value={referenceKey(unit.packVersionId, unit.unitKey)}>{unit.packKey} v{unit.packVersion} · {unit.unitTitle}</option>)}</select></Field>
    {module.references.length > 0 && <ul className="list-disc pl-5 text-xs text-muted-foreground">{module.references.map((reference) => <li key={referenceKey(reference.packVersionId, reference.unitKey)}>{unitByReference.get(referenceKey(reference.packVersionId, reference.unitKey))?.unitTitle ?? reference.unitKey} · {reference.packVersionId}</li>)}</ul>}
  </fieldset>;
}

function SourceEditor({ module, disabled, onChange }: { module: DraftState['sections'][number]['modules'][number]; disabled: boolean; onChange: (value: typeof module.learnMore) => void }) {
  return <fieldset disabled={disabled} className="flex flex-col gap-3 rounded-lg border p-3 disabled:opacity-70"><legend className="px-1 text-sm font-semibold">Nguồn và căn cứ sử dụng</legend><p className="text-xs text-muted-foreground">Ghi nguồn, vị trí nội dung, phiên bản và căn cứ sử dụng.</p>
    <Button type="button" variant="outline" size="sm" className="self-start" disabled={disabled} onClick={() => onChange([...module.learnMore, { editorId: editorId(), title: '', uri: '', owner: '', version: '', accessedAt: new Date().toISOString() }])}><Plus data-icon="inline-start" />Thêm nguồn</Button>
    {module.learnMore.map((source, index) => <div key={source.editorId} className="grid gap-3 rounded-md bg-muted/20 p-3 md:grid-cols-2"><Field label="Tên nguồn" htmlFor={`source-title-${source.editorId}`}><Input id={`source-title-${source.editorId}`} value={source.title} onChange={(event) => changeSource(module, index, { title: event.target.value }, onChange)} /></Field><Field label="URL nguồn" htmlFor={`source-uri-${source.editorId}`}><Input id={`source-uri-${source.editorId}`} type="url" value={source.uri} onChange={(event) => changeSource(module, index, { uri: event.target.value }, onChange)} /></Field><Field label="Chủ sở hữu" htmlFor={`source-owner-${source.editorId}`}><Input id={`source-owner-${source.editorId}`} value={source.owner} onChange={(event) => changeSource(module, index, { owner: event.target.value }, onChange)} /></Field><Field label="Phiên bản hoặc ngày phát hành" htmlFor={`source-version-${source.editorId}`}><Input id={`source-version-${source.editorId}`} value={source.version} onChange={(event) => changeSource(module, index, { version: event.target.value }, onChange)} /></Field><Field label="Ngày truy cập/kiểm tra" htmlFor={`source-date-${source.editorId}`}><Input id={`source-date-${source.editorId}`} type="date" value={source.accessedAt.slice(0, 10)} onChange={(event) => changeSource(module, index, { accessedAt: event.target.value ? new Date(`${event.target.value}T00:00:00.000Z`).toISOString() : '' }, onChange)} /></Field><Field label="Vị trí hoặc đoạn tham chiếu" htmlFor={`source-locator-${source.editorId}`}><Input id={`source-locator-${source.editorId}`} value={source.locator ?? ''} onChange={(event) => changeSource(module, index, { locator: event.target.value || undefined }, onChange)} placeholder="Chương, mục hoặc đoạn" /></Field><Field label="Căn cứ sử dụng" htmlFor={`source-use-basis-${source.editorId}`}><select id={`source-use-basis-${source.editorId}`} className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={source.useBasis ?? ''} onChange={(event) => changeSource(module, index, { useBasis: (event.target.value || undefined) as CatalogSourceUseBasis | undefined }, onChange)}><option value="">Chưa khai báo</option><option value="REFERENCE_LINK_ONLY">Chỉ dẫn liên kết</option><option value="LICENSED_REUSE">Có giấy phép tái sử dụng</option><option value="WRITTEN_PERMISSION">Có cho phép bằng văn bản</option><option value="ORIGINAL_CREATOR_CONTENT">Nội dung gốc của tác giả</option><option value="ORIGINAL_PLATFORM_CONTENT">Nội dung gốc của nền tảng</option><option value="UNKNOWN">Chưa rõ</option></select></Field><Field label="Ghi nhận tác giả hoặc nguồn" htmlFor={`source-attribution-${source.editorId}`}><Textarea id={`source-attribution-${source.editorId}`} value={source.attribution ?? ''} onChange={(event) => changeSource(module, index, { attribution: event.target.value || undefined }, onChange)} rows={2} /></Field><Button type="button" variant="ghost" className="self-end" disabled={disabled} onClick={() => onChange(module.learnMore.filter((_, itemIndex) => itemIndex !== index))}>Gỡ nguồn</Button></div>)}
  </fieldset>;
}

function changeSource(module: DraftState['sections'][number]['modules'][number], index: number, patch: Partial<DraftState['sections'][number]['modules'][number]['learnMore'][number]>, onChange: (value: typeof module.learnMore) => void) {
  onChange(module.learnMore.map((source, sourceIndex) => sourceIndex === index ? { ...source, ...patch } : source));
}
