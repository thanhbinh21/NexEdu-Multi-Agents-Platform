export function getStudioEntryDestination(input: {
  authLoading: boolean;
  isAuthenticated: boolean;
  role?: string | null;
  latestRequest?: { status?: string | null } | null;
}): '/creator' | null {
  if (input.authLoading) return null;
  const normalizedRole = input.role?.toUpperCase();
  if (input.isAuthenticated && (normalizedRole === 'INSTRUCTOR' || normalizedRole === 'CREATOR')) return '/creator';
  if (input.latestRequest?.status?.toUpperCase() === 'APPROVED') return '/creator';
  return null;
}
