import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RoadmapItemView } from '@lms/types';
import { RoadmapItemContent, readerSections, getCoreSources, safeRoadmapSourceUrl } from './roadmap-item-content';

describe('roadmap item provenance', () => {
  it('limits provenance to core Item sources and keeps their links safe', () => {
    const core = { id: 'core', title: 'Core source', publisher: 'Docs', url: 'https://docs.example/core' };
    const creator = { id: 'creator', title: 'Creator material', publisher: 'Creator', url: 'https://creator.example/resource' };

    expect(getCoreSources([core, creator], ['core'])).toEqual([core]);
    expect(safeRoadmapSourceUrl(core.url)).toBe(core.url);
    expect(safeRoadmapSourceUrl('javascript:alert(1)')).toBeNull();

    const view = {
      item: {
        content: { scope: '', outcomes: [], coreIdeas: [], examples: [], reviewQuestions: [], practice: [], inScope: [], outOfScope: [], sourceIds: ['core'] },
        provenance: { derivation: 'NEXEDU_AUTHORED' },
      },
      resources: [],
      sources: [core, creator],
      resourceMappings: [],
    } as unknown as RoadmapItemView;
    const html = renderToStaticMarkup(<RoadmapItemContent view={view} />);
    expect(html).toContain('href="https://docs.example/core"');
    expect(html).not.toContain('https://creator.example/resource');
  });

  it('lists video references and omits sections with no usable resources', () => {
    const view = {
      item: { content: { scope: '', outcomes: [], coreIdeas: [], sourceIds: [], inScope: [], outOfScope: [] }, provenance: {} },
      resources: [{ id: 'demo', sourceId: 'video', title: 'Demo video', access: 'FREE', kind: 'VIDEO' }],
      resourceMappings: [], sources: [{ id: 'video', url: 'https://example.com/demo' }],
    } as unknown as RoadmapItemView;
    const html = renderToStaticMarkup(<RoadmapItemContent view={view} />);
    expect(html).toContain('href="https://example.com/demo"');
    expect(html).toContain('Video');
    expect(readerSections(view).map(section => section.id)).toEqual(['tang-2-tai-lieu', 'pham-vi', 'ghi-chu-ca-nhan']);
    const missing = { ...view, sources: [] };
    expect(readerSections(missing).map(section => section.id)).toEqual(['pham-vi', 'ghi-chu-ca-nhan']);
    expect(renderToStaticMarkup(<RoadmapItemContent view={missing} />)).not.toContain('Tài liệu đọc thêm');
  });

  it('links concept sources, explains reading references, and keeps review answers collapsed', () => {
    const source = { id: 'mdn.http', title: 'HTTP overview', publisher: 'MDN', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview', language: 'en' };
    const view = {
      item: {
        content: {
          scope: 'HTTP', outcomes: [], inScope: [], outOfScope: [], sourceIds: [source.id],
          coreIdeas: [{ id: 'http.request', title: 'Request và response', explanation: 'Kiểm tra `response.ok`, giữ <script> như văn bản.', sourceIds: [source.id], outcomeIds: [] }],
          learningReferences: [{ sourceId: source.id, supports: 'Cấu trúc thông điệp HTTP', coreIdeaIds: ['http.request'] }],
          reviewQuestions: [{ id: 'q1', prompt: 'Vì sao cần status code?', answer: 'Để mô tả kết quả.', explanation: 'Client phân loại phản hồi.', coreIdeaIds: ['http.request'] }],
        }, provenance: { derivation: 'NEXEDU_AUTHORED' },
      }, sources: [source],
      resources: [{ id: 'resource.http', sourceId: source.id, title: source.title, access: 'FREE', origin: 'EXTERNAL', kind: 'DOCUMENTATION', language: 'en', level: 'Cơ bản' }],
      resourceMappings: [{ resourceId: 'resource.http', supports: 'Mô tả mapping cũ' }],
    } as unknown as RoadmapItemView;
    const html = renderToStaticMarkup(<RoadmapItemContent view={view} />);
    const concept = html.slice(html.indexOf('<article'), html.indexOf('</article>'));
    expect(concept).toContain(`href="${source.url}"`);
    expect(concept).toContain('response.ok</code>');
    expect(concept).toContain('&lt;script&gt;');
    expect(html).toContain('Cấu trúc thông điệp HTTP');
    expect(html).not.toContain('Mô tả mapping cũ');
    expect(html).toContain('Tài liệu đọc thêm');
    expect(html).toContain('Câu hỏi ôn tập &amp; phỏng vấn');
    expect(html).not.toMatch(/<details[^>]*\bopen/);
    expect(html).not.toContain('đã bao quát đầy đủ');
  });

  it('keeps example context visible while collapsing its solution', () => {
    const view = {
      item: {
        content: {
          scope: 'HTTP', outcomes: [], inScope: [], outOfScope: [], sourceIds: [], coreIdeas: [],
          examples: [{ title: 'Status code example', explanation: 'Context: distinguish a successful response.', code: 'return response.ok;', expectedResult: 'true' }],
        }, provenance: { derivation: 'NEXEDU_AUTHORED' },
      }, resources: [], sources: [], resourceMappings: [],
    } as unknown as RoadmapItemView;
    const html = renderToStaticMarkup(<RoadmapItemContent view={view} />);
    const contextIndex = html.indexOf('Context: distinguish a successful response.');
    const solutionIndex = html.indexOf('Mở lời giải');

    expect(html).not.toContain('id="tang-2-tai-lieu"');
    expect(html).not.toContain('id="tang-3-on-tap"');
    expect(contextIndex).toBeGreaterThan(-1);
    expect(solutionIndex).toBeGreaterThan(contextIndex);
    expect(html.slice(solutionIndex)).toContain('return response.ok;');
    expect(html).not.toMatch(/<details[^>]*\bopen/);
  });

  it('exposes individual, question navigation, and random question-bank modes in the Item Reader', () => {
    const view = {
      item: {
        content: {
          scope: 'HTTP', outcomes: [], inScope: [], outOfScope: [], sourceIds: [], coreIdeas: [],
          reviewQuestions: [{ id: 'q1', prompt: 'Why status codes?', answer: 'Describe the response.', explanation: 'Clients use them.', coreIdeaIds: [] }],
        }, provenance: { derivation: 'NEXEDU_AUTHORED' },
      }, resources: [], sources: [], resourceMappings: [],
    } as unknown as RoadmapItemView;
    const html = renderToStaticMarkup(<RoadmapItemContent view={view} />);

    expect(html).toContain('Từng câu');
    expect(html).toContain('Tất cả');
    expect(html).toContain('Ngẫu nhiên');
  });
});
