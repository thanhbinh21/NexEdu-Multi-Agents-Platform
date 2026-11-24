import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ROADMAP_DATASET } from '../../../../../data/canonical/dataset';
import { RoadmapDiscoveryTabs } from './roadmap-discovery-tabs';

describe('homepage roadmap discovery', () => {
  it('hides PREVIEW status text while retaining SUPPORTED status text', () => {
    const preview = ROADMAP_DATASET.roadmaps.find(roadmap => roadmap.status === 'PREVIEW');
    const supported = ROADMAP_DATASET.roadmaps.find(roadmap => roadmap.status === 'SUPPORTED');
    expect(preview).toBeDefined();
    expect(supported).toBeDefined();

    const html = renderToStaticMarkup(
      <RoadmapDiscoveryTabs roleRoadmaps={[preview!, supported!]} skillRoadmaps={[]} totalRoadmapsCount={2} />,
    );

    expect(html).not.toContain('Bản xem trước');
    expect(html).toContain('Đã hỗ trợ');
  });
});
