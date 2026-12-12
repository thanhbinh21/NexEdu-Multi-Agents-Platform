/** Extractive presentation only: the published description remains the sole source. */
export function extractCreatorPathDescriptionPoints(description: string): string[] {
  const seen = new Set<string>();
  const points: string[] = [];
  for (const paragraph of description.split(/\r?\n+/u)) {
    const text = paragraph.trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+)/u, '');
    // A sentence boundary requires following whitespace; periods inside URLs or versions stay intact.
    for (const sentence of text.split(/(?<=[.!?。！？])\s+/u)) {
      const idea = sentence.trim();
      const key = idea.toLocaleLowerCase('vi');
      if (!idea || seen.has(key)) continue;
      seen.add(key);
      points.push(idea);
      if (points.length === 6) return points;
    }
  }
  return points;
}
