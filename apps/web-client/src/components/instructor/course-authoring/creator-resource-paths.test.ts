import { describe, expect, it } from 'vitest';
import { getCreatorResourcePaths } from './creator-resource-paths';

describe('creator resource routes', () => {
  it.each([
    { kind: 'COURSE' as const, listPath: '/creator/studio/courses' },
    { kind: 'SKILL' as const, listPath: '/creator/studio/skills' },
    { kind: 'CONTENT' as const, listPath: '/creator/studio/contents' },
  ])('builds the $kind list, editor, and preview routes', ({ kind, listPath }) => {
    expect(getCreatorResourcePaths(kind, 'resource 1')).toEqual({
      listPath,
      editorPath: `${listPath}/resource%201`,
      previewPath: `${listPath}/resource%201/detail`,
    });
  });
});
