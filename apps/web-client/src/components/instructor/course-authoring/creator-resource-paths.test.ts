import { describe, expect, it } from 'vitest';
import { getCreatorResourcePaths, parseCreatorContentStep } from './creator-resource-paths';

describe('creator resource routes', () => {
  it('keeps the three Content steps and maps old content/publish links safely', () => {
    expect(['1', '2', '3', '4', '5', null, 'NaN', '1.5', '99'].map(parseCreatorContentStep))
      .toEqual([1, 2, 3, 2, 3, 1, 1, 1, 1]);
  });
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
