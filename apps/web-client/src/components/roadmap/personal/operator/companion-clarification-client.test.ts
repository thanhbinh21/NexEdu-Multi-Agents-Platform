import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ClarificationCard } from './clarification-card';
import { describe, expect, it } from 'vitest';
import {
  clarificationDraftStorageKey,
  clarificationPendingStorageKey,
  parseStoredClarificationReply,
  storedClarificationReplySchema,
} from './companion-clarification-client';

const request = {
  requestId: '11111111-1111-4111-8111-111111111111',
  expectedRevision: 4,
  clarificationReply: {
    rootTurnId: '22222222-2222-4222-8222-222222222222',
    questionTurnId: '33333333-3333-4333-8333-333333333333',
    revision: 2,
    answer: { kind: 'TEXT' as const, text: '  Backend  ' },
  },
};

describe('companion clarification client state', () => {
  it('keys reply drafts and pending commands to actor, conversation, question, and revision', () => {
    const args = ['actor-a', '44444444-4444-4444-8444-444444444444', request.clarificationReply.questionTurnId, 2] as const;
    expect(clarificationDraftStorageKey(...args)).not.toBe(clarificationDraftStorageKey('actor-b', args[1], args[2], args[3]));
    expect(clarificationPendingStorageKey(...args)).not.toBe(clarificationPendingStorageKey(args[0], args[1], args[2], 3));
  });

  it('parses only the exact pending clarification command shape', () => {
    expect(parseStoredClarificationReply(JSON.stringify(request))).toEqual({
      ...request,
      clarificationReply: {
        ...request.clarificationReply,
        answer: { kind: 'TEXT', text: 'Backend' },
      },
    });
    expect(parseStoredClarificationReply('{')).toBeNull();
    expect(parseStoredClarificationReply(JSON.stringify({ ...request, text: 'ordinary chat' }))).toBeNull();
    expect(storedClarificationReplySchema.safeParse({ ...request, clarificationReply: {
      ...request.clarificationReply, answer: { kind: 'TEXT', text: '   ' },
    } }).success).toBe(false);
  });
});

it('shows only the supplied suggestion and locks the card after a reply', () => {
  const render = (status: 'OPEN' | 'RESPONDED', options: { id: string; label: string }[]) =>
    renderToStaticMarkup(createElement(ClarificationCard, {
      actorId: 'actor', conversationId: 'conversation', revision: 4, disabled: false, onReply: async () => true,
      card: { ...request.clarificationReply, field: 'TOPIC', status, question: 'Chủ đề nào?', options,
        expiresAt: '2030-01-01T00:00:00Z' },
    }));
  expect(render('OPEN', [])).toContain('<textarea');
  const options = [{ id: request.requestId, label: 'Redis' }];
  expect(render('OPEN', options).match(/Redis/g)).toHaveLength(1);
  expect(render('RESPONDED', options)).not.toMatch(/<textarea|<button/);
});
