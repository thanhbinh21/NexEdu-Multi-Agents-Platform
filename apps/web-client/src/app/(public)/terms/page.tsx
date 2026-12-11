import Link from 'next/link';
import { FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';

export default function TermsPage() {
  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="space-y-8 py-8 md:py-10">
      <nav aria-label="Điều hướng trang" className="text-xs font-semibold text-muted-foreground"><Link href="/" className="hover:text-primary">Trang chủ</Link><span aria-hidden="true"> / </span><span aria-current="page">Điều khoản sử dụng</span></nav>
      <PublicPageHeader
        eyebrow="Pháp lý và minh bạch"
        title="Điều khoản sử dụng"
        description="Điều khoản chính thức cần được công bố trước khi trang này có thể mô tả quyền và nghĩa vụ của người dùng."
      />
      <section className="max-w-3xl rounded-2xl border border-amber-300/70 bg-amber-50/80 p-6 text-amber-950 md:p-8" aria-labelledby="terms-status">
        <FileText className="size-6" aria-hidden="true" />
        <h2 id="terms-status" className="mt-4 text-lg font-bold">Nội dung điều khoản chưa được công bố</h2>
        <p className="mt-2 leading-relaxed">Trang này chưa có bản điều khoản chính thức để bạn xem xét. Nội dung hiện tại không mô tả đầy đủ thỏa thuận sử dụng dịch vụ. Vui lòng quay lại khi tài liệu được cập nhật.</p>
        <Button asChild variant="outline" className="mt-5 border-amber-800/20 bg-white/70 text-amber-950 hover:bg-white"><Link href="/">Quay về trang chủ</Link></Button>
      </section>
    </PublicPageShell>
  );
}
