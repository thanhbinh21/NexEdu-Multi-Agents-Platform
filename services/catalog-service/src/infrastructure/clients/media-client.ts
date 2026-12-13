import { ServiceUnavailableException } from '@nestjs/common';
import { internalHeaders } from '@lms/nestjs-common';
import { fetchWithTimeout } from '../../lib/http.js';
import { z } from 'zod';

const PLATFORM_SERVICE_URL = (process.env.PLATFORM_SERVICE_URL || 'http://localhost:3004').replace(/\/$/, '');
const INTERNAL_SERVICE_SECRET = process.env.INTERNAL_SERVICE_SECRET || '';

export interface InternalMediaReadiness {
  id: string;
  type: 'VIDEO' | 'IMAGE' | 'DOCUMENT';
  status: 'PENDING' | 'UPLOADED' | 'PROCESSED' | 'FAILED';
  courseId: string | null;
  lessonId: string | null;
  creatorPathId?: string | null;
  uploaderId: string;
  accessClass?: 'COURSE_CONTENT' | 'PUBLIC_CATALOG' | 'PRIVATE_DRAFT';
  url?: string | null;
  contentSha256?: string | null;
  thumbnailUrl?: string | null;
}

export async function fetchInternalMediaReadiness(mediaAssetIds: string[], traceId?: string) {
  if (mediaAssetIds.length === 0) return new Map<string, InternalMediaReadiness>();
  if (!INTERNAL_SERVICE_SECRET) {
    throw new ServiceUnavailableException('Media readiness cannot be verified');
  }

  try {
    const response = await fetchWithTimeout(`${PLATFORM_SERVICE_URL}/internal/media/media-assets/readiness`, {
      method: 'POST',
      headers: {
        ...internalHeaders('course-service', traceId),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ mediaAssetIds }),
    }, 5_000, { dependency: 'media', capability: 'readiness', operation: 'READ' });
    if (!response.ok) throw new Error(`Media service returned ${response.status}`);

    const payload = await response.json() as { success?: boolean; data?: unknown };
    const parsed = z.object({
      success: z.literal(true),
      data: z.array(z.object({
        id: z.string().uuid(),
        type: z.enum(['VIDEO', 'IMAGE', 'DOCUMENT']),
        status: z.enum(['PENDING', 'UPLOADED', 'PROCESSED', 'FAILED']),
        courseId: z.string().nullable(),
        lessonId: z.string().nullable(),
        creatorPathId: z.string().nullable().optional(),
        uploaderId: z.string(),
        accessClass: z.enum(['COURSE_CONTENT', 'PUBLIC_CATALOG', 'PRIVATE_DRAFT']).optional(),
        url: z.string().nullable().optional(),
        contentSha256: z.string().regex(/^[a-f0-9]{64}$/i).nullable().optional(),
        thumbnailUrl: z.string().url().nullable().optional(),
      })),
    }).safeParse(payload);
    if (!parsed.success) throw new Error('Invalid media readiness response');
    return new Map(parsed.data.data.map((asset) => [asset.id, asset as InternalMediaReadiness]));
  } catch {
    throw new ServiceUnavailableException('Media readiness cannot be verified');
  }
}
