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
  ChevronDown,
  Target,
  FileCode,
} from 'lucide-react';
import type { RoadmapItemView } from '@lms/types';
import { Badge } from '@/components/ui/badge';
import { CodeCopyButton } from '@/components/shared/code-copy-button';
import { CreatorResourceList, type ReturnContext } from './creator-resource-list';
import { RoadmapQuestionBank } from './roadmap-question-bank';
import { RoadmapRichText } from './roadmap-rich-text';

const resourceKinds = {
  ARTICLE: 'Bài viết',
  VIDEO: 'Video',
  TUTORIAL: 'Hướng dẫn',
  DOCUMENTATION: 'Tài liệu',
  COURSE: 'Khóa học',
};

function formatResourceLevel(level: string): string {
  if (/^Direct technical reference\b/i.test(level)) return 'Tài liệu kỹ thuật gốc';
  return level;
}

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
      <section id="tang-1-cot-loi" className="flex flex-col gap-6 scroll-mt-24" aria-label="Tầng 1: Nội dung chính">
        {/* Section Header */}
        <div className="flex items-center gap-3 border-b border-border/70 pb-3.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-2xs">
            <BookOpen className="size-5" aria-hidden="true" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-primary">Tầng 1</span>
            <h2 className="text-xl font-extrabold tracking-tight text-foreground">Kiến thức cốt lõi</h2>
          </div>
        </div>

        {/* Scope description card */}
        <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.05] via-card to-background p-5 shadow-2xs">
          <div className="flex items-start gap-3">
            <Target className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <p className="text-sm sm:text-base leading-relaxed text-foreground/90 font-medium">
              {item.content.scope}
            </p>
          </div>
        </div>

        {/* Outcomes badges */}
        {item.content.outcomes.length > 0 && (
          <div className="rounded-2xl border border-border/80 bg-card/80 p-5 shadow-2xs">
            <h3 className="font-bold text-xs tracking-wider text-muted-foreground uppercase mb-3.5 flex items-center gap-2">
              <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
              <span>Năng lực đạt được sau chủ đề này</span>
            </h3>
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {item.content.outcomes.map((o) => (
                <li key={o.id} className="flex items-start gap-2.5 rounded-xl border border-border/50 bg-background/60 p-3 text-xs sm:text-sm text-foreground/90">
                  <CheckCircle2 className="size-4 text-emerald-500 mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="leading-relaxed font-medium">{o.description}</span>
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
              className="flex flex-col gap-3.5 rounded-2xl border border-border/80 bg-card/90 p-5 md:p-6 shadow-2xs transition-all duration-200 hover:border-primary/50 hover:ring-2 hover:ring-primary/10 hover:shadow-sm focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border/40 pb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold font-mono text-primary uppercase tracking-wider">
                  <Lightbulb className="size-3.5" aria-hidden="true" />
                  Khái niệm #{String(idx + 1).padStart(2, '0')}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold tracking-tight text-foreground">{idea.title}</h3>
              <RoadmapRichText text={idea.explanation} />
              {idea.sourceIds.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border/50 pt-3 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground/80">Đọc sâu:</span>
                  {idea.sourceIds.map(id => {
                    const source = sourcesById.get(id);
                    const url = source && safeRoadmapSourceUrl(source.url);
                    return source && (url ? (
                      <a
                        key={id}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-border/60 bg-background/80 px-2.5 py-1 font-medium text-primary hover:bg-primary/10 hover:border-primary/30 transition-colors underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary shadow-2xs"
                      >
                        <span>{source.title}</span>
                        <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                        <span className="sr-only"> (mở trong tab mới)</span>
                      </a>
                    ) : (
                      <span key={id} className="rounded-lg border border-border/40 bg-muted/40 px-2.5 py-1">{source.title}</span>
                    ));
                  })}
                </div>
              )}
            </article>
          ))}
        </div>

        {/* Practical Code Examples */}
        {!!item.content.examples?.length && (
          <div id="vi-du-minh-hoa" className="flex flex-col gap-4 pt-3 scroll-mt-24">
            <div className="flex items-center gap-2.5 text-foreground font-bold">
              <div className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Code2 className="size-4 shrink-0" aria-hidden="true" />
              </div>
              <h3 className="text-base sm:text-lg font-bold tracking-tight">Ví dụ minh họa & Thực hành</h3>
              <Badge variant="secondary" className="text-xs px-2 py-0.5 rounded-full font-mono font-bold">
                {item.content.examples.length}
              </Badge>
            </div>

            <div className="flex flex-col gap-4">
              {item.content.examples.map((example, index) => (
                <article
                  key={index}
                  className="flex min-w-0 flex-col gap-3.5 rounded-2xl border border-border/80 bg-card/90 p-5 md:p-6 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-border/40 pb-2.5">
                    <h4 className="font-bold text-sm sm:text-base text-foreground flex items-center gap-2">
                      <FileCode className="size-4 text-primary" aria-hidden="true" />
                      <span>{example.title}</span>
                    </h4>
                    {example.language && (
                      <Badge variant="outline" className="font-mono text-xs py-0.5 px-2.5 uppercase tracking-wider font-semibold bg-muted/50 border-border/80">
                        {example.language}
                      </Badge>
                    )}
                  </div>
                  <RoadmapRichText text={example.explanation} />
                  {(example.code || example.expectedResult) && <details className="rounded-xl border border-border/70 bg-background/60">
                    <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span>{example.code ? 'Mở lời giải' : 'Mở kết quả mong đợi'}</span>
                      {example.language && example.code && <Badge variant="outline" className="font-mono text-xs uppercase">{example.language}</Badge>}
                    </summary>
                    <div className="space-y-3 border-t border-border/60 p-3.5">
                      {example.code && <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-md">
                        <div className="flex items-center justify-between border-b border-slate-800/80 bg-slate-900/60 px-4 py-2 text-xs font-mono text-slate-400">
                          <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium"><Terminal className="size-3.5 text-slate-400" aria-hidden="true" />Lời giải</span>
                          <CodeCopyButton code={example.code} />
                        </div>
                        <pre tabIndex={0} aria-label={`Mã nguồn: ${example.title}`} className="max-w-full overflow-x-auto p-4 font-mono text-xs sm:text-[13px] leading-relaxed text-slate-100 selection:bg-primary/40 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary/50"><code>{example.code}</code></pre>
                      </div>}
                      {example.expectedResult && <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-3.5 text-xs sm:text-sm leading-relaxed text-emerald-950">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                        <div><strong className="mr-1 font-bold text-emerald-800">Kết quả mong đợi:</strong><RoadmapRichText text={example.expectedResult} /></div>
                      </div>}
                    </div>
                  </details>}
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* =========================================================================
          TẦNG 2: TÀI NGUYÊN HỌC TẬP (Free & Creator Resources)
         ========================================================================= */}
      <section id="tang-2-tai-lieu" className="flex flex-col gap-6 border-t border-border/70 pt-8 scroll-mt-24" aria-label="Tầng 2: Tài nguyên học tập">
        <div className="flex items-center gap-3 border-b border-border/70 pb-3.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-2xs">
            <Library className="size-5" aria-hidden="true" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-primary">Tầng 2</span>
            <h2 className="text-xl font-extrabold tracking-tight text-foreground">Tài liệu đọc thêm</h2>
          </div>
        </div>

        {/* Free curated direct resources */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm text-foreground">
              <FileText className="size-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Tài liệu nền tảng tuyển chọn</span>
            </div>
            <span className="text-xs font-semibold text-foreground/80 bg-muted/60 px-2.5 py-1 rounded-full">
              {free.length + readingSources.length} tài liệu
            </span>
          </div>

          {readingSources.length > 0 && (
            <ul className="flex flex-col gap-3">
              {readingSources.map(source => {
                const url = safeRoadmapSourceUrl(source.url);
                const reference = item.content.learningReferences?.find(ref => ref.sourceId === source.id);
                return (
                  <li key={source.id} className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-2xs transition-all hover:border-primary/40">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        {url ? (
                          <a href={url} target="_blank" rel="noopener noreferrer" className="font-bold text-sm sm:text-base text-primary underline underline-offset-4 hover:text-primary/80 transition-colors inline-flex items-center gap-1.5">
                            <span>{source.title}</span>
                            <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                            <span className="sr-only"> (mở trong tab mới)</span>
                          </a>
                        ) : (
                          <span className="font-bold text-sm sm:text-base text-foreground">{source.title}</span>
                        )}
                        {reference && <p className="mt-1.5 leading-relaxed text-sm text-foreground/90 font-medium">{reference.supports}</p>}
                        <p className="mt-2 text-xs text-muted-foreground">{source.publisher} · {source.language} · Đối chiếu ngày {source.accessedAt}</p>
                      </div>
                    </div>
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
                      className="flex flex-col gap-2.5 rounded-2xl border border-border/80 bg-card p-4 sm:p-5 transition-all hover:border-primary/40 hover:bg-muted/10 shadow-2xs"
                    >
                      <a
                        href={safeRoadmapSourceUrl(source.url) ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-start justify-between gap-2 font-bold text-sm sm:text-base text-primary underline-offset-4 hover:underline"
                      >
                        <span>{resource.title}</span>
                        <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="sr-only"> (mở trong tab mới)</span>
                      </a>

                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="text-xs py-0.5 px-2 bg-muted/40 font-semibold">
                          {resourceKinds[resource.kind]}
                        </Badge>
                        <Badge variant="outline" className="text-xs py-0.5 px-2 uppercase font-mono">
                          {resource.language}
                        </Badge>
                        <Badge variant="outline" className="text-xs py-0.5 px-2 font-normal text-muted-foreground">
                          {formatResourceLevel(resource.level)}
                        </Badge>
                      </div>

                      <p className="text-xs text-muted-foreground">
                        {source.publisher} · Kiểm tra ngày {source.accessedAt}
                      </p>

                      {supports && (
                        <div className="mt-1 border-t border-border/40 pt-2 text-xs sm:text-sm leading-relaxed text-foreground/80">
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
          <div className="pt-2">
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
      <section id="tang-3-on-tap" className="flex flex-col gap-6 border-t border-border/70 pt-8 scroll-mt-24" aria-label="Tầng 3: Kiểm tra kiến thức">
        <div className="flex items-center gap-3 border-b border-border/70 pb-3.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-2xs">
            <CheckSquare className="size-5" aria-hidden="true" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-primary">Tầng 3</span>
            <h2 className="text-xl font-extrabold tracking-tight text-foreground">Câu hỏi ôn tập & phỏng vấn</h2>
          </div>
        </div>

        {/* Self-check Review Questions */}
        {!!item.content.reviewQuestions?.length && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                <HelpCircle className="size-4 text-primary shrink-0" aria-hidden="true" />
                <h3>Tự suy nghĩ trước khi xem đáp án ({item.content.reviewQuestions.length})</h3>
              </div>
              <span className="text-xs font-semibold text-foreground/80 bg-muted/60 px-2.5 py-0.5 rounded-full">
                {item.content.reviewQuestions.length} câu hỏi
              </span>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Câu hỏi tự ôn tập, không chấm điểm và không xác nhận mastery hoặc hoàn thành Course.
            </p>
            <RoadmapQuestionBank
              key={item.content.reviewQuestions.map(question => question.id).join('|')}
              initialMode="all"
              questions={item.content.reviewQuestions.map(question => ({
                key: `${item.id}:${question.id}`,
                prompt: question.prompt,
                answer: question.answer,
                explanation: question.explanation,
                options: question.options,
              }))}
            />
          </div>
        )}

        {/* Suggested Practice */}
        {!!item.content.practice?.length && (
          <div className="flex flex-col gap-3.5 pt-3">
            <div className="flex items-center gap-2 text-foreground font-bold text-sm">
              <Sparkles className="size-4 text-primary shrink-0" aria-hidden="true" />
              <h3>Bài tập thực hành gợi ý</h3>
            </div>
            <div className="flex flex-col gap-3">
              {item.content.practice.map((p) => (
                <article key={p.id} className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs">
                  <h4 className="font-bold text-sm sm:text-base text-foreground flex items-center gap-2">
                    <Sparkles className="size-4 text-amber-500" aria-hidden="true" />
                    <span>{p.title}</span>
                  </h4>
                  <div className="mt-2.5 font-medium"><RoadmapRichText text={p.instructions} /></div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* Provenance & Scope */}
        <details className="group mt-2 rounded-2xl border border-border/60 bg-muted/20 p-4 transition-all">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors select-none">
            <span>Phạm vi & nguồn gốc biên soạn của chủ đề</span>
            <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="mt-3.5 flex flex-col gap-2.5 border-t border-border/40 pt-3 text-xs leading-relaxed text-muted-foreground">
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
