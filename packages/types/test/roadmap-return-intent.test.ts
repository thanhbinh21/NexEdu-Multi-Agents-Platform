import {describe,it,expect} from 'vitest';
import {normalizeReturnIntent,loginDestination} from '../src/return-intent.js';
describe('roadmap login return',()=>{
 it('preserves exact drawer, section and branch context for the same learner identity',()=>{
  const path='/roadmaps/frontend?view=sections&item=react-fundamentals&choice.frontend.framework-track=track-react';
  expect(normalizeReturnIntent(path)).toBe(path);
  expect(loginDestination('STUDENT',path)).toBe(path);
  expect(normalizeReturnIntent('/roadmaps/java/items/java-fundamentals?view=graph')).toBe('/roadmaps/java/items/java-fundamentals?view=graph');
 });
 it('rejects malformed or untrusted roadmap query state',()=>{
  for(const value of ['/roadmaps/java?view=unknown','/roadmaps/java?item=../../private','/roadmaps/java?choice.=foo','/roadmaps/java?item=a&item=b','/roadmaps/java?userId=other','/roadmaps/java?choice.a=//outside'])expect(normalizeReturnIntent(value)).toBeNull();
 });
});

describe('personal roadmap login return', () => {
 it('returns to Operator task recovery without accepting private or malformed URL state', () => {
  const path = '/my-roadmaps/operator?task=4e96f590-25ea-4ddc-b901-9fcbd78382c1';
  expect(loginDestination('STUDENT', '/my-roadmaps/operator')).toBe('/my-roadmaps/operator');
  expect(normalizeReturnIntent(path)).toBe(path);
  for (const value of ['/my-roadmaps/operator?goal=private', '/my-roadmaps/operator?task=invalid', `${path}&task=4e96f590-25ea-4ddc-b901-9fcbd78382c1`]) {
   expect(normalizeReturnIntent(value)).toBeNull();
  }
 });
 it('preserves only the supported personal roadmap route and view state', () => {
  const planId = '4e96f590-25ea-4ddc-b901-9fcbd78382c1';
  const detail = `/my-roadmaps/${planId}?view=sections&item=canonical.web.html`;
  expect(normalizeReturnIntent('/my-roadmaps')).toBe('/my-roadmaps');
  expect(normalizeReturnIntent('/my-roadmaps?status=ARCHIVED&page=2')).toBe('/my-roadmaps?status=ARCHIVED&page=2');
  expect(normalizeReturnIntent(`/my-roadmaps/new?source=frontend&returnTo=${encodeURIComponent(detail)}`))
   .toBe(`/my-roadmaps/new?source=frontend&returnTo=${encodeURIComponent(detail)}`);
  expect(normalizeReturnIntent(detail)).toBe(detail);
  expect(normalizeReturnIntent(`/my-roadmaps/${planId}/items/private.${planId}`))
   .toBe(`/my-roadmaps/${planId}/items/private.${planId}`);
 });

 it('rejects private data, malformed IDs and unsupported query parameters', () => {
  const id = '4e96f590-25ea-4ddc-b901-9fcbd78382c1';
  for (const value of [
   `/my-roadmaps/${id}?view=unknown`,
   `/my-roadmaps/${id}?note=private`,
   `/my-roadmaps/${id}?item=../../other`,
   `/my-roadmaps/${id}&title=secret`,
   '/my-roadmaps/not-a-uuid',
   '/my-roadmaps?status=ALL',
   '/my-roadmaps?page=0',
   '/my-roadmaps/new?source=../private',
   `/my-roadmaps/${id}/items/https://evil.example`,
  ]) expect(normalizeReturnIntent(value)).toBeNull();
 });
});
