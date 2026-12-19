'use client';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, Image as ImageIcon, Plus, Save, Trash2 } from 'lucide-react';
import type {
  CreatorLearningPathDocument,
  CreatorLearningPathEntry,
  CreatorLearningPathOwnerDto,
  CreatorLearningPathReferencesDto,
  CreatorLearningPathStage,
} from '@lms/types';
import { CREATOR_PATH_MAX_LEARNING_OUTCOMES, CREATOR_PATH_MAX_LEARNING_OUTCOME_LENGTH, parseCreatorLearningPathDocument } from '@lms/types';
import {
  archiveCreatorLearningPathAction,
  getCreatorLearningPathAction,
  getCreatorLearningPathReferencesAction,
  publishCreatorLearningPathAction,
  generateCreatorPathThumbnailAction,
  saveCreatorLearningPathAction,
  updateCreatorLearningPathQaConfigurationAction,
  type CreatorPathPartialContentIssue,
} from '@/app/actions/creator-learning-path';
import { confirmMediaUploadAction, requestCreatorPathThumbnailUploadAction } from '@/app/actions/instructor/media';
import { CreatorThumbnailPicker } from '@/components/instructor/course-authoring/creator-thumbnail-picker';
import { CreatorLearningPathFeedback } from '@/components/creator-path/creator-learning-path-feedback';
import { CreatorLearningPathCardThumbnail } from '@/components/creator-path/creator-learning-path-card-thumbnail';
import { CreatorContentEntryThumbnail } from '@/components/creator-path/creator-content-entry-thumbnail';
import { Button, IconButton } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { PageHeader } from '@/components/ui/page-header';
import { toast } from '@/components/ui/toast';
import { CreatorPathEditorLoading } from './creator-path-editor-loading';
import { getActiveCreatorPathEditorSection, getCreatorPathEditorScrollTop } from './creator-path-editor-navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { attachCreatorContent } from './creator-learning-path-assembly';
import { creatorPathDraftKey, parseCreatorPathDraftSnapshot, type CreatorPathDraftSnapshot } from './creator-learning-path-draft';

function uploadWithPresigned(presignedUrl: string, file: File, fields?: Record<string, string>) {
  return new Promise<boolean>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(fields ? 'POST' : 'PUT', presignedUrl);
    if (!fields) xhr.setRequestHeader('Content-Type', file.type);
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.onabort = () => resolve(false);
    xhr.ontimeout = () => resolve(false);
    xhr.timeout = 60_000;
    if (fields) {
      const formData = new FormData();
      Object.entries(fields).forEach(([key, value]) => formData.append(key, value));
      formData.append('file', file);
      xhr.send(formData);
    } else xhr.send(file);
  });
}

const EMPTY_DOCUMENT: CreatorLearningPathDocument = {
  schemaVersion: 2,
  pricingModel: 'PATH_FIXED', priceVnd: 0,
  title: '', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null, stages: [],
};

const COURSE_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PATH_LIST = '/creator/studio/learning-paths';
const AUDIENCE_OPTIONS = ['Người mới bắt đầu', 'Sinh viên công nghệ thông tin', 'Người đi làm muốn nâng cao kỹ năng', 'Lập trình viên muốn học chuyên sâu', 'Người muốn chuyển hướng sang công nghệ'];
const PARTIAL_CONTENT_FIELD_LABELS: Record<string, string> = {
  title: 'Tên Content', description: 'Mô tả', mainContent: 'Nội dung chính', attachments: 'PDF đính kèm', practices: 'Bài thực hành', draft: 'Bản nháp đang chỉnh sửa',
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Bản nháp', SUBMITTED: 'Bản nháp', CHANGES_REQUESTED: 'Bản nháp',
  REJECTED: 'Bản nháp', APPROVED: 'Bản nháp', PUBLISHED: 'Đã xuất bản', ARCHIVED: 'Creator đã lưu trữ',
};

function moveItem<T>(items: T[], index: number, offset: number): T[] {
  const target = index + offset;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function newEntry(kind: CreatorLearningPathEntry['kind']): CreatorLearningPathEntry {
  const id = crypto.randomUUID();
  if (kind === 'CONTENT') return { id, kind, contentId: '', context: 'Content này giúp tiến thêm một bước.' };
  if (kind === 'COURSE') return { id, kind, courseId: '', context: 'Bổ trợ cho mục tiêu của chặng này.' };
  if (kind === 'SYSTEM_ITEM') return { id, kind, itemId: '', context: 'Đọc nội dung nền tảng trước khi tiếp tục.' };
  return { id, kind, url: 'https://developer.mozilla.org/', title: 'Tài liệu tham khảo', context: 'Tài liệu học miễn phí.' };
}

function entrySelection(entry: CreatorLearningPathEntry): string {
  if (entry.kind === 'CONTENT') return entry.contentId ? `CONTENT:${entry.contentId}` : '';
  if (entry.kind === 'COURSE') return entry.courseId ? `COURSE:${entry.courseId}` : '';
  if (entry.kind === 'SYSTEM_ITEM') return entry.itemId ? `SYSTEM_ITEM:${entry.itemId}` : '';
  return 'EXTERNAL_FREE';
}

function findInvalidCourseReference(document: CreatorLearningPathDocument) {
  for (let stageIndex = 0; stageIndex < document.stages.length; stageIndex += 1) {
    const stage = document.stages[stageIndex];
    for (let entryIndex = 0; entryIndex < stage.entries.length; entryIndex += 1) {
      const entry = stage.entries[entryIndex];
      if (entry.kind === 'COURSE' && !COURSE_UUID_PATTERN.test(entry.courseId)) {
        return { stageNumber: stageIndex + 1, entryNumber: entryIndex + 1 };
      }
      if (entry.kind === 'CONTENT' && !COURSE_UUID_PATTERN.test(entry.contentId)) {
        return { stageNumber: stageIndex + 1, entryNumber: entryIndex + 1 };
      }
    }
  }
  return null;
}

function findPathPublishIssue(document: CreatorLearningPathDocument): { targetId: string; message: string } | null {
  const title = document.title.trim();
  if (title.length < 3 || title.length > 150) return { targetId: 'path-title', message: 'Tên lộ trình cần từ 3 đến 150 ký tự.' };
  if (document.schemaVersion === 2 && (document.priceVnd === undefined || !Number.isSafeInteger(document.priceVnd) || document.priceVnd < 0 || document.priceVnd > 1_000_000_000)) {
    return { targetId: 'creator-path-price', message: 'Nhập giá lộ trình nguyên từ 0 đến 1.000.000.000 VND.' };
  }
  if ((document.learningOutcomes?.length ?? 0) > CREATOR_PATH_MAX_LEARNING_OUTCOMES) return { targetId: 'path-outcomes-add', message: `Lộ trình có thể có tối đa ${CREATOR_PATH_MAX_LEARNING_OUTCOMES} kết quả.` };
  const invalidOutcome = document.learningOutcomes?.findIndex((outcome) => !outcome.trim() || outcome.trim().length > CREATOR_PATH_MAX_LEARNING_OUTCOME_LENGTH) ?? -1;
  if (invalidOutcome >= 0) return { targetId: `path-outcome-${invalidOutcome}`, message: 'Hoàn tất hoặc xóa ý kết quả còn trống trước khi xuất bản.' };
  const invalidReference = findInvalidCourseReference(document);
  if (invalidReference) return { targetId: `entry-kind-${document.stages[invalidReference.stageNumber - 1]?.entries[invalidReference.entryNumber - 1]?.id ?? ''}`, message: `Chặng ${invalidReference.stageNumber}, mục ${invalidReference.entryNumber}: chọn Content hợp lệ trước khi xuất bản.` };
  if (!document.stages.length) return { targetId: 'stages-heading', message: 'Thêm ít nhất một chặng và Content trước khi xuất bản.' };
  for (const stage of document.stages) {
    if (!stage.title.trim()) return { targetId: `stage-title-${stage.id}`, message: 'Mỗi chặng cần có tên trước khi xuất bản.' };
    if (!stage.entries.length) return { targetId: `stage-title-${stage.id}`, message: `Chặng “${stage.title || 'Chưa đặt tên'}” cần có ít nhất một nội dung.` };
    const entry = stage.entries.find((item) => !item.context.trim());
    if (entry) return { targetId: `entry-context-${entry.id}`, message: 'Giải thích ngắn vì sao mỗi nội dung hữu ích trước khi xuất bản.' };
  }
  try { parseCreatorLearningPathDocument(document); }
  catch { return { targetId: 'path-title', message: 'Một số thông tin chưa hợp lệ. Hãy kiểm tra các trường bắt buộc trước khi xuất bản.' }; }
  return null;
}

export function CreatorLearningPathEditor({ pathId, initialContentId }: { pathId: string; initialContentId?: string }) {
  const router = useRouter();
  const [path, setPath] = useState<CreatorLearningPathOwnerDto | null>(null);
  const [document, setDocument] = useState<CreatorLearningPathDocument>(EMPTY_DOCUMENT);
  const [references, setReferences] = useState<CreatorLearningPathReferencesDto>({ courses: [], contents: [], items: [] });
  const [loading, setLoading] = useState(true);
  const [activeEditorSection, setActiveEditorSection] = useState('path-information');
  const [saving, setSaving] = useState(false);
  const [savingQaConfiguration, setSavingQaConfiguration] = useState(false);
  const [disableQaConfirmationOpen, setDisableQaConfirmationOpen] = useState(false);
  const [canRetrySave, setCanRetrySave] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [referenceError, setReferenceError] = useState<string | null>(null);
  const [referencesLoaded, setReferencesLoaded] = useState(false);
  const [recoverableDraft, setRecoverableDraft] = useState<CreatorPathDraftSnapshot | null>(null);
  const [partialContentIssue, setPartialContentIssue] = useState<CreatorPathPartialContentIssue | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [qaConfigurationError, setQaConfigurationError] = useState<string | null>(null);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [thumbnailError, setThumbnailError] = useState<string | null>(null);
  const [thumbnailUploading, setThumbnailUploading] = useState(false);
  const [thumbnailGenerating, setThumbnailGenerating] = useState(false);
  const [generatedThumbnail, setGeneratedThumbnail] = useState<{ file: File; url: string; title: string } | null>(null);
  const [conflict, setConflict] = useState<CreatorLearningPathOwnerDto | null>(null);
  const [attempt, setAttempt] = useState(0);
  const pendingSave = useRef<{ commandId: string; documentJson: string } | null>(null);
  const pendingQaConfiguration = useRef<{ commandId: string; key: string } | null>(null);
  const pendingPublish = useRef<{ commandId: string; key: string } | null>(null);
  const pendingArchive = useRef<{ commandId: string; key: string } | null>(null);
  const pendingThumbnailRequest = useRef<{ requestId: string; pathId: string; title: string; revision: number } | null>(null);
  const appliedQueryContentId = useRef<string | null>(null);
  const lastAutosaveJson = useRef<string | null>(null);
  const generationSequence = useRef(0);
  const titleRef = useRef(document.title);
  const documentRef = useRef(document);
  const documentJson = useMemo(() => JSON.stringify(document), [document]);
  const draftDirty = Boolean(path && (documentJson !== JSON.stringify(path.document) || path.offerNeedsSave));
  const savingRef = useRef(false);
  const publishingRef = useRef(false);
  const busy = saving || publishing || thumbnailUploading || savingQaConfiguration;
  const contentById = useMemo(
    () => new Map(references.contents.map((item) => [item.id, item])),
    [references.contents],
  );
  const courseById = useMemo(
    () => new Map(references.courses.map((item) => [item.id, item])),
    [references.courses],
  );
  const itemById = useMemo(
    () => new Map(references.items.map((item) => [item.id, item])),
    [references.items],
  );
  const derivedCoverThumbnailUrl = useMemo(() => {
    for (const stage of document.stages) {
      for (const entry of stage.entries) {
        if (entry.kind === 'CONTENT') {
          const thumb = contentById.get(entry.contentId)?.thumbnailUrl;
          if (thumb) return thumb;
        } else if (entry.kind === 'COURSE') {
          const thumb = courseById.get(entry.courseId)?.thumbnailUrl;
          if (thumb) return thumb;
        }
      }
    }
    return null;
  }, [document.stages, contentById, courseById]);
  const effectiveCoverUrl = thumbnailUrl ?? derivedCoverThumbnailUrl;
  const editorSections = useMemo(() => [
    { id: 'path-information', label: 'Thông tin lộ trình' },
    { id: 'path-curriculum', label: 'Sắp xếp nội dung' },
    ...(document.schemaVersion === 2 ? [{ id: 'path-pricing', label: 'Giá và học thử' }] : []),
    { id: 'path-qa', label: 'Hỏi đáp (Q&A)' },
    ...(path?.publicRevision !== null && path?.publicRevision !== undefined ? [{ id: 'path-admin-feedback', label: 'Phản hồi riêng với Admin' }] : []),
  ], [document.schemaVersion, path?.publicRevision]);

  useEffect(() => {
    const scrollport = window.document.getElementById('creator-main-content')?.parentElement;
    if (loading || !scrollport) return;
    const syncActiveSection = () => {
      const visibleSections = editorSections.flatMap(({ id }) => {
        const section = window.document.getElementById(id);
        return section ? [{ id, top: section.getBoundingClientRect().top }] : [];
      });
      const atBottom = scrollport.scrollTop > 0 && scrollport.scrollTop + scrollport.clientHeight >= scrollport.scrollHeight - 1;
      const activeId = getActiveCreatorPathEditorSection(
        visibleSections, scrollport.getBoundingClientRect().top + 25, atBottom, window.location.hash.slice(1),
      );
      setActiveEditorSection((current) => current === activeId ? current : activeId);
    };
    scrollport.addEventListener('scroll', syncActiveSection, { passive: true });
    window.addEventListener('resize', syncActiveSection);
    syncActiveSection();
    return () => {
      scrollport.removeEventListener('scroll', syncActiveSection);
      window.removeEventListener('resize', syncActiveSection);
    };
  }, [editorSections, loading]);

  useEffect(() => {
    let active = true;
    setReferencesLoaded(false);
    void Promise.all([getCreatorLearningPathAction(pathId), getCreatorLearningPathReferencesAction()]).then(([pathResult, referenceResult]) => {
      if (!active) return;
      if (pathResult.success && pathResult.data) {
        const pending = pendingThumbnailRequest.current;
        if (pending && (pending.pathId !== pathResult.data.id || pending.revision !== pathResult.data.draftRevision
          || pending.title !== pathResult.data.document.title.trim())) {
          pendingThumbnailRequest.current = null;
          generationSequence.current += 1;
          setThumbnailGenerating(false);
          setGeneratedThumbnail(null);
        }
        setError(null);
        setPath(pathResult.data);
        let restoredDocument = pathResult.data.document;
        const storageKey = creatorPathDraftKey(pathResult.data.creatorId, pathResult.data.id);
        try {
          const raw = sessionStorage.getItem(storageKey);
          const snapshot = raw ? parseCreatorPathDraftSnapshot(JSON.parse(raw)) : null;
          if (snapshot && snapshot.baseRevision === pathResult.data.draftRevision
            && JSON.stringify(snapshot.document) !== JSON.stringify(pathResult.data.document)) {
            restoredDocument = snapshot.document;
            setNotice('Đã khôi phục thay đổi chưa lưu. NexEdu sẽ tự lưu lại bản nháp.');
          } else if (snapshot && snapshot.baseRevision !== pathResult.data.draftRevision) {
            setRecoverableDraft(snapshot);
          } else if (raw) {
            sessionStorage.removeItem(storageKey);
          }
        } catch { /* Keep editing available when browser recovery storage is unavailable. */ }
        setDocument(restoredDocument);
        documentRef.current = restoredDocument;
        titleRef.current = pathResult.data.document.title;
        setThumbnailUrl(pathResult.data.thumbnailUrl ?? null);
        pendingSave.current = null;
        setConflict(null);
      } else {
        setError(safeCreatorActionError(pathResult.code, 'Không tải được bản nháp.'));
      }
      if (referenceResult.success && referenceResult.data) {
        setReferences(referenceResult.data);
        setReferenceError(null);
        setReferencesLoaded(true);
      } else {
        setReferenceError(safeCreatorActionError(referenceResult.code, 'Không tải được danh sách nội dung tham chiếu.'));
      }
      setLoading(false);
    }).catch(() => {
      if (active) { setError('Không thể kết nối để tải bản nháp.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [pathId, attempt]);

  useEffect(() => {
    if (!initialContentId || !path || loading || !referencesLoaded || appliedQueryContentId.current === initialContentId) return;
    appliedQueryContentId.current = initialContentId;
    const content = references.contents.find((item) => item.id === initialContentId);
    const route = `${PATH_LIST}/${encodeURIComponent(path.id)}`;
    router.replace(route, { scroll: false });
    if (!content) {
      setError('Content không còn trong thư viện riêng của bạn. Hãy tải lại lộ trình.');
      return;
    }
    if (document.stages.some((stage) => stage.entries.some((entry) => entry.kind === 'CONTENT' && entry.contentId === content.id))) {
      setNotice('Content này đã có trong lộ trình.');
      return;
    }
    updateDocument((current) => attachCreatorContent(current, content));
  }, [document.stages, initialContentId, loading, path, references.contents, referencesLoaded, router]);

  useEffect(() => () => {
    if (generatedThumbnail?.url) URL.revokeObjectURL(generatedThumbnail.url);
  }, [generatedThumbnail?.url]);

  function updateDocument(update: (current: CreatorLearningPathDocument) => CreatorLearningPathDocument) {
    pendingSave.current = null;
    lastAutosaveJson.current = null;
    setCanRetrySave(false);
    setNotice(null);
    setPartialContentIssue(null);
    const next = update(documentRef.current);
    documentRef.current = next;
    if (path) {
      try {
        sessionStorage.setItem(creatorPathDraftKey(path.creatorId, path.id), JSON.stringify({
          version: 1, baseRevision: path.draftRevision, document: next, savedAt: new Date().toISOString(),
        }));
      } catch { /* Browser storage is best-effort; revisioned server save remains canonical. */ }
    }
    setDocument(next);
  }

  function navigateToEditorSection(event: ReactMouseEvent<HTMLAnchorElement>, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const scrollport = window.document.getElementById('creator-main-content')?.parentElement;
    const section = window.document.getElementById(id);
    if (!scrollport || !section) return;
    event.preventDefault();
    const scrollTop = getCreatorPathEditorScrollTop(
      section.getBoundingClientRect().top,
      scrollport.getBoundingClientRect().top,
      scrollport.scrollTop,
    );
    scrollport.scrollTo({ top: scrollTop, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    window.history.replaceState(window.history.state, '', `#${id}`);
    setActiveEditorSection(id);
  }

  function updateTitle(value: string) {
    if (titleRef.current.trim() !== value.trim()) {
      invalidateThumbnailRequest();
      setThumbnailError(null);
    }
    titleRef.current = value;
    if (generatedThumbnail && generatedThumbnail.title !== value.trim()) setGeneratedThumbnail(null);
    updateDocument((current) => ({ ...current, title: value }));
  }

  function invalidateThumbnailRequest() {
    pendingThumbnailRequest.current = null;
    generationSequence.current += 1;
    setThumbnailGenerating(false);
  }

  async function generateThumbnail() {
    if (!path || thumbnailGenerating || thumbnailUploading || saving || publishing) return;
    const title = document.title.trim();
    if (title.length < 3 || title.length > 150) {
      setThumbnailError('Nhập tên lộ trình từ 3 đến 150 ký tự trước khi tạo ảnh.');
      return;
    }
    const previous = pendingThumbnailRequest.current;
    const pending = previous?.pathId === path.id && previous.title === title && previous.revision === path.draftRevision
      ? previous
      : { requestId: crypto.randomUUID(), pathId: path.id, title, revision: path.draftRevision };
    pendingThumbnailRequest.current = pending;
    const sequence = ++generationSequence.current;
    setThumbnailGenerating(true);
    setThumbnailError(null);
    try {
      const result = await generateCreatorPathThumbnailAction(path.id, {
        requestId: pending.requestId, expectedRevision: pending.revision, title,
      });
      if (sequence !== generationSequence.current || titleRef.current.trim() !== title) return;
      if (!result.success || !result.data) {
        if ([400, 409, 410, 422, 429].includes(result.code)) pendingThumbnailRequest.current = null;
        const fallback = 'Chưa thể tạo ảnh bìa. Bạn có thể tải ảnh lên hoặc thử lại sau.';
        setThumbnailError(result.code === 429 ? 'Tạm hết lượt tạo ảnh. Bạn có thể tải ảnh lên hoặc thử lại sau.'
          : result.code === 410 ? 'Ảnh xem trước đã hết hạn. Hãy tạo ảnh mới.'
          : result.code === 422 || result.code >= 500 ? fallback : safeCreatorActionError(result.code, fallback));
        return;
      }
      const { mimeType, imageBase64 } = result.data;
      const bytes = Uint8Array.from(atob(imageBase64), (character) => character.charCodeAt(0));
      const file = new File([bytes], `creator-path-thumbnail.${mimeType.slice('image/'.length)}`, { type: mimeType });
      setGeneratedThumbnail({ file, url: URL.createObjectURL(file), title });
      pendingThumbnailRequest.current = null;
    } catch {
      if (sequence === generationSequence.current && titleRef.current.trim() === title) {
        setThumbnailError('Chưa thể tạo ảnh bìa. Bạn có thể tải ảnh lên hoặc thử lại sau.');
      }
    } finally {
      if (sequence === generationSequence.current) setThumbnailGenerating(false);
    }
  }

  async function attachThumbnail(file: File): Promise<boolean> {
    if (!path || thumbnailUploading || saving || publishing) return false;
    invalidateThumbnailRequest();
    setThumbnailUploading(true);
    setThumbnailError(null);
    try {
      const request = await requestCreatorPathThumbnailUploadAction({
        filename: file.name, mimeType: file.type || 'image/webp', size: file.size, creatorPathId: path.id,
      });
      if (!request.success || !request.data) {
        setThumbnailError(request.code === 404
          ? 'Không thể xác minh lộ trình để cấp quyền tải ảnh. Hãy tải lại lộ trình rồi thử lại.'
          : safeCreatorActionError(request.code, 'Chưa tải được ảnh bìa. Hãy thử lại.'));
        return false;
      }
      const uploaded = await uploadWithPresigned(request.data.presignedUrl, file,
        request.data.uploadMethod === 'POST_FORM' ? request.data.uploadFields : undefined);
      if (!uploaded) {
        setThumbnailError('Chưa tải được ảnh lên. Hãy kiểm tra kết nối rồi thử lại.');
        return false;
      }
      const confirmed = await confirmMediaUploadAction(request.data.mediaId);
      if (!confirmed.success || !confirmed.data?.url) {
        setThumbnailError(confirmed.code === 404
          ? 'Ảnh chưa được hệ thống ghi nhận. Hãy chọn ảnh và tải lên lại.'
          : safeCreatorActionError(confirmed.code, 'Ảnh chưa sẵn sàng. Hãy thử tải ảnh lên lại.'));
        return false;
      }
      const confirmedMedia = confirmed.data;
      updateDocument((current) => ({ ...current, thumbnailMediaId: confirmedMedia.id }));
      setThumbnailUrl(confirmedMedia.url ?? null);
      setGeneratedThumbnail(null);
      setNotice('Đã thêm ảnh bìa. Hãy lưu bản nháp để áp dụng thay đổi.');
      return true;
    } catch {
      setThumbnailError('Chưa tải được ảnh bìa. Hãy thử lại sau.');
      return false;
    } finally {
      setThumbnailUploading(false);
    }
  }

  async function saveDraft(quiet = false): Promise<CreatorLearningPathOwnerDto | null> {
    if (!path || savingRef.current || saving || thumbnailUploading || publishing || savingQaConfiguration || publishingRef.current) return null;
    setNotice(null);
    if (document.schemaVersion === 2 && (document.priceVnd === undefined || !Number.isSafeInteger(document.priceVnd) || document.priceVnd < 0 || document.priceVnd > 1_000_000_000)) {
      setError('Nhập giá lộ trình nguyên từ 0 đến 1.000.000.000 VND. Nhập 0 nếu lộ trình miễn phí.');
      return null;
    }
    const invalidCourseReference = findInvalidCourseReference(document);
    if (invalidCourseReference) {
      setError(`Chặng ${invalidCourseReference.stageNumber}, mục ${invalidCourseReference.entryNumber}: hãy chọn nội dung hợp lệ hoặc xóa mục này trước khi lưu.`);
      setNotice(null);
      return null;
    }
    try { parseCreatorLearningPathDocument(document, { draft: true }); }
    catch { setError('Thông tin lộ trình chưa hợp lệ. Hãy kiểm tra nội dung các trường và từng chặng trước khi lưu.'); return null; }
    const pending = pendingSave.current?.documentJson === documentJson
      ? pendingSave.current
      : { commandId: crypto.randomUUID(), documentJson };
    pendingSave.current = pending;
    lastAutosaveJson.current = documentJson;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const result = await saveCreatorLearningPathAction(path.id, {
        commandId: pending.commandId, expectedRevision: path.draftRevision, document,
      });
      if (!result.success || !result.data) {
        if (result.code === 409) {
          pendingSave.current = null;
          setCanRetrySave(false);
          const latest = await getCreatorLearningPathAction(path.id);
          if (latest.success && latest.data) setConflict(latest.data);
        } else {
          setCanRetrySave(true);
        }
        setError(safeCreatorActionError(result.code, 'Chưa lưu được bản nháp. Nội dung đang nhập vẫn được giữ lại.'));
        return null;
      }
      if (result.data.draftRevision !== path.draftRevision) invalidateThumbnailRequest();
      const changedWhileSaving = JSON.stringify(documentRef.current) !== pending.documentJson;
      setPath(result.data);
      if (!changedWhileSaving) {
        documentRef.current = result.data.document;
        setDocument(result.data.document);
        titleRef.current = result.data.document.title;
        try { sessionStorage.removeItem(creatorPathDraftKey(result.data.creatorId, result.data.id)); } catch { /* Keep the server save authoritative. */ }
      } else {
        lastAutosaveJson.current = null;
        try {
          sessionStorage.setItem(creatorPathDraftKey(result.data.creatorId, result.data.id), JSON.stringify({
            version: 1, baseRevision: result.data.draftRevision, document: documentRef.current, savedAt: new Date().toISOString(),
          }));
        } catch { /* Keep the in-memory draft if browser recovery storage is unavailable. */ }
      }
      setThumbnailUrl(result.data.thumbnailUrl ?? null);
      pendingSave.current = null;
      setRecoverableDraft(null);
      setCanRetrySave(false);
      setConflict(null);
      if (!quiet) toast('success', 'Đã lưu bản nháp lộ trình.');
      return result.data;
    } catch {
      setCanRetrySave(true);
      setError('Không thể kết nối để lưu. Nội dung đang nhập được giữ lại; hãy thử lưu lại.');
      return null;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!path || loading || !draftDirty || busy || lastAutosaveJson.current === documentJson) return;
    const timer = window.setTimeout(() => {
      lastAutosaveJson.current = documentJson;
      void saveDraft(true);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [busy, documentJson, draftDirty, loading, path, saving, savingQaConfiguration, thumbnailUploading]);

  useEffect(() => {
    if (!path || !draftDirty) return;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [draftDirty, path]);

  useEffect(() => {
    if (!draftDirty) return;
    const guard = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest('a[href]');
    if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank') return;
    const destination = new URL(anchor.href, window.location.href);
    if (destination.origin !== window.location.origin || (destination.pathname === window.location.pathname && destination.hash)) return;
      if (!window.confirm('Bản nháp chưa lưu xong. Rời trang? Thay đổi sẽ được giữ để khôi phục khi quay lại.')) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    window.document.addEventListener('click', guard, true);
    return () => window.document.removeEventListener('click', guard, true);
  }, [draftDirty]);

  function restoreRecoverableDraft() {
    if (!recoverableDraft) return;
    setRecoverableDraft(null);
    updateDocument(() => recoverableDraft.document);
    setNotice('Đã khôi phục thay đổi từ phiên trước. NexEdu sẽ tự lưu lại trên revision hiện tại.');
  }

  async function saveQaConfiguration(enabled: boolean | null): Promise<boolean> {
    if (!path || savingQaConfiguration) return false;
    const key = `${path.qaConfigurationRevision ?? 0}:${enabled === null ? 'inherit' : enabled ? 'enabled' : 'disabled'}`;
    const pending = pendingQaConfiguration.current?.key === key
      ? pendingQaConfiguration.current
      : { commandId: crypto.randomUUID(), key };
    pendingQaConfiguration.current = pending;
    setSavingQaConfiguration(true);
    setQaConfigurationError(null);
    setError(null);
    setNotice(null);
    try {
      const result = await updateCreatorLearningPathQaConfigurationAction(path.id, {
        commandId: pending.commandId,
        expectedQaConfigurationRevision: path.qaConfigurationRevision ?? 0,
        enabled,
      });
      if (!result.success || !result.data) {
        if (result.code === 409) {
          pendingQaConfiguration.current = null;
          const latest = await getCreatorLearningPathAction(path.id);
          if (latest.success && latest.data) {
            const latestPath = latest.data;
            setPath((current) => current ? {
              ...current,
              qaEnabled: latestPath.qaEnabled ?? null,
              qaConfigurationRevision: latestPath.qaConfigurationRevision ?? 0,
            } : current);
          }
        } else if (result.code !== undefined && result.code < 500) {
          pendingQaConfiguration.current = null;
        }
        setQaConfigurationError(safeCreatorActionError(result.code, 'Chưa cập nhật được cài đặt hỏi đáp.'));
        return false;
      }
      const savedConfiguration = result.data;
      pendingQaConfiguration.current = null;
      setPath((current) => current ? {
        ...current,
        qaEnabled: savedConfiguration.qaEnabled,
        qaConfigurationRevision: savedConfiguration.qaConfigurationRevision,
      } : current);
      setNotice('Đã cập nhật cài đặt hỏi đáp cho lộ trình.');
      return true;
    } catch {
      setQaConfigurationError('Không thể kết nối để cập nhật hỏi đáp. Hãy thử lại; trạng thái sẽ được kiểm tra khi lưu.');
      return false;
    } finally {
      setSavingQaConfiguration(false);
    }
  }

  function chooseQaConfiguration(value: string) {
    if (value === 'DISABLED') {
      setDisableQaConfirmationOpen(true);
      return;
    }
    if (value === 'ENABLED') void saveQaConfiguration(true);
  }

  async function publishCurrentDraft() {
    if (!path || publishingRef.current || savingRef.current || publishing || saving || thumbnailUploading || savingQaConfiguration) return;
    setError(null);
    setNotice(null);
    setPartialContentIssue(null);
    try {
      let current = path;
      if (draftDirty) {
        const saved = await saveDraft(true);
        if (!saved) return;
        if (JSON.stringify(documentRef.current) !== JSON.stringify(saved.document) || saved.offerNeedsSave) {
          setError('Bản nháp còn thay đổi. Chờ lưu xong rồi xuất bản lại.');
          return;
        }
        current = saved;
      }
      const issue = findPathPublishIssue(current.document);
      if (issue) {
        setError(issue.message);
        window.requestAnimationFrame(() => window.document.getElementById(issue.targetId)?.focus());
        return;
      }
      if (!current.draftFingerprint) {
        setError('Chưa xác định được phiên bản bản nháp. Hãy tải lại lộ trình rồi thử xuất bản.');
        return;
      }
      publishingRef.current = true;
      const key = `${current.draftRevision}:${current.draftFingerprint}`;
      const pending = pendingPublish.current?.key === key ? pendingPublish.current : { commandId: crypto.randomUUID(), key };
      pendingPublish.current = pending;
      setPublishing(true);
      const result = await publishCreatorLearningPathAction(path.id, {
        commandId: pending.commandId,
        expectedRevision: current.draftRevision,
        expectedFingerprint: current.draftFingerprint,
      });
      if (!result.success || !result.data) {
        if (result.code === 409) {
          pendingPublish.current = null;
          const latest = await getCreatorLearningPathAction(path.id);
          if (latest.success && latest.data) setConflict(latest.data);
        }
        setPartialContentIssue(result.partialContent ?? null);
        setError(result.partialContent ? result.message : safeCreatorActionError(result.code, 'Chưa xuất bản được lộ trình.'));
        return;
      }
      pendingPublish.current = null;
      const changedAfterPublish = JSON.stringify(documentRef.current) !== JSON.stringify(current.document);
      try {
        const key = creatorPathDraftKey(result.data.creatorId, result.data.id);
        if (changedAfterPublish) {
          sessionStorage.setItem(key, JSON.stringify({ version: 1, baseRevision: result.data.draftRevision, document: documentRef.current, savedAt: new Date().toISOString() }));
        } else sessionStorage.removeItem(key);
      } catch { /* Published revision remains authoritative. */ }
      toast('success', result.data.moderationStatus === 'HIDDEN'
        ? 'Lộ trình đã được xuất bản, nhưng vẫn bị Admin ẩn khỏi danh mục. Chỉ Admin mới có thể mở lại.'
        : 'Lộ trình đã được xuất bản.');
      router.push(PATH_LIST);
    } catch {
      setError('Không thể kết nối để xuất bản. Hãy thử lại; mã thao tác vẫn được giữ nguyên.');
    } finally {
      publishingRef.current = false;
      setPublishing(false);
    }
  }

  async function archivePath() {
    if (!path || !window.confirm('Lưu trữ lộ trình này khỏi danh mục công khai?')) return;
    const key = `${path.id}:${path.draftRevision}`;
    const pending = pendingArchive.current?.key === key ? pendingArchive.current : { commandId: crypto.randomUUID(), key };
    pendingArchive.current = pending;
    setError(null);
    try {
      const result = await archiveCreatorLearningPathAction(path.id, {
        commandId: pending.commandId, expectedRevision: path.draftRevision, reason: 'Creator chủ động ẩn lộ trình',
      });
      if (!result.success) { setError(safeCreatorActionError(result.code, 'Chưa lưu trữ được lộ trình.')); return; }
      pendingArchive.current = null;
      setNotice('Lộ trình đã được lưu trữ. Bạn có thể xuất bản lại từ trang biên tập.');
      setLoading(true);
      setAttempt((value) => value + 1);
    } catch {
      setError('Không thể kết nối để lưu trữ lộ trình. Hãy thử lại; mã thao tác vẫn được giữ nguyên.');
    }
  }

  function setStage(index: number, update: (stage: CreatorLearningPathStage) => CreatorLearningPathStage) {
    updateDocument((current) => ({ ...current, stages: current.stages.map((stage, position) => position === index ? update(stage) : stage) }));
  }

  function setEntry(stageIndex: number, entryIndex: number, update: (entry: CreatorLearningPathEntry) => CreatorLearningPathEntry) {
    const current = document.stages[stageIndex]?.entries[entryIndex];
    if (!current) return;
    const next = update(current);
    if (next.kind === 'CONTENT' && document.stages.some((stage) => stage.entries.some((entry) => entry.id !== current.id && entry.kind === 'CONTENT' && entry.contentId === next.contentId))) {
      setError('Mỗi Content chỉ được thêm một lần vào lộ trình.');
      return;
    }
    setStage(stageIndex, (stage) => ({ ...stage, entries: stage.entries.map((entry, position) => position === entryIndex ? next : entry) }));
  }

  async function reloadReferences() {
    try {
      const result = await getCreatorLearningPathReferencesAction();
      if (!result.success || !result.data) { setReferenceError(safeCreatorActionError(result.code, 'Chưa tải được danh sách nội dung. Hãy thử lại.')); return; }
      setReferences(result.data);
      setReferenceError(null);
      setReferencesLoaded(true);
    } catch { setReferenceError('Chưa tải được danh sách nội dung. Dữ liệu đang nhập vẫn được giữ; hãy thử lại.'); }
  }

  if (loading) return <CreatorPathEditorLoading />;
  if (error && !path) return <main className="glass-page min-h-screen px-4 py-10 text-foreground"><div className="mx-auto max-w-3xl space-y-4"><div role="alert" className="rounded-lg border border-destructive/30 bg-white/70 p-5 text-sm">{error}</div><Button variant="outline" onClick={() => { setLoading(true); setAttempt((value) => value + 1); }}>Thử tải lại</Button><Button asChild variant="ghost"><Link href="/creator/studio/learning-paths">Quay lại danh sách</Link></Button></div></main>;
  if (!path) return null;

  return (
    <div className="min-w-0 text-foreground">
      <div className="flex w-full flex-col gap-6 pb-3">
        <PageHeader variant="workspace" title="Biên tập lộ trình" breadcrumb={<Link href={PATH_LIST} className="inline-flex items-center gap-2 hover:text-primary"><ArrowLeft className="size-4" aria-hidden="true" />Lộ trình của tôi</Link>}
          description={document.schemaVersion === 2 ? 'Giới thiệu lộ trình, sắp xếp nội dung và thiết lập trải nghiệm học trong cùng một trang.' : 'Biên tập lộ trình hiện có. Các nội dung đã liên kết tiếp tục giữ quyền truy cập và phiên bản của chúng.'}
          actions={<div className="flex flex-wrap items-center gap-2">
            {path.moderationStatus === 'HIDDEN' && <StatusBadge status="SUSPENDED" customLabel="Admin đã ẩn khỏi danh mục" />}
            {path.archivedAt && <StatusBadge status="ARCHIVED" customLabel="Creator đã lưu trữ" />}
            {path.moderationStatus !== 'HIDDEN' && !path.archivedAt && <StatusBadge
              status={path.status === 'PUBLISHED' ? 'PUBLISHED' : path.status === 'ARCHIVED' ? 'ARCHIVED' : 'DRAFT'}
              customLabel={STATUS_LABELS[path.status] ?? 'Bản nháp'}
            />}
            <span role="status" aria-live="polite" className="text-sm text-muted-foreground">{saving ? 'Đang lưu…' : publishing ? 'Đang xuất bản…' : canRetrySave ? 'Lưu thất bại — Thử lại.' : draftDirty ? 'Chờ lưu…' : 'Đã lưu'}</span>
          </div>} />

        {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
        {partialContentIssue && <section role="alert" className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <p className="font-medium">{partialContentIssue.missingFields.map((field) => PARTIAL_CONTENT_FIELD_LABELS[field]).filter(Boolean).join(', ') || 'Bản nháp Content'} cần hoàn thiện trước khi xuất bản.</p>
          <Link href={`/creator/studio/contents/${encodeURIComponent(partialContentIssue.contentId)}`} className="inline-flex font-medium text-primary underline underline-offset-4">Mở Content cần hoàn thiện</Link>
        </section>}
        {notice && <p role="status" aria-live="polite" className="rounded-lg border border-emerald-700/20 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
        {path.moderationStatus === 'HIDDEN' && <section role="status" aria-label="Trạng thái ẩn của Admin" className="rounded-xl border border-amber-700/25 bg-amber-50 p-4 text-sm text-amber-950">
          <h2 className="font-semibold">Admin đã ẩn lộ trình khỏi danh mục công khai</h2>
          <p className="mt-1 whitespace-pre-wrap">{path.moderationReason || 'Admin chưa ghi lý do.'}</p>
          <p className="mt-2">Xuất bản bản mới không gỡ trạng thái ẩn. Chỉ Admin mới có thể mở lại lộ trình.</p>
        </section>}

        {conflict && <Card className="border-amber-700/30 bg-amber-50/85"><CardHeader><CardTitle className="text-lg">Có bản mới hơn trên máy chủ</CardTitle></CardHeader><CardContent className="space-y-3">
          <p className="text-sm">Bản trên máy chủ là phiên bản #{conflict.draftRevision} ({conflict.document.title} · {conflict.document.stages.length} chặng). Nội dung đang nhập của bạn vẫn được giữ lại.</p>
          <details className="min-w-0 rounded-lg border border-border bg-card p-3 text-sm">
            <summary className="cursor-pointer font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">Xem bản máy chủ</summary>
            <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(conflict.document, null, 2)}</pre>
          </details>
          <Button variant="outline" onClick={() => {
            titleRef.current = conflict.document.title;
            invalidateThumbnailRequest();
            setGeneratedThumbnail(null);
            setThumbnailUrl(conflict.thumbnailUrl ?? null);
            documentRef.current = conflict.document;
            setPath(conflict); setDocument(conflict.document); pendingSave.current = null; setCanRetrySave(false); setConflict(null); setError(null); setRecoverableDraft(null);
            try { sessionStorage.removeItem(creatorPathDraftKey(conflict.creatorId, conflict.id)); } catch { /* Keep the server revision authoritative. */ }
          }}>Nạp revision {conflict.draftRevision} vào biểu mẫu</Button>
        </CardContent></Card>}

        {recoverableDraft && <section role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-700/25 bg-amber-50 p-4 text-sm text-amber-950">
          <p>Có thay đổi chưa lưu từ revision #{recoverableDraft.baseRevision}. Revision hiện tại đã khác; khôi phục sẽ lưu nội dung này lên revision mới nhất.</p>
          <Button type="button" variant="outline" size="sm" onClick={restoreRecoverableDraft}>Khôi phục thay đổi</Button>
        </section>}

        {referenceError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-700/25 bg-amber-50 p-4 text-sm text-amber-950"><span>{referenceError}</span><Button variant="outline" size="sm" onClick={() => void reloadReferences()}>Tải lại danh sách</Button></div>}

        <div className="grid min-w-0 gap-8 xl:grid-cols-[minmax(0,1fr)_200px] 2xl:grid-cols-[minmax(0,1fr)_240px]">
        <fieldset className="flex min-w-0 flex-col gap-6">
        <legend className="sr-only">Biên tập lộ trình</legend>
        <Card id="path-information" className="scroll-mt-6 rounded-2xl border-border/60 bg-white/80 shadow-none"><CardHeader><h2 className="flex items-center gap-3 text-lg font-semibold"><span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-sm font-medium tabular-nums text-primary">1</span>Thông tin lộ trình</h2><CardDescription>Giúp người học hiểu lộ trình dành cho ai và sẽ đạt được điều gì.</CardDescription></CardHeader><CardContent className="grid min-w-0 grid-cols-1 gap-6 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Tên lộ trình
            <Input id="path-title" value={document.title} maxLength={150} onChange={(event) => updateTitle(event.target.value)} placeholder="Ví dụ: Nền tảng phát triển Frontend" />
          </label>
          <div className="space-y-3 sm:col-span-2">
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Ảnh bìa lộ trình</p>
              <p className="text-xs text-muted-foreground">Tải ảnh bìa lên hoặc dùng tiêu đề lộ trình để tạo ảnh bằng AI.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CreatorThumbnailPicker aspectRatio={15 / 4} outputWidth={1200} filename="creator-path-thumbnail.webp" showUploadFailure={false} disabled={thumbnailUploading || saving || publishing} onConfirm={attachThumbnail} />
              <Button type="button" variant="outline" disabled={thumbnailGenerating || thumbnailUploading || saving || publishing || document.title.trim().length < 3} onClick={() => void generateThumbnail()}>
                <ImageIcon className="mr-2 size-4" aria-hidden="true" />{thumbnailGenerating ? 'Đang tạo ảnh…' : 'Tạo ảnh bằng AI'}
              </Button>
            </div>
            {thumbnailGenerating && <p role="status" className="text-sm text-muted-foreground">AI đang tạo ảnh bìa. Bạn vẫn có thể tiếp tục chỉnh sửa.</p>}
            {thumbnailError && <p role="alert" className="text-sm text-destructive">{thumbnailError}</p>}
            {generatedThumbnail ? (
              <div className="space-y-2 rounded-xl border border-primary/20 bg-white/70 p-3">
                <p className="text-sm font-medium">Xem trước ảnh gợi ý · chưa áp dụng vào bản nháp</p>
                <img src={generatedThumbnail.url} alt={`Ảnh gợi ý cho lộ trình ${generatedThumbnail.title}`} className="aspect-[15/4] w-full rounded-lg object-cover" />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" loading={thumbnailUploading} disabled={thumbnailUploading || saving || publishing} onClick={() => void attachThumbnail(generatedThumbnail.file)}><ImageIcon className="mr-2 size-4" aria-hidden="true" />Dùng ảnh này</Button>
                  <Button type="button" variant="ghost" disabled={thumbnailUploading} onClick={() => setGeneratedThumbnail(null)}>Bỏ gợi ý</Button>
                </div>
              </div>
            ) : effectiveCoverUrl ? (
              <div className="max-w-xl space-y-2 rounded-xl border border-border/70 bg-white/60 p-3">
                <div className="overflow-hidden rounded-lg">
                  <CreatorLearningPathCardThumbnail
                    src={effectiveCoverUrl}
                    title={document.title || 'Lộ trình mới'}
                    index={0}
                    badgeLabel=""
                  />
                </div>
                {document.thumbnailMediaId ? (
                  <Button type="button" size="sm" variant="ghost" disabled={thumbnailUploading || saving || publishing} onClick={() => {
                    invalidateThumbnailRequest();
                    updateDocument((current) => { const next = { ...current }; delete next.thumbnailMediaId; return next; });
                    setThumbnailUrl(null);
                    setNotice('Đã gỡ ảnh bìa khỏi bản nháp. Hãy lưu để áp dụng thay đổi.');
                  }}><Trash2 className="mr-2 size-4" aria-hidden="true" />Gỡ ảnh bìa</Button>
                ) : (
                  <p className="text-xs text-muted-foreground">Ảnh xem trước tự động từ nội dung trong lộ trình. Tải ảnh lên hoặc tạo ảnh từ tiêu đề để dùng ảnh bìa riêng.</p>
                )}
              </div>
            ) : (
              <div className="max-w-xl space-y-2 rounded-xl border border-dashed border-border/70 bg-white/50 p-3">
                <div className="overflow-hidden rounded-lg">
                  <CreatorLearningPathCardThumbnail
                    src={null}
                    title={document.title || 'Lộ trình mới'}
                    index={0}
                    badgeLabel=""
                  />
                </div>
                <p className="text-xs text-muted-foreground">Chưa có ảnh bìa riêng. Hệ thống sẽ ưu tiên ảnh từ video hoặc cho phép bạn tải ảnh bìa ở trên.</p>
              </div>
            )}
          </div>
          <div className="space-y-1.5 text-sm font-medium sm:col-span-2"><label htmlFor="path-description">Mô tả</label>
            <Textarea id="path-description" value={document.description} maxLength={2000} rows={3} onChange={(event) => updateDocument((current) => ({ ...current, description: event.target.value }))} placeholder="Lộ trình giúp người học hiểu và thực hành điều gì?" />
          </div>
          <div className="space-y-1.5 text-sm font-medium sm:col-span-2"><label htmlFor="path-goal">Mục tiêu</label>
            <Textarea id="path-goal" value={document.goal} maxLength={1000} rows={2} onChange={(event) => updateDocument((current) => ({ ...current, goal: event.target.value }))} placeholder="Kết quả mong đợi sau khi tự chọn các nội dung trong lộ trình." />
          </div>
          <div className="flex flex-col gap-1.5 text-sm font-medium"><label htmlFor="path-audience">Đối tượng phù hợp</label>
            <SoftSelect id="path-audience" aria-label="Đối tượng phù hợp" value={document.targetAudience} onValueChange={value => updateDocument(current => ({ ...current, targetAudience: value }))} disabled={busy} placeholder="Chọn nhóm người học" options={[
              ...AUDIENCE_OPTIONS.map(value => ({ value, label: value })),
              ...(document.targetAudience && !AUDIENCE_OPTIONS.includes(document.targetAudience) ? [{ value: document.targetAudience, label: document.targetAudience }] : []),
            ]} />
          </div>
          <label className="space-y-1.5 text-sm font-medium">Ước lượng thời gian (giờ)
            <Input type="number" min="0" max="10000" step="0.5" value={document.estimatedHours ?? ''} onChange={(event) => updateDocument((current) => ({ ...current, estimatedHours: event.target.value === '' ? null : Number(event.target.value) }))} placeholder="Không bắt buộc" />
          </label>
          <div className="flex flex-col gap-3 sm:col-span-2" role="group" aria-labelledby="path-outcomes-heading">
            <h3 id="path-outcomes-heading" className="text-sm font-semibold">Bạn sẽ nhận được gì từ khóa học?</h3>
            <p className="text-xs text-muted-foreground">Mỗi ý là một kết quả hoặc kỹ năng người học nhận được. Những nội dung này sẽ xuất hiện trên trang chi tiết lộ trình.</p>
            {(document.learningOutcomes ?? []).map((outcome, index) => <div key={index} className="flex min-w-0 items-start gap-2">
              <label className="min-w-0 flex-1"><span className="sr-only">Kết quả nhận được {index + 1}</span><Input id={`path-outcome-${index}`} value={outcome} maxLength={CREATOR_PATH_MAX_LEARNING_OUTCOME_LENGTH} onChange={event => updateDocument(current => ({ ...current, learningOutcomes: (current.learningOutcomes ?? []).map((item, position) => position === index ? event.target.value : item) }))} placeholder={`Ý ${index + 1}: Ví dụ xây dựng API có kiểm soát quyền`} /></label>
              <IconButton type="button" aria-label={`Xóa kết quả ${index + 1}`} onClick={() => updateDocument(current => ({ ...current, learningOutcomes: current.learningOutcomes?.filter((_, position) => position !== index) }))}><Trash2 /></IconButton>
            </div>)}
            <Button id="path-outcomes-add" type="button" variant="outline" className="self-start" disabled={(document.learningOutcomes?.length ?? 0) >= CREATOR_PATH_MAX_LEARNING_OUTCOMES} onClick={() => updateDocument(current => ({ ...current, learningOutcomes: [...(current.learningOutcomes ?? []), ''] }))}><Plus />Thêm ý</Button>
          </div>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Cách học lộ trình
            <Select aria-label="Cách học lộ trình" className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm" value={document.learningMode ?? 'FREE'} onChange={(event) => updateDocument((current) => ({ ...current, learningMode: event.target.value as 'FREE' | 'SEQUENTIAL' }))}>
              <option value="FREE">Tự do — có thể mở bất kỳ Content nào</option>
              <option value="SEQUENTIAL">Tuần tự — hoàn thành Content trước để mở Content tiếp theo</option>
            </Select>
          </label>
        </CardContent></Card>

        <section id="path-curriculum" aria-labelledby="stages-heading" className="scroll-mt-6 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="stages-heading" tabIndex={-1} className="flex items-center gap-3 text-lg font-semibold"><span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-sm font-medium tabular-nums text-primary">2</span>Các chặng</h2><p className="mt-1 text-sm text-muted-foreground">{(document.learningMode ?? 'FREE') === 'SEQUENTIAL' ? 'Người học hoàn thành Content theo thứ tự; Content sau sẽ mở khi Content trước hoàn tất.' : 'Người học có thể mở bất kỳ Content nào; thứ tự là gợi ý.'}</p></div>
            <div className="flex gap-2"><Button type="button" variant="outline" onClick={() => setShowPreview((current) => !current)}>{showPreview ? 'Đóng xem trước' : 'Xem trước'}</Button><Button type="button" variant="outline" onClick={() => updateDocument((current) => ({ ...current, stages: [...current.stages, { id: crypto.randomUUID(), title: 'Chặng mới', entries: [] }] }))}><Plus className="mr-2 size-4" aria-hidden="true" />Thêm chặng</Button></div>
          </div>
          {showPreview && <Card aria-label="Bản xem trước lộ trình" className="border-primary/15 bg-primary/[0.03] shadow-none"><CardHeader><CardTitle>{document.title || 'Lộ trình chưa có tên'}</CardTitle>{document.description && <CardDescription>{document.description}</CardDescription>}</CardHeader><CardContent className="space-y-4">
            {document.stages.map((stage, index) => <section key={stage.id} className="space-y-2"><h3 className="font-semibold">{index + 1}. {stage.title}</h3>{stage.description && <p className="text-sm text-muted-foreground">{stage.description}</p>}<ol className="list-decimal space-y-2 pl-5">{stage.entries.map((entry) => <li key={entry.id} className="text-sm"><span className="font-medium">{entry.kind === 'CONTENT' ? contentById.get(entry.contentId)?.title ?? 'Content chưa chọn' : entry.kind === 'COURSE' ? courseById.get(entry.courseId)?.title ?? 'Khóa học chưa chọn' : entry.kind === 'SYSTEM_ITEM' ? itemById.get(entry.itemId)?.title ?? 'Item chưa chọn' : entry.title}</span>{entry.context && <p className="text-muted-foreground">{entry.context}</p>}</li>)}</ol></section>)}
            {document.stages.length === 0 && <p className="text-sm text-muted-foreground">Thêm chặng để xem nội dung lộ trình.</p>}
          </CardContent></Card>}
          {document.stages.map((stage, stageIndex) => (
            <Card key={stage.id} className="rounded-2xl border-border/60 bg-white/80 shadow-none"><CardHeader className="grid min-w-0 grid-cols-1 gap-4 space-y-0 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="flex min-w-0 flex-1 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-sm font-semibold tabular-nums text-muted-foreground" aria-hidden="true">{stageIndex + 1}</span><label className="min-w-0 flex-1"><span className="sr-only">Tên chặng {stageIndex + 1}</span><Input id={`stage-title-${stage.id}`} value={stage.title} maxLength={200} onChange={(event) => setStage(stageIndex, (current) => ({ ...current, title: event.target.value }))} /></label></div>
              <div className="flex shrink-0 items-center justify-end gap-1" role="group" aria-label={`Sắp xếp chặng ${stageIndex + 1}`}>
                <IconButton type="button" aria-label={`Chuyển chặng ${stageIndex + 1} lên`} disabled={stageIndex === 0} onClick={() => updateDocument((current) => ({ ...current, stages: moveItem(current.stages, stageIndex, -1) }))}><ArrowUp aria-hidden="true" /></IconButton>
                <IconButton type="button" aria-label={`Chuyển chặng ${stageIndex + 1} xuống`} disabled={stageIndex === document.stages.length - 1} onClick={() => updateDocument((current) => ({ ...current, stages: moveItem(current.stages, stageIndex, 1) }))}><ArrowDown aria-hidden="true" /></IconButton>
                <IconButton type="button" aria-label={`Xóa chặng ${stageIndex + 1}`} onClick={() => updateDocument((current) => ({ ...current, stages: current.stages.filter((_, index) => index !== stageIndex) }))}><Trash2 aria-hidden="true" /></IconButton>
              </div>
              <div className="min-w-0 space-y-1 text-sm font-medium sm:col-span-2"><label htmlFor={`stage-description-${stage.id}`}>Mô tả chặng</label><Textarea id={`stage-description-${stage.id}`} value={stage.description ?? ''} maxLength={1000} rows={2} onChange={(event) => setStage(stageIndex, (current) => ({ ...current, description: event.target.value }))} placeholder="Mô tả ngắn nội dung của chặng." /></div>
            </CardHeader>
              <CardContent className="space-y-6">
                {stage.entries.map((entry, entryIndex) => {
                  const contentRef = entry.kind === 'CONTENT' ? contentById.get(entry.contentId) : undefined;
                  const courseRef = entry.kind === 'COURSE' ? courseById.get(entry.courseId) : undefined;
                  const itemRef = entry.kind === 'SYSTEM_ITEM' ? itemById.get(entry.itemId) : undefined;
                  const entryTitle = entry.kind === 'CONTENT'
                    ? (contentRef?.title ?? 'Chưa chọn Content')
                    : entry.kind === 'COURSE'
                      ? (courseRef?.title ?? 'Chưa chọn Khóa học')
                      : entry.kind === 'SYSTEM_ITEM'
                        ? (itemRef?.title ?? 'Chưa chọn Item Roadmap')
                        : (entry.title || 'Tài liệu tham khảo');
                  const entryThumb = entry.kind === 'CONTENT'
                    ? contentRef?.thumbnailUrl
                    : entry.kind === 'COURSE'
                      ? courseRef?.thumbnailUrl
                      : null;

                  return (
                  <div key={entry.id} className="grid min-w-0 grid-cols-1 gap-4 border-t border-border/60 pt-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
                        <CreatorContentEntryThumbnail
                          src={entryThumb}
                          title={entryTitle}
                          kind={entry.kind}
                          contentFormat={contentRef?.contentFormat}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-medium tabular-nums text-muted-foreground">Nội dung {stageIndex + 1}.{entryIndex + 1}</p>
                          <p className="truncate text-sm font-semibold text-foreground">{entryTitle}</p>
                          {entry.kind === 'CONTENT' && entry.contentId ? (
                            <Link
                              href={`/creator/studio/contents/${encodeURIComponent(entry.contentId)}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                            >
                              Mở Content<ExternalLink className="size-3" aria-hidden="true" />
                            </Link>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center justify-end gap-1" role="group" aria-label={`Sắp xếp nội dung ${stageIndex + 1}.${entryIndex + 1}`}>
                        <IconButton type="button" aria-label={`Chuyển mục ${entryIndex + 1} lên trong chặng ${stageIndex + 1}`} disabled={entryIndex === 0} onClick={() => setStage(stageIndex, (current) => ({ ...current, entries: moveItem(current.entries, entryIndex, -1) }))}><ArrowUp aria-hidden="true" /></IconButton>
                        <IconButton type="button" aria-label={`Chuyển mục ${entryIndex + 1} xuống trong chặng ${stageIndex + 1}`} disabled={entryIndex === stage.entries.length - 1} onClick={() => setStage(stageIndex, (current) => ({ ...current, entries: moveItem(current.entries, entryIndex, 1) }))}><ArrowDown aria-hidden="true" /></IconButton>
                        <IconButton type="button" aria-label={`Xóa mục ${entryIndex + 1} trong chặng ${stageIndex + 1}`} onClick={() => setStage(stageIndex, (current) => ({ ...current, entries: current.entries.filter((_, index) => index !== entryIndex) }))}><Trash2 aria-hidden="true" /></IconButton>
                      </div>
                    </div>
                    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="space-y-1 text-sm font-medium">Loại nội dung
                        <SoftSelect
                          id={`entry-kind-${entry.id}`}
                          size="sm"
                          value={entry.kind === 'EXTERNAL_FREE' ? entry.kind : entrySelection(entry)}
                          options={[
                            { value: '', label: 'Chọn Content từ thư viện' },
                            ...((document.schemaVersion === 2 || entry.kind === 'CONTENT')
                              ? references.contents.filter((content) => content.id === (entry.kind === 'CONTENT' ? entry.contentId : '') || !document.stages.some((stage) => stage.entries.some((other) => other.id !== entry.id && other.kind === 'CONTENT' && other.contentId === content.id))).map((content) => ({
                                  value: `CONTENT:${content.id}`,
                                  label: content.title,
                                  group: 'Content của bạn',
                                }))
                              : []),
                            ...(document.schemaVersion !== 2
                              ? [
                                  ...references.courses.map((course) => ({
                                    value: `COURSE:${course.id}`,
                                    label: `${course.title} · ${course.price > 0 ? 'Có phí' : 'Miễn phí'}`,
                                    group: 'Course đã xuất bản của bạn',
                                  })),
                                  ...references.items.map((item) => ({
                                    value: `SYSTEM_ITEM:${item.id}`,
                                    label: item.title,
                                    group: 'Item trong Roadmap chuẩn',
                                  })),
                                  { value: 'EXTERNAL_FREE', label: 'Liên kết học miễn phí' },
                                ]
                              : []),
                          ]}
                          onValueChange={(value) => {
                            if (value === 'EXTERNAL_FREE') { setEntry(stageIndex, entryIndex, (current) => ({ ...newEntry('EXTERNAL_FREE'), id: current.id })); return; }
                            const [kind, referenceId] = value.split(':', 2);
                            if (kind === 'CONTENT') {
                              const content = references.contents.find((item) => item.id === referenceId);
                              if (content) setEntry(stageIndex, entryIndex, (current) => ({ id: current.id, kind: 'CONTENT', contentId: content.id, context: current.context }));
                            }
                            if (kind === 'COURSE') setEntry(stageIndex, entryIndex, (current) => ({ id: current.id, kind: 'COURSE', courseId: referenceId ?? '', context: current.context }));
                            if (kind === 'SYSTEM_ITEM') setEntry(stageIndex, entryIndex, (current) => ({ id: current.id, kind: 'SYSTEM_ITEM', itemId: referenceId ?? '', context: current.context }));
                          }}
                        />
                      </label>
                      {entry.kind === 'EXTERNAL_FREE' ? <label className="space-y-1 text-sm font-medium">Tên tài liệu
                        <Input value={entry.title} maxLength={200} onChange={(event) => setEntry(stageIndex, entryIndex, (current) => current.kind === 'EXTERNAL_FREE' ? { ...current, title: event.target.value } : current)} />
                      </label> : <div className="flex items-end text-xs text-muted-foreground">{entry.kind === 'CONTENT' ? 'Bài học từ thư viện Content của bạn.' : 'Nội dung được liên kết giữ nguyên quyền truy cập hiện có.'}</div>}
                      {entry.kind === 'EXTERNAL_FREE' && <label className="space-y-1 text-sm font-medium sm:col-span-2">Địa chỉ HTTPS
                        <Input type="url" inputMode="url" value={entry.url} maxLength={2048} onChange={(event) => setEntry(stageIndex, entryIndex, (current) => current.kind === 'EXTERNAL_FREE' ? { ...current, url: event.target.value } : current)} placeholder="https://example.org/resource" />
                      </label>}
                      <div className="space-y-1 text-sm font-medium sm:col-span-2"><label htmlFor={`entry-context-${entry.id}`}>Vì sao nội dung này hữu ích?</label>
                        <Textarea id={`entry-context-${entry.id}`} value={entry.context} maxLength={1000} rows={2} onChange={(event) => setEntry(stageIndex, entryIndex, (current) => ({ ...current, context: event.target.value }))} />
                      </div>
                    </div>
                  </div>
                  );
                })}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => setStage(stageIndex, (current) => ({ ...current, entries: [...current.entries, newEntry(document.schemaVersion === 2 ? 'CONTENT' : 'COURSE')] }))}><Plus className="mr-2 size-4" aria-hidden="true" />Thêm nội dung</Button>
                </div>
              </CardContent>
            </Card>
          ))}
          {document.stages.length === 0 && <div className="rounded-lg border border-dashed bg-white/40 p-6 text-sm text-muted-foreground">Chưa có chặng. Thêm chặng để sắp xếp nội dung.</div>}
        </section>


        {document.schemaVersion === 2 && <Card id="path-pricing" className="scroll-mt-6 rounded-2xl border-border/60 bg-white/80 shadow-none"><CardHeader><h2 className="flex items-center gap-3 text-lg font-semibold"><span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-sm font-medium tabular-nums text-primary">3</span>Giá lộ trình và học thử</h2><CardDescription>Người học trả một lần cho toàn bộ lộ trình, bao gồm các bài bổ sung sau khi xuất bản.</CardDescription></CardHeader><CardContent className="space-y-4">
          <div className="space-y-2"><label htmlFor="creator-path-price" className="text-sm font-semibold">Giá lộ trình (VND)</label>
            <Input id="creator-path-price" type="number" min={0} max={1_000_000_000} step={1} value={document.priceVnd ?? ''} onChange={event => updateDocument(current => ({ ...current, pricingModel: 'PATH_FIXED', priceVnd: event.target.value === '' ? undefined : Number(event.target.value) }))} />
            <p className="text-xs text-muted-foreground">Nhập 0 để ghi danh miễn phí. Giá mới áp dụng cho lượt mua mới sau khi xuất bản.</p></div>
          <div className="space-y-2"><label htmlFor="creator-path-trial" className="text-sm font-semibold">Bài học thử</label>
            <Select id="creator-path-trial" value={document.trialContentId ?? ''} onChange={event => updateDocument(current => ({ ...current, trialContentId: event.target.value || undefined }))}>
              <option value="">Mặc định: Content đầu tiên</option>
              {[...new Set(document.stages.flatMap(stage => stage.entries.flatMap(entry => entry.kind === 'CONTENT' && entry.contentId ? [entry.contentId] : [])))].map(id => <option key={id} value={id}>{references.contents.find(content => content.id === id)?.title ?? id}</option>)}
            </Select><p className="text-xs text-muted-foreground">Chỉ bài này được học thử trước khi mua lộ trình.</p></div>
        </CardContent></Card>}

        <Card id="path-qa" className="scroll-mt-6 rounded-2xl border-border/60 bg-white/80 shadow-none"><CardHeader><h2 className="flex items-center gap-3 text-lg font-semibold"><span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-sm font-medium tabular-nums text-primary">{document.schemaVersion === 2 ? 4 : 3}</span>Cài đặt hỏi đáp (Q&amp;A)</h2><CardDescription>Bật hoặc tắt tiếp nhận hỏi đáp cho toàn bộ lộ trình.</CardDescription></CardHeader><CardContent className="flex flex-col gap-3">
          <Button asChild variant="outline" className="self-start"><Link href={`/creator/studio/learning-paths/${encodeURIComponent(path.id)}/faqs`}>Quản lý FAQ của lộ trình</Link></Button>
          <Checkbox id="path-qa-enabled" label="Bật Q&A cho toàn bộ lộ trình" checked={path.qaEnabled === true} indeterminate={path.qaEnabled == null} disabled={busy} onChange={event => chooseQaConfiguration(event.target.checked ? 'ENABLED' : 'DISABLED')} />
          <p className="text-sm text-muted-foreground">{path.qaEnabled == null ? 'Lộ trình đang giữ cài đặt hỏi đáp của từng nội dung. Chọn để bật Q&A cho toàn bộ lộ trình; bỏ chọn để tắt.' : path.qaEnabled ? 'Khi bật Q&A, học viên có thể đặt câu hỏi và trao đổi với Creator tại tất cả nội dung thuộc lộ trình này, bao gồm nội dung miễn phí và trả phí.' : 'Q&A sẽ ngừng tiếp nhận câu hỏi và phản hồi mới khi tắt. Lịch sử hỏi đáp trước đó vẫn được lưu giữ.'}</p>
          <p className="text-xs text-muted-foreground">{new Set(document.stages.flatMap((stage) => stage.entries.flatMap((entry) => entry.kind === 'CONTENT' ? [entry.contentId] : []))).size} Content trong bản nháp · Cài đặt được lưu ngay và áp dụng cho các phiên bản lộ trình đã xuất bản.</p>
          {savingQaConfiguration ? <p role="status" className="text-sm">Đang lưu cài đặt...</p> : null}{qaConfigurationError ? <p role="alert" className="text-sm text-destructive">{qaConfigurationError}</p> : null}
        </CardContent></Card>
        <ConfirmDialog isOpen={disableQaConfirmationOpen} onClose={() => setDisableQaConfirmationOpen(false)} onConfirm={() => saveQaConfiguration(false)} title="Tắt tiếp nhận hỏi đáp?" message="Học viên sẽ không thể gửi câu hỏi hoặc phản hồi mới trong lộ trình. Lịch sử trao đổi vẫn được giữ và có thể tiếp tục khi bạn bật lại." confirmLabel="Tắt hỏi đáp" loading={savingQaConfiguration} />

        </fieldset>
        <aside className="hidden xl:block"><nav aria-label="Các bước tạo lộ trình" className="sticky top-6 flex flex-col gap-3">
          <p className="text-sm font-semibold">Các bước tạo lộ trình</p>
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm text-muted-foreground">
            {editorSections.filter(({ id }) => id !== 'path-admin-feedback').map(({ id, label }) => <li key={id}><a href={`#${id}`} onClick={(event) => navigateToEditorSection(event, id)} aria-current={activeEditorSection === id ? 'location' : undefined} className={`block rounded-lg px-2 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeEditorSection === id ? 'bg-primary/10 font-semibold text-primary' : 'hover:bg-primary/5 hover:text-primary'}`}>{label}</a></li>)}
          </ol>
          {path.publicRevision !== null && <a href="#path-admin-feedback" onClick={(event) => navigateToEditorSection(event, 'path-admin-feedback')} aria-current={activeEditorSection === 'path-admin-feedback' ? 'location' : undefined} className={`rounded-lg px-2 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeEditorSection === 'path-admin-feedback' ? 'bg-primary/10 font-semibold text-primary' : 'text-muted-foreground hover:text-primary'}`}>Phản hồi riêng với Admin</a>}
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Thay đổi được tự lưu sau khi bạn dừng nhập. Xuất bản khi đã hoàn tất kiểm tra.</p>
        </nav></aside>
        </div>
        {path.publicRevision !== null && <div id="path-admin-feedback" className="scroll-mt-6"><CreatorLearningPathFeedback key={path.id} pathId={path.id} publicRevision={path.publicRevision} /></div>}

        <footer aria-label="Thao tác lộ trình" className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/60 bg-background/95 p-4 shadow-sm backdrop-blur">
          <div className="flex flex-wrap gap-2">
            {path.publicFingerprint && !path.archivedAt && path.moderationStatus !== 'HIDDEN' && <Button asChild variant="ghost" size="sm"><Link href={`/creator-paths/${encodeURIComponent(path.slug)}`}><ExternalLink className="mr-2 size-4" aria-hidden="true" />Xem bản công khai</Link></Button>}
            {path.publicFingerprint && !path.archivedAt && <Button onClick={archivePath} disabled={busy} variant="ghost" size="sm">Lưu trữ lộ trình</Button>}
            <Button type="button" onClick={() => void saveDraft()} disabled={busy} loading={saving} variant="outline"><Save aria-hidden="true" />{canRetrySave ? 'Thử lại' : 'Lưu ngay'}</Button>
            <Button type="button" onClick={() => void publishCurrentDraft()} disabled={busy || !path.draftFingerprint} loading={publishing} aria-label="Xuất bản lộ trình">{path.archivedAt ? 'Xuất bản lại' : 'Xuất bản'}</Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
