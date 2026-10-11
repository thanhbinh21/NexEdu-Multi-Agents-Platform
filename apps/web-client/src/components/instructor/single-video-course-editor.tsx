'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, FileUp, Loader2, Plus, Save, Trash2, UploadCloud } from 'lucide-react';
import type { ContentSourceReference, CreatorContentSnapshot, CreatorResource } from '@lms/types';
import { confirmLessonUploadAction, confirmMediaUploadAction, registerYoutubeMediaAction, requestLessonUploadAction, requestMediaUploadAction } from '@/app/actions/instructor/media';
import { getCourseByIdAction, getCourseCurriculumAction } from '@/app/actions/instructor/courses';
import { updateLessonAction } from '@/app/actions/instructor/curriculum';
import { saveSingleVideoCourseDraftAction, preflightSingleVideoCourseAction, publishSingleVideoCourseAction } from '@/app/actions/creator-course';
import type { CourseCurriculumDto, CourseDto, LessonDto } from '@/app/actions/instructor/types';
import { TranscriptReviewPanel } from '@/components/instructor/transcript-review-panel';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';

interface SourceDraft {
  title: string;
  uri: string;
  owner?: string;
  version?: string;
  locator?: string;
  accessedAt?: string;
}

function parseLines(value: string): string[] {
  return value.split('\n').map((line) => line.trim()).filter(Boolean);
}

function preflightBlockerMessage(blocker: { code: string; message: string }): string {
  if ((blocker.code === 'COURSE_CONTENT_NOT_READY' && blocker.message.includes('bài học chưa có nội dung'))
    || (blocker.code === 'PUBLISH_CONTRACT_INVALID'
      && blocker.message === 'Single-video content must contain exactly one primary VIDEO lesson')) {
    return 'Bản nháp cần đúng một video chính. Chọn video ở mục “Video chính”, rồi kiểm tra lại.';
  }
  if (blocker.code === 'PUBLISH_CONTRACT_INVALID'
    && blocker.message.includes('requires an approved verbatim transcript before publish')) {
    return 'Video chính cần bản chép lời nguyên văn đã được duyệt trước khi xuất bản. Hoàn tất và duyệt bản chép lời trong mục “Video chính”, rồi kiểm tra lại.';
  }
  return blocker.message;
}

function uploadWithPresigned(presignedUrl: string, file: File, fields?: Record<string, string>, onProgress?: (value: number) => void) {
  return new Promise<boolean>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(fields ? 'POST' : 'PUT', presignedUrl);
    if (!fields) xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    if (fields) {
      const formData = new FormData();
      Object.entries(fields).forEach(([key, value]) => formData.append(key, value));
      formData.append('file', file);
      xhr.send(formData);
    } else {
      xhr.send(file);
    }
  });
}

export function SingleVideoCourseEditor({ courseId }: { courseId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingResourceKey, setUploadingResourceKey] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [course, setCourse] = useState<CourseDto | null>(null);
  const [curriculum, setCurriculum] = useState<CourseCurriculumDto | null>(null);
  const [lesson, setLesson] = useState<LessonDto | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [thumbnail, setThumbnail] = useState('');
  const [price, setPrice] = useState('0');
  const [accessMode, setAccessMode] = useState<'FREE' | 'PAID'>('FREE');
  const [targetLearners, setTargetLearners] = useState('');
  const [prerequisites, setPrerequisites] = useState('');
  const [usageSummary, setUsageSummary] = useState('');
  const [tipsText, setTipsText] = useState('');
  const [resources, setResources] = useState<CreatorResource[]>([]);
  const [sources, setSources] = useState<SourceDraft[]>([]);
  const [videoUrl, setVideoUrl] = useState('');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'success' | 'error'>('success');
  const [preflightFingerprint, setPreflightFingerprint] = useState('');

  const chapter = useMemo(() => curriculum?.chapters[0] ?? null, [curriculum]);

  const load = useCallback(async () => {
    setLoading(true);
    const [courseResult, curriculumResult] = await Promise.all([
      getCourseByIdAction(courseId),
      getCourseCurriculumAction(courseId),
    ]);
    if (!courseResult.success || !courseResult.data || !curriculumResult.success || !curriculumResult.data) {
      setMessage(courseResult.message || curriculumResult.message || 'Không tải được bản nháp.');
      setMessageType('error');
      setLoading(false);
      return;
    }
    const current = courseResult.data;
    const creatorContent = current.authoringDraft?.creatorContent;
    if (creatorContent?.format !== 'SINGLE_VIDEO') {
      router.replace(`/instructor/courses/${courseId}?step=1`);
      return;
    }
    const primary = curriculumResult.data.chapters[0]?.lessons[0] ?? null;
    setCourse(current);
    setCurriculum(curriculumResult.data);
    setLesson(primary);
    setTitle(current.title);
    setDescription(current.description || '');
    setThumbnail(current.thumbnail || '');
    setPrice(String(current.draftPrice ?? current.price ?? 0));
    setAccessMode(Number(current.draftPrice ?? current.price ?? 0) > 0 ? 'PAID' : 'FREE');
    setTargetLearners(current.authoringDraft?.promise.targetLearners.join('\n') || '');
    setPrerequisites(current.authoringDraft?.promise.prerequisites.join('\n') || '');
    setUsageSummary(current.authoringDraft?.promise.workload || '');
    setTipsText(creatorContent.tips.join('\n'));
    setResources(creatorContent.resources);
    setSources(creatorContent.sources.map((source) => ({ ...source })));
    setVideoUrl(primary?.sourceType === 'YOUTUBE' ? primary.videoUrl || '' : '');
    setPreflightFingerprint('');
    setLoading(false);
  }, [courseId, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const setStatus = (type: 'success' | 'error', text: string) => {
    setMessageType(type);
    setMessage(text);
  };

  const buildCreatorContent = (): CreatorContentSnapshot | null => {
    if (!lesson) return null;
    const incompleteSource = sources.find((source) => !source.title.trim() || !source.uri.trim());
    if (incompleteSource) {
      setStatus('error', 'Mỗi nguồn tham khảo cần có tên và URL, hoặc hãy xóa dòng chưa hoàn chỉnh.');
      return null;
    }
    const incompleteResource = resources.find((resource) => !resource.title.trim()
      || (!resource.uri?.trim() && !resource.mediaAssetId));
    if (incompleteResource) {
      setStatus('error', 'Mỗi tài liệu cần tên và URL hoặc tệp đã tải lên.');
      return null;
    }
    return {
      schemaVersion: 1,
      format: 'SINGLE_VIDEO',
      primaryLessonKey: `lesson:${lesson.id}`,
      tips: parseLines(tipsText),
      resources: resources.map((resource) => ({
        ...resource,
        title: resource.title.trim(),
        ...(resource.description?.trim() ? { description: resource.description.trim() } : { description: undefined }),
        ...(resource.uri?.trim() ? { uri: resource.uri.trim(), mediaAssetId: undefined } : { uri: undefined }),
      })),
      sources: sources.map((source) => ({
        title: source.title.trim(),
        uri: source.uri.trim(),
        ...(source.owner?.trim() ? { owner: source.owner.trim() } : {}),
        ...(source.version?.trim() ? { version: source.version.trim() } : {}),
        ...(source.locator?.trim() ? { locator: source.locator.trim() } : {}),
        ...(source.accessedAt ? { accessedAt: source.accessedAt } : {}),
      } satisfies ContentSourceReference)),
      support: { mode: 'NONE' },
    };
  };

  const buildPromise = () => ({
    outcomes: [],
    targetLearners: parseLines(targetLearners),
    prerequisites: parseLines(prerequisites),
    workload: usageSummary.trim(),
    guidedLearningMinutes: null,
    optionalPracticeMinutes: null,
    language: 'vi',
    completionSummary: 'Xem video chính và tài liệu đi kèm.',
    supportPromise: { hasDirectSupport: false, supportedTypes: [], supportTermsSummary: 'Không bao gồm hỗ trợ riêng từ Creator.' },
  });

  const validateBasics = () => {
    const paidPrice = Number(price);
    if (title.trim().length < 3) return 'Chủ đề cần ít nhất 3 ký tự.';
    if (description.trim().length < 10) return 'Tóm tắt nội dung cần ít nhất 10 ký tự.';
    if (!thumbnail.trim()) return 'Thêm URL ảnh bìa để chạy preflight.';
    if (accessMode === 'PAID' && (!price.trim() || !Number.isInteger(paidPrice) || paidPrice <= 0)) return 'Nội dung trả phí cần giá nguyên dương.';
    if (!Number.isFinite(paidPrice) || paidPrice < 0 || (paidPrice > 0 && !Number.isInteger(paidPrice))) return 'Giá cần là số nguyên không âm.';
    if (parseLines(targetLearners).length === 0) return 'Nêu rõ người xem phù hợp.';
    if (!usageSummary.trim()) return 'Nêu thời lượng hoặc cách sử dụng nội dung theo thực tế.';
    if (!lesson) return 'Không tìm thấy video chính trong bản nháp.';
    return '';
  };

  const saveDraft = async () => {
    if (!course || !lesson) return false;
    const error = validateBasics();
    if (error) { setStatus('error', error); return false; }
    const creatorContent = buildCreatorContent();
    if (!creatorContent) return false;
    setSaving(true);
    setPreflightFingerprint('');
    const updated = await saveSingleVideoCourseDraftAction(course.id, {
      title: title.trim(),
      description: description.trim(),
      thumbnail: thumbnail.trim(),
      price: accessMode === 'FREE' ? 0 : Number(price),
      creatorContent,
      promise: buildPromise(),
      expectedRevision: course.draftRevision ?? 0,
    });
    if (!updated.success || !updated.data) {
      setSaving(false);
      setStatus('error', updated.message || 'Không lưu được bản nháp. Tải lại để kiểm tra revision.');
      return false;
    }
    const lessonUpdated = await updateLessonAction(course.id, chapter!.id, lesson.id, {
      title: title.trim(),
      isFree: accessMode === 'FREE',
    });
    setCourse(updated.data);
    setSaving(false);
    if (!lessonUpdated.success) {
      setStatus('error', lessonUpdated.message || 'Đã lưu thông tin nhưng chưa cập nhật tên video. Thử lưu lại.');
      return false;
    }
    setStatus('success', 'Đã lưu nội dung và chính sách hỗ trợ NONE.');
    await load();
    return true;
  };

  const attachUploadedVideo = async (file?: File | null) => {
    if (!course || !chapter || !lesson || !file) return;
    setUploadingVideo(true);
    setUploadProgress(0);
    const request = await requestLessonUploadAction({
      filename: file.name, mimeType: file.type || 'video/mp4', size: file.size,
      courseId: course.id, lessonId: lesson.id,
    });
    if (!request.success || !request.data) {
      setUploadingVideo(false);
      setStatus('error', request.message || 'Không chuẩn bị được video để tải lên.');
      return;
    }
    const uploaded = await uploadWithPresigned(
      request.data.presignedUrl,
      file,
      request.data.uploadMethod === 'POST_FORM' ? request.data.uploadFields : undefined,
      setUploadProgress,
    );
    if (!uploaded) {
      setUploadingVideo(false);
      setStatus('error', 'Tải video thất bại. Bạn có thể thử lại cùng bản nháp này.');
      return;
    }
    const confirmed = await confirmLessonUploadAction(request.data.mediaId);
    if (!confirmed.success) {
      setUploadingVideo(false);
      setStatus('error', confirmed.message || 'Không xác nhận được video đã tải lên.');
      return;
    }
    const attached = await updateLessonAction(course.id, chapter.id, lesson.id, {
      sourceType: 'UPLOAD', videoUrl: null, mediaAssetId: request.data.mediaId, isFree: accessMode === 'FREE',
    });
    setUploadingVideo(false);
    if (!attached.success) {
      setStatus('error', attached.message || 'Video đã tải lên nhưng chưa gắn được vào bản nháp.');
      return;
    }
    setVideoUrl('');
    setStatus('success', 'Đã gắn video chính vào bản nháp.');
    await load();
  };

  const attachPublicVideo = async () => {
    if (!course || !chapter || !lesson) return;
    if (accessMode === 'PAID') { setStatus('error', 'Nội dung trả phí cần video tải lên riêng tư.'); return; }
    setSaving(true);
    const registered = await registerYoutubeMediaAction({ title: title.trim(), youtubeUrl: videoUrl.trim(), courseId: course.id, lessonId: lesson.id });
    if (!registered.success) {
      setSaving(false);
      setStatus('error', registered.message || 'Không xác nhận được video ngoài.');
      return;
    }
    const attached = await updateLessonAction(course.id, chapter.id, lesson.id, {
      sourceType: 'YOUTUBE', videoUrl: videoUrl.trim(), mediaAssetId: null, isFree: true,
    });
    setSaving(false);
    if (!attached.success) { setStatus('error', attached.message || 'Không gắn được video.'); return; }
    setStatus('success', 'Đã gắn video công khai. Video công khai chỉ dùng cho nội dung miễn phí.');
    await load();
  };

  const uploadResource = async (resource: CreatorResource, file?: File | null) => {
    if (!course || !file) return;
    setUploadingResourceKey(resource.key);
    const presigned = await requestMediaUploadAction({
      filename: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      type: 'DOCUMENT',
      courseId: course.id,
    });
    if (!presigned.success || !presigned.data) {
      setUploadingResourceKey('');
      setStatus('error', presigned.message || 'Không chuẩn bị được tài liệu để tải lên.');
      return;
    }
    const uploaded = await uploadWithPresigned(
      presigned.data.presignedUrl,
      file,
      presigned.data.uploadMethod === 'POST_FORM' ? presigned.data.uploadFields : undefined,
    );
    if (!uploaded) {
      setUploadingResourceKey('');
      setStatus('error', 'Tải tài liệu thất bại.');
      return;
    }
    const confirmed = await confirmMediaUploadAction(presigned.data.mediaId);
    setUploadingResourceKey('');
    if (!confirmed.success) { setStatus('error', confirmed.message || 'Không xác nhận được tài liệu.'); return; }
    setResources((current) => current.map((item) => item.key === resource.key
      ? { ...item, uri: undefined, mediaAssetId: presigned.data!.mediaId }
      : item));
    setStatus('success', 'Đã gắn tài liệu riêng tư vào gói nội dung.');
  };

  const preflightAndPublish = async () => {
    const saved = await saveDraft();
    if (!saved || !course) return;
    setPublishing(true);
    const publishInput = {
      promise: buildPromise(),
      thumbnail: thumbnail.trim(),
    };
    const readiness = await preflightSingleVideoCourseAction(course.id, publishInput);
    if (!readiness.success) {
      setPublishing(false);
      setStatus('error', readiness.message || 'Không kiểm tra được điều kiện xuất bản. Thử lại sau.');
      return;
    }
    if (!readiness.data?.ready) {
      setPublishing(false);
      const blockerMessage = readiness.data?.blockers?.map(preflightBlockerMessage).filter(Boolean).join(' ');
      setStatus('error', blockerMessage || 'Preflight chưa đạt. Kiểm tra video, bản chép lời, tài liệu và ảnh bìa trước khi xuất bản.');
      return;
    }
    if (!readiness.data.sourceFingerprint) {
      setPublishing(false);
      setStatus('error', 'Preflight chưa trả về dấu xác nhận nội dung. Thử kiểm tra lại bản nháp.');
      return;
    }
    setPreflightFingerprint(readiness.data.sourceFingerprint);
    const result = await publishSingleVideoCourseAction(course.id, {
      ...publishInput,
      expectedSourceFingerprint: readiness.data.sourceFingerprint,
    });
    setPublishing(false);
    if (!result.success) {
      setPreflightFingerprint('');
      setStatus('error', result.message || 'Xuất bản thất bại. Kiểm tra preflight và thử lại.');
      return;
    }
    setStatus('success', 'Nội dung đã xuất bản theo policy tiêu thụ nội dung; không cấp chứng chỉ.');
    router.push(`/instructor/courses/${course.id}/detail`);
  };

  const resourceKey = () => crypto.randomUUID();
  const sourceKey = () => ({ title: '', uri: '', accessedAt: undefined } satisfies SourceDraft);

  if (loading) {
    return <div className="workspace-page-tight py-12"><Card><CardContent className="flex items-center gap-3 p-8 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang mở bản nháp…</CardContent></Card></div>;
  }
  if (!course || !curriculum || !chapter || !lesson) {
    return <div className="workspace-page-tight py-8"><StatusMessage type="error" message={message || 'Không tải được nội dung.'} /><Button className="mt-4" variant="outline" onClick={() => void load()}>Tải lại</Button></div>;
  }

  return (
    <div className="workspace-page max-w-5xl space-y-6 py-6 md:py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Button type="button" variant="ghost" onClick={() => router.push('/instructor/courses')} className="mb-3 -ml-3 h-8 px-3 text-sm">
            <ArrowLeft className="mr-2 size-4" /> Nội dung của tôi
          </Button>
          <h1 className="text-h1">Studio nội dung video</h1>
          <p className="mt-2 text-sm text-muted-foreground">Một video chính, kinh nghiệm thực tế và tài liệu có nguồn rõ ràng.</p>
        </div>
        <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">Nội dung video đơn</span>
      </div>

      {message && <StatusMessage type={messageType} message={message} />}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="text-base font-bold text-foreground">Chủ đề và bối cảnh</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">Mô tả vấn đề nội dung giải quyết. Studio giữ một video chính trong suốt vòng đời bản nháp.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 pt-5 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <label htmlFor="single-video-title" className="text-sm font-semibold">Chủ đề *</label>
            <Input id="single-video-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} className="rounded-xl" />
          </div>
          <div className="space-y-2 md:col-span-2">
            <label htmlFor="single-video-description" className="text-sm font-semibold">Tóm tắt nội dung *</label>
            <textarea id="single-video-description" value={description} onChange={(event) => setDescription(event.target.value)} className="min-h-28 w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" maxLength={4_000} />
          </div>
          <div className="space-y-2">
            <label htmlFor="single-video-thumbnail" className="text-sm font-semibold">URL ảnh bìa *</label>
            <Input id="single-video-thumbnail" type="url" value={thumbnail} onChange={(event) => setThumbnail(event.target.value)} placeholder="https://…" className="rounded-xl" />
          </div>
          <div className="space-y-2">
            <label htmlFor="single-video-price" className="text-sm font-semibold">Quyền truy cập</label>
            <select id="single-video-price" value={accessMode} onChange={(event) => {
              const nextMode = event.target.value as 'FREE' | 'PAID';
              setAccessMode(nextMode);
              setPrice(nextMode === 'FREE' ? '0' : price === '0' ? '' : price);
            }} className="h-10 w-full rounded-xl border border-input bg-background/80 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="FREE">Miễn phí</option>
              <option value="PAID">Trả phí</option>
            </select>
            {accessMode === 'PAID' && <Input aria-label="Giá nội dung" type="number" min={1} step={1} value={price} onChange={(event) => setPrice(event.target.value)} placeholder="Giá (VND)" className="rounded-xl" />}
            <p className="text-xs text-muted-foreground">Nội dung mới không bao gồm hỏi đáp hay hỗ trợ riêng từ Creator.</p>
          </div>
          <div className="space-y-2">
            <label htmlFor="single-video-audience" className="text-sm font-semibold">Người xem phù hợp *</label>
            <textarea id="single-video-audience" value={targetLearners} onChange={(event) => setTargetLearners(event.target.value)} className="min-h-24 w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Mỗi dòng một nhóm người xem" />
          </div>
          <div className="space-y-2">
            <label htmlFor="single-video-prerequisites" className="text-sm font-semibold">Điều kiện trước khi xem</label>
            <textarea id="single-video-prerequisites" value={prerequisites} onChange={(event) => setPrerequisites(event.target.value)} className="min-h-24 w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Để trống nếu không có điều kiện" />
          </div>
          <div className="space-y-2 md:col-span-2">
            <label htmlFor="single-video-usage" className="text-sm font-semibold">Thời lượng hoặc cách sử dụng *</label>
            <Input id="single-video-usage" value={usageSummary} onChange={(event) => setUsageSummary(event.target.value)} maxLength={2_000} placeholder="Ví dụ: video 18 phút, kèm 10 phút thực hành theo tài liệu" className="rounded-xl" />
            <p className="text-xs text-muted-foreground">Dùng số liệu và hướng dẫn đúng với nội dung bạn cung cấp.</p>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="text-base font-bold text-foreground">Video chính</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">Một video bắt buộc. Nội dung trả phí cần video tải lên riêng tư.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-5">
            {lesson.mediaAssetId ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-foreground">Video riêng tư đã gắn vào bản nháp.</p>
                <label className="cursor-pointer text-sm font-semibold text-primary hover:underline">
                  Thay video
                  <input type="file" accept="video/*" className="sr-only" disabled={uploadingVideo} onChange={(event) => { void attachUploadedVideo(event.target.files?.[0]); event.currentTarget.value = ''; }} />
                </label>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center gap-2 py-4 text-center">
                <UploadCloud className="size-7 text-primary" />
                <span className="text-sm font-semibold">Chọn video chính để tải lên</span>
                <span className="text-xs text-slate-600">Video được lưu cùng bản nháp và kiểm tra quyền truy cập khi xuất bản.</span>
                <input type="file" accept="video/*" className="sr-only" disabled={uploadingVideo} onChange={(event) => { void attachUploadedVideo(event.target.files?.[0]); event.currentTarget.value = ''; }} />
              </label>
            )}
            {uploadingVideo && <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Đang tải video {uploadProgress}%</div>}
          </div>
          {accessMode === 'FREE' && (
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <Input aria-label="URL video công khai" type="url" value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="URL YouTube, chỉ dùng cho nội dung miễn phí" />
              <Button type="button" variant="outline" disabled={!videoUrl.trim() || saving} onClick={() => void attachPublicVideo()}>Gắn video công khai</Button>
            </div>
          )}
          {lesson.mediaAssetId || videoUrl ? <TranscriptReviewPanel lessonId={lesson.id} /> : <p className="text-xs text-muted-foreground">Thêm transcript nguyên văn đã duyệt trước khi xuất bản.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Kinh nghiệm và mẹo</CardTitle>
          <CardDescription>Ghi chú ngắn gắn với video. Mỗi dòng được lưu thành một mẹo riêng.</CardDescription>
        </CardHeader>
        <CardContent>
          <textarea aria-label="Mẹo và kinh nghiệm" value={tipsText} onChange={(event) => setTipsText(event.target.value)} className="min-h-32 w-full rounded-xl border border-input bg-background p-3 text-sm" placeholder={'Ví dụ:\nKiểm tra ngân sách retry trước khi tăng số lần thử.\nĐặt giới hạn thời gian cho mỗi lần gọi.'} />
        </CardContent>
      </Card>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-white/50 pb-4">
          <div>
            <CardTitle className="text-base font-bold text-foreground">Tài liệu và liên kết</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">Liên kết và tệp đi theo đúng version nội dung đã xuất bản.</CardDescription>
          </div>
          <Button type="button" variant="outline" size="sm" className="rounded-xl font-semibold bg-white/70 shadow-xs" onClick={() => setResources((current) => [...current, { key: resourceKey(), title: '', kind: 'LINK', uri: '' }])}><Plus className="mr-1 size-4" /> Thêm tài liệu</Button>
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          {resources.length === 0 && <p className="text-sm text-muted-foreground">Chưa có tài liệu bổ sung.</p>}
          {resources.map((resource, index) => (
            <div key={resource.key} className="grid gap-3 rounded-xl border border-slate-200/80 bg-white/60 p-4 md:grid-cols-[1fr_150px_auto]">
              <div className="space-y-3">
                <Input aria-label={`Tên tài liệu ${index + 1}`} value={resource.title} onChange={(event) => setResources((current) => current.map((item) => item.key === resource.key ? { ...item, title: event.target.value } : item))} placeholder="Tên tài liệu" className="rounded-xl" />
                <Input aria-label={`Mô tả tài liệu ${index + 1}`} value={resource.description || ''} onChange={(event) => setResources((current) => current.map((item) => item.key === resource.key ? { ...item, description: event.target.value } : item))} placeholder="Mô tả ngắn (tùy chọn)" className="rounded-xl" />
                {resource.kind === 'LINK' || (resource.kind === 'CODE' && !resource.mediaAssetId) ? (
                  <Input aria-label={`URL tài liệu ${index + 1}`} type="url" value={resource.uri || ''} onChange={(event) => setResources((current) => current.map((item) => item.key === resource.key ? { ...item, uri: event.target.value, mediaAssetId: undefined } : item))} placeholder="https://…" className="rounded-xl" />
                ) : (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-primary hover:underline">
                      <FileUp className="size-4" /> {uploadingResourceKey === resource.key ? 'Đang tải…' : resource.mediaAssetId ? 'Thay tệp' : 'Tải tệp riêng tư'}
                      <input type="file" className="sr-only" disabled={uploadingResourceKey === resource.key} onChange={(event) => { void uploadResource(resource, event.target.files?.[0]); event.currentTarget.value = ''; }} />
                    </label>
                    {resource.mediaAssetId && <span>Tệp đã gắn với Course này</span>}
                  </div>
                )}
              </div>
              <select aria-label={`Loại tài liệu ${index + 1}`} value={resource.kind} onChange={(event) => setResources((current) => current.map((item) => item.key === resource.key
                ? { ...item, kind: event.target.value as CreatorResource['kind'], uri: event.target.value === 'LINK' ? item.uri : undefined }
                : item))} className="h-10 rounded-xl border border-input bg-background/80 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="LINK">Liên kết</option><option value="FILE">Tệp</option><option value="CODE">Mã nguồn</option>
              </select>
              <Button type="button" size="icon" variant="ghost" aria-label={`Xóa tài liệu ${index + 1}`} onClick={() => setResources((current) => current.filter((item) => item.key !== resource.key))}><Trash2 className="size-4 text-destructive" /></Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-white/50 pb-4">
          <div><CardTitle className="text-base font-bold text-foreground">Nguồn tham khảo</CardTitle><CardDescription className="text-xs text-muted-foreground">Ghi tên tác giả/đơn vị và phiên bản hoặc vị trí cụ thể khi có.</CardDescription></div>
          <Button type="button" variant="outline" size="sm" className="rounded-xl font-semibold bg-white/70 shadow-xs" onClick={() => setSources((current) => [...current, sourceKey()])}><Plus className="mr-1 size-4" /> Thêm nguồn</Button>
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          {sources.length === 0 && <p className="text-sm text-muted-foreground">Chưa khai báo nguồn tham khảo.</p>}
          {sources.map((source, index) => (
            <div key={`${index}-${source.uri}`} className="grid gap-3 rounded-xl border border-slate-200/80 bg-white/60 p-4 md:grid-cols-2">
              <Input aria-label={`Tên nguồn ${index + 1}`} value={source.title} onChange={(event) => setSources((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item))} placeholder="Tên bài viết hoặc tài liệu" className="rounded-xl" />
              <Input aria-label={`URL nguồn ${index + 1}`} type="url" value={source.uri} onChange={(event) => setSources((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, uri: event.target.value } : item))} placeholder="https://…" className="rounded-xl" />
              <Input aria-label={`Chủ sở hữu nguồn ${index + 1}`} value={source.owner || ''} onChange={(event) => setSources((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, owner: event.target.value } : item))} placeholder="Tác giả hoặc đơn vị sở hữu" className="rounded-xl" />
              <Input aria-label={`Phiên bản nguồn ${index + 1}`} value={source.version || ''} onChange={(event) => setSources((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, version: event.target.value } : item))} placeholder="Phiên bản / ngày phát hành" className="rounded-xl" />
              <Input aria-label={`Vị trí nguồn ${index + 1}`} value={source.locator || ''} onChange={(event) => setSources((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, locator: event.target.value } : item))} placeholder="Chương, mục hoặc vị trí" className="rounded-xl" />
              <div className="flex justify-end"><Button type="button" size="icon" variant="ghost" aria-label={`Xóa nguồn ${index + 1}`} onClick={() => setSources((current) => current.filter((_item, itemIndex) => itemIndex !== index))}><Trash2 className="size-4 text-destructive" /></Button></div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4"><CardTitle className="text-base font-bold text-foreground">Quyền truy cập và hỗ trợ</CardTitle><CardDescription className="text-xs text-muted-foreground">Thông tin này xuất hiện công khai với nội dung.</CardDescription></CardHeader>
        <CardContent className="space-y-2 pt-5 text-sm">
          <p className="font-semibold">{accessMode === 'FREE' ? 'Miễn phí' : price.trim() ? `Trả phí · ${Number(price).toLocaleString('vi-VN')} ₫` : 'Trả phí · cần nhập giá'}</p>
          <p className="text-muted-foreground">Video và tài liệu theo quyền truy cập của nội dung. Không bao gồm hỏi đáp hay hỗ trợ riêng từ Creator.</p>
          <p className="text-xs text-muted-foreground">Việc xuất bản không tự bật thanh toán hoặc checkout.</p>
        </CardContent>
      </Card>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4"><CardTitle className="text-base font-bold text-foreground">Xem trước</CardTitle><CardDescription className="text-xs text-muted-foreground">Kiểm tra nội dung, nguồn và quyền truy cập trước khi gửi preflight.</CardDescription></CardHeader>
        <CardContent className="space-y-3 pt-5">
          <h2 className="text-lg font-bold text-foreground">{title || 'Chủ đề nội dung'}</h2>
          <p className="whitespace-pre-wrap text-sm text-muted-foreground">{description || 'Tóm tắt nội dung chưa được điền.'}</p>
          {parseLines(tipsText).length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm">{parseLines(tipsText).map((tip, index) => <li key={`${index}-${tip}`}>{tip}</li>)}</ul>}
          {resources.filter((resource) => resource.title.trim()).map((resource) => <p key={resource.key} className="text-sm">{resource.title} <span className="text-muted-foreground">· {resource.kind === 'FILE' ? 'Tài liệu' : resource.kind === 'CODE' ? 'Mã nguồn' : 'Liên kết'}</span></p>)}
        </CardContent>
        {preflightFingerprint && <p role="status" className="px-6 pb-5 text-xs font-semibold text-emerald-700">Preflight sẵn sàng. Bản nháp vẫn được kiểm tra lại tại lệnh xuất bản.</p>}
      </Card>

      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <Button type="button" variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={() => void saveDraft()} disabled={saving || publishing}><Save className="mr-2 size-4" />{saving ? 'Đang lưu…' : 'Lưu bản nháp'}</Button>
        <Button type="button" className="rounded-xl font-bold shadow-xs" onClick={() => void preflightAndPublish()} disabled={saving || publishing || uploadingVideo || Boolean(uploadingResourceKey)}>
          {(publishing || saving) && <Loader2 className="mr-2 size-4 animate-spin" />}
          Kiểm tra và xuất bản
        </Button>
      </div>
    </div>
  );
}
