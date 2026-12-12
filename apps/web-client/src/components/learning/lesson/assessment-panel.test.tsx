import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  index: 0,
  values: [] as any[],
  save: vi.fn(),
  start: vi.fn(),
  submit: vi.fn(),
  get: vi.fn(),
  Button: vi.fn(),
}));

vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = state.index++;
    if (index >= state.values.length) state.values[index] = initial;
    return [state.values[index], (value: unknown) => {
      state.values[index] = typeof value === 'function'
        ? (value as (current: unknown) => unknown)(state.values[index])
        : value;
    }];
  },
}));
vi.mock('@/app/actions/assessment', () => ({
  saveAssessmentAnswerAction: state.save,
  startAssessmentAttemptAction: state.start,
  submitAssessmentAttemptAction: state.submit,
  getAssessmentAttemptAction: state.get,
}));
vi.mock('@/components/ui/button', () => ({ Button: state.Button }));

import { AssessmentPanel } from './assessment-panel';
import { Button } from '@/components/ui/button';

const current = {
  attempt: { id: 'attempt-1', assessmentVersionId: 'version-1', attemptNumber: 1, status: 'IN_PROGRESS', percentage: null, isPassed: null },
  assessment: { title: 'Bài đánh giá', feedbackPolicy: 'ON_SUBMIT', purpose: 'COURSE_COMPLETION' },
  items: [{ itemKey: 'Q1', prompt: 'Câu hỏi', choices: [{ key: 'A', text: 'A' }, { key: 'B', text: 'B' }, { key: 'C', text: 'C' }] }],
  answers: [{ itemKey: 'Q1', selectedKey: 'A', revision: 1 }],
  review: null,
  evidence: null,
};
const latest = {
  ...current,
  answers: [{ itemKey: 'Q1', selectedKey: 'C', revision: 2 }],
};

function elements(value: any): any[] {
  if (Array.isArray(value)) return value.flatMap(elements);
  if (!value || typeof value !== 'object' || !('props' in value)) return [];
  return [value, ...elements(value.props.children)];
}

function renderPanel() {
  state.index = 0;
  return AssessmentPanel({ assessmentVersionId: 'version-1', onCompleted: vi.fn() });
}

async function chooseLastOption() {
  const radios = elements(renderPanel()).filter(element => element.type === 'input' && element.props.type === 'radio');
  radios.at(-1)!.props.onChange();
  await Promise.resolve();
  await Promise.resolve();
}

describe('assessment panel answer conflict recovery', () => {
  beforeEach(() => {
    state.index = 0;
    state.values = [current, { Q1: { selectedKey: 'A', revision: 1 } }, false, '', false];
    state.save.mockReset();
    state.start.mockReset();
    state.submit.mockReset();
    state.get.mockReset();
  });

  it.each(['409 response', 'lost acknowledgment'])('reads authoritative answer state after a %s', async failure => {
    if (failure === '409 response') state.save.mockResolvedValue({ success: false, code: 409, message: 'Conflict' });
    else state.save.mockRejectedValue(new Error('connection lost'));
    state.get.mockResolvedValue({ success: true, code: 200, data: latest });

    await chooseLastOption();

    expect(state.get).toHaveBeenCalledWith('attempt-1');
    expect(state.submit).not.toHaveBeenCalled();
    expect(state.values[1]).toEqual({ Q1: { selectedKey: 'C', revision: 2 } });
    const radios = elements(renderPanel()).filter(element => element.type === 'input' && element.props.type === 'radio');
    expect(radios.map(radio => radio.props.checked)).toEqual([false, false, true]);
    expect(Button).toBeDefined();
  });

  it('recovers a committed grade after losing submit acknowledgment without submitting twice', async () => {
    state.submit.mockRejectedValue(new Error('connection lost'));
    state.get.mockResolvedValue({ success: true, data: { ...latest, attempt: { ...latest.attempt, status: 'GRADED' } } });
    const submit = elements(renderPanel()).find(element => element.type === Button && element.props.children?.toString().includes('Nộp bài'));
    submit.props.onClick();
    await Promise.resolve();
    await Promise.resolve();
    expect(state.submit).toHaveBeenCalledOnce();
    expect(state.values[0].attempt.status).toBe('GRADED');
  });

  it('blocks further edits and submit until an explicit readback succeeds', async () => {
    state.save.mockRejectedValue(new Error('connection lost'));
    state.get.mockRejectedValue(new Error('readback unavailable'));

    await chooseLastOption();

    const tree = renderPanel();
    const controls = elements(tree);
    const radios = controls.filter(element => element.type === 'input' && element.props.type === 'radio');
    const submit = controls.find(element => element.type === Button && element.props.children?.toString().includes('Nộp bài'));
    const reload = controls.find(element => element.type === Button && element.props.children?.toString().includes('Tải lại trạng thái'));
    expect(radios.every(radio => radio.props.disabled)).toBe(true);
    expect(submit?.props.disabled).toBe(true);
    expect(reload).toBeDefined();
  });
});
