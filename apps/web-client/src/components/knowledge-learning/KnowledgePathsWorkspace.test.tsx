import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { KnowledgeLearningPathDto } from '@lms/types';
import { KnowledgePathsWorkspace } from './KnowledgePathsWorkspace';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const legacyPath: KnowledgeLearningPathDto = {
  id: 'legacy-path-1',
  ownerId: 'learner-1',
  title: 'Existing SQL path',
  entryNodeId: 'unit.sql',
  technology: null,
  includeOptional: false,
  selectedChoices: {},
  graphRevision: 1,
  revision: 1,
  status: 'ACTIVE',
  resumeUnitNodeId: 'unit.sql',
  items: [{ nodeId: 'unit.sql', graphRevision: 1, order: 0, title: 'SQL', contexts: [] }],
  missingPrerequisites: [],
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

describe('KnowledgePathsWorkspace legacy authoring', () => {
  it('keeps existing paths readable and removes all new-path creation controls', () => {
    const html = renderToStaticMarkup(<KnowledgePathsWorkspace
      initialPaths={{ success: true, code: 200, message: 'OK', data: [legacyPath], trace_id: 'trace-1' }}
    />);

    expect(html).toContain('Existing SQL path');
    expect(html).toContain('/dashboard/knowledge-paths/legacy-path-1');
    expect(html).toContain('Không thể tạo lộ trình mới tại đây');
    expect(html).not.toContain('Tạo từ điểm bắt đầu');
    expect(html).not.toContain('Tạo lộ trình tùy chỉnh');
  });
});
