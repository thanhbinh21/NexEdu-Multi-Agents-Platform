import { Controller, Header, HttpCode, HttpException, Post, Req, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes, readTraceId } from '@lms/nestjs-common';
import { creatorPathThumbnailInputSchema } from '@lms/types';
import { z } from 'zod';
import { CreatorPathThumbnailError, CreatorPathThumbnailService } from './creator-path-thumbnail.service.js';

const requestSchema = creatorPathThumbnailInputSchema.extend({ pathId: z.string().uuid() });
const messages: Record<number, string> = {
  400: 'Kiểm tra tên lộ trình và thử lại.',
  403: 'Bạn không có quyền tạo ảnh bìa.',
  409: 'Yêu cầu tạo ảnh đã thay đổi. Hãy tải lại bản nháp.',
  410: 'Ảnh xem trước đã hết hạn. Hãy tạo ảnh mới.',
  429: 'Tạm hết lượt tạo ảnh. Bạn có thể tải ảnh lên hoặc thử lại sau.',
};

type InternalRequest = {
  body: unknown;
  headers: Record<string, string | string[] | undefined>;
  internalCaller?: string;
};

@Controller('internal/ai/creator-path-thumbnails')
@UseGuards(InternalGuard)
export class CreatorPathThumbnailController {
  constructor(private readonly thumbnails: CreatorPathThumbnailService) {}

  @Post('generate')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @InternalScopes('ai:creator-path-thumbnail:generate')
  async generate(@Req() request: InternalRequest) {
    const traceId = readTraceId(request.headers);
    try {
      if (request.internalCaller !== 'course-service') throw new CreatorPathThumbnailError(403);
      const parsed = requestSchema.safeParse(request.body);
      if (!parsed.success) throw new CreatorPathThumbnailError(400);
      const data = await this.thumbnails.generate(parsed.data, traceId);
      return { success: true, code: 200, message: 'Đã tạo ảnh bìa.', data, trace_id: traceId };
    } catch (error) {
      const status = error instanceof CreatorPathThumbnailError ? error.status : 503;
      throw new HttpException({
        success: false, code: status, data: null, trace_id: traceId,
        message: messages[status] ?? 'Chưa thể tạo ảnh bìa. Bạn có thể tải ảnh lên hoặc thử lại sau.',
      }, status);
    }
  }
}
