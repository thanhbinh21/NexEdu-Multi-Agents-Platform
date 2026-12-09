import { getEncoding } from 'js-tiktoken';

export const sharedO200kTokenizer = getEncoding('o200k_base');
const longRunTokenCache = new Map<string, number>();

export function estimateO200kTokens(text: string): number {
  if (text.length < 128 || !/[A-Za-z0-9]{128,}/u.test(text)) {
    return sharedO200kTokenizer.encode(text, [], []).length;
  }
  let longRunTokens = 0;
  const reduced = text.replace(/[A-Za-z0-9]{128,}/gu, (run) => {
    for (let i = 0; i < run.length; i += 64) {
      const slice = run.slice(i, i + 64);
      let count = longRunTokenCache.get(slice);
      if (count === undefined) {
        count = sharedO200kTokenizer.encode(slice, [], []).length;
        if (longRunTokenCache.size > 512) longRunTokenCache.clear();
        longRunTokenCache.set(slice, count);
      }
      longRunTokens += count;
    }
    return ' ';
  });
  return sharedO200kTokenizer.encode(reduced, [], []).length + longRunTokens;
}

export function estimateAdmittedWireTokens(text: string, headroom = 0): number {
  // Compatible providers can tokenize UTF-8 JSON payloads differently from the local tokenizer.
  return Math.ceil(estimateO200kTokens(text) * 1.1) + headroom;
}
