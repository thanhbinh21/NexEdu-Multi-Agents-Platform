import { z } from 'zod';
import {
  agentOwnedRoadmapDetailArgsV1Schema, agentOwnedRoadmapReadArgsV1Schema, agentPublicRoadmapDetailArgsV1Schema,
  agentPublicRoadmapReadArgsV1Schema,
  delegateResearchToolArgsV1Schema, delegationDecisionV1Schema,
  operatorDecisionSchema, operatorReasonClaimSchema, operatorReasonSchema,
  previewSkillsArgsSchema, readItemArgsSchema, readSkillArgsSchema, searchSkillsArgsSchema,
  prepareRemovePlacementsArgsSchema, prepareRenameTitleArgsSchema, prepareReorderPlacementsArgsSchema,
  type DelegationDecisionV1,
} from '@lms/types';

export type CapabilityEntry = 'COMPANION' | 'COMPANION_READ' | 'OPERATOR';
export type CapabilityEffect = 'READ' | 'PREPARE' | 'DELEGATE';
export type CapabilityDefinition = {
  name: string;
  version: 1;
  owner: 'COURSE' | 'LEARNING' | 'AI';
  effect: CapabilityEffect;
  purpose: 'companion-text' | 'operator-decision';
  executionPurpose?: 'research-text';
  inputSchema: z.ZodTypeAny;
  permission: string;
  exportPolicy: 'PUBLIC_CATALOG' | 'OWNER_SCOPED_READ' | 'OWNER_PREPARE' | 'SELECTED_CONTEXT' | 'NONE';
  availabilityKey: string;
  executorKey: string;
  description: string;
  entry: CapabilityEntry;
};

const publicSearch = agentPublicRoadmapReadArgsV1Schema;
const publicDetail = agentPublicRoadmapDetailArgsV1Schema;
const ownedSearch = agentOwnedRoadmapReadArgsV1Schema;
const ownedDetail = agentOwnedRoadmapDetailArgsV1Schema;
const clarifyReadArgs = z.object({ message: z.string().trim().min(1).max(1_000),
  candidateRefs: z.array(z.object({ kind: z.enum(['MY_ROADMAP', 'PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM']), id: z.string().min(1).max(120) }).strict()).max(20) }).strict();
const answerReadArgs = z.object({ text: z.string(), citationRefs: z.array(z.string()) }).strict();
const stopReadArgs = z.object({ reason: z.enum(['UNAVAILABLE', 'INSUFFICIENT_EVIDENCE', 'POLICY_DENIED']) }).strict();
const operatorPresentArgs = z.object({ candidateId: z.string().min(1).max(200), reasonClaims: z.array(operatorReasonClaimSchema).max(20) }).strict();
const operatorAskArgs = z.object({ question: z.string().trim().min(1).max(500) }).strict();
const operatorReplyArgs = z.object({ text: z.string().trim().min(1).max(1_000) }).strict();
const operatorStopArgs = z.object({ reason: operatorReasonSchema }).strict();
const definitions: CapabilityDefinition[] = [
  { name: 'search_public_roadmaps', version: 1, owner: 'COURSE', effect: 'READ', purpose: 'companion-text', inputSchema: publicSearch,
    permission: 'public-catalog-read', exportPolicy: 'PUBLIC_CATALOG', availabilityKey: 'course-public-snapshot', executorKey: 'search-public-roadmaps',
    description: 'Search published public roadmaps using the learner-supplied query. For a broad keyword search or request for all or matching roadmaps, omit kind unless the learner explicitly restricts the results to one roadmap type.',
    entry: 'COMPANION_READ' },
  { name: 'read_public_roadmap', version: 1, owner: 'COURSE', effect: 'READ', purpose: 'companion-text', inputSchema: publicDetail,
    permission: 'public-catalog-read', exportPolicy: 'PUBLIC_CATALOG', availabilityKey: 'course-public-snapshot', executorKey: 'read-public-roadmap',
    description: 'Read an observed public roadmap or Skill by its exact ID.', entry: 'COMPANION_READ' },
  { name: 'search_owned_roadmaps', version: 1, owner: 'LEARNING', effect: 'READ', purpose: 'companion-text', inputSchema: ownedSearch,
    permission: 'actor-owned-roadmap-read', exportPolicy: 'OWNER_SCOPED_READ', availabilityKey: 'learning-owned-roadmaps', executorKey: 'search-owned-roadmaps',
    description: 'Search the authenticated learner’s authorized My Roadmaps.', entry: 'COMPANION_READ' },
  { name: 'read_owned_roadmap', version: 1, owner: 'LEARNING', effect: 'READ', purpose: 'companion-text', inputSchema: ownedDetail,
    permission: 'actor-owned-roadmap-read', exportPolicy: 'OWNER_SCOPED_READ', availabilityKey: 'learning-owned-roadmaps', executorKey: 'read-owned-roadmap',
    description: 'Read one observed My Roadmap authorized for the authenticated learner.', entry: 'COMPANION_READ' },
  { name: 'answer_read', version: 1, owner: 'AI', effect: 'READ', purpose: 'companion-text', inputSchema: answerReadArgs,
    permission: 'grounded-answer', exportPolicy: 'NONE', availabilityKey: 'companion-text', executorKey: 'answer-read',
    description: 'Answer from the supplied observations and cite only supplied evidence.', entry: 'COMPANION_READ' },
  { name: 'clarify_read', version: 1, owner: 'AI', effect: 'READ', purpose: 'companion-text', inputSchema: clarifyReadArgs,
    permission: 'observed-candidate-clarification', exportPolicy: 'NONE', availabilityKey: 'companion-text', executorKey: 'clarify-read',
    description: 'Ask one clarification question using only observed candidate refs.', entry: 'COMPANION_READ' },
  { name: 'stop_read', version: 1, owner: 'AI', effect: 'READ', purpose: 'companion-text', inputSchema: stopReadArgs,
    permission: 'safe-stop', exportPolicy: 'NONE', availabilityKey: 'companion-text', executorKey: 'stop-read',
    description: 'Stop safely when the current evidence cannot support a response.', entry: 'COMPANION_READ' },
  { name: 'search_skills', version: 1, owner: 'COURSE', effect: 'READ', purpose: 'operator-decision', inputSchema: searchSkillsArgsSchema,
    permission: 'public-catalog-read', exportPolicy: 'PUBLIC_CATALOG', availabilityKey: 'course-public-snapshot', executorKey: 'search-skills',
    description: 'Search public whole Skills matching the goal. Use page 1 initially and limit at most 8.', entry: 'OPERATOR' },
  { name: 'read_skill', version: 1, owner: 'COURSE', effect: 'READ', purpose: 'operator-decision', inputSchema: readSkillArgsSchema,
    permission: 'observed-public-skill-read', exportPolicy: 'PUBLIC_CATALOG', availabilityKey: 'course-public-snapshot', executorKey: 'read-skill',
    description: 'Read the scope of one discovered Skill. Omit page/limit for scope only. Set page (limit<=8) only to discover child Item nodes when needed.', entry: 'OPERATOR' },
  { name: 'read_item', version: 1, owner: 'COURSE', effect: 'READ', purpose: 'operator-decision', inputSchema: readItemArgsSchema,
    permission: 'observed-public-item-read', exportPolicy: 'PUBLIC_CATALOG', availabilityKey: 'course-public-snapshot', executorKey: 'read-item',
    description: 'Read a public Item already observed in a Skill, when its details are needed.', entry: 'OPERATOR' },
  { name: 'preview_skills', version: 1, owner: 'LEARNING', effect: 'PREPARE', purpose: 'operator-decision', inputSchema: previewSkillsArgsSchema,
    permission: 'owner-prepare-preview', exportPolicy: 'OWNER_PREPARE', availabilityKey: 'learning-owner-prepare', executorKey: 'preview-skills',
    description: 'Prepare whole-Skill preview for 1–3 discovered Skills after reading their scope. Backend validates all Items and sources. Returns candidateId; no write.', entry: 'OPERATOR' },
  { name: 'prepare_remove_placements', version: 1, owner: 'LEARNING', effect: 'PREPARE', purpose: 'operator-decision', inputSchema: prepareRemovePlacementsArgsSchema,
    permission: 'owner-approved-roadmap-edit', exportPolicy: 'OWNER_PREPARE', availabilityKey: 'learning-owner-prepare', executorKey: 'prepare-remove-placements',
    description: 'Prepare removal of exact observed placement IDs from one admitted owned roadmap. Returns an impact preview; no write.', entry: 'OPERATOR' },
  { name: 'prepare_rename_title', version: 1, owner: 'LEARNING', effect: 'PREPARE', purpose: 'operator-decision', inputSchema: prepareRenameTitleArgsSchema,
    permission: 'owner-approved-roadmap-edit', exportPolicy: 'OWNER_PREPARE', availabilityKey: 'learning-owner-prepare', executorKey: 'prepare-rename-title',
    description: 'Prepare a title change for one admitted owned roadmap at its exact observed revision. Returns a preview; no write.', entry: 'OPERATOR' },
  { name: 'prepare_reorder_placements', version: 1, owner: 'LEARNING', effect: 'PREPARE', purpose: 'operator-decision', inputSchema: prepareReorderPlacementsArgsSchema,
    permission: 'owner-approved-roadmap-edit', exportPolicy: 'OWNER_PREPARE', availabilityKey: 'learning-owner-prepare', executorKey: 'prepare-reorder-placements',
    description: 'Prepare a complete permutation of exact observed placements in one group of an admitted owned roadmap. Returns a preview; no write.', entry: 'OPERATOR' },
  { name: 'present_candidate', version: 1, owner: 'AI', effect: 'READ', purpose: 'operator-decision', inputSchema: operatorPresentArgs,
    permission: 'observed-candidate-present', exportPolicy: 'NONE', availabilityKey: 'operator-decision', executorKey: 'present-candidate',
    description: 'Present an existing preview candidateId for exact learner confirmation. Cite only observed sourceRefs; performs no write.', entry: 'OPERATOR' },
  { name: 'ask_user', version: 1, owner: 'AI', effect: 'READ', purpose: 'operator-decision', inputSchema: operatorAskArgs,
    permission: 'clarification', exportPolicy: 'NONE', availabilityKey: 'operator-decision', executorKey: 'ask-user',
    description: 'Ask one missing-information question when the goal or choice is ambiguous.', entry: 'OPERATOR' },
  { name: 'reply_to_user', version: 1, owner: 'AI', effect: 'READ', purpose: 'operator-decision', inputSchema: operatorReplyArgs,
    permission: 'observed-facts-reply', exportPolicy: 'NONE', availabilityKey: 'operator-decision', executorKey: 'reply-to-user',
    description: 'Reply briefly using only observed facts; do not provide general tutoring, mastery predictions, or job/career claims.', entry: 'OPERATOR' },
  { name: 'stop_operator', version: 1, owner: 'AI', effect: 'READ', purpose: 'operator-decision', inputSchema: operatorStopArgs,
    permission: 'safe-stop', exportPolicy: 'NONE', availabilityKey: 'operator-decision', executorKey: 'stop-operator',
    description: 'Safely stop, including refusal of requests outside technology learning with OUTSIDE_SCOPE.', entry: 'OPERATOR' },
  { name: 'delegate_research', version: 1, owner: 'AI', effect: 'DELEGATE', purpose: 'companion-text', executionPurpose: 'research-text',
    inputSchema: delegateResearchToolArgsV1Schema, permission: 'research-delegation', exportPolicy: 'SELECTED_CONTEXT',
    availabilityKey: 'research-delegation', executorKey: 'delegate-research',
    description: 'Propose Research Advisor for a focused technology question needing authoritative sources or a comparison of two options by at most two decision criteria. The specialist finds sources, so a URL is optional. Suggest a narrow focus within broad requests. Write goal and focusQuestions in the learner’s language. Await separate consent. Use clarify_intent if the question lacks a target, and answer_learning for simple conceptual Q&A.',
    entry: 'COMPANION' },
];

export function getCapabilityDefinitions(entry: CapabilityEntry): CapabilityDefinition[] {
  return definitions.filter((definition) => definition.entry === entry);
}

type Zod4CheckDef = {
  check?: string;
  minimum?: number;
  maximum?: number;
  length?: number;
  format?: string;
  pattern?: RegExp;
  value?: number;
  inclusive?: boolean;
};

type Zod4Def = {
  type?: string;
  innerType?: z.ZodTypeAny;
  in?: z.ZodTypeAny;
  shape?: Record<string, z.ZodTypeAny>;
  checks?: Array<{ _zod?: { def?: Zod4CheckDef } }>;
  entries?: Record<string, string>;
  element?: z.ZodTypeAny;
  options?: z.ZodTypeAny[];
  values?: unknown[];
};

function readZodDef(schema: unknown): Zod4Def | undefined {
  if (!schema || typeof schema !== 'object') return undefined;
  const record = schema as { _zod?: { def?: Zod4Def }; _def?: Zod4Def };
  return record._zod?.def ?? record._def;
}

function unwrap(schema: z.ZodTypeAny): { schema: z.ZodTypeAny; optional: boolean } {
  if (!schema) throw new Error('MISSING_CAPABILITY_SCHEMA');
  const def = readZodDef(schema);
  if (def?.type === 'optional' || def?.type === 'default') {
    if (!def.innerType) return failUnsupported();
    return { ...unwrap(def.innerType), optional: true };
  }
  if (def?.type === 'pipe' && def.in) return unwrap(def.in);
  return { schema, optional: false };
}

export function projectProviderSchema(input: z.ZodTypeAny): Record<string, unknown> {
  if (!input || typeof input !== 'object' || !readZodDef(input)) return failUnsupported();
  const { schema } = unwrap(input);
  const def = readZodDef(schema);
  if (!def?.type) return failUnsupported();
  if (def.type === 'object') {
    const shape = def.shape ?? {};
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const [key, property] of Object.entries(shape)) {
      const result = unwrap(property);
      properties[key] = projectProviderSchema(result.schema);
      if (!result.optional) required.push(key);
    }
    return { type: 'object', properties, required, additionalProperties: false };
  }
  if (def.type === 'string') {
    const checks = (def.checks ?? []).map((check) => check._zod?.def).filter((check): check is Zod4CheckDef => Boolean(check));
    const exact = checks.find((check) => check.check === 'length_equals')?.length;
    const min = checks.find((check) => check.check === 'min_length')?.minimum ?? exact;
    const max = checks.find((check) => check.check === 'max_length')?.maximum ?? exact;
    const regex = checks.find((check) => check.check === 'string_format' && check.format === 'regex')?.pattern;
    const unsupported = checks.some((check) => {
      if (check.check === 'min_length' || check.check === 'max_length' || check.check === 'length_equals' || check.check === 'overwrite' || check.check === 'custom') {
        return false;
      }
      if (check.check === 'string_format' && (check.format === 'regex' || check.format === 'uuid')) return false;
      return true;
    });
    if (unsupported) return failUnsupported();
    const providerPattern = regex && !regex.source.includes('(?') ? { pattern: regex.source } : {};
    return { type: 'string', ...(min === undefined ? {} : { minLength: min }), ...(max === undefined ? {} : { maxLength: max }),
      ...providerPattern };
  }
  if (def.type === 'number') {
    const checks = (def.checks ?? []).map((check) => check._zod?.def).filter((check): check is Zod4CheckDef => Boolean(check));
    const minCheck = checks.find((check) => check.check === 'greater_than');
    const maxCheck = checks.find((check) => check.check === 'less_than');
    const min = minCheck?.value;
    const max = maxCheck?.value;
    const integer = checks.some((check) => check.check === 'number_format' && (check.format === 'safeint' || check.format === 'int'));
    const unsupported = checks.some((check) => {
      if (check.check === 'greater_than' || check.check === 'less_than' || check.check === 'multiple_of' || check.check === 'custom') return false;
      if (check.check === 'number_format' && (check.format === 'safeint' || check.format === 'int')) return false;
      return true;
    });
    if (unsupported) return failUnsupported();
    const multipleOf = checks.find((check) => check.check === 'multiple_of')?.value;
    return { type: integer ? 'integer' : 'number', ...(min === undefined ? {} : minCheck?.inclusive === false ? { exclusiveMinimum: min } : { minimum: min }),
      ...(max === undefined ? {} : maxCheck?.inclusive === false ? { exclusiveMaximum: max } : { maximum: max }),
      ...(multipleOf === undefined ? {} : { multipleOf }) };
  }
  if (def.type === 'enum') return { type: 'string', enum: Object.values(def.entries ?? {}) };
  if (def.type === 'array') {
    if (!def.element) return failUnsupported();
    const checks = (def.checks ?? []).map((check) => check._zod?.def).filter((check): check is Zod4CheckDef => Boolean(check));
    const minLength = checks.find((check) => check.check === 'min_length')?.minimum;
    const maxLength = checks.find((check) => check.check === 'max_length')?.maximum;
    const exactLength = checks.find((check) => check.check === 'length_equals')?.length;
    return { type: 'array', items: projectProviderSchema(def.element),
      ...(minLength !== undefined ? { minItems: minLength } : {}),
      ...(maxLength !== undefined ? { maxItems: maxLength } : {}),
      ...(exactLength !== undefined ? { minItems: exactLength, maxItems: exactLength } : {}) };
  }
  if (def.type === 'union') {
    const variants = def.options ?? [];
    return { anyOf: variants.map((variant) => projectProviderSchema(variant)) };
  }
  if (def.type === 'literal') {
    const value = def.values?.[0];
    return typeof value === 'string' ? { type: 'string', enum: [value] } : typeof value === 'number'
      ? { type: 'number', enum: [value] } : typeof value === 'boolean' ? { type: 'boolean', enum: [value] } : failUnsupported();
  }
  if (def.type === 'boolean') return { type: 'boolean' };
  return failUnsupported();
}

function failUnsupported(): never { throw new Error('UNSUPPORTED_PROVIDER_SCHEMA'); }

function projectOperatorDecodingSchema(schema: Record<string, unknown>): Record<string, unknown> {
  const { additionalProperties: _unsupported, properties, items, anyOf, description,
    minLength, maxLength, minItems, maxItems, minimum, maximum, exclusiveMinimum, exclusiveMaximum, multipleOf, pattern, ...legacy } = schema;
  // Bounds guide generation without multiplying decoder states; executor schemas still enforce every constraint.
  const constraints = Object.entries({ minLength, maxLength, minItems, maxItems, minimum, maximum,
    exclusiveMinimum, exclusiveMaximum, multipleOf, pattern })
    .filter(([, value]) => value !== undefined).map(([key, value]) => `${key}=${value}`).join('; ');
  const guidance = [description, constraints ? `Constraints: ${constraints}.` : undefined].filter(Boolean).join(' ');
  return {
    ...legacy,
    ...(guidance ? { description: guidance } : {}),
    ...(properties && typeof properties === 'object' && !Array.isArray(properties)
      ? { properties: Object.fromEntries(Object.entries(properties).map(([name, property]) =>
        [name, projectOperatorDecodingSchema(property as Record<string, unknown>)])) } : {}),
    ...(items && typeof items === 'object' && !Array.isArray(items)
      ? { items: projectOperatorDecodingSchema(items as Record<string, unknown>) } : {}),
    ...(Array.isArray(anyOf) ? { anyOf: anyOf.map((variant) =>
      projectOperatorDecodingSchema(variant as Record<string, unknown>)) } : {}),
  };
}

export function projectOperatorProviderDeclarations(allowedNames?: readonly string[]): Array<{ name: string; description: string; parameters: Record<string, unknown> }> {
  const definitions = getCapabilityDefinitions('OPERATOR');
  if (allowedNames?.some((name) => !definitions.some((definition) => definition.name === name))) {
    throw new Error('UNKNOWN_OPERATOR_CAPABILITY');
  }
  return definitions.filter(({ name }) => !allowedNames || allowedNames.includes(name)).map(({ name, description, inputSchema }) => {
    if (!inputSchema) throw new Error(`MISSING_CAPABILITY_SCHEMA:${name}`);
    return { name, description, parameters: projectOperatorDecodingSchema(projectProviderSchema(inputSchema)) };
  });
}

export function projectCompanionReadProviderDeclarations(allowedNames: readonly string[], maxCalls: 1 | 2 = 2, citationRefs?: readonly string[]) {
  const readDefinitions = getCapabilityDefinitions('COMPANION_READ');
  if (allowedNames.some((name) => !readDefinitions.some((definition) => definition.name === name && definition.owner !== 'AI'))) {
    throw new Error('UNKNOWN_READ_CAPABILITY');
  }
  const readCalls = readDefinitions.filter((definition) => definition.owner !== 'AI' && allowedNames.includes(definition.name));
  const callProperties = Object.fromEntries(readCalls.map(({ name, inputSchema }) => {
    const schema = projectProviderSchema(inputSchema);
    // Legacy Gemini parameters omit this keyword; strict typed validation still applies.
    delete schema.additionalProperties;
    return [name, schema];
  }));
  const readParameters = {
    type: 'object', properties: { calls: { type: 'array', minItems: 1, maxItems: maxCalls,
      items: { type: 'object', properties: callProperties } } },
    required: ['calls'],
  };
  const readCountGuidance = maxCalls === 1 ? 'Request one read' : 'Request one or two reads';
  const initialLookupGuidance = maxCalls === 1
    ? 'For this initial lookup, send one call and wait for its result before requesting any further reads. If several names or roadmap types are requested, use one broad search query rather than separate searches.' : '';
  const multiCallGuidance = maxCalls === 1 ? ''
    : ' If one response contains two calls, it may contain at most one search call; any other call must be a detail read for an exact roadmap ID already displayed or observed before that response.';
  const readDescription = `${readCountGuidance}, using at most one distinct search query across the entire read turn. ${initialLookupGuidance} A later search_* call may only be a cursor continuation of that exact query, using its server-provided cursor.${multiCallGuidance} For comparison, search once, then read exact candidate IDs in later calls. Each calls item must contain exactly one capability key, with only that capability’s arguments (example: {"calls":[{"${readCalls[0]?.name ?? 'search_public_roadmaps'}":{...}}]}). ${readCalls.map(({ name, description, inputSchema }) => {
    const schema = projectProviderSchema(inputSchema);
    const required = schema.required as string[];
    const optional = Object.keys(schema.properties as Record<string, unknown>).filter((argument) => !required.includes(argument));
    return `${name}: ${required.length ? `${required.join(', ')} (required); ` : ''}${optional.length ? `${optional.join(', ')} (optional). ` : ''}${description}`;
  }).join(' ')}`;
  return [
    ...(readCalls.length ? [{ name: 'read_roadmaps', description: readDescription, parameters: readParameters }] : []),
    ...readDefinitions.filter(({ owner }) => owner === 'AI').map(({ name, description, inputSchema }) => ({
      name, description: name === 'answer_read'
        ? `${description} citationRefs must contain only exact generation.passages[].refId values, never roadmap IDs, labels or source URLs.` : description,
      parameters: name === 'answer_read' ? { type: 'object', properties: { text: { type: 'string' },
        citationRefs: { type: 'array', ...(citationRefs?.length === 0 ? { maxItems: 0 } : {}),
          items: { type: 'string', ...(citationRefs?.length ? { enum: [...citationRefs] } : {}) } } }, required: ['text', 'citationRefs'] }
        : name === 'clarify_read' ? { type: 'object', properties: { message: { type: 'string' }, candidateRefs: {
          type: 'array', items: { type: 'object', properties: { kind: { type: 'string',
            enum: ['MY_ROADMAP', 'PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM'] }, id: { type: 'string' } }, required: ['kind', 'id'] },
        } }, required: ['message', 'candidateRefs'] }
          : name === 'stop_read' ? { type: 'object', properties: { reason: { type: 'string',
            enum: ['UNAVAILABLE', 'INSUFFICIENT_EVIDENCE', 'POLICY_DENIED'] } }, required: ['reason'] }
            : projectProviderSchema(inputSchema),
    })),
  ];
}

export function normalizeCompanionReadProviderAnswer(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const answer = value as Record<string, unknown>;
  const keys = Object.keys(answer);
  if (keys.every((k) => k === 'text' || k === 'citationRefs' || k === 'groundingStatus')
    && (answer.groundingStatus === undefined || answer.groundingStatus === 'GROUNDED')
    && typeof answer.text === 'string' && Array.isArray(answer.citationRefs)) {
    return { blocks: [{ text: answer.text, evidence: 'GROUNDED', citationRefs: answer.citationRefs }], groundingStatus: 'GROUNDED' };
  }
  if (keys.every((k) => k === 'blocks' || k === 'groundingStatus')
    && (answer.groundingStatus === undefined || answer.groundingStatus === 'GROUNDED')
    && Array.isArray(answer.blocks) && answer.blocks.length > 0) {
    return {
      blocks: answer.blocks.map((block) => (typeof block === 'object' && block !== null && !Array.isArray(block)
        ? { ...block, evidence: 'GROUNDED' } : block)),
      groundingStatus: 'GROUNDED',
    };
  }
  return undefined;
}

export function unflattenCompanionReadProviderCalls(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((call) => {
    if (typeof call !== 'object' || call === null || Array.isArray(call)) return call;
    const record = call as Record<string, unknown>;
    if (Object.hasOwn(record, 'name')) {
      const { name, ...args } = record;
      return { name, args };
    }
    const keys = Object.keys(record);
    if (keys.length !== 1 || keys[0] === undefined) return call;
    return { name: keys[0], args: record[keys[0]] };
  });
}

export function parseOperatorProviderCall(name: string, rawArgs: unknown) {
  const definition = getCapabilityDefinitions('OPERATOR').find((candidate) => candidate.name === name);
  if (!definition) return undefined;
  const args = definition.inputSchema.safeParse(rawArgs);
  if (!args.success) return undefined;
  const argsData = (typeof args.data === 'object' && args.data !== null ? args.data : {}) as Record<string, unknown>;
  const decisionValue = name === 'search_skills' || name === 'read_skill' || name === 'read_item' || name === 'preview_skills'
    || name === 'prepare_remove_placements' || name === 'prepare_rename_title' || name === 'prepare_reorder_placements'
    ? { kind: 'tool', name, args: args.data }
    : name === 'present_candidate' ? { kind: 'present', ...argsData }
      : name === 'ask_user' ? { kind: 'ask', ...argsData }
        : name === 'reply_to_user' ? { kind: 'reply', ...argsData }
          : name === 'stop_operator' ? { kind: 'stop', ...argsData } : undefined;
  const decision = operatorDecisionSchema.safeParse(decisionValue);
  return decision.success ? decision.data : undefined;
}

export function parseOperatorToolCall(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  if (record.kind !== 'tool' || typeof record.name !== 'string') return undefined;
  const definition = getCapabilityDefinitions('OPERATOR').find((candidate) => candidate.name === record.name);
  if (!definition || definition.effect !== 'READ' && definition.effect !== 'PREPARE'
    || !['search_skills', 'read_skill', 'read_item', 'preview_skills',
      'prepare_remove_placements', 'prepare_rename_title', 'prepare_reorder_placements'].includes(definition.name)) return undefined;
  const args = definition.inputSchema.safeParse(record.args);
  if (!args.success) return undefined;
  const decision = operatorDecisionSchema.safeParse({ kind: 'tool', name: definition.name, args: args.data });
  return decision.success && decision.data.kind === 'tool' ? decision.data : undefined;
}

export function projectCompanionDelegationProviderDeclaration(observedContextRefIds?: readonly string[]) {
  const definition = getCapabilityDefinitions('COMPANION').find((candidate) => candidate.name === 'delegate_research');
  if (!definition) throw new Error('MISSING_DELEGATE_RESEARCH_CAPABILITY');
  const schema = projectOperatorDecodingSchema(projectProviderSchema(definition.inputSchema));
  const properties = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
  if (properties.contextRefIds) {
    properties.contextRefIds = observedContextRefIds?.length
      ? { type: 'array', items: { type: 'string', enum: [...observedContextRefIds] } }
      : { type: 'array', items: { type: 'string' }, description: 'Omit or pass empty array when no context refs are observed.' };
  }
  return {
    name: definition.name,
    description: definition.description,
    parameters: { ...schema, properties },
  };
}

export function parseCompanionDelegationCall(
  rawArgs: unknown,
  allowedContextRefIds?: ReadonlySet<string>,
): DelegationDecisionV1 | undefined {
  const definition = getCapabilityDefinitions('COMPANION').find((candidate) => candidate.name === 'delegate_research');
  if (!definition) return undefined;
  const parsedArgs = definition.inputSchema.safeParse(rawArgs);
  if (!parsedArgs.success) return undefined;
  const data = parsedArgs.data as z.infer<typeof delegateResearchToolArgsV1Schema>;
  if (allowedContextRefIds && data.contextRefIds.some((id) => !allowedContextRefIds.has(id))) {
    return undefined;
  }
  const decision = delegationDecisionV1Schema.safeParse({
    kind: 'DELEGATE_RESEARCH',
    capability: 'research.advisor',
    capabilityVersion: 1,
    goal: data.goal,
    deliverable: data.deliverable,
    language: data.language,
    focusQuestions: data.focusQuestions,
    contextRefIds: data.contextRefIds,
  });
  return decision.success ? decision.data : undefined;
}
