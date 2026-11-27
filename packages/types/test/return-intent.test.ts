import { describe, expect, it } from 'vitest';
import { loginDestination, normalizeReturnIntent, withNestedReturnIntent, withReturnIntent } from '../src/return-intent.js';

describe('return intent policy', () => {
  it.each([
    '/',
    '/knowledge?kind=UNIT&q=SQL&technology=PostgreSQL&language=en',
    '/knowledge?kind=UNIT&q=Java%2FSpring',
    '/search?q=CI%2FCD&kind=UNIT',
    '/knowledge/unit.sql',
    '/knowledge/unit.sql?returnTo=%2Fsearch%3Fq%3DSQL',
    '/dashboard/knowledge-paths?entryNodeId=unit.sql',
    '/dashboard/knowledge-paths/123e4567-e89b-12d3-a456-426614174000?unit=unit.sql',
    '/dashboard/knowledge-paths/123e4567-e89b-12d3-a456-426614174000/review?unit=unit.sql',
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
    '/courses/free-api?resourceVersionId=course-v3&resourceKey=resource-file-1',
    '/courses/free-api?resourceVersionId=course-v3&resourceKey=resource%2Ffile%20%E2%9C%93',
    '/courses/free-api/resources/course-version-v3?lessonId=lesson-v1',
    '/courses/free-api/resources/course-version-v3?sectionId=section-v1&returnTo=%2Fknowledge%2Funit.sql',
    '/courses/free-api/resources/course-version-v3?resourceKey=resource%2Ffile%20%E2%9C%93',
    '/learn/123e4567-e89b-12d3-a456-426614174000?creatorResourceKey=resource-file-1&creatorVersionId=course-v3',
    '/learn/123e4567-e89b-12d3-a456-426614174000?creatorResourceKey=resource%2Ffile%20%E2%9C%93&creatorVersionId=course-v3',
    '/dashboard/creator-paths?tab=active',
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
    '/creator/application',
    '/contribute',
    '/contribute/status',
    '/creator/status',
    '/creator/studio',
    '/creator/studio/qa',
    '/creator/studio/courses/create',
    '/creator/studio/courses/123e4567-e89b-12d3-a456-426614174000?step=3',
    '/creator-paths/lo-trinh-moi-73520590?view=sections',
    '/creator-paths/lo-trinh-moi-73520590?view=sections&entry=123e4567-e89b-12d3-a456-426614174000',
    '/creators/mai-phuong?returnTo=%2Fsearch%3Fq%3DHTTP',
    '/admin/creator-applications',
    '/admin/creator-applications/request_123',
    '/admin/instructor-requests',
    '/admin/roadmaps',
    '/admin/instructor-requests/request_123',
    '/admin/courses',
    '/admin/courses/submissions/123e4567-e89b-12d3-a456-426614174000',
    '/instructor/courses',
    '/instructor/courses/create',
    '/instructor/courses/123e4567-e89b-12d3-a456-426614174000?step=1',
    '/instructor/courses/123e4567-e89b-12d3-a456-426614174000?step=5',
  ])('preserves an allowed internal destination exactly: %s', (value) => {
    expect(normalizeReturnIntent(value)).toBe(value);
  });

  it('preserves the Creator application status page when returning from login', () => {
    expect(withReturnIntent('/login', '/contribute/status')).toBe('/login?returnTo=%2Fcontribute%2Fstatus');
    expect(withReturnIntent('/login', '/creator/status')).toBe('/login?returnTo=%2Fcreator%2Fstatus');
  });

  it.each([
    'https://evil.example/path',
    '/knowledge?kind=COURSE',
    '/knowledge/unit.sql?kind=UNIT',
    '/knowledge/unit.sql?returnTo=https%3A%2F%2Fevil.example',
    '/dashboard/knowledge-paths?entryNodeId=unit.sql&entryNodeId=unit.python',
    '/dashboard/knowledge-paths?entryNodeId=bad%2Fnode',
    '/dashboard/knowledge-paths?entryNodeId=',
    '/dashboard/knowledge-paths?unit=unit.sql',
    '/dashboard/knowledge-paths/admin/review',
    '/dashboard/knowledge-paths/123e4567-e89b-12d3-a456-426614174000?entryNodeId=unit.sql',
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
    '/admin/courses/submissions/not-a-uuid',
    '/instructor/courses/123e4567-e89b-12d3-a456-426614174000',
    '/instructor/courses/123e4567-e89b-12d3-a456-426614174000?step=0',
    '/instructor/courses/123e4567-e89b-12d3-a456-426614174000?step=6',
    '/instructor/courses/123e4567-e89b-12d3-a456-426614174000?step=2&step=3',
    '/profile?tab=admin',
    '/creator-paths/lo-trinh-moi-73520590?view=invalid',
    '/creator-paths/lo-trinh-moi-73520590?pathId=not-a-uuid',
    '/creator-paths/lo-trinh-moi-73520590?revision=-1',
    '/creator-paths/lo-trinh-moi-73520590?revision=9007199254740992',
    '/community/threads/thread-123?reply=2',
    '/search?kind=NEWS',
    '/search?level=EXPERT',
    '/search?price=COMPED',
    '/search?availability=INTERNAL',
    '/learning-packs/java-backend?catalogVersion=0',
    '/learning-packs/java-backend?focusModuleKey=not%20a%20module',
    '/learn/unit/123e4567-e89b-12d3-a456-426614174000?personalPathRevision=-1',
    '/profile?tab=security&oauthStatus=provider-secret',
    '/creator-paths/lo-trinh-moi-73520590?entry=bad%2Fentry',
    '/creator-paths/lo-trinh-moi-73520590?entry=not%20valid',
    '/creator-paths/lo-trinh-moi-73520590?entry=',
    '/creator/apply?returnTo=https%3A%2F%2Fevil.example',
    '/courses/free-api?resourceVersionId=course-v3&resourceKey=%20',
    '/courses/free-api/resources/course-version-v3',
    '/courses/free-api/resources/course-version-v3?lessonId=lesson-v1&sectionId=section-v1',
    '/courses/free-api/resources/course-version-v3?lessonId=lesson-v1&lessonId=lesson-v2',
    '/courses/free-api/resources/course-version-v3?resourceKey=%20',
    '/courses/free-api/resources/course-version-v3?sectionId=bad%2Fselector',
    '/courses/free-api/resources/%2F%2Fevil?lessonId=lesson-v1',
    '/learn/123e4567-e89b-12d3-a456-426614174000?creatorResourceKey=resource-file-1&creatorVersionId=bad%2Fversion',
    '/learn/123e4567-e89b-12d3-a456-426614174000?creatorPathId=not-a-uuid',
    '/learn/123e4567-e89b-12d3-a456-426614174000?creatorPathRevision=-1',
    '/learn/123e4567-e89b-12d3-a456-426614174000?creatorVersionId=course-v3&extra=unexpected',
  ])('rejects unsafe or unsupported destinations: %s', (value) => {
    expect(normalizeReturnIntent(value)).toBeNull();
  });

  it('preserves exact Creator resource context when adding a validated return target', () => {
    const learnHref = withNestedReturnIntent(
      '/learn/123e4567-e89b-12d3-a456-426614174000?creatorResourceKey=resource-file-1&creatorVersionId=course-v3',
      '/learning-packs',
    );
    const learnUrl = new URL(learnHref, 'https://nexedu.test');
    expect(learnUrl.pathname).toBe('/learn/123e4567-e89b-12d3-a456-426614174000');
    expect(learnUrl.searchParams.get('creatorResourceKey')).toBe('resource-file-1');
    expect(learnUrl.searchParams.get('creatorVersionId')).toBe('course-v3');
    expect(learnUrl.searchParams.get('returnTo')).toBe('/learning-packs');

    const courseHref = withNestedReturnIntent(
      '/courses/free-api?resourceVersionId=course-v3&resourceKey=resource-file-1',
      '/learning-packs',
    );
    const courseUrl = new URL(courseHref, 'https://nexedu.test');
    expect(courseUrl.pathname).toBe('/courses/free-api');
    expect(courseUrl.searchParams.get('resourceVersionId')).toBe('course-v3');
    expect(courseUrl.searchParams.get('resourceKey')).toBe('resource-file-1');
    expect(courseUrl.searchParams.get('returnTo')).toBe('/learning-packs');
  });

  it('preserves Creator Path reader view through a nested lesson return target', () => {
    const learnHref = withNestedReturnIntent(
      '/learn/123e4567-e89b-12d3-a456-426614174000/lesson/lesson-1?creatorVersionId=course-v3',
      '/creator-paths/lo-trinh-moi-73520590?view=sections',
    );
    const learnUrl = new URL(learnHref, 'https://nexedu.test');
    expect(learnUrl.searchParams.get('creatorVersionId')).toBe('course-v3');
    expect(learnUrl.searchParams.get('returnTo')).toBe('/creator-paths/lo-trinh-moi-73520590?view=sections');
  });

  it('preserves the selected Creator Path node through a nested lesson return target', () => {
    const destination = '/creator-paths/lo-trinh-moi-73520590?view=sections&entry=123e4567-e89b-12d3-a456-426614174000';
    const learnHref = withNestedReturnIntent(
      '/learn/123e4567-e89b-12d3-a456-426614174000/lesson/lesson-1?creatorVersionId=course-v3',
      destination,
    );
    expect(normalizeReturnIntent(learnHref)).toBe(learnHref);
    expect(new URL(learnHref, 'https://nexedu.test').searchParams.get('returnTo')).toBe(destination);
  });

  it('preserves a pinned Creator Path enrollment and revision through the reader return target', () => {
    const destination = '/creator-paths/lo-trinh-moi-73520590?view=sections&entry=entry-1&pathId=123e4567-e89b-42d3-a456-426614174000&revision=7';
    const learnHref = withNestedReturnIntent(
      '/learn/123e4567-e89b-42d3-a456-426614174000/lesson/lesson-1?creatorVersionId=course-v3&creatorPathId=123e4567-e89b-42d3-a456-426614174000&creatorPathRevision=7',
      destination,
    );

    expect(normalizeReturnIntent(learnHref)).toBe(learnHref);
    expect(normalizeReturnIntent(destination)).toBe(destination);
    expect(new URL(learnHref, 'https://nexedu.test').searchParams.get('returnTo')).toBe(destination);
  });

  it('bounds free-text focus without weakening path or nested return validation', () => {
    expect(normalizeReturnIntent(`/learning-packs/java-backend?focus=${'a'.repeat(301)}`)).toBeNull();
    expect(normalizeReturnIntent('/learning-packs/java-backend?focus=%20%20')).toBeNull();
    expect(normalizeReturnIntent('/learning-packs/java-backend?focus=first&focus=second')).toBeNull();
    expect(normalizeReturnIntent('/search?focus=API%2Fdesign')).toBeNull();
    expect(normalizeReturnIntent('/learning-packs/java-backend?focus=API%2Fdesign&returnTo=%2F%2Fevil.example')).toBeNull();
    expect(normalizeReturnIntent('/learning-packs/%2e%2e/admin?focus=API%2Fdesign')).toBeNull();
    expect(normalizeReturnIntent(`/courses/free-api?resourceKey=${'a'.repeat(121)}`)).toBeNull();
  });
});

describe('role-aware login destination', () => {
  it('preserves supported Admin review context for Admin accounts', () => {
    expect(loginDestination('ADMIN', '/admin/instructor-requests/request_123')).toBe('/admin/instructor-requests/request_123');
    expect(loginDestination('ADMIN', '/admin/roadmaps')).toBe('/admin/roadmaps');
    expect(loginDestination('ADMIN', '/admin/courses')).toBe('/admin/courses');
    expect(loginDestination('ADMIN', '/admin/courses/submissions/123e4567-e89b-12d3-a456-426614174000')).toBe('/admin/courses/submissions/123e4567-e89b-12d3-a456-426614174000');
    expect(loginDestination('ADMIN', '/admin/users?tab=roles')).toBe('/admin/users?tab=roles');
  });

  it.each(['LEARNER', 'CREATOR', undefined])('does not send a non-Admin account to an Admin destination (%s)', (role) => {
    expect(loginDestination(role, '/admin/instructor-requests/request_123')).toBe(role === 'CREATOR' ? '/creator/studio' : '/dashboard');
    expect(loginDestination(role, '/admin/roadmaps')).toBe(role === 'CREATOR' ? '/creator/studio' : '/dashboard');
    expect(loginDestination(role, '/admin/courses')).toBe(role === 'CREATOR' ? '/creator/studio' : '/dashboard');
  });

  it.each(['LEARNER', undefined])('does not send a Student account to an Instructor continuation (%s)', (role) => {
    expect(loginDestination(role, '/instructor/courses/create')).toBe('/dashboard');
    expect(loginDestination(role, '/instructor/courses/123e4567-e89b-12d3-a456-426614174000?step=3')).toBe('/dashboard');
    expect(loginDestination(role, '/creator/studio/courses/create')).toBe('/dashboard');
  });

  it('preserves canonical Creator continuations and old bookmarked URLs', () => {
    expect(loginDestination('CREATOR', '/creator/studio/courses/create')).toBe('/creator/studio/courses/create');
    expect(loginDestination('CREATOR', '/creator/studio/courses/123e4567-e89b-12d3-a456-426614174000?step=3'))
      .toBe('/creator/studio/courses/123e4567-e89b-12d3-a456-426614174000?step=3');
    expect(loginDestination('CREATOR', '/instructor/courses/create')).toBe('/instructor/courses/create');
  });

  it('sends an approved Creator past application forms into Creator Studio', () => {
    expect(loginDestination('CREATOR', '/contribute')).toBe('/creator/studio');
    expect(loginDestination('CREATOR', '/contribute/status')).toBe('/creator/studio');
  });

  it('does not treat Instructor as a canonical role', () => {
    expect(loginDestination('INSTRUCTOR', '/creator/studio/courses/create')).toBe('/dashboard');
  });

  it('sends a Creator login straight to Creator Studio', () => {
    expect(loginDestination('CREATOR', null)).toBe('/creator/studio');
    expect(loginDestination('INSTRUCTOR', null)).toBe('/dashboard');
    expect(loginDestination('LEARNER', null)).toBe('/dashboard');
  });
});
it('preserves stable roadmap and item continuation', () => {
  expect(normalizeReturnIntent('/roadmaps/java')).toBe('/roadmaps/java');
  expect(normalizeReturnIntent('/roadmaps/java/items/item.sql')).toBe('/roadmaps/java/items/item.sql');
});
