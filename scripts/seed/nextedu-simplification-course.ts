export interface SingleVideoResourceInput {
  key: string;
  title: string;
  mediaAssetId: string;
}

export interface SingleVideoAuthoringSave {
  expectedRevision: number;
  authoringDraft: {
    promise: Record<string, unknown>;
    completionPolicy: Record<string, unknown>;
    creatorContent: Record<string, unknown> & {
      resources: Array<{ key: string; title: string; kind: 'FILE'; mediaAssetId: string }>;
    };
  };
}

const defaultTips = [
  'Check whether the server accepted the operation before sending it again.',
  'Honor Retry-After when the response provides it.',
  'Bound retries with backoff and jitter; retry non-idempotent requests only when their outcome is known or an idempotency key protects them.',
];

const defaultSources = [
  {
    title: 'MDN Web Docs: 429 Too Many Requests',
    uri: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/429',
    owner: 'MDN Web Docs',
    version: 'checked 2026-10-07',
    locator: 'Retry-After response header',
  },
  {
    title: 'RFC 6585, section 4: 429 Too Many Requests',
    uri: 'https://www.rfc-editor.org/rfc/rfc6585#section-4',
    owner: 'IETF',
    version: 'RFC 6585',
    locator: 'Section 4',
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Build a revision-guarded demo save, preserving supplied fields and filling missing demo tips/sources. */
export function buildSingleVideoAuthoringSave(
  course: { draftRevision?: unknown; authoringDraft?: unknown },
  input: { lessonId: string; resource: SingleVideoResourceInput },
): SingleVideoAuthoringSave {
  const draft = course.authoringDraft;
  const revision = course.draftRevision;
  if (!Number.isSafeInteger(revision) || (revision as number) < 0 || !isRecord(draft)
    || !isRecord(draft.promise) || !isRecord(draft.completionPolicy) || !isRecord(draft.creatorContent)) {
    throw new Error('Course does not contain a complete single-video authoring checkpoint.');
  }
  const creatorContent = draft.creatorContent;
  if (creatorContent.schemaVersion !== 1 || creatorContent.format !== 'SINGLE_VIDEO'
    || creatorContent.primaryLessonKey !== `lesson:${input.lessonId}`
    || !Array.isArray(creatorContent.tips) || !Array.isArray(creatorContent.sources)
    || !isRecord(creatorContent.support) || creatorContent.support.mode !== 'NONE') {
    throw new Error('Single-video metadata does not match the checkpoint lesson.');
  }
  if (!input.resource.key.trim() || !input.resource.title.trim() || !input.resource.mediaAssetId.trim()) {
    throw new Error('Single-video resource checkpoint is incomplete.');
  }

  return {
    expectedRevision: revision as number,
    authoringDraft: {
      promise: draft.promise,
      completionPolicy: draft.completionPolicy,
      creatorContent: {
        ...creatorContent,
        tips: creatorContent.tips.length > 0 ? creatorContent.tips : defaultTips,
        sources: creatorContent.sources.length > 0 ? creatorContent.sources : defaultSources,
        resources: [{ ...input.resource, kind: 'FILE' }],
      },
    },
  };
}
