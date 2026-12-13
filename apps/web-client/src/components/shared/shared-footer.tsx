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
        'relative z-10 border-t border-slate-200/85 bg-white py-12',
        !isDiscovery && 'px-4 md:px-6',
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
              <Image src="/nexedu-logo.svg" alt="" width={36} height={36} className="size-9 shrink-0" />
              <span className="text-lg font-bold tracking-tight text-slate-900">NEXEDU</span>
            </Link>
          ) : (
            <div className="flex items-center gap-2.5">
              <Image src="/nexedu-logo.svg" alt="" width={36} height={36} className="size-9 shrink-0" />
              <p className="text-lg font-bold tracking-tight text-slate-900">NEXEDU</p>
            </div>
          )}
          <p className={cn('text-sm leading-relaxed text-slate-600', isDiscovery ? 'max-w-sm' : 'max-w-md')}>
            {isDiscovery
              ? 'Nền tảng lộ trình học công nghệ mở theo mục tiêu nghề nghiệp, kết hợp nội dung chuyên sâu do Creator biên soạn.'
              : 'Học kiến thức nền miễn phí theo lộ trình của NEXEDU. Lộ trình Creator kết hợp các bài học do Creator biên soạn để bạn học sâu theo mục tiêu.'}
          </p>
        </div>

        {footerGroups.map((group) => (
          <div key={group.title}>
            <p className={cn('text-sm font-semibold text-slate-900', isDiscovery ? 'mb-3.5' : 'mb-4')}>{isDiscovery ? group.discoveryTitle : group.title}</p>
            <ul className={cn('text-sm text-slate-600', isDiscovery ? 'space-y-2.5' : 'space-y-3')}>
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
          'mx-auto mt-10 flex w-full flex-col items-center justify-between gap-3 border-t border-slate-200/80 pt-6 text-xs text-slate-500 md:flex-row',
          isDiscovery ? 'max-w-[1400px] px-4 sm:px-6 lg:px-10' : 'max-w-6xl',
        )}
      >
        <p>© 2026 NEXEDU. Bảo lưu mọi quyền.</p>
        {isDiscovery ? (
          <p className="text-center text-xs text-slate-500">Tri thức cốt lõi mở · Lộ trình minh bạch</p>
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
