#!/usr/bin/env node

import { createHash, createHmac, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const f01FingerprintKey = randomBytes(32);
export const requiredOwners = ['auth', 'course', 'learning', 'payment', 'platform', 'ai'];
export const requiredCoverage = [
  'auth', 'catalog', 'learning', 'payment', 'platform', 'operations', 'ai-preservation',
];
export const DEMO_SKILL_SUPPORT_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const demoSkillLabels = ['Đọc kết quả API', 'Xử lý trạng thái giao diện', 'Thiết kế truy vấn SQL', 'Phân quyền tài nguyên'];
export const F01_EARNING_IDS = [
  '8d0bbbfe-1e92-4335-97e8-956cc150e3ed',
  '1915fcf1-9ec2-4e76-acdc-86d3da1fe71c',
  '2e6a7714-d340-4505-8222-ca8613e21184',
  '035b0c72-e99a-409d-8b9d-0260060b81d7',
  'aa3357c4-5dfb-4ee9-8337-b75a543a4888',
  '36760709-ad5b-43eb-be47-697eedc71361',
];
export const F01_EXPECTED_PAYOUT_AMOUNT_BY_EARNING_ID = Object.fromEntries(
  F01_EARNING_IDS.map(id => [id, '50000.00']),
);
const demoSurnames = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý'];
const demoGivenNames = ['Minh Anh', 'Gia Hân', 'Thu Hà', 'Quang Huy', 'Bảo Trân', 'Đức Huy', 'Thảo Vy', 'Anh Khoa',
  'Ngọc Linh', 'Mai Chi', 'Hoàng Phúc', 'Khánh Linh', 'Tuấn Kiệt', 'Quỳnh Anh', 'Thanh Lam', 'Bảo An',
  'Minh Khôi', 'Phương Thảo', 'Hải Đăng', 'Thu An', 'Trọng Nhân', 'Kim Ngân', 'Nhật Nam', 'Diệu Linh'];
const demoRoadmapTitles = [
  'Kế hoạch hoàn thiện kỹ năng phát triển web', 'Lộ trình xây dựng ứng dụng thực tế',
  'Kế hoạch phát triển kỹ năng Backend', 'Lộ trình kiểm thử và cải thiện chất lượng',
  'Kế hoạch học tập về dữ liệu và SQL', 'Lộ trình xây dựng API an toàn',
  'Kế hoạch thực hành phát triển phần mềm', 'Định hướng nghề nghiệp từ hồ sơ năng lực',
  'Định hướng nghề nghiệp theo mô tả công việc', 'Định hướng nghề nghiệp từ hồ sơ và mô tả công việc',
  'Kế hoạch phát triển nghề nghiệp và kỹ năng', 'Lộ trình phát triển kỹ năng phần mềm',
];

export function isTechnicalDemoUser(row) {
  if (row?.role === 'ADMIN') return false;
  if (['binhdev', 'minhdu'].includes(String(row?.username ?? '').toLowerCase())) return false;
  return ([['binhcodeiuh', 'binh iuh'], ['binhvibe04', 'vibe binh']].some(([username, name]) =>
    String(row?.username ?? '').toLowerCase() === username && String(row?.name ?? '').toLowerCase() === name))
    || /^(?:Creator (?:regression|lifecycle) [0-9a-f]{8}|WP[0-9]+ (?:Operator|Fallback|MVP) .+|Authentication technical fixture|Career .+ fixture)$/i.test(row?.name ?? '');
}

export function naturalDemoUserName(row) {
  const match = /(?:Creator (?:regression|lifecycle) ([0-9a-f]{8})|([0-9a-f]{8})$)/i.exec(row.name ?? '');
  const key = match?.[1] ?? match?.[2] ?? String(row.id);
  const digest = createHash('sha256').update(key.toLowerCase()).digest();
  const surname = demoSurnames[digest.readUInt16BE(0) % demoSurnames.length];
  const givenName = demoGivenNames[digest.readUInt16BE(2) % demoGivenNames.length];
  return `${surname} ${givenName}`;
}

export function buildNaturalDemoNameAssignments(candidates) {
  const identities = new Map(candidates.users.map(row => [row.id, row]));
  for (const profile of candidates.creatorProfiles) {
    if (!identities.has(profile.instructor_id)) identities.set(profile.instructor_id,
      { id: profile.instructor_id, name: profile.display_name });
  }
  const pool = demoSurnames.flatMap(surname => demoGivenNames.map(givenName => `${surname} ${givenName}`));
  const used = new Set((candidates.reservedDisplayNames ?? []).map(name => name.toLocaleLowerCase('vi-VN')));
  const assignments = new Map();
  for (const [id, row] of [...identities].sort(([left], [right]) => left.localeCompare(right))) {
    const start = pool.indexOf(naturalDemoUserName(row));
    const offset = Array.from({ length: pool.length }, (_, index) => (Math.max(0, start) + index) % pool.length)
      .find(index => !used.has(pool[index].toLocaleLowerCase('vi-VN')));
    if (offset === undefined) throw new Error('The Vietnamese display-name pool is exhausted for the reviewed identities.');
    assignments.set(id, pool[offset]);
    used.add(pool[offset].toLocaleLowerCase('vi-VN'));
  }
  return assignments;
}

export function isTechnicalDemoProfile(row) {
  return /^(?:Creator (?:regression|lifecycle) [0-9a-f]{8}|WP[0-9]+ (?:Operator|Fallback|MVP) .+|Career .+ fixture)$/i.test(row?.display_name ?? '');
}

export function isTechnicalDemoInstructorRequest(row) {
  return /^(?:Creator (?:regression|lifecycle) [0-9a-f]{8}|WP[0-9]+ (?:Operator|Fallback|MVP) .+|Career .+ fixture)$/i.test(row?.full_name ?? '');
}

export function isResidualSkillSupportFixture(row) {
  if (String(row?.id ?? '').startsWith('admin-demo-v1-skill-')) return false;
  return /^(?:Career fixture [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|NexEdu Fixture Language|stabilization-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12} (?:Spring\s+Boot|queue \d+))$/i.test(row?.label ?? '');
}

export function resolveInstructorRequestDisplayName(reqRow, nameAssignments = new Map()) {
  const assigned = nameAssignments.get(reqRow.user_id);
  if (assigned) return assigned;
  if (reqRow.user_name
    && !isTechnicalDemoInstructorRequest({ full_name: reqRow.user_name })
    && !isTechnicalDemoUser({ id: reqRow.user_id, name: reqRow.user_name })) {
    return reqRow.user_name;
  }
  return naturalDemoUserName({ id: reqRow.user_id, name: reqRow.full_name });
}

export function isTechnicalDemoPersonalRoadmap(row) {
  const title = row?.title ?? '';
  return /^Unsupported information development fixture(?: [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$/i.test(title)
    || /^Roadmap — (?:CV|Frontend Developer|Full Stack Developer|JD)(?: — [^—]+)? — 05\/12\/2026(?: \(\d+\))?$/i.test(title)
    || /^CV \+ JD — Career .+ fixture$/i.test(title)
    || /^Career development integration [0-9a-f]{8}$/i.test(title)
    || /^Development relink context(?: [0-9a-f-]{8,36})?$/i.test(title)
    || /^R4 development [0-9a-f-]{36}$/i.test(title)
    || /^Copilot Core SQL [0-9a-f]{8} verified$/i.test(title)
    || /^L2 Cloned roadmap\.backend \d+$/i.test(title)
    || /^Standard (?:CV(?:\+JD)?|JD) [0-9a-f-]{36}$/i.test(title)
    || /^NexEdu AI Demo SQL — CRUD \d{2}-\d{2}$/i.test(title);
}

export function naturalDemoPersonalRoadmapTitle(row, index = 0) {
  if (/^Unsupported information development fixture/i.test(row.title)) {
    const match = /([0-9a-f]{8})-[0-9a-f-]{27}$/i.exec(row.title);
    const number = match ? createHash('sha256').update(match[1].toLowerCase()).digest().readUInt16BE(0) : index;
    return demoRoadmapTitles[number % demoRoadmapTitles.length];
  }
  const title = row.title.toLowerCase();
  if (title.includes('frontend developer')) return 'Lộ trình Frontend Developer từ hồ sơ năng lực';
  if (title.includes('full stack developer')) return title.includes('cv/jd') ? 'Lộ trình Full Stack Developer từ CV và JD' : 'Lộ trình Full Stack Developer theo mô tả công việc';
  if (title.includes('standard jd') || title.includes(' — jd — ') || title.includes('jd — 05/12')) return 'Định hướng nghề nghiệp theo mô tả công việc';
  if (title.includes('standard cv+jd') || title.includes('cv + jd') || title.includes('cv/jd')) return 'Định hướng nghề nghiệp từ hồ sơ và mô tả công việc';
  if (title.includes('standard cv') || title.includes(' — cv — ')) return 'Định hướng nghề nghiệp từ hồ sơ năng lực';
  if (title.startsWith('career development integration')) return 'Kế hoạch phát triển nghề nghiệp và kỹ năng';
  if (title.startsWith('development relink context') || title.startsWith('r4 development')) return 'Lộ trình phát triển kỹ năng phần mềm';
  if (title.includes('sql') || title.includes('roadmap.backend')) return 'Lộ trình thực hành SQL cho ứng dụng';
  return demoRoadmapTitles[index % demoRoadmapTitles.length];
}

export function buildPersonalRoadmapTitleAssignments(candidates) {
  const used = new Map();
  for (const { owner_id: ownerId, title } of candidates.reservedRoadmapTitles ?? []) {
    const titles = used.get(ownerId) ?? new Set();
    titles.add(title.toLocaleLowerCase('vi-VN'));
    used.set(ownerId, titles);
  }
  const assignments = new Map();
  const roadmaps = [...candidates.personalRoadmaps].sort((a, b) => a.id.localeCompare(b.id));
  for (const [index, row] of roadmaps.entries()) {
    const titles = used.get(row.owner_id) ?? new Set();
    const base = naturalDemoPersonalRoadmapTitle(row, index);
    let title = [base, ...demoRoadmapTitles].find(candidate => !titles.has(candidate.toLocaleLowerCase('vi-VN')));
    for (let suffix = 2; !title; suffix++) {
      const candidate = `${base} (${suffix})`;
      if (!titles.has(candidate.toLocaleLowerCase('vi-VN'))) title = candidate;
    }
    assignments.set(row.id, title);
    titles.add(title.toLocaleLowerCase('vi-VN'));
    used.set(row.owner_id, titles);
  }
  return assignments;
}

export function isTechnicalDemoCourse(row) {
  return row?.status === 'ARCHIVED' && String(row?.instructor_id ?? '').startsWith('nexedu-scenario-')
    && /^Creator regression [0-9a-f]{8} .+$/i.test(row?.title ?? '');
}

export function naturalDemoCourseTitle(title) {
  const match = /^Creator regression [0-9a-f]{8} (.+)$/i.exec(title ?? '');
  if (!match) throw new Error('The archived Course is outside the technical demo title selector.');
  const topic = match[1].replace(/\s+[0-9a-f]{8}$/i, '').trim();
  const known = {
    'database': 'Thực hành thiết kế cơ sở dữ liệu', 'typescript': 'Thực hành TypeScript cho ứng dụng web',
    'javascript': 'Nền tảng JavaScript qua bài tập thực tế', 'rest api': 'Thiết kế REST API cho ứng dụng web',
    'http foundation': 'Nền tảng HTTP cho ứng dụng web', 'safe retry practice': 'Thực hành thử lại an toàn',
    'library': 'Thiết kế thư viện nội dung có thể tái sử dụng', 'q&a': 'Xây dựng khu vực hỏi đáp cho khóa học',
    'course a': 'Thực hành xây dựng khóa học: phần A', 'course b': 'Thực hành xây dựng khóa học: phần B',
    'complete http path': 'Hoàn thiện lộ trình HTTP cho ứng dụng',
    'multiple contents': 'Kết hợp nhiều bài học trong một lộ trình',
    'sepay path': 'Lộ trình thanh toán mô phỏng cho Creator',
  };
  const direct = known[topic.toLowerCase()];
  if (direct) return direct;
  const analytics = /^analytics\b/i.test(topic);
  const payment = /^sepay\s+(\d+)/i.exec(topic);
  if (analytics) return 'Phân tích dữ liệu hoạt động học tập';
  if (payment) return `Tìm hiểu quy trình thanh toán mô phỏng ${Number(payment[1]).toLocaleString('vi-VN')} VND`;
  return `Thực hành ${topic} trong dự án phần mềm`;
}

export function parseRunOptions(args) {
  if (args.some(arg => !['--apply', '--dry-run', '--display-only', '--cleanup-skill-fixtures'].includes(arg))) {
    throw new Error('Unsupported option; use --dry-run (default), --apply, --display-only, or --cleanup-skill-fixtures.');
  }
  if (args.includes('--apply') && args.includes('--dry-run')) {
    throw new Error('Choose either --apply or --dry-run.');
  }
  if (args.includes('--display-only') && args.includes('--dry-run')) {
    throw new Error('Display-only already defaults to a read-only dry run.');
  }
  if (args.includes('--display-only') && args.includes('--cleanup-skill-fixtures')) {
    throw new Error('Choose either --display-only or --cleanup-skill-fixtures.');
  }
  return {
    apply: args.includes('--apply'),
    ...(args.includes('--display-only') ? { displayOnly: true } : {}),
    ...(args.includes('--cleanup-skill-fixtures') ? { cleanupSkillFixtures: true } : {}),
  };
}

export function buildMonthBuckets(now = new Date()) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new Error('A valid reference date is required.');
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11 + index, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

export function buildMonthlyDemoEvents(now, learnerIds) {
  if (!Array.isArray(learnerIds) || learnerIds.length === 0 || learnerIds.some(id => typeof id !== 'string' || !id)) {
    throw new Error('At least one verified demo Learner identity is required.');
  }
  return buildMonthBuckets(now).map((month, index) => {
    const [year, monthNumber] = month.split('-').map(Number);
    const planned = new Date(Date.UTC(year, monthNumber - 1, 15, 3)); // 10:00 ICT
    const occurredAt = planned.getTime() < now.getTime() ? planned : new Date(now.getTime() - 60_000);
    const userId = learnerIds[index % learnerIds.length];
    return {
      month,
      userId,
      eventId: `admin-demo-v1-journey-${month}`,
      dedupeKey: `admin-demo-v1:${month}:${userId}`,
      occurredAt,
      metadata: { source: 'admin-demo-refinement', demo: true },
    };
  });
}

export function buildDemoRefundTimeline(paidAt) {
  if (!(paidAt instanceof Date) || Number.isNaN(paidAt.getTime())) throw new Error('A valid synthetic payment timestamp is required.');
  const requestedAt = new Date(paidAt.getTime() + 3_600_000);
  const executionPendingAt = new Date(paidAt.getTime() + 7_200_000);
  const confirmedAt = new Date(paidAt.getTime() + 10_800_000);
  return { requestedAt, executionPendingAt, confirmedAt };
}

export function payoutEligibleDemoCourses(courses, policy) {
  const shareBasisPoints = Math.round(Number(policy.revenueSharePct) * 10_000);
  const minimum = BigInt(Math.round(Number(policy.payoutMinimum ?? 50_000) * 100));
  const maximum = BigInt(Math.round(Number(policy.payoutMaximum ?? 10_000_000) * 100));
  return courses.filter(course => {
    const price = String(course.price);
    if (!/^\d+(?:\.\d{1,2})?$/.test(price)) return false;
    const [whole, fractional = ''] = price.split('.');
    const gross = BigInt(whole) * 100n + BigInt(fractional.padEnd(2, '0'));
    const net = (gross * BigInt(shareBasisPoints) + 5_000n) / 10_000n;
    return net >= minimum && net <= maximum;
  });
}

export function fingerprintFinanceAssignments(orders) {
  const stable = orders.map(order => ({ month: order.month, courseId: order.courseId,
    instructorId: order.instructorId, payoutStatus: order.payoutStatus })).sort((a, b) => a.month.localeCompare(b.month));
  return createHash('sha256').update(JSON.stringify(stable)).digest('hex');
}

export function fingerprintExistingEnrollments(rows) {
  const stable = rows.map(row => ({ userId: row.user_id, courseId: row.course_id, orderId: row.order_id ?? null }))
    .sort((a, b) => a.userId.localeCompare(b.userId) || a.courseId.localeCompare(b.courseId));
  return createHash('sha256').update(JSON.stringify(stable)).digest('hex');
}

async function readExistingDemoLearnerEnrollments(client, learnerIds, courses, events) {
  if (!learnerIds.length || !courses.length) return [];
  const { rows } = await client.query(
    `SELECT user_id, course_id, order_id FROM enrollments
     WHERE (user_id = ANY($1::text[]) AND course_id = ANY($2::text[])) OR order_id = ANY($3::text[])
     ORDER BY user_id, course_id`,
    [learnerIds, courses.map(course => course.id), events.map(event => `admin-demo-v1-order-${event.month}`)],
  );
  return rows;
}

export function assertExistingEnrollmentOwnership(rows, events) {
  const expectedOwner = new Map(events.map(event => [`admin-demo-v1-order-${event.month}`, event.userId]));
  if (rows.some(row => expectedOwner.has(row.order_id) && row.user_id !== expectedOwner.get(row.order_id))) {
    throw new Error('An existing deterministic demo order is linked to a different Learner enrollment.');
  }
}

export function buildDemoSkillSupportKeys(events) {
  return events.map(event => {
    const monthNumber = Number(event.month.slice(-2));
    const label = `Demo NexEdu ${event.month}: ${demoSkillLabels[monthNumber % demoSkillLabels.length]}`;
    return { id: `admin-demo-v1-skill-${event.month}`, owner_id: event.userId,
      command_id: `admin-demo-v1-skill-${event.month}`, normalized_label: label.normalize('NFKC').trim().toLocaleLowerCase('vi') };
  });
}

export function fingerprintDemoUniqueKeys(snapshot) {
  const stable = Object.fromEntries(Object.entries(snapshot).map(([key, rows]) => [key,
    [...rows].map(row => ({ ...row })).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))]));
  return createHash('sha256').update(JSON.stringify(stable)).digest('hex');
}

export function assertDemoUniqueKeyRows(snapshot, orders, skillKeys) {
  const expectedOrders = new Map(orders.map(row => [row.orderId, row]));
  const expectedCodes = new Map(orders.map(row => [row.paymentCode, row]));
  for (const row of snapshot.orders) {
    const expected = expectedOrders.get(row.id) ?? expectedCodes.get(row.payment_code);
    if (!expected || row.id !== expected.orderId || row.payment_code !== expected.paymentCode
      || row.user_id !== expected.userId || row.course_id !== expected.courseId
      || row.instructor_id !== expected.instructorId || row.amount !== expected.amount
      || row.currency !== 'VND' || row.trace_id !== expected.orderId || row.status !== expected.status) {
      throw new Error('Existing Payment order id/payment_code conflicts with the exact 12-month Development cohort.');
    }
  }
  const payoutOrders = orders.filter(row => row.payoutStatus);
  const expectedPayouts = new Map(payoutOrders.map(row => [`admin-demo-v1-payout-${row.month}`, row]));
  const expectedIdempotency = new Map(payoutOrders.map(row => [`admin-demo-v1-payout-${row.month}:request`, row]));
  for (const row of snapshot.payouts) {
    const expected = expectedPayouts.get(row.id) ?? expectedIdempotency.get(row.idempotency_key);
    const payoutId = `admin-demo-v1-payout-${expected?.month}`;
    if (!expected || row.id !== payoutId || row.idempotency_key !== `${payoutId}:request`
      || row.instructor_id !== expected.instructorId || row.amount !== expected.netAmount
      || row.status !== expected.payoutStatus || row.destination_demo !== 'true') {
      throw new Error('Existing Payment payout id/idempotency key conflicts with the exact 12-month Development cohort.');
    }
  }
  const expectedSkills = new Map(skillKeys.map(row => [row.id, row]));
  for (const row of snapshot.skills) {
    const expected = expectedSkills.get(row.id) ?? skillKeys.find(item => item.owner_id === row.owner_id
      && (item.normalized_label === row.normalized_label || item.command_id === row.command_id));
    if (!expected || row.id !== expected.id || row.owner_id !== expected.owner_id
      || row.command_id !== expected.command_id || row.normalized_label !== expected.normalized_label) {
      throw new Error('Existing Skill Support id/owner/command/normalized label conflicts with the exact 12-month cohort.');
    }
  }
}

async function readDemoUniqueKeySnapshot(payment, learning, orders, skillKeys) {
  const orderIds = orders.map(row => row.orderId);
  const paymentCodes = orders.map(row => row.paymentCode);
  const payoutIds = orders.filter(row => row.payoutStatus).map(row => `admin-demo-v1-payout-${row.month}`);
  const payoutKeys = payoutIds.map(id => `${id}:request`);
  const [orderRows, payoutRows, skillRows] = await Promise.all([
    payment.query(`SELECT id, payment_code, user_id, course_id, instructor_id, amount::text, currency, trace_id, status
      FROM orders WHERE id = ANY($1::text[]) OR payment_code = ANY($2::text[]) ORDER BY id`,
      [orderIds, paymentCodes]),
    payment.query(`SELECT id, idempotency_key, instructor_id, amount::text, status,
        destination_snapshot->>'demo' AS destination_demo
      FROM payouts WHERE id = ANY($1::text[]) OR idempotency_key = ANY($2::text[]) ORDER BY id`,
      [payoutIds, payoutKeys]),
    learning.query(`SELECT id, owner_id, command_id, normalized_label FROM skill_support_requests
      WHERE id = ANY($1::text[]) OR (owner_id = ANY($2::text[]) AND normalized_label = ANY($3::text[]))
      OR (owner_id = ANY($2::text[]) AND command_id = ANY($4::text[])) ORDER BY id`,
      [skillKeys.map(row => row.id), [...new Set(skillKeys.map(row => row.owner_id))],
        skillKeys.map(row => row.normalized_label), skillKeys.map(row => row.command_id)]),
  ]);
  return { orders: orderRows.rows, payouts: payoutRows.rows, skills: skillRows.rows };
}

export function buildMonthlyDemoOrders(now, learnerIds, courses, policy = {
  revenueSharePct: 0.7, platformFeePct: 0.3, version: 'development-default.v1', id: null,
  payoutMinimum: 50_000, payoutMaximum: 10_000_000,
}, reservedPayoutInstructorIds = [], existingEnrollments = []) {
  if (learnerIds.length === 0 || courses.length === 0) throw new Error('Demo Learners and paid Catalog courses are required.');
  const shareBasisPoints = Math.round(Number(policy.revenueSharePct) * 10_000);
  const feeBasisPoints = Math.round(Number(policy.platformFeePct) * 10_000);
  if (!Number.isInteger(shareBasisPoints) || !Number.isInteger(feeBasisPoints)
    || shareBasisPoints < 0 || feeBasisPoints < 0 || shareBasisPoints + feeBasisPoints !== 10_000) {
    throw new Error('A valid active Development commercial policy is required for demo finance rows.');
  }
  const events = buildMonthlyDemoEvents(now, learnerIds);
  const states = ['COMPLETED', 'COMPLETED', 'COMPLETED', 'REFUNDED', 'COMPLETED', 'COMPLETED',
    'REFUNDED', 'COMPLETED', 'COMPLETED', 'EXPIRED', 'EXPIRED', 'PENDING'];
  const minPayoutCents = BigInt(Math.round(Number(policy.payoutMinimum ?? 50_000) * 100));
  const maxPayoutCents = BigInt(Math.round(Number(policy.payoutMaximum ?? 10_000_000) * 100));
  const reservedInstructors = new Set(reservedPayoutInstructorIds);
  const payoutEligibleCourses = payoutEligibleDemoCourses(courses, policy)
    .filter(course => !reservedInstructors.has(course.instructorId));
  if (payoutEligibleCourses.length < 2) {
    throw new Error('The active Development payout policy requires at least two eligible demo Courses to preserve unique learner enrollments.');
  }
  const seenCoursesByLearner = new Map(learnerIds.map(id => [id, new Set()]));
  let activePayoutInstructorId = null;
  const monthlyCourses = events.map((event, index) => {
    const seen = seenCoursesByLearner.get(event.userId);
    const payoutRequired = [0, 1, 2].includes(index);
    const source = payoutRequired ? payoutEligibleCourses : courses;
    const expectedOrderId = `admin-demo-v1-order-${event.month}`;
    const existingSeedEnrollment = existingEnrollments.find(row => row.order_id === expectedOrderId);
    const available = source.filter(course => !seen.has(course.id)
      && (!existingSeedEnrollment || course.id === existingSeedEnrollment.course_id)
      && !existingEnrollments.some(row => row.user_id === event.userId && row.course_id === course.id
        && row.order_id !== expectedOrderId)
      && !(index === 1 && course.instructorId === activePayoutInstructorId));
    if (!available.length) throw new Error('The demo Catalog does not have enough distinct Courses for each Learner across the 12-month cohort.');
    const course = available[0];
    seen.add(course.id);
    if (index === 0 || index === 1) activePayoutInstructorId = course.instructorId;
    return course;
  });
  return events.map((event, index) => {
    const course = monthlyCourses[index];
    const status = states[index];
    const expiresAt = new Date(event.occurredAt.getTime() + (status === 'PENDING' ? 86_400_000 : 3_600_000));
    const price = String(course.price);
    if (!/^\d+(?:\.\d{1,2})?$/.test(price)) throw new Error('A paid demo Course has an invalid VND price.');
    const [whole, fractional = ''] = price.split('.');
    const grossCents = BigInt(whole) * 100n + BigInt(fractional.padEnd(2, '0'));
    if (grossCents <= 0n) throw new Error('A paid demo Course must have a positive VND price.');
    // Match payment-service calculateRevenueSplit(): round Creator net half up, then derive platform fee.
    const netCents = (grossCents * BigInt(shareBasisPoints) + 5_000n) / 10_000n;
    const feeCents = grossCents - netCents;
    if ([0, 1, 2].includes(index) && (netCents < minPayoutCents || netCents > maxPayoutCents)) {
      throw new Error('The active Development payout policy excludes the selected demo Course amount.');
    }
    const amount = cents => `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
    return {
      ...event,
      orderId: `admin-demo-v1-order-${event.month}`,
      paymentCode: `DEV-DEMO-ADMIN-${event.month}`,
      courseId: course.id,
      courseVersionId: course.versionId,
      courseTitle: course.title,
      instructorId: course.instructorId,
      amount: amount(grossCents),
      platformFee: amount(feeCents),
      netAmount: amount(netCents),
      revenueSharePct: (shareBasisPoints / 10_000).toFixed(4),
      platformFeePct: (feeBasisPoints / 10_000).toFixed(4),
      commercialPolicyId: policy.id,
      commercialPolicyVersion: policy.version,
      status,
      earningStatus: status === 'REFUNDED' ? 'REFUNDED'
        : status === 'COMPLETED' && [7, 10].includes(index) ? 'PENDING' : status === 'COMPLETED' ? 'AVAILABLE' : null,
      payoutStatus: ({ 0: 'PENDING', 1: 'APPROVED', 2: 'REJECTED' })[index] ?? null,
      expiresAt,
      providerTransactionId: null,
      paidAt: ['COMPLETED', 'REFUNDED'].includes(status) ? event.occurredAt : null,
    };
  });
}

export function buildFinanceExpansionOrders(now, learnerIds, courses, policy, existingEnrollments, count = 24) {
  if (!Number.isInteger(count) || count < 1 || count > 120) throw new Error('A bounded Development finance expansion size is required.');
  if (!(now instanceof Date) || Number.isNaN(now.getTime()) || !learnerIds.length || !courses.length) {
    throw new Error('A valid clock, Learners and eligible Courses are required.');
  }
  const share = Math.round(Number(policy.revenueSharePct) * 10_000);
  const fee = Math.round(Number(policy.platformFeePct) * 10_000);
  if (share < 0 || fee < 0 || share + fee !== 10_000) throw new Error('A valid active Development revenue split is required.');
  const existingPairs = new Set(existingEnrollments.map(row => `${row.user_id}:${row.course_id}`));
  const assignedPairs = new Set();
  const monthBuckets = buildMonthBuckets(now);
  const statuses = ['COMPLETED', 'COMPLETED', 'EXPIRED', 'COMPLETED', 'REFUNDED', 'COMPLETED',
    'EXPIRED', 'COMPLETED', 'COMPLETED', 'REFUNDED', 'COMPLETED', 'COMPLETED'];
  const holdHours = Number(policy.earningHoldHours ?? 168);
  const holdMs = (Number.isFinite(holdHours) && holdHours >= 0 ? holdHours : 168) * 3_600_000;
  return Array.from({ length: count }, (_, index) => {
    const month = monthBuckets[index % monthBuckets.length];
    const [year, monthNumber] = month.split('-').map(Number);
    const slot = Math.floor(index / monthBuckets.length);
    const targetDate = new Date(Date.UTC(year, monthNumber - 1, slot ? 20 : 6, 4));
    const occurredAt = targetDate.getTime() < now.getTime() ? targetDate : new Date(now.getTime() - 60_000);
    const status = month === monthBuckets.at(-1) && slot === 1 ? 'PENDING' : statuses[(index + slot) % statuses.length];
    let selected;
    for (let learnerOffset = 0; learnerOffset < learnerIds.length && !selected; learnerOffset++) {
      const userId = learnerIds[(index * 7 + learnerOffset) % learnerIds.length];
      for (let courseOffset = 0; courseOffset < courses.length; courseOffset++) {
        const course = courses[(index * 17 + courseOffset) % courses.length];
        const pair = `${userId}:${course.id}`;
        if (!existingPairs.has(pair) && !assignedPairs.has(pair)) { selected = { userId, course, pair }; break; }
      }
    }
    if (!selected) throw new Error('No unused Learner/Course pair remains for the Development finance expansion.');
    assignedPairs.add(selected.pair);
    const price = String(selected.course.price);
    if (!/^\d+(?:\.\d{1,2})?$/.test(price)) throw new Error('A paid published Course has an invalid VND price.');
    const [whole, fractional = ''] = price.split('.');
    const gross = BigInt(whole) * 100n + BigInt(fractional.padEnd(2, '0'));
    const net = (gross * BigInt(share) + 5_000n) / 10_000n;
    const feeAmount = gross - net;
    const money = cents => `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
    const suffix = String(slot + 1).padStart(2, '0');
    return {
      month, slot: suffix, userId: selected.userId, courseId: selected.course.id, courseVersionId: selected.course.versionId,
      courseTitle: selected.course.title, instructorId: selected.course.instructorId, amount: money(gross),
      netAmount: money(net), platformFee: money(feeAmount), revenueSharePct: (share / 10_000).toFixed(4),
      platformFeePct: (fee / 10_000).toFixed(4), commercialPolicyId: policy.id, commercialPolicyVersion: policy.version,
      occurredAt, status, orderId: `admin-demo-v2-order-${month}-${suffix}`,
      paymentCode: `DEV-DEMO-ADMIN-V2-${month}-${suffix}`, expiresAt: new Date(occurredAt.getTime() + (status === 'PENDING' ? 86_400_000 : 3_600_000)),
      providerTransactionId: null,
      paidAt: ['COMPLETED', 'REFUNDED'].includes(status) ? occurredAt : null,
      earningStatus: status === 'REFUNDED' ? 'REFUNDED' : status === 'COMPLETED'
        ? new Date(occurredAt.getTime() + holdMs) <= now ? 'AVAILABLE' : 'HELD' : null,
      availableAt: status === 'COMPLETED' ? new Date(occurredAt.getTime() + holdMs) : null,
    };
  });
}

export function isF05FixtureRequest(row) {
  if (row?.status !== 'OPEN') return false;
  const createdAt = new Date(row.created_at ?? row.createdAt);
  if (Number.isNaN(createdAt.getTime())) return false;
  const dayStartUtc = Date.parse('2026-12-04T17:00:00.000Z'); // 05/12/2026 00:00 ICT
  const nextDayUtc = Date.parse('2026-12-05T17:00:00.000Z');
  if (createdAt.getTime() < dayStartUtc || createdAt.getTime() >= nextDayUtc) return false;
  const label = row.label ?? '';
  const normalized = row.normalized_label ?? row.normalizedLabel ?? '';
  const matchesFixturePattern = /^stabilization-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12} (?:Spring\s+Boot|queue \d+)$/i.test(label);
  return matchesFixturePattern && normalized === label.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function classifyF05Rows(rows) {
  const labelPattern = /^stabilization-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12} (?:Spring\s+Boot|queue \d+)$/i;
  const structured = rows.filter(row => labelPattern.test(row.label ?? ''));
  const normalizationMatches = structured.filter(row =>
    (row.normalized_label ?? row.normalizedLabel ?? '') === row.label.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase());
  return {
    sameDayOpenStabilizationPrefix: rows.length,
    integrationLabelShape: structured.length,
    canonicalNormalizedLabel: normalizationMatches.length,
    excludedForLabelOrNormalization: rows.length - normalizationMatches.length,
  };
}

export function assertPersistedSkillSupportStatuses(definition) {
  const persisted = [...String(definition ?? '').matchAll(/'([A-Z_]+)'/g)].map(match => match[1]).sort();
  const expected = [...DEMO_SKILL_SUPPORT_STATUSES].sort();
  if (JSON.stringify(persisted) !== JSON.stringify(expected)) {
    throw new Error('Learning skill-support persisted status constraint differs from the verified Development seed statuses.');
  }
}

export function fingerprintAiAccounting({ requests, attempts }) {
  const stable = rows => [...rows].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return createHash('sha256').update(JSON.stringify({ requests: stable(requests), attempts: stable(attempts) })).digest('hex');
}

export function assertAiAccountingUnchanged(before, after) {
  if (before !== after) throw new Error('AI provider accounting changed during demo refinement; stop and reconcile.');
}

export function assertF01Earnings(rows) {
  if (rows.length > F01_EARNING_IDS.length || new Set(rows.map(row => row.id)).size !== rows.length
    || rows.some(row => !F01_EARNING_IDS.includes(row.id) || row.platform_fee !== '0.30' || row.gross_amount !== row.net_amount
      || !((row.status === 'WITHDRAWN' && row.gross_amount === '50000.00')
        || (row.status === 'AVAILABLE' && row.gross_amount === '100000.00')))) {
    throw new Error('F01 earning rows differ from the six confirmed Development anomalies; no rows removed.');
  }
  return rows.map(row => row.id);
}

export function assertF01SyntheticPayoutArtifacts(artifacts, earningIds) {
  if (!Array.isArray(artifacts) || artifacts.length !== earningIds.length
    || new Set(artifacts.map(row => row.earning_id)).size !== artifacts.length
    || earningIds.some(id => !artifacts.some(row => row.earning_id === id))) {
    throw new Error('F01 payout dependencies do not map one-to-one to the confirmed synthetic earnings.');
  }
  const payoutIds = [];
  for (const row of artifacts) {
    const payout = row.payout;
    const allocation = row.allocation;
    const attempts = row.attempts ?? [];
    const outbox = row.outbox ?? [];
    const snapshot = payout?.destination_snapshot;
    const isSyntheticDestination = (candidate, payoutMask) => {
      const account = candidate?.bankAccount;
      const holder = candidate?.accountHolder ?? '';
      const exactFixture = holder === 'Synthetic fixture' && account === '000000000001';
      const exactAcceptance = /^Synthetic acceptance [AB]$/.test(holder) && /^1\d{10}$/.test(account ?? '');
      const matchingMask = typeof payoutMask === 'string' && payoutMask === `********${String(account).slice(-4)}`
        && (!candidate?.bankAccountMasked || candidate.bankAccountMasked === payoutMask);
      return candidate?.bankName === 'Synthetic bank' && (exactFixture || exactAcceptance) && matchingMask;
    };
    const fixtureDestination = isSyntheticDestination(snapshot, payout?.bank_account_masked);
    const settlementRef = payout?.settlement_reference;
    const validAttempts = attempts.length > 0
      && attempts.every(attempt => ['FAILED', 'SETTLED'].includes(attempt.status)
        && (attempt.status === 'FAILED' ? (!attempt.provider_reference || /^DEV-/.test(attempt.provider_reference))
          : /^DEV-/.test(attempt.provider_reference ?? ''))
        && attempt.amount === payout?.amount
        && attempt.destination_snapshot?.bankAccount === snapshot?.bankAccount
        && isSyntheticDestination(attempt.destination_snapshot, payout?.bank_account_masked))
      && attempts.filter(attempt => attempt.status === 'SETTLED' && attempt.provider_reference === settlementRef).length === 1;
    const validOutbox = outbox.every(event => event.event_key === payout?.id
      && event.payload_payout_id === payout?.id
      && (event.topic === 'payment.payout.requested.v1'
        ? event.dedupe_key === `${event.topic}:${payout?.id}`
        : event.topic === 'payment.payout.status-changed.v1'
          && ['PENDING', 'APPROVED', 'REJECTED', 'PAID'].includes(event.payload_status)
          && event.dedupe_key === `${event.topic}:${payout?.id}:${event.payload_status}`)
      && event.status === 'PUBLISHED');
    const failedChecks = [
      ['payout', !payout], ['allocation', !allocation],
      ['payout_allocation_link', payout?.id !== allocation?.payout_id || allocation?.earning_id !== row.earning_id],
      ['owner_match', payout?.instructor_id !== row.instructor_id],
      ['payout_allocation_amount', payout?.amount !== allocation?.amount],
      ['exact_fixture_allocation_amount', payout?.amount !== F01_EXPECTED_PAYOUT_AMOUNT_BY_EARNING_ID[row.earning_id]
        || Number(allocation?.amount) > Number(row.gross_amount)],
      ['paid_settled', payout?.status !== 'PAID' || !payout?.settled_at || allocation?.status !== 'SETTLED'],
      ['single_allocation', row.allocation_count !== 1], ['dev_settlement_ref', !/^DEV-/.test(settlementRef ?? '')],
      ['synthetic_destination', !fixtureDestination],
      ['attempt_settlement_match', attempts.filter(attempt => attempt.status === 'SETTLED' && attempt.provider_reference === settlementRef).length !== 1],
      ['attempt_terminal_dev_destination_amount', !attempts.length || attempts.some(attempt => !['FAILED', 'SETTLED'].includes(attempt.status)
        || (attempt.status === 'SETTLED' && !/^DEV-/.test(attempt.provider_reference ?? ''))
        || (attempt.status === 'FAILED' && attempt.provider_reference && !/^DEV-/.test(attempt.provider_reference))
        || attempt.amount !== payout?.amount
        || attempt.destination_snapshot?.bankAccount !== snapshot?.bankAccount
        || attempt.destination_snapshot?.bankName !== 'Synthetic bank'
        || !isSyntheticDestination(attempt.destination_snapshot, payout?.bank_account_masked))],
      ['published_exact_outbox', !validOutbox],
    ].filter(([, failed]) => failed).map(([name]) => name);
    if (failedChecks.length) {
      const safeShape = `earning=${row.earning_id}; payoutAmount=${payout?.amount}; allocationAmount=${allocation?.amount}; earningGross=${row.gross_amount}; expectedAllocation=${F01_EXPECTED_PAYOUT_AMOUNT_BY_EARNING_ID[row.earning_id]}; allocations=${row.allocation_count}; attemptStates=${attempts.map(item => item.status).join('|') || 'none'}; failedAttemptHasNoRef=${attempts.filter(item => item.status === 'FAILED').every(item => !item.provider_reference)}; settledAttemptsDev=${attempts.filter(item => item.status === 'SETTLED').every(item => /^DEV-/.test(item.provider_reference ?? ''))}; attemptAmountsMatch=${attempts.every(item => item.amount === payout?.amount)}; attemptDestinationsSynthetic=${attempts.every(item => item.destination_snapshot?.bankName === 'Synthetic bank' && item.destination_snapshot?.bankAccount === snapshot?.bankAccount)}; outboxTopics=${outbox.map(item => item.topic).join('|') || 'none'}; outboxStates=${outbox.map(item => item.status).join('|') || 'none'}; outboxKeysMatch=${outbox.every(item => item.event_key === payout?.id && item.dedupe_key.startsWith(`${item.topic}:${payout?.id}`))}`;
      throw new Error(`F01 payout dependency failed safe classification (${failedChecks.join(', ')}; ${safeShape}); preserve all rows.`);
    }
    payoutIds.push(payout.id);
  }
  return payoutIds;
}

export function assertF01SyntheticNotifications(rows, artifacts) {
  const payoutById = new Map(artifacts.map(item => [item.payout.id, item.payout]));
  const allowedRoutes = new Set(['/admin/payouts', '/creator/studio/settings']);
  for (const row of rows) {
    const metadata = row.metadata ?? {};
    const payout = payoutById.get(metadata.payoutId);
    const adminNotice = row.type === 'SYSTEM' && metadata.route === '/admin/payouts'
      && String(row.event_id ?? '').includes(':admin:');
    const creatorNotice = row.type === 'PAYOUT_UPDATED' && metadata.route === '/creator/studio/settings'
      && ['PENDING', 'APPROVED', 'REJECTED', 'PAID'].includes(metadata.status);
    if (!payout || !row.id || !row.event_id || row.channel !== 'IN_APP' || row.status !== 'SENT'
      || !allowedRoutes.has(metadata.route) || !(adminNotice || creatorNotice)
      || Number(metadata.amount) !== Number(payout.amount)) {
      throw new Error('A notification linked to an F01 payout is outside the verified synthetic in-app set; preserve all rows.');
    }
  }
  return rows.map(row => row.id);
}

async function readF01PayoutArtifacts(client, earningIds, { lock = false } = {}) {
  if (!earningIds.length) return [];
  if (lock) {
    await client.query('SELECT id FROM instructor_earnings WHERE id = ANY($1::text[]) FOR UPDATE', [earningIds]);
  }
  const { rows: allocations } = await client.query(
    `SELECT a.id, a.payout_id, a.earning_id, a.amount::text, a.status, e.instructor_id, e.gross_amount::text
     FROM payout_allocations a JOIN instructor_earnings e ON e.id = a.earning_id
     WHERE a.earning_id = ANY($1::text[]) ORDER BY a.earning_id, a.id${lock ? ' FOR UPDATE OF a' : ''}`,
    [earningIds],
  );
  if (!allocations.length) return [];
  const payoutIds = [...new Set(allocations.map(row => row.payout_id))];
  const [payoutRows, attemptRows, outboxRows, allocationCounts] = await Promise.all([
    client.query(`SELECT id, instructor_id, amount::text, status, bank_account_masked, destination_snapshot, settlement_reference, settled_at
      FROM payouts WHERE id = ANY($1::text[]) ORDER BY id${lock ? ' FOR UPDATE' : ''}`, [payoutIds]),
    client.query(`SELECT id, payout_id, status, amount::text, destination_snapshot, provider_reference
      FROM payout_attempts WHERE payout_id = ANY($1::text[]) ORDER BY payout_id, attempt_number${lock ? ' FOR UPDATE' : ''}`, [payoutIds]),
    client.query(`SELECT id, event_key, topic, dedupe_key, status,
        payload->>'payout_id' AS payload_payout_id, payload->>'status' AS payload_status FROM outbox_events
      WHERE event_key = ANY($1::text[]) ORDER BY event_key, id${lock ? ' FOR UPDATE' : ''}`, [payoutIds]),
    client.query(`SELECT payout_id, COUNT(*)::int AS count FROM payout_allocations
      WHERE payout_id = ANY($1::text[]) GROUP BY payout_id`, [payoutIds]),
  ]);
  const payoutById = new Map(payoutRows.rows.map(row => [row.id, row]));
  const countsByPayout = new Map(allocationCounts.rows.map(row => [row.payout_id, row.count]));
  const artifacts = allocations.map(allocation => ({
    earning_id: allocation.earning_id,
    instructor_id: allocation.instructor_id,
    gross_amount: allocation.gross_amount,
    allocation: { id: allocation.id, payout_id: allocation.payout_id, earning_id: allocation.earning_id,
      amount: allocation.amount, status: allocation.status },
    allocation_count: countsByPayout.get(allocation.payout_id) ?? 0,
    payout: payoutById.get(allocation.payout_id),
    attempts: attemptRows.rows.filter(row => row.payout_id === allocation.payout_id),
    outbox: outboxRows.rows.filter(row => row.event_key === allocation.payout_id),
  }));
  if (lock) {
    // Lock children only after the exact dependency set has been read; serializable transaction protects phantom rows.
    const attemptIds = attemptRows.rows.map(row => row.id);
    const outboxIds = outboxRows.rows.map(row => row.id);
    if (attemptIds.length) await client.query('SELECT id FROM payout_attempts WHERE id = ANY($1::text[]) FOR UPDATE', [attemptIds]);
    if (outboxIds.length) await client.query('SELECT id FROM outbox_events WHERE id = ANY($1::text[]) FOR UPDATE', [outboxIds]);
  }
  return artifacts;
}

function f01DependencyManifest(artifacts) {
  return artifacts.map(row => ({
    earningId: row.earning_id,
    payoutId: row.payout.id,
    allocationId: row.allocation.id,
    attemptIds: row.attempts.map(item => item.id).sort(),
    outboxIds: row.outbox.map(item => item.id).sort(),
    disposition: 'REMOVE_SYNTHETIC_DEV_SETTLEMENT_CHAIN',
    evidenceFingerprint: createHash('sha256').update(JSON.stringify({
      earningId: row.earning_id, payoutId: row.payout.id, allocationId: row.allocation.id,
      attemptIds: row.attempts.map(item => item.id).sort(), outboxIds: row.outbox.map(item => item.id).sort(),
      statuses: [row.payout.status, row.allocation.status, ...row.attempts.map(item => item.status), ...row.outbox.map(item => item.status)],
    })).digest('hex'),
    safetyFingerprint: createHmac('sha256', f01FingerprintKey).update(JSON.stringify({
      earningId: row.earning_id, instructorId: row.instructor_id, grossAmount: row.gross_amount,
      payout: { amount: row.payout.amount, settlementReference: row.payout.settlement_reference,
        destinationBankName: row.payout.destination_snapshot?.bankName,
        destinationAccountHolder: row.payout.destination_snapshot?.accountHolder,
        destinationAccount: row.payout.destination_snapshot?.bankAccount,
        destinationMask: row.payout.destination_snapshot?.bankAccountMasked,
        payoutMask: row.payout.bank_account_masked },
      allocation: { amount: row.allocation.amount, status: row.allocation.status },
      attempts: row.attempts.map(item => ({ id: item.id, status: item.status, amount: item.amount,
        providerReference: item.provider_reference, destinationBankName: item.destination_snapshot?.bankName,
        destinationAccountHolder: item.destination_snapshot?.accountHolder,
        destinationAccount: item.destination_snapshot?.bankAccount,
        destinationMask: item.destination_snapshot?.bankAccountMasked })).sort((a, b) => a.id.localeCompare(b.id)),
      outbox: row.outbox.map(item => ({ id: item.id, topic: item.topic, eventKey: item.event_key,
        dedupeKey: item.dedupe_key, status: item.status, payloadPayoutId: item.payload_payout_id,
        payloadStatus: item.payload_status })).sort((a, b) => a.id.localeCompare(b.id)),
    })).digest('hex'),
  }));
}

async function preflightApply(targets) {
  const clients = new Map();
  try {
    for (const service of ['auth', 'course', 'learning', 'payment', 'platform']) {
      const target = targets.find(item => item.service === service);
      const client = new pg.Client({ connectionString: target.connectionString, connectionTimeoutMillis: 15_000 });
      await client.connect();
      await client.query('BEGIN READ ONLY');
      clients.set(service, client);
    }
    const { rows: earningRows } = await clients.get('payment').query(
      `SELECT id, status, gross_amount::text, platform_fee::text, net_amount::text
       FROM instructor_earnings WHERE id = ANY($1::text[]) ORDER BY id`, [F01_EARNING_IDS],
    );
    const earningIds = assertF01Earnings(earningRows);
    const f01Artifacts = await readF01PayoutArtifacts(clients.get('payment'), earningIds);
    assertF01SyntheticPayoutArtifacts(f01Artifacts, earningIds);
    const payoutIds = f01Artifacts.map(row => row.payout.id);
    const { rows: notificationRows } = payoutIds.length ? await clients.get('platform').query(
      `SELECT id, event_id, type, channel, status, metadata
       FROM notifications WHERE metadata->>'payoutId' = ANY($1::text[]) ORDER BY id`, [payoutIds],
    ) : { rows: [] };
    const notificationIds = assertF01SyntheticNotifications(notificationRows, f01Artifacts);
    const { rows: skillStatusConstraints } = await clients.get('learning').query(
      `SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint
       WHERE conrelid = 'skill_support_requests'::regclass AND conname = 'skill_support_requests_status_check'`,
    );
    if (skillStatusConstraints.length !== 1) throw new Error('Learning skill-support status constraint was not found.');
    assertPersistedSkillSupportStatuses(skillStatusConstraints[0].definition);
    const { rows: learners } = await clients.get('auth').query(
      `SELECT id FROM users WHERE email = ANY($1::text[]) AND role IN ('LEARNER','STUDENT') AND status = 'ACTIVE' ORDER BY email`,
      [['demo-minhanh@nexedu.test', 'demo-baotran@nexedu.test', 'demo-duchuy@nexedu.test', 'demo-thaovy@nexedu.test']],
    );
    if (learners.length !== 4) throw new Error('Expected four active demo Learners for the 12-month cohort.');
    const { rows: courses } = await clients.get('course').query(
      `SELECT c.id, c.title, c.instructor_id AS "instructorId", c.price::text AS price,
        (SELECT v.id FROM course_versions v WHERE v.course_id = c.id AND v.status = 'PUBLISHED'
         ORDER BY v.version_number DESC LIMIT 1) AS "versionId"
       FROM courses c WHERE c.status = 'PUBLISHED' AND c.price > 0
         AND EXISTS (SELECT 1 FROM instructor_profiles ip WHERE ip.instructor_id = c.instructor_id)
         AND EXISTS (SELECT 1 FROM course_versions v WHERE v.course_id = c.id AND v.status = 'PUBLISHED')
       ORDER BY c.created_at, c.id`,
    );
    if (courses.length < 4) throw new Error('Expected paid published demo Courses before the no-order Catalog seed.');
    const learnerIds = learners.map(row => row.id);
    const monthlyEvents = buildMonthlyDemoEvents(new Date(), learnerIds);
    const existingEnrollments = await readExistingDemoLearnerEnrollments(clients.get('learning'),
      learnerIds, courses, monthlyEvents);
    assertExistingEnrollmentOwnership(existingEnrollments, monthlyEvents);
    const financePolicy = await readActiveCommercialPolicy(clients.get('payment'), new Date());
    if (financePolicy.currency !== 'VND') throw new Error('The active Development commercial policy currency is not VND.');
    const reservedPayoutInstructorIds = await readReservedPayoutInstructorIds(clients.get('payment'));
    const financePlan = buildMonthlyDemoOrders(new Date(), learnerIds, courses, financePolicy,
      reservedPayoutInstructorIds, existingEnrollments);
    const financeAssignmentFingerprint = fingerprintFinanceAssignments(financePlan);
    const skillKeys = buildDemoSkillSupportKeys(monthlyEvents);
    const uniqueKeySnapshot = await readDemoUniqueKeySnapshot(clients.get('payment'), clients.get('learning'), financePlan, skillKeys);
    assertDemoUniqueKeyRows(uniqueKeySnapshot, financePlan, skillKeys);
    const { rows: fixtureRows } = await clients.get('learning').query(
      `SELECT id, status, label, normalized_label, created_at
       FROM skill_support_requests
       WHERE status = 'OPEN'
         AND created_at >= $1::timestamptz AND created_at < $2::timestamptz
       AND label ~* '^stabilization-'
       ORDER BY created_at, id`, ['2026-12-04T17:00:00.000Z', '2026-12-05T17:00:00.000Z'],
    );
    return { earningIds, f01Artifacts: f01DependencyManifest(f01Artifacts), notificationIds,
      reservedPayoutInstructorIds,
      existingEnrollmentFingerprint: fingerprintExistingEnrollments(existingEnrollments),
      financeAssignmentFingerprint,
      uniqueKeyFingerprint: fingerprintDemoUniqueKeys(uniqueKeySnapshot),
      skillKeysFingerprint: createHash('sha256').update(JSON.stringify(skillKeys)).digest('hex'),
      financePlan: { months: financePlan.length, payoutEligibleCourses: courses.filter(course => {
        const [whole, fractional = ''] = String(course.price).split('.');
        const gross = BigInt(whole) * 100n + BigInt(fractional.padEnd(2, '0'));
        const share = BigInt(Math.round(Number(financePolicy.revenueSharePct) * 10_000));
        const net = (gross * share + 5_000n) / 10_000n;
        return net >= BigInt(Math.round(Number(financePolicy.payoutMinimum) * 100))
          && net <= BigInt(Math.round(Number(financePolicy.payoutMaximum) * 100));
        }).length, reservedPayoutInstructors: reservedPayoutInstructorIds.length,
        payoutCreators: [...new Set(financePlan.filter(order => ['PENDING', 'APPROVED'].includes(order.payoutStatus))
          .map(order => order.instructorId))].length },
      fixtureIds: fixtureRows.filter(isF05FixtureRequest).map(row => row.id) };
  } finally {
    for (const client of clients.values()) {
      try { await client.query('ROLLBACK'); } catch { /* Preserve the sanitized preflight result. */ }
      await client.end();
    }
  }
}

export async function readAiAccounting(client) {
  const [requests, attempts] = await Promise.all([
    client.query(`SELECT id, caller_service, request_id, status, dispatch_generation,
      provider, project_id, model, created_at, updated_at FROM ai_provider_requests ORDER BY id`),
    client.query(`SELECT id, request_row_id, attempt_id, phase, dispatch_state, reservation_id,
      reserved_input_tokens, observed_input_tokens, reserved_output_tokens, observed_output_tokens,
      reserved_usd_micros::text, observed_usd_micros::text, outcome, created_at, settled_at
      FROM ai_provider_attempts ORDER BY id`),
  ]);
  return fingerprintAiAccounting({ requests: requests.rows, attempts: attempts.rows });
}

export async function readGlobalDisplayCandidates(clients) {
  const users = await clients.get('auth').query(
    `SELECT id, username, name, role::text AS role, status::text AS status FROM users ORDER BY role, status, id`,
  );
  const instructorRequestsResult = await clients.get('auth').query(
    `SELECT r.id, r.user_id, r.full_name, u.name AS user_name FROM instructor_requests r LEFT JOIN users u ON u.id = r.user_id ORDER BY r.id`,
  );
  const personalRoadmaps = await clients.get('learning').query(
    'SELECT id, owner_id, title, status, revision FROM personal_roadmaps ORDER BY id',
  );
  const technicalUsers = users.rows.filter(isTechnicalDemoUser);
  const technicalInstructorRequests = instructorRequestsResult.rows.filter(isTechnicalDemoInstructorRequest);
  const course = clients.get('course');
  const courses = await course.query(`SELECT c.id, c.title, c.status, c.instructor_id FROM courses c WHERE c.status = 'ARCHIVED'
    AND c.instructor_id LIKE 'nexedu-scenario-%' AND c.title ~* '^Creator regression [0-9a-f]{8} .+$' ORDER BY c.id`);
  const creatorPaths = await course.query(`SELECT id, creator_id, status, draft_document->>'title' AS title, public_snapshot
    FROM creator_learning_paths WHERE status = 'ARCHIVED' AND creator_id LIKE 'nexedu-scenario-%'
      AND draft_document->>'title' ~* '^Creator regression [0-9a-f]{8} .+$' ORDER BY id`);
  const creatorProfiles = await course.query('SELECT instructor_id, display_name FROM instructor_profiles ORDER BY instructor_id');
  const pathRows = creatorPaths.rows.filter(row => /^Creator regression [0-9a-f]{8} .+$/i.test(row.title ?? ''));
  const profileCandidates = creatorProfiles.rows.filter(row => isTechnicalDemoProfile(row)
    || technicalUsers.some(user => user.role === 'CREATOR' && user.id === row.instructor_id));
  const candidateUserIds = new Set(technicalUsers.map(user => user.id));
  const candidateProfileIds = new Set(profileCandidates.map(profile => profile.instructor_id));
  return {
    users: technicalUsers,
    instructorRequests: technicalInstructorRequests,
    creatorProfiles: profileCandidates,
    reservedDisplayNames: [
      ...users.rows.filter(user => !candidateUserIds.has(user.id)).map(user => user.name),
      ...creatorProfiles.rows.filter(profile => !candidateProfileIds.has(profile.instructor_id)).map(profile => profile.display_name),
    ],
    personalRoadmaps: personalRoadmaps.rows.filter(isTechnicalDemoPersonalRoadmap),
    reservedRoadmapTitles: personalRoadmaps.rows.filter(row => !isTechnicalDemoPersonalRoadmap(row))
      .map(({ owner_id, title }) => ({ owner_id, title })),
    courses: courses.rows.filter(isTechnicalDemoCourse),
    creatorPaths: pathRows.filter(row => row.public_snapshot === null),
    protectedCreatorPathSnapshots: pathRows.filter(row => row.public_snapshot !== null),
  };
}

async function applyGlobalDisplayRefinements(clients, candidates, now) {
  const nameAssignments = buildNaturalDemoNameAssignments(candidates);
  const roadmapTitleAssignments = buildPersonalRoadmapTitleAssignments(candidates);
  for (const user of candidates.users) {
    const name = nameAssignments.get(user.id);
    const result = await clients.get('auth').query(
      `UPDATE users SET name = $2, updated_at = $3 WHERE id = $1 AND name = $4`, [user.id, name, now, user.name],
    );
    if (result.rowCount !== 1) throw new Error('A selected Development user changed during display refinement; transaction rolled back.');
  }
  for (const reqRow of candidates.instructorRequests ?? []) {
    const nextName = resolveInstructorRequestDisplayName(reqRow, nameAssignments);
    const result = await clients.get('auth').query(
      `UPDATE instructor_requests SET full_name = $2 WHERE id = $1 AND full_name = $3`,
      [reqRow.id, nextName, reqRow.full_name],
    );
    if (result.rowCount !== 1) throw new Error('A selected Development instructor request changed during display refinement; transaction rolled back.');
  }
  for (const profile of candidates.creatorProfiles) {
    const displayName = nameAssignments.get(profile.instructor_id);
    const result = await clients.get('course').query(
      'UPDATE instructor_profiles SET display_name = $2, updated_at = $3 WHERE instructor_id = $1 AND display_name = $4',
      [profile.instructor_id, displayName, now, profile.display_name],
    );
    if (result.rowCount !== 1) throw new Error('A selected Development Creator profile changed during display refinement; transaction rolled back.');
  }
  const personalRoadmaps = [...candidates.personalRoadmaps].sort((a, b) => a.id.localeCompare(b.id));
  for (const [index, roadmap] of personalRoadmaps.entries()) {
    const result = await clients.get('learning').query(
      'UPDATE personal_roadmaps SET title = $2, updated_at = $3 WHERE id = $1 AND title = $4',
      [roadmap.id, roadmapTitleAssignments.get(roadmap.id), now, roadmap.title],
    );
    if (result.rowCount !== 1) throw new Error('A selected Development roadmap changed; transaction rolled back.');
  }
  return {
    users: candidates.users.length,
    instructorRequests: (candidates.instructorRequests ?? []).length,
    creatorProfiles: candidates.creatorProfiles.length,
    courses: candidates.courses.length,
    creatorPathDraftTitles: 0,
    deferredCreatorPathDraftTitles: candidates.creatorPaths.length,
    protectedCreatorPathSnapshots: candidates.protectedCreatorPathSnapshots.length,
    personalRoadmaps: candidates.personalRoadmaps.length,
  };
}

export function displayCandidateCounts(candidates) {
  return Object.fromEntries(['users', 'instructorRequests', 'creatorProfiles', 'personalRoadmaps', 'courses', 'creatorPaths', 'protectedCreatorPathSnapshots']
    .map(key => [key, (candidates[key] ?? []).length]));
}

export function buildDisplayCandidateManifest(candidates) {
  const hash = value => createHash('sha256').update(String(value)).digest('hex');
  const nameAssignments = buildNaturalDemoNameAssignments(candidates);
  const roadmapTitleAssignments = buildPersonalRoadmapTitleAssignments(candidates);
  const entries = [];
  for (const row of candidates.users) entries.push({
    id: row.id, owner: 'auth', field: 'users.name', beforeHash: hash(row.name), afterHash: hash(nameAssignments.get(row.id)),
    disposition: 'REFINE', reason: 'Scenario identity; display name only. Username, credentials, role and status stay unchanged.',
  });
  for (const row of candidates.instructorRequests ?? []) entries.push({
    id: row.id, owner: 'auth', field: 'instructor_requests.full_name', beforeHash: hash(row.full_name),
    afterHash: hash(resolveInstructorRequestDisplayName(row, nameAssignments)),
    disposition: 'REFINE', reason: 'Mutable Creator application projection synced to natural user display name.',
  });
  for (const row of candidates.creatorProfiles) entries.push({
    id: row.instructor_id, owner: 'course', field: 'instructor_profiles.display_name',
    beforeHash: hash(row.display_name), afterHash: hash(nameAssignments.get(row.instructor_id)), disposition: 'REFINE',
    reason: 'Mutable Creator display name only; account, access, courses and Path links stay unchanged.',
  });
  for (const row of candidates.courses) entries.push({
    id: row.id, owner: 'course', field: 'courses.title', beforeHash: hash(row.title), afterHash: hash(row.title),
    disposition: 'DEFER', reason: 'Course display changes are outside the current user-approved data scope.',
  });
  for (const row of candidates.creatorPaths) entries.push({
    id: row.id, owner: 'course', field: 'creator_learning_paths.draft_document.title',
    beforeHash: hash(row.title), afterHash: hash(row.title), disposition: 'DEFER',
    reason: 'Creator Path display changes are outside the current user-approved data scope.',
  });
  for (const row of candidates.personalRoadmaps) entries.push({
    id: row.id, owner: 'learning', field: 'personal_roadmaps.title', beforeHash: hash(row.title),
    afterHash: hash(roadmapTitleAssignments.get(row.id)), disposition: 'REFINE',
    reason: 'Exact generated title pattern; document, state and canonical references stay unchanged.',
  });
  for (const row of candidates.protectedCreatorPathSnapshots) entries.push({
    id: row.id, owner: 'course', field: 'creator_learning_paths.public_snapshot.title',
    beforeHash: hash(row.public_snapshot?.title ?? ''), afterHash: hash(row.public_snapshot?.title ?? ''),
    disposition: 'DEFER', reason: 'Creator Path display changes are outside the current user-approved data scope; published snapshot is also immutable.',
  });
  return entries.sort((a, b) => a.owner.localeCompare(b.owner) || a.id.localeCompare(b.id) || a.field.localeCompare(b.field));
}

export function fingerprintDisplayManifest(entries) {
  return createHash('sha256').update(JSON.stringify(entries)).digest('hex');
}

export function fingerprintDisplayCandidates(candidates) {
  const stable = Object.fromEntries(['users', 'instructorRequests', 'creatorProfiles', 'personalRoadmaps', 'courses', 'creatorPaths', 'protectedCreatorPathSnapshots'].map(key => [key,
    [...(candidates[key] ?? [])].map(row => ({ id: row.id ?? row.instructor_id, display: row.name ?? row.title ?? row.display_name ?? row.full_name,
      immutableSnapshot: row.public_snapshot ? createHash('sha256').update(JSON.stringify(row.public_snapshot)).digest('hex') : null,
    })).sort((a, b) => a.id.localeCompare(b.id))]));
  return createHash('sha256').update(JSON.stringify(stable)).digest('hex');
}

async function fingerprintDisplayAccountIdentity(client, userIds) {
  if (!userIds.length) return createHmac('sha256', f01FingerprintKey).update('[]').digest('hex');
  const { rows } = await client.query(
    `SELECT id, username, password, role::text AS role, status::text AS status,
      source_type, auth_version, password_set_at FROM users WHERE id = ANY($1::text[]) ORDER BY id`, [userIds],
  );
  return createHmac('sha256', f01FingerprintKey).update(JSON.stringify(rows)).digest('hex');
}

export function fingerprintProtectedPathSnapshots(candidates) {
  const rows = [...candidates.protectedCreatorPathSnapshots].map(row => ({
    id: row.id, snapshot: createHash('sha256').update(JSON.stringify(row.public_snapshot)).digest('hex'),
  })).sort((a, b) => a.id.localeCompare(b.id));
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

function assertNoRemainingDisplayCandidates(candidates) {
  const mutableCounts = displayCandidateCounts(candidates);
  delete mutableCounts.courses;
  delete mutableCounts.creatorPaths;
  delete mutableCounts.protectedCreatorPathSnapshots;
  if (Object.values(mutableCounts).some(count => count > 0)) {
    throw new Error(`Technical Development display candidates remain after refinement (${JSON.stringify(mutableCounts)}); transaction rolled back.`);
  }
}

async function readActiveCommercialPolicy(client, now) {
  const { rows } = await client.query(
    `SELECT id, version, revenue_share_pct::text AS "revenueSharePct",
      platform_fee_pct::text AS "platformFeePct", currency,
      payout_minimum::text AS "payoutMinimum", payout_maximum::text AS "payoutMaximum"
     FROM commercial_policies
     WHERE status = 'ACTIVE' AND effective_from <= $1
       AND (effective_to IS NULL OR effective_to > $1)
     ORDER BY effective_from DESC LIMIT 1`, [now],
  );
  if (rows[0]) return rows[0];
  const parsedEnvShare = process.env.PAYMENT_INSTRUCTOR_SHARE_RATIO ? Number(process.env.PAYMENT_INSTRUCTOR_SHARE_RATIO) : 0.7;
  const revenueSharePct = Number.isFinite(parsedEnvShare) && parsedEnvShare > 0 && parsedEnvShare < 1 ? parsedEnvShare : 0.7;
  return {
    id: null,
    version: 'platform-default.v1',
    revenueSharePct,
    platformFeePct: Number((1 - revenueSharePct).toFixed(4)),
    currency: 'VND',
    payoutMinimum: 50_000,
    payoutMaximum: 10_000_000,
  };
}

async function readReservedPayoutInstructorIds(client) {
  const activePayoutIds = buildMonthBuckets().filter((_, index) => [0, 1, 2].includes(index))
    .map(month => `admin-demo-v1-payout-${month}`);
  const { rows } = await client.query(
    `SELECT DISTINCT instructor_id FROM payouts
     WHERE status IN ('PENDING', 'APPROVED') AND id <> ALL($1::text[])`, [activePayoutIds],
  );
  return rows.map(row => row.instructor_id);
}

async function readDemoCohortReadback(clients, monthlyOrders, f05WindowRows, protectedPathSnapshotsFingerprint, f01Dependencies) {
  const orderIds = monthlyOrders.map(order => order.orderId);
  const paidOrderIds = monthlyOrders.filter(order => order.paidAt).map(order => order.orderId);
  const payoutIds = monthlyOrders.filter(order => order.payoutStatus).map(order => `admin-demo-v1-payout-${order.month}`);
  const [orders, earnings, refunds, enrollments, sources, skills, payouts, f01Residual] = await Promise.all([
    clients.get('payment').query(`SELECT status, COUNT(*)::int AS count,
      COUNT(*) FILTER (WHERE paid_at IS NOT NULL)::int AS paid_date_count,
      COUNT(*) FILTER (WHERE currency <> 'VND' OR provider_transaction_id IS NOT NULL)::int AS unexpected_external_rows
      FROM orders WHERE id = ANY($1::text[]) GROUP BY status ORDER BY status`, [orderIds]),
    clients.get('payment').query(`SELECT COUNT(*)::int AS count,
      COUNT(*) FILTER (WHERE e.instructor_id <> o.instructor_id OR e.course_id <> o.course_id
        OR e.gross_amount <> o.amount OR e.gross_amount <> e.platform_fee + e.net_amount)::int AS mismatch_count
      FROM instructor_earnings e JOIN orders o ON o.id = e.order_id WHERE o.id = ANY($1::text[])`, [paidOrderIds]),
    clients.get('payment').query(`SELECT COUNT(*)::int AS count,
      COUNT(*) FILTER (WHERE requested_by <> 'nexedu-canonical-admin' OR execution_pending_at < requested_at
        OR confirmed_at < execution_pending_at)::int AS chronology_or_actor_mismatches
      FROM refunds WHERE order_id = ANY($1::text[])`, [orderIds]),
    clients.get('learning').query(`SELECT order_id, user_id, course_id, revoked_at FROM enrollments
      WHERE order_id = ANY($1::text[]) ORDER BY order_id`, [paidOrderIds]),
    clients.get('learning').query(`SELECT source_id, COUNT(*)::int AS count,
      COUNT(*) FILTER (WHERE revoked_at IS NOT NULL)::int AS revoked_count
      FROM enrollment_entitlement_sources WHERE source_id = ANY($1::text[]) GROUP BY source_id`, [paidOrderIds]),
    clients.get('learning').query(`SELECT status, source, COUNT(*)::int AS count FROM skill_support_requests
      WHERE id = ANY($1::text[]) GROUP BY status, source ORDER BY status, source`,
      [buildMonthBuckets().map(month => `admin-demo-v1-skill-${month}`)]),
    clients.get('payment').query(`SELECT p.id, p.status, p.instructor_id, p.amount::text,
      COUNT(a.id)::int AS allocation_count,
      COUNT(*) FILTER (WHERE a.status <> CASE WHEN p.status = 'PAID' THEN 'SETTLED'
        WHEN p.status = 'REJECTED' THEN 'RELEASED' ELSE 'RESERVED' END)::int AS allocation_state_mismatches,
      COUNT(*) FILTER (WHERE e.instructor_id <> p.instructor_id OR a.amount <> p.amount)::int AS owner_amount_mismatches
      FROM payouts p LEFT JOIN payout_allocations a ON a.payout_id = p.id
      LEFT JOIN instructor_earnings e ON e.id = a.earning_id
      WHERE p.id = ANY($1::text[]) GROUP BY p.id ORDER BY p.id`, [payoutIds]),
    clients.get('payment').query(`SELECT
      (SELECT COUNT(*)::int FROM instructor_earnings WHERE id = ANY($1::text[])) AS earnings,
      (SELECT COUNT(*)::int FROM payouts WHERE id = ANY($2::text[])) AS payouts,
      (SELECT COUNT(*)::int FROM payout_allocations WHERE id = ANY($3::text[])) AS allocations,
      (SELECT COUNT(*)::int FROM payout_attempts WHERE id = ANY($4::text[])) AS attempts,
      (SELECT COUNT(*)::int FROM outbox_events WHERE id = ANY($5::text[])) AS outbox`,
      [F01_EARNING_IDS, f01Dependencies.map(row => row.payoutId),
        f01Dependencies.map(row => row.allocationId), f01Dependencies.flatMap(row => row.attemptIds),
        f01Dependencies.flatMap(row => row.outboxIds)]),
  ]);
  const orderCounts = Object.fromEntries(orders.rows.map(row => [row.status, row.count]));
  const expectedOrderCounts = { COMPLETED: 7, EXPIRED: 2, PENDING: 1, REFUNDED: 2 };
  if (Object.keys(orderCounts).length !== Object.keys(expectedOrderCounts).length
    || Object.entries(expectedOrderCounts).some(([status, count]) => orderCounts[status] !== count)
    || orders.rows.reduce((sum, row) => sum + Number(row.unexpected_external_rows), 0) !== 0
    || Number(earnings.rows[0]?.count) !== 9 || Number(earnings.rows[0]?.mismatch_count) !== 0
    || Number(refunds.rows[0]?.count) !== 2 || Number(refunds.rows[0]?.chronology_or_actor_mismatches) !== 0
    || enrollments.rows.length !== 9 || sources.rows.length !== 9 || payouts.rows.length !== 3
    || payouts.rows.some(row => Number(row.allocation_count) !== 1 || Number(row.allocation_state_mismatches)
      || Number(row.owner_amount_mismatches))) {
    throw new Error(`12-month demo owner readback failed safe checks: orders=${JSON.stringify(orderCounts)}; earnings=${JSON.stringify(earnings.rows[0])}; refunds=${JSON.stringify(refunds.rows[0])}; enrollments=${enrollments.rows.length}; sources=${sources.rows.length}; payouts=${JSON.stringify(payouts.rows.map(row => ({ status: row.status, allocations: row.allocation_count, allocationStateMismatches: row.allocation_state_mismatches, ownerAmountMismatches: row.owner_amount_mismatches })))}.`);
  }
  const enrollmentByOrder = new Map(enrollments.rows.map(row => [row.order_id, row]));
  const expectedEntitlements = monthlyOrders.filter(order => order.paidAt);
  const entitlementMismatches = expectedEntitlements.filter(order => {
    const enrollment = enrollmentByOrder.get(order.orderId);
    return !enrollment || enrollment.user_id !== order.userId || enrollment.course_id !== order.courseId
      || Boolean(enrollment.revoked_at) !== (order.status === 'REFUNDED');
  }).length;
  const revokedSources = sources.rows.reduce((sum, row) => sum + Number(row.revoked_count), 0);
  const sumVnd = key => monthlyOrders.filter(order => order.paidAt).reduce((sum, order) => {
    const [whole, fractional = ''] = String(order[key]).split('.');
    return sum + BigInt(whole) * 100n + BigInt(fractional.padEnd(2, '0'));
  }, 0n);
  const paidGmvCents = sumVnd('amount');
  const paidPlatformFeeCents = sumVnd('platformFee');
  const statusCounts = Object.fromEntries(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].map(status => [status,
    skills.rows.filter(row => row.status === status).reduce((sum, row) => sum + Number(row.count), 0)]));
  const sourceCounts = Object.fromEntries(['AI', 'CV_JD', 'CAREER', 'MY_ROADMAP'].map(source => [source,
    skills.rows.filter(row => row.source === source).reduce((sum, row) => sum + Number(row.count), 0)]));
  const f01Zero = Object.values(f01Residual.rows[0]).every(value => Number(value) === 0);
  const f05Count = f05WindowRows.filter(isF05FixtureRequest).length;
  if (entitlementMismatches || revokedSources !== 2 || Object.values(statusCounts).some(count => count !== 3)
    || Object.values(sourceCounts).some(count => count !== 3) || !f01Zero || f05Count !== 0) {
    throw new Error('12-month demo post-seed readback found missing access/source coverage, remaining cleanup, or mismatched Skill Support counts.');
  }
  return {
    ordersByStatus: orderCounts,
    paidAtRows: orders.rows.reduce((sum, row) => sum + Number(row.paid_date_count), 0),
    paidOrderGmvVnd: Number(paidGmvCents / 100n) + Number(paidGmvCents % 100n) / 100,
    paidOrderPlatformFeeVnd: Number(paidPlatformFeeCents / 100n) + Number(paidPlatformFeeCents % 100n) / 100,
    completedRefundedEarnings: earnings.rows[0].count,
    earningLinkMismatches: earnings.rows[0].mismatch_count,
    refundRows: refunds.rows[0].count,
    refundChronologyOrActorMismatches: refunds.rows[0].chronology_or_actor_mismatches,
    enrollments: enrollments.rows.length,
    entitlementLinkMismatches: entitlementMismatches,
    entitlementSources: sources.rows.length,
    revokedRefundSources: revokedSources,
    skillRequestsByStatus: statusCounts,
    skillRequestsBySource: sourceCounts,
    payoutsById: payouts.rows.map(row => ({ id: row.id, status: row.status,
      allocationCount: row.allocation_count, allocationStateMismatches: row.allocation_state_mismatches,
      ownerAmountMismatches: row.owner_amount_mismatches })),
    f01ResidualRows: f01Residual.rows[0],
    currentF05Candidates: f05Count,
    protectedPathSnapshotsFingerprint: protectedPathSnapshotsFingerprint,
  };
}

async function main(argv = process.argv.slice(2)) {
  const { apply, displayOnly = false, cleanupSkillFixtures = false } = parseRunOptions(argv);
  const targetOwners = cleanupSkillFixtures ? ['learning', 'ai'] : displayOnly ? ['auth', 'course', 'learning'] : requiredOwners;
  const targets = await resolveAndVerifyDevelopmentTargets(targetOwners, { projectRoot: root });
  const applyPreflight = displayOnly || cleanupSkillFixtures ? null : await preflightApply(targets);
  const clients = new Map();
  const writeOwners = new Set(apply
    ? (cleanupSkillFixtures ? ['learning'] : displayOnly ? ['auth', 'course', 'learning'] : ['auth', 'course', 'learning', 'payment', 'platform'])
    : []);
  try {
    for (const target of targets) {
      const client = new pg.Client({ connectionString: target.connectionString, connectionTimeoutMillis: 15_000 });
      await client.connect();
      await client.query(writeOwners.has(target.service) ? 'BEGIN ISOLATION LEVEL SERIALIZABLE' : 'BEGIN READ ONLY');
      clients.set(target.service, client);
    }

    if (cleanupSkillFixtures) {
      const aiBefore = await readAiAccounting(clients.get('ai'));
      const learning = clients.get('learning');
      const { rows } = await learning.query(`SELECT id, status, label FROM skill_support_requests ORDER BY id`);
      const targetsToRemove = rows.filter(isResidualSkillSupportFixture);
      let deletedCount = 0;
      if (apply && targetsToRemove.length) {
        const res = await learning.query(`DELETE FROM skill_support_requests WHERE id = ANY($1::text[])`, [targetsToRemove.map(r => r.id)]);
        deletedCount = res.rowCount ?? 0;
      }
      const { rows: afterRows } = await learning.query(`SELECT id, status, label FROM skill_support_requests ORDER BY id`);
      const remainingMatched = afterRows.filter(isResidualSkillSupportFixture).length;
      if (apply && (deletedCount !== targetsToRemove.length || remainingMatched !== 0)) {
        throw new Error('Residual skill fixture cleanup verification failed; transaction rolled back.');
      }
      assertAiAccountingUnchanged(aiBefore, await readAiAccounting(clients.get('ai')));
      if (apply) await learning.query('COMMIT');
      process.stdout.write(`${JSON.stringify({
        mode: apply ? 'CLEANUP-SKILL-FIXTURES APPLY' : 'CLEANUP-SKILL-FIXTURES DRY-RUN',
        matched: targetsToRemove.length,
        deleted: deletedCount,
        remainingTotal: afterRows.length,
        remainingMatched,
      }, null, 2)}\n`);
      return;
    }

    if (displayOnly) {
      const now = new Date();
      const candidates = await readGlobalDisplayCandidates(clients);
      const beforeFingerprint = fingerprintDisplayCandidates(candidates);
      const manifest = buildDisplayCandidateManifest(candidates);
      const manifestFingerprint = fingerprintDisplayManifest(manifest);
      const protectedSnapshotFingerprint = fingerprintProtectedPathSnapshots(candidates);
      const manifestPath = '.superpowers/sdd/NEXEDU-ADMIN-DASHBOARD-AND-DEMO-DATA-MASTER-PLAN/display-candidate-manifest.json';
      const manifestFile = path.join(root, manifestPath);
      writeFileSync(manifestFile, `${JSON.stringify({
        generatedAt: now.toISOString(), mode: apply ? 'DISPLAY-ONLY APPLY-PREFLIGHT' : 'DISPLAY-ONLY DRY-RUN',
        candidateFingerprint: beforeFingerprint, protectedSnapshotFingerprint, manifestFingerprint, entries: manifest,
      }, null, 2)}\n`, 'utf8');
      const identityFingerprintBefore = apply
        ? await fingerprintDisplayAccountIdentity(clients.get('auth'), candidates.users.map(user => user.id)) : undefined;
      const updated = apply ? await applyGlobalDisplayRefinements(clients, candidates, now) : undefined;
      const remaining = apply ? await readGlobalDisplayCandidates(clients) : candidates;
      if (apply) {
        assertNoRemainingDisplayCandidates(remaining);
        if (identityFingerprintBefore !== await fingerprintDisplayAccountIdentity(clients.get('auth'), candidates.users.map(user => user.id))) {
          throw new Error('A Development account login, credential or role field changed during display refinement; transaction rolled back.');
        }
        if (fingerprintProtectedPathSnapshots(remaining) !== protectedSnapshotFingerprint) {
          throw new Error('An immutable published Path snapshot changed during display refinement; transaction rolled back.');
        }
      }
      for (const owner of writeOwners) await clients.get(owner).query('COMMIT');
      process.stdout.write(`${JSON.stringify({
        mode: apply ? 'DISPLAY-ONLY APPLY' : 'DISPLAY-ONLY DRY RUN',
        verifiedOwners: targets.map(({ service, database }) => ({ service, database })),
        candidates: displayCandidateCounts(candidates), updated,
        remaining: displayCandidateCounts(remaining), beforeFingerprint,
        afterFingerprint: fingerprintDisplayCandidates(remaining), manifestEntries: manifest.length, manifestFingerprint,
        protectedSnapshotFingerprint, manifestPath, identityFieldsPreserved: apply ? true : undefined,
      }, null, 2)}\n`);
      return;
    }

    const aiBefore = await readAiAccounting(clients.get('ai'));
    const f01 = await clients.get('payment').query(
      `SELECT id, status, gross_amount::text, platform_fee::text, net_amount::text
       FROM instructor_earnings WHERE id = ANY($1::text[]) ORDER BY id`, [F01_EARNING_IDS],
    );
    const f05Window = await clients.get('learning').query(
      `SELECT id, status, label, normalized_label, created_at
       FROM skill_support_requests
       WHERE status = 'OPEN'
         AND created_at >= $1::timestamptz AND created_at < $2::timestamptz
         AND label ~* '^stabilization-'
       ORDER BY created_at, id`, ['2026-12-04T17:00:00.000Z', '2026-12-05T17:00:00.000Z'],
    );
    const f05 = f05Window.rows.filter(isF05FixtureRequest);
    const learners = await clients.get('auth').query(
      `SELECT id, name FROM users WHERE email = ANY($1::text[]) AND role IN ('LEARNER','STUDENT') AND status = 'ACTIVE' ORDER BY email`,
      [['demo-minhanh@nexedu.test', 'demo-baotran@nexedu.test', 'demo-duchuy@nexedu.test', 'demo-thaovy@nexedu.test']],
    );
    if (apply && learners.rowCount !== 4) throw new Error('Expected four active existing Development demo Learners.');
    const catalogCourses = await clients.get('course').query(
      `SELECT c.id, c.title, c.instructor_id AS "instructorId", c.price::text AS price,
        (SELECT v.id FROM course_versions v WHERE v.course_id = c.id AND v.status = 'PUBLISHED'
         ORDER BY v.version_number DESC LIMIT 1) AS "versionId"
       FROM courses c WHERE c.status = 'PUBLISHED' AND c.price > 0
         AND EXISTS (SELECT 1 FROM instructor_profiles ip WHERE ip.instructor_id = c.instructor_id)
         AND EXISTS (SELECT 1 FROM course_versions v WHERE v.course_id = c.id AND v.status = 'PUBLISHED')
       ORDER BY c.created_at, c.id`,
    );
    if (apply && catalogCourses.rowCount < 4) throw new Error('Expected at least four existing paid published Development demo Courses.');
    const canonicalItems = await clients.get('course').query(
      `SELECT item->>'id' AS id FROM roadmap_catalog_state state
       CROSS JOIN LATERAL jsonb_array_elements(state.published_dataset->'items') item
       WHERE state.id = 'canonical' AND state.published_dataset IS NOT NULL
       ORDER BY item->>'id' LIMIT 1`,
    );
    if (apply && !canonicalItems.rowCount) throw new Error('A published canonical Item is required for linked demo skill requests.');
    const now = new Date();
    const commercialPolicy = await readActiveCommercialPolicy(clients.get('payment'), now);
    if (commercialPolicy.currency !== 'VND') throw new Error('The active Development commercial policy currency is not VND.');
    const learnerIds = learners.rows.map(row => row.id);
    const monthlyEvents = buildMonthlyDemoEvents(now, learnerIds);
    const existingEnrollments = await readExistingDemoLearnerEnrollments(clients.get('learning'), learnerIds,
      catalogCourses.rows, monthlyEvents);
    assertExistingEnrollmentOwnership(existingEnrollments, monthlyEvents);
    const existingEnrollmentFingerprint = fingerprintExistingEnrollments(existingEnrollments);
    if (apply && existingEnrollmentFingerprint !== applyPreflight.existingEnrollmentFingerprint) {
      throw new Error('Existing Learner/Course entitlement set changed since guarded preflight; no seed rows written.');
    }
    const reservedPayoutInstructorIds = await readReservedPayoutInstructorIds(clients.get('payment'));
    const monthlyOrders = buildMonthlyDemoOrders(now, learnerIds, catalogCourses.rows, commercialPolicy,
      reservedPayoutInstructorIds, existingEnrollments);
    const financeAssignmentFingerprint = fingerprintFinanceAssignments(monthlyOrders);
    if (apply && financeAssignmentFingerprint !== applyPreflight.financeAssignmentFingerprint) {
      throw new Error('Demo finance assignments changed since guarded preflight; no seed rows written.');
    }
    const skillKeys = buildDemoSkillSupportKeys(monthlyEvents);
    const uniqueKeySnapshot = await readDemoUniqueKeySnapshot(
      clients.get('payment'), clients.get('learning'), monthlyOrders, skillKeys,
    );
    assertDemoUniqueKeyRows(uniqueKeySnapshot, monthlyOrders, skillKeys);
    const uniqueKeyFingerprint = fingerprintDemoUniqueKeys(uniqueKeySnapshot);
    if (apply && uniqueKeyFingerprint !== applyPreflight.uniqueKeyFingerprint) {
      throw new Error('Payment/Skill Support unique-key set changed since guarded preflight; no seed rows written.');
    }
    if (apply && createHash('sha256').update(JSON.stringify(skillKeys)).digest('hex') !== applyPreflight.skillKeysFingerprint) {
      throw new Error('Skill Support month/owner key assignment changed since guarded preflight; no seed rows written.');
    }
    const displayCandidates = await readGlobalDisplayCandidates(clients);
    const displayManifest = buildDisplayCandidateManifest(displayCandidates);
    const displayManifestFingerprint = fingerprintDisplayManifest(displayManifest);
    const displayBeforeFingerprint = fingerprintDisplayCandidates(displayCandidates);
    const protectedPathSnapshotFingerprint = fingerprintProtectedPathSnapshots(displayCandidates);
    const reportDir = path.join(root, '.superpowers', 'sdd', 'NEXEDU-ADMIN-DASHBOARD-AND-DEMO-DATA-MASTER-PLAN');
    const displayManifestEnvelope = {
      generatedAt: now.toISOString(), mode: apply ? 'APPLY-PREFLIGHT' : 'DRY-RUN',
      candidateFingerprint: displayBeforeFingerprint, protectedSnapshotFingerprint: protectedPathSnapshotFingerprint,
      manifestFingerprint: displayManifestFingerprint, entries: displayManifest,
    };
    if (displayManifest.some(entry => entry.disposition === 'REFINE')) {
      writeFileSync(path.join(reportDir, 'display-candidate-manifest.json'), `${JSON.stringify(displayManifestEnvelope, null, 2)}\n`, 'utf8');
    }
    const f01ManifestEnvelope = {
      generatedAt: now.toISOString(), mode: apply ? 'APPLY-PREFLIGHT' : 'DRY-RUN',
      disposition: 'REMOVE ONLY IF ALL SYNTHETIC DEVELOPMENT GUARDS MATCH',
      entries: applyPreflight.f01Artifacts,
      inAppNotificationIds: applyPreflight.notificationIds,
      fingerprint: createHash('sha256').update(JSON.stringify({
        entries: applyPreflight.f01Artifacts, inAppNotificationIds: applyPreflight.notificationIds,
      })).digest('hex'),
    };
    if (applyPreflight.f01Artifacts.length) {
      writeFileSync(path.join(reportDir, 'f01-dependency-manifest.json'), `${JSON.stringify(f01ManifestEnvelope, null, 2)}\n`, 'utf8');
    }
    let displayApplied;
    let displayRemaining = displayCandidates;
    let appliedF01Dependencies;
    let appliedF01Notifications = 0;
    if (apply) {
      const earningIds = assertF01Earnings(f01.rows);
      const payment = clients.get('payment');
      const currentReservedPayoutInstructorIds = await readReservedPayoutInstructorIds(payment);
      if (JSON.stringify([...currentReservedPayoutInstructorIds].sort())
        !== JSON.stringify([...applyPreflight.reservedPayoutInstructorIds].sort())) {
        throw new Error('Existing open payout creator set changed since guarded preflight; transaction rolled back.');
      }
      const f01Artifacts = await readF01PayoutArtifacts(payment, earningIds, { lock: true });
      assertF01SyntheticPayoutArtifacts(f01Artifacts, earningIds);
      const dependencyManifest = f01DependencyManifest(f01Artifacts);
      if (JSON.stringify(dependencyManifest) !== JSON.stringify(applyPreflight.f01Artifacts)) {
        throw new Error('F01 payout dependency set changed since read-only preflight; transaction rolled back.');
      }
      const payoutIds = f01Artifacts.map(row => row.payout.id);
      const { rows: notificationRows } = payoutIds.length ? await clients.get('platform').query(
        `SELECT id, event_id, type, channel, status, metadata FROM notifications
         WHERE metadata->>'payoutId' = ANY($1::text[]) ORDER BY id FOR UPDATE`, [payoutIds],
      ) : { rows: [] };
      const notificationIds = assertF01SyntheticNotifications(notificationRows, f01Artifacts);
      if (JSON.stringify([...notificationIds].sort()) !== JSON.stringify([...applyPreflight.notificationIds].sort())) {
        throw new Error('F01 payout notification set changed since read-only preflight; transaction rolled back.');
      }
      if (notificationIds.length) {
        const deletedNotifications = await clients.get('platform').query(
          'DELETE FROM notifications WHERE id = ANY($1::text[])', [notificationIds],
        );
        if (deletedNotifications.rowCount !== notificationIds.length) {
          throw new Error('F01 exact in-app notification cleanup row count changed; transaction rolled back.');
        }
        const residualNotifications = await clients.get('platform').query(
          'SELECT COUNT(*)::int AS count FROM notifications WHERE id = ANY($1::text[])', [notificationIds],
        );
        if (Number(residualNotifications.rows[0].count) !== 0) {
          throw new Error('F01 notification cleanup readback found residual rows; transaction rolled back.');
        }
        appliedF01Notifications = deletedNotifications.rowCount;
      }
      const attemptIds = f01Artifacts.flatMap(row => row.attempts.map(item => item.id));
      const allocationIds = f01Artifacts.map(row => row.allocation.id);
      const outboxIds = [...new Set(f01Artifacts.flatMap(row => row.outbox.map(item => item.id)))];
      const deletedAttempts = attemptIds.length
        ? await payment.query('DELETE FROM payout_attempts WHERE id = ANY($1::text[])', [attemptIds]) : { rowCount: 0 };
      const deletedAllocations = allocationIds.length
        ? await payment.query('DELETE FROM payout_allocations WHERE id = ANY($1::text[])', [allocationIds]) : { rowCount: 0 };
      const deletedOutbox = outboxIds.length
        ? await payment.query('DELETE FROM outbox_events WHERE id = ANY($1::text[])', [outboxIds]) : { rowCount: 0 };
      const deletedPayouts = payoutIds.length
        ? await payment.query('DELETE FROM payouts WHERE id = ANY($1::text[])', [payoutIds]) : { rowCount: 0 };
      const deletedEarnings = earningIds.length
        ? await payment.query('DELETE FROM instructor_earnings WHERE id = ANY($1::text[])', [earningIds]) : { rowCount: 0 };
      const expectedDeletes = [attemptIds.length, allocationIds.length, outboxIds.length, payoutIds.length, earningIds.length];
      const actualDeletes = [deletedAttempts.rowCount, deletedAllocations.rowCount, deletedOutbox.rowCount,
        deletedPayouts.rowCount, deletedEarnings.rowCount];
      if (actualDeletes.some((count, index) => count !== expectedDeletes[index])) {
        throw new Error('F01 exact dependency cleanup row counts changed; transaction rolled back.');
      }
      const residual = await payment.query(
        `SELECT
          (SELECT COUNT(*)::int FROM instructor_earnings WHERE id = ANY($1::text[])) AS earnings,
          (SELECT COUNT(*)::int FROM payouts WHERE id = ANY($2::text[])) AS payouts,
          (SELECT COUNT(*)::int FROM payout_allocations WHERE id = ANY($3::text[])) AS allocations,
          (SELECT COUNT(*)::int FROM payout_attempts WHERE id = ANY($4::text[])) AS attempts,
          (SELECT COUNT(*)::int FROM outbox_events WHERE id = ANY($5::text[])) AS outbox`,
        [earningIds, payoutIds, allocationIds, attemptIds, outboxIds],
      );
      if (Object.values(residual.rows[0]).some(count => Number(count) !== 0)) {
        throw new Error('F01 dependency cleanup readback found residual rows; transaction rolled back.');
      }
      appliedF01Dependencies = { earnings: deletedEarnings.rowCount, payouts: deletedPayouts.rowCount,
        allocations: deletedAllocations.rowCount, attempts: deletedAttempts.rowCount, outbox: deletedOutbox.rowCount };
      const requestIds = f05.map(row => row.id);
      if (requestIds.length) {
        await clients.get('learning').query('DELETE FROM skill_support_request_commands WHERE request_id = ANY($1::text[])', [requestIds]);
        await clients.get('learning').query('DELETE FROM skill_support_requests WHERE id = ANY($1::text[])', [requestIds]);
      }
      displayApplied = await applyGlobalDisplayRefinements(clients, displayCandidates, now);
      displayRemaining = await readGlobalDisplayCandidates(clients);
      assertNoRemainingDisplayCandidates(displayRemaining);
      if (fingerprintProtectedPathSnapshots(displayRemaining) !== protectedPathSnapshotFingerprint) {
        throw new Error('An immutable published Path snapshot changed during display refinement; transaction rolled back.');
      }
      const skillStatuses = DEMO_SKILL_SUPPORT_STATUSES;
      const skillSources = ['AI', 'CV_JD', 'CAREER', 'MY_ROADMAP'];
      const skillLabels = demoSkillLabels;
      for (const event of monthlyEvents) {
        await clients.get('learning').query(
          `INSERT INTO learning_journey_events (id, user_id, event_type, entity_type, entity_id, dedupe_key, occurred_at, metadata)
           VALUES ($1, $2, 'LEARNING_DAY_ACTIVE', 'DEMO', $3, $4, $5, $6::jsonb)
           ON CONFLICT (dedupe_key) DO UPDATE SET user_id = EXCLUDED.user_id, occurred_at = EXCLUDED.occurred_at, metadata = EXCLUDED.metadata`,
          [event.eventId, event.userId, event.eventId, event.dedupeKey, event.occurredAt, JSON.stringify(event.metadata)],
        );
        await clients.get('platform').query(
          `INSERT INTO notifications (id, user_id, type, channel, status, title, body, metadata, event_id,
            source_service, source_resource_type, source_resource_id, created_at)
           VALUES ($1, $2, 'SYSTEM', 'IN_APP', 'MOCKED', $3, $4, $5::jsonb, $6,
            'admin-demo-refinement', 'DEMO_MONTH', $7, $8)
           ON CONFLICT (event_id) DO UPDATE SET user_id = EXCLUDED.user_id, metadata = EXCLUDED.metadata, created_at = EXCLUDED.created_at`,
          [`admin-demo-v1-notification-${event.month}`, event.userId, `Hoạt động học tập ${event.month}`,
            'Thông báo mô phỏng trong bộ dữ liệu Development.', JSON.stringify({ demo: true, month: event.month }),
            `admin-demo-v1:${event.month}`, event.month, event.occurredAt],
        );
        await clients.get('auth').query(
          `INSERT INTO audit_logs (id, actor_id, actor_role, action, resource_type, resource_id,
            target_label, payload, created_at)
           VALUES ($1, 'nexedu-canonical-admin', 'ADMIN', 'DEMO_DATA_SEEDED', 'DEMO_MONTH', $2, $3, $4::jsonb, $5)
           ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, created_at = EXCLUDED.created_at`,
          [`admin-demo-v1-audit-${event.month}`, event.month, `Dữ liệu mô phỏng ${event.month}`,
            JSON.stringify({ demo: true, source: 'admin-demo-refinement', month: event.month }), event.occurredAt],
        );
        const supportId = `admin-demo-v1-support-${event.month}`;
        const learner = learners.rows.find(row => row.id === event.userId);
        await clients.get('auth').query(
          `INSERT INTO support_tickets (id, user_id, subject, description, category, status, priority, created_at, updated_at)
           VALUES ($1, $2, $3, $4, 'OTHER', 'OPEN', 'NORMAL', $5, $5)
           ON CONFLICT (id) DO UPDATE SET subject = EXCLUDED.subject, description = EXCLUDED.description,
            updated_at = EXCLUDED.updated_at`,
          [supportId, event.userId, `Cần hướng dẫn học tập — ${event.month}`,
            `Người học muốn biết cách thực hành ${skillLabels[Number(event.month.slice(-2)) % skillLabels.length]} trong lộ trình. Tình huống mô phỏng Development.`, event.occurredAt],
        );
        await clients.get('auth').query(
          `INSERT INTO support_case_events (id, ticket_id, event_type, actor_id, actor_role, metadata, created_at)
           VALUES ($1, $2, 'CASE_CREATED', $3, 'LEARNER', $4::jsonb, $5)
           ON CONFLICT (id) DO UPDATE SET metadata = EXCLUDED.metadata, created_at = EXCLUDED.created_at`,
          [`${supportId}-created`, supportId, event.userId, JSON.stringify({ demo: true, source: 'admin-demo-refinement' }), event.occurredAt],
        );
        const monthNumber = Number(event.month.slice(-2));
        const skillStatus = skillStatuses[monthNumber % skillStatuses.length];
        const skillIndex = monthNumber % skillSources.length;
        const skillLabel = `Demo NexEdu ${event.month}: ${skillLabels[skillIndex]}`;
        const normalizedLabel = skillLabel.normalize('NFKC').trim().toLocaleLowerCase('vi');
        const skillId = `admin-demo-v1-skill-${event.month}`;
        await clients.get('learning').query(
          `INSERT INTO skill_support_requests (id, owner_id, command_id, payload_hash, normalized_label, label,
            status, source, context_json, requester_name, resolved_canonical_item_ids, admin_note, created_at, updated_at)
           VALUES ($1, $2, $1, $3, $4, $5, $6, $7, $8::jsonb, $9, $10::jsonb, $11, $12, $12)
           ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, source = EXCLUDED.source,
            context_json = EXCLUDED.context_json, resolved_canonical_item_ids = EXCLUDED.resolved_canonical_item_ids,
            admin_note = EXCLUDED.admin_note, requester_name = EXCLUDED.requester_name, updated_at = EXCLUDED.updated_at`,
          [skillId, event.userId, createHash('sha256').update(`${skillId}:${skillLabel}`).digest('hex'), normalizedLabel, skillLabel,
            skillStatus, skillSources[skillIndex], JSON.stringify({ demo: true, month: event.month, source: skillSources[skillIndex] }),
            learner?.name ?? 'Người học mô phỏng', JSON.stringify(skillStatus === 'RESOLVED' ? [canonicalItems.rows[0].id] : []),
            skillStatus === 'CLOSED' ? 'Yêu cầu mô phỏng được đóng theo phạm vi demo.' : null, event.occurredAt],
        );
      }
      for (const order of monthlyOrders) {
        await clients.get('payment').query(
          `INSERT INTO orders (id, user_id, product_type, course_id, course_version_id, product_title,
            instructor_id, course_title, amount, currency, status, payment_method, payment_code, provider_transaction_id,
            expires_at, trace_id, paid_at, commercial_policy_id, commercial_policy_version, commercial_policy_snapshot,
            created_at, updated_at, revenue_share_pct, platform_fee_pct)
           VALUES ($1, $2, 'COURSE', $3, $4, $5, $6, $5, $7::numeric, 'VND', $8, 'SEPAY', $9, NULL,
            $10, $11, $12, $13, $14, $15::jsonb, $16, $17, $18::numeric, $19::numeric)
           ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, expires_at = EXCLUDED.expires_at,
            paid_at = EXCLUDED.paid_at, commercial_policy_id = EXCLUDED.commercial_policy_id,
            commercial_policy_version = EXCLUDED.commercial_policy_version,
            commercial_policy_snapshot = EXCLUDED.commercial_policy_snapshot, updated_at = EXCLUDED.updated_at,
            revenue_share_pct = EXCLUDED.revenue_share_pct, platform_fee_pct = EXCLUDED.platform_fee_pct`,
          [order.orderId, order.userId, order.courseId, order.courseVersionId, order.courseTitle,
            order.instructorId, order.amount, order.status, order.paymentCode, order.expiresAt,
            order.orderId, order.paidAt, order.commercialPolicyId, order.commercialPolicyVersion,
            JSON.stringify({ id: order.commercialPolicyId, version: order.commercialPolicyVersion,
              revenueSharePct: order.revenueSharePct, platformFeePct: order.platformFeePct, currency: 'VND', demo: true }),
            order.occurredAt, order.status === 'REFUNDED' ? new Date(order.occurredAt.getTime() + 10_800_000)
              : order.status === 'EXPIRED' ? order.expiresAt : order.occurredAt, order.revenueSharePct, order.platformFeePct],
        );
        const createdPayload = JSON.stringify({
          orderId: order.orderId, userId: order.userId, courseId: order.courseId, courseVersionId: order.courseVersionId,
          instructorId: order.instructorId, courseTitle: order.courseTitle, amount: Number(order.amount), currency: 'VND',
          paymentCode: order.paymentCode, traceId: order.orderId,
        });
        await clients.get('payment').query(
          `INSERT INTO order_events (id, order_id, event_type, version, payload, metadata, occurred_at, created_at)
           VALUES ($1, $2, 'ORDER_CREATED', 1, $3::jsonb, $4::jsonb, $5, $5)
           ON CONFLICT (order_id, version) DO UPDATE SET payload = EXCLUDED.payload, occurred_at = EXCLUDED.occurred_at`,
          [`${order.orderId}-created`, order.orderId, createdPayload, JSON.stringify({ source: 'admin-demo-refinement', demo: true }), order.occurredAt],
        );
        const eventMetadata = JSON.stringify({ source: 'admin-demo-refinement', demo: true });
        if (order.paidAt) {
          await clients.get('payment').query(
            `INSERT INTO order_events (id, order_id, event_type, version, payload, metadata, occurred_at, created_at)
             VALUES ($1, $2, 'ORDER_COMPLETED', 2, $3::jsonb, $4::jsonb, $5, $5)
             ON CONFLICT (order_id, version) DO UPDATE SET payload = EXCLUDED.payload, occurred_at = EXCLUDED.occurred_at`,
            [`${order.orderId}-completed`, order.orderId, JSON.stringify({ orderId: order.orderId, paidAt: order.paidAt }), eventMetadata, order.paidAt],
          );
        }
        if (order.status === 'EXPIRED') await clients.get('payment').query(
          `INSERT INTO order_events (id, order_id, event_type, version, payload, metadata, occurred_at, created_at)
           VALUES ($1, $2, 'ORDER_EXPIRED', 2, $3::jsonb, $4::jsonb, $5, $5)
           ON CONFLICT (order_id, version) DO UPDATE SET payload = EXCLUDED.payload, occurred_at = EXCLUDED.occurred_at`,
          [`${order.orderId}-expired`, order.orderId, JSON.stringify({ orderId: order.orderId }),
            eventMetadata, order.expiresAt],
        );
        if (order.status === 'REFUNDED') {
          const refundId = `admin-demo-v1-refund-${order.month}`;
          const { requestedAt, executionPendingAt, confirmedAt } = buildDemoRefundTimeline(order.paidAt);
          await clients.get('payment').query(
            `INSERT INTO refunds (id, order_id, status, amount, currency, reason, requested_by,
              requested_at, execution_pending_at, confirmed_at, created_at, updated_at)
             VALUES ($1, $2, 'CONFIRMED', $3::numeric, 'VND', 'Hoàn tiền mô phỏng Development', $4,
              $5, $6, $7, $5, $7)
             ON CONFLICT (order_id) DO UPDATE SET status = EXCLUDED.status, amount = EXCLUDED.amount,
              requested_at = EXCLUDED.requested_at, execution_pending_at = EXCLUDED.execution_pending_at,
              confirmed_at = EXCLUDED.confirmed_at, updated_at = EXCLUDED.updated_at`,
              [refundId, order.orderId, order.amount, 'nexedu-canonical-admin', requestedAt, executionPendingAt, confirmedAt],
          );
          for (const [i, status] of ['REQUESTED', 'EXECUTION_PENDING', 'CONFIRMED'].entries()) {
            const at = [requestedAt, executionPendingAt, confirmedAt][i];
            await clients.get('payment').query(
              `INSERT INTO refund_events (id, refund_id, status, actor_id, actor_role, reason, metadata, created_at)
               VALUES ($1, $2, $3, $4, $5, 'Hoàn tiền mô phỏng Development', $6::jsonb, $7)
               ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, created_at = EXCLUDED.created_at`,
              [`${refundId}-${status.toLowerCase()}`, refundId, status, 'nexedu-canonical-admin', 'ADMIN', eventMetadata, at],
            );
          }
          await clients.get('payment').query(
            `INSERT INTO order_events (id, order_id, event_type, version, payload, metadata, occurred_at, created_at)
             VALUES ($1, $2, 'ORDER_REFUNDED', 3, $3::jsonb, $4::jsonb, $5, $5)
             ON CONFLICT (order_id, version) DO UPDATE SET payload = EXCLUDED.payload, occurred_at = EXCLUDED.occurred_at`,
            [`${order.orderId}-refunded`, order.orderId, JSON.stringify({ orderId: order.orderId, refundId }), eventMetadata, confirmedAt],
          );
        }
        if (['COMPLETED', 'REFUNDED'].includes(order.status)) {
          const enrolledAt = order.paidAt;
          const revokedAt = order.status === 'REFUNDED' ? new Date(order.occurredAt.getTime() + 10_800_000) : null;
          const learning = clients.get('learning');
          const enrollmentId = `admin-demo-v1-enrollment-${order.month}`;
          await learning.query(
            `INSERT INTO enrollments (id, user_id, course_id, course_version_id, order_id, enrolled_at, revoked_at, revocation_reason)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             ON CONFLICT (order_id) DO UPDATE SET user_id = EXCLUDED.user_id, course_id = EXCLUDED.course_id,
              course_version_id = EXCLUDED.course_version_id, enrolled_at = EXCLUDED.enrolled_at,
              revoked_at = EXCLUDED.revoked_at, revocation_reason = EXCLUDED.revocation_reason`,
            [enrollmentId, order.userId, order.courseId, order.courseVersionId, order.orderId, enrolledAt, revokedAt,
              revokedAt ? 'DEVELOPMENT_DEMO_REFUND' : null],
          );
          await learning.query(
            `INSERT INTO enrollment_entitlement_sources (id, enrollment_id, source_type, source_id, source_line_id,
              course_version_id, granted_at, revoked_at, revocation_reason)
             VALUES ($1, $2, 'LEGACY_ORDER', $3, $4, $5, $6, $7, $8)
             ON CONFLICT (source_type, source_id, source_line_id) DO UPDATE SET enrollment_id = EXCLUDED.enrollment_id,
              course_version_id = EXCLUDED.course_version_id, granted_at = EXCLUDED.granted_at,
              revoked_at = EXCLUDED.revoked_at, revocation_reason = EXCLUDED.revocation_reason`,
            [`${enrollmentId}-source`, enrollmentId, order.orderId, order.courseId, order.courseVersionId,
              enrolledAt, revokedAt, revokedAt ? 'DEVELOPMENT_DEMO_REFUND' : null],
          );
        }
        if (order.earningStatus) await clients.get('payment').query(
          `INSERT INTO instructor_earnings (id, order_id, instructor_id, course_id, gross_amount, platform_fee,
            revenue_share_pct, platform_fee_pct, net_amount, status, available_at, created_at)
           VALUES ($1, $2, $3, $4, $5::numeric, $6::numeric, $7::numeric, $8::numeric, $9::numeric, $10, $11, $12)
           ON CONFLICT (order_id) DO UPDATE SET gross_amount = EXCLUDED.gross_amount, platform_fee = EXCLUDED.platform_fee,
            revenue_share_pct = EXCLUDED.revenue_share_pct, platform_fee_pct = EXCLUDED.platform_fee_pct,
            net_amount = EXCLUDED.net_amount, status = EXCLUDED.status, available_at = EXCLUDED.available_at`,
          [`admin-demo-v1-earning-${order.month}`, order.orderId, order.instructorId, order.courseId,
            order.amount, order.platformFee, order.revenueSharePct, order.platformFeePct, order.netAmount, order.earningStatus,
            ['AVAILABLE', 'WITHDRAWN'].includes(order.earningStatus) ? new Date(order.occurredAt.getTime() + 1_209_600_000) : null,
            order.status === 'REFUNDED' ? new Date(order.occurredAt.getTime() + 10_800_000) : order.occurredAt],
        );
        if (order.payoutStatus) {
          const payoutId = `admin-demo-v1-payout-${order.month}`;
          const payoutStatus = order.payoutStatus;
          const payoutRequestedAt = new Date(order.occurredAt.getTime() + 1_296_000_000);
          const payloadHash = createHash('sha256').update(`${payoutId}:${order.netAmount}:${payoutStatus}`).digest('hex');
          const destination = JSON.stringify({ bankName: 'Development demo', accountHolder: 'Tài khoản mô phỏng', accountLast4: '0000', demo: true });
          await clients.get('payment').query(
            `INSERT INTO payouts (id, instructor_id, amount, bank_account_masked, status, admin_note, policy_version,
              destination_snapshot, idempotency_key, request_hash, created_at, updated_at, processed_at, settled_at)
             VALUES ($1, $2, $3::numeric, '********0000', $4, $5, $6, $7::jsonb, $8, $9, $10, $10, $11, $12)
             ON CONFLICT (id) DO UPDATE SET amount = EXCLUDED.amount, status = EXCLUDED.status,
              policy_version = EXCLUDED.policy_version, destination_snapshot = EXCLUDED.destination_snapshot,
              processed_at = EXCLUDED.processed_at, settled_at = EXCLUDED.settled_at, updated_at = EXCLUDED.updated_at`,
            [payoutId, order.instructorId, order.netAmount, payoutStatus,
              payoutStatus === 'REJECTED' ? 'Yêu cầu mô phỏng Development đã bị từ chối.' : null,
              commercialPolicy.version, destination, `${payoutId}:request`, payloadHash, payoutRequestedAt,
              payoutStatus === 'PENDING' ? null : new Date(payoutRequestedAt.getTime() + 86_400_000),
              payoutStatus === 'PAID' ? new Date(payoutRequestedAt.getTime() + 86_400_000) : null],
          );
          await clients.get('payment').query(
            `INSERT INTO payout_allocations (id, payout_id, earning_id, amount, status, created_at)
             VALUES ($1, $2, $3, $4::numeric, $5, $6)
             ON CONFLICT (payout_id, earning_id) DO UPDATE SET amount = EXCLUDED.amount, status = EXCLUDED.status`,
            [`${payoutId}-allocation`, payoutId, `admin-demo-v1-earning-${order.month}`, order.netAmount,
              payoutStatus === 'REJECTED' ? 'RELEASED' : payoutStatus === 'PAID' ? 'SETTLED' : 'RESERVED', payoutRequestedAt],
          );
        }
      }
    }
    const aiAfter = await readAiAccounting(clients.get('ai'));
    assertAiAccountingUnchanged(aiBefore, aiAfter);

    const months = buildMonthBuckets();
    const inventory = {};
    for (const [owner, tables] of Object.entries({
      auth: ['users', 'instructor_requests', 'support_tickets', 'audit_logs'],
      course: ['categories', 'courses', 'creator_learning_paths', 'reviews'],
      learning: ['enrollments', 'enrollment_entitlement_sources', 'learning_journey_events', 'personal_roadmaps', 'skill_support_requests'],
      payment: ['orders', 'refunds', 'instructor_earnings', 'payouts'],
      platform: ['media_assets', 'notifications', 'notification_broadcasts'],
    })) {
      inventory[owner] = {};
      for (const table of tables) {
        const { rows } = await clients.get(owner).query(`SELECT COUNT(*)::int AS count FROM "${table}"`);
        inventory[owner][table] = rows[0].count;
      }
    }
    const demoCohortReadback = await readDemoCohortReadback(
      clients, monthlyOrders, f05Window.rows, protectedPathSnapshotFingerprint, applyPreflight.f01Artifacts,
    );
    if (apply) {
      for (const owner of writeOwners) await clients.get(owner).query('COMMIT');
    }
    process.stdout.write(`${JSON.stringify({
      mode: apply ? 'APPLY' : 'DRY RUN',
      message: apply ? 'validated demo data applied' : 'no data changed',
      verifiedOwners: targets.map(({ service, database }) => ({ service, database })),
      months,
      coverage: requiredCoverage,
      inventory,
      demoCohortReadback,
      globalDisplayRefinement: {
        candidates: displayCandidateCounts(displayCandidates),
        updated: displayApplied,
        remaining: displayCandidateCounts(displayRemaining),
        remainingMutable: {
          users: displayRemaining.users.length,
          instructorRequests: (displayRemaining.instructorRequests ?? []).length,
          personalRoadmaps: displayRemaining.personalRoadmaps.length,
          courses: 0,
          creatorPaths: 0,
        },
        deferred: {
          creatorProfiles: displayRemaining.creatorProfiles.length,
          courses: displayRemaining.courses.length,
          creatorPathDraftTitles: displayRemaining.creatorPaths.length,
          publishedCreatorPathSnapshots: displayRemaining.protectedCreatorPathSnapshots.length,
        },
        beforeFingerprint: displayBeforeFingerprint,
        afterFingerprint: fingerprintDisplayCandidates(displayRemaining),
        protectedPathSnapshotsFingerprint: protectedPathSnapshotFingerprint,
        manifestEntries: displayManifest.length,
        manifestFingerprint: displayManifestFingerprint,
        manifestPath: '.superpowers/sdd/NEXEDU-ADMIN-DASHBOARD-AND-DEMO-DATA-MASTER-PLAN/display-candidate-manifest.json',
      },
      f05Classification: classifyF05Rows(f05Window.rows),
      proposedCleanup: {
        anomalousEarningsF01: f01.rows.length,
        f01Dependencies: applyPreflight?.f01Artifacts,
        f01DependencyManifestPath: '.superpowers/sdd/NEXEDU-ADMIN-DASHBOARD-AND-DEMO-DATA-MASTER-PLAN/f01-dependency-manifest.json',
        skillRequestFixturesF05: f05.length,
      },
      proposedFinancePlan: applyPreflight.financePlan,
      appliedCleanup: apply ? { ...appliedF01Dependencies, skillSupportRequests: f05.length } : undefined,
      appliedF01InAppNotifications: apply ? appliedF01Notifications : undefined,
      aiAccountingFingerprint: aiBefore,
    }, null, 2)}\n`);
  } finally {
    for (const client of clients.values()) {
      try { await client.query('ROLLBACK'); } catch { /* The connection may have ended before cleanup. */ }
      await client.end();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'Admin demo dry run failed.'}\n`);
    process.exitCode = 1;
  });
}
