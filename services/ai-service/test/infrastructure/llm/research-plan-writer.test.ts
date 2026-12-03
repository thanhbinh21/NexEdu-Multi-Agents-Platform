import { describe, expect, it } from 'vitest';
import { researchPlanV2QualityWriterSchema, researchQualityStepResultV1Schema, researchExecutionJournalV2Schema } from '@lms/types';
import { loadDeepSeekServingProfile, type ProviderProfile } from '../../../src/agent-core/policies/ai-policy.js';
import { OpenAiCompatibleProviderAdapter } from '../../../src/infrastructure/llm/openai-compatible-provider.js';
import { getResearchPlanRepairFeedback, normalizeResearchStepArtifactV2ProviderOutput, projectResearchPlanV2BriefWriter } from '../../../src/infrastructure/llm/provider-registry.js';
import { createInitialLangGraphQualityJournalV2 } from '../../../src/learning-research/research-task.service.js';

const goal = { question: 'How should transactions and concurrent writes be designed?', answerCriteria: ['Explain atomicity and concurrency tradeoffs'], queries: ['database transaction concurrent writes'] };
const route = loadDeepSeekServingProfile({ capability: 'research-text', configured: true, maxPromptBytes:256_000,
  maxSchemaBytes:64_000, maxInputTokens:96_000, maxOutputTokens:12_000 } as ProviderProfile,true,
{ NODE_ENV:'development',DEEPSEEK_API_KEY:'synthetic',DEEPSEEK_BASE_URL:'https://gateway.example.net/v1',DEEPSEEK_MODEL:'deepseek-v4-flash' })!;
const request: any = { purpose:'research-text',inputSchema:'research.plan.v2',dataPolicy:'GENERAL',
  consent:{accepted:true,profileVersion:route.profileVersion,termsVersion:route.termsVersion},
  input:{goal:'Build a notes application with reliable transactions',language:'vi',qualityVersion:1,contentVersion:1,
    allowedPublishers:['postgresql-docs','sqlite-docs']},options:{maxOutputTokens:8000} };
const adapter = new OpenAiCompatibleProviderAdapter();
function extract(raw:unknown) { return adapter.extract(request,route,adapter.prepare(request,route),{
  id:'synthetic-plan',model:route.model,choices:[{finish_reason:'stop',message:{content:JSON.stringify(raw)}}],
  usage:{prompt_tokens:100,completion_tokens:200} }); }

describe('minimal PLAN writer boundary',()=>{
  it('binds quality ANALYZE ownership to assigned IDs instead of the model echo',()=>{
    const artifact:any=normalizeResearchStepArtifactV2ProviderOutput({questionIds:['wrong-model-id'],claims:[],coverage:{}},
      {stepId:'analyze-1',basisHash:'a'.repeat(64),questionIds:['goal-1'],qualityVersion:1});
    expect(artifact.questionIds).toEqual(['goal-1']);
  });
  it.each([
    {goals:[goal]},
    {goals:[{...goal,queries:Array.from({length:7},(_,i)=>`database transaction query ${i+1}`)}]},
    {brief:{goals:[{...goal,priority:'core',answerCriteria:goal.answerCriteria[0],queries:goal.queries[0]}],assumptions:null,language:'en',version:1}},
    {version:2,researchMode:'GENERAL_RESEARCH',outputProfile:{includeArchitectureBlueprint:false,includeComparisonMatrix:false,includeSkillLinks:false},
      brief:{goals:[{...goal,goalId:'model-id',deliverableIds:['ignored']}],deliverables:[{deliverableId:'d1',title:'Design'}],
        assumptions:[{id:'a1',text:'Single deployment',basis:'USER'}],publisherFamilies:['not-authorized']},clarificationNeeded:false},
  ])('normalizes writer shape and metadata while preserving substantive goals', raw=>{
    const extracted=extract(raw);
    const plan=(extracted.result as any).plan;
    expect(researchPlanV2QualityWriterSchema.safeParse(plan).success).toBe(true);
    expect(plan.brief.language).toBe('vi');
    expect(plan.brief.goals[0].question).toBe(goal.question);
    expect(plan.brief.goals[0].answerCriteria).toEqual(goal.answerCriteria);
    expect(plan.brief.goals[0].goalId).toBe('goal-1');
    expect(plan.publisherFamilies).toEqual(['postgresql-docs','sqlite-docs']);
    if(plan.brief.assumptions.length) expect(plan.brief.assumptions[0].basis).toBe('INFERRED');
    expect(extracted.usage).toEqual({inputTokens:100,outputTokens:200});
  });

  it('retains safe writer issue paths/codes through journal and exact repair feedback',()=>{
    const result=extract({goals:[{...goal,answerCriteria:[]}],['private-user-key']:'secret-value'}).result as any;
    expect(result.failure).toMatchObject({stage:'PLAN',code:'SCHEMA_MISMATCH',issues:[{path:'brief.goals[].answerCriteria',code:'too_small'}]});
    expect(JSON.stringify(result)).not.toMatch(/private-user-key|secret-value/);
    expect(researchQualityStepResultV1Schema.safeParse(result).success).toBe(true);
    const journal=createInitialLangGraphQualityJournalV2(1,new Date().toISOString(),'deepseek');
    journal.quality!.lastFailure=result.failure;
    expect(researchExecutionJournalV2Schema.parse(journal).quality!.lastFailure).toEqual(result.failure);
    expect(getResearchPlanRepairFeedback(result)).toEqual(['SCHEMA_MISMATCH: brief.goals[].answerCriteria: too_small']);
  });

  it('sanitizes arbitrary issue keys before they become repair instructions',()=>{
    const feedback=getResearchPlanRepairFeedback({failure:{stage:'PLAN',code:'SCHEMA_MISMATCH',issues:[
      {path:'brief.goals[].private-user-value',code:'private-error-code'},
    ]}});
    expect(feedback).toEqual(['SCHEMA_MISMATCH: brief.goals[]: invalid_schema']);
  });

  it.each([{goals:[]},{goals:[{question:goal.question}]},{goals:[{...goal,question:''}]}])('rejects missing research substance without a generic success fallback',raw=>{
    expect((extract(raw).result as any).failure.code).toBe('SCHEMA_MISMATCH');
  });

  it('supports focused clarification without requiring application metadata',()=>{
    const plan:any=projectResearchPlanV2BriefWriter({clarificationPrompt:'Which technical outcome should this research answer?'},
      ['postgresql-docs'],{goal:'I need some help',language:'en'});
    expect(researchPlanV2QualityWriterSchema.safeParse(plan).success).toBe(true);
    expect(plan.clarificationNeeded).toBe(true);
  });

  it('preserves the accepted compatibility mode and derives mode-required output flags',()=>{
    const plan:any=projectResearchPlanV2BriefWriter({goals:[goal]},['postgresql-docs'],
      {goal:'Compare transactional databases',language:'en',researchMode:'TECH_DECISION'});
    expect(plan.researchMode).toBe('TECH_DECISION');
    expect(plan.outputProfile.includeComparisonMatrix).toBe(true);
  });

  it('projects all eight goals before secondary queries and binds language deterministically',()=>{
    const raw={goals:Array.from({length:8},(_,i)=>({...goal,question:`Research component ${i+1}`,queries:[`primary query ${i+1}`,`secondary query ${i+1}`]}))};
    const plan:any=projectResearchPlanV2BriefWriter(raw,['postgresql-docs'],{goal:'Build a product',language:'vi'});
    expect(researchPlanV2QualityWriterSchema.safeParse(plan).success).toBe(true);
    expect(plan.brief.queryPlan).toHaveLength(12);
    expect(plan.brief.queryPlan.slice(0,8).flatMap((x:any)=>x.goalIds)).toEqual(plan.brief.goals.map((x:any)=>x.goalId));
  });
});
