'use client';

import { useState } from 'react';
import type { StudyGuide } from '@lms/types';
import { Button } from '@/components/ui/button';

export function ModuleStudyGuide({ guide, title, summary, part }: { guide?: StudyGuide | null; title: string; summary: string; part: 'CORE' | 'PROMPTS' }) {
  const [message, setMessage] = useState<string | null>(null);
  const prompts = guide?.deepStudyPrompts?.length ? guide.deepStudyPrompts : [
    `Tôi đang ôn ${title}. Phạm vi: ${summary}. Hãy giải thích ngắn các ý chính, đưa một ví dụ và một hiểu nhầm thường gặp, rồi hỏi từng câu để tôi tự luyện. Kiểm tra giải thích bằng tài liệu chính thống; không kết luận tôi đã thành thạo từ vài câu trả lời.`,
  ];
  async function copy(prompt: string) {
    try { await navigator.clipboard.writeText(prompt); setMessage('Đã sao chép prompt.'); }
    catch { setMessage('Chưa sao chép được. Chọn văn bản prompt rồi sao chép thủ công.'); }
  }
  return <>
    {part === 'CORE' && guide?.coreIdeas?.length ? <section className="rounded-2xl border border-primary/20 bg-primary/5 p-5" aria-labelledby="core-ideas-title">
      <h2 id="core-ideas-title" className="text-base font-bold">Ý chính cần nhớ</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 leading-7">{guide.coreIdeas.map((idea, index) => <li key={index}>{idea}</li>)}</ul>
      {guide.quizCountReason && <p className="mt-3 text-sm text-slate-600">Phạm vi quiz: {guide.quizCountReason}</p>}
    </section> : null}
    {part === 'PROMPTS' && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="study-prompts-title">
      <h2 id="study-prompts-title" className="text-base font-bold">Prompt để tự học sâu với ChatGPT</h2>
      <p className="text-sm leading-6 text-slate-600">Sao chép thủ công vào công cụ bạn chọn. Không gửi tài khoản, câu trả lời hay lịch sử học từ NEXT Edu.</p>
      {prompts.map((prompt, index) => <div key={index} className="space-y-2">
        <p className="select-text whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm leading-6">{prompt}</p>
        <Button variant="outline" onClick={() => void copy(prompt)} aria-label={`Sao chép prompt ${index + 1}`}>Sao chép prompt</Button>
      </div>)}
      <p role="status" className="text-sm text-slate-600">{message}</p>
    </section>}
  </>;
}
