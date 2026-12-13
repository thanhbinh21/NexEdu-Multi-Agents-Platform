// Process boundaries supplement service-local loaders; shell overrides within an owner remain valid.
const providerOwners = [
  [/^NEXEDU_AI_(PRIMARY_|SECONDARY_|SECRET_|ROUTING_POLICY_JSON$)/i, ['ai']],
  [/^AUTH_OTP_SECRET$/, ['auth']],
  [/^(AUTH_EMAIL_MODE|EMAIL_DEV_REDIRECT|AUTH_DEV_EMAIL_REDIRECT|DEMO_NOTIFICATION_FAIL_ATTEMPTS)$/, ['platform']],
  [/^RESEND_/, ['platform']],
  [/^REDIS_URL$/, ['auth']],
  [/^CACHE_REDIS_URL$/, ['course', 'ai']],
  [/^JWT_SECRET$/, ['auth']],
  [/^KONG_JWT_SECRET$/, []],
  [/^(GOOGLE_CLIENT_(ID|SECRET)|GOOGLE_REDIRECT_URL)$/, ['auth']],
  [/^NEXEDU_OPERATOR_(?:ENABLED|ALLOW_APPLY|APPROVED_POLICY)$/, ['learning', 'ai']],
  [/^LEARNING_DEVELOPMENT_CREATE_GRANT_JSON$/, ['learning']],
  [/^NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON$/, ['ai']],
  [/^(GEMINI_|NEXEDU_GEMINI_)/, []],
  [/^NEXEDU_COMPANION_/, ['ai']],
  [/^(OPENROUTER_|NEXEDU_OPENROUTER_|OPENAI_API_KEY|NEXEDU_INFERENCE_FALLBACK_POLICY$)/, []],
  [/^NEXEDU_(GROQ_|VIBI_|DEEPSEEK_)/, ['ai']],
  [/^NEXEDU_OPERATOR_(?!(?:ENABLED|ALLOW_APPLY|APPROVED_POLICY)$)/, ['ai']],
  [/^AI_SERVICE_AUTH_SECRET_/, ['ai']],
  [/^(GROQ_API_KEY|VIBI_(API_KEY|BASE_URL|MODEL)|DEEPSEEK_(API_KEY|BASE_URL|MODEL|ACCOUNT_ALIAS)|TRANSCRIPT_.*)$/, ['ai']],
  [/^DRAFT_ASSISTANCE_/, []],
  [/^COURSE_METADATA_/, ['course']],
  [/^AI_(?:TRANSCRIPTION|CREATOR_PATH_THUMBNAIL)_/, ['ai']],
  [/^(CLOUDFLARE_WORKERS_AI_API_TOKEN)$/, ['ai']],
  [/^COURSE_TRANSCRIPTION_(ENABLED|MODE|ACTOR_DAILY_SECONDS|PROJECT_DAILY_SECONDS|FFMPEG_PATH|FFPROBE_PATH|WORKER_MODE)$/, ['course']],
  [/^COURSE_TRANSCRIPTION_(?!(ENABLED|MODE|ACTOR_DAILY_SECONDS|PROJECT_DAILY_SECONDS|FFMPEG_PATH|FFPROBE_PATH|WORKER_MODE)$)/, []],
  [/^SEPAY_/, ['payment']],
  [/^(CLOUDINARY_URL|AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|AWS_SESSION_TOKEN|S3_.*|MEDIA_DELIVERY_SECRET|MUX_.*)$/, ['platform']],
];
const genericServiceCredentials = /^SERVICE_(AUTH|INTENT)_(KEYS|AUDIENCE)$/;
const serviceClientCredentialOwners = new Set(['ai', 'learning', 'course']);

export function ownerCommandEnvironment(owner, env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([key, value]) => {
    if (value === undefined) return false;
    if (owner === 'ai' && env.AI_PROCESS_ROLE === 'dispatcher'
      && /^(?:NEXEDU_AI_SECRET_|(?:GROQ|DEEPSEEK|VIBI)_API_KEY$)/i.test(key)) return false;
    if (key === 'SERVICE_CLIENT_AUTH_KEYS' && !serviceClientCredentialOwners.has(owner)) return false;
    if (owner === 'ai' && /^(DATABASE_URL|DIRECT_URL)$/i.test(key)) return false;
    if (owner === 'ai' && key === 'DIRECT_URL_AI') return false;
    if (genericServiceCredentials.test(key)) return false;
    if (/^(DATABASE_URL|DIRECT_URL)_/i.test(key)) return key === 'DATABASE_URL_' + owner.toUpperCase() || key === 'DIRECT_URL_' + owner.toUpperCase();
    return !providerOwners.some(([pattern, owners]) => pattern.test(key) && !owners.includes(owner));
  }));
}


// Web receives app config and OS/tool lookup only, even when E2E has loaded root config.
const platformKeys = new Set([
  'PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'TMPDIR',
  'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'HOMEDRIVE', 'HOMEPATH',
  'LANG', 'LC_ALL', 'TERM', 'COLORTERM', 'CI', 'NO_COLOR', 'FORCE_COLOR',
  'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS', 'PNPM_HOME',
]);
const webKeys = new Set([
  'NODE_ENV', 'PORT', 'HOSTNAME', 'GATEWAY_URL', 'AUTH_COOKIE_DOMAIN',
  'NEXT_PUBLIC_GATEWAY_URL', 'AUTH_PREFIX', 'COURSE_PREFIX', 'LEARNING_PREFIX', 'NOTIFICATION_PREFIX',
  'NEXT_PUBLIC_AUTH_PREFIX', 'NEXT_PUBLIC_COURSE_PREFIX',
  'NEXT_PUBLIC_LEARNING_PREFIX', 'NEXT_PUBLIC_NOTIFICATION_PREFIX',
  'NEXEDU_GRAFANA_URL', 'NEXEDU_PROMETHEUS_URL',
]);
export function webRuntimeEnvironment(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([key, value]) =>
    value !== undefined && (platformKeys.has(key.toUpperCase()) || webKeys.has(key))));
}

export function serviceOrchestrationEnvironment(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([key, value]) =>
    value !== undefined
    && !/^(DATABASE_URL|DIRECT_URL)(_|$)/i.test(key)
    && !genericServiceCredentials.test(key)));
}
