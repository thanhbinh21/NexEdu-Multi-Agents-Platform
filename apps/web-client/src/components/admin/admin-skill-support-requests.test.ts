import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AdminSkillSupportRequestView } from '@lms/types';
import { AdminSkillSupportRequests } from './admin-skill-support-requests';
import { buildSkillSupportTriageInput, buildAdminSupportRequestQuery, hasValidResolvedItemSelection } from './admin-skill-support-requests-utils';

const request: AdminSkillSupportRequestView = {
  id: 'request-1',
  label: 'Kotlin',
  status: 'OPEN',
  ownerId: 'learner-1',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-02T00:00:00.000Z',
};

describe('admin skill support request controls', () => {
  it('renders the admin queue shell', () => {
    const markup = renderToStaticMarkup(createElement(AdminSkillSupportRequests, { actorId: 'admin-1', items: [] }));
    expect(markup).toContain('Yêu cầu bổ sung kỹ năng');
    expect(markup).toContain('Đang tải yêu cầu');
  });

  it('queries the selected queue page and server-side search', () => {
    expect(buildAdminSupportRequestQuery({ status: 'CLOSED', search: 'Kotlin / learner', page: 3, pageSize: 50 }))
      .toBe('?status=CLOSED&search=Kotlin+%2F+learner&page=3&pageSize=50');
  });

  it('uses the loaded request timestamp as the compare-and-swap version', () => {
    expect(buildSkillSupportTriageInput(request, 'RESOLVED', 'Linked to current public lesson', ['item.kotlin']))
      .toEqual({
        status: 'RESOLVED',
        expectedUpdatedAt: request.updatedAt,
        note: 'Linked to current public lesson',
        resolvedCanonicalItemIds: ['item.kotlin'],
      });
  });

  it('requires a nonempty selection containing only currently public Items for a RESOLVED save', () => {
    expect(hasValidResolvedItemSelection([], [{ id: 'item.current' }])).toBe(false);
    expect(hasValidResolvedItemSelection(['retired.item'], [{ id: 'item.current' }])).toBe(false);
    expect(hasValidResolvedItemSelection(['retired.item', 'item.current'], [{ id: 'item.current' }])).toBe(false);
    expect(hasValidResolvedItemSelection(['item.current'], [{ id: 'item.current' }])).toBe(true);
  });
});
