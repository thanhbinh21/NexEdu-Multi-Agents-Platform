import crypto from 'node:crypto';
import { Body, Controller, Delete, Get, Headers, HttpStatus, Param, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request, Response } from 'express';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { CompanionAttachmentAuthorizationService } from './companion-attachment-authorization.service.js';
import { CompanionAttachmentError, CompanionAttachmentService } from './companion-attachment.service.js';

const initializeSchema = z.object({
  ownerId: z.string().trim().min(1).max(128),
  conversationId: z.string().uuid(),
  requestId: z.string().uuid(),
  requestHash: z.string().regex(/^[a-f0-9]{64}$/i),
  filename: z.string().min(1).max(120),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  size: z.number().int().min(1).max(5 * 1024 * 1024),
}).strict();
const identitySchema = z.object({ ownerId: z.string().trim().min(1).max(128), conversationId: z.string().uuid() }).strict();
const ownerSchema = z.object({ ownerId: z.string().trim().min(1).max(128) }).strict();

function traceId(req: Request): string {
  return (req.headers['x-trace-id'] as string) || crypto.randomUUID();
}

function errorResponse(res: Response, req: Request, error: unknown): Response {
  const trace = traceId(req);
  const status = error instanceof CompanionAttachmentError ? error.statusCode : 500;
  const message = error instanceof CompanionAttachmentError ? error.code : 'Internal server error';
  if (!req.complete) {
    req.pause();
    res.setHeader('Connection', 'close');
    res.once('finish', () => req.destroy());
  }
  return res.status(status).json({ success: false, code: status, message, data: null, trace_id: trace } satisfies ApiResponse<null>);
}

async function readBoundedBody(req: Request, maxBytes: number): Promise<Buffer> {
  const declared = req.headers['content-length'];
  if (declared !== undefined && (!/^\d+$/.test(String(declared)) || Number(declared) > maxBytes)) {
    req.pause();
    throw new CompanionAttachmentError('INVALID_IMAGE_SIZE', 413);
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let length = 0;
    let settled = false;
    const timer = setTimeout(() => finish(new CompanionAttachmentError('UPLOAD_TIMEOUT', 408)), 30_000);
    timer.unref();
    const cleanup = () => {
      clearTimeout(timer);
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', onError);
      req.off('aborted', onAborted);
    };
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      req.pause();
      cleanup();
      if (error) reject(error);
      else resolve(Buffer.concat(chunks, length));
    };
    const onData = (chunk: Buffer | Uint8Array | string) => {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      length += bytes.length;
      if (length > maxBytes) finish(new CompanionAttachmentError('INVALID_IMAGE_SIZE', 413));
      else chunks.push(bytes);
    };
    const onEnd = () => finish();
    const onError = () => finish(new CompanionAttachmentError('UPLOAD_FAILED', 400));
    const onAborted = () => finish(new CompanionAttachmentError('UPLOAD_ABORTED', 400));
    req.on('data', onData);
    req.once('end', onEnd);
    req.once('error', onError);
    req.once('aborted', onAborted);
    req.resume();
  });
}

@Controller('internal/media/companion-attachments')
@UseGuards(InternalGuard)
@InternalScopes('media:companion-attachment:manage')
export class CompanionAttachmentController {
  constructor(
    private readonly attachments: CompanionAttachmentService,
    private readonly authorization: CompanionAttachmentAuthorizationService,
  ) {}

  @Post('initialize')
  async initialize(@Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    const parsed = initializeSchema.safeParse(body);
    if (!parsed.success) return res.status(400).json({ success: false, code: 400, message: 'Invalid attachment request', data: null, trace_id: traceId(req) } satisfies ApiResponse<null>);
    try {
      const input = parsed.data;
      const auth = await this.authorization.authorize({
        ownerId: input.ownerId, conversationId: input.conversationId, requestId: input.requestId, operation: 'INIT',
      });
      const data = await this.attachments.allocateAttachment({ ...input, authorizationExpiresAt: auth.expiresAt });
      return res.status(201).json({ success: true, code: 201, message: 'Companion attachment allocated', data, trace_id: traceId(req) } satisfies ApiResponse<typeof data>);
    } catch (error) { return errorResponse(res, req, error); }
  }

  @Put(':attachmentId/upload')
  async upload(
    @Req() req: Request,
    @Res() res: Response,
    @Param('attachmentId') attachmentId: string,
    @Headers('x-companion-owner-id') ownerId: string,
    @Headers('x-companion-conversation-id') conversationId: string,
  ): Promise<Response> {
    const identity = identitySchema.safeParse({ ownerId, conversationId });
    if (!identity.success || !z.string().uuid().safeParse(attachmentId).success) {
      req.pause(); res.setHeader('Connection', 'close'); res.once('finish', () => req.destroy());
      return res.status(400).json({ success: false, code: 400, message: 'Invalid attachment identity', data: null, trace_id: traceId(req) } satisfies ApiResponse<null>);
    }
    if (String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase() !== 'application/octet-stream') {
      req.pause(); res.setHeader('Connection', 'close'); res.once('finish', () => req.destroy());
      return res.status(415).json({ success: false, code: 415, message: 'Content-Type must be application/octet-stream', data: null, trace_id: traceId(req) } satisfies ApiResponse<null>);
    }
    try {
      await this.authorization.authorize({ ...identity.data, attachmentId, operation: 'UPLOAD' });
      const bytes = await readBoundedBody(req, 5 * 1024 * 1024);
      const data = await this.attachments.storeAttachmentBytes({ ...identity.data, attachmentId }, bytes);
      return res.status(200).json({ success: true, code: 200, message: 'Companion attachment uploaded', data, trace_id: traceId(req) } satisfies ApiResponse<typeof data>);
    } catch (error) {
      if (res.headersSent) { res.destroy(error instanceof Error ? error : undefined); return res; }
      return errorResponse(res, req, error);
    }
  }

  @Post(':attachmentId/complete')
  async complete(@Req() req: Request, @Res() res: Response, @Param('attachmentId') attachmentId: string, @Body() body: unknown): Promise<Response> {
    const identity = identitySchema.safeParse(body);
    if (!identity.success || !z.string().uuid().safeParse(attachmentId).success) {
      return res.status(400).json({ success: false, code: 400, message: 'Invalid attachment identity', data: null, trace_id: traceId(req) } satisfies ApiResponse<null>);
    }
    try {
      await this.authorization.authorize({ ...identity.data, attachmentId, operation: 'READ' });
      const data = await this.attachments.getAttachmentView({ ...identity.data, attachmentId });
      return res.status(200).json({ success: true, code: 200, message: 'Companion attachment status fetched', data, trace_id: traceId(req) } satisfies ApiResponse<typeof data>);
    } catch (error) { return errorResponse(res, req, error); }
  }

  @Get(':attachmentId')
  async getMetadata(@Req() req: Request, @Res() res: Response, @Param('attachmentId') attachmentId: string, @Query() query: unknown): Promise<Response> {
    const identity = identitySchema.safeParse(query);
    if (!identity.success || !z.string().uuid().safeParse(attachmentId).success) {
      return res.status(400).json({ success: false, code: 400, message: 'Invalid attachment identity', data: null, trace_id: traceId(req) } satisfies ApiResponse<null>);
    }
    try {
      await this.authorization.authorize({ ...identity.data, attachmentId, operation: 'READ' });
      const data = await this.attachments.getAttachmentView({ ...identity.data, attachmentId });
      return res.status(200).json({ success: true, code: 200, message: 'Companion attachment fetched', data, trace_id: traceId(req) } satisfies ApiResponse<typeof data>);
    } catch (error) { return errorResponse(res, req, error); }
  }

  @Get(':attachmentId/content')
  async getContent(
    @Req() req: Request,
    @Res() res: Response,
    @Param('attachmentId') attachmentId: string,
    @Query() query: unknown,
    @Headers('x-companion-purpose') purpose: string,
  ): Promise<Response | void> {
    const identity = identitySchema.safeParse(query);
    if (!identity.success || !z.string().uuid().safeParse(attachmentId).success || !['READ', 'INFER'].includes(purpose)) {
      return res.status(400).json({ success: false, code: 400, message: 'Invalid attachment identity or purpose', data: null, trace_id: traceId(req) } satisfies ApiResponse<null>);
    }
    try {
      await this.authorization.authorize({ ...identity.data, attachmentId, operation: purpose as 'READ' | 'INFER' });
      const result = await this.attachments.getAttachmentBytes({ ...identity.data, attachmentId });
      res.setHeader('Content-Type', result.mimeType);
      res.setHeader('Content-Length', result.size);
      res.setHeader('X-Content-SHA256', result.sha256);
      res.setHeader('Cache-Control', 'private, no-store');
      res.status(HttpStatus.OK);
      await pipeline(result.stream as Readable, res);
      return;
    } catch (error) {
      if (res.headersSent) { res.destroy(error instanceof Error ? error : undefined); return; }
      return errorResponse(res, req, error);
    }
  }

  @Delete(':attachmentId')
  async revoke(@Req() req: Request, @Res() res: Response, @Param('attachmentId') attachmentId: string, @Body() body: unknown): Promise<Response> {
    const identity = identitySchema.safeParse(body);
    if (!identity.success || !z.string().uuid().safeParse(attachmentId).success) {
      return res.status(400).json({ success: false, code: 400, message: 'Invalid attachment identity', data: null, trace_id: traceId(req) } satisfies ApiResponse<null>);
    }
    try {
      const data = await this.attachments.revokeAttachment({ ...identity.data, attachmentId });
      return res.status(200).json({ success: true, code: 200, message: 'Companion attachment revoked', data, trace_id: traceId(req) } satisfies ApiResponse<typeof data>);
    } catch (error) { return errorResponse(res, req, error); }
  }

  @Delete('conversations/:conversationId')
  async revokeConversation(@Req() req: Request, @Res() res: Response, @Param('conversationId') conversationId: string, @Body() body: unknown): Promise<Response> {
    const owner = ownerSchema.safeParse(body);
    if (!owner.success || !z.string().uuid().safeParse(conversationId).success) {
      return res.status(400).json({ success: false, code: 400, message: 'Invalid conversation identity', data: null, trace_id: traceId(req) } satisfies ApiResponse<null>);
    }
    try {
      const data = await this.attachments.revokeConversation(owner.data.ownerId, conversationId);
      return res.status(200).json({ success: true, code: 200, message: 'Companion conversation attachments revoked', data, trace_id: traceId(req) } satisfies ApiResponse<typeof data>);
    } catch (error) { return errorResponse(res, req, error); }
  }
}
