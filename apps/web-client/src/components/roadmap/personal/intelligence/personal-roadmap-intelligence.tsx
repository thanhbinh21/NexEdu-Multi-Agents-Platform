'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Info, Layers, ShieldCheck, Upload, X } from 'lucide-react';
import type {
  CareerCapabilities,
  CareerAnalysisResult,
  CareerRequirement,
  CareerSourceText,
  PersonalRoadmapCommandAck,
  PersonalRoadmapPreview,
  RoadmapDataset,
  SkillSupportRequestInput,
  SkillSupportRequestView,
} from '@lms/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { personalApi, newPersonalCommandId } from '../personal-client';
import { usePersonalActorId, usePersonalDraft } from '../editor/personal-draft-provider';
import { hasUnresolvedPersonalDraft, type PersonalPendingCommand } from '../editor/personal-draft-state';
import {
  appendBoundedCareerSourceText,
  buildCareerAnalysisCommand,
  buildSkillSupportCommand,
  hasCareerRequirementLabel,
  selectedCareerSkills,
} from './personal-career-draft';
import { PersonalCareerCatalogPicker } from '../catalog/personal-career-catalog-picker';
import type { CareerCatalogSearchResult } from '../catalog/personal-career-catalog-search';
import { personalRoadmapConflictSuggestion, suggestOwnerPersonalRoadmapTitle } from '../personal-roadmap-title-suggestion';
import { orderedRoadmapGroups } from '../../roadmap-group-order';

type CareerSourceKind = CareerSourceText['kind'];
type CareerAnalysis = CareerAnalysisResult;
type SupportRequest = SkillSupportRequestView;
type Source = CareerSourceText;

export function setCareerRequirementsIncluded(requirements: CareerRequirement[], include: boolean): CareerRequirement[] {
  return requirements.map((requirement) => requirement.negated || !include
    ? { ...requirement, confirmed: false, intent: 'UNDECIDED' }
    : { ...requirement, confirmed: true, intent: 'LEARN', negated: false });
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
    (event as BeforeUnloadEvent).returnValue = '';
  };
  target.addEventListener('beforeunload', warn);
  return () => target.removeEventListener('beforeunload', warn);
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

export function careerRoadmapDefaultTitle(input: Source[]): string {
  const kinds = new Set(input.filter((source) => source.text.trim()).map((source) => source.kind));
  const labels = (['CV', 'JD', 'GOAL'] as const).filter((kind) => kinds.has(kind)).map((kind) => ({ CV: 'CV', JD: 'JD', GOAL: 'mục tiêu' })[kind]);
  if (!labels.length) return 'My Roadmap cá nhân';
  if (labels.length === 1) return labels[0] === 'mục tiêu' ? 'Lộ trình theo mục tiêu' : `Lộ trình từ ${labels[0]}`;
  return `Lộ trình từ ${labels.join(', ')}`;
}

export function PersonalRoadmapIntelligence(props: { dataset: RoadmapDataset | null }) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapIntelligencePage key={actorId ?? 'guest'} actorId={actorId} {...props} />;
}

function PersonalRoadmapIntelligencePage({ dataset, actorId }: { dataset: RoadmapDataset | null; actorId: string | null }) {
  const router = useRouter();
  const draft = usePersonalDraft();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const [sources, setSources] = useState<Source[]>([]);
  const [activeInputTab, setActiveInputTab] = useState<CareerSourceKind>('CV');
  const [requirements, setRequirements] = useState<CareerRequirement[]>([]);
  const [catalogRefs, setCatalogRefs] = useState<Record<string, { kind: 'ROADMAP' | 'ITEM'; id: string }>>({});
  const [consent, setConsent] = useState(false);
  const [geminiConsent, setGeminiConsent] = useState(false);
  const [careerProvider, setCareerProvider] = useState<CareerCapabilities['provider'] | null>(null);
  const [step, setStep] = useState<'inputs' | 'skills' | 'preview'>('inputs');
  const [preview, setPreview] = useState<PersonalRoadmapPreview | null>(null);
  const [title, setTitle] = useState('');
  const [titleCustomized, setTitleCustomized] = useState(false);
  const [titleSuggestion, setTitleSuggestion] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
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
  const analysisCommandRef = useRef<{ version: number; commandId: string } | null>(null);
  const supportVersion = useRef(0);
  const controllers = useRef(new Set<AbortController>());
  const inputControllers = useRef(new Set<AbortController>());
  const tabRefs = useRef<Record<CareerSourceKind, HTMLButtonElement | null>>({ CV: null, JD: null, GOAL: null });
  const reviewMemoryRef = useRef<{ requirements: CareerRequirement[]; refs: typeof catalogRefs }>({ requirements: [], refs: {} });

  const pendingCareerCreate = draft.pendingCareerCreate?.actorId === actorId ? draft.pendingCareerCreate : null;

  useEffect(() => installCareerSourceBeforeUnloadWarning(actorId, sources, allowNavigationRef, window, requirements.length > 0), [actorId, sources, requirements.length]);
  useEffect(() => {
    activeRef.current = true;
    actorRef.current = actorId;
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
    const controller = new AbortController();
    setCareerProvider(null);
    if (actorId) {
      void personalApi<CareerCapabilities>('/api/roadmap-intelligence/capabilities', { signal: controller.signal }, actorId)
        .then((response) => { if (response.success && response.data) setCareerProvider(response.data.provider); })
        .catch(() => undefined);
    }
    return () => controller.abort();
  }, [actorId]);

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
    const remembered = [...reviewMemoryRef.current.requirements, ...requirements];
    const byLabel = new Map<string, CareerRequirement>();
    for (const requirement of remembered) byLabel.set(requirement.label.normalize('NFKC').trim().toLocaleLowerCase(), requirement);
    const refs = { ...reviewMemoryRef.current.refs, ...catalogRefs };
    const retained = [...byLabel.values()];
    reviewMemoryRef.current = { requirements: retained, refs };
    cancelInputWork();
    analysisCommandRef.current = null;
    setSources(next);
    const manual = retained.filter((requirement) => requirement.origin === 'USER_ADDED');
    setRequirements(manual);
    setCatalogRefs(Object.fromEntries(manual.flatMap((requirement) => refs[requirement.id] ? [[requirement.id, refs[requirement.id]]] : [])));
    setPreview(null);
    setTitle('');
    setTitleCustomized(false);
    setTitleSuggestion('');
    setConsent(false);
    setGeminiConsent(false);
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
    setMessage(`Đang đọc ${file.name} trong trình duyệt…`);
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
        setMessage(`Đã đọc ${file.name}. Nội dung vẫn ở trong trang; hãy kiểm tra trước khi phân tích.`);
      })
      .catch((error) => {
        if (current() && error instanceof Error && error.name !== 'AbortError') {
          setMessage(error.message);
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
      setActiveInputTab('JD');
      setBusy('');
      setMessage('Đã nạp JD. Hãy xem lại nội dung trong trình duyệt trước khi phân tích.');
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
      setStep('skills');
      setMessage('Bạn có thể chọn kỹ năng trực tiếp từ catalog NexEdu.');
      return;
    }
    if (!consent) {
      setMessage('Vui lòng đồng ý gửi nội dung đã nhập đến NexEdu để phân tích.');
      return;
    }
    const useAi = geminiConsent && careerProvider?.configured === true && careerProvider.consentTermsAvailable;
    if (geminiConsent && !useAi) {
      setMessage('Gemini chưa sẵn sàng. Bạn vẫn có thể dùng phân tích xác định.');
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
      const response = await personalApi<CareerAnalysis>('/api/roadmap-intelligence/analyze', {
        method: 'POST', body: JSON.stringify(buildCareerAnalysisCommand(cleanSources, commandId, useAi, careerProvider ?? undefined)), signal: controller.signal,
      }, actor);
      if (!activeRef.current || actorRef.current !== actor || requestVersion.current !== version) return;
      if (!response.success || !response.data) {
        setMessage(`${response.message || 'Không thể phân tích lúc này.'} Nội dung và lựa chọn cũ vẫn còn trong trang để bạn thử lại.`);
        return;
      }
      analysisCommandRef.current = null;

      const previousRequirements = [...reviewMemoryRef.current.requirements, ...requirements];
      const previousByLabel = new Map(previousRequirements.map((requirement) => [requirement.label.normalize('NFKC').trim().toLocaleLowerCase(), requirement]));
      const nextRequirements = response.data.requirements.map((requirement) => {
        const previous = previousByLabel.get(requirement.label.normalize('NFKC').trim().toLocaleLowerCase());
        if (!previous) return requirement;
        previousByLabel.delete(requirement.label.normalize('NFKC').trim().toLocaleLowerCase());
        return { ...requirement, confirmed: previous.confirmed, intent: previous.intent, negated: previous.negated };
      });
      const retainedManual = [...previousByLabel.values()].filter((requirement) => requirement.origin === 'USER_ADDED');
      const next = [...nextRequirements, ...retainedManual];
      const nextRefs: typeof catalogRefs = {};
      for (const requirement of next) {
        const prior = previousRequirements.find((candidate) => candidate.label.normalize('NFKC').trim().toLocaleLowerCase() === requirement.label.normalize('NFKC').trim().toLocaleLowerCase());
        const ref = prior && (catalogRefs[prior.id] ?? reviewMemoryRef.current.refs[prior.id]);
        if (ref) nextRefs[requirement.id] = ref;
      }
      setRequirements(next);
      setCatalogRefs(nextRefs);
      reviewMemoryRef.current = { requirements: next, refs: nextRefs };
      setTitle(careerRoadmapDefaultTitle(cleanSources));
      setTitleCustomized(false);
      setTitleSuggestion('');
      setStep('skills');
      setMessage(response.data.provider.status === 'FALLBACK'
        ? 'NexEdu đã dùng bộ phân tích dự phòng. Hãy rà soát kỹ năng và chọn những nội dung muốn học.'
        : next.length
          ? 'Đã nhận diện kỹ năng. Chọn những kỹ năng bạn muốn đưa vào My Roadmap.'
          : 'Chưa nhận diện kỹ năng nào. Bạn có thể tìm và chọn kỹ năng có sẵn trong catalog NexEdu.');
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

  function setIncluded(id: string, include: boolean) {
    cancelInputWork();
    setRequirements((current) => current.map((requirement) => requirement.id === id
      ? { ...requirement, confirmed: include, intent: include ? 'LEARN' : 'UNDECIDED', ...(include ? { negated: false } : {}) }
      : requirement));
    setPreview(null);
  }

  function setAllIncluded(include: boolean) {
    const eligibleCount = requirements.filter((requirement) => include ? !requirement.negated : requirement.confirmed && !requirement.negated).length;
    if (include && eligibleCount > 100) {
      setMessage('Bạn có thể đưa tối đa 100 kỹ năng vào một My Roadmap. Bỏ qua một số kỹ năng rồi tiếp tục.');
      return;
    }
    cancelInputWork();
    setRequirements((current) => setCareerRequirementsIncluded(current, include));
    setPreview(null);
  }

  function addCatalogSkill(result: CareerCatalogSearchResult) {
    const duplicate = requirements.find((requirement) => hasCareerRequirementLabel([requirement], result.label));
    const currentlySelected = selectedCareerSkills(requirements, catalogRefs).length;
    if (currentlySelected >= 100 && (!duplicate || !duplicate.confirmed || duplicate.negated)) {
      setMessage('Bạn có thể đưa tối đa 100 kỹ năng vào một My Roadmap. Bỏ qua một kỹ năng trước khi thêm kỹ năng khác.');
      return;
    }
    cancelInputWork();
    if (duplicate) {
      setRequirements((current) => current.map((requirement) => requirement.id === duplicate.id
        ? { ...requirement, label: result.label, confirmed: true, intent: 'LEARN', negated: false }
        : requirement));
      setCatalogRefs((current) => ({ ...current, [duplicate.id]: { kind: result.kind, id: result.id } }));
    } else {
      const requirement: CareerRequirement = {
        id: newPersonalCommandId(), label: result.label, sourceKind: 'GOAL', sourceText: result.label,
        start: 0, end: result.label.length, priority: 'UNSPECIFIED', negated: false,
        statementType: 'GOAL', intent: 'LEARN', confirmed: true, origin: 'USER_ADDED',
      };
      setRequirements((current) => [...current, requirement]);
      setCatalogRefs((current) => ({ ...current, [requirement.id]: { kind: result.kind, id: result.id } }));
    }
    setPreview(null);
    setMessage(`Đã thêm “${result.label}” từ catalog NexEdu.`);
  }

  async function createPreview() {
    const skills = selectedCareerSkills(requirements, catalogRefs);
    if (!skills.length) {
      setMessage('Chọn ít nhất một kỹ năng để xem trước My Roadmap.');
      return;
    }
    if (skills.length > 100) {
      setMessage('Bạn có thể đưa tối đa 100 kỹ năng vào một My Roadmap. Bỏ qua một số kỹ năng rồi tiếp tục.');
      return;
    }
    if (!actorId) return;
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
    setPreview(null);
    try {
      const response = await personalApi<PersonalRoadmapPreview>('/api/my-roadmaps/preview', {
        method: 'POST', body: JSON.stringify({ mode: 'SKILLS', skills }), signal: controller.signal,
      }, actor);
      if (!activeRef.current || actorRef.current !== actor || requestVersion.current !== version) return;
      if (!response.success || !response.data || response.data.mode !== 'SKILLS' || !response.data.skillComposition) {
        setMessage(response.message || 'Không thể tổng hợp kỹ năng lúc này. Các lựa chọn vẫn được giữ nguyên.');
        return;
      }
      setPreview(response.data);
      const suggestedBase = titleCustomized && title ? title : careerRoadmapDefaultTitle(sources);
      const suggestedTitle = titleCustomized && title ? title : await suggestOwnerPersonalRoadmapTitle(suggestedBase, actor);
      if (!activeRef.current || actorRef.current !== actor || requestVersion.current !== version) return;
      setTitle(suggestedTitle);
      setTitleCustomized(false);
      setTitleSuggestion('');
      setStep('preview');
      setMessage('Đã gộp các kỹ năng đã chọn vào một My Roadmap. Kiểm tra nội dung và phạm vi hỗ trợ trước khi lưu.');
    } catch {
      if (activeRef.current && actorRef.current === actor && requestVersion.current === version) {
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
      draft.setPendingCareerCreate(null, command.commandId);
      allowNavigationRef.current = true;
      router.replace(`/my-roadmaps/${encodeURIComponent(result.data.planId)}?edit=1`);
      return;
    }
    if (result.code === 409 && /^(MATCH_SOURCE_CHANGED|SOURCE_CHANGED):/.test(result.message)) {
      draft.setPendingCareerCreate(null, command.commandId);
      setPreview(null);
      setStep('skills');
      setMessage('Catalog NexEdu đã thay đổi. Các lựa chọn của bạn vẫn được giữ; hãy tạo lại bản xem trước.');
      return;
    }
    const suggestedTitle = personalRoadmapConflictSuggestion(result);
    if (suggestedTitle) setTitleSuggestion(suggestedTitle);
    setMessage(result.message || 'Chưa lưu được My Roadmap. Bạn có thể gửi lại cùng một yêu cầu an toàn.');
    if (result.code >= 400 && result.code < 500) draft.setPendingCareerCreate(null, command.commandId);
  }

  async function saveRoadmap() {
    if (!actorId || !preview || preview.mode !== 'SKILLS' || !preview.sourceFingerprint || !preview.skillComposition) {
      setMessage('Hãy tạo lại bản xem trước trước khi lưu My Roadmap.');
      return;
    }
    if (!preview.skillComposition.canonicalItems.length) {
      setMessage('Chưa có chủ đề học NexEdu để lưu. Hãy thêm kỹ năng có nội dung hoặc gửi yêu cầu bổ sung.');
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
        skills: selectedCareerSkills(requirements, catalogRefs), sourceFingerprint: preview.sourceFingerprint,
      },
    };
    if (!draft.setPendingCareerCreate({ actorId, command })) {
      setMessage('Không thể giữ yêu cầu trên thiết bị này. Hãy bật bộ nhớ trình duyệt rồi thử lại.');
      return;
    }
    setBusy('create');
    setMessage('');
    try {
      await runCreate(command, actorId);
    } catch {
      setMessage('Không thể kết nối để lưu. Yêu cầu đã được giữ để bạn gửi lại an toàn.');
    } finally {
      if (activeRef.current && actorRef.current === actorId) setBusy('');
    }
  }

  async function retryCreate() {
    if (!actorId || !pendingCareerCreate || busy) return;
    setBusy('create');
    setMessage('');
    try {
      await runCreate(pendingCareerCreate.command, actorId);
    } catch {
      setMessage('Chưa thể xác nhận yêu cầu. Hãy thử lại; NexEdu sẽ dùng cùng mã yêu cầu để tránh tạo trùng.');
    } finally {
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
        setMessage('Đã gửi yêu cầu bổ sung nội dung NexEdu.');
      } else {
        if (response.code >= 400 && response.code < 500) setPendingSupport(null);
        setMessage(response.message || 'Chưa gửi được yêu cầu bổ sung.');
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
      } else setMessage(response.message || 'Không tải được yêu cầu bổ sung.');
    } catch {
      if (activeRef.current && actorRef.current === actor && supportVersion.current === version) setMessage('Không thể tải yêu cầu bổ sung lúc này.');
    }
  }

  const selectedCount = requirements.filter((requirement) => requirement.confirmed && !requirement.negated).length;
  const sourceNames = (kind: CareerSourceKind) => ({ CV: 'CV', JD: 'JD', GOAL: 'Mục tiêu' })[kind];
  const outcomes = preview?.skillComposition?.outcomes ?? [];
  const placements = preview?.document.placements ?? [];
  const groups = preview ? orderedRoadmapGroups(preview.document.groups) : [];
  const linkedRoadmaps = outcomes.flatMap((outcome) => {
    const roadmap = outcome.roadmapId ? dataset?.roadmaps.find((candidate) => candidate.id === outcome.roadmapId) : undefined;
    return roadmap ? [roadmap] : [];
  }).filter((roadmap, index, all) => all.findIndex((candidate) => candidate.id === roadmap.id) === index);

  function requirementContext(requirement: CareerRequirement) {
    const text = requirement.evidenceContext?.trim()
      || sources.find((source) => source.kind === requirement.sourceKind)?.text.slice(Math.max(0, requirement.start - 70), Math.min(sourceValue(requirement.sourceKind).length, requirement.end + 70))
      || requirement.sourceText;
    return redactCareerText(text).replace(/\s+/g, ' ').trim().slice(0, 180);
  }

  if (!hydrated || authLoading) {
    return <PublicPageShell mainClassName="py-6"><PublicState variant="loading" title="Đang kiểm tra phiên đăng nhập" /></PublicPageShell>;
  }

  if (!actorId) {
    return (
      <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
        <PublicPageHeader title="Tạo My Roadmap cá nhân" description="Chọn kỹ năng bạn muốn học; NexEdu sẽ gộp nội dung tương ứng vào một lộ trình duy nhất." />
        <PublicState variant="error" title="Yêu cầu đăng nhập" description="Đăng nhập để phân tích CV/JD và lưu My Roadmap riêng của bạn." />
      </PublicPageShell>
    );
  }

  if (!dataset) {
    return <PublicPageShell mainClassName="py-6"><PublicState variant="error" title="Catalog NexEdu chưa tải được" description="Hãy tải lại trang để thử lại. Nội dung CV/JD chưa được gửi đi." /></PublicPageShell>;
  }

  return (
    <PublicPageShell mainClassName="flex flex-col gap-5 py-5 md:gap-7 md:py-8">
      <PublicPageHeader
        eyebrow="MY ROADMAP"
        title="Tạo lộ trình học cá nhân"
        description="Chọn kỹ năng muốn học. NexEdu sẽ gộp các chủ đề tương ứng vào một My Roadmap."
      />

      <nav aria-label="Các bước tạo My Roadmap" className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-card/70 p-2 text-xs sm:text-sm">
        {[
          ['inputs', '1', 'Thông tin'], ['skills', '2', 'Kỹ năng'], ['preview', '3', 'My Roadmap'],
        ].map(([id, number, label]) => (
          <div key={id} aria-current={step === id ? 'step' : undefined} className={`flex items-center gap-2 rounded-xl px-2 py-2 sm:px-3 ${step === id ? 'bg-primary/10 font-semibold text-primary' : 'text-muted-foreground'}`}>
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-current text-[11px]">{number}</span>
            <span>{label}</span>
          </div>
        ))}
      </nav>

      {pendingCareerCreate && (
        <Alert className="border-amber-300 bg-amber-50/80">
          <Info aria-hidden="true" />
          <AlertTitle>My Roadmap đang chờ xác nhận</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            Yêu cầu đã lưu an toàn trên thiết bị này. Gửi lại cùng mã sẽ không tạo lộ trình trùng.
            <Button type="button" size="sm" onClick={retryCreate} disabled={!!busy}>
              {busy === 'create' ? 'Đang kiểm tra…' : 'Gửi lại yêu cầu'}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {step === 'preview' && titleSuggestion && (
        <Alert className="border-amber-300 bg-amber-50/80">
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

      {message && (
        <Alert variant={/không thể|chưa|vui lòng|cần có|đang có/i.test(message) ? 'destructive' : 'default'} role="status">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}

      {step === 'inputs' && (
        <Card className="glass-panel border-white/70">
          <CardHeader className="pb-3">
            <CardTitle role="heading" aria-level={2} className="text-xl">1. Cho NexEdu biết bạn muốn học gì</CardTitle>
            <CardDescription>Tải CV, dán mô tả công việc hoặc ghi mục tiêu. Bạn cũng có thể bỏ qua để tự chọn kỹ năng trong catalog.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div role="tablist" aria-label="Nguồn thông tin" className="grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-1">
              {SOURCE_FIELDS.map((source) => (
                <button key={source.kind} type="button" role="tab" aria-selected={activeInputTab === source.kind}
                    ref={(node) => { tabRefs.current[source.kind] = node; }}
                  data-testid={`career-source-tab-${source.kind}`}
                  onClick={() => setActiveInputTab(source.kind)}
                    onKeyDown={(event) => {
                      const next = careerSourceTabForKey(activeInputTab, event.key);
                      if (!next) return;
                      event.preventDefault();
                      setActiveInputTab(next);
                      tabRefs.current[next]?.focus();
                    }}
                  className={`rounded-lg px-2 py-2 text-sm transition-colors ${activeInputTab === source.kind ? 'bg-background font-semibold text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                  {source.shortLabel}
                </button>
              ))}
            </div>

            <section role="tabpanel" aria-label={sourceNames(activeInputTab)} className="space-y-3">
              <div>
                <label htmlFor="career-source-text" className="text-sm font-medium">{sourceNames(activeInputTab)}</label>
                <p className="mt-1 text-sm text-muted-foreground">{SOURCE_FIELDS.find((source) => source.kind === activeInputTab)?.description}</p>
              </div>
              <Textarea
                id="career-source-text"
                data-testid={`career-source-${activeInputTab.toLowerCase()}`}
                value={sourceValue(activeInputTab)}
                maxLength={MAX_SOURCE_CODEPOINTS}
                rows={activeInputTab === 'GOAL' ? 4 : 8}
                placeholder={activeInputTab === 'GOAL' ? 'Ví dụ: Tôi muốn học backend với Go và SQL' : 'Dán nội dung văn bản tại đây…'}
                onChange={(event) => changeSource(activeInputTab, event.target.value)}
                disabled={!!busy}
                className="resize-y"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{[...sourceValue(activeInputTab)].length.toLocaleString()} / {MAX_SOURCE_CODEPOINTS.toLocaleString()} ký tự · nội dung chưa được lưu</span>
                {sourceValue(activeInputTab) && <Button type="button" variant="ghost" size="sm" onClick={() => changeSource(activeInputTab, '')}>Xóa nội dung</Button>}
              </div>

              {(activeInputTab === 'CV' || activeInputTab === 'JD') && (
                <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                    <Upload aria-hidden="true" className="size-4 text-primary" />
                    <span>{pdfNames[activeInputTab] ? `Đã đọc ${pdfNames[activeInputTab]}` : `Tải ${activeInputTab} dạng PDF`}</span>
                    <input className="sr-only" type="file" accept="application/pdf,.pdf" disabled={!!busy}
                      data-testid={`career-upload-${activeInputTab.toLowerCase()}`}
                      onChange={(event) => { const file = event.target.files?.[0]; if (file) readPdf(file, activeInputTab); event.currentTarget.value = ''; }} />
                  </label>
                  {activeInputTab === 'JD' && (
                    <div className="flex min-w-0 flex-1 gap-2 sm:max-w-xl">
                      <Input type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="Hoặc dán liên kết JD" aria-label="Liên kết JD" disabled={!!busy} />
                      <Button type="button" variant="outline" onClick={importJobDescription} disabled={!url.trim() || !!busy}>Nạp JD</Button>
                    </div>
                  )}
                </div>
              )}
            </section>

            <div className="flex items-start gap-3 rounded-xl border border-sky-200/80 bg-sky-50/70 p-3 text-sm text-sky-950">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <p>Nội dung CV/JD được gửi đến NexEdu khi bạn đồng ý phân tích. Khi lưu My Roadmap, chỉ kỹ năng đã chọn và nguồn catalog được gửi; văn bản CV/JD không nằm trong lộ trình.</p>
            </div>
            {sources.some((source) => source.text.trim()) && (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm">
                <Checkbox checked={consent} onChange={(event) => setConsent(event.currentTarget.checked)} aria-label="Đồng ý gửi nội dung để phân tích" />
                <span>Tôi đồng ý gửi nội dung đã nhập đến NexEdu để phân tích kỹ năng. Tôi có thể sửa nội dung trước khi tiếp tục.</span>
              </label>
            )}
            {careerProvider?.configured && careerProvider.consentTermsAvailable && sources.some((source) => source.text.trim()) && (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm">
                <Checkbox checked={geminiConsent} onChange={(event) => setGeminiConsent(event.currentTarget.checked)} aria-label="Đồng ý phân tích bằng Gemini Free" />
                <span>
                  <span className="block font-medium">Phân tích kỹ năng bằng {careerProvider.name} ({careerProvider.model})</span>
                  <span className="mt-1 block text-muted-foreground">{careerProvider.consentDisclosure}</span>
                  <span className="mt-1 block">Tôi xác nhận có quyền chia sẻ nguồn này, đã rà soát và loại bỏ thông tin cá nhân hoặc nhạy cảm không cần thiết, đồng ý gửi phần còn lại tới Google Gemini Free để phân tích. Văn bản gốc không được lưu.</span>
                </span>
              </label>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-between">
              <Button type="button" variant="ghost" onClick={() => { setStep('skills'); setTitle(title || careerRoadmapDefaultTitle(sources)); setMessage('Bạn có thể chọn kỹ năng trực tiếp từ catalog NexEdu.'); }} disabled={!!busy}>
                {requirements.length ? 'Tiếp tục chọn kỹ năng' : 'Tự chọn kỹ năng trong catalog'}
              </Button>
              <Button type="button" data-testid="career-analyze" onClick={() => analyze()} disabled={!!busy || (!!sources.some((source) => source.text.trim()) && (!consent || geminiConsent && !careerProvider?.configured))}>
                {busy === 'analyze' ? 'Đang phân tích…' : 'Phân tích và rà soát kỹ năng'} <ArrowRight aria-hidden="true" data-icon="inline-end" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'skills' && (
        <Card className="glass-panel border-white/70">
          <CardHeader className="pb-3">
            <CardTitle role="heading" aria-level={2} className="text-xl">2. Chọn kỹ năng muốn học</CardTitle>
            <CardDescription>Chọn hoặc bỏ qua từng kỹ năng. NexEdu sẽ đưa các lựa chọn đã chọn vào cùng một My Roadmap.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2 text-sm">
              <span><strong>{selectedCount}</strong> / {requirements.length} kỹ năng được chọn</span>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" data-testid="career-select-all" onClick={() => setAllIncluded(true)} disabled={!requirements.length || !!busy}>Chọn tất cả</Button>
                <Button type="button" variant="ghost" size="sm" data-testid="career-clear-all" onClick={() => setAllIncluded(false)} disabled={!selectedCount || !!busy}>Bỏ chọn tất cả</Button>
              </div>
            </div>

            {requirements.length ? (
              <ul aria-label="Kỹ năng đã nhận diện" className="space-y-2">
                {requirements.map((requirement) => {
                  const included = requirement.confirmed && !requirement.negated;
                  const source = requirement.origin === 'USER_ADDED' ? 'Catalog NexEdu' : sourceNames(requirement.sourceKind);
                  const context = requirement.origin === 'USER_ADDED' ? 'Đã chọn trực tiếp từ catalog NexEdu.' : requirementContext(requirement);
                  return (
                    <li key={requirement.id} className={`rounded-xl border p-3 transition-colors ${included ? 'border-primary/35 bg-primary/[0.035]' : 'border-border bg-background/70'}`}>
                      <div className="flex items-start gap-3">
                        <Checkbox checked={included} onChange={(event) => setIncluded(requirement.id, event.currentTarget.checked)}
                          aria-label={`${included ? 'Bỏ qua' : 'Đưa'} ${requirement.label} ${included ? 'khỏi' : 'vào'} My Roadmap`}
                          data-testid={`career-requirement-${requirement.id}`} className="mt-0.5" disabled={!!busy} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-foreground">{requirement.label}</h3>
                            <Badge variant="outline">{source}</Badge>
                            <Badge variant="secondary">{requirement.priority === 'UNSPECIFIED' ? 'Ưu tiên cá nhân' : requirement.priority}</Badge>
                          </div>
                          {context && <p className="mt-1.5 break-words text-sm text-muted-foreground">“{context}”</p>}
                        </div>
                        <span className={`shrink-0 text-xs font-medium ${included ? 'text-primary' : 'text-muted-foreground'}`}>{included ? 'Đưa vào' : 'Bỏ qua'}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                Chưa có kỹ năng từ nguồn đã phân tích. Dùng tìm kiếm bên dưới để chọn kỹ năng đã có trong catalog.
              </div>
            )}

            <PersonalCareerCatalogPicker dataset={dataset} disabled={!!busy} onAdd={addCatalogSkill} />
            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-between">
              <Button type="button" variant="outline" data-testid="career-back-to-inputs" onClick={() => { setStep('inputs'); setMessage(''); }}>
                <ArrowLeft aria-hidden="true" data-icon="inline-start" /> Quay lại thông tin
              </Button>
              <Button type="button" data-testid="career-match" onClick={createPreview} disabled={!selectedCount || !!busy || !!pendingCareerCreate}>
                {busy === 'preview' ? 'Đang tổng hợp…' : `Xem My Roadmap (${selectedCount})`} <ArrowRight aria-hidden="true" data-icon="inline-end" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'preview' && preview?.skillComposition && (
        <div className="space-y-5">
          <Card className="glass-panel border-white/70">
            <CardHeader className="pb-3">
              <CardTitle role="heading" aria-level={2} className="text-xl">3. My Roadmap tổng hợp</CardTitle>
              <CardDescription>Một lộ trình duy nhất chứa các chủ đề học của NexEdu. Các chủ đề trùng lặp chỉ xuất hiện một lần.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <label htmlFor="career-roadmap-title" className="text-sm font-medium">Tên My Roadmap</label>
                <Input id="career-roadmap-title" data-testid="career-roadmap-title" value={title} maxLength={200} onChange={(event) => { setTitle(event.target.value); setTitleCustomized(true); setTitleSuggestion(''); }} />
              </div>

              <section aria-labelledby="career-skill-coverage-title" className="space-y-3">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <h3 id="career-skill-coverage-title" className="font-semibold">Kết quả cho từng kỹ năng</h3>
                    <p className="text-sm text-muted-foreground">Không có kỹ năng nào bị âm thầm bỏ qua.</p>
                  </div>
                  <Badge variant="outline">{outcomes.length} kỹ năng</Badge>
                </div>
                <ul className="grid gap-2 md:grid-cols-2">
                  {outcomes.map((outcome) => {
                    const supported = outcome.status === 'FULL_ROADMAP' || outcome.status === 'ITEM_ONLY';
                    const statusText = outcome.status === 'FULL_ROADMAP'
                      ? `Đã có kiến thức NexEdu · ${outcome.itemIds.length} chủ đề`
                      : outcome.status === 'ITEM_ONLY'
                        ? 'Đã có kiến thức NexEdu · chủ đề phù hợp'
                        : outcome.status === 'AMBIGUOUS'
                          ? 'Chưa xác định được nội dung cụ thể'
                          : 'Chưa có nội dung — Yêu cầu bổ sung';
                    const related = outcome.roadmapId ? dataset.roadmaps.find((roadmap) => roadmap.id === outcome.roadmapId) : undefined;
                    return (
                      <li key={outcome.skillId} data-testid={`career-skill-outcome-${outcome.skillId}`} className="rounded-xl border border-border bg-background/70 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h4 className="font-semibold">{outcome.label}</h4>
                            <p className={`mt-1 text-sm ${supported ? 'text-emerald-800' : 'text-amber-800'}`}>{statusText}</p>
                            {outcome.priority === 'UNSPECIFIED' && <p className="mt-1 text-xs text-muted-foreground">Được thêm theo lựa chọn học cá nhân; chưa có mức MUST/NICE từ nguồn.</p>}
                            {outcome.status === 'ITEM_ONLY' && <p className="mt-1 text-xs text-muted-foreground">NexEdu có chủ đề này nhưng chưa xác nhận lộ trình kỹ năng đầy đủ.</p>}
                            {related && <Link target="_blank" rel="noopener noreferrer" title="Mở lộ trình tham khảo trong tab mới" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline" href={`/roadmaps/${encodeURIComponent(related.slug)}`}>
                              Lộ trình NexEdu tham khảo: {related.title} <ExternalLink aria-hidden="true" className="size-3" /><span className="sr-only"> (mở tab mới)</span>
                            </Link>}
                          </div>
                          {outcome.status === 'UNSUPPORTED' && (
                            <Button type="button" variant="outline" size="sm" onClick={() => { setSupportSkill(outcome.label); setShowSupportForm(true); }}>
                              Yêu cầu bổ sung
                            </Button>
                          )}
                          {outcome.status === 'AMBIGUOUS' && (
                            <Button type="button" variant="outline" size="sm" onClick={() => { setStep('skills'); setMessage('Tìm và chọn đúng lộ trình kỹ năng trong catalog để xác nhận nội dung.'); }}>
                              Chọn trong catalog
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section aria-labelledby="career-contents-title" className="space-y-3">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <h3 id="career-contents-title" className="font-semibold">Nội dung đã gộp</h3>
                    <p className="text-sm text-muted-foreground">Các chủ đề trùng lặp chỉ xuất hiện một lần.</p>
                  </div>
                  <Badge variant="secondary">{preview.skillComposition.canonicalItems.length} chủ đề</Badge>
                </div>
                {preview.skillComposition.canonicalItems.length ? (
                  <div className="space-y-3">
                    {groups.map((group) => {
                      const groupPlacements = placements.filter((placement) => placement.groupId === group.id && placement.ref.kind === 'CANONICAL')
                        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
                      if (!groupPlacements.length) return null;
                      return (
                        <section key={group.id} className="rounded-xl border border-border bg-background/60 p-3">
                          <h4 className="mb-2 flex items-center gap-2 font-semibold"><Layers aria-hidden="true" className="size-4 text-primary" />{group.title}</h4>
                          <ol className="space-y-1.5">
                            {groupPlacements.map((placement) => {
                              const itemId = placement.ref.kind === 'CANONICAL' ? placement.ref.itemId : null;
                              const item = itemId ? dataset.items.find((candidate) => candidate.id === itemId) : undefined;
                              return (
                                <li key={placement.id} className="flex items-start gap-2 rounded-lg bg-muted/35 px-3 py-2 text-sm">
                                  <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                                  <span>{item?.title ?? itemId ?? 'Chủ đề chưa khả dụng'}</span>
                                </li>
                              );
                            })}
                          </ol>
                        </section>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                    Kỹ năng đã chọn chưa có nội dung học NexEdu. Gửi yêu cầu bổ sung hoặc quay lại chọn kỹ năng khác.
                  </div>
                )}
              </section>

              {linkedRoadmaps.length > 0 && (
                <section aria-label="Roadmap NexEdu tham khảo" className="rounded-xl border border-sky-200 bg-sky-50/60 p-4">
                  <h3 className="font-semibold">Roadmap NexEdu tham khảo</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Các lộ trình này chỉ để khám phá thêm, không cần chọn để hoàn tất My Roadmap.</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {linkedRoadmaps.map((roadmap) => <li key={roadmap.id}><Link target="_blank" rel="noopener noreferrer" title="Mở lộ trình tham khảo trong tab mới" className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-background px-3 py-2 text-sm font-medium text-primary hover:bg-sky-100" href={`/roadmaps/${encodeURIComponent(roadmap.slug)}`}>{roadmap.title}<ExternalLink aria-hidden="true" className="size-3.5" /><span className="sr-only"> (mở tab mới)</span></Link></li>)}
                  </ul>
                </section>
              )}

              {showSupportForm && (
                <section aria-labelledby="career-support-title" className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div><h3 id="career-support-title" className="font-semibold">Yêu cầu NexEdu bổ sung nội dung</h3><p className="text-sm text-muted-foreground">Nội dung chưa được thêm vào My Roadmap cho đến khi NexEdu hỗ trợ.</p></div>
                    <Button type="button" variant="ghost" size="icon" aria-label="Đóng yêu cầu" onClick={() => setShowSupportForm(false)}><X aria-hidden="true" /></Button>
                  </div>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <Input value={supportSkill} maxLength={120} onChange={(event) => { setSupportSkill(event.target.value); setPendingSupport(null); }} aria-label="Kỹ năng cần bổ sung" disabled={busy === 'support'} />
                    <Button type="button" onClick={submitSupportRequest} disabled={!supportSkill.trim() || !!busy}>{busy === 'support' ? 'Đang gửi…' : 'Gửi yêu cầu'}</Button>
                  </div>
                </section>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                <Button type="button" variant="outline" data-testid="career-back-to-skills" onClick={() => { setStep('skills'); setMessage(''); }}>
                  <ArrowLeft aria-hidden="true" data-icon="inline-start" /> Quay lại kỹ năng
                </Button>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="ghost" onClick={loadSupportRequests} disabled={busy === 'support'}>Yêu cầu của tôi</Button>
                  <Button type="button" data-testid="career-create-my-roadmap" onClick={saveRoadmap} disabled={!preview.skillComposition.canonicalItems.length || !!busy || !!pendingCareerCreate || !title.trim()}>
                    {busy === 'create' ? 'Đang lưu…' : 'Lưu My Roadmap'}
                  </Button>
                </div>
              </div>
              {showSupportRequests && (
                <section aria-label="Các yêu cầu bổ sung đã gửi" className="rounded-xl border border-border p-3">
                  <h3 className="font-semibold">Yêu cầu bổ sung đã gửi</h3>
                  {supportRequests.length ? <ul className="mt-2 space-y-2">{supportRequests.map((request) => <li key={request.id} className="flex items-center justify-between gap-3 text-sm"><span>{request.label}</span><Badge variant="outline">{request.status}</Badge></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">Chưa có yêu cầu nào.</p>}
                </section>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </PublicPageShell>
  );
}
