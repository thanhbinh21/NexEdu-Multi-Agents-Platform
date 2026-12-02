type CreatorResourceRouteKind = 'COURSE' | 'SKILL' | 'CONTENT';

export function parseCreatorContentStep(raw: string | null): 1 | 2 | 3 {
  const step = Number(raw ?? '1');
  if (step === 4) return 2;
  if (step === 5) return 3;
  return step === 2 || step === 3 ? step : 1;
}

const resourceListPaths: Record<CreatorResourceRouteKind, string> = {
  COURSE: '/creator/studio/courses',
  SKILL: '/creator/studio/skills',
  CONTENT: '/creator/studio/contents',
};

export function getCreatorResourcePaths(kind: CreatorResourceRouteKind, resourceId: string) {
  const listPath = resourceListPaths[kind];
  const editorPath = `${listPath}/${encodeURIComponent(resourceId)}`;

  return {
    listPath,
    editorPath,
    previewPath: `${editorPath}/detail`,
  };
}
