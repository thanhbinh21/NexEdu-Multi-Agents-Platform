#!/usr/bin/env node

import { createHash } from 'node:crypto';
import path from 'node:path';
import pg from 'pg';
import { fileURLToPath } from 'node:url';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';
import { buildFinanceExpansionOrders } from '../seed/admin-demo-refinement.mjs';

const expectedCount = 24;
const fixturePayoutId = 'admin-demo-v1-payout-2026-05';

async function main(args = process.argv.slice(2)) {
  if (args.some(arg => !['--apply', '--dry-run'].includes(arg)) || (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error('Use --dry-run (default) or --apply.');
  }
  const apply = args.includes('--apply');
  const targets = await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'learning', 'payment']);
  const clients = new Map();
  const writable = new Set(apply ? ['payment', 'learning'] : []);
  try {
    for (const target of targets) {
      const client = new pg.Client({ connectionString: target.connectionString, connectionTimeoutMillis: 15_000 });
      await client.connect();
      await client.query(writable.has(target.service) ? 'BEGIN ISOLATION LEVEL SERIALIZABLE' : 'BEGIN READ ONLY');
      clients.set(target.service, client);
    }
    const [learners, courses, policyRows] = await Promise.all([
      clients.get('auth').query(`SELECT id FROM users WHERE role IN ('LEARNER','STUDENT') AND status='ACTIVE' ORDER BY id`),
      clients.get('course').query(`SELECT c.id,c.title,c.instructor_id AS "instructorId",c.price::text AS price,
        (SELECT v.id FROM course_versions v WHERE v.course_id=c.id AND v.status='PUBLISHED' ORDER BY v.version_number DESC LIMIT 1) AS "versionId"
        FROM courses c WHERE c.status='PUBLISHED' AND c.price>0
          AND EXISTS (SELECT 1 FROM instructor_profiles ip WHERE ip.instructor_id=c.instructor_id)
          AND EXISTS (SELECT 1 FROM course_versions v WHERE v.course_id=c.id AND v.status='PUBLISHED') ORDER BY c.id`),
      clients.get('payment').query(`SELECT id,version,currency,revenue_share_pct::text AS "revenueSharePct",
        platform_fee_pct::text AS "platformFeePct",payout_minimum::text AS "payoutMinimum",
        payout_maximum::text AS "payoutMaximum",earning_hold_hours AS "earningHoldHours"
        FROM commercial_policies WHERE status='ACTIVE' AND effective_from<=now() AND (effective_to IS NULL OR effective_to>now())
        ORDER BY effective_from DESC,created_at DESC LIMIT 1`),
    ]);
    if (!learners.rowCount || courses.rowCount < expectedCount) throw new Error('FINANCE_EXPANSION_NEEDS_ACTIVE_LEARNERS_AND_COURSES');
    const policy = policyRows.rows[0];
    if (!policy || policy.currency !== 'VND') throw new Error('FINANCE_EXPANSION_NEEDS_ACTIVE_VND_POLICY');
    const ids = Array.from({ length: expectedCount }, (_, index) => {
      const month = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 11 + index % 12, 1));
      return `admin-demo-v2-order-${month.getUTCFullYear()}-${String(month.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.floor(index / 12) + 1).padStart(2, '0')}`;
    });
    const selectExistingCohort = () => clients.get('payment').query(`SELECT o.id,o.status,o.amount::text,o.course_id,o.course_version_id,o.user_id,o.instructor_id,
      o.paid_at,o.expires_at,o.created_at,o.currency,o.payment_code,o.trace_id,o.provider_transaction_id,
      o.revenue_share_pct::text,o.platform_fee_pct::text,o.commercial_policy_snapshot,
      (SELECT count(*)::int FROM order_events e WHERE e.order_id=o.id AND e.event_type='ORDER_COMPLETED') AS completion_events,
      (SELECT count(*)::int FROM refunds r WHERE r.order_id=o.id AND r.status='CONFIRMED') AS refunds,
      (SELECT status FROM instructor_earnings e WHERE e.order_id=o.id) AS earning_status,
      (SELECT gross_amount::text||'|'||platform_fee::text||'|'||net_amount::text FROM instructor_earnings e WHERE e.order_id=o.id) AS earning_split
      FROM orders o WHERE o.id=ANY($1::text[]) ORDER BY o.id`, [ids]);
    let existing = await selectExistingCohort();
    if (existing.rowCount !== 0 && existing.rowCount !== expectedCount) throw new Error('FINANCE_EXPANSION_PARTIAL_COHORT_REQUIRES_REVIEW');
    const existingEnrollments = await clients.get('learning').query(`SELECT user_id,course_id,order_id FROM enrollments
      WHERE user_id=ANY($1::text[]) ORDER BY user_id,course_id`, [learners.rows.map(row => row.id)]);
    const planned = existing.rowCount === expectedCount ? [] : buildFinanceExpansionOrders(new Date(), learners.rows.map(row => row.id), courses.rows, policy,
      existingEnrollments.rows, expectedCount);
    if (apply && existing.rowCount === expectedCount) {
      const holdHours = resolveHoldHours(policy);
      const healed = await clients.get('payment').query(
        `UPDATE instructor_earnings e
         SET status = 'HELD', available_at = o.paid_at + make_interval(hours => $2::int)
         FROM orders o
         WHERE e.order_id = o.id
           AND o.id = ANY($1::text[])
           AND o.status = 'COMPLETED'
           AND o.paid_at IS NOT NULL
           AND o.paid_at + make_interval(hours => $2::int) > now()
           AND e.status = 'PENDING'
           AND NOT EXISTS (SELECT 1 FROM payout_allocations a WHERE a.earning_id = e.id)`,
        [ids, holdHours],
      );
      if (healed.rowCount > 0) existing = await selectExistingCohort();
    }
    if (existing.rowCount === expectedCount) verifyExistingCohort(existing.rows, learners.rows, courses.rows, new Date(), policy);
    const payout = await clients.get('payment').query(`SELECT p.id,p.status,p.amount::text,p.bank_account_masked,p.destination_snapshot,
      p.settlement_reference,p.settled_at,p.processed_at,p.attempt_count,e.id AS earning_id,e.order_id AS earning_order_id,
      e.status AS earning_status,a.id AS allocation_id,
      a.amount::text AS allocation_amount,a.status AS allocation_status,
      (SELECT count(*)::int FROM payout_attempts x WHERE x.payout_id=p.id) AS attempts,
      (SELECT count(*)::int FROM payout_allocations x WHERE x.earning_id=e.id) AS allocations,
      (SELECT count(*)::int FROM outbox_events o WHERE o.payload->>'payoutId'=p.id OR o.event_key=p.id) AS outbox
      FROM payouts p JOIN payout_allocations a ON a.payout_id=p.id JOIN instructor_earnings e ON e.id=a.earning_id
      WHERE p.id=$1 ${apply ? 'FOR UPDATE OF p,a,e' : ''}`, [fixturePayoutId]);
    const badPayout = payout.rows[0];
    if (badPayout && (badPayout.status !== 'PAID' || badPayout.settlement_reference !== null || badPayout.attempts !== 0
      || badPayout.allocations !== 1 || badPayout.allocation_status !== 'SETTLED' || badPayout.earning_status !== 'WITHDRAWN'
      || badPayout.id !== fixturePayoutId || badPayout.earning_id !== 'admin-demo-v1-earning-2026-05'
      || badPayout.earning_order_id !== 'admin-demo-v1-order-2026-05' || badPayout.attempt_count !== 0
      || badPayout.amount !== badPayout.allocation_amount || badPayout.bank_account_masked !== '********0000'
      || badPayout.destination_snapshot?.demo !== true || badPayout.destination_snapshot?.bankName !== 'Development demo'
      || badPayout.destination_snapshot?.accountHolder !== 'Tài khoản mô phỏng' || badPayout.outbox !== 0
      || badPayout.settled_at?.toISOString?.() !== '2026-05-31T03:00:00.000Z'
      || badPayout.processed_at?.toISOString?.() !== '2026-05-31T03:00:00.000Z')) {
      throw new Error('FINANCE_EXPANSION_SYNTHETIC_PAYOUT_GUARD_FAILED');
    }
    if (apply && existing.rowCount === 0) {
      for (const order of planned) await insertOrder(clients, order, policy);
    }
    if (apply && badPayout) {
      await clients.get('payment').query('DELETE FROM payout_allocations WHERE id=$1', [badPayout.allocation_id]);
      await clients.get('payment').query('DELETE FROM payouts WHERE id=$1', [fixturePayoutId]);
      const reverted = await clients.get('payment').query(`UPDATE instructor_earnings SET status='AVAILABLE'
        WHERE id=$1 AND status='WITHDRAWN' AND available_at IS NOT NULL`, [badPayout.earning_id]);
      if (reverted.rowCount !== 1) throw new Error('FINANCE_EXPANSION_PAYOUT_EARNING_REVERT_FAILED');
    }
    if (apply && existing.rowCount === 0) for (const order of planned) await insertEnrollmentAndEarning(clients, order, policy);
    if (apply && existing.rowCount === 0) await verifyPostState(clients, planned, badPayout ? badPayout.earning_id : null);
    if (apply && existing.rowCount === expectedCount) await verifyExistingPostState(clients, existing.rows, badPayout ? badPayout.earning_id : null);
    for (const owner of writable) await clients.get(owner).query('COMMIT');
    process.stdout.write(`${JSON.stringify({ mode: apply ? 'APPLY' : 'DRY_RUN', targets: targets.map(({service,database})=>({service,database})),
      orders: expectedCount, existingOrders: existing.rowCount, newOrders: apply && existing.rowCount===0 ? expectedCount : 0,
      statusCounts: existing.rowCount ? Object.fromEntries([...new Set(existing.rows.map(row=>row.status))].map(status=>[status,existing.rows.filter(row=>row.status===status).length]))
        : Object.fromEntries([...new Set(planned.map(row=>row.status))].map(status=>[status,planned.filter(row=>row.status===status).length])),
      payoutCleanup: badPayout ? { payoutId: fixturePayoutId, attempts: badPayout.attempts, allocations: badPayout.allocations } : null,
      syntheticProviderTransactions: planned.filter(row=>row.status==='COMPLETED'||row.status==='REFUNDED').every(row=>row.providerTransactionId===null),
    },null,2)}\n`);
  } finally {
    for (const client of clients.values()) { await client.query('ROLLBACK').catch(()=>{}); await client.end().catch(()=>{}); }
  }
}

async function insertOrder(clients, order, policy) {
  const payment = clients.get('payment');
  const snapshot = JSON.stringify({ id: policy.id, version: policy.version, revenueSharePct: order.revenueSharePct,
    platformFeePct: order.platformFeePct, currency: 'VND', demo: true, source: 'admin-finance-demo-expansion' });
  await payment.query(`INSERT INTO orders (id,user_id,product_type,course_id,course_version_id,product_title,instructor_id,course_title,
    amount,currency,status,payment_method,payment_code,provider_transaction_id,expires_at,trace_id,paid_at,commercial_policy_id,
    commercial_policy_version,commercial_policy_snapshot,created_at,updated_at,revenue_share_pct,platform_fee_pct)
    VALUES ($1,$2,'COURSE',$3,$4,$5,$6,$5,$7::numeric,'VND',$8,'SEPAY',$9,NULL,$10,$1,$11,$12,$13,$14::jsonb,$15,$15,$16::numeric,$17::numeric)`,
  [order.orderId,order.userId,order.courseId,order.courseVersionId,order.courseTitle,order.instructorId,order.amount,order.status,
    order.paymentCode,order.expiresAt,order.paidAt,policy.id,policy.version,snapshot,order.occurredAt,order.revenueSharePct,order.platformFeePct]);
  const metadata = JSON.stringify({ source: 'admin-finance-demo-expansion', provenance: 'DEVELOPMENT', demo: true });
  const created = JSON.stringify({ orderId:order.orderId,userId:order.userId,courseId:order.courseId,courseVersionId:order.courseVersionId,
    instructorId:order.instructorId,courseTitle:order.courseTitle,amount:Number(order.amount),currency:'VND',paymentCode:order.paymentCode,traceId:order.orderId });
  await payment.query(`INSERT INTO order_events (id,order_id,event_type,version,payload,metadata,occurred_at,created_at)
    VALUES ($1,$2,'ORDER_CREATED',1,$3::jsonb,$4::jsonb,$5,$5)`,[`${order.orderId}-created`,order.orderId,created,metadata,order.occurredAt]);
  if (order.paidAt) await payment.query(`INSERT INTO order_events (id,order_id,event_type,version,payload,metadata,occurred_at,created_at)
    VALUES ($1,$2,'ORDER_COMPLETED',2,$3::jsonb,$4::jsonb,$5,$5)`,[`${order.orderId}-completed`,order.orderId,
      JSON.stringify({orderId:order.orderId,paidAt:order.paidAt,source:'DEVELOPMENT'}),metadata,order.paidAt]);
  if (order.status === 'EXPIRED') await payment.query(`INSERT INTO order_events (id,order_id,event_type,version,payload,metadata,occurred_at,created_at)
    VALUES ($1,$2,'ORDER_EXPIRED',2,$3::jsonb,$4::jsonb,$5,$5)`,[`${order.orderId}-expired`,order.orderId,
      JSON.stringify({orderId:order.orderId,source:'DEVELOPMENT'}),metadata,order.expiresAt]);
  if (order.status === 'REFUNDED') {
    const refundId=`admin-demo-v2-refund-${order.month}-${order.slot}`;
    const requestedAt=new Date(order.paidAt.getTime()+3_600_000), executionAt=new Date(order.paidAt.getTime()+7_200_000), confirmedAt=new Date(order.paidAt.getTime()+10_800_000);
    await payment.query(`INSERT INTO refunds (id,order_id,status,amount,currency,reason,requested_by,requested_at,execution_pending_at,confirmed_at,created_at,updated_at)
      VALUES ($1,$2,'CONFIRMED',$3::numeric,'VND','Hoàn tiền mô phỏng Development',$4,$5,$6,$7,$5,$7)`,
    [refundId,order.orderId,order.amount,'nexedu-canonical-admin',requestedAt,executionAt,confirmedAt]);
    for (const [index,status] of ['REQUESTED','EXECUTION_PENDING','CONFIRMED'].entries()) await payment.query(
      `INSERT INTO refund_events (id,refund_id,status,actor_id,actor_role,reason,metadata,created_at) VALUES ($1,$2,$3,$4,'ADMIN',$5,$6::jsonb,$7)`,
      [`${refundId}-${status.toLowerCase()}`,refundId,status,'nexedu-canonical-admin','Refund demo Development',metadata,[requestedAt,executionAt,confirmedAt][index]]);
    await payment.query(`INSERT INTO order_events (id,order_id,event_type,version,payload,metadata,occurred_at,created_at)
      VALUES ($1,$2,'ORDER_REFUNDED',3,$3::jsonb,$4::jsonb,$5,$5)`,[`${order.orderId}-refunded`,order.orderId,
      JSON.stringify({orderId:order.orderId,refundId,source:'DEVELOPMENT'}),metadata,confirmedAt]);
  }
}

async function insertEnrollmentAndEarning(clients, order, policy) {
  const learning=clients.get('learning'); const payment=clients.get('payment');
  const holdMs = resolveHoldHours(policy) * 3_600_000;
  if (order.paidAt) {
    const enrollmentId=`admin-demo-v2-enrollment-${order.month}-${order.slot}`;
    const revokedAt=order.status==='REFUNDED'?new Date(order.paidAt.getTime()+10_800_000):null;
    await learning.query(`INSERT INTO enrollments (id,user_id,course_id,course_version_id,order_id,enrolled_at,revoked_at,revocation_reason)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[enrollmentId,order.userId,order.courseId,order.courseVersionId,order.orderId,order.paidAt,revokedAt,
      revokedAt?'DEVELOPMENT_DEMO_REFUND':null]);
    await learning.query(`INSERT INTO enrollment_entitlement_sources (id,enrollment_id,source_type,source_id,source_line_id,course_version_id,granted_at,revoked_at,revocation_reason)
      VALUES ($1,$2,'LEGACY_ORDER',$3,$4,$5,$6,$7,$8)`,[`${enrollmentId}-source`,enrollmentId,order.orderId,order.courseId,order.courseVersionId,
      order.paidAt,revokedAt,revokedAt?'DEVELOPMENT_DEMO_REFUND':null]);
  }
  if (order.earningStatus) await payment.query(`INSERT INTO instructor_earnings (id,order_id,instructor_id,course_id,gross_amount,platform_fee,
    revenue_share_pct,platform_fee_pct,net_amount,status,available_at,created_at)
    VALUES ($1,$2,$3,$4,$5::numeric,$6::numeric,$7::numeric,$8::numeric,$9::numeric,$10,$11,$12)`,
  [`admin-demo-v2-earning-${order.month}-${order.slot}`,order.orderId,order.instructorId,order.courseId,order.amount,order.platformFee,
    order.revenueSharePct,order.platformFeePct,order.netAmount,order.earningStatus,
    order.status==='REFUNDED'?null:(order.availableAt ?? new Date(order.occurredAt.getTime()+holdMs)),order.occurredAt]);
}

async function verifyPostState(clients, planned, revertedEarningId) {
  const ids=planned.map(row=>row.orderId);
  const orders=await clients.get('payment').query(`SELECT o.id,o.status,o.amount::text,o.provider_transaction_id,o.user_id,o.course_id,o.instructor_id,o.paid_at,
      (SELECT count(*)::int FROM order_events e WHERE e.order_id=o.id) AS events,
      (SELECT count(*)::int FROM refunds r WHERE r.order_id=o.id) AS refunds
      FROM orders o WHERE o.id=ANY($1::text[]) ORDER BY o.id`,[ids]);
  const earnings=await clients.get('payment').query(`SELECT order_id,gross_amount::text,platform_fee::text,net_amount::text,status FROM instructor_earnings WHERE order_id=ANY($1::text[])`,[ids]);
  const payouts=await clients.get('payment').query(`SELECT count(*)::int AS count FROM payouts WHERE id=$1`,[fixturePayoutId]);
  const enrollments=await clients.get('learning').query(`SELECT order_id,user_id,course_id,course_version_id,revoked_at FROM enrollments WHERE order_id=ANY($1::text[])`,[ids]);
  if (orders.rowCount!==expectedCount || earnings.rowCount!==planned.filter(row=>row.earningStatus).length
    || enrollments.rowCount!==planned.filter(row=>row.paidAt).length || Number(payouts.rows[0].count)!==0) {
    throw new Error('FINANCE_EXPANSION_READBACK_COUNT_MISMATCH');
  }
  const expected=new Map(planned.map(row=>[row.orderId,row]));
  for (const row of orders.rows) {
    const source=expected.get(row.id);
    if (!source || row.status!==source.status || row.user_id!==source.userId || row.course_id!==source.courseId
      || row.instructor_id!==source.instructorId || row.amount!==source.amount || row.provider_transaction_id!==null
      || (source.paidAt && new Date(row.paid_at).getTime()!==source.paidAt.getTime())
      || row.events!==(source.status==='REFUNDED'?3:source.paidAt||source.status==='EXPIRED'?2:1)
      || row.refunds!==(source.status==='REFUNDED'?1:0)) throw new Error('FINANCE_EXPANSION_ORDER_LINK_MISMATCH');
  }
  for (const row of enrollments.rows) {
    const source=expected.get(row.order_id);
    if (!source || row.user_id!==source.userId || row.course_id!==source.courseId || row.course_version_id!==source.courseVersionId
      || Boolean(row.revoked_at)!==(source.status==='REFUNDED')) throw new Error('FINANCE_EXPANSION_ENROLLMENT_LINK_MISMATCH');
  }
  for (const row of earnings.rows) {
    const source=expected.get(row.order_id);
    if (!source || moneyToCents(row.gross_amount)!==moneyToCents(row.platform_fee)+moneyToCents(row.net_amount)
      || row.status!==source.earningStatus) throw new Error('FINANCE_EXPANSION_EARNING_SPLIT_MISMATCH');
  }
  if (revertedEarningId) {
    const reverted=await clients.get('payment').query(`SELECT status FROM instructor_earnings WHERE id=$1`,[revertedEarningId]);
    if (reverted.rows[0]?.status!=='AVAILABLE') throw new Error('FINANCE_EXPANSION_PAYOUT_REVERT_READBACK_FAILED');
  }
}

export function resolveHoldHours(policy) {
  const hours = Number(policy?.earningHoldHours ?? 168);
  return Number.isFinite(hours) && hours >= 0 ? Math.trunc(hours) : 168;
}

export function verifyExistingCohort(rows, learners, courses, now, policy = { earningHoldHours: 168 }) {
  const learnerIds=new Set(learners.map(row=>row.id));
  const courseById=new Map(courses.map(row=>[row.id,row]));
  const holdMs = resolveHoldHours(policy) * 3_600_000;
  const counts=Object.fromEntries(['COMPLETED','REFUNDED','EXPIRED','PENDING'].map(status=>[status,0]));
  for (const row of rows) {
    const suffix=/^admin-demo-v2-order-(\d{4}-\d{2})-(\d{2})$/u.exec(row.id);
    const course=courseById.get(row.course_id);
    const expectedPaymentCode=`DEV-DEMO-ADMIN-V2-${suffix?.[1]}-${suffix?.[2]}`;
    const paid=['COMPLETED','REFUNDED'].includes(row.status);
    const earningParts=String(row.earning_split??'').split('|');
    const split=paid && paidSplit(row, earningParts);
    if (!suffix || !course || !learnerIds.has(row.user_id) || row.instructor_id!==course.instructorId
      || row.course_version_id!==course.versionId || row.amount!==String(course.price) || row.currency!=='VND'
      || row.payment_code!==expectedPaymentCode || row.trace_id!==row.id || row.provider_transaction_id!==null
      || !row.commercial_policy_snapshot?.demo || row.commercial_policy_snapshot?.source!=='admin-finance-demo-expansion'
      || row.status==='PENDING' && new Date(row.expires_at)<=now || new Date(row.created_at)>now
      || paid!==Boolean(row.paid_at) || row.paid_at && new Date(row.paid_at)>now
      || row.completion_events!==(paid?1:0) || row.refunds!==(row.status==='REFUNDED'?1:0)
      || row.earning_status!==(paid?(row.status==='REFUNDED'?'REFUNDED':new Date(row.paid_at).getTime()+holdMs<=now.getTime()?'AVAILABLE':'HELD'):null)
      || paid!==Boolean(row.earning_split) || paid&&!split) throw new Error('FINANCE_EXPANSION_EXISTING_COHORT_MISMATCH');
    counts[row.status]++;
  }
  if (rows.length!==expectedCount || counts.COMPLETED!==15 || counts.REFUNDED!==4 || counts.EXPIRED!==4 || counts.PENDING!==1) {
    throw new Error('FINANCE_EXPANSION_EXISTING_COHORT_MISMATCH');
  }
}

function paidSplit(row, earningParts) {
  return Number(row.revenue_share_pct)+Number(row.platform_fee_pct)===1
      && moneyToCents(row.amount)===moneyToCents((row.earning_split??'').split('|')[0])
    && earningParts.length===3 && moneyToCents(earningParts[0])===moneyToCents(earningParts[1])+moneyToCents(earningParts[2]);
}

async function verifyExistingPostState(clients, orders, revertedEarningId) {
  const ids=orders.map(row=>row.id);
  const enrollments=await clients.get('learning').query(`SELECT order_id,user_id,course_id,course_version_id,revoked_at FROM enrollments WHERE order_id=ANY($1::text[])`,[ids]);
  const sources=await clients.get('learning').query(`SELECT source_id,source_line_id,course_version_id,revoked_at FROM enrollment_entitlement_sources WHERE source_type='LEGACY_ORDER' AND source_id=ANY($1::text[])`,[ids]);
  const expectedPaid=orders.filter(row=>['COMPLETED','REFUNDED'].includes(row.status));
  if (enrollments.rowCount!==expectedPaid.length || sources.rowCount!==expectedPaid.length) throw new Error('FINANCE_EXPANSION_EXISTING_LINK_MISMATCH');
  for (const order of expectedPaid) {
    const enrollment=enrollments.rows.find(row=>row.order_id===order.id);
    const source=sources.rows.find(row=>row.source_id===order.id);
    const revoked=order.status==='REFUNDED';
    if (!enrollment || !source || enrollment.user_id!==order.user_id || enrollment.course_id!==order.course_id
      || enrollment.course_version_id!==order.course_version_id || Boolean(enrollment.revoked_at)!==revoked
      || source.source_line_id!==order.course_id || source.course_version_id!==order.course_version_id
      || Boolean(source.revoked_at)!==revoked) throw new Error('FINANCE_EXPANSION_EXISTING_LINK_MISMATCH');
  }
  if (revertedEarningId) {
    const reverted=await clients.get('payment').query(`SELECT status FROM instructor_earnings WHERE id=$1`,[revertedEarningId]);
    if (reverted.rows[0]?.status!=='AVAILABLE') throw new Error('FINANCE_EXPANSION_PAYOUT_REVERT_READBACK_FAILED');
  }
}

function moneyToCents(value) {
  const match=/^(\d+)(?:\.(\d{1,2}))?$/u.exec(String(value));
  if (!match) throw new Error('FINANCE_EXPANSION_INVALID_MONEY_READBACK');
  return BigInt(match[1])*100n+BigInt((match[2]??'').padEnd(2,'0'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch(error => { process.stderr.write(`${/^[A-Z][A-Z0-9_]{2,79}$/u.test(error?.message ?? '') ? error.message : 'FINANCE_EXPANSION_FAILED'}\n`); process.exitCode=1; });
}
