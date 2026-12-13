import Image from 'next/image';
import type { CertificateDetail } from '@/app/actions/learning';

export function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('vi-VN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

export function CertificateSheet({ cert }: { cert: CertificateDetail }) {
  const isPath = cert.certificateType === 'CREATOR_PATH';
  const verificationUrl = `https://nexedu.click/certificates/${encodeURIComponent(cert.certificateNumber)}`;

  return (
    <article className="certificate-sheet" aria-label="Chứng chỉ hoàn thành">
      <div className="certificate-sheet__frame">
        <header className="certificate-sheet__brand">
          <Image src="/nexedu-logo.svg" alt="" width={48} height={48} priority />
          <span>NexEdu</span>
        </header>

        <div className="certificate-sheet__title">
          <h2>CHỨNG CHỈ HOÀN THÀNH</h2>
          <span aria-hidden="true" />
        </div>

        <div className="certificate-sheet__award">
          <p>Chứng nhận học viên</p>
          <h3>{cert.recipientName || 'Học viên'}</h3>
          <p>đã hoàn thành {isPath ? 'lộ trình' : 'khóa học'}</p>
          <p className="certificate-sheet__resource">{cert.courseTitle || (isPath ? 'Lộ trình học tập' : 'Khóa học')}</p>
        </div>

        <div className="certificate-sheet__details">
          <div>
            <span>Tác giả / Creator</span>
            <strong>{cert.authorName || 'Chưa cập nhật'}</strong>
          </div>
          <div>
            <span>Ngày cấp</span>
            <strong>{formatDate(cert.issuedAt)}</strong>
          </div>
        </div>

        <div className="certificate-sheet__record">
          <span>Mã chứng chỉ</span>
          <strong>{cert.certificateNumber}</strong>
        </div>
        <a className="certificate-sheet__verification" href={verificationUrl}>{verificationUrl}</a>
      </div>

      <style>{`
        .certificate-sheet {
          box-sizing: border-box;
          width: 100%;
          padding: 12px;
          background: #f3f7fc;
          color: #153665;
          font-family: "Segoe UI", "Noto Sans", Arial, sans-serif;
          print-color-adjust: exact;
        }
        .certificate-sheet, .certificate-sheet * { box-sizing: border-box; }
        .certificate-sheet__frame {
          min-height: 620px;
          padding: clamp(28px, 5vw, 64px) clamp(22px, 6vw, 78px) 28px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: space-between;
          gap: 24px;
          border: 1px solid #b7cce8;
          outline: 1px solid #d7e3f2;
          outline-offset: -7px;
          background: #fff;
          text-align: center;
          overflow-wrap: anywhere;
        }
        .certificate-sheet__brand {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 20px;
          font-weight: 650;
          color: #17498c;
        }
        .certificate-sheet__title h2,
        .certificate-sheet__award p,
        .certificate-sheet__award h3 { margin: 0; }
        .certificate-sheet__title h2 {
          font-size: clamp(21px, 3vw, 32px);
          font-weight: 650;
          line-height: 1.25;
          letter-spacing: .035em;
          text-wrap: balance;
        }
        .certificate-sheet__title span {
          display: block;
          width: 68px;
          height: 2px;
          margin: 16px auto 0;
          background: #2672c9;
        }
        .certificate-sheet__award {
          display: grid;
          justify-items: center;
          gap: 10px;
          color: #526883;
          font-size: 15px;
          line-height: 1.5;
        }
        .certificate-sheet__award h3 {
          color: #1d4f91;
          font: 500 clamp(30px, 4.6vw, 48px)/1.2 Georgia, "Times New Roman", serif;
          text-wrap: balance;
        }
        .certificate-sheet__resource {
          max-width: 780px;
          color: #17365f;
          font-size: clamp(19px, 2.3vw, 25px);
          font-weight: 600;
          text-wrap: balance;
        }
        .certificate-sheet__details {
          display: flex;
          justify-content: center;
          flex-wrap: wrap;
          width: 100%;
          gap: 16px 56px;
          padding: 20px 12px;
          border-block: 1px solid #d5e2f1;
        }
        .certificate-sheet__details div {
          display: grid;
          gap: 4px;
          min-width: 180px;
        }
        .certificate-sheet__details span,
        .certificate-sheet__record span { color: #536a86; font-size: 13px; }
        .certificate-sheet__details strong { color: #17365f; font-size: 15px; font-weight: 600; }
        .certificate-sheet__record {
          display: grid;
          gap: 5px;
          font-variant-numeric: tabular-nums;
        }
        .certificate-sheet__record strong {
          color: #17365f;
          font-family: "Cascadia Mono", "Courier New", monospace;
          font-size: 14px;
          font-weight: 600;
        }
        .certificate-sheet__verification {
          color: #245d9f;
          font-size: 12px;
          overflow-wrap: anywhere;
          text-decoration: underline;
          text-underline-offset: 3px;
        }
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          html, body { margin: 0 !important; padding: 0 !important; min-height: 0 !important; background: #fff !important; }
          body *:has(.certificate-sheet) { display: contents !important; }
          body *:not(:has(.certificate-sheet), .certificate-sheet, .certificate-sheet *) { display: none !important; }
          .certificate-sheet { height: 194mm; padding: 0; }
          .certificate-sheet__frame { min-height: 194mm; padding: 12mm 18mm 8mm; gap: 4mm; }
          .certificate-sheet__verification { font-size: 10pt; }
        }
        @media screen and (max-width: 700px) {
          .certificate-sheet { padding: 8px; }
          .certificate-sheet__frame { min-height: 540px; gap: 18px; }
          .certificate-sheet__details { gap: 12px; }
        }
      `}</style>
    </article>
  );
}
