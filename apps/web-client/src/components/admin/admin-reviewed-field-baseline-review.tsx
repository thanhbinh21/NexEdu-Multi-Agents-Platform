'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ExternalLink, RotateCw, ShieldCheck } from 'lucide-react';
import type { CreatorGoalPackDraftDto, DraftAssistanceFieldName } from '@/app/actions/instructor';
import {
  getAdminDraftForFieldBaselineAction,
  reviewAdminFieldBaselineAction,
} from '@/app/actions/admin';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

type UnitRecord = Record<string, unknown> & {
  id?: string;
  key?: string;
  title?: string;
  sourceReferences?: unknown[];
};

type SourceRecord = Record<string, unknown> & {
  title?: string;
  uri?: string;
  version?: string;
  locator?: string;
  reviewedAt?: string;
  useBasis?: string;
  attribution?: string;
  aiProcessing?: Record<string, unknown>;
};

const fields: Array<{ key: DraftAssistanceFieldName; label: string }> = [
  { key: 'summary', label: 'Tóm tắt' },
  { key: 'mentalModel', label: 'Mô hình tư duy' },
  { key: 'examples', label: 'Ví dụ' },
  { key: 'counterexamples', label: 'Phản ví dụ' },
  { key: 'misconceptions', label: 'Hiểu lầm thường gặp' },
  { key: 'tradeoffs', label: 'Đánh đổi' },
  { key: 'verificationCues', label: 'Dấu hiệu kiểm chứng' },
];

const rightsLabels: Record<string, string> = {
  LICENSED_REUSE: 'Được cấp phép tái sử dụng',
  WRITTEN_PERMISSION: 'Có chấp thuận bằng văn bản',
  ORIGINAL_CREATOR_CONTENT: 'Nội dung nguyên gốc do Creator tạo',
  ORIGINAL_PLATFORM_CONTENT: 'Nội dung nguyên gốc của nền tảng',
  REFERENCE_LINK_ONLY: 'Chỉ dẫn liên kết',
  UNKNOWN: 'Chưa xác minh',
};

const providers: Array<{ key: 'gemini' | 'groq'; label: string }> = [
  { key: 'gemini', label: 'Gemini' },
  { key: 'groq', label: 'Groq' },
];

function subscribeToSearch(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
}

function getSearchSnapshot() {
  return window.location.search;
}

function getServerSearchSnapshot() {
  return '';
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function getUnits(draft: CreatorGoalPackDraftDto): UnitRecord[] {
  return Array.isArray(draft.units) ? draft.units.map((unit) => asRecord(unit) as UnitRecord) : [];
}

function getSources(unit?: UnitRecord): SourceRecord[] {
  return Array.isArray(unit?.sourceReferences)
    ? unit.sourceReferences.map((source) => asRecord(source) as SourceRecord)
    : [];
}

function sourceKey(source: SourceRecord): string {
  return `${source.uri ?? ''}\n${source.version ?? ''}\n${source.locator ?? ''}`;
}

function formatExactValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return value.join('\n');
  return '';
}

function normalizedFieldValue(field: DraftAssistanceFieldName, value: unknown): string | string[] {
  if (field === 'summary' || field === 'mentalModel') return typeof value === 'string' ? value.trim() : '';
  return Array.isArray(value) ? value.map((item) => typeof item === 'string' ? item.trim() : '') : [];
}

function isReviewableValue(field: DraftAssistanceFieldName, value: unknown): boolean {
  if (field === 'summary' || field === 'mentalModel') {
    const text = typeof value === 'string' ? value.trim() : '';
    return text.length >= 20 && text.length <= (field === 'summary' ? 4_000 : 12_000);
  }
  return Array.isArray(value)
    && value.length >= 1
    && value.length <= 20
    && value.every((item) => typeof item === 'string' && item.trim().length >= 2 && item.trim().length <= 4_000);
}

function hasReusableRights(source?: SourceRecord): boolean {
  return Boolean(
    source
      && ['LICENSED_REUSE', 'WRITTEN_PERMISSION', 'ORIGINAL_CREATOR_CONTENT', 'ORIGINAL_PLATFORM_CONTENT'].includes(String(source.useBasis))
      && typeof source.attribution === 'string'
      && source.attribution.trim()
      && typeof source.reviewedAt === 'string'
      && !Number.isNaN(Date.parse(source.reviewedAt)),
  );
}

function isPublicHttpsSource(source?: SourceRecord): boolean {
  if (!source || typeof source.uri !== 'string') return false;
  try {
    const parsed = new URL(source.uri);
    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (parsed.protocol !== 'https:' || !hostname || parsed.username || parsed.password) return false;
    if (!hostname.includes('.') || ['.localhost', '.local', '.internal', '.test', '.example', '.invalid'].some((suffix) => hostname.endsWith(suffix))) return false;
    if (hostname.includes(':')) return false;
    const ipv4 = hostname.split('.').map(Number);
    if (ipv4.length === 4 && ipv4.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
      const [first, second] = ipv4;
      if (first === 0 || first === 10 || first === 127 || first >= 224 || (first === 100 && second >= 64 && second <= 127)) return false;
      if (first === 169 && second === 254) return false;
      if (first === 172 && second >= 16 && second <= 31) return false;
      if (first === 192 && (second === 0 || second === 168)) return false;
      if (first === 192 && second === 0 && ipv4[2] === 2) return false;
      if (first === 192 && second === 88 && ipv4[2] === 99) return false;
      if (first === 198 && (second === 18 || second === 19 || (second === 51 && ipv4[2] === 100))) return false;
      if (first === 203 && second === 0 && ipv4[2] === 113) return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function referenceId(source: SourceRecord): Promise<string> {
  return sha256(JSON.stringify({
    uri: typeof source.uri === 'string' ? source.uri.trim() : '',
    version: typeof source.version === 'string' ? source.version.trim() : '',
    locator: typeof source.locator === 'string' ? source.locator.trim() || null : null,
  }));
}

function approvedFieldNames(source?: SourceRecord): DraftAssistanceFieldName[] {
  const saved = source?.aiProcessing?.reviewedBaselineFields;
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((entry) => {
    const field = asRecord(entry).field;
    return fields.some((item) => item.key === field) ? [field as DraftAssistanceFieldName] : [];
  });
}

export function AdminReviewedFieldBaselineReview({ versionId, onReviewed }: { versionId: string; onReviewed?: () => void }) {
  const search = useSyncExternalStore(subscribeToSearch, getSearchSnapshot, getServerSearchSnapshot);
  const query = useMemo(() => new URLSearchParams(search), [search]);
  const queryTargetsVersion = query.get('reviewVersionId') === versionId;
  const [manualOpen, setManualOpen] = useState(false);
  const [queryDismissed, setQueryDismissed] = useState(false);
  const open = queryTargetsVersion ? !queryDismissed : manualOpen;
  const [draft, setDraft] = useState<CreatorGoalPackDraftDto | null>(null);
  const [unitIndex, setUnitIndex] = useState(0);
  const [sourceIndex, setSourceIndex] = useState(0);
  const [excerpt, setExcerpt] = useState('');
  const [selectedFields, setSelectedFields] = useState<DraftAssistanceFieldName[]>([]);
  const [selectedProviders, setSelectedProviders] = useState<Array<'gemini' | 'groq'>>([]);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [processingConfirmed, setProcessingConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const loadStarted = useRef(false);

  const units = useMemo(() => draft ? getUnits(draft) : [], [draft]);
  const unit = units[unitIndex];
  const sources = getSources(unit);
  const source = sources[sourceIndex];
  const approvedFields = approvedFieldNames(source);
  const reusableRights = hasReusableRights(source);
  const publicHttpsSource = isPublicHttpsSource(source);
  const canSubmit = Boolean(
    draft
      && draft.status === 'DRAFT'
      && unit?.id
      && source
      && reusableRights
      && publicHttpsSource
      && excerpt.trim().length >= 20
      && excerpt.trim().length <= 8_000
      && selectedFields.length > 0
      && selectedProviders.length > 0
      && rightsConfirmed
      && processingConfirmed,
  );

  const loadDraft = useCallback(async () => {
    loadStarted.current = true;
    setBusy(true);
    setFeedback(null);
    const result = await getAdminDraftForFieldBaselineAction(versionId);
    setBusy(false);
    if (!result.success || !result.data) {
      setDraft(null);
      setFeedback({ kind: 'error', text: result.message || 'Không tải được bản nháp hiện tại.' });
      return;
    }
    setDraft(result.data);
    const loadedUnits = getUnits(result.data);
    const requestedUnit = queryTargetsVersion ? query.get('reviewUnitId') : null;
    const requestedUnitIndex = requestedUnit ? loadedUnits.findIndex((item) => item.id === requestedUnit || item.key === requestedUnit) : -1;
    const nextUnitIndex = requestedUnitIndex >= 0 ? requestedUnitIndex : 0;
    setUnitIndex(nextUnitIndex);
    setSourceIndex(0);
    setSelectedFields([]);
    setSelectedProviders([]);
    setRightsConfirmed(false);
    setProcessingConfirmed(false);
    const firstSource = getSources(loadedUnits[nextUnitIndex])[0];
    setExcerpt(typeof firstSource?.aiProcessing?.excerpt === 'string' ? firstSource.aiProcessing.excerpt : '');
  }, [query, queryTargetsVersion, versionId]);

  useEffect(() => {
    if (!open || draft || loadStarted.current) return;
    loadStarted.current = true;
    requestAnimationFrame(() => void loadDraft());
  }, [draft, loadDraft, open]);

  const panelRef = useCallback((node: HTMLDivElement | null) => {
    if (node && queryTargetsVersion) {
      requestAnimationFrame(() => node.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [queryTargetsVersion]);

  function changeUnit(index: number) {
    const nextSource = getSources(units[index])[0];
    setUnitIndex(index);
    setSourceIndex(0);
    resetReview(nextSource);
  }

  function changeSource(index: number) {
    resetReview(sources[index]);
    setSourceIndex(index);
  }

  function resetReview(nextSource?: SourceRecord) {
    setExcerpt(typeof nextSource?.aiProcessing?.excerpt === 'string' ? nextSource.aiProcessing.excerpt : '');
    setSelectedFields([]);
    setSelectedProviders([]);
    setRightsConfirmed(false);
    setProcessingConfirmed(false);
    setFeedback(null);
  }

  async function submitReview() {
    if (!draft || !unit?.id || !source || !canSubmit) return;
    setBusy(true);
    setFeedback(null);
    try {
      const reviewedFields = await Promise.all(selectedFields.map(async (field) => ({
        field,
        valueHash: await sha256(JSON.stringify([field, normalizedFieldValue(field, unit[field])])),
      })));
      const result = await reviewAdminFieldBaselineAction(draft.id, unit.id, {
        expectedUpdatedAt: draft.updatedAt,
        referenceId: await referenceId(source),
        excerpt: excerpt.trim(),
        dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED',
        rightsConfirmed: true,
        externalProcessingAllowed: true,
        providers: selectedProviders,
        reviewedFields,
      });
      if (!result.success || !result.data) {
        setFeedback({ kind: 'error', text: result.message || 'Không lưu được review. Hãy tải lại DRAFT nếu nội dung đã thay đổi.' });
        return;
      }

      const refreshed = await getAdminDraftForFieldBaselineAction(draft.id);
      if (refreshed.success && refreshed.data) setDraft(refreshed.data);
      else setDraft((current) => current ? { ...current, updatedAt: result.data!.updatedAt } : current);
      onReviewed?.();
      setFeedback({
        kind: 'success',
        text: `Đã lưu baseline cho ${result.data.reviewedFields.length} trường. Creator vẫn cần cho phép xử lý excerpt trong DRAFT của họ.`,
      });
    } catch {
      setFeedback({ kind: 'error', text: 'Không thể tạo hash từ nội dung đã lưu. Hãy tải lại DRAFT rồi thử lại.' });
    } finally {
      setBusy(false);
    }
  }

  const sourceId = source ? sourceKey(source) : '';

  return (
    <div className="mt-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-expanded={open}
        aria-controls={`review-baseline-${versionId}`}
        onClick={() => {
          if (queryTargetsVersion) setQueryDismissed(open);
          else setManualOpen((current) => !current);
          if (!open && !draft) {
            loadStarted.current = true;
            requestAnimationFrame(() => void loadDraft());
          }
        }}
      >
        <ShieldCheck data-icon="inline-start" />
        {open ? 'Đóng review baseline' : 'Review baseline nguồn công khai'}
      </Button>

      {open && (
        <Card ref={panelRef} id={`review-baseline-${versionId}`} className="mt-3 scroll-mt-6 rounded-xl border-slate-200 bg-white shadow-sm">
          <CardHeader className="gap-1 border-b border-slate-200">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-sm">Review baseline cho DRAFT đã lưu</CardTitle>
                <CardDescription className="mt-1 max-w-3xl leading-5">
                  Đối chiếu trường đã lưu với excerpt công khai và quyền sử dụng. Chỉ các trường được chọn mới được ghi nhận làm baseline; Creator vẫn cần tự cho phép xử lý trước khi tạo đề xuất.
                </CardDescription>
              </div>
              <Button type="button" size="sm" variant="outline" disabled={busy} loading={busy && Boolean(draft)} onClick={() => void loadDraft()}>
                {!busy && <RotateCw data-icon="inline-start" />}
                {draft ? 'Tải lại DRAFT' : 'Tải DRAFT hiện tại'}
              </Button>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-5 pt-5">
            {busy && !draft && <p role="status" className="text-sm text-muted-foreground">Đang tải nội dung đã lưu…</p>}
            {feedback && (
              <Alert variant={feedback.kind === 'success' ? 'success' : 'destructive'} role={feedback.kind === 'error' ? 'alert' : 'status'}>
                <AlertTitle>{feedback.kind === 'success' ? 'Đã lưu review' : 'Chưa lưu được review'}</AlertTitle>
                <AlertDescription>{feedback.text}</AlertDescription>
              </Alert>
            )}

            {draft && (
              <>
                {draft.status !== 'DRAFT' && <Alert variant="warning"><AlertTitle>Phiên bản không còn là DRAFT</AlertTitle><AlertDescription>Chỉ có thể review nội dung nháp hiện tại.</AlertDescription></Alert>}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`baseline-unit-${versionId}`}>Unit</Label>
                    <select
                      id={`baseline-unit-${versionId}`}
                      value={unitIndex}
                      disabled={busy || units.length < 2}
                      onChange={(event) => changeUnit(Number(event.target.value))}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      {units.map((item, index) => <option key={item.id ?? item.key ?? index} value={index}>{item.key || `Unit ${index + 1}`} · {item.title || 'Chưa có tiêu đề'}</option>)}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`baseline-source-${versionId}`}>Nguồn đã gắn với Unit</Label>
                    <select
                      id={`baseline-source-${versionId}`}
                      value={sourceIndex}
                      disabled={busy || sources.length < 2}
                      onChange={(event) => changeSource(Number(event.target.value))}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      {sources.map((item, index) => <option key={sourceKey(item) || index} value={index}>{item.title || 'Nguồn chưa có tiêu đề'} · {item.version || 'Chưa có phiên bản'}</option>)}
                    </select>
                  </div>
                </div>

                {unit && source ? (
                  <>
                    <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4" aria-labelledby={`baseline-source-details-${versionId}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 id={`baseline-source-details-${versionId}`} className="text-sm font-semibold text-foreground">{source.title || 'Nguồn chưa có tiêu đề'}</h3>
                          <p className="mt-1 text-xs text-muted-foreground">Phiên bản {source.version || 'chưa ghi nhận'}{source.locator ? ` · ${source.locator}` : ''}</p>
                        </div>
                        {publicHttpsSource && <a href={source.uri} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 break-all text-xs font-semibold text-primary underline underline-offset-2" aria-label={`Mở nguồn công khai ${source.title || ''}`}>{source.uri}<ExternalLink aria-hidden="true" className="size-3.5 shrink-0" /></a>}
                      </div>
                      <dl className="grid gap-x-5 gap-y-2 text-xs sm:grid-cols-2">
                        <div><dt className="font-semibold text-foreground">Cơ sở sử dụng</dt><dd className="mt-0.5 text-muted-foreground">{rightsLabels[String(source.useBasis)] || 'Chưa ghi nhận'}</dd></div>
                        <div><dt className="font-semibold text-foreground">Ghi nhận quyền và nguồn</dt><dd className="mt-0.5 text-muted-foreground">{typeof source.attribution === 'string' && source.attribution.trim() ? source.attribution : 'Chưa có thông tin'}</dd></div>
                        <div><dt className="font-semibold text-foreground">Ngày rà soát nguồn</dt><dd className="mt-0.5 text-muted-foreground">{typeof source.reviewedAt === 'string' && !Number.isNaN(Date.parse(source.reviewedAt)) ? new Date(source.reviewedAt).toLocaleString('vi-VN') : 'Chưa ghi nhận'}</dd></div>
                        {approvedFields.length > 0 && <div><dt className="font-semibold text-foreground">Trường đã review trước đây</dt><dd className="mt-0.5 text-muted-foreground">{approvedFields.map((field) => fields.find((item) => item.key === field)?.label ?? field).join(', ')}</dd></div>}
                      </dl>
                      {!reusableRights && <p className="text-xs text-amber-900">Cần cơ sở sử dụng tái sử dụng, thông tin ghi nhận nguồn và ngày rà soát trước khi lưu review.</p>}
                      {!publicHttpsSource && <p className="text-xs text-amber-900">Chỉ review excerpt từ nguồn công khai có địa chỉ HTTPS.</p>}
                    </section>

                    <section className="flex flex-col gap-3" aria-labelledby={`baseline-fields-title-${versionId}`}>
                      <div>
                        <h3 id={`baseline-fields-title-${versionId}`} className="text-sm font-semibold">Trường đã lưu cần đối chiếu</h3>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">Các giá trị dưới đây được tải trực tiếp từ DRAFT hiện tại. Chọn riêng từng trường đã đối chiếu chính xác với excerpt.</p>
                      </div>
                      <div className="flex flex-col gap-3">
                        {fields.map(({ key, label }) => {
                          const value = unit[key];
                          const reviewable = isReviewableValue(key, value);
                          return (
                            <div key={`${sourceId}-${key}`} className="rounded-lg border border-slate-200 bg-white p-3">
                              <Checkbox
                                id={`baseline-field-${versionId}-${key}`}
                                label={label}
                                description={reviewable ? 'Dùng đúng giá trị hiện lưu trong DRAFT làm baseline.' : 'Trường chưa có nội dung hợp lệ để review.'}
                                checked={selectedFields.includes(key)}
                                disabled={!reviewable || busy || draft.status !== 'DRAFT'}
                                onChange={(event) => setSelectedFields((current) => event.target.checked ? [...current, key] : current.filter((item) => item !== key))}
                              />
                              <pre className="mt-3 max-h-52 overflow-auto whitespace-pre-wrap break-words rounded-md bg-slate-50 p-3 font-sans text-xs leading-5 text-foreground">{formatExactValue(value) || 'Chưa có nội dung đã lưu.'}</pre>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    <div className="flex flex-col gap-2">
                      <Label htmlFor={`baseline-excerpt-${versionId}`}>Excerpt công khai đã đối chiếu</Label>
                      <Textarea
                        id={`baseline-excerpt-${versionId}`}
                        value={excerpt}
                        onChange={(event) => setExcerpt(event.target.value)}
                        placeholder="Dán phần trích ngắn từ nguồn công khai. Nội dung này sẽ được lưu để Creator có thể tự cho phép xử lý sau."
                        minLength={20}
                        maxLength={8_000}
                        rows={6}
                        disabled={busy || draft.status !== 'DRAFT'}
                        aria-describedby={`baseline-excerpt-help-${versionId}`}
                      />
                      <p id={`baseline-excerpt-help-${versionId}`} className="text-xs text-muted-foreground">20–8.000 ký tự. Đối chiếu nội dung, phạm vi và vị trí trích dẫn với nguồn trước khi lưu.</p>
                    </div>

                    <fieldset className="flex flex-col gap-3">
                      <legend className="text-sm font-semibold">Provider Creator có thể cho phép xử lý excerpt</legend>
                      <p className="text-xs leading-5 text-muted-foreground">Lựa chọn này chỉ ghi nhận provider được phép. Thao tác review không gửi dữ liệu tới provider.</p>
                      <div className="flex flex-wrap gap-5">
                        {providers.map(({ key, label }) => <Checkbox key={key} id={`baseline-provider-${versionId}-${key}`} label={label} checked={selectedProviders.includes(key)} disabled={busy || draft.status !== 'DRAFT'} onChange={(event) => setSelectedProviders((current) => event.target.checked ? [...current, key] : current.filter((item) => item !== key))} />)}
                      </div>
                    </fieldset>

                    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4">
                      <Checkbox
                        id={`baseline-rights-confirmed-${versionId}`}
                        label="Tôi đã xác nhận nguồn cho phép tái sử dụng và thông tin ghi nhận quyền là chính xác."
                        checked={rightsConfirmed}
                        disabled={busy || !reusableRights || draft.status !== 'DRAFT'}
                        onChange={(event) => setRightsConfirmed(event.target.checked)}
                      />
                      <Checkbox
                        id={`baseline-processing-confirmed-${versionId}`}
                        label="Tôi đã đối chiếu excerpt với nguồn công khai HTTPS và xác nhận excerpt phù hợp để gửi tới provider đã chọn khi Creator cho phép."
                        checked={processingConfirmed}
                        disabled={busy || !publicHttpsSource || draft.status !== 'DRAFT'}
                        onChange={(event) => setProcessingConfirmed(event.target.checked)}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <Button type="button" disabled={!canSubmit || busy} loading={busy && Boolean(draft)} onClick={() => void submitReview()}>
                        Lưu review baseline
                      </Button>
                      <p className="text-xs text-muted-foreground">Review chỉ áp dụng cho nội dung đã tải từ DRAFT.</p>
                    </div>
                  </>
                ) : (
                  <Alert variant="warning">
                    <AlertTitle>{units.length === 0 ? 'DRAFT chưa có Unit' : sources.length === 0 ? 'Unit chưa gắn nguồn' : 'Không tải được Unit hoặc nguồn đã chọn'}</AlertTitle>
                    <AlertDescription>Thêm nguồn và lưu Unit trong DRAFT trước khi review baseline.</AlertDescription>
                  </Alert>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
