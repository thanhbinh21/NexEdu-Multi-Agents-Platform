import { readFileSync } from 'node:fs';
const content = ['services/catalog-service/src/scripts/data/java-backend-foundation.ts', 'services/catalog-service/src/scripts/data/learning-path-manifests.ts', 'scripts/seed/pre-m6-demo.mjs'].map(file => readFileSync(file, 'utf8')).join('\n');
const urls = [...new Set([...content.matchAll(/https:\/\/[^'"\s)]+/g)].map(match => match[0]))];
for (let index = 0; index < urls.length; index += 4) {
  const results = await Promise.all(urls.slice(index, index + 4).map(async url => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      const body = await response.text();
      const title = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1].replace(/\s+/g, ' ').trim().slice(0, 180) ?? null;
      return { url, status: response.status, finalUrl: response.url, title };
    } catch { return { url, status: 'FETCH_FAILED' }; }
  }));
  for (const result of results) console.log(JSON.stringify(result));
}
