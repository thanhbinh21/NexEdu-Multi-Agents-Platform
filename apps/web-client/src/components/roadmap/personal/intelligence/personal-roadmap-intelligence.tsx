'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Briefcase,
  Check,
  ExternalLink,
  FileText,
  Info,
  Link2,
  Loader2,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { canSelectCareerEvidence as canSelectEvidence, careerReviewedDemand, careerScopeReference, careerSkillIdentity, groupCareerSkills, validCareerSkillLabel } from '@lms/types';
import type {
  CareerCapabilities,
  CareerAnalysisResult,
  CareerDocumentAssessmentStatus,
  CareerMatchResult,
  CareerNativeDraft,
  CareerPriority,
  CareerProviderConsent,
  CareerSkillSelection,
  CareerReviewedSkill,
  CareerRoleHint,
  CareerRequirement,
  CareerSourceText,
  CareerStageSuggestion,
  CareerRoadmapGenerationResult,
  PersonalRoadmapCommandAck,
  PersonalRoadmapDocument,
  PersonalRoadmapListEntry,
  PersonalRoadmapListResult,
  PersonalRoadmapPreview,
  PersonalRoadmapView,
  RoadmapDataset,
  SkillSupportRequestInput,
  SkillSupportRequestView,
} from '@lms/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/dialog';
import { CareerRoadmapAvatar } from '@/components/ai/agent-identities';
import { AiWorkspaceAuthLoading, AiWorkspaceCrossLinks, AiWorkspaceFrame } from '@/components/ai/ai-workspace-shell';
import { AppShell } from '@/components/layout/AppShell';
import { cn } from '@/lib/utils';
import { guardUnsavedNavigation } from '@/lib/learning/unsaved-navigation';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { Textarea } from '@/components/ui/textarea';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { personalApi, newPersonalCommandId } from '../personal-client';
import { usePersonalActorId, usePersonalDraft } from '../editor/personal-draft-provider';
import { hasUnresolvedPersonalDraft, type PersonalPendingCommand } from '../editor/personal-draft-state';
import {
  appendBoundedCareerSourceText,
  buildReviewedCareerAnalysisCommand,
  buildCareerRoadmapGenerationCommand,
  buildSkillSupportCommand,
  careerConsentProfileKey,
  careerAiConsentBindingKey,
  careerBackupConsentGrant,
  careerCreateStorageKey,
  CareerSourceInputError,
  careerReadbackMatches,
  parseCareerCreateRecovery,
  selectedCareerSkills,
  setVisibleCareerSkillsIncluded,
} from './personal-career-draft';
import { PersonalCareerCatalogPicker, type CareerCatalogAddResult } from '../catalog/personal-career-catalog-picker';
import { PersonalCareerSkillReview } from './personal-career-skill-review';
import { careerProcessingDisclosure } from './personal-career-consent';
import { buildPersonalFollowHref } from '../personal-follow';
import type { CareerCatalogSearchResult } from '../catalog/personal-career-catalog-search';
import { personalRoadmapConflictSuggestion, suggestOwnerPersonalRoadmapTitle } from '../personal-roadmap-title-suggestion';
import { orderedRoadmapGroups } from '../../roadmap-group-order';
import { PersonalRoadmapGraph } from '../learning/personal-roadmap-graph';
import { movePersonalGroup, movePersonalPlacement, removePersonalPlacement, reorderPersonalPlacement } from '../editor/personal-document-edit';
import { careerRoadmapDefaultTitle } from '../personal-roadmap-title';

export { careerRoadmapDefaultTitle } from '../personal-roadmap-title';

type CareerSourceKind = CareerSourceText['kind'];
type CareerAnalysis = CareerAnalysisResult;
type SupportRequest = SkillSupportRequestView;
type Source = CareerSourceText;
type CareerConfirmation = 'cancel' | 'save' | 'retry' | 'support';
type CareerAiConsentGrant = {
  binding: string;
  analysisBackupConsent?: CareerProviderConsent['backupConsent'];
  generationBackupConsent?: CareerProviderConsent['backupConsent'];
};

const CAREER_STEPS = [
  { id: 'inputs', label: 'CV và JD' },
  { id: 'skills', label: 'Kỹ năng' },
  { id: 'preview', label: 'Lộ trình' },
] as const;

const DOCUMENT_FEEDBACK: Record<Exclude<CareerDocumentAssessmentStatus, 'VALID'>, string> = {
  NOT_CV_JD: 'Nội dung chưa giống CV hoặc mô tả công việc. Hãy kiểm tra rồi thử lại.',
  OUT_OF_DOMAIN: 'Chưa tìm thấy kỹ năng công nghệ phù hợp. Hãy bổ sung thông tin liên quan rồi thử lại.',
  INSUFFICIENT_CONTENT: 'Nội dung còn quá ngắn. Hãy thêm kinh nghiệm hoặc yêu cầu công việc.',
};

const SUPPORT_STATUS: Record<SupportRequest['status'], string> = {
  OPEN: 'Đang xem xét',
  RESOLVED: 'Đã xử lý',
  CLOSED: 'Đã đóng',
};

const PDF_READ_FAILURE = 'Không đọc được PDF. Hãy thử tệp khác hoặc dán nội dung.';

const SOURCE_FIELDS: { kind: 'CV' | 'JD'; label: string; description: string }[] = [
  { kind: 'CV', label: 'CV của bạn', description: 'Kinh nghiệm, dự án và kỹ năng bạn đã tiếp xúc.' },
  { kind: 'JD', label: 'Mô tả công việc (JD)', description: 'Kỹ năng và yêu cầu của công việc bạn quan tâm.' },
];

const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_PDF_PAGES = 20;
const PDF_TIMEOUT_MS = 10_000;
const MAX_SOURCE_CODEPOINTS = 30_000;
const MAX_SOURCE_BYTES = 96 * 1024;

export function validateCareerSources(sources: Source[]): string | null {
  if (sources.length > 3 || new Set(sources.map((source) => source.kind)).size !== sources.length) {
    return 'Chỉ dùng tối đa một nguồn cho mỗi loại CV, JD và mục tiêu.';
  }
  if (sources.reduce((total, source) => total + [...source.text].length, 0) > MAX_SOURCE_CODEPOINTS) {
    return 'Nội dung vượt quá 30.000 ký tự Unicode. Hãy rút gọn trước khi tiếp tục.';
  }
  if (sources.reduce((total, source) => total + new TextEncoder().encode(source.text).byteLength, 0) > MAX_SOURCE_BYTES) {
    return 'Nội dung vượt quá 96 KiB. Hãy rút gọn trước khi tiếp tục.';
  }
  return null;
}

export function redactCareerText(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/(?:\+?\d[\d ().-]{7,}\d)/gu, '[phone]')
    .replace(/https?:\/\/[^\s<>"']+/giu, '[liên kết]')
    .replace(/^((?:address|địa chỉ|dob|date of birth|ngày sinh|cccd|cmnd|national id)\s*:\s*)([^\r\n]+)/gimu, '$1[đã ẩn]');
}

export async function extractPdfText(
  file: File,
  signal: AbortSignal,
  initialTotal: { codepoints: number; bytes: number } = { codepoints: 0, bytes: 0 },
): Promise<string> {
  if (file.size > MAX_PDF_BYTES) throw new CareerSourceInputError('PDF vượt quá giới hạn 5 MiB. Hãy chọn tệp nhỏ hơn hoặc dán nội dung.');
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') throw new CareerSourceInputError('Chỉ hỗ trợ tệp PDF.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (signal.aborted) throw new DOMException('Đã hủy đọc PDF.', 'AbortError');
  if (String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') throw new CareerSourceInputError('Tệp không có chữ ký PDF hợp lệ.');

  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const abort = () => {
    void task.destroy();
  };
  signal.addEventListener('abort', abort, { once: true });
  try {
    const timeoutError = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => {
        void task.destroy();
        reject(new Error('Đọc PDF quá 10 giây. Hãy dán nội dung thay thế.'));
      }, PDF_TIMEOUT_MS);
    });
    const text = await Promise.race([
      (async () => {
        const doc = await task.promise;
        if (doc.numPages > MAX_PDF_PAGES) throw new CareerSourceInputError('PDF vượt quá 20 trang. Hãy chọn bản ngắn hơn hoặc dán nội dung.');
        const chunks: string[] = [];
        let total = { ...initialTotal };
        for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
          if (signal.aborted) throw new DOMException('Đã hủy đọc PDF.', 'AbortError');
          const page = await doc.getPage(pageNumber);
          const content = await page.getTextContent();
          if (pageNumber > 1) total = appendBoundedCareerSourceText(chunks, '\n\n', total);
          let hasText = false;
          let lineBreak = false;
          for (const item of content.items) {
            if (!('str' in item)) continue;
            if (!item.str) {
              lineBreak ||= item.hasEOL;
              continue;
            }
            if (hasText) total = appendBoundedCareerSourceText(chunks, lineBreak ? '\n' : ' ', total);
            total = appendBoundedCareerSourceText(chunks, item.str, total);
            lineBreak = item.hasEOL;
            hasText = true;
          }
        }
        return chunks.join('');
      })(),
      timeoutError,
    ]);
    if (!text.trim()) throw new CareerSourceInputError('Không tìm thấy văn bản trong PDF. Hãy dán nội dung hoặc chọn tệp có văn bản.');
    return text;
  } catch (error) {
    if (signal.aborted) throw new DOMException('Đã hủy đọc PDF.', 'AbortError');
    if (error instanceof Error && /password|encrypted/i.test(error.message)) {
      throw new CareerSourceInputError('PDF được bảo vệ bằng mật khẩu. Hãy bỏ bảo vệ hoặc dán nội dung.');
    }
    if (error instanceof CareerSourceInputError) throw error;
    throw new CareerSourceInputError(PDF_READ_FAILURE);
  } finally {
    if (timeout) clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
    await task.destroy().catch(() => undefined);
  }
}

export function installCareerSourceBeforeUnloadWarning(
  actorId: string | null,
  sources: Source[],
  allowNavigation: { current: boolean },
  target: EventTarget = window,
  hasReviewedSkills = false,
): () => void {
  if (!actorId || (!sources.some((source) => source.text.trim()) && !hasReviewedSkills)) return () => {};
  const warn = (event: Event) => {
    if (allowNavigation.current) return;
    event.preventDefault();
    try { (event as BeforeUnloadEvent).returnValue = ''; } catch { /* Getter-only in synthetic Node Event */ }
  };
  target.addEventListener('beforeunload', warn);
  return () => target.removeEventListener('beforeunload', warn);
}

function careerEvidenceKey(entry: CareerRequirement): string {
  return JSON.stringify([entry.sourceKind, entry.start, entry.end, entry.sourceText, entry.scope, entry.evidenceState, entry.priority, entry.negated,
    entry.alternativeGroup, entry.exposure, entry.ambiguityReason, entry.origin]);
}

export function PersonalRoadmapIntelligence(props: { dataset: RoadmapDataset | null }) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapIntelligencePage key={actorId ?? 'guest'} actorId={actorId} {...props} />;
}

export function PersonalCareerRecentRoadmapsContent({ entries, loading = false, failed = false, onRetry }: {
  entries: PersonalRoadmapListEntry[];
  loading?: boolean;
  failed?: boolean;
  onRetry?: () => void;
}) {
  return (
    <section aria-label="Lộ trình gần đây từ CV/JD" className="rounded-xl border border-border/60 bg-background/75 p-3">
      <h2 className="text-xs font-semibold text-foreground">Lộ trình gần đây</h2>
      {loading ? (
        <p className="mt-2 text-xs text-muted-foreground" role="status">Đang tải lộ trình gần đây…</p>
      ) : failed ? (
        <div className="mt-2 flex flex-col items-start gap-2" role="alert">
          <p className="text-xs text-muted-foreground">Chưa tải được lộ trình gần đây.</p>
          <Button type="button" size="sm" variant="outline" className="h-7 rounded-lg px-2.5 text-xs" onClick={onRetry}>Thử lại</Button>
        </div>
      ) : entries.length ? (
        <ul className="mt-2 space-y-2">
          {entries.map((entry) => {
            const createdAt = new Date(entry.createdAt);
            const dateLabel = Number.isNaN(createdAt.getTime()) ? 'Ngày tạo chưa rõ'
              : `Ngày tạo ${new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(createdAt)}`;
            return (
              <li key={entry.id} className="min-w-0">
                <Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}`} className="block rounded-lg px-2 py-1.5 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  <span className="block truncate text-xs font-medium text-foreground">{entry.title}</span>
                  <time className="mt-0.5 block text-[10px] text-muted-foreground" dateTime={entry.createdAt}>{dateLabel}</time>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">Chưa có My Roadmap từ CV/JD.</p>
      )}
    </section>
  );
}

export async function loadPersonalCareerRecentRoadmaps(actorId: string, signal: AbortSignal): Promise<{
  entries: PersonalRoadmapListEntry[];
  failed: boolean;
} | null> {
  const result = await personalApi<PersonalRoadmapListResult>('/api/my-roadmaps?status=ACTIVE&origin=CV_JD&page=1&pageSize=5',
    { signal }, actorId);
  if (signal.aborted) return null;
  return result.success && result.data ? { entries: result.data.entries, failed: false } : { entries: [], failed: true };
}

function PersonalCareerRecentRoadmaps({ actorId }: { actorId: string }) {
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<{ actorId: string; attempt: number; entries: PersonalRoadmapListEntry[]; failed: boolean }>(
    { actorId, attempt: -1, entries: [], failed: false },
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadPersonalCareerRecentRoadmaps(actorId, controller.signal)
      .then((result) => {
        if (!result || controller.signal.aborted) return;
        setState({ actorId, attempt: retry, entries: result.entries, failed: result.failed });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ actorId, attempt: retry, entries: [], failed: true });
      });
    return () => controller.abort();
  }, [actorId, retry]);

  const loading = state.actorId !== actorId || state.attempt !== retry;
  const current = !loading ? state : { actorId, attempt: retry, entries: [], failed: false };
  return <PersonalCareerRecentRoadmapsContent {...current} loading={loading} onRetry={() => setRetry((value) => value + 1)} />;
}

function PersonalRoadmapIntelligencePage({ dataset, actorId }: { dataset: RoadmapDataset | null; actorId: string | null }) {
  const router = useRouter();
  const draft = usePersonalDraft();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const [sources, setSources] = useState<Source[]>([]);
  const [requirements, setRequirements] = useState<CareerRequirement[]>([]);
  const [analysis, setAnalysis] = useState<CareerAnalysis['evidenceAnalysis']>();
  const [sourceRevision, setSourceRevision] = useState(0);
  const [catalogAvailable, setCatalogAvailable] = useState(true);
  const [roleHints, setRoleHints] = useState<CareerRoleHint[]>([]);
  const [inferredRole, setInferredRole] = useState<CareerRoleHint | undefined>(undefined);
  const [providerStatus, setProviderStatus] = useState<'OFF' | 'USED' | 'FALLBACK' | null>(null);
  const [priorityOverrides, setPriorityOverrides] = useState<Record<string, CareerPriority>>({});
  const [preferences, setPreferences] = useState<Record<string, string[]>>({});
  const [experience, setExperience] = useState<Record<string, string>>({});
  const [learningOrder, setLearningOrder] = useState<string[]>([]);
  const [stageSuggestions, setStageSuggestions] = useState<CareerStageSuggestion[]>([]);
  const [acceptLearningOrder, setAcceptLearningOrder] = useState(false);
  const [catalogRefs, setCatalogRefs] = useState<Record<string, { kind: 'ROADMAP' | 'ITEM'; id: string }>>({});
  const [approvedAiConsent, setApprovedAiConsent] = useState<CareerAiConsentGrant | null>(null);
  const [careerProvider, setCareerProvider] = useState<CareerCapabilities['provider'] | null>(null);
  const [generationProvider, setGenerationProvider] = useState<CareerCapabilities['provider'] | null>(null);
  const [generationMode, setGenerationMode] = useState<'AI' | 'STANDARD'>('STANDARD');
  const generationProfile = generationProvider?.configured && generationProvider.profileVersion
    && generationProvider.consentTermsAvailable ? careerConsentProfileKey(generationProvider) : null;
  const [careerCheckFailed, setCareerCheckFailed] = useState(false);
  const [careerMaintenance, setCareerMaintenance] = useState(false);
  const [careerCapsRetry, setCareerCapsRetry] = useState(0);
  const aiProfile = careerProvider && (careerProvider.aiAnalysisEnabled || careerProvider.publicJdEnabled)
    && careerProvider.consentTermsAvailable ? careerConsentProfileKey(careerProvider) : null;
  const aiConsentBinding = careerAiConsentBindingKey(careerProvider, generationProvider);
  const approvedAiProfile = approvedAiConsent?.binding ?? null;
  const analysisDisclosure = careerProvider ? careerProcessingDisclosure(careerProvider, 'ANALYSIS') : null;
  const generationDisclosure = generationProvider ? careerProcessingDisclosure(generationProvider, 'GENERATION') : null;
  const aiConsentAvailable = Boolean(aiConsentBinding && aiProfile && generationProfile && analysisDisclosure && generationDisclosure);
  const useAi = generationMode === 'AI' && aiConsentAvailable && approvedAiProfile === aiConsentBinding;
  const [step, setStep] = useState<'inputs' | 'skills' | 'preview'>('inputs');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const [preview, setPreview] = useState<PersonalRoadmapPreview | null>(null);
  const [recommendations, setRecommendations] = useState<CareerMatchResult['recommendations']>([]);
  const [rankingFailed, setRankingFailed] = useState(false);
  const [rankingLoading, setRankingLoading] = useState(false);
  const [previewRecipe, setPreviewRecipe] = useState<{ skills: CareerSkillSelection[]; careerDraft: CareerNativeDraft } | null>(null);
  const [previewBase, setPreviewBase] = useState<PersonalRoadmapDocument | null>(null);
  const [editedDocument, setEditedDocument] = useState<PersonalRoadmapDocument | null>(null);
  const [placeholderNotes, setPlaceholderNotes] = useState<Record<string, string>>({});
  const [previewLayout, setPreviewLayout] = useState<'sections' | 'graph'>('graph');
  const [openPlacement, setOpenPlacement] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [titleCustomized, setTitleCustomized] = useState(false);
  const [titleSuggestion, setTitleSuggestion] = useState('');
  const [busy, setBusy] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; type: 'error' | 'status' } | null>(null);
  const [confirmation, setConfirmation] = useState<CareerConfirmation | null>(null);
  const [navigationTarget, setNavigationTarget] = useState<string | null>(null);

  function setMessage(text: string, type: 'error' | 'status' = 'error') {
    setFeedback(text ? { text, type } : null);
  }
  const [previewUnavailable, setPreviewUnavailable] = useState(false);
  const [canFallbackStandardPreview, setCanFallbackStandardPreview] = useState(false);
  const [url, setUrl] = useState('');
  const [pdfNames, setPdfNames] = useState<Partial<Record<'CV' | 'JD', string>>>({});
  const [supportSkill, setSupportSkill] = useState('');
  const [pendingSupport, setPendingSupport] = useState<SkillSupportRequestInput | null>(null);
  const [supportRequests, setSupportRequests] = useState<SupportRequest[]>([]);
  const [showSupportForm, setShowSupportForm] = useState(false);
  const [showSupportRequests, setShowSupportRequests] = useState(false);
  const allowNavigationRef = useRef(false);
  const activeRef = useRef(true);
  const actorRef = useRef(actorId);
  const requestVersion = useRef(0);
  const saving = useRef(false);
  const analysisCommandRef = useRef<{ version: number; commandId: string } | null>(null);
  const generationCommandRef = useRef<{ key: string; requestId: string; unresolved: boolean } | null>(null);
  const supportVersion = useRef(0);
  const controllers = useRef(new Set<AbortController>());
  const inputControllers = useRef(new Set<AbortController>());
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const reviewMemoryRef = useRef<{ requirements: CareerRequirement[]; refs: typeof catalogRefs }>({ requirements: [], refs: {} });
  const savedIntentsRef = useRef<Map<string, 'LEARN' | 'REVIEW'>>(new Map());
  const experienceRef = useRef(experience);
  useEffect(() => { experienceRef.current = experience; }, [experience]);

  const pendingCareerCreate = draft.pendingCareerCreate?.actorId === actorId ? draft.pendingCareerCreate : null;
  const reviewedSkills = useMemo(() => groupCareerSkills(requirements, sources.map(({ kind }) => kind)), [requirements, sources]);
  useEffect(() => { stepHeading.current?.focus(); }, [step]);

  useEffect(() => installCareerSourceBeforeUnloadWarning(actorId, sources, allowNavigationRef, window, requirements.length > 0), [actorId, sources, requirements.length]);
  const hasUnsavedWork = !!actorId && (sources.some((source) => source.text.trim()) || requirements.length > 0);
  useEffect(() => {
    if (!hasUnsavedWork) return;
    return guardUnsavedNavigation(setNavigationTarget);
  }, [hasUnsavedWork]);
  useEffect(() => {
    activeRef.current = true;
    actorRef.current = actorId;
    savedIntentsRef.current.clear();
    const active = controllers.current;
    const activeInputs = inputControllers.current;
    return () => {
      activeRef.current = false;
      active.forEach((controller) => controller.abort());
      active.clear();
      activeInputs.clear();
    };
  }, [actorId]);

  useEffect(() => {
    if (!actorId) return;
    const controller = new AbortController();
    let checking = false;
    const checkCapabilities = async () => {
      if (checking) return;
      checking = true;
      const [result, generation] = await Promise.all([
        personalApi<CareerCapabilities>('/api/roadmap-intelligence/capabilities', { signal: controller.signal }, actorId),
        personalApi<CareerCapabilities>('/api/roadmap-intelligence/capabilities?operation=ROADMAP_GENERATION', { signal: controller.signal }, actorId),
      ]);
      checking = false;
      if (controller.signal.aborted) return;
      setGenerationProvider(generation.success && generation.data ? generation.data.provider : null);
      if (result.success && result.data) {
        setCareerProvider(result.data.provider);
        setCareerMaintenance(result.data.featureEnabled === false);
        setCareerCheckFailed(false);
      } else {
        setCareerCheckFailed(true);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void checkCapabilities();
    };
    void checkCapabilities();
    window.addEventListener('focus', checkCapabilities);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      controller.abort();
      window.removeEventListener('focus', checkCapabilities);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [actorId, careerCapsRetry]);

  function cancelInputWork() {
    requestVersion.current += 1;
    inputControllers.current.forEach((controller) => {
      controller.abort();
      controllers.current.delete(controller);
    });
    inputControllers.current.clear();
    setBusy('');
  }

  function invalidateSources(next: Source[]) {
    const sameSource = new Set(sources.filter((source) => next.some(({ kind, text }) => kind === source.kind && text === source.text)).map(({ kind }) => kind));
    const remembered = [...reviewMemoryRef.current.requirements, ...requirements].filter((entry) => entry.origin === 'USER_ADDED' || sameSource.has(entry.sourceKind));
    const byEvidence = new Map(remembered.map((entry) => [careerEvidenceKey(entry), entry]));
    const refs = { ...reviewMemoryRef.current.refs, ...catalogRefs };
    const retained = [...byEvidence.values()];
    reviewMemoryRef.current = { requirements: retained, refs };
    cancelInputWork();
    analysisCommandRef.current = null;
    generationCommandRef.current = null;
    setCanFallbackStandardPreview(false);
    setSources(next);
    const manual = retained.filter((requirement) => requirement.origin === 'USER_ADDED');
    setRequirements(manual);
    setAnalysis(undefined);
    setCatalogRefs(Object.fromEntries(manual.flatMap((requirement) => refs[requirement.id] ? [[requirement.id, refs[requirement.id]]] : [])));
    setPreview(null);
    if (!titleCustomized) setTitle('');
    setRoleHints([]);
    setPreferences({});
    setExperience({});
    setStageSuggestions([]);
    setInferredRole(undefined);
    setPriorityOverrides((prior) => Object.fromEntries(Object.entries(prior).filter(([key]) => retained.some((entry) => careerSkillIdentity(entry.label).skillKey === key))));
    setLearningOrder([]);
    setAcceptLearningOrder(false);
    setTitleSuggestion('');
    setApprovedAiConsent(null);
    setMessage('');
  }

  function changeSource(kind: CareerSourceKind, text: string) {
    const next = [...sources.filter((source) => source.kind !== kind), ...(text.trim() ? [{ kind, text }] : [])];
    invalidateSources(next);
    if (kind !== 'GOAL') setPdfNames((current) => ({ ...current, [kind]: undefined }));
  }

  function sourceValue(kind: CareerSourceKind) {
    return sources.find((source) => source.kind === kind)?.text ?? '';
  }

  function readPdf(file: File, kind: 'CV' | 'JD') {
    const actor = actorId;
    const version = requestVersion.current;
    const controller = new AbortController();
    controllers.current.add(controller);
    inputControllers.current.add(controller);
    setBusy('pdf');
    setMessage('');
    const otherText = sources.filter((source) => source.kind !== kind);
    const initialTotal = otherText.reduce((total, source) => ({
      codepoints: total.codepoints + [...source.text].length,
      bytes: total.bytes + new TextEncoder().encode(source.text).byteLength,
    }), { codepoints: 0, bytes: 0 });
    const current = () => activeRef.current && actorRef.current === actor && requestVersion.current === version;
    void extractPdfText(file, controller.signal, initialTotal)
      .then((text) => {
        if (!current()) return;
        invalidateSources([...otherText, { kind, text }]);
        setPdfNames((current) => ({ ...current, [kind]: file.name }));
        setBusy('');
        toast('success', 'Đã đọc PDF', 'Hãy kiểm tra văn bản trước khi phân tích.');
      })
      .catch((error) => {
        if (current() && !(error instanceof DOMException && error.name === 'AbortError')) {
          setMessage(error instanceof CareerSourceInputError ? error.message : PDF_READ_FAILURE);
        }
      })
      .finally(() => {
        controllers.current.delete(controller);
        inputControllers.current.delete(controller);
        if (current()) setBusy('');
      });
  }

  async function importJobDescription() {
    if (!actorId || !url.trim() || busy) return;
    const actor = actorId;
    const version = requestVersion.current;
    const controller = new AbortController();
    controllers.current.add(controller);
    inputControllers.current.add(controller);
    setBusy('import');
    setMessage('');
    try {
      const response = await personalApi<{ source: Source }>('/api/roadmap-intelligence/import-jd-url', {
        method: 'POST', body: JSON.stringify({ url: url.trim() }), signal: controller.signal,
      }, actor);
      if (!activeRef.current || actorRef.current !== actor || requestVersion.current !== version) return;
      if (!response.success || !response.data?.source?.text) {
        setMessage('Không đọc được JD từ liên kết. Hãy kiểm tra URL hoặc dán nội dung trực tiếp.');
        return;
      }
      invalidateSources([...sources.filter((source) => source.kind !== 'JD'), response.data.source]);
      setPdfNames((current) => ({ ...current, JD: undefined }));
      setUrl('');
      setBusy('');
      setMessage('Đã nạp JD. Hãy kiểm tra văn bản trước khi phân tích.', 'status');
    } catch {
      if (activeRef.current && actorRef.current === actor && requestVersion.current === version) {
        setMessage('Không thể truy cập liên kết JD. Hãy kiểm tra kết nối mạng hoặc dán nội dung trực tiếp.');
      }
    } finally {
      controllers.current.delete(controller);
      inputControllers.current.delete(controller);
      if (activeRef.current && actorRef.current === actor && requestVersion.current === version) setBusy('');
    }
  }

  async function analyze(input: Source[] = sources) {
    const cleanSources = input.filter((source) => source.text.trim());
    const validationError = validateCareerSources(cleanSources);
    if (validationError) {
      setMessage(validationError);
      return;
    }
    if (!cleanSources.length) {
      setMessage('Nhập nội dung CV hoặc JD trước khi bắt đầu phân tích.');
      return;
    }
    if (generationMode === 'AI' && !useAi) {
      setMessage(aiConsentAvailable
        ? 'Vui lòng đánh dấu đồng ý gửi nội dung tới đối tác AI trước khi phân tích.'
        : 'Thông tin xử lý AI chưa thể xác nhận đầy đủ. Hãy chọn phân tích tiêu chuẩn.');
      return;
    }
    if (!actorId) return;

    const actor = actorId;
    const version = requestVersion.current;
    const pendingCommand = analysisCommandRef.current;
    const commandId = pendingCommand?.version === version ? pendingCommand.commandId : newPersonalCommandId();
    analysisCommandRef.current = { version, commandId };
    const controller = new AbortController();
    controllers.current.add(controller);
    inputControllers.current.add(controller);
    setBusy('analyze');
    setMessage('');
    setPreview(null);
    try {
      const body = await buildReviewedCareerAnalysisCommand(cleanSources, commandId, version,
        useAi ? careerProvider ?? undefined : undefined, approvedAiConsent?.analysisBackupConsent);
      const response = await personalApi<CareerAnalysis>('/api/roadmap-intelligence/analyze', {
        method: 'POST', body: JSON.stringify(body), signal: controller.signal,
      }, actor);
      if (!activeRef.current || actorRef.current !== actor || requestVersion.current !== version) return;
      if (!response.success || !response.data || response.data.sourceRevision !== version) {
        if (response.data && 'reason' in response.data && response.data.reason === 'AI_FEATURE_DISABLED') {
          setCareerMaintenance(true);
        } else {
          setMessage('Chưa thể phân tích kỹ năng. Nội dung và lựa chọn vẫn còn trong trang để bạn thử lại.');
        }
        return;
      }
      analysisCommandRef.current = null;
      if (response.data.documentAssessment && !response.data.documentAssessment.valid) {
        setProviderStatus(response.data.provider.status);
        const { status } = response.data.documentAssessment;
        setMessage(!Object.hasOwn(DOCUMENT_FEEDBACK, status)
          ? 'Chưa thể phân tích nội dung. Hãy kiểm tra rồi thử lại.'
          : DOCUMENT_FEEDBACK[status as keyof typeof DOCUMENT_FEEDBACK]);
        return;
      }

      const previousRequirements = [...reviewMemoryRef.current.requirements, ...requirements];
      const previousByEvidence = new Map(previousRequirements.map((entry) => [careerEvidenceKey(entry), entry]));
      const nextRequirements = response.data.requirements.map((requirement) => {
        const key = careerEvidenceKey(requirement);
        const previous = previousByEvidence.get(key);
        if (!previous) return requirement;
        previousByEvidence.delete(key);
        return { ...requirement, label: previous.label, confirmed: previous.confirmed, intent: previous.intent };
      });
      const retainedManual = [...previousByEvidence.values()].filter((requirement) => requirement.origin === 'USER_ADDED');
      const next = [...nextRequirements, ...retainedManual];
      const nextRefs: typeof catalogRefs = {};
      for (const requirement of next) {
        const prior = previousRequirements.find((candidate) => careerEvidenceKey(candidate) === careerEvidenceKey(requirement));
        const ref = prior && (catalogRefs[prior.id] ?? reviewMemoryRef.current.refs[prior.id]);
        if (ref) nextRefs[requirement.id] = ref;
      }
      setRequirements(next);
      setAnalysis(response.data.evidenceAnalysis);
      setCatalogRefs(nextRefs);
      reviewMemoryRef.current = { requirements: next, refs: nextRefs };
      setCatalogAvailable(response.data.catalogAvailable !== false);
      setSourceRevision(version);
      const nextRoleHints = response.data.roleHints ?? [];
      const nextInferredRole = response.data.inferredRole;
      setRoleHints(nextRoleHints);
      setInferredRole(nextInferredRole);
      setProviderStatus(response.data.provider.status);
      setLearningOrder(response.data.learningOrder ?? []);
      setStageSuggestions(response.data.stageSuggestions ?? []);
      if (!titleCustomized) setTitle(careerRoadmapDefaultTitle(cleanSources, {
        roleHints: nextRoleHints, inferredRole: nextInferredRole, selectedSkills: selectedCareerSkills(next),
      }));
      setTitleSuggestion('');
      setStep('skills');
    } catch {
      if (activeRef.current && actorRef.current === actor && requestVersion.current === version) {
        setMessage('Không thể kết nối bộ phân tích. Nội dung vẫn còn trong trang; hãy thử lại hoặc chọn kỹ năng trong catalog NexEdu.');
      }
    } finally {
      controllers.current.delete(controller);
      inputControllers.current.delete(controller);
      if (activeRef.current && actorRef.current === actor && requestVersion.current === version) setBusy('');
    }
  }

  const setIncluded = useCallback((skill: CareerReviewedSkill, include: boolean) => {
    cancelInputWork();
    setCanFallbackStandardPreview(false);
    const ids = new Set(skill.evidence.map(({ id }) => id));
    setRequirements((current) => current.map((entry) => {
      if (!ids.has(entry.id)) return entry;
      if (!include) {
        if (entry.intent === 'LEARN' || entry.intent === 'REVIEW') savedIntentsRef.current.set(entry.id, entry.intent);
        return { ...entry, confirmed: false, intent: 'UNDECIDED' };
      }
      if (!canSelectEvidence(entry)) return { ...entry, confirmed: false, intent: 'UNDECIDED' };
      const restoredIntent = entry.confirmed && (entry.intent === 'LEARN' || entry.intent === 'REVIEW')
        ? entry.intent
        : (savedIntentsRef.current.get(entry.id) ?? (experienceRef.current[entry.id] === 'USED' ? 'REVIEW' : 'LEARN'));
      return { ...entry, confirmed: true, intent: restoredIntent };
    }));
    setPreview(null);
  }, []);

  const clearSkillSettings = useCallback((skillKey: string) => {
    setPreferences(prior => Object.fromEntries(Object.entries(prior).filter(([key]) => key !== skillKey)));
    setPriorityOverrides(prior => Object.fromEntries(Object.entries(prior).filter(([key]) => key !== skillKey)));
  }, []);

  const renameSkill = useCallback((skillKey: string | null, label: string) => {
    if (!validCareerSkillLabel(label)) return;
    const canonical = careerSkillIdentity(label);
    if (skillKey && skillKey !== canonical.skillKey) clearSkillSettings(skillKey);
    const existing = requirements.filter(entry => careerSkillIdentity(entry.label).skillKey === (skillKey ?? canonical.skillKey)
      && (skillKey !== null || canSelectEvidence(entry)));
    cancelInputWork();
    setCanFallbackStandardPreview(false);
    setPreview(null);
    const ids = new Set(existing.map(({ id }) => id));
    if (skillKey !== null) {
      setAnalysis(current => current?.filter(row => !ids.has(row.requirementId)));
      setCatalogRefs((refs) => Object.fromEntries(Object.entries(refs).filter(([id]) => !ids.has(id))));
    }
    setRequirements((current) => existing.length
      ? current.map((entry) => ids.has(entry.id)
        ? {
          ...entry,
          ...(skillKey !== null ? { label: canonical.label } : {}),
          ...(skillKey === null ? { confirmed: true, intent: entry.intent === 'REVIEW' ? 'REVIEW' : 'LEARN' } : {}),
        }
        : entry)
      : [...current, { id: newPersonalCommandId(), label: canonical.label, sourceKind: 'GOAL', sourceText: canonical.label,
        start: 0, end: canonical.label.length, priority: 'UNSPECIFIED', negated: false, statementType: 'GOAL',
        intent: 'LEARN', confirmed: true, origin: 'USER_ADDED' }]);
    setMessage('');
  }, [clearSkillSettings, requirements]);

  const removeSkill = useCallback((skillKey: string) => {
    clearSkillSettings(skillKey);
    cancelInputWork();
    setCanFallbackStandardPreview(false);
    setPreview(null);
    setRequirements((current) => current.filter((entry) => careerSkillIdentity(entry.label).skillKey !== skillKey));
  }, [clearSkillSettings]);

  const setAllIncluded = useCallback((visible: CareerReviewedSkill[], include: boolean) => {
    cancelInputWork();
    setCanFallbackStandardPreview(false);
    const visibleIds = new Set(visible.flatMap((skill) => skill.evidence.map(({ id }) => id)));
    setRequirements((current) => {
      if (!include) {
        for (const entry of current) {
          if (visibleIds.has(entry.id) && (entry.intent === 'LEARN' || entry.intent === 'REVIEW')) {
            savedIntentsRef.current.set(entry.id, entry.intent);
          }
        }
        return setVisibleCareerSkillsIncluded(current, visible, false);
      }
      const previouslyConfirmed = new Set(current.filter((entry) => entry.confirmed).map(({ id }) => id));
      const updated = setVisibleCareerSkillsIncluded(current, visible, true);
      return updated.map((entry) => {
        if (!visibleIds.has(entry.id) || !entry.confirmed || previouslyConfirmed.has(entry.id)) return entry;
        const restoredIntent = savedIntentsRef.current.get(entry.id) ?? (experienceRef.current[entry.id] === 'USED' ? 'REVIEW' : 'LEARN');
        return restoredIntent === entry.intent ? entry : { ...entry, intent: restoredIntent };
      });
    });
    setPreview(null);
  }, []);

  const updateSkillIntent = useCallback((skill: CareerReviewedSkill, intent: 'LEARN' | 'REVIEW') => {
    const evidenceIds = new Set(skill.evidence.map(({ id }) => id));
    for (const id of evidenceIds) savedIntentsRef.current.set(id, intent);
    cancelInputWork();
    setCanFallbackStandardPreview(false);
    setPreview(null);
    setRequirements((current) => current.map((entry) => entry.confirmed && evidenceIds.has(entry.id) ? { ...entry, intent } : entry));
  }, []);

  function addCatalogSkill(result: CareerCatalogSearchResult): CareerCatalogAddResult {
    const targetKey = careerSkillIdentity(result.label).skillKey;
    const matchingEntries = requirements.filter((entry) => careerSkillIdentity(entry.label).skillKey === targetKey);
    if (matchingEntries.length > 0) {
      const selectable = matchingEntries.find((entry) => canSelectEvidence(entry));
      const existingLabel = reviewedSkills.find((skill) => skill.skillKey === targetKey)?.label ?? matchingEntries[0]!.label;
      if (selectable && (!selectable.confirmed || !catalogRefs[selectable.id])) {
        cancelInputWork();
        setCanFallbackStandardPreview(false);
        setRequirements((current) => current.map((requirement) => requirement.id === selectable.id
          ? { ...requirement, confirmed: true, intent: requirement.intent === 'REVIEW' ? 'REVIEW' : 'LEARN' }
          : requirement));
        setCatalogRefs((current) => ({ ...current, [selectable.id]: { kind: result.kind, id: result.id } }));
        setPreview(null);
      }
      return { status: 'duplicate', label: existingLabel };
    }
    const currentlySelected = selectedCareerSkills(requirements, catalogRefs).length;
    if (currentlySelected >= 100) {
      return { status: 'limit', label: result.label };
    }
    cancelInputWork();
    setCanFallbackStandardPreview(false);
    const requirement: CareerRequirement = {
      id: newPersonalCommandId(), label: result.label, sourceKind: 'GOAL', sourceText: result.label,
      start: 0, end: result.label.length, priority: 'UNSPECIFIED', negated: false,
      statementType: 'GOAL', intent: 'LEARN', confirmed: true, origin: 'USER_ADDED',
    };
    setRequirements((current) => [...current, requirement]);
    setCatalogRefs((current) => ({ ...current, [requirement.id]: { kind: result.kind, id: result.id } }));
    setPreview(null);
    return { status: 'added', label: result.label };
  }

  async function createPreview(refresh = false, options?: { forceStandard?: boolean }) {
    const selected = reviewedSkills.flatMap((skill) => {
      const chosen = skill.evidence.filter((entry) => entry.confirmed && canSelectEvidence(entry));
      if (!chosen.length) return [];
      const priority = Object.hasOwn(priorityOverrides, skill.skillKey) ? priorityOverrides[skill.skillKey] : (chosen.some((entry) => entry.sourceKind === 'JD' && entry.priority === 'MUST') ? 'MUST' as const
        : chosen.some((entry) => entry.sourceKind === 'JD' && entry.priority === 'NICE') ? 'NICE' as const : 'UNSPECIFIED' as const);
      const entry = chosen.find(({ id }) => catalogRefs[id]) ?? chosen[0]!;
      const catalogRef = catalogRefs[entry.id];
      const review = chosen.some((evidence) => evidence.intent === 'REVIEW');
      const scopeReferences = catalogRef ? [] : chosen.flatMap((evidence) => evidence.scope && evidence.sourceKind === 'JD'
        ? [dataset ? careerScopeReference(dataset, skill.label, evidence.scope) : { terms: [], unmapped: true }] : []).slice(0, 8);
      const items = !catalogRef && !skill.evidence.some(e => e.sourceKind === 'JD' && e.scope) && Object.hasOwn(preferences, skill.skillKey)
        ? preferences[skill.skillKey] : undefined;
      return [{ selection: { id: entry.id, label: skill.label, priority, ...(catalogRef ? { catalogRef } : {}) }, scopeReferences, review, items }];
    });
    const order = new Map(learningOrder.map((key, index) => [key, index]));
    const priorities = { MUST: 0, UNSPECIFIED: 1, NICE: 2 } as const;
    if (acceptLearningOrder) selected.sort((a, b) => (order.get(careerSkillIdentity(a.selection.label).skillKey) ?? 100)
      - (order.get(careerSkillIdentity(b.selection.label).skillKey) ?? 100));
    selected.sort((a, b) => priorities[a.selection.priority] - priorities[b.selection.priority]);
    let skills = refresh && previewRecipe ? previewRecipe.skills : selected.map(({ selection }) => selection);
    if (!skills.length) {
      setMessage('Chọn ít nhất một kỹ năng để xem trước My Roadmap.');
      return;
    }
    if (skills.length > 100) {
      setMessage('Bạn có thể đưa tối đa 100 kỹ năng vào một My Roadmap. Bỏ qua một số kỹ năng rồi tiếp tục.');
      return;
    }
    if (!actorId) return;
    if (!refresh && !options?.forceStandard && generationMode === 'AI' && !useAi) {
      setMessage(aiConsentAvailable
        ? 'Vui lòng đánh dấu đồng ý xử lý AI ở bước nhập nguồn trước khi tạo gợi ý.'
        : 'Thông tin xử lý AI chưa thể xác nhận đầy đủ. Hãy chọn phương thức tiêu chuẩn.');
      return;
    }
    if (draft.state.actorId === actorId && hasUnresolvedPersonalDraft(draft.state)) {
      setMessage('Bạn đang có một bản nháp chưa lưu trong My Roadmaps. Hãy hoàn tất hoặc hủy bản nháp trước.');
      return;
    }
    const actor = actorId;
    const version = requestVersion.current;
    const controller = new AbortController();
    controllers.current.add(controller);
    inputControllers.current.add(controller);
    setBusy('preview');
    setMessage('');
    setCanFallbackStandardPreview(false);
    try {
      const sourceKinds = sources.flatMap(({ kind }) => kind === 'GOAL' ? [] : [kind]);
      const editedIds = new Set(editedDocument?.placements.map(({ id }) => id));
      const itemPreferences = Object.fromEntries(selected.flatMap(({ selection, items }) => items ? [[selection.id, items]] : []));
      let careerDraft: CareerNativeDraft = refresh && previewRecipe && editedDocument && previewBase ? {
        ...previewRecipe.careerDraft,
        sectionOrder: orderedRoadmapGroups(editedDocument.groups).map(({ id }) => id),
        placementOrder: editedDocument.placements.map(({ id }) => id),
        removedPlacements: previewBase.placements.filter(({ id }) => !editedIds.has(id)).map(({ id }) => id),
        placeholderNotes: Object.fromEntries(Object.entries(placeholderNotes).filter(([id]) => editedIds.has(id))),
      } : { version: 2, sourceKinds, reviewSkillIds: selected.filter(({ review }) => review).map(({ selection }) => selection.id),
        ...(Object.keys(itemPreferences).length ? { itemPreferences } : {}),
        scopeReferences: Object.fromEntries(selected.flatMap(({ selection, scopeReferences }) => scopeReferences.length ? [[selection.id, scopeReferences]] : [])),
        ...(stageSuggestions.length ? { stageSuggestions } : {}) };
      const proposedTitle = refresh || titleCustomized ? title.trim()
        : await suggestOwnerPersonalRoadmapTitle(title || careerRoadmapDefaultTitle(sources, {
          roleHints, inferredRole, selectedSkills: selectedCareerSkills(requirements, catalogRefs),
        }), actor);
      if (!proposedTitle || proposedTitle.length > 200 || !activeRef.current || actorRef.current !== actor || requestVersion.current !== version) return;
      if (!refresh && !careerMaintenance) {
        setRankingFailed(false);
        setRankingLoading(true);
        setRecommendations([]);
        void personalApi<CareerMatchResult>('/api/roadmap-intelligence/match', { method: 'POST', signal: controller.signal,
          body: JSON.stringify({
            version: 2,
            sourceRevision,
            roleHints,
            ...(inferredRole ? { inferredRole } : {}),
            requirements: careerReviewedDemand(requirements, sources.map(({ kind }) => kind)),
          }) }, actor)
          .then((ranked) => {
            if (!activeRef.current || actorRef.current !== actor || requestVersion.current !== version) return;
            if (ranked.success && ranked.data?.sourceRevision === sourceRevision) setRecommendations(ranked.data.recommendations);
            else if (ranked.data && 'reason' in ranked.data && ranked.data.reason === 'AI_FEATURE_DISABLED') setCareerMaintenance(true);
            else setRankingFailed(true);
          }).catch(() => { if (activeRef.current && actorRef.current === actor && requestVersion.current === version) setRankingFailed(true); })
          .finally(() => { if (activeRef.current && actorRef.current === actor && requestVersion.current === version) setRankingLoading(false); });
      }
      let response = await personalApi<PersonalRoadmapPreview>('/api/my-roadmaps/preview', {
        method: 'POST', body: JSON.stringify({ mode: 'SKILLS', title: proposedTitle, skills, careerDraft }), signal: controller.signal,
      }, actor);
      if (!activeRef.current || actorRef.current !== actor || requestVersion.current !== version) return;
      if (!response.success || !response.data?.draftFingerprint || !response.data.skillComposition) {
        setPreviewUnavailable(response.code === 503);
        setMessage('Chưa thể tạo bản xem trước. Lựa chọn vẫn được giữ để bạn kiểm tra và thử lại.');
        return;
      }
      let previewStatusMessage = refresh ? 'Đã cập nhật bản xem trước.' : '';
      if (!refresh && !options?.forceStandard && generationMode === 'AI' && useAi && generationProvider && response.data.sourceFingerprint) {
        const recipe = { title: proposedTitle, skills, careerDraft, sourceFingerprint: response.data.sourceFingerprint,
          draftFingerprint: response.data.draftFingerprint };
        const key = JSON.stringify([recipe, generationProfile]);
        const prior = generationCommandRef.current;
        if (prior?.unresolved && prior.key !== key) {
          setCanFallbackStandardPreview(true);
          setMessage('Yêu cầu AI trước chưa xác định kết quả. Hãy giữ nguyên lựa chọn để thử lại, hoặc xem bản tiêu chuẩn.');
          return;
        }
        const command = prior?.key === key ? prior : { key, requestId: newPersonalCommandId(), unresolved: false };
        generationCommandRef.current = command;
        command.unresolved = true;
        const generated = await personalApi<CareerRoadmapGenerationResult>('/api/roadmap-intelligence/generate-roadmap', {
          method: 'POST', body: JSON.stringify(buildCareerRoadmapGenerationCommand(recipe, command.requestId, generationProvider, undefined,
            approvedAiConsent?.generationBackupConsent)),
          signal: controller.signal,
        }, actor);
        if (!activeRef.current || actorRef.current !== actor || requestVersion.current !== version) return;
        if (!generated.success || !generated.data?.proposal) {
          const reason = generated.data && typeof generated.data === 'object' && 'reason' in generated.data
            ? String((generated.data as { reason?: unknown }).reason ?? '')
            : '';
          if (reason === 'AI_FEATURE_DISABLED') {
            generationCommandRef.current = null;
            setCareerMaintenance(true);
            return;
          }
          if (generated.code === 422 && reason === 'CAREER_NO_CANONICAL_CONTENT') {
            generationCommandRef.current = null;
            previewStatusMessage = 'Các kỹ năng đã chọn hiện chưa có trong Catalog NexEdu nên AI chưa sắp xếp chủ đề chuẩn. Bản xem trước vẫn giữ đầy đủ kỹ năng để bạn tự học.';
          } else {
            const isUnknownOutcome = generated.code === 409 && reason === 'CAREER_GENERATION_UNKNOWN';
            const isTransportDrop = generated.code === 503 && !generated.trace_id;
            if (!isUnknownOutcome && !isTransportDrop) {
              generationCommandRef.current = null;
            }
            setCanFallbackStandardPreview(true);
            setMessage(
              (generated.code === 422 || generated.code === 429 || generated.code === 409) && generated.message
                ? generated.message
                : 'Chưa thể hoàn tất gợi ý AI. Các lựa chọn của bạn vẫn được giữ nguyên để thử lại hoặc xem bản tiêu chuẩn.',
            );
            return;
          }
        } else {
          generationCommandRef.current = null;
          skills = generated.data.proposal.skills;
          careerDraft = generated.data.proposal.careerDraft;
          response = await personalApi<PersonalRoadmapPreview>('/api/my-roadmaps/preview', {
            method: 'POST', body: JSON.stringify({ mode: 'SKILLS', title: proposedTitle, skills, careerDraft }), signal: controller.signal,
          }, actor);
          if (!activeRef.current || actorRef.current !== actor || requestVersion.current !== version) return;
          if (!response.success || !response.data?.draftFingerprint || !response.data.skillComposition) {
            setCanFallbackStandardPreview(true);
            setMessage('Gợi ý AI chưa qua kiểm tra lộ trình. Lựa chọn ban đầu vẫn được giữ; hãy thử lại hoặc xem bản tiêu chuẩn.');
            return;
          }
        }
      }
      setPreviewUnavailable(false);
      setCanFallbackStandardPreview(false);
      setPreview(response.data);
      setPreviewRecipe({ skills, careerDraft });
      setEditedDocument(response.data.document);
      if (!refresh) {
        setPreviewBase(response.data.document);
        setPlaceholderNotes({});
        setOpenPlacement(null);
      }
      setTitle(response.data.title);
      setTitleSuggestion('');
      setStep('preview');
      setMessage(previewStatusMessage, 'status');
    } catch {
      if (activeRef.current && actorRef.current === actor && requestVersion.current === version) {
        if (generationMode === 'AI' && !options?.forceStandard) setCanFallbackStandardPreview(true);
        setMessage('Không thể tạo bản xem trước. Các lựa chọn vẫn được giữ nguyên; hãy thử lại.');
      }
    } finally {
      controllers.current.delete(controller);
      inputControllers.current.delete(controller);
      if (activeRef.current && actorRef.current === actor && requestVersion.current === version) setBusy('');
    }
  }

  async function runCreate(command: PersonalPendingCommand, actor: string) {
    const result = await personalApi<PersonalRoadmapCommandAck>(command.path, {
      method: command.method, body: JSON.stringify(command.body),
    }, actor);
    if (!activeRef.current || actorRef.current !== actor) return;
    if (result.success && result.data?.planId) {
      const ack = result.data;
      const readback = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(ack.planId)}`, {}, actor);
      if (!activeRef.current || actorRef.current !== actor) return;
      if (!readback.success || !readback.data || readback.data.id !== ack.planId || !await careerReadbackMatches(actor,
        command.body as { draftFingerprint?: string; sourceFingerprint?: string }, ack.revision, readback.data)) {
        setMessage('NexEdu đã nhận yêu cầu. Hãy kiểm tra lại để xác nhận lộ trình đã lưu.', 'status');
        return;
      }
      if (!activeRef.current || actorRef.current !== actor) return;
      draft.setPendingCareerCreate(null, command.commandId);
      allowNavigationRef.current = true;
      setSources([]);
      setRequirements([]);
      setRoleHints([]);
      setStageSuggestions([]);
      router.replace(`/my-roadmaps/${encodeURIComponent(ack.planId)}`);
      return;
    }
    if (result.code === 409 && /^(MATCH_SOURCE_CHANGED|SOURCE_CHANGED):/.test(result.message)) {
      draft.setPendingCareerCreate(null, command.commandId);
      setPreview((current) => current && { ...current, draftFingerprint: undefined });
      setMessage('Catalog đã thay đổi. Hãy cập nhật bản xem trước hoặc quay lại rà soát những mục đã chọn.');
      return;
    }
    const suggestedTitle = personalRoadmapConflictSuggestion(result);
    if (suggestedTitle) setTitleSuggestion(suggestedTitle);
    setMessage(suggestedTitle ? 'Tên này đã được dùng. Hãy chọn tên khác và cập nhật bản xem trước.' : 'Chưa xác nhận được lộ trình. Hãy kiểm tra lại hoặc gửi lại yêu cầu đã giữ.');
    if (suggestedTitle || result.code === 400 || result.code === 413) draft.setPendingCareerCreate(null, command.commandId);
  }

  async function saveRoadmap() {
    if (!actorId || saving.current || !preview || !preview.sourceFingerprint || !preview.draftFingerprint || !previewRecipe || previewDirty) {
      setMessage('Hãy tạo lại bản xem trước trước khi lưu My Roadmap.');
      return;
    }
    if (!preview.document.placements.length) {
      setMessage('Giữ ít nhất một mục học hoặc kỹ năng cần bổ sung trước khi lưu.');
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle || cleanTitle.length > 200) {
      setMessage('Tên My Roadmap cần có từ 1 đến 200 ký tự.');
      return;
    }
    if (draft.state.actorId === actorId && hasUnresolvedPersonalDraft(draft.state)) {
      setMessage('Bạn đang có một bản nháp chưa lưu trong My Roadmaps. Hãy hoàn tất hoặc hủy bản nháp trước.');
      return;
    }
    const commandId = newPersonalCommandId();
    const command: PersonalPendingCommand = {
      commandId, method: 'POST', path: '/api/my-roadmaps',
      body: {
        commandId, title: cleanTitle, mode: 'SKILLS',
        ...previewRecipe, sourceFingerprint: preview.sourceFingerprint, draftFingerprint: preview.draftFingerprint,
      },
    };
    saving.current = true;
    setBusy('create');
    setMessage('');
    const submit = async () => {
      if (!activeRef.current || actorRef.current !== actorId) return;
      const existing = parseCareerCreateRecovery(window.localStorage.getItem(careerCreateStorageKey(actorId)), actorId);
      if (existing) {
        draft.setPendingCareerCreate(existing);
        const body = existing.command.body as { draftFingerprint?: string };
        if (body.draftFingerprint === preview.draftFingerprint) await runCreate(existing.command, actorId);
        else setMessage('Có một lần lưu đang chờ. Hãy xác nhận yêu cầu đó trước khi lưu bản này.');
        return;
      }
      if (!draft.setPendingCareerCreate({ actorId, command })) {
        setMessage('Không thể giữ yêu cầu. Hãy kiểm tra bộ nhớ trình duyệt hoặc giảm số mục và ghi chú rồi thử lại.');
        return;
      }
      await runCreate(command, actorId);
    };
    try {
      if (navigator.locks) await navigator.locks.request(`nexedu:career-save:${actorId}`, submit);
      else await submit();
    } catch {
      if (activeRef.current && actorRef.current === actorId) setMessage('Chưa xác nhận được lần lưu. Hãy kiểm tra kết nối và yêu cầu đang chờ.');
    } finally {
      saving.current = false;
      if (activeRef.current && actorRef.current === actorId) setBusy('');
    }
  }

  async function retryCreate() {
    if (!actorId || !pendingCareerCreate || busy || saving.current) return;
    saving.current = true;
    setBusy('create');
    setMessage('');
    try {
      await runCreate(pendingCareerCreate.command, actorId);
    } catch {
      setMessage('Chưa thể xác nhận yêu cầu. Khi thử lại, NexEdu sẽ dùng cùng mã yêu cầu để tránh tạo trùng.');
    } finally {
      saving.current = false;
      if (activeRef.current && actorRef.current === actorId) setBusy('');
    }
  }

  async function submitSupportRequest() {
    if (!actorId || busy === 'support') return;
    const command = pendingSupport ?? buildSkillSupportCommand(newPersonalCommandId(), supportSkill);
    if (!command.skillLabel) return;
    const actor = actorId;
    const version = ++supportVersion.current;
    setPendingSupport(command);
    setBusy('support');
    setMessage('');
    try {
      const response = await personalApi<SupportRequest>('/api/skill-support-requests', {
        method: 'POST', body: JSON.stringify(command),
      }, actor);
      if (!activeRef.current || actorRef.current !== actor || supportVersion.current !== version) return;
      if (response.success && response.data) {
        setPendingSupport(null);
        setSupportSkill('');
        setSupportRequests((current) => [response.data!, ...current.filter((item) => item.id !== response.data!.id)]);
        setShowSupportRequests(true);
        setMessage('Đã gửi yêu cầu bổ sung nội dung.', 'status');
      } else {
        if (response.code >= 400 && response.code < 500) setPendingSupport(null);
        setMessage('Chưa gửi được yêu cầu bổ sung. Hãy thử lại.');
      }
    } catch {
      setMessage('Không thể kết nối để gửi yêu cầu bổ sung. Hãy thử lại.');
    } finally {
      if (activeRef.current && actorRef.current === actor && supportVersion.current === version) setBusy('');
    }
  }

  async function loadSupportRequests() {
    if (!actorId) return;
    const actor = actorId;
    const version = ++supportVersion.current;
    try {
      const response = await personalApi<SupportRequest[]>('/api/skill-support-requests', undefined, actor);
      if (!activeRef.current || actorRef.current !== actor || supportVersion.current !== version) return;
      if (response.success && response.data) {
        setSupportRequests(response.data);
        setShowSupportRequests((current) => !current);
      } else setMessage('Không tải được danh sách yêu cầu. Hãy thử lại.');
    } catch {
      if (activeRef.current && actorRef.current === actor && supportVersion.current === version) setMessage('Không thể tải yêu cầu bổ sung lúc này.');
    }
  }

  const inputProgress = busy === 'analyze' ? 'Đang phân tích kỹ năng…'
    : busy === 'pdf' ? 'Đang đọc PDF trên thiết bị…'
      : busy === 'import' ? 'Đang đọc mô tả công việc…' : null;
  const stepIndex = CAREER_STEPS.findIndex(({ id }) => id === step);
  const closeConfirmation = () => setConfirmation(null);
  const selectedCount = reviewedSkills.filter((skill) => skill.evidence.some((entry) => entry.confirmed && canSelectEvidence(entry))).length;
  const outcomes = preview?.skillComposition?.outcomes ?? [];
  const previewDirty = !!preview && (!preview.draftFingerprint || preview.title !== title.trim() || editedDocument !== preview.document
    || JSON.stringify(placeholderNotes) !== JSON.stringify(previewRecipe?.careerDraft.placeholderNotes ?? {}));
  const graphLabels = useMemo(
    () => Object.fromEntries((dataset?.items ?? []).map(({ id, title: label }) => [id, label])),
    [dataset],
  );
  const existingSkillKeys = useMemo(
    () => new Set(reviewedSkills.map((skill) => skill.skillKey)),
    [reviewedSkills],
  );
  const placementLabels = useMemo(
    () => Object.fromEntries((editedDocument?.placements ?? []).flatMap(({ id, ref }) =>
      ref.kind === 'CANONICAL' && graphLabels[ref.itemId] ? [[id, graphLabels[ref.itemId]]] : [])),
    [editedDocument, graphLabels],
  );
  const selectedPlacement = editedDocument?.placements.find(({ id }) => id === openPlacement);
  const openedPrivateId = selectedPlacement?.ref.kind === 'PRIVATE' ? selectedPlacement.ref.privateItemId : null;
  const activePlaceholder = editedDocument?.privateItems.find(({ id }) => id === openedPrivateId);
  const topic = activePlaceholder && analysis?.find(row => row.suggestedTopic && requirements.some(entry =>
    entry.confirmed && entry.id === row.requirementId && careerSkillIdentity(entry.label).label === activePlaceholder.title))?.suggestedTopic;

  const requirementContext = useCallback((requirement: CareerRequirement) => {
    const sourceText = sources.find((source) => source.kind === requirement.sourceKind)?.text ?? '';
    const text = requirement.evidenceContext?.trim()
      || sourceText.slice(Math.max(0, requirement.start - 70), Math.min(sourceText.length, requirement.end + 70))
      || requirement.sourceText;
    return redactCareerText(text).replace(/\s+/g, ' ').trim().slice(0, 180);
  }, [sources]);

  const handleSkillExperience = useCallback((skill: CareerReviewedSkill, value: string) => {
    setExperience(prior => ({ ...prior, ...Object.fromEntries(skill.evidence.map(entry => [entry.id, value])) }));
    if (value) updateSkillIntent(skill, value === 'USED' ? 'REVIEW' : 'LEARN');
  }, [updateSkillIntent]);

  const handleSkillItems = useCallback((key: string, ids?: string[]) => {
    setPreview(null);
    setCanFallbackStandardPreview(false);
    setPreferences(prior => ids ? { ...prior, [key]: ids }
      : Object.fromEntries(Object.entries(prior).filter(([id]) => id !== key)));
  }, []);

  const handleSkillPriority = useCallback((skill: CareerReviewedSkill, priority: CareerPriority | 'AUTO') => {
    setPreview(null);
    setCanFallbackStandardPreview(false);
    setPriorityOverrides(prior => priority === 'AUTO'
      ? Object.fromEntries(Object.entries(prior).filter(([key]) => key !== skill.skillKey))
      : { ...prior, [skill.skillKey]: priority });
  }, []);

  if (!hydrated || authLoading) {
    return <AiWorkspaceAuthLoading />;
  }

  if (!actorId) {
    return (
      <AppShell constrainedViewport withFooter={false}>
        <div className="flex h-full min-h-0 w-full flex-1 items-center justify-center overflow-y-auto p-4 sm:p-6">
          <div className="w-full max-w-md rounded-2xl border border-border/70 bg-card/90 p-7 text-center shadow-sm backdrop-blur-xl sm:p-8">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10">
              <CareerRoadmapAvatar className="size-7" />
            </div>
            <h1 className="mt-4 text-xl font-bold tracking-tight text-foreground">Lộ trình từ CV / JD</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Đăng nhập để nhập văn bản hoặc PDF, rà soát kỹ năng và xây dựng lộ trình học cá nhân của bạn.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <Button asChild className="rounded-xl">
                <Link href="/login?returnTo=%2Fmy-roadmaps%2Fintelligence">
                  Đăng nhập <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="rounded-xl">
                <Link href="/roadmaps">Khám phá lộ trình</Link>
              </Button>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  const stepMeta: Record<'inputs' | 'skills' | 'preview', string> = {
    inputs: sources.length > 0 ? `${sources.map((s) => s.kind).join(' + ')} đã nhập` : 'Dán văn bản hoặc PDF',
    skills: reviewedSkills.length > 0 ? `${selectedCount}/${reviewedSkills.length} kỹ năng đã chọn` : 'Chọn kỹ năng cần học',
    preview: preview ? 'Bản xem trước sẵn sàng' : 'Đối chiếu & lưu lộ trình',
  };

  function jumpToStep(target: 'inputs' | 'skills' | 'preview') {
    if (busy || pendingCareerCreate) return;
    if (target === step) return;
    if (target === 'inputs') {
      cancelInputWork();
      setStep('inputs');
      setMessage('');
      setSidebarOpen(false);
    } else if (target === 'skills' && (step === 'preview' || requirements.length > 0)) {
      cancelInputWork();
      setStep('skills');
      setMessage('');
      setSidebarOpen(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full min-h-0 flex-col p-3.5">
      <div className="flex items-center gap-2.5 border-b border-border/50 pb-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
          <CareerRoadmapAvatar className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">Lộ trình từ CV / JD</p>
          <p className="truncate text-[11px] text-muted-foreground">Phân tích kỹ năng cá nhân</p>
        </div>
      </div>

      <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-0.5">
        <div>
          <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Quy trình 3 bước
          </p>
          <ol aria-label="Tiến độ tạo lộ trình" className="space-y-1.5">
            {CAREER_STEPS.map(({ id, label }, index) => {
              const isCurrent = step === id;
              const isDone = index < stepIndex;
              const canJump = !busy && !pendingCareerCreate && (
                (id === 'inputs' && step !== 'inputs')
                || (id === 'skills' && (step === 'preview' || (step === 'inputs' && requirements.length > 0)))
              );
              const content = (
                <>
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums transition-colors',
                      isCurrent
                        ? 'bg-primary text-primary-foreground'
                        : isDone
                          ? 'bg-success/15 text-success'
                          : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {isDone ? <Check className="size-3.5" aria-hidden="true" /> : index + 1}
                  </span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className={cn('block truncate text-xs font-semibold', isCurrent ? 'text-primary' : 'text-foreground')}>
                      {label}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">{stepMeta[id]}</span>
                  </span>
                </>
              );

              return (
                <li key={id} aria-current={isCurrent ? 'step' : undefined}>
                  {canJump ? (
                    <button
                      type="button"
                      onClick={() => jumpToStep(id)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        isCurrent
                          ? 'border-primary/30 bg-primary/[0.08]'
                          : 'border-transparent hover:border-border/70 hover:bg-muted/50',
                      )}
                    >
                      {content}
                    </button>
                  ) : (
                    <div
                      className={cn(
                        'flex items-center gap-2.5 rounded-xl border px-2.5 py-2',
                        isCurrent
                          ? 'border-primary/30 bg-primary/[0.08]'
                          : 'border-transparent opacity-80',
                      )}
                    >
                      {content}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="space-y-2.5 rounded-xl border border-border/60 bg-background/75 p-3 text-xs">
          <div className="flex items-start gap-2 text-muted-foreground">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            <p className="leading-relaxed">
              PDF được đọc trên thiết bị. NexEdu chỉ lưu kỹ năng và nội dung bạn duyệt vào lộ trình.
            </p>
          </div>
          {sources.length > 0 && (
            <div className="flex items-center justify-between gap-2 border-t border-border/50 pt-2 text-[11px]">
              <span className="text-muted-foreground">Chế độ phân tích</span>
              <span className={cn('font-semibold', generationMode === 'AI' ? 'text-primary' : 'text-foreground')}>
                {generationMode === 'AI' ? useAi ? 'AI hỗ trợ' : 'AI cần xác nhận' : 'Tiêu chuẩn'}
              </span>
            </div>
          )}
        </div>
        <PersonalCareerRecentRoadmaps actorId={actorId} />
      </div>

      <AiWorkspaceCrossLinks current="career" className="mt-3 shrink-0" />
    </div>
  );

  const overlays = (
    <>
      <ConfirmDialog isOpen={navigationTarget !== null} onClose={() => setNavigationTarget(null)} title="Rời trang và bỏ bản nháp?"
        message="Văn bản và lựa chọn chưa lưu sẽ bị bỏ."
        confirmLabel="Rời trang" variant="danger" onConfirm={() => {
          if (navigationTarget) router.push(navigationTarget);
        }} />
      <ConfirmDialog isOpen={confirmation === 'cancel'} onClose={closeConfirmation} title="Dừng tác vụ đang chạy?"
        message="NexEdu sẽ ngừng chờ tác vụ này. Văn bản đã nhập vẫn còn trong trang."
        confirmLabel="Dừng tác vụ" onConfirm={() => {
          if (inputControllers.current.size === 0) return;
          cancelInputWork();
          setMessage('Đã dừng chờ tác vụ. Bạn có thể tiếp tục chỉnh sửa văn bản.', 'status');
        }} />
      <ConfirmDialog isOpen={confirmation === 'save'} onClose={closeConfirmation} title="Lưu lộ trình cá nhân?"
        message={`“${title.trim()}” sẽ xuất hiện trong Lộ trình của tôi. Bạn có thể chỉnh sửa sau khi lưu.`}
        confirmLabel="Xác nhận lưu" loadingLabel="Đang lưu…" onConfirm={saveRoadmap} />
      <ConfirmDialog isOpen={confirmation === 'retry'} onClose={closeConfirmation} title="Kiểm tra lần lưu trước?"
        message="NexEdu sẽ gửi lại đúng yêu cầu đang chờ và kiểm tra kết quả để tránh tạo lộ trình trùng."
        confirmLabel="Gửi lại yêu cầu" loadingLabel="Đang kiểm tra…" onConfirm={retryCreate} />
      <ConfirmDialog isOpen={confirmation === 'support'} onClose={closeConfirmation} title="Gửi yêu cầu bổ sung?"
        message={`NexEdu sẽ nhận yêu cầu bổ sung học liệu cho “${supportSkill.trim()}”.`}
        confirmLabel="Gửi yêu cầu" onConfirm={submitSupportRequest} />
    </>
  );

  return (
    <AiWorkspaceFrame
      sidebarOpen={sidebarOpen}
      onOpenSidebar={() => setSidebarOpen(true)}
      onCloseSidebar={closeSidebar}
      sidebarId="career-ai-sidebar"
      sidebarLabel="Tiến độ và điều hướng Lộ trình từ CV / JD"
      sidebarContent={sidebarContent}
      headerAvatar={
        <span className="flex size-8 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
          <CareerRoadmapAvatar className="size-5" />
        </span>
      }
      headerTitle="Lộ trình từ CV / JD"
      headerSubtitle={`Bước ${stepIndex + 1}/3 · ${CAREER_STEPS[stepIndex]?.label ?? ''}`}
      headerActions={
        <div className={cn('hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex', sidebarOpen && 'md:hidden')}>
          {CAREER_STEPS.map(({ id, label }, idx) => (
            <span
              key={id}
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                step === id
                  ? 'bg-primary/12 text-primary'
                  : idx < stepIndex
                    ? 'bg-success/10 text-success'
                    : 'text-muted-foreground',
              )}
            >
              <span className="tabular-nums">{idx + 1}.</span>
              <span>{label}</span>
            </span>
          ))}
        </div>
      }
      overlays={overlays}
    >
      <div className={cn('flex-1 overflow-y-auto px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-6', step === 'skills' ? 'pt-3 sm:pt-4' : 'pt-5 sm:pt-6')}>
        <div className={cn('mx-auto flex w-full flex-col', step === 'skills' ? 'gap-4' : 'gap-5', step === 'preview' ? 'max-w-7xl' : 'max-w-4xl')}>
          {careerMaintenance && (
            <Alert variant="warning" role="status">
              <Info aria-hidden="true" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>Career AI đang tạm bảo trì. Bạn vẫn có thể xem lộ trình đã lưu.</span>
                <Button type="button" variant="outline" size="sm" onClick={() => setCareerCapsRetry((value) => value + 1)}>Kiểm tra lại</Button>
              </AlertDescription>
            </Alert>
          )}

          {pendingCareerCreate && (
            <Alert variant="warning" role="status">
              <Info aria-hidden="true" />
              <AlertTitle>My Roadmap đang chờ xác nhận</AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                Hãy kiểm tra lần lưu trước để biết lộ trình đã được tạo hay chưa.
                <Button type="button" size="sm" onClick={() => setConfirmation('retry')} disabled={!!busy}>
                  {busy === 'create' ? 'Đang kiểm tra…' : 'Gửi lại yêu cầu'}
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {step === 'preview' && titleSuggestion && (
            <Alert variant="warning" role="status">
              <Info aria-hidden="true" />
              <AlertTitle>Tên này đã được dùng</AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                Chọn tên gợi ý để lưu lộ trình riêng biệt.
                <Button type="button" size="sm" variant="outline" onClick={() => { setTitle(titleSuggestion); setTitleCustomized(true); setTitleSuggestion(''); }}>
                  Dùng “{titleSuggestion}”
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {feedback && !(step === 'skills' && feedback.type === 'status') && (
            <Alert variant={feedback.type === 'error' ? 'destructive' : 'default'} role={feedback.type === 'error' ? 'alert' : 'status'}>
              {feedback.type === 'error' ? <AlertCircle aria-hidden="true" /> : <Info aria-hidden="true" />}
              <AlertDescription className="space-y-2">
                <p>{feedback.text}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {canFallbackStandardPreview && step === 'skills' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="rounded-lg bg-background"
                      data-testid="career-fallback-standard-preview"
                      disabled={!!busy}
                      onClick={() => void createPreview(false, { forceStandard: true })}
                    >
                      Xem bản tiêu chuẩn (giữ lựa chọn)
                    </Button>
                  )}
                  {previewUnavailable && step !== 'inputs' && (
                    <Link href="/my-roadmaps/new" className="font-medium underline">Mở trình tạo lộ trình thủ công</Link>
                  )}
                </div>
              </AlertDescription>
            </Alert>
          )}

          {step === 'inputs' && (
            <div className="flex flex-col gap-5">
              <div>
                <h2 ref={stepHeading} tabIndex={-1} className="text-lg font-bold tracking-tight text-foreground focus:outline-none sm:text-xl">
                  Nhập CV hoặc Mô tả công việc (JD)
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Dán văn bản hoặc tải tệp PDF. Bạn có thể nhập một nguồn hoặc kết hợp cả hai để nhận diện chính xác khoảng trống kỹ năng.
                </p>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {SOURCE_FIELDS.map(({ kind, label, description }) => {
                  const id = 'career-source-' + kind.toLowerCase();
                  const content = sourceValue(kind);
                  const SourceIcon = kind === 'CV' ? FileText : Briefcase;
                  return (
                    <section
                      key={kind}
                      aria-labelledby={id + '-label'}
                      className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border/70 bg-card/90 p-4 shadow-2xs transition-colors focus-within:border-primary/40 sm:p-5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/[0.07] text-primary">
                            <SourceIcon className="size-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <label id={id + '-label'} htmlFor={id} className="block text-sm font-semibold text-foreground">
                              {label}
                            </label>
                            <p id={id + '-help'} className="text-xs text-muted-foreground">{description}</p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {content.trim() ? (
                            <span className="inline-flex items-center rounded-full border border-success/25 bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success">
                              Đã nhập
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">Tùy chọn</span>
                          )}
                          {!!content && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 rounded-lg px-2 text-xs text-muted-foreground hover:text-destructive"
                              aria-label={'Xóa nội dung ' + kind}
                              onClick={() => changeSource(kind, '')}
                              disabled={!!busy}
                            >
                              Xóa
                            </Button>
                          )}
                        </div>
                      </div>

                      <Textarea
                        id={id}
                        data-testid={id}
                        value={content}
                        aria-describedby={id + '-help'}
                        rows={8}
                        maxLength={MAX_SOURCE_CODEPOINTS}
                        placeholder={kind === 'CV' ? 'Dán nội dung CV, dự án hoặc kỹ năng hiện có…' : 'Dán yêu cầu vị trí, công nghệ hoặc mô tả công việc…'}
                        onChange={(event) => changeSource(kind, event.target.value)}
                        disabled={!!busy}
                        className="min-h-40 resize-y rounded-xl border-border/70 bg-background/85 text-sm leading-relaxed"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-xl border border-border/80 bg-background px-3 py-1.5 text-xs font-medium text-foreground shadow-2xs transition-colors hover:border-primary/35 hover:bg-primary/[0.04] focus-within:ring-2 focus-within:ring-ring">
                          <Upload aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
                          <span>{pdfNames[kind] ? 'Thay tệp PDF' : 'Tải tệp PDF'}</span>
                          <input
                            className="sr-only"
                            type="file"
                            accept="application/pdf,.pdf"
                            disabled={!!busy}
                            data-testid={'career-upload-' + kind.toLowerCase()}
                            aria-label={'Chọn tệp ' + kind + ' dạng PDF'}
                            onChange={(event) => { const file = event.target.files?.[0]; if (file) readPdf(file, kind); event.currentTarget.value = ''; }}
                          />
                        </label>
                        <p className="min-w-0 truncate text-[11px] text-muted-foreground">
                          {pdfNames[kind] ?? 'PDF văn bản · tối đa 5 MiB, 20 trang'}
                        </p>
                      </div>

                      {kind === 'JD' && (
                        <details className="mt-auto rounded-xl border border-border/60 bg-muted/25 px-3 py-2">
                          <summary className="flex w-fit cursor-pointer items-center gap-1.5 rounded-sm text-xs font-medium text-primary focus-visible:outline-2">
                            <Link2 className="size-3.5" aria-hidden="true" />
                            <span>Nạp từ liên kết JD công khai</span>
                          </summary>
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <Input
                              type="url"
                              value={url}
                              onChange={(event) => setUrl(event.target.value)}
                              placeholder="https://…"
                              aria-label="Liên kết JD"
                              className="h-9 min-w-0 flex-1 basis-40 rounded-lg bg-card text-sm"
                              disabled={!!busy}
                            />
                            <Button type="button" size="sm" variant="outline" className="h-9 rounded-lg" onClick={importJobDescription} disabled={!url.trim() || !!busy}>
                              Nạp JD
                            </Button>
                          </div>
                        </details>
                      )}
                    </section>
                  );
                })}
              </div>

              <div className="space-y-3.5 rounded-2xl border border-border/70 bg-card/90 p-4 shadow-2xs sm:p-5">
                <fieldset className="space-y-2.5" disabled={!!busy}>
                  <legend className="text-sm font-semibold text-foreground">Chọn phương thức</legend>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <label className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 text-sm transition-colors',
                      generationMode === 'STANDARD' ? 'border-primary/45 bg-primary/[0.05]' : 'border-border/70 bg-background/70 hover:border-primary/25')}>
                      <input type="radio" name="career-generation-mode" className="mt-0.5 accent-primary" checked={generationMode === 'STANDARD'}
                      onChange={() => { setGenerationMode('STANDARD'); setApprovedAiConsent(null); analysisCommandRef.current = null; }} />
                      <span className="min-w-0">
                        <span className="block font-semibold text-foreground">Phân tích tiêu chuẩn</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">NexEdu nhận diện kỹ năng từ từ khóa và Catalog.</span>
                      </span>
                    </label>
                    <label className={cn('flex items-start gap-2.5 rounded-xl border p-3.5 text-sm transition-colors',
                      generationMode === 'AI' ? 'border-primary/45 bg-primary/[0.05]' : 'border-border/70 bg-background/70 hover:border-primary/25',
                      !aiConsentAvailable && 'cursor-not-allowed opacity-60')}>
                      <input type="radio" name="career-generation-mode" className="mt-0.5 accent-primary" checked={generationMode === 'AI'} disabled={!aiConsentAvailable}
                        onChange={() => { setGenerationMode('AI'); analysisCommandRef.current = null; }} />
                      <span className="min-w-0">
                        <span className="block font-semibold text-foreground">Phân tích bằng AI</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">AI hỗ trợ hiểu ngữ cảnh, nhận diện kỹ năng và gợi ý cách tổ chức lộ trình.</span>
                      </span>
                    </label>
                  </div>
                </fieldset>

                {careerCheckFailed && sources.length > 0 && !aiConsentAvailable && (
                  <Alert variant="warning" role="status">
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                      <span>Chưa kiểm tra được tính năng AI. Bạn vẫn có thể dùng phân tích tiêu chuẩn.</span>
                      <Button type="button" size="sm" variant="outline" onClick={() => setCareerCapsRetry((current) => current + 1)}>
                        Kiểm tra lại
                      </Button>
                    </AlertDescription>
                  </Alert>
                )}

                {generationMode === 'AI' && sources.length > 0 && aiConsentAvailable && aiConsentBinding && analysisDisclosure && generationDisclosure && (
                  <div className="space-y-2 rounded-xl border border-primary/25 bg-primary/[0.04] p-3.5 text-sm">
                    <label className="flex cursor-pointer items-start gap-3">
                      <Checkbox
                        data-testid="career-ai-consent"
                        checked={useAi}
                        disabled={!!busy}
                        onChange={(event) => {
                          analysisCommandRef.current = null;
                          if (event.currentTarget.checked) {
                            setApprovedAiConsent({
                              binding: aiConsentBinding,
                              ...(analysisDisclosure.backup && careerProvider ? { analysisBackupConsent: careerBackupConsentGrant(careerProvider) } : {}),
                              ...(generationDisclosure.backup && generationProvider ? { generationBackupConsent: careerBackupConsentGrant(generationProvider) } : {}),
                            });
                          } else {
                            setApprovedAiConsent(null);
                          }
                        }}
                        aria-label="Đồng ý gửi nội dung tới đối tác AI"
                        className="mt-0.5 shrink-0"
                      />
                      <span className="flex-1 leading-snug text-foreground">
                        <Sparkles className="mr-1.5 inline size-4 align-text-bottom text-primary" aria-hidden="true" />
                        Tôi đồng ý gửi nội dung CV/JD (đã ẩn thông tin liên hệ) tới đối tác AI của NexEdu để phân tích kỹ năng và gợi ý lộ trình.
                      </span>
                    </label>
                    <details className="pl-7 text-xs">
                      <summary className="w-fit cursor-pointer font-medium text-primary">Xem chi tiết xử lý và văn bản sau khi ẩn thông tin</summary>
                      <div className="mt-2 space-y-2 rounded-lg border border-border/70 bg-background/85 p-3 leading-relaxed text-muted-foreground">
                        <p>{analysisDisclosure.primary}</p>
                        {analysisDisclosure.backup && <p>{analysisDisclosure.backup}</p>}
                        <p>{generationDisclosure.primary}</p>
                        {generationDisclosure.backup && <p>{generationDisclosure.backup}</p>}
                        <div className="border-t border-border/50 pt-2">
                          {sources.filter((source) => source.text.trim()).map((source) => (
                            <div key={source.kind} className="mt-1.5 first:mt-0">
                              <p className="font-medium text-foreground">{source.kind === 'CV' ? 'CV' : source.kind === 'JD' ? 'Mô tả công việc' : 'Mục tiêu học tập'}</p>
                              <pre className="mt-0.5 max-h-28 overflow-auto whitespace-pre-wrap break-words font-sans text-[11px] text-muted-foreground">{redactCareerText(source.text)}</pre>
                            </div>
                          ))}
                        </div>
                      </div>
                    </details>
                  </div>
                )}

                {generationMode === 'AI' && !aiConsentAvailable && (
                  <Alert variant="warning" role="status">
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                      <span>Chưa thể xác nhận đầy đủ điều khoản xử lý AI cho cả hai bước. Hãy dùng phương thức tiêu chuẩn hoặc kiểm tra lại sau.</span>
                      <Button type="button" size="sm" variant="outline" onClick={() => setCareerCapsRetry((current) => current + 1)}>Kiểm tra lại</Button>
                    </AlertDescription>
                  </Alert>
                )}

                <div className={cn('flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between', sources.length > 0 && 'border-t border-border/60 pt-3.5')}>
                  {requirements.length > 0 && <Button
                    type="button"
                    variant="ghost"
                    className="rounded-xl text-muted-foreground hover:text-foreground"
                    onClick={() => { setStep('skills'); setTitle(title || careerRoadmapDefaultTitle(sources, { roleHints, inferredRole, selectedSkills: selectedCareerSkills(requirements, catalogRefs) })); setMessage(''); }}
                    disabled={!!busy}
                  >Tiếp tục rà soát kỹ năng</Button>}
                  {inputProgress ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <span role="status" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="size-4 motion-safe:animate-spin text-primary" aria-hidden="true" />{inputProgress}
                      </span>
                      <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setConfirmation('cancel')}>Hủy tác vụ</Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      data-testid="career-analyze"
                      className="rounded-xl"
                      onClick={() => analyze()}
                      disabled={careerMaintenance || !sources.length || !!busy || (generationMode === 'AI' && !useAi)}
                    >
                      Phân tích và rà soát kỹ năng <ArrowRight aria-hidden="true" data-icon="inline-end" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 'skills' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 ref={stepHeading} tabIndex={-1} className="text-lg font-bold tracking-tight text-foreground focus:outline-none sm:text-xl">
                    Rà soát kỹ năng
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Chọn, đổi tên hoặc bổ sung các kỹ năng bạn muốn đưa vào lộ trình học.
                  </p>
                </div>
                {(providerStatus || inferredRole || roleHints.length > 0 || stageSuggestions.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {providerStatus && (
                      <Badge variant={providerStatus === 'USED' ? 'default' : 'secondary'} className="rounded-full text-[11px]">
                        {providerStatus === 'USED' ? 'Phân tích thông minh bằng AI' : 'Phân tích tiêu chuẩn'}
                      </Badge>
                    )}
                    {(inferredRole || roleHints[0]) && (
                      <Badge variant="outline" className="rounded-full border-primary/30 bg-primary/5 text-[11px] text-primary">
                        Định hướng: {(inferredRole ?? roleHints[0])!.title}
                      </Badge>
                    )}
                    {stageSuggestions.length > 0 && (
                      <Badge variant="outline" className="rounded-full text-[11px] text-muted-foreground">
                        Gợi ý chia {stageSuggestions.length} giai đoạn học
                      </Badge>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-5 rounded-2xl border border-border/70 bg-card/90 p-4 shadow-2xs sm:p-5">
                <PersonalCareerSkillReview
                  skills={reviewedSkills}
                  analysis={analysis}
                  dataset={catalogAvailable ? dataset : null}
                  busy={!!busy}
                  priorities={priorityOverrides}
                  evidenceText={requirementContext}
                  onSelect={setIncluded}
                  onBulkSelect={setAllIncluded}
                  onIntent={updateSkillIntent}
                  preferences={preferences}
                  experience={experience}
                  onExperience={handleSkillExperience}
                  catalogRefs={catalogRefs}
                  onItems={handleSkillItems}
                  onPriority={handleSkillPriority}
                  onRename={renameSkill}
                  onRemove={removeSkill}
                />

                {learningOrder.length > 1 && (
                  <label className="flex items-start gap-2.5 rounded-xl border border-border/60 bg-background/70 px-3.5 py-2.5 text-sm">
                    <Checkbox checked={acceptLearningOrder} disabled={!!busy} onChange={(event) => setAcceptLearningOrder(event.currentTarget.checked)} className="mt-0.5 shrink-0" />
                    <span>Tham khảo thứ tự AI gợi ý cho các kỹ năng cùng mức ưu tiên</span>
                  </label>
                )}

                {dataset && <PersonalCareerCatalogPicker dataset={dataset} disabled={!!busy} existingSkillKeys={existingSkillKeys} onAdd={addCatalogSkill} />}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4 text-sm">
                  <span className="text-muted-foreground">Phương thức đã chọn: <strong className="font-semibold text-foreground">{generationMode === 'AI' ? 'Phân tích bằng AI' : 'Phân tích tiêu chuẩn'}</strong></span>
                  {generationMode === 'AI' && !useAi && <span className="text-xs text-muted-foreground">Xác nhận thông tin xử lý ở bước trước để tiếp tục.</span>}
                </div>

                <div className="flex flex-col-reverse gap-2.5 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl"
                    data-testid="career-back-to-inputs"
                    disabled={!!busy}
                    onClick={() => { setStep('inputs'); setMessage(''); }}
                  >
                    <ArrowLeft aria-hidden="true" data-icon="inline-start" /> Quay lại CV/JD
                  </Button>
                  <Button
                    type="button"
                    className="rounded-xl"
                    data-testid="career-match"
                    onClick={() => createPreview()}
                    disabled={!selectedCount || !!busy || !!pendingCareerCreate || generationMode === 'AI' && (careerMaintenance || !useAi)}
                    loading={busy === 'preview'}
                  >
                    Xem lộ trình đề xuất <ArrowRight aria-hidden="true" data-icon="inline-end" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {step === 'preview' && (
            <div className="flex flex-col gap-5">
              <section aria-labelledby="career-recommendations-heading" className="rounded-2xl border border-border/70 bg-card/90 p-4 shadow-2xs sm:p-5">
                <h2 id="career-recommendations-heading" ref={stepHeading} tabIndex={-1} className="text-lg font-bold tracking-tight text-foreground focus:outline-none sm:text-xl">
                  Roadmap NexEdu phù hợp
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">Khám phá lộ trình chuẩn có nội dung cho các kỹ năng bạn đã chọn.</p>
                {rankingLoading ? (
                  <p role="status" className="mt-3 text-sm text-muted-foreground">Đang đối chiếu các lộ trình công khai…</p>
                ) : rankingFailed ? (
                  <p role="status" className="mt-3 text-sm text-muted-foreground">Chưa tải được gợi ý. Bạn vẫn có thể xem và lưu bản cá nhân.</p>
                ) : recommendations.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Chưa tìm thấy tuyến phù hợp.{' '}
                    <Link href="/roadmaps" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">Xem Catalog</Link>
                  </p>
                ) : (
                  <ul className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                    {recommendations.map((recommendation) => {
                      const roadmap = dataset?.roadmaps.find(({ id }) => id === recommendation.roadmapId);
                      const routeChoices = roadmap?.choiceSets.flatMap((choice) => {
                        const candidate = choice.candidates.find(({ id }) => id === recommendation.selectedChoices[choice.id]);
                        const label = candidate?.kind === 'ITEM' ? graphLabels[candidate.itemId]
                          : candidate?.kind === 'BRANCH' ? roadmap.branches.find(({ id }) => id === candidate.branchId)?.title : undefined;
                        return label ? [label] : [];
                      }) ?? [];
                      const coveragePercent = recommendation.contentCoveragePercent
                        ?? (recommendation.totalWeight > 0 ? Math.round((100 * recommendation.matchedWeight) / recommendation.totalWeight) : 0);
                      return (
                        <li key={recommendation.roadmapId} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border/70 bg-background/90 p-4 shadow-2xs transition-colors hover:border-primary/30">
                          <div>
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <h3 className="text-sm font-semibold break-words text-foreground">{recommendation.title}</h3>
                              {typeof recommendation.roleRelevanceScore === 'number' && (
                                <Badge variant="outline" className="rounded-full border-primary/30 bg-primary/5 text-[11px] font-medium text-primary">
                                  Phù hợp định hướng: {recommendation.roleRelevanceScore}%
                                </Badge>
                              )}
                            </div>
                            <div className="mt-2.5 space-y-1">
                              <div className="flex items-center justify-between text-xs tabular-nums">
                                <span className="text-muted-foreground">Độ phủ nhu cầu được đối chiếu</span>
                                <span className="font-semibold text-foreground">{recommendation.matchedWeight}/{recommendation.totalWeight} ({coveragePercent}%)</span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, Math.max(0, coveragePercent))}%` }} />
                              </div>
                            </div>
                            {recommendation.matchReasons && recommendation.matchReasons.length > 0 && (
                              <ul className="mt-2 space-y-0.5 text-xs text-success">
                                {recommendation.matchReasons.slice(0, 2).map((reason, idx) => <li key={idx}>• {reason}</li>)}
                              </ul>
                            )}
                            {recommendation.missingHighlights && recommendation.missingHighlights.length > 0 && (
                              <p className="mt-1.5 text-xs text-muted-foreground">Chưa nằm trong lộ trình này: {recommendation.missingHighlights.join(', ')}</p>
                            )}
                            {routeChoices.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Nhánh được tính điểm: {routeChoices.join(', ')}.</p>}
                          </div>
                          <details className="text-xs">
                            <summary className="w-fit cursor-pointer rounded-sm font-medium text-primary focus-visible:outline-2">Xem cách tính</summary>
                            <p className="mt-2 text-muted-foreground">Phạm vi điểm dùng các nhu cầu JD đã chọn còn khoảng trống trong CV (nếu có); nếu không còn khoảng trống thì dùng toàn bộ nhu cầu JD đã chọn. Cộng kỹ năng Học/Ôn bạn tự thêm. Với CV-only, tính trên yêu cầu CV đã chọn cùng kỹ năng Học/Ôn tự thêm. Các lựa chọn OR nằm chung một nhóm. MUST có trọng số 2, nhóm khác 1; khớp đủ nhận toàn điểm, khớp một phần nhận nửa điểm. Đây không phải số kỹ năng, số học liệu hay mức độ thành thạo.</p>
                            {typeof recommendation.roleRelevanceScore === 'number' && <p className="mt-1 text-muted-foreground">Điểm phù hợp định hướng là gợi ý theo nội dung đã duyệt, không phải xác suất được tuyển dụng.</p>}
                            {recommendation.limitedSearch && <p className="mt-1 text-muted-foreground">Điểm dựa trên các nhánh đã đối chiếu.</p>}
                            <ul className="mt-2 flex flex-col gap-2">
                              {recommendation.breakdown?.map((entry, index) => (
                                <li key={index}>
                                  <span className="font-medium text-foreground">{entry.labels.join(' hoặc ')} · {entry.points}/{entry.weight}</span>
                                  <span className="block text-muted-foreground">
                                    {entry.itemIds.length ? entry.itemIds.map((id) => graphLabels[id]).filter(Boolean).join(', ') || 'Có nội dung phù hợp'
                                      : entry.hasCatalogContent ? 'Có nội dung ở tuyến khác' : 'Catalog chưa có nội dung phù hợp'}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </details>
                          <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                            <Button asChild size="sm" variant="outline" className="rounded-lg">
                              <Link href={buildPersonalFollowHref(recommendation.roadmapId, roadmap?.choiceSets ?? [], recommendation.selectedChoices)}>
                                Chọn theo học
                              </Link>
                            </Button>
                            {recommendation.slug && (
                              <Link
                                href={'/roadmaps/' + encodeURIComponent(recommendation.slug)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-border/80 px-2.5 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-muted focus-visible:outline-2"
                              >
                                Mở lộ trình <ExternalLink aria-hidden="true" className="size-3.5" /><span className="sr-only"> (mở tab mới)</span>
                              </Link>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {preview?.skillComposition && editedDocument ? (
                <Card className="rounded-2xl border-border/70 bg-card/90 shadow-2xs">
                  <CardHeader>
                    <h2 className="text-lg font-bold tracking-tight sm:text-xl">Bản xem trước lộ trình cá nhân</h2>
                    <CardDescription>Đặt tên và sắp xếp các mục học trước khi lưu vào My Roadmaps.</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2">
                      <label htmlFor="career-roadmap-title" className="text-sm font-medium text-foreground">Tên My Roadmap</label>
                      <Input
                        id="career-roadmap-title"
                        data-testid="career-roadmap-title"
                        className="rounded-xl bg-background/90"
                        value={title}
                        maxLength={200}
                        disabled={!!busy || !!pendingCareerCreate}
                        onChange={(event) => { setTitle(event.target.value); setTitleCustomized(true); setTitleSuggestion(''); }}
                      />
                      {(inferredRole || roleHints.length > 0) && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {[...(inferredRole ? [inferredRole] : []), ...roleHints]
                            .filter((hint, idx, arr) => arr.findIndex((h) => h.title === hint.title && h.company === hint.company) === idx)
                            .sort((a, b) => Number(b.kind === 'JD') - Number(a.kind === 'JD'))
                            .map((hint) => {
            const label = careerRoadmapDefaultTitle(sources, {
              confirmedHint: hint, roleHints, inferredRole, selectedSkills: selectedCareerSkills(requirements, catalogRefs),
            });
                              return (
                                <Button
                                  key={`${hint.kind}-${hint.title}`}
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 rounded-full text-xs"
                                  disabled={!!busy || !!pendingCareerCreate}
                                  onClick={() => { setTitle(label); setTitleCustomized(true); }}
                                >
                                  Dùng tên “{label}”
                                </Button>
                              );
                            })}
                        </div>
                      )}
                    </div>

                    {outcomes.some((outcome) => outcome.status === 'UNSUPPORTED') && (
                      <Alert variant="warning" role="status" data-testid="career-preview-unsupported-summary">
                        <Info aria-hidden="true" />
                        <AlertTitle>Kỹ năng chưa được Catalog NexEdu hỗ trợ</AlertTitle>
                        <AlertDescription className="space-y-1.5">
                          <p>
                            {outcomes.filter((outcome) => outcome.itemIds.length > 0).length} kỹ năng đã có nội dung trong Catalog NexEdu;{' '}
                            {outcomes.filter((outcome) => outcome.status === 'UNSUPPORTED').length} kỹ năng chưa có lộ trình tương ứng và được giữ lại để bạn tự học hoặc bổ sung từ nguồn khác:
                          </p>
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {outcomes.filter((outcome) => outcome.status === 'UNSUPPORTED').map((outcome) => (
                              <Badge key={outcome.skillId} variant="outline" className="border-amber-400/70 bg-background text-xs font-medium text-amber-950">
                                {outcome.label}
                              </Badge>
                            ))}
                          </div>
                        </AlertDescription>
                      </Alert>
                    )}

                    <details className="rounded-xl border border-border/70 bg-background/80 px-4 py-3">
                      <summary className="w-fit cursor-pointer text-sm font-medium text-primary">Nội dung theo kỹ năng ({outcomes.length})</summary>
                      <ul className="mt-3 divide-y divide-border/60">
                        {outcomes.map((outcome) => (
                          <li key={outcome.skillId} data-testid={'career-skill-outcome-' + outcome.skillId} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
                            <div>
                              <strong>{outcome.label}</strong> <span className="text-muted-foreground">· {outcome.itemIds.length
                                ? `${outcome.itemIds.filter(id => editedDocument.placements.some(p => p.ref.kind === 'CANONICAL' && p.ref.itemId === id)).length}/${outcome.itemIds.length} mục đang giữ · ${previewRecipe?.careerDraft.itemPreferences?.[outcome.skillId] ? 'Theo chủ đề bạn chọn' : outcome.reason}`
                                : outcome.reason}</span>
                              {outcome.itemIds.length > 0 && (
                                <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                                  {outcome.itemIds.flatMap((itemId) => {
                                    const placement = editedDocument.placements.find(({ ref }) => ref.kind === 'CANONICAL' && ref.itemId === itemId);
                                    return placement && graphLabels[itemId] ? [<li key={itemId}><a className="text-primary underline" href={'#career-preview-' + placement.id}>{graphLabels[itemId]}</a></li>] : [];
                                  })}
                                </ul>
                              )}
                            </div>
                            {outcome.status === 'UNSUPPORTED' && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="rounded-lg"
                                disabled={!!busy}
                                onClick={() => { setSupportSkill(outcome.label); setPendingSupport(null); setShowSupportForm(true); }}
                              >
                                Yêu cầu bổ sung
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </details>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-foreground">Thứ tự học đề xuất</h3>
                      <div className="inline-flex rounded-xl border border-border/60 bg-muted/50 p-0.5" aria-label="Cách xem My Roadmap">
                        <Button
                          type="button"
                          size="sm"
                          variant={previewLayout === 'sections' ? 'secondary' : 'ghost'}
                          className="h-7 rounded-lg px-3 text-xs"
                          aria-pressed={previewLayout === 'sections'}
                          onClick={() => setPreviewLayout('sections')}
                        >
                          Theo phần
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={previewLayout === 'graph' ? 'secondary' : 'ghost'}
                          className="h-7 rounded-lg px-3 text-xs"
                          aria-pressed={previewLayout === 'graph'}
                          onClick={() => setPreviewLayout('graph')}
                        >
                          Sơ đồ
                        </Button>
                      </div>
                    </div>

                    <PersonalRoadmapGraph
                      preview
                      document={editedDocument}
                      labels={placementLabels}
                      savedPlacementIds={new Set()}
                      layout={previewLayout}
                      onOpen={setOpenPlacement}
                      selectedPlacementId={openPlacement}
                      onEdit={setOpenPlacement}
                      onMoveStep={busy || pendingCareerCreate ? undefined : (id, delta) => setEditedDocument((current) => current && movePersonalPlacement(current, id, delta))}
                      onReorder={busy || pendingCareerCreate ? undefined : (id, destination) => setEditedDocument((current) => current && reorderPersonalPlacement(current, id, destination))}
                      onRemove={busy || pendingCareerCreate ? undefined : (id) => setEditedDocument((current) => current && removePersonalPlacement(current, id))}
                    />

                    {activePlaceholder && selectedPlacement && (
                      <section aria-labelledby="career-placeholder-heading" className="rounded-xl border border-border/70 bg-background/85 p-4">
                        <h3 id="career-placeholder-heading" className="text-sm font-semibold">{activePlaceholder.title} · Chưa có nội dung</h3>
                        {topic && <div className="mt-2 text-sm">
                          <p>AI đề xuất ngoài danh mục (chưa kiểm duyệt) · {topic}</p>
                          <Button type="button" variant="outline" size="sm" disabled={!!busy || !!pendingCareerCreate || !!placeholderNotes[selectedPlacement.id]}
                            onClick={() => setPlaceholderNotes(current => ({ ...current, [selectedPlacement.id]: `AI đề xuất (chưa kiểm duyệt) · ${topic}` }))}>
                            Dùng làm ghi chú riêng
                          </Button>
                        </div>}
                        <label htmlFor="career-placeholder-note" className="mt-2 block text-xs font-medium text-muted-foreground">Ghi chú riêng</label>
                        <Textarea
                          id="career-placeholder-note"
                          className="mt-1 rounded-lg bg-card"
                          value={placeholderNotes[selectedPlacement.id] ?? ''}
                          rows={2}
                          maxLength={5000}
                          disabled={!!busy || !!pendingCareerCreate}
                          onChange={(event) => setPlaceholderNotes((current) => ({ ...current, [selectedPlacement.id]: event.target.value }))}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          className="mt-2 rounded-lg"
                          size="sm"
                          disabled={!!busy}
                          onClick={() => { setSupportSkill(activePlaceholder.title); setPendingSupport(null); setShowSupportForm(true); }}
                        >
                          Yêu cầu bổ sung
                        </Button>
                      </section>
                    )}

                    {selectedPlacement?.ref.kind === 'CANONICAL' && (
                      <p role="status" className="text-xs text-muted-foreground">
                        Đã chọn <strong className="font-medium text-foreground">{graphLabels[selectedPlacement.ref.itemId] ?? 'mục học'}</strong>. Dùng các nút trên sơ đồ để đổi thứ tự hoặc bỏ mục.
                      </p>
                    )}

                    {editedDocument.groups.length > 1 && (
                      <details className="rounded-xl border border-border/70 bg-background/80 px-4 py-3">
                        <summary className="w-fit cursor-pointer text-sm font-medium text-primary">Sắp xếp kỹ năng và phần học</summary>
                        <ul className="mt-2 divide-y divide-border/60">
                          {orderedRoadmapGroups(editedDocument.groups).map((group) => {
                            const siblings = editedDocument.groups.filter((entry) => entry.parentId === group.parentId).sort((a, b) => a.order - b.order);
                            const index = siblings.findIndex(({ id }) => id === group.id);
                            return (
                              <li key={group.id} className={'flex items-center justify-between gap-2 py-1.5 text-sm ' + (group.parentId ? 'pl-4' : 'font-medium')}>
                                <span className="min-w-0 break-words">{group.title}</span>
                                <div className="flex shrink-0 gap-1">
                                  <Button type="button" size="icon-sm" variant="ghost" aria-label={'Đưa ' + group.title + ' lên'} disabled={!!busy || !!pendingCareerCreate || index <= 0}
                                    onClick={() => setEditedDocument((current) => current && movePersonalGroup(current, group.id, -1))}><ArrowUp aria-hidden="true" /></Button>
                                  <Button type="button" size="icon-sm" variant="ghost" aria-label={'Đưa ' + group.title + ' xuống'} disabled={!!busy || !!pendingCareerCreate || index >= siblings.length - 1}
                                    onClick={() => setEditedDocument((current) => current && movePersonalGroup(current, group.id, 1))}><ArrowDown aria-hidden="true" /></Button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </details>
                    )}

                    {showSupportForm && (
                      <section aria-labelledby="career-support-title" className="rounded-xl border border-border/70 bg-background/85 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 id="career-support-title" className="text-sm font-semibold">Yêu cầu NexEdu bổ sung nội dung</h3>
                            <p className="text-xs text-muted-foreground">Yêu cầu chỉ gửi tên kỹ năng bạn duyệt.</p>
                          </div>
                          <Button type="button" variant="ghost" size="icon" aria-label="Đóng yêu cầu" onClick={() => setShowSupportForm(false)}><X aria-hidden="true" /></Button>
                        </div>
                        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                          <Input value={supportSkill} maxLength={120} className="rounded-lg bg-card" onChange={(event) => { setSupportSkill(event.target.value); setPendingSupport(null); }} aria-label="Kỹ năng cần bổ sung" disabled={busy === 'support'} />
                          <Button type="button" className="rounded-lg" onClick={() => setConfirmation('support')} disabled={!supportSkill.trim() || !!busy}>
                            {busy === 'support' ? 'Đang gửi…' : 'Gửi yêu cầu'}
                          </Button>
                        </div>
                      </section>
                    )}

                    {showSupportRequests && (
                      <section aria-label="Các yêu cầu bổ sung đã gửi" className="rounded-xl border border-border/70 bg-background/80 p-3.5">
                        <h3 className="text-sm font-semibold">Yêu cầu bổ sung đã gửi</h3>
                        {supportRequests.length ? (
                          <ul className="mt-2 flex flex-col gap-2">
                            {supportRequests.map((request) => (
                              <li key={request.id} className="flex items-center justify-between gap-3 text-sm">
                                <span>{request.label}</span>
                                <Badge variant="outline">{Object.hasOwn(SUPPORT_STATUS, request.status) ? SUPPORT_STATUS[request.status] : 'Chưa có cập nhật'}</Badge>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-sm text-muted-foreground">Chưa có yêu cầu nào.</p>
                        )}
                      </section>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <Card className="rounded-2xl border-border/70 bg-card/90 shadow-2xs">
                  <CardHeader>
                    <h2 className="text-lg font-bold sm:text-xl">Bản xem trước lộ trình cá nhân</h2>
                    {busy === 'preview' && <CardDescription role="status">Đang đối chiếu nội dung cho bản cá nhân…</CardDescription>}
                  </CardHeader>
                  {!busy && (
                    <CardContent className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" className="rounded-xl" onClick={() => { cancelInputWork(); setStep('skills'); setMessage(''); }}>Quay lại kỹ năng</Button>
                      <Button type="button" className="rounded-xl" onClick={() => createPreview()}>Thử lại bản xem trước</Button>
                    </CardContent>
                  )}
                </Card>
              )}

              {preview?.skillComposition && editedDocument && (
                <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-sm backdrop-blur supports-[backdrop-filter]:bg-card/90 sm:px-5">
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl"
                    data-testid="career-back-to-skills"
                    disabled={!!busy || !!pendingCareerCreate}
                    onClick={() => { cancelInputWork(); setStep('skills'); setMessage(''); }}
                  >
                    <ArrowLeft aria-hidden="true" data-icon="inline-start" /> Quay lại kỹ năng
                  </Button>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="ghost" className="rounded-xl" onClick={loadSupportRequests} disabled={!!busy}>Yêu cầu của tôi</Button>
                    {previewDirty ? (
                      <Button
                        type="button"
                        className="rounded-xl"
                        data-testid="career-refresh-preview"
                        onClick={() => createPreview(true)}
                        loading={busy === 'preview'}
                        disabled={!!busy || !!pendingCareerCreate || !title.trim()}
                      >
                        Cập nhật bản xem trước
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        className="rounded-xl"
                        data-testid="career-create-my-roadmap"
                        onClick={() => setConfirmation('save')}
                        loading={busy === 'create'}
                        disabled={!editedDocument.placements.length || !!busy || !!pendingCareerCreate || !title.trim()}
                      >
                        Lưu My Roadmap
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </AiWorkspaceFrame>
  );
}
