import fs from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const data = new Uint8Array(await fs.readFile(process.env.RESEARCH_PDF_FILE));
const document = await getDocument({ data, useSystemFonts: true }).promise;
const pageText = [];

for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
  const page = await document.getPage(pageNumber);
  const content = await page.getTextContent();
  pageText.push(content.items.map(item => 'str' in item ? item.str : '').join(' '));
}

const text = pageText.join('\n').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ');
const checks = {
  pageCount: document.numPages,
  vietnameseSummary: text.includes('đảm bảo hiệu năng và bảo mật'),
  diagramCaption: text.includes('Sơ đồ luồng thành phần hệ thống'),
  diagramLabel: text.includes('API Gateway xác thực JWT và gắn danh tính'),
  referenceHeading: text.includes('Tài liệu tham khảo'),
  referenceTitle: text.includes('PostgreSQL 16 Documentation'),
  referenceUrl: text.includes('https://www.postgresql.org/docs/16/transaction-iso.html'),
};

console.log(JSON.stringify(checks));
console.log(text.slice(0, 1200));
await document.destroy();

if (checks.pageCount < 2 || Object.values(checks).some(value => value === false)) {
  process.exitCode = 1;
}
