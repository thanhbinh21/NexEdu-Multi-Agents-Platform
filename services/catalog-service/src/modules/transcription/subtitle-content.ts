export function parseSubtitleTime(value: string): number {
  const normalized = value.trim().replace(',', '.');
  const parts = normalized.split(':');
  if (parts.length < 2) return 0;
  const seconds = Number(parts.pop() || 0);
  const minutes = Number(parts.pop() || 0);
  const hours = Number(parts.pop() || 0);
  return Math.max(0, hours * 3600 + minutes * 60 + seconds);
}

export function parseSubtitleContent(raw: string): { fullText: string; segments: Array<{ start: number; end: number; text: string }> } {
  const blocks = raw.replace(/\r/g, '').split(/\n\s*\n/);
  const segments: Array<{ start: number; end: number; text: string }> = [];
  const plainText: string[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean).filter((line) => line !== 'WEBVTT' && !/^\d+$/.test(line));
    if (lines.length === 0) continue;
    const timeIndex = lines.findIndex((line) => line.includes('-->'));
    if (timeIndex >= 0) {
      const [startRaw, endRaw] = lines[timeIndex].split('-->').map((value) => value.trim().split(/\s+/)[0]);
      const text = lines.slice(timeIndex + 1).join(' ').trim();
      if (text) {
        segments.push({ start: parseSubtitleTime(startRaw || '0'), end: parseSubtitleTime(endRaw || '0'), text });
        plainText.push(text);
      }
      continue;
    }
    const text = lines.join(' ').trim();
    if (text) plainText.push(text);
  }
  return { fullText: plainText.join(' ').trim(), segments };
}
