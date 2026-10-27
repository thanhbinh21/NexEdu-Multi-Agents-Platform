import type { LearningPathCoverageStatus } from '@lms/types';
import { withNestedReturnIntent } from '../return-intent';

export function catalogPathHref(
  key: string,
  version: number,
  returnTo?: string | null,
  selection?: { mode: 'KNOWLEDGE' | 'INTERVIEW'; topicKey?: string; roleKey?: string; focus?: string; focusModuleKey?: string },
): string {
  const params = new URLSearchParams({ catalogVersion: String(version) });
  if (selection?.mode) params.set('mode', selection.mode);
  if (selection?.topicKey) params.set('topic', selection.topicKey);
  if (selection?.roleKey) params.set('role', selection.roleKey);
  if (selection?.focus) params.set('focus', selection.focus);
  if (selection?.focusModuleKey) params.set('focusModuleKey', selection.focusModuleKey);
  const path = `/learning-packs/${encodeURIComponent(key)}?${params.toString()}`;
  return withNestedReturnIntent(path, returnTo);
}

export function catalogUnitHref(unitId: string, returnTo?: string | null): string {
  return withNestedReturnIntent(`/learn/unit/${encodeURIComponent(unitId)}`, returnTo);
}

export function catalogContainsPinnedPack(path: import('@lms/types').LearningPathCatalogDto, packVersionId: string | null | undefined): boolean {
  return Boolean(packVersionId && path.version.sections.some(section => section.modules.some(module => module.references.some(reference => reference.packVersionId === packVersionId))));
}

export function matchesCatalogPlanContext(
  saved: {
    catalogKey: string;
    catalogVersion: number;
    catalogVersionId: string;
    mode: 'KNOWLEDGE' | 'INTERVIEW';
    topicKey?: string | null;
    roleKey?: string | null;
    focus?: string | null;
    focusModuleKey?: string | null;
  } | null | undefined,
  expected: {
    catalogKey: string;
    catalogVersion: number;
    catalogVersionId: string;
    mode: 'KNOWLEDGE' | 'INTERVIEW';
    topicKey?: string;
    roleKey?: string;
    focus?: string;
    focusModuleKey?: string;
  },
): boolean {
  return Boolean(saved
    && saved.catalogKey === expected.catalogKey
    && saved.catalogVersion === expected.catalogVersion
    && saved.catalogVersionId === expected.catalogVersionId
    && saved.mode === expected.mode
    && (saved.topicKey ?? undefined) === expected.topicKey
    && (saved.roleKey ?? undefined) === expected.roleKey
    && (saved.focus ?? undefined) === expected.focus
    && (saved.focusModuleKey ?? undefined) === expected.focusModuleKey);
}

export function learningPathCoverageLabel(status: LearningPathCoverageStatus, supported: number, total: number): string {
  if (status === 'SUPPORTED_LIVE') return `NEXEDU hỗ trợ trong phạm vi đã công bố (${supported}/${total} chủ đề kiến thức).`;
  if (status === 'PARTIAL') return `Có hỗ trợ một phần; phần còn lại là khám phá hoặc chưa có nội dung (${supported}/${total} chủ đề được hỗ trợ).`;
  if (status === 'EXPLORATION') return `Nội dung khám phá, chưa xác nhận hỗ trợ cho toàn lộ trình (${supported}/${total} chủ đề kiến thức).`;
  return 'Đang lên nội dung; chưa có phần học khả dụng.';
}

export function catalogCourseHref(slug: string | null, courseId: string, courseVersionId: string, returnTo?: string | null): string | null {
  const courseKey = slug || courseId;
  if (!/^[a-z0-9_-]{1,160}$/i.test(courseKey) || !/^[A-Za-z0-9:_-]{1,160}$/.test(courseVersionId)) return null;
  return withNestedReturnIntent(`/courses/${encodeURIComponent(courseKey)}?resourceVersionId=${encodeURIComponent(courseVersionId)}`, returnTo);
}

export function formatCatalogCoursePrice(access: 'FREE' | 'PAID' | 'UNKNOWN', price: number | null): string {
  if (access === 'FREE') return 'Miễn phí';
  if (access === 'PAID' && price !== null && Number.isFinite(price)) {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(price);
  }
  return 'Xem giá hiện tại tại trang khóa học';
}
