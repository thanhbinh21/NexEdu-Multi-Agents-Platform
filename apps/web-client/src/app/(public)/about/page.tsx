import Link from 'next/link';
import { BookOpen, Map, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';

export default function AboutPage() {
  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="space-y-8 py-8 md:py-10">
      <nav aria-label="Điều hướng trang" className="text-xs font-semibold text-muted-foreground"><Link href="/" className="hover:text-primary">Trang chủ</Link><span aria-hidden="true"> / </span><span aria-current="page">Giới thiệu</span></nav>
      <PublicPageHeader
        eyebrow="Về NexEdu"
        title="Học công nghệ theo lộ trình, theo cách của bạn"
        description="NexEdu giúp người học khám phá kiến thức nền bằng các lộ trình Role và Skill, rồi chọn nội dung phù hợp với mục tiêu và nhịp học riêng."
      />
      <section aria-labelledby="about-learning" className="grid gap-6 md:grid-cols-[1.2fr_0.8fr]">
        <div className="glass-panel rounded-2xl border-white/70 p-6 md:p-8">
          <h2 id="about-learning" className="text-xl font-bold text-foreground">Kiến thức nền mở, lộ trình linh hoạt</h2>
          <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">Mỗi lộ trình là hướng dẫn để hình dung kiến thức và thứ tự gợi ý. Người học có thể mở chủ đề hoặc nhánh phù hợp, theo dõi tiến độ và quay lại khi thuận tiện.</p>
          <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">Tài nguyên Creator là lựa chọn bổ sung. Chúng không thay thế kiến thức nền miễn phí hoặc quyết định tiến độ học của bạn.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild><Link href="/roadmaps"><Map className="mr-2 size-4" />Khám phá lộ trình</Link></Button>
            <Button asChild variant="outline"><Link href="/creators"><Users className="mr-2 size-4" />Khám phá Creator</Link></Button>
          </div>
        </div>
        <aside className="rounded-2xl border border-primary/15 bg-primary/5 p-6">
          <BookOpen className="size-6 text-primary" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-bold">Bắt đầu từ điều bạn muốn học</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Chọn lộ trình theo vai trò hoặc đi sâu vào một kỹ năng. Bạn có thể khám phá trước khi quyết định cách sắp xếp việc học của mình.</p>
        </aside>
      </section>
    </PublicPageShell>
  );
}
