import { describe, expect, it } from 'vitest';
import { getActiveCreatorPathEditorSection, getCreatorPathEditorScrollTop } from './creator-path-editor-navigation';

describe('creator path editor section navigation', () => {
  it('activates the last section that has reached the reading position', () => {
    expect(getActiveCreatorPathEditorSection([
      { id: 'path-information', top: -200 },
      { id: 'path-curriculum', top: 72 },
      { id: 'path-pricing', top: 500 },
    ], 72)).toBe('path-curriculum');
  });

  it('keeps the requested short section active when scrolling reaches the bottom', () => {
    const sections = [{ id: 'pricing', top: 10 }, { id: 'qa', top: 310 }, { id: 'feedback', top: 520 }];
    expect(getActiveCreatorPathEditorSection(sections, 72, true, 'qa')).toBe('qa');
    expect(getActiveCreatorPathEditorSection(sections, 72, true, 'pricing')).toBe('feedback');
  });

  it('calculates scroll within the content scrollport and keeps its section margin', () => {
    expect(getCreatorPathEditorScrollTop(500, 56, 300)).toBe(720);
    expect(getCreatorPathEditorScrollTop(10, 56, 0)).toBe(0);
  });
});
