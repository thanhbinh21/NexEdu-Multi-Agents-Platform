type TurnPrivacyShape = {
  imageRefs?: readonly unknown[];
  contextSummary?: readonly { providerDisposition: string }[];
};

export function isTaintedCompanionTurn(turn: TurnPrivacyShape): boolean {
  return !!turn.imageRefs?.length || !!turn.contextSummary?.some(summary => summary.providerDisposition === 'LOCAL_ONLY');
}
