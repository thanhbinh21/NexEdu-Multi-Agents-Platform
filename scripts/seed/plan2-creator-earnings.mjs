#!/usr/bin/env node

import pg from 'pg';
import { resolveDevelopmentTarget } from '../lib/development-targets.mjs';

const { Client } = pg;
const creatorId = '9edd9ba1-ed80-4457-98e7-51cad06eaf2f';
const buyerId = 'p2-earnings-buyer';
const baseDate = new Date('2026-09-20T12:00:00.000Z');
const fixtureTag = 'plan2-creator-earnings-v1';

const rows = [
  { key: 'available', id: 'a2000002-0000-4000-8000-000000000001', earningId: 'a3000002-0000-4000-8000-000000000001', courseId: 'b2000002-0000-4000-8000-000000000001', title: 'HTTP Errors and Retries', amount: 1_000, feePct: 0.2, earningStatus: 'AVAILABLE', orderStatus: 'COMPLETED' },
  { key: 'allocated', id: 'a2000002-0000-4000-8000-000000000002', earningId: 'a3000002-0000-4000-8000-000000000002', courseId: 'b2000002-0000-4000-8000-000000000002', title: 'Distributed Systems in Practice', amount: 2_000, feePct: 0.3, earningStatus: 'PENDING', orderStatus: 'COMPLETED', payoutId: 'a4000002-0000-4000-8000-000000000001', payoutStatus: 'PENDING' },
  { key: 'withdrawn', id: 'a2000002-0000-4000-8000-000000000003', earningId: 'a3000002-0000-4000-8000-000000000003', courseId: 'b2000002-0000-4000-8000-000000000003', title: 'API Reliability Project', amount: 3_000, feePct: 0.4, earningStatus: 'WITHDRAWN', orderStatus: 'COMPLETED', payoutId: 'a4000002-0000-4000-8000-000000000002', payoutStatus: 'PAID' },
  { key: 'refunded', id: 'a2000002-0000-4000-8000-000000000004', earningId: 'a3000002-0000-4000-8000-000000000004', courseId: 'b2000002-0000-4000-8000-000000000004', title: 'Creator Refund Basics', amount: 4_000, feePct: 0.25, earningStatus: 'REFUNDED', orderStatus: 'REFUNDED' },
  { key: 'refunded-after-payout', id: 'a2000002-0000-4000-8000-000000000005', earningId: 'a3000002-0000-4000-8000-000000000005', courseId: 'b2000002-0000-4000-8000-000000000005', title: 'Course Payments', amount: 5_000, feePct: 0.3, earningStatus: 'WITHDRAWN', orderStatus: 'REFUNDED', payoutId: 'a4000002-0000-4000-8000-000000000003', payoutStatus: 'PAID' },
  { key: 'awaiting-earning', id: 'a2000002-0000-4000-8000-000000000006', earningId: 'a3000002-0000-4000-8000-000000000006', courseId: 'b2000002-0000-4000-8000-000000000006', title: 'Advanced Testing', amount: 6_000, feePct: 0.3, earningStatus: 'PENDING', orderStatus: 'COMPLETED' },
];

function exact(actual, expected, label) {
  if (String(actual) !== String(expected)) {
    throw new Error(`Existing ${label} does not match the deterministic development fixture; refusing to overwrite it.`);
  }
}

function exactNumber(actual, expected, label) {
  if (Number(actual) !== Number(expected)) {
    throw new Error(`Existing ${label} does not match the deterministic development fixture; refusing to overwrite it.`);
  }
}

const client = new Client({ connectionString: resolveDevelopmentTarget('payment').connectionString });
await client.connect();

try {
  await client.query('BEGIN');

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const createdAt = new Date(baseDate.getTime() + index * 60_000);
    const refundedAt = new Date(createdAt.getTime() + 10_000);
    const feeAmount = Math.round(row.amount * row.feePct);
    const netAmount = row.amount - feeAmount;
    const paymentCode = `P2EARNINGS${index + 1}`;

    await client.query(
      `INSERT INTO orders (
        id,user_id,course_id,instructor_id,course_title,amount,revenue_share_pct,platform_fee_pct,
        currency,status,payment_method,vnp_txn_ref,paid_at,created_at,updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,'VND',$9,'SEPAY',$10,$11,$12,$12
      ) ON CONFLICT (id) DO NOTHING`,
      [row.id, buyerId, row.courseId, creatorId, row.title, row.amount, 1 - row.feePct, row.feePct,
        row.orderStatus, paymentCode, createdAt, createdAt],
    );
    const order = await client.query(
      'SELECT instructor_id,amount,course_id,course_title,status,vnp_txn_ref FROM orders WHERE id=$1',
      [row.id],
    );
    exact(order.rows[0]?.instructor_id, creatorId, `order ${row.key} owner`);
    exactNumber(order.rows[0]?.amount, row.amount, `order ${row.key} amount`);
    exact(order.rows[0]?.course_id, row.courseId, `order ${row.key} course`);
    exact(order.rows[0]?.course_title, row.title, `order ${row.key} title`);
    exact(order.rows[0]?.status, row.orderStatus, `order ${row.key} status`);
    exact(order.rows[0]?.vnp_txn_ref, paymentCode, `order ${row.key} payment code`);

    const createdPayload = {
      orderId: row.id,
      userId: buyerId,
      courseId: row.courseId,
      instructorId: creatorId,
      courseTitle: row.title,
      amount: row.amount,
      revenueSharePct: 1 - row.feePct,
      platformFeePct: row.feePct,
      currency: 'VND',
      paymentCode,
      traceId: fixtureTag,
    };
    await client.query(
      `INSERT INTO order_events (id,order_id,event_type,version,payload,metadata,occurred_at,created_at)
       VALUES ($1,$2,'ORDER_CREATED',1,$3::jsonb,$4::jsonb,$5,$5)
       ON CONFLICT (order_id,version) DO NOTHING`,
      [`a5000002-0000-4000-8000-${String(index * 3 + 1).padStart(12, '0')}`, row.id,
        JSON.stringify(createdPayload), JSON.stringify({ fixture: fixtureTag, synthetic: true }), createdAt],
    );
    await client.query(
      `INSERT INTO order_events (id,order_id,event_type,version,payload,metadata,occurred_at,created_at)
       VALUES ($1,$2,'ORDER_COMPLETED',2,$3::jsonb,$4::jsonb,$5,$5)
       ON CONFLICT (order_id,version) DO NOTHING`,
      [`a5000002-0000-4000-8000-${String(index * 3 + 2).padStart(12, '0')}`, row.id,
        JSON.stringify({ orderId: row.id, paidAt: createdAt.toISOString(), outboxEnqueued: false }),
        JSON.stringify({ fixture: fixtureTag, synthetic: true }), createdAt],
    );
    if (row.orderStatus === 'REFUNDED') {
      await client.query(
        `INSERT INTO order_events (id,order_id,event_type,version,payload,metadata,occurred_at,created_at)
         VALUES ($1,$2,'ORDER_REFUNDED',3,$3::jsonb,$4::jsonb,$5,$5)
         ON CONFLICT (order_id,version) DO NOTHING`,
        [`a5000002-0000-4000-8000-${String(index * 3 + 3).padStart(12, '0')}`, row.id,
          JSON.stringify({ orderId: row.id, refundReason: 'Synthetic development earnings acceptance', refundedAt: refundedAt.toISOString(), earningStatusBeforeRefund: row.earningStatus }),
          JSON.stringify({ fixture: fixtureTag, synthetic: true }), refundedAt],
      );
    }

    await client.query(
      `INSERT INTO instructor_earnings (
        id,order_id,instructor_id,course_id,gross_amount,platform_fee,net_amount,
        status,revenue_share_pct,platform_fee_pct,created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      ON CONFLICT (order_id) DO NOTHING`,
      [row.earningId, row.id, creatorId, row.courseId, row.amount, feeAmount, netAmount,
        row.earningStatus, 1 - row.feePct, row.feePct, createdAt],
    );
    const earning = await client.query(
      'SELECT id,instructor_id,gross_amount,platform_fee,net_amount,status FROM instructor_earnings WHERE order_id=$1',
      [row.id],
    );
    exact(earning.rows[0]?.id, row.earningId, `earning ${row.key} id`);
    exact(earning.rows[0]?.instructor_id, creatorId, `earning ${row.key} owner`);
    exactNumber(earning.rows[0]?.gross_amount, row.amount, `earning ${row.key} gross`);
    exactNumber(earning.rows[0]?.platform_fee, feeAmount, `earning ${row.key} fee`);
    exactNumber(earning.rows[0]?.net_amount, netAmount, `earning ${row.key} net`);
    exact(earning.rows[0]?.status, row.earningStatus, `earning ${row.key} status`);

    if (row.payoutId) {
      await client.query(
        `INSERT INTO payouts (id,instructor_id,amount,bank_account_masked,status,admin_note,processed_at,created_at,updated_at)
         VALUES ($1,$2,$3,'TEST-ONLY',$4,$5,$6,$7,$7)
         ON CONFLICT (id) DO NOTHING`,
        [row.payoutId, creatorId, netAmount, row.payoutStatus,
          `${fixtureTag}; synthetic record only; no transfer`, row.payoutStatus === 'PAID' ? createdAt : null, createdAt],
      );
      const payout = await client.query('SELECT instructor_id,amount,status,admin_note FROM payouts WHERE id=$1', [row.payoutId]);
      exact(payout.rows[0]?.instructor_id, creatorId, `payout ${row.key} owner`);
      exactNumber(payout.rows[0]?.amount, netAmount, `payout ${row.key} amount`);
      exact(payout.rows[0]?.status, row.payoutStatus, `payout ${row.key} status`);
      if (!String(payout.rows[0]?.admin_note || '').includes(fixtureTag)) {
        throw new Error(`Existing payout ${row.key} is not tagged as the deterministic development fixture; refusing to overwrite it.`);
      }
      await client.query(
        `INSERT INTO payout_allocations (id,payout_id,earning_id,amount,created_at)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (earning_id) DO NOTHING`,
        [`a6000002-0000-4000-8000-${String(index + 1).padStart(12, '0')}`, row.payoutId, row.earningId, netAmount, createdAt],
      );
      const allocation = await client.query('SELECT payout_id,amount FROM payout_allocations WHERE earning_id=$1', [row.earningId]);
      exact(allocation.rows[0]?.payout_id, row.payoutId, `payout allocation ${row.key} owner`);
      exactNumber(allocation.rows[0]?.amount, netAmount, `payout allocation ${row.key} amount`);
    }
  }

  const eventValidation = await client.query(
    `SELECT count(*)::int AS count FROM order_events
     WHERE order_id = ANY($1::text[]) AND metadata->>'fixture' = $2`,
    [rows.map((row) => row.id), fixtureTag],
  );
  if (eventValidation.rows[0]?.count !== 14) {
    throw new Error('Expected 14 tagged immutable order events for the Plan 2 earnings fixture.');
  }

  await client.query('COMMIT');
  console.log(`Seeded ${rows.length} deterministic synthetic Creator earnings rows on the verified Payment development target; ${eventValidation.rows[0].count} tagged order events retained. No provider transaction or real transfer was created.`);
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  throw error;
} finally {
  await client.end();
}
