import { redirect } from 'next/navigation';

export default function LegacyCommunityGroupPage() {
  redirect('/support?topic=community');
}
