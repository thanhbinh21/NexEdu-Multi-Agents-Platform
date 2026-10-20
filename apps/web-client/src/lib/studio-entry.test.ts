import { describe, expect, it } from 'vitest';
import { getStudioEntryDestination } from './studio-entry';

describe('getStudioEntryDestination', () => {
  it.each(['CREATOR', 'INSTRUCTOR'])('does not enter Studio for %s based on role alone', (role) => {
    expect(getStudioEntryDestination({ authLoading: false, isAuthenticated: true, role } as any)).toBeNull();
  });

  it('waits for Redux session restoration before routing an authenticated Creator', () => {
    expect(getStudioEntryDestination({ authLoading: true, isAuthenticated: true, role: 'CREATOR' })).toBeNull();
  });

  it('does not treat an approved application as a current credential', () => {
    expect(getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: 'LEARNER',
      latestRequest: { status: 'APPROVED' },
    } as any)).toBeNull();
  });

  it('enters Studio only with an active current credential', () => {
    expect(getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: 'CREATOR',
      eligibility: { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' }, applicationStatus: 'approved' },
    } as any)).toBe('/creator');
  });

  it.each([
    ['not submitted', 'not_submitted', 'REVOKED', '/creator/apply'],
    ['pending application', 'pending', 'REVOKED', '/creator/status'],
    ['rejected application', 'rejected', 'REVOKED', '/creator/status'],
    ['suspended credential', 'approved', 'SUSPENDED', '/creator/status'],
    ['revoked credential', 'approved', 'REVOKED', '/creator/status'],
  ])('routes an ineligible Creator with %s to the application flow', (_label, applicationStatus, credentialStatus, destination) => {
    expect(getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: 'CREATOR',
      eligibility: { eligible: false, role: 'CREATOR', applicationStatus, credentialStatus },
    } as any)).toBe(destination);
  });

  it('keeps an active credential during a pending evidence update', () => {
    expect(getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: 'CREATOR',
      eligibility: { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' }, applicationStatus: 'pending', applicationType: 'EVIDENCE_UPDATE' },
    } as any)).toBe('/creator');
  });
});
