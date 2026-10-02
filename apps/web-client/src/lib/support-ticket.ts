const SUPPORT_TICKET_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSupportTicketId(value: string | null | undefined): value is string {
  return typeof value === 'string' && SUPPORT_TICKET_ID_PATTERN.test(value);
}

export type SupportTicketRequest =
  | { kind: 'none' }
  | { kind: 'invalid' }
  | { kind: 'ticket'; id: string };

export function resolveSupportTicketRequest(values: readonly string[]): SupportTicketRequest {
  if (values.length === 0) return { kind: 'none' };
  if (values.length !== 1 || !isSupportTicketId(values[0])) return { kind: 'invalid' };
  return { kind: 'ticket', id: values[0] };
}
