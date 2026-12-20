import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const { getRoadmap, getRoadmapItem } = vi.hoisted(() => ({ getRoadmap: vi.fn(), getRoadmapItem: vi.fn() }));
vi.mock('@/app/actions/roadmap', () => ({ getRoadmap, getRoadmapItem }));
const { learner } = vi.hoisted(() => ({ learner: { sessionKey: 'guest:test', progress: { notes: {} as Record<string, string> }, drafts: new Map() } }));
vi.mock('@/components/roadmap/learner/roadmap-learner-provider', () => ({
  RoadmapLearnerProvider: ({ children }: { children: React.ReactNode }) => children,
  useRequiredLearner: () => learner,
}));
vi.mock('@/components/roadmap/learner/item-progress', () => ({ ItemProgress: () => null }));
vi.mock('@/components/roadmap/learner/roadmap-retry', () => ({ RoadmapRetry: () => <button>Retry</button> }));
vi.mock('@/components/shared/public-page', () => ({ PublicPageShell: ({ children }: { children: unknown }) => children, PublicState: ({ title, action }: { title: string; action?: React.ReactNode }) => <div>{title}{action}</div> }));

import RoadmapItemPage from './page';
import { normalizeReturnIntent } from '@lms/types';

describe('public roadmap Item page', () => {
  beforeEach(() => {
    learner.progress.notes = {};
    const items = ['first', 'second', 'target'].map(id => ({ id, title: id, summary: `${id} summary` }));
    const roadmap = {
      id: 'roadmap.sequence-test',
      slug: 'sequence-test',
      title: 'Sequence test',
      kind: 'SKILL_BASED',
      status: 'PREVIEW',
      groups: [{ id: 'stage', title: 'Stage', order: 0 }],
      branches: [],
      choiceSets: [],
      placements: [
        { id: 'p-first', itemId: 'first', groupId: 'stage', order: 0, importance: 'REQUIRED', context: '' },
        { id: 'p-second', itemId: 'second', groupId: 'stage', order: 1, importance: 'REQUIRED', context: '' },
        { id: 'p-target', itemId: 'target', groupId: 'stage', order: 10, importance: 'REQUIRED', context: '' },
      ],
      relations: [{ id: 'r1', type: 'PREREQUISITE', fromPlacementId: 'p-second', toPlacementId: 'p-target', reason: 'Builds on the earlier topic.' }],
    };
    getRoadmap.mockResolvedValue({ success: true, data: { roadmap, items } });
    getRoadmapItem.mockResolvedValue({ success: true, data: { item: {
      ...items[2], provenance: {}, content: {
        scope: 'Summary', outcomes: [], sourceIds: [], inScope: [], outOfScope: [],
        coreIdeas: [{ id: 'idea', title: 'Concept', explanation: 'Explanation', sourceIds: [] }],
      },
    }, resources: [], sources: [], resourceMappings: [] } });
  });

  it('matches roadmap sequence numbering and advisory prerequisite language', async () => {
    const element = await RoadmapItemPage({
      params: Promise.resolve({ slug: 'sequence-test', itemId: 'target' }),
      searchParams: Promise.resolve({ view: 'sections' }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('/roadmaps/sequence-test?view=sections#roadmap-item-target');
    expect(html).toMatch(/<span aria-current="page"[^>]*>target<\/span>/);
    expect(html).toContain('aria-label="Mở rộng tất cả"');
    expect(html).toContain('aria-label="Thu gọn tất cả"');
    expect(html).toMatch(/aria-expanded="true" aria-controls="khai-niem-panel"/);
    expect(html).toMatch(/aria-expanded="false" aria-controls="ghi-chu-ca-nhan-panel"/);
    expect(html).not.toContain('bai-tap-thuc-hanh-panel');
    expect(html).toContain('>#03</span>');
    expect(html).toContain('Nền tảng nên học trước');
    expect(html).not.toContain('Chủ đề tiếp nối');
    expect(html).toContain('href="#khai-niem"');
    expect(html).toContain('id="khai-niem"');
    expect(html).not.toContain('href="#tang-2-tai-lieu"');
    expect(html).not.toContain('href="#tang-3-on-tap"');
    expect(html).not.toContain('Mở khóa chủ đề tiếp theo');
    expect(html).not.toContain('tiên quyết');
  });

  it('opens notes for this placement and keeps their contents out of the heading', async () => {
    learner.progress.notes['p-target'] = 'Private note';
    const html = renderToStaticMarkup(await RoadmapItemPage({
      params: Promise.resolve({ slug: 'sequence-test', itemId: 'target' }),
      searchParams: Promise.resolve({}),
    }));
    expect(html).toMatch(/aria-expanded="true" aria-controls="ghi-chu-ca-nhan-panel"/);
    expect(html).not.toContain('Private note');
  });

  it.each([404, 503])('offers retry for temporary failures only (%i)', async code => {
    getRoadmapItem.mockResolvedValue({ success: false, code });
    const html = renderToStaticMarkup(await RoadmapItemPage({
      params: Promise.resolve({ slug: 'sequence-test', itemId: 'target' }),
      searchParams: Promise.resolve({}),
    }));
    expect(html).toContain(code === 404 ? 'Không tìm thấy chủ đề' : 'Chưa tải được Item');
    expect(html.includes('Retry')).toBe(code === 503);
    expect(html).not.toContain('Mục lục bài học');
  });

  it('opens contextual AI with a validated return to the current Item and reader view', async () => {
    const element = await RoadmapItemPage({
      params: Promise.resolve({ slug: 'sequence-test', itemId: 'target' }),
      searchParams: Promise.resolve({ view: 'sections' }),
    });
    const html = renderToStaticMarkup(element);
    const href = html.match(/href="(\/ai\?[^"]+)"/)![1]!.replaceAll('&amp;', '&');
    expect(normalizeReturnIntent(href)).toBe(href);
    const params = new URL(href, 'https://nexedu.invalid').searchParams;
    expect(params.get('contextKind')).toBe('ITEM');
    expect(params.get('id')).toBe('target');
    expect(params.get('returnTo')).toBe('/roadmaps/sequence-test/items/target?view=sections');
  });
});
