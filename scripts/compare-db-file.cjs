const { Client } = require('pg');
const fs = require('fs');
const crypto = require('crypto');

const canonical = (v) =>
  Array.isArray(v)
    ? v.map(canonical)
    : v && typeof v === 'object'
    ? Object.fromEntries(
        Object.entries(v)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([key, val]) => [key, canonical(val)])
      )
    : v;
const hash = (v) => crypto.createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');

async function main() {
  const connectionString = process.env.DATABASE_URL || 'postgresql://course_user:3140541e0e8a6e6eca925dc9f7c4265196a081059c83c3b57513ceaa680a5b1d@127.0.0.1:5433/course_db?schema=public';
  const client = new Client({ connectionString });
  await client.connect();

  const res = await client.query('SELECT draft_dataset, published_dataset, revision, status, reviewed_hash FROM roadmap_catalog_state WHERE id = $1', ['canonical']);
  const dbRow = res.rows[0];
  const fileCorpus = JSON.parse(fs.readFileSync('data/generated/CANONICAL-CORPUS.json', 'utf8'));

  const fileHash = hash(fileCorpus);
  const dbDraftHash = hash(dbRow.draft_dataset);
  const dbPublishedHash = hash(dbRow.published_dataset);

  console.log('File Hash:        ', fileHash);
  console.log('DB Draft Hash:    ', dbDraftHash);
  console.log('DB Published Hash:', dbPublishedHash);
  console.log('DB Reviewed Hash: ', dbRow.reviewed_hash);
  console.log('Are file and DB draft identical?', fileHash === dbDraftHash);
  console.log('Are file and DB published identical?', fileHash === dbPublishedHash);

  // Compare roadmaps
  const fileSlugs = fileCorpus.roadmaps.map(r => r.slug);
  const dbDraftSlugs = dbRow.draft_dataset.roadmaps.map(r => r.slug);
  const dbPubSlugs = dbRow.published_dataset.roadmaps.map(r => r.slug);

  console.log('File roadmaps count:    ', fileSlugs.length);
  console.log('DB draft roadmaps count: ', dbDraftSlugs.length);
  console.log('DB pub roadmaps count:   ', dbPubSlugs.length);

  // Check differences in status between file and DB
  const fileStatusMap = new Map(fileCorpus.roadmaps.map(r => [r.slug, r.status]));
  const dbPubStatusMap = new Map(dbRow.published_dataset.roadmaps.map(r => [r.slug, r.status]));

  const statusDiffs = [];
  for (const [slug, status] of fileStatusMap) {
    const dbStatus = dbPubStatusMap.get(slug);
    if (status !== dbStatus) {
      statusDiffs.push({ slug, fileStatus: status, dbStatus });
    }
  }
  console.log('Status differences between file and DB published:', statusDiffs.length, statusDiffs);

  // Check differences in items
  console.log('File items:', fileCorpus.items.length, 'DB published items:', dbRow.published_dataset.items.length);
  console.log('File resources:', fileCorpus.resources.length, 'DB published resources:', dbRow.published_dataset.resources.length);
  console.log('File sources:', fileCorpus.sources.length, 'DB published sources:', dbRow.published_dataset.sources.length);
  console.log('File mappings:', fileCorpus.itemResourceMappings.length, 'DB published mappings:', dbRow.published_dataset.itemResourceMappings.length);

  await client.end();
}

main().catch(console.error);
