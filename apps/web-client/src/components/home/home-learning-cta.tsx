'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useAppSelector } from '@/lib/redux/hooks';

export function HomeLearningCta() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const role = useAppSelector((state) => state.auth.user?.role);
  const isLearner = isAuthenticated && (role === 'LEARNER' || role === 'STUDENT');

  return (
    <Button asChild size="lg" className="font-semibold">
      <Link href={'/roadmaps'}>
        {isLearner ? 'Tiếp tục học' : 'Khám phá kiến thức nền'}
      </Link>
    </Button>
  );
}
