import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RoadmapItemView } from '@lms/types';
import { RoadmapItemContent, getCoreSources, safeRoadmapSourceUrl } from './roadmap-item-content';

describe('roadmap item provenance', () => {
  it('limits provenance to core Item sources and keeps their links safe', () => {
    const core = { id: 'core', title: 'Core source', publisher: 'Docs', url: 'https://docs.example/core' };
    const creator = { id: 'creator', title: 'Creator material', publisher: 'Creator', url: 'https://creator.example/resource' };

    expect(getCoreSources([core, creator], ['core'])).toEqual([core]);
    expect(safeRoadmapSourceUrl(core.url)).toBe(core.url);
    expect(safeRoadmapSourceUrl('javascript:alert(1)')).toBeNull();

    const view = {
      item: {
        content: { scope: '', outcomes: [], coreIdeas: [], examples: [], reviewQuestions: [], practice: [], inScope: [], outOfScope: [], sourceIds: ['core'] },
        provenance: { derivation: 'NEXEDU_AUTHORED' },
      },
      resources: [],
      sources: [core, creator],
      resourceMappings: [],
    } as unknown as RoadmapItemView;
    const html = renderToStaticMarkup(<RoadmapItemContent view={view} />);
    expect(html).toContain('href="https://docs.example/core"');
    expect(html).not.toContain('https://creator.example/resource');
  });
});
