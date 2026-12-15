import type { PaymentInfo } from '@/app/actions/payment';

export function PaymentQr({ info, label, className }: {
  info: Pick<PaymentInfo, 'environment' | 'amount' | 'paymentCode' | 'qrCodeUrl'>;
  label: string;
  className: string;
}) {
  if (!info.qrCodeUrl) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={info.qrCodeUrl} alt={label} className={className} />;
}
