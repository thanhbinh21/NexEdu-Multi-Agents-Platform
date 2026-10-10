import { describe, expect, it } from 'vitest';
import type { CanonicalKnowledgeDataset, KnowledgeNodeDocument, KnowledgeRelationship } from '../src/knowledge-foundation.js';
import { validateKnowledgeDataset } from '../src/knowledge-foundation-validation.js';

const node = (id: string, kind: KnowledgeNodeDocument['kind']): KnowledgeNodeDocument => ({
  id, kind, title: id, summary: 'A focused competency or coherent learning package.',
  domains: ['backend'], technologies: [], language: 'vi', competency: ['Explain and apply the core scope'],
  ...(kind === 'UNIT' ? { content: {
    scope: 'An independent programming fundamentals package.', inScope: ['Types and control flow'], outOfScope: ['Frameworks'],
    outcomes: ['Explain program behavior'], coreIdeas: [{ id: 'core.types', title: 'Types', explanation: 'Types constrain supported operations and program behavior.', examples: [{title: 'A value', explanation: 'An integer participates in arithmetic.', code: '1 + 2', expectedResult: '3'}], sourceIds: ['official'] }],
    reviewQuestions: [{id: 'q.types', prompt: 'Why use types?', answer: 'To express supported behavior.', explanation: 'Types constrain operations.', coreIdeaIds: ['core.types']}],
    sourceIds: ['official'], granularityRationale: 'Scope is a reusable learning package, rather than one API.', reviewQuestionRationale: 'One example question covers the single core idea in this validation fixture.',
  } } : {}),
});
const edge = (sourceId: string, targetId: string, type: KnowledgeRelationship['type'] = 'Contains'): KnowledgeRelationship => ({ id: `${sourceId}-${targetId}`, sourceId, targetId, type, optional: false, order: 0, context: 'Foundation scope' });
const valid = (): CanonicalKnowledgeDataset => ({ schemaVersion: 1, id: 'fixture', nodes: [node('role.backend','ROLE'),node('skill.implementation','SKILL'),node('module.foundation','MODULE'),node('module.runtime','MODULE'),node('unit.language','UNIT'),node('unit.framework','UNIT')], relationships: [edge('role.backend','skill.implementation'),edge('skill.implementation','module.foundation'),edge('skill.implementation','module.runtime'),edge('module.foundation','unit.language'),edge('module.runtime','unit.language')], sources: [{id:'official',title:'Official tutorial',organization:'Language maintainers',url:'https://example.org/tutorial',version:'1',accessedAt:'2026-10-09',useBasis:'Original authored explanation; no copied source text.'}] });

describe('canonical four-tier knowledge integrity', () => {
  it('validates contextual learning references, video timing and excludes competency frameworks from Unit learning', () => {
    const data=valid();
    const unit=data.nodes[4];
    const reference={sourceId:'official',supports:'Giải thích kiểu dữ liệu qua ví dụ chạy được.',coreIdeaIds:['core.types'],startSeconds:30,endSeconds:120};
    Object.assign(data.sources[0],{type:'VIDEO',language:'vi',durationSeconds:180,category:'KNOWLEDGE',url:'https://www.youtube.com/watch?v=JP7ITIXGpHk'});
    Object.assign(unit.content!,{learningReferences:[reference]});
    expect(validateKnowledgeDataset(data)).toEqual([]);
    reference.endSeconds=200;
    expect(validateKnowledgeDataset(data).some(error=>error.includes('timing'))).toBe(true);
    reference.endSeconds=120;
    Object.assign(data.sources[0],{category:'FRAMEWORK'});
    expect(validateKnowledgeDataset(data).some(error=>error.includes('framework'))).toBe(true);
  });
  it('rejects dangling learning sources, unsupported metadata and unmapped coverage', () => {
    const data=valid();
    Object.assign(data.sources[0],{type:'ADVERT',language:'vi',durationSeconds:-1});
    Object.assign(data.nodes[4].content!,{learningReferences:[{sourceId:'missing',supports:'Practice types',coreIdeaIds:['missing']}]});
    const errors=validateKnowledgeDataset(data);
    expect(errors.some(error=>error.includes('source metadata'))).toBe(true);
    expect(errors.some(error=>error.includes('learning reference'))).toBe(true);
  });
  it('rejects timestamps without a direct seekable video and malformed YouTube links', () => {
    const data=valid();
    Object.assign(data.sources[0],{type:'VIDEO',language:'en',category:'KNOWLEDGE'});
    data.nodes[4].content!.learningReferences=[{sourceId:'official',supports:'Explain types with examples.',coreIdeaIds:['core.types'],startSeconds:30}];
    expect(validateKnowledgeDataset(data).some(error=>error.includes('timing'))).toBe(true);
    data.sources[0].url='https://youtu.be/JP7ITIXGpHk';
    expect(validateKnowledgeDataset(data)).toEqual([]);
    data.sources[0].url='https://youtu.be/channel';
    expect(validateKnowledgeDataset(data).some(error=>error.includes('direct'))).toBe(true);
    data.sources[0].url='https://www.youtube.com/playlist?list=PLvalid_playlist';
    expect(validateKnowledgeDataset(data).some(error=>error.includes('timing'))).toBe(true);
    Object.assign(data.sources[0],{language:123});
    expect(validateKnowledgeDataset(data).some(error=>error.includes('metadata'))).toBe(true);
  });
  it('requires a real, exact calendar date for source provenance', () => {
    const data=valid();
    for (const date of ['2026-99-99','2026-02-30','2026-10-09garbage']) {
      data.sources[0].accessedAt=date;
      expect(validateKnowledgeDataset(data).some(error=>error.includes('provenance'))).toBe(true);
    }
    data.sources[0].accessedAt='2026-10-09';
    expect(validateKnowledgeDataset(data)).toEqual([]);
  });
  it('allows multi-parent reuse without duplicate content and does not impose a question quota', () => {
    expect(validateKnowledgeDataset(valid())).toEqual([]);
  });
  it('rejects duplicate identities, names and dangling sources', () => {
    const data=valid(); data.nodes.push({...data.nodes[4],id:'unit.other'}); data.nodes[4].content!.sourceIds.push('missing');
    const errors=validateKnowledgeDataset(data);
    expect(errors.some(e=>e.includes('duplicate title'))).toBe(true);
    expect(errors.some(e=>e.includes('missing source'))).toBe(true);
  });
  it('rejects skipped tiers, Unit children and non-Unit prerequisites', () => {
    const data=valid(); data.relationships.push(edge('role.backend','unit.language'),edge('unit.language','unit.framework'),edge('module.runtime','unit.language','Requires'));
    const errors=validateKnowledgeDataset(data);
    expect(errors.filter(e=>e.includes('adjacent tiers')).length).toBe(2);
    expect(errors.some(e=>e.includes('Requires must connect Units'))).toBe(true);
  });
  it('rejects prerequisite cycles including grouped alternatives', () => {
    const data=valid(); data.relationships.push({...edge('unit.language','unit.framework','Requires'),prerequisiteGroup:'language'},edge('unit.framework','unit.language','Requires'));
    expect(validateKnowledgeDataset(data).some(e=>e.includes('cycle'))).toBe(true);
  });
  it('rejects dangling endpoints, duplicate relationships and malformed review options', () => {
    const data=valid(); data.relationships.push({...data.relationships[0],id:'duplicate'},edge('module.foundation','missing'));
    data.nodes[4].content!.reviewQuestions[0].options=['one','two']; data.nodes[4].content!.reviewQuestions[0].correctOption=8;
    const errors=validateKnowledgeDataset(data);
    expect(errors.some(e=>e.includes('duplicate relationship'))).toBe(true);
    expect(errors.some(e=>e.includes('missing endpoint'))).toBe(true);
    expect(errors.some(e=>e.includes('correctOption'))).toBe(true);
  });
  it('rejects theory on parents and questions disconnected from core coverage', () => {
    const data=valid(); data.nodes[0].content=data.nodes[4].content; data.nodes[4].content!.reviewQuestions[0].coreIdeaIds=['unknown'];
    const errors=validateKnowledgeDataset(data);
    expect(errors.some(e=>e.includes('only Units own content'))).toBe(true);
    expect(errors.some(e=>e.includes('uncovered core idea'))).toBe(true);
  });
});
