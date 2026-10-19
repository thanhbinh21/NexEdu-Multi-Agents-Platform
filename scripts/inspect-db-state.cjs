const { Client } = require('pg');

async function main() {
  const connectionString = process.env.DATABASE_URL || 'postgresql://course_user:3140541e0e8a6e6eca925dc9f7c4265196a081059c83c3b57513ceaa680a5b1d@127.0.0.1:5433/course_db?schema=public';
  const client = new Client({ connectionString });
  await client.connect();

  const res = await client.query('SELECT id, revision, status, reviewed_by, review_note, reviewed_hash, published_by, published_at, updated_at, draft_dataset, published_dataset FROM roadmap_catalog_state WHERE id = $1', ['canonical']);
  if (res.rows.length === 0) {
    console.log('No canonical state found in database!');
    await client.end();
    return;
  }
  const row = res.rows[0];
  console.log('State ID:', row.id);
  console.log('Revision:', row.revision);
  console.log('Status:', row.status);
  console.log('ReviewedBy:', row.reviewed_by);
  console.log('ReviewedHash:', row.reviewed_hash);
  console.log('ReviewNote:', row.review_note);
  console.log('PublishedBy:', row.published_by);
  console.log('PublishedAt:', row.published_at);
  console.log('UpdatedAt:', row.updated_at);

  const draftRoadmaps = row.draft_dataset?.roadmaps || [];
  const publishedRoadmaps = row.published_dataset?.roadmaps || [];
  console.log('Draft dataset roadmaps count:', draftRoadmaps.length);
  console.log('Published dataset roadmaps count:', publishedRoadmaps.length);

  const draftStatus = {};
  draftRoadmaps.forEach(r => draftStatus[r.status] = (draftStatus[r.status] || 0) + 1);
  console.log('Draft roadmaps status breakdown:', draftStatus);

  const draftKindStatus = {};
  draftRoadmaps.forEach(r => {
    const k = r.kind + ' ' + r.status;
    draftKindStatus[k] = (draftKindStatus[k] || 0) + 1;
  });
  console.log('Draft roadmaps kind status breakdown:', draftKindStatus);

  const pubStatus = {};
  publishedRoadmaps.forEach(r => pubStatus[r.status] = (pubStatus[r.status] || 0) + 1);
  console.log('Published roadmaps status breakdown:', pubStatus);

  const pubKindStatus = {};
  publishedRoadmaps.forEach(r => {
    const k = r.kind + ' ' + r.status;
    pubKindStatus[k] = (pubKindStatus[k] || 0) + 1;
  });
  console.log('Published roadmaps kind status breakdown:', pubKindStatus);

  console.log('Draft dataset items count:', row.draft_dataset?.items?.length);
  console.log('Published dataset items count:', row.published_dataset?.items?.length);
  console.log('Draft dataset sources count:', row.draft_dataset?.sources?.length);
  console.log('Published dataset sources count:', row.published_dataset?.sources?.length);
  console.log('Draft dataset resources count:', row.draft_dataset?.resources?.length);
  console.log('Published dataset resources count:', row.published_dataset?.resources?.length);
  console.log('Draft dataset mappings count:', row.draft_dataset?.itemResourceMappings?.length);
  console.log('Published dataset mappings count:', row.published_dataset?.itemResourceMappings?.length);

  await client.end();
}

main().catch(console.error);
