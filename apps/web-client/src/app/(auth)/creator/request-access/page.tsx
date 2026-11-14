import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = { title: 'Gửi hồ sơ Creator | NexEdu', robots: { index: false, follow: false } };

export default function CreatorAccessRequestPage() {
  redirect('/contribute');
}
