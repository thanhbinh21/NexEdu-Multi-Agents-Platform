'use server';
import type { CreatorTranscriptList, CreatorTranscriptSegment, CreatorTranscriptionCapability, CreatorTranscriptionJob } from '@lms/types';
import { callApi } from '@/lib/server/api-client';
const base = (courseId: string, lessonId: string) => `/course/api/creator/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/transcription`;
export async function getTranscriptionCapability(courseId: string, lessonId: string) {
  return callApi<CreatorTranscriptionCapability>(`${base(courseId, lessonId)}/capability`, { method: 'GET' }, true);
}
export async function listCreatorTranscripts(courseId: string, lessonId: string) {
  return callApi<CreatorTranscriptList>(`${base(courseId, lessonId)}/transcripts`, { method: 'GET' }, true);
}
export async function createTranscriptionJob(courseId: string, lessonId: string, input: {
  commandId: string; expectedRevision: number; language: 'vi' | 'en' | 'auto'; targetLanguage?: 'vi' | 'en'; providerConsent: true;
}) {
  return callApi<{ jobId: string; revision: number; replayed: boolean }>(`${base(courseId, lessonId)}/jobs`, { method: 'POST', body: JSON.stringify(input) }, true);
}
export async function getTranscriptionJob(courseId: string, lessonId: string, jobId: string) {
  return callApi<CreatorTranscriptionJob>(`${base(courseId, lessonId)}/jobs/${encodeURIComponent(jobId)}`, { method: 'GET' }, true);
}
export async function mutateCreatorTranscript(courseId: string, lessonId: string, id: string, operation: 'save' | 'select' | 'review', input: {
  commandId: string; expectedRevision: number; segments?: CreatorTranscriptSegment[]; decision?: 'APPROVED' | 'REJECTED';
}) {
  return callApi<{ transcriptId: string; revision: number; replayed: boolean }>(`${base(courseId, lessonId)}/transcripts/${encodeURIComponent(id)}/${operation}`,
    { method: 'POST', body: JSON.stringify(input) }, true);
}
