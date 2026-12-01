import type { IncomingMessage } from 'node:http';
import { createHash } from 'node:crypto';
import { fetchPinnedHttps, readBoundedResponseBody } from '@lms/nestjs-common/pinned-https';
import type { ResearchEvidenceV1 } from '@lms/types';
import { selectResearchTextExcerpt, tokenizeResearchTerms } from './research-source-reader.js';

export function githubRepositoryQueryHint(input: string): string | undefined {
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.port || url.username || url.password || url.search || url.hash) return;
    const match = /^\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)\/?$/u.exec(url.pathname);
    if (match && ![match[1], match[2]].some((part) => part === '.' || part === '..')) return `repo:${match[1]}/${match[2]}`;
  } catch { /* An invalid reference is not a discovery hint. */ }
  return undefined;
}

export async function discoverGitHubEvidence(query: string, policy: { maxIndexGets: number; maxSourceGets: number;
  queryTokens?: readonly string[];
  onIndexGet?: () => void; onSourceGet?: () => void }, signal: AbortSignal,
  deps: { fetchUrl?: (url: URL, signal: AbortSignal) => Promise<IncomingMessage> } = {}): Promise<ResearchEvidenceV1[]> {
  if (signal.aborted || policy.maxIndexGets < 2 || policy.maxSourceGets < 2) return [];
  let indexGets = 0; let sourceGets = 0;
  const hash = (text: string) => createHash('sha256').update(text).digest('hex');
  const read = async (url: string, kind: 'index' | 'source'): Promise<string> => {
    if (kind === 'index') {
      if (indexGets >= policy.maxIndexGets) throw new Error('GITHUB_READ_BOUND');
      indexGets++; policy.onIndexGet?.();
    } else {
      if (sourceGets >= policy.maxSourceGets) throw new Error('GITHUB_READ_BOUND');
      sourceGets++; policy.onSourceGet?.();
    }
    const readSignal = AbortSignal.any([signal, AbortSignal.timeout(8_000)]);
    const target = new URL(url);
    if (!['api.github.com', 'raw.githubusercontent.com'].includes(target.hostname)) throw new Error('GITHUB_HOST');
    const response = deps.fetchUrl ? await deps.fetchUrl(target, readSignal)
      : await fetchPinnedHttps(target, { signal: readSignal, headers: { accept: kind === 'index' ? 'application/vnd.github+json' : 'text/plain',
        'user-agent': 'NexEdu-ResearchAgent/1.0' }, maxHeaderSize: 16 * 1024 });
    const mime = response.headers['content-type']?.split(';')[0]?.trim();
    if (response.statusCode !== 200 || !(kind === 'index' ? ['application/json', 'application/vnd.github+json'] : ['text/plain', 'text/markdown']).includes(mime ?? '')) {
      response.destroy(); throw new Error('GITHUB_RESPONSE');
    }
    return readBoundedResponseBody(response, { signal: readSignal, maxWireBytes: 256 * 1024, maxDecodedBytes: 256 * 1024 });
  };
  try {
    const search = new URL('https://api.github.com/search/repositories');
    search.searchParams.set('q', `${query.slice(0, 160)} fork:false archived:false`);
    search.searchParams.set('per_page', '3');
    const result: unknown = JSON.parse(await read(search.href, 'index'));
    if (!result || typeof result !== 'object' || !('items' in result) || !Array.isArray(result.items)) return [];
    const licenses = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'CC0-1.0'] as const;
    for (const repository of result.items.slice(0, 3)) {
      if (!repository || repository.private !== false || repository.fork !== false || repository.archived !== false
        || typeof repository.full_name !== 'string' || !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/u.test(repository.full_name)
        || !licenses.includes(repository.license?.spdx_id) || indexGets >= policy.maxIndexGets || sourceGets + 2 > policy.maxSourceGets) continue;
      const name: string = repository.full_name;
      const license: typeof licenses[number] = repository.license.spdx_id;
      const commit: unknown = JSON.parse(await read(`https://api.github.com/repos/${name}/commits/HEAD`, 'index'));
      if (!commit || typeof commit !== 'object' || !('sha' in commit) || typeof commit.sha !== 'string' || !/^[a-f0-9]{40}$/u.test(commit.sha)) continue;
      const url = `https://raw.githubusercontent.com/${name}/${commit.sha}/README.md`;
      const readme = await read(url, 'source');
      if (readme.length < 20 || /all rights reserved|proprietary|documentation.{0,30}different licen[cs]e/iu.test(readme)) continue;
      // A repository SPDX tag alone does not establish document rights: require an explicit root-license reference in README.
      const licenseText = readme.replace(/!\[([^\]\n]*)\]\([^\)\n]*\)/gu, '$1');
      const licenseLink = /\[[^\]\n]*(?:license|licence|MIT|Apache|BSD|ISC|CC0)[^\]\n]*\]\(\.\/?((?:LICENSE|COPYING)(?:[.-](?:md|txt))?)\)|\[[^\]\n]*(?:license|licence|MIT|Apache|BSD|ISC|CC0)[^\]\n]*\]\(((?:LICENSE|COPYING)(?:[.-](?:md|txt))?)\)/iu.exec(licenseText);
      const licensePath = licenseLink?.[1] ?? licenseLink?.[2];
      if (!licensePath) continue;
      const licenseBody = await read(`https://raw.githubusercontent.com/${name}/${commit.sha}/${licensePath}`, 'source');
      const licenseMatches = license === 'MIT' ? /permission is hereby granted/iu.test(licenseBody) && /software is provided/iu.test(licenseBody)
        : license === 'Apache-2.0' ? /Apache License/iu.test(licenseBody) && /Version 2\.0/iu.test(licenseBody)
          : license.startsWith('BSD-') ? /redistribution and use in source and binary forms/iu.test(licenseBody) && /disclaimer/iu.test(licenseBody)
            : license === 'ISC' ? /permission to use, copy, modify/iu.test(licenseBody) : /CC0 1\.0|public domain dedication/iu.test(licenseBody);
      if (!licenseMatches) continue;
      const contentHash = hash(readme);
      return [{ evidenceId: `ev-gh-${hash(url).slice(0, 12)}`, sourceKind: 'EXTERNAL', publisherKey: 'github-oss', normalizedUrl: url,
        title: `${name} README`, locator: 'README.md:document', retrievedAt: new Date().toISOString(), publishedAtOrVersion: commit.sha,
        contentHash, rightsRef: `GITHUB_OSS_${license.replace(/[^a-zA-Z0-9]/gu, '_')}`,
        excerpt: selectResearchTextExcerpt(readme, policy.queryTokens ?? tokenizeResearchTerms(query), 4_000), stale: false,
        attribution: `${name} contributors — ${license}; summaries by NexEdu`, licenseUrl: `https://github.com/${name}/blob/${commit.sha}/${licensePath}`,
        githubRights: { repository: name, commit: commit.sha, license, licensePath, licenseContentHash: hash(licenseBody), readmeContentHash: contentHash } }];
    }
  } catch { /* A rate-limited or unverifiable OSS source remains unavailable; never bypass source policy. */ }
  return [];
}
