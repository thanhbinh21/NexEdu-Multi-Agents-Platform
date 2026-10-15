import { describe, expect, it } from 'vitest';
import { getStudioEntryDestination } from './studio-entry';

describe('getStudioEntryDestination', () => {
  it.each(['CREATOR', 'INSTRUCTOR'])('keeps an existing %s in the workspace when the latest evidence update is pending', (role) => {
    const mockedLatestRequest = { status: 'PENDING' };
    expect(getStudioEntryDestination({ authLoading: false, isAuthenticated: true, role, latestRequest: mockedLatestRequest })).toBe('/creator');
  });

  it('waits for Redux session restoration before routing an authenticated Creator', () => {
    expect(getStudioEntryDestination({ authLoading: true, isAuthenticated: true, role: 'CREATOR' })).toBeNull();
  });

  it('continues into the Creator workspace after a learner application is approved', () => {
    expect(getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: 'LEARNER',
      latestRequest: { status: 'APPROVED' },
    })).toBe('/creator');
  });
});
