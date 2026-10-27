import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PublicCourseCard } from './public-course-card';

const baseCourse = {
  id: 'resource-1',
  title: 'TypeScript models',
  slug: 'typescript-models',
  price: 0,
  level: 'BEGINNER',
};

describe('PublicCourseCard creator resource kind', () => {
  it('labels a Creator Skill without classifying ordinary Courses as Skills', () => {
    const skillMarkup = renderToStaticMarkup(
      <PublicCourseCard course={{ ...baseCourse, creatorResourceKind: 'SKILL' }} />,
    );
    const courseMarkup = renderToStaticMarkup(
      <PublicCourseCard course={{ ...baseCourse, creatorResourceKind: 'COURSE' }} />,
    );

    expect(skillMarkup).toContain('Skill Creator');
    expect(courseMarkup).not.toContain('Skill Creator');
  });
});
