'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ArrowRight, BookOpen, CheckCircle2, Clock3, FileText, Loader2, ShieldCheck } from 'lucide-react';
import { forceRefreshSessionAction } from '@/app/actions/auth';
import { createInstructorRequestAction, getMyPendingInstructorRequestAction, type InstructorRequestDto } from '@/app/actions/instructor';
import { setUser } from '@/lib/redux/authSlice';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import type { RootState } from '@/lib/redux/store';
import { useHydrated } from '@/hooks/use-hydrated';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { SectionHeader } from '@/components/ui/page-header';
import { withReturnIntent } from '@lms/types';

type InstructorRequestForm = {
  fullName: string; phone: string; expertise: string; specialization: string; experienceYears: string;
  currentJob: string; bio: string; courseTitle: string; courseCategory: string; courseDescription: string;
  targetStudents: string; website: string; linkedin: string; youtube: string; cvFile: string;
  certificateFile: string; identityCard: string;
};

type FormField = keyof InstructorRequestForm;
type FieldErrors = Partial<Record<FormField, string>>;

const EXTERNAL_REFERENCE_PREFIX = 'EXTERNAL_REFERENCE:';
const defaultForm: InstructorRequestForm = {
  fullName: '', phone: '', expertise: '', specialization: '', experienceYears: '0', currentJob: '', bio: '',
  courseTitle: '', courseCategory: '', courseDescription: '', targetStudents: '', website: '', linkedin: '',
  youtube: '', cvFile: '', certificateFile: '', identityCard: '',
};

function optionalUrl(value: string) { return value.trim() || undefined; }
function normalizeStatus(status?: string | null) { return (status || '').toUpperCase(); }
function externalReferenceInput(value?: string | null) {
  return value?.startsWith(EXTERNAL_REFERENCE_PREFIX) ? value.slice(EXTERNAL_REFERENCE_PREFIX.length) : value || '';
}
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
function formFromRequest(request: InstructorRequestDto): InstructorRequestForm {
  return {
    fullName: request.fullName || '', phone: request.phone || '', expertise: request.expertise || '',
    specialization: request.specialization || '', experienceYears: String(request.experienceYears ?? 0),
    currentJob: request.currentJob || '', bio: request.bio || '', courseTitle: request.courseTitle || '',
    courseCategory: request.courseCategory || '', courseDescription: request.courseDescription || '',
    targetStudents: request.targetStudents || '', website: request.website || '', linkedin: request.linkedin || '',
    youtube: request.youtube || '', cvFile: externalReferenceInput(request.cvFile),
    certificateFile: externalReferenceInput(request.certificateFile), identityCard: externalReferenceInput(request.identityCard),
  };
}
function validate(form: InstructorRequestForm): FieldErrors {
  const errors: FieldErrors = {};
  if (form.fullName.trim().length < 2) errors.fullName = 'Nhập họ tên có ít nhất 2 ký tự.';
  if (form.phone.trim().length < 9) errors.phone = 'Số điện thoại cần có ít nhất 9 ký tự.';
  if (form.expertise.trim().length < 2) errors.expertise = 'Nhập chuyên môn chính có ít nhất 2 ký tự.';
  if (!Number.isInteger(Number(form.experienceYears)) || Number(form.experienceYears) < 0) errors.experienceYears = 'Nhập số nguyên không âm.';
  if (form.bio.trim().length < 10) errors.bio = 'Giới thiệu cần có ít nhất 10 ký tự.';
  const hasCourseProposal = Boolean(form.courseTitle.trim() || form.courseCategory.trim() || form.courseDescription.trim());
  if (hasCourseProposal) {
    if (form.courseTitle.trim().length < 2) errors.courseTitle = 'Nhập tên Course hoặc để trống cả ba trường đề xuất.';
    if (form.courseCategory.trim().length < 2) errors.courseCategory = 'Nhập danh mục hoặc để trống cả ba trường đề xuất.';
    if (form.courseDescription.trim().length < 10) errors.courseDescription = 'Mô tả cần có ít nhất 10 ký tự hoặc để trống cả ba trường.';
  }
  for (const field of ['website', 'linkedin', 'youtube'] as const) {
    if (!isValidUrl(form[field])) errors[field] = 'Liên kết cần bắt đầu bằng http:// hoặc https://.';
  }
  for (const field of ['cvFile', 'certificateFile', 'identityCard'] as const) {
    if (!isValidUrl(form[field], true)) errors[field] = 'Dùng liên kết HTTPS công khai, không kèm thông tin đăng nhập hoặc mã truy cập.';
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
  const canSubmitCreatorApplication = ['CREATOR', 'INSTRUCTOR', 'LEARNER', 'STUDENT'].includes(user?.role ?? '');
  const isMountedRef = useRef(true);
  const [form, setForm] = useState<InstructorRequestForm>(defaultForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(true);
  const [existingRequest, setExistingRequest] = useState<InstructorRequestDto | null>(null);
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
    if (!canSubmitCreatorApplication || !user?.id) return;
    let active = true;
    const expectedUserId = user.id;
    const cancel = scheduleTask(() => { if (active) void refreshStatus(expectedUserId); });
    return () => { active = false; cancel?.(); };
  }, [canSubmitCreatorApplication, refreshStatus, user?.id]);

  const requestStatus = normalizeStatus(existingRequest?.status);
  const canShowForm = useMemo(() => !existingRequest || requestStatus === 'REJECTED' || (isEvidenceUpdate && requestStatus === 'APPROVED'), [existingRequest, requestStatus, isEvidenceUpdate]);
  const updateField = (field: FormField, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setError('');
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    const nextErrors = validate(form);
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
      const result = await createInstructorRequestAction({
        submissionType: isEvidenceUpdate ? 'EVIDENCE_UPDATE' : 'APPLICATION',
        fullName: form.fullName.trim(), phone: form.phone.trim(), expertise: form.expertise.trim(),
        specialization: form.specialization.trim() || form.expertise.trim(), experienceYears: Number(form.experienceYears),
        currentJob: form.currentJob.trim() || undefined, bio: form.bio.trim(),
        courseTitle: form.courseTitle.trim() || undefined, courseCategory: form.courseCategory.trim() || undefined,
        courseDescription: form.courseDescription.trim() || undefined, targetStudents: form.targetStudents.trim() || undefined,
        website: optionalUrl(form.website), linkedin: optionalUrl(form.linkedin), youtube: optionalUrl(form.youtube),
        cvFile: optionalUrl(form.cvFile), certificateFile: optionalUrl(form.certificateFile), identityCard: optionalUrl(form.identityCard),
      }, user.id);
      if (!isMountedRef.current) return;
      if (!result.success) {
        setError(result.message || 'Không thể gửi hồ sơ. Thông tin đã nhập vẫn được giữ lại.');
        toast('error', 'Gửi hồ sơ thất bại', result.message || 'Hãy kiểm tra kết nối rồi thử lại.');
        return;
      }
      toast('success', 'Đã gửi hồ sơ Creator', result.message);
      const statusRes = await refreshStatus(user.id);
      if (!isMountedRef.current) return;
      if (!statusRes) setError('Hồ sơ đã gửi thành công. Chưa tải được trạng thái mới; hãy thử kiểm tra lại.');
      else setIsEvidenceUpdate(false);
    } catch {
      if (!isMountedRef.current) return;
      const message = 'Không thể kết nối để gửi hồ sơ. Thông tin đã nhập vẫn được giữ lại, hãy thử lại.';
      setError(message);
      toast('error', 'Gửi hồ sơ thất bại', message);
    } finally { if (isMountedRef.current) setIsSubmitting(false); }
  };

  const enterStudio = async () => {
    const refreshed = await forceRefreshSessionAction();
    if (!isMountedRef.current) return;
    if (refreshed.success && refreshed.user && refreshed.accessToken) {
      dispatch(setUser({ user: refreshed.user, accessToken: refreshed.accessToken }));
      router.push('/studio');
      return;
    }
    toast('error', 'Cần đăng nhập lại', refreshed.message || 'Phiên hiện tại chưa nhận quyền Creator.');
    router.push(withReturnIntent('/login', '/creator/apply'));
  };

  if (!isHydrated || isAuthLoading || (isCheckingStatus && canSubmitCreatorApplication)) {
    return <Card className="glass-panel border-white/60"><CardContent className="flex items-center justify-center gap-3 py-14" role="status" aria-live="polite"><Loader2 className="size-6 animate-spin text-primary" /><span className="text-sm text-muted-foreground">Đang kiểm tra trạng thái hồ sơ...</span></CardContent></Card>;
  }

  if (!user) {
    return <Card className="glass-panel border-white/60">
      <CardHeader><CardTitle>Đăng nhập để gửi hồ sơ Creator</CardTitle><CardDescription>Dùng tài khoản NexEdu hiện tại để giữ lịch sử học và quyền truy cập cùng một danh tính. Bạn cũng có thể tạo tài khoản người học rồi quay lại hồ sơ này.</CardDescription></CardHeader>
      <CardContent className="flex flex-wrap gap-3"><Button asChild><Link href={withReturnIntent('/login', '/creator/apply')}>Đăng nhập</Link></Button><Button asChild variant="outline"><Link href={withReturnIntent('/register', '/creator/apply')}>Tạo tài khoản người học</Link></Button></CardContent>
    </Card>;
  }
  if (!canSubmitCreatorApplication) return <Card className="glass-panel border-white/60"><CardHeader><CardTitle>Không thể gửi hồ sơ từ tài khoản này</CardTitle><CardDescription>Hãy đăng nhập bằng tài khoản người học hoặc Creator đang hoạt động. Tài khoản và lịch sử học hiện tại không bị thay đổi.</CardDescription></CardHeader><CardContent><Button asChild variant="outline"><Link href={withReturnIntent('/login', '/creator/apply')}>Đăng nhập tài khoản khác</Link></Button></CardContent></Card>;

  return <Card className="glass-panel border-white/60 shadow-lg shadow-primary/5">
    <CardHeader className="space-y-2 border-b border-primary/10 px-5 py-5 sm:px-8">
      <CardTitle className="flex items-center gap-2 text-xl"><FileText className="size-5 text-primary" />Hồ sơ Creator</CardTitle>
      <CardDescription>Điền thông tin liên quan đến chuyên môn của bạn. Việc được duyệt hồ sơ cấp quyền đóng góp, còn từng tài nguyên vẫn được Admin xem xét riêng.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-6 px-5 py-6 sm:px-8">
      {existingRequest && <section aria-labelledby="creator-request-status" className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
        <div className="flex flex-wrap items-center gap-2"><FileText className="size-4 text-primary" /><h2 id="creator-request-status" className="font-semibold">Trạng thái hồ sơ gần nhất</h2>
          {requestStatus === 'PENDING' && <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800"><Clock3 className="size-3.5" />Đang chờ duyệt</span>}
          {requestStatus === 'APPROVED' && <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800"><CheckCircle2 className="size-3.5" />Đã duyệt</span>}
          {requestStatus === 'REJECTED' && <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800"><AlertCircle className="size-3.5" />Cần cập nhật</span>}
        </div>
        {requestStatus === 'PENDING' && <p className="text-sm text-muted-foreground">{existingRequest.requestType === 'EVIDENCE_UPDATE' ? 'Yêu cầu cập nhật bằng chứng đang được xử lý. Quyền Creator hiện có vẫn giữ nguyên.' : 'Hồ sơ đang chờ Admin xử lý. Thời gian phản hồi phụ thuộc vào năng lực xử lý hiện có.'}</p>}
        {requestStatus === 'APPROVED' && <div className="space-y-3"><p className="text-sm text-emerald-800">{existingRequest.requestType === 'EVIDENCE_UPDATE' ? 'Yêu cầu cập nhật bằng chứng đã được xử lý; quyền Creator hiện có không đổi.' : 'Bạn đã có quyền gửi nội dung. Admin vẫn duyệt từng nội dung trước khi xuất bản.'}</p><div className="flex flex-wrap gap-2"><Button type="button" onClick={enterStudio} className="gap-2">Vào Creator Studio<ArrowRight className="size-4" /></Button>{!isEvidenceUpdate && <Button type="button" variant="outline" onClick={() => setIsEvidenceUpdate(true)}>Cập nhật bằng chứng chuyên môn</Button>}</div></div>}
        {requestStatus === 'REJECTED' && <div className="space-y-2"><p className="text-sm text-red-800">{existingRequest.requestType === 'EVIDENCE_UPDATE' ? 'Bản cập nhật bằng chứng cần chỉnh sửa. Quyền Creator hiện có vẫn giữ nguyên.' : 'Hồ sơ cần chỉnh sửa trước khi gửi lại.'}</p>{existingRequest.rejectionReason && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"><strong>Lý do:</strong> {existingRequest.rejectionReason}</p>}</div>}
      </section>}

      {canShowForm && <>
        {isEvidenceUpdate && <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">Đây là yêu cầu cập nhật bằng chứng riêng. Quyền Creator hiện có không đổi trong khi chờ xử lý.</div>}
        <div className="rounded-xl border border-primary/15 bg-white/60 p-4">
          <p className="mb-3 flex items-center gap-2 font-semibold text-foreground"><ShieldCheck className="size-4 text-primary" />Quy trình xét duyệt</p>
          <ol className="grid gap-3 text-sm text-muted-foreground sm:grid-cols-2">
            <li><span className="font-semibold text-foreground">1.</span> Gửi thông tin và liên kết tham khảo chuyên môn.</li>
            <li><span className="font-semibold text-foreground">2.</span> Admin xử lý hồ sơ cấp quyền đóng góp.</li>
            <li><span className="font-semibold text-foreground">3.</span> Từng tài nguyên được xem xét riêng trước khi xuất bản.</li>
            <li><span className="font-semibold text-foreground">4.</span> Đề xuất Course là tùy chọn; có thể đóng góp tài nguyên miễn phí.</li>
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
              <div className="space-y-1 md:col-span-2">
                <h3 className="text-base font-semibold text-foreground">Ý tưởng Course <span className="text-sm font-normal text-muted-foreground">(tùy chọn)</span></h3>
                <p className="text-sm text-muted-foreground">Nếu điền một trường, hãy hoàn thành cả tên, danh mục và mô tả.</p>
              </div>
              <Field id="courseTitle" label="Tên Course dự kiến" value={form.courseTitle} error={errors.courseTitle} onChange={(value) => updateField('courseTitle', value)} placeholder="Không bắt buộc" />
              <Field id="courseCategory" label="Danh mục Course" value={form.courseCategory} error={errors.courseCategory} onChange={(value) => updateField('courseCategory', value)} placeholder="Không bắt buộc" />
              <TextareaField id="courseDescription" label="Mô tả Course" value={form.courseDescription} error={errors.courseDescription} onChange={(value) => updateField('courseDescription', value)} placeholder="Mục tiêu, nội dung chính và kết quả dự kiến." />
              <Field id="targetStudents" label="Đối tượng người học" value={form.targetStudents} onChange={(value) => updateField('targetStudents', value)} placeholder="Không bắt buộc" className="md:col-span-2" />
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
            <SectionHeader id="creator-evidence-heading" title="Tài liệu chuyên môn" description="Tùy chọn. Chỉ gửi đường dẫn HTTPS công khai; NexEdu ghi nhận URL tham chiếu, không tải hoặc lưu tệp từ URL." />
            <div className="grid gap-4">
              <Field id="cvFile" label="Tham chiếu CV" value={form.cvFile} error={errors.cvFile} onChange={(value) => updateField('cvFile', value)} placeholder="https://..." type="url" />
              <Field id="certificateFile" label="Tham chiếu chứng chỉ chuyên môn" value={form.certificateFile} error={errors.certificateFile} onChange={(value) => updateField('certificateFile', value)} placeholder="https://..." type="url" />
              <Field id="identityCard" label="Tham chiếu giấy tờ chuyên môn" value={form.identityCard} error={errors.identityCard} onChange={(value) => updateField('identityCard', value)} placeholder="https://..." type="url" />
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

function Field({ id, label, value, onChange, placeholder, type = 'text', className = '', required = false, error, ...inputProps }: {
  id: FormField; label: string; value: string; onChange: (value: string) => void; placeholder?: string;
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

function TextareaField({ id, label, value, onChange, placeholder, required = false, error }: {
  id: FormField; label: string; value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean; error?: string;
}) {
  const inputId = `creator-${id}`;
  const errorId = `${inputId}-error`;
  return <div className="space-y-1.5 md:col-span-2">
    <label htmlFor={inputId} className="text-sm font-semibold text-foreground">{label}{required && <span aria-hidden="true" className="text-destructive"> *</span>}{required && <span className="sr-only"> (bắt buộc)</span>}</label>
    <Textarea id={inputId} name={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} required={required} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} className={error ? 'border-destructive focus-visible:ring-destructive' : ''} />
    {error && <p id={errorId} className="text-sm text-destructive" role="alert">{error}</p>}
  </div>;
}
