'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type { LessonProgressDto, MyCourseSummary, CourseProgressResponse } from './learning';

const LEARNING_PREFIX = process.env.LEARNING_PREFIX || process.env.NEXT_PUBLIC_LEARNING_PREFIX || '/learning';
const LEARNING_API_PREFIX = `${LEARNING_PREFIX}/api`;
const COURSE_PREFIX = process.env.COURSE_PREFIX || process.env.NEXT_PUBLIC_COURSE_PREFIX || '/course';

export interface CourseReviewDto {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
  author: string;
}

export interface CourseReviewStatsDto {
  averageRating: number;
  ratingCount: number;
  distribution: Array<{
    rating: number;
    count: number;
  }>;
}

export interface CourseReviewListDto {
  reviews: CourseReviewDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  stats: CourseReviewStatsDto;
}

export interface MyCourseReviewDto {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function enrollCourseAction(courseId: string): Promise<ApiResponse<null>> {
  try {
    const res = await callApi<null>(
      `${LEARNING_API_PREFIX}/courses/${courseId}/enroll`,
      {
        method: 'POST',
      },
      true // requireAuth
    );

    if (res.success) {
      revalidatePath(`/courses/${courseId}`);
      revalidatePath(`/learn/${courseId}`);
      revalidatePath(`/dashboard`);
      revalidateTag('courses', 'max');
    }
    return res;
  } catch (error) {
    return { success: false, code: 500, message: 'Loi he thong khi ghi danh', data: null, trace_id: '' };
  }
}

export async function getMyEnrollmentsAction(expectedUserId?: string): Promise<ApiResponse<MyCourseSummary[]>> {
  try {
    const res = await callApi<MyCourseSummary[]>(
      `${LEARNING_API_PREFIX}/my-enrollments`,
      { method: 'GET' },
      true,
      undefined,
      expectedUserId
    );
    return res;
  } catch (error) {
    return { success: false, code: 500, message: 'Loi khi lay danh sach khoa hoc cua toi', data: null, trace_id: '' };
  }
}

export async function getCourseProgressAction(courseId: string): Promise<ApiResponse<CourseProgressResponse>> {
  try {
    const res = await callApi<CourseProgressResponse>(
      `${LEARNING_API_PREFIX}/courses/${courseId}/progress`,
      { method: 'GET' },
      true
    );
    return res;
  } catch (error) {
    return { success: false, code: 500, message: 'Loi lay tien do khoa hoc', data: null, trace_id: '' };
  }
}

export async function updateLessonProgressAction(
  lessonId: string, 
  isCompleted: boolean, 
  lastWatched: number
): Promise<ApiResponse<LessonProgressDto>> {
  try {
    const res = await callApi<LessonProgressDto>(
      `${LEARNING_API_PREFIX}/lessons/${lessonId}/progress`,
      {
        method: 'POST',
        body: JSON.stringify({
          lastWatched: Math.max(0, Math.floor(lastWatched ?? 0)),
          isCompleted,
        }),
      },
      true
    );

    // Không revalidate path ở đây tránh giật frontend video
    return res;
  } catch (error) {
    return { success: false, code: 500, message: 'Loi cap nhat tien do bai hoc', data: null, trace_id: '' };
  }
}

export async function getCourseReviewsAction(
  courseId: string,
  params?: { page?: number; limit?: number; sortBy?: 'newest' | 'highest' | 'lowest'; search?: string; rating?: number },
): Promise<ApiResponse<CourseReviewListDto>> {
  try {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.sortBy) query.set('sortBy', params.sortBy);
    if (params?.search) query.set('search', params.search);
    if (params?.rating) query.set('rating', String(params.rating));

    const suffix = query.toString() ? `?${query.toString()}` : '';
    return callApi<CourseReviewListDto>(
      `${COURSE_PREFIX}/api/courses/${courseId}/reviews${suffix}`,
      { method: 'GET' },
    );
  } catch {
    return { success: false, code: 500, message: 'Loi lay danh gia khoa hoc', data: null, trace_id: '' };
  }
}

export async function getMyCourseReviewAction(
  courseId: string,
): Promise<ApiResponse<MyCourseReviewDto | null>> {
  try {
    return callApi<MyCourseReviewDto | null>(
      `${COURSE_PREFIX}/api/courses/${courseId}/reviews/me`,
      { method: 'GET' },
      true,
    );
  } catch {
    return { success: false, code: 500, message: 'Loi lay danh gia cua ban', data: null, trace_id: '' };
  }
}

export async function upsertCourseReviewAction(
  courseId: string,
  payload: { rating: number; comment?: string },
): Promise<ApiResponse<{ review: MyCourseReviewDto; stats: CourseReviewStatsDto }>> {
  try {
    const result = await callApi<{ review: MyCourseReviewDto; stats: CourseReviewStatsDto }>(
      `${COURSE_PREFIX}/api/courses/${courseId}/reviews`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true,
    );

    if (result.success) {
      revalidatePath(`/courses`);
      revalidatePath(`/learn/${courseId}`);
      revalidateTag('courses', 'max');
    }
    return result;
  } catch {
    return { success: false, code: 500, message: 'Loi luu danh gia khoa hoc', data: null, trace_id: '' };
  }
}
