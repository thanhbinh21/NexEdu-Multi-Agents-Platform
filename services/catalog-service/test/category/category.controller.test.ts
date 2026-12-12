import { expect, it, vi } from 'vitest';
import { cacheInvalidate } from '@lms/cache';
import { CategoryController } from '../../src/modules/category/category.controller.js';
vi.mock('@lms/cache', () => ({ cacheGet: vi.fn(), cacheInvalidate: vi.fn(), cacheInvalidatePattern: vi.fn() }));
vi.mock('../../src/lib/audit.js', () => ({ writeAuditLog: vi.fn() }));

it('invalidates the public category filter after a successful category rename', async () => {
  const category = { id: 'category-1', name: 'Updated category', slug: 'category' };
  const db = { category: { findUnique: vi.fn().mockResolvedValue(category), update: vi.fn().mockResolvedValue(category) } };
  const controller = new CategoryController(db as never);
  const response: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  await controller.updateCategory({ params: { id: category.id }, body: { name: category.name }, headers: {} } as never, response);
  expect(response.status).toHaveBeenCalledWith(200);
  expect(cacheInvalidate).toHaveBeenCalledWith('cache:categories:all', 'cache:categories:public-v2');
});
