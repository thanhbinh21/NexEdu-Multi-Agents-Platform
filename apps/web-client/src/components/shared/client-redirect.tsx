'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { PublicPageShell, PublicState } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';

/** Redirects on client mount so Suspense-wrapped App Router transitions across layouts avoid Router hook mismatches. */
export function ClientRedirect({
  href,
  title,
  description,
}: {
  href: string;
  title: string;
  description: string;
}) {
  const router = useRouter();

  useEffect(() => {
    router.replace(href);
  }, [href, router]);

  return (
    <PublicPageShell>
      <PublicState
        variant="loading"
        icon={Loader2}
        title={title}
        description={description}
        action={(
          <Button asChild variant="outline">
            <Link href={href}>Mở ngay</Link>
          </Button>
        )}
      />
    </PublicPageShell>
  );
}
