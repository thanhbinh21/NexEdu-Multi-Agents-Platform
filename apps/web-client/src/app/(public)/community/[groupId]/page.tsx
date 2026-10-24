import { redirect } from 'next/navigation';

export default async function LegacyCommunityGroupPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  redirect(`/community/threads/${encodeURIComponent(groupId)}`);
}
