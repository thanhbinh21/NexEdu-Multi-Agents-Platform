import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AdminSkillSupportRequestView } from '@lms/types';
import { AdminSkillSupportRequests } from './admin-skill-support-requests';
import {
  buildSkillSupportTriageInput,
  buildAdminSupportRequestQuery,
  hasValidResolvedItemSelection,
  resolveSkillSupportDateWindow,
} from './admin-skill-support-requests-utils';

const request: AdminSkillSupportRequestView = {
  id: 'request-1',
  label: 'Kotlin',
  status: 'OPEN',
  ownerId: 'learner-1',
  requesterDisplay: 'Nguyen Van A (#learner-)',
  source: 'CV_JD',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-02T00:00:00.000Z',
};

describe('admin skill support request controls', () => {
  it('renders the admin queue shell with source and age filters', () => {
    const markup = renderToStaticMarkup(createElement(AdminSkillSupportRequests, { actorId: 'admin-1', items: [] }));
    expect(markup).toContain('Yêu cầu bổ sung kỹ năng');
    expect(markup).toContain('Đang tải yêu cầu');
    expect(markup).toContain('Tất cả nguồn');
    expect(markup).toContain('Mọi thời điểm');
  });

  it('defaults pageSize to 20 and serializes status, source, from/to, and search', () => {
    expect(buildAdminSupportRequestQuery({ status: 'IN_PROGRESS', source: 'CV_JD', search: 'Kotlin / learner', page: 2 }))
      .toBe('?status=IN_PROGRESS&source=CV_JD&search=Kotlin+%2F+learner&page=2&pageSize=20');
    expect(buildAdminSupportRequestQuery({
      status: 'CLOSED',
      source: 'AI',
      from: '2026-10-01T00:00:00.000Z',
      to: '2026-10-10T00:00:00.000Z',
      search: 'Rust',
      page: 3,
      pageSize: 50,
    })).toBe('?status=CLOSED&source=AI&from=2026-10-01T00%3A00%3A00.000Z&to=2026-10-10T00%3A00%3A00.000Z&search=Rust&page=3&pageSize=50');
  });

  it('computes age/date filter windows for presets cleanly', () => {
    const now = new Date('2026-12-05T12:00:00.000Z');
    expect(resolveSkillSupportDateWindow('ALL', now)).toEqual({});
    expect(resolveSkillSupportDateWindow('24H', now)).toEqual({
      from: '2026-12-04T12:00:00.000Z',
      to: '2026-12-05T12:00:00.000Z',
    });
    expect(resolveSkillSupportDateWindow('7D', now)).toEqual({
      from: '2026-11-28T12:00:00.000Z',
      to: '2026-12-05T12:00:00.000Z',
    });
  });

  it('uses the loaded request timestamp as the compare-and-swap version and supports commandId', () => {
    expect(buildSkillSupportTriageInput(request, 'RESOLVED', 'Linked to current public lesson', ['item.kotlin'], 'cmd-123'))
      .toEqual({
        status: 'RESOLVED',
        expectedUpdatedAt: request.updatedAt,
        note: 'Linked to current public lesson',
        resolvedCanonicalItemIds: ['item.kotlin'],
        commandId: 'cmd-123',
      });
  });

  it('requires a nonempty selection containing only currently public Items for a RESOLVED save', () => {
    expect(hasValidResolvedItemSelection([], [{ id: 'item.current' }])).toBe(false);
    expect(hasValidResolvedItemSelection(['retired.item'], [{ id: 'item.current' }])).toBe(false);
    expect(hasValidResolvedItemSelection(['retired.item', 'item.current'], [{ id: 'item.current' }])).toBe(false);
    expect(hasValidResolvedItemSelection(['item.current'], [{ id: 'item.current' }])).toBe(true);
  });
});
