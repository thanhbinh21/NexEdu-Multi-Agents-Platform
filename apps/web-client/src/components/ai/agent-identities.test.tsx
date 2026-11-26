import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Agent1Avatar, Agent2Avatar, CareerRoadmapAvatar } from './agent-identities';

describe('AI entry identities', () => {
  it('uses transparent, semantic marks for each learner AI entry', () => {
    const html = renderToStaticMarkup(
      <>
        <Agent1Avatar />
        <Agent2Avatar />
        <CareerRoadmapAvatar />
      </>,
    );

    expect((html.match(/aria-hidden="true"/g) ?? [])).toHaveLength(3);
    expect(html).toContain('text-primary');
    expect(html).toContain('text-info');
    expect(html).toContain('M12.5 27.5C12.5 22.5 16.5 22 20 20C23.5 18 27.5 17.5 27.5 12.5');
    expect(html).toContain('M20 11L27 23.5H13L20 11Z');
    expect(html).not.toContain('linearGradient');
    expect(html).not.toContain('<rect');
  });
});
