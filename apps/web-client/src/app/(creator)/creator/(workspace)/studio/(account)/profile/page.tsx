'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, Loader2, Save, Upload, UserCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  confirmMediaUploadAction,
  getMyInstructorProfileAction,
  requestMediaUploadAction,
  updateMyInstructorProfileAction,
  type InstructorProfileDto,
} from '@/app/actions/instructor';

function validateUrl(value: string) {
  if (!value.trim()) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function validateProfile(params: { displayName: string; slug: string; socialLinks: Record<string, string> }) {
  if (params.displayName.trim().length < 2) return 'Tên hiển thị phải có ít nhất 2 ký tự.';
  if (params.slug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(params.slug.trim())) {
    return 'Slug chỉ dùng chữ thường, số và dấu gạch ngang. Ví dụ: nguyen-van-a.';
  }
  const invalidLink = Object.entries(params.socialLinks).find(([, value]) => value.trim() && !validateUrl(value));
  if (invalidLink) return `Liên kết ${invalidLink[0]} phải bắt đầu bằng http:// hoặc https://.`;
  return '';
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
  const [socialLinks, setSocialLinks] = useState({
    website: '',
    facebook: '',
    youtube: '',
    twitter: '',
    linkedin: '',
  });

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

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
    async function load() {
      setLoading(true);
      const res = await getMyInstructorProfileAction();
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
    const isCurrentIdentity = () => requestIdentity.userId === identityRef.current.userId
      && requestIdentity.sessionRevision === identityRef.current.sessionRevision;

    try {
      setUploading(true);
      setError('');
      const res = await requestMediaUploadAction({
        filename: file.name,
        mimeType: file.type,
        size: file.size,
        type: 'IMAGE',
        accessClass: 'PUBLIC_CATALOG',
      }, user.id);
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
      if (!avatarRes.success) throw new Error(avatarRes.code === 401 ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' : 'Chưa xác nhận được cập nhật ảnh. Tải lại hồ sơ trước khi thử lại.');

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
      const message = uploadError instanceof Error && safeMessages.has(uploadError.message)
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
    const isCurrentIdentity = () => requestIdentity.userId === identityRef.current.userId
      && requestIdentity.sessionRevision === identityRef.current.sessionRevision;
    setDeletingAvatar(true);
    setError('');
    try {
      const result = await updateProfileAvatarAction(null, user.id);
      if (!isCurrentIdentity()) return;
      if (!result.success) throw new Error(result.code === 401 ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' : 'Chưa xác nhận được xóa ảnh. Tải lại hồ sơ trước khi thử lại.');
      setAvatar('');
      dispatch(setUser({ user: { ...user, avatar: null }, sessionRevision }));
      toast('success', 'Ảnh đại diện đã được xóa.');
    } catch (deleteError) {
      if (!isCurrentIdentity()) return;
      const message = deleteError instanceof Error ? deleteError.message : 'Không thể xóa ảnh đại diện. Vui lòng thử lại.';
      setError(message);
      toast('error', 'Xóa ảnh đại diện thất bại', message);
    } finally {
      if (isCurrentIdentity()) setDeletingAvatar(false);
    }
  };

  const handleSave = async () => {
    const validationMessage = validateProfile({ displayName, slug, socialLinks });
    if (validationMessage) {
      setError(validationMessage);
      toast('error', 'Hồ sơ chưa hợp lệ', validationMessage);
      return;
    }

    try {
      setSaving(true);
      setError('');
      setSuccess('');

      const res = await updateMyInstructorProfileAction({
        displayName: displayName.trim(),
        headline: headline.trim(),
        bio: bio.trim(),
        slug: slug.trim(),
        socialLinks,
      });

      if (!res.success) {
        const message = res.code === 401 ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' : 'Không thể lưu hồ sơ Creator. Vui lòng kiểm tra thông tin và thử lại.';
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

  const previewSlug = slug || profile?.slug || '';

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Hồ sơ Creator"
        title="Hồ sơ công khai"
        description="Cập nhật tên hiển thị, mô tả chuyên môn, avatar và liên kết để học viên hiểu rõ bạn là ai."
        variant="workspace"
        actions={
          previewSlug ? (
            <Button asChild variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs">
              <Link href={`/creators/${previewSlug}`} target="_blank">
                <ExternalLink className="mr-2 size-4" />
                Xem hồ sơ public
              </Link>
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6 pb-20">
          {error && <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm font-semibold text-destructive">{error}</div>}
          {success && <div className="rounded-xl border border-emerald-300/70 bg-emerald-50/60 p-4 text-sm font-semibold text-emerald-800">{success}</div>}

          <Card id="anh-dai-dien" tabIndex={-1} className="glass-panel scroll-mt-24 rounded-2xl border-white/70 outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <CardHeader className="border-b border-white/50 pb-4">
              <div className="flex items-center gap-2">
                <UserCircle className="size-4 text-primary" />
                <CardTitle className="text-base font-bold text-foreground">Thông tin cơ bản</CardTitle>
              </div>
              <CardDescription className="text-xs text-muted-foreground">Tên và headline sẽ xuất hiện trên trang khóa học và trang hồ sơ public.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6 pt-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="relative size-24 shrink-0 overflow-hidden rounded-full border border-white/80 bg-slate-100 shadow-xs">
                  {avatar ? (
                    // Dùng img để preview ngay URL upload tạm thời từ media service.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatar} alt="Ảnh đại diện Creator" className="size-full object-cover" />
                  ) : (
                    <UserCircle className="size-full text-slate-300" />
                  )}
                  {(uploading || deletingAvatar) && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                      <Loader2 className="size-6 animate-spin text-white" />
                    </div>
                  )}
                </div>
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-foreground">Ảnh đại diện</p>
                  <p className="text-xs text-muted-foreground">Khuyến nghị ảnh vuông, tối thiểu 256x256px, tối đa 5MB.</p>
                  <input type="file" accept="image/png, image/jpeg, image/webp" className="hidden" ref={fileInputRef} onChange={handleAvatarUpload} />
                  <Button type="button" variant="outline" size="sm" className="mt-2 text-xs font-semibold rounded-xl bg-white/70 shadow-xs" onClick={() => fileInputRef.current?.click()} disabled={uploading || deletingAvatar}>
                    {uploading ? <Loader2 className="mr-2 size-3.5 animate-spin" /> : <Upload className="mr-2 size-3.5" />}
                    Đổi ảnh
                  </Button>
                  {avatar ? (
                    <Button type="button" variant="ghost" size="sm" className="mt-2 ml-2 text-xs font-semibold text-muted-foreground" onClick={() => void handleAvatarDelete()} disabled={uploading || deletingAvatar}>
                      {deletingAvatar ? <Loader2 className="mr-2 size-3.5 animate-spin" /> : null}
                      Xóa ảnh
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tên hiển thị <span className="text-destructive">*</span></label>
                  <Input placeholder="VD: Nguyễn Văn A" value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="rounded-xl" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Slug hồ sơ</label>
                  <Input placeholder="VD: nguyen-van-a" value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase())} className="rounded-xl" />
                  <p className="text-[11px] text-muted-foreground">Để trống nếu muốn hệ thống tự tạo. Slug chỉ gồm chữ thường, số và dấu gạch ngang.</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Headline</label>
                <Input
                  placeholder="VD: Creator frontend | chia sẻ React, Next.js"
                  value={headline}
                  onChange={(event) => setHeadline(event.target.value)}
                  className="rounded-xl"
                />
              </div>

              <div id="gioi-thieu" tabIndex={-1} className="space-y-2 scroll-mt-24 outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tiểu sử</label>
                <Textarea
                  className="min-h-32"
                  placeholder="Mô tả kinh nghiệm, kỹ năng, phong cách giảng dạy và kết quả học viên có thể kỳ vọng."
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader className="border-b border-white/50 pb-4">
              <CardTitle className="text-base font-bold text-foreground">Liên kết mạng xã hội</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Chỉ nhập các liên kết muốn hiển thị công khai trên hồ sơ.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 pt-5 md:grid-cols-2">
              {[
                ['website', 'Website / Portfolio', 'https://example.com'],
                ['facebook', 'Facebook', 'https://facebook.com/...'],
                ['youtube', 'YouTube', 'https://youtube.com/...'],
                ['linkedin', 'LinkedIn', 'https://linkedin.com/in/...'],
                ['twitter', 'X / Twitter', 'https://x.com/...'],
              ].map(([key, label, placeholder]) => (
                <div key={key} className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</label>
                  <Input
                    placeholder={placeholder}
                    value={socialLinks[key as keyof typeof socialLinks]}
                    onChange={(event) => setSocialLinks({ ...socialLinks, [key]: event.target.value })}
                    className="rounded-xl"
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={() => router.back()}>
              Hủy
            </Button>
            <Button className="rounded-xl font-bold shadow-xs" onClick={handleSave} disabled={saving || !displayName.trim()}>
              {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
              Lưu hồ sơ
            </Button>
          </div>
        </div>

        <Card className="glass-panel h-fit rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="text-base font-bold text-foreground">Preview public</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">Bản xem nhanh để kiểm tra nội dung trước khi lưu.</CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <div className="glass-panel rounded-2xl border-white/70 p-5 text-center">
              <div className="mx-auto mb-3 size-20 overflow-hidden rounded-full border border-white/80 bg-slate-100 shadow-xs">
                {avatar ? (
                  // Dùng img để preview ngay URL upload tạm thời từ media service.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatar} alt="Preview avatar" className="size-full object-cover" />
                ) : (
                  <UserCircle className="size-full text-slate-300" />
                )}
              </div>
              <p className="text-base font-bold text-foreground">{displayName || 'Tên Creator'}</p>
              <p className="mt-1 text-sm font-semibold text-muted-foreground">{headline || 'Headline chuyên môn sẽ hiển thị tại đây.'}</p>
              <p className="mt-3 line-clamp-5 text-xs leading-relaxed text-muted-foreground">{bio || 'Tiểu sử giúp học viên hiểu kinh nghiệm và phong cách giảng dạy của bạn.'}</p>
              <div className="mt-4 rounded-xl border border-white/60 bg-white/70 px-3 py-2 text-[11px] font-semibold text-muted-foreground">
                /creators/{previewSlug || 'slug-tu-dong'}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
