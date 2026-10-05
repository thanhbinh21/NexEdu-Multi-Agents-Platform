'use client';

import { useState } from 'react';
import { BookOpenCheck, Loader2, Sparkles } from 'lucide-react';
import { requestLearningUnitAssistanceAction, type UnitAssistanceIntent, type UnitAssistanceResultDto } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';

type Props = {
  unitId: string;
  expectedUserId?: string;
};

const intentOptions: Array<{ value: UnitAssistanceIntent; label: string }> = [
  { value: 'SUMMARY', label: 'Tóm tắt ý chính' },
  { value: 'EXPLAIN', label: 'Giải thích ý trung tâm' },
  { value: 'QA_MEANING', label: 'Làm rõ ý nghĩa' },
  { value: 'QA_HOW', label: 'Giải thích cách hoạt động' },
  { value: 'QA_WHY', label: 'Giải thích lý do' },
  { value: 'QA_COMPARE', label: 'So sánh các ý' },
];

function fallbackCopy(result: UnitAssistanceResultDto) {
  if (result.status === 'DISABLED') return 'Hỗ trợ AI hiện đang tắt. Bạn vẫn có thể đọc nội dung Unit bên dưới.';
  switch (result.reason) {
    case 'SOURCE_GRANT_REQUIRED':
    case 'SOURCE_CLASS_FORBIDDEN':
    case 'SOURCE_BUNDLE_INVALID':
    case 'SOURCE_POLICY_FAILED':
    case 'SOURCE_POLICY_CHANGED':
      return 'Nguồn hiện chưa đủ điều kiện để tạo câu trả lời. Hãy đọc Unit bên dưới và đối chiếu các nguồn tham khảo.';
    case 'GROUNDING_FAIL':
      return 'Không xác minh được câu trả lời với nguồn của Unit. Hãy dùng nội dung học bên dưới.';
    case 'UNIT_LIFECYCLE_CHANGED':
      return 'Phiên bản Unit vừa thay đổi nên câu trả lời chưa được tạo. Hãy tải lại nội dung rồi thử lại.';
    case 'PROVIDER_NOT_CONFIGURED':
    case 'PROVIDER_CONFIGURATION_INVALID':
    case 'PROVIDER_TIMEOUT':
      return 'Dịch vụ hỗ trợ chưa sẵn sàng. Nội dung Unit vẫn có thể đọc và kiểm chứng như bình thường.';
    default:
      return 'Chưa tạo được câu trả lời có nguồn kiểm chứng. Hãy tiếp tục bằng nội dung Unit bên dưới.';
  }
}

function safeSourceHref(uri: string) {
  try {
    const parsed = new URL(uri);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password ? parsed.href : null;
  } catch {
    return null;
  }
}

export function UnitAssistancePanel({ unitId, expectedUserId }: Props) {
  const [intent, setIntent] = useState<UnitAssistanceIntent>('SUMMARY');
  const [result, setResult] = useState<UnitAssistanceResultDto | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const requestAssistance = async () => {
    setPending(true);
    setError('');
    setResult(null);
    try {
      const response = await requestLearningUnitAssistanceAction(unitId, intent, expectedUserId);
      if (!response.success || !response.data) {
        setError(response.message || 'Không tải được hỗ trợ cho Unit này. Nội dung đọc thủ công vẫn sẵn sàng bên dưới.');
        return;
      }
      setResult(response.data);
    } catch {
      setError('Chưa kết nối được dịch vụ hỗ trợ. Nội dung đọc thủ công vẫn sẵn sàng bên dưới.');
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-primary/20 bg-white p-5 shadow-sm" aria-labelledby="unit-assistance-title">
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary"><Sparkles className="size-4" aria-hidden="true" /></div>
        <div>
          <h2 id="unit-assistance-title" className="text-base font-bold text-slate-900">Hỗ trợ đọc có nguồn</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">Chọn một tác vụ có sẵn để nhận câu trả lời kèm nguồn tham chiếu. Hãy tự đối chiếu nguồn và tiếp tục đọc nội dung Unit bên dưới.</p>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="unit-assistance-intent" className="text-xs font-semibold text-slate-700">Bạn muốn hỗ trợ điều gì?</label>
        <select
          id="unit-assistance-intent"
          value={intent}
          disabled={pending}
          onChange={(event) => { setIntent(event.target.value as UnitAssistanceIntent); setResult(null); setError(''); }}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {intentOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      <Button type="button" className="self-start" disabled={pending} onClick={() => void requestAssistance()}>
        {pending ? <><Loader2 className="mr-2 size-4 animate-spin" /> Đang đối chiếu nguồn…</> : <><BookOpenCheck className="mr-2 size-4" /> Tạo câu trả lời có trích dẫn</>}
      </Button>

      {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        <p>{error}</p>
        <a href="#mental-model-title" className="mt-2 inline-flex text-xs font-semibold underline underline-offset-2">Đọc nội dung Unit bên dưới</a>
      </div>}

      {result?.status === 'PROPOSED' && <div role="status" className="flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-sky-900">AI hỗ trợ · cần tự đối chiếu</p>
          <p className="mt-2 text-xs font-semibold text-slate-700">{result.question}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-800">{result.answer}</p>
        </div>
        <div className="flex flex-col gap-2 border-t border-sky-200 pt-3">
          <h3 className="text-xs font-semibold text-slate-800">Các ý và nguồn tham chiếu</h3>
          {result.claims.map((claim, claimIndex) => <div key={`${claim.text}-${claimIndex}`} className="flex flex-col gap-2 rounded-lg bg-white/80 p-3">
            <p className="text-sm leading-6 text-slate-800">{claim.text}</p>
            {claim.supports.map((support, supportIndex) => {
              const href = safeSourceHref(support.uri);
              return <div key={`${support.sourceId}-${support.version}-${support.locator ?? ''}-${supportIndex}`} className="flex flex-col gap-1 border-l-2 border-sky-300 pl-3 text-xs leading-5">
                <p className="font-medium text-slate-700">{href ? <a href={href} target="_blank" rel="noreferrer" className="break-all text-primary underline underline-offset-2">{support.uri}</a> : <span className="break-all">{support.uri}</span>}</p>
                <p className="text-slate-600">Version {support.version}{support.locator ? ` · ${support.locator}` : ''}</p>
                <blockquote className="border-l-2 border-slate-200 pl-3 text-slate-700">{support.quote}</blockquote>
              </div>;
            })}
          </div>)}
          <p className="text-[11px] leading-5 text-slate-600">Trích dẫn giúp bạn kiểm tra claim với đúng phiên bản nguồn; hãy dừng ở nội dung Unit bên dưới nếu nguồn chưa giải đáp đủ.</p>
        </div>
      </div>}

      {result && result.status !== 'PROPOSED' && <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <p className="font-semibold">Đọc Unit thủ công</p>
        <p className="mt-1 text-xs leading-5">{fallbackCopy(result)}</p>
        <a href="#mental-model-title" className="mt-2 inline-flex text-xs font-semibold text-primary underline underline-offset-2">Đọc nội dung Unit bên dưới</a>
      </div>}
    </section>
  );
}
