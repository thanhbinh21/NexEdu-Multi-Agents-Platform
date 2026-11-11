import { fetchWithTimeout } from '../lib/http';
import { HttpException } from '@nestjs/common';
import { z } from 'zod';
import { hashEvidence, internalHeaders } from '@lms/nestjs-common';
import type { ContributionSupportContext, ContributionSupportEvidence } from '@lms/types';

const contextId = z.string().regex(/^[A-Za-z0-9:_-]{1,160}$/);
export const contributionSupportContextSchema = z.object({
  packVersionId: contextId,
  unitId: contextId,
  classification: z.enum(['CONTENT_CORRECTION', 'RIGHTS_DISPUTE', 'RELATION_DISPUTE', 'CREATOR_EXIT']),
}).strict();
const evidenceSchema = z.object({
  metadata: z.object({
    schemaVersion: z.literal(1),
    author: z.object({ kind: z.enum(['CREATOR','PLATFORM']), id: contextId, displayName: z.string() }).strict(),
    scopeSummary: z.string(),
    rights: z.object({ basis: z.enum(['ORIGINAL_CREATOR_CONTENT','ORIGINAL_PLATFORM_CONTENT','LICENSED_REUSE','WRITTEN_PERMISSION','UNKNOWN']), evidenceReference: z.string(), hostingGranted: z.boolean(), retainPublishedVersions: z.boolean(), maintenanceAllowed: z.boolean(), terms: z.string() }).strict(),
    relations: z.array(z.object({ kind: z.enum(['ALTERNATIVE_EXPLANATION','ADDITIONAL_PRACTICE','DEEPER_SCOPE','OUTSIDE_SUPPORTED_SCOPE','CORRECTION_PROPOSAL']), foundationPackVersionId: contextId.optional(), foundationUnitId: contextId.optional(), rationale: z.string() }).strict()),
  }).strict().nullable().optional(),
  packVersionId: contextId, packKey: z.string().min(1), version: z.number().int().positive(), title: z.string(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'RETIRED', 'WITHDRAWN']), updatedAt: z.string().datetime(),
  unitId: contextId, unitKey: z.string().min(1), unitTitle: z.string(),
  author: z.object({ kind: z.enum(['CREATOR','PLATFORM']), id: contextId, displayName: z.string() }).nullable(),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/).nullable(), contentAvailable: z.boolean(),
}).strict();

function unavailable(code:number, message:string, traceId:string): never {
  throw new HttpException({success:false,code,message,data:null,trace_id:traceId},code);
}

export async function verifyContributionSupportContext(context:ContributionSupportContext,userId:string,traceId:string) {
  const base=(process.env.COURSE_SERVICE_URL||'http://localhost:3002').replace(/\/$/,'');
  let response:Response;
  try {
    response=await fetchWithTimeout(`${base}/internal/contribution-pack-versions/${encodeURIComponent(context.packVersionId)}/support-evidence?${new URLSearchParams({unitId:context.unitId,userId})}`,{headers:internalHeaders('auth-service',traceId),signal:AbortSignal.timeout(8000)});
  } catch { return unavailable(503,'Course contribution evidence is unavailable; keep the report and retry verification',traceId); }
  const body=await response.json().catch(()=>null);
  if(!response.ok)return unavailable([400,403,404,409].includes(response.status)?response.status:503,'Exact contribution context cannot be verified by Course owner',traceId);
  const parsed=evidenceSchema.safeParse(body?.data);
  if(body?.success!==true||body?.code!==response.status||!parsed.success)return unavailable(503,'Course returned invalid contribution evidence',traceId);
  const evidence:ContributionSupportEvidence=parsed.data;
  if(evidence.packVersionId!==context.packVersionId||evidence.unitId!==context.unitId)return unavailable(409,'Contribution revision and Unit do not match',traceId);
  if(!evidence.author||!evidence.contentHash)return unavailable(409,'Legacy contribution lacks verified authorship and revision hash; use an ordinary Support report for review',traceId);
  if(context.classification==='CREATOR_EXIT'&&evidence.author.id!==userId)return unavailable(403,'Only the recorded Creator can report their own exit intent',traceId);
  return {context,evidence,evidenceHash:hashEvidence({context,evidence})};
}

export function storedContributionContext(events:unknown,traceId=''): ContributionSupportContext|null {
  if(!Array.isArray(events))return null;
  const event=events.find(candidate=>candidate?.eventType==='CASE_CREATED'&&candidate?.metadata&&Object.hasOwn(candidate.metadata,'contributionContext'));
  if(!event)return null;
  const parsed=contributionSupportContextSchema.safeParse(event.metadata.contributionContext);
  if(!parsed.success)return unavailable(409,'Stored contribution context is invalid; case needs owner review before disposition',traceId);
  return parsed.data;
}
