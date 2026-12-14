import { expect, it } from 'vitest';
import { CategoryController } from '../../src/modules/category/category.controller.js';

it('keeps category lookup read-only for historical courses', () => {
  expect(Object.getOwnPropertyNames(CategoryController.prototype)).toEqual(['constructor', 'listCategories']);
});
