import crypto from 'node:crypto';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/index.js';
import { aiProviderClient } from '../../../infrastructure/clients/ai-client.js';
import { resolveApprovedSources, SourcePolicyError, type ApprovedSourceResolution } from './source-policy.js';
import { isDevelopmentOnlyGoalPack } from '../../legacy-compat/goal-pack/goal-pack-visibility.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { lockGoalPackByVersionId } from '../../legacy-compat/goal-pack/goal-pack-lock.js';
import {
  draftAssistanceApplySchema,
  draftAssistanceFieldsSchema,
  normalizeAndValidateProposal,
  sourceBundleHash,
  sourceIdForReference,
  type DraftAssistanceFields,
} from './draft-assistance.schema.js';
import {
  M5_S2_PROMPT_VERSION,
  M5_S2_SCHEMA_VERSION,
  S2_FIELD_NAMES,
  s2DraftAssistanceRequestSchema,
  type S2FieldName,
} from './s2-operations.js';
import { rejectedOutputDiagnostic } from './rejected-output-diagnostics.js';

export class DraftAssistanceError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: Record<string, unknown>) {
    super(message);
  }
}

function envFlag(name: string): boolean {
  return process.env[name]?.trim().toLowerCase() === 'true';
}

function actorFromRequest(request: { userId: string; role: string }) {
  if (!request.userId) throw new DraftAssistanceError(401, 'AUTH_REQUIRED', 'Authentication required');
  return request;
}

function asJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function fieldsFromUnit(unit: Record<string, unknown>): unknown {
  return {
    summary: unit.summary,
    mentalModel: unit.mentalModel,
    examples: unit.examples,
    counterexamples: unit.counterexamples,
    misconceptions: unit.misconceptions,
    tradeoffs: unit.tradeoffs,
    verificationCues: unit.verificationCues,
  };
}

function normalizeCurrentFields(unit: Record<string, unknown>): DraftAssistanceFields {
  const parsed = draftAssistanceFieldsSchema.safeParse(fieldsFromUnit(unit));
  if (!parsed.success) throw new DraftAssistanceError(409, 'S2_CURRENT_FIELDS_INVALID', 'Reload the current draft before requesting this operation');
  return parsed.data;
}

function sameFieldValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function reviewCitations(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((citation) => {
    if (!citation || typeof citation !== 'object' || Array.isArray(citation)) return citation;
    const record = citation as Record<string, unknown>;
    return {
      sourceId: record.sourceId,
      ...(typeof record.locator === 'string' && record.locator ? { locator: record.locator } : {}),
    };
  });
}

function rewriteAllowed(
  field: S2FieldName,
  currentFields: DraftAssistanceFields,
  approved: ApprovedSourceResolution,
  explicitlyConsented: boolean,
): boolean {
  const reviewedValue = approved.reviewedBaselineFields?.[field];
  return explicitlyConsented
    && approved.dataClass === 'PUBLIC_REVIEWED_RIGHTS_VERIFIED'
    && reviewedValue !== undefined
    && sameFieldValue(currentFields[field], reviewedValue);
}

function visiblePersistedDiagnostic(usage: Record<string, unknown>) {
  const saved = usage.developmentDiagnostic;
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return undefined;
  const record = saved as Record<string, unknown>;
  if (typeof record.output !== 'string' || typeof record.stage !== 'string' || typeof record.reason !== 'string') return undefined;
  if (usage.operation === 'rewrite'
    && (usage.selectedFieldConsent !== true || typeof usage.selectedFieldHash !== 'string' || !/^[a-f0-9]{64}$/.test(usage.selectedFieldHash))) return undefined;
  return rejectedOutputDiagnostic({
    dataClass: typeof usage.dataClass === 'string' ? usage.dataClass : '',
    output: record.output,
    stage: record.stage,
    reason: record.reason,
  });
}

@Injectable()
export class DraftAssistanceService {
  constructor(private readonly prisma: PrismaService) {}

  getConfig() {
    const enabled = false;
    return {
      enabled,
      provider: 'disabled',
      model: 'disabled',
      schemaVersion: M5_S2_SCHEMA_VERSION,
      promptVersion: M5_S2_PROMPT_VERSION,
      operations: ['rewrite'],
      supportedOperations: ['rewrite'],
      operationDisposition: { rewrite: 'SAFE_OFF', draft: 'SAFE_OFF', summary: 'REJECT', source_digest: 'REJECT' },
      applyRequiresExplicitAction: true,
      publishRemainsSeparate: true,
    };
  }

  async createProposal(rawInput: unknown, request: { userId: string; role: string; requestId: string }) {
    const actor = actorFromRequest(request);
    const parsed = s2DraftAssistanceRequestSchema.safeParse(rawInput);
    if (!parsed.success) throw new DraftAssistanceError(400, 'INVALID_REQUEST', 'Invalid draft assistance request');
    const input = parsed.data;
    if (input.operation !== 'rewrite') {
      throw new DraftAssistanceError(409, 'S2_OPERATION_UNAVAILABLE', 'Only selected-field rewrite is enabled; manual authoring remains available', {
        disposition: input.operation === 'draft' ? 'SAFE_OFF' : 'REJECT', operation: input.operation,
      });
    }
    if (process.env.NODE_ENV === 'production' || !envFlag('DRAFT_ASSISTANCE_ENABLED')) {
      throw new DraftAssistanceError(409, 'FEATURE_DISABLED', 'Draft assistance is off; manual authoring remains available');
    }
    const commandId = input.requestId || request.requestId;
    if (!commandId?.trim() || commandId.length > 160) {
      throw new DraftAssistanceError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Provide a stable requestId or x-request-id before starting generation');
    }
    const requestId = crypto.createHash('sha256').update(JSON.stringify([actor.userId, commandId])).digest('hex');
    const fingerprint = crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const preflight = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${actor.userId}, 5))::text`;
      const version = await tx.goalLearningPackVersion.findUnique({ where: { id: input.packVersionId }, include: { pack: true, units: { where: { id: input.unitId }, take: 1 } } });
      if (!version) throw new DraftAssistanceError(404, 'DRAFT_NOT_FOUND', 'Draft not found');
      if (version.pack.ownerId !== actor.userId) throw new DraftAssistanceError(403, 'DRAFT_OWNER_MISMATCH', 'Only the actual owner may authorize external processing');
      if (version.status !== 'DRAFT') throw new DraftAssistanceError(409, 'DRAFT_IMMUTABLE', 'Published version is immutable');
      if (version.updatedAt.getTime() !== new Date(input.expectedUpdatedAt).getTime()) throw new DraftAssistanceError(409, 'STALE_DRAFT', 'Reload the current draft');
      const unit = version.units[0];
      if (!unit) throw new DraftAssistanceError(404, 'UNIT_NOT_FOUND', 'Unit not found');
      const developmentOnly = isDevelopmentOnlyGoalPack(version) && process.env.NODE_ENV !== 'production';
      let approved: ApprovedSourceResolution;
      try { approved = resolveApprovedSources(unit.sourceReferences, input.sourceBundle, { ownerId: actor.userId, developmentOnly }); }
      catch (error) {
        throw new DraftAssistanceError(403, error instanceof SourcePolicyError ? error.code : 'SOURCE_PROCESSING_NOT_APPROVED', 'Source review and owner processing grant are required');
      }
      const currentFields = normalizeCurrentFields(unit as unknown as Record<string, unknown>);
      if (!input.selectedField || !rewriteAllowed(input.selectedField, currentFields, approved, input.allowSelectedFieldProcessing === true)) {
        throw new DraftAssistanceError(403, 'S2_REWRITE_SOURCE_NOT_AUTHORIZED', 'Admin review of the exact selected field and explicit owner consent are required; manual editing remains available');
      }
      const bundle = approved.sources.map(({ title, uri, version: sourceVersion, locator, excerpt }) => ({ title, uri, version: sourceVersion, ...(locator ? { locator } : {}), excerpt }));
      const bundleHash = sourceBundleHash(bundle);
      const existing = await tx.draftAssistanceProposal.findUnique({ where: { requestId } });
      if (existing) {
        const usage = existing.usage as Record<string, unknown>;
        if (existing.ownerId !== actor.userId || existing.packVersionId !== input.packVersionId || existing.unitId !== input.unitId
          || usage.requestFingerprint !== fingerprint || existing.sourceBundleHash !== bundleHash
          || !approved.providers.includes(existing.provider as 'gemini' | 'groq')) {
          throw new DraftAssistanceError(409, 'REQUEST_REPLAY_MISMATCH', 'Request identifier was used with different context');
        }
        if (existing.status === 'GENERATING') throw new DraftAssistanceError(409, 'REQUEST_IN_PROGRESS', 'Request is already in progress; no duplicate provider call');
        if (existing.status === 'FAILED') {
          const developmentDiagnostic = visiblePersistedDiagnostic(usage);
          throw new DraftAssistanceError(409, 'REQUEST_FAILED', 'This request failed; use manual authoring or explicitly start a new request', developmentDiagnostic ? { developmentDiagnostic } : undefined);
        }
        return { existing };
      }
      return { newRequest: true as const };
    });
    if ('existing' in preflight && preflight.existing) return this.toDto(preflight.existing);

    try { await aiProviderClient.getCapabilityProfile('draft-assistance'); }
    catch { throw new DraftAssistanceError(503, 'AI_SERVICE_UNAVAILABLE', 'Không thể kết nối dịch vụ hỗ trợ nội dung. Bạn vẫn có thể soạn thủ công.'); }
    throw new DraftAssistanceError(409, 'POLICY_DENIED', 'Hỗ trợ bản nháp AI hiện đã tắt. Bạn vẫn có thể soạn nội dung thủ công.');
  }
  async getSourceReviews(versionId:string,unitId:string,request:{userId:string;role:string}){
    const actor=actorFromRequest(request);
    const version=await this.prisma.goalLearningPackVersion.findUnique({where:{id:versionId},include:{pack:true,units:{where:{id:unitId},take:1}}});
    if(!version || !version.units[0]) throw new DraftAssistanceError(404,'DRAFT_NOT_FOUND','Draft Unit not found');
    if(version.pack.ownerId!==actor.userId) throw new DraftAssistanceError(403,'DRAFT_OWNER_MISMATCH','Only the actual owner may read processing grants');
    const refs=version.units[0].sourceReferences;
    const sources=Array.isArray(refs)?refs.flatMap(ref=>{
      const item=ref as any;const grant=item.aiProcessing;
      if(!grant || grant.authority!=='NEXEDU_EDITORIAL' || grant.ownerId!==actor.userId) return [];
      return [{title:item.title,uri:item.uri,version:item.version,...(item.locator?{locator:item.locator}:{}),referenceId:grant.referenceId,excerpt:grant.excerpt,excerptHash:grant.excerptHash,dataClass:grant.dataClass,providers:grant.providers,allowed:grant.grantedBy===actor.userId && Boolean(grant.grantedAt),reviewedFields:Array.isArray(grant.reviewedBaselineFields)?grant.reviewedBaselineFields.flatMap((baseline:unknown)=>baseline&&typeof baseline==='object'&&!Array.isArray(baseline)&&typeof (baseline as any).field==='string'?[(baseline as any).field]:[]):[]}];
    }):[];
    return {updatedAt:version.updatedAt,sources};
  }

  async reviewSource(raw:unknown, request:{userId:string;role:string}, versionId:string, unitId:string) {
    const actor=actorFromRequest(request);
    if(actor.role!=='ADMIN') throw new DraftAssistanceError(403,'EDITORIAL_REQUIRED','Editorial review requires Admin');
    const parsed=z.object({expectedUpdatedAt:z.string().datetime(),referenceId:z.string().regex(/^[a-f0-9]{64}$/),excerpt:z.string().trim().min(20).max(8000),dataClass:z.enum(['SYNTHETIC','PUBLIC_REVIEWED_RIGHTS_VERIFIED']),rightsConfirmed:z.literal(true),externalProcessingAllowed:z.literal(true),providers:z.array(z.enum(['gemini','groq'])).min(1).max(2),reviewedFields:z.array(z.object({field:z.enum(S2_FIELD_NAMES),valueHash:z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(S2_FIELD_NAMES.length).optional()}).strict().superRefine((request,context)=>{if(new Set((request.reviewedFields||[]).map(({field})=>field)).size!==(request.reviewedFields||[]).length)context.addIssue({code:z.ZodIssueCode.custom,path:['reviewedFields'],message:'Review each selected field only once'});if(request.dataClass==='SYNTHETIC'&&(request.reviewedFields||[]).length>0)context.addIssue({code:z.ZodIssueCode.custom,path:['reviewedFields'],message:'Synthetic sources cannot authorize field rewrites'});}).safeParse(raw);
    if(!parsed.success) throw new DraftAssistanceError(400,'INVALID_SOURCE_REVIEW','Invalid source review');
    return this.mutateSource(versionId,unitId,parsed.data.expectedUpdatedAt,async(version,refs)=>{
      if(parsed.data.dataClass==='SYNTHETIC' && (!isDevelopmentOnlyGoalPack(version) || process.env.NODE_ENV==='production')) throw new DraftAssistanceError(403,'SYNTHETIC_CONTEXT_DENIED','Synthetic review requires a registered development fixture');
      const reference=refs.find(ref=>sourceIdForReference(String(ref.uri),String(ref.version),typeof ref.locator==='string'?ref.locator:undefined)===parsed.data.referenceId);
      if(!reference) throw new DraftAssistanceError(404,'SOURCE_NOT_PINNED','Source not found');
      if(!['LICENSED_REUSE','WRITTEN_PERMISSION','ORIGINAL_CREATOR_CONTENT','ORIGINAL_PLATFORM_CONTENT'].includes(String(reference.useBasis)) || !reference.attribution || !reference.reviewedAt) throw new DraftAssistanceError(403,'SOURCE_RIGHTS_REQUIRED','Reviewed reusable rights and attribution are required');
      const unit=version.units[0];
      if(!unit) throw new DraftAssistanceError(404,'UNIT_NOT_FOUND','Draft Unit not found');
      const reviewedBaselineFields=(parsed.data.reviewedFields||[]).map(({field,valueHash})=>{
        const currentValue=(unit as unknown as Record<string,unknown>)[field];
        const parsedValue=draftAssistanceFieldsSchema.partial().safeParse({[field]:currentValue});
        if(!parsedValue.success) throw new DraftAssistanceError(409,'SOURCE_BASELINE_INVALID','Selected field must contain valid saved draft content before it can be reviewed');
        const value=parsedValue.data[field]!;
        const actualHash=crypto.createHash('sha256').update(JSON.stringify([field,value])).digest('hex');
        if(actualHash!==valueHash) throw new DraftAssistanceError(409,'SOURCE_BASELINE_CHANGED','Reload and review the current selected field before approving it');
        return {field,value,valueHash:actualHash};
      });
      reference.aiProcessing={authority:'NEXEDU_EDITORIAL',reviewerId:actor.userId,reviewedAt:new Date().toISOString(),referenceId:parsed.data.referenceId,excerpt:parsed.data.excerpt,excerptHash:crypto.createHash('sha256').update(parsed.data.excerpt).digest('hex'),dataClass:parsed.data.dataClass,providers:[...new Set(parsed.data.providers)],rightsConfirmed:true,externalProcessingAllowed:true,ownerId:version.pack.ownerId,grantedBy:null,grantedAt:null,...(reviewedBaselineFields.length?{reviewedBaselineFields}:{})};
      return {referenceId:parsed.data.referenceId,reviewed:true,reviewedFields:reviewedBaselineFields.map(({field})=>field),ownerGrantRequired:true};
    });
  }

  async grantSource(raw:unknown,request:{userId:string;role:string},versionId:string,unitId:string){
    const actor=actorFromRequest(request);
    const parsed=z.object({expectedUpdatedAt:z.string().datetime(),referenceId:z.string().regex(/^[a-f0-9]{64}$/),expectedExcerptHash:z.string().regex(/^[a-f0-9]{64}$/),allow:z.boolean()}).strict().safeParse(raw);
    if(!parsed.success) throw new DraftAssistanceError(400,'INVALID_SOURCE_GRANT','Invalid processing grant');
    return this.mutateSource(versionId,unitId,parsed.data.expectedUpdatedAt,async(version,refs)=>{
      if(version.pack.ownerId!==actor.userId) throw new DraftAssistanceError(403,'DRAFT_OWNER_MISMATCH','Only the actual owner may grant processing');
      const reference=refs.find(ref=>sourceIdForReference(String(ref.uri),String(ref.version),typeof ref.locator==='string'?ref.locator:undefined)===parsed.data.referenceId);
      const grant=reference?.aiProcessing as Record<string,unknown> | undefined;
      if(!grant || grant.excerptHash!==parsed.data.expectedExcerptHash || grant.ownerId!==actor.userId) throw new DraftAssistanceError(409,'SOURCE_REVIEW_CHANGED','Review the current approved excerpt first');
      grant.grantedBy=parsed.data.allow?actor.userId:null;grant.grantedAt=parsed.data.allow?new Date().toISOString():null;
      return {referenceId:parsed.data.referenceId,allowed:parsed.data.allow};
    });
  }

  private async mutateSource(versionId:string,unitId:string,expectedUpdatedAt:string,mutate:(version:any,refs:Record<string,unknown>[])=>Promise<Record<string,unknown>>){
    return this.prisma.$transaction(async tx=>{
      await lockGoalPackByVersionId(tx,versionId);
      const version=await tx.goalLearningPackVersion.findUnique({where:{id:versionId},include:{pack:true,units:{where:{id:unitId},take:1}}});
      if(!version || !version.units[0]) throw new DraftAssistanceError(404,'DRAFT_NOT_FOUND','Draft Unit not found');
      if(version.status!=='DRAFT') throw new DraftAssistanceError(409,'DRAFT_IMMUTABLE','Published version is immutable');
      if(version.updatedAt.getTime()!==new Date(expectedUpdatedAt).getTime()) throw new DraftAssistanceError(409,'STALE_DRAFT','Reload the current draft');
      const refs=JSON.parse(JSON.stringify(version.units[0].sourceReferences)) as Record<string,unknown>[];
      if(!Array.isArray(refs)) throw new DraftAssistanceError(400,'SOURCE_BUNDLE_REQUIRED','Sources required');
      const result=await mutate(version,refs);
      await tx.learningUnit.update({where:{id:unitId},data:{sourceReferences:asJson(refs)}});
      const updated=await tx.goalLearningPackVersion.update({where:{id:versionId},data:{internalReview:{},updatedAt:new Date()}});
      return {...result,updatedAt:updated.updatedAt};
    });
  }

  async getProposal(proposalId: string, request: { userId: string; role: string }) {
    const actor = actorFromRequest(request);
    const proposal = await this.prisma.draftAssistanceProposal.findUnique({ where: { id: proposalId } });
    if (!proposal) throw new DraftAssistanceError(404, 'PROPOSAL_NOT_FOUND', 'Draft assistance proposal not found');
    if (proposal.ownerId !== actor.userId) throw new DraftAssistanceError(403, 'PROPOSAL_OWNER_MISMATCH', 'Review the current owned draft before continuing');
    return this.toDto(proposal);
  }

  async applyProposal(proposalId: string, rawInput: unknown, request: { userId: string; role: string }) {
    const actor = actorFromRequest(request);
    const parsed = draftAssistanceApplySchema.safeParse(rawInput);
    if (!parsed.success) throw new DraftAssistanceError(400, 'INVALID_APPLY_REQUEST', parsed.error.issues[0]?.message || 'Invalid apply request');
    const proposal = await this.prisma.draftAssistanceProposal.findUnique({
      where: { id: proposalId },
      include: { packVersion: true },
    });
    if (!proposal) throw new DraftAssistanceError(404, 'PROPOSAL_NOT_FOUND', 'Draft assistance proposal not found');
    if (proposal.ownerId !== actor.userId) throw new DraftAssistanceError(403, 'PROPOSAL_OWNER_MISMATCH', 'Review the current owned draft before continuing');
    if (proposal.status === 'APPLIED') return this.toDto(proposal);
    if (proposal.status !== 'PROPOSED') throw new DraftAssistanceError(409, 'PROPOSAL_NOT_APPLICABLE', 'Review the current owned draft before continuing');
    const usage = proposal.usage as Record<string, unknown>;
    if (usage.operation !== 'rewrite') throw new DraftAssistanceError(409, 'S2_OPERATION_UNAVAILABLE', 'Only selected-field rewrite proposals can be applied', { operation: usage.operation, disposition: usage.operation === 'draft' ? 'SAFE_OFF' : 'REJECT' });
    if (proposal.packVersion.status !== 'DRAFT') throw new DraftAssistanceError(409, 'DRAFT_IMMUTABLE', 'Published goal pack version is immutable');
    if (new Date(parsed.data.expectedUpdatedAt).getTime() !== proposal.baseDraftUpdatedAt.getTime()) throw new DraftAssistanceError(409, 'STALE_PROPOSAL', 'Review the current owned draft before continuing');

    const storedFields = proposal.fields as DraftAssistanceFields;
    const selectedField = usage.selectedField;
    if (typeof selectedField !== 'string' || !S2_FIELD_NAMES.includes(selectedField as S2FieldName)) {
      throw new DraftAssistanceError(409, 'S2_PROPOSAL_INVALID', 'Selected-field proposal metadata is missing; manual authoring remains available');
    }
    const selectedFieldName = selectedField as S2FieldName;
    const submittedFields = parsed.data.fields || storedFields;
    for (const field of S2_FIELD_NAMES) {
      if (field !== selectedFieldName && !sameFieldValue(submittedFields[field], storedFields[field])) {
        throw new DraftAssistanceError(409, 'S2_UNSELECTED_FIELD_CHANGED', 'A selected-field rewrite cannot change other Unit fields');
      }
    }
    const fields = { ...storedFields, [selectedFieldName]: submittedFields[selectedFieldName] } as DraftAssistanceFields;
    const validated = normalizeAndValidateProposal({ fields, citations: reviewCitations(proposal.citations) });
    const now = new Date();
    const applied = await this.prisma.$transaction(async tx => {
      await lockGoalPackByVersionId(tx,proposal.packVersionId);
      const live=await tx.draftAssistanceProposal.findUnique({where:{id:proposal.id}});
      if(!live || live.status!=='PROPOSED') throw new DraftAssistanceError(409,'PROPOSAL_NOT_APPLICABLE','Proposal status changed');
      const version=await tx.goalLearningPackVersion.findUnique({where:{id:proposal.packVersionId},include:{pack:true,units:{where:{id:proposal.unitId},take:1}}});
      if(!version || version.pack.ownerId!==actor.userId) throw new DraftAssistanceError(403,'DRAFT_OWNER_MISMATCH','Only the current owner may apply');
      const refs=version.units[0]?.sourceReferences;
      const metadata=Array.isArray(proposal.sourceBundle)?proposal.sourceBundle as Array<{sourceId:string}>:[];
      const bundle=Array.isArray(refs)?metadata.flatMap(m=>{
        const ref=refs.find(candidate=>{
          const item=candidate as any;
          return sourceIdForReference(String(item.uri),String(item.version),typeof item.locator==='string'?item.locator:undefined)===m.sourceId;
        });
        if(!ref) return [];
        const item=ref as any;
        return [{title:item.title,uri:item.uri,version:item.version,...(item.locator?{locator:item.locator}:{}),excerpt:item.aiProcessing?.excerpt}];
      }):[];
      let approved: ApprovedSourceResolution;
      try {approved=resolveApprovedSources(refs,bundle,{ownerId:actor.userId,developmentOnly:isDevelopmentOnlyGoalPack(version)&&process.env.NODE_ENV!=='production'});if(!approved.providers.includes(proposal.provider as 'gemini'|'groq')) throw new Error('PROVIDER_NO_LONGER_ALLOWED');}
      catch {throw new DraftAssistanceError(409,'SOURCE_POLICY_CHANGED','Source processing grant is no longer valid');}
      if(sourceBundleHash(bundle)!==proposal.sourceBundleHash) throw new DraftAssistanceError(409,'SOURCE_POLICY_CHANGED','Source snapshot changed');
      const evidence=Array.isArray(proposal.citations)?proposal.citations as Array<Record<string,unknown>>:[];
      for(const citation of evidence.filter(item=>typeof item.claimId==='string' || typeof item.quote==='string')){
        const source=approved.sources.find(item=>item.sourceId===citation.sourceId);
        if(!source || citation.version!==source.version || (typeof citation.locator==='string'?citation.locator:undefined)!==source.locator || typeof citation.quote!=='string' || !source.excerpt.includes(citation.quote) || typeof citation.field!=='string' || !S2_FIELD_NAMES.includes(citation.field as S2FieldName) || typeof citation.claim!=='string' || !citation.claim.trim()) throw new DraftAssistanceError(409,'SOURCE_POLICY_CHANGED','Proposal evidence no longer matches the approved source snapshot');
      }
      const claimed = await tx.goalLearningPackVersion.updateMany({where:{id:proposal.packVersionId,status:'DRAFT',updatedAt:proposal.baseDraftUpdatedAt},data:{internalReview:{},updatedAt:now}});
      if(claimed.count!==1) throw new DraftAssistanceError(409,'STALE_PROPOSAL','Draft changed; create a new proposal');
      const won=await tx.draftAssistanceProposal.updateMany({where:{id:proposal.id,status:'PROPOSED'},data:{fields:asJson(validated.fields),status:'APPLIED',appliedAt:now,appliedUpdatedAt:now}});
      if(won.count!==1) throw new DraftAssistanceError(409,'PROPOSAL_NOT_APPLICABLE','Proposal status changed');
      const selectedValue = validated.fields[selectedFieldName];
      await tx.learningUnit.update({where:{id:proposal.unitId},data:{[selectedFieldName]:Array.isArray(selectedValue)?asJson(selectedValue):selectedValue}});
      return tx.draftAssistanceProposal.findUniqueOrThrow({where:{id:proposal.id}});
    });
    return this.toDto(applied);
  }

  async rejectProposal(proposalId: string, request: { userId: string; role: string }) {
    const actor = actorFromRequest(request);
    const proposal = await this.prisma.draftAssistanceProposal.findUnique({ where: { id: proposalId } });
    if (!proposal) throw new DraftAssistanceError(404, 'PROPOSAL_NOT_FOUND', 'Draft assistance proposal not found');
    if (proposal.ownerId !== actor.userId) throw new DraftAssistanceError(403, 'PROPOSAL_OWNER_MISMATCH', 'Review the current owned draft before continuing');
    if (proposal.status === 'REJECTED') return this.toDto(proposal);
    if (proposal.status !== 'PROPOSED') throw new DraftAssistanceError(409, 'PROPOSAL_NOT_REJECTABLE', 'Review the current owned draft before continuing');
    const rejected=await this.prisma.$transaction(async tx=>{
      await lockGoalPackByVersionId(tx,proposal.packVersionId);
      const updated=await tx.draftAssistanceProposal.updateMany({where:{id:proposal.id,ownerId:actor.userId,status:'PROPOSED'},data:{status:'REJECTED'}});
      if(updated.count!==1) throw new DraftAssistanceError(409,'PROPOSAL_NOT_REJECTABLE','Proposal status changed');
      return tx.draftAssistanceProposal.findUniqueOrThrow({where:{id:proposal.id}});
    });
    return this.toDto(rejected);
  }

  private toDto(proposal: {
    id: string;
    requestId: string;
    packVersionId: string;
    unitId: string;
    ownerId: string;
    baseDraftUpdatedAt: Date;
    sourceBundleHash: string;
    sourceBundle: unknown;
    fields: unknown;
    citations: unknown;
    status: string;
    provider: string;
    model: string;
    promptVersion: string;
    schemaVersion: string;
    usage: unknown;
    appliedAt: Date | null;
    appliedUpdatedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    const rawUsage=proposal.usage && typeof proposal.usage==='object' && !Array.isArray(proposal.usage)
      ? proposal.usage as Record<string,unknown>
      : undefined;
    const visibleDiagnostic=rawUsage ? visiblePersistedDiagnostic(rawUsage) : undefined;
    let usage: unknown=proposal.usage;
    if(rawUsage?.developmentDiagnostic) {
      const safeUsage={...rawUsage};
      delete safeUsage.developmentDiagnostic;
      usage={...safeUsage,...(visibleDiagnostic?{developmentDiagnostic:visibleDiagnostic}:{})};
    }
    return {
      id: proposal.id,
      requestId: proposal.requestId,
      packVersionId: proposal.packVersionId,
      unitId: proposal.unitId,
      ownerId: proposal.ownerId,
      baseDraftUpdatedAt: proposal.baseDraftUpdatedAt,
      sourceBundleHash: proposal.sourceBundleHash,
      sourceBundle: proposal.sourceBundle,
      fields: proposal.fields,
      citations: proposal.citations,
      status: proposal.status,
      provider: proposal.provider,
      model: proposal.model,
      promptVersion: proposal.promptVersion,
      schemaVersion: proposal.schemaVersion,
      usage,
      appliedAt: proposal.appliedAt,
      appliedUpdatedAt: proposal.appliedUpdatedAt,
      createdAt: proposal.createdAt,
      updatedAt: proposal.updatedAt,
    };
  }
}
