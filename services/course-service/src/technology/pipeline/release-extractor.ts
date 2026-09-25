import { cleanMarkdown } from './readme-extractor.js';

export interface StructuredReleaseSummary {
  releaseType: 'STABLE' | 'CANARY' | 'SECURITY' | 'PATCH' | 'MAJOR' | 'MINOR';
  notableChanges: string[];
  impact: string;
}

export function detectReleaseType(tagName: string, bodyText: string): 'STABLE' | 'CANARY' | 'SECURITY' | 'PATCH' | 'MAJOR' | 'MINOR' {
  const lowerTag = tagName.toLowerCase();
  const lowerBody = bodyText.toLowerCase();

  // Security fixes take highest priority
  if (
    lowerBody.includes('cve-') ||
    lowerBody.includes('security fix') ||
    lowerBody.includes('vulnerability') ||
    lowerTag.includes('security')
  ) {
    return 'SECURITY';
  }

  // Pre-release / Canary / Release Candidate
  if (
    lowerTag.includes('canary') ||
    lowerTag.includes('rc') ||
    lowerTag.includes('beta') ||
    lowerTag.includes('alpha') ||
    lowerTag.includes('next') ||
    lowerTag.includes('preview')
  ) {
    return 'CANARY';
  }

  // Major / Minor / Patch based on SemVer
  const versionMatch = lowerTag.match(/v?(\d+)\.(\d+)\.(\d+)/);
  if (versionMatch) {
    const [, , minor, patch] = versionMatch;
    if (minor === '0' && patch === '0') return 'MAJOR';
    if (patch === '0') return 'MINOR';
    return 'PATCH';
  }

  return 'STABLE';
}

export function extractNotableChanges(rawBody: string, project: string, version: string): StructuredReleaseSummary {
  const releaseType = detectReleaseType(version, rawBody);
  const notableChanges: string[] = [];

  if (rawBody) {
    const lines = rawBody.split('\n');
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      // Look for bullet lines
      if (!/^[-*+]\s+/.test(trimmed)) continue;

      let clean = cleanMarkdown(trimmed.replace(/^[-*+]\s+/, '')).trim();

      // Filter out raw commit hashes (e.g. 7-40 hex chars)
      clean = clean.replace(/\b[0-9a-f]{7,40}\b/gi, '').trim();

      // Filter out PR references like (#1234) or by @username
      clean = clean.replace(/\(#\d+\)/g, '').replace(/by\s+@[\w-]+/gi, '').trim();

      // Skip lines that are just bot signatures or empty after cleanup
      if (clean.length < 15 || clean.length > 200) continue;
      if (/dependabot|chore|bump|ci:|test:/i.test(clean)) continue;

      if (!notableChanges.includes(clean)) {
        notableChanges.push(clean);
        if (notableChanges.length >= 4) break;
      }
    }
  }

  // If no clean bullets found, create a sensible default
  if (notableChanges.length === 0) {
    if (releaseType === 'SECURITY') {
      notableChanges.push(`Bản vá bảo mật quan trọng cho ${project}`);
    } else if (releaseType === 'CANARY') {
      notableChanges.push(`Bản thử nghiệm tính năng mới của ${project}`);
    } else {
      notableChanges.push(`Cập nhật và cải tiến hiệu năng cho ${project} ${version}`);
    }
  }

  let impact = `Bản phát hành ${releaseType.toLowerCase()} của ${project}.`;
  if (releaseType === 'SECURITY') {
    impact = `Khuyến nghị cập nhật sớm để khắc phục các lỗ hổng bảo mật trong ${project}.`;
  } else if (releaseType === 'CANARY') {
    impact = `Dành cho việc thử nghiệm các tính năng sắp ra mắt trong môi trường development.`;
  } else if (releaseType === 'MAJOR') {
    impact = `Bản nâng cấp lớn với các cải tiến kiến trúc cốt lõi; cần kiểm tra breaking changes trước khi migrate.`;
  } else {
    impact = `Nâng cao độ ổn định và trải nghiệm lập trình cho các dự án sử dụng ${project}.`;
  }

  return {
    releaseType,
    notableChanges,
    impact,
  };
}
