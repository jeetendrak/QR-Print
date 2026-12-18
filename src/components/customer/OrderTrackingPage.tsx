import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Download, FileText, Search, ShieldCheck, XCircle } from 'lucide-react';
import { OrderStatusBadge } from '../StatusBadge';
import { formatInr } from '../../lib/pricing';
import { downloadOrderReceiptPdf } from '../../lib/qrExport';
import { navigateTo } from '../../lib/router';
import type { OrderFileItem, PrintOrder } from '../../types/qrprint';

interface TrackedOrderResponse extends PrintOrder {
  files?: Array<OrderFileItem & { expiresAt?: string | null }>;
}

export function OrderTrackingPage({ initialToken = '' }: { initialToken?: string }) {
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [order, setOrder] = useState<TrackedOrderResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(initialToken));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchOrder = useCallback(async (token: string) => {
    const clean = token.trim();
    if (!clean) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not locate order.');
      setOrder(data.order as TrackedOrderResponse);
    } catch (err) {
      setOrder(null);
      setErrorMsg(err instanceof Error ? err.message : 'Order not found.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialToken) {
      setTokenInput(initialToken);
      void fetchOrder(initialToken);
    }
  }, [initialToken, fetchOrder]);

  const handleCancel = async () => {
    if (!order?.trackingToken) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(order.trackingToken)}/cancel`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not cancel order.');
      setOrder(data.order);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setCancelling(false);
    }
  };

  const canCancel =
    order && !['PROCESSING', 'READY_FOR_COLLECTION', 'COMPLETED', 'REJECTED', 'CANCELLED'].includes(order.status);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Live Print Status</p>
        <h1 className="mt-1 text-3xl font-extrabold text-slate-900">Track Guest Print Order</h1>
        <p className="mt-1 text-sm text-slate-600">
          Paste your private order tracking token or open your QR confirmation link to view live print progress.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchOrder(tokenInput);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Paste your tracking token (e.g. from /track/...)"
            className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2.5 text-sm font-mono-num focus:border-emerald-600 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
        >
          {loading ? 'Checking...' : 'Track Order'}
        </button>
      </form>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {order && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-extrabold text-slate-900">{order.orderCode}</h2>
                <OrderStatusBadge status={order.status} />
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Shop: <strong>{order.shopName}</strong> · Customer: {order.customerName}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Order Total</p>
              <p className="text-xl font-extrabold text-emerald-700 tabular-nums">
                {formatInr(order.finalAmountInr ?? order.estimatedAmountInr)}
              </p>
            </div>
          </div>

          {order.clarificationNote && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <strong>Shop Note:</strong> {order.clarificationNote}
            </div>
          )}

          {/* Files */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Files & Print Settings</h3>
            {(order.files || []).map((f) => (
              <div key={f.id} className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <FileText className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{f.fileName}</p>
                    <p className="text-xs text-slate-500">
                      {f.copies}x · {f.colorMode} · {f.paperSize} · {f.sides} · {f.pageCount} pages
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  {f.deletionStatus === 'DELETED' ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Purged from Storage
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> {f.deletionStatus === 'RETENTION_LOCKED' ? 'Protected for Active Print' : f.deletionStatus}
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>

          {/* Status Timeline */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Status History</h3>
            <div className="space-y-2">
              {(order.statusHistory || []).map((h, i) => (
                <div key={i} className="flex items-start gap-2.5 text-xs">
                  <Clock className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-slate-800">{h.status}</span> —{' '}
                    <span className="text-slate-600">{h.note}</span>
                    <span className="block text-[11px] text-slate-400">
                      {new Date(h.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => downloadOrderReceiptPdf(order)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Receipt</span>
              </button>
              {order.shopSlug && (
                <button
                  type="button"
                  onClick={() => navigateTo(`/shop/${order.shopSlug}`)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  Order Again at Shop
                </button>
              )}
            </div>

            {canCancel && (
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>{cancelling ? 'Cancelling...' : 'Cancel Order & Purge Files'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
