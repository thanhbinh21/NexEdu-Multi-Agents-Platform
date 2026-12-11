import Link from 'next/link';
import { ArrowRight, BriefcaseBusiness } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';

export default function CareersPage() {
  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="space-y-8 py-8 md:py-10">
      <nav aria-label="Điều hướng trang" className="text-xs font-semibold text-muted-foreground"><Link href="/" className="hover:text-primary">Trang chủ</Link><span aria-hidden="true"> / </span><span aria-current="page">Tuyển dụng</span></nav>
      <PublicPageHeader
        eyebrow="Cơ hội nghề nghiệp"
        title="Tuyển dụng tại NexEdu"
        description="Thông tin tuyển dụng sẽ được đăng tại đây khi có vị trí và kênh ứng tuyển đã được xác nhận."
      />
      <section className="glass-panel max-w-3xl rounded-2xl border-white/70 p-6 md:p-8" aria-labelledby="careers-status">
        <BriefcaseBusiness className="size-6 text-primary" aria-hidden="true" />
        <h2 id="careers-status" className="mt-4 text-xl font-bold">Chưa có vị trí hoặc kênh nhận hồ sơ được công bố</h2>
        <p className="mt-2 leading-relaxed text-muted-foreground">Trang này hiện chưa có thông tin vị trí đang tuyển hoặc địa chỉ nhận hồ sơ. Vui lòng quay lại sau để xem thông tin được cập nhật tại đây.</p>
        <Button asChild variant="outline" className="mt-6"><Link href="/about">Tìm hiểu về NexEdu<ArrowRight className="ml-2 size-4" /></Link></Button>
      </section>
    </PublicPageShell>
  );
}
