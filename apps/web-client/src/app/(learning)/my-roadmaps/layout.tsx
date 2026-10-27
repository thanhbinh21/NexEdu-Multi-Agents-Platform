import type { ReactNode } from 'react';
import { PersonalDraftProvider } from '@/components/roadmap/personal/editor/personal-draft-provider';

export default function MyRoadmapsLayout({ children }: { children: ReactNode }) {
  return <PersonalDraftProvider>{children}</PersonalDraftProvider>;
}
