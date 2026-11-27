import { callDependency, childDeadlineAt, fetchBounded, getDependencyRequestContext, internalHeaders, normalizeDependencyName, resolveDependencyDeadline } from '@lms/nestjs-common';
import { companionAttachmentViewSchema, type CompanionAttachmentView, type InitCompanionAttachmentRequest, type InitCompanionAttachmentResponse } from '@lms/types';
import { z } from 'zod';
import { AgentRuntimeError } from '../../agent-core/agent-runtime.error.js';
import { Transform, type Readable } from 'node:stream';
import { createHash } from 'node:crypto';

const mediaUrl = () => (process.env.PLATFORM_SERVICE_URL || 'http://localhost:3004').replace(/\/$/u, '');
const bytesLimit = 5 * 1024 * 1024;
const mediaAttachmentViewSchema = companionAttachmentViewSchema.extend({ sha256: z.string().regex(/^[a-f0-9]{64}$/u).optional() })
  .superRefine((view, context) => {
    if (view.status === 'READY' && !view.sha256) context.addIssue({ code: z.ZodIssueCode.custom, path: ['sha256'], message: 'READY attachments require a sanitized-byte digest' });
  });
export type InternalCompanionAttachmentView = CompanionAttachmentView & { sha256?: string };

export class CompanionAttachmentClient {
  private headers(traceId: string) {
    return { ...internalHeaders('ai-service', traceId), 'content-type': 'application/json' };
  }

  private async json<T>(path: string, method: string, body: unknown, traceId: string): Promise<T> {
    const url = `${mediaUrl()}${path}`;
    const parent = getDependencyRequestContext();
    const localDeadlineAt = Date.now() + 8_000;
    const headers = new Headers(this.headers(traceId));
    const deadlineAt = resolveDependencyDeadline({
      serverDeadlineAt: parent ? childDeadlineAt(parent.deadlineAt, localDeadlineAt) : localDeadlineAt,
      advisoryDeadline: headers.get('x-request-deadline') ?? undefined,
    });
    const signal = parent?.signal ?? undefined;
    const response = await callDependency({
      dependency: normalizeDependencyName(url), capability: 'internal-json',
      operation: ['GET', 'HEAD'].includes(method.toUpperCase()) ? 'READ' : 'UNSAFE_WRITE', deadlineAt, signal,
      execute: (_remainingMs, dependencySignal) => fetchBounded(url, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: dependencySignal,
      }, { deadlineAt, maxResponseBytes: 64 * 1024, dependency: normalizeDependencyName(url), capability: 'internal-json' }),
    });
    const envelope: any = await response.json().catch(() => undefined);
    if (!response.ok || envelope?.success !== true || envelope.code !== response.status) {
      throw new AgentRuntimeError(response.status === 404 ? 'NOT_FOUND' : response.status === 409 ? 'REQUEST_MISMATCH' : 'UNAVAILABLE', response.status || 503);
    }
    return envelope.data as T;
  }

  initialize(ownerId: string, conversationId: string, requestId: string, requestHash: string,
    descriptor: Pick<InitCompanionAttachmentRequest, 'filename' | 'mimeType' | 'size'>, traceId: string) {
    return this.json<InitCompanionAttachmentResponse>('/internal/media/companion-attachments/initialize', 'POST',
      { ownerId, conversationId, requestId, requestHash, filename: descriptor.filename, mimeType: descriptor.mimeType, size: descriptor.size }, traceId);
  }

  async upload(ownerId: string, conversationId: string, attachmentId: string, source: Readable, traceId: string, signal: AbortSignal,
    expectedLength?: number) {
    if (signal.aborted) throw signal.reason ?? new AgentRuntimeError('CANCELLED');
    const uploadSignal = AbortSignal.any([signal, AbortSignal.timeout(30_000)]);
    let bytes = 0;
    const limited = new Transform({
      transform(chunk: Buffer | string, _encoding, callback) {
        const length = Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(chunk);
        bytes += length;
        if (bytes > bytesLimit) {
          source.destroy();
          callback(new AgentRuntimeError('INVALID_INPUT', 413));
        } else callback(null, chunk);
      },
      flush(callback) { callback(!bytes ? new AgentRuntimeError('INVALID_INPUT', 400)
        : expectedLength !== undefined && bytes !== expectedLength ? new AgentRuntimeError('INVALID_INPUT', 400) : null); },
    });
    const fail = (error: Error) => limited.destroy(error);
    source.on('error', fail);
    const abort = () => source.destroy();
    uploadSignal.addEventListener('abort', abort, { once: true });
    source.pipe(limited);
    try {
      const response = await fetch(`${mediaUrl()}/internal/media/companion-attachments/${encodeURIComponent(attachmentId)}/upload`, {
        method: 'PUT', headers: { ...internalHeaders('ai-service', traceId), 'content-type': 'application/octet-stream',
          ...(expectedLength !== undefined ? { 'content-length': String(expectedLength) } : {}),
          'x-companion-owner-id': ownerId, 'x-companion-conversation-id': conversationId }, redirect: 'error',
        body: limited as any, duplex: 'half', signal: uploadSignal,
      } as RequestInit);
      if (!response.ok) {
        const envelope: any = await response.json().catch(() => undefined);
        const code = response.status === 409 && envelope?.message === 'UPLOAD_IN_PROGRESS' ? 'UPLOAD_IN_PROGRESS'
          : response.status === 404 ? 'NOT_FOUND' : response.status === 409 ? 'REQUEST_MISMATCH' : 'UNAVAILABLE';
        throw new AgentRuntimeError(code, response.status || 503);
      }
    } catch (error) {
      source.destroy();
      limited.destroy();
      throw error;
    } finally {
      source.off('error', fail);
      uploadSignal.removeEventListener('abort', abort);
    }
  }

  async complete(ownerId: string, conversationId: string, attachmentId: string, traceId: string): Promise<InternalCompanionAttachmentView> {
    return mediaAttachmentViewSchema.parse(await this.json<unknown>(`/internal/media/companion-attachments/${encodeURIComponent(attachmentId)}/complete`, 'POST',
      { ownerId, conversationId }, traceId));
  }

  get(ownerId: string, conversationId: string, attachmentId: string, traceId: string): Promise<InternalCompanionAttachmentView> {
    return this.json<unknown>(`/internal/media/companion-attachments/${encodeURIComponent(attachmentId)}?ownerId=${encodeURIComponent(ownerId)}&conversationId=${encodeURIComponent(conversationId)}`,
      'GET', undefined, traceId).then(value => mediaAttachmentViewSchema.parse(value));
  }

  async content(ownerId: string, conversationId: string, attachmentId: string, purpose: 'READ' | 'INFER', traceId: string): Promise<{bytes: Buffer; mimeType: string; sha256: string}> {
    const query = new URLSearchParams({ ownerId, conversationId });
    const response = await fetch(`${mediaUrl()}/internal/media/companion-attachments/${encodeURIComponent(attachmentId)}/content?${query}`, {
      headers: { ...internalHeaders('ai-service', traceId), 'x-companion-owner-id': ownerId,
        'x-companion-conversation-id': conversationId, 'x-companion-purpose': purpose },
      redirect: 'error', signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new AgentRuntimeError(response.status === 404 ? 'NOT_FOUND' : 'UNAVAILABLE', response.status || 503);
    const rawLength = response.headers.get('content-length');
    if (!rawLength || !/^\d+$/u.test(rawLength)) throw new AgentRuntimeError('UNAVAILABLE', 503);
    const declaredLength = Number(rawLength);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 1 || declaredLength > bytesLimit) throw new AgentRuntimeError('UNAVAILABLE', 503);
    const mimeType = response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
    if (!mimeType || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) throw new AgentRuntimeError('UNAVAILABLE', 503);
    const expectedHash = response.headers.get('x-content-sha256');
    if (!expectedHash || !/^[a-f0-9]{64}$/iu.test(expectedHash)) throw new AgentRuntimeError('UNAVAILABLE', 503);
    if (!response.body) throw new AgentRuntimeError('UNAVAILABLE', 503);
    const chunks: Buffer[] = [];
    let receivedLength = 0;
    for await (const chunk of response.body as any) {
      const bytes = Buffer.from(chunk);
      receivedLength += bytes.length;
      if (receivedLength > bytesLimit || receivedLength > declaredLength) throw new AgentRuntimeError('UNAVAILABLE', 503);
      chunks.push(bytes);
    }
    if (receivedLength !== declaredLength) throw new AgentRuntimeError('UNAVAILABLE', 503);
    const bytes = Buffer.concat(chunks, receivedLength);
    if (createHash('sha256').update(bytes).digest('hex') !== expectedHash.toLowerCase()) throw new AgentRuntimeError('UNAVAILABLE', 503);
    return { bytes, mimeType, sha256: expectedHash.toLowerCase() };
  }

  revoke(ownerId: string, conversationId: string, attachmentId: string, traceId: string) {
    return this.json<{attachmentId: string; status: 'REVOKED'; purgePending: boolean}>(
      `/internal/media/companion-attachments/${encodeURIComponent(attachmentId)}`, 'DELETE', { ownerId, conversationId }, traceId);
  }

  revokeConversation(ownerId: string, conversationId: string, traceId: string) {
    return this.json<{conversationId: string; revokedCount: number; purgePendingCount: number}>(
      `/internal/media/companion-attachments/conversations/${encodeURIComponent(conversationId)}`, 'DELETE', { ownerId }, traceId);
  }
}
