import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Injectable } from '@nestjs/common';
import type { Content, ContentText, TDocumentDefinitions } from 'pdfmake/interfaces';
import { formatResearchReportMarkdown, projectCanonicalResearchReport, type ResearchInputSnapshotV1, type ResearchResultV1 } from '@lms/types';
import { buildArchitectureDiagramContent } from './research-diagram-pdf.js';

const require = createRequire(import.meta.url);
const pdfPrinterMod = require('pdfmake/js/Printer.js') as {
  default?: new (
    fonts: Record<string, Record<string, string>>,
    virtualfs?: unknown,
    urlResolver?: unknown,
    localAccessPolicy?: (filePath: string) => boolean,
  ) => {
    createPdfKitDocument(docDefinition: TDocumentDefinitions): Promise<NodeJS.EventEmitter & { end(): void }>;
  };
};
const virtualFsMod = require('pdfmake/js/virtual-fs.js') as {
  default?: unknown;
  VirtualFileSystem: new (shared: unknown) => unknown;
};
const urlResolverMod = require('pdfmake/js/URLResolver.js') as {
  default?: new (docVfs: unknown, sharedVfs: unknown) => {
    setUrlAccessPolicy(cb: (url: string) => boolean): void;
  };
};
const PdfPrinter = pdfPrinterMod.default ?? (pdfPrinterMod as unknown as NonNullable<typeof pdfPrinterMod.default>);
const sharedVirtualFs = virtualFsMod.default;
const VirtualFileSystem = virtualFsMod.VirtualFileSystem;
const URLResolver = urlResolverMod.default ?? (urlResolverMod as unknown as NonNullable<typeof urlResolverMod.default>);

export type ResearchPdfSource = {
  id: string;
  goal: string;
  language: 'vi' | 'en';
  acceptedAt: Date | string;
  updatedAt: Date | string;
  inputSnapshot?: ResearchInputSnapshotV1;
  result: ResearchResultV1;
};

function resolveFontsDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, '../../../assets/fonts'),
    path.resolve(here, '../../../../assets/fonts'),
    path.resolve(process.cwd(), 'assets/fonts'),
    path.resolve(process.cwd(), 'services/ai-service/assets/fonts'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'NotoSans-Regular.ttf'))) {
      return dir;
    }
  }
  throw new Error('NotoSans font directory not found');
}

function formatDate(value: Date | string, language: 'vi' | 'en'): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString(language === 'vi' ? 'vi-VN' : 'en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function inlineContent(text: string): ContentText[] {
  const parts: ContentText[] = [];
  const tokens = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)]+)\)/gu;
  let start = 0;
  for (const match of text.matchAll(tokens)) {
    if (match.index > start) parts.push({ text: text.slice(start, match.index) });
    if (match[1]) parts.push({ text: match[1], bold: true });
    else {
      const url = match[3];
      parts.push(url.startsWith('https://')
        ? { text: match[2], link: url, color: '#1d4ed8', decoration: 'underline' }
        : { text: `${match[2]} (${url})` });
    }
    start = match.index + match[0].length;
  }
  if (start < text.length) parts.push({ text: text.slice(start) });
  return parts.length ? parts : [{ text }];
}

@Injectable()
export class ResearchPdfRendererService {
  private readonly fontsDir = resolveFontsDir();

  async renderReportPdf(task: ResearchPdfSource): Promise<{ buffer: Buffer; filename: string }> {
    const lang = task.language === 'en' ? 'en' : 'vi';
    const generatedAt = formatDate(task.result.reportMeta?.generatedAt ?? task.result.asOf ?? task.updatedAt, lang);
    const shortId = task.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 8) || 'report';
    const filename = `nexedu-research-${shortId}.pdf`;
    const content: Content[] = [];
    const canonical = projectCanonicalResearchReport(task);
    if (canonical) {
      const readingText = (value: string, references: number[] = []): ContentText[] => [{ text: value },
        ...references.map(number => ({ text: ` [${number}]`, linkToDestination: `research-source-${number}`, color: '#1d4ed8' }))];
      content.push({ text: canonical.title, bold: true, fontSize: 17, margin: [0, 0, 0, 14] },
        { text: readingText(canonical.summary, canonical.summaryCitations), margin: [0, 0, 0, 8] });
      for (const section of canonical.sections) {
        content.push({ text: section.title, bold: true, fontSize: 13, margin: [0, 14, 0, 6], headlineLevel: 2 });
        for (const block of section.blocks) {
          if (block.kind === 'PARAGRAPH') content.push({ text: readingText(block.text, block.citationNumbers), margin: [0, 0, 0, 6] });
          else if (block.kind === 'LIST') content.push({ ul: block.items.map(item => ({ text: readingText(item.text, item.citationNumbers) })), margin: [0, 0, 0, 6] });
          else content.push({ table: {
            headerRows: 1, widths: block.headers.map(() => '*'),
            body: [block.headers.map(cell => ({ text: readingText(cell.text, cell.citationNumbers), bold: true, fillColor: '#eff6ff' })),
              ...block.rows.map(row => row.map(cell => ({ text: readingText(cell.text, cell.citationNumbers), margin: [0, 3, 0, 3] as [number, number, number, number] })))],
          }, layout: 'lightHorizontalLines', margin: [0, 4, 0, 10] });
        }
      }
      if (canonical.sources.length) content.push({ text: lang === 'vi' ? 'Nguồn tham khảo' : 'References', bold: true, fontSize: 13, margin: [0, 14, 0, 6] });
      for (const [index, source] of canonical.sources.entries()) {
        const reference: ContentText & { id: string } = { id: `research-source-${index + 1}`, text: [{ text: `[${index + 1}] ` },
          { text: source.title, ...(source.url?.startsWith('https://') ? { link: source.url, color: '#1d4ed8' } : {}) },
          { text: source.publishedAtOrVersion ? ` (${source.publishedAtOrVersion})` : '' }], margin: [0, 0, 0, 6] };
        content.push(reference);
        if (source.attribution) content.push({ text: source.attribution, fontSize: 9, margin: [0, 0, 0, 4] });
        if (source.licenseUrl?.startsWith('https://')) content.push({ text: lang === 'vi' ? 'Điều khoản sử dụng' : 'License', link: source.licenseUrl, color: '#1d4ed8', fontSize: 9, margin: [0, 0, 0, 4] });
      }
    } else {
    // This is the same deterministic document displayed on Web and downloaded as Markdown.
    for (const rawLine of formatResearchReportMarkdown(task).split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      const heading = /^(#{1,3})\s+(.+)$/u.exec(line);
      if (heading) {
        const level = heading[1].length;
        content.push({ text: heading[2], bold: true, fontSize: level === 1 ? 17 : level === 2 ? 13 : 11,
          margin: level === 1 ? [0, 0, 0, 14] : [0, 14, 0, 6], headlineLevel: level });
        if (level === 3 && /^(Kiến trúc đề xuất|Recommended architecture)/u.test(heading[2]) && task.result.blueprint) {
          const diagram = buildArchitectureDiagramContent(task.result.blueprint, lang);
          if (diagram) content.push(diagram);
        }
      } else if (line.startsWith('- ')) {
        content.push({ ul: [{ text: inlineContent(line.slice(2)) }], margin: [0, 0, 0, 5] });
      } else {
        content.push({ text: inlineContent(line.replace(/^>\s?/u, '')), margin: [0, 0, 0, 6] });
      }
    }
    }
    const docDefinition: TDocumentDefinitions = {
      pageSize: 'A4',
      pageMargins: [42, 48, 42, 48],
      info: { title: `NexEdu Research Report — ${task.goal.slice(0, 80)}`, author: 'NexEdu Research Advisor' },
      defaultStyle: { font: 'NotoSans', fontSize: 10.5, lineHeight: 1.35, color: '#1e293b', italics: false,
        // Composed Vietnamese glyph substitution corrupts this font's extracted Unicode map.
        fontFeatures: { ccmp: false, liga: false } as unknown as NonNullable<TDocumentDefinitions['defaultStyle']>['fontFeatures'] },
      styles: { diagramCaption: { fontSize: 10, bold: true, margin: [0, 6, 0, 6] } },
      header: currentPage => currentPage === 1 ? null : {
        text: 'NexEdu Research Report', margin: [42, 18, 42, 0], fontSize: 8, color: '#64748b',
      },
      footer: (currentPage, pageCount) => ({
        margin: [42, 12, 42, 0],
        columns: [
          { text: `NexEdu · ${generatedAt}`, fontSize: 8, color: '#64748b' },
          { text: lang === 'vi' ? `Trang ${currentPage} / ${pageCount}` : `Page ${currentPage} / ${pageCount}`,
            fontSize: 8, color: '#64748b', alignment: 'right' },
        ],
      }),
      content,
    };

    const documentVirtualFs = new VirtualFileSystem(sharedVirtualFs);
    const urlResolver = new URLResolver(documentVirtualFs, sharedVirtualFs);
    urlResolver.setUrlAccessPolicy(() => false);
    const normalizedFontsDir = path.resolve(this.fontsDir);

    const printer = new PdfPrinter(
      {
        NotoSans: {
          normal: path.join(this.fontsDir, 'NotoSans-Regular.ttf'),
          bold: path.join(this.fontsDir, 'NotoSans-Bold.ttf'),
          italics: path.join(this.fontsDir, 'NotoSans-Italic.ttf'),
          bolditalics: path.join(this.fontsDir, 'NotoSans-BoldItalic.ttf'),
        },
      },
      documentVirtualFs,
      urlResolver,
      (filePath: string) => {
        const resolved = path.resolve(filePath);
        return resolved.startsWith(`${normalizedFontsDir}${path.sep}`);
      },
    );

    const pdfDoc = await printer.createPdfKitDocument(docDefinition);
    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      pdfDoc.on('data', (chunk: Buffer | Uint8Array) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
      pdfDoc.on('error', reject);
      pdfDoc.end();
    });

    return { buffer, filename };
  }
}
