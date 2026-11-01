import type { Metadata } from 'next';
import { CreatorAccessRequestForm } from '@/components/auth/CreatorAccessRequestForm';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';

export const metadata: Metadata = { title: 'Yêu cầu đăng ký Creator | NexEdu', robots: { index: false, follow: false } };

export default function CreatorAccessRequestPage() {
  return <AuthPageLayout><CreatorAccessRequestForm applicationEmail={process.env.CREATOR_APPLICATION_EMAIL?.trim() || ''} /></AuthPageLayout>;
}
