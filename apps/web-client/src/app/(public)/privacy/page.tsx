import Link from 'next/link';
import { FileLock2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';

export default function PrivacyPage() {
  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="space-y-8 py-8 md:py-10">
      <nav aria-label="Điều hướng trang" className="text-xs font-semibold text-muted-foreground"><Link href="/" className="hover:text-primary">Trang chủ</Link><span aria-hidden="true"> / </span><span aria-current="page">Chính sách bảo mật</span></nav>
      <PublicPageHeader
        eyebrow="Pháp lý và minh bạch"
        title="Chính sách bảo mật"
        description="Thông tin về dữ liệu cá nhân cần được công bố rõ ràng để người dùng biết NexEdu xử lý dữ liệu ra sao."
      />
      <section className="max-w-3xl rounded-2xl border border-amber-300/70 bg-amber-50/80 p-6 text-amber-950 md:p-8" aria-labelledby="privacy-status">
        <FileLock2 className="size-6" aria-hidden="true" />
        <h2 id="privacy-status" className="mt-4 text-lg font-bold">Chính sách chính thức chưa được công bố</h2>
        <p className="mt-2 leading-relaxed">Trang này chưa có tài liệu chính thức về dữ liệu được thu thập, mục đích sử dụng, thời hạn lưu trữ, bên nhận dữ liệu và cách thực hiện quyền riêng tư. Vui lòng quay lại khi chính sách được cập nhật.</p>
        <Button asChild variant="outline" className="mt-5 border-amber-800/20 bg-white/70 text-amber-950 hover:bg-white"><Link href="/">Quay về trang chủ</Link></Button>
      </section>
    </PublicPageShell>
  );
}
