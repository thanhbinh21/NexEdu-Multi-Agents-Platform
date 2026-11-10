import crypto from 'node:crypto';

/** Explicit development observation only; never a grading/acceptance bypass or application log. */
export function rejectedOutputDiagnostic(input: {
  dataClass: string;
  output: string;
  stage: string;
  reason: string;
}) {
  if (process.env.NODE_ENV !== 'development'
    || process.env.M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED !== 'true'
    || !['SYNTHETIC', 'PUBLIC_REVIEWED_RIGHTS_VERIFIED'].includes(input.dataClass)) return undefined;
  let output = input.output;
  for (const [key, value] of Object.entries(process.env)) {
    if (/(?:KEY|SECRET|TOKEN|PASSWORD|DATABASE_URL|CONNECTION_STRING)/i.test(key) && value && value.length >= 6) {
      output = output.split(value).join('[REDACTED]');
    }
  }
  output = output
    .replace(/Bearer\s+[A-Za-z0-9._~+\/-]+/gi, 'Bearer [REDACTED]')
    .replace(/(?:AIza[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,})/g, '[REDACTED]')
    .replace(/([?&](?:key|api_key|token|secret|password)=)[^\s&"<>]+/gi, '$1[REDACTED]')
    .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, '$1[REDACTED]@');
  const maximum = 16_000;
  return {
    kind: 'DEVELOPMENT_REJECTED_OUTPUT' as const,
    stage: input.stage.replace(/[^A-Z0-9_]/g, '').slice(0, 80),
    reason: input.reason.replace(/[^A-Z0-9_]/g, '').slice(0, 120),
    output: output.slice(0, maximum),
    truncated: output.length > maximum,
    sanitizedSha256: crypto.createHash('sha256').update(output).digest('hex'),
  };
}
