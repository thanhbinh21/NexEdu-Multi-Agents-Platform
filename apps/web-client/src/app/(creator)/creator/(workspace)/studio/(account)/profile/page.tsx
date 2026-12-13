'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Camera,
  CodeXml,
  ContactRound,
  ExternalLink,
  Eye,
  Facebook,
  FileText,
  Globe,
  GraduationCap,
  Info,
  Link2,
  Linkedin,
  Loader2,
  Save,
  Share2,
  Tag,
  Upload,
  UserRound,
  Youtube,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/ui/user-avatar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/ui/page-header';
import { LoadingState } from '@/components/ui/empty-state';
import { toast } from '@/components/ui/toast';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import { setUser } from '@/lib/redux/authSlice';
import { updateProfileAvatarAction } from '@/app/actions/auth';
import {
  mapInstructorProfileError,
  validateInstructorProfile,
  type InstructorProfileFieldErrors,
  type InstructorSocialLinks,
} from '@/lib/profile/instructor-profile-validation';
import {
  confirmMediaUploadAction,
  getMyInstructorProfileAction,
  requestMediaUploadAction,
  updateMyInstructorProfileAction,
  type InstructorProfileDto,
} from '@/app/actions/instructor';

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <p id={id} aria-live="polite" className="text-xs font-medium text-destructive">{message}</p>;
}

export default function InstructorProfilePage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, sessionRevision } = useAppSelector((state) => state.auth);
  const identityRef = useRef({ userId: user?.id, sessionRevision });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<InstructorProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingAvatar, setDeletingAvatar] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [slug, setSlug] = useState('');
  const [avatar, setAvatar] = useState('');
  const [socialLinks, setSocialLinks] = useState<InstructorSocialLinks>({
    website: '',
    facebook: '',
    youtube: '',
    twitter: '',
    linkedin: '',
  });

  const [fieldErrors, setFieldErrors] = useState<InstructorProfileFieldErrors>({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const clearFieldError = (field: 'displayName' | 'headline' | 'bio' | 'slug') => {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setError('');
  };

  useEffect(() => {
    identityRef.current = { userId: user?.id, sessionRevision };
  }, [user?.id, sessionRevision]);

  useEffect(() => {
    if (loading) return;
    const targetId = window.location.hash.slice(1);
    if (targetId !== 'anh-dai-dien' && targetId !== 'gioi-thieu') return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(targetId);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await getMyInstructorProfileAction();
      if (cancelled) return;
      if (res.success && res.data) {
        setProfile(res.data);
        setDisplayName(res.data.displayName);
        setHeadline(res.data.headline || '');
        setBio(res.data.bio || '');
        setSlug(res.data.slug || '');
        setAvatar(res.data.effectiveAvatar !== undefined ? res.data.effectiveAvatar || '' : res.data.avatar || '');
        setSocialLinks({
          website: res.data.socialLinks?.website || '',
          facebook: res.data.socialLinks?.facebook || '',
          youtube: res.data.socialLinks?.youtube || '',
          twitter: res.data.socialLinks?.twitter || '',
          linkedin: res.data.socialLinks?.linkedin || '',
        });
      } else {
        setError('Không thể tải hồ sơ Creator. Vui lòng thử lại.');
      }
      setLoading(false);
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Vui lòng chọn file ảnh hợp lệ.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Kích thước ảnh tối đa là 5MB.');
      return;
    }

    if (!user || !sessionRevision) {
      setError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      return;
    }

    const requestIdentity = { userId: user.id, sessionRevision };
    const isCurrentIdentity = () =>
      requestIdentity.userId === identityRef.current.userId &&
      requestIdentity.sessionRevision === identityRef.current.sessionRevision;

    try {
      setUploading(true);
      setError('');
      const res = await requestMediaUploadAction(
        {
          filename: file.name,
          mimeType: file.type,
          size: file.size,
          type: 'IMAGE',
          accessClass: 'PUBLIC_CATALOG',
        },
        user.id,
      );
      if (!isCurrentIdentity()) return;

      if (!res.success || !res.data) throw new Error('Không thể bắt đầu tải ảnh lên. Vui lòng thử lại.');

      const { presignedUrl, mediaId } = res.data;
      let uploadRes: Response;
      if (res.data.uploadMethod === 'POST_FORM' && res.data.uploadFields) {
        const formData = new FormData();
        Object.entries(res.data.uploadFields).forEach(([key, value]) => formData.append(key, value));
        formData.append('file', file);
        uploadRes = await fetch(presignedUrl, { method: 'POST', body: formData });
      } else {
        uploadRes = await fetch(presignedUrl, {
          method: 'PUT',
          headers: { 'Content-Type': file.type },
          body: file,
        });
      }

      if (!isCurrentIdentity()) return;
      if (!uploadRes.ok) throw new Error('Ảnh chưa được tải lên. Hồ sơ chưa thay đổi.');

      const confirmRes = await confirmMediaUploadAction(mediaId, user.id);
      if (!isCurrentIdentity()) return;
      if (!confirmRes.success || !confirmRes.data?.url) throw new Error('Ảnh chưa được xác nhận. Hồ sơ chưa thay đổi.');

      const nextAvatar = confirmRes.data.url;
      const avatarRes = await updateProfileAvatarAction(nextAvatar, user.id);
      if (!isCurrentIdentity()) return;
      if (!avatarRes.success)
        throw new Error(
          avatarRes.code === 401
            ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
            : 'Chưa xác nhận được cập nhật ảnh. Tải lại hồ sơ trước khi thử lại.',
        );

      setAvatar(nextAvatar);
      dispatch(setUser({ user: { ...user, avatar: nextAvatar }, sessionRevision }));
      toast('success', 'Ảnh đại diện đã được cập nhật.');
    } catch (uploadError) {
      const safeMessages = new Set([
        'Không thể bắt đầu tải ảnh lên. Vui lòng thử lại.',
        'Ảnh chưa được tải lên. Hồ sơ chưa thay đổi.',
        'Ảnh chưa được xác nhận. Hồ sơ chưa thay đổi.',
        'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        'Chưa xác nhận được cập nhật ảnh. Tải lại hồ sơ trước khi thử lại.',
      ]);
      const message =
        uploadError instanceof Error && safeMessages.has(uploadError.message)
          ? uploadError.message
          : 'Không thể cập nhật ảnh đại diện. Vui lòng thử lại.';
      if (!isCurrentIdentity()) return;
      setError(message);
      toast('error', 'Upload ảnh đại diện thất bại', message);
    } finally {
      if (isCurrentIdentity()) setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAvatarDelete = async () => {
    if (!avatar || !user || !sessionRevision || uploading || deletingAvatar) return;
    const requestIdentity = { userId: user.id, sessionRevision };
    const isCurrentIdentity = () =>
      requestIdentity.userId === identityRef.current.userId &&
      requestIdentity.sessionRevision === identityRef.current.sessionRevision;
    setDeletingAvatar(true);
    setError('');
    try {
      const result = await updateProfileAvatarAction(null, user.id);
      if (!isCurrentIdentity()) return;
      if (!result.success) {
        const message =
          result.code === 401
            ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
            : 'Chưa xác nhận được xóa ảnh. Tải lại hồ sơ trước khi thử lại.';
        setError(message);
        toast('error', 'Xóa ảnh đại diện thất bại', message);
        return;
      }
      setAvatar('');
      dispatch(setUser({ user: { ...user, avatar: null }, sessionRevision }));
      toast('success', 'Ảnh đại diện đã được xóa.');
    } catch {
      if (!isCurrentIdentity()) return;
      const message = 'Không thể kết nối để xóa ảnh đại diện. Vui lòng thử lại.';
      setError(message);
      toast('error', 'Xóa ảnh đại diện thất bại', message);
    } finally {
      if (isCurrentIdentity()) setDeletingAvatar(false);
    }
  };

  const handleSave = async () => {
    setSuccess('');
    const validationErrors = validateInstructorProfile({ displayName, headline, bio, slug, socialLinks });
    if (Object.keys(validationErrors).length) {
      setFieldErrors(validationErrors);
      const message = 'Vui lòng kiểm tra các trường được đánh dấu.';
      setError(message);
      toast('error', 'Hồ sơ chưa hợp lệ', message);
      return;
    }

    try {
      setSaving(true);
      setError('');
      setFieldErrors({});

      const res = await updateMyInstructorProfileAction({
        displayName: displayName.trim(),
        headline: headline.trim(),
        bio: bio.trim(),
        slug: slug.trim(),
        socialLinks,
      });

      if (!res.success) {
        const apiFieldError = mapInstructorProfileError(res.message);
        if (apiFieldError) {
          setFieldErrors({ [apiFieldError.field]: apiFieldError.message });
        }
        const message = res.code === 401
          ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
          : apiFieldError
            ? 'Vui lòng kiểm tra trường được đánh dấu.'
            : 'Không thể lưu hồ sơ Creator. Vui lòng kiểm tra thông tin và thử lại.';
        setError(message);
        toast('error', 'Lưu hồ sơ thất bại', message);
        return;
      }

      setSuccess('Đã lưu hồ sơ Creator.');
      toast('success', 'Đã lưu hồ sơ Creator');
      if (res.data) {
        setProfile(res.data);
        setSlug(res.data.slug);
      }
      router.refresh();
      setTimeout(() => setSuccess(''), 3000);
    } catch {
      const message = 'Không thể lưu hồ sơ Creator. Vui lòng thử lại.';
      setError(message);
      toast('error', 'Lưu hồ sơ thất bại', message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-8">
        <PageHeader
          eyebrow="Hồ sơ Creator"
          title="Hồ sơ công khai"
          description="Cập nhật tên hiển thị, mô tả chuyên môn, avatar và liên kết để học viên hiểu rõ bạn là ai."
          variant="workspace"
        />
        <LoadingState title="Đang tải hồ sơ Creator..." />
      </div>
    );
  }

  const previewSlug = slug.trim() || profile?.slug || '';
  const publicProfileHref = profile?.slug ? `/creators/${encodeURIComponent(profile.slug)}` : null;
  const inputClass = 'h-9 rounded-lg border-primary/20 bg-white/70 pl-9 text-sm shadow-sm focus-visible:bg-white';
  const panelClass = 'glass-panel rounded-2xl border-white/80 bg-white/70 shadow-sm';
  const busy = saving || uploading || deletingAvatar;

  return (
    <div className="flex flex-col gap-4">
      <div className="relative isolate overflow-hidden rounded-2xl py-3 sm:py-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-2/3 rounded-full bg-gradient-to-l from-primary/10 via-info/5 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[59%] top-3 hidden h-28 w-40 -rotate-6 rounded-2xl border border-white/80 bg-white/60 shadow-lg shadow-primary/15 xl:block"
        >
          <div className="flex h-5 items-center gap-1 rounded-t-2xl bg-primary/20 px-3">
            {[0, 1, 2].map((dot) => (
              <span key={dot} className="size-1 rounded-full bg-white" />
            ))}
          </div>
          <ContactRound className="absolute left-4 top-9 size-12 text-primary/80" strokeWidth={1.3} />
          <div className="absolute right-4 top-11 flex w-14 flex-col gap-2">
            <span className="h-2 rounded-full bg-primary/25" />
            <span className="h-1.5 w-10 rounded-full bg-primary/15" />
            <span className="h-1.5 rounded-full bg-primary/15" />
          </div>
          <GraduationCap className="absolute -right-4 -top-6 size-16 fill-primary/10 text-primary" strokeWidth={1.3} />
          <span className="absolute -left-5 bottom-3 rounded-lg bg-primary p-2 text-white shadow-sm">
            <CodeXml className="size-5" />
          </span>
        </div>
        <PageHeader
          eyebrow="Hồ sơ Creator"
          title="Hồ sơ công khai"
          description="Cập nhật tên hiển thị, mô tả chuyên môn, ảnh đại diện và liên kết để học viên hiểu rõ bạn là ai."
          variant="workspace"
          className="py-0 md:py-0 [&_p]:max-w-xl [&_p]:text-sm"
          actions={
            publicProfileHref ? (
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <Link href={publicProfileHref} target="_blank" rel="noopener noreferrer">
                  <ExternalLink />
                  Xem hồ sơ công khai
                </Link>
              </Button>
            ) : undefined
          }
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm font-medium text-destructive"
        >
          {error}
          {!profile && (
            <Button type="button" variant="outline" size="sm" className="ml-3" onClick={() => window.location.reload()}>
              Tải lại hồ sơ
            </Button>
          )}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-xl border border-success/20 bg-success/10 p-3 text-sm font-medium text-success"
        >
          {success}
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2.3fr)_minmax(260px,1fr)]">
        <form
          className="flex min-w-0 flex-col gap-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && profile) void handleSave();
          }}
        >
          <Card
            id="anh-dai-dien"
            tabIndex={-1}
            className={`${panelClass} scroll-mt-24 outline-none focus-visible:ring-2 focus-visible:ring-primary`}
          >
            <CardHeader className="mx-4 flex-row items-center gap-3 space-y-0 border-b border-primary/10 px-0 py-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <UserRound className="size-5" aria-hidden="true" />
              </span>
              <div>
                <CardTitle role="heading" aria-level={2} className="text-sm font-bold">
                  Thông tin cơ bản
                </CardTitle>
                <CardDescription className="mt-0.5 text-xs">
                  Tên và mô tả chuyên môn xuất hiện trên nội dung và hồ sơ công khai.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 p-4">
              <div className="flex items-center gap-5">
                <div className="relative shrink-0">
                  <UserAvatar
                    src={avatar}
                    alt="Ảnh đại diện Creator"
                    size="xl"
                    className="size-20 border-2 border-white shadow-sm"
                  />
                  {(uploading || deletingAvatar) && (
                    <div
                      role="status"
                      aria-label="Đang cập nhật ảnh đại diện"
                      className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40"
                    >
                      <Loader2 className="size-6 animate-spin text-white motion-reduce:animate-none" />
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    className="absolute -bottom-1 -right-1 rounded-full bg-white"
                    aria-label="Đổi ảnh đại diện"
                    disabled={busy || !profile}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Camera />
                  </Button>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold">Ảnh đại diện</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Ảnh vuông, tối thiểu 256 × 256px; PNG, JPG hoặc WebP, tối đa 5MB.
                  </p>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label="Tải ảnh đại diện"
                    className="hidden"
                    ref={fileInputRef}
                    onChange={handleAvatarUpload}
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-full"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={busy || !profile}
                    >
                      {uploading ? <Loader2 className="animate-spin" /> : <Upload />}Đổi ảnh
                    </Button>
                    {avatar && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 text-muted-foreground"
                        onClick={() => void handleAvatarDelete()}
                        disabled={busy}
                      >
                        {deletingAvatar && <Loader2 className="animate-spin" />}Xóa ảnh
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="creator-display-name"
                    className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground"
                  >
                    Tên hiển thị <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <UserRound
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground"
                    />
                    <Input
                      id="creator-display-name"
                      required
                      minLength={2}
                      autoComplete="name"
                      placeholder="Nguyễn Văn A"
                      value={displayName}
                      aria-invalid={Boolean(fieldErrors.displayName)}
                      aria-describedby={fieldErrors.displayName ? 'creator-display-name-error' : undefined}
                      onChange={(event) => { setDisplayName(event.target.value); clearFieldError('displayName'); }}
                      disabled={saving || !profile}
                      className={inputClass}
                    />
                  </div>
                  <FieldError id="creator-display-name-error" message={fieldErrors.displayName} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="creator-slug"
                    className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground"
                  >
                    Slug hồ sơ
                  </label>
                  <div className="relative">
                    <Link2
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground"
                    />
                    <Input
                      id="creator-slug"
                      aria-describedby={fieldErrors.slug ? 'creator-slug-hint creator-slug-error' : 'creator-slug-hint'}
                      aria-invalid={Boolean(fieldErrors.slug)}
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="nguyen-van-a"
                      value={slug}
                      onChange={(event) => { setSlug(event.target.value.toLowerCase()); clearFieldError('slug'); }}
                      disabled={saving || !profile}
                      className={inputClass}
                    />
                  </div>
                  <p
                    id="creator-slug-hint"
                    className="flex items-start gap-1 text-[10px] leading-relaxed text-muted-foreground"
                  >
                    <Info className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                    Để trống để tự tạo. Chỉ dùng chữ thường, số và dấu gạch ngang.
                  </p>
                  <FieldError id="creator-slug-error" message={fieldErrors.slug} />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="creator-headline"
                  className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground"
                >
                  Mô tả chuyên môn
                </label>
                <div className="relative">
                  <Tag
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground"
                  />
                  <Input
                    id="creator-headline"
                    placeholder="Ví dụ: Chia sẻ kinh nghiệm React, Next.js và phát triển web"
                    value={headline}
                    aria-invalid={Boolean(fieldErrors.headline)}
                    aria-describedby={fieldErrors.headline ? 'creator-headline-error' : undefined}
                    onChange={(event) => { setHeadline(event.target.value); clearFieldError('headline'); }}
                    disabled={saving || !profile}
                    className={inputClass}
                  />
                </div>
                <FieldError id="creator-headline-error" message={fieldErrors.headline} />
              </div>
              <div
                id="gioi-thieu"
                tabIndex={-1}
                className="flex scroll-mt-24 flex-col gap-1.5 outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <label
                  htmlFor="creator-bio"
                  className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground"
                >
                  Tiểu sử
                </label>
                <div className="relative">
                  <FileText
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"
                  />
                  <Textarea
                    id="creator-bio"
                    className="min-h-20 rounded-lg border-primary/20 bg-white/70 pl-9 text-sm"
                    placeholder="Chia sẻ kinh nghiệm, kỹ năng và phong cách giảng dạy của bạn."
                    value={bio}
                    aria-invalid={Boolean(fieldErrors.bio)}
                    aria-describedby={fieldErrors.bio ? 'creator-bio-error' : undefined}
                    onChange={(event) => { setBio(event.target.value); clearFieldError('bio'); }}
                    disabled={saving || !profile}
                  />
                </div>
                <FieldError id="creator-bio-error" message={fieldErrors.bio} />
              </div>
            </CardContent>
          </Card>

          <Card className={panelClass}>
            <CardHeader className="mx-4 flex-row items-center gap-3 space-y-0 border-b border-primary/10 px-0 py-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Share2 className="size-5" aria-hidden="true" />
              </span>
              <div>
                <CardTitle role="heading" aria-level={2} className="text-sm font-bold">
                  Liên kết mạng xã hội
                </CardTitle>
                <CardDescription className="mt-0.5 text-xs">
                  Chỉ nhập các liên kết bạn muốn hiển thị công khai trên hồ sơ.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-x-5 gap-y-3 p-4 sm:grid-cols-2">
              {[
                { key: 'website', label: 'Website / Portfolio', placeholder: 'https://example.com', icon: Globe },
                { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/...', icon: Facebook },
                { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/...', icon: Youtube },
                { key: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/in/...', icon: Linkedin },
                { key: 'twitter', label: 'X / Twitter', placeholder: 'https://x.com/...', icon: Share2 },
              ].map(({ key, label, placeholder, icon: Icon }) => (
                <div key={key} className="flex min-w-0 flex-col gap-1">
                  <label htmlFor={`creator-social-${key}`} className="text-xs font-semibold">
                    {label}
                  </label>
                  <div className="relative">
                    <Icon
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-2.5 size-4 text-primary/75"
                    />
                    <Input
                      id={`creator-social-${key}`}
                      type="url"
                      aria-invalid={Boolean(fieldErrors.socialLinks?.[key as keyof InstructorSocialLinks])}
                      aria-describedby={fieldErrors.socialLinks?.[key as keyof InstructorSocialLinks] ? `creator-social-${key}-error` : undefined}
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder={placeholder}
                      value={socialLinks[key as keyof typeof socialLinks]}
                      onChange={(event) => {
                        const socialKey = key as keyof InstructorSocialLinks;
                        setSocialLinks((current) => ({ ...current, [socialKey]: event.target.value }));
                        setFieldErrors((current) => ({
                          ...current,
                          socialLinks: { ...current.socialLinks, [socialKey]: undefined },
                        }));
                        setError('');
                      }}
                      disabled={saving || !profile}
                      className={inputClass}
                    />
                  </div>
                  <FieldError id={`creator-social-${key}-error`} message={fieldErrors.socialLinks?.[key as keyof InstructorSocialLinks]} />
                </div>
              ))}
            </CardContent>
          </Card>
          <div className="flex justify-end gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              className="min-w-20 rounded-xl"
              disabled={busy}
              onClick={() => router.back()}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              className="min-w-32 rounded-xl"
              loading={saving}
              disabled={busy || !profile}
            >
              <Save />
              Lưu hồ sơ
            </Button>
          </div>
        </form>

        <Card className={`${panelClass} min-w-0`}>
          <CardHeader className="mx-4 flex-row items-center gap-3 space-y-0 border-b border-primary/10 px-0 py-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Eye className="size-5" aria-hidden="true" />
            </span>
            <div>
              <CardTitle role="heading" aria-level={2} className="text-sm font-bold">
                Xem trước hồ sơ
              </CardTitle>
              <CardDescription className="mt-0.5 text-xs">Kiểm tra nội dung trước khi lưu.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-4">
            <div className="overflow-hidden rounded-xl bg-white/80 text-center shadow-sm">
              <div
                aria-hidden="true"
                className="relative h-28 overflow-hidden bg-gradient-to-br from-primary/20 via-info/20 to-primary/35"
              >
                <div className="absolute -left-10 -top-20 h-40 w-72 rotate-12 rounded-[50%] bg-white/25" />
                <div className="absolute -bottom-24 -left-12 h-36 w-72 -rotate-12 rounded-[50%] bg-primary/15" />
                <div className="absolute -bottom-16 -right-20 h-36 w-64 -rotate-12 rounded-[50%] bg-white/25" />
              </div>
              <div className="relative px-5 pb-5">
                <UserAvatar
                  src={avatar}
                  alt="Ảnh xem trước hồ sơ"
                  size="xl"
                  className="relative mx-auto -mt-10 size-20 border-4 border-white shadow-sm"
                />
                <p className="mt-3 break-words text-lg font-extrabold leading-snug">
                  {displayName.trim() || 'Tên Creator'}
                </p>
                <p className="mt-1 break-words text-xs font-medium leading-relaxed text-muted-foreground">
                  {headline.trim() || 'Mô tả chuyên môn của bạn'}
                </p>
                <p className="mt-3 whitespace-pre-line break-words text-xs leading-relaxed text-muted-foreground">
                  {bio.trim() || 'Kinh nghiệm và phong cách giảng dạy của bạn sẽ xuất hiện tại đây.'}
                </p>
                <div className="mt-4 flex min-w-0 items-center justify-center gap-1.5 rounded-full bg-primary/10 px-3 py-2 text-[11px] text-foreground">
                  <Link2 className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="break-all">/creators/{previewSlug || 'slug-tu-dong'}</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
