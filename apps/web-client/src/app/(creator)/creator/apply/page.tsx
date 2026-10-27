import BecomeInstructorForm from '@/components/instructor/applications/BecomeInstructorForm';
import Link from 'next/link';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';

export default function CreatorApplicationPage() {
  return (
    <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <nav aria-label="Điều hướng trang" className="text-xs font-semibold text-muted-foreground"><Link href="/" className="hover:text-primary">Trang chủ</Link><span aria-hidden="true"> / </span><span aria-current="page">Trở thành Creator</span></nav>
        <PublicPageHeader
          eyebrow="Đóng góp kiến thức"
          title="Chia sẻ chuyên môn với người học"
          description="Gửi hồ sơ từ tài khoản Creator mới của bạn. Khi được duyệt, credential ACTIVE cho phép tự xuất bản Course/Skill đạt readiness; Creator Learning Path và mapping vào Item chuẩn tiếp tục được review riêng. Tài khoản Learner và lịch sử học không được chuyển đổi hoặc gộp."
        />
        <BecomeInstructorForm />
      </div>
    </PublicPageShell>
  );
}
