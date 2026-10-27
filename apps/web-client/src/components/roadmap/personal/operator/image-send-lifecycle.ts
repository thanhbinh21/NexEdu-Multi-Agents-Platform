type ImageSendIdentity = { requestId: string; attachmentId?: string };

export function ownsActiveImageSend(
  alive: boolean,
  image: ImageSendIdentity | null,
  requestId: string,
  attachmentId?: string,
): boolean {
  return alive && image?.requestId === requestId && (attachmentId === undefined || image.attachmentId === attachmentId);
}

export function shouldRevokeLateAllocation(alive: boolean, success: boolean, hasValidAttachmentId: boolean): boolean {
  return !alive && success && hasValidAttachmentId;
}

export function isRetryableImageTurnResponse(status: number, reason: string): boolean {
  if (status === 400 || status === 403 || ['CONSENT_STALE', 'PROVIDER_POLICY_REQUIRED', 'STALE_TASK'].includes(reason)) return false;
  return status === 429 || reason === 'BUSY' || reason === 'QUOTA_EXCEEDED';
}
