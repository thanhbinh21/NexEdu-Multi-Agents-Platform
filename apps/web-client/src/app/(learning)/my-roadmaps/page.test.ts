import { describe, expect, it } from 'vitest';
import type { ReactElement } from 'react';
import MyRoadmapsPage from './page';

describe('My Roadmaps location', () => {
  it('passes the validated archived page from the URL into the list', async () => {
    const page = await (MyRoadmapsPage as unknown as (props: unknown) => Promise<ReactElement>)({
      searchParams: Promise.resolve({ status: 'ARCHIVED', page: '2' }),
    });

    const child = (page.props as { children: ReactElement }).children;
    expect(child.props).toMatchObject({ variant: 'workspace', initialStatus: 'ARCHIVED', initialPage: 2 });
  });
});
