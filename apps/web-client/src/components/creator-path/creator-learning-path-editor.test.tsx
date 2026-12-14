import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreatorLearningPathOwnerDto, CreatorLearningPathReferencesDto } from '@lms/types';

const state = vi.hoisted(() => ({
  index: 0,
  path: null as CreatorLearningPathOwnerDto | null,
  references: null as CreatorLearningPathReferencesDto | null,
  loading: true,
}));
vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = state.index++;
    return [
      index === 0
        ? state.path
        : index === 1 && state.path
          ? state.path.document
          : index === 2 && state.references
            ? state.references
            : index === 3
              ? state.loading
              : initial,
      () => undefined,
    ];
  },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/app/actions/creator-learning-path', () => ({
  archiveCreatorLearningPathAction: vi.fn(), getCreatorLearningPathAction: vi.fn(), getCreatorLearningPathReferencesAction: vi.fn(),
  publishCreatorLearningPathAction: vi.fn(), generateCreatorPathThumbnailAction: vi.fn(), saveCreatorLearningPathAction: vi.fn(), updateCreatorLearningPathQaConfigurationAction: vi.fn(),
}));
vi.mock('@/app/actions/instructor/media', () => ({ confirmMediaUploadAction: vi.fn(), requestCreatorPathThumbnailUploadAction: vi.fn() }));
vi.mock('@/components/instructor/course-authoring/creator-thumbnail-picker', () => ({ CreatorThumbnailPicker: () => <button>Ảnh bìa</button> }));
vi.mock('./creator-learning-path-feedback', () => ({ CreatorLearningPathFeedback: () => <section>Phản hồi riêng với Admin</section> }));

import { CreatorLearningPathEditor } from './creator-learning-path-editor';

beforeEach(() => { state.index = 0; state.loading = true; state.path = null; state.references = null; });

function renderEditor() { return renderToStaticMarkup(<CreatorLearningPathEditor pathId="test-path" />); }

describe('Creator Path authoring interface', () => {
  it('shows only an accessible centered spinner while loading', () => {
    const html = renderEditor();
    expect(html).toContain('aria-label="Đang tải"');
    expect(html).not.toContain('Đang tải bản nháp Creator');
    expect(html).not.toContain('<h1');
  });

  it('separates benefits from historical prerequisites and puts private feedback last', () => {
    state.loading = false;
    state.path = {
      id: 'test-path', slug: 'test-path', status: 'PUBLISHED', publicRevision: 2, draftRevision: 3,
      document: { schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 0, title: 'API course', description: 'A complete API course.', goal: 'Build safe APIs', targetAudience: 'Legacy custom audience', prerequisites: ['Historical prerequisite'], estimatedHours: 2, stages: [] },
    } as unknown as CreatorLearningPathOwnerDto;
    const html = renderEditor();
    expect(html).toContain('Bạn sẽ nhận được gì từ khóa học?');
    expect(html).not.toContain('Kiến thức đầu vào');
    expect(html).not.toContain('Historical prerequisite');
    expect(html).toContain('Legacy custom audience');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('aria-label="Các bước tạo lộ trình"');
    expect(html.match(/aria-current="location"/g) ?? []).toHaveLength(1);
    expect(html).toMatch(/<a href="#path-information"[^>]*aria-current="location"/);
    expect(html.lastIndexOf('Phản hồi riêng với Admin')).toBeGreaterThan(html.lastIndexOf('Giá lộ trình và học thử'));
  });

  it('renders video/content thumbnails and graceful placeholders inside stage entries', () => {
    state.loading = false;
    state.references = {
      courses: [],
      contents: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          title: 'HTTP Request Video',
          slug: 'http-request-video',
          price: 0,
          courseVersionId: 'ver-1',
          thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
          contentFormat: 'VIDEO',
        },
        {
          id: '22222222-2222-4222-8222-222222222222',
          title: 'HTTP Article Note',
          slug: 'http-article-note',
          price: 0,
          courseVersionId: null,
          thumbnailUrl: null,
          contentFormat: 'ARTICLE',
        },
      ],
      items: [],
    };
    state.path = {
      id: 'test-path',
      slug: 'test-path',
      status: 'DRAFT',
      publicRevision: null,
      draftRevision: 1,
      document: {
        schemaVersion: 2,
        pricingModel: 'PATH_FIXED',
        priceVnd: 0,
        title: 'Web HTTP Path',
        description: 'Learn HTTP.',
        goal: 'Master HTTP',
        targetAudience: 'Sinh viên công nghệ thông tin',
        prerequisites: [],
        estimatedHours: 2,
        stages: [
          {
            id: 'stage-1',
            title: 'Chặng 1',
            entries: [
              { id: 'entry-1', kind: 'CONTENT', contentId: '11111111-1111-4111-8111-111111111111', context: 'Video intro' },
              { id: 'entry-2', kind: 'CONTENT', contentId: '22222222-2222-4222-8222-222222222222', context: 'Reading note' },
            ],
          },
        ],
      },
    } as unknown as CreatorLearningPathOwnerDto;

    const html = renderEditor();

    expect(html).toContain('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(html).toContain('Ảnh xem trước HTTP Request Video');
    expect(html).toContain('HTTP Request Video');
    expect(html).toContain('Video');
    expect(html).toContain('Bài đọc');
    expect(html).toContain('/creator/studio/contents/11111111-1111-4111-8111-111111111111');
  });
});
