import type { RoadmapDataset } from '@lms/types';

interface OutcomePreview {
  id: string;
  description?: string;
}

interface CoreIdeaPreview {
  id: string;
  title?: string;
  explanation?: string;
  sourceIds?: string[];
}

interface RequirementPreview {
  id: string;
  topic?: string;
  status?: string;
}

interface ExamplePreview {
  title: string;
  explanation?: string;
  code?: string;
  language?: string;
  expectedResult?: string;
}

interface PracticePreview {
  id: string;
  title: string;
  instructions?: string;
}

interface ReviewQuestionPreview {
  id: string;
  prompt: string;
  options?: string[];
}

interface RowValue {
  id?: string;
  title?: string;
  summary?: string;
  description?: string;
  supports?: string;
  useBasis?: string;
  url?: string;
  content?: {
    scope?: string;
    outcomes?: OutcomePreview[];
    coreIdeas?: CoreIdeaPreview[];
    examples?: ExamplePreview[];
    practice?: PracticePreview[];
    reviewQuestions?: ReviewQuestionPreview[];
  };
  placements?: Array<{
    id: string;
    itemId: string;
    order: number;
    importance?: string;
    branchId?: string;
  }>;
  coverageManifest?: {
    requirements?: RequirementPreview[];
  };
}

export function RoadmapEditorPreview({ collection, row, dataset }: { collection: string; row: object; dataset: RoadmapDataset }) {
  const value = row as RowValue;
  return (
    <aside aria-label="Bản xem trước" className="min-w-0 space-y-3 border-t pt-4 lg:border-t-0 lg:border-l lg:pl-5">
      <h3 className="font-semibold">Bản xem trước</h3>
      <h4 className="font-semibold">{value.title ?? value.id}</h4>
      <p className="text-sm text-muted-foreground">{value.summary ?? value.description ?? value.supports ?? value.useBasis}</p>
      {collection === 'items' && value.content && (
        <>
          <p className="text-sm">{value.content.scope}</p>
          {value.content.outcomes?.map((o) => (
            <p key={o.id} className="text-sm">• {o.description}</p>
          ))}
          {value.content.coreIdeas?.map((i) => (
            <section key={i.id} className="space-y-2 border-t pt-3">
              <h5 className="font-medium">{i.title}</h5>
              <p className="whitespace-pre-line text-sm">{i.explanation}</p>
              <p className="text-xs text-muted-foreground">
                {i.sourceIds?.map((id: string) => dataset.sources.find((s) => s.id === id)?.title ?? id).join('; ')}
              </p>
            </section>
          ))}
          {!!value.content.examples?.length && (
            <section className="space-y-2 border-t pt-3">
              <h5 className="font-medium">Ví dụ ({value.content.examples.length})</h5>
              {value.content.examples.map((ex, idx) => (
                <div key={idx} className="rounded-lg border border-border/60 bg-muted/20 p-2.5 text-xs space-y-1">
                  <p className="font-semibold">{ex.title}{ex.language ? ` (${ex.language})` : ''}</p>
                  {ex.explanation && <p className="text-muted-foreground">{ex.explanation}</p>}
                  {ex.expectedResult && <p className="text-emerald-800">Kết quả: {ex.expectedResult}</p>}
                </div>
              ))}
            </section>
          )}
          {!!value.content.practice?.length && (
            <section className="space-y-2 border-t pt-3">
              <h5 className="font-medium">Thực hành ({value.content.practice.length})</h5>
              {value.content.practice.map((p) => (
                <div key={p.id} className="rounded-lg border border-border/60 bg-muted/20 p-2.5 text-xs space-y-1">
                  <p className="font-semibold">{p.title}</p>
                  {p.instructions && <p className="text-muted-foreground">{p.instructions}</p>}
                </div>
              ))}
            </section>
          )}
          {!!value.content.reviewQuestions?.length && (
            <section className="space-y-1 border-t pt-3 text-xs">
              <h5 className="font-medium text-sm">Câu hỏi ôn tập ({value.content.reviewQuestions.length})</h5>
              <p className="text-muted-foreground">
                {value.content.reviewQuestions.filter((q) => q.options?.length).length} trắc nghiệm ·{' '}
                {value.content.reviewQuestions.filter((q) => !q.options?.length).length} tự luận
              </p>
            </section>
          )}
        </>
      )}
      {collection === 'roadmaps' && value.placements && (
        <>
          {[...value.placements]
            .sort((a, b) => a.order - b.order)
            .map((p) => (
              <p key={p.id} className="text-sm">
                {p.order + 1}. {dataset.items.find((i) => i.id === p.itemId)?.title ?? p.itemId} · {p.importance}
                {p.branchId ? ` · ${p.branchId}` : ''}
              </p>
            ))}
          {value.coverageManifest?.requirements?.map((r) => (
            <p key={r.id} className="text-xs">
              {r.topic} · {r.status}
            </p>
          ))}
        </>
      )}
      {value.url && <p className="break-all text-sm">{value.url}</p>}
    </aside>
  );
}
