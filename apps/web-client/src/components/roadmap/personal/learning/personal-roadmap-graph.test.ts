import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { PersonalRoadmapDocument } from '@lms/types';
import { PersonalRoadmapGraph, personalTrackClassName, projectPersonalRoadmapGraph } from './personal-roadmap-graph';

function documentWithPlacements(count: number): PersonalRoadmapDocument {
  const placements = Array.from({ length: count }, (_, index) => {
    const itemId = `item.${index}`;
    return {
      id: `canonical.${itemId}`,
      ref: { kind: 'CANONICAL' as const, itemId },
      groupId: index < Math.ceil(count / 2) ? 'group.foundation' : 'group.practice',
      order: index,
      importance: 'REQUIRED' as const,
      context: `Context ${index}`,
    };
  });
  return {
    planNote: '',
    groups: [
      { id: 'group.foundation', title: 'Nền tảng', order: 0 },
      { id: 'group.practice', title: 'Thực hành', order: 1, parentId: 'group.foundation' },
    ],
    placements,
    relations: [
      { id: 'relation.valid', fromPlacementId: 'canonical.item.0', toPlacementId: 'canonical.item.1', type: 'PREREQUISITE', reason: 'Nền tảng cần trước' },
      { id: 'relation.dangling', fromPlacementId: 'missing', toPlacementId: 'canonical.item.1', type: 'RECOMMENDED_BEFORE', reason: 'Bỏ qua quan hệ không thuộc document' },
    ],
    branches: [],
    choiceSets: [],
    privateItems: [],
  };
}

describe('projectPersonalRoadmapGraph', () => {
  it('retains every placement while projecting group hierarchy and only saved relations', () => {
    const source = documentWithPlacements(200);
    const projection = projectPersonalRoadmapGraph(source, { 'canonical.item.0': 'HTML', 'canonical.item.1': 'Node.js' });

    expect(projection.placementCount).toBe(200);
    expect(projection.groups.map((group) => group.title)).toEqual(['Nền tảng', 'Thực hành']);
    expect(projection.groups[1].parentTitle).toBe('Nền tảng');
    expect(projection.groups[0].tracks.map((track) => track.title)).toEqual(['Phần chung']);
    expect(projection.incomingRelations.get('canonical.item.1')).toEqual([
      { id: 'relation.valid', sourcePlacementId: 'canonical.item.0', sourceLabel: 'HTML', type: 'PREREQUISITE', reason: 'Nền tảng cần trước' },
    ]);
    expect(projection.groups.flatMap((group) => group.tracks.flatMap((track) => track.placements))).toHaveLength(200);
    expect(projection.groups[0].placements[1]).toBe(source.placements[1]);
  });

  it('uses placement-ID fallbacks when labels are unavailable', () => {
    const projection = projectPersonalRoadmapGraph(documentWithPlacements(2), {});
    expect(projection.placementCount).toBe(2);
    expect(projection.incomingRelations.get('canonical.item.1')?.[0].sourceLabel).toBe('Chủ đề item.0');
  });

  it('orders nested groups with their parent before child and sibling roots', () => {
    const source = documentWithPlacements(3);
    source.groups = [
      { id: 'parent', title: 'Parent', order: 0 },
      { id: 'child', title: 'Child', parentId: 'parent', order: 0 },
      { id: 'root', title: 'Other root', order: 1 },
    ];
    source.placements = source.placements.map((placement, index) => ({ ...placement, groupId: ['parent', 'child', 'root'][index] }));

    expect(projectPersonalRoadmapGraph(source, {}).groups.map(group => group.id)).toEqual(['parent', 'child', 'root']);
  });
});

describe('personalTrackClassName', () => {
  it('uses a clean responsive grid layout regardless of reorder mode', () => {
    expect(personalTrackClassName('sections', true)).toBe('grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3');
    expect(personalTrackClassName('sections', false)).toBe('grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3');
  });
});

describe('personal informational placements', () => {
  it('describes missing study content without an unsupported availability label', () => {
    const document: PersonalRoadmapDocument = {
      planNote: '',
      groups: [{ id: 'group', title: 'Group', order: 0 }],
      placements: [{ id: 'placement.info', ref: { kind: 'PRIVATE', privateItemId: 'private.info' }, groupId: 'group', order: 0,
        importance: 'OPTIONAL', context: '' }],
      relations: [], branches: [], choiceSets: [],
      privateItems: [{ id: 'private.info', title: 'Ansible', purpose: 'UNSUPPORTED_SKILL', description: '' }],
    };
    const html = renderToStaticMarkup(createElement(PersonalRoadmapGraph, { document, labels: { 'placement.info': 'Ansible' },
      savedPlacementIds: new Set(['placement.info']), onOpen: () => {} }));

    expect(html).not.toContain('Chưa được hỗ trợ');
    expect(html).not.toContain('>Chưa có nội dung học</span>');
    expect(html).toContain('Placeholder chưa có nội dung học');
  });
});

describe('empty personal roadmap sections', () => {
  it('keeps an empty section add action addressable by its group ID in edit mode', () => {
    const document = documentWithPlacements(0);
    document.groups = [{ id: 'group.empty', title: 'Mục mới', order: 0 }];
    const html = renderToStaticMarkup(createElement(PersonalRoadmapGraph, {
      document,
      labels: {},
      savedPlacementIds: new Set<string>(),
      onOpen: () => {},
      onAdd: () => {},
    }));

    expect(html).toContain('Nhóm chưa có mục.');
    expect(html).toContain('Thêm mục vào phần này');
    expect(html).toContain('data-personal-add-group="group.empty"');
  });
});
