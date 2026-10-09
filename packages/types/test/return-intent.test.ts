import { describe, expect, it } from 'vitest';
import { loginDestination, normalizeReturnIntent } from '../src/return-intent.js';

describe('return intent policy', () => {
  it.each([
    '/',
    '/learning-packs?mode=INTERVIEW&role=java-backend&focus=testing',
    '/learning-packs?mode=INTERVIEW&role=java-backend&focus=Thi%E1%BA%BFt%20k%E1%BA%BF%20API%2Ftr%C3%A1nh%20retry',
    '/learning-packs/java-backend?catalogVersion=2&mode=INTERVIEW&role=java-backend',
    '/learning-packs/java-backend?catalogVersion=2&mode=KNOWLEDGE&topic=java&focusModuleKey=request-recovery',
    '/search?q=Java&mode=KNOWLEDGE&topic=java',
    '/search?q=HTTP&page=2&kind=UNIT',
    '/search?q=java&kind=PATH&technology=Java&level=BEGINNER&price=FREE&availability=SUPPORTED&prerequisite=HTTP&page=2',
    '/search?kind=&technology=&level=&price=&availability=&prerequisite=',
    '/learning-packs/GOAL_PUBLIC_WEB_API_FOUNDATION?versionId=foundation-v6&catalogVersion=3',
    '/learning-packs/java-backend?catalogVersion=3&returnTo=%2Fsearch%3Fkind%3DPATH%26technology%3DJava',
    '/learn/unit/123e4567-e89b-12d3-a456-426614174000?goalPlanId=goal-1&personalPathRevision=4&returnTo=%2Flearning-packs%2Fjava-backend%3FcatalogVersion%3D3%26focusModuleKey%3Drequest-recovery',
    '/learn/unit/123e4567-e89b-12d3-a456-426614174000?goalPlanId=goal-1&versionId=foundation-v6',
    '/courses/free-api?resourceVersionId=course-v3',
    '/dashboard/courses?tab=active',
    '/dashboard/support?courseId=course-1',
    '/dashboard/qa?ticketId=ticket-1',
    '/support?subject=Learning%20Path',
    '/profile?tab=security',
    '/profile?tab=security&oauthError=google_link_conflict',
    '/profile?tab=security&oauthStatus=google_linked',
    '/profile',
    '/courses/free-api?returnTo=%2Fprofile',
    '/community/threads/thread-123?reply=1',
    '/instructors/mai-phuong?returnTo=%2Fsearch%3Fq%3DHTTP',
    '/creator/apply',
    '/admin/instructor-requests',
    '/admin/instructor-requests/request_123',
  ])('preserves an allowed internal destination exactly: %s', (value) => {
    expect(normalizeReturnIntent(value)).toBe(value);
  });

  it.each([
    'https://evil.example/path',
    '/learning-packs?mode=MASTERY&role=java-backend',
    '/learning-packs?mode=INTERVIEW&role=javascript%3Aalert(1)',
    '/search?mode=INTERVIEW&focus=%00',
    '//evil.example/path',
    '/search%2Fadmin',
    '/learning-packs/%2F%2Fevil.example',
    '/learning-packs/java%5Cadvanced',
    '/search?q=%2e%2e',
    '/search?q=%00',
    '/search?q=HTTP#fragment',
    '/learning-packs/%47OAL_PUBLIC_WEB_API_FOUNDATION',
    '/learning-packs/../../admin',
    '/search?returnTo=%2Fsearch&returnTo=%2Fsupport',
    '/search?returnTo=https%3A%2F%2Fevil.example',
    '/search?returnTo=%2Fsearch%3FreturnTo%3D%252Fsearch%253FreturnTo%253D%25252Fsearch',
    '/admin',
    '/admin/users',
    '/profile?tab=admin',
    '/community/threads/thread-123?reply=2',
    '/search?kind=NEWS',
    '/search?level=EXPERT',
    '/search?price=COMPED',
    '/search?availability=INTERNAL',
    '/learning-packs/java-backend?catalogVersion=0',
    '/learning-packs/java-backend?focusModuleKey=not%20a%20module',
    '/learn/unit/123e4567-e89b-12d3-a456-426614174000?personalPathRevision=-1',
    '/profile?tab=security&oauthStatus=provider-secret',
    '/creator/apply?returnTo=https%3A%2F%2Fevil.example',
  ])('rejects unsafe or unsupported destinations: %s', (value) => {
    expect(normalizeReturnIntent(value)).toBeNull();
  });

  it('bounds free-text focus without weakening path or nested return validation', () => {
    expect(normalizeReturnIntent(`/learning-packs/java-backend?focus=${'a'.repeat(301)}`)).toBeNull();
    expect(normalizeReturnIntent('/learning-packs/java-backend?focus=%20%20')).toBeNull();
    expect(normalizeReturnIntent('/learning-packs/java-backend?focus=first&focus=second')).toBeNull();
    expect(normalizeReturnIntent('/search?focus=API%2Fdesign')).toBeNull();
    expect(normalizeReturnIntent('/learning-packs/java-backend?focus=API%2Fdesign&returnTo=%2F%2Fevil.example')).toBeNull();
    expect(normalizeReturnIntent('/learning-packs/%2e%2e/admin?focus=API%2Fdesign')).toBeNull();
  });
});

describe('role-aware login destination', () => {
  it('preserves supported Admin review context for Admin accounts', () => {
    expect(loginDestination('ADMIN', '/admin/instructor-requests/request_123')).toBe('/admin/instructor-requests/request_123');
  });

  it.each(['LEARNER', 'CREATOR', undefined])('does not send a non-Admin account to an Admin destination (%s)', (role) => {
    expect(loginDestination(role, '/admin/instructor-requests/request_123')).toBe(role === 'CREATOR' ? '/studio' : '/dashboard');
  });
});
