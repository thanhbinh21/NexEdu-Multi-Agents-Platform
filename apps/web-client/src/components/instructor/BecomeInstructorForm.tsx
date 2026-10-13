'use client';

import { useEffect, useMemo, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { forceRefreshSessionAction } from '@/app/actions/auth';
import {
  createInstructorRequestAction,
  getMyPendingInstructorRequestAction,
  type InstructorRequestDto,
} from '@/app/actions/instructor';
import { setUser } from '@/lib/redux/authSlice';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { withReturnIntent } from '@lms/types';

type InstructorRequestForm = {
  fullName: string;
  phone: string;
  expertise: string;
  specialization: string;
  experienceYears: string;
  currentJob: string;
  bio: string;
  courseTitle: string;
  courseCategory: string;
  courseDescription: string;
  targetStudents: string;
  website: string;
  linkedin: string;
  youtube: string;
  cvFile: string;
  certificateFile: string;
  identityCard: string;
};

const EXTERNAL_REFERENCE_PREFIX = 'EXTERNAL_REFERENCE:';

const defaultForm: InstructorRequestForm = {
  fullName: '',
  phone: '',
  expertise: '',
  specialization: '',
  experienceYears: '0',
  currentJob: '',
  bio: '',
  courseTitle: '',
  courseCategory: '',
  courseDescription: '',
  targetStudents: '',
  website: '',
  linkedin: '',
  youtube: '',
  cvFile: '',
  certificateFile: '',
  identityCard: '',
};

function optionalUrl(value: string) {
  return value.trim() || undefined;
}

function isValidOptionalUrl(value: string) {
  if (!value.trim()) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeStatus(status?: string | null) {
  return (status || '').toUpperCase();
}

function externalReferenceInput(value?: string | null) {
  if (!value) return '';
  return value.startsWith(EXTERNAL_REFERENCE_PREFIX) ? value.slice(EXTERNAL_REFERENCE_PREFIX.length) : value;
}

function isValidEvidenceReference(value: string) {
  if (!value.trim()) return true;
  try {
    const url = new URL(value.trim());
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
    const looksLikeIpAddress = hostname.includes(':') || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname);
    return url.protocol === 'https:'
      && !url.username
      && !url.password
      && !looksLikeIpAddress
      && hostname !== 'localhost'
      && !hostname.endsWith('.localhost')
      && !hostname.endsWith('.local')
      && ![...url.searchParams.keys()].some((key) => {
        const normalized = key.toLowerCase();
        return ['token', 'access_token', 'auth_token', 'signature', 'sig', 'policy', 'expires', 'awsaccesskeyid', 'googleaccessid'].includes(normalized)
          || normalized.startsWith('x-amz-')
          || normalized.startsWith('x-goog-')
          || normalized.startsWith('cloudfront-');
      });
  } catch {
    return false;
  }
}

function formFromRequest(request: InstructorRequestDto): InstructorRequestForm {
  return {
    fullName: request.fullName || '',
    phone: request.phone || '',
    expertise: request.expertise || '',
    specialization: request.specialization || '',
    experienceYears: String(request.experienceYears ?? 0),
    currentJob: request.currentJob || '',
    bio: request.bio || '',
    courseTitle: request.courseTitle || '',
    courseCategory: request.courseCategory || '',
    courseDescription: request.courseDescription || '',
    targetStudents: request.targetStudents || '',
    website: request.website || '',
    linkedin: request.linkedin || '',
    youtube: request.youtube || '',
    cvFile: externalReferenceInput(request.cvFile),
    certificateFile: externalReferenceInput(request.certificateFile),
    identityCard: externalReferenceInput(request.identityCard),
  };
}

export default function BecomeInstructorForm() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, isLoading: isAuthLoading } = useAppSelector((state) => state.auth);
  const isHydrated = useHydrated();
  const canSubmitCreatorApplication = ['CREATOR', 'INSTRUCTOR', 'LEARNER', 'STUDENT'].includes(user?.role ?? '');

  const [form, setForm] = useState<InstructorRequestForm>(defaultForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(true);
  const [existingRequest, setExistingRequest] = useState<InstructorRequestDto | null>(null);
  const [isEvidenceUpdate, setIsEvidenceUpdate] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return scheduleTask(() => {
      setForm((current) => ({
        ...current,
        fullName: current.fullName || user?.name || '',
      }));
    });
  }, [user?.name]);

  useEffect(() => {
    async function checkStatus() {
      setIsCheckingStatus(true);
      const res = await getMyPendingInstructorRequestAction();
      if (res.success) {
        setExistingRequest(res.request);
        if (res.request) {
          setForm(formFromRequest(res.request));
          setIsEvidenceUpdate(res.request.requestType === 'EVIDENCE_UPDATE' && normalizeStatus(res.request.status) === 'REJECTED');
        }
      } else {
        setError(res.message || 'Không thể kiểm tra trạng thái hồ sơ.');
      }
      setIsCheckingStatus(false);
    }
    if (!canSubmitCreatorApplication) return;
    void checkStatus();
  }, [canSubmitCreatorApplication, user?.id]);

  const canShowForm = useMemo(() => {
    if (!existingRequest) return true;
    return normalizeStatus(existingRequest.status) === 'REJECTED' || (isEvidenceUpdate && normalizeStatus(existingRequest.status) === 'APPROVED');
  }, [existingRequest, isEvidenceUpdate]);

  const updateField = (field: keyof InstructorRequestForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const validateForm = () => {
    if (form.fullName.trim().length < 2) return 'Họ tên cần ít nhất 2 ký tự.';
    if (form.phone.trim().length < 9) return 'Số điện thoại không hợp lệ.';
    if (form.expertise.trim().length < 2) return 'Vui lòng nhập chuyên môn chính.';
    if (!Number.isInteger(Number(form.experienceYears)) || Number(form.experienceYears) < 0) return 'Số năm kinh nghiệm phải là số nguyên không âm.';
    if (form.bio.trim().length < 10) return 'Giới thiệu bản thân cần ít nhất 10 ký tự.';
    const hasCourseProposal = Boolean(form.courseTitle.trim() || form.courseCategory.trim() || form.courseDescription.trim());
    if (hasCourseProposal && (form.courseTitle.trim().length < 2 || form.courseCategory.trim().length < 2 || form.courseDescription.trim().length < 10)) {
      return 'Nếu nêu ý tưởng Course, hãy điền đủ tên, danh mục và mô tả; nếu không, để trống cả ba trường.';
    }
    if (!isValidOptionalUrl(form.website) || !isValidOptionalUrl(form.linkedin) || !isValidOptionalUrl(form.youtube)) {
      return 'Các liên kết phải bắt đầu bằng http:// hoặc https://.';
    }
    if (![form.cvFile, form.certificateFile, form.identityCard].every(isValidEvidenceReference)) {
      return 'Tham chiếu tài liệu phải là liên kết HTTPS công khai, không chứa thông tin đăng nhập hoặc mã truy cập.';
    }
    return '';
  };

  const onSubmit = async () => {
    if (!user) return;

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      toast('error', 'Hồ sơ chưa hợp lệ', validationError);
      return;
    }

    setIsSubmitting(true);
    setError('');

    const result = await createInstructorRequestAction({
      submissionType: isEvidenceUpdate ? 'EVIDENCE_UPDATE' : 'APPLICATION',
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      expertise: form.expertise.trim(),
      specialization: form.specialization.trim() || form.expertise.trim(),
      experienceYears: Number(form.experienceYears),
      currentJob: form.currentJob.trim() || undefined,
      bio: form.bio.trim(),
      courseTitle: form.courseTitle.trim() || undefined,
      courseCategory: form.courseCategory.trim() || undefined,
      courseDescription: form.courseDescription.trim() || undefined,
      targetStudents: form.targetStudents.trim() || undefined,
      website: optionalUrl(form.website),
      linkedin: optionalUrl(form.linkedin),
      youtube: optionalUrl(form.youtube),
      cvFile: optionalUrl(form.cvFile),
      certificateFile: optionalUrl(form.certificateFile),
      identityCard: optionalUrl(form.identityCard),
    });

    if (result.success) {
      toast('success', 'Đã gửi hồ sơ Creator', result.message);
      const statusRes = await getMyPendingInstructorRequestAction();
      setExistingRequest(statusRes.request);
      setIsEvidenceUpdate(false);
    } else {
      const message = result.message || 'Không thể gửi hồ sơ. Vui lòng thử lại.';
      setError(message);
      toast('error', 'Gửi hồ sơ thất bại', message);
    }

    setIsSubmitting(false);
  };

  const enterStudio = async () => {
    const refreshed = await forceRefreshSessionAction();
    if (refreshed.success && refreshed.user && refreshed.accessToken) {
      dispatch(setUser({ user: refreshed.user, accessToken: refreshed.accessToken }));
      router.push('/studio');
      return;
    }
    toast('error', 'Cần đăng nhập lại', refreshed.message || 'Phiên hiện tại chưa nhận account Creator.');
    router.push(withReturnIntent('/login', '/creator/apply'));
  };

  const requestStatus = normalizeStatus(existingRequest?.status);

  if (!isHydrated || isAuthLoading || (isCheckingStatus && canSubmitCreatorApplication)) {
    return (
      <Card className="glass-panel relative w-full overflow-hidden rounded-3xl border-white/60 shadow-2xl shadow-primary/10">
        <CardContent className="flex items-center justify-center py-16">
          <Loader2 className="mr-2 size-8 animate-spin text-primary" />
          <span className="text-sm text-muted-foreground">Đang kiểm tra trạng thái hồ sơ...</span>
        </CardContent>
      </Card>
    );
  }

  if (!user) {
    return (
      <Card className="glass-panel relative w-full overflow-hidden rounded-3xl border-white/60 shadow-2xl shadow-primary/10">
        <CardHeader>
          <CardTitle>Đăng nhập để gửi hồ sơ Creator</CardTitle>
          <CardDescription>
            Dùng tài khoản đang học để gửi hồ sơ Creator. Lịch sử và quyền học được giữ trên cùng tài khoản khi hồ sơ chờ duyệt, bị từ chối hoặc được duyệt.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button asChild><Link href={withReturnIntent('/login', '/creator/apply')}>Đăng nhập</Link></Button>
          <Button asChild variant="outline"><Link href={withReturnIntent('/register', '/creator/apply')}>Tạo tài khoản</Link></Button>
        </CardContent>
      </Card>
    );
  }

  if (!canSubmitCreatorApplication) {
    return (
      <Card className="glass-panel relative w-full overflow-hidden rounded-3xl border-white/60 shadow-2xl shadow-primary/10">
        <CardHeader>
          <CardTitle>Giữ tài khoản người học hiện tại</CardTitle>
          <CardDescription>
            Tài khoản này chưa gửi được hồ sơ Creator. Đừng tạo tài khoản thứ hai để thay thế: lịch sử học và quyền truy cập của bạn sẽ không được chuyển sang.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="glass-panel relative w-full overflow-hidden rounded-3xl border-white/60 shadow-2xl shadow-primary/10">
      <CardHeader className="relative space-y-3 px-6 pb-2 pt-8 text-center sm:px-10 sm:text-left">
        <CardTitle className="flex items-center gap-2 text-2xl font-bold tracking-tight md:text-3xl">
          <Sparkles className="size-6 text-primary" />
          Hồ sơ Creator
        </CardTitle>
        <CardDescription className="text-base font-medium text-muted-foreground">
          Chia sẻ kiến thức hoặc kinh nghiệm để xin quyền gửi nội dung. Đóng góp miễn phí, không cần bán Course; Admin xét duyệt từng nội dung và quyết định nội dung nào được xuất bản.
        </CardDescription>
      </CardHeader>

      <CardContent className="relative space-y-6 px-6 pb-6 sm:px-10">
        {existingRequest && (
          <div className="space-y-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <FileText className="size-4 text-primary" />
              <span className="font-semibold text-foreground">Hồ sơ gần nhất</span>
              {requestStatus === 'PENDING' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
                  <Clock3 className="size-3.5" /> Đang chờ duyệt
                </span>
              )}
              {requestStatus === 'APPROVED' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="size-3.5" /> Đã duyệt
                </span>
              )}
              {requestStatus === 'REJECTED' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                  <AlertCircle className="size-3.5" /> Đã từ chối
                </span>
              )}
            </div>

            {requestStatus === 'PENDING' && (
              <p className="text-sm text-muted-foreground">
                {existingRequest.requestType === 'EVIDENCE_UPDATE'
                  ? 'Bản cập nhật hồ sơ đang được Admin xử lý. Quyền gửi nội dung hiện tại vẫn giữ nguyên; việc xử lý này không phải chứng nhận chuyên môn độc lập.'
                  : 'Hồ sơ của bạn đang được xem xét. Admin sẽ thấy đơn trong trang quản lý và bạn sẽ nhận thông báo khi có kết quả.'}
              </p>
            )}
              {requestStatus === 'APPROVED' && (
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium text-emerald-700">
                    {existingRequest.requestType === 'EVIDENCE_UPDATE' ? 'Bản cập nhật hồ sơ đã được Admin xử lý; quyền gửi nội dung hiện tại không đổi.' : 'Hồ sơ Creator đã được duyệt để cấp quyền gửi nội dung. Admin vẫn xét duyệt và quyết định xuất bản từng nội dung.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={enterStudio} className="w-fit gap-2 font-bold shadow-lg shadow-primary/20">
                      Vào Creator Studio
                      <ArrowRight className="size-4" />
                    </Button>
                    {!isEvidenceUpdate && <Button type="button" variant="outline" onClick={() => setIsEvidenceUpdate(true)}>Cập nhật bằng chứng chuyên môn</Button>}
                  </div>
                </div>
              )}
            {requestStatus === 'REJECTED' && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-red-700">{existingRequest.requestType === 'EVIDENCE_UPDATE' ? 'Bản cập nhật hồ sơ chưa được duyệt. Quyền gửi nội dung đã có vẫn giữ nguyên; bạn có thể chỉnh thông tin và gửi lại.' : 'Hồ sơ trước đó chưa được duyệt. Bạn có thể chỉnh thông tin và gửi lại.'}</p>
                {existingRequest.rejectionReason && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    Lý do từ chối: {existingRequest.rejectionReason}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {canShowForm && (
          <>
            {isEvidenceUpdate && <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">Admin sẽ xử lý bản cập nhật hồ sơ riêng. Quyền gửi nội dung hiện tại vẫn giữ nguyên trong lúc chờ; việc xử lý không đồng nghĩa với review chuyên môn độc lập.</div>}
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">
              <p className="mb-3 flex items-center gap-2 font-semibold text-foreground">
                <ShieldCheck className="size-4 text-primary" />
                Quy trình xét duyệt
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  'Gửi hồ sơ Creator và thông tin về kinh nghiệm của bạn.',
                  'Admin xử lý hồ sơ để cấp hoặc từ chối quyền gửi nội dung; Admin xét duyệt từng nội dung và quyết định xuất bản.',
                  'Khi được duyệt, bạn nhận thông báo và vào Creator Studio.',
                  'Đóng góp miễn phí; Course và doanh thu là lựa chọn riêng.',
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-600" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {error && <StatusMessage type="error" message={error} />}

            <div className="grid gap-4 md:grid-cols-2">
              <Field id="instructor-full-name" label="Họ và tên" value={form.fullName} onChange={(value) => updateField('fullName', value)} />
              <Field id="instructor-phone" label="Số điện thoại" value={form.phone} onChange={(value) => updateField('phone', value)} placeholder="VD: 0901234567" />
              <Field id="instructor-expertise" label="Chuyên môn chính" value={form.expertise} onChange={(value) => updateField('expertise', value)} placeholder="VD: Lập trình Frontend" />
              <Field id="instructor-experience" label="Số năm kinh nghiệm" type="number" value={form.experienceYears} onChange={(value) => updateField('experienceYears', value)} />
              <Field id="instructor-specialization" label="Lĩnh vực chuyên sâu" value={form.specialization} onChange={(value) => updateField('specialization', value)} placeholder="VD: React, Next.js, UI Architecture" />
              <Field id="instructor-current-job" label="Công việc hiện tại" value={form.currentJob} onChange={(value) => updateField('currentJob', value)} placeholder="VD: Senior Frontend Engineer" />

              <TextareaField id="instructor-bio" label="Giới thiệu bản thân" value={form.bio} onChange={(value) => updateField('bio', value)} placeholder="Nêu kinh nghiệm giảng dạy, dự án đã làm và thế mạnh chuyên môn." />
              <Field id="instructor-course-title" label="Tên khóa học dự kiến (tùy chọn)" value={form.courseTitle} onChange={(value) => updateField('courseTitle', value)} placeholder="VD: Next.js thực chiến" />
              <Field id="instructor-course-category" label="Danh mục khóa học (tùy chọn)" value={form.courseCategory} onChange={(value) => updateField('courseCategory', value)} placeholder="VD: Lập trình Web" />
              <TextareaField id="instructor-course-description" label="Mô tả khóa học (tùy chọn)" value={form.courseDescription} onChange={(value) => updateField('courseDescription', value)} placeholder="Mô tả mục tiêu, nội dung chính và kết quả học viên đạt được." />
              <Field id="instructor-target-students" label="Đối tượng học viên" value={form.targetStudents} onChange={(value) => updateField('targetStudents', value)} placeholder="VD: Người mới học lập trình, sinh viên CNTT" className="md:col-span-2" />
              <Field id="instructor-website" label="Website cá nhân" value={form.website} onChange={(value) => updateField('website', value)} placeholder="https://..." />
              <Field id="instructor-linkedin" label="LinkedIn" value={form.linkedin} onChange={(value) => updateField('linkedin', value)} placeholder="https://linkedin.com/in/..." />
              <Field id="instructor-youtube" label="YouTube hoặc kênh demo" value={form.youtube} onChange={(value) => updateField('youtube', value)} placeholder="https://..." className="md:col-span-2" />
              <div className="md:col-span-2 rounded-xl border border-primary/15 bg-primary/5 p-4">
                <p className="text-sm font-semibold text-foreground">Tham chiếu tài liệu chuyên môn (tùy chọn)</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Chỉ gửi liên kết HTTPS công khai. NexEdu không tải hoặc lưu tài liệu từ URL; Admin mở liên kết để xem xét. Không dùng liên kết có mã truy cập hoặc yêu cầu đăng nhập.</p>
              </div>
              <Field id="instructor-cv-reference" label="Tham chiếu CV" value={form.cvFile} onChange={(value) => updateField('cvFile', value)} placeholder="https://example.com/cv" className="md:col-span-2" />
              <Field id="instructor-certificate-reference" label="Tham chiếu chứng chỉ chuyên môn" value={form.certificateFile} onChange={(value) => updateField('certificateFile', value)} placeholder="https://example.com/certificate" className="md:col-span-2" />
              <Field id="instructor-identity-reference" label="Tham chiếu giấy tờ chuyên môn" value={form.identityCard} onChange={(value) => updateField('identityCard', value)} placeholder="https://example.com/evidence" className="md:col-span-2" />
            </div>

            <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={onSubmit} disabled={isSubmitting} className="h-12 w-full rounded-xl text-base font-bold shadow-lg shadow-primary/20 md:max-w-xs">
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Đang gửi hồ sơ...
                </>
              ) : (
                <>
                  <BookOpen className="mr-2 size-5" />
                  {isEvidenceUpdate ? 'Gửi cập nhật hồ sơ' : 'Gửi hồ sơ Creator'}
                </>
              )}
            </Button>
            {isEvidenceUpdate && requestStatus === 'APPROVED' && <Button type="button" variant="outline" onClick={() => setIsEvidenceUpdate(false)} disabled={isSubmitting}>Hủy cập nhật</Button>}
            </div>
          </>
        )}
      </CardContent>

      <CardFooter className="border-t border-white/40 bg-white/30 px-6 py-5 sm:px-10">
        <p className="text-xs font-medium leading-relaxed text-muted-foreground">
          Bạn sẽ nhận thông báo khi hồ sơ được xử lý. Thời gian phản hồi phụ thuộc vào năng lực xử lý hiện có.
        </p>
      </CardFooter>
    </Card>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  className = '',
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  className?: string;
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <Input id={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </div>
  );
}

function TextareaField({
  id,
  label,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2 md:col-span-2">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <Textarea id={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </div>
  );
}
