'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ArrowRight, BookOpen, CheckCircle2, Clock3, FileText, Loader2, ShieldCheck } from 'lucide-react';
import { forceRefreshSessionAction } from '@/app/actions/auth';
import {
  confirmMediaUploadAction,
  createInstructorRequestAction,
  getMyPendingInstructorRequestAction,
  requestMediaUploadAction,
  type InstructorRequestDto,
  type ProfessionalEvidenceKind,
} from '@/app/actions/instructor';
import { setUser } from '@/lib/redux/authSlice';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import type { RootState } from '@/lib/redux/store';
import { useHydrated } from '@/hooks/use-hydrated';
import { cacheCreatorApplicationSnapshot, consumeCreatorApplicationSnapshot, peekCreatorApplicationSnapshot } from '@/lib/creator/creator-application-snapshot';
import { getStudioEntryDestination } from '@/lib/creator/studio-entry';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { SectionHeader } from '@/components/ui/page-header';
import { withReturnIntent } from '@lms/types';
import { withAuthSessionLock } from '@/components/auth/auth-session-restore';
import { Select } from '@/components/ui/select';

type InstructorRequestForm = {
  email: string; fullName: string; phone: string; expertise: string; specialization: string; experienceYears: string;
  currentJob: string; bio: string; website: string; linkedin: string; youtube: string; documentFiles: File[];
  supportingDocumentMediaIds: string[]; identityCard: string; professionalEvidenceKind: ProfessionalEvidenceKind;
  professionalEvidenceUrl: string; professionalEvidenceDescription: string;
};

type FormField = keyof InstructorRequestForm;
type TextFormField = Exclude<FormField, 'documentFiles' | 'supportingDocumentMediaIds'>;
type FieldErrors = Partial<Record<FormField, string>>;

const defaultForm: InstructorRequestForm = {
  email: '', fullName: '', phone: '', expertise: '', specialization: '', experienceYears: '0', currentJob: '', bio: '',
  website: '', linkedin: '',
  youtube: '', documentFiles: [], supportingDocumentMediaIds: [], identityCard: '',
  professionalEvidenceKind: 'TEACHING_SAMPLE', professionalEvidenceUrl: '', professionalEvidenceDescription: '',
};

const EVIDENCE_MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const EVIDENCE_FILE_ACCEPT = '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MAX_EVIDENCE_FILE_SIZE = 10 * 1024 * 1024;
const MAX_EVIDENCE_FILES = 10;

function optionalUrl(value: string) { return value.trim() || undefined; }
function normalizeStatus(status?: string | null) { return (status || '').toUpperCase(); }
function isValidUrl(value: string, httpsOnly = false) {
  if (!value.trim()) return true;
  try {
    const url = new URL(value.trim());
    if (httpsOnly) {
      const hostname = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
      const looksLikeIp = hostname.includes(':') || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname);
      const sensitive = [...url.searchParams.keys()].some((key) => {
        const normalized = key.toLowerCase();
        return ['token', 'access_token', 'auth_token', 'signature', 'sig', 'policy', 'expires', 'awsaccesskeyid', 'googleaccessid'].includes(normalized)
          || normalized.startsWith('x-amz-') || normalized.startsWith('x-goog-') || normalized.startsWith('cloudfront-');
      });
      return url.protocol === 'https:' && !url.username && !url.password && !looksLikeIp
        && hostname !== 'localhost' && !hostname.endsWith('.localhost') && !hostname.endsWith('.local') && !sensitive;
    }
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch { return false; }
}
function evidenceMimeType(file: File): string | null {
  const extension = file.name.split('.').at(-1)?.toLowerCase() || '';
  const expectedMimeType = EVIDENCE_MIME_TYPES[extension];
  return expectedMimeType && (!file.type || file.type.toLowerCase() === expectedMimeType) ? expectedMimeType : null;
}
function evidenceFileError(files: File[], existingFileCount = 0): string | undefined {
  if (files.length + existingFileCount > MAX_EVIDENCE_FILES) return `Hồ sơ chỉ nhận tối đa ${MAX_EVIDENCE_FILES} tệp.`;
  for (const file of files) {
    if (!evidenceMimeType(file)) return `${file.name}: chọn tệp PDF, DOC hoặc DOCX hợp lệ.`;
    if (file.size <= 0 || file.size > MAX_EVIDENCE_FILE_SIZE) return `${file.name}: tệp phải lớn hơn 0 và không vượt quá 10 MiB.`;
  }
  return undefined;
}
function formFromRequest(request: InstructorRequestDto): InstructorRequestForm {
  const evidence = request.professionalEvidence?.find((item) => ['TEACHING_SAMPLE', 'PROJECT', 'ARTICLE'].includes(item.kind));
  const supportingDocumentMediaIds = [...new Set([
    ...(request.supportingDocumentMediaIds ?? []), request.cvMediaId, request.certificateMediaId,
  ].filter((mediaId): mediaId is string => Boolean(mediaId)))];
  return {
    email: request.email || '', fullName: request.fullName || '', phone: request.phone || '', expertise: request.expertise || '',
    specialization: request.specialization || '', experienceYears: String(request.experienceYears ?? 0),
    currentJob: request.currentJob || '', bio: request.bio || '', website: request.website || '', linkedin: request.linkedin || '',
    youtube: request.youtube || '', documentFiles: [], supportingDocumentMediaIds, identityCard: '',
    professionalEvidenceKind: evidence?.kind || 'TEACHING_SAMPLE', professionalEvidenceUrl: evidence?.url || '',
    professionalEvidenceDescription: evidence?.description || '',
  };
}
function validate(form: InstructorRequestForm, requireProfessionalEvidence: boolean, requireAlternateEmail: boolean, accountEmail?: string): FieldErrors {
  const errors: FieldErrors = {};
  const email = form.email.trim().toLowerCase();
  if (requireAlternateEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Nhập email Creator hợp lệ.';
  else if (requireAlternateEmail && email === accountEmail?.trim().toLowerCase()) errors.email = 'Dùng email khác với tài khoản Learner hiện tại.';
  if (form.fullName.trim().length < 2) errors.fullName = 'Nhập họ tên có ít nhất 2 ký tự.';
  if (form.phone.trim().length < 9) errors.phone = 'Số điện thoại cần có ít nhất 9 ký tự.';
  if (form.expertise.trim().length < 2) errors.expertise = 'Nhập chuyên môn chính có ít nhất 2 ký tự.';
  if (!Number.isInteger(Number(form.experienceYears)) || Number(form.experienceYears) < 0) errors.experienceYears = 'Nhập số nguyên không âm.';
  if (form.bio.trim().length < 10) errors.bio = 'Giới thiệu cần có ít nhất 10 ký tự.';
  for (const field of ['website', 'linkedin', 'youtube'] as const) {
    if (!isValidUrl(form[field])) errors[field] = 'Liên kết cần bắt đầu bằng http:// hoặc https://.';
  }
  const documentFileError = evidenceFileError(form.documentFiles, form.supportingDocumentMediaIds.length);
  if (documentFileError) errors.documentFiles = documentFileError;
  if (!isValidUrl(form.identityCard, true)) errors.identityCard = 'Dùng liên kết HTTPS công khai, không kèm thông tin đăng nhập hoặc mã truy cập.';
  if (requireProfessionalEvidence && !form.professionalEvidenceUrl.trim()) {
    errors.professionalEvidenceUrl = 'Thêm ít nhất một liên kết bài dạy mẫu, dự án hoặc bài viết chuyên môn.';
  }
  if (form.professionalEvidenceUrl.trim() && !isValidUrl(form.professionalEvidenceUrl, true)) {
    errors.professionalEvidenceUrl = 'Dùng liên kết HTTPS công khai, không kèm thông tin đăng nhập hoặc mã truy cập.';
  }
  if ((form.professionalEvidenceUrl.trim() || form.professionalEvidenceDescription.trim()) && form.professionalEvidenceDescription.trim().length < 3) {
    errors.professionalEvidenceDescription = 'Mô tả minh chứng cần có ít nhất 3 ký tự.';
  }
  return errors;
}

export default function BecomeInstructorForm() {
  const { user, isLoading } = useAppSelector((state) => state.auth);
  return <CreatorApplicationForm key={user?.id ?? 'guest'} user={user} isAuthLoading={isLoading} />;
}

function CreatorApplicationForm({ user, isAuthLoading }: {
  user: RootState['auth']['user'];
  isAuthLoading: boolean;
}) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const isHydrated = useHydrated();
  const accountRole = user?.role?.toUpperCase();
  const isLearnerAccount = accountRole === 'LEARNER' || accountRole === 'STUDENT';
  const canSubmitCreatorApplication = accountRole === 'CREATOR';
  const canCheckApplicationStatus = canSubmitCreatorApplication || isLearnerAccount;
  const isMountedRef = useRef(true);
  const handoff = useMemo(() => user?.id ? peekCreatorApplicationSnapshot(user.id) : null, [user?.id]);
  const handoffHandledRef = useRef<number | null>(null);
  const uploadedEvidenceRef = useRef(new Map<File, string>());
  const [form, setForm] = useState<InstructorRequestForm>(defaultForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(!handoff);
  const [existingRequest, setExistingRequest] = useState<InstructorRequestDto | null>(handoff?.snapshot.request ?? null);
  const [eligibility, setEligibility] = useState<Awaited<ReturnType<typeof getMyPendingInstructorRequestAction>>['eligibility']>(handoff?.snapshot.eligibility ?? null);
  const [isEvidenceUpdate, setIsEvidenceUpdate] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return scheduleTask(() => setForm((current) => ({ ...current, fullName: current.fullName || user?.name || '' })));
  }, [user?.name]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const refreshStatus = useCallback(async (expectedUserId: string) => {
    setIsCheckingStatus(true);
    try {
      const res = await getMyPendingInstructorRequestAction(expectedUserId);
      if (!isMountedRef.current) return false;
      if (res.success) {
        setExistingRequest(res.request);
        setEligibility(res.eligibility);
        if (res.request) {
          setForm(formFromRequest(res.request));
          setIsEvidenceUpdate(res.request.requestType === 'EVIDENCE_UPDATE' && normalizeStatus(res.request.status) === 'REJECTED');
        }
        setError('');
        return true;
      }
      setError(res.message || 'Không thể kiểm tra trạng thái hồ sơ. Hãy thử lại.');
      return false;
    } catch {
      if (!isMountedRef.current) return false;
      setError('Không thể kết nối để kiểm tra hồ sơ. Hãy thử lại.');
      return false;
    } finally { if (isMountedRef.current) setIsCheckingStatus(false); }
  }, []);

  useEffect(() => {
    if (!canCheckApplicationStatus || isAuthLoading || !user?.id) return;
    if (handoff?.userId === user.id) {
      if (handoffHandledRef.current === handoff.token) return;
      if (consumeCreatorApplicationSnapshot(user.id, handoff.token)) {
        handoffHandledRef.current = handoff.token;
        setExistingRequest(handoff.snapshot.request);
        setEligibility(handoff.snapshot.eligibility);
        if (handoff.snapshot.request) {
          setForm(formFromRequest(handoff.snapshot.request));
          setIsEvidenceUpdate(handoff.snapshot.request.requestType === 'EVIDENCE_UPDATE' && normalizeStatus(handoff.snapshot.request.status) === 'REJECTED');
        }
        setError('');
        setIsCheckingStatus(false);
        return;
      }
      setIsCheckingStatus(true);
      setExistingRequest(null);
      setEligibility(null);
    }
    let active = true;
    const expectedUserId = user.id;
    const cancel = scheduleTask(() => { if (active) void refreshStatus(expectedUserId); });
    return () => { active = false; cancel?.(); };
  }, [canCheckApplicationStatus, handoff, isAuthLoading, refreshStatus, user?.id]);

  const requestStatus = normalizeStatus(existingRequest?.status);
  const hasActiveCredential = Boolean(eligibility?.eligible
    && eligibility.accountStatus === 'ACTIVE'
    && eligibility.credentialStatus === 'ACTIVE'
    && eligibility.credential?.status === 'ACTIVE'
    && eligibility.credential.id);
  const hasApprovedWhitelistAccess = accountRole === 'CREATOR'
    && !existingRequest
    && eligibility?.applicationStatus.toLowerCase() === 'approved'
    && hasActiveCredential;
  const shouldEnterCreatorStudio = hasApprovedWhitelistAccess
    && getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: user?.role,
      eligibility,
    }) === '/creator/studio';

  useEffect(() => {
    if (shouldEnterCreatorStudio) router.replace('/creator/studio');
  }, [router, shouldEnterCreatorStudio]);

  const canShowForm = useMemo(() => !existingRequest || requestStatus === 'REJECTED' || (isEvidenceUpdate && requestStatus === 'APPROVED'), [existingRequest, requestStatus, isEvidenceUpdate]);
  const updateField = (field: TextFormField, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setError('');
  };

  const updateEvidenceFiles = (files: File[]) => {
    setForm((current) => ({ ...current, documentFiles: files }));
    setErrors((current) => ({
      ...current,
      documentFiles: evidenceFileError(files, form.supportingDocumentMediaIds.length),
    }));
    setError('');
  };

  const uploadEvidenceFile = async (file: File): Promise<string> => {
    const cachedUpload = uploadedEvidenceRef.current.get(file);
    if (cachedUpload) return cachedUpload;
    const mimeType = evidenceMimeType(file);
    if (!mimeType || file.size <= 0 || file.size > MAX_EVIDENCE_FILE_SIZE) {
      throw new Error(evidenceFileError([file]) || 'Tệp minh chứng không hợp lệ.');
    }

    const presigned = await requestMediaUploadAction({
      filename: file.name,
      mimeType,
      size: file.size,
      type: 'DOCUMENT',
      accessClass: 'CREATOR_APPLICATION_EVIDENCE',
    }, user?.id);
    if (!presigned.success || !presigned.data) throw new Error(safeCreatorActionError(presigned.code, 'Không thể bắt đầu tải tệp lên. Hãy thử lại.'));

    let uploaded: Response;
    try {
      uploaded = await fetch(presigned.data.presignedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      });
    } catch {
      throw new Error('Không thể tải tệp lên lúc này. Tệp đã chọn vẫn được giữ lại; hãy thử lại.');
    }
    if (!uploaded.ok) {
      const receipt = await uploaded.json().catch(() => null) as { code?: number } | null;
      throw new Error(safeCreatorActionError(receipt?.code, 'Tệp chưa được tải lên. Thông tin hồ sơ vẫn được giữ lại.'));
    }

    const confirmed = await confirmMediaUploadAction(presigned.data.mediaId, user?.id);
    if (!confirmed.success || confirmed.data?.status !== 'UPLOADED') {
      throw new Error(safeCreatorActionError(confirmed.code, 'Tệp chưa sẵn sàng. Hãy thử lại trước khi gửi hồ sơ.'));
    }
    uploadedEvidenceRef.current.set(file, presigned.data.mediaId);
    return presigned.data.mediaId;
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    const nextErrors = validate(form, !isEvidenceUpdate, isLearnerAccount, user.email);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      const firstErrorField = Object.keys(nextErrors)[0] as FormField;
      const firstInvalid = document.getElementById(`creator-${firstErrorField}`);
      firstInvalid?.focus();
      const message = 'Kiểm tra các trường được đánh dấu rồi gửi lại hồ sơ.';
      setError(message);
      toast('error', 'Hồ sơ chưa hợp lệ', message);
      return;
    }
    setIsSubmitting(true);
    setError('');
    try {
      const uploadedMediaIds: string[] = [];
      for (const file of form.documentFiles) {
        uploadedMediaIds.push(await uploadEvidenceFile(file));
      }
      const supportingDocumentMediaIds = [...new Set([...form.supportingDocumentMediaIds, ...uploadedMediaIds])];
      if (supportingDocumentMediaIds.length !== form.supportingDocumentMediaIds.length) {
        setForm((current) => ({ ...current, supportingDocumentMediaIds }));
      }
      const result = await createInstructorRequestAction({
        submissionType: isEvidenceUpdate ? 'EVIDENCE_UPDATE' : 'APPLICATION',
        ...(isLearnerAccount ? { email: form.email.trim().toLowerCase() } : {}),
        fullName: form.fullName.trim(), phone: form.phone.trim(), expertise: form.expertise.trim(),
        specialization: form.specialization.trim() || form.expertise.trim(), experienceYears: Number(form.experienceYears),
        currentJob: form.currentJob.trim() || undefined, bio: form.bio.trim(),
        website: optionalUrl(form.website), linkedin: optionalUrl(form.linkedin), youtube: optionalUrl(form.youtube),
        supportingDocumentMediaIds, identityCard: optionalUrl(form.identityCard),
        professionalEvidence: [
          ...(form.professionalEvidenceUrl.trim() ? [{
            kind: form.professionalEvidenceKind,
            url: form.professionalEvidenceUrl.trim(),
            description: form.professionalEvidenceDescription.trim(),
          }] : []),
        ],
      }, user.id);
      if (!isMountedRef.current) return;
      if (!result.success) {
        const message = `${result.message} Thông tin đã nhập vẫn được giữ lại.`;
        setError(message);
        toast('error', 'Gửi hồ sơ thất bại', message);
        return;
      }
      if (isLearnerAccount && result.request) {
        const nextEligibility = eligibility ? {
          ...eligibility,
          applicationStatus: result.request.status,
          applicationId: result.request.id,
          applicationType: 'APPLICATION',
        } : null;
        if (nextEligibility) cacheCreatorApplicationSnapshot(user.id, { request: result.request, eligibility: nextEligibility });
        toast('success', 'Đã gửi hồ sơ Creator', `Admin sẽ xét hồ sơ một lần và gửi lời mời đến ${result.request.email}. Tài khoản Learner hiện tại được giữ nguyên.`);
        router.replace('/contribute/status');
        return;
      }
      toast('success', 'Đã gửi hồ sơ Creator', result.message);
      router.replace('/contribute/status');
    } catch (uploadError) {
      if (!isMountedRef.current) return;
      const message = uploadError instanceof Error
        ? uploadError.message
        : 'Không thể tải tệp hoặc gửi hồ sơ. Tệp đã chọn và thông tin nhập vẫn được giữ lại; hãy thử lại.';
      setError(message);
      toast('error', 'Gửi hồ sơ thất bại', message);
    } finally { if (isMountedRef.current) setIsSubmitting(false); }
  };

  const enterStudio = async () => {
    const refreshed = await withAuthSessionLock(async () => {
      const refreshed = await forceRefreshSessionAction();
      if (isMountedRef.current && refreshed.success && refreshed.user && refreshed.sessionRevision) {
        dispatch(setUser({
          user: refreshed.user,
          sessionRevision: refreshed.sessionRevision,
          accessTokenExpiresAt: refreshed.accessTokenExpiresAt,
        }));
      }
      return refreshed;
    });
    if (!isMountedRef.current) return;
    if (refreshed.success && refreshed.user && refreshed.sessionRevision) {
      router.push('/creator/studio');
      return;
    }
    toast('error', 'Cần đăng nhập lại', refreshed.message || 'Phiên hiện tại chưa nhận quyền Creator.');
    router.push(withReturnIntent('/login', '/contribute'));
  };

  if (!isHydrated || isAuthLoading || (isCheckingStatus && canCheckApplicationStatus)) {
    return <Card className="rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><CardContent className="flex items-center justify-center gap-3 py-14" role="status" aria-live="polite"><Loader2 className="size-6 animate-spin text-primary" /><span className="text-sm text-slate-600">Đang kiểm tra trạng thái hồ sơ...</span></CardContent></Card>;
  }
  if (shouldEnterCreatorStudio) {
    return <Card className="rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><CardContent className="flex items-center justify-center gap-3 py-14" role="status" aria-live="polite"><Loader2 className="size-6 animate-spin text-primary" /><span className="text-sm text-slate-600">Đang mở Creator Studio...</span></CardContent></Card>;
  }

  if (!user) {
    return <Card className="rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <CardHeader><CardTitle>Đăng nhập để gửi hồ sơ Creator</CardTitle><CardDescription>Nếu đã có tài khoản Learner, hãy đăng nhập bằng tài khoản đó rồi điền hồ sơ cùng email Creator khác. Tài khoản và lịch sử học hiện tại sẽ được giữ nguyên. Nếu chưa có tài khoản, hãy đăng ký Học viên trước để tiếp tục gửi đầy đủ hồ sơ.</CardDescription></CardHeader>
      <CardContent className="flex flex-wrap gap-3"><Button asChild><Link href={withReturnIntent('/login', '/contribute')}>Đăng nhập tài khoản hiện có</Link></Button><Button asChild variant="outline"><Link href={withReturnIntent('/register', '/contribute')}>Đăng ký Học viên để gửi hồ sơ</Link></Button></CardContent>
    </Card>;
  }
  if (!canSubmitCreatorApplication && !isLearnerAccount) return <Card className="rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><CardHeader><CardTitle>Tài khoản hiện tại chưa thể gửi hồ sơ Creator</CardTitle><CardDescription>Hãy đăng nhập bằng tài khoản Creator để quản lý hồ sơ chuyên môn.</CardDescription></CardHeader></Card>;
  if (!eligibility) return <div role="alert"><ErrorState title="Chưa tải được trạng thái hồ sơ" description={error || 'Lỗi tải trạng thái không có nghĩa là bạn chưa gửi hồ sơ. Hãy thử lại trước khi tiếp tục.'} onRetry={() => user?.id && void refreshStatus(user.id)} retryLabel="Tải lại trạng thái" /></div>;

  return <Card className="rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
    <CardHeader className="space-y-1.5 border-b border-slate-100 px-5 py-5 sm:px-7">
      <CardTitle className="flex items-center gap-2 text-lg font-semibold text-slate-900"><FileText className="size-5 text-primary" />Hồ sơ Creator</CardTitle>
      <CardDescription className="text-sm text-slate-600">{isLearnerAccount
        ? 'Gửi hồ sơ chuyên môn cùng email chưa đăng ký NexEdu. Admin duyệt một lần và gửi lời mời tạo tài khoản Creator riêng; tài khoản Learner và lịch sử học của bạn không thay đổi.'
        : 'Điền thông tin liên quan đến chuyên môn của bạn. Sau khi được cấp quyền Creator, bạn có thể xuất bản khóa học khi hoàn tất nội dung và các thông tin bắt buộc.'}</CardDescription>
    </CardHeader>
    <CardContent className="space-y-6 px-5 py-6 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-3">
        <p className="text-sm text-slate-600">{isLearnerAccount
          ? <>Tài khoản Learner hiện tại: <strong className="font-semibold text-slate-900">{user.email}</strong> · Email Creator: <strong className="font-semibold text-slate-900">{existingRequest?.email || 'chưa nhập'}</strong></>
          : <>Role tài khoản: <strong className="font-semibold text-slate-900">{eligibility.role}</strong> · Quyền Studio: <strong className="font-semibold text-slate-900">{eligibility.credentialStatus}</strong></>}</p>
        <Button type="button" variant="outline" size="sm" disabled={isCheckingStatus} onClick={() => user?.id && void refreshStatus(user.id)}>{isCheckingStatus ? 'Đang kiểm tra...' : 'Kiểm tra lại trạng thái'}</Button>
      </div>
      {error && <div role="alert" className="space-y-2"><StatusMessage type="error" message={error} /><Button type="button" size="sm" variant="outline" disabled={isCheckingStatus} onClick={() => user?.id && void refreshStatus(user.id)}>Thử tải lại trạng thái</Button></div>}
      {existingRequest && <section aria-labelledby="creator-request-status" className="space-y-3 rounded-xl border border-primary/20 bg-primary/[0.04] p-4">
        <div className="flex flex-wrap items-center gap-2"><FileText className="size-4 text-primary" /><h2 id="creator-request-status" className="font-semibold text-slate-900">Trạng thái hồ sơ gần nhất</h2>
          {requestStatus === 'PENDING' && <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800"><Clock3 className="size-3.5" />Đang chờ duyệt</span>}
          {requestStatus === 'APPROVED' && <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800"><CheckCircle2 className="size-3.5" />Đã duyệt</span>}
          {requestStatus === 'REJECTED' && <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800"><AlertCircle className="size-3.5" />Cần cập nhật</span>}
        </div>
        {requestStatus === 'PENDING' && <div className="space-y-3"><p className="text-sm text-slate-600">{isLearnerAccount ? `Hồ sơ đang chờ Admin xét duyệt một lần. Nếu được duyệt, lời mời sẽ được gửi đến ${existingRequest.email}.` : existingRequest.requestType === 'EVIDENCE_UPDATE' ? 'Yêu cầu cập nhật minh chứng đang được xử lý. Credential ACTIVE hiện có vẫn giữ nguyên.' : 'Hồ sơ đang chờ Admin xử lý. Studio chỉ mở sau khi Auth xác nhận credential ACTIVE.'}</p>{hasActiveCredential && existingRequest.requestType === 'EVIDENCE_UPDATE' && <Button type="button" onClick={enterStudio}>Vào Creator Studio <ArrowRight className="ml-2 size-4" /></Button>}</div>}
        {requestStatus === 'APPROVED' && <div className="space-y-3"><p className="text-sm text-slate-900">{isLearnerAccount ? `Admin đã duyệt hồ sơ một lần. Lời mời tạo tài khoản Creator riêng sẽ đến ${existingRequest.email}; tài khoản Learner hiện tại không đổi.` : existingRequest.requestType === 'EVIDENCE_UPDATE' ? 'Yêu cầu cập nhật minh chứng đã được xử lý; quyền Creator hiện có không đổi.' : 'Admin đã duyệt hồ sơ Creator. Auth vẫn kiểm tra credential hiện hành trước khi mở Studio.'}</p>{!isLearnerAccount && (hasActiveCredential ? <div className="flex flex-wrap gap-2"><Button type="button" onClick={enterStudio} className="gap-2">Vào Creator Studio<ArrowRight className="size-4" /></Button>{!isEvidenceUpdate && <Button type="button" variant="outline" onClick={() => setIsEvidenceUpdate(true)}>Cập nhật minh chứng chuyên môn</Button>}</div> : <p className="text-sm text-destructive">Credential hiện không ACTIVE; không thể vào Studio.</p>)}</div>}
        {requestStatus === 'REJECTED' && <div className="space-y-2"><p className="text-sm text-slate-900">{existingRequest.requestType === 'EVIDENCE_UPDATE' ? 'Bản cập nhật minh chứng cần chỉnh sửa. Credential ACTIVE hiện có vẫn giữ nguyên.' : 'Hồ sơ cần chỉnh sửa trước khi gửi lại.'}</p>{existingRequest.rejectionReason && <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"><strong>Lý do:</strong> {existingRequest.rejectionReason}</p>}{hasActiveCredential && existingRequest.requestType === 'EVIDENCE_UPDATE' && <Button type="button" variant="outline" onClick={() => setIsEvidenceUpdate(true)}>Sửa bản cập nhật minh chứng</Button>}{hasActiveCredential && <Button type="button" onClick={enterStudio}>Vào Creator Studio <ArrowRight className="ml-2 size-4" /></Button>}</div>}
      </section>}

      {canShowForm && <>
        {isEvidenceUpdate && <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">Đây là yêu cầu cập nhật bằng chứng riêng. Quyền Creator hiện có không đổi trong khi chờ xử lý.</div>}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 lg:hidden">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900"><ShieldCheck className="size-4 text-primary" />Quy trình xét duyệt</p>
          {isLearnerAccount ? (
            <ol className="grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
              <li><span className="font-semibold text-slate-900">1.</span> Gửi một lần hồ sơ đầy đủ và email chưa đăng ký NexEdu.</li>
              <li><span className="font-semibold text-slate-900">2.</span> Admin duyệt hồ sơ một lần; email này được phép đăng ký và nhận lời mời.</li>
              <li className="sm:col-span-2"><span className="font-semibold text-slate-900">3.</span> Dùng lời mời để tạo tài khoản Creator riêng. Tài khoản Learner và lịch sử học vẫn được giữ nguyên.</li>
            </ol>
          ) : (
            <ol className="grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
              <li><span className="font-semibold text-slate-900">1.</span> Gửi thông tin và liên kết tham khảo chuyên môn.</li>
              <li><span className="font-semibold text-slate-900">2.</span> Admin xử lý hồ sơ cấp quyền đóng góp.</li>
              <li><span className="font-semibold text-slate-900">3.</span> Tạo nội dung trong thư viện và ghép chúng thành khóa học.</li>
              <li><span className="font-semibold text-slate-900">4.</span> Kiểm tra khóa học rồi xuất bản trực tiếp.</li>
            </ol>
          )}
        </div>
        {error && <div className="space-y-2"><StatusMessage type="error" message={error} />{!isCheckingStatus && <Button type="button" variant="outline" onClick={() => void refreshStatus(user.id)}>Kiểm tra lại trạng thái</Button>}</div>}
        <form onSubmit={onSubmit} noValidate className="space-y-7" aria-describedby="creator-form-intro">
          <p id="creator-form-intro" className="text-xs text-slate-500">Trường có dấu * là bắt buộc. Thông tin đang nhập chỉ giữ trong trang này cho đến khi gửi thành công.</p>
          {isLearnerAccount && <section aria-labelledby="creator-email-heading" className="space-y-3 rounded-xl border border-primary/25 bg-primary/[0.04] p-4 sm:p-5">
            <div className="space-y-1">
              <h2 id="creator-email-heading" className="text-sm font-semibold text-slate-900">01 · Email nhận lời mời Creator</h2>
              <p className="text-xs leading-relaxed text-slate-600">Nhập email khác với email Learner hiện tại. Admin sẽ xét hồ sơ một lần và gửi lời mời tạo tài khoản Creator đến địa chỉ này.</p>
            </div>
            <Field id="email" label="Email sẽ nhận lời mời Creator" required className="w-full" value={form.email} error={errors.email} onChange={(value) => updateField('email', value)} placeholder="Nhập email chưa đăng ký NexEdu" type="email" autoComplete="off" />
          </section>}
          <section aria-labelledby="creator-profile-heading" className="space-y-4 border-t border-slate-100 pt-5">
            <SectionHeader id="creator-profile-heading" title="02 · Thông tin và chuyên môn" description="Cho biết cách liên hệ và lĩnh vực bạn có thể đóng góp." />
            <div className="grid gap-4 md:grid-cols-2">
              <Field id="fullName" label="Họ và tên" required value={form.fullName} error={errors.fullName} onChange={(value) => updateField('fullName', value)} autoComplete="name" />
              <Field id="phone" label="Số điện thoại" required value={form.phone} error={errors.phone} onChange={(value) => updateField('phone', value)} placeholder="Ví dụ: 0901234567" type="tel" autoComplete="tel" />
              <Field id="expertise" label="Chuyên môn chính" required value={form.expertise} error={errors.expertise} onChange={(value) => updateField('expertise', value)} placeholder="Ví dụ: Lập trình Frontend" />
              <Field id="experienceYears" label="Số năm kinh nghiệm" required value={form.experienceYears} error={errors.experienceYears} onChange={(value) => updateField('experienceYears', value)} type="number" min="0" step="1" />
              <Field id="specialization" label="Lĩnh vực chuyên sâu" value={form.specialization} onChange={(value) => updateField('specialization', value)} placeholder="Ví dụ: React, Next.js" />
              <Field id="currentJob" label="Công việc hiện tại" value={form.currentJob} onChange={(value) => updateField('currentJob', value)} placeholder="Không bắt buộc" />
              <TextareaField id="bio" label="Giới thiệu bản thân" required value={form.bio} error={errors.bio} onChange={(value) => updateField('bio', value)} placeholder="Nêu kinh nghiệm, dự án đã làm và thế mạnh chuyên môn." />
            </div>
          </section>

          <section aria-labelledby="creator-links-heading" className="space-y-4 border-t border-slate-100 pt-5">
            <SectionHeader id="creator-links-heading" title="03 · Liên kết tham khảo" description="Chia sẻ website hoặc hồ sơ chuyên môn nếu có." />
            <div className="grid gap-4 md:grid-cols-2">
              <Field id="website" label="Website cá nhân" value={form.website} error={errors.website} onChange={(value) => updateField('website', value)} placeholder="https://..." type="url" />
              <Field id="linkedin" label="LinkedIn" value={form.linkedin} error={errors.linkedin} onChange={(value) => updateField('linkedin', value)} placeholder="https://..." type="url" />
              <Field id="youtube" label="YouTube hoặc kênh demo" value={form.youtube} error={errors.youtube} onChange={(value) => updateField('youtube', value)} placeholder="https://..." type="url" className="md:col-span-2" />
            </div>
          </section>

          <section aria-labelledby="creator-evidence-heading" className="space-y-4 border-t border-slate-100 pt-5">
            <SectionHeader id="creator-evidence-heading" title="04 · Minh chứng chuyên môn" description={isEvidenceUpdate ? 'Có thể cập nhật bài dạy, dự án, bài viết và tài liệu chuyên môn. Chỉ gửi liên kết HTTPS công khai.' : 'Bắt buộc ít nhất một bài dạy mẫu, dự án hoặc bài viết do bạn thực hiện. Tệp CV và chứng chỉ là tùy chọn, được lưu riêng tư.'} />
            <div className="grid gap-4 md:grid-cols-2">
              <SelectField id="professionalEvidenceKind" label="Loại minh chứng" value={form.professionalEvidenceKind} onChange={(value) => updateField('professionalEvidenceKind', value as ProfessionalEvidenceKind)} />
              <Field id="professionalEvidenceUrl" label="Liên kết minh chứng" required={!isEvidenceUpdate} value={form.professionalEvidenceUrl} error={errors.professionalEvidenceUrl} onChange={(value) => updateField('professionalEvidenceUrl', value)} placeholder="https://..." type="url" />
              <TextareaField id="professionalEvidenceDescription" label="Mô tả minh chứng" required={!isEvidenceUpdate} value={form.professionalEvidenceDescription} error={errors.professionalEvidenceDescription} onChange={(value) => updateField('professionalEvidenceDescription', value)} placeholder="Vai trò của bạn và nội dung Admin cần xem xét." />
            </div>
            <div className="space-y-2.5 rounded-xl border border-dashed border-slate-300/90 bg-slate-50/70 p-4">
              <p className="text-sm font-semibold text-slate-900">Tài liệu bổ sung (tùy chọn)</p>
              <SupportingDocumentsField
                label="Tệp CV và chứng chỉ chuyên môn"
                files={form.documentFiles}
                existingMediaIds={form.supportingDocumentMediaIds}
                error={errors.documentFiles}
                disabled={isSubmitting}
                onChange={updateEvidenceFiles}
              />
            </div>
          </section>

          <div className="flex flex-col gap-3 border-t border-slate-200/80 pt-5 sm:flex-row sm:items-center">
            <Button type="submit" disabled={isSubmitting} className="min-h-11 w-full sm:w-auto">
              {isSubmitting ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang gửi hồ sơ...</> : <><BookOpen className="mr-2 size-4" />{isEvidenceUpdate ? 'Gửi cập nhật hồ sơ' : 'Gửi hồ sơ Creator'}</>}
            </Button>
            {isEvidenceUpdate && requestStatus === 'APPROVED' && <Button type="button" variant="outline" onClick={() => { setIsEvidenceUpdate(false); setErrors({}); }} disabled={isSubmitting}>Hủy cập nhật</Button>}
            <p className="text-xs leading-relaxed text-slate-500">Bạn sẽ nhận thông báo khi hồ sơ được xử lý. Thời gian phản hồi phụ thuộc vào năng lực xử lý hiện có.</p>
          </div>
        </form>
      </>}
    </CardContent>
    {existingRequest && requestStatus === 'PENDING' && <CardFooter className="border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-7"><p className="text-xs text-slate-500">Hồ sơ đã gửi. Bạn có thể quay lại trang này để xem trạng thái mới nhất.</p></CardFooter>}
  </Card>;
}

function SelectField({ id, label, value, onChange }: {
  id: TextFormField; label: string; value: ProfessionalEvidenceKind; onChange: (value: string) => void;
}) {
  const inputId = `creator-${id}`;
  return <div className="space-y-1.5">
    <label htmlFor={inputId} className="text-sm font-semibold text-foreground">{label}</label>
    <Select id={inputId} name={id} value={value} onChange={(event) => onChange(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
      <option value="TEACHING_SAMPLE">Bài dạy mẫu</option>
      <option value="PROJECT">Dự án đã thực hiện</option>
      <option value="ARTICLE">Bài viết chuyên môn</option>
    </Select>
  </div>;
}

function Field({ id, label, value, onChange, placeholder, type = 'text', className = '', required = false, error, ...inputProps }: {
  id: TextFormField; label: string; value: string; onChange: (value: string) => void; placeholder?: string;
  type?: string; className?: string; required?: boolean; error?: string; autoComplete?: string; min?: string; step?: string;
}) {
  const inputId = `creator-${id}`;
  const errorId = `${inputId}-error`;
  return <div className={`space-y-1.5 ${className}`}>
    <label htmlFor={inputId} className="text-sm font-semibold text-foreground">{label}{required && <span aria-hidden="true" className="text-destructive"> *</span>}{required && <span className="sr-only"> (bắt buộc)</span>}</label>
    <Input id={inputId} name={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} required={required} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} className={error ? 'border-destructive focus-visible:ring-destructive' : ''} {...inputProps} />
    {error && <p id={errorId} className="text-sm text-destructive" role="alert">{error}</p>}
  </div>;
}

function SupportingDocumentsField({ label, files, existingMediaIds, error, disabled, onChange }: {
  label: string; files: File[]; existingMediaIds: string[]; error?: string; disabled?: boolean;
  onChange: (files: File[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = 'creator-documentFiles-input';
  const triggerId = 'creator-documentFiles';
  const errorId = `${inputId}-error`;
  const descriptionId = `${inputId}-description`;
  return <div className="space-y-1.5">
    <label htmlFor={inputId} className="text-sm font-semibold text-foreground">{label}</label>
    <div className="flex flex-wrap items-center gap-3">
      <Input
        ref={inputRef}
        id={inputId}
        name="supportingDocuments"
        type="file"
        multiple
        accept={EVIDENCE_FILE_ACCEPT}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          onChange(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = '';
        }}
        className="sr-only"
      />
      <Button
        id={triggerId}
        type="button"
        variant="outline"
        disabled={disabled}
        aria-label={`Chọn ${label}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId}
        className={error ? 'border-destructive focus-visible:ring-destructive' : ''}
        onClick={() => inputRef.current?.click()}
      >
        <FileText aria-hidden="true" />
        Chọn tệp
      </Button>
      <p className="min-w-0 break-all text-sm text-muted-foreground" role="status">
        {files.length > 0
          ? `${files.length} tệp mới: ${files.map((file) => file.name).join(', ')}`
          : existingMediaIds.length > 0
            ? `${existingMediaIds.length} tệp đã lưu sẽ được giữ lại.`
            : 'Chưa chọn tệp'}
      </p>
    </div>
    <p id={descriptionId} className="text-xs text-muted-foreground">PDF, DOC hoặc DOCX; tối đa {MAX_EVIDENCE_FILES} tệp, 10 MiB mỗi tệp. Tệp được lưu riêng tư để Creator và Admin xem xét.</p>
    {error && <p id={errorId} className="text-sm text-destructive" role="alert">{error}</p>}
  </div>;
}

function TextareaField({ id, label, value, onChange, placeholder, required = false, error }: {
  id: TextFormField; label: string; value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean; error?: string;
}) {
  const inputId = `creator-${id}`;
  const errorId = `${inputId}-error`;
  return <div className="space-y-1.5 md:col-span-2">
    <label htmlFor={inputId} className="text-sm font-semibold text-foreground">{label}{required && <span aria-hidden="true" className="text-destructive"> *</span>}{required && <span className="sr-only"> (bắt buộc)</span>}</label>
    <Textarea id={inputId} name={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} required={required} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} className={error ? 'border-destructive focus-visible:ring-destructive' : ''} />
    {error && <p id={errorId} className="text-sm text-destructive" role="alert">{error}</p>}
  </div>;
}
