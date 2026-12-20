import Link from 'next/link';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList } from '@/components/ui/breadcrumb';

type Props = {
  title?: string;
  parent?: { title: string; href: string };
};

export function RoadmapBreadcrumb({ title, parent }: Props) {
  const links = [{ title: 'Trang chủ', href: '/' }];
  if (title) links.push({ title: 'Lộ trình', href: '/roadmaps' });
  if (parent) links.push(parent);

  return (
    <Breadcrumb aria-label="Đường dẫn trang">
      <BreadcrumbList className="gap-x-2 gap-y-1 text-sm text-foreground/85 [overflow-wrap:anywhere]">
        {links.map(link => (
          <BreadcrumbItem key={link.href} className={title && link.href === '/' ? 'hidden sm:inline-flex' : 'min-w-0 max-w-full gap-2'}>
            <BreadcrumbLink
              asChild
              className="min-w-0 rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            >
              <Link href={link.href} prefetch={false}>{link.title}</Link>
            </BreadcrumbLink>
            <span aria-hidden="true">/</span>
          </BreadcrumbItem>
        ))}
        <BreadcrumbItem className="min-w-0 max-w-full">
          <span aria-current="page" className="font-semibold text-foreground">{title || 'Lộ trình'}</span>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
