import { describe, expect, it } from 'vitest';
import data from '../../data/creator-paths/seed.json';
import interactions from '../../data/creator-paths/interactions.json';
import transcripts from '../../data/creator-paths/transcripts.json';
import { validateTranscriptSeed, sameCaptionSegments } from '../../scripts/seed/clean-creator-transcript-data.mjs';
import { validateCreatorPathSeed, pathDocument, seedUuid } from '../../scripts/seed/clean-creator-path-data.mjs';
import { validateInteractions } from '../../scripts/seed/clean-creator-path-data.mjs';

describe('Creator-owned Content and Creator Path JSON', () => {
  it('contains 46 Paths with private Articles and sourced Videos without the old courses dataset', () => {
    expect(validateCreatorPathSeed(data).creatorPaths).toHaveLength(46);
    expect(data.contents).toHaveLength(554);
    expect(data.creatorPaths.flatMap(item => item.stages)).toHaveLength(184);
    expect(Object.hasOwn(data, 'courses')).toBe(false);
  });
  it('rejects a Path that uses another Creator’s Content', () => {
    const input = structuredClone(data);
    const foreign = input.contents.find(item => item.creatorKey !== input.creatorPaths[0].creatorKey)!;
    input.creatorPaths[0].stages[0].entries[0].contentKey = foreign.key;
    expect(() => validateCreatorPathSeed(input)).toThrow(/own private Content/);
  });
  it('produces deterministic Content-only path documents and preserves ordering', () => {
    const item = data.creatorPaths[0];
    const document = pathDocument(data, item);
    expect(document.schemaVersion).toBe(2);
    expect(document.stages.map(stage => stage.title)).toEqual(item.stages.map(stage => stage.title));
    expect(document.stages.flatMap(stage => stage.entries).every(entry => entry.kind === 'CONTENT' && !('courseId' in entry))).toBe(true);
    expect(seedUuid(`${data.datasetId}:content:${data.contents[0].key}`)).toBe(document.stages[0].entries[0].contentId);
  });
  it('rejects duplicate ownership keys and inconsistent path prices', () => {
    const input = structuredClone(data);
    input.contents[1].key = input.contents[0].key;
    expect(() => validateCreatorPathSeed(input)).toThrow(/duplicate key/);
    const wrongPrice = structuredClone(data);
    wrongPrice.creatorPaths[0].priceVnd += 1;
    expect(() => validateCreatorPathSeed(wrongPrice)).toThrow(/price/);
  });
  it('binds progress, reviews and Q&A to Content in the declared free Path', () => {
    expect(validateInteractions(interactions, data).priceVnd).toBe(0);
    const invalid = structuredClone(interactions);
    invalid.reviewContentKey = data.contents.find(content => content.creatorKey !== data.creatorPaths[0].creatorKey)!.key;
    expect(() => validateInteractions(invalid, data)).toThrow(/selected Path/);
  });
  it('uses only the current direct publication lifecycle', () => {
    expect(data.creatorPaths.filter(item => item.targetState === 'PUBLISHED')).toHaveLength(31);
    expect(data.creatorPaths.filter(item => item.targetState === 'DRAFT')).toHaveLength(14);
    expect(data.creatorPaths.filter(item => item.targetState === 'ARCHIVED')).toHaveLength(1);
    const invalid = structuredClone(data);
    invalid.creatorPaths[0].targetState = 'APPROVED';
    expect(() => validateCreatorPathSeed(invalid)).toThrow(/owner\/state/);
  });
  it('requires complete source captions with matching video provenance and checksum', () => {
    expect(validateTranscriptSeed(transcripts, data).size).toBe(12);
    const invalid = structuredClone(transcripts);
    invalid.transcripts[0].subtitleText += '\nChanged text';
    expect(() => validateTranscriptSeed(invalid, data)).toThrow(/captions changed/);
    const wrongVideo = structuredClone(transcripts);
    wrongVideo.transcripts[0].videoUrl = transcripts.transcripts[1].videoUrl;
    expect(() => validateTranscriptSeed(wrongVideo, data)).toThrow(/source video/);
  });
  it('compares source caption timestamps at their actual millisecond precision', () => {
    expect(sameCaptionSegments([{ start: 100.3, end: 102.00999999999999, text: 'caption' }], [{ start: 100.3, end: 102.01, text: 'caption' }])).toBe(true);
    expect(sameCaptionSegments([{ start: 100.3, end: 102.011, text: 'caption' }], [{ start: 100.3, end: 102.01, text: 'caption' }])).toBe(false);
  });
});
