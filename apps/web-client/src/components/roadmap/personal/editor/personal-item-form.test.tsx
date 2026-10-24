import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { PersonalRoadmapDocument } from '@lms/types';
import { PersonalItemForm } from './personal-item-form';

describe('PersonalItemForm', () => {
  it('identifies private items as personal notes or resources', () => {
    const html = renderToStaticMarkup(<PersonalItemForm document={{ privateItems: [], placements: [] } as unknown as PersonalRoadmapDocument} onAdd={() => undefined} />);
    expect(html).toContain('Ghi chú hoặc tài nguyên cá nhân');
  });
  it('allows a new active item when the retained history already has 500 inactive definitions', () => {
    const document = { privateItems: Array.from({ length: 500 }, (_, index) => ({ id: `${index}`, title: 'Retained', description: '' })), placements: [] } as unknown as PersonalRoadmapDocument;
    const html = renderToStaticMarkup(<PersonalItemForm document={document} onAdd={() => undefined} />);
    expect(html).not.toContain('disabled=""');
  });
});
