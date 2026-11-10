import crypto from 'node:crypto';
import { BadRequestException, Controller, Get, HttpException, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import { z } from 'zod';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import {
  applySelectionSchema,
  createMetadataProposalSchema,
} from './creator-metadata-assistance.contract.js';
import { CreatorMetadataAssistanceService } from './creator-metadata-assistance.service.js';

const rejectCommandSchema = z.object({ commandId: z.string().uuid() }).strict();

function header(req: Request, name: string): string {
  const value = req.headers[name];
  return (Array.isArray(value) ? value[0] : value) || '';
}

function traceId(req: Request): string {
  return header(req, 'x-trace-id') || crypto.randomUUID();
}

function actor(req: Request) {
  return {
    userId: req.user?.userId || header(req, 'x-user-id'),
    userRole: req.user?.userRole || header(req, 'x-user-role'),
    traceId: traceId(req),
  };
}

function send<T>(res: Response, trace: string, status: number, data: T | null, message: string): Response {
  const body: ApiResponse<T> = { success: status < 400, code: status, message, data, trace_id: trace };
  return res.status(status).json(body);
}

async function respond<T>(res: Response, trace: string, work: () => Promise<T>, message: string, status = 200): Promise<Response> {
  try {
    return send(res, trace, status, await work(), message);
  } catch (error) {
    const statusCode = error instanceof HttpException ? error.getStatus() : 500;
    const exceptionResponse = error instanceof HttpException ? error.getResponse() : null;
    const responseMessage = typeof exceptionResponse === 'object' && exceptionResponse !== null
      ? (exceptionResponse as { message?: unknown }).message
      : error instanceof Error ? error.message : '';
    const safeMessage = statusCode >= 500 && !(error instanceof HttpException && statusCode === 503)
      ? 'Course metadata assistance is temporarily unavailable.'
      : Array.isArray(responseMessage) ? String(responseMessage[0]) : String(responseMessage || 'Metadata assistance request failed.');
    return send(res, trace, statusCode, null, safeMessage);
  }
}

@Controller()
@UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
@Roles('CREATOR')
export class CreatorMetadataAssistanceController {
  constructor(private readonly service: CreatorMetadataAssistanceService) {}

  @Get('api/creator/courses/:courseId/metadata-assistance/capability')
  capability(@Param('courseId') courseId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const currentActor = actor(req);
    return respond(res, currentActor.traceId!, () => this.service.capability(courseId, currentActor), 'Metadata assistance capability loaded');
  }

  @Get('api/creator/courses/:courseId/metadata-assistance/proposals')
  list(@Param('courseId') courseId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const currentActor = actor(req);
    return respond(res, currentActor.traceId!, () => this.service.list(courseId, currentActor), 'Metadata proposals loaded');
  }

  @Get('api/creator/courses/:courseId/metadata-assistance/proposals/:proposalId')
  read(
    @Param('courseId') courseId: string,
    @Param('proposalId') proposalId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    const currentActor = actor(req);
    return respond(res, currentActor.traceId!, () => this.service.read(courseId, proposalId, currentActor), 'Metadata proposal loaded');
  }

  @Post('api/creator/courses/:courseId/metadata-assistance/proposals')
  create(@Param('courseId') courseId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const currentActor = actor(req);
    return respond(res, currentActor.traceId!, () => {
      let input;
      try {
        input = createMetadataProposalSchema.parse(req.body);
      } catch (error) {
        if (error instanceof z.ZodError) throw new BadRequestException(error.issues[0]?.message || 'Invalid metadata proposal request.');
        throw error;
      }
      return this.service.create(courseId, input, currentActor);
    }, 'Metadata generation request processed', 201);
  }

  @Post('api/creator/courses/:courseId/metadata-assistance/proposals/:proposalId/apply')
  apply(
    @Param('courseId') courseId: string,
    @Param('proposalId') proposalId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    const currentActor = actor(req);
    return respond(res, currentActor.traceId!, () => {
      let input;
      try {
        input = applySelectionSchema.parse(req.body);
      } catch (error) {
        if (error instanceof z.ZodError) throw new BadRequestException(error.issues[0]?.message || 'Invalid metadata apply request.');
        throw error;
      }
      return this.service.apply(courseId, proposalId, input, currentActor);
    }, 'Selected metadata fields applied to draft');
  }

  @Post('api/creator/courses/:courseId/metadata-assistance/proposals/:proposalId/reject')
  reject(
    @Param('courseId') courseId: string,
    @Param('proposalId') proposalId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    const currentActor = actor(req);
    return respond(res, currentActor.traceId!, () => {
      let input;
      try {
        input = rejectCommandSchema.parse(req.body);
      } catch (error) {
        if (error instanceof z.ZodError) throw new BadRequestException(error.issues[0]?.message || 'Invalid metadata reject request.');
        throw error;
      }
      return this.service.reject(courseId, proposalId, input.commandId, currentActor);
    }, 'Metadata proposal rejected');
  }
}
