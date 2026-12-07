import { describe, expect, it } from 'vitest';
import {
  buildMonthBuckets,
  buildDemoRefundTimeline,
  buildMonthlyDemoEvents,
  buildMonthlyDemoOrders,
  buildFinanceExpansionOrders,
  payoutEligibleDemoCourses,
  fingerprintFinanceAssignments,
  fingerprintExistingEnrollments,
  buildDemoSkillSupportKeys,
  assertDemoUniqueKeyRows,
  assertExistingEnrollmentOwnership,
  classifyF05Rows,
  isTechnicalDemoUser,
  naturalDemoUserName,
  buildNaturalDemoNameAssignments,
  buildPersonalRoadmapTitleAssignments,
  isTechnicalDemoProfile,
  isTechnicalDemoPersonalRoadmap,
  naturalDemoPersonalRoadmapTitle,
  isTechnicalDemoCourse,
  naturalDemoCourseTitle,
  isTechnicalDemoInstructorRequest,
  isResidualSkillSupportFixture,
  resolveInstructorRequestDisplayName,
  buildDisplayCandidateManifest,
  fingerprintDisplayCandidates,
  readGlobalDisplayCandidates,
  assertAiAccountingUnchanged,
  assertF01Earnings,
  assertPersistedSkillSupportStatuses,
  assertF01SyntheticNotifications,
  assertF01SyntheticPayoutArtifacts,
  F01_EARNING_IDS,
  DEMO_SKILL_SUPPORT_STATUSES,
  fingerprintAiAccounting,
  isF05FixtureRequest,
  parseRunOptions,
  requiredCoverage,
} from '../../scripts/seed/admin-demo-refinement.mjs';
import { resolveHoldHours, verifyExistingCohort } from '../../scripts/development/finance-demo-expansion.mjs';

describe('admin demo refinement runner', () => {
  it('finds technical display names without changing protected admin identities', () => {
    const creator = { id: 'nexedu-scenario-1234abcd', name: 'Creator regression 1234abcd', role: 'CREATOR', username: null };
    expect(isTechnicalDemoUser(creator)).toBe(true);
    expect(isTechnicalDemoUser({ ...creator, username: 'binhdev' })).toBe(false);
    expect(isTechnicalDemoUser({ ...creator, role: 'ADMIN' })).toBe(false);
    expect(isTechnicalDemoUser({ id: 'learner-1', username: 'binhcodeiuh', name: 'binh iuh', role: 'LEARNER' })).toBe(true);
    expect(isTechnicalDemoUser({ id: 'learner-2', username: 'binhvibe04', name: 'Vibe Binh', role: 'LEARNER' })).toBe(true);
    expect(naturalDemoUserName(creator)).toBe(naturalDemoUserName(creator));
    expect(naturalDemoUserName(creator)).not.toMatch(/Creator|regression|1234abcd/i);
    expect(isTechnicalDemoUser({ ...creator, id: 'other-account' })).toBe(true);
    expect(isTechnicalDemoProfile({ instructor_id: creator.id, display_name: 'Creator regression 1234abcd' })).toBe(true);
    expect(isTechnicalDemoProfile({ instructor_id: creator.id, display_name: 'Nguyễn Minh Khang' })).toBe(false);

    const roadmap = { id: 'roadmap-a', title: 'Roadmap — Frontend Developer — CV — 05/12/2026' };
    expect(isTechnicalDemoPersonalRoadmap(roadmap)).toBe(true);
    expect(naturalDemoPersonalRoadmapTitle(roadmap)).toBe('Lộ trình Frontend Developer từ hồ sơ năng lực');
    expect(isTechnicalDemoPersonalRoadmap({ ...roadmap, title: 'Frontend Developer learning plan' })).toBe(false);
    expect(isTechnicalDemoPersonalRoadmap({ title: 'CV + JD — Career owner API fixture' })).toBe(true);
    expect(isTechnicalDemoPersonalRoadmap({ title: 'Unsupported information development fixture' })).toBe(true);
    expect(naturalDemoPersonalRoadmapTitle({ title: 'CV + JD — Career owner API fixture' })).toBe('Định hướng nghề nghiệp từ hồ sơ và mô tả công việc');
    expect(naturalDemoPersonalRoadmapTitle({ title: 'Career development integration 1234abcd' })).not.toMatch(/integration|1234abcd/i);

    const course = { id: 'course-a', status: 'ARCHIVED', instructor_id: 'nexedu-scenario-1234abcd', title: 'Creator regression 1234abcd TypeScript' };
    expect(isTechnicalDemoCourse(course)).toBe(true);
    expect(naturalDemoCourseTitle(course.title)).toBe('Thực hành TypeScript cho ứng dụng web');
    expect(isTechnicalDemoCourse({ ...course, status: 'PUBLISHED' })).toBe(false);
  });

  it('assigns unique stable Vietnamese display names around retained names and collisions', () => {
    const candidates = {
      users: [
        { id: 'creator-a', username: null, name: 'Creator regression 1234abcd', role: 'CREATOR', status: 'ACTIVE' },
        { id: 'creator-b', username: null, name: 'Creator regression 1234abcd', role: 'CREATOR', status: 'ACTIVE' },
        { id: 'learner-c', username: null, name: 'Career owner API fixture', role: 'LEARNER', status: 'ACTIVE' },
      ],
      creatorProfiles: [{ instructor_id: 'creator-a', display_name: 'Creator regression 1234abcd' }],
      reservedDisplayNames: ['Nguyễn Thanh Bình'],
    };
    const assignments = buildNaturalDemoNameAssignments(candidates as never);
    const reversed = buildNaturalDemoNameAssignments({ ...candidates, users: [...candidates.users].reverse() } as never);

    expect(new Set([...assignments.values()]).size).toBe(3);
    expect([...assignments.values()]).not.toContain('Nguyễn Thanh Bình');
    expect(assignments).toEqual(reversed);
    expect(assignments.get('creator-a')).toBe(assignments.get('creator-a'));
  });

  it('assigns distinct stable roadmap titles per owner without reusing retained titles', () => {
    const candidates = {
      personalRoadmaps: [
        { id: 'plan-a', owner_id: 'learner-a', title: 'Development relink context', status: 'ACTIVE' },
        { id: 'plan-b', owner_id: 'learner-a', title: 'Development relink context 12345678', status: 'ACTIVE' },
        { id: 'plan-c', owner_id: 'learner-a', title: 'R4 development 12345678-1234-1234-1234-123456789012', status: 'ACTIVE' },
      ],
      reservedRoadmapTitles: [{ owner_id: 'learner-a', title: 'Lộ trình phát triển kỹ năng phần mềm' }],
    };
    const assignments = buildPersonalRoadmapTitleAssignments(candidates as never);
    const reversed = buildPersonalRoadmapTitleAssignments({ ...candidates,
      personalRoadmaps: [...candidates.personalRoadmaps].reverse() } as never);

    expect(new Set(assignments.values()).size).toBe(3);
    expect([...assignments.values()]).not.toContain('Lộ trình phát triển kỹ năng phần mềm');
    expect(assignments).toEqual(reversed);
  });

  it('builds a varied, linked 24-order calendar cohort without future activity or payout settlement claims', () => {
    const now = new Date('2026-12-06T05:00:00.000Z');
    const learners = ['learner-a', 'learner-b', 'learner-c', 'learner-d'];
    const courses = Array.from({ length: 30 }, (_, index) => ({ id: `course-${index}`, title: `Course ${index}`,
      instructorId: `creator-${index % 7}`, versionId: `version-${index}`, price: '199000.00' }));
    const rows = buildFinanceExpansionOrders(now, learners, courses,
      { revenueSharePct: 0.7, platformFeePct: 0.3, id: 'policy-1', version: 'v1' }, []);
    expect(rows).toHaveLength(24);
    expect(new Set(rows.map(row => row.userId)).size).toBeGreaterThan(1);
    expect(new Set(rows.map(row => row.instructorId)).size).toBeGreaterThan(1);
    expect(new Set(rows.map(row => row.courseId)).size).toBeGreaterThan(1);
    expect(new Set(rows.map(row => row.orderId)).size).toBe(24);
    expect(rows.every(row => row.occurredAt <= now && row.paymentCode.startsWith('DEV-DEMO-'))).toBe(true);
    expect(rows.filter(row => row.status === 'PENDING')).toHaveLength(1);
    expect(rows.filter(row => row.status === 'REFUNDED').every(row => row.earningStatus === 'REFUNDED')).toBe(true);
    expect(rows.some(row => row.earningStatus === 'AVAILABLE')).toBe(true);
  });

  it('finds technical Learner and Creator identities across roles and IDs, and selects complete Course rows', async () => {
    const calls: Array<{ owner: string; sql: string }> = [];
    const clients = new Map([
      ['auth', { query: async (sql: string) => {
        calls.push({ owner: 'auth', sql });
        if (sql.includes('FROM instructor_requests')) {
          return { rows: [
            { id: 'req-tech', user_id: 'nexedu-scenario-creator', full_name: 'Creator regression 1234abcd', user_name: 'Vũ Quang Minh' },
            { id: 'req-clean', user_id: 'useful-admin', full_name: 'Nguyễn Thanh Bình', user_name: 'Nguyễn Thanh Bình' },
          ] };
        }
        return { rows: [
          { id: 'nexedu-scenario-creator', username: null, name: 'Creator regression 1234abcd', role: 'CREATOR', status: 'SUSPENDED' },
          { id: 'career-review-learner', username: null, name: 'Career review screenshot fixture', role: 'LEARNER', status: 'ACTIVE' },
          { id: 'legacy-career-learner', username: 'career-user', name: 'Career owner API fixture', role: 'LEARNER', status: 'ACTIVE' },
          { id: 'career-clone-student', username: null, name: 'Career clone isolation fixture', role: 'STUDENT', status: 'SUSPENDED' },
          { id: 'legacy-learner-1', username: 'binhcodeiuh', name: 'binh iuh', role: 'LEARNER', status: 'ACTIVE' },
          { id: 'legacy-learner-2', username: 'binhvibe04', name: 'Vibe Binh', role: 'LEARNER', status: 'ACTIVE' },
          { id: 'useful-admin', username: 'binhdev', name: 'Nguyễn Thanh Bình', role: 'ADMIN', status: 'ACTIVE' },
        ] };
      } }],
      ['course', { query: async (sql: string) => {
        calls.push({ owner: 'course', sql });
        if (sql.includes('FROM courses')) return { rows: [{ id: 'archived-course', title: 'Creator regression 1234abcd SQL', status: 'ARCHIVED', instructor_id: 'nexedu-scenario-creator' }] };
        if (sql.includes('FROM creator_learning_paths')) return { rows: [] };
        if (sql.includes('FROM instructor_profiles')) return { rows: [] };
        throw new Error(`Unexpected Catalog query: ${sql}`);
      } }],
      ['learning', { query: async (sql: string) => {
        calls.push({ owner: 'learning', sql });
        return { rows: [
          { id: 'roadmap-career', title: 'CV + JD — Career owner API fixture', status: 'ACTIVE' },
          { id: 'roadmap-date', title: 'Roadmap — Frontend Developer — CV — 05/12/2026 (1)', status: 'ACTIVE' },
          { id: 'roadmap-unsupported', title: 'Unsupported information development fixture', status: 'ARCHIVED' },
        ] };
      } }],
    ]);

    const candidates = await readGlobalDisplayCandidates(clients as never);

    expect(candidates.users.map(user => user.id)).toEqual([
      'nexedu-scenario-creator', 'career-review-learner', 'legacy-career-learner', 'career-clone-student',
      'legacy-learner-1', 'legacy-learner-2',
    ]);
    expect(candidates.courses.map(course => course.id)).toEqual(['archived-course']);
    expect(candidates.personalRoadmaps.map(roadmap => roadmap.id)).toEqual(['roadmap-career', 'roadmap-date', 'roadmap-unsupported']);
    expect(candidates.instructorRequests.map(req => req.id)).toEqual(['req-tech']);
    expect(buildDisplayCandidateManifest(candidates).some(entry => entry.owner === 'auth' && entry.field === 'instructor_requests.full_name' && entry.id === 'req-tech')).toBe(true);
    expect(fingerprintDisplayCandidates({ ...candidates, instructorRequests: [] }))
      .not.toBe(fingerprintDisplayCandidates(candidates));
    const authQuery = calls.find(call => call.owner === 'auth')!.sql;
    expect(authQuery).not.toMatch(/role::text\s+NOT IN|id LIKE 'nexedu-scenario-/i);
    expect(calls.find(call => call.owner === 'course' && call.sql.includes('FROM courses'))!.sql)
      .toMatch(/SELECT\s+c?\.?id,\s*c?\.?title,\s*c?\.status,\s*c?\.instructor_id/i);
    expect(calls.find(call => call.owner === 'learning')!.sql).toMatch(
      /SELECT id, owner_id, title, status, revision FROM personal_roadmaps ORDER BY id/i,
    );
  });

  it('keeps the refund event, order and entitlement revocation sequence coherent', () => {
    const paidAt = new Date('2026-03-15T03:00:00.000Z');
    const timeline = buildDemoRefundTimeline(paidAt);
    expect(timeline.requestedAt.getTime()).toBe(paidAt.getTime() + 3_600_000);
    expect(timeline.executionPendingAt.getTime()).toBe(paidAt.getTime() + 7_200_000);
    expect(timeline.confirmedAt.getTime()).toBe(paidAt.getTime() + 10_800_000);
    expect(() => buildDemoRefundTimeline(new Date(Number.NaN))).toThrow(/valid synthetic payment/i);
  });

  it('defaults to a read-only dry run and rejects conflicting modes', () => {
    expect(parseRunOptions([])).toEqual({ apply: false });
    expect(parseRunOptions(['--apply'])).toEqual({ apply: true });
    expect(parseRunOptions(['--display-only'])).toEqual({ apply: false, displayOnly: true });
    expect(parseRunOptions(['--display-only', '--apply'])).toEqual({ apply: true, displayOnly: true });
    expect(parseRunOptions(['--cleanup-skill-fixtures'])).toEqual({ apply: false, cleanupSkillFixtures: true });
    expect(parseRunOptions(['--cleanup-skill-fixtures', '--apply'])).toEqual({ apply: true, cleanupSkillFixtures: true });
    expect(() => parseRunOptions(['--display-only', '--dry-run'])).toThrow(/already defaults/i);
    expect(() => parseRunOptions(['--display-only', '--cleanup-skill-fixtures'])).toThrow(/choose either/i);
    expect(() => parseRunOptions(['--apply', '--dry-run'])).toThrow(/choose|conflict/i);
    expect(() => parseRunOptions(['--drop-all'])).toThrow(/unsupported/i);
  });

  it('prints a bounded 12 month window with no future bucket', () => {
    const now = new Date('2026-12-06T00:00:00.000Z');
    const months = buildMonthBuckets(now);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2026-01');
    expect(months.at(-1)).toBe('2026-12');
    expect(new Date(`${months.at(-1)}-01T00:00:00.000Z`).getTime()).toBeLessThanOrEqual(now.getTime());
    expect(requiredCoverage).toEqual(expect.arrayContaining([
      'auth', 'catalog', 'learning', 'payment', 'platform', 'operations', 'ai-preservation',
    ]));
    expect(DEMO_SKILL_SUPPORT_STATUSES).toEqual(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']);
    expect(() => assertPersistedSkillSupportStatuses("CHECK ((status = ANY (ARRAY['OPEN'::text, 'IN_PROGRESS'::text, 'RESOLVED'::text, 'CLOSED'::text])))")).not.toThrow();
    expect(() => assertPersistedSkillSupportStatuses("CHECK ((status = ANY (ARRAY['OPEN'::text, 'RESOLVED'::text, 'CLOSED'::text])))"))
      .toThrow(/persisted status constraint/i);
  });

  it('creates stable 12 month learning events with safe ICT timestamps', () => {
    const now = new Date('2026-12-06T02:00:00.000Z');
    const events = buildMonthlyDemoEvents(now, ['learner-a', 'learner-b']);
    expect(events).toHaveLength(12);
    expect(events[0]).toMatchObject({ month: '2026-01', userId: 'learner-a', eventId: 'admin-demo-v1-journey-2026-01' });
    expect(events[1]?.userId).toBe('learner-b');
    expect(events.at(-1)?.occurredAt.getTime()).toBeLessThan(now.getTime());
    expect(events.every(event => event.metadata.demo)).toBe(true);
    expect(buildMonthlyDemoEvents(now, ['learner-a', 'learner-b'])).toEqual(events);
    expect(() => buildMonthlyDemoEvents(now, [])).toThrow(/demo Learner/i);
  });

  it('creates linked synthetic order and payout lifecycles for demo Courses', () => {
    const now = new Date('2026-12-06T02:00:00.000Z');
    const learners = ['learner-a', 'learner-b', 'learner-c', 'learner-d'];
    const courses = ['a', 'b', 'c', 'd'].map(id => ({
      id: `course-${id}`, versionId: `version-${id}`, title: `Course ${id}`, instructorId: `creator-${id}`, price: '149000.00',
    }));
    const orders = buildMonthlyDemoOrders(now, learners, courses);
    expect(orders).toHaveLength(12);
    expect(Object.groupBy(orders, order => order.status)).toMatchObject({
      COMPLETED: expect.any(Array), REFUNDED: expect.any(Array), EXPIRED: expect.any(Array), PENDING: expect.any(Array),
    });
    expect(orders.filter(order => order.status === 'COMPLETED')).toHaveLength(7);
    expect(orders.filter(order => order.status === 'REFUNDED')).toHaveLength(2);
    expect(orders.filter(order => order.status === 'EXPIRED')).toHaveLength(2);
    expect(orders.filter(order => order.status === 'PENDING')).toHaveLength(1);
    expect(orders.at(-1)).toMatchObject({
      status: 'PENDING', paymentCode: 'DEV-DEMO-ADMIN-2026-12',
      courseId: expect.any(String), courseVersionId: expect.any(String), providerTransactionId: null, paidAt: null,
    });
    expect(orders.every(order => order.paymentCode.startsWith('DEV-DEMO-'))).toBe(true);
    expect(orders.every(order => Number(order.amount) === Number(order.platformFee) + Number(order.netAmount))).toBe(true);
    expect(orders.filter(order => order.payoutStatus).map(order => order.payoutStatus))
      .toEqual(['PENDING', 'APPROVED', 'REJECTED']);
    expect(orders[4]).toMatchObject({ status: 'COMPLETED', earningStatus: 'AVAILABLE', payoutStatus: null });
    expect(orders.every(order => order.providerTransactionId === null)).toBe(true);
    expect(orders.at(-1)!.expiresAt.getTime()).toBeGreaterThan(now.getTime());
    expect(orders.slice(0, 11).every(order => order.expiresAt.getTime() < now.getTime())).toBe(true);
    const entitlements = orders.filter(order => ['COMPLETED', 'REFUNDED'].includes(order.status));
    expect(new Set(entitlements.map(order => `${order.userId}:${order.courseId}`)).size).toBe(entitlements.length);
    const openPayouts = orders.filter(order => ['PENDING', 'APPROVED'].includes(order.payoutStatus));
    expect(new Set(openPayouts.map(order => order.instructorId)).size).toBe(openPayouts.length);
    expect(fingerprintFinanceAssignments(orders)).toMatch(/^[a-f0-9]{64}$/);
    const reserved = buildMonthlyDemoOrders(now, learners, courses, undefined, ['creator-a']);
    expect(reserved.filter(order => ['PENDING', 'APPROVED'].includes(order.payoutStatus))
      .every(order => order.instructorId !== 'creator-a')).toBe(true);
    const existingPair = { user_id: 'learner-a', course_id: 'course-a', order_id: 'real-order' };
    const withoutConflict = buildMonthlyDemoOrders(now, learners, courses, undefined, [], [existingPair]);
    expect(withoutConflict[0]?.courseId).not.toBe('course-a');
    const idempotentPair = { ...existingPair, order_id: 'admin-demo-v1-order-2026-01' };
    const sameSeedPair = buildMonthlyDemoOrders(now, learners, courses, undefined, [], [idempotentPair]);
    expect(sameSeedPair[0]?.courseId).toBe('course-a');
    expect(fingerprintExistingEnrollments([existingPair])).toMatch(/^[a-f0-9]{64}$/);
    const monthlyEvents = buildMonthlyDemoEvents(now, learners);
    const skillKeys = buildDemoSkillSupportKeys(monthlyEvents);
    expect(() => assertExistingEnrollmentOwnership([], monthlyEvents)).not.toThrow();
    expect(() => assertExistingEnrollmentOwnership([
      { user_id: 'other-learner', course_id: 'course-a', order_id: 'admin-demo-v1-order-2026-01' },
    ], monthlyEvents)).toThrow(/different Learner enrollment/i);
    expect(() => assertDemoUniqueKeyRows({ orders: [], payouts: [], skills: [] }, orders, skillKeys)).not.toThrow();
    expect(() => assertDemoUniqueKeyRows({ orders: [{ id: orders[0]!.orderId, payment_code: 'collision' }], payouts: [], skills: [] }, orders, skillKeys))
      .toThrow(/payment_code conflicts/i);
    expect(() => assertDemoUniqueKeyRows({ orders: [], payouts: [{ id: 'other', idempotency_key: 'admin-demo-v1-payout-2026-01:request' }], skills: [] }, orders, skillKeys))
      .toThrow(/idempotency key conflicts/i);
    expect(() => assertDemoUniqueKeyRows({ orders: [], payouts: [], skills: [{
      id: 'other', owner_id: skillKeys[0]!.owner_id, command_id: 'other', normalized_label: skillKeys[0]!.normalized_label,
    }] }, orders, skillKeys)).toThrow(/normalized label conflicts/i);
  });

  it('uses the active policy ratios and avoids duplicate learner-course entitlement pairs', () => {
    const now = new Date('2026-12-06T02:00:00.000Z');
    const learners = ['a', 'b', 'c', 'd'];
    const courses = ['a', 'b', 'c', 'd'].map(id => ({
      id: `course-${id}`, versionId: `version-${id}`, title: `Course ${id}`, instructorId: `creator-${id}`, price: '149000.00',
    }));
    const orders = buildMonthlyDemoOrders(now, learners, courses, {
      id: 'policy-demo', version: 'commercial-policy.v3', revenueSharePct: '0.6500', platformFeePct: '0.3500',
      currency: 'VND', payoutMinimum: '50000.00', payoutMaximum: '10000000.00',
    });
    const entitlements = orders.filter(order => ['COMPLETED', 'REFUNDED'].includes(order.status));
    expect(new Set(entitlements.map(order => `${order.userId}:${order.courseId}`)).size).toBe(entitlements.length);
    expect(orders.every(order => order.revenueSharePct === '0.6500' && order.platformFeePct === '0.3500')).toBe(true);
    expect(orders[4]).toMatchObject({ commercialPolicyId: 'policy-demo', commercialPolicyVersion: 'commercial-policy.v3' });
    expect(orders[0]).toMatchObject({ amount: '149000.00', platformFee: '52150.00', netAmount: '96850.00' });
    const narrowPolicy = { revenueSharePct: 0.7, payoutMinimum: 100_000, payoutMaximum: 150_000 };
    expect(payoutEligibleDemoCourses([
      { id: 'low', price: '50000.00' }, { id: 'inside-a', price: '180000.00' },
      { id: 'inside-b', price: '200000.00' }, { id: 'high', price: '300000.00' },
    ], narrowPolicy).map(course => course.id)).toEqual(['inside-a', 'inside-b']);
    expect(() => buildMonthlyDemoOrders(now, learners, courses, {
      revenueSharePct: '0.6500', platformFeePct: '0.3500', currency: 'VND', payoutMinimum: '200000.00', payoutMaximum: '300000.00',
    })).toThrow(/two eligible demo Courses/i);
  });

  it('selects only the dated OPEN F05 integration fixtures', () => {
    const fixture = {
      status: 'OPEN',
      label: 'stabilization-12345678-1234-4234-8234-123456789012 queue 3',
      normalized_label: 'stabilization-12345678-1234-4234-8234-123456789012 queue 3',
      created_at: '2026-12-05T10:00:00.000Z',
    };
    expect(isF05FixtureRequest(fixture)).toBe(true);
    expect(classifyF05Rows([fixture])).toMatchObject({
      sameDayOpenStabilizationPrefix: 1, integrationLabelShape: 1, canonicalNormalizedLabel: 1,
      excludedForLabelOrNormalization: 0,
    });
    expect(isF05FixtureRequest({ ...fixture, status: 'CLOSED' })).toBe(false);
    expect(isF05FixtureRequest({ ...fixture, created_at: '2026-12-06T10:00:00.000Z' })).toBe(false);
    expect(isF05FixtureRequest({ ...fixture, label: 'stabilization-abc real user request' })).toBe(false);
    expect(isF05FixtureRequest({ ...fixture, normalized_label: 'different user label' })).toBe(false);
    expect(isF05FixtureRequest({ ...fixture,
      label: `stabilization-${'-'.repeat(36)} queue 3`, normalized_label: `stabilization-${'-'.repeat(36)} queue 3`,
    })).toBe(false);
  });

  it('fingerprints AI request and attempt accounting deterministically and detects changes', () => {
    const rows = {
      requests: [{ id: 'request-b', status: 'UNKNOWN' }, { id: 'request-a', status: 'SETTLED' }],
      attempts: [{ id: 'attempt-a', observed_input_tokens: 27, observed_usd_micros: '0' }],
    };
    const fingerprint = fingerprintAiAccounting(rows);
    expect(fingerprintAiAccounting({ ...rows, requests: [...rows.requests].reverse() })).toBe(fingerprint);
    expect(() => assertAiAccountingUnchanged(fingerprint, fingerprint)).not.toThrow();
    expect(() => assertAiAccountingUnchanged(fingerprint, fingerprintAiAccounting({
      ...rows, requests: [{ ...rows.requests[0], status: 'FAILED' }, rows.requests[1]],
    }))).toThrow(/accounting changed/i);
  });

  it('accepts only the six confirmed F01 earning anomalies', () => {
    const rows = F01_EARNING_IDS.map((id, index) => ({
      id,
      status: index < 4 ? 'WITHDRAWN' : 'AVAILABLE',
      gross_amount: index < 4 ? '50000.00' : '100000.00',
      platform_fee: '0.30',
      net_amount: index < 4 ? '50000.00' : '100000.00',
    }));
    expect(assertF01Earnings(rows)).toEqual(F01_EARNING_IDS);
    expect(assertF01Earnings(rows.slice(0, 2))).toEqual(F01_EARNING_IDS.slice(0, 2));
    expect(assertF01Earnings([])).toEqual([]);
    expect(() => assertF01Earnings(rows.map((row, index) => index ? row : { ...row, id: 'unrelated' })))
      .toThrow(/confirmed Development anomalies/i);
    expect(() => assertF01Earnings(rows.map((row, index) => index ? row : { ...row, gross_amount: '50001.00' })))
      .toThrow(/confirmed Development anomalies/i);
  });

  it('allows exact Development-only F01 dependency chains and rejects real or expanded payout scope', () => {
    const artifacts = F01_EARNING_IDS.map((earningId, index) => {
      const payoutId = `payout-${index}`;
      const amount = '50000.00';
      const grossAmount = index < 4 ? amount : '100000.00';
      const topic = 'payment.payout.status-changed.v1';
      const holder = index === 1 ? 'Synthetic acceptance B' : 'Synthetic fixture';
      const account = index === 1 ? '12345678901' : '000000000001';
      const mask = `********${account.slice(-4)}`;
      return {
        earning_id: earningId,
        instructor_id: `creator-${index}`,
        gross_amount: grossAmount,
        allocation_count: 1,
        allocation: { id: `allocation-${index}`, payout_id: payoutId, earning_id: earningId,
          amount, status: 'SETTLED' },
        payout: { id: payoutId, instructor_id: `creator-${index}`, amount, status: 'PAID',
          bank_account_masked: mask,
          destination_snapshot: { bankName: 'Synthetic bank', accountHolder: holder, bankAccount: account, bankAccountMasked: mask },
          settlement_reference: `DEV-SETTLED-${index}`, settled_at: new Date().toISOString() },
        attempts: [
          { id: `attempt-failed-${index}`, status: 'FAILED', amount,
            destination_snapshot: { bankName: 'Synthetic bank', accountHolder: holder, bankAccount: account, bankAccountMasked: mask },
            provider_reference: null },
          { id: `attempt-${index}`, status: 'SETTLED', amount,
            destination_snapshot: { bankName: 'Synthetic bank', accountHolder: holder, bankAccount: account, bankAccountMasked: mask },
            provider_reference: `DEV-SETTLED-${index}` },
        ],
        outbox: [{ id: `outbox-${index}`, event_key: payoutId, topic, status: 'PUBLISHED',
          dedupe_key: `${topic}:${payoutId}:PAID`, payload_payout_id: payoutId, payload_status: 'PAID' }],
      };
    });
    expect(assertF01SyntheticPayoutArtifacts(artifacts, F01_EARNING_IDS)).toEqual(artifacts.map(row => row.payout.id));
    expect(() => assertF01SyntheticPayoutArtifacts(artifacts.slice(1), F01_EARNING_IDS)).toThrow(/one-to-one/i);
    expect(() => assertF01SyntheticPayoutArtifacts(artifacts.map((row, index) => index
      ? row : { ...row, payout: { ...row.payout, settlement_reference: 'BANK-TRANSFER-123' } }), F01_EARNING_IDS))
      .toThrow(/failed safe classification/i);
    expect(() => assertF01SyntheticPayoutArtifacts(artifacts.map((row, index) => index
      ? row : { ...row, allocation_count: 2 }), F01_EARNING_IDS))
      .toThrow(/failed safe classification/i);
    expect(() => assertF01SyntheticPayoutArtifacts(artifacts.map((row, index) => index
      ? row : { ...row, outbox: [{ ...row.outbox[0], status: 'PENDING' }] }), F01_EARNING_IDS))
      .toThrow(/failed safe classification/i);
    expect(() => assertF01SyntheticPayoutArtifacts(artifacts.map((row, index) => index
      ? row : { ...row, payout: { ...row.payout,
        destination_snapshot: { bankName: 'Real bank', accountHolder: 'A. Person', bankAccount: '99999999999', bankAccountMasked: '********9999' } } }), F01_EARNING_IDS))
      .toThrow(/failed safe classification/i);
    expect(() => assertF01SyntheticPayoutArtifacts(artifacts.map((row, index) => index
      ? row : { ...row, attempts: row.attempts.map((attempt, attemptIndex) => attemptIndex
        ? attempt : { ...attempt, destination_snapshot: { ...attempt.destination_snapshot, bankAccount: '000000000002' } }) }), F01_EARNING_IDS))
      .toThrow(/failed safe classification/i);
    expect(() => assertF01SyntheticPayoutArtifacts(artifacts.map((row, index) => index
      ? row : { ...row, payout: { ...row.payout, bank_account_masked: '********9999' } }), F01_EARNING_IDS))
      .toThrow(/failed safe classification/i);
    const notifications = artifacts.slice(0, 2).map((row, index) => ({
      id: `notification-${index}`, event_id: `event-${index}:admin:admin-id`, type: 'SYSTEM',
      channel: 'IN_APP', status: 'SENT', metadata: { payoutId: row.payout.id, amount: 50_000, route: '/admin/payouts' },
    }));
    expect(assertF01SyntheticNotifications(notifications, artifacts)).toEqual(['notification-0', 'notification-1']);
    expect(() => assertF01SyntheticNotifications([{ ...notifications[0], channel: 'EMAIL' }], artifacts))
      .toThrow(/outside the verified synthetic in-app set/i);
    expect(() => assertF01SyntheticNotifications([{ ...notifications[0], metadata: { ...notifications[0].metadata, payoutId: 'unrelated' } }], artifacts))
      .toThrow(/outside the verified synthetic in-app set/i);
  });

  it('C-WP01: identifies stale instructor_requests display projections and residual test skill_support_requests', () => {
    expect(isTechnicalDemoInstructorRequest({ id: 'ir-1', user_id: 'u-1', full_name: 'Creator regression 44e6516d', user_name: 'Võ Diệu Linh' })).toBe(true);
    expect(isTechnicalDemoInstructorRequest({ id: 'ir-2', user_id: 'u-2', full_name: 'Võ Diệu Linh', user_name: 'Võ Diệu Linh' })).toBe(false);
    expect(resolveInstructorRequestDisplayName({ id: 'ir-1', user_id: 'u-1', full_name: 'Creator regression 44e6516d', user_name: 'Võ Diệu Linh' }))
      .toBe('Võ Diệu Linh');

    expect(isResidualSkillSupportFixture({ id: 's-1', label: 'Career fixture fad26b60-4423-4fdc-b6f0-bf396d7a59b2' })).toBe(true);
    expect(isResidualSkillSupportFixture({ id: 's-2', label: 'NexEdu Fixture Language' })).toBe(true);
    expect(isResidualSkillSupportFixture({ id: 's-3', label: 'stabilization-5ec8bf8d-7a60-42fa-92ab-5afc3cace649 Spring Boot' })).toBe(true);
    expect(isResidualSkillSupportFixture({ id: 's-4', label: 'short-1234 Spring Boot' })).toBe(false);
    expect(isResidualSkillSupportFixture({ id: 'admin-demo-v1-skill-2026-12', label: 'Demo NexEdu 2026-12: Đọc kết quả API' })).toBe(false);
  });

  it('C-WP04: validates finance expansion HELD earning status against commercial policy earningHoldHours', () => {
    const now = new Date('2026-12-06T08:00:00.000Z');
    const learners = ['l-1', 'l-2', 'l-3'];
    const courses = Array.from({ length: 12 }, (_, idx) => ({
      id: `course-${idx}`, versionId: `ver-${idx}`, title: `Course ${idx}`, instructorId: `inst-${idx % 3}`, price: '299000.00',
    }));
    const policy = { id: 'pol-1', version: 'v1', revenueSharePct: '0.80', platformFeePct: '0.20', earningHoldHours: 168 };
    const orders = buildFinanceExpansionOrders(now, learners, courses, policy, [], 24);
    expect(resolveHoldHours(policy)).toBe(168);
    const heldOrder = orders.find(o => o.month === '2026-12' && o.status === 'COMPLETED')!;
    expect(heldOrder.earningStatus).toBe('HELD');
    expect(heldOrder.availableAt!.getTime() - heldOrder.occurredAt.getTime()).toBe(168 * 3_600_000);

    const dbRows = orders.map(order => ({
      id: order.orderId,
      status: order.status,
      amount: order.amount,
      course_id: order.courseId,
      course_version_id: order.courseVersionId,
      user_id: order.userId,
      instructor_id: order.instructorId,
      paid_at: order.paidAt,
      expires_at: order.expiresAt,
      created_at: order.occurredAt,
      currency: 'VND',
      payment_code: order.paymentCode,
      trace_id: order.orderId,
      provider_transaction_id: null,
      revenue_share_pct: order.revenueSharePct,
      platform_fee_pct: order.platformFeePct,
      commercial_policy_snapshot: { demo: true, source: 'admin-finance-demo-expansion' },
      completion_events: order.paidAt ? 1 : 0,
      refunds: order.status === 'REFUNDED' ? 1 : 0,
      earning_status: order.earningStatus,
      earning_split: order.earningStatus ? `${order.amount}|${order.platformFee}|${order.netAmount}` : null,
    }));
    expect(() => verifyExistingCohort(dbRows, learners.map(id => ({ id })), courses, now, policy)).not.toThrow();
    const stalePendingRows = dbRows.map(r => (r.id === heldOrder.orderId ? { ...r, earning_status: 'PENDING' } : r));
    expect(() => verifyExistingCohort(stalePendingRows, learners.map(id => ({ id })), courses, now, policy))
      .toThrow('FINANCE_EXPANSION_EXISTING_COHORT_MISMATCH');
  });
});
