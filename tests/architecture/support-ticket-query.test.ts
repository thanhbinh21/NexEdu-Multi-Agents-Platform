import { describe, expect, it } from 'vitest';
import { resolveSupportTicketRequest } from '../../apps/web-client/src/lib/support-ticket';

const ticketId = 'f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a';

describe('support ticket query selection', () => {
  it('accepts only one valid ticket ID', () => {
    expect(resolveSupportTicketRequest([])).toEqual({ kind: 'none' });
    expect(resolveSupportTicketRequest([ticketId])).toEqual({ kind: 'ticket', id: ticketId });
  });

  it('rejects empty, malformed, and duplicate ticket ID values', () => {
    expect(resolveSupportTicketRequest([''])).toEqual({ kind: 'invalid' });
    expect(resolveSupportTicketRequest(['not-a-ticket'])).toEqual({ kind: 'invalid' });
    expect(resolveSupportTicketRequest([ticketId, ticketId])).toEqual({ kind: 'invalid' });
  });
});
