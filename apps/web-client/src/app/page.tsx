import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Compass, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { getPublicCoursesAction } from '@/app/actions/instructor';
import { InstructorRequestFlash } from '@/components/home/InstructorRequestFlash';
import { HomeAuthActions } from '@/components/home/home-auth-actions';
import { PublicCourseCard } from '@/components/shared/public-course-card';
import { PublicPageShell } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';

const highlights = [
  {
    title: 'Bắt đầu từ nhu cầu',
    description: 'Nêu điều bạn muốn học; chỉ nội dung có scope được công bố mới được nối thành mục tiêu học tập.',
    icon: BookOpen,
  },
  {
    title: 'Kiến thức có phạm vi rõ',
    description: 'Xem nguồn tham khảo, prerequisite, phạm vi áp dụng và cách thử của từng phần kiến thức.',
    icon: ShieldCheck,
  },
  {
    title: 'Tìm hiểu người đóng góp',
    description: 'Xem thông tin Creator tự công bố và nội dung cụ thể; duyệt hồ sơ không xác nhận mọi nội dung.',
    icon: Users,
  },
  {
    title: 'Khám phá thay đổi công nghệ',
    description: 'Bài cập nhật có nguồn có thể gợi ý kiến thức liên quan; bài viết ngoài coverage không tự thành mục tiêu được hỗ trợ.',
    icon: Compass,
  },
];

export default async function Home() {
  const publicCoursesResult = await getPublicCoursesAction(1, 6);
  const featuredCourses =
    publicCoursesResult.success && publicCoursesResult.data
      ? publicCoursesResult.data.courses
      : [];

  return (
    <PublicPageShell mainClassName="space-y-16 py-10 md:py-14">
      <Suspense fallback={null}>
        <InstructorRequestFlash />
      </Suspense>

      <section className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-7">
          <span className="inline-flex rounded-full border border-primary/20 bg-primary/10 px-4 py-1.5 text-overline text-primary">
            Học kiến thức công nghệ theo phạm vi rõ
          </span>
          <div className="space-y-4">
            <h1 className="text-display font-extrabold tracking-tight text-foreground">
              Học điều bạn cần hiểu cùng <span className="text-primary">NexEdu</span>
            </h1>
            <p className="max-w-2xl text-body font-medium leading-relaxed text-muted-foreground">
              Khám phá kiến thức công khai, xem prerequisite và phạm vi của từng resource. Goal bạn nhập là nhu cầu; nội dung đã công bố mới xác định phần NexEdu đang hỗ trợ.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <HomeAuthActions context="hero" />
          </div>
          <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
            {[
              { label: 'Biết cần học gì', icon: BookOpen },
              { label: 'Hiểu từ ai và vì sao', icon: ShieldCheck },
              { label: 'Lấp đúng phần còn thiếu', icon: Sparkles },
              { label: 'Theo kịp thay đổi mới', icon: Compass },
            ].map((item) => (
              <div
                key={item.label}
                className="glass-panel flex items-center gap-3 rounded-2xl border-white/70 p-4 transition-all duration-fast hover:shadow-xs"
              >
                <item.icon className="size-5 shrink-0 text-primary" />
                <p className="text-sm font-bold text-foreground">{item.label}</p>
              </div>
            ))}
          </div>
        </div>

        <Card className="glass-panel overflow-hidden rounded-2xl border-white/70">
          <CardContent className="p-6">
            <div className="rounded-2xl border border-white/70 bg-white/60 p-5">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-overline text-primary">Khám phá và học</p>
                  <h2 className="mt-1 text-2xl font-bold text-foreground">Theo dõi phần kiến thức đã công bố</h2>
                </div>
                <div className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-xs">
                  <ShieldCheck className="size-6" />
                </div>
              </div>
              <div className="space-y-3">
                {['Xem scope và prerequisite của resource', 'Theo dõi tiến độ theo nội dung đã ghim', 'Khám phá nội dung public trước khi mua Course'].map((item) => (
                  <div key={item} className="flex items-center gap-3 rounded-xl bg-white/70 px-4 py-3 text-sm font-semibold text-foreground">
                    <span className="size-2 rounded-full bg-primary" />
                    {item}
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-6">
        <SectionHeader
          eyebrow="Khóa học nổi bật"
          title="Bắt đầu với nội dung đã xuất bản"
          description="Course có outcome, phiên bản, quyền truy cập và hỗ trợ riêng. Gói kiến thức công khai có đường học miễn phí; xem từng trang để biết phạm vi và điều kiện cụ thể."
          actions={
            <Button asChild variant="outline" className="rounded-xl bg-white/70 font-semibold shadow-xs">
              <Link href="/courses">
                Xem tất cả
                <ArrowRight className="ml-2 size-4" />
              </Link>
            </Button>
          }
        />

        {!publicCoursesResult.success ? (
          <ErrorState
            title="Chưa tải được khóa học nổi bật"
            description="Có lỗi khi kết nối máy chủ. Bạn có thể thử lại sau."
          />
        ) : featuredCourses.length === 0 ? (
          <EmptyState
            title="Chưa có khóa học công khai"
            description="Các khóa học đang được hoàn thiện và sẽ xuất bản sớm."
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {featuredCourses.map((course) => (
              <PublicCourseCard key={course.id} course={course} />
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {highlights.map((item) => (
          <Card key={item.title} className="glass-panel rounded-2xl border-white/70 transition-all duration-normal hover:-translate-y-1 hover:shadow-glass">
            <CardContent className="space-y-4 p-6">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-xs">
                <item.icon className="size-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">{item.title}</h3>
                <p className="mt-2 text-xs font-medium leading-relaxed text-muted-foreground">{item.description}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="gradient-hero rounded-2xl p-6 text-white shadow-xl shadow-primary/20 md:p-10">
        <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <p className="inline-flex items-center gap-2 text-overline text-white/80">
              Học tập cùng NexEdu
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">Sẵn sàng xây dựng lộ trình học của bạn?</h2>
            <p className="mt-2 max-w-2xl text-sm font-medium text-white/85">
              Chọn một mục tiêu để bắt đầu. NexEdu sẽ giúp bạn biết bước tiếp theo và lý do của nó.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <HomeAuthActions context="cta" />
          </div>
        </div>
      </section>
    </PublicPageShell>
  );
}
