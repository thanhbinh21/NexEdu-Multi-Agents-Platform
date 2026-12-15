import { QRCodeSVG } from 'qrcode.react';
import type { PaymentInfo } from '@/app/actions/payment';
import { buildDemoVietQrPayload } from '@/lib/vietqr';

export function PaymentQr({ info, label, className }: {
  info: Pick<PaymentInfo, 'environment' | 'amount' | 'paymentCode' | 'qrCodeUrl'>;
  label: string;
  className: string;
}) {
  if (info.environment !== 'live' || process.env.NEXT_PUBLIC_SEPAY_MODE === 'test') {
    const payload = buildDemoVietQrPayload(info.amount, info.paymentCode);
    return payload
      ? <QRCodeSVG value={payload} marginSize={4} role="img" aria-label={label} className={className} />
      : <span role="status">Chưa thể hiển thị mã QR</span>;
  }
  if (!info.qrCodeUrl) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={info.qrCodeUrl} alt={label} className={className} />;
}
