'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ArrowRight, BookOpen, CheckCircle2, Clock3, FileText, Loader2, ShieldCheck } from 'lucide-react';
import { forceRefreshSessionAction, logoutAction } from '@/app/actions/auth';
import {
  confirmMediaUploadAction,
  createInstructorRequestAction,
  getMyPendingInstructorRequestAction,
  requestMediaUploadAction,
  type InstructorRequestDto,
  type ProfessionalEvidenceKind,
} from '@/app/actions/instructor';
import { logout, setUser } from '@/lib/redux/authSlice';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import type { RootState } from '@/lib/redux/store';
import { useHydrated } from '@/hooks/use-hydrated';
import { consumeCreatorApplicationSnapshot, peekCreatorApplicationSnapshot } from '@/lib/creator/creator-application-snapshot';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { StatusMessage } from '@/components/ui/status-message';
import { authToast, toast } from '@/components/ui/toast';
import { SectionHeader } from '@/components/ui/page-header';
import { withReturnIntent } from '@lms/types';
import { AuthSessionLockUnavailable, withAuthSessionLock } from '@/components/auth/auth-session-restore';

type InstructorRequestForm = {
  fullName: string; phone: string; expertise: string; specialization: string; experienceYears: string;
  currentJob: string; bio: string; website: string; linkedin: string; youtube: string; teachingOrganizationUrl: string; facebookUrl: string; cvFile: File | null;
  cvMediaId?: string; certificateFile: File | null; certificateMediaId?: string; identityCard: string; professionalEvidenceKind: ProfessionalEvidenceKind;
  professionalEvidenceUrl: string; professionalEvidenceDescription: string;
};

type FormField = keyof InstructorRequestForm;
type TextFormField = Exclude<FormField, 'cvFile' | 'certificateFile' | 'cvMediaId' | 'certificateMediaId'>;
type FieldErrors = Partial<Record<FormField, string>>;

const defaultForm: InstructorRequestForm = {
  fullName: '', phone: '', expertise: '', specialization: '', experienceYears: '0', currentJob: '', bio: '',
  website: '', linkedin: '',
  youtube: '', teachingOrganizationUrl: '', facebookUrl: '', cvFile: null, certificateFile: null, identityCard: '',
  professionalEvidenceKind: 'TEACHING_SAMPLE', professionalEvidenceUrl: '', professionalEvidenceDescription: '',
};

const EVIDENCE_MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const EVIDENCE_FILE_ACCEPT = '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MAX_EVIDENCE_FILE_SIZE = 10 * 1024 * 1024;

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
function evidenceFileError(file: File | null): string | undefined {
  if (!file) return undefined;
  if (!evidenceMimeType(file)) return 'Chọn tệp PDF, DOC hoặc DOCX hợp lệ.';
  if (file.size <= 0 || file.size > MAX_EVIDENCE_FILE_SIZE) return 'Tệp phải lớn hơn 0 và không vượt quá 10 MiB.';
  return undefined;
}
function formFromRequest(request: InstructorRequestDto): InstructorRequestForm {
  const evidence = request.professionalEvidence?.find((item) => ['TEACHING_SAMPLE', 'PROJECT', 'ARTICLE'].includes(item.kind));
  const teachingOrganization = request.professionalEvidence?.find((item) => item.kind === 'TEACHING_ORGANIZATION');
  const professionalProfile = request.professionalEvidence?.find((item) => item.kind === 'PROFESSIONAL_PROFILE');
  return {
    fullName: request.fullName || '', phone: request.phone || '', expertise: request.expertise || '',
    specialization: request.specialization || '', experienceYears: String(request.experienceYears ?? 0),
    currentJob: request.currentJob || '', bio: request.bio || '', website: request.website || '', linkedin: request.linkedin || '',
    youtube: request.youtube || '', teachingOrganizationUrl: teachingOrganization?.url || '', facebookUrl: professionalProfile?.url || '',
    cvFile: null, cvMediaId: request.cvMediaId || undefined,
    certificateFile: null, certificateMediaId: request.certificateMediaId || undefined, identityCard: '',
    professionalEvidenceKind: evidence?.kind || 'TEACHING_SAMPLE', professionalEvidenceUrl: evidence?.url || '',
    professionalEvidenceDescription: evidence?.description || '',
  };
}
function validate(form: InstructorRequestForm, requireProfessionalEvidence: boolean): FieldErrors {
  const errors: FieldErrors = {};
  if (form.fullName.trim().length < 2) errors.fullName = 'Nhập họ tên có ít nhất 2 ký tự.';
  if (form.phone.trim().length < 9) errors.phone = 'Số điện thoại cần có ít nhất 9 ký tự.';
  if (form.expertise.trim().length < 2) errors.expertise = 'Nhập chuyên môn chính có ít nhất 2 ký tự.';
  if (!Number.isInteger(Number(form.experienceYears)) || Number(form.experienceYears) < 0) errors.experienceYears = 'Nhập số nguyên không âm.';
  if (form.bio.trim().length < 10) errors.bio = 'Giới thiệu cần có ít nhất 10 ký tự.';
  for (const field of ['website', 'linkedin', 'youtube'] as const) {
    if (!isValidUrl(form[field])) errors[field] = 'Liên kết cần bắt đầu bằng http:// hoặc https://.';
  }
  const cvFileError = evidenceFileError(form.cvFile);
  const certificateFileError = evidenceFileError(form.certificateFile);
  if (cvFileError) errors.cvFile = cvFileError;
  if (certificateFileError) errors.certificateFile = certificateFileError;
  if (!isValidUrl(form.identityCard, true)) errors.identityCard = 'Dùng liên kết HTTPS công khai, không kèm thông tin đăng nhập hoặc mã truy cập.';
  for (const field of ['teachingOrganizationUrl', 'facebookUrl'] as const) {
    if (!isValidUrl(form[field], true)) errors[field] = 'Dùng liên kết HTTPS công khai, không kèm thông tin đăng nhập hoặc mã truy cập.';
  }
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
  const canSubmitCreatorApplication = user?.role === 'CREATOR';
  const isMountedRef = useRef(true);
  const handoff = useMemo(() => user?.id ? peekCreatorApplicationSnapshot(user.id) : null, [user?.id]);
  const handoffHandledRef = useRef<number | null>(null);
  const uploadedEvidenceRef = useRef<Partial<Record<'cvFile' | 'certificateFile', { file: File; mediaId: string }>>>({});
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
    if (!canSubmitCreatorApplication || isAuthLoading || !user?.id) return;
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
  }, [canSubmitCreatorApplication, handoff, isAuthLoading, refreshStatus, user?.id]);

  const requestStatus = normalizeStatus(existingRequest?.status);
  const hasActiveCredential = Boolean(eligibility?.eligible
    && eligibility.accountStatus === 'ACTIVE'
    && eligibility.credentialStatus === 'ACTIVE'
    && eligibility.credential?.status === 'ACTIVE'
    && eligibility.credential.id);
  const canShowForm = useMemo(() => !existingRequest || requestStatus === 'REJECTED' || (isEvidenceUpdate && requestStatus === 'APPROVED'), [existingRequest, requestStatus, isEvidenceUpdate]);
  const updateField = (field: TextFormField, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setError('');
  };

  const updateEvidenceFile = (field: 'cvFile' | 'certificateFile', file: File | null) => {
    const mediaIdField = field === 'cvFile' ? 'cvMediaId' : 'certificateMediaId';
    uploadedEvidenceRef.current[field] = undefined;
    setForm((current) => ({ ...current, [field]: file, [mediaIdField]: undefined }));
    setErrors((current) => ({ ...current, [field]: evidenceFileError(file) }));
    setError('');
  };

  const uploadEvidenceFile = async (field: 'cvFile' | 'certificateFile', file: File): Promise<string> => {
    const cachedUpload = uploadedEvidenceRef.current[field];
    if (cachedUpload?.file === file) return cachedUpload.mediaId;
    const mimeType = evidenceMimeType(file);
    if (!mimeType || file.size <= 0 || file.size > MAX_EVIDENCE_FILE_SIZE) {
      throw new Error(evidenceFileError(file) || 'Tệp minh chứng không hợp lệ.');
    }

    const presigned = await requestMediaUploadAction({
      filename: file.name,
      mimeType,
      size: file.size,
      type: 'DOCUMENT',
      accessClass: 'CREATOR_APPLICATION_EVIDENCE',
    }, user?.id);
    if (!presigned.success || !presigned.data) throw new Error(presigned.message || 'Không thể bắt đầu tải tệp lên.');

    let uploaded: Response;
    try {
      uploaded = await fetch(presigned.data.presignedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      });
    } catch {
      throw new Error('Không thể kết nối tới Media để tải tệp. Tệp đã chọn vẫn được giữ lại; hãy thử lại.');
    }
    if (!uploaded.ok) {
      const receipt = await uploaded.json().catch(() => null) as { message?: string } | null;
      throw new Error(receipt?.message || 'Tệp chưa được tải lên. Thông tin hồ sơ vẫn được giữ lại.');
    }

    const confirmed = await confirmMediaUploadAction(presigned.data.mediaId, user?.id);
    if (!confirmed.success || confirmed.data?.status !== 'UPLOADED') {
      throw new Error(confirmed.message || 'Media chưa xác nhận được tệp. Hãy thử lại trước khi gửi hồ sơ.');
    }
    uploadedEvidenceRef.current[field] = { file, mediaId: presigned.data.mediaId };
    return presigned.data.mediaId;
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    const nextErrors = validate(form, !isEvidenceUpdate);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      const firstInvalid = document.getElementById(`creator-${Object.keys(nextErrors)[0]}`);
      firstInvalid?.focus();
      const message = 'Kiểm tra các trường được đánh dấu rồi gửi lại hồ sơ.';
      setError(message);
      toast('error', 'Hồ sơ chưa hợp lệ', message);
      return;
    }
    setIsSubmitting(true);
    setError('');
    try {
      const cvMediaId = form.cvFile ? await uploadEvidenceFile('cvFile', form.cvFile) : form.cvMediaId;
      if (cvMediaId && cvMediaId !== form.cvMediaId) setForm((current) => ({ ...current, cvMediaId }));
      const certificateMediaId = form.certificateFile
        ? await uploadEvidenceFile('certificateFile', form.certificateFile)
        : form.certificateMediaId;
      if (certificateMediaId && certificateMediaId !== form.certificateMediaId) {
        setForm((current) => ({ ...current, certificateMediaId }));
      }
      const result = await createInstructorRequestAction({
        submissionType: isEvidenceUpdate ? 'EVIDENCE_UPDATE' : 'APPLICATION',
        fullName: form.fullName.trim(), phone: form.phone.trim(), expertise: form.expertise.trim(),
        specialization: form.specialization.trim() || form.expertise.trim(), experienceYears: Number(form.experienceYears),
        currentJob: form.currentJob.trim() || undefined, bio: form.bio.trim(),
        website: optionalUrl(form.website), linkedin: optionalUrl(form.linkedin), youtube: optionalUrl(form.youtube),
        cvMediaId, certificateMediaId, identityCard: optionalUrl(form.identityCard),
        professionalEvidence: [
          ...(form.professionalEvidenceUrl.trim() ? [{
            kind: form.professionalEvidenceKind,
            url: form.professionalEvidenceUrl.trim(),
            description: form.professionalEvidenceDescription.trim(),
          }] : []),
          ...(form.teachingOrganizationUrl.trim() ? [{
            kind: 'TEACHING_ORGANIZATION' as const,
            url: form.teachingOrganizationUrl.trim(),
            description: 'Liên kết tham chiếu đơn vị từng giảng dạy do ứng viên cung cấp.',
          }] : []),
          ...(form.facebookUrl.trim() ? [{
            kind: 'PROFESSIONAL_PROFILE' as const,
            url: form.facebookUrl.trim(),
            description: 'Trang Facebook hoặc hồ sơ chuyên môn do ứng viên cung cấp.',
          }] : []),
        ],
      }, user.id);
      if (!isMountedRef.current) return;
      if (!result.success) {
        setError(result.message || 'Không thể gửi hồ sơ. Thông tin đã nhập vẫn được giữ lại.');
        toast('error', 'Gửi hồ sơ thất bại', result.message || 'Hãy kiểm tra kết nối rồi thử lại.');
        return;
      }
      toast('success', 'Đã gửi hồ sơ Creator', result.message);
      router.replace('/creator/status');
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
    router.push(withReturnIntent('/login', '/creator/apply'));
  };

  const leaveLearnerAccount = async () => {
    try {
      const result = await withAuthSessionLock(async () => {
        const result = await logoutAction();
        dispatch(logout());
        return result;
      });
      authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
        ? 'Phiên đăng nhập đã được kết thúc.'
        : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
      router.push('/register/creator');
    } catch (error) {
      if (error instanceof AuthSessionLockUnavailable) {
        const result = await logoutAction();
        dispatch(logout());
        authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
          ? 'Phiên đăng nhập đã được kết thúc.'
          : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
        router.push('/register/creator');
        return;
      }
      authToast('error', 'Chưa thể đăng xuất an toàn', 'Đã xảy ra lỗi khi đăng xuất. Vui lòng thử lại.');
    }
  };

  if (!isHydrated || isAuthLoading || (isCheckingStatus && canSubmitCreatorApplication)) {
    return <Card className="glass-panel border-white/60"><CardContent className="flex items-center justify-center gap-3 py-14" role="status" aria-live="polite"><Loader2 className="size-6 animate-spin text-primary" /><span className="text-sm text-muted-foreground">Đang kiểm tra trạng thái hồ sơ...</span></CardContent></Card>;
  }

  if (!user) {
    return <Card className="glass-panel border-white/60">
      <CardHeader><CardTitle>Tạo tài khoản Creator để gửi hồ sơ</CardTitle><CardDescription>Creator là tài khoản mới riêng biệt. Sau khi đăng ký, bạn sẽ quay lại đây để bổ sung hồ sơ và chờ Admin cấp credential cho quyền đóng góp.</CardDescription></CardHeader>
      <CardContent className="flex flex-wrap gap-3"><Button asChild><Link href="/register/creator">Tạo tài khoản Creator</Link></Button><Button asChild variant="outline"><Link href={withReturnIntent('/login', '/creator/apply')}>Đăng nhập tài khoản Creator</Link></Button></CardContent>
    </Card>;
  }
  if (!canSubmitCreatorApplication) return <Card className="glass-panel border-white/60"><CardHeader><CardTitle>Tài khoản Learner không thể chuyển thành Creator</CardTitle><CardDescription>Đăng xuất rồi tạo một tài khoản Creator mới bằng email chưa được NexEdu đăng ký. Tài khoản và lịch sử học hiện tại sẽ được giữ riêng.</CardDescription></CardHeader><CardContent><Button type="button" onClick={() => void leaveLearnerAccount()}>Đăng xuất và tạo tài khoản Creator</Button></CardContent></Card>;
  if (!eligibility) return <div role="alert"><ErrorState title="Chưa tải được trạng thái hồ sơ" description={error || 'Lỗi tải trạng thái không có nghĩa là bạn chưa gửi hồ sơ. Hãy thử lại trước khi tiếp tục.'} onRetry={() => user?.id && void refreshStatus(user.id)} retryLabel="Tải lại trạng thái" /></div>;

  return <Card className="glass-panel border-white/60 shadow-lg shadow-primary/5">
    <CardHeader className="space-y-2 border-b border-primary/10 px-5 py-5 sm:px-8">
      <CardTitle className="flex items-center gap-2 text-xl"><FileText className="size-5 text-primary" />Hồ sơ Creator</CardTitle>
      <CardDescription>Điền thông tin liên quan đến chuyên môn của bạn. Credential ACTIVE cho phép tự xuất bản Course/Skill đạt readiness; Creator Learning Path và mapping vào Item chuẩn được review riêng.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-6 px-5 py-6 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Role tài khoản: <strong className="text-foreground">{eligibility.role}</strong>. Quyền Studio: <strong className="text-foreground">{eligibility.credentialStatus}</strong>.</p>
        <Button type="button" variant="outline" size="sm" disabled={isCheckingStatus} onClick={() => user?.id && void refreshStatus(user.id)}>{isCheckingStatus ? 'Đang kiểm tra...' : 'Kiểm tra lại trạng thái'}</Button>
      </div>
      {error && <div role="alert" className="space-y-2"><StatusMessage type="error" message={error} /><Button type="button" size="sm" variant="outline" disabled={isCheckingStatus} onClick={() => user?.id && void refreshStatus(user.id)}>Thử tải lại trạng thái</Button></div>}
      {existingRequest && <section aria-labelledby="creator-request-status" className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
        <div className="flex flex-wrap items-center gap-2"><FileText className="size-4 text-primary" /><h2 id="creator-request-status" className="font-semibold">Trạng thái hồ sơ gần nhất</h2>
          {requestStatus === 'PENDING' && <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800"><Clock3 className="size-3.5" />Đang chờ duyệt</span>}
          {requestStatus === 'APPROVED' && <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800"><CheckCircle2 className="size-3.5" />Đã duyệt</span>}
          {requestStatus === 'REJECTED' && <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800"><AlertCircle className="size-3.5" />Cần cập nhật</span>}
        </div>
        {requestStatus === 'PENDING' && <div className="space-y-3"><p className="text-sm text-muted-foreground">{existingRequest.requestType === 'EVIDENCE_UPDATE' ? 'Yêu cầu cập nhật minh chứng đang được xử lý. Credential ACTIVE hiện có vẫn giữ nguyên.' : 'Hồ sơ đang chờ Admin xử lý. Studio chỉ mở sau khi Auth xác nhận credential ACTIVE.'}</p>{hasActiveCredential && existingRequest.requestType === 'EVIDENCE_UPDATE' && <Button type="button" onClick={enterStudio}>Vào Creator Studio <ArrowRight className="ml-2 size-4" /></Button>}</div>}
        {requestStatus === 'APPROVED' && <div className="space-y-3"><p className="text-sm text-foreground">{existingRequest.requestType === 'EVIDENCE_UPDATE' ? 'Yêu cầu cập nhật minh chứng đã được xử lý; quyền Creator hiện có không đổi.' : 'Admin đã duyệt hồ sơ Creator. Auth vẫn kiểm tra credential hiện hành trước khi mở Studio.'}</p>{hasActiveCredential ? <div className="flex flex-wrap gap-2"><Button type="button" onClick={enterStudio} className="gap-2">Vào Creator Studio<ArrowRight className="size-4" /></Button>{!isEvidenceUpdate && <Button type="button" variant="outline" onClick={() => setIsEvidenceUpdate(true)}>Cập nhật minh chứng chuyên môn</Button>}</div> : <p className="text-sm text-destructive">Credential hiện không ACTIVE; không thể vào Studio.</p>}</div>}
        {requestStatus === 'REJECTED' && <div className="space-y-2"><p className="text-sm text-foreground">{existingRequest.requestType === 'EVIDENCE_UPDATE' ? 'Bản cập nhật minh chứng cần chỉnh sửa. Credential ACTIVE hiện có vẫn giữ nguyên.' : 'Hồ sơ cần chỉnh sửa trước khi gửi lại.'}</p>{existingRequest.rejectionReason && <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"><strong>Lý do:</strong> {existingRequest.rejectionReason}</p>}{hasActiveCredential && existingRequest.requestType === 'EVIDENCE_UPDATE' && <Button type="button" variant="outline" onClick={() => setIsEvidenceUpdate(true)}>Sửa bản cập nhật minh chứng</Button>}{hasActiveCredential && <Button type="button" onClick={enterStudio}>Vào Creator Studio <ArrowRight className="ml-2 size-4" /></Button>}</div>}
      </section>}

      {canShowForm && <>
        {isEvidenceUpdate && <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">Đây là yêu cầu cập nhật bằng chứng riêng. Quyền Creator hiện có không đổi trong khi chờ xử lý.</div>}
        <div className="rounded-xl border border-primary/15 bg-white/60 p-4">
          <p className="mb-3 flex items-center gap-2 font-semibold text-foreground"><ShieldCheck className="size-4 text-primary" />Quy trình xét duyệt</p>
          <ol className="grid gap-3 text-sm text-muted-foreground sm:grid-cols-2">
            <li><span className="font-semibold text-foreground">1.</span> Gửi thông tin và liên kết tham khảo chuyên môn.</li>
            <li><span className="font-semibold text-foreground">2.</span> Admin xử lý hồ sơ cấp quyền đóng góp.</li>
            <li><span className="font-semibold text-foreground">3.</span> Tự xuất bản Course/Skill của bạn khi readiness đạt; Creator Learning Path và mapping vào Item chuẩn được xét duyệt riêng.</li>
            <li><span className="font-semibold text-foreground">4.</span> Sau khi được cấp quyền, bạn có thể tạo Course hoặc đóng góp tài nguyên miễn phí.</li>
          </ol>
        </div>
        {error && <div className="space-y-2"><StatusMessage type="error" message={error} />{!isCheckingStatus && <Button type="button" variant="outline" onClick={() => void refreshStatus(user.id)}>Kiểm tra lại trạng thái</Button>}</div>}
        <form onSubmit={onSubmit} noValidate className="space-y-8" aria-describedby="creator-form-intro">
          <p id="creator-form-intro" className="text-sm text-muted-foreground">Trường có dấu * là bắt buộc. Thông tin đang nhập chỉ còn trong trang này cho đến khi gửi thành công.</p>
          <section aria-labelledby="creator-profile-heading" className="space-y-4">
            <SectionHeader id="creator-profile-heading" title="Thông tin và chuyên môn" description="Cho biết cách liên hệ và lĩnh vực bạn có thể đóng góp." />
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

          <section aria-labelledby="creator-links-heading" className="space-y-4">
            <SectionHeader id="creator-links-heading" title="Liên kết tham khảo" description="Chia sẻ website hoặc hồ sơ chuyên môn nếu có." />
            <div className="grid gap-4 md:grid-cols-2">
              <Field id="website" label="Website cá nhân" value={form.website} error={errors.website} onChange={(value) => updateField('website', value)} placeholder="https://..." type="url" />
              <Field id="linkedin" label="LinkedIn" value={form.linkedin} error={errors.linkedin} onChange={(value) => updateField('linkedin', value)} placeholder="https://..." type="url" />
              <Field id="youtube" label="YouTube hoặc kênh demo" value={form.youtube} error={errors.youtube} onChange={(value) => updateField('youtube', value)} placeholder="https://..." type="url" className="md:col-span-2" />
            </div>
          </section>

          <section aria-labelledby="creator-evidence-heading" className="space-y-4">
            <SectionHeader id="creator-evidence-heading" title="Minh chứng chuyên môn" description={isEvidenceUpdate ? 'Có thể cập nhật bài dạy, dự án, bài viết và các liên kết tham khảo. Chỉ gửi liên kết HTTPS công khai.' : 'Bắt buộc ít nhất một bài dạy mẫu, dự án hoặc bài viết do bạn thực hiện. Liên kết nơi từng giảng dạy và Facebook chuyên môn là tùy chọn. CV và chứng chỉ là tệp tùy chọn được lưu riêng tư.'} />
            <div className="grid gap-4 md:grid-cols-2">
              <SelectField id="professionalEvidenceKind" label="Loại minh chứng" value={form.professionalEvidenceKind} onChange={(value) => updateField('professionalEvidenceKind', value as ProfessionalEvidenceKind)} />
              <Field id="professionalEvidenceUrl" label="Liên kết minh chứng" required={!isEvidenceUpdate} value={form.professionalEvidenceUrl} error={errors.professionalEvidenceUrl} onChange={(value) => updateField('professionalEvidenceUrl', value)} placeholder="https://..." type="url" />
              <TextareaField id="professionalEvidenceDescription" label="Mô tả minh chứng" required={!isEvidenceUpdate} value={form.professionalEvidenceDescription} error={errors.professionalEvidenceDescription} onChange={(value) => updateField('professionalEvidenceDescription', value)} placeholder="Vai trò của bạn và nội dung Admin cần xem xét." />
            </div>
            <div className="grid gap-4">
              <p className="text-sm font-semibold text-foreground">Liên kết và tài liệu bổ sung (tùy chọn)</p>
              <Field id="teachingOrganizationUrl" label="Trang tham chiếu trung tâm/đơn vị từng giảng dạy" value={form.teachingOrganizationUrl} error={errors.teachingOrganizationUrl} onChange={(value) => updateField('teachingOrganizationUrl', value)} placeholder="https://..." type="url" />
              <Field id="facebookUrl" label="Trang Facebook / hồ sơ chuyên môn" value={form.facebookUrl} error={errors.facebookUrl} onChange={(value) => updateField('facebookUrl', value)} placeholder="https://www.facebook.com/..." type="url" />
              <FileField id="cvFile" label="Tệp CV" file={form.cvFile} mediaId={form.cvMediaId} error={errors.cvFile} disabled={isSubmitting} onChange={(file) => updateEvidenceFile('cvFile', file)} />
              <FileField id="certificateFile" label="Tệp chứng chỉ chuyên môn" file={form.certificateFile} mediaId={form.certificateMediaId} error={errors.certificateFile} disabled={isSubmitting} onChange={(file) => updateEvidenceFile('certificateFile', file)} />
            </div>
          </section>

          <div className="flex flex-col gap-3 border-t border-primary/10 pt-5 sm:flex-row sm:items-center">
            <Button type="submit" disabled={isSubmitting} className="min-h-11 w-full sm:w-auto">
              {isSubmitting ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang gửi hồ sơ...</> : <><BookOpen className="mr-2 size-4" />{isEvidenceUpdate ? 'Gửi cập nhật hồ sơ' : 'Gửi hồ sơ Creator'}</>}
            </Button>
            {isEvidenceUpdate && requestStatus === 'APPROVED' && <Button type="button" variant="outline" onClick={() => { setIsEvidenceUpdate(false); setErrors({}); }} disabled={isSubmitting}>Hủy cập nhật</Button>}
            <p className="text-xs leading-relaxed text-muted-foreground">Bạn sẽ nhận thông báo khi hồ sơ được xử lý. Thời gian phản hồi phụ thuộc vào năng lực xử lý hiện có.</p>
          </div>
        </form>
      </>}
    </CardContent>
    {existingRequest && requestStatus === 'PENDING' && <CardFooter className="border-t border-primary/10 bg-white/30 px-5 py-4 sm:px-8"><p className="text-xs text-muted-foreground">Hồ sơ đã gửi. Bạn có thể quay lại trang này để xem trạng thái mới nhất.</p></CardFooter>}
  </Card>;
}

function SelectField({ id, label, value, onChange }: {
  id: TextFormField; label: string; value: ProfessionalEvidenceKind; onChange: (value: string) => void;
}) {
  const inputId = `creator-${id}`;
  return <div className="space-y-1.5">
    <label htmlFor={inputId} className="text-sm font-semibold text-foreground">{label}</label>
    <select id={inputId} name={id} value={value} onChange={(event) => onChange(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
      <option value="TEACHING_SAMPLE">Bài dạy mẫu</option>
      <option value="PROJECT">Dự án đã thực hiện</option>
      <option value="ARTICLE">Bài viết chuyên môn</option>
    </select>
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

function FileField({ id, label, file, mediaId, error, disabled, onChange }: {
  id: 'cvFile' | 'certificateFile'; label: string; file: File | null; mediaId?: string; error?: string; disabled?: boolean;
  onChange: (file: File | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = `creator-${id}`;
  const errorId = `${inputId}-error`;
  const descriptionId = `${inputId}-description`;
  return <div className="space-y-1.5">
    <label htmlFor={inputId} className="text-sm font-semibold text-foreground">{label}</label>
    <div className="flex flex-wrap items-center gap-3">
      <Input
        ref={inputRef}
        id={inputId}
        name={id}
        type="file"
        accept={EVIDENCE_FILE_ACCEPT}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          onChange(event.currentTarget.files?.[0] ?? null);
          event.currentTarget.value = '';
        }}
        className="sr-only"
      />
      <Button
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
        {file?.name || (mediaId ? 'Hồ sơ hiện có một tệp đính kèm riêng tư.' : 'Chưa chọn tệp')}
      </p>
    </div>
    <p id={descriptionId} className="text-xs text-muted-foreground">PDF, DOC hoặc DOCX; tối đa 10 MiB. Tệp được lưu riêng tư để Creator và Admin xem xét.</p>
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
