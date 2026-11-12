import { describe, expect, it, vi } from 'vitest';

const observed = vi.hoisted(() => ({ addresses: [] as string[], remoteAddress: '', authorized: false, lookupCalls: 0, pinnedLookups: 0 }));
vi.mock('node:dns/promises', async importOriginal => {
  const actual = await importOriginal<typeof import('node:dns/promises')>();
  return { ...actual, lookup: async (...args: Parameters<typeof actual.lookup>) => {
    observed.lookupCalls++;
    const answers = await (actual.lookup as (...args: unknown[]) => Promise<unknown>)(...args);
    if (Array.isArray(answers)) observed.addresses = answers.map(answer => answer.address);
    return answers;
  } };
});
vi.mock('node:https', async importOriginal => {
  const actual = await importOriginal<typeof import('node:https')>();
  return { ...actual, request: (...args: unknown[]) => {
    const options = args[1] as { lookup?: (...args: unknown[]) => unknown };
    const pinnedLookup = options.lookup!;
    options.lookup = (...lookupArgs: unknown[]) => { observed.pinnedLookups++; return pinnedLookup(...lookupArgs); };
    const request = (actual.request as (...args: unknown[]) => ReturnType<typeof actual.request>)(...args);
    request.once('socket', socket => socket.once('secureConnect', () => {
      observed.remoteAddress = socket.remoteAddress ?? '';
      observed.authorized = 'authorized' in socket && socket.authorized === true;
    }));
    return request;
  } };
});

import { importPublicJdUrl } from '../../src/modules/roadmap-knowledge/career-intelligence/public-jd-import.js';

describe.runIf(process.env.CAREER_URL_NETWORK_TEST === 'true')('public JD real TLS connection', () => {
  it('connects the real authorized socket to the first validated address with no second DNS resolution', async () => {
    const text = await importPublicJdUrl('https://example.com/');
    expect(text).toContain('Example Domain');
    expect(observed.lookupCalls).toBe(1);
    expect(observed.pinnedLookups).toBe(1);
    expect(observed.remoteAddress).toBe(observed.addresses[0]);
    expect(observed.authorized).toBe(true);
  }, 15_000);
});
