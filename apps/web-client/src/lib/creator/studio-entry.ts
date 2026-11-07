export function getStudioEntryDestination(input: {
  authLoading: boolean;
  isAuthenticated: boolean;
  role?: string | null;
  eligibility?: {
    eligible?: boolean;
    role?: string | null;
    accountStatus?: string | null;
    credentialStatus?: string | null;
    credential?: { id?: string | null; status?: string | null } | null;
    applicationStatus?: string | null;
  } | null;
}): '/creator/studio' | '/contribute' | '/contribute/status' | null {
  if (input.authLoading) return null;
  const normalizedRole = input.role?.toUpperCase();
  if (!input.isAuthenticated || normalizedRole !== 'CREATOR') return null;

  const eligibility = input.eligibility;
  if (!eligibility || eligibility.role?.toUpperCase() !== 'CREATOR') return null;
  if (eligibility.eligible === true
    && eligibility.accountStatus === 'ACTIVE'
    && eligibility.credentialStatus === 'ACTIVE'
    && eligibility.credential?.status === 'ACTIVE'
    && Boolean(eligibility.credential.id?.trim())) return '/creator/studio';

  return eligibility.applicationStatus?.toLowerCase() === 'not_submitted'
    ? '/contribute'
    : '/contribute/status';
}
