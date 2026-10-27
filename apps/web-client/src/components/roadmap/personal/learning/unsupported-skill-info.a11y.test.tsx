import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { UnsupportedSkillInfo } from './unsupported-skill-info';

describe('unsupported skill placeholder semantics', () => {
  it('uses a level-two card heading and a level-three request action heading', () => {
    const markup = renderToStaticMarkup(<UnsupportedSkillInfo label="Redis" actorId={null} />);
    expect(markup).toContain('<h2');
    expect(markup).toContain('<h3');
    expect(markup).not.toContain('<h4');
  });
});
