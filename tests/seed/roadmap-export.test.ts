import { readFileSync, writeFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { ROADMAP_DATASET } from '../../data/canonical/dataset.js';

vi.mock('node:fs', async (importOriginal) => ({
  ...await importOriginal<typeof import('node:fs')>(),
  writeFileSync: vi.fn(),
}));

afterEach(() => vi.restoreAllMocks());

it('exports the canonical corpus without overwriting historical acceptance evidence', async () => {
  const corpus = readFileSync(new URL('../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8');
  vi.spyOn(console, 'log').mockImplementation(() => undefined);

  await import('../../scripts/roadmap-centric/export-catalog.js');

  const writes = vi.mocked(writeFileSync).mock.calls;
  expect(writes.map(([file]) => String(file))).toEqual(['data/generated/CANONICAL-CORPUS.json']);
  expect(JSON.parse(writes[0][1] as string)).toEqual(ROADMAP_DATASET);
  expect(writes[0][1]).toBe(corpus);
});
