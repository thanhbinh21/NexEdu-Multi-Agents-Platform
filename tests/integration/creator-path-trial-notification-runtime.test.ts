import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parseEnv } from 'node:util';
import pg from 'pg';
import { expect, it } from 'vitest';
import { createDevelopmentSession, loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../../scripts/lib/development-targets.mjs';

it.runIf(process.env.CREATOR_TRIAL_NOTIFICATION_RUNTIME_TEST === 'true')('trial access reaches Catalog and notification consumer without a full-unlock email', async () => {
  process.env.NODE_ENV = 'development';
  loadDevelopmentIdentityEnv();
  const targets = await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'learning', 'platform']);
  const databases = new Map<string, pg.Client>();
  const sessions: string[] = [];
  const base = process.env.GATEWAY_URL || 'http://localhost:8000';
  let fixtureId: string | undefined;
  let adminToken: string | undefined;
  let kafkaAdmin: any;
  const call = async (path: string, token?: string, method = 'GET', data?: unknown) => {
    const response = await fetch(base + path, { method, headers: {
      'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }, ...(data === undefined ? {} : { body: JSON.stringify(data) }), signal: AbortSignal.timeout(30_000) });
    return { status: response.status, body: await response.json() };
  };
  try {
    for (const target of targets.filter(target => target.service !== 'auth')) {
      const client = new pg.Client({ connectionString: target.connectionString, connectionTimeoutMillis: 15_000 });
      await client.connect();
      databases.set(target.service, client);
    }
    const paths = await call('/course/api/creator-learning-paths?limit=50');
    expect(paths.status).toBe(200);
    const path = paths.body.data.find((item: any) => item.schemaVersion === 2 && item.priceVnd > 0
      && item.trialContentId && item.stages?.flatMap((stage: any) => stage.entries)
        .some((entry: any) => entry.contentId === item.trialContentId && entry.availability === 'AVAILABLE'));
    expect(path, 'Existing published paid Path with an available trial is required').toBeTruthy();
    const admin = resolveDevelopmentIdentities().find(identity => identity.id === 'nexedu-knowledge-reviewer')!;
    const login = await call('/auth/login', undefined, 'POST', { email: admin.email, password: admin.password });
    expect(login.status).toBe(200);
    adminToken = login.body.data.accessToken;
    sessions.push(adminToken!);
    const session = await createDevelopmentSession({ accountType: 'LEARNER',
      email: `trial-notification-${randomUUID()}@nexedu.test`, password: process.env.E2E_PASSWORD,
      name: 'Creator trial notification runtime fixture' }, base);
    fixtureId = session.user.id;
    sessions.push(session.accessToken);
    const trial = await call(`/learning/api/creator-paths/${path.id}/trial`, session.accessToken, 'POST', {});
    expect(trial.status).toBe(200);
    expect(trial.body.data.trialContentId).toBe(path.trialContentId);
    const repeatedTrial = await call(`/learning/api/creator-paths/${path.id}/trial`, session.accessToken, 'POST', {});
    expect(repeatedTrial.status).toBe(200);
    expect(repeatedTrial.body.data.trialCourseVersionId).toBe(trial.body.data.trialCourseVersionId);
    expect((await call(`/learning/api/learn/${path.trialContentId}`, session.accessToken)).status).toBe(200);
    expect((await call(`/learning/api/creator-paths/${path.id}/manifest`, session.accessToken)).status).toBe(404);
    const learning = databases.get('learning')!;
    let eventId = '';
    let enrollmentKind: string | undefined;
    await expect.poll(async () => {
      const result = await learning.query("SELECT id, status, payload->>'enrollment_kind' AS enrollment_kind FROM outbox_events WHERE topic = 'learning.enrollment.created' AND payload->>'user_id' = $1 ORDER BY created_at DESC LIMIT 1", [fixtureId]);
      eventId = result.rows[0]?.id || '';
      enrollmentKind = result.rows[0]?.enrollment_kind;
      return result.rows[0]?.status;
    }, { timeout: 30_000, interval: 500 }).toBe('PUBLISHED');
    expect(enrollmentKind).toBe('TRIAL');
    await expect.poll(async () => {
      const result = await databases.get('course')!.query('SELECT count(*)::int AS count FROM enrollment_signals WHERE user_id = $1 AND course_id = $2', [fixtureId, path.trialContentId]);
      return result.rows[0].count;
    }, { timeout: 30_000, interval: 500 }).toBe(1);

    // A negative email assertion needs evidence that the real consumer passed the event.
    const { Kafka } = createRequire(new URL('../../packages/kafka-client/package.json', import.meta.url))('kafkajs');
    const env = parseEnv(readFileSync(new URL('../../services/platform-service/.env', import.meta.url), 'utf8'));
    kafkaAdmin = new Kafka({ clientId: 'trial-notification-verification', brokers: env.KAFKA_BROKER.split(','), logLevel: 0 }).admin();
    await kafkaAdmin.connect();
    const topic = 'learning.enrollment.created';
    const ends = await kafkaAdmin.fetchTopicOffsets(topic);
    await expect.poll(async () => {
      const groups = await kafkaAdmin.fetchOffsets({ groupId: 'notification-service.events.v1', topics: [topic] });
      const offsets = groups.find((group: any) => group.topic === topic)?.partitions ?? [];
      return ends.every((end: any) => BigInt(end.offset) === 0n || offsets.some((offset: any) => offset.partition === end.partition && BigInt(offset.offset) >= BigInt(end.offset)));
    }, { timeout: 30_000, interval: 1000 }).toBe(true);
    const notifications = await databases.get('platform')!.query("SELECT count(*)::int AS count FROM notifications WHERE (user_id = $1 AND type = 'ENROLLMENT_CREATED') OR event_id = $2", [fixtureId, eventId]);
    expect(notifications.rows[0].count).toBe(0);
  } finally {
    try {
      if (fixtureId && adminToken) {
        const cleanup = await call(`/auth/admin/users/${fixtureId}/status`, adminToken, 'PATCH', {
          status: 'SUSPENDED', reason: 'Disable exact trial notification verification identity.',
          commandId: randomUUID(), idempotencyKey: randomUUID(),
        });
        expect(cleanup.status).toBe(200);
      }
    } finally {
      await Promise.allSettled([
        ...sessions.map(token => call('/auth/logout', token, 'POST')),
        ...(kafkaAdmin ? [kafkaAdmin.disconnect()] : []),
        ...[...databases.values()].map(client => client.end()),
      ]);
    }
  }
}, 150_000);
