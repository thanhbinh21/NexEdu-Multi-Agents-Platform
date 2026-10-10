import { writeFile } from 'node:fs/promises';
import { ROADMAP_CENTRIC_DATASET } from './dataset.js';
const selected = new Set(ROADMAP_CENTRIC_DATASET.resources.flatMap(r => r.tier === 'FREE' ? [r.sourceId] : []));
const sources = ROADMAP_CENTRIC_DATASET.sources.filter(s => selected.has(s.id));
const results: Array<{ id: string; sourceUrl: string; destination?: string; status?: number; title?: string; titleOrigin?: string; verified: boolean; reason?: string }> = [];
let cursor = 0;
async function worker() {
  for (;;) {
    const source = sources[cursor++]; if (!source) return;
    try {
      const response = await fetch(source.url, { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'Mozilla/5.0 NexEdu development source verification' } });
      const body = await response.text();
      const isPdf = response.headers.get('content-type')?.includes('application/pdf') && body.startsWith('%PDF-');
      const title = isPdf ? source.title : body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim().slice(0, 300);
      const verified = response.ok && body.length > 200 && !/^(?:not found|access denied|just a moment)/i.test(title ?? '');
      results.push({ id: source.id, sourceUrl: source.url, destination: response.url, status: response.status, title, titleOrigin: isPdf ? 'Original source metadata; PDF signature verified' : 'Destination HTML title', verified, ...(!verified ? { reason: 'Cần đối chiếu browser evidence; HTTP check không xác nhận nội dung học.' } : {}) });
    } catch { results.push({ id: source.id, sourceUrl: source.url, verified: false, reason: 'Timeout/network; cần kiểm chứng bằng browser trước khi acceptance.' }); }
  }
}
async function main() {
  await Promise.all(Array.from({ length: 5 }, () => worker()));
  results.sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  await writeFile('tasks/audits/roadmap-centric/RESOURCE-DESTINATIONS.json', JSON.stringify({ checkedAt: new Date().toISOString(), method: 'Direct HTTP destination/title verification; supports no pedagogical effectiveness claim', results }, null, 2) + '\n');
  console.log(JSON.stringify({ checked: results.length, verified: results.filter(r => r.verified).length, unresolved: results.filter(r => !r.verified).map(r => ({ id: r.id, status: r.status })) }));
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Source verification failed'); process.exitCode = 1; });
