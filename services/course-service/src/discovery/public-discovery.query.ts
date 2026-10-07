export type PublicDiscoveryKind = 'COURSE' | 'PACK' | 'UNIT' | 'CREATOR' | 'PATH' | 'TECHNOLOGY';

export interface PublicDiscoverySearchRecord {
  kind: PublicDiscoveryKind;
  id: string;
  versionId: string | null;
  title: string;
  href: string;
  snippet: string;
  searchFields?: string[];
}

export interface RankedPublicDiscoveryRecord<T extends PublicDiscoverySearchRecord = PublicDiscoverySearchRecord> {
  record: T;
  score: number;
}

const MAX_FUZZY_RECORDS = 1_500;
const MAX_FUZZY_TITLE_TOKENS = 64;
const FUZZY_TITLE_SCORE = 3_500;

const TYPE_ALIASES: Record<PublicDiscoveryKind, readonly string[]> = {
  PATH: ['lo trinh', 'lo trinh hoc', 'learning path'],
  TECHNOLOGY: ['cong nghe', 'cap nhat cong nghe', 'tech news'],
  COURSE: ['khoa hoc', 'course', 'courses'],
  PACK: ['goi kien thuc', 'knowledge pack', 'learning pack', 'foundation pack'],
  UNIT: ['phan hoc', 'bai hoc', 'learning unit', 'unit'],
  CREATOR: ['giang vien', 'creator', 'instructor'],
};

const QUERY_ALIASES = [
  { canonical: 'java', variants: ['jvm', 'spring', 'spring boot'] },
  { canonical: 'sql', variants: ['database', 'co so du lieu'] },
  { canonical: 'http', variants: ['api', 'rest'] },
  { canonical: 'lap trinh', variants: ['programming', 'coding', 'code'] },
  { canonical: 'tri tue nhan tao', variants: ['artificial intelligence', 'ai'] },
  { canonical: 'khoa hoc du lieu', variants: ['data science'] },
  { canonical: 'hoc may', variants: ['machine learning', 'ml'] },
  { canonical: 'an ninh mang', variants: ['cybersecurity', 'network security'] },
] as const;

export function normalizeDiscoveryText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLocaleLowerCase('vi-VN')
    .replace(/[^\p{L}\p{N}+#./-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function typeForQuery(query: string): PublicDiscoveryKind | null {
  return (Object.entries(TYPE_ALIASES) as Array<[PublicDiscoveryKind, readonly string[]]>)
    .find(([, aliases]) => aliases.includes(query))?.[0] ?? null;
}

function queryVariants(query: string): string[] {
  const variants = new Set([query]);
  for (const alias of QUERY_ALIASES) {
    const terms: readonly string[] = [alias.canonical, ...alias.variants];
    if (terms.includes(query)) {
      for (const term of terms) variants.add(term);
    }
  }
  return [...variants];
}

function recordText(record: PublicDiscoverySearchRecord): string[] {
  return [record.title, record.snippet, record.href, ...(record.searchFields ?? [])]
    .map(normalizeDiscoveryText)
    .filter(Boolean);
}

function differsByAtMostOneEdit(left: string, right: string): boolean {
  const leftChars = Array.from(left);
  const rightChars = Array.from(right);
  if (Math.abs(leftChars.length - rightChars.length) > 1 || left === right) return false;

  let leftIndex = 0;
  let rightIndex = 0;
  let edits = 0;
  while (leftIndex < leftChars.length && rightIndex < rightChars.length) {
    if (leftChars[leftIndex] === rightChars[rightIndex]) {
      leftIndex += 1;
      rightIndex += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (leftChars.length > rightChars.length) leftIndex += 1;
    else if (rightChars.length > leftChars.length) rightIndex += 1;
    else {
      leftIndex += 1;
      rightIndex += 1;
    }
  }
  return edits + Number(leftIndex < leftChars.length || rightIndex < rightChars.length) <= 1;
}

function boundedTitleTypoMatch(title: string, query: string): boolean {
  const queryTokens = query.split(' ').filter(Boolean);
  const titleTokens = title.split(' ').filter(Boolean).slice(0, MAX_FUZZY_TITLE_TOKENS);
  if (queryTokens.length === 0 || titleTokens.length === 0) return false;

  return queryTokens.every((queryToken) => titleTokens.some((titleToken) => {
    if (queryToken === titleToken) return true;
    return queryToken.length >= 5
      && titleToken.length >= 5
      && differsByAtMostOneEdit(queryToken, titleToken);
  }));
}

/** Deterministic lexical rank with bounded edit-distance-1 typo matching. */
export function rankPublicDiscoveryRecords<T extends PublicDiscoverySearchRecord>(
  records: readonly T[],
  rawQuery: string,
  kinds?: readonly PublicDiscoveryKind[],
): RankedPublicDiscoveryRecord<T>[] {
  const normalized = normalizeDiscoveryText(rawQuery);
  const query = /\bjava\b/.test(normalized) && /\b(phong van|toi muon|hoc)\b/.test(normalized)
    ? 'java' : normalized;
  if (!query) return records.filter(record => !kinds || kinds.includes(record.kind))
    .map(record => ({ record, score: 0 }))
    .sort((left, right) => Number(right.record.kind === 'PATH') - Number(left.record.kind === 'PATH')
      || left.record.kind.localeCompare(right.record.kind) || left.record.id.localeCompare(right.record.id));

  const typeQuery = typeForQuery(query);
  const variants = queryVariants(query);
  const allowedKinds = kinds ? new Set(kinds) : null;
  const ranked: RankedPublicDiscoveryRecord<T>[] = [];
  let comparedRecords = 0;

  for (const record of records) {
    const fuzzyAllowed = comparedRecords < MAX_FUZZY_RECORDS;
    comparedRecords += 1;
    if (allowedKinds && !allowedKinds.has(record.kind)) continue;
    if (typeQuery) {
      if (record.kind === typeQuery) ranked.push({ record, score: 10_000 });
      continue;
    }

    const fields = recordText(record);
    const title = normalizeDiscoveryText(record.title);
    let score = 0;
    if (title === query || normalizeDiscoveryText(record.id) === query) score = 10_000;
    else if (fields.some((field) => field === query)) score = 9_000;
    else if (title.startsWith(query)) score = 8_000;
    else if (title.includes(query)) score = 7_000;
    else if (fields.some((field) => query.split(' ').every((term) => field.includes(term)))) score = 5_000;
    else {
      const alias = variants.slice(1).find((variant) => {
        const normalized = normalizeDiscoveryText(variant);
        return fields.some((field) => field.includes(normalized));
      });
      if (alias) {
        const normalized = normalizeDiscoveryText(alias);
        score = title === normalized ? 6_000 : title.includes(normalized) ? 5_500 : 4_500;
      } else if (fuzzyAllowed && boundedTitleTypoMatch(title, query)) {
        score = FUZZY_TITLE_SCORE;
      }
    }

    if (score > 0) ranked.push({ record, score });
  }

  return ranked.sort((left, right) =>
    Number(right.record.kind === 'PATH') - Number(left.record.kind === 'PATH')
    || right.score - left.score
    || left.record.kind.localeCompare(right.record.kind)
    || left.record.id.localeCompare(right.record.id)
    || (left.record.versionId ?? '').localeCompare(right.record.versionId ?? ''));
}
