// Read-only audit capture, never seed/reset/migrate. Secrets and private rows omitted.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';
import { fileURLToPath } from 'node:url';
import { resolveDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
const base=path.dirname(fileURLToPath(import.meta.url));
const before=JSON.parse(fs.readFileSync(path.join(base,'data-before.json')));
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const quote=s=>'"'+s.replaceAll('"','""')+'"';
const output={capturedAt:new Date().toISOString(),mode:'BEGIN READ ONLY; local timeout 12s; owner allowlists; aggregate/hash/catalog only; row_to_json exact serialization without normalization',owners:{},readiness:[]};
for(const [owner,old] of Object.entries(before.owners)){
 const client=new pg.Client({connectionString:resolveDevelopmentTarget(owner,{includeGenericOverrides:false,includeServiceOverride:false}).connectionString});
 await client.connect();
 try{
  await client.query('BEGIN READ ONLY');await client.query("SET LOCAL statement_timeout='12s'");
  const current={counts:[],historyComparison:[],migrationChecksums:[],schemaCatalog:{}};
  for(const t of old.tables){
   const count=Number((await client.query('SELECT count(*) AS count FROM '+quote(t.table))).rows[0].count);
   current.counts.push({table:t.table,before:t.count,after:count,delta:count-t.count});
  }
  for(const [table,hashes] of Object.entries(old.historyHashes)){
   const rows=(await client.query('SELECT row_to_json(t) AS row FROM '+quote(table)+' t ORDER BY id')).rows;
   const now=Object.fromEntries(rows.map(({row})=>[row.id,sha(JSON.stringify(row))]));
   current.historyComparison.push({table,beforeRows:Object.keys(hashes).length,currentRows:rows.length,changed:Object.keys(hashes).filter(id=>id in now&&now[id]!==hashes[id]),missing:Object.keys(hashes).filter(id=>!(id in now)),new:Object.keys(now).filter(id=>!(id in hashes))});
  }
  const migrations=(await client.query('SELECT migration_name,checksum,finished_at,rolled_back_at FROM _prisma_migrations ORDER BY migration_name')).rows;
  for(const m of migrations){const file=path.resolve('services',owner+'-service','prisma','migrations',m.migration_name,'migration.sql');current.migrationChecksums.push({name:m.migration_name,sourceExists:fs.existsSync(file),checksumMatches:fs.existsSync(file)&&sha(fs.readFileSync(file))===m.checksum,finished:Boolean(m.finished_at),rolledBack:Boolean(m.rolled_back_at)});}
  const fks=(await client.query("SELECT c.relname AS table_name, t.conname, pg_get_constraintdef(t.oid) AS definition FROM pg_constraint t JOIN pg_class c ON c.oid=t.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND t.contype='f' ORDER BY c.relname,t.conname")).rows;
  const indexes=(await client.query("SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname")).rows;
  const normalize=a=>JSON.stringify([...a].sort((x,y)=>JSON.stringify(x).localeCompare(JSON.stringify(y))));
  current.schemaCatalog={foreignKeys:fks,indexes,foreignKeysSameAsBefore:normalize(fks)===normalize(old.foreignKeys),indexesSameAsBefore:normalize(indexes)===normalize(old.indexes),limit:'Unchanged deployed catalog plus migration checksums does not prove complete Prisma index/FK semantic drift absence.'};
  if(owner==='course')current.technologySourceStartup=(await client.query('SELECT count(*)::int AS count,max(updated_at) AS latest_update FROM technology_sources')).rows;
  output.owners[owner]=current;
 }finally{await client.query('ROLLBACK').catch(()=>{});await client.end();}
}
for(const [name,port,route] of [['web',3000,'/'],['auth',3001,'/health'],['course',3002,'/health'],['payment',3003,'/health'],['media',3004,'/health'],['notification',3005,'/health'],['learning',3006,'/health'],['kong',8000,'/health']]){
 try{const response=await fetch('http://localhost:'+port+route,{signal:AbortSignal.timeout(12000)});output.readiness.push({name,port,status:response.status});await response.body?.cancel();}catch{output.readiness.push({name,port,status:'UNAVAILABLE'});}
}
fs.writeFileSync(path.join(base,'data-final.json'),JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({capturedAt:output.capturedAt,readiness:output.readiness,history: Object.fromEntries(Object.entries(output.owners).map(([k,v])=>[k,v.historyComparison])),countDeltas:Object.fromEntries(Object.entries(output.owners).map(([k,v])=>[k,v.counts.filter(t=>t.delta)]))}));
