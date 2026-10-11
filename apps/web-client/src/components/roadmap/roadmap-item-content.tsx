import Link from 'next/link';
import { ExternalLink, BookOpen, Code2, HelpCircle, CheckCircle2, FileText, Sparkles, Layers } from 'lucide-react';
import type { RoadmapItemView } from '@lms/types';
import { Badge } from '@/components/ui/badge';

const resourceKinds = {
  ARTICLE: 'Bài viết',
  VIDEO: 'Video',
  TUTORIAL: 'Hướng dẫn',
  DOCUMENTATION: 'Tài liệu',
  COURSE: 'Khóa học',
};

export function RoadmapItemContent({ view }: { view: RoadmapItemView }) {
  const { item, resources, sources, resourceMappings } = view;
  const free = resources.filter(r => r.access === 'FREE');
  const premium = resources.filter(r => r.access === 'PREMIUM' && r.courseSlug);

  return (
    <div className="flex min-w-0 flex-col gap-10 break-words text-foreground">
      {/* 1. Core Learning Content */}
      <section className="flex flex-col gap-6" aria-label="Nội dung cốt lõi">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2 text-primary font-bold">
            <BookOpen className="size-5 shrink-0" aria-hidden="true" />
            <h2 className="text-h2 font-bold tracking-tight text-foreground">Nội dung cốt lõi</h2>
          </div>
          <p className="text-base leading-relaxed text-foreground/90 font-medium bg-primary/[0.04] p-4 rounded-xl border border-primary/20">
            {item.content.scope}
          </p>
        </div>

        {/* Outcomes */}
        <div className="rounded-xl border border-border/80 bg-card/60 p-4 md:p-5">
          <h3 className="font-bold text-sm tracking-tight text-foreground mb-3 flex items-center gap-2">
            <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
            Sau chủ đề này, bạn có thể
          </h3>
          <ul className="space-y-2.5 pl-1 leading-relaxed text-sm">
            {item.content.outcomes.map(o => (
              <li key={o.id} className="flex items-start gap-2.5 text-foreground/90">
                <span className="size-1.5 rounded-full bg-primary mt-2 shrink-0" aria-hidden="true" />
                <span>{o.description}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Core Ideas */}
        <div className="flex flex-col gap-5 pt-2">
          {item.content.coreIdeas.map((idea, idx) => (
            <article
              key={idea.id}
              className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card/90 p-5 shadow-2xs border-l-4 border-l-primary/70"
            >
              <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
                <span className="font-semibold text-primary">Ý niệm #{idx + 1}</span>
              </div>
              <h3 className="text-h3 font-bold tracking-tight text-foreground">{idea.title}</h3>
              <p className="whitespace-pre-line text-sm leading-7 text-foreground/90 font-normal">
                {idea.explanation}
              </p>
              <div className="mt-2 pt-3 border-t border-border/50 text-xs text-muted-foreground flex items-center gap-1.5">
                <span className="font-medium text-foreground/70">Nguồn:</span>{' '}
                {idea.sourceIds.map(id => sources.find(s => s.id === id)?.title ?? id).join('; ')}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 2. Code Examples */}
      {!!item.content.examples?.length && (
        <section className="flex flex-col gap-5 border-t border-border/70 pt-8">
          <div className="flex items-center gap-2 text-foreground font-bold">
            <Code2 className="size-5 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-h2 font-bold tracking-tight">Ví dụ</h2>
          </div>
          <div className="flex flex-col gap-5">
            {item.content.examples.map((example, index) => (
              <article key={index} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border/80 bg-card/90 p-5 shadow-2xs">
                <h3 className="font-bold text-base text-foreground">{example.title}</h3>
                <p className="text-sm leading-7 text-foreground/90">{example.explanation}</p>
                {example.code && (
                  <pre className="max-w-full overflow-x-auto rounded-xl border border-slate-700/60 bg-slate-950 p-4 font-mono text-xs text-slate-100 shadow-inner">
                    <code>{example.code}</code>
                  </pre>
                )}
                {example.expectedResult && (
                  <div className="rounded-lg bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground border border-border/40">
                    <span className="font-semibold text-foreground">Kết quả:</span> {example.expectedResult}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 3. Self-check Review Questions */}
      {!!item.content.reviewQuestions?.length && (
        <section className="flex flex-col gap-4 border-t border-border/70 pt-8">
          <div className="flex items-center gap-2 text-foreground font-bold">
            <HelpCircle className="size-5 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-h2 font-bold tracking-tight">Tự kiểm tra</h2>
          </div>
          <div className="flex flex-col gap-3">
            {item.content.reviewQuestions.map(question => (
              <details
                key={question.id}
                className="group rounded-xl border border-border/80 bg-card p-4 transition-colors hover:border-primary/40"
              >
                <summary className="cursor-pointer font-semibold text-sm text-foreground flex items-center justify-between select-none">
                  <span>{question.prompt}</span>
                  <span className="text-xs text-primary font-normal group-open:hidden">Xem đáp án</span>
                </summary>
                <div className="mt-3.5 flex flex-col gap-2 rounded-lg bg-muted/40 p-3.5 text-sm leading-relaxed border border-border/40">
                  <p className="font-semibold text-foreground">{question.answer}</p>
                  <p className="text-xs text-foreground/80 leading-relaxed">{question.explanation}</p>
                </div>
              </details>
            ))}
          </div>
        </section>
      )}

      {/* 4. Suggested Practice */}
      {!!item.content.practice?.length && (
        <section className="flex flex-col gap-4 border-t border-border/70 pt-8">
          <div className="flex items-center gap-2 text-foreground font-bold">
            <Sparkles className="size-5 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-h2 font-bold tracking-tight">Thực hành gợi ý</h2>
          </div>
          <div className="flex flex-col gap-4">
            {item.content.practice.map(p => (
              <article key={p.id} className="rounded-xl border border-border/80 bg-card p-5">
                <h3 className="font-bold text-sm text-foreground">{p.title}</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-7 text-foreground/90">{p.instructions}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 5. Free Resources */}
      <section className="flex flex-col gap-4 border-t border-border/70 pt-8" aria-label="Tài nguyên miễn phí">
        <div>
          <div className="flex items-center gap-2 text-foreground font-bold">
            <FileText className="size-5 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-h2 font-bold tracking-tight">Tài nguyên miễn phí</h2>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Đọc thêm từ nguồn tuyển chọn. Nội dung cốt lõi phía trên luôn miễn phí.
          </p>
        </div>

        {free.length ? (
          <ul className="flex flex-col gap-4">
            {free.map(resource => {
              const source = sources.find(s => s.id === resource.sourceId);
              const mapping = resourceMappings.find(m => m.resourceId === resource.id);
              return (
                source && (
                  <li
                    key={resource.id}
                    className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/20"
                  >
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-start justify-between gap-2 font-bold text-base text-primary underline-offset-4 hover:underline"
                    >
                      <span>{resource.title}</span>
                      <ExternalLink className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="sr-only"> (mở trong tab mới)</span>
                    </a>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="bg-emerald-50 text-emerald-800 border-emerald-200 text-xs font-semibold">
                        Miễn phí
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {resourceKinds[resource.kind]}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {resource.language}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {resource.level}
                      </Badge>
                      {resource.origin === 'CREATOR' && (
                        <Badge variant="outline" className="border-primary/40 text-primary text-xs">
                          Creator
                        </Badge>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground">
                      {source.publisher} · Kiểm tra ngày {source.accessedAt}
                    </p>

                    {mapping && (
                      <div className="mt-1 border-t border-border/40 pt-2 text-xs leading-relaxed text-foreground/80">
                        <p className="font-medium text-foreground">{mapping.supports}</p>
                        <ul className="mt-1 list-disc pl-4 space-y-0.5 text-muted-foreground">
                          {item.content.outcomes
                            .filter(o => mapping.outcomeIds.includes(o.id))
                            .map(o => (
                              <li key={o.id}>{o.description}</li>
                            ))}
                        </ul>
                      </div>
                    )}
                  </li>
                )
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground rounded-xl bg-muted/40 p-4 border border-border/50">
            Chưa có tài nguyên miễn phí khả dụng. Bạn vẫn có thể đọc toàn bộ nội dung cốt lõi.
          </p>
        )}
      </section>

      {/* 6. Creator Premium Resources */}
      {premium.length > 0 && (
        <section className="flex flex-col gap-4 border-t border-border/70 pt-8">
          <div>
            <div className="flex items-center gap-2 text-foreground font-bold">
              <Layers className="size-5 text-primary shrink-0" aria-hidden="true" />
              <h2 className="text-h2 font-bold tracking-tight">Nội dung bổ sung từ Creator</h2>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Tùy chọn Premium. Xem giá và quyền truy cập trên trang khóa học; không cần mua để đọc kiến thức cốt lõi.
            </p>
          </div>
          <ul className="flex flex-col gap-3">
            {premium.map(resource => (
              <li key={resource.id} className="rounded-xl border border-border/80 bg-card p-4 hover:border-primary/40">
                <Link
                  className="font-bold text-base text-primary underline-offset-4 hover:underline"
                  href={`/courses/${encodeURIComponent(resource.courseSlug!)}`}
                >
                  {resource.title}
                </Link>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {resource.language} · {resource.level} · Premium
                </p>
                <p className="mt-2 text-xs leading-relaxed text-foreground/90">
                  {resourceMappings.find(m => m.resourceId === resource.id)?.supports}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 7. Provenance & Scope */}
      <details className="border-t border-border/70 pt-6">
        <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors select-none">
          Phạm vi và nguồn biên soạn
        </summary>
        <div className="mt-4 flex flex-col gap-3 rounded-xl bg-muted/30 p-4 text-xs leading-relaxed border border-border/50">
          <p>
            <span className="font-semibold text-foreground">Trong phạm vi:</span> {item.content.inScope.join('; ')}
          </p>
          {item.content.outOfScope.length > 0 && (
            <p>
              <span className="font-semibold text-foreground">Ngoài phạm vi:</span> {item.content.outOfScope.join('; ')}
            </p>
          )}
          <p className="text-muted-foreground">
            {item.provenance.derivation === 'BOOTSTRAP_PARAPHRASE'
              ? 'Nội dung tiếng Việt được tóm lược từ nguồn tham khảo, do NexEdu duy trì.'
              : 'Nội dung do NexEdu biên soạn.'}
          </p>
          <ul className="mt-2 flex flex-col gap-2 border-t border-border/40 pt-2">
            {sources
              .filter(source => item.content.sourceIds.includes(source.id))
              .map(source => (
                <li key={source.id} className="flex flex-col gap-0.5">
                  <a
                    className="text-primary font-medium underline underline-offset-2 hover:text-primary/80"
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {source.title}
                    <span className="sr-only"> (mở trong tab mới)</span>
                  </a>
                  <p className="text-muted-foreground">
                    {source.publisher} · {source.language} · {source.version}
                  </p>
                </li>
              ))}
          </ul>
        </div>
      </details>
    </div>
  );
}
