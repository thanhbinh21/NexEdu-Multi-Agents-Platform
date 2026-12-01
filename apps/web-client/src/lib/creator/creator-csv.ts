function csvCell(value: unknown) {
  const text = String(value ?? '');
  const safeText = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

export function buildCreatorCsv(headers: readonly unknown[], rows: readonly (readonly unknown[])[]) {
  return '\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}
