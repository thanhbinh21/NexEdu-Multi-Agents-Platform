import fs from 'node:fs';
import { createRequire } from 'node:module';
import { resolveAndVerifyDevelopmentTargets } from './lib/development-targets.mjs';
const f=JSON.parse(fs.readFileSync('scripts/fixtures/m5-v7-runtime-fixture.json','utf8'));
const { PrismaClient }=await import('../services/course-service/src/generated/prisma/index.js');
const { PrismaPg }=createRequire(new URL('../services/course-service/package.json',import.meta.url))('@prisma/adapter-pg');
const [{connectionString}]=await resolveAndVerifyDevelopmentTargets(['course']);
const url=new URL(connectionString); const ssl=url.searchParams.get('sslmode');url.searchParams.delete('sslmode');url.searchParams.delete('channel_binding');
const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.toString(),ssl:ssl?{rejectUnauthorized:!['require','prefer','no-verify'].includes(ssl)}:undefined})});
try {
 const rows=await db.draftAssistanceProposal.findMany({where:{packVersionId:f.versionId},orderBy:{createdAt:'asc'},select:{id:true,status:true,usage:true,fields:true,citations:true,model:true}});
 const version=await db.goalLearningPackVersion.findUnique({where:{id:f.versionId},include:{units:true}});
 const result={observedAt:new Date().toISOString(),classification:'TECHNICAL_DEVELOPMENT_EVIDENCE',rows,version};
 fs.writeFileSync('scripts/fixtures/m5-v7-quota-persistence-review.json',JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({rows:rows.map(r=>({id:r.id,status:r.status,usage:r.usage,fields:r.fields,citations:r.citations})),versionStatus:version?.status}));
}finally{await db.$disconnect();}
