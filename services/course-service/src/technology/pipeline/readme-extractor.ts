import { createHash } from 'node:crypto';
import { stripHtml } from './normalizer.js';

export interface StructuredRepoSummary {
  readmeHash: string;
  whatItDoes: string;
  keyFeatures: string[];
  useCases: string[];
  whyTrending: string;
}

/**
 * Clean markdown formatting (badges, images, links, headers) to extract high-signal text.
 */
export function cleanMarkdown(markdown: string): string {
  if (!markdown) return '';
  return markdown
    // Remove HTML comments
    .replace(/<!--[\s\S]*?-->/g, '')
    // Remove markdown images and badges: ![alt](url)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    // Replace markdown links with text: [text](url) -> text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Remove headers: # Header -> Header
    .replace(/^#{1,6}\s+/gm, '')
    // Remove blockquotes: > quote -> quote
    .replace(/^>\s+/gm, '')
    // Remove bold/italic: **bold** or *italic*
    .replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, '$1')
    // Remove inline code
    .replace(/`([^`]+)`/g, '$1')
    // Remove code blocks
    .replace(/```[\s\S]*?```/g, '')
    // Strip any HTML
    .replace(/<[^>]+>/g, ' ')
    .replace(/\r?\n/g, '\n')
    .trim();
}

/**
 * Extract structured summary from README markdown (or repository description fallback).
 */
export function extractStructuredReadme(
  rawReadme: string | undefined,
  repoMetadata: {
    fullName: string;
    description?: string;
    starsDelta24h?: number;
    starsDelta7d?: number;
    primaryLanguage?: string;
    topics?: string[];
  },
): StructuredRepoSummary {
  const contentToHash = rawReadme ? rawReadme.trim() : (repoMetadata.description || repoMetadata.fullName);
  const readmeHash = createHash('sha256').update(contentToHash).digest('hex');

  const fallbackWhatItDoes = repoMetadata.description
    ? stripHtml(repoMetadata.description)
    : `Dự án mã nguồn mở ${repoMetadata.fullName}`;

  let whatItDoes = fallbackWhatItDoes;
  const keyFeatures: string[] = [];
  const useCases: string[] = [];

  if (rawReadme) {
    const cleaned = cleanMarkdown(rawReadme);
    const paragraphs = cleaned
      .split(/\n{2,}/)
      .map((p) => p.trim().replace(/\s+/g, ' '))
      .filter((p) => p.length > 30 && !p.startsWith('http'));

    // The first meaningful paragraph usually explains what the project does
    if (paragraphs.length > 0 && paragraphs[0].length >= 40) {
      const first = paragraphs[0];
      whatItDoes = first.length > 350 ? `${first.slice(0, 347).trimEnd()}...` : first;
    }

    // Extract bullet points from features
    const bulletLines = rawReadme
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /^[-*+]\s+/.test(line))
      .map((line) => cleanMarkdown(line.replace(/^[-*+]\s+/, '')).trim())
      .filter((line) => line.length > 15 && line.length < 160 && !line.startsWith('http') && !line.startsWith('@'));

    for (const bullet of bulletLines.slice(0, 4)) {
      if (!keyFeatures.includes(bullet)) {
        keyFeatures.push(bullet);
      }
    }
  }

  // Derive use cases from topics and primary language
  if (repoMetadata.primaryLanguage) {
    useCases.push(`Phát triển và tích hợp với hệ sinh thái ${repoMetadata.primaryLanguage}`);
  }
  if (repoMetadata.topics && repoMetadata.topics.length > 0) {
    const relevantTopics = repoMetadata.topics.slice(0, 2).join(', ');
    useCases.push(`Ứng dụng trong các giải pháp liên quan đến ${relevantTopics}`);
  }
  if (useCases.length === 0) {
    useCases.push('Nghiên cứu kiến trúc mã nguồn mở và tái sử dụng công cụ');
  }

  // Why trending synthesis
  const delta7d = repoMetadata.starsDelta7d ?? 0;
  const delta24h = repoMetadata.starsDelta24h ?? 0;
  let whyTrending = '';
  if (delta7d > 1000) {
    whyTrending = `Đang tăng trưởng vượt bậc với +${delta7d.toLocaleString('vi-VN')} stars trong tuần qua.`;
  } else if (delta24h > 100) {
    whyTrending = `Đang thu hút sự chú ý của cộng đồng với +${delta24h.toLocaleString('vi-VN')} stars trong 24 giờ qua.`;
  } else {
    whyTrending = 'Kho lưu trữ đang nhận được nhiều quan tâm từ cộng đồng developer.';
  }

  return {
    readmeHash,
    whatItDoes,
    keyFeatures: keyFeatures.slice(0, 4),
    useCases: useCases.slice(0, 3),
    whyTrending,
  };
}
