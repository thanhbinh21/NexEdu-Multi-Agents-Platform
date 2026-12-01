import type { ResearchViewV1 } from '@lms/types';

export function ResearchRequestMessage({ goal, language, inputSnapshot: snapshot }: Pick<ResearchViewV1, 'goal' | 'language' | 'inputSnapshot'>) {
  const c = snapshot?.constraints;
  const constraints = [
    ['Loại ứng dụng', c?.appType], ['Nhóm thực hiện', c?.teamSize],
    ['Kinh nghiệm', c?.skillLevel === 'BEGINNER' ? 'Mới bắt đầu' : c?.skillLevel === 'INTERMEDIATE' ? 'Trung cấp' : c?.skillLevel === 'ADVANCED' ? 'Nâng cao' : c?.skillLevel === 'MIXED' ? 'Nhiều trình độ' : null],
    ['Thời gian', c?.timeline], ['Ngân sách', c?.budget], ['Quy mô và yêu cầu', c?.scaleOrCompliance],
    ['Phiên bản', snapshot?.versionConstraint], ...(c?.customFields ?? []).map(f => [f.label, f.value]),
  ].filter(([, value]) => Boolean(value));
  return (
    <article aria-label="Yêu cầu của bạn" className="ml-auto w-full max-w-2xl rounded-2xl bg-primary/5 px-4 py-4 text-sm sm:px-5">
      <p className="mb-2 font-semibold text-foreground">Bạn</p>
      <p className="whitespace-pre-wrap break-words leading-7 text-foreground">{goal}</p>
      <details className="mt-3 text-muted-foreground">
        <summary className="w-fit cursor-pointer rounded-sm text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring">Nguồn và tùy chọn đã gửi</summary>
        <div className="mt-3 space-y-3 break-words text-sm">
          <p>Ngôn ngữ: {language === 'en' ? 'Tiếng Anh' : 'Tiếng Việt'}</p>
          {snapshot?.additionalContext && <p className="whitespace-pre-wrap"><span className="font-medium text-foreground">Yêu cầu thêm: </span>{snapshot.additionalContext}</p>}
          {constraints.length > 0 && <dl className="space-y-1">{constraints.map(([label, value], i) => <div key={i}><dt className="inline font-medium text-foreground">{label}: </dt><dd className="inline whitespace-pre-wrap">{value}</dd></div>)}</dl>}
          {!!snapshot?.seeds?.length && <ul className="space-y-1" aria-label="Nguồn tham khảo đã gửi">{snapshot.seeds.map(url => <li key={url}>{url.startsWith('https://') ? <a href={url} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline underline-offset-2">{url}</a> : <span>{url}</span>}</li>)}</ul>}
        </div>
      </details>
    </article>
  );
}
