import type { Prisma } from '../generated/prisma/index.js';
import { loadSePayConfig } from './sepay.js';

export type PayoutMode = 'test' | 'live';
export type PayoutSource = PayoutMode | null;

type PayoutSourceClient = Pick<Prisma.TransactionClient,
  'orderEvent' | 'paymentProviderTransaction' | 'paymentWebhookAudit' | 'payoutAllocation'>;

function groupByOrder<T extends { orderId: string | null }>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    if (!row.orderId) continue;
    const group = groups.get(row.orderId) ?? [];
    group.push(row);
    groups.set(row.orderId, group);
  }
  return groups;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function paymentMode(value: unknown): PayoutMode | null {
  return value === 'test' || value === 'live' ? value : null;
}

function isFinanceDemo(value: unknown): boolean {
  const record = asRecord(value);
  return record?.source === 'admin-finance-demo-expansion'
    && record.provenance === 'DEVELOPMENT'
    && record.demo === true;
}

export function payoutMode(): PayoutMode | null {
  const configuredMode = process.env.SEPAY_WEBHOOK_MODE?.trim().toLowerCase();
  if (configuredMode !== 'test' && configuredMode !== 'live') return null;
  try {
    return loadSePayConfig().webhookMode === configuredMode ? configuredMode : null;
  } catch {
    return null;
  }
}

export async function classifyOrderSources(
  tx: PayoutSourceClient,
  orderIds: string[],
): Promise<Map<string, PayoutSource>> {
  const ids = [...new Set(orderIds.filter((id) => typeof id === 'string' && id.length > 0))];
  if (!ids.length) return new Map();

  const [events, receipts, signedAudits] = await Promise.all([
    tx.orderEvent.findMany({
      where: { orderId: { in: ids }, eventType: { in: ['PAYMENT_VERIFIED', 'PAYOUT_SOURCE_VERIFIED', 'ORDER_CREATED', 'ORDER_COMPLETED'] } },
      select: { orderId: true, eventType: true, version: true, payload: true, metadata: true },
    }),
    tx.paymentProviderTransaction.findMany({
      where: { orderId: { in: ids }, provider: 'sepay' },
      select: { orderId: true, provider: true, providerTransactionId: true },
    }),
    tx.paymentWebhookAudit.findMany({
      where: { orderId: { in: ids }, provider: 'sepay', signatureValid: true, outcome: 'COMPLETED' },
      select: { orderId: true, provider: true, providerTransactionId: true, signatureValid: true, outcome: true },
    }),
  ]);

  const eventsByOrder = groupByOrder(events);
  const receiptsByOrder = groupByOrder(receipts);
  const auditsByOrder = groupByOrder(signedAudits);
  const origins = new Map<string, PayoutSource>();

  for (const orderId of ids) {
    const orderEvents = eventsByOrder.get(orderId) ?? [];
    const verified = orderEvents.filter((event) => event.eventType === 'PAYMENT_VERIFIED');
    const sourceAnnotations = orderEvents.filter((event) => event.eventType === 'PAYOUT_SOURCE_VERIFIED');
    if (verified.length) {
      if (verified.length !== 1 || sourceAnnotations.length > 1) {
        origins.set(orderId, null);
        continue;
      }
      const event = verified[0];
      const payload = asRecord(event.payload);
      const metadata = asRecord(event.metadata);
      const mode = paymentMode(payload?.webhookMode);
      const providerTransactionId = payload?.providerTransactionId;
      const orderReceipts = receiptsByOrder.get(orderId);
      const orderAudits = auditsByOrder.get(orderId);
      if (payload?.webhookMode !== undefined && !mode) {
        origins.set(orderId, null);
        continue;
      }
      const annotationPayload = asRecord(sourceAnnotations[0]?.payload);
      const completionEvent = orderEvents.find((candidate) => candidate.eventType === 'ORDER_COMPLETED');
      const legacyTestAnnotationMatches = sourceAnnotations.length === 1 && annotationPayload?.webhookMode === 'test'
          && annotationPayload.source === 'sepay-sandbox-api'
          && annotationPayload.providerTransactionId === providerTransactionId
          && Boolean(completionEvent && sourceAnnotations[0].version > completionEvent.version);
      const annotationMatches = mode
        ? !sourceAnnotations.length || mode === 'test' && legacyTestAnnotationMatches
        : legacyTestAnnotationMatches;
      const verifiedReceiptMatches = payload?.provider === 'sepay' && payload.amountVerified === true
        && typeof providerTransactionId === 'string' && metadata?.source === 'sepay-webhook'
        && orderReceipts?.length === 1 && orderReceipts[0].providerTransactionId === providerTransactionId
        && orderAudits?.length === 1 && orderAudits[0].providerTransactionId === providerTransactionId;
      origins.set(orderId, verifiedReceiptMatches && annotationMatches ? mode ?? 'test' : null);
      continue;
    }

    const created = orderEvents.filter((event) => event.eventType === 'ORDER_CREATED');
    const completed = orderEvents.filter((event) => event.eventType === 'ORDER_COMPLETED');
    if (sourceAnnotations.length !== 1 || created.length !== 1 || completed.length !== 1) {
      origins.set(orderId, null);
      continue;
    }
    const annotation = sourceAnnotations[0];
    const annotationPayload = asRecord(annotation.payload);
    const seedIdentity = !receiptsByOrder.has(orderId) && !auditsByOrder.has(orderId)
      && annotationPayload?.webhookMode === 'test'
      && isFinanceDemo(annotationPayload)
      && isFinanceDemo(created[0].metadata)
      && isFinanceDemo(completed[0].metadata)
      && annotation.version > completed[0].version;
    origins.set(orderId, seedIdentity ? 'test' : null);
  }

  return origins;
}

export async function payoutSource(tx: PayoutSourceClient, payoutId: string): Promise<PayoutSource> {
  const allocations = await tx.payoutAllocation.findMany({
    where: { payoutId, status: 'RESERVED' },
    select: { earning: { select: { orderId: true } } },
  });
  const orderIds = allocations.map((allocation) => allocation.earning.orderId);
  if (!orderIds.length) return null;
  const origins = await classifyOrderSources(tx, orderIds);
  const source = origins.get(orderIds[0]);
  return source && orderIds.every((orderId) => origins.get(orderId) === source) ? source : null;
}
