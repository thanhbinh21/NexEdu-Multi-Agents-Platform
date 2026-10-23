import Image from 'next/image';
import Link from 'next/link';
import RegisterForm from '@/components/auth/RegisterForm';
import { ScrollReveal } from '@/components/ui/scroll-reveal';

export default function RegisterPageLayout({ accountType = 'LEARNER' }: { accountType?: 'LEARNER' | 'CREATOR' }) {
  const isCreator = accountType === 'CREATOR';
  const benefits = isCreator
    ? [
        { title: 'Tài khoản riêng', desc: 'Creator là identity mới, không chuyển đổi tài khoản hoặc lịch sử học hiện tại.' },
        { title: 'Gửi hồ sơ', desc: 'Bổ sung thông tin chuyên môn và ít nhất một minh chứng nội dung.' },
        { title: 'Chờ xét duyệt', desc: 'Admin xem hồ sơ trước khi cấp quyền đóng góp nội dung.' },
        { title: 'Bắt đầu đóng góp', desc: 'Sau khi được duyệt, bạn có thể vào Creator Studio; nội dung vẫn được rà soát riêng.' },
      ]
    : [
        { title: 'Lộ trình bài bản', desc: 'Định hướng rõ ràng từ cơ bản đến nâng cao cho từng chuyên ngành.' },
        { title: 'Kỹ năng thực chiến', desc: 'Học qua các dự án và tình huống giải quyết vấn đề thực tế.' },
        { title: 'Theo dõi tiến độ', desc: 'Ghi nhận từng cột mốc, kỹ năng và chứng chỉ bạn đạt được.' },
        { title: 'Nội dung Creator', desc: 'Học hỏi từ những người đóng góp kiến thức trên NexEdu.' },
      ];

  return (
    <div className="glass-page relative flex min-h-screen flex-row-reverse overflow-hidden font-sans text-foreground">
      <div className="pointer-events-none absolute right-[-10%] top-[-10%] h-[50%] w-[50%] rounded-full bg-primary/20 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-[-10%] left-[-10%] h-[60%] w-[40%] rounded-full bg-blue-300/15 blur-[120px]" />

      <div className="relative z-10 hidden w-[55%] flex-col justify-center border-l border-white/50 bg-white/20 px-16 shadow-[-10px_0_30px_rgba(0,0,0,0.02)] backdrop-blur-3xl xl:px-24 lg:flex">
        <ScrollReveal className="space-y-8">
          <Link href="/" className="mb-10 inline-flex w-fit items-center gap-3 transition-opacity hover:opacity-80">
            <Image src="/nexedu-logo.svg" alt="NEXEDU Logo" width={80} height={80} priority />
            <span className="text-3xl font-bold tracking-tight">NEXEDU</span>
          </Link>

          <div className="space-y-4">
            <h3 className="mb-1 text-xl font-bold text-primary">{isCreator ? 'Đóng góp kiến thức công nghệ' : 'Nền tảng học công nghệ theo lộ trình'}</h3>
            <h1 className="text-balance text-5xl font-bold leading-tight drop-shadow-sm">
              {isCreator ? <>Chia sẻ chuyên môn <br /><span className="text-primary">cùng cộng đồng</span></> : <>Bắt đầu hành trình <br /><span className="text-primary">làm chủ công nghệ</span></>}
            </h1>
            <p className="max-w-lg pb-4 text-lg font-medium leading-relaxed text-muted-foreground">
              {isCreator
                ? 'Tạo tài khoản Creator riêng và gửi hồ sơ để Admin cấp quyền. Khi credential được duyệt, bạn có thể tự xuất bản Course/Skill đạt readiness; lộ trình Creator và mapping Item chuẩn được review riêng.'
                : 'Tạo tài khoản miễn phí để khám phá lộ trình nghề nghiệp và kỹ năng công nghệ.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6 pt-2">
            {benefits.map((item) => (
              <div key={item.title} className="flex flex-col gap-1 border-l-2 border-primary/30 pl-4">
                <span className="font-bold text-foreground">{item.title}</span>
                <span className="text-sm font-medium text-muted-foreground">{item.desc}</span>
              </div>
            ))}
          </div>
        </ScrollReveal>
      </div>

      <div className="relative z-10 flex w-full items-center justify-center px-4 py-12 sm:px-10 lg:w-[45%]">
        <div className="absolute left-6 top-6 lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/nexedu-logo.svg" alt="NEXEDU Logo" width={44} height={44} priority />
            <span className="text-xl font-bold tracking-tight">NEXEDU</span>
          </Link>
        </div>
        <ScrollReveal delay={150} className="w-full max-w-[420px]">
          <RegisterForm accountType={accountType} />
        </ScrollReveal>
      </div>
    </div>
  );
}
