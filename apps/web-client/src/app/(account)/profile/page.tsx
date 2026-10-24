import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { PublicPageShell } from '@/components/shared/public-page';
import { ProfileSettings } from './ProfileSettings';

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <PublicPageShell withFooter={false} mainClassName="flex min-h-[50vh] items-center justify-center">
          <div role="status" className="flex items-center gap-3 text-sm font-semibold text-muted-foreground">
            <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
            Đang mở hồ sơ...
          </div>
        </PublicPageShell>
      }
    >
      <ProfileSettings />
    </Suspense>
  );
}
