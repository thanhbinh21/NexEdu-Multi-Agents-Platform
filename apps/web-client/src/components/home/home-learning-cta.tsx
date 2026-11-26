'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';

export interface HomeLearningCtaProps {
  guestLabel?: string;
  learnerLabel?: string;
  className?: string;
}

export function HomeLearningCta({
  guestLabel = 'Khám phá lộ trình',
  learnerLabel = 'Vào không gian học tập',
  className = 'rounded-xl font-bold shadow-lg shadow-primary/20 hover:shadow-primary/30',
}: HomeLearningCtaProps) {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const role = (useAppSelector((state) => state.auth.user?.role) || '').toUpperCase();
  const hydrated = useHydrated();
  const signedIn = hydrated && isAuthenticated;
  const href = !signedIn ? '/roadmaps' : role === 'ADMIN' ? '/admin' : role === 'CREATOR' ? '/creator/studio' : '/dashboard';
  const label = !signedIn ? guestLabel : role === 'ADMIN' ? 'Vào trang quản trị' : role === 'CREATOR' ? 'Vào Creator Studio' : learnerLabel;

  return (
    <Button asChild size="lg" className={className}>
      <Link href={href}>
        {label}
        <ArrowRight className="size-4 ml-2" aria-hidden="true" />
      </Link>
    </Button>
  );
}

export function HomeFinalSecondaryCta() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const hydrated = useHydrated();
  if (hydrated && isAuthenticated) {
    return (
      <Button asChild variant="outline" size="lg" className="rounded-xl font-bold bg-white/90 hover:bg-white border-border/80 shadow-xs">
        <Link href="/my-roadmaps">Mở lộ trình của tôi</Link>
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="lg" className="rounded-xl font-bold bg-white/90 hover:bg-white border-border/80 shadow-xs">
      <Link href="/register">Tạo tài khoản miễn phí</Link>
    </Button>
  );
}
