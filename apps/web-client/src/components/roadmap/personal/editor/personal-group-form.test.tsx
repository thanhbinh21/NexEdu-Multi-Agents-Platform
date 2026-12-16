import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PersonalRoadmapDocument } from '@lms/types';
import { PersonalGroupForm } from './personal-group-form';

const document: PersonalRoadmapDocument = { planNote: '', groups: [], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [] };

describe('PersonalGroupForm', () => {
  it('offers a quick root-only section form with a cancel action', () => {
    const markup = renderToStaticMarkup(createElement(PersonalGroupForm, { document, onAdd: () => undefined, onCancel: () => undefined }));

    expect(markup).toContain('placeholder="Tên phần học"');
    expect(markup).toContain('Tạo phần');
    expect(markup).toContain('Hủy');
    expect(markup).toMatch(/<button[^>]*disabled=""/);
    expect(markup).not.toContain('<select');
  });

  it('preserves the advanced group labels and parent selector', () => {
    const markup = renderToStaticMarkup(createElement(PersonalGroupForm, { document, onAdd: () => undefined }));

    expect(markup).toContain('Tên nhóm mới');
    expect(markup).toContain('Nhóm cha');
    expect(markup).toContain('Thêm nhóm');
    expect(markup).toContain('<select');
  });
});
