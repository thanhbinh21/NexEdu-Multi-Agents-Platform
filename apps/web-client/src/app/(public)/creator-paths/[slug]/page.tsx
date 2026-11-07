import { getPublicCreatorLearningPathAction } from '@/app/actions/creator-learning-path';
import { getLearnerCreatorPathManifestAction } from '@/app/actions/learning';
import { CreatorLearningPathPublicDetail, type PathAccessSnapshot } from '@/components/creator-path/creator-learning-path-public-detail';
import { readAuthCookie } from '@/lib/auth/server-session';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import { readRequestAccountId } from '@/lib/server/api-client';

export default async function CreatorLearningPathPublicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [pathResult, learnerId] = await Promise.all([
    getPublicCreatorLearningPathAction(slug),
    readRequestAccountId(),
  ]);
  const path = pathResult.success ? pathResult.data : null;
  const initialAccess: PathAccessSnapshot = { learnerId, status: 'ready', manifest: null };

  if (path?.schemaVersion === 2) {
    const result = learnerId ? await getLearnerCreatorPathManifestAction(path.id, undefined, learnerId) : null;
    if (result?.success && result.data) {
      initialAccess.manifest = result.data;
    } else if (!result || result.code === 401) {
      if (await readAuthCookie('refreshToken')) initialAccess.status = 'waiting';
    } else if (result.code !== 404) {
      initialAccess.status = 'failed';
    }
  }

  return (
    <CreatorLearningPathPublicDetail
      key={`${slug}:${learnerId ?? ''}`}
      slug={slug}
      path={path}
      pathError={path ? null : safeCreatorActionError(pathResult.code, 'Chưa tải được lộ trình.')}
      initialAccess={initialAccess}
    />
  );
}
