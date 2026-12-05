import { careerSkillIdentity, validCareerSkillLabel } from '@lms/types';
import type { CareerRoleHint, CareerSkillSelection, CareerSourceText } from '@lms/types';

interface CareerRoadmapTitleContext {
  confirmedHint?: CareerRoleHint;
  roleHints?: CareerRoleHint[];
  inferredRole?: CareerRoleHint;
  selectedSkills?: CareerSkillSelection[];
}

function validRoleTitle(hint: CareerRoleHint | undefined, sourceKinds: Set<string>): string | undefined {
  const title = hint?.title.trim();
  return hint && sourceKinds.has(hint.kind) && title && validCareerSkillLabel(title) ? title : undefined;
}

export function careerRoadmapDefaultTitle(sources: CareerSourceText[], context: CareerRoadmapTitleContext = {}): string {
  const kinds = new Set(sources.filter((source) => source.text.trim()).map((source) => source.kind));
  const hasCv = kinds.has('CV');
  const hasJd = kinds.has('JD');
  const sourceLabel = hasCv && hasJd ? 'CV/JD' : hasJd ? 'JD' : hasCv ? 'CV' : '';
  const now = new Date();
  const dateLabel = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  if (!sourceLabel) return `My Roadmap cá nhân — ${dateLabel}`;

  const selectedRole = validRoleTitle(context.confirmedHint, kinds)
    ?? context.roleHints?.filter((hint) => hint.kind === 'JD').map((hint) => validRoleTitle(hint, kinds)).find(Boolean)
    ?? context.roleHints?.filter((hint) => hint.kind === 'CV').map((hint) => validRoleTitle(hint, kinds)).find(Boolean)
    ?? validRoleTitle(context.inferredRole, kinds);
  const identities = new Set<string>();
  const selectedSkills = (context.selectedSkills ?? []).flatMap(({ label }) => {
    const clean = label.normalize('NFKC').trim().replace(/\s+/gu, ' ');
    if (!validCareerSkillLabel(clean)) return [];
    const identity = careerSkillIdentity(clean).skillKey;
    if (identities.has(identity)) return [];
    identities.add(identity);
    return [clean];
  }).slice(0, 2);
  const focus = selectedRole ?? selectedSkills.join(', ');
  if (!focus) return `Roadmap — ${sourceLabel} — ${dateLabel}`;

  const prefix = 'Roadmap — ';
  const suffix = ` — ${sourceLabel} — ${dateLabel}`;
  const focusLimit = 200 - prefix.length - suffix.length;
  const boundedFocus = focus.slice(0, focusLimit).replace(/[\uD800-\uDBFF]$/u, '');
  return `${prefix}${boundedFocus}${suffix}`;
}
