import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseSubtitleContent } from '../../services/catalog-service/src/modules/transcription/subtitle-content.ts';

// WebVTT timestamps have millisecond precision; JSONB may normalize JS float tails.
export function sameCaptionSegments(left, right) {
  const normalized = rows => rows.map(cue => ({ start: Math.round(cue.start * 1000), end: Math.round(cue.end * 1000), text: cue.text }));
  return Array.isArray(left) && Array.isArray(right) && JSON.stringify(normalized(left)) === JSON.stringify(normalized(right));
}

export function validateTranscriptSeed(input, data) {
  assert(input?.schemaVersion === 1 && input.contentDatasetId === data.datasetId && Array.isArray(input.transcripts), 'Unsupported transcript JSON.');
  const videos = data.contents.filter(content => content.format === 'VIDEO');
  assert(input.transcripts.length === videos.length && new Set(input.transcripts.map(row => row.contentKey)).size === videos.length, 'Each Video needs one declared source transcript.');
  return new Map(input.transcripts.map(row => {
    const content = videos.find(content => content.key === row.contentKey);
    assert(content && content.source.url === row.videoUrl, 'Transcript does not belong to this source video.');
    assert(row.sourceUrl.startsWith('https://ocw.mit.edu/') && row.provenance.pageUrl === content.provenance.pageUrl && row.provenance.licenseUrl === content.provenance.licenseUrl, 'Transcript provenance differs from the video.');
    assert(row.language === 'en' && row.format === 'WEBVTT' && /^WEBVTT\s/.test(row.subtitleText), 'Source caption language/format differs.');
    assert.equal(createHash('sha256').update(row.subtitleText).digest('hex'), row.sha256, 'Cached source captions changed.');
    const parsed = parseSubtitleContent(row.subtitleText);
    assert(parsed.fullText && parsed.segments.length > 0 && parsed.segments.every((cue, index) => cue.start >= 0 && cue.end > cue.start && cue.end <= content.durationSeconds && (index === 0 || cue.start >= parsed.segments[index - 1].end)), 'Captions must have ordered, nonoverlapping video timestamps.');
    return [row.contentKey, { ...row, ...parsed }];
  }));
}
