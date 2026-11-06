type CreatorResourceRouteKind = 'COURSE' | 'SKILL' | 'CONTENT';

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
