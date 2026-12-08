export interface CreatorTranscriptSegment { start: number; end: number; text: string }
export interface CreatorTranscriptArtifact {
  contentKind?: 'VERBATIM_TRANSCRIPT' | 'TRANSLATED_TRANSCRIPT' | string;
  sourceLanguage?: string | null;
  id: string; language: string; sourceType: string; provider: string | null; model: string | null;
  status: string; reviewStatus: string; fullText: string | null; segments: CreatorTranscriptSegment[];
  durationSec: number | null; parentTranscriptId: string | null; mediaAssetId: string | null;
  selected: boolean; stale: boolean; createdAt: string;
}
export interface CreatorTranscriptionJob {
  id: string; status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'STALE';
  phase: string; errorCode: string | null; transcriptId: string | null; createdAt: string;
}
export interface CreatorTranscriptionCapability {
  enabled: boolean; mode: string; provider: string; model: string; message: string; unqualifiedTest: boolean;
  maxDurationSec: number; actorDailySeconds: number; projectDailySeconds: number;
}
export interface CreatorTranscriptList {
  revision: number; transcripts: CreatorTranscriptArtifact[]; job: CreatorTranscriptionJob | null;
}
