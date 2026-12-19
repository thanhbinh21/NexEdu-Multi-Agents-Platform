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

  it('renders a single prompt without the answer or explanation', () => {
    const html = renderToStaticMarkup(<RoadmapQuestionBank questions={questions} />);
    expect(html).toContain('Question one');
    expect(html).not.toContain('Question two');
    expect(html).not.toContain('Question three');
    expect(html).not.toContain('Answer one');
    expect(html).toContain('Câu 1/3');
    expect(html).toContain('Câu tiếp theo');
  });

  it('offers selectable options without marking the answer', () => {
    const html = renderToStaticMarkup(<RoadmapQuestionBank questions={[{
      ...questions[0]!, options: ['Alpha', 'Beta'], correctOption: 0, explanation: 'Reason',
    }]} />);
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html).not.toContain('Reason');
    expect(html).not.toContain('Answer one');
  });

  it('only shows one question in a random group', () => {
    const html = renderToStaticMarkup(<RoadmapQuestionBank questions={questions} initialMode="random" />);
    expect(html).toContain('5 câu');
    expect(html).toContain('10 câu');
    expect(html).toContain('Trộn lại');
    expect(html.match(/Question (one|two|three)/g)).toHaveLength(1);
    expect(html).not.toContain('Answer ');
  });
});
