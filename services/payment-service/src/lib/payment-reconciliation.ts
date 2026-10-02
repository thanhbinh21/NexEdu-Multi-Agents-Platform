import { hashEvidence } from '@lms/nestjs-common';
import type { Prisma } from '../generated/prisma/index.js';

type ReconciliationClient = {
  paymentReconciliationItem: {
    upsert: (args: any) => Promise<any>;
  };
};

export type PaymentReconciliationReason =
  | 'UNMATCHED_PROVIDER_TRANSACTION'
  | 'AMOUNT_MISMATCH'
  | 'LATE_PAYMENT'
  | 'ACCOUNT_MISMATCH'
  | 'DUPLICATE_PROVIDER_TRANSACTION'
  | 'MANUAL_REVIEW';

export async function recordPaymentReconciliationItem(
  client: ReconciliationClient,
  input: {
    provider: string;
    providerTransactionId: string;
    orderId?: string | null;
    paymentCode?: string | null;
    amount: number;
    currency: string;
    reason: PaymentReconciliationReason;
    payload: Prisma.InputJsonValue;
    idempotencyKey?: string;
  },
) {
  const idempotencyKey = input.idempotencyKey || `payment-reconciliation:${input.provider}:${input.providerTransactionId}`;
  return client.paymentReconciliationItem.upsert({
    where: {
      provider_providerTransactionId: {
        provider: input.provider,
        providerTransactionId: input.providerTransactionId,
      },
    },
    create: {
      provider: input.provider,
      providerTransactionId: input.providerTransactionId,
      orderId: input.orderId || null,
      paymentCode: input.paymentCode || null,
      amount: input.amount,
      currency: input.currency,
      status: 'PENDING',
      reason: input.reason,
      payload: input.payload,
      idempotencyKey,
      evidenceHash: hashEvidence({
        provider: input.provider,
        providerTransactionId: input.providerTransactionId,
        orderId: input.orderId || null,
        paymentCode: input.paymentCode || null,
        amount: input.amount,
        currency: input.currency,
        reason: input.reason,
      }),
    },
    update: {},
  });
}
