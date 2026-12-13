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
  it('allows correcting CV experience without overwriting the source', () => {
    const props = reviewProps([skill('SQL', [evidence('sql', { sourceKind: 'CV', confirmed: true })])]);
    const html = renderToStaticMarkup(<PersonalCareerSkillReview {...props} onIntent={() => {}} />);
    expect(html).toContain('Kinh nghiệm của bạn với SQL');
    expect(html).toContain('Đã dùng, chưa vững');
  });
  it('allows a separate learning goal without confirming an unknown CV claim', () => {
    const props = reviewProps([skill('SQL', [evidence('sql', { sourceKind: 'CV', evidenceState: 'UNKNOWN' })])]);
    const html = renderToStaticMarkup(<PersonalCareerSkillReview {...props} />);
    expect(html).toContain('Thêm làm mục tiêu cá nhân');
    expect(html).toContain('Chọn SQL');
    expect(html).toContain('disabled=""');
  });
  it('labels AI context and unverified topics separately from catalog content', () => {
    const dataset = { items: [], roadmaps: [] } as unknown as RoadmapDataset;
    const props = reviewProps([skill('Flux', [evidence('flux')])], dataset);
    const html = renderToStaticMarkup(<PersonalCareerSkillReview {...props} analysis={[{
      requirementId: 'flux', sourceIndex: 0, start: 0, end: 4, context: 'PRIMARY_DUTY',
      recommendation: 'LEARN_FIRST', suggestedTopic: 'Kiểm tra cấu hình Flux',
    }]} />);
    expect(html).toContain('Nhiệm vụ chính');
    expect(html).toContain('AI đề xuất ngoài danh mục');
    expect(html).toContain('Kiểm tra cấu hình Flux');
  });
  it('offers review, priority and related public topics for a selected broad skill', () => {
    const items = ['SQL', 'SQL Query Plans'].map((title, i) => ({ id: 'sql-' + i, title,
      content: { scope: title, inScope: [], outOfScope: [], outcomes: [] } }));
    const dataset = { items, roadmaps: [{ status: 'SUPPORTED', placements: items.map(item => ({ itemId: item.id })) }] } as unknown as RoadmapDataset;
    const props = reviewProps([skill('SQL', [evidence('sql', { confirmed: true })])], dataset);
    const html = renderToStaticMarkup(<PersonalCareerSkillReview {...props} onIntent={() => {}} onPriority={() => {}} onItems={() => {}} />);
    expect(html).toContain('Mục tiêu với SQL');
    expect(html).toContain('Ưu tiên học SQL');
    expect(html).toContain('SQL Query Plans');
    expect(html).toContain('Ôn tập');
  });
  it('keeps ambiguous candidates for individual confirmation and explains alternative requirements', () => {
    const rows = [skill('Go', [evidence('go', { ambiguityReason: 'check', alternativeGroup: 'or1' })])];
    expect(reviewModule.careerBulkSelectionState(rows).disabled).toBe(true);
    const html = renderToStaticMarkup(<PersonalCareerSkillReview {...reviewProps(rows)} />);
    expect(html).toContain('Chọn riêng');
    expect(html).toContain('lựa chọn thay thế');
    expect(html).toContain('Chưa kiểm tra');
  });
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
