import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreatorLearningPathOwnerDto } from '@lms/types';

const state = vi.hoisted(() => ({ index: 0, path: null as CreatorLearningPathOwnerDto | null, loading: true }));
vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = state.index++;
    return [index === 0 ? state.path : index === 1 && state.path ? state.path.document : index === 3 ? state.loading : initial, () => undefined];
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

beforeEach(() => { state.index = 0; state.loading = true; state.path = null; });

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
    expect(html.lastIndexOf('Phản hồi riêng với Admin')).toBeGreaterThan(html.lastIndexOf('Giá lộ trình và học thử'));
  });
});
