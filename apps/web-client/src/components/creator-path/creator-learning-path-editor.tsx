'use client';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, Image as ImageIcon, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import type {
  CreatorLearningPathDocument,
  CreatorLearningPathEntry,
  CreatorLearningPathOwnerDto,
  CreatorLearningPathReferencesDto,
  CreatorLearningPathStage,
} from '@lms/types';
import {
  archiveCreatorLearningPathAction,
  getCreatorLearningPathAction,
  getCreatorLearningPathReferencesAction,
  publishCreatorLearningPathAction,
  generateCreatorPathThumbnailAction,
  saveCreatorLearningPathAction,
  updateCreatorLearningPathQaConfigurationAction,
} from '@/app/actions/creator-learning-path';
import { confirmMediaUploadAction, requestCreatorPathThumbnailUploadAction } from '@/app/actions/instructor/media';
import { CreatorThumbnailPicker } from '@/components/instructor/course-authoring/creator-thumbnail-picker';
import { CreatorLearningPathFeedback } from '@/components/creator-path/creator-learning-path-feedback';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';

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

export function CreatorLearningPathEditor({ pathId }: { pathId: string }) {
  const [path, setPath] = useState<CreatorLearningPathOwnerDto | null>(null);
  const [document, setDocument] = useState<CreatorLearningPathDocument>(EMPTY_DOCUMENT);
  const [references, setReferences] = useState<CreatorLearningPathReferencesDto>({ courses: [], contents: [], items: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingQaConfiguration, setSavingQaConfiguration] = useState(false);
  const [disableQaConfirmationOpen, setDisableQaConfirmationOpen] = useState(false);
  const [canRetrySave, setCanRetrySave] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [referenceError, setReferenceError] = useState<string | null>(null);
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
  const generationSequence = useRef(0);
  const titleRef = useRef(document.title);
  const documentJson = useMemo(() => JSON.stringify(document), [document]);

  useEffect(() => {
    let active = true;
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
        setDocument(pathResult.data.document);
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
      } else {
        setReferenceError(safeCreatorActionError(referenceResult.code, 'Không tải được danh sách nội dung tham chiếu.'));
      }
      setLoading(false);
    }).catch(() => {
      if (active) { setError('Không thể kết nối để tải bản nháp.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [pathId, attempt]);

  useEffect(() => () => {
    if (generatedThumbnail?.url) URL.revokeObjectURL(generatedThumbnail.url);
  }, [generatedThumbnail?.url]);

  function updateDocument(update: (current: CreatorLearningPathDocument) => CreatorLearningPathDocument) {
    pendingSave.current = null;
    setCanRetrySave(false);
    setNotice(null);
    setDocument(update);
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

  async function saveDraft(): Promise<CreatorLearningPathOwnerDto | null> {
    if (!path || saving || thumbnailUploading || publishing) return null;
    if (document.schemaVersion === 2 && (document.priceVnd === undefined || !Number.isSafeInteger(document.priceVnd) || document.priceVnd < 0)) {
      setError('Nhập giá lộ trình hợp lệ. Nhập 0 nếu lộ trình miễn phí.');
      return null;
    }
    const invalidCourseReference = findInvalidCourseReference(document);
    if (invalidCourseReference) {
      setError(`Chặng ${invalidCourseReference.stageNumber}, mục ${invalidCourseReference.entryNumber}: hãy chọn nội dung hợp lệ hoặc xóa mục này trước khi lưu.`);
      setNotice(null);
      return null;
    }
    const pending = pendingSave.current?.documentJson === documentJson
      ? pendingSave.current
      : { commandId: crypto.randomUUID(), documentJson };
    pendingSave.current = pending;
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
          setCanRetrySave(result.code === 503);
        }
        setError(safeCreatorActionError(result.code, 'Chưa lưu được bản nháp. Nội dung đang nhập vẫn được giữ lại.'));
        return null;
      }
      if (result.data.draftRevision !== path.draftRevision) invalidateThumbnailRequest();
      setPath(result.data);
      setThumbnailUrl(result.data.thumbnailUrl ?? null);
      pendingSave.current = null;
      setCanRetrySave(false);
      setConflict(null);
      setNotice('Đã lưu bản nháp.');
      return result.data;
    } catch {
      setCanRetrySave(true);
      setError('Không thể kết nối để lưu. Nội dung đang nhập được giữ lại; hãy thử lưu lại.');
      return null;
    } finally {
      setSaving(false);
    }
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
    if (!path || publishing || saving || thumbnailUploading) return;
    setError(null);
    setNotice(null);
    try {
      const current = !path.offerNeedsSave && documentJson === JSON.stringify(path.document) ? path : await saveDraft();
      if (!current) return;
      if (!current.draftFingerprint) {
        setError('Chưa xác định được phiên bản bản nháp. Hãy tải lại lộ trình rồi thử xuất bản.');
        return;
      }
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
        setError(safeCreatorActionError(result.code, 'Chưa xuất bản được lộ trình.'));
        return;
      }
      pendingPublish.current = null;
      setNotice(result.data.moderationStatus === 'HIDDEN'
        ? 'Lộ trình đã được xuất bản, nhưng vẫn bị Admin ẩn khỏi danh mục. Chỉ Admin mới có thể mở lại.'
        : 'Lộ trình đã được xuất bản.');
      setLoading(true);
      setAttempt((value) => value + 1);
    } catch {
      setError('Không thể kết nối để xuất bản. Hãy thử lại; mã thao tác vẫn được giữ nguyên.');
    } finally {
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
    setStage(stageIndex, (stage) => ({ ...stage, entries: stage.entries.map((entry, position) => position === entryIndex ? update(entry) : entry) }));
  }

  if (loading) return <main className="glass-page min-h-screen px-4 py-10 text-foreground"><div className="mx-auto max-w-5xl" role="status" aria-live="polite">Đang tải bản nháp Creator…</div></main>;
  if (error && !path) return <main className="glass-page min-h-screen px-4 py-10 text-foreground"><div className="mx-auto max-w-3xl space-y-4"><div role="alert" className="rounded-lg border border-destructive/30 bg-white/70 p-5 text-sm">{error}</div><Button variant="outline" onClick={() => { setLoading(true); setAttempt((value) => value + 1); }}>Thử tải lại</Button><Button asChild variant="ghost"><Link href="/creator/studio/learning-paths">Quay lại danh sách</Link></Button></div></main>;
  if (!path) return null;

  return (
    <div className="min-w-0 text-foreground">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button asChild variant="ghost" size="sm"><Link href="/creator/studio/learning-paths"><ArrowLeft className="mr-2 size-4" aria-hidden="true" />Lộ trình của tôi</Link></Button>
          <div className="flex flex-wrap items-center gap-2">
            {path.moderationStatus === 'HIDDEN' && <StatusBadge status="SUSPENDED" customLabel="Admin đã ẩn khỏi danh mục" />}
            {path.archivedAt && <StatusBadge status="ARCHIVED" customLabel="Creator đã lưu trữ" />}
            {path.moderationStatus !== 'HIDDEN' && !path.archivedAt && <StatusBadge
              status={path.status === 'PUBLISHED' ? 'PUBLISHED' : path.status === 'ARCHIVED' ? 'ARCHIVED' : 'DRAFT'}
              customLabel={STATUS_LABELS[path.status] ?? 'Bản nháp'}
            />}
            <span className="text-sm text-muted-foreground">Bản sửa {path.draftRevision}</span>
          </div>
        </div>
        <header className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Creator Studio · Lộ trình</p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Biên tập lộ trình</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{document.schemaVersion === 2
            ? 'Chọn Content đã xuất bản của bạn rồi sắp xếp theo chặng và thứ tự gợi ý. Người học vẫn có thể mở bất kỳ bài nào.'
            : 'Đây là lộ trình lịch sử. Các liên kết Course và Item tiếp tục dùng quyền truy cập, phiên bản và nội dung gốc.'}</p>
        </header>

        {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
        {notice && <p role="status" aria-live="polite" className="rounded-lg border border-emerald-700/20 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
        {path.moderationStatus === 'HIDDEN' && <section role="status" aria-label="Trạng thái ẩn của Admin" className="rounded-xl border border-amber-700/25 bg-amber-50 p-4 text-sm text-amber-950">
          <h2 className="font-semibold">Admin đã ẩn lộ trình khỏi danh mục công khai</h2>
          <p className="mt-1 whitespace-pre-wrap">{path.moderationReason || 'Admin chưa ghi lý do.'}</p>
          <p className="mt-2">Xuất bản bản mới không gỡ trạng thái ẩn. Chỉ Admin mới có thể mở lại lộ trình.</p>
        </section>}

        {document.schemaVersion === 2 && <Card><CardHeader><CardTitle>Giá lộ trình và học thử</CardTitle><CardDescription>Người học trả một lần cho toàn bộ lộ trình, bao gồm các bài bổ sung sau khi xuất bản.</CardDescription></CardHeader><CardContent className="space-y-4">
          <div className="space-y-2"><label htmlFor="creator-path-price" className="text-sm font-semibold">Giá lộ trình (VND)</label>
            <Input id="creator-path-price" type="number" min={0} max={1000000000} step={1} value={document.priceVnd ?? ''} onChange={event => updateDocument(current => ({ ...current, pricingModel: 'PATH_FIXED', priceVnd: event.target.value === '' ? undefined : Number(event.target.value) }))} />
            <p className="text-xs text-muted-foreground">Nhập 0 để ghi danh miễn phí. Giá mới áp dụng cho lượt mua mới sau khi xuất bản.</p></div>
          <div className="space-y-2"><label htmlFor="creator-path-trial" className="text-sm font-semibold">Bài học thử</label>
            <Select id="creator-path-trial" value={document.trialContentId ?? ''} onChange={event => updateDocument(current => ({ ...current, trialContentId: event.target.value || undefined }))}>
              <option value="">Mặc định: Content đầu tiên</option>
              {[...new Set(document.stages.flatMap(stage => stage.entries.flatMap(entry => entry.kind === 'CONTENT' && entry.contentId ? [entry.contentId] : [])))].map(id => <option key={id} value={id}>{references.contents.find(content => content.id === id)?.title ?? id}</option>)}
            </Select><p className="text-xs text-muted-foreground">Chỉ bài này được học thử trước khi mua lộ trình.</p></div>
        </CardContent></Card>}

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
            setPath(conflict); setDocument(conflict.document); pendingSave.current = null; setCanRetrySave(false); setConflict(null); setError(null);
          }}>Nạp revision {conflict.draftRevision} vào biểu mẫu</Button>
        </CardContent></Card>}

        {referenceError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-700/25 bg-amber-50 p-4 text-sm text-amber-950"><span>{referenceError}</span><Button variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)}>Tải lại danh sách</Button></div>}

        <Card className="border-white/70 bg-white/65 shadow-sm"><CardHeader><CardTitle>Thông tin lộ trình</CardTitle></CardHeader><CardContent className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Tên lộ trình
            <Input value={document.title} maxLength={150} onChange={(event) => updateTitle(event.target.value)} placeholder="Ví dụ: Nền tảng phát triển Frontend" />
          </label>
          <div className="space-y-3 sm:col-span-2">
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Ảnh bìa lộ trình</p>
              <p className="text-xs text-muted-foreground">Tải ảnh bìa lên hoặc dùng tiêu đề lộ trình để tạo ảnh bằng AI.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CreatorThumbnailPicker aspectRatio={15 / 4} outputWidth={1200} filename="creator-path-thumbnail.webp" showUploadFailure={false} disabled={thumbnailUploading || saving || publishing} onConfirm={attachThumbnail} />
              <Button type="button" variant="outline" disabled={thumbnailGenerating || thumbnailUploading || saving || publishing || document.title.trim().length < 3} onClick={() => void generateThumbnail()}>
                <Sparkles className="mr-2 size-4" aria-hidden="true" />{thumbnailGenerating ? 'Đang tạo ảnh…' : 'Tạo ảnh từ tiêu đề'}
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
            ) : thumbnailUrl ? (
              <div className="space-y-2 rounded-xl border border-border/70 bg-white/60 p-3">
                <img src={thumbnailUrl} alt="Ảnh bìa hiện tại của lộ trình" className="aspect-[15/4] w-full rounded-lg object-cover" />
                <Button type="button" size="sm" variant="ghost" disabled={thumbnailUploading || saving || publishing} onClick={() => {
                  invalidateThumbnailRequest();
                  updateDocument((current) => { const next = { ...current }; delete next.thumbnailMediaId; return next; });
                  setThumbnailUrl(null);
                  setNotice('Đã gỡ ảnh bìa khỏi bản nháp. Hãy lưu để áp dụng thay đổi.');
                }}><Trash2 className="mr-2 size-4" aria-hidden="true" />Gỡ ảnh bìa</Button>
              </div>
            ) : null}
          </div>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Mô tả
            <Textarea value={document.description} maxLength={2000} rows={3} onChange={(event) => updateDocument((current) => ({ ...current, description: event.target.value }))} placeholder="Lộ trình giúp người học hiểu và thực hành điều gì?" />
          </label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Mục tiêu
            <Textarea value={document.goal} maxLength={1000} rows={2} onChange={(event) => updateDocument((current) => ({ ...current, goal: event.target.value }))} placeholder="Kết quả mong đợi sau khi tự chọn các nội dung trong lộ trình." />
          </label>
          <label className="space-y-1.5 text-sm font-medium">Đối tượng phù hợp
            <Input value={document.targetAudience} maxLength={1000} onChange={(event) => updateDocument((current) => ({ ...current, targetAudience: event.target.value }))} placeholder="Người mới bắt đầu…" />
          </label>
          <label className="space-y-1.5 text-sm font-medium">Ước lượng thời gian (giờ)
            <Input type="number" min="0" max="10000" step="0.5" value={document.estimatedHours ?? ''} onChange={(event) => updateDocument((current) => ({ ...current, estimatedHours: event.target.value === '' ? null : Number(event.target.value) }))} placeholder="Không bắt buộc" />
          </label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Kiến thức đầu vào
            <Input value={document.prerequisites.join(', ')} onChange={(event) => updateDocument((current) => ({ ...current, prerequisites: event.target.value.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 20) }))} placeholder="Phân tách bằng dấu phẩy" />
          </label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Cách học lộ trình
            <Select aria-label="Cách học lộ trình" className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm" value={document.learningMode ?? 'FREE'} onChange={(event) => updateDocument((current) => ({ ...current, learningMode: event.target.value as 'FREE' | 'SEQUENTIAL' }))}>
              <option value="FREE">Tự do — có thể mở bất kỳ Content nào</option>
              <option value="SEQUENTIAL">Tuần tự — hoàn thành Content trước để mở Content tiếp theo</option>
            </Select>
          </label>
        </CardContent></Card>

        <Card><CardHeader><CardTitle>Cài đặt hỏi đáp (Q&amp;A)</CardTitle><CardDescription>Bật hoặc tắt tiếp nhận hỏi đáp cho toàn bộ lộ trình.</CardDescription></CardHeader><CardContent className="flex flex-col gap-3">
          <Button asChild variant="outline" className="self-start"><Link href={`/creator/studio/learning-paths/${encodeURIComponent(path.id)}/faqs`}>Quản lý FAQ của lộ trình</Link></Button>
          <label className="flex flex-col gap-2 text-sm font-medium">Tiếp nhận hỏi đáp
            <SoftSelect aria-label="Cài đặt hỏi đáp lộ trình" className="h-10 rounded-xl border border-input bg-background px-3" disabled={savingQaConfiguration} value={path.qaEnabled == null ? '' : path.qaEnabled ? 'ENABLED' : 'DISABLED'} placeholder="Chọn bật hoặc tắt hỏi đáp" onValueChange={chooseQaConfiguration} options={[{ value: 'ENABLED', label: 'Bật hỏi đáp cho toàn bộ lộ trình' }, { value: 'DISABLED', label: 'Tắt tiếp nhận hỏi đáp' }]} />
          </label>
          <p className="text-sm text-muted-foreground">{path.qaEnabled == null ? 'Chọn bật hoặc tắt để áp dụng cài đặt hỏi đáp cho toàn bộ lộ trình.' : path.qaEnabled ? 'Khi bật Q&A, học viên có thể đặt câu hỏi và trao đổi với Creator tại tất cả nội dung thuộc lộ trình này, bao gồm nội dung miễn phí và trả phí.' : 'Q&A sẽ ngừng tiếp nhận câu hỏi và phản hồi mới khi tắt. Lịch sử hỏi đáp trước đó vẫn được lưu giữ.'}</p>
          <p className="text-xs text-muted-foreground">{new Set(document.stages.flatMap((stage) => stage.entries.flatMap((entry) => entry.kind === 'CONTENT' ? [entry.contentId] : []))).size} Content trong bản nháp · Cài đặt được lưu ngay và áp dụng cho các phiên bản lộ trình đã xuất bản.</p>
          {savingQaConfiguration ? <p role="status" className="text-sm">Đang lưu cài đặt...</p> : null}{qaConfigurationError ? <p role="alert" className="text-sm text-destructive">{qaConfigurationError}</p> : null}
        </CardContent></Card>
        <ConfirmDialog isOpen={disableQaConfirmationOpen} onClose={() => setDisableQaConfirmationOpen(false)} onConfirm={() => saveQaConfiguration(false)} title="Tắt tiếp nhận hỏi đáp?" message="Học viên sẽ không thể gửi câu hỏi hoặc phản hồi mới trong lộ trình. Lịch sử trao đổi vẫn được giữ và có thể tiếp tục khi bạn bật lại." confirmLabel="Tắt hỏi đáp" loading={savingQaConfiguration} />

        <section aria-labelledby="stages-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="stages-heading" className="text-2xl font-bold">Các chặng</h2><p className="mt-1 text-sm text-muted-foreground">{(document.learningMode ?? 'FREE') === 'SEQUENTIAL' ? 'Người học hoàn thành Content theo thứ tự; Content sau sẽ mở khi Content trước hoàn tất.' : 'Người học có thể mở bất kỳ Content nào; thứ tự là gợi ý.'}</p></div>
            <Button variant="outline" onClick={() => updateDocument((current) => ({ ...current, stages: [...current.stages, { id: crypto.randomUUID(), title: 'Chặng mới', entries: [] }] }))}><Plus className="mr-2 size-4" aria-hidden="true" />Thêm chặng</Button>
          </div>
          {document.stages.map((stage, stageIndex) => (
            <Card key={stage.id} className="border-white/70 bg-white/65 shadow-sm"><CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary" aria-hidden="true">{stageIndex + 1}</span><label className="min-w-0 flex-1"><span className="sr-only">Tên chặng {stageIndex + 1}</span><Input value={stage.title} maxLength={200} onChange={(event) => setStage(stageIndex, (current) => ({ ...current, title: event.target.value }))} /></label></div>
              <div className="flex flex-wrap items-center gap-1">
                <Button type="button" size="icon" variant="ghost" aria-label={`Chuyển chặng ${stageIndex + 1} lên`} disabled={stageIndex === 0} onClick={() => updateDocument((current) => ({ ...current, stages: moveItem(current.stages, stageIndex, -1) }))}><ArrowUp className="size-4" aria-hidden="true" /></Button>
                <Button type="button" size="icon" variant="ghost" aria-label={`Chuyển chặng ${stageIndex + 1} xuống`} disabled={stageIndex === document.stages.length - 1} onClick={() => updateDocument((current) => ({ ...current, stages: moveItem(current.stages, stageIndex, 1) }))}><ArrowDown className="size-4" aria-hidden="true" /></Button>
                <Button type="button" size="icon" variant="ghost" aria-label={`Xóa chặng ${stageIndex + 1}`} onClick={() => updateDocument((current) => ({ ...current, stages: current.stages.filter((_, index) => index !== stageIndex) }))}><Trash2 className="size-4" aria-hidden="true" /></Button>
              </div>
              <label className="w-full space-y-1 text-sm font-medium sm:basis-full">Mô tả chặng <Textarea value={stage.description ?? ''} maxLength={1000} rows={2} onChange={(event) => setStage(stageIndex, (current) => ({ ...current, description: event.target.value }))} placeholder="Mô tả ngắn nội dung của chặng." /></label>
            </CardHeader>
              <CardContent className="space-y-3">
                {stage.entries.map((entry, entryIndex) => (
                  <div key={entry.id} className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border bg-white/75 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-4">
                    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="space-y-1 text-sm font-medium">Loại nội dung
                        <SoftSelect
                          size="sm"
                          value={entry.kind === 'EXTERNAL_FREE' ? entry.kind : entrySelection(entry)}
                          options={[
                            { value: '', label: 'Chọn Content đã công bố' },
                            ...((document.schemaVersion === 2 || entry.kind === 'CONTENT')
                              ? references.contents.map((content) => ({
                                  value: `CONTENT:${content.id}`,
                                  label: `${content.title} · ${content.courseVersionId ? `v${content.courseVersionId.slice(0, 8)}` : 'Trong thư viện'}`,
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
                      </label> : <div className="flex items-end text-xs text-muted-foreground">{entry.kind === 'CONTENT' ? 'Content trong lộ trình · phiên bản được chốt khi mở quyền học' : 'Chỉ tham chiếu ID; nội dung và quyền truy cập thuộc hệ thống gốc.'}</div>}
                      {entry.kind === 'EXTERNAL_FREE' && <label className="space-y-1 text-sm font-medium sm:col-span-2">Địa chỉ HTTPS
                        <Input type="url" inputMode="url" value={entry.url} maxLength={2048} onChange={(event) => setEntry(stageIndex, entryIndex, (current) => current.kind === 'EXTERNAL_FREE' ? { ...current, url: event.target.value } : current)} placeholder="https://example.org/resource" />
                      </label>}
                      <label className="space-y-1 text-sm font-medium sm:col-span-2">Vì sao nội dung này hữu ích?
                        <Textarea value={entry.context} maxLength={1000} rows={2} onChange={(event) => setEntry(stageIndex, entryIndex, (current) => ({ ...current, context: event.target.value }))} />
                      </label>
                    </div>
                    <div className="flex items-start justify-end gap-1 sm:flex-col">
                      <Button type="button" size="icon" variant="ghost" aria-label={`Chuyển mục ${entryIndex + 1} lên trong chặng ${stageIndex + 1}`} disabled={entryIndex === 0} onClick={() => setStage(stageIndex, (current) => ({ ...current, entries: moveItem(current.entries, entryIndex, -1) }))}><ArrowUp className="size-4" aria-hidden="true" /></Button>
                      <Button type="button" size="icon" variant="ghost" aria-label={`Chuyển mục ${entryIndex + 1} xuống trong chặng ${stageIndex + 1}`} disabled={entryIndex === stage.entries.length - 1} onClick={() => setStage(stageIndex, (current) => ({ ...current, entries: moveItem(current.entries, entryIndex, 1) }))}><ArrowDown className="size-4" aria-hidden="true" /></Button>
                      <Button type="button" size="icon" variant="ghost" aria-label={`Xóa mục ${entryIndex + 1} trong chặng ${stageIndex + 1}`} onClick={() => setStage(stageIndex, (current) => ({ ...current, entries: current.entries.filter((_, index) => index !== entryIndex) }))}><Trash2 className="size-4" aria-hidden="true" /></Button>
                    </div>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => setStage(stageIndex, (current) => ({ ...current, entries: [...current.entries, newEntry(document.schemaVersion === 2 ? 'CONTENT' : 'COURSE')] }))}><Plus className="mr-2 size-4" aria-hidden="true" />Thêm nội dung</Button>
                </div>
              </CardContent>
            </Card>
          ))}
          {document.stages.length === 0 && <div className="rounded-lg border border-dashed bg-white/40 p-6 text-sm text-muted-foreground">Chưa có chặng. Thêm chặng để sắp xếp nội dung.</div>}
        </section>

        {path.publicRevision !== null && <CreatorLearningPathFeedback key={path.id} pathId={path.id} publicRevision={path.publicRevision} />}

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/70 bg-background/90 p-3 shadow-lg backdrop-blur">
          <p className="text-xs text-muted-foreground">Lưu bản nháp không làm thay đổi lộ trình đang công khai.</p>
          <div className="flex flex-wrap gap-2">
            {path.publicFingerprint && !path.archivedAt && path.moderationStatus !== 'HIDDEN' && <Button asChild variant="ghost" size="sm"><Link href={`/creator-paths/${encodeURIComponent(path.slug)}`}><ExternalLink className="mr-2 size-4" aria-hidden="true" />Xem bản công khai</Link></Button>}
            <Button onClick={() => void publishCurrentDraft()} disabled={publishing || saving || thumbnailUploading || !path.draftFingerprint} size="sm" aria-label="Xuất bản lộ trình">{publishing ? 'Đang xuất bản…' : path.archivedAt ? 'Xuất bản lại lộ trình' : 'Xuất bản lộ trình'}</Button>
            <Button onClick={() => void saveDraft()} disabled={saving || publishing || thumbnailUploading} variant="outline" size="sm"><Save className="mr-2 size-4" aria-hidden="true" />{saving ? 'Đang lưu…' : canRetrySave ? 'Thử lưu lại' : 'Lưu bản nháp'}</Button>
            {path.publicFingerprint && !path.archivedAt && <Button onClick={archivePath} variant="ghost" size="sm">Lưu trữ lộ trình</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}
