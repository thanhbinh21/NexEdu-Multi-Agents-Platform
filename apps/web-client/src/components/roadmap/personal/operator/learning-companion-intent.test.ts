import { describe, expect, it } from 'vitest';
import { detectRoadmapIntent } from './learning-companion-panel';

describe('companion roadmap intent', () => {
  it('routes discovery, ambiguous selection, and definition questions to chat', () => {
    for (const text of [
      'Tìm Skill SQL',
      'Chọn Roadmap Backend',
      'Tạo Roadmap là gì?',
      'Không phải tạo Roadmap',
      'Tôi không định tạo My Roadmap',
      'Có nên tạo Roadmap không?',
    ]) {
      expect(detectRoadmapIntent(text), text).toEqual({ isIntent: false });
    }
  });

  it('opens preparation only for a clear create request and uses only its stated goal', () => {
    expect(detectRoadmapIntent('Tạo My Roadmap cho tôi học Java')).toEqual({ isIntent: true, extractedGoal: 'Java' });
    expect(detectRoadmapIntent('Chuẩn bị My Roadmap')).toEqual({ isIntent: true });
    expect(detectRoadmapIntent('Tạo My Roadmap từ câu trả lời trên')).toEqual({ isIntent: true });
    expect(detectRoadmapIntent('Đừng tạo My Roadmap cho tôi học Java')).toEqual({ isIntent: false });
  });
});
