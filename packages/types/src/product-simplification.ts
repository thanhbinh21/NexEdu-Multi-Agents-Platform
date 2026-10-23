/** Additive product contracts. Null/absent values dispatch to historical policies. */
export type LearningMode = 'KNOWLEDGE' | 'INTERVIEW';

export interface CatalogSelectionInput {
  catalogVersionId: string;
  mode: LearningMode;
  topicKey?: string;
  roleKey?: string;
  focus?: string;
  focusModuleKey?: string;
}

export interface CatalogSelectionMetadata {
  mode: LearningMode;
  topicKey?: string;
  roleKey?: string;
}

export interface CatalogSelectionSnapshot extends CatalogSelectionInput {
  schemaVersion: 1;
  catalogKey: string;
  catalogVersion: number;
  title: string;
  compositionHash: string;
  status?: 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN';
  notice?: string | null;
  modules: Array<{
    key: string;
    title: string;
    order: number;
    prerequisites: string[];
    references: Array<{ packVersionId: string; unitId: string; unitKey: string }>;
    canStart: boolean;
  }>;
}

export interface ContentSourceReference {
  title: string;
  uri: string;
  owner?: string;
  version?: string;
  locator?: string;
  accessedAt?: string;
}

export interface StudyGuide {
  schemaVersion: 1;
  coreIdeas: string[];
  deepStudyPrompts: string[];
  quizCountReason?: string;
}

export interface CreatorResource {
  key: string;
  title: string;
  kind: 'FILE' | 'CODE' | 'LINK';
  description?: string;
  uri?: string;
  mediaAssetId?: string;
}

export interface CreatorContentSnapshot {
  schemaVersion: 1;
  format: 'SINGLE_VIDEO';
  primaryLessonKey: string;
  tips: string[];
  resources: CreatorResource[];
  sources: ContentSourceReference[];
  support: { mode: 'NONE' | 'INCLUDED'; types?: Array<'QA_QUESTION'>; termsSummary?: string };
}

/** Sanitized exact-version metadata; it does not grant access to resource bodies. */
export interface CreatorResourceManifest {
  courseId: string;
  slug: string;
  title: string;
  courseVersionId: string;
  versionNumber: number;
  publicationStatus: 'PUBLISHED' | 'RETIRED';
  saleStatus: 'OPEN' | 'STOPPED';
  servingStatus: 'AVAILABLE' | 'UNAVAILABLE';
  discoveryStatus: 'VISIBLE' | 'REMOVED';
  price: number;
  access: 'FREE' | 'ENROLLMENT_REQUIRED';
  newSelectable: boolean;
  retainedDeliverable: boolean;
  selectionReason: string | null;
  resources: Array<{
    resourceKey: string;
    kind: CreatorResource['kind'];
    title: string;
    summary: string | null;
  }>;
}

export function isSingleVideoContent(value: unknown): value is CreatorContentSnapshot {
  if (!value || typeof value !== 'object') return false;
  const content = value as Partial<CreatorContentSnapshot>;
  return content.schemaVersion === 1 && content.format === 'SINGLE_VIDEO'
    && typeof content.primaryLessonKey === 'string' && content.primaryLessonKey.length > 0
    && Array.isArray(content.tips) && Array.isArray(content.resources) && Array.isArray(content.sources)
    && (content.support?.mode === 'NONE' || content.support?.mode === 'INCLUDED');
}

/** Explicit malformed metadata fails closed; only absent metadata is legacy. */
export function creatorAllowsDedicatedQa(value: unknown, supportPromise?: unknown): boolean {
  const contentPolicy = value === null || value === undefined
    ? undefined
    : isSingleVideoContent(value)
      ? value.support.mode === 'INCLUDED'
        && Array.isArray(value.support.types) && value.support.types.includes('QA_QUESTION')
        && typeof value.support.termsSummary === 'string' && value.support.termsSummary.trim().length > 0
      : false;
  const promisePolicy = supportPromise === null || supportPromise === undefined
    ? undefined
    : Boolean(supportPromise && typeof supportPromise === 'object' && !Array.isArray(supportPromise)
      && (supportPromise as { hasDirectSupport?: unknown }).hasDirectSupport === true
      && Array.isArray((supportPromise as { supportedTypes?: unknown }).supportedTypes)
      && (supportPromise as { supportedTypes: unknown[] }).supportedTypes.includes('QA_QUESTION'));

  if (contentPolicy !== undefined && promisePolicy !== undefined) {
    return contentPolicy && promisePolicy;
  }
  return contentPolicy ?? promisePolicy ?? true;
}

export function isCertificateEligible(policy: { schemaVersion?: number; certificateEligible?: boolean }): boolean {
  const version = policy.schemaVersion ?? 1;
  return version === 1 ? policy.certificateEligible !== false : version === 2 && policy.certificateEligible === true;
}
