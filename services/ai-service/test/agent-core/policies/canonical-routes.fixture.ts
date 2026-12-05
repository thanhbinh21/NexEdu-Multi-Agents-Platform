export const capabilities = { modalities: ['TEXT'], tools: false, structuredOutput: 'JSON_OBJECT', streaming: false,
  reasoningModes: ['none'], tokenCount: 'LOCAL_O200K' };
const limits = { timeoutMs: 20_000, maxInputTokens: 4_000, maxOutputTokens: 1_000, maxWireBytes: 32_000,
  contextWindow: 8_000, headroom: 256, maxConcurrency: 2, rpm: 10, tpm: 10_000, rpd: 100 };
const options = { outputTokenField: 'max_tokens' };
function approved(id: string, dataClasses: string[] = ['GENERAL']) {
  return { id, version: 'v1', processorId: id, gatewayId: id, accountPoolId: 'common-account',
    termsVersion: 'general-v1', disclosure: 'General text processing', region: 'test', retention: 'none',
    dataClasses, taskClasses: ['GROUNDED_CHAT','STUDY_TURN','KNOWLEDGE_SYNTHESIS'],
    entitlementRef: 'fixture-only', costPolicy: 'REPORTED_REQUIRED', protocol: 'openai-chat-completions',
    model: id + '-model', baseUrl: 'https://' + id + '.example.com/v1', apiKeyEnv: 'NEXEDU_AI_SECRET_FIXTURE',
    capabilities, limits, options };
}
export const catalog = { version: 1, profiles: [approved('alpha'), approved('beta')] };
export function configuredFor(approvedCatalog: typeof catalog, swap = false): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { NODE_ENV: 'development', CACHE_REDIS_URL: 'redis://fixture', NEXEDU_AI_SECRET_FIXTURE: 'only-a-test',
    NEXEDU_AI_ROUTING_POLICY_JSON: JSON.stringify({ version: 1, defaultOrder: ['PRIMARY','SECONDARY'],
      taskClassOrder: { STUDY_TURN: ['SECONDARY','PRIMARY'] } }) };
  for (const [i, slot] of ['PRIMARY','SECONDARY'].entries()) {
    const p = approvedCatalog.profiles[swap ? 1-i : i]!;
    for (const [field,value] of Object.entries({ ENABLED: 'true', PROFILE_ID: p.id, PROFILE_VERSION: p.version,
      BASE_URL: p.baseUrl, MODEL: p.model, PROTOCOL: p.protocol, API_KEY_ENV: p.apiKeyEnv, ACCOUNT_POOL_ID: p.accountPoolId,
      CAPABILITIES_JSON: JSON.stringify(capabilities), LIMITS_JSON: JSON.stringify(limits), OPTIONS_JSON: JSON.stringify(options) })) {
      env['NEXEDU_AI_'+slot+'_'+field] = value;
    }
  }
  return env;
}
export function configured(swap = false): NodeJS.ProcessEnv {
  return configuredFor(catalog, swap);
}
export const ownerScopedCatalog = { version: 1, profiles: [approved('alpha', ['GENERAL','OWNER_SCOPED_READ']),
  approved('beta', ['GENERAL','OWNER_SCOPED_READ'])] };
