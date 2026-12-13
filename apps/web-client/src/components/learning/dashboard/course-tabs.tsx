import Link from 'next/link';
import { Award, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CourseTabs({ active }: { active: 'courses' | 'certificates' }) {
  return (
    <nav aria-label="Khóa học và chứng chỉ" className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl bg-white/70 p-1">
      {[
        { key: 'courses', label: 'Khóa học', icon: GraduationCap },
        { key: 'certificates', label: 'Chứng chỉ', icon: Award },
      ].map(({ key, label, icon: Icon }) => (
        <Button key={key} asChild variant={active === key ? 'default' : 'ghost'} className="gap-2">
          <Link href={`/dashboard/${key}`} aria-current={active === key ? 'page' : undefined}>
            <Icon aria-hidden="true" className="size-4" />{label}
          </Link>
        </Button>
      ))}
    </nav>
  );
}
