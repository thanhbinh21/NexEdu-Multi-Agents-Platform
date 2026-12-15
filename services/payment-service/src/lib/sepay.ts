import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export interface SePayConfig {
  accountNumber: string;
  bankAccount: string;
  bankName: string;
  accountName: string;
  qrTemplate: string;
  currency: 'VND';
  webhookMode: 'test' | 'live';
  sandboxQrAccount?: string;
  webhookSecret: string;
  verifyTimeoutMs: number;
  apiUrl: string;
  apiToken: string;
}

export interface SePayPaymentInfo {
  environment: 'test' | 'live';
  paymentCode: string;
  accountNumber: string | null;
  bankName: string | null;
  accountName: string | null;
  amount: number;
  currency: 'VND';
  qrCodeUrl: string | null;
}

export interface SePayWebhookTransaction {
  transactionId: string;
  accountNumber: string;
  orderCode: string;
  amount: number;
  transactionDate: string | null;
  referenceCode: string | null;
  raw: Record<string, unknown>;
}

const webhookSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String).refine((value) => value.length > 0),
  accountNumber: z.string().optional(),
  account_number: z.string().optional(),
  code: z.string().nullable().optional(),
  content: z.string().optional(),
  transferType: z.string().optional(),
  transfer_type: z.string().optional(),
  transferAmount: z.number().optional(),
  amount_in: z.number().optional(),
  transactionDate: z.string().optional(),
  transaction_date: z.string().optional(),
  referenceCode: z.string().nullable().optional(),
  reference_number: z.string().nullable().optional(),
}).passthrough();

function parseDurationMs(value: string): number {
  const match = /^(\d+)(ms|s|m)?$/i.exec(value.trim());
  if (!match) throw new Error('SEPAY_VERIFY_TIMEOUT must be a positive duration');
  const count = Number(match[1]);
  const unit = (match[2] || 'ms').toLowerCase();
  const multiplier = unit === 'm' ? 60_000 : unit === 's' ? 1_000 : 1;
  const result = count * multiplier;
  if (!Number.isSafeInteger(result) || result <= 0) throw new Error('SEPAY_VERIFY_TIMEOUT must be positive');
  return result;
}

export function loadSePayConfig(env: NodeJS.ProcessEnv = process.env): SePayConfig {
  const required = (name: string): string => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`${name} is required`);
    return value;
  };
  const currency = env.PAYMENT_CURRENCY || 'VND';
  if (currency !== 'VND') throw new Error('SePay integration supports VND only');
  const accountNumber = required('SEPAY_ACCOUNT_NUMBER');
  const bankAccount = env.SEPAY_BANK_ACCOUNT?.trim() || accountNumber;
  if (bankAccount !== accountNumber) {
    throw new Error('SEPAY_BANK_ACCOUNT must match SEPAY_ACCOUNT_NUMBER');
  }
  const apiUrl = required('SEPAY_API_URL').replace(/\/$/, '');
  let apiHost: string;
  try {
    const parsedApiUrl = new URL(apiUrl);
    if (parsedApiUrl.protocol !== 'https:') throw new Error('HTTPS is required');
    apiHost = parsedApiUrl.hostname.toLowerCase();
  } catch {
    throw new Error('SEPAY_API_URL must be a valid HTTPS endpoint');
  }
  const webhookMode = env.SEPAY_WEBHOOK_MODE?.trim().toLowerCase() || 'live';
  if (webhookMode !== 'test' && webhookMode !== 'live') {
    throw new Error('SEPAY_WEBHOOK_MODE must be test or live');
  }
  if (env.NODE_ENV === 'development') {
    if (webhookMode !== 'test') {
      throw new Error('Development payment requires an explicitly configured Test Mode webhook');
    }
    if (apiHost !== 'userapi-sandbox.sepay.vn') {
      throw new Error('Development payment requires the SePay sandbox API host');
    }
    const sandboxAccount = env.SEPAY_SANDBOX_ACCOUNT?.trim();
    if (!sandboxAccount || sandboxAccount !== accountNumber || env.SEPAY_SANDBOX_CONFIRMED !== 'true') {
      throw new Error('Development payment requires an explicitly confirmed SePay sandbox account');
    }
  } else if (webhookMode === 'test') {
    if (env.NODE_ENV !== 'production') {
      throw new Error('SePay Test Mode requires development or production runtime');
    }
    if (apiHost !== 'userapi-sandbox.sepay.vn') {
      throw new Error('Production Test Mode requires the SePay sandbox API host');
    }
    const sandboxAccount = env.SEPAY_SANDBOX_ACCOUNT?.trim();
    if (!sandboxAccount || sandboxAccount !== accountNumber || env.SEPAY_SANDBOX_CONFIRMED !== 'true') {
      throw new Error('Production Test Mode requires an explicitly confirmed SePay sandbox account');
    }
  } else {
    if (apiHost === 'userapi-sandbox.sepay.vn') {
      throw new Error('The SePay sandbox API host cannot be used outside development');
    }
  }
  const webhookSecret = webhookMode === 'test'
    ? required('SEPAY_TEST_WEBHOOK_SECRET')
    : required('SEPAY_WEBHOOK_SECRET');
  if (/^(replace-with|change-this)/i.test(webhookSecret)) {
    throw new Error('SePay webhook secret must be configured with a non-placeholder value');
  }

  return {
    accountNumber,
    bankAccount,
    bankName: required('SEPAY_BANK_NAME'),
    accountName: required('SEPAY_ACCOUNT_NAME'),
    qrTemplate: env.SEPAY_QR_TEMPLATE?.trim() || 'compact',
    currency: 'VND',
    webhookMode: webhookMode as 'test' | 'live',
    sandboxQrAccount: webhookMode === 'test' ? env.SEPAY_SANDBOX_QR_ACCOUNT?.trim() : undefined,
    webhookSecret,
    verifyTimeoutMs: parseDurationMs(env.SEPAY_VERIFY_TIMEOUT || '30s'),
    apiUrl,
    apiToken: required('SEPAY_API_TOKEN'),
  };
}

async function payoutTransactions(config: SePayConfig, content: string) {
  const host = config.webhookMode === 'test' ? 'userapi-sandbox.sepay.vn' : 'userapi.sepay.vn';
  if (config.apiUrl !== 'https://' + host + '/v2') return null;
  const url = new URL(config.apiUrl + '/transactions');
  url.searchParams.set('transaction_content', content);
  try {
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + config.apiToken, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(Math.min(config.verifyTimeoutMs, 3000)),
    });
    if (!response.ok) return null;
    const result = z.object({
      status: z.literal('success'), data: z.array(z.unknown()),
      meta: z.object({ pagination: z.object({ total: z.number().int(), has_more: z.literal(false) }) }),
    }).parse(await response.json());
    return result.meta.pagination.total === result.data.length ? result.data : null;
  } catch {
    return null;
  }
}

export async function verifyNoPayoutTransaction(config: SePayConfig, content: string) {
  return (await payoutTransactions(config, content))?.length === 0;
}

const exactVnd = (value: number) => z.union([z.literal(value), z.literal(String(value)), z.literal(value + '.00')]);

export async function findSandboxDebits(config: SePayConfig, content: string, amount: number, started: Date) {
  if (config.webhookMode !== 'test') return [];
  const rows = await payoutTransactions(config, content);
  if (!rows) throw new Error('PAYOUT_LOOKUP_UNAVAILABLE');
  const debit = z.object({
    id: z.string().min(1).max(100), reference_number: z.string().regex(/^[A-Za-z0-9._:-]{3,200}$/),
    transaction_date: z.string(), transfer_type: z.literal('out'), transaction_content: z.literal(content),
    account_number: z.literal(config.accountNumber), amount_out: exactVnd(amount), amount_in: exactVnd(0),
  });
  return rows.flatMap(row => {
    const match = debit.safeParse(row);
    if (!match.success) return [];
    const date = parseSePayTransactionDate(match.data.transaction_date);
    if (!date || date.getTime() + 999 < started.getTime() || date.getTime() > Date.now() + 60_000) return [];
    return [{ id: match.data.id, reference: match.data.reference_number, date }];
  }).sort((a, b) => a.date.getTime() - b.date.getTime() || a.id.localeCompare(b.id));
}

// Sandbox only. A bank instruction or an inbound callback cannot prove a debit.
export async function verifySandboxDebit(config: SePayConfig, reference: string, content: string, amount: number) {
  if (config.webhookMode !== 'test' || config.apiUrl !== 'https://userapi-sandbox.sepay.vn/v2') return false;
  const url = new URL(config.apiUrl + '/transactions');
  url.searchParams.set('reference_number', reference);
  try {
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + config.apiToken, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(Math.min(config.verifyTimeoutMs, 3000)),
    });
    if (!response.ok) return false;
    return z.object({
      meta: z.object({ pagination: z.object({ total: z.literal(1) }) }),
      data: z.tuple([z.object({
        transfer_type: z.literal('out'), reference_number: z.literal(reference),
        account_number: z.literal(config.accountNumber), transaction_content: z.literal(content),
        amount_out: exactVnd(amount), amount_in: exactVnd(0),
      })]),
    }).safeParse(await response.json()).success;
  } catch {
    return false;
  }
}

export function buildSePayPaymentInfo(
  config: Pick<SePayConfig, 'accountNumber' | 'bankName' | 'accountName' | 'qrTemplate' | 'currency' | 'webhookMode' | 'sandboxQrAccount'>,
  params: { orderCode: string; amount: number },
): SePayPaymentInfo {
  if (!Number.isSafeInteger(params.amount) || params.amount <= 0) {
    throw new Error('SePay payment amount must be a positive integer VND amount');
  }
  if (!/^[A-Z0-9-]{8,80}$/.test(params.orderCode)) {
    throw new Error('SePay payment code has an invalid format');
  }

  const query = new URLSearchParams({
    acc: config.accountNumber,
    bank: config.bankName,
    amount: String(params.amount),
    des: params.orderCode,
    template: config.qrTemplate,
    showinfo: 'false',
    holder: config.accountName,
  });
  const showTransferDetails = config.webhookMode === 'live' || config.sandboxQrAccount === config.accountNumber;

  return {
    environment: config.webhookMode,
    paymentCode: params.orderCode,
    accountNumber: showTransferDetails ? config.accountNumber : null,
    bankName: showTransferDetails ? config.bankName : null,
    accountName: showTransferDetails ? config.accountName : null,
    amount: params.amount,
    currency: config.currency,
    qrCodeUrl: showTransferDetails
      ? `https://vietqr.app/img?${query.toString()}` : null,
  };
}

export function verifySePayWebhookSignature(params: {
  rawBody: string;
  timestamp: string;
  signature: string;
  secret: string;
  nowMs?: number;
}): boolean {
  const timestamp = Number(params.timestamp);
  const nowSeconds = Math.floor((params.nowMs ?? Date.now()) / 1_000);
  if (!Number.isSafeInteger(timestamp) || Math.abs(nowSeconds - timestamp) > 300) return false;

  const expected = `sha256=${createHmac('sha256', params.secret)
    .update(`${params.timestamp}.${params.rawBody}`)
    .digest('hex')}`;
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const receivedBuffer = Buffer.from(params.signature, 'utf8');
  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer);
}

/** SePay transactionDate is wall-clock time in Vietnam (UTC+07:00). */
export function parseSePayTransactionDate(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value.replace(' ', 'T')}+07:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const roundTrip = new Date(parsed.getTime() + 7 * 60 * 60 * 1_000).toISOString().slice(0, 19).replace('T', ' ');
  return roundTrip === value ? parsed : null;
}

export function parseSePayWebhookPayload(payload: unknown): SePayWebhookTransaction {
  const parsed = webhookSchema.parse(payload);
  const direction = (parsed.transferType || parsed.transfer_type || '').toLowerCase();
  if (direction !== 'in') throw new Error('SePay webhook is not an inbound transfer');

  const accountNumber = parsed.accountNumber || parsed.account_number || '';
  // An older SePay prefix can truncate NEX codes; use the unambiguous signed memo.
  const memoCodes = [...new Set([...((parsed.content || '').matchAll(/\bNEX[A-F0-9]{30}\b/g))].map((match) => match[0]))];
  const providerCode = parsed.code?.trim() || '';
  const payoutMemo = /\bNX(?:[A-Z0-9]{25}|[A-F0-9]{32})\b/i;
  if (payoutMemo.test(parsed.content ?? '') || payoutMemo.test(providerCode)) {
    throw new Error('Payout memo cannot identify a course order');
  }
  const matchingTruncatedPrefix = /^NEX[A-F0-9]{7}$/.test(providerCode) && memoCodes[0]?.startsWith(providerCode);
  if (memoCodes.length > 1 || (memoCodes.length === 1 && providerCode && providerCode !== memoCodes[0] && !matchingTruncatedPrefix)) {
    throw new Error('SePay webhook contains conflicting payment codes');
  }
  const orderCode = memoCodes[0] || providerCode;
  const amount = parsed.transferAmount ?? parsed.amount_in;
  if (!accountNumber || !orderCode || typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('SePay webhook payload is incomplete');
  }

  return {
    transactionId: parsed.id,
    accountNumber,
    orderCode,
    amount,
    transactionDate: parsed.transactionDate || parsed.transaction_date || null,
    referenceCode: parsed.referenceCode || parsed.reference_number || null,
    raw: parsed,
  };
}
