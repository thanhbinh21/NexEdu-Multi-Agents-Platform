import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RoadmapQuestionBank, shuffleQuestionRows, type RoadmapQuestionEntry } from './roadmap-question-bank';

const questions: RoadmapQuestionEntry[] = [
  { key: 'q1', prompt: 'Question one', answer: 'Answer one' },
  { key: 'q2', prompt: 'Question two', answer: 'Answer two' },
  { key: 'q3', prompt: 'Question three', answer: 'Answer three' },
];

describe('roadmap question bank', () => {
  it('keeps each question exactly once in a randomized round', () => {
    const round = shuffleQuestionRows(questions, () => 0);
    expect(round.map(question => question.key)).toEqual(['q2', 'q3', 'q1']);
    expect(new Set(round.map(question => question.key)).size).toBe(3);
  });

  it('shows all questions while keeping every solution collapsed by default', () => {
    const html = renderToStaticMarkup(<RoadmapQuestionBank questions={questions} initialMode="all" />);
    expect(html).toContain('Question one');
    expect(html).toContain('Question two');
    expect(html).toContain('Question three');
    expect(html).toContain('Answer one');
    expect(html).not.toMatch(/<details[^>]*\bopen/);
  });

  it('shows a group in random mode and keeps group sizing controls enabled', () => {
    const html = renderToStaticMarkup(<RoadmapQuestionBank questions={questions} initialMode="random" />);
    expect(html).toContain('5 câu');
    expect(html).toContain('10 câu');
    expect(html).toContain('Trộn lại');
    expect(html).toContain('3 câu trong nhóm');
    expect(html).toContain('Question one');
    expect(html).toContain('Question two');
    expect(html).toContain('Question three');
    expect(html.match(/<summary/g)).toHaveLength(3);
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""[^>]*>5 câu/);
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""[^>]*>10 câu/);
  });
});
