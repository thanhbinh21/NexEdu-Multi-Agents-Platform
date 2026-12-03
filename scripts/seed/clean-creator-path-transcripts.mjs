import assert from 'node:assert/strict';
import { contentId, lessonId, seedUuid } from './clean-creator-path-data.mjs';
import { sameCaptionSegments } from './clean-creator-transcript-data.mjs';

export async function ensureVideoTranscripts({ catalog, data, contents, transcripts, tokens, api }) {
  let reused = 0, imported = 0;
  for (const content of contents.filter(content => content.format === 'VIDEO')) {
    const source = transcripts.get(content.key), id = lessonId(data, content.key), courseId = contentId(data, content.key);
    const token = tokens.get(content.creatorKey);
    const transcriptId = `subtitle-${id}`;
    let row = await catalog.lessonTranscript.findUnique({ where: { id: transcriptId } });
    if (!row) {
      const course = await catalog.course.findUniqueOrThrow({ where: { id: courseId }, select: { draftRevision: true } });
      row = await api(token, `/course/api/lessons/${id}/transcript/subtitle`, 'POST', {
        commandId: seedUuid(`${data.datasetId}:subtitle:${content.key}:${source.sha256}`), expectedRevision: course.draftRevision,
        language: source.language, fileName: new URL(source.sourceUrl).pathname.split('/').pop(), subtitleText: source.subtitleText,
      });
      imported++;
    } else reused++;
    assert(row.lessonId === id && row.lessonVersionId === null && row.sourceType === 'SUBTITLE_UPLOAD' && row.status === 'READY' && row.language === source.language && row.fullText === source.fullText, 'Existing transcript differs from source JSON; retained.');
    assert(sameCaptionSegments(row.segments, source.segments), 'Existing transcript timestamps differ; retained.');
    if (row.reviewStatus !== 'APPROVED') {
      assert(row.reviewStatus === 'PENDING', 'Existing transcript review differs; retained.');
      const course = await catalog.course.findUniqueOrThrow({ where: { id: courseId }, select: { draftRevision: true } });
      await api(token, `/course/api/creator/courses/${courseId}/lessons/${id}/transcription/transcripts/${transcriptId}/review`, 'POST', {
        commandId: seedUuid(`${data.datasetId}:subtitle-review:${content.key}:${source.sha256}`), expectedRevision: course.draftRevision, decision: 'APPROVED',
      });
    }
    const lesson = await catalog.lesson.findUniqueOrThrow({ where: { id }, select: { transcriptSelections: true } });
    assert(lesson.transcriptSelections?.[source.language] === transcriptId, 'Selected transcript differs; retained.');
  }
  if (imported || reused) console.log(JSON.stringify({ videoTranscriptsImported: imported, videoTranscriptsReused: reused, source: 'SUBTITLE_UPLOAD', language: 'en' }));
}
