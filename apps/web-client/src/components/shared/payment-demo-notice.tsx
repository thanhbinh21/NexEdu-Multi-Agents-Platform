export function PaymentDemoNotice() {
  if (process.env.NEXT_PUBLIC_SEPAY_MODE !== 'test') return null;
  return (
    <p role="note" className="shrink-0 bg-blue-50 px-4 py-1.5 text-center text-xs text-blue-900">
      <strong>Bản demo NexEdu</strong> · Thanh toán và rút tiền không phát sinh giao dịch tiền thật.
    </p>
  );
}
