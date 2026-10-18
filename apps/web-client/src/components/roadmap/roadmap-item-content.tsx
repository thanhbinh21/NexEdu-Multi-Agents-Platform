import {
  ExternalLink,
  BookOpen,
  Code2,
  HelpCircle,
  CheckCircle2,
  FileText,
  Sparkles,
  Library,
  CheckSquare,
  Terminal,
  Lightbulb,
} from 'lucide-react';
import type { RoadmapItemView } from '@lms/types';
import { Badge } from '@/components/ui/badge';
import { CreatorResourceList, type ReturnContext } from './creator-resource-list';

const resourceKinds = {
  ARTICLE: 'Bài viết',
  VIDEO: 'Video',
  TUTORIAL: 'Hướng dẫn',
  DOCUMENTATION: 'Tài liệu',
  COURSE: 'Khóa học',
};

export function getCoreSources<T extends { id: string }>(sources: T[], sourceIds: string[]) {
  const coreSourceIds = new Set(sourceIds);
  return sources.filter((source) => coreSourceIds.has(source.id));
}

export function safeRoadmapSourceUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function KnowledgeText({ text }: { text: string }) {
  return text.split(/(`[^`\n]+`)/g).map((part, index) => part.startsWith('`') && part.endsWith('`')
    ? <code key={index} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em] text-foreground">{part.slice(1, -1)}</code>
    : part);
}

export interface RoadmapItemContentProps {
  view: RoadmapItemView;
  returnContext?: ReturnContext;
  isPersonalReader?: boolean;
  savedSelectionIds?: string[];
  onToggleSaveSelection?: (resourceId: string) => Promise<void> | void;
  savingSelectionId?: string | null;
}

export function RoadmapItemContent({
  view,
  returnContext,
  isPersonalReader,
  savedSelectionIds,
  onToggleSaveSelection,
  savingSelectionId,
}: RoadmapItemContentProps) {
  const { item, resources, sources, resourceMappings } = view;
  const free = resources.filter((r) => r.access === 'FREE' && r.origin !== 'CREATOR');
  const creatorResources = resources.filter((r) => r.origin === 'CREATOR' || Boolean(r.courseSlug));
  const coreSources = getCoreSources(sources, item.content.sourceIds);
  const readingSources = coreSources.filter(source => !free.some(resource => resource.sourceId === source.id));
  const sourcesById = new Map(sources.map(source => [source.id, source]));

  return (
    <div className="flex min-w-0 flex-col gap-10 break-words text-foreground">
      {/* =========================================================================
          TẦNG 1: NỘI DUNG CHÍNH (Core Knowledge & Examples)
         ========================================================================= */}
      <section className="flex flex-col gap-6" aria-label="Tầng 1: Nội dung chính">
        <div className="flex items-center gap-2 border-b border-border/70 pb-3">
          <div className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <BookOpen className="size-4" aria-hidden="true" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-primary">Tầng 1</span>
            <h2 className="text-lg font-bold tracking-tight text-foreground">Kiến thức cốt lõi</h2>
          </div>
        </div>

        {/* Scope description */}
        <p className="text-sm leading-relaxed text-foreground font-medium bg-primary/[0.04] p-4 rounded-2xl border border-primary/20 shadow-2xs">
          {item.content.scope}
        </p>

        {/* Outcomes badges */}
        {item.content.outcomes.length > 0 && (
          <div className="rounded-2xl border border-border/80 bg-card/70 p-4 shadow-2xs md:p-5">
            <h3 className="font-bold text-xs tracking-tight text-foreground uppercase mb-3 flex items-center gap-2 text-muted-foreground">
              <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
              <span>Năng lực đạt được sau chủ đề này</span>
            </h3>
            <ul className="space-y-2.5 pl-1 leading-relaxed text-sm">
              {item.content.outcomes.map((o) => (
                <li key={o.id} className="flex items-start gap-2.5 text-foreground/90">
                  <span className="size-1.5 rounded-full bg-primary mt-2 shrink-0" aria-hidden="true" />
                  <span>{o.description}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Core Ideas Articles */}
        <div className="flex flex-col gap-5 pt-1">
          {item.content.coreIdeas.map((idea, idx) => (
            <article
              key={idea.id}
              className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card/90 p-5 shadow-2xs border-l-4 border-l-primary"
            >
              <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
                <span className="flex items-center gap-1 font-semibold text-primary">
                  <Lightbulb className="size-3.5" aria-hidden="true" />
                  Khái niệm #{String(idx + 1).padStart(2, '0')}
                </span>
              </div>
              <h3 className="text-base font-bold tracking-tight text-foreground">{idea.title}</h3>
              <p className="whitespace-pre-line text-sm leading-7 text-foreground/90 font-normal">
                <KnowledgeText text={idea.explanation} />
              </p>
              {idea.sourceIds.length > 0 && (
                <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-2 border-t border-border/50 pt-3 text-xs text-muted-foreground">
                  <span className="font-medium">Đọc sâu:</span>
                  {idea.sourceIds.map(id => {
                    const source = sourcesById.get(id);
                    const url = source && safeRoadmapSourceUrl(source.url);
                    return source && (url ? (
                      <a key={id} href={url} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                        {source.title}<span className="sr-only"> (mở trong tab mới)</span>
                      </a>
                    ) : <span key={id}>{source.title}</span>);
                  })}
                </div>
              )}
            </article>
          ))}
        </div>

        {/* Practical Code Examples */}
        {!!item.content.examples?.length && (
          <div className="flex flex-col gap-5 pt-2">
            <div className="flex items-center gap-2 text-foreground font-bold">
              <Code2 className="size-4 text-primary shrink-0" aria-hidden="true" />
              <h3 className="text-base font-bold tracking-tight">Ví dụ minh họa & Thực hành</h3>
            </div>
            <div className="flex flex-col gap-4">
              {item.content.examples.map((example, index) => (
                <article
                  key={index}
                  className="flex min-w-0 flex-col gap-3.5 rounded-2xl border border-border/80 bg-card/90 p-5 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-sm text-foreground">{example.title}</h4>
                    {example.language && (
                      <Badge variant="outline" className="font-mono text-[11px] py-0 px-2 uppercase bg-muted/40">
                        {example.language}
                      </Badge>
                    )}
                  </div>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90"><KnowledgeText text={example.explanation} /></p>
                  {example.code && (
                    <div className="relative rounded-xl border border-slate-800 bg-slate-950 p-4 shadow-inner">
                      <div className="mb-2 flex items-center justify-between border-b border-slate-800/80 pb-2 text-[11px] font-mono text-slate-400">
                        <span className="flex items-center gap-1.5">
                          <Terminal className="size-3.5 text-slate-400" aria-hidden="true" />
                          <span>Code snippet</span>
                        </span>
                      </div>
                      <pre
                        tabIndex={0}
                        aria-label={`Code snippet: ${example.title}`}
                        className="max-w-full overflow-x-auto font-mono text-xs leading-relaxed text-slate-100 selection:bg-primary/30 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary/50"
                      >
                        <code>{example.code}</code>
                      </pre>
                    </div>
                  )}
                  {example.expectedResult && (
                    <div className="rounded-xl bg-emerald-500/[0.06] p-3 text-xs leading-relaxed border border-emerald-500/20 text-emerald-950">
                      <span className="font-bold text-emerald-800 mr-1.5">✓ Kết quả mong đợi:</span>
                      <span className="text-foreground/90">{example.expectedResult}</span>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* =========================================================================
          TẦNG 2: TÀI NGUYÊN HỌC TẬP (Free & Creator Resources)
         ========================================================================= */}
      <section className="flex flex-col gap-6 border-t border-border/70 pt-8" aria-label="Tầng 2: Tài nguyên học tập">
        <div className="flex items-center gap-2 border-b border-border/70 pb-3">
          <div className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Library className="size-4" aria-hidden="true" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-primary">Tầng 2</span>
            <h2 className="text-lg font-bold tracking-tight text-foreground">Tài liệu đọc thêm</h2>
          </div>
        </div>

        {/* Free curated direct resources */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm text-foreground">
              <FileText className="size-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Tài liệu nền tảng tuyển chọn</span>
            </div>
            <span className="text-xs text-muted-foreground">{free.length + readingSources.length} tài liệu</span>
          </div>

          {readingSources.length > 0 && (
            <ul className="flex flex-col gap-4">
              {readingSources.map(source => {
                const url = safeRoadmapSourceUrl(source.url);
                const reference = item.content.learningReferences?.find(ref => ref.sourceId === source.id);
                return (
                  <li key={source.id} className="border-b border-border/50 pb-4 text-sm">
                    {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-4">{source.title}<span className="sr-only"> (mở trong tab mới)</span></a> : <span>{source.title}</span>}
                    {reference && <p className="mt-1 leading-relaxed text-foreground/90">{reference.supports}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">{source.publisher} · {source.language} · Đối chiếu ngày {source.accessedAt}</p>
                  </li>
                );
              })}
            </ul>
          )}
          {free.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {free.map((resource) => {
                const source = sources.find((s) => s.id === resource.sourceId);
                const mapping = resourceMappings.find((m) => m.resourceId === resource.id);
                const reference = item.content.learningReferences?.find(ref => ref.sourceId === resource.sourceId);
                const supports = reference?.supports ?? mapping?.supports;
                return (
                  source && (
                    <li
                      key={resource.id}
                      className="flex flex-col gap-2.5 rounded-2xl border border-border/80 bg-card p-4 transition-all hover:border-primary/40 hover:bg-muted/20 shadow-2xs"
                    >
                      <a
                        href={safeRoadmapSourceUrl(source.url) ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-start justify-between gap-2 font-bold text-sm text-primary underline-offset-4 hover:underline"
                      >
                        <span>{resource.title}</span>
                        <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="sr-only"> (mở trong tab mới)</span>
                      </a>

                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="text-[10px] py-0">
                          {resourceKinds[resource.kind]}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] py-0">
                          {resource.language}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] py-0">
                          {resource.level}
                        </Badge>
                      </div>

                      <p className="text-xs text-muted-foreground">
                        {source.publisher} · Kiểm tra ngày {source.accessedAt}
                      </p>

                      {supports && (
                        <div className="mt-1 border-t border-border/40 pt-2 text-xs leading-relaxed text-foreground/80">
                          <p className="font-medium text-foreground">{supports}</p>
                        </div>
                      )}
                    </li>
                  )
                );
              })}
            </ul>
          ) : readingSources.length === 0 ? (
            <p className="text-xs text-muted-foreground rounded-xl bg-muted/30 p-3.5 border border-border/50">
              Chưa có tài liệu đọc thêm được tuyển chọn cho chủ đề này.
            </p>
          ) : null}
        </div>

        {/* Reusable Creator Resources (Free & Premium) */}
        {creatorResources.length > 0 && (
          <div className="flex flex-col gap-3 pt-2">
            <div className="flex items-center gap-2 font-bold text-sm text-foreground">
              <Sparkles className="size-4 text-purple-600 shrink-0" aria-hidden="true" />
              <span>Khóa học & Tài nguyên từ Creator / Chuyên gia</span>
            </div>
            <CreatorResourceList
              resources={creatorResources}
              mappings={resourceMappings}
              sources={sources}
              outcomes={item.content.outcomes}
              returnContext={returnContext}
              isPersonalReader={isPersonalReader}
              savedSelectionIds={savedSelectionIds}
              onToggleSaveSelection={onToggleSaveSelection}
              savingSelectionId={savingSelectionId}
            />
          </div>
        )}
      </section>

      {/* =========================================================================
          TẦNG 3: KIỂM TRA KIẾN THỨC & THỰC HÀNH (Review & Practice)
         ========================================================================= */}
      <section className="flex flex-col gap-6 border-t border-border/70 pt-8" aria-label="Tầng 3: Kiểm tra kiến thức">
        <div className="flex items-center gap-2 border-b border-border/70 pb-3">
          <div className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <CheckSquare className="size-4" aria-hidden="true" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-primary">Tầng 3</span>
            <h2 className="text-lg font-bold tracking-tight text-foreground">Câu hỏi ôn tập & phỏng vấn</h2>
          </div>
        </div>

        {/* Self-check Review Questions */}
        {!!item.content.reviewQuestions?.length && (
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center gap-2 text-foreground font-bold text-sm">
              <HelpCircle className="size-4 text-primary shrink-0" aria-hidden="true" />
              <h3>Tự suy nghĩ trước khi xem đáp án ({item.content.reviewQuestions.length})</h3>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">Câu hỏi tự ôn tập, không chấm điểm và không xác nhận mastery hoặc hoàn thành Course.</p>
            <div className="flex flex-col gap-3">
              {item.content.reviewQuestions.map((question) => (
                <details
                  key={question.id}
                  className="group rounded-2xl border border-border/80 bg-card p-4 transition-all hover:border-primary/40 shadow-2xs"
                >
                  <summary className="cursor-pointer font-semibold text-sm text-foreground flex items-center justify-between select-none">
                    <span><KnowledgeText text={question.prompt} /></span>
                    <span className="text-xs text-primary font-medium group-open:hidden shrink-0 ml-2">
                      Xem đáp án →
                    </span>
                  </summary>
                  <div className="mt-3.5 flex flex-col gap-2 rounded-xl bg-muted/40 p-3.5 text-sm leading-relaxed border border-border/40">
                    <p className="whitespace-pre-line text-foreground"><KnowledgeText text={question.answer} /></p>
                    <p className="text-xs text-muted-foreground leading-relaxed"><KnowledgeText text={question.explanation} /></p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        )}

        {/* Suggested Practice */}
        {!!item.content.practice?.length && (
          <div className="flex flex-col gap-3.5 pt-2">
            <div className="flex items-center gap-2 text-foreground font-bold text-sm">
              <Sparkles className="size-4 text-primary shrink-0" aria-hidden="true" />
              <h3>Bài tập thực hành gợi ý</h3>
            </div>
            <div className="flex flex-col gap-3">
              {item.content.practice.map((p) => (
                <article key={p.id} className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs">
                  <h4 className="font-bold text-sm text-foreground">{p.title}</h4>
                  <p className="mt-2 whitespace-pre-line text-sm leading-7 text-foreground/90">{p.instructions}</p>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* Provenance & Scope */}
        <details className="mt-2 rounded-2xl border border-border/60 bg-muted/20 p-4">
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors select-none">
            Phạm vi & nguồn gốc biên soạn của chủ đề
          </summary>
          <div className="mt-3 flex flex-col gap-2.5 text-xs leading-relaxed text-muted-foreground">
            <p>
              <strong className="text-foreground">Trong phạm vi:</strong> {item.content.inScope.join('; ')}
            </p>
            {item.content.outOfScope.length > 0 && (
              <p>
                <strong className="text-foreground">Ngoài phạm vi:</strong> {item.content.outOfScope.join('; ')}
              </p>
            )}
            <p className="pt-2 border-t border-border/40">
              {item.provenance.derivation === 'BOOTSTRAP_PARAPHRASE'
                ? 'Nội dung tiếng Việt được tóm lược từ nguồn tham khảo, do NexEdu biên soạn & chuẩn hóa.'
                : 'Nội dung do NexEdu biên soạn.'}
            </p>
            <ul className="flex flex-col gap-1.5 pt-1">
              {coreSources.map((s) => (
                <li key={s.id}>
                  {safeRoadmapSourceUrl(s.url) ? (
                    <a
                      href={safeRoadmapSourceUrl(s.url)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary underline underline-offset-2"
                    >
                      {s.title}
                      <span className="sr-only"> (mở trong tab mới)</span>
                    </a>
                  ) : (
                    <span className="font-medium text-foreground">{s.title}</span>
                  )}{' '}
                  ({s.publisher})
                </li>
              ))}
            </ul>
          </div>
        </details>
      </section>
    </div>
  );
}
