import { Loader2 } from 'lucide-react';

export function CreatorPathEditorLoading() {
  return <div role="status" aria-label="Đang tải" className="flex min-h-[calc(100dvh-8rem)] items-center justify-center"><Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" /></div>;
}
