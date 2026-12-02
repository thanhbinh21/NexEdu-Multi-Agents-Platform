export function isAgentPolicyEnabled(policy: {
  providerEnabled?: boolean;
  evaluationProfile?: unknown;
}): boolean {
  return policy.evaluationProfile ? true : policy.providerEnabled === true;
}
