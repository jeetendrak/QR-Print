import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  IndianRupee,
  Printer,
  Search,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { db, formatTimestamp, generateId, handleFirestoreError, OperationType, timestampToMs } from '../../lib/firebase';
import { formatInr } from '../../lib/pricing';
import { OrderStatusBadge } from '../StatusBadge';
import type {
  OrderFileItem,
  OrderStatus,
  PaymentStatus,
  PrintOrder,
  Shop,
  ShopStaff,
} from '../../types/qrprint';

interface Props {
  shop: Shop;
  orders: PrintOrder[];
  orderFiles: OrderFileItem[];
  staffList: ShopStaff[];
  onRefresh: () => Promise<void>;
}

const NEXT_ACTIONS: Array<{ status: OrderStatus; label: string; style: string }> = [
  { status: 'UNDER_REVIEW', label: 'Review', style: 'border-slate-300 text-slate-700 hover:bg-slate-50' },
  { status: 'ACCEPTED', label: 'Accept', style: 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100' },
  { status: 'PROCESSING', label: 'Start Print', style: 'bg-teal-600 text-white hover:bg-teal-700 border-teal-600' },
  { status: 'READY_FOR_COLLECTION', label: 'Ready Pickup', style: 'bg-emerald-600 text-white hover:bg-emerald-700 border-emerald-600' },
  { status: 'COMPLETED', label: 'Complete', style: 'bg-slate-900 text-white hover:bg-slate-800 border-slate-900' },
];

export function ShopOrdersSection({ shop, orders, orderFiles, staffList, onRefresh }: Props) {
  const { firebaseUser, profile, getIdToken } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | 'YESTERDAY'>('ALL');
  const [selectedOrder, setSelectedOrder] = useState<PrintOrder | null>(null);

  const [previewData, setPreviewData] = useState<{ url: string; fileName: string; mimeType: string } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [priceInput, setPriceInput] = useState<string>('');
  const [priceReason, setPriceReason] = useState<string>('');
  const [clarificationText, setClarificationText] = useState<string>('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterdayStart = todayStart - 86400000;

    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      const ms = timestampToMs(o.createdAt);
      if (dateFilter === 'TODAY' && ms < todayStart) return false;
      if (dateFilter === 'YESTERDAY' && (ms < yesterdayStart || ms >= todayStart)) return false;

      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.customerPhone || '').toLowerCase().includes(q)
      );
    });
  }, [orders, search, statusFilter, dateFilter]);

  const filesForOrder = useMemo(() => {
    if (!selectedOrder) return [];
    const inlineFiles = (selectedOrder as PrintOrder & { files?: OrderFileItem[] }).files;
    if (Array.isArray(inlineFiles) && inlineFiles.length > 0) return inlineFiles;
    return orderFiles.filter((f) => f.orderId === selectedOrder.id);
  }, [selectedOrder, orderFiles]);

  const openFileSigned = async (storageFileId: string, disposition: 'inline' | 'attachment') => {
    setPreviewError(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/files/sign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ fileId: storageFileId, disposition }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not sign document URL.');
      if (disposition === 'attachment') {
        const a = document.createElement('a');
        a.href = data.url;
        a.download = data.fileName || 'document';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        setPreviewData({ url: data.url, fileName: data.fileName, mimeType: data.mimeType });
      }
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'File access unavailable.');
    }
  };

  const updateOrder = async (
    order: PrintOrder,
    patch: {
      status?: OrderStatus;
      note?: string;
      finalAmountInr?: number;
      priceReason?: string;
      paymentStatus?: PaymentStatus;
      assignedOperatorId?: string;
      assignedOperatorName?: string;
      clarificationNote?: string;
    }
  ) => {
    setUpdatingId(order.id);
    const nowIso = new Date().toISOString();
    const actor = profile?.fullName || firebaseUser?.email || 'Shop Staff';

    try {
      if (order.isGuest) {
        const token = await getIdToken();
        const res = await fetch(`/api/shops/${encodeURIComponent(shop.id)}/guest-orders/${encodeURIComponent(order.id)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            ...patch,
            retentionHours: shop.defaultCompletedRetentionHours ?? 24,
          }),
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d.error || 'Failed to update guest order');
        }
      } else {
        const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (patch.status && patch.status !== order.status) {
          updates.status = patch.status;
          updates.statusHistory = [
            ...(order.statusHistory || []),
            { status: patch.status, changedBy: actor, note: patch.note || `Marked ${patch.status}`, timestamp: nowIso },
          ];
        }
        if (typeof patch.finalAmountInr === 'number' && patch.finalAmountInr !== (order.finalAmountInr ?? order.estimatedAmountInr)) {
          updates.finalAmountInr = patch.finalAmountInr;
          updates.priceAdjustmentHistory = [
            ...(order.priceAdjustmentHistory || []),
            {
              previousInr: order.finalAmountInr ?? order.estimatedAmountInr,
              newInr: patch.finalAmountInr,
              reason: patch.priceReason || 'Shop confirmed pricing',
              adjustedBy: actor,
              timestamp: nowIso,
            },
          ];
        }
        if (patch.paymentStatus) updates.paymentStatus = patch.paymentStatus;
        if (patch.assignedOperatorId !== undefined) updates.assignedOperatorId = patch.assignedOperatorId;
        if (patch.assignedOperatorName !== undefined) updates.assignedOperatorName = patch.assignedOperatorName;
        if (patch.clarificationNote !== undefined) updates.clarificationNote = patch.clarificationNote;

        await updateDoc(doc(db, 'orders', order.id), updates);

        // Notify registered customer on major status updates
        if (patch.status && ['READY_FOR_COLLECTION', 'AWAITING_CUSTOMER', 'REJECTED'].includes(patch.status)) {
          const notifId = generateId('notif');
          await setDoc(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUserId: order.customerId,
            shopId: shop.id,
            orderId: order.id,
            eventType: `ORDER_${patch.status}`,
            channel: 'IN_APP',
            title: `Order ${order.orderCode}: ${patch.status.replace(/_/g, ' ')}`,
            message: patch.clarificationNote || `Your print order at ${shop.shopName} is now ${patch.status.replace(/_/g, ' ')}.`,
            deliveryStatus: 'DELIVERED',
            isRead: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Release active files once completed/rejected
        if (patch.status && ['COMPLETED', 'REJECTED', 'CANCELLED'].includes(patch.status)) {
          const token = await getIdToken();
          await fetch('/api/files/release-order', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              orderId: order.id,
              shopId: shop.id,
              retentionHours: shop.defaultCompletedRetentionHours ?? 24,
            }),
          }).catch(() => {});
        }
      }

      await onRefresh();
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) => (prev ? { ...prev, ...patch } : null));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Print Requests Queue</h2>
          <p className="text-xs text-slate-500">Preview uploaded documents, confirm ₹ pricing, assign operators, and update status.</p>
        </div>
        <button
          type="button"
          onClick={() => void onRefresh()}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer self-start"
        >
          Refresh Queue
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by order code, customer name, or phone..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        >
          <option value="ALL">All Statuses</option>
          <option value="NEW">New Request</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="AWAITING_CUSTOMER">Awaiting Reply</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="PROCESSING">Printing Now</option>
          <option value="READY_FOR_COLLECTION">Ready for Pickup</option>
          <option value="COMPLETED">Completed</option>
          <option value="REJECTED">Rejected</option>
        </select>
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
          {(['ALL', 'TODAY', 'YESTERDAY'] as const).map((df) => (
            <button
              key={df}
              type="button"
              onClick={() => setDateFilter(df)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                dateFilter === df ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {df === 'ALL' ? 'All Dates' : df === 'TODAY' ? 'Today' : 'Yesterday'}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Grid + Detail Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={`${selectedOrder ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-3`}>
          {filteredOrders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No print requests match the current filter.
            </div>
          ) : (
            filteredOrders.map((ord) => {
              const isSel = selectedOrder?.id === ord.id;
              return (
                <div
                  key={ord.id}
                  onClick={() => {
                    setSelectedOrder(ord);
                    setPriceInput(String(ord.finalAmountInr ?? ord.estimatedAmountInr));
                    setPriceReason('');
                    setClarificationText(ord.clarificationNote || '');
                  }}
                  className={`rounded-xl border p-4 transition-colors cursor-pointer ${
                    isSel ? 'border-emerald-600 bg-emerald-50/40' : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-sm font-bold text-slate-900">{ord.orderCode}</span>
                        <OrderStatusBadge status={ord.status} />
                        {ord.isGuest && <span className="text-[11px] font-medium text-slate-500">· Guest</span>}
                      </div>
                      <p className="text-sm font-semibold text-slate-800 mt-1">{ord.customerName}</p>
                      <p className="text-xs text-slate-500">
                        {ord.fileCount ?? 1} file(s) · {ord.totalPages ?? 1} pages · {ord.paymentMode || 'CASH'} ({ord.paymentStatus || 'UNPAID'}) · {formatTimestamp(ord.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-extrabold text-slate-900 tabular-nums">
                        {formatInr(ord.finalAmountInr ?? ord.estimatedAmountInr)}
                      </span>
                      {ord.assignedOperatorName && (
                        <span className="block text-[11px] text-emerald-700 font-medium mt-0.5">
                          Assigned: {ord.assignedOperatorName}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {selectedOrder && (
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-5 sticky top-20">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-extrabold text-slate-900">{selectedOrder.orderCode}</h3>
                  <OrderStatusBadge status={selectedOrder.status} />
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  {selectedOrder.customerName} {selectedOrder.customerPhone ? `· ${selectedOrder.customerPhone}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedOrder.specialInstructions && (
              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                <strong>Customer Note:</strong> {selectedOrder.specialInstructions}
              </div>
            )}

            {/* Files & Preview */}
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Attached Documents</p>
              {previewError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">{previewError}</div>
              )}
              {filesForOrder.map((f) => (
                <div key={f.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <FileText className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-slate-900 break-all">{f.fileName}</p>
                        <p className="text-[11px] text-slate-600">
                          {f.copies}x · {f.colorMode} · {f.paperSize} · {f.sides} · Pages: {f.pageSelection || 'All'} ({f.pageCount}p)
                        </p>
                        {(f.stapling || f.binding || f.lamination) && (
                          <p className="text-[11px] text-emerald-700 font-medium">
                            {[f.stapling && 'Stapling', f.binding && 'Binding', f.lamination && 'Lamination']
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                        {f.specialInstructions && (
                          <p className="text-[11px] text-amber-800 mt-0.5">Note: {f.specialInstructions}</p>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void openFileSigned(f.storageFileId, 'inline')}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Eye className="h-3 w-3" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void openFileSigned(f.storageFileId, 'attachment')}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      <span>Download</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {!['COMPLETED', 'REJECTED', 'CANCELLED'].includes(selectedOrder.status) && (
              <>
                {/* Workflow Actions */}
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Workflow Actions</p>
                  <div className="flex flex-wrap gap-1.5">
                    {NEXT_ACTIONS.map((act) => (
                      <button
                        key={act.status}
                        type="button"
                        disabled={updatingId === selectedOrder.id || selectedOrder.status === act.status}
                        onClick={() => void updateOrder(selectedOrder, { status: act.status })}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer ${act.style}`}
                      >
                        {act.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={updatingId === selectedOrder.id}
                      onClick={() => void updateOrder(selectedOrder, { status: 'REJECTED', note: 'Rejected by shop counter' })}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>

                {/* Operator & Payment Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                      <UserCheck className="h-3 w-3" /> Assign Operator
                    </label>
                    <select
                      value={selectedOrder.assignedOperatorId || ''}
                      onChange={(e) => {
                        const chosen = staffList.find((s) => s.userId === e.target.value || s.id === e.target.value);
                        void updateOrder(selectedOrder, {
                          assignedOperatorId: e.target.value,
                          assignedOperatorName: chosen?.fullName || 'Owner',
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Shop Owner / Unassigned</option>
                      {staffList.map((st) => (
                        <option key={st.id} value={st.userId || st.id}>
                          {st.fullName} ({st.role.replace('SHOP_', '').replace('PRINT_', '')})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Payment Status
                    </label>
                    <select
                      value={selectedOrder.paymentStatus || 'UNPAID'}
                      onChange={(e) =>
                        void updateOrder(selectedOrder, { paymentStatus: e.target.value as PaymentStatus })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value="UNPAID">Unpaid</option>
                      <option value="PENDING">Pending</option>
                      <option value="PAID">Paid</option>
                      <option value="REFUNDED">Refunded</option>
                    </select>
                  </div>
                </div>

                {/* Final Price Confirmation / Adjustment */}
                <div className="border-t border-slate-100 pt-3 space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                    <IndianRupee className="h-3 w-3" /> Confirm / Adjust Final Price (₹)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                      className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono-num"
                    />
                    <input
                      type="text"
                      value={priceReason}
                      onChange={(e) => setPriceReason(e.target.value)}
                      placeholder="Reason (e.g. extra binding)"
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void updateOrder(selectedOrder, {
                          finalAmountInr: Math.max(0, Number(priceInput) || 0),
                          priceReason: priceReason || 'Confirmed at counter',
                        })
                      }
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>

                {/* Clarification Note */}
                <div className="border-t border-slate-100 pt-3 space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Request Customer Clarification / Counter Message
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={clarificationText}
                      onChange={(e) => setClarificationText(e.target.value)}
                      placeholder="e.g. Page 4 looks blurry, confirm before printing?"
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void updateOrder(selectedOrder, {
                          status: 'AWAITING_CUSTOMER',
                          clarificationNote: clarificationText,
                          note: clarificationText || 'Requested clarification from customer',
                        })
                      }
                      className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 cursor-pointer"
                    >
                      Send Note
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Secure File Preview Modal */}
      {previewData && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Printer className="h-4 w-4 text-emerald-600" />
                <span className="text-sm font-bold text-slate-900">{previewData.fileName}</span>
                <span className="text-[11px] text-slate-500">· Signed Private Preview (120s)</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 overflow-auto p-4 flex items-center justify-center min-h-[420px]">
              {previewData.mimeType.startsWith('image/') ? (
                <img src={previewData.url} alt={previewData.fileName} className="max-h-[75vh] object-contain rounded-lg shadow" />
              ) : previewData.mimeType.includes('pdf') || previewData.fileName.toLowerCase().endsWith('.pdf') ? (
                <iframe src={previewData.url} title={previewData.fileName} className="w-full h-[72vh] rounded-lg bg-white border border-slate-200" />
              ) : (
                <div className="text-center space-y-3 p-8 bg-white rounded-xl border border-slate-200">
                  <FileText className="h-10 w-10 text-emerald-600 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900">Inline browser preview is not supported for this document format.</p>
                  <a
                    href={previewData.url}
                    download={previewData.fileName}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download File to Print</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
