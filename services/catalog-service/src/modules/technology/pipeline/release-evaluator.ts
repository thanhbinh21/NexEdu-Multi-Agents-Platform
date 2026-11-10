import { cleanMarkdown } from './readme-extractor.js';

export type ReleaseChannel = 'STABLE' | 'LTS' | 'CANARY' | 'BETA' | 'RC' | 'SECURITY';
export type SignificanceLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ReleaseEvaluation {
  releaseVersion: string;
  releaseChannel: ReleaseChannel;
  significance: SignificanceLevel;
  displayTitle: string;
  displaySummary: string;
  notableChanges: string[];
  affectedAreas: string[];
  impact: string;
}

/**
 * Detect release channel: SECURITY > LTS > CANARY > BETA > RC > STABLE
 */
export function detectReleaseChannel(version: string, bodyText: string): ReleaseChannel {
  const lowerVersion = version.toLowerCase();
  const lowerBody = bodyText.toLowerCase();

  if (
    lowerBody.includes('cve-') ||
    lowerBody.includes('security fix') ||
    lowerBody.includes('security release') ||
    lowerBody.includes('vulnerability') ||
    lowerVersion.includes('security')
  ) {
    return 'SECURITY';
  }

  if (lowerVersion.includes('lts') || lowerBody.includes('long term support') || lowerBody.includes('(lts)')) {
    return 'LTS';
  }

  if (lowerVersion.includes('canary') || lowerVersion.includes('nightly')) {
    return 'CANARY';
  }

  if (lowerVersion.includes('beta')) {
    return 'BETA';
  }

  if (lowerVersion.includes('rc') || lowerVersion.includes('preview') || lowerVersion.includes('alpha')) {
    return 'RC';
  }

  return 'STABLE';
}

/**
 * Extract clean version tag from raw title
 * e.g. "2026-09-23, Version 22.23.3 'Jod' (LTS), @nodejs/releasers" -> "22.23.3"
 * e.g. "v16.4.0-canary.40" -> "16.4.0-canary.40"
 */
export function extractCleanVersion(rawTitle: string): string {
  const versionMatch = rawTitle.match(/v?(\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?)/);
  return versionMatch ? versionMatch[1] : rawTitle.trim();
}

/**
 * Filter out raw maintainer names, PR references, commit hashes and bot noise
 */
export function sanitizeChangeLine(line: string): string {
  return cleanMarkdown(line)
    // Remove PR tags like (#12345) or #12345
    .replace(/\(#\d+\)/g, '')
    .replace(/#\d+\b/g, '')
    // Remove maintainer attribution: by @user or @user/team
    .replace(/\bby\s+@[\w-]+(?:\/[\w-]+)?/gi, '')
    .replace(/@[\w-]+(?:\/[\w-]+)?/g, '')
    // Remove commit hashes (7-40 hex chars)
    .replace(/\b[0-9a-f]{7,40}\b/gi, '')
    // Remove noisy prefixes like "fix:", "feat:", "chore:"
    .replace(/^(?:fix|feat|chore|refactor|perf|docs|test|ci|style|build)(?:\([^)]+\))?:\s*/i, '')
    .trim();
}

/**
 * Identify affected architectural areas from notable changes text
 */
export function identifyAffectedAreas(changes: string[], rawBody: string): string[] {
  const text = `${changes.join(' ')} ${rawBody}`.toLowerCase();
  const areas: string[] = [];

  const areaMap: Array<{ key: string; regex: RegExp }> = [
    { key: 'Turbopack', regex: /turbopack/i },
    { key: 'Cached Navigations', regex: /cached navigation|router cache/i },
    { key: 'Certificate & Crypto', regex: /certificate|crypto|tls|ssl|openssl/i },
    { key: 'Type Narrowing', regex: /narrowing|typecheck|inference/i },
    { key: 'Server Components', regex: /server component|rsc|streaming/i },
    { key: 'Memory & Performance', regex: /memory leak|performance|bench|throughput/i },
    { key: 'Security Fixes', regex: /cve-|security|vulnerability|sanitiz/i },
    { key: 'Compiler & Bundler', regex: /compiler|bundler|build/i },
    { key: 'Dependencies', regex: /dependency|bump|upgrade/i },
  ];

  for (const { key, regex } of areaMap) {
    if (regex.test(text) && !areas.includes(key)) {
      areas.push(key);
      if (areas.length >= 3) break;
    }
  }

  return areas;
}

/**
 * Evaluate significance: LOW | MEDIUM | HIGH
 */
export function evaluateReleaseSignificance(
  channel: ReleaseChannel,
  cleanVersion: string,
  rawBody: string,
  affectedAreas: string[],
): SignificanceLevel {
  const lowerBody = rawBody.toLowerCase();

  // 1. HIGH: Security fixes, major versions, breaking changes, landmark performance
  if (
    channel === 'SECURITY' ||
    lowerBody.includes('cve-') ||
    lowerBody.includes('breaking change') ||
    lowerBody.includes('vulnerability')
  ) {
    return 'HIGH';
  }

  const isMajor = /^\d+\.0\.0$/.test(cleanVersion);
  if (isMajor && (channel === 'STABLE' || channel === 'LTS')) {
    return 'HIGH';
  }

  if (affectedAreas.includes('Security Fixes') || lowerBody.includes('major performance')) {
    return 'HIGH';
  }

  // 2. LOW: Churn, typo/docs-only, dependency bumps, internal refactors
  const isDocsOrTypoOnly = /^(?:docs|documentation|readme|typo):/i.test(lowerBody.trim());
  const isBumpOnly = /bump (?:dependencies|actions|internal)/i.test(lowerBody);
  const isCanaryChurn = channel === 'CANARY' && affectedAreas.length === 0 && !lowerBody.includes('fix') && !lowerBody.includes('feat');

  if (isDocsOrTypoOnly || (isBumpOnly && channel === 'CANARY') || isCanaryChurn) {
    return 'LOW';
  }

  // 3. MEDIUM: User-facing bug fixes, framework behavior changes, DX improvements
  return 'MEDIUM';
}

/**
 * Generate semantic display title and summary
 */
export function evaluateRelease(
  projectName: string,
  rawSourceTitle: string,
  rawSourceBody: string,
): ReleaseEvaluation {
  const releaseVersion = extractCleanVersion(rawSourceTitle);
  const releaseChannel = detectReleaseChannel(releaseVersion, `${rawSourceTitle} ${rawSourceBody}`);

  // Extract clean changes
  const lines = rawSourceBody.split(/\r?\n/);
  const notableChanges: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!/^[-*+]\s+/.test(trimmed)) continue;

    const cleaned = sanitizeChangeLine(trimmed.replace(/^[-*+]\s+/, ''));
    if (cleaned.length < 15 || cleaned.length > 200) continue;
    if (/dependabot|chore|bump|ci:|test:/i.test(cleaned)) continue;

    if (!notableChanges.includes(cleaned)) {
      notableChanges.push(cleaned);
      if (notableChanges.length >= 4) break;
    }
  }

  const affectedAreas = identifyAffectedAreas(notableChanges, rawSourceBody);
  const significance = evaluateReleaseSignificance(releaseChannel, releaseVersion, rawSourceBody, affectedAreas);

  // Generate semantic user-facing headline
  let displayTitle = '';
  const areaClause = affectedAreas.length > 0 ? affectedAreas.slice(0, 2).join(' và ') : '';

  if (releaseChannel === 'SECURITY') {
    displayTitle = `${projectName} phát hành bản vá bảo mật quan trọng (${releaseVersion})`;
  } else if (releaseChannel === 'LTS') {
    displayTitle = areaClause
      ? `${projectName} LTS cập nhật ${areaClause}`
      : `${projectName} phát hành bản cập nhật dài hạn LTS (${releaseVersion})`;
  } else if (releaseChannel === 'CANARY') {
    displayTitle = areaClause
      ? `${projectName} Canary cập nhật ${areaClause}`
      : `${projectName} Canary thử nghiệm các tính năng mới (${releaseVersion})`;
  } else if (releaseChannel === 'STABLE') {
    displayTitle = areaClause
      ? `${projectName} ${releaseVersion} cập nhật ${areaClause}`
      : `${projectName} phát hành phiên bản ổn định ${releaseVersion}`;
  } else {
    displayTitle = areaClause
      ? `${projectName} ${releaseChannel} cập nhật ${areaClause}`
      : `${projectName} phát hành phiên bản ${releaseVersion}`;
  }

  // Generate semantic display summary
  let displaySummary = '';
  if (notableChanges.length > 0) {
    displaySummary = `${projectName} ${releaseChannel.toLowerCase()} ${releaseVersion} tập trung vào: ${notableChanges.slice(0, 2).join('; ')}.`;
  } else if (areaClause) {
    displaySummary = `Cải tiến và tối ưu hóa cho ${areaClause} trong hệ sinh thái ${projectName}.`;
  } else {
    displaySummary = `Bản phát hành ${releaseChannel.toLowerCase()} cho dự án ${projectName} (${releaseVersion}).`;
  }

  let impact = '';
  if (releaseChannel === 'SECURITY') {
    impact = `Khuyến nghị cập nhật sớm để phòng tránh các nguy cơ bảo mật trong ${projectName}.`;
  } else if (releaseChannel === 'CANARY') {
    impact = `Phiên bản thử nghiệm dành cho các kỹ sư muốn trải nghiệm tính năng sớm trước khi vào Stable.`;
  } else if (significance === 'HIGH') {
    impact = `Bản nâng cấp quan trọng với các cải tiến đáng kể; cần kiểm tra tài liệu trước khi deploy.`;
  } else {
    impact = `Nâng cao độ ổn định và khắc phục lỗi cho các ứng dụng sử dụng ${projectName}.`;
  }

  return {
    releaseVersion,
    releaseChannel,
    significance,
    displayTitle,
    displaySummary,
    notableChanges,
    affectedAreas,
    impact,
  };
}
