import { describe, expect, it } from 'vitest';
import { resolveCreatorPathAssetUrl } from './creator-path-asset-url';

describe('resolveCreatorPathAssetUrl', () => {
  it('makes the known localhost demo asset path same-origin', () => {
    expect(resolveCreatorPathAssetUrl('http://localhost:3000/demo/clean-content/creator-example.svg'))
      .toBe('/demo/clean-content/creator-example.svg');
  });

  it('leaves other hosts, paths, and already-relative URLs unchanged', () => {
    expect(resolveCreatorPathAssetUrl('https://cdn.example.test/demo/clean-content/creator-example.svg'))
      .toBe('https://cdn.example.test/demo/clean-content/creator-example.svg');
    expect(resolveCreatorPathAssetUrl('http://localhost:3000/uploads/creator-example.svg'))
      .toBe('http://localhost:3000/uploads/creator-example.svg');
    expect(resolveCreatorPathAssetUrl('/demo/clean-content/creator-example.svg'))
      .toBe('/demo/clean-content/creator-example.svg');
  });
});
