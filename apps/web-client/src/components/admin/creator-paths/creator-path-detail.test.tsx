import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CreatorLearningPathAdminListItemDto, CreatorLearningPathDocument } from '@lms/types';
import { CreatorPathSnapshotPanel } from './creator-path-detail';

const path = { publicRevision: 4, publishedAt: '2026-12-12T00:00:00.000Z' } as CreatorLearningPathAdminListItemDto;
const snapshot: CreatorLearningPathDocument = {
  schemaVersion: 2,
  title: 'Lộ trình nền tảng',
  description: 'Mô tả lộ trình',
  goal: 'Xây dựng API an toàn',
  targetAudience: 'Người mới bắt đầu',
  learningOutcomes: ['Thiết kế API có xác thực', 'Kiểm thử luồng lỗi'],
  prerequisites: ['Đã biết JavaScript cơ bản'],
  estimatedHours: 4,
  stages: [],
};

describe('Creator Path admin snapshot benefits', () => {
  it('shows learning outcomes separately from legacy prerequisites', () => {
    const html = renderToStaticMarkup(<CreatorPathSnapshotPanel path={path} snapshot={snapshot} />);

    expect(html).toContain('Người học sẽ nhận được gì?');
    expect(html).toContain('Thiết kế API có xác thực');
    expect(html).toContain('Kiểm thử luồng lỗi');
    expect(html).toContain('Điều kiện đầu vào');
    expect(html).toContain('Đã biết JavaScript cơ bản');
  });

  it('keeps historical snapshots without outcomes readable', () => {
    const legacySnapshot: CreatorLearningPathDocument = { ...snapshot };
    delete legacySnapshot.learningOutcomes;
    const html = renderToStaticMarkup(<CreatorPathSnapshotPanel path={path} snapshot={legacySnapshot} />);

    expect(html).not.toContain('Người học sẽ nhận được gì?');
    expect(html).toContain('Điều kiện đầu vào');
    expect(html).toContain('Đã biết JavaScript cơ bản');
  });
});
