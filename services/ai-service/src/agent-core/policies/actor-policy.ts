export function agentActorAllowed(policy: {
  providerEnabled?: boolean;
  evaluationProfile?: { allowedActors: readonly string[] };
}, userId: string): boolean {
  return policy.evaluationProfile ? (policy.evaluationProfile.allowedActors?.includes(userId) ?? false)
    : policy.providerEnabled === true;
}
