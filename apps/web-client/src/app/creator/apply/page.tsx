import BecomeInstructorForm from '@/components/instructor/BecomeInstructorForm';
import { PublicPageShell } from '@/components/shared/public-page';

export default function CreatorApplicationPage() {
  return (
    <PublicPageShell mainClassName="py-12 text-foreground">
      <div className="mx-auto w-full max-w-5xl space-y-8">
        <div className="max-w-2xl space-y-3">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Hồ sơ người sáng tạo</p>
          <h1 className="text-4xl font-bold tracking-tight">Chia sẻ kiến thức có giá trị</h1>
          <p className="text-muted-foreground">Gửi hồ sơ trên tài khoản đang học. Lịch sử, mục tiêu và quyền học giữ cùng danh tính khi hồ sơ chờ duyệt, bị từ chối hoặc được duyệt. Creator có thể đóng góp miễn phí, không cần Course. Admin duyệt quyền đóng góp; việc này không xác nhận độ chính xác, quyền sử dụng hoặc review chuyên môn độc lập cho từng nội dung. Sau khi được duyệt, làm mới phiên để nhận quyền mới.</p>
        </div>
        <BecomeInstructorForm />
      </div>
    </PublicPageShell>
  );
}
