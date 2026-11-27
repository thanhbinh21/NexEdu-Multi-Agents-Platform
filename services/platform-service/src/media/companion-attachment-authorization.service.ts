import { fetchWithTimeout } from '../lib/http.js';
import { Injectable } from '@nestjs/common';
import { internalHeaders } from '@lms/nestjs-common';
import { CompanionAttachmentError } from './companion-attachment.service.js';

export type CompanionAttachmentOperation = 'INIT' | 'UPLOAD' | 'READ' | 'INFER';
export type CompanionAttachmentAuthorizationRequest = {
  ownerId: string;
  conversationId: string;
  requestId?: string;
  attachmentId?: string;
  operation: CompanionAttachmentOperation;
};

@Injectable()
export class CompanionAttachmentAuthorizationService {
  async authorize(input: CompanionAttachmentAuthorizationRequest): Promise<{ expiresAt?: Date }> {
    const baseUrl = (process.env.LEARNING_SERVICE_URL || '').replace(/\/$/, '');
    if (!baseUrl) throw new CompanionAttachmentError('AUTHORIZATION_UNAVAILABLE', 503);
    let response: Response;
    try {
      response = await fetchWithTimeout(`${baseUrl}/internal/learning-companion/attachment-authorization`, {
        method: 'POST',
        headers: { ...internalHeaders('platform-media'), 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }, 5_000);
    } catch {
      throw new CompanionAttachmentError('AUTHORIZATION_UNAVAILABLE', 503);
    }
    if (!response.ok) throw new CompanionAttachmentError('AUTHORIZATION_UNAVAILABLE', 503);
    let body: unknown;
    try { body = await response.json(); } catch { throw new CompanionAttachmentError('AUTHORIZATION_UNAVAILABLE', 503); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new CompanionAttachmentError('AUTHORIZATION_UNAVAILABLE', 503);
    const envelope = body as Record<string, unknown>;
    if (envelope.success !== true || envelope.code !== 200 || !envelope.data || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) {
      throw new CompanionAttachmentError('AUTHORIZATION_UNAVAILABLE', 503);
    }
    const result = envelope.data as Record<string, unknown>;
    if (result.allowed !== true) throw new CompanionAttachmentError('NOT_AUTHORIZED', 403);
    if (result.expiresAt !== undefined) {
      if (typeof result.expiresAt !== 'string' || Number.isNaN(Date.parse(result.expiresAt))) {
        throw new CompanionAttachmentError('AUTHORIZATION_UNAVAILABLE', 503);
      }
      return { expiresAt: new Date(result.expiresAt) };
    }
    return {};
  }
}
