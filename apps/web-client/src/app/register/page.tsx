import Image from 'next/image';
import Link from 'next/link';
import RegisterForm from '@/components/auth/RegisterForm';
import { ScrollReveal } from '@/components/ui/scroll-reveal';

export default function RegisterPage() {
  return (
    <div className="glass-page min-h-screen text-foreground font-sans relative overflow-hidden flex flex-row-reverse">
      {/* Decorative glass background orbs */}
      <div className="absolute top-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-primary/20 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[60%] rounded-full bg-blue-300/15 blur-[120px] pointer-events-none" />

      {/* Right Branding Side (Hidden on Mobile, Visible on LG screens) */}
      <div className="hidden lg:flex w-[55%] relative z-10 flex-col justify-center px-16 xl:px-24 border-l border-white/50 bg-white/20 backdrop-blur-3xl shadow-[-10px_0_30px_rgba(0,0,0,0.02)]">
        <ScrollReveal className="space-y-8">
          <Link href="/" className="flex items-center gap-3 mb-10 inline-flex w-fit hover:opacity-80 transition-opacity">
            <Image src="/nexedu-logo.svg" alt="NEXT Edu Logo" width={80} height={80} priority />
            <span className="text-3xl font-bold tracking-tight">NEXT Edu</span>
          </Link>
          
          <div className="space-y-4">
              <h3 className="text-xl font-bold mb-1 text-primary">Học kiến thức công nghệ theo nhu cầu</h3>
              <h1 className="text-5xl font-bold leading-tight drop-shadow-sm text-balance">
              Bắt đầu từ điều <br /><span className="text-primary">bạn cần hiểu</span>
              </h1>
              <p className="text-lg text-muted-foreground font-medium leading-relaxed max-w-lg pb-4">
              Tạo tài khoản để lưu nhu cầu và tiến độ trong nội dung có phạm vi công bố. Goal bạn nhập không tự tạo lời hứa hỗ trợ hay kết quả nghề nghiệp.
              </p>
          </div>

          <div className="grid grid-cols-2 gap-6 pt-2">
            {[
              { title: "Nhu cầu có scope", desc: "Đối chiếu goal với nội dung đã công bố." },
              { title: "Kiến thức có nguồn", desc: "Xem prerequisite, phạm vi và nguồn tham khảo." },
              { title: "Practice theo coverage", desc: "Nhận phản hồi và bước tiếp theo nếu nội dung hỗ trợ có sẵn." },
              { title: "Creator minh bạch", desc: "Thông tin hồ sơ tự công bố không xác nhận mọi nội dung." },
            ].map((item, idx) => (
              <div key={idx} className="flex flex-col gap-1 border-l-2 border-primary/30 pl-4">
                <span className="font-bold text-foreground">{item.title}</span>
                <span className="text-sm font-medium text-muted-foreground">{item.desc}</span>
              </div>
            ))}
          </div>
        </ScrollReveal>
      </div>

      {/* Left Form Side */}
      <div className="w-full lg:w-[45%] flex items-center justify-center relative z-10 px-4 sm:px-10 py-12">
        {/* Mobile Logo Fallback */}
        <div className="absolute top-6 left-6 lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/nexedu-logo.svg" alt="NEXT Edu Logo" width={44} height={44} priority />
            <span className="text-xl font-bold tracking-tight">NEXT Edu</span>
          </Link>
        </div>

        <ScrollReveal delay={150} className="w-full max-w-[420px]">
           <RegisterForm />
        </ScrollReveal>
      </div>
    </div>
  );
}
