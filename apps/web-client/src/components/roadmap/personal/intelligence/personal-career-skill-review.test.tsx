import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CareerRequirement, CareerReviewedSkill, RoadmapDataset } from '@lms/types';
import * as reviewModule from './personal-career-skill-review';
import { PersonalCareerSkillReview } from './personal-career-skill-review';

const evidence = (id: string, changes: Partial<CareerRequirement> = {}): CareerRequirement => ({
  id, label: id, sourceKind: 'JD', sourceText: id, start: 0, end: id.length, priority: 'UNSPECIFIED',
  negated: false, statementType: 'REQUIREMENT', confirmed: false, ...changes, intent: changes.intent ?? 'LEARN',
});

const skill = (skillKey: string, evidenceEntries: CareerRequirement[]): CareerReviewedSkill => ({
  skillKey, label: skillKey, category: 'OTHER', confidence: 'VERIFIED_ALIAS', gap: 'MISSING', evidence: evidenceEntries,
});

const reviewProps = (skills: CareerReviewedSkill[], dataset: RoadmapDataset | null = null) => ({
  skills, dataset, busy: false,
  onSelect: () => {}, onBulkSelect: () => {}, onRename: () => {}, onRemove: () => {}, evidenceText: (entry: CareerRequirement) => entry.sourceText,
});

describe('career visible-skill bulk selection', () => {
  it('counts only selectable visible skills and reports none, partial, all, and no eligible selection', () => {
    const bulkState = (reviewModule as unknown as { careerBulkSelectionState?: (skills: CareerReviewedSkill[]) => {
      eligibleSkills: CareerReviewedSkill[]; checked: boolean; indeterminate: boolean; disabled: boolean;
    } }).careerBulkSelectionState;
    const visible = [
      skill('selected', [evidence('selected', { confirmed: true })]),
      skill('unselected', [evidence('unselected')]),
      skill('negated', [evidence('negated', { negated: true })]),
      skill('uncertain', [evidence('uncertain', { evidenceState: 'UNKNOWN' })]),
    ];

    expect(bulkState?.(visible)).toMatchObject({ eligibleSkills: [visible[0], visible[1]], checked: false, indeterminate: true, disabled: false });
    expect(bulkState?.(visible.map((entry) => entry.skillKey === 'unselected'
      ? { ...entry, evidence: entry.evidence.map((row) => ({ ...row, confirmed: true })) } : entry)))
      .toMatchObject({ checked: true, indeterminate: false, disabled: false });
    expect(bulkState?.(visible.slice(2))).toMatchObject({ eligibleSkills: [], checked: false, indeterminate: false, disabled: true });
  });

  it('renders a mixed master checkbox scoped to eligible filtered skills', () => {
    const skills = [skill('React', [evidence('react', { confirmed: true })]), skill('SQL', [evidence('sql')])];
    const html = renderToStaticMarkup(<PersonalCareerSkillReview {...reviewProps(skills)} />);

    expect(html).toContain('career-select-all');
    expect(html).toContain('Chọn tất cả kỹ năng đang hiển thị');
    expect(html).toContain('aria-checked="mixed"');
    expect(html).toContain('>1</span>');
    expect(html).toContain('/ 2 kỹ năng được chọn');
  });

  it('describes a missing catalog match without an unsupported availability label', () => {
    const dataset = { items: [], roadmaps: [] } as unknown as RoadmapDataset;
    const html = renderToStaticMarkup(<PersonalCareerSkillReview {...reviewProps([
      skill('Kubernetes', [evidence('kubernetes')]),
    ], dataset)} />);

    expect(html).toContain('Không tìm thấy chủ đề phù hợp');
    expect(html).not.toContain('Chưa có nội dung');
  });
});
