import { describe, expect, it, vi } from 'vitest';
import { mergeReadViewCandidateLedger, resolvePriorReadView, resolveRequestedReadRefs } from '../../src/learning-companion/companion-read-continuity.js';

const actorId = 'learner-1';
const conversationId = 'f395a798-da34-4623-801c-6eca4166183c';
const args = { query: 'backend', kind: 'SKILL_BASED' as const, limit: 10 };
const view = {
  version: 1 as const,
  searchCapability: 'search_public_roadmaps' as const,
  queryFingerprint: 'a'.repeat(64),
  candidates: [
    { id: 'roadmap.frontend', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'ROLE_BASED' as const,
      title: 'Frontend Developer', status: 'SUPPORTED' as const, revisionOrFingerprint: 1, matchedItems: [] },
    { id: 'skill.backend', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'SKILL_BASED' as const,
      title: 'Backend Development', status: 'SUPPORTED' as const, revisionOrFingerprint: 1, matchedItems: [] },
  ],
  complete: true,
};

describe('resolvePriorReadView', () => {
  it.each(['IT là gì?', 'Tell me about IT security', 'Explain IT systems', 'Continue trong Java hoạt động thế nào?', 'Tiếp tục giải thích SQL JOIN'])
    ('does not bind an unrelated technology question to the prior list: %s', async text => {
      const revalidate = vi.fn(async () => true);
      const result = await resolvePriorReadView({ text, actorId, conversationId,
        priorTurns: [{ actorId, conversationId, readView: { ...view, complete: false, nextCursor: 'next' }, searchArgs: args,
          selectedRefs: [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.frontend' }] }], revalidate });
      expect(result).toEqual({ kind: 'NOT_APPLICABLE' });
      expect(revalidate).not.toHaveBeenCalled();
    });

  it.each(['Cho tôi xem cái 2', 'Giải thích mục 2'])('resolves an explicit Vietnamese ordinal: %s', text => {
    expect(resolveRequestedReadRefs(text, view)).toEqual({ kind: 'RESOLVED', refs: [{ kind: 'SKILL_ROADMAP', id: 'skill.backend' }] });
  });

  it('does not silently renumber a truncated ledger for ordinal selection', () => {
    const previous = { ...view, candidates: Array.from({ length: 20 }, (_, i) => ({ ...view.candidates[0]!, id: `roadmap.old-${i}`, title: `Old ${i}` })) };
    const current = { ...view, candidates: [{ ...view.candidates[0]!, id: 'roadmap.new', title: 'New Roadmap' }] };
    const ledger = mergeReadViewCandidateLedger(previous, current);
    expect(ledger.candidateLedgerOmitted).toBe(true);
    expect(resolveRequestedReadRefs('the first roadmap', ledger)).toEqual({ kind: 'UNRESOLVED' });
    expect(resolveRequestedReadRefs('New Roadmap', ledger)).toEqual({ kind: 'RESOLVED', refs: [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.new' }] });
  });

  it('pins named targets while trimming an overflowing paginated candidate ledger', () => {
    const makeCandidate = (id: string, title: string) => ({ ...view.candidates[0]!, id, title });
    const previous = { ...view, complete: false, nextCursor: 'cursor-next', candidates: [
      { ...makeCandidate('roadmap.python', 'Python'), kind: 'SKILL_BASED' as const },
      ...Array.from({ length: 19 }, (_, index) => makeCandidate(`roadmap.previous-${index}`, `Previous ${index}`)),
    ] };
    const current = { ...view, complete: true, candidates: [
      makeCandidate('roadmap.data-engineer', 'Data Engineer'),
      ...Array.from({ length: 19 }, (_, index) => makeCandidate(`roadmap.current-${index}`, `Current ${index}`)),
    ] };

    const ledger = mergeReadViewCandidateLedger(previous, current, [], 'Compare Python and Data Engineer');

    expect(ledger.candidateLedgerOmitted).toBe(true);
    expect(ledger.complete).toBe(false);
    expect(ledger.candidates).toHaveLength(20);
    expect(resolveRequestedReadRefs('Compare Python and Data Engineer', ledger)).toEqual({ kind: 'RESOLVED', refs: [
      { kind: 'SKILL_ROADMAP', id: 'roadmap.python' },
      { kind: 'PUBLIC_ROADMAP', id: 'roadmap.data-engineer' },
    ] });
  });

  it('resolves an ordinal against the nearest same-conversation view in production newest-first order', async () => {
    const revalidate = vi.fn(async () => true);
    const earlierView = { ...view, queryFingerprint: 'b'.repeat(64), candidates: [view.candidates[0]!] };

    const result = await resolvePriorReadView({ text: 'Tell me about the second roadmap', actorId, conversationId,
      priorTurns: [
        { actorId, conversationId, readView: view, searchArgs: args },
        { actorId, conversationId, readView: earlierView, searchArgs: args },
      ], revalidate });

    expect(result).toEqual({ kind: 'RESOLVED', readView: view, selectedRefs: [{ kind: 'SKILL_ROADMAP', id: 'skill.backend' }],
      requestedRefs: [{ kind: 'SKILL_ROADMAP', id: 'skill.backend' }] });
    expect(revalidate).toHaveBeenCalledOnce();
    expect(revalidate).toHaveBeenCalledWith(view, args);
  });

  it('uses a structured prior selection for a follow-up pronoun, but does not guess between candidates', async () => {
    const revalidate = vi.fn(async () => true);
    const priorTurn = { actorId, conversationId, readView: view, searchArgs: args };
    const selected = await resolvePriorReadView({ text: 'Tell me more about that roadmap', actorId, conversationId,
      priorTurns: [{ ...priorTurn, selectedRefs: [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.frontend' }] }], revalidate });
    const ambiguous = await resolvePriorReadView({ text: 'Tell me more about that roadmap', actorId, conversationId,
      priorTurns: [priorTurn], revalidate });

    expect(selected?.selectedRefs).toEqual([{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.frontend' }]);
    expect(ambiguous).toEqual({ kind: 'UNRESOLVED' });
  });

  it('continues only an incomplete view that still has a cursor', async () => {
    const revalidate = vi.fn(async () => true);
    const partialView = { ...view, complete: false, nextCursor: 'cursor-next' };
    const requestedRefs = [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.frontend' }, { kind: 'SKILL_ROADMAP', id: 'skill.backend' }];

    const result = await resolvePriorReadView({ text: 'Continue', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: partialView, searchArgs: args, requestedRefs }], revalidate });
    const completeResult = await resolvePriorReadView({ text: 'Continue', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: view, searchArgs: args }], revalidate });

    expect(result).toEqual({ kind: 'RESOLVED', readView: partialView, selectedRefs: [], requestedRefs });
    expect(completeResult).toEqual({ kind: 'UNRESOLVED' });
  });

  it('carries an unresolved-detail requested pair into a natural Vietnamese compare follow-up', async () => {
    const requestedRefs = [{ kind: 'PUBLIC_ROADMAP', id: 'roadmap.frontend' }, { kind: 'SKILL_ROADMAP', id: 'skill.backend' }];
    const revalidate = vi.fn(async () => true);

    const result = await resolvePriorReadView({ text: 'So sánh hai lộ trình vừa tìm', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: view, searchArgs: args, requestedRefs }], revalidate });

    expect(result).toEqual({ kind: 'RESOLVED', readView: view, selectedRefs: requestedRefs, requestedRefs });
    expect(revalidate).toHaveBeenCalledOnce();
  });

  it('keeps both requested sources when a Vietnamese comparison also names one candidate title', async () => {
    const comparisonView = { ...view, candidates: [
      { ...view.candidates[0]!, id: 'roadmap.python', title: 'Python', kind: 'SKILL_BASED' as const },
      { ...view.candidates[1]!, id: 'roadmap.data-engineer', title: 'Kỹ sư Dữ liệu', kind: 'ROLE_BASED' as const },
    ] };
    const requestedRefs = [{ kind: 'SKILL_ROADMAP' as const, id: 'roadmap.python' },
      { kind: 'PUBLIC_ROADMAP' as const, id: 'roadmap.data-engineer' }];
    const result = await resolvePriorReadView({
      text: 'So sánh hai lộ trình vừa tìm về nội dung, thứ tự học và phần nền tảng chung. Tôi mới bắt đầu và muốn theo hướng kỹ sư dữ liệu; chưa sao chép.',
      actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: comparisonView, searchArgs: args, requestedRefs, selectedRefs: requestedRefs }],
      revalidate: async () => true,
    });

    expect(result).toMatchObject({ kind: 'RESOLVED', selectedRefs: requestedRefs, requestedRefs });
  });

  it('returns both explicitly selected candidates in display order', async () => {
    const result = await resolvePriorReadView({ text: 'Compare the first two roadmaps', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: view, searchArgs: args }], revalidate: async () => true });

    expect(result?.selectedRefs).toEqual([
      { kind: 'PUBLIC_ROADMAP', id: 'roadmap.frontend' },
      { kind: 'SKILL_ROADMAP', id: 'skill.backend' },
    ]);
  });

  it('carries an explicit plural follow-up only when two structured refs are available', async () => {
    const result = await resolvePriorReadView({ text: 'Compare them', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: view, searchArgs: args, selectedRefs: [
        { kind: 'PUBLIC_ROADMAP', id: 'roadmap.frontend' },
        { kind: 'SKILL_ROADMAP', id: 'skill.backend' },
      ] }], revalidate: async () => true });

    expect(result?.selectedRefs).toEqual([
      { kind: 'PUBLIC_ROADMAP', id: 'roadmap.frontend' },
      { kind: 'SKILL_ROADMAP', id: 'skill.backend' },
    ]);
  });

  it('uses the requested pair when only one member has successful read evidence so far', async () => {
    const requestedRefs = [
      { kind: 'PUBLIC_ROADMAP' as const, id: 'roadmap.frontend' },
      { kind: 'SKILL_ROADMAP' as const, id: 'skill.backend' },
    ];
    const result = await resolvePriorReadView({ text: 'Compare them', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: view, searchArgs: args, requestedRefs,
        selectedRefs: [requestedRefs[0]!] }], revalidate: async () => true });

    expect(result).toEqual({ kind: 'RESOLVED', readView: view, selectedRefs: requestedRefs, requestedRefs });
  });

  it('does not carry refs across actors, conversations, or a failed source revalidation', async () => {
    const revalidate = vi.fn(async () => false);

    const wrongActor = await resolvePriorReadView({ text: 'the second roadmap', actorId, conversationId,
      priorTurns: [{ actorId: 'learner-2', conversationId, readView: view, searchArgs: args }], revalidate });
    const wrongConversation = await resolvePriorReadView({ text: 'the second roadmap', actorId, conversationId,
      priorTurns: [{ actorId, conversationId: 'another-conversation', readView: view, searchArgs: args }], revalidate });
    const stale = await resolvePriorReadView({ text: 'the second roadmap', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: view, searchArgs: args }], revalidate });

    expect(wrongActor).toEqual({ kind: 'UNRESOLVED' });
    expect(wrongConversation).toEqual({ kind: 'UNRESOLVED' });
    expect(stale).toEqual({ kind: 'UNRESOLVED' });
    expect(revalidate).toHaveBeenCalledOnce();
  });

  it('resolves an exact candidate title and never treats an ID in prose as a selection', async () => {
    const revalidate = vi.fn(async () => true);
    const named = await resolvePriorReadView({ text: 'Tell me more about Backend Development', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: view, searchArgs: args }], revalidate });
    const idOnly = await resolvePriorReadView({ text: 'Tell me more about skill.backend', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: view, searchArgs: args }], revalidate });

    expect(named).toMatchObject({ kind: 'RESOLVED', selectedRefs: [{ kind: 'SKILL_ROADMAP', id: 'skill.backend' }] });
    expect(idOnly).toEqual({ kind: 'NOT_APPLICABLE' });
  });

  it('prefers explicit Vietnamese candidate titles over incidental ordinal wording', async () => {
    const candidates = [
      { id: 'roadmap.python', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'SKILL_BASED' as const,
        title: 'Python', status: 'SUPPORTED' as const, revisionOrFingerprint: 1, matchedItems: [] },
      { id: 'roadmap.data-engineer', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'ROLE_BASED' as const,
        title: 'Kỹ sư Dữ liệu', status: 'SUPPORTED' as const, revisionOrFingerprint: 1, matchedItems: [] },
      { id: 'roadmap.java', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'ROLE_BASED' as const,
        title: 'Java', status: 'SUPPORTED' as const, revisionOrFingerprint: 1, matchedItems: [] },
      { id: 'roadmap.django', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'SKILL_BASED' as const,
        title: 'Django', status: 'SUPPORTED' as const, revisionOrFingerprint: 1, matchedItems: [] },
      { id: 'roadmap.react', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'ROLE_BASED' as const,
        title: 'React', status: 'SUPPORTED' as const, revisionOrFingerprint: 1, matchedItems: [] },
      { id: 'roadmap.node', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'ROLE_BASED' as const,
        title: 'Node', status: 'SUPPORTED' as const, revisionOrFingerprint: 1, matchedItems: [] },
      { id: 'roadmap.go', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'ROLE_BASED' as const,
        title: 'Go', status: 'SUPPORTED' as const, revisionOrFingerprint: 1, matchedItems: [] },
    ];
    const vietnameseView = { ...view, candidates };
    const result = await resolvePriorReadView({
      text: 'So sánh hai lộ trình "Python" và "Kỹ sư Dữ liệu" trong kết quả vừa hiển thị. Giải thích phạm vi và thứ tự học phù hợp; chưa tạo hoặc thay đổi dữ liệu.',
      actorId, conversationId, priorTurns: [{ actorId, conversationId, readView: vietnameseView, searchArgs: { query: 'Python', limit: 10 } }],
      revalidate: async () => true,
    });

    expect(result).toMatchObject({ kind: 'RESOLVED', selectedRefs: [
      { kind: 'SKILL_ROADMAP', id: 'roadmap.python' },
      { kind: 'PUBLIC_ROADMAP', id: 'roadmap.data-engineer' },
    ] });
  });

  it('asks for clarification when candidate titles are identical', async () => {
    const duplicateView = { ...view, candidates: [
      { ...view.candidates[0]!, id: 'roadmap.python', title: 'Python' },
      { ...view.candidates[1]!, id: 'roadmap.python.advanced', title: 'Python' },
    ] };
    const revalidate = vi.fn(async () => true);
    const result = await resolvePriorReadView({ text: 'Tell me about Python', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: duplicateView, searchArgs: args }], revalidate });

    expect(result).toEqual({ kind: 'UNRESOLVED' });
    expect(revalidate).not.toHaveBeenCalled();
  });

  it('asks for clarification when a matched title overlaps another matched title', async () => {
    const overlapView = { ...view, candidates: [
      { ...view.candidates[0]!, id: 'roadmap.python', title: 'Python' },
      { ...view.candidates[1]!, id: 'roadmap.advanced-python', title: 'Advanced Python' },
    ] };
    const revalidate = vi.fn(async () => true);
    const result = await resolvePriorReadView({ text: 'Tell me about Advanced Python', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: overlapView, searchArgs: args }], revalidate });

    expect(result).toEqual({ kind: 'UNRESOLVED' });
    expect(revalidate).not.toHaveBeenCalled();
  });

  it('reports recognized follow-ups without a same-owner prior view as unresolved and ignores unrelated text', async () => {
    const noPrior = await resolvePriorReadView({ text: 'Tell me about the second roadmap', actorId, conversationId,
      priorTurns: [{ actorId: 'learner-2', conversationId, readView: view, searchArgs: args }], revalidate: async () => true });
    const unrelated = await resolvePriorReadView({ text: 'Explain what a roadmap is', actorId, conversationId,
      priorTurns: [{ actorId, conversationId, readView: view, searchArgs: args }], revalidate: async () => true });

    expect(noPrior).toEqual({ kind: 'UNRESOLVED' });
    expect(unrelated).toEqual({ kind: 'NOT_APPLICABLE' });
  });

  it('does not fall back to an older read view after the nearest eligible view fails revalidation', async () => {
    const earlier = { ...view, queryFingerprint: 'b'.repeat(64), candidates: [view.candidates[1]!] };
    const revalidate = vi.fn(async (candidate: typeof view) => candidate.queryFingerprint === 'b'.repeat(64));
    const result = await resolvePriorReadView({ text: 'Tell me about the first roadmap', actorId, conversationId,
      priorTurns: [
        { actorId, conversationId, readView: view, searchArgs: args },
        { actorId, conversationId, readView: earlier, searchArgs: args },
      ], revalidate });

    expect(result).toEqual({ kind: 'UNRESOLVED' });
    expect(revalidate).toHaveBeenCalledOnce();
    expect(revalidate).toHaveBeenCalledWith(view, args);
  });

  it('resolves Vietnamese comparison aliases with "và" and parenthetical title aliases in either order', () => {
    const aliasView = {
      ...view,
      candidates: [
        { id: 'roadmap.golang', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'SKILL_BASED' as const,
          title: 'Go (Golang)', status: 'PREVIEW' as const, revisionOrFingerprint: 1, matchedItems: [] },
        { id: 'roadmap.data-engineer', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'ROLE_BASED' as const,
          title: 'Kỹ sư Dữ liệu', status: 'PREVIEW' as const, revisionOrFingerprint: 1, matchedItems: [] },
      ],
    };

    expect(resolveRequestedReadRefs('Tìm lộ trình Golang và Kỹ sư Dữ liệu', aliasView)).toEqual({
      kind: 'RESOLVED',
      refs: [
        { kind: 'SKILL_ROADMAP', id: 'roadmap.golang' },
        { kind: 'PUBLIC_ROADMAP', id: 'roadmap.data-engineer' },
      ],
    });
    expect(resolveRequestedReadRefs('Tìm lộ trình Kỹ sư Dữ liệu và Go', aliasView)).toEqual({
      kind: 'RESOLVED',
      refs: [
        { kind: 'PUBLIC_ROADMAP', id: 'roadmap.data-engineer' },
        { kind: 'SKILL_ROADMAP', id: 'roadmap.golang' },
      ],
    });
    expect(resolveRequestedReadRefs('So sánh lộ trình Frontend và Backend', view)).toEqual({
      kind: 'RESOLVED',
      refs: [
        { kind: 'PUBLIC_ROADMAP', id: 'roadmap.frontend' },
        { kind: 'SKILL_ROADMAP', id: 'skill.backend' },
      ],
    });
  });
});
