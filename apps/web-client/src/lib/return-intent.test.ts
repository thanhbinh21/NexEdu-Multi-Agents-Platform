import { describe, expect, it } from 'vitest';
import { loginDestination, normalizeReturnIntent, withNestedReturnIntent, withReturnIntent } from './return-intent';

describe('safe authentication return intent', () => {
  it('accepts only known relative destinations', () => {
    expect(normalizeReturnIntent('/courses/react-fundamentals')).toBe('/courses/react-fundamentals');
    expect(normalizeReturnIntent('/courses/react-fundamentals?returnTo=/dashboard?resume=goal')).toBe('/courses/react-fundamentals?returnTo=/dashboard?resume=goal');
    expect(normalizeReturnIntent('/learn/12345678-1234-1234-1234-123456789012')).toBe('/learn/12345678-1234-1234-1234-123456789012');
    expect(normalizeReturnIntent('/dashboard/orders')).toBe('/dashboard/orders');
    expect(normalizeReturnIntent('/community/new')).toBe('/community/new');
    expect(normalizeReturnIntent('/community/threads/thread-123?reply=1')).toBe('/community/threads/thread-123?reply=1');
    expect(normalizeReturnIntent('/profile')).toBe('/profile');
    expect(normalizeReturnIntent('/contribute')).toBe('/contribute');
    expect(normalizeReturnIntent('/technology?window=24h')).toBe('/technology?window=24h');
    expect(normalizeReturnIntent('/technology/react-query-v5')).toBe('/technology/react-query-v5');
    expect(normalizeReturnIntent('/learning-packs/foundation-pack')).toBe('/learning-packs/foundation-pack');
    expect(normalizeReturnIntent('/learn/unit/12345678-1234-1234-1234-123456789012?returnTo=%2Ftechnology')).toBe('/learn/unit/12345678-1234-1234-1234-123456789012?returnTo=%2Ftechnology');
    expect(normalizeReturnIntent('/learning-packs/GOAL_PUBLIC_WEB_API_FOUNDATION')).toBe('/learning-packs/GOAL_PUBLIC_WEB_API_FOUNDATION');
    const nestedCourse = withNestedReturnIntent('/courses/react-fundamentals', '/dashboard?resume=goal');
    const nestedLesson = withNestedReturnIntent('/learn/12345678-1234-1234-1234-123456789012/lesson/22345678-1234-1234-1234-123456789012', nestedCourse);
    const technologyList = withNestedReturnIntent('/technology?tab=latest', nestedCourse);
    const technologyDetail = withNestedReturnIntent('/technology/react-query-v5', technologyList);
    expect(normalizeReturnIntent(nestedLesson)).toBe(nestedLesson);
    expect(normalizeReturnIntent(technologyDetail)).toBe(technologyDetail);
    expect(new URL(technologyDetail, 'https://nexedu.invalid').searchParams.get('returnTo')).toBe(technologyList);
    expect(normalizeReturnIntent('/learn/unit/12345678-1234-1234-1234-123456789012?returnTo=%2F%2Fattacker.example')).toBeNull();
  });

  it('rejects external, protocol-relative, encoded traversal, and non-allowlisted paths', () => {
    expect(normalizeReturnIntent('https://attacker.example')).toBeNull();
    expect(normalizeReturnIntent('//attacker.example')).toBeNull();
    expect(normalizeReturnIntent('/courses/%2e%2e/admin')).toBeNull();
    expect(normalizeReturnIntent('/courses/react-fundamentals?returnTo=//attacker.example')).toBeNull();
    expect(normalizeReturnIntent('/courses/react-fundamentals?returnTo=https://attacker.example')).toBeNull();
    expect(normalizeReturnIntent('/learn/12345678-1234-1234-1234-123456789012/lesson/22345678-1234-1234-1234-123456789012?returnTo=%2F%2Fattacker.example')).toBeNull();
    expect(normalizeReturnIntent('/learn/12345678-1234-1234-1234-123456789012/lesson/unsafe.id')).toBeNull();
    expect(normalizeReturnIntent('/learn/12345678-1234-1234-1234-123456789012?returnTo=%2Fdashboard%3Fresume%3Dgoal%26returnTo%3Dhttps%253A%252F%252Fattacker.example')).toBeNull();
    expect(normalizeReturnIntent('/learning-packs/GOAL_PUBLIC_WEB_API_FOUNDATION?returnTo=%ZZ')).toBeNull();
  });

  it('encodes nested continuations while rejecting malformed destination routes', () => {
    const origin = '/community/threads/thread-123?reply=1';
    const course = withNestedReturnIntent('/courses/react-fundamentals', origin);
    const lesson = withNestedReturnIntent('/learn/12345678-1234-1234-1234-123456789012/lesson/22345678-1234-1234-1234-123456789012', course);
    const exactPack = withNestedReturnIntent('/learning-packs/foundation-pack?versionId=pack-v6-id', '/dashboard?resume=goal');
    const exactCourse = withNestedReturnIntent('/courses/react-fundamentals?resourceVersionId=course-v4-id', '/dashboard?resume=goal');
    const canonicalLesson = withNestedReturnIntent('/learn/12345678-1234-1234-1234-123456789012/lesson/nexedu-canonical-course-3-lesson-react-hooks-overview', '/dashboard?resume=goal');

    expect(normalizeReturnIntent(lesson)).toBe(lesson);
    expect(new URL(lesson, 'https://nexedu.invalid').searchParams.get('returnTo')).toBe(course);
    expect(normalizeReturnIntent(exactPack)).toBe(exactPack);
    expect(new URL(exactPack, 'https://nexedu.invalid').searchParams.get('versionId')).toBe('pack-v6-id');
    expect(new URL(exactPack, 'https://nexedu.invalid').searchParams.get('returnTo')).toBe('/dashboard?resume=goal');
    expect(normalizeReturnIntent(exactCourse)).toBe(exactCourse);
    expect(new URL(exactCourse, 'https://nexedu.invalid').searchParams.get('resourceVersionId')).toBe('course-v4-id');
    expect(new URL(exactCourse, 'https://nexedu.invalid').searchParams.get('returnTo')).toBe('/dashboard?resume=goal');
    expect(normalizeReturnIntent(canonicalLesson)).toBe(canonicalLesson);
    expect(new URL(canonicalLesson, 'https://nexedu.invalid').searchParams.get('returnTo')).toBe('/dashboard?resume=goal');
    expect(withNestedReturnIntent('/courses/%2e%2e/admin', origin)).toBe('/');
    expect(withNestedReturnIntent('/courses/react-fundamentals', 'https://attacker.example')).toBe('/courses/react-fundamentals');
  });

  it('preserves safe return context and uses the current role fallback for unsupported paths', () => {
    expect(loginDestination('ADMIN', '/learn/12345678-1234-1234-1234-123456789012')).toBe('/learn/12345678-1234-1234-1234-123456789012');
    expect(loginDestination('INSTRUCTOR', '/community/threads/thread-123?reply=1')).toBe('/community/threads/thread-123?reply=1');
    expect(loginDestination('STUDENT', '/profile')).toBe('/profile');
    expect(loginDestination('LEARNER', '/contribute')).toBe('/contribute');
    expect(loginDestination('INSTRUCTOR', 'https://attacker.example')).toBe('/dashboard');
    expect(loginDestination('CREATOR', 'https://attacker.example')).toBe('/creator/studio');
    expect(withReturnIntent('/login', '/learn/12345678-1234-1234-1234-123456789012')).toContain('returnTo=');
    expect(withReturnIntent('/register', '/contribute')).toBe('/register?returnTo=%2Fcontribute');
  });
});
