import { describe, expect, it } from 'vitest';
import { applyCareerGeneration, buildCareerGenerationPrompt } from '../../src/modules/roadmap-knowledge/career-intelligence/career-roadmap-generation.js';
const skills = [{ id: 'sql', label: 'SQL', priority: 'MUST' as const }, { id: 'ts', label: 'TypeScript', priority: 'NICE' as const },
  { id: 'manual', label: 'Private label never sent', priority: 'UNSPECIFIED' as const }];
describe('Career AI proposal validation', () => {
  it('rejects hallucinated, missing or duplicate skill IDs rather than silently accepting invalid structure', () => {
    for (const skillOrder of [['sql', 'invented'], ['sql'], ['sql', 'sql']]) {
      expect(() => applyCareerGeneration(skills, { version: 2, sourceKinds: ['CV', 'JD'] }, ['sql','ts'], { skillOrder, stages: [] })).toThrow();
    }
  });
  it('preserves reviewed selections and priorities and derives stage labels from owner inputs', () => {
    const proposal = applyCareerGeneration(skills, { version: 2, sourceKinds: ['CV', 'JD'] }, ['sql','ts'],
      { skillOrder: ['ts','sql'], stages: [{ title: 'Nền tảng dữ liệu', skillIds: ['sql'] }] });
    expect(proposal.skills.map(s => s.id)).toEqual(['sql','manual','ts']);
    expect(proposal.skills.find(s => s.id === 'sql')).toEqual(skills[0]);
    expect(proposal.careerDraft.stageSuggestions).toEqual([{ title: 'Nền tảng dữ liệu', skillLabels: ['SQL'] }]);
    expect(() => applyCareerGeneration(skills, { version: 2, sourceKinds: [] }, ['sql','ts'],
      { skillOrder: ['sql','ts'], stages: [{ title: 'Fake', skillIds: ['manual'] }] })).toThrow();
  });
  it('allows organizing more than 20 skills inside a single stage up to 100', () => {
    const manySkills = Array.from({ length: 25 }, (_, i) => ({ id: `skill-${i}`, label: `Skill ${i}`, priority: 'MUST' as const }));
    const ids = manySkills.map((s) => s.id);
    const proposal = applyCareerGeneration(manySkills, { version: 2, sourceKinds: ['JD'] }, ids, {
      skillOrder: ids,
      stages: [{ title: 'Core Stack', skillIds: ids }],
    });
    expect(proposal.careerDraft.stageSuggestions?.[0]?.skillLabels).toHaveLength(25);
  });
  it('builds provider context from public canonical facts, excluding local private title and unsupported labels', () => {
    const prompt = buildCareerGenerationPrompt([{ id: 'sql', priority: 'MUST', items: ['SQL JOIN'] }], { weeks: 4, hoursPerWeek: 5 });
    expect(prompt).toContain('SQL JOIN');
    expect(prompt).toContain('hoursPerWeek');
    expect(prompt).not.toContain('Private label');
    expect(prompt).toContain('Do not invent completion durations');
  });
});
