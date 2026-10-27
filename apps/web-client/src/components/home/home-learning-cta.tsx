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
  learnerLabel = 'Tiếp tục học',
  className = 'rounded-xl font-bold shadow-lg shadow-primary/20 hover:shadow-primary/30',
}: HomeLearningCtaProps) {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const role = useAppSelector((state) => state.auth.user?.role);
  const hydrated = useHydrated();
  const isLearner = hydrated && isAuthenticated && (role === 'LEARNER' || role === 'STUDENT');

  return (
    <Button asChild size="lg" className={className}>
      <Link href="/roadmaps">
        {isLearner ? learnerLabel : guestLabel}
        <ArrowRight className="size-4 ml-2" aria-hidden="true" />
      </Link>
    </Button>
  );
}
