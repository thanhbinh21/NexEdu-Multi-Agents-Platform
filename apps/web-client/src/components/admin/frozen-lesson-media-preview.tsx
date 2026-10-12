import {
  approvedFrozenTranscripts,
  approvedTranscriptSegments,
  protectedMediaUrl,
  safeExternalVideoUrl,
  type FrozenLessonMedia,
} from './frozen-lesson-preview';

export function FrozenLessonMediaPreview({ lesson }: { lesson: FrozenLessonMedia }) {
  const uploadUrl = lesson.videoSource === 'UPLOAD' && lesson.mediaAssetId
    ? protectedMediaUrl(lesson.mediaAssetId)
    : null;
  const externalUrl = lesson.videoSource === 'YOUTUBE' ? safeExternalVideoUrl(lesson.videoUrl) : null;
  const transcripts = approvedFrozenTranscripts(lesson);

  return (
    <div className="space-y-3">
      {uploadUrl ? (
        <video className="w-full rounded-lg bg-black" aria-label={lesson.title ? `Video: ${lesson.title}` : 'Video bài học'} controls preload="metadata" src={uploadUrl}>
          Trình duyệt không hỗ trợ phát video.
        </video>
      ) : externalUrl ? (
        <p>
          <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-4">
            Mở video nguồn trong tab mới
          </a>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Video nguồn không có sẵn trong bản gửi đóng băng.</p>
      )}

      {transcripts.length > 0 ? (
        <div className="space-y-3">
          <h5 className="font-semibold">Bản chép lời đã duyệt từ bản gửi</h5>
          {transcripts.map((transcript) => {
            const segments = approvedTranscriptSegments(transcript.segments);
            return (
              <section key={transcript.id} className="space-y-2 rounded-lg border border-border/70 p-3" lang={transcript.language}>
                <h6 className="text-xs font-semibold text-muted-foreground">Ngôn ngữ: {transcript.language}</h6>
                {segments.length > 0 ? (
                  <ol className="space-y-1">
                    {segments.map((segment, index) => (
                      <li key={`${segment.start}-${index}`} className="flex gap-3">
                        <time className="shrink-0 font-mono text-muted-foreground" dateTime={`PT${segment.start}S`}>
                          {Math.floor(segment.start / 60)}:{String(Math.floor(segment.start % 60)).padStart(2, '0')}
                        </time>
                        <span>{segment.text}</span>
                      </li>
                    ))}
                  </ol>
                ) : transcript.fullText ? (
                  <p className="whitespace-pre-wrap">{transcript.fullText}</p>
                ) : (
                  <p className="text-sm text-muted-foreground">Bản chép lời đã duyệt không có nội dung hiển thị.</p>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Bản gửi này không có phụ đề hoặc bản chép lời đã duyệt.</p>
      )}
    </div>
  );
}
