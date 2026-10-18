'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Cpu,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  GraduationCap,
  HelpCircle,
  Info,
  Layers,
  Link2,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Terminal,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { careerCatalogFingerprint } from '@lms/types';
import type {
  CareerAnalysisResult,
  CareerCapabilities,
  CareerConfirmedMapping,
  CareerMatchResult,
  CareerRequirement,
  CareerRequirementMapping,
  CareerRoadmapRecommendation,
  CareerSourceText,
  PersonalRoadmapCommandAck,
  PersonalRoadmapPreview,
  Roadmap,
  RoadmapDataset,
  RoadmapGroup,
  RoadmapPlacement,
  SkillSupportRequestInput,
  SkillSupportRequestView,
} from '@lms/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { cn } from '@/lib/utils';
import { personalApi, newPersonalCommandId } from './personal-client';
import { usePersonalActorId, usePersonalDraft } from './personal-draft-provider';
import { hasUnresolvedPersonalDraft, type PersonalPendingCommand } from './personal-draft-state';
import {
  acceptedCareerReviewSources,
  activeCareerMappingOverrides,
  appendBoundedCareerSourceText,
  buildCareerCompositionPreview,
  buildCareerCreateComposition,
  buildSkillSupportCommand,
  careerMatchState,
  careerProviderConsent,
  careerRecommendationSelection,
  careerRequirementImportance,
  careerUnmetSkills,
  hasCareerRequirementLabel,
  updateCareerMappingOverride,
  updateCareerReviewSource,
  type CareerReview,
} from './personal-career-draft';
import { getTechTheme, type TechDomain } from '../roadmap-tech-theme';
import { orderedRoadmapGroups } from '../roadmap-group-order';

type CareerSourceKind = CareerSourceText['kind'];
type CareerMapping = CareerRequirementMapping;
type CareerRecommendation = CareerRoadmapRecommendation;
type CareerProvider = CareerCapabilities['provider'];
type CareerAnalysis = CareerAnalysisResult;
type SupportRequest = SkillSupportRequestView;
type Source = CareerSourceText;

export const careerRecommendationPercent = (recommendation: Pick<CareerRecommendation, 'matchedWeight' | 'totalWeight'>) =>
  Math.min(100, Math.round(recommendation.matchedWeight / Math.max(1, recommendation.totalWeight) * 100));

export function editCareerRequirement(requirement: CareerRequirement, change: Partial<CareerRequirement>): CareerRequirement {
  return {
    ...requirement, ...change,
    ...(change.label !== undefined && change.label !== requirement.label ? {
      sourceText: change.label, start: 0, end: 0, origin: 'USER_ADDED' as const,
      ambiguityReason: undefined, scope: undefined, alternativeGroup: undefined,
    } : {}),
    ...(change.intent && change.intent !== 'UNDECIDED' ? { confirmed: true } : {}),
  };
}

export function filterRequirementsByDomain(requirements: CareerRequirement[], domainFilter: string): CareerRequirement[] {
  if (domainFilter === 'all') return requirements;
  return requirements.filter((req) => getTechTheme('', req.label).domain === domainFilter);
}

const SOURCE_FIELDS: { kind: CareerSourceKind; label: string; shortLabel: string; description: string }[] = [
  { kind: 'CV', label: 'CV / Hồ sơ kinh nghiệm', shortLabel: 'CV', description: 'Trích xuất những kỹ năng bạn đã tiếp cận hoặc có kinh nghiệm.' },
  { kind: 'JD', label: 'Mô tả công việc (JD)', shortLabel: 'JD', description: 'Yêu cầu tuyển dụng và kỹ năng bạn muốn đáp ứng.' },
  { kind: 'GOAL', label: 'Mục tiêu học tập', shortLabel: 'Mục tiêu', description: 'Công nghệ hoặc chủ đề bạn chủ động muốn nâng cao.' },
];

const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_PDF_PAGES = 20;
const PDF_TIMEOUT_MS = 10_000;
const MAX_SOURCE_CODEPOINTS = 30_000;
const MAX_SOURCE_BYTES = 96 * 1024;

const IMPORTANCE_LABELS: Record<string, string> = {
  REQUIRED: 'Cốt lõi',
  RECOMMENDED: 'Khuyến nghị',
  OPTIONAL: 'Mở rộng',
};

const SUGGESTED_SKILLS = [
  'TypeScript',
  'Docker',
  'PostgreSQL',
  'Redis',
  'Kubernetes',
  'React',
  'Node.js',
  'Go',
  'Git',
  'REST API',
];

const SUGGESTED_GOALS = [
  'Muốn học Backend chuyên sâu với Go, Docker và Microservices',
  'Muốn trở thành Fullstack Developer với Next.js, React và PostgreSQL',
  'Muốn học DevOps thực chiến với Docker, Kubernetes và CI/CD',
  'Muốn củng cố kiến trúc hệ thống, Database optimization và Redis caching',
];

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
    .replace(/(?<!\w)\+?\d[\d ().-]{7,}\d(?!\w)/g, (value) => (value.replace(/\D/g, '').length >= 9 ? '[phone]' : value));
}

export function buildUserRequirement(label: string, intent: 'LEARN' | 'REVIEW'): CareerRequirement {
  const normalized = label.trim();
  return {
    id: newPersonalCommandId(),
    label: normalized,
    sourceKind: 'GOAL',
    sourceText: normalized,
    start: 0,
    end: 0,
    priority: 'UNSPECIFIED',
    negated: false,
    statementType: 'GOAL',
    intent,
    confirmed: true,
    origin: 'USER_ADDED',
  };
}

export async function extractPdfText(
  file: File,
  signal: AbortSignal,
  initialTotal: { codepoints: number; bytes: number } = { codepoints: 0, bytes: 0 },
): Promise<string> {
  if (file.size > MAX_PDF_BYTES) throw new Error('PDF vượt quá giới hạn 5 MiB. Hãy chọn tệp nhỏ hơn hoặc dán nội dung.');
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') throw new Error('Chỉ hỗ trợ tệp PDF.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (signal.aborted) throw new DOMException('Đã hủy đọc PDF.', 'AbortError');
  if (String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') throw new Error('Tệp không có chữ ký PDF hợp lệ.');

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
        if (doc.numPages > MAX_PDF_PAGES) throw new Error('PDF vượt quá 20 trang. Hãy chọn bản ngắn hơn hoặc dán nội dung.');
        const chunks: string[] = [];
        let total = { ...initialTotal };
        for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
          if (signal.aborted) throw new DOMException('Đã hủy đọc PDF.', 'AbortError');
          const page = await doc.getPage(pageNumber);
          const content = await page.getTextContent();
          if (pageNumber > 1) total = appendBoundedCareerSourceText(chunks, '\n\n', total);
          let hasText = false;
          for (const item of content.items) {
            if (!('str' in item) || !item.str) continue;
            if (hasText) total = appendBoundedCareerSourceText(chunks, ' ', total);
            total = appendBoundedCareerSourceText(chunks, item.str, total);
            hasText = true;
          }
        }
        return chunks.join('');
      })(),
      timeoutError,
    ]);
    if (!text.trim()) throw new Error('Không tìm thấy văn bản trong PDF. Tệp scan cần OCR ngoài phạm vi này; hãy dán nội dung có thể chọn được.');
    return text;
  } catch (error) {
    if (signal.aborted) throw new DOMException('Đã hủy đọc PDF.', 'AbortError');
    if (error instanceof Error && /password|encrypted/i.test(error.message)) {
      throw new Error('PDF được bảo vệ bằng mật khẩu. Hãy bỏ bảo vệ hoặc dán nội dung.');
    }
    throw error;
  } finally {
    if (timeout) clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
    await task.destroy().catch(() => undefined);
  }
}

function sourceLabel(kind: CareerSourceKind) {
  return SOURCE_FIELDS.find((source) => source.kind === kind)?.label ?? kind;
}

function sourceText(sources: Source[], kind: CareerSourceKind) {
  return sources.find((source) => source.kind === kind)?.text ?? '';
}

export function installCareerSourceBeforeUnloadWarning(
  actorId: string | null,
  sources: Source[],
  allowNavigation: { current: boolean },
  target: EventTarget = window,
): () => void {
  if (!actorId || !sources.some((source) => source.text.trim())) return () => {};
  const warn = (event: Event) => {
    if (allowNavigation.current) return;
    event.preventDefault();
    (event as BeforeUnloadEvent).returnValue = '';
  };
  target.addEventListener('beforeunload', warn);
  return () => target.removeEventListener('beforeunload', warn);
}

export function setCareerRequirementsIntent(requirements: CareerRequirement[], intent: 'LEARN' | 'REVIEW'): CareerRequirement[] {
  return requirements.map((requirement) => (requirement.negated ? requirement : { ...requirement, intent, confirmed: true }));
}

export function autoClassifyCareerRequirements(requirements: CareerRequirement[]): CareerRequirement[] {
  return requirements.map((requirement) => {
    const evidenceState = (requirement as CareerRequirement & { evidenceState?: string }).evidenceState;
    if (requirement.negated || evidenceState === 'NOT_REQUIRED') return requirement;
    const intent = requirement.sourceKind === 'CV' && evidenceState === 'ASSERTED' ? 'REVIEW' : 'LEARN';
    return { ...requirement, intent, confirmed: true };
  });
}

export function careerSourceTabForKey(current: CareerSourceKind, key: string): CareerSourceKind | null {
  const tabs: CareerSourceKind[] = ['CV', 'JD', 'GOAL'];
  const currentIndex = tabs.indexOf(current);
  if (key === 'Home') return tabs[0];
  if (key === 'End') return tabs.at(-1)!;
  if (key === 'ArrowRight') return tabs[(currentIndex + 1) % tabs.length];
  if (key === 'ArrowLeft') return tabs[(currentIndex + tabs.length - 1) % tabs.length];
  return null;
}

export function PersonalRoadmapIntelligence(props: { dataset: RoadmapDataset | null }) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapIntelligencePage key={actorId ?? 'guest'} actorId={actorId} {...props} />;
}

function PersonalRoadmapIntelligencePage({ actorId, dataset }: { actorId: string | null; dataset: RoadmapDataset | null }) {
  const router = useRouter();
  const draft = usePersonalDraft();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const [sources, setSources] = useState<Source[]>([]);
  const [url, setUrl] = useState('');
  const [step, setStep] = useState<'inputs' | 'skills' | 'recommendations'>('inputs');
  const [activeInputTab, setActiveInputTab] = useState<'CV' | 'JD' | 'GOAL'>('CV');
  const [cvInputMethod, setCvInputMethod] = useState<'pdf' | 'paste'>('paste');
  const [jdInputMethod, setJdInputMethod] = useState<'paste' | 'pdf' | 'url'>('paste');
  const [pdfFileNames, setPdfFileNames] = useState<Record<'CV' | 'JD', string | null>>({ CV: null, JD: null });
  const [pdfReadingName, setPdfReadingName] = useState<string | null>(null);
  const [showExtractedText, setShowExtractedText] = useState<Record<'CV' | 'JD', boolean>>({ CV: false, JD: false });

  const [requirements, setRequirements] = useState<CareerRequirement[]>([]);
  const [mappings, setMappings] = useState<CareerMapping[]>([]);
  const [mappingOverrides, setMappingOverrides] = useState<CareerConfirmedMapping[]>([]);
  const [recommendations, setRecommendations] = useState<CareerRecommendation[]>([]);
  const [capabilities, setCapabilities] = useState<CareerProvider | null>(null);

  // AI Privacy Consent Review
  const [aiReview, setAiReview] = useState<CareerReview | null>(null);
  const aiPreview = aiReview?.sources ?? null;
  const consent = aiReview?.consent ?? false;

  // Skills Review UI state
  const [manualSkill, setManualSkill] = useState('');
  const [manualIntent, setManualIntent] = useState<'LEARN' | 'REVIEW'>('LEARN');
  const [skillDomainFilter, setSkillDomainFilter] = useState<string>('all');
  const [editingSkillId, setEditingSkillId] = useState<string | null>(null);

  // Recommendations preview modal state
  const [inspectRoadmapId, setInspectRoadmapId] = useState<string | null>(null);

  // Global state
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [supportRequests, setSupportRequests] = useState<SupportRequest[]>([]);
  const [showRequests, setShowRequests] = useState(false);
  const [showSupportForm, setShowSupportForm] = useState(false);
  const [supportSkill, setSupportSkill] = useState('');
  const [pendingSupport, setPendingSupport] = useState<SkillSupportRequestInput | null>(null);
  const [requiresRematch, setRequiresRematch] = useState(false);
  const [hasMatched, setHasMatched] = useState(false);

  const activeRef = useRef(true);
  const actorRef = useRef(actorId);
  const allowSourceNavigationRef = useRef(false);
  const inputVersion = useRef(0);
  const controllers = useRef(new Set<AbortController>());
  const inputControllers = useRef(new Set<AbortController>());
  const supportVersion = useRef(0);

  useEffect(() => installCareerSourceBeforeUnloadWarning(actorId, sources, allowSourceNavigationRef), [actorId, sources]);

  useEffect(() => {
    activeRef.current = true;
    actorRef.current = actorId;
    const activeControllers = controllers.current;
    const activeInputControllers = inputControllers.current;
    return () => {
      activeRef.current = false;
      activeControllers.forEach((controller) => controller.abort());
      activeControllers.clear();
      activeInputControllers.clear();
    };
  }, [actorId]);

  useEffect(() => {
    if (!actorId) return;
    const controller = new AbortController();
    controllers.current.add(controller);
    void personalApi<CareerCapabilities>('/api/roadmap-intelligence/capabilities', { signal: controller.signal }, actorId)
      .then((result) => {
        if (activeRef.current && actorRef.current === actorId && result.success) setCapabilities(result.data?.provider ?? null);
      })
      .finally(() => controllers.current.delete(controller));
  }, [actorId]);

  function invalidateInputRequests() {
    inputVersion.current += 1;
    inputControllers.current.forEach((controller) => {
      controller.abort();
      controllers.current.delete(controller);
    });
    inputControllers.current.clear();
    setBusy('');
  }

  function invalidateAnalysis(nextSources: Source[]) {
    invalidateInputRequests();
    setSources(nextSources);
    setRequirements([]);
    setMappings([]);
    setMappingOverrides([]);
    setRecommendations([]);
    setAiReview(null);
    setRequiresRematch(false);
    setHasMatched(false);
    setSkillDomainFilter('all');
    setMessage('');
  }

  function changeSource(kind: CareerSourceKind, text: string) {
    invalidateAnalysis([...sources.filter((source) => source.kind !== kind), { kind, text }]);
  }

  function removeSource(kind: CareerSourceKind) {
    if (kind === 'CV') setPdfFileNames((c) => ({ ...c, CV: null }));
    if (kind === 'JD') setPdfFileNames((c) => ({ ...c, JD: null }));
    changeSource(kind, '');
  }

  function readPdf(file: File, kind: 'CV' | 'JD') {
    const actor = actorId;
    const version = inputVersion.current;
    const controller = new AbortController();
    controllers.current.add(controller);
    inputControllers.current.add(controller);
    setBusy('pdf');
    setPdfReadingName(file.name);
    setMessage(`Đang đọc tệp ${file.name} trực tiếp trong trình duyệt...`);
    const stillCurrent = () => activeRef.current && actorRef.current === actor && inputVersion.current === version;
    const initialTotal = sources
      .filter((source) => source.kind !== kind)
      .reduce(
        (total, source) => ({
          codepoints: total.codepoints + [...source.text].length,
          bytes: total.bytes + new TextEncoder().encode(source.text).byteLength,
        }),
        { codepoints: 0, bytes: 0 },
      );
    void extractPdfText(file, controller.signal, initialTotal)
      .then((text) => {
        if (stillCurrent()) {
          setPdfFileNames((current) => ({ ...current, [kind]: file.name }));
          setPdfReadingName(null);
          setShowExtractedText((current) => ({ ...current, [kind]: true }));
          invalidateAnalysis([...sources.filter((source) => source.kind !== kind), { kind, text }]);
          setMessage(`Đã đọc xong ${file.name}. Bạn có thể xem hoặc chỉnh sửa văn bản trước khi phân tích.`);
        }
      })
      .catch((error) => {
        if (stillCurrent() && error instanceof Error && error.name !== 'AbortError') {
          setPdfReadingName(null);
          setMessage(`${file.name}: ${error.message}`);
        }
      })
      .finally(() => {
        controllers.current.delete(controller);
        inputControllers.current.delete(controller);
        if (stillCurrent()) {
          setPdfReadingName(null);
          setBusy('');
        }
      });
  }

  function cancelPdfRead() {
    invalidateInputRequests();
    setPdfReadingName(null);
    setMessage('Đã hủy đọc PDF. Nội dung trước đó vẫn được giữ nguyên.');
  }

  async function importUrl() {
    if (!actorId || !url.trim()) return;
    const actor = actorId;
    const version = inputVersion.current;
    const controller = new AbortController();
    controllers.current.add(controller);
    inputControllers.current.add(controller);
    setBusy('import');
    setMessage('');
    try {
      const result = await personalApi<{ source: Source }>(
        '/api/roadmap-intelligence/import-jd-url',
        { method: 'POST', body: JSON.stringify({ url: url.trim() }), signal: controller.signal },
        actor,
      );
      if (!activeRef.current || actorRef.current !== actor || inputVersion.current !== version) return;
      if (!result.success || !result.data?.source?.text) {
        setMessage('Không đọc được JD từ liên kết. Hãy kiểm tra lại URL hoặc dán nội dung văn bản.');
        return;
      }
      setUrl('');
      invalidateAnalysis([...sources.filter((source) => source.kind !== 'JD'), result.data.source]);
      setMessage('Đã nạp nội dung JD thành công. Hãy rà soát trước khi phân tích.');
    } catch {
      if (activeRef.current && actorRef.current === actor && inputVersion.current === version) {
        setMessage('Không thể truy cập liên kết JD. Hãy kiểm tra kết nối mạng hoặc dán nội dung trực tiếp.');
      }
    } finally {
      controllers.current.delete(controller);
      inputControllers.current.delete(controller);
      if (activeRef.current && actorRef.current === actor && inputVersion.current === version) setBusy('');
    }
  }

  async function analyze(input: Source[], useAi = false) {
    const validSources = input.filter((source) => source.text.trim());
    const validationError = validateCareerSources(validSources);
    if (!validSources.length) {
      setMessage('Vui lòng nhập hoặc tải ít nhất một nguồn (CV, JD hoặc Mục tiêu) trước khi phân tích.');
      return;
    }
    if (validationError) {
      setMessage(validationError);
      return;
    }
    if (!actorId) return;

    const actor = actorId;
    const version = inputVersion.current;
    const controller = new AbortController();
    controllers.current.add(controller);
    inputControllers.current.add(controller);
    setBusy(useAi ? 'ai' : 'analyze');
    setMessage('');
    setRecommendations([]);
    setMappings([]);
    setHasMatched(false);

    try {
      const result = await personalApi<CareerAnalysis>(
        '/api/roadmap-intelligence/analyze',
        {
          method: 'POST',
          body: JSON.stringify({
            sources: validSources,
            useAi,
            ...(useAi ? { consent: capabilities ? careerProviderConsent(capabilities) : undefined, commandId: newPersonalCommandId() } : {}),
          }),
          signal: controller.signal,
        },
        actor,
      );
      if (!activeRef.current || actorRef.current !== actor || inputVersion.current !== version) return;
      if (!result.success || !result.data) {
        setMessage(
          useAi
            ? 'Dịch vụ AI hiện không khả dụng. Bạn có thể sử dụng phân tích tiêu chuẩn hoặc tự thêm kỹ năng.'
            : `${result.message}. Dữ liệu đang được giữ an toàn trong trình duyệt.`,
        );
        return;
      }

      setRequirements(result.data.requirements);
      setMappings([]);
      setMappingOverrides([]);
      setRequiresRematch(false);
      setStep('skills');
      setSkillDomainFilter('all');

      if (result.data.requirements.length === 0) {
        if (result.data.provider.status === 'FALLBACK') {
          setMessage('Không trích xuất được kỹ năng từ văn bản. NexEdu đã chuyển sang bộ kỹ năng tiêu chuẩn nhưng chưa tìm thấy mục phù hợp. Bạn có thể chỉnh sửa nguồn hoặc thêm thủ công.');
        } else {
          setMessage('Chưa phát hiện kỹ năng nào từ nội dung đã cung cấp. Vui lòng bổ sung thêm chi tiết hoặc tự thêm kỹ năng thủ công.');
        }
      } else if (result.data.provider.status === 'FALLBACK') {
        setMessage('AI chưa trả được kết quả hợp lệ. NexEdu đã dùng bộ từ khóa; hãy rà soát và chọn kỹ năng cần học hoặc ôn tập.');
      } else {
        setMessage('Đã nhận diện các kỹ năng phù hợp. Vui lòng kiểm tra và xác nhận mục tiêu học tập của bạn.');
      }
    } finally {
      controllers.current.delete(controller);
      inputControllers.current.delete(controller);
      if (activeRef.current && actorRef.current === actor && inputVersion.current === version) setBusy('');
    }
  }

  function prepareAi() {
    const input = sources.filter((source) => source.text.trim()).map((source) => ({ ...source, text: redactCareerText(source.text) }));
    if (!input.length) {
      setMessage('Vui lòng nhập hoặc tải thông tin trước khi rà soát gửi AI.');
      return;
    }
    const validationError = validateCareerSources(input);
    if (validationError) {
      setMessage(validationError);
      return;
    }
    setAiReview({ sources: input, consent: false });
    setMessage('');
  }

  function confirmAi() {
    if (!aiReview || !capabilities?.configured || !capabilities.consentTermsAvailable) return;
    const reviewedSources = acceptedCareerReviewSources(aiReview);
    if (!reviewedSources) return;
    invalidateAnalysis(reviewedSources);
    void analyze(reviewedSources, true);
  }

  async function runMatch(nextRequirements = requirements) {
    const confirmed = nextRequirements.filter(
      (requirement) => requirement.confirmed && !requirement.negated && requirement.intent !== 'UNDECIDED' && requirement.label.trim(),
    );
    if (!confirmed.length) {
      setMessage('Hãy chọn ít nhất một kỹ năng để bắt đầu tìm kiếm lộ trình phù hợp.');
      return;
    }
    if (!actorId) return;

    const actor = actorId;
    const version = inputVersion.current;
    const controller = new AbortController();
    controllers.current.add(controller);
    inputControllers.current.add(controller);
    setBusy('match');
    setMessage('');
    setHasMatched(false);
    const allowed = new Set(confirmed.map((requirement) => requirement.id));

    try {
      const result = await personalApi<CareerMatchResult>(
        '/api/roadmap-intelligence/match',
        {
          method: 'POST',
          body: JSON.stringify({
            requirements: confirmed,
            mappings: activeCareerMappingOverrides(nextRequirements, mappingOverrides).filter((mapping) => allowed.has(mapping.requirementId)),
          }),
          signal: controller.signal,
        },
        actor,
      );
      if (!activeRef.current || actorRef.current !== actor || inputVersion.current !== version) return;
      if (!result.success || !result.data) {
        setMessage(result.message || 'Không thể ghép nối roadmap lúc này.');
        return;
      }
      const matchState = careerMatchState(result.data, mappingOverrides, { requirements: nextRequirements, mappings });
      setRequirements(matchState.requirements);
      setMappings(matchState.mappings);
      setMappingOverrides(matchState.mappingOverrides);
      setRecommendations(result.data.recommendations);
      setRequiresRematch(false);
      setHasMatched(true);
      setStep('recommendations');
      setMessage(
        result.data.recommendations.length
          ? `Đã tìm thấy ${result.data.recommendations.length} lộ trình phù hợp với kỹ năng của bạn.`
          : 'Chưa tìm thấy lộ trình công khai khớp hoàn toàn. Bạn có thể chọn lộ trình nền từ danh mục hoặc bổ sung kỹ năng.',
      );
    } finally {
      controllers.current.delete(controller);
      inputControllers.current.delete(controller);
      if (activeRef.current && actorRef.current === actor && inputVersion.current === version) setBusy('');
    }
  }

  function updateRequirement(id: string, change: Partial<CareerRequirement>) {
    invalidateInputRequests();
    setRequirements((current) =>
      current.map((requirement) =>
        requirement.id === id
          ? editCareerRequirement(requirement, change)
          : requirement,
      ),
    );
    if ('label' in change) {
      setMappings((current) => current.filter((mapping) => mapping.requirementId !== id));
      setMappingOverrides((current) => current.filter((mapping) => mapping.requirementId !== id));
    }
    setRecommendations([]);
    setRequiresRematch(true);
    setHasMatched(false);
  }

  function updateMapping(id: string, status: CareerMapping['status'], itemId: string, checked: boolean) {
    if (status === 'NEGATED') return;
    invalidateInputRequests();
    const defaultIds = status === 'EXACT' ? mappings.find(mapping => mapping.requirementId === id)?.itemIds ?? [] : [];
    setMappingOverrides((current) => updateCareerMappingOverride(current, id, status, itemId, checked, defaultIds));
    setRecommendations([]);
    setRequiresRematch(true);
    setHasMatched(false);
  }

  function setAllIntents(intent: 'LEARN' | 'REVIEW') {
    invalidateInputRequests();
    setRequirements((current) => setCareerRequirementsIntent(current, intent));
    setRecommendations([]);
    setRequiresRematch(true);
    setHasMatched(false);
  }

  function autoClassifyBySource() {
    invalidateInputRequests();
    setRequirements((current) => autoClassifyCareerRequirements(current));
    setRecommendations([]);
    setRequiresRematch(true);
    setHasMatched(false);
  }

  function addManualSkillWithLabel(label: string, intent: 'LEARN' | 'REVIEW' = manualIntent) {
    const trimmed = label.trim();
    if (!trimmed) return;
    if (hasCareerRequirementLabel(requirements, trimmed)) {
      setMessage(`Kỹ năng “${trimmed}” đã có trong danh sách.`);
      return;
    }
    invalidateInputRequests();
    setRequirements((current) => [...current, buildUserRequirement(trimmed, intent)]);
    setManualSkill('');
    setRecommendations([]);
    setRequiresRematch(true);
    setHasMatched(false);
  }

  async function createFromRecommendation(recommendation: CareerRecommendation) {
    if (!actorId || !dataset) {
      setMessage('Không tải được danh mục lộ trình. Vui lòng làm mới trang.');
      return;
    }
    const state = draft.state;
    if (state.actorId === actorId && hasUnresolvedPersonalDraft(state)) {
      setMessage('Bạn đang có một bản nháp chưa lưu trong My Roadmaps. Hãy hoàn tất hoặc hủy trước khi tạo mới.');
      return;
    }
    const sourceRoadmap = dataset.roadmaps.find((roadmap) => roadmap.id === recommendation.roadmapId);
    if (!sourceRoadmap) {
      setRecommendations([]);
      setRequiresRematch(true);
      setMessage('Lộ trình không còn tồn tại trong danh mục công khai.');
      return;
    }
    const version = inputVersion.current;
    try {
      const snapshotFingerprint = await careerCatalogFingerprint(dataset, recommendation.roadmapId, recommendation.expectedMapping.itemIds);
      if (!activeRef.current || actorRef.current !== actorId || inputVersion.current !== version) return;
      if (snapshotFingerprint !== recommendation.expectedMapping.fingerprint) {
        setRecommendations([]);
        setRequiresRematch(true);
        setMessage('Danh mục vừa được cập nhật. Vui lòng ghép lại kỹ năng trước khi tiếp tục.');
        return;
      }
    } catch {
      if (!activeRef.current || actorRef.current !== actorId || inputVersion.current !== version) return;
      setRecommendations([]);
      setRequiresRematch(true);
      setMessage('Không thể xác thực danh mục. Hãy làm mới trang.');
      return;
    }
    const { selectedChoices } = careerRecommendationSelection(recommendation);
    const controller = new AbortController();
    controllers.current.add(controller);
    inputControllers.current.add(controller);
    setBusy(`create:${recommendation.roadmapId}`);
    setMessage('');

    try {
      const preview = await personalApi<PersonalRoadmapPreview>(
        '/api/my-roadmaps/preview',
        { method: 'POST', body: JSON.stringify({ mode: 'CLONE', sourceRoadmapId: sourceRoadmap.id, selectedChoices }), signal: controller.signal },
        actorId,
      );
      if (!activeRef.current || actorRef.current !== actorId || inputVersion.current !== version) return;
      if (!preview.success || !preview.data) {
        if (preview.code === 409 && preview.message.startsWith('SOURCE_CHANGED:')) {
          setRecommendations([]);
          setRequiresRematch(true);
          setMessage('Nội dung lộ trình gốc đã thay đổi. Vui lòng ghép lại để cập nhật.');
        } else {
          setMessage(preview.message);
        }
        return;
      }
      const unmet = careerUnmetSkills(requirements, mappings, mappingOverrides);
      const compositionPreview = buildCareerCompositionPreview(recommendation, requirements, mappings, mappingOverrides, unmet);
      const composition = buildCareerCreateComposition(compositionPreview, newPersonalCommandId);
      const itemIds = composition.canonicalItems.map((item) => item.itemId).sort();
      const expectedMapping = { itemIds, fingerprint: await careerCatalogFingerprint(dataset, recommendation.roadmapId, itemIds) };
      const commandId = newPersonalCommandId();
      const body = {
        commandId,
        title: preview.data.title,
        mode: 'CLONE',
        sourceRoadmapId: preview.data.sourceRoadmapId,
        selectedChoices,
        sourceFingerprint: preview.data.sourceFingerprint,
        expectedMapping,
        composition,
      };
      const command: PersonalPendingCommand = { commandId, method: 'POST', path: '/api/my-roadmaps', body };
      if (!draft.setPendingCareerCreate({ actorId: actorId!, command })) {
        setMessage('Không thể lưu yêu cầu tạo trên thiết bị này. Hãy bật bộ nhớ trình duyệt rồi thử lại.');
        return;
      }
      inputControllers.current.delete(controller);
      await runCreate(command, actorId);
    } catch (error) {
      if (activeRef.current && actorRef.current === actorId) {
        setMessage(error instanceof Error ? error.message : 'Có lỗi xảy ra khi tạo lộ trình.');
      }
    } finally {
      controllers.current.delete(controller);
      inputControllers.current.delete(controller);
      if (activeRef.current && actorRef.current === actorId && inputVersion.current === version) setBusy('');
    }
  }

  async function runCreate(command: PersonalPendingCommand, actor: string) {
    const result = await personalApi<PersonalRoadmapCommandAck>(command.path, { method: command.method, body: JSON.stringify(command.body) }, actor);
    if (!activeRef.current || actorRef.current !== actor) return;
    if (result.success && result.data?.planId) {
      draft.setPendingCareerCreate(null, command.commandId);
      allowSourceNavigationRef.current = true;
      router.replace(`/my-roadmaps/${encodeURIComponent(result.data.planId)}?edit=1`);
    } else if (result.code === 409 && result.message.startsWith('MATCH_SOURCE_CHANGED:')) {
      draft.setPendingCareerCreate(null, command.commandId);
      setRecommendations([]);
      setRequiresRematch(true);
      setMessage('Danh mục kỹ năng đã thay đổi. Lựa chọn của bạn vẫn được giữ nguyên; hãy ghép lại.');
    } else if (result.code === 409 && result.message.startsWith('SOURCE_CHANGED:')) {
      draft.setPendingCareerCreate(null, command.commandId);
      setRecommendations([]);
      setRequiresRematch(true);
      setMessage('Roadmap đã thay đổi sau khi ghép. Hãy ghép lại trước khi tạo.');
    } else {
      setMessage(result.message);
      if (result.code >= 400 && result.code < 500) draft.setPendingCareerCreate(null, command.commandId);
    }
  }

  async function retryCreate() {
    const pendingCareerCreate = draft.pendingCareerCreate?.actorId === actorId ? draft.pendingCareerCreate : null;
    if (!actorId) return;
    if (!pendingCareerCreate) {
      setMessage('Không có dữ liệu khôi phục. Mở My Roadmaps để kiểm tra yêu cầu đang chờ.');
      return;
    }
    setBusy('create');
    await runCreate(pendingCareerCreate.command, actorId);
    setBusy('');
  }

  async function loadSupportRequests() {
    if (!actorId) return;
    const actor = actorId;
    const version = ++supportVersion.current;
    const result = await personalApi<SupportRequest[]>('/api/skill-support-requests', undefined, actorId);
    if (!activeRef.current || actorRef.current !== actor || supportVersion.current !== version) return;
    if (result.success && result.data) {
      setSupportRequests(result.data);
      setShowRequests(true);
    } else {
      setMessage(result.message);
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
    const result = await personalApi<SupportRequest>('/api/skill-support-requests', { method: 'POST', body: JSON.stringify(command) }, actor);
    if (!activeRef.current || actorRef.current !== actor || supportVersion.current !== version) return;
    setBusy('');
    if (result.success && result.data) {
      setPendingSupport(null);
      setSupportSkill('');
      setMessage('Đã gửi yêu cầu kỹ năng đến đội ngũ phát triển nội dung NexEdu.');
      setSupportRequests((current) => [result.data!, ...current.filter((item) => item.id !== result.data!.id)]);
      setShowRequests(true);
    } else {
      if (result.code >= 400 && result.code < 500) setPendingSupport(null);
      setMessage(result.message);
    }
  }

  const sourcesForAnalysis = useMemo(() => sources.filter((source) => source.text.trim()), [sources]);
  const pendingCareerCreate = draft.pendingCareerCreate?.actorId === actorId ? draft.pendingCareerCreate : null;

  // Domain groupings for Skill Review Step
  const skillDomains = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const req of requirements) {
      const theme = getTechTheme('', req.label);
      const existing = map.get(theme.domain);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(theme.domain, { label: theme.domainLabel, count: 1 });
      }
    }
    return Array.from(map.entries()).map(([domain, data]) => ({
      domain,
      label: data.label,
      count: data.count,
    }));
  }, [requirements]);

  const filteredRequirements = useMemo(() => {
    return filterRequirementsByDomain(requirements, skillDomainFilter);
  }, [requirements, skillDomainFilter]);

  // Skill statistics summary
  const skillStats = useMemo(() => {
    const total = requirements.length;
    const toLearn = requirements.filter((r) => r.confirmed && !r.negated && r.intent === 'LEARN').length;
    const toReview = requirements.filter((r) => r.confirmed && !r.negated && r.intent === 'REVIEW').length;
    const covered = requirements.filter((r) => {
      const mapping = mappings.find((m) => m.requirementId === r.id);
      return mapping && (mapping.status === 'EXACT' || mapping.status === 'PARTIAL');
    }).length;
    return { total, toLearn, toReview, covered };
  }, [requirements, mappings]);

  if (!hydrated || authLoading) {
    return (
      <PublicPageShell mainClassName="py-6">
        <PublicState variant="loading" title="Đang kiểm tra phiên đăng nhập" />
      </PublicPageShell>
    );
  }

  if (!actorId) {
    return (
      <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
        <PublicPageHeader
          title="Tạo My Roadmap từ CV hoặc JD"
          description="Khởi tạo lộ trình học tập cá nhân hóa từ kinh nghiệm sẵn có, yêu cầu tuyển dụng hoặc mục tiêu nghề nghiệp."
        />
        <PublicState
          variant="error"
          title="Yêu cầu đăng nhập"
          description="Vui lòng đăng nhập để phân tích hồ sơ và lưu lộ trình học tập riêng của bạn."
          action={
            <Button asChild>
              <Link href={`/login?returnTo=${encodeURIComponent('/my-roadmaps/intelligence')}`}>Đăng nhập ngay</Link>
            </Button>
          }
        />
      </PublicPageShell>
    );
  }

  const unmetSkills = careerUnmetSkills(requirements, mappings, mappingOverrides);

  // Stepper definition
  const steps = [
    { id: 'inputs', number: 1, title: 'Nguồn thông tin', subtitle: 'CV, JD hoặc Mục tiêu' },
    { id: 'skills', number: 2, title: 'Rà soát kỹ năng', subtitle: 'Phân loại & Xác nhận' },
    { id: 'recommendations', number: 3, title: 'Lộ trình gợi ý', subtitle: 'Lựa chọn & Hành trình' },
  ] as const;

  // Active roadmap for Visual Journey Inspector Modal
  const inspectedRoadmap = inspectRoadmapId ? dataset?.roadmaps.find((r) => r.id === inspectRoadmapId) : null;
  const inspectedRecommendation = inspectRoadmapId ? recommendations.find((r) => r.roadmapId === inspectRoadmapId) : null;

  return (
    <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-border/70">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-2">
            <Sparkles className="size-3.5" />
            <span>AI Career Roadmap Intelligence</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
            Tạo My Roadmap Cá Nhân Hóa
          </h1>
          <p className="mt-1 text-sm text-muted-foreground max-w-2xl">
            Tận dụng kỹ năng đã có từ CV hoặc phân tích mục tiêu từ JD để tìm lộ trình học tập phù hợp nhất trên NexEdu.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button asChild variant="outline" size="sm">
            <Link prefetch={false} href="/my-roadmaps">
              Quay lại My Roadmaps
            </Link>
          </Button>
        </div>
      </div>

      {/* Pending draft recovery alert */}
      {(!busy.startsWith('create:') && (draft.state.pendingCreate || pendingCareerCreate)) && (
        <Alert variant="warning">
          <AlertCircle className="size-4" />
          <AlertTitle>Yêu cầu tạo lộ trình chưa hoàn tất</AlertTitle>
          <AlertDescription>
            <p className="text-sm">
              {pendingCareerCreate
                ? 'Hệ thống đã lưu lại yêu cầu tạo trước đó. Nhấn thử lại để tiếp tục tiến trình.'
                : 'Có yêu cầu đang chờ xử lý trong My Roadmaps.'}
            </p>
            {pendingCareerCreate && (
              <Button type="button" size="sm" className="mt-2.5" disabled={busy === 'create'} onClick={() => void retryCreate()}>
                {busy === 'create' ? 'Đang thử lại…' : 'Thử lại cùng yêu cầu tạo'}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Stepper Progress Bar */}
      <nav aria-label="Tiến trình tạo My Roadmap" className="w-full">
        <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {steps.map((item) => {
            const isCurrent = item.id === step;
            const isCompleted =
              (item.id === 'inputs' && step !== 'inputs') ||
              (item.id === 'skills' && step === 'recommendations');
            const canNavigate =
              item.id === 'inputs' ||
              (item.id === 'skills' && (requirements.length > 0 || step === 'skills')) ||
              (item.id === 'recommendations' && (hasMatched || step === 'recommendations'));

            return (
              <li key={item.id} className="w-full">
                <button
                  type="button"
                  aria-current={isCurrent ? 'step' : undefined}
                  disabled={!canNavigate}
                  onClick={() => setStep(item.id)}
                  className={cn(
                    'group flex w-full items-center gap-3 p-3.5 rounded-xl border text-left transition-all duration-200',
                    isCurrent
                      ? 'border-primary bg-primary/5 shadow-xs ring-1 ring-primary/20'
                      : isCompleted
                      ? 'border-border bg-card hover:border-primary/40 hover:bg-muted/40 cursor-pointer'
                      : 'border-border/60 bg-card/60 opacity-60 cursor-not-allowed',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold transition-colors',
                      isCurrent
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : isCompleted
                        ? 'bg-emerald-500 text-white'
                        : 'border border-border bg-background text-muted-foreground',
                    )}
                  >
                    {isCompleted ? <Check className="size-4 stroke-[2.5]" /> : item.number}
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <span
                      className={cn(
                        'text-sm font-semibold truncate',
                        isCurrent ? 'text-primary' : 'text-foreground',
                      )}
                    >
                      {item.title}
                    </span>
                    <span className="text-xs text-muted-foreground truncate">{item.subtitle}</span>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Notification Banner */}
      {message && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-sm text-foreground animate-in fade-in-50 duration-200"
        >
          <Info className="size-4 shrink-0 text-primary" />
          <p className="flex-1">{message}</p>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 1: INPUT INFORMATION                                                 */}
      {/* ========================================================================= */}
      {step === 'inputs' && (
        <div className="flex flex-col gap-6">
          {/* Active Sources Summary Ribbon */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-border bg-card shadow-2xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mr-1">
                Nguồn đang nạp:
              </span>
              {sourcesForAnalysis.length === 0 ? (
                <span className="text-xs text-muted-foreground italic">Chưa có thông tin nào được nhập</span>
              ) : (
                sourcesForAnalysis.map((src) => (
                  <span
                    key={src.kind}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20"
                  >
                    <Check className="size-3" />
                    <span>{sourceLabel(src.kind)}</span>
                    <span className="text-primary/70">({src.text.trim().split(/\s+/).length} từ)</span>
                    <button
                      type="button"
                      onClick={() => removeSource(src.kind)}
                      className="ml-0.5 hover:text-destructive focus:outline-none"
                      title="Xóa nguồn này"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Có thể chỉ dùng 1 nguồn (CV, JD hoặc Mục tiêu), hoặc kết hợp cả 3.
            </p>
          </div>

          {/* Main Input Method Tabs */}
          <Card className="glass-panel border-border/80 shadow-xs">
            <CardHeader className="pb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg font-bold">Lựa chọn nguồn phân tích</CardTitle>
                  <CardDescription className="text-xs sm:text-sm mt-0.5">
                    Hệ thống sẽ bóc tách kỹ năng công nghệ để đối chiếu với danh mục lộ trình của NexEdu.
                  </CardDescription>
                </div>
              </div>

              {/* Source Tabs */}
              <div role="tablist" aria-label="Nguồn đầu vào" className="flex flex-wrap gap-2 mt-4 border-b border-border/70 pb-3">
                <button
                  type="button"
                  role="tab"
                  id="career-source-tab-CV"
                  aria-selected={activeInputTab === 'CV'}
                  aria-controls="career-source-panel-CV"
                  tabIndex={activeInputTab === 'CV' ? 0 : -1}
                  onClick={() => setActiveInputTab('CV')}
                  onKeyDown={(event) => {
                    const next = careerSourceTabForKey('CV', event.key);
                    if (!next) return;
                    event.preventDefault();
                    setActiveInputTab(next);
                    window.document.getElementById(`career-source-tab-${next}`)?.focus();
                  }}
                  className={cn(
                    'flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors',
                    activeInputTab === 'CV'
                      ? 'bg-primary text-primary-foreground shadow-2xs font-semibold'
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <FileText className="size-4" />
                  <span>CV / Hồ sơ kinh nghiệm</span>
                  {sourceText(sources, 'CV') && <span className="size-2 rounded-full bg-emerald-400" />}
                </button>
                <button
                  type="button"
                  role="tab"
                  id="career-source-tab-JD"
                  aria-selected={activeInputTab === 'JD'}
                  aria-controls="career-source-panel-JD"
                  tabIndex={activeInputTab === 'JD' ? 0 : -1}
                  onClick={() => setActiveInputTab('JD')}
                  onKeyDown={(event) => {
                    const next = careerSourceTabForKey('JD', event.key);
                    if (!next) return;
                    event.preventDefault();
                    setActiveInputTab(next);
                    window.document.getElementById(`career-source-tab-${next}`)?.focus();
                  }}
                  className={cn(
                    'flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors',
                    activeInputTab === 'JD'
                      ? 'bg-primary text-primary-foreground shadow-2xs font-semibold'
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <Briefcase className="size-4" />
                  <span>Mô tả công việc (JD)</span>
                  {sourceText(sources, 'JD') && <span className="size-2 rounded-full bg-emerald-400" />}
                </button>
                <button
                  type="button"
                  role="tab"
                  id="career-source-tab-GOAL"
                  aria-selected={activeInputTab === 'GOAL'}
                  aria-controls="career-source-panel-GOAL"
                  tabIndex={activeInputTab === 'GOAL' ? 0 : -1}
                  onClick={() => setActiveInputTab('GOAL')}
                  onKeyDown={(event) => {
                    const next = careerSourceTabForKey('GOAL', event.key);
                    if (!next) return;
                    event.preventDefault();
                    setActiveInputTab(next);
                    window.document.getElementById(`career-source-tab-${next}`)?.focus();
                  }}
                  className={cn(
                    'flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors',
                    activeInputTab === 'GOAL'
                      ? 'bg-primary text-primary-foreground shadow-2xs font-semibold'
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <Target className="size-4" />
                  <span>Mục tiêu học tập</span>
                  {sourceText(sources, 'GOAL') && <span className="size-2 rounded-full bg-emerald-400" />}
                </button>
              </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-6 pt-0">
              {/* TAB 1: CV INPUT */}
              <div
                id="career-source-panel-CV"
                role="tabpanel"
                aria-labelledby="career-source-tab-CV"
                tabIndex={0}
                hidden={activeInputTab !== 'CV'}
                className={cn('flex flex-col gap-4', activeInputTab !== 'CV' && 'hidden')}
              >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">CV hoặc Tóm tắt năng lực cá nhân</h3>
                      <p className="text-xs text-muted-foreground">
                        CV giúp hệ thống nhận biết các kỹ năng bạn đã tiếp cận để tiết kiệm thời gian học lại.
                      </p>
                    </div>
                    <div role="group" aria-label="Phương thức nhập CV" className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/30 p-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={cvInputMethod === 'pdf' ? 'default' : 'ghost'}
                        className="h-7 text-xs px-2.5"
                        onClick={() => setCvInputMethod('pdf')}
                      >
                        <Upload className="size-3 mr-1" /> Tải PDF
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={cvInputMethod === 'paste' ? 'default' : 'ghost'}
                        className="h-7 text-xs px-2.5"
                        onClick={() => setCvInputMethod('paste')}
                      >
                        <FileText className="size-3 mr-1" /> Dán văn bản
                      </Button>
                    </div>
                  </div>

                  {cvInputMethod === 'pdf' && (
                    <div className="flex flex-col gap-3">
                      <label
                        htmlFor="career-pdf-CV"
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          const file = event.dataTransfer.files[0];
                          if (file && !busy) readPdf(file, 'CV');
                        }}
                        className={cn(
                          'flex flex-col items-center justify-center p-6 sm:p-8 rounded-xl border-2 border-dashed transition-all cursor-pointer text-center',
                          pdfReadingName
                            ? 'border-primary bg-primary/5'
                            : pdfFileNames.CV
                            ? 'border-emerald-500/50 bg-emerald-50/30'
                            : 'border-border hover:border-primary/50 hover:bg-muted/30',
                        )}
                      >
                        <div className="size-12 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-3">
                          {pdfReadingName ? (
                            <Clock className="size-6 animate-spin" />
                          ) : pdfFileNames.CV ? (
                            <CheckCircle2 className="size-6 text-emerald-600" />
                          ) : (
                            <Upload className="size-6" />
                          )}
                        </div>
                        <span className="font-semibold text-sm text-foreground">
                          {pdfReadingName
                            ? `Đang đọc ${pdfReadingName}...`
                            : pdfFileNames.CV
                            ? `Đã nạp: ${pdfFileNames.CV}`
                            : 'Kéo thả tệp PDF CV vào đây hoặc bấm để chọn'}
                        </span>
                        <span className="text-xs text-muted-foreground mt-1 max-w-md">
                          Hỗ trợ tệp PDF có thể chọn văn bản (tối đa 5 MB, dưới 20 trang). Tệp gốc được đọc cục bộ trong trình duyệt, không tải lên server.
                        </span>
                        <input
                          id="career-pdf-CV"
                          type="file"
                          accept="application/pdf,.pdf"
                          aria-label="Chọn PDF CV"
                          className="sr-only"
                          disabled={!!busy}
                          onChange={(event) => {
                            const file = event.currentTarget.files?.[0];
                            event.currentTarget.value = '';
                            if (file) readPdf(file, 'CV');
                          }}
                        />
                      </label>

                      {pdfFileNames.CV && (
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-border bg-muted/20 text-xs">
                          <span className="text-muted-foreground font-medium truncate">
                            Đã đọc thành công {sourceText(sources, 'CV').length.toLocaleString()} ký tự từ {pdfFileNames.CV}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowExtractedText((c) => ({ ...c, CV: !c.CV }))}
                              className="text-primary hover:underline font-semibold"
                            >
                              {showExtractedText.CV ? 'Ẩn nội dung' : 'Xem/Sửa nội dung'}
                            </button>
                            <span className="text-border">|</span>
                            <button
                              type="button"
                              onClick={() => removeSource('CV')}
                              className="text-destructive hover:underline"
                            >
                              Xóa CV
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {(cvInputMethod === 'paste' || showExtractedText.CV || !!sourceText(sources, 'CV')) && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="career-source-CV" className="font-medium text-foreground">
                          Văn bản nội dung CV
                        </label>
                        <span className="text-muted-foreground font-mono">
                          {sourceText(sources, 'CV').length} / 30.000 ký tự
                        </span>
                      </div>
                      <Textarea
                        id="career-source-CV"
                        data-testid="career-source-text"
                        aria-describedby="career-source-help-CV"
                        className="min-h-32 resize-y font-normal text-sm"
                        maxLength={30_000}
                        value={sourceText(sources, 'CV')}
                        placeholder="Dán kỹ năng, kinh nghiệm dự án hoặc mô tả công việc gần đây của bạn... Ví dụ: 2 năm làm việc với React, Node.js, Express, PostgreSQL, REST API, Git..."
                        onChange={(event) => changeSource('CV', event.target.value)}
                      />
                      <p id="career-source-help-CV" className="text-xs text-muted-foreground">Chỉ nhập hoặc dán phần kỹ năng cần đối chiếu; giới hạn 30.000 ký tự và 96 KiB.</p>
                    </div>
                  )}
                </div>

              {/* TAB 2: JD INPUT */}
              <div
                id="career-source-panel-JD"
                role="tabpanel"
                aria-labelledby="career-source-tab-JD"
                tabIndex={0}
                hidden={activeInputTab !== 'JD'}
                className={cn('flex flex-col gap-4', activeInputTab !== 'JD' && 'hidden')}
              >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Mô tả công việc mục tiêu (Job Description)</h3>
                      <p className="text-xs text-muted-foreground">
                        Hệ thống sẽ bóc tách các yêu cầu chuyên môn từ nhà tuyển dụng để đề xuất lộ trình bao phủ.
                      </p>
                    </div>
                    <div role="group" aria-label="Phương thức nhập JD" className="flex items-center gap-1 rounded-lg border border-border bg-muted/30 p-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={jdInputMethod === 'paste' ? 'default' : 'ghost'}
                        className="h-7 text-xs px-2.5"
                        onClick={() => setJdInputMethod('paste')}
                      >
                        <FileText className="size-3 mr-1" /> Dán văn bản
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={jdInputMethod === 'pdf' ? 'default' : 'ghost'}
                        className="h-7 text-xs px-2.5"
                        onClick={() => setJdInputMethod('pdf')}
                      >
                        <Upload className="size-3 mr-1" /> Tải PDF
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={jdInputMethod === 'url' ? 'default' : 'ghost'}
                        className="h-7 text-xs px-2.5"
                        onClick={() => setJdInputMethod('url')}
                      >
                        <Link2 className="size-3 mr-1" /> Link URL
                      </Button>
                    </div>
                  </div>

                  {jdInputMethod === 'url' && (
                    <div className="flex flex-col gap-2 p-4 rounded-xl border border-border bg-muted/20">
                      <label htmlFor="jd-public-url" className="text-xs font-semibold text-foreground">
                        Nhập đường dẫn trang tuyển dụng công khai
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Input
                          id="jd-public-url"
                          aria-label="Đường dẫn JD công khai"
                          type="url"
                          inputMode="url"
                          placeholder="https://tuyendung.example.com/jobs/backend-engineer"
                          value={url}
                          onChange={(event) => setUrl(event.target.value)}
                          disabled={!!busy}
                          className="flex-1"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={!!busy || !url.trim()}
                          onClick={() => void importUrl()}
                          className="shrink-0"
                        >
                          <Link2 className="size-4 mr-1.5" />
                          {busy === 'import' ? 'Đang đọc...' : 'Đọc JD công khai'}
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Chỉ hỗ trợ trang web công khai không yêu cầu đăng nhập.
                      </p>
                    </div>
                  )}

                  {jdInputMethod === 'pdf' && (
                    <div className="flex flex-col gap-3">
                      <label
                        htmlFor="career-pdf-JD"
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          const file = event.dataTransfer.files[0];
                          if (file && !busy) readPdf(file, 'JD');
                        }}
                        className={cn(
                          'flex flex-col items-center justify-center p-6 sm:p-8 rounded-xl border-2 border-dashed transition-all cursor-pointer text-center',
                          pdfReadingName
                            ? 'border-primary bg-primary/5'
                            : pdfFileNames.JD
                            ? 'border-emerald-500/50 bg-emerald-50/30'
                            : 'border-border hover:border-primary/50 hover:bg-muted/30',
                        )}
                      >
                        <div className="size-12 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-3">
                          {pdfReadingName ? (
                            <Clock className="size-6 animate-spin" />
                          ) : pdfFileNames.JD ? (
                            <CheckCircle2 className="size-6 text-emerald-600" />
                          ) : (
                            <Upload className="size-6" />
                          )}
                        </div>
                        <span className="font-semibold text-sm text-foreground">
                          {pdfReadingName
                            ? `Đang đọc ${pdfReadingName}...`
                            : pdfFileNames.JD
                            ? `Đã nạp: ${pdfFileNames.JD}`
                            : 'Kéo thả tệp PDF JD vào đây hoặc bấm để chọn'}
                        </span>
                        <span className="text-xs text-muted-foreground mt-1 max-w-md">
                          Hỗ trợ tệp PDF có thể chọn văn bản (tối đa 5 MB, dưới 20 trang).
                        </span>
                        <input
                          id="career-pdf-JD"
                          type="file"
                          accept="application/pdf,.pdf"
                          aria-label="Chọn PDF JD"
                          className="sr-only"
                          disabled={!!busy}
                          onChange={(event) => {
                            const file = event.currentTarget.files?.[0];
                            event.currentTarget.value = '';
                            if (file) readPdf(file, 'JD');
                          }}
                        />
                      </label>

                      {pdfFileNames.JD && (
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-border bg-muted/20 text-xs">
                          <span className="text-muted-foreground font-medium truncate">
                            Đã đọc thành công {sourceText(sources, 'JD').length.toLocaleString()} ký tự từ {pdfFileNames.JD}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowExtractedText((c) => ({ ...c, JD: !c.JD }))}
                              className="text-primary hover:underline font-semibold"
                            >
                              {showExtractedText.JD ? 'Ẩn nội dung' : 'Xem/Sửa nội dung'}
                            </button>
                            <span className="text-border">|</span>
                            <button
                              type="button"
                              onClick={() => removeSource('JD')}
                              className="text-destructive hover:underline"
                            >
                              Xóa JD
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {(jdInputMethod === 'paste' || showExtractedText.JD || !!sourceText(sources, 'JD')) && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="career-source-JD" className="font-medium text-foreground">
                          Nội dung văn bản JD
                        </label>
                        <span className="text-muted-foreground font-mono">
                          {sourceText(sources, 'JD').length} / 30.000 ký tự
                        </span>
                      </div>
                      <Textarea
                        id="career-source-JD"
                        data-testid="career-source-text"
                        aria-describedby="career-source-help-JD"
                        className="min-h-32 resize-y font-normal text-sm"
                        maxLength={30_000}
                        value={sourceText(sources, 'JD')}
                        placeholder="Dán yêu cầu công việc, kỹ năng bắt buộc và mong muốn từ tin tuyển dụng... Ví dụ: Yêu cầu tối thiểu 1 năm kinh nghiệm Docker, Kubernetes, CI/CD pipeline, hiểu biết về microservices và message queue Kafka..."
                        onChange={(event) => changeSource('JD', event.target.value)}
                      />
                      <p id="career-source-help-JD" className="text-xs text-muted-foreground">Giới hạn nội dung là 30.000 ký tự và 96 KiB; URL chỉ được đọc sau khi bạn xác nhận.</p>
                    </div>
                  )}
                </div>

              {/* TAB 3: GOAL INPUT */}
              <div
                id="career-source-panel-GOAL"
                role="tabpanel"
                aria-labelledby="career-source-tab-GOAL"
                tabIndex={0}
                hidden={activeInputTab !== 'GOAL'}
                className={cn('flex flex-col gap-4', activeInputTab !== 'GOAL' && 'hidden')}
              >
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Mục tiêu học tập cá nhân</h3>
                    <p className="text-xs text-muted-foreground">
                      Không bắt buộc phải có CV hay JD nếu bạn đã xác định rõ các công nghệ hoặc chuyên môn mình muốn chinh phục.
                    </p>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="career-source-GOAL" className="text-xs font-medium text-foreground">
                      Mô tả mục tiêu của bạn
                    </label>
                    <Textarea
                      id="career-source-GOAL"
                      data-testid="career-source-text"
                      aria-describedby="career-source-help-GOAL"
                      className="min-h-28 resize-y font-normal text-sm"
                      maxLength={30_000}
                      value={sourceText(sources, 'GOAL')}
                      placeholder="Ví dụ: Tôi muốn học chuyên sâu về Docker, Kubernetes và triển khai hệ thống đám mây; đồng thời ôn tập lại kiến thức về Linux và mạng máy tính..."
                      onChange={(event) => changeSource('GOAL', event.target.value)}
                    />
                    <p id="career-source-help-GOAL" className="text-xs text-muted-foreground">Giới hạn nội dung là 30.000 ký tự và 96 KiB. Mục tiêu chỉ được dùng để gợi ý, không xác nhận năng lực.</p>
                  </div>

                  {/* Goal Suggestions */}
                  <div className="flex flex-col gap-2 pt-2">
                    <span className="text-xs font-semibold text-muted-foreground">Gợi ý mục tiêu phổ biến:</span>
                    <div className="flex flex-wrap gap-2">
                      {SUGGESTED_GOALS.map((goal, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            const current = sourceText(sources, 'GOAL');
                            const next = current ? `${current}\n${goal}` : goal;
                            changeSource('GOAL', next);
                          }}
                          className="px-2.5 py-1 rounded-lg text-xs bg-muted/60 hover:bg-muted text-foreground/80 hover:text-foreground text-left transition-colors border border-border/60"
                        >
                          + {goal}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

              {/* Validation Warning */}
              {validateCareerSources(sourcesForAnalysis) && (
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive flex items-center gap-2">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{validateCareerSources(sourcesForAnalysis)}</span>
                </div>
              )}

              {/* Analysis Choices Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-border/70">
                {/* Method 1: Standard Heuristic */}
                <div className="flex flex-col justify-between p-4 rounded-xl border border-border/80 bg-card hover:border-primary/40 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="size-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Zap className="size-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-sm text-foreground">Phân tích Tiêu chuẩn</h4>
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-muted/50">
                          Không gửi nhà cung cấp AI
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        Văn bản được gửi tới NexEdu để đối chiếu từ khóa. File PDF gốc chỉ được đọc trong trình duyệt; nội dung nguồn không lưu vào My Roadmap.
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Tốc độ tức thì</span>
                    <Button
                      type="button"
                      data-testid="career-analyze"
                      disabled={!!busy || !sourcesForAnalysis.length || !!validateCareerSources(sourcesForAnalysis)}
                      onClick={() => void analyze(sourcesForAnalysis)}
                    >
                      {busy === 'analyze' ? 'Đang phân tích...' : 'Phân tích Tiêu chuẩn'}
                      <ArrowRight className="size-4 ml-1" />
                    </Button>
                  </div>
                </div>

                {/* Method 2: AI-Powered */}
                <div className="flex flex-col justify-between p-4 rounded-xl border border-primary/30 bg-primary/5 hover:border-primary/60 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="size-10 rounded-xl bg-primary/20 text-primary flex items-center justify-center shrink-0 mt-0.5">
                      <Sparkles className="size-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-sm text-foreground">Phân tích Ngữ cảnh (AI)</h4>
                        <Badge variant="default" className="text-[10px] px-1.5 py-0">
                          Chuyên sâu
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        AI hỗ trợ trích xuất kỹ năng, đang thử nghiệm và có thể bỏ sót hoặc hiểu sai. Bạn cần rà soát kết quả; AI không đánh giá năng lực.
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-primary/20 flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                      {capabilities?.configured ? `Nhà cung cấp: ${capabilities.name}` : 'AI chưa cấu hình'}
                    </span>
                    <Button
                      type="button"
                      variant="default"
                      disabled={
                        !!busy ||
                        !capabilities?.configured ||
                        !capabilities.consentTermsAvailable ||
                        !sourcesForAnalysis.length
                      }
                      onClick={prepareAi}
                    >
                      <Sparkles className="size-4 mr-1" />
                      Rà soát nội dung gửi AI
                    </Button>
                  </div>
                </div>
              </div>

              {busy === 'pdf' && (
                <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/40 text-xs">
                  <span className="text-muted-foreground">Đang xử lý tệp PDF. Bạn có thể hủy nếu muốn dán văn bản.</span>
                  <Button type="button" variant="ghost" size="sm" onClick={cancelPdfRead}>
                    Hủy đọc PDF
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* AI Privacy Review Dialog */}
          {aiPreview && (
            <Dialog open={!!aiPreview} onOpenChange={(open) => !open && setAiReview(null)} contentClassName="max-w-2xl">
              <DialogContent className="max-h-[90vh] overflow-y-auto">
                <section aria-labelledby="career-ai-preview-title" className="contents">
                  <DialogHeader>
                    <div className="flex items-center gap-2 text-primary mb-1">
                      <ShieldCheck className="size-5" />
                      <span className="text-xs font-semibold uppercase tracking-wider">Bảo vệ quyền riêng tư</span>
                    </div>
                    <DialogTitle id="career-ai-preview-title">Rà soát nội dung trước khi gửi AI</DialogTitle>
                    <DialogDescription>
                      Email và số điện thoại đã được hệ thống tự động che ({capabilities?.name ?? 'AI Service'}). Vui lòng kiểm tra lại để đảm bảo không gửi thông tin bảo mật không cần thiết.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="flex flex-col gap-4 py-2">
                    <div className="p-3 rounded-lg bg-muted/40 border border-border text-xs text-muted-foreground space-y-1">
                      <p><strong>Mô hình phân tích:</strong> {capabilities?.model ?? 'Không rõ'} · <strong>Phiên bản điều khoản:</strong> {capabilities?.consentTermsVersion ?? 'Không rõ'}</p>
                      <p>{capabilities?.consentDisclosure}</p>
                    </div>

                    {aiPreview.map((source) => (
                      <div key={source.kind} className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-foreground">
                          {sourceLabel(source.kind)}
                        </label>
                        <Textarea
                          className="min-h-24 text-xs font-mono"
                          value={source.text}
                          onChange={(event) =>
                            setAiReview((current) => (current ? updateCareerReviewSource(current, source.kind, event.target.value) : current))
                          }
                        />
                      </div>
                    ))}

                    <div className="pt-2">
                      <Checkbox
                        checked={consent}
                        onChange={(event) =>
                          setAiReview((current) => (current ? { ...current, consent: event.target.checked } : current))
                        }
                        label="Tôi đồng ý gửi nội dung đã rà soát ở trên cho AI để phân tích kỹ năng."
                        description="Chỉ áp dụng cho một lượt phân tích này. Sửa đổi nội dung sẽ yêu cầu xác nhận lại."
                      />
                    </div>
                  </div>

                  <DialogFooter>
                    <Button type="button" variant="ghost" onClick={() => setAiReview(null)}>
                      Hủy rà soát AI
                    </Button>
                    <Button
                      type="button"
                      disabled={
                        !consent ||
                        !!busy ||
                        !capabilities?.configured ||
                        !capabilities.consentTermsAvailable ||
                        !sourcesForAnalysis.length ||
                        !!validateCareerSources(aiPreview)
                      }
                      onClick={confirmAi}
                    >
                      <Sparkles className="size-4 mr-1.5" />
                      {busy === 'ai' ? 'Đang gửi phân tích...' : 'Đồng ý và phân tích bằng AI'}
                    </Button>
                  </DialogFooter>
                </section>
              </DialogContent>
            </Dialog>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 2: SMART SKILL REVIEW                                                */}
      {/* ========================================================================= */}
      {step === 'skills' && (
        <div className="flex flex-col gap-6">
          {/* Header & Back navigation */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-border/70">
            <div>
              <h2 id="career-review-title" className="text-xl font-bold tracking-tight text-foreground">
                Rà soát & Phân loại kỹ năng
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Chọn kỹ năng bạn muốn <strong>Học mới</strong> hoặc <strong>Ôn tập</strong>, rồi rà soát nội dung NexEdu được ghép. Thông tin CV không tự xác nhận năng lực.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setStep('inputs')}>
              <ArrowLeft className="size-4 mr-1" /> Chỉnh sửa nguồn thông tin
            </Button>
          </div>

          {/* Stats KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border border-border bg-card">
              <span className="text-xs text-muted-foreground">Tổng kỹ năng nhận diện</span>
              <p className="text-2xl font-bold text-foreground mt-0.5">{skillStats.total}</p>
            </div>
            <div className="p-3.5 rounded-xl border border-primary/20 bg-primary/5">
              <span className="text-xs text-primary font-medium">Kỹ năng cần học mới</span>
              <p className="text-2xl font-bold text-primary mt-0.5">{skillStats.toLearn}</p>
            </div>
            <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-50/50">
              <span className="text-xs text-emerald-700 font-medium">Kỹ năng muốn ôn tập</span>
              <p className="text-2xl font-bold text-emerald-700 mt-0.5">{skillStats.toReview}</p>
            </div>
            <div className="p-3.5 rounded-xl border border-border bg-card">
              <span className="text-xs text-muted-foreground">Có sẵn trong lộ trình NexEdu</span>
              <p className="text-2xl font-bold text-foreground mt-0.5">{skillStats.covered}</p>
            </div>
          </div>

          {/* Batch Actions & Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs font-semibold"
                disabled={!!busy || requirements.length === 0}
                onClick={autoClassifyBySource}
                title="Tự động đặt kỹ năng từ CV thành Ôn tập, từ JD thành Cần học"
              >
                <Sparkles className="size-3.5 mr-1 text-primary" />
                Gợi ý tự động (CV -&gt; Ôn, JD -&gt; Học)
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 text-xs"
                disabled={!!busy || requirements.every((r) => r.negated)}
                onClick={() => setAllIntents('LEARN')}
              >
                Tất cả là Cần học
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 text-xs"
                disabled={!!busy || requirements.every((r) => r.negated)}
                onClick={() => setAllIntents('REVIEW')}
              >
                Tất cả là Ôn tập
              </Button>
            </div>

            {/* Rematch trigger */}
            {requiresRematch && requirements.length > 0 && (
              <span className="text-xs font-medium text-amber-600 flex items-center gap-1">
                <AlertCircle className="size-3.5" /> Kỹ năng đã thay đổi
              </span>
            )}
          </div>

          {/* Domain Filter Tabs */}
          {skillDomains.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pb-1 overflow-x-auto">
              <span className="text-xs font-medium text-muted-foreground mr-1 flex items-center gap-1">
                <Filter className="size-3" /> Lĩnh vực:
              </span>
              <button
                type="button"
                onClick={() => setSkillDomainFilter('all')}
                className={cn(
                  'px-3 py-1 rounded-full text-xs font-semibold transition-colors',
                  skillDomainFilter === 'all'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80',
                )}
              >
                Tất cả ({requirements.length})
              </button>
              {skillDomains.map((dom) => (
                <button
                  key={dom.domain}
                  type="button"
                  onClick={() => setSkillDomainFilter(dom.domain)}
                  className={cn(
                    'px-3 py-1 rounded-full text-xs font-medium transition-colors',
                    skillDomainFilter === dom.domain
                      ? 'bg-primary text-primary-foreground shadow-2xs font-semibold'
                      : 'bg-muted text-muted-foreground hover:bg-muted/80',
                  )}
                >
                  {dom.label} ({dom.count})
                </button>
              ))}
            </div>
          )}

          {/* Skill List Container */}
          {filteredRequirements.length > 0 ? (
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 list-none p-0 m-0">
              {filteredRequirements.map((requirement) => {
                const mapping = mappings.find((row) => row.requirementId === requirement.id);
                const selectedMapping = mappingOverrides.find((row) => row.requirementId === requirement.id);
                const theme = getTechTheme('', requirement.label);
                const DomainIcon = theme.icon;

                return (
                  <li
                    key={requirement.id}
                    className={cn(
                      'flex flex-col justify-between p-3.5 rounded-xl border transition-all duration-150',
                      requirement.negated
                        ? 'border-border/60 bg-muted/20 opacity-60'
                        : requirement.intent === 'LEARN'
                        ? 'border-primary/30 bg-card hover:border-primary/50 shadow-2xs'
                        : 'border-emerald-500/20 bg-card hover:border-emerald-500/40 shadow-2xs',
                    )}
                  >
                    {/* Top Row: Tech Icon, Label, Source Tag */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <div className={cn('size-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5', theme.iconStyles)}>
                          <DomainIcon className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1 flex flex-col gap-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Input
                              aria-label={`Kỹ năng ${requirement.label}`}
                              value={requirement.label}
                              maxLength={160}
                              className="h-7 text-sm font-semibold max-w-[200px]"
                              onChange={(e) =>
                                updateRequirement(requirement.id, {
                                  label: e.target.value,
                                  sourceText: e.target.value,
                                  start: 0,
                                  end: 0,
                                })
                              }
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateRequirement(requirement.id, {
                                  priority: requirement.priority === 'MUST' ? 'NICE' : 'MUST',
                                })
                              }
                              className={cn(
                                'transition-colors p-1',
                                requirement.priority === 'MUST' ? 'text-amber-500' : 'text-muted-foreground/40 hover:text-muted-foreground',
                              )}
                              title={requirement.priority === 'MUST' ? 'Ưu tiên cốt lõi' : 'Đặt là ưu tiên cốt lõi'}
                            >
                              <Star className="size-3.5 fill-current" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span
                              className={cn(
                                'text-[10px] font-medium px-2 py-0.5 rounded-md',
                                requirement.sourceKind === 'CV'
                                  ? 'bg-emerald-100/70 text-emerald-800'
                                  : requirement.sourceKind === 'JD'
                                  ? 'bg-sky-100/70 text-sky-800'
                                  : 'bg-purple-100/70 text-purple-800',
                              )}
                            >
                              {requirement.sourceKind === 'CV'
                                ? 'Từ CV'
                                : requirement.sourceKind === 'JD'
                                ? 'Yêu cầu JD'
                                : 'Tự đặt mục tiêu'}
                            </span>
                            <span className={cn('text-[10px] font-medium px-2 py-0.5 rounded-md', theme.badgeStyles)}>
                              {theme.domainLabel}
                            </span>
                            {mapping && (
                              <span
                                className={cn(
                                  'text-[10px] font-medium px-2 py-0.5 rounded-md',
                                  mapping.status === 'EXACT'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : mapping.status === 'PARTIAL'
                                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200',
                                )}
                              >
                                {mapping.status === 'EXACT'
                                  ? 'Có nội dung'
                                  : mapping.status === 'PARTIAL'
                                  ? 'Khớp một phần'
                                  : 'Chưa có sẵn'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Delete Button */}
                      <button
                        type="button"
                        className="text-muted-foreground/50 hover:text-destructive p-1 rounded-md transition-colors"
                        aria-label={`Bỏ kỹ năng ${requirement.label}`}
                        title="Xóa kỹ năng này"
                        onClick={() => {
                          invalidateInputRequests();
                          setRequirements((current) => current.filter((item) => item.id !== requirement.id));
                          setMappings((current) => current.filter((item) => item.requirementId !== requirement.id));
                          setMappingOverrides((current) => current.filter((item) => item.requirementId !== requirement.id));
                          setRecommendations([]);
                          setRequiresRematch(true);
                          setHasMatched(false);
                        }}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>

                    {/* Bottom Row: Intent Selector */}
                    <div className="mt-3 pt-2.5 border-t border-border/50 flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs text-muted-foreground">Ý định học:</span>
                      <select
                        aria-label={`Ý định ${requirement.label}`}
                        value={requirement.negated ? 'NEGATED' : !requirement.confirmed ? 'UNDECIDED' : requirement.intent}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === 'LEARN') updateRequirement(requirement.id, { intent: 'LEARN', confirmed: true, negated: false });
                          else if (val === 'REVIEW') updateRequirement(requirement.id, { intent: 'REVIEW', confirmed: true, negated: false });
                          else if (val === 'UNDECIDED') updateRequirement(requirement.id, { intent: 'UNDECIDED', confirmed: false, negated: false });
                          else if (val === 'NEGATED') updateRequirement(requirement.id, { intent: 'UNDECIDED', negated: true, confirmed: true });
                        }}
                        className="h-7 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      >
                        <option value="UNDECIDED">Chưa quyết định</option>
                        <option value="LEARN">Cần học</option>
                        <option value="REVIEW">Muốn ôn tập</option>
                        <option value="NEGATED">Không cần</option>
                      </select>
                    </div>

                    {(requirement.evidenceContext || requirement.scope || requirement.ambiguityReason || requirement.alternativeGroup || mapping?.reason) && <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      {requirement.evidenceContext && `Bối cảnh nguồn: ${requirement.evidenceContext}. `}
                      {requirement.scope && `Phạm vi: ${requirement.scope}. `}
                      {requirement.ambiguityReason && `${requirement.ambiguityReason} `}
                      {requirement.alternativeGroup && `Lựa chọn thay thế: ${requirements.filter(candidate => candidate.alternativeGroup === requirement.alternativeGroup).map(candidate => candidate.label).join(' / ')}. `}
                      {mapping?.reason}
                    </p>}
                    {/* Learner-selected content; exact suggestions start selected. */}
                    {mapping && mapping.itemIds.length > 0 && mapping.status !== 'NEGATED' && (
                      <details className="mt-2 text-xs">
                        <summary className="cursor-pointer text-muted-foreground hover:text-primary">
                          Chọn nội dung NexEdu phù hợp
                        </summary>
                        <div className="flex flex-col gap-1.5 p-2 mt-1 rounded-lg bg-muted/40 border border-border">
                          {mapping.itemIds.map((itemId) => {
                            const item = dataset?.items.find((candidate) => candidate.id === itemId);
                            return item ? (
                              <Checkbox
                                key={itemId}
                                checked={selectedMapping ? selectedMapping.itemIds.includes(itemId) : false}
                                label={item.title}
                                disabled={!!busy}
                                onChange={(event) => updateMapping(requirement.id, mapping.status, itemId, event.target.checked)}
                              />
                            ) : null;
                          })}
                        </div>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="p-8 text-center rounded-xl border border-dashed border-border bg-card">
              <Compass className="size-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm font-semibold text-foreground">
                {requirements.length > 0
                  ? 'Không tìm thấy kỹ năng trong nhóm này'
                  : 'Chưa có kỹ năng nào được ghi nhận'}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {requirements.length > 0
                  ? 'Bạn có thể xóa bộ lọc để xem tất cả kỹ năng, hoặc thêm thủ công bên dưới.'
                  : 'Vui lòng bổ sung thêm thông tin ở bước trước hoặc thêm kỹ năng thủ công bên dưới.'}
              </p>
              {requirements.length > 0 && skillDomainFilter !== 'all' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 text-xs"
                  onClick={() => setSkillDomainFilter('all')}
                >
                  Xóa bộ lọc (Xem tất cả {requirements.length} kỹ năng)
                </Button>
              )}
            </div>
          )}

          {/* Quick Add Custom Skill Section */}
          <div className="p-4 rounded-xl border border-border bg-card shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                  <Plus className="size-4 text-primary" /> Thêm kỹ năng theo nhu cầu riêng
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Bổ sung các công nghệ bạn muốn thêm vào lộ trình học tập.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                id="career-manual-skill"
                aria-label="Kỹ năng"
                value={manualSkill}
                maxLength={160}
                onChange={(event) => setManualSkill(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addManualSkillWithLabel(manualSkill);
                  }
                }}
                placeholder="Ví dụ: GraphQL, CI/CD, Apache Kafka..."
                className="flex-1"
              />
              <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setManualIntent('LEARN')}
                  className={cn(
                    'px-3 py-1 rounded-md text-xs font-semibold transition-all',
                    manualIntent === 'LEARN' ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground',
                  )}
                >
                  Cần học
                </button>
                <button
                  type="button"
                  onClick={() => setManualIntent('REVIEW')}
                  className={cn(
                    'px-3 py-1 rounded-md text-xs font-semibold transition-all',
                    manualIntent === 'REVIEW' ? 'bg-emerald-600 text-white shadow-xs' : 'text-muted-foreground',
                  )}
                >
                  Muốn ôn
                </button>
              </div>
              <Button
                type="button"
                variant="secondary"
                disabled={!manualSkill.trim() || !!busy}
                onClick={() => addManualSkillWithLabel(manualSkill)}
                className="shrink-0"
              >
                <Plus className="size-4 mr-1" /> Thêm kỹ năng
              </Button>
            </div>

            {/* Quick suggested skill pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-xs text-muted-foreground mr-1">Gợi ý nhanh:</span>
              {SUGGESTED_SKILLS.filter((s) => !requirements.some((r) => r.label.toLowerCase() === s.toLowerCase())).map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() => addManualSkillWithLabel(skill, 'LEARN')}
                  className="px-2 py-0.5 rounded-md text-xs bg-muted/60 hover:bg-muted text-foreground/80 hover:text-foreground border border-border/60 transition-colors"
                >
                  + {skill}
                </button>
              ))}
            </div>
          </div>

          {/* Primary Matching CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
            <span className="text-xs text-muted-foreground">
              Đã xác nhận <strong>{skillStats.toLearn + skillStats.toReview}</strong> kỹ năng sẵn sàng đối chiếu với lộ trình.
            </span>
            <Button
              type="button"
              size="lg"
              data-testid="career-match"
              disabled={
                !!busy ||
                !requirements.some((r) => r.confirmed && r.intent !== 'UNDECIDED' && !r.negated)
              }
              onClick={() => void runMatch()}
              className="font-semibold shadow-xs"
            >
              <Compass className="size-4 mr-2" />
              {busy === 'match'
                ? 'Đang tìm lộ trình phù hợp...'
                : requiresRematch
                ? 'Ghép lại lộ trình công khai'
                : 'Khám phá Lộ trình đề xuất'}
              <ArrowRight className="size-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 3: ROADMAP RECOMMENDATIONS                                           */}
      {/* ========================================================================= */}
      {step === 'recommendations' && (
        <div className="flex flex-col gap-6">
          {/* Header & Back navigation */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-border/70">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold mb-1">
                <Check className="size-3" /> Đã đối chiếu kỹ năng với nội dung
              </div>
              <h2 id="career-recommendations-title" className="text-xl font-bold tracking-tight text-foreground">
                Lộ trình học tập đề xuất cho bạn
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Gợi ý dựa trên kỹ năng bạn chọn học hoặc ôn tập. Rà soát nội dung từng Node trước khi dùng làm lộ trình nền; kết quả không xác nhận năng lực hay mức đáp ứng JD.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setStep('skills')}>
              <ArrowLeft className="size-4 mr-1" /> Quay lại kỹ năng
            </Button>
          </div>

          {/* Empty State: No recommendations */}
          {hasMatched && recommendations.length === 0 && (
            <div className="p-8 text-center rounded-2xl border border-border bg-card shadow-xs flex flex-col items-center justify-center">
              <Compass className="size-12 text-muted-foreground/60 mb-3" />
              <h3 className="font-bold text-base text-foreground">Chưa tìm thấy lộ trình công khai khớp hoàn toàn</h3>
              <p className="text-sm text-muted-foreground max-w-md mt-1">
                Các kỹ năng bạn chọn hiện đang phân bố ở nhiều chuyên ngành khác nhau. Bạn có thể chọn một lộ trình nền để bắt đầu và tùy biến thêm kỹ năng.
              </p>
              <div className="flex flex-wrap gap-3 mt-4">
                <Button asChild variant="default">
                  <Link href="/my-roadmaps/new">Chọn lộ trình nền từ danh mục</Link>
                </Button>
              </div>
            </div>
          )}

          {/* Recommendation Cards */}
          {recommendations.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {recommendations.slice(0, 3).map((recommendation, recIdx) => {
                const roadmap = dataset?.roadmaps.find((candidate) => candidate.id === recommendation.roadmapId);
                const exactCount = recommendation.mappings.filter((mapping) => mapping.status === 'EXACT').length;
                const partialCount = recommendation.mappings.filter((mapping) => mapping.status === 'PARTIAL').length;

                // Match percentage calculation
                const matchPercentage = careerRecommendationPercent(recommendation);

                // Skills breakdown for preview
                const skillsToLearnCovered = recommendation.mappings
                  .filter((m) => {
                    const req = requirements.find((r) => r.id === m.requirementId);
                    return req?.intent === 'LEARN' && (m.status === 'EXACT' || m.status === 'PARTIAL');
                  })
                  .map((m) => requirements.find((r) => r.id === m.requirementId)?.label)
                  .filter(Boolean) as string[];

                const skillsKnownCovered = recommendation.mappings
                  .filter((m) => {
                    const req = requirements.find((r) => r.id === m.requirementId);
                    return req?.intent === 'REVIEW' && (m.status === 'EXACT' || m.status === 'PARTIAL');
                  })
                  .map((m) => requirements.find((r) => r.id === m.requirementId)?.label)
                  .filter(Boolean) as string[];
                const compositionPreview = buildCareerCompositionPreview(recommendation, requirements, mappings, mappingOverrides, unmetSkills);
                const supplementalItemIds = Array.from(new Set([
                  ...compositionPreview.canonicalItems.map((item) => item.itemId),
                  ...(recommendation.expectedMapping?.itemIds ?? []),
                ]));
                const selectedBranches = new Set((roadmap?.choiceSets ?? []).flatMap((choice) => {
                  const candidate = choice.candidates.find((item) => item.id === recommendation.selectedChoices[choice.id]);
                  return candidate?.kind === 'BRANCH' ? [candidate.branchId] : [];
                }));
                const activeBasePlacements = (roadmap?.placements ?? []).filter((placement) =>
                  (!placement.branchId || selectedBranches.has(placement.branchId))
                  && (!placement.choiceMembership || recommendation.selectedChoices[placement.choiceMembership.choiceSetId] === placement.choiceMembership.candidateId),
                );
                const unselectedGoals = unmetSkills.filter((skill) => {
                  if (skill.reason === 'UNSUPPORTED') return false;
                  const mapping = mappingOverrides.find((row) => row.requirementId === skill.requirementId) ?? mappings.find((row) => row.requirementId === skill.requirementId);
                  const coveredOutside = mapping?.itemIds.some((id) => supplementalItemIds.includes(id));
                  return !coveredOutside;
                });

                return (
                  <Card
                    key={recommendation.roadmapId}
                    data-testid={'career-recommendation-' + recommendation.roadmapId}
                    className={cn(
                      'glass-panel border-border/80 flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-md transition-all duration-200',
                      recIdx === 0 && 'border-primary/40 ring-1 ring-primary/20',
                    )}
                  >
                    <CardHeader className="pb-3 border-b border-border/60 bg-muted/10">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {recIdx === 0 && (
                            <Badge variant="default" className="text-xs bg-primary font-semibold">
                              Phù hợp nhất
                            </Badge>
                          )}
                          <Badge variant="outline" className="text-xs">
                            {roadmap?.kind === 'ROLE_BASED' ? 'Lộ trình nghề nghiệp' : 'Lộ trình kỹ năng'}
                          </Badge>
                        </div>
                        {/* Match Percentage Badge */}
                        <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <span>{matchPercentage}% điểm ghép kỹ năng</span>
                        </div>
                      </div>

                      <CardTitle className="text-xl font-bold mt-2 text-foreground">
                        {recommendation.title}
                      </CardTitle>
                      <CardDescription className="text-xs text-muted-foreground line-clamp-2">
                        {roadmap?.description || 'Lộ trình chuẩn hóa các năng lực công nghệ theo thực tiễn ngành.'}
                      </CardDescription>

                      {/* Visual Match Progress Bar */}
                      <div className="w-full bg-muted/60 h-2 rounded-full overflow-hidden mt-3">
                        <div
                          className="bg-primary h-full rounded-full transition-all duration-500"
                          style={{ width: `${matchPercentage}%` }}
                        />
                      </div>
                    </CardHeader>

                    <CardContent className="flex flex-col gap-4 pt-4 flex-1 justify-between">
                      <div className="flex flex-col gap-3">
                        {/* Highlights: Skills to learn covered */}
                        {skillsToLearnCovered.length > 0 && (
                          <div>
                            <span className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                              <CheckCircle2 className="size-3.5 text-emerald-600" />
                              Có nội dung liên quan cho {skillsToLearnCovered.length} kỹ năng cần học:
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {skillsToLearnCovered.slice(0, 5).map((label) => (
                                <span
                                  key={label}
                                  className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200"
                                >
                                  {label}
                                </span>
                              ))}
                              {skillsToLearnCovered.length > 5 && (
                                <span className="px-1.5 py-0.5 rounded-md text-xs text-muted-foreground bg-muted">
                                  +{skillsToLearnCovered.length - 5}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Highlights: Known skills leveraged */}
                        {skillsKnownCovered.length > 0 && (
                          <div>
                            <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 mb-1.5">
                              <BookOpen className="size-3.5 text-primary" />
                              Nội dung cho {skillsKnownCovered.length} kỹ năng bạn muốn ôn:
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {skillsKnownCovered.slice(0, 4).map((label) => (
                                <span
                                  key={label}
                                  className="px-2 py-0.5 rounded-md text-xs font-medium bg-primary/5 text-primary border border-primary/20"
                                >
                                  {label}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Stats counters */}
                        <div className="flex items-center gap-4 text-xs text-muted-foreground pt-1 border-t border-border/40">
                          <span>Chủ đề khớp chính xác: <strong>{exactCount}</strong></span>
                          <span>Khớp một phần: <strong>{partialCount}</strong></span>
                          <span>Tổng chủ đề: <strong>{roadmap?.placements.length ?? 0}</strong></span>
                        </div>

                        <div className="rounded-lg border border-border/70 bg-muted/20 p-3 text-xs space-y-2" aria-label={`Nội dung sẽ tạo cùng ${recommendation.title}`}>
                          <p className="font-semibold text-foreground">Nội dung sẽ có trong My Roadmap</p>
                          <p className="text-muted-foreground">Tuyến nền gồm {activeBasePlacements.length} mục theo các lựa chọn nhánh đã chọn.</p>
                          <details>
                            <summary className="cursor-pointer text-primary hover:underline">Xem toàn bộ {activeBasePlacements.length} mục của tuyến nền</summary>
                            <ul className="mt-2 list-disc pl-5 space-y-1 text-muted-foreground">
                              {activeBasePlacements.map((placement) => (
                                <li key={placement.id}>{dataset?.items.find((item) => item.id === placement.itemId)?.title ?? placement.itemId}</li>
                              ))}
                            </ul>
                          </details>
                          {supplementalItemIds.length > 0 && (
                            <div>
                              <p className="font-medium text-foreground">Mục bổ sung công khai</p>
                              <ul className="mt-1 space-y-1.5 text-muted-foreground">
                                {supplementalItemIds.map((itemId) => {
                                  const compositionItem = compositionPreview.canonicalItems.find((item) => item.itemId === itemId);
                                  const matchedReq = requirements.find((req) => {
                                    const m = mappingOverrides.find((row) => row.requirementId === req.id) ?? mappings.find((row) => row.requirementId === req.id);
                                    return m?.itemIds.includes(itemId);
                                  });
                                  const importance = compositionItem?.importance ?? (matchedReq ? careerRequirementImportance(matchedReq) : 'RECOMMENDED');
                                  const intent = compositionItem?.intent ?? (matchedReq?.intent === 'REVIEW' ? 'REVIEW' : 'LEARN');
                                  return (
                                    <li key={itemId} className="space-y-0.5">
                                      <div className="font-medium text-foreground flex items-center gap-2 flex-wrap">
                                        <span>{dataset?.items.find((candidate) => candidate.id === itemId)?.title ?? itemId}</span>
                                        {matchedReq && (
                                          <span className="px-1.5 py-0.5 rounded text-xs bg-muted text-muted-foreground font-semibold">
                                            {matchedReq.label}
                                          </span>
                                        )}
                                        <span className="text-xs font-semibold text-primary">Ngoài roadmap nền</span>
                                        {' · '}
                                        {IMPORTANCE_LABELS[importance]}
                                        {' · '}
                                        {intent === 'REVIEW' ? 'Ôn tập' : 'Học mới'}
                                      </div>
                                      <p className="text-[11px] text-muted-foreground">
                                        NexEdu có nội dung phù hợp ngoài tuyến học đã chọn; bạn có thể thêm khi cá nhân hóa.
                                      </p>
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          )}
                          {compositionPreview.unsupportedSkills.length > 0 && (
                            <p className="text-muted-foreground">
                              Ghi chú chưa thể học trong catalog: {compositionPreview.unsupportedSkills.map((skill) => skill.label).join(', ')}.
                            </p>
                          )}
                          {unselectedGoals.length > 0 && (
                            <p className="text-amber-700">
                              Chưa đưa vào: {unselectedGoals.map((skill) => `${skill.label} (${skill.reason === 'PARTIAL' ? 'phủ một phần' : skill.reason === 'AMBIGUOUS' ? 'cần làm rõ' : 'bạn chưa chọn nội dung'})`).join('; ')}.
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Action Bar */}
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-3 border-t border-border/60">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setInspectRoadmapId(recommendation.roadmapId)}
                          className="flex-1 font-medium"
                        >
                          <Eye className="size-4 mr-1.5" /> Xem hành trình học tập
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          data-testid={'career-use-roadmap-' + recommendation.roadmapId}
                          disabled={!!busy || !!draft.state.pendingCreate || requiresRematch}
                          onClick={() => void createFromRecommendation(recommendation)}
                          className="flex-1 font-semibold"
                        >
                          {busy === 'create:' + recommendation.roadmapId ? (
                            'Đang khởi tạo...'
                          ) : (
                            <>
                              <GraduationCap className="size-4 mr-1.5" /> Dùng làm My Roadmap
                            </>
                          )}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Unsupported Skills Section */}
          {unmetSkills.length > 0 && (
            <Card className="border-border bg-card shadow-2xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <HelpCircle className="size-4 text-muted-foreground" />
                  Kỹ năng chưa có chủ đề được chọn
                </CardTitle>
                <CardDescription className="text-xs">
                  Kỹ năng chưa có nội dung công khai được giữ thành ghi chú. Phần ghép một phần, chưa rõ hoặc bạn từ chối sẽ hiển thị là chưa được đưa vào My Roadmap.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {unmetSkills.map((skill) => (
                    <div
                      key={skill.requirementId}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-muted/30 text-xs"
                    >
                      <span className="font-semibold text-foreground">{skill.label}</span>
                      <span className="text-muted-foreground">
                        {skill.reason === 'REJECTED'
                          ? 'Bạn chưa chọn được nội dung phù hợp.'
                          : skill.reason === 'PARTIAL'
                          ? '(Phủ một phần)'
                          : skill.reason === 'AMBIGUOUS'
                          ? '(Cần làm rõ)'
                          : '(Chưa có nội dung)'}
                      </span>
                      {skill.reason === 'UNSUPPORTED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSupportSkill(skill.label);
                            setShowSupportForm(true);
                          }}
                          className="text-primary hover:underline font-semibold ml-1"
                        >
                          Yêu cầu bổ sung
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {showSupportForm && (
                  <div className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-3 mt-3">
                    <span className="text-xs font-semibold text-foreground">Gửi yêu cầu bổ sung chủ đề học:</span>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        id="career-support-skill"
                        aria-label="Kỹ năng muốn yêu cầu bổ sung"
                        value={supportSkill}
                        maxLength={160}
                        disabled={!!pendingSupport || busy === 'support'}
                        onChange={(event) => setSupportSkill(event.target.value)}
                        placeholder="Nhập tên kỹ năng cần bổ sung..."
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy === 'support' || (!pendingSupport && !supportSkill.trim())}
                        onClick={() => void submitSupportRequest()}
                      >
                        {busy === 'support' ? 'Đang gửi...' : 'Gửi yêu cầu'}
                      </Button>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <button
                        type="button"
                        onClick={() => (showRequests ? setShowRequests(false) : void loadSupportRequests())}
                        className="text-primary hover:underline font-medium"
                      >
                        {showRequests ? 'Ẩn danh sách yêu cầu của tôi' : 'Xem các yêu cầu đã gửi'}
                      </button>
                    </div>

                    {showRequests && (
                      <div className="space-y-1.5 pt-2 border-t border-border/50">
                        {supportRequests.length > 0 ? (
                          supportRequests.map((req) => (
                            <div key={req.id} className="flex items-center justify-between p-2 rounded-md bg-card border border-border text-xs">
                              <span className="font-semibold text-foreground">{req.label}</span>
                              <span className="text-muted-foreground">
                                {req.status === 'OPEN' ? 'Đã tiếp nhận' : req.status === 'RESOLVED' ? 'Đã hoàn thành' : 'Đã đóng'}
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-muted-foreground italic">Bạn chưa gửi yêu cầu nào.</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* VISUAL LEARNING PATH INSPECTOR MODAL */}
          {inspectedRoadmap && inspectedRecommendation && (
            <Dialog
              open={!!inspectRoadmapId}
              onOpenChange={(open) => !open && setInspectRoadmapId(null)}
              contentClassName="max-w-4xl"
            >
              <DialogContent className="max-h-[85vh] flex flex-col p-0 overflow-hidden">
                {/* Modal Header */}
                <div className="p-5 border-b border-border/70 bg-card">
                  <div className="flex items-center gap-2 mb-1.5">
                    <Badge variant="outline" className="text-xs">
                      {inspectedRoadmap.kind === 'ROLE_BASED' ? 'Lộ trình nghề nghiệp' : 'Lộ trình kỹ năng'}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      Tổng số {inspectedRoadmap.placements.length} chủ đề học tập
                    </span>
                  </div>
                  <DialogTitle className="text-xl font-bold text-foreground">
                    Hành trình học tập: {inspectedRoadmap.title}
                  </DialogTitle>
                  <DialogDescription className="text-xs sm:text-sm mt-1">
                    {inspectedRoadmap.description || 'Xem thứ tự các giai đoạn và các chủ đề cụ thể trong lộ trình này.'}
                  </DialogDescription>
                </div>

                {/* Modal Timeline Content */}
                <div className="p-5 overflow-y-auto flex-1 space-y-6">
                  {orderedRoadmapGroups(inspectedRoadmap.groups).map((group, groupIdx) => {
                    const groupPlacements = inspectedRoadmap.placements
                      .filter((p) => p.groupId === group.id)
                      .sort((a, b) => a.order - b.order);

                    if (groupPlacements.length === 0) return null;

                    return (
                      <section key={group.id} className="space-y-3">
                        {/* Phase Header */}
                        <div className="flex items-center gap-2.5 pb-2 border-b border-border/60">
                          <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 font-mono text-xs font-bold text-primary">
                            #{String(groupIdx + 1).padStart(2, '0')}
                          </span>
                          <h4 className="font-bold text-sm text-foreground">{group.title}</h4>
                          <span className="text-xs text-muted-foreground ml-auto">
                            {groupPlacements.length} chủ đề
                          </span>
                        </div>

                        {/* Placements inside this phase */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {groupPlacements.map((placement) => {
                            const item = dataset?.items.find((i) => i.id === placement.itemId);
                            const theme = getTechTheme(placement.itemId, item?.title, placement.context);
                            const DomainIcon = theme.icon;

                            // Check if this placement satisfies one of user's confirmed skills
                            const matchedReq = requirements.find((req) => {
                              const mapping = inspectedRecommendation.mappings.find((m) => m.requirementId === req.id);
                              return mapping?.itemIds.includes(placement.itemId);
                            });

                            return (
                              <div
                                key={placement.id}
                                className={cn(
                                  'flex flex-col justify-between p-3 rounded-xl border text-xs transition-colors',
                                  matchedReq && matchedReq.intent === 'LEARN'
                                    ? 'border-emerald-500/50 bg-emerald-50/20'
                                    : 'border-border/70 bg-card hover:bg-muted/30',
                                )}
                              >
                                <div className="flex items-start gap-2.5">
                                  <div className={cn('size-7 rounded-md flex items-center justify-center shrink-0 mt-0.5', theme.iconStyles)}>
                                    <DomainIcon className="size-3.5" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-semibold text-sm text-foreground truncate">
                                        {item?.title ?? placement.itemId}
                                      </span>
                                      <span className="text-[10px] text-muted-foreground uppercase font-mono">
                                        {IMPORTANCE_LABELS[placement.importance] ?? placement.importance}
                                      </span>
                                    </div>
                                    <p className="text-muted-foreground text-xs mt-1 line-clamp-2">
                                      {placement.context || item?.content.scope || 'Chủ đề chuyên môn trong lộ trình.'}
                                    </p>
                                  </div>
                                </div>

                                {matchedReq && (
                                  <div className="mt-2 pt-2 border-t border-border/40 flex items-center gap-1.5">
                                    <span
                                      className={cn(
                                        'inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold text-[10px]',
                                        matchedReq.intent === 'LEARN'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-primary/10 text-primary',
                                      )}
                                    >
                                      <Check className="size-2.5" />
                                      {matchedReq.intent === 'LEARN'
                                        ? `Khớp kỹ năng cần học: ${matchedReq.label}`
                                        : `Kỹ năng bạn muốn ôn: ${matchedReq.label}`}
                                    </span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>

                {/* Modal Footer */}
                <div className="p-4 border-t border-border/70 bg-card flex flex-wrap items-center justify-between gap-3">
                  <Button type="button" variant="ghost" onClick={() => setInspectRoadmapId(null)}>
                    Đóng lại
                  </Button>
                  <Button
                    type="button"
                    disabled={!!busy || !!draft.state.pendingCreate || requiresRematch}
                    onClick={() => {
                      setInspectRoadmapId(null);
                      void createFromRecommendation(inspectedRecommendation);
                    }}
                    className="font-semibold"
                  >
                    <GraduationCap className="size-4 mr-1.5" /> Dùng lộ trình này &amp; Bắt đầu học
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      )}
    </PublicPageShell>
  );
}
