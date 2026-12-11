import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';

const footerGroups = [
  {
    title: 'Lộ trình học tập',
    discoveryTitle: 'Khám phá',
    links: [
      { label: 'Tất cả lộ trình', href: '/roadmaps' },
      { label: 'Lộ trình nghề nghiệp (Role)', href: '/roadmaps?kind=ROLE_BASED' },
      { label: 'Lộ trình kỹ năng (Skill)', href: '/roadmaps?kind=SKILL_BASED' },
    ],
  },
  {
    title: 'Khám phá & Chuyên sâu',
    discoveryTitle: 'Creator',
    links: [
      { label: 'Lộ trình Creator', discoveryLabel: 'Nội dung Creator', href: '/creator-paths' },
      { label: 'Đội ngũ Creator', discoveryLabel: 'Danh sách Creator', href: '/creators' },
      { label: 'Trở thành Creator', href: '/contribute' },
    ],
  },
  {
    title: 'Về NexEdu',
    discoveryTitle: 'Hỗ trợ & Giới thiệu',
    links: [
      { label: 'Giới thiệu nền tảng', discoveryLabel: 'Về NexEdu', href: '/about' },
      { label: 'Trung tâm trợ giúp', href: '/support' },
      { label: 'Cơ hội nghề nghiệp', href: '/careers' },
    ],
  },
  {
    title: 'Pháp lý & Minh bạch',
    discoveryTitle: 'Pháp lý',
    links: [
      { label: 'Điều khoản sử dụng', href: '/terms' },
      { label: 'Chính sách bảo mật', href: '/privacy' },
    ],
  },
];

export function SharedFooter({ presentation = 'default' }: { presentation?: 'default' | 'discovery' }) {
  const isDiscovery = presentation === 'discovery';

  return (
    <footer
      className={cn(
        'relative z-10 border-t',
        isDiscovery
          ? 'border-white/75 bg-white/65 py-12 backdrop-blur-xl'
          : 'glass-panel border-white/55 px-4 py-12 md:px-6',
      )}
    >
      <div
        className={cn(
          'mx-auto grid w-full gap-8 md:grid-cols-2',
          isDiscovery ? 'max-w-[1400px] px-4 sm:px-6 lg:px-10 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]' : 'max-w-6xl lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]',
        )}
      >
        <div className={isDiscovery ? 'space-y-3.5' : 'space-y-4'}>
          {isDiscovery ? (
            <Link href="/" className="inline-flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-lg">
              <Image src="/nexedu-logo.svg" alt="" width={40} height={40} className="size-10 shrink-0" />
              <span className="text-lg font-black tracking-tight text-foreground">NEXEDU</span>
            </Link>
          ) : (
            <div className="flex items-center gap-3">
              <Image src="/nexedu-logo.svg" alt="" width={44} height={44} />
              <p className="text-lg font-bold">NEXEDU</p>
            </div>
          )}
          <p className={cn('text-sm font-medium leading-relaxed text-muted-foreground', isDiscovery ? 'max-w-sm' : 'max-w-md')}>
            {isDiscovery
              ? 'Nền tảng lộ trình học công nghệ mở theo mục tiêu nghề nghiệp, kết hợp nội dung chuyên sâu do Creator biên soạn.'
              : 'Học kiến thức nền miễn phí theo lộ trình của NEXEDU. Lộ trình Creator kết hợp các bài học do Creator biên soạn để bạn học sâu theo mục tiêu.'}
          </p>
        </div>

        {footerGroups.map((group) => (
          <div key={group.title}>
            <p className={cn('text-sm font-bold text-foreground', isDiscovery ? 'mb-3.5' : 'mb-4')}>{isDiscovery ? group.discoveryTitle : group.title}</p>
            <ul className={cn('text-sm font-medium text-muted-foreground', isDiscovery ? 'space-y-2.5' : 'space-y-3')}>
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="rounded-sm transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    {isDiscovery && 'discoveryLabel' in link ? link.discoveryLabel : link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div
        className={cn(
          'mx-auto mt-10 flex w-full flex-col items-center justify-between gap-3 border-t border-primary/10 pt-6 text-xs font-medium text-muted-foreground md:flex-row',
          isDiscovery ? 'max-w-[1400px] px-4 sm:px-6 lg:px-10' : 'max-w-6xl',
        )}
      >
        <p>© 2026 NEXEDU. Bảo lưu mọi quyền.</p>
        {isDiscovery ? (
          <p className="text-center text-xs text-muted-foreground">Tri thức cốt lõi mở · Lộ trình minh bạch</p>
        ) : (
          <div className="flex gap-5">
            <Link href="/privacy" className="hover:text-primary">Bảo mật</Link>
            <Link href="/terms" className="hover:text-primary">Điều khoản</Link>
          </div>
        )}
      </div>
    </footer>
  );
}
