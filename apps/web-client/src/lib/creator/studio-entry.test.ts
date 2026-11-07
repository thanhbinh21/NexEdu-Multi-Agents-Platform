import { describe, expect, it } from 'vitest';
import { getStudioEntryDestination } from './studio-entry';

describe('getStudioEntryDestination', () => {
  it.each(['CREATOR', 'INSTRUCTOR'])('does not enter Studio for %s based on role alone', (role) => {
    expect(getStudioEntryDestination({ authLoading: false, isAuthenticated: true, role })).toBeNull();
  });

  it('waits for Redux session restoration before routing an authenticated Creator', () => {
    expect(getStudioEntryDestination({ authLoading: true, isAuthenticated: true, role: 'CREATOR' })).toBeNull();
  });

  it('does not treat an approved application as a current credential', () => {
    expect(getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: 'LEARNER',
      eligibility: { eligible: false, role: 'LEARNER', accountStatus: 'ACTIVE', credentialStatus: 'REVOKED', credential: null, applicationStatus: 'approved' },
    })).toBeNull();
  });

  it('enters Studio only with an active current credential', () => {
    expect(getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: 'CREATOR',
      eligibility: { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' }, applicationStatus: 'approved' },
    })).toBe('/creator/studio');
  });

  it('does not allow a legacy Instructor role to enter Creator Studio', () => {
    expect(getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: 'INSTRUCTOR',
      eligibility: { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' }, applicationStatus: 'approved' },
    })).toBeNull();
  });

  it('does not accept an active credential snapshot for a non-Creator Auth role', () => {
    expect(getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: 'CREATOR',
      eligibility: { eligible: true, role: 'LEARNER', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' }, applicationStatus: 'approved' },
    })).toBeNull();
  });

  it.each([
    ['not submitted', 'not_submitted', 'REVOKED', '/contribute'],
    ['pending application', 'pending', 'REVOKED', '/contribute/status'],
    ['rejected application', 'rejected', 'REVOKED', '/contribute/status'],
    ['suspended credential', 'approved', 'SUSPENDED', '/contribute/status'],
    ['revoked credential', 'approved', 'REVOKED', '/contribute/status'],
  ])('routes an ineligible Creator with %s to the application flow', (_label, applicationStatus, credentialStatus, destination) => {
    expect(getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: 'CREATOR',
      eligibility: { eligible: false, role: 'CREATOR', applicationStatus, credentialStatus },
    })).toBe(destination);
  });

  it('keeps an active credential when the latest application is pending', () => {
    expect(getStudioEntryDestination({
      authLoading: false,
      isAuthenticated: true,
      role: 'CREATOR',
      eligibility: { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' }, applicationStatus: 'pending' },
    })).toBe('/creator/studio');
  });
});
