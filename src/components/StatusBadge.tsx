import type { OrderStatus } from '../types/qrprint';

const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: string; dot: string }> = {
  NEW: { label: 'New Request', tone: 'text-sky-800 bg-sky-50 border-sky-200', dot: 'bg-sky-500' },
  UNDER_REVIEW: { label: 'Under Review', tone: 'text-indigo-800 bg-indigo-50 border-indigo-200', dot: 'bg-indigo-500' },
  AWAITING_CUSTOMER: { label: 'Awaiting Reply', tone: 'text-amber-800 bg-amber-50 border-amber-200', dot: 'bg-amber-500' },
  ACCEPTED: { label: 'Accepted', tone: 'text-emerald-800 bg-emerald-50 border-emerald-200', dot: 'bg-emerald-500' },
  PAYMENT_PENDING: { label: 'Payment Due', tone: 'text-orange-800 bg-orange-50 border-orange-200', dot: 'bg-orange-500' },
  PROCESSING: { label: 'Printing Now', tone: 'text-teal-800 bg-teal-50 border-teal-200', dot: 'bg-teal-600' },
  READY_FOR_COLLECTION: { label: 'Ready for Pickup', tone: 'text-emerald-900 bg-emerald-100 border-emerald-300', dot: 'bg-emerald-600' },
  COMPLETED: { label: 'Completed', tone: 'text-slate-700 bg-slate-100 border-slate-200', dot: 'bg-slate-500' },
  REJECTED: { label: 'Rejected', tone: 'text-rose-800 bg-rose-50 border-rose-200', dot: 'bg-rose-500' },
  CANCELLED: { label: 'Cancelled', tone: 'text-slate-600 bg-slate-100 border-slate-200', dot: 'bg-slate-400' },
};

export function OrderStatusBadge({ status }: { status: OrderStatus | string }) {
  const meta = ORDER_STATUS_META[status as OrderStatus] || {
    label: status,
    tone: 'text-slate-700 bg-slate-100 border-slate-200',
    dot: 'bg-slate-400',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${meta.tone}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      <span>{meta.label}</span>
    </span>
  );
}
