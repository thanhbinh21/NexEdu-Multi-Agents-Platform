import { ConflictException, GoneException, HttpException, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import { fetchBounded, internalHeaders } from '@lms/nestjs-common';
import {
  CREATOR_PATH_THUMBNAIL_MAX_RESPONSE_BYTES,
  creatorPathThumbnailImageSchema,
  type CreatorPathThumbnailImage,
  type CreatorPathThumbnailInput,
} from '@lms/types';

const unavailable = 'Chưa thể tạo ảnh bìa. Bạn có thể tải ảnh lên hoặc thử lại sau.';

export async function requestCreatorPathThumbnail(
  input: CreatorPathThumbnailInput & { pathId: string },
  traceId: string,
): Promise<CreatorPathThumbnailImage> {
  const baseUrl = (process.env.AI_SERVICE_URL?.trim() || 'http://localhost:3007').replace(/\/+$/u, '');
  let response: Response;
  try {
    response = await fetchBounded(`${baseUrl}/internal/ai/creator-path-thumbnails/generate`, {
      method: 'POST',
      headers: { ...internalHeaders('course-service', traceId), 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }, { deadlineAt: Date.now() + 30_000, maxResponseBytes: CREATOR_PATH_THUMBNAIL_MAX_RESPONSE_BYTES });
  } catch {
    throw new ServiceUnavailableException(unavailable);
  }

  if (response.status === 429) {
    throw new HttpException('Tạm hết lượt tạo ảnh. Bạn có thể tải ảnh lên hoặc thử lại sau.', 429);
  }
  if (response.status === 409) throw new ConflictException('Yêu cầu tạo ảnh đã thay đổi. Hãy tải lại bản nháp.');
  if (response.status === 410) throw new GoneException('Ảnh xem trước đã hết hạn. Hãy tạo ảnh mới.');
  if (response.status === 422) throw new UnprocessableEntityException(unavailable);
  if (!response.ok) throw new ServiceUnavailableException(unavailable);
  const envelope = await response.json().catch(() => null) as { success?: unknown; code?: unknown; data?: unknown } | null;
  const image = creatorPathThumbnailImageSchema.safeParse(envelope?.data);
  if (envelope?.success !== true || envelope.code !== 200 || !image.success) {
    throw new ServiceUnavailableException(unavailable);
  }
  return image.data;
}
