import type { CreatorLearningPathDocument, CreatorLearningPathEntry } from '@lms/types';

export interface CreatorContentChoice {
  id: string;
  title: string;
}

export function createCreatorPathDocument(content: CreatorContentChoice, createId: () => string = () => crypto.randomUUID()): CreatorLearningPathDocument {
  const id = createId();
  return {
    schemaVersion: 2,
    pricingModel: 'PATH_FIXED',
    priceVnd: 0,
    learningMode: 'FREE',
    title: `Lộ trình · ${content.title}`.slice(0, 150),
    description: '',
    goal: '',
    targetAudience: '',
    prerequisites: [],
    estimatedHours: null,
    stages: [{
      id,
      title: 'Bắt đầu',
      entries: [{ id: `${id}-entry`, kind: 'CONTENT', contentId: content.id, context: 'Bắt đầu với nội dung này.' }],
    }],
  };
}

export function attachCreatorContent(
  document: CreatorLearningPathDocument,
  content: CreatorContentChoice,
  createId: () => string = () => crypto.randomUUID(),
): CreatorLearningPathDocument {
  if (document.stages.some((stage) => stage.entries.some((entry) => entry.kind === 'CONTENT' && entry.contentId === content.id))) return document;
  const entry: CreatorLearningPathEntry = {
    id: `${createId()}-entry`, kind: 'CONTENT', contentId: content.id, context: 'Bắt đầu với nội dung này.',
  };
  if (!document.stages.length) {
    return { ...document, stages: [{ id: createId(), title: 'Bắt đầu', entries: [entry] }] };
  }
  return {
    ...document,
    stages: document.stages.map((stage, index) => index === 0 ? { ...stage, entries: [...stage.entries, entry] } : stage),
  };
}
