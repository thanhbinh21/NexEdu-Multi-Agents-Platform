import BecomeInstructorForm from '@/components/instructor/applications/BecomeInstructorForm';
import Link from 'next/link';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';

export default function CreatorApplicationPage() {
  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="space-y-6 py-8 md:py-10">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <nav aria-label="Điều hướng trang" className="text-xs font-semibold text-muted-foreground"><Link href="/" className="hover:text-primary">Trang chủ</Link><span aria-hidden="true"> / </span><span aria-current="page">Trở thành Creator</span></nav>
        <PublicPageHeader
          eyebrow="Đóng góp kiến thức"
          title="Chia sẻ chuyên môn với người học"
          description="Gửi một lần hồ sơ Creator cùng email chưa đăng ký NexEdu để Admin xét duyệt. Learner có thể dùng email khác với tài khoản hiện tại; sau khi được duyệt, bạn nhận lời mời tạo tài khoản Creator riêng. Tài khoản Learner và lịch sử học vẫn được giữ nguyên."
        />
        <BecomeInstructorForm />
      </div>
    </PublicPageShell>
  );
}
