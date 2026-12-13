import { Controller, Get, HttpCode, HttpException, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes, readTraceId, type InternalScope } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { AiTranscriptionError, AiTranscriptionService } from './ai-transcription.service.js';
import { MAX_TRANSCRIPTION_AUDIO_BYTES, TranscriptionProviderError } from './transcription-provider.js';

type RequestLike = { headers: Record<string, string | string[] | undefined>; body: unknown } & Partial<AsyncIterable<Buffer>>;

// Read only after InternalGuard authorizes the worker. Keep the global JSON limit unchanged.
async function readFlac(request: RequestLike) {
  const size = Number(request.headers['content-length']);
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_TRANSCRIPTION_AUDIO_BYTES
    || !request[Symbol.asyncIterator]) throw new AiTranscriptionError('INVALID_INPUT', 400);
  const audio = Buffer.alloc(size);
  let offset = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    if (offset + chunk.length > size) throw new AiTranscriptionError('INVALID_INPUT', 400);
    offset += chunk.copy(audio, offset);
  }
  if (offset !== size) throw new AiTranscriptionError('INVALID_INPUT', 400);
  return audio;
}

const transcriptionProviderErrorCodes = new Set([
  'PROVIDER_BLOCKED', 'PROVIDER_EMPTY_OUTPUT', 'PROVIDER_OUTPUT_INCOMPLETE', 'INVALID_PROVIDER_TRANSCRIPT',
  'NO_SPEECH_DETECTED', 'INVALID_PROVIDER_TIMESTAMPS', 'AUDIO_TOO_LARGE', 'INVALID_UPLOAD_TARGET',
  'INVALID_UPLOADED_FILE', 'NO_SPEECH_OR_TIMESTAMPS',
]);

function isSafeTranscriptionProviderCode(code: string) {
  return transcriptionProviderErrorCodes.has(code) || /^PROVIDER_HTTP_[1-5]\d{2}$/.test(code);
}

@Controller('internal/ai/transcriptions')
@UseGuards(InternalGuard)
export class AiTranscriptionController {
  constructor(private readonly transcriptions: AiTranscriptionService) {}

  @Get('profile')
  @InternalScopes('ai:transcription:generate' as InternalScope)
  profile(@Req() request: RequestLike) {
    const traceId = readTraceId(request.headers);
    const data = this.transcriptions.getProfile();
    return { success: true, code: 200, message: 'Transcription capability loaded', data, trace_id: traceId };
  }

  @Post('generate')
  @HttpCode(HttpStatus.OK)
  @InternalScopes('ai:transcription:generate' as InternalScope)
  async generate(@Req() request: RequestLike) {
    const traceId = readTraceId(request.headers);
    try {
      const binary = request.headers['content-type'] === 'audio/flac';
      let metadata = request.body;
      if (binary) {
        const header = request.headers['x-transcription-metadata'];
        if (typeof header !== 'string') throw new AiTranscriptionError('INVALID_INPUT', 400);
        try { metadata = JSON.parse(header); } catch { throw new AiTranscriptionError('INVALID_INPUT', 400); }
      }
      const body = metadata && typeof metadata === 'object' && !Array.isArray(metadata)
        ? metadata as Record<string, unknown> : {};
      const allowed = ['requestId', 'duration', 'language', 'targetLanguage', 'expectedModel'];
      if (!binary) allowed.push('audioBase64');
      if (Object.keys(body).some((key) => !allowed.includes(key)) || typeof body.requestId !== 'string'
        || (!binary && typeof body.audioBase64 !== 'string') || typeof body.duration !== 'number'
        || (body.targetLanguage !== undefined && !['vi', 'en'].includes(String(body.targetLanguage)))
        || !['vi', 'en', 'auto'].includes(String(body.language)) || typeof body.expectedModel !== 'string') {
        throw new AiTranscriptionError('INVALID_INPUT', 400);
      }
      const data = await this.transcriptions.transcribe({
        requestId: body.requestId, duration: body.duration,
        ...(binary ? { audio: await readFlac(request) } : { audioBase64: body.audioBase64 as string }),
        language: body.language as 'vi' | 'en' | 'auto', targetLanguage: body.targetLanguage as 'vi' | 'en' | undefined, expectedModel: body.expectedModel,
      });
      return { success: true, code: 200, message: 'Transcription completed', data, trace_id: traceId };
    } catch (error) {
      const status = error instanceof AiTranscriptionError ? error.statusCode : 503;
      const reason = error instanceof AiTranscriptionError ? error.code
        : error instanceof TranscriptionProviderError && (error.code === 'INVALID_PROVIDER_TIMESTAMPS' || error.code === 'PROVIDER_HTTP_429')
          ? error.code : 'UNAVAILABLE';
      const diagnosticCode = error instanceof AiTranscriptionError ? error.code
        : error instanceof TranscriptionProviderError
          ? isSafeTranscriptionProviderCode(error.code) ? error.code : 'AI_TRANSCRIPTION_INTERNAL_ERROR'
          : error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' && /^P\d{4}$/.test(error.code)
            ? error.code : 'AI_TRANSCRIPTION_INTERNAL_ERROR';
      const errorKind = error instanceof Error && ['TypeError', 'ReferenceError', 'PrismaClientInitializationError', 'PrismaClientKnownRequestError', 'PrismaClientUnknownRequestError', 'PrismaClientRustPanicError', 'TranscriptionProviderError'].includes(error.name)
        ? error.name : 'Error';
      const location = error instanceof Error ? /(?:ai-transcription\.service|transcription-provider)\.js:(\d+):(\d+)/.exec(error.stack ?? '') : null;
      logger.warn({ traceId, errorCode: diagnosticCode, errorKind, ...(location ? { sourceLine: Number(location[1]) } : {}), status }, 'Transcription request did not complete');
      throw new HttpException({
        success: false, code: status,
        message: status === 400 ? 'Yêu cầu phiên âm chưa đúng định dạng.'
          : status === 409 ? 'Yêu cầu này đã được tiếp nhận trước đó. Hãy tải lại trạng thái transcript.'
            : 'Chưa thể tạo transcript lúc này. Vui lòng thử lại sau.',
        data: { reason }, trace_id: traceId,
      }, status);
    }
  }

  @Post('provider-files/delete')
  @InternalScopes('ai:transcription:generate' as InternalScope)
  async deleteProviderFile(@Req() request: RequestLike) {
    const traceId = readTraceId(request.headers);
    const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body)
      ? request.body as Record<string, unknown> : {};
    if (Object.keys(body).some((key) => key !== 'name') || typeof body.name !== 'string') {
      throw new HttpException({ success: false, code: 400, message: 'Yêu cầu dọn tệp transcript chưa đúng định dạng.', data: { reason: 'INVALID_INPUT' }, trace_id: traceId }, 400);
    }
    const deleted = await this.transcriptions.deleteProviderFile(body.name);
    return { success: deleted, code: deleted ? 200 : 503,
      message: deleted ? 'Provider file cleanup completed' : 'Provider file cleanup is unavailable',
      data: { deleted }, trace_id: traceId };
  }
}
