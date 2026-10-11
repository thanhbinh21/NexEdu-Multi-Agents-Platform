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