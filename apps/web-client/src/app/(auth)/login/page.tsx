import Image from 'next/image';
import Link from 'next/link';
import LoginForm from '@/components/auth/LoginForm';
import { ScrollReveal } from '@/components/ui/scroll-reveal';

export default function LoginPage() {
  return (
    <div className="glass-page min-h-screen text-foreground font-sans relative overflow-hidden flex">
      {/* Decorative glass background orbs */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/20 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[60%] rounded-full bg-blue-300/15 blur-[120px] pointer-events-none" />

      {/* Left Branding Side (Hidden on Mobile, Visible on LG screens) */}
      <div className="hidden lg:flex w-[55%] relative z-10 flex-col justify-center px-16 xl:px-24">
        <div className="space-y-8">
          <Link href="/" className="flex items-center gap-3 mb-10 inline-flex w-fit hover:opacity-80 transition-opacity">
            <Image src="/nexedu-logo.svg" alt="NEXEDU Logo" width={80} height={80} priority />
            <span className="text-3xl font-bold tracking-tight">NEXEDU</span>
          </Link>
          
          <div className="space-y-4">
            <h1 className="text-5xl font-bold leading-tight drop-shadow-sm text-balance">
              Trở Lại Với <span className="text-primary">Hành Trình</span><br />Học Tập Của Bạn
            </h1>
            <p className="text-lg text-muted-foreground font-medium leading-relaxed max-w-lg">
              Đăng nhập để tiếp tục lộ trình công nghệ, lưu giữ cột mốc kiến thức và kết nối tài nguyên học tập chất lượng.
            </p>
          </div>

          <div className="pt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {[
              ['Lộ trình chuẩn hoá', 'Học từng bước vững chắc từ nền tảng đến kiến trúc thực tế.'],
              ['Tiến độ cá nhân', 'Lưu giữ trạng thái hoàn thành và đánh giá năng lực theo từng mốc.'],
              ['Nội dung Creator', 'Mở rộng kỹ năng chuyên sâu cùng các chuyên gia hàng đầu.'],
            ].map(([title, description]) => (
              <div key={title} className="rounded-2xl border border-border/60 bg-white/60 p-4 shadow-sm">
                <p className="text-sm font-semibold">{title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Form Side */}
      <div className="w-full lg:w-[45%] flex items-center justify-center relative z-10 px-4 sm:px-10 py-12">
        {/* Mobile Logo Fallback */}
        <div className="absolute top-6 left-6 lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/nexedu-logo.svg" alt="NEXEDU Logo" width={44} height={44} priority />
            <span className="text-xl font-bold tracking-tight">NEXEDU</span>
          </Link>
        </div>

        <ScrollReveal delay={150} className="w-full max-w-[420px]">
           <LoginForm />
        </ScrollReveal>
      </div>
    </div>
  );
}
