import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ROADMAP_DATASET } from '../../../../../data/canonical/dataset';
import { RoadmapDiscoveryTabs } from './roadmap-discovery-tabs';

describe('homepage roadmap discovery', () => {
  it('provides a recovery action when the selected catalog has no roadmaps', () => {
    const html = renderToStaticMarkup(<RoadmapDiscoveryTabs roleRoadmaps={[]} skillRoadmaps={[]} totalRoadmapsCount={0} />);
    expect(html).toContain('Chưa có lộ trình trong nhóm này');
    expect(html).toContain('href="/roadmaps"');
    expect(html).not.toContain('Xem toàn bộ 0');
  });

  it('hides availability status labels while keeping roadmap cards', () => {
    const preview = ROADMAP_DATASET.roadmaps.find(roadmap => roadmap.status === 'PREVIEW');
    const supported = ROADMAP_DATASET.roadmaps.find(roadmap => roadmap.status === 'SUPPORTED');
    expect(preview).toBeDefined();
    expect(supported).toBeDefined();

    const html = renderToStaticMarkup(
      <RoadmapDiscoveryTabs roleRoadmaps={[preview!, supported!]} skillRoadmaps={[]} totalRoadmapsCount={2} />,
    );

    expect(html).not.toContain('Bản xem trước');
    expect(html).not.toContain('Đã hỗ trợ');
    expect(html).toContain(preview!.title);
    expect(html).toContain(supported!.title);
  });

  it('renders lightweight summary items cleanly for homepage discovery', () => {
    const html = renderToStaticMarkup(
      <RoadmapDiscoveryTabs
        roleRoadmaps={[
          {
            id: 'roadmap.backend',
            slug: 'backend',
            kind: 'ROLE_BASED',
            title: 'Lộ trình Backend',
            description: 'Xây dựng API và hệ thống máy chủ.',
            status: 'SUPPORTED',
            audience: 'Người học Backend',
            inScopePreview: ['Lộ trình Backend', 'HTTP & REST', 'CSDL SQL', 'Caching Redis', 'Docker'],
            placementCount: 24,
            branchCount: 3,
            isFeatured: true,
          },
        ]}
        skillRoadmaps={[]}
        totalRoadmapsCount={66}
      />,
    );

    expect(html.match(/Lộ trình Backend/g)).toHaveLength(1);
    expect(html).toContain('24');
    expect(html).toContain('3');
    expect(html).toContain('HTTP &amp; REST');
    expect(html).toContain('+1');
    expect(html).toContain('Xem toàn bộ 66 lộ trình chuẩn hóa');
  });
});
