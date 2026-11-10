import type { TechnologySourceAdapter } from '../types/technology.types.js';
import { GithubReleaseAdapter } from './github-release.adapter.js';
import { GithubTrendingAdapter } from './github-trending.adapter.js';
import { AiOfficialBlogAdapter } from './ai-official-blog.adapter.js';
import { GenericRssAdapter } from './generic-rss.adapter.js';

export function createDefaultAdapters(): TechnologySourceAdapter[] {
  return [
    new GithubReleaseAdapter(),
    new GithubTrendingAdapter(),
    new AiOfficialBlogAdapter(),
    new GenericRssAdapter(),
  ];
}

export {
  GithubReleaseAdapter,
  GithubTrendingAdapter,
  AiOfficialBlogAdapter,
  GenericRssAdapter,
};
