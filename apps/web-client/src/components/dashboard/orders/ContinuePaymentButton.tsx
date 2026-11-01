'use client';

import type { OrderDto } from '@/app/actions/payment';
import { PaymentStatusPanel } from '@/components/payment/PaymentStatusPanel';

interface ContinuePaymentButtonProps {
  order: OrderDto;
  label?: string;
}

export function ContinuePaymentButton({ order, label }: ContinuePaymentButtonProps) {
  const courseId = order.courseId;
  if (!courseId) return null;

  return (
    <PaymentStatusPanel
      orderId={order.id}
      courseId={courseId}
      courseTitle={order.courseTitle || undefined}
      amount={order.amount}
      currency={order.currency}
      orderStatus={order.status}
      checkoutEnabled={order.checkoutEnabled}
      expiresAt={order.expiresAt}
      triggerLabel={label}
    />
  );
}
