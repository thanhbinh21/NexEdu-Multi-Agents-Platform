import { describe, expect, it } from 'vitest';
import { normalizeCourseOutcomeMappings } from './course-outcome-mappings';

describe('Course mapping fingerprints after draft reload', () => {
  it('keeps readiness stable when JSON storage reorders mapping and evidence keys', () => {
    const before = [{ outcome: 'Build an API', lessonKeys: ['lesson:1'], assessmentVersionIds: ['assessment:1'], assessmentEvidence: [{ assessmentVersionId: 'assessment:1', itemKeys: ['item:1'] }] }];
    const reloaded = [{ assessmentEvidence: [{ itemKeys: ['item:1'], assessmentVersionId: 'assessment:1' }], assessmentVersionIds: ['assessment:1'], lessonKeys: ['lesson:1'], outcome: 'Build an API' }];
    expect(JSON.stringify(normalizeCourseOutcomeMappings(before))).toBe(JSON.stringify(normalizeCourseOutcomeMappings(reloaded)));
  });

  it('treats absent optional evidence as empty while still detecting a changed lesson mapping', () => {
    const mapping = { outcome: 'Read the lesson', lessonKeys: ['lesson:1'], assessmentVersionIds: [] };
    const fingerprint = JSON.stringify(normalizeCourseOutcomeMappings([mapping]));
    expect(fingerprint).toBe(JSON.stringify(normalizeCourseOutcomeMappings([{ ...mapping, assessmentEvidence: [] }])));
    expect(fingerprint).not.toBe(JSON.stringify(normalizeCourseOutcomeMappings([{ ...mapping, lessonKeys: ['lesson:2'] }])));
  });
});
