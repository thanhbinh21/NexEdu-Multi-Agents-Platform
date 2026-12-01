import { Readable } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import { expect, it } from 'vitest';
import { discoverGitHubEvidence, githubRepositoryQueryHint } from '../../src/learning-research/research-github.js';
import { isResearchEvidenceProviderExportable } from '../../src/learning-research/publisher-manifest.js';
import { selectResearchTextExcerpt } from '../../src/learning-research/research-source-reader.js';

it('retains the existing bounded prefix for plain text, short Markdown and unmatched queries', () => {
  const plain = 'timeout documentation '.repeat(300);
  expect(selectResearchTextExcerpt(plain, ['timeout'], 4_000)).toBe(plain.slice(0, 4_000));
  const markdown = '# Overview\n' + 'Introduction '.repeat(400) + '\n## Other\nUnrelated details';
  expect(selectResearchTextExcerpt(markdown, ['cancellation'], 4_000)).toBe(markdown.slice(0, 4_000));
  expect(selectResearchTextExcerpt('# Tool\nShort text', ['tool'], 4_000)).toBe('# Tool\nShort text');
});

it('accepts only an exact public GitHub repository URL as a discovery hint, never as export proof', () => {
  expect(githubRepositoryQueryHint('https://github.com/example/tool')).toBe('repo:example/tool');
  expect(githubRepositoryQueryHint('https://github.com/example/tool/')).toBe('repo:example/tool');
  for (const url of ['http://github.com/example/tool', 'https://github.com.evil.test/example/tool',
    'https://user:secret@github.com/example/tool', 'https://github.com/example/tool/issues', 'https://github.com/example/tool?token=secret']) {
    expect(githubRepositoryQueryHint(url)).toBeUndefined();
  }
});

it.each(['inline', 'badge', 'long-readme'])('reads an immutable root README with an explicit %s license link and retains export proof', async (style) => {
  const urls: string[] = [];
  const commit = 'a'.repeat(40);
  const fetchUrl = async (url: URL) => {
    urls.push(url.href);
    const body = url.pathname === '/search/repositories' ? JSON.stringify({ items: [{ full_name: 'example/tool', private: false, fork: false, archived: false, license: { spdx_id: 'MIT' } }] })
      : url.pathname.endsWith('/commits/HEAD') ? JSON.stringify({ sha: commit })
      : url.pathname.endsWith('/README.md') ? '# Tool\nA useful TypeScript framework for building APIs.\n' + (style === 'long-readme'
        ? '\n## Sponsors\n' + 'Sponsor logos and donations. '.repeat(250) + '\n\n## Cancellation\nUse AbortController signal for cancellation.\n\n## Timeouts\nSet timeout to bound response waiting.\n\nLicensed under the [MIT License](LICENSE).'
        : style === 'inline'
        ? 'Licensed under the [MIT License](LICENSE).' : '[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)')
      : 'MIT License\nCopyright 2026 Example\nPermission is hereby granted, free of charge, to any person obtaining a copy\nTHE SOFTWARE IS PROVIDED AS IS.';
    const response = Readable.from([Buffer.from(body)]) as unknown as IncomingMessage;
    response.statusCode = 200;
    response.headers = { 'content-type': url.host === 'api.github.com' ? 'application/json' : 'text/plain' };
    return response;
  };
  let index = 0; let source = 0;
  const result = await discoverGitHubEvidence('repo:example/tool', { maxIndexGets: 2, maxSourceGets: 2,
    queryTokens: ['cancellation', 'timeout'],
    onIndexGet: () => { index++; }, onSourceGet: () => { source++; } }, new AbortController().signal, { fetchUrl });
  expect(result).toHaveLength(1);
  expect(result[0]!.normalizedUrl).toBe(`https://raw.githubusercontent.com/example/tool/${commit}/README.md`);
  expect(isResearchEvidenceProviderExportable(result[0]!)).toBe(true);
  if (style === 'long-readme') {
    expect(result[0]!.excerpt).toContain('AbortController signal');
    expect(result[0]!.excerpt).toContain('bound response waiting');
    expect(result[0]!.excerpt!.length).toBeLessThanOrEqual(4_000);
  }
  expect(index).toBe(2); expect(source).toBe(2);
  expect(urls.filter((url) => url.includes('raw.githubusercontent.com'))).toEqual([
    `https://raw.githubusercontent.com/example/tool/${commit}/README.md`, `https://raw.githubusercontent.com/example/tool/${commit}/LICENSE`,
  ]);
  expect(isResearchEvidenceProviderExportable({ ...result[0]!, normalizedUrl: `https://raw.githubusercontent.com/example/tool/main/README.md` })).toBe(false);
});

it('does not infer document rights from a repository license alone', async () => {
  const response = (body: unknown) => {
    const stream = Readable.from([Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]) as unknown as IncomingMessage;
    stream.statusCode = 200; stream.headers = { 'content-type': typeof body === 'string' ? 'text/plain' : 'application/json' }; return stream;
  };
  const result = await discoverGitHubEvidence('tool', { maxIndexGets: 2, maxSourceGets: 2 }, new AbortController().signal, {
    fetchUrl: async (url) => url.pathname === '/search/repositories'
      ? response({ items: [{ full_name: 'example/tool', private: false, fork: false, archived: false, license: { spdx_id: 'MIT' } }] })
      : url.pathname.endsWith('/commits/HEAD') ? response({ sha: 'a'.repeat(40) }) : response('# Tool\nDocumentation is proprietary, all rights reserved.'),
  });
  expect(result).toEqual([]);
});
