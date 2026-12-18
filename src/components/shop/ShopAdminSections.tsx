import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bell,
  CheckCircle2,
  CreditCard,
  Download,
  Plus,
  Printer,
  Shield,
  Store,
  Trash2,
  Users,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { db, formatTimestamp, generateId, handleFirestoreError, OperationType, timestampToMs } from '../../lib/firebase';
import type { ShopEntitlementStatus } from '../../lib/plans';
import { formatInr } from '../../lib/pricing';
import { downloadSubscriptionInvoicePdf, exportRowsToCsv } from '../../lib/qrExport';
import type {
  IntegrationStatus,
  NotificationRecord,
  PaymentRecord,
  PrintOrder,
  PrinterDevice,
  Shop,
  ShopBranch,
  ShopStaff,
  ShopSubscription,
  SubscriptionPlan,
} from '../../types/qrprint';

// 5. STAFF MANAGEMENT SECTION
export function ShopStaffSection({
  shop,
  staffList,
  canAddStaff,
  staffLimit,
  onRefresh,
  onRequestUpgrade,
}: {
  shop: Shop;
  staffList: ShopStaff[];
  canAddStaff: boolean;
  staffLimit: number;
  onRefresh: () => Promise<void>;
  onRequestUpgrade: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'SHOP_MANAGER' | 'PRINT_OPERATOR'>('PRINT_OPERATOR');
  const [inviting, setInviting] = useState(false);

  const inviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAddStaff || !email.trim()) return;
    setInviting(true);
    const inviteId = `${shop.id}_inv_${Math.random().toString(36).slice(2, 9)}`;
    try {
      await setDoc(doc(db, 'shopStaff', inviteId), {
        id: inviteId,
        shopId: shop.id,
        ownerId: shop.ownerId,
        email: email.trim().toLowerCase(),
        fullName: fullName.trim() || email.split('@')[0],
        role,
        permissions:
          role === 'SHOP_MANAGER'
            ? ['ORDERS', 'FILES', 'SERVICES', 'CUSTOMERS', 'QR']
            : ['ORDERS', 'FILES'],
        status: 'INVITED',
        ordersCompleted: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFullName('');
      setEmail('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `shopStaff/${inviteId}`);
    } finally {
      setInviting(false);
    }
  };

  const toggleStaffStatus = async (st: ShopStaff) => {
    const next = st.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    await updateDoc(doc(db, 'shopStaff', st.id), {
      status: next,
      updatedAt: serverTimestamp(),
    });
    await onRefresh();
  };

  const removeStaff = async (st: ShopStaff) => {
    await deleteDoc(doc(db, 'shopStaff', st.id));
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Staff Management</h2>
          <p className="text-xs text-slate-500">
            Using {staffList.length} of {staffLimit} staff seat(s). Invited staff activate automatically when they sign in with Google.
          </p>
        </div>
        {!canAddStaff && (
          <button
            type="button"
            onClick={onRequestUpgrade}
            className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Upgrade Plan for Staff Seats
          </button>
        )}
      </div>

      {canAddStaff && (
        <form onSubmit={inviteStaff} className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Staff Full Name"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Google Email Address"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as 'SHOP_MANAGER' | 'PRINT_OPERATOR')}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="PRINT_OPERATOR">Print Operator</option>
            <option value="SHOP_MANAGER">Shop Manager</option>
          </select>
          <button
            type="submit"
            disabled={inviting}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{inviting ? 'Inviting...' : 'Invite Staff'}</span>
          </button>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {staffList.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">No staff accounts added yet.</p>
        ) : (
          staffList.map((st) => (
            <div key={st.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">{st.fullName}</p>
                  <p className="text-xs text-slate-500">
                    {st.email} · {st.role} · {st.status}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void toggleStaffStatus(st)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {st.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={() => void removeStaff(st)}
                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// 6. REPORTS & ANALYTICS SECTION
export function ShopReportsSection({ shop, orders }: { shop: Shop; orders: PrintOrder[] }) {
  const dailyData = useMemo(() => {
    const map = new Map<string, { day: string; orders: number; revenueInr: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      map.set(label, { day: label, orders: 0, revenueInr: 0 });
    }
    for (const o of orders) {
      const ms = timestampToMs(o.createdAt);
      if (!ms) continue;
      const label = new Date(ms).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      const row = map.get(label);
      if (row) {
        row.orders += 1;
        if (o.status !== 'REJECTED' && o.status !== 'CANCELLED') {
          row.revenueInr += o.finalAmountInr ?? o.estimatedAmountInr ?? 0;
        }
      }
    }
    return Array.from(map.values());
  }, [orders]);

  const exportCsv = () => {
    exportRowsToCsv(
      `${shop.slug}-orders-report.csv`,
      ['Order Code', 'Customer', 'Status', 'Files', 'Pages', 'Payment Mode', 'Payment Status', 'Amount INR'],
      orders.map((o) => [
        o.orderCode,
        o.customerName,
        o.status,
        o.fileCount ?? 1,
        o.totalPages ?? 1,
        o.paymentMode || 'CASH',
        o.paymentStatus || 'UNPAID',
        o.finalAmountInr ?? o.estimatedAmountInr,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Reports & Analytics</h2>
          <p className="text-xs text-slate-500">7-day order velocity, INR revenue, and CSV export.</p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export Orders CSV</span>
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-4">Daily Revenue (₹) & Order Volume</h3>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="revenueInr" name="Revenue (₹)" fill="#059669" radius={[4, 4, 0, 0]} />
              <Bar dataKey="orders" name="Orders" fill="#0F172A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

// 7. NOTIFICATIONS SECTION
export function ShopNotificationsSection({
  notifications,
  onMarkRead,
}: {
  notifications: NotificationRecord[];
  onMarkRead: (n: NotificationRecord) => Promise<void>;
}) {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-extrabold text-slate-900">Notifications</h2>
      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {notifications.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">No shop notifications yet.</p>
        ) : (
          notifications.map((n) => (
            <div key={n.id} className="p-4 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <Bell className={`h-4 w-4 mt-0.5 ${n.isRead ? 'text-slate-400' : 'text-emerald-600'}`} />
                <div>
                  <p className="text-sm font-bold text-slate-900">{n.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                  <p className="text-[11px] text-slate-400 mt-1">{formatTimestamp(n.createdAt)}</p>
                </div>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => void onMarkRead(n)}
                  className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// 8. SHOP PROFILE & BRANCHES SECTION
export function ShopProfileSection({
  shop,
  branches,
  canAddBranch,
  onRefresh,
}: {
  shop: Shop;
  branches: ShopBranch[];
  canAddBranch: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [form, setForm] = useState(shop);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await updateDoc(doc(db, 'shops', shop.id), {
        shopName: form.shopName.trim(),
        description: (form.description || '').trim(),
        contactPhone: (form.contactPhone || '').trim(),
        address: (form.address || '').trim(),
        city: form.city.trim(),
        state: (form.state || '').trim(),
        pinCode: (form.pinCode || '').trim(),
        openingHours: (form.openingHours || '').trim(),
        weeklyHolidays: (form.weeklyHolidays || '').trim(),
        isOpen: form.isOpen !== false,
        isPublic: form.isPublic,
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
      setMsg('Shop profile updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `shops/${shop.id}`);
    } finally {
      setSaving(false);
    }
  };

  const addBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim() || !canAddBranch) return;
    const bId = generateId('br');
    await setDoc(doc(db, 'shopBranches', bId), {
      id: bId,
      shopId: shop.id,
      ownerId: shop.ownerId,
      branchName: branchName.trim(),
      address: branchAddress.trim(),
      city: shop.city,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setBranchName('');
    setBranchAddress('');
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={saveProfile} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Store className="h-5 w-5 text-emerald-600" />
            <span>Shop Profile</span>
          </h2>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>

        {msg && <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">{msg}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Shop Name</label>
            <input
              type="text"
              required
              value={form.shopName}
              onChange={(e) => setForm({ ...form, shopName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
            <input
              type="text"
              value={form.contactPhone || ''}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
            <input
              type="text"
              required
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Opening Hours</label>
            <input
              type="text"
              value={form.openingHours || ''}
              onChange={(e) => setForm({ ...form, openingHours: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Street Address</label>
            <input
              type="text"
              value={form.address || ''}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1 text-xs text-slate-700">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={form.isOpen !== false} onChange={(e) => setForm({ ...form, isOpen: e.target.checked })} />
            <span>Shop Open Now</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} />
            <span>Visible on Public Find Nearby Shops Map</span>
          </label>
        </div>
      </form>

      {/* Multi-Branch Foundation */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900">Branches ({branches.length})</h3>
        {canAddBranch ? (
          <form onSubmit={addBranch} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              placeholder="Branch Name (e.g. North Campus Annex)"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={branchAddress}
              onChange={(e) => setBranchAddress(e.target.value)}
              placeholder="Branch Address"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
              Add Branch
            </button>
          </form>
        ) : (
          <p className="text-xs text-slate-500">Additional branches require a higher subscription plan.</p>
        )}
        <div className="space-y-2">
          {branches.map((b) => (
            <div key={b.id} className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs flex justify-between">
              <span>
                <strong>{b.branchName}</strong> {b.address ? `· ${b.address}` : ''}
              </span>
              <span className="text-emerald-700 font-semibold">{b.isActive ? 'Active' : 'Inactive'}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// 9. SUBSCRIPTION & RAZORPAY BILLING SECTION
export function ShopSubscriptionSection({
  shop,
  subscription,
  entitlements,
  plans,
  payments,
  integrationStatus,
  onRefresh,
}: {
  shop: Shop;
  subscription: ShopSubscription | null;
  entitlements: ShopEntitlementStatus;
  plans: SubscriptionPlan[];
  payments: PaymentRecord[];
  integrationStatus: IntegrationStatus | null;
  onRefresh: () => Promise<void>;
}) {
  const { firebaseUser, getIdToken } = useAuth();
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [processingPlanId, setProcessingPlanId] = useState<string | null>(null);

  const handleUpgrade = async (targetPlan: SubscriptionPlan) => {
    if (!firebaseUser) return;
    setProcessingPlanId(targetPlan.id);
    setStatusMsg(null);
    const amountInr = billingCycle === 'ANNUAL' ? targetPlan.annualPriceInr : targetPlan.monthlyPriceInr;

    try {
      if (amountInr === 0) {
        const subId = `${shop.id}_sub`;
        await setDoc(doc(db, 'subscriptions', subId), {
          id: subId,
          shopId: shop.id,
          ownerId: shop.ownerId,
          planId: targetPlan.id,
          planCode: targetPlan.code,
          billingCycle: 'FREE',
          status: 'ACTIVE',
          currentPeriodStart: new Date().toISOString(),
          currentPeriodEnd: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
          cancelAtPeriodEnd: false,
          createdAt: subscription?.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await onRefresh();
        setStatusMsg(`Switched to ${targetPlan.name} plan.`);
        return;
      }

      const token = await getIdToken();
      const res = await fetch('/api/payments/razorpay/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          amountInr,
          receipt: `${shop.id.slice(-8)}_${targetPlan.code}`,
          notes: { shopId: shop.id, planId: targetPlan.id, billingCycle },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(
          data.integrationNotConfigured
            ? 'Razorpay live checkout is not configured yet (missing RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET in server environment). Super Admin can assign or upgrade plans manually, or configure Razorpay keys to accept instant online payments.'
            : data.error || 'Could not initiate payment.'
        );
        return;
      }

      // Launch real Razorpay Checkout script when configured
      const RazorpayCtor = (window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
      if (!RazorpayCtor) {
        setStatusMsg('Razorpay Checkout SDK could not load in browser. Ensure checkout.razorpay.com is reachable.');
        return;
      }

      const rzp = new RazorpayCtor({
        key: data.keyId,
        amount: data.razorpayOrder.amount,
        currency: 'INR',
        name: 'QRPrint SaaS',
        description: `${targetPlan.name} (${billingCycle})`,
        order_id: data.razorpayOrder.id,
        handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const verRes = await fetch('/api/payments/razorpay/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(resp),
          });
          const verData = await verRes.json();
          if (verRes.ok && verData.verified) {
            const subId = `${shop.id}_sub`;
            const days = billingCycle === 'ANNUAL' ? 365 : 30;
            await setDoc(doc(db, 'subscriptions', subId), {
              id: subId,
              shopId: shop.id,
              ownerId: shop.ownerId,
              planId: targetPlan.id,
              planCode: targetPlan.code,
              billingCycle,
              status: 'ACTIVE',
              currentPeriodStart: new Date().toISOString(),
              currentPeriodEnd: new Date(Date.now() + days * 86400 * 1000).toISOString(),
              cancelAtPeriodEnd: false,
              createdAt: subscription?.createdAt || serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            const payId = generateId('pay');
            await setDoc(doc(db, 'payments', payId), {
              id: payId,
              paymentCategory: 'SAAS_SUBSCRIPTION',
              shopId: shop.id,
              userId: firebaseUser.uid,
              subscriptionId: subId,
              amountInr,
              currency: 'INR',
              method: 'RAZORPAY',
              status: 'VERIFIED',
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              invoiceNumber: verData.invoiceNumber,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await onRefresh();
            setStatusMsg(`Payment verified! Upgraded to ${targetPlan.name}.`);
          }
        },
      });
      rzp.open();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Subscription update failed.');
    } finally {
      setProcessingPlanId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Subscription & Billing</h2>
          <p className="text-xs text-slate-500">
            Active Plan: <strong>{entitlements.plan.name}</strong> · Status: {entitlements.subscriptionStatus}
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setBillingCycle('MONTHLY')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              billingCycle === 'MONTHLY' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('ANNUAL')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              billingCycle === 'ANNUAL' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Annual
          </button>
        </div>
      </div>

      {integrationStatus && !integrationStatus.razorpayConfigured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          Razorpay checkout credentials are not configured on this server yet (`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`). Paid plan upgrades require Razorpay credentials or Super Admin plan assignment.
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-800">{statusMsg}</div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {plans.map((p) => {
          const isCurrent = entitlements.plan.id === p.id || entitlements.plan.code === p.code;
          const price = billingCycle === 'ANNUAL' ? p.annualPriceInr : p.monthlyPriceInr;
          return (
            <div
              key={p.id}
              className={`rounded-xl border bg-white p-5 flex flex-col justify-between ${
                isCurrent ? 'border-emerald-600 ring-1 ring-emerald-600' : 'border-slate-200'
              }`}
            >
              <div>
                <h3 className="text-base font-bold text-slate-900">{p.name}</h3>
                <p className="text-2xl font-extrabold text-slate-900 mt-2 tabular-nums">
                  {formatInr(price)}
                  <span className="text-xs font-normal text-slate-500">/{billingCycle === 'ANNUAL' ? 'yr' : 'mo'}</span>
                </p>
                <ul className="mt-4 space-y-1.5 text-xs text-slate-600">
                  <li>• {p.monthlyOrderLimit} orders / mo</li>
                  <li>• {p.storageLimitMb} MB storage</li>
                  <li>• {p.qrLimit} QR code(s)</li>
                  <li>• {p.staffLimit} staff seat(s)</li>
                </ul>
              </div>
              <button
                type="button"
                disabled={isCurrent || processingPlanId === p.id}
                onClick={() => void handleUpgrade(p)}
                className={`mt-5 w-full rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
                  isCurrent
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-default'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {isCurrent ? 'Current Plan' : processingPlanId === p.id ? 'Processing...' : price === 0 ? 'Switch to Free' : 'Pay via Razorpay'}
              </button>
            </div>
          );
        })}
      </div>

      {/* Invoice Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-emerald-600" />
          <span>Billing History & Invoices</span>
        </h3>
        {payments.length === 0 ? (
          <p className="text-xs text-slate-500">No subscription payment invoices recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {payments.map((pay) => (
              <div key={pay.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono-num font-bold text-slate-900">{pay.invoiceNumber || pay.id}</span>
                  <span className="text-slate-500"> · {pay.method} · {pay.status}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-slate-900 tabular-nums">{formatInr(pay.amountInr)}</span>
                  <button
                    type="button"
                    onClick={() => downloadSubscriptionInvoicePdf(pay, shop.shopName)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 cursor-pointer"
                  >
                    <Download className="h-3 w-3" /> PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// 10. SETTINGS & PRINTER DEVICE QUEUE FOUNDATION SECTION
export function ShopSettingsSection({
  shop,
  printers,
  onRefresh,
}: {
  shop: Shop;
  printers: PrinterDevice[];
  onRefresh: () => Promise<void>;
}) {
  const [requirePrepayment, setRequirePrepayment] = useState(Boolean(shop.requirePrepayment));
  const [acceptCash, setAcceptCash] = useState(shop.acceptCash !== false);
  const [acceptUpi, setAcceptUpi] = useState(shop.acceptUpi !== false);
  const [acceptOnline, setAcceptOnline] = useState(Boolean(shop.acceptOnline));
  const [upiId, setUpiId] = useState(shop.upiId || '');
  const [maxFileExpiryMinutes, setMaxFileExpiryMinutes] = useState(String(shop.maxFileExpiryMinutes || 60));
  const [retentionHours, setRetentionHours] = useState(String(shop.defaultCompletedRetentionHours || 24));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [printerName, setPrinterName] = useState('');
  const [printerModel, setPrinterModel] = useState('');
  const [supportsColor, setSupportsColor] = useState(false);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await updateDoc(doc(db, 'shops', shop.id), {
        requirePrepayment,
        acceptCash,
        acceptUpi,
        acceptOnline,
        upiId: upiId.trim(),
        maxFileExpiryMinutes: Math.max(5, Math.min(1440, Number(maxFileExpiryMinutes) || 60)),
        defaultCompletedRetentionHours: Math.max(1, Math.min(720, Number(retentionHours) || 24)),
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
      setSaved(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `shops/${shop.id}`);
    } finally {
      setSaving(false);
    }
  };

  const addPrinterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!printerName.trim()) return;
    const devId = generateId('prn');
    await setDoc(doc(db, 'printerDevices', devId), {
      id: devId,
      shopId: shop.id,
      ownerId: shop.ownerId,
      deviceName: printerName.trim(),
      model: printerModel.trim() || 'Standard USB/Network Printer',
      supportsColor,
      supportsDuplex: true,
      connectionStatus: 'AGENT_NOT_LINKED',
      availability: 'IDLE',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setPrinterName('');
    setPrinterModel('');
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={saveSettings} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Shield className="h-5 w-5 text-emerald-600" />
            <span>Payment & Retention Settings</span>
          </h2>
          <button type="submit" disabled={saving} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        {saved && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            <span>Settings updated.</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Max Customer Upload Timer (Minutes)</label>
            <input
              type="number"
              min="5"
              max="1440"
              value={maxFileExpiryMinutes}
              onChange={(e) => setMaxFileExpiryMinutes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Post-Completion File Retention (Hours)</label>
            <input
              type="number"
              min="1"
              max="720"
              value={retentionHours}
              onChange={(e) => setRetentionHours(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Shop Counter UPI ID</label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="shopname@okaxis"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1 text-xs text-slate-700">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={acceptCash} onChange={(e) => setAcceptCash(e.target.checked)} />
            <span>Accept Cash</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={acceptUpi} onChange={(e) => setAcceptUpi(e.target.checked)} />
            <span>Accept UPI</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={acceptOnline} onChange={(e) => setAcceptOnline(e.target.checked)} />
            <span>Accept Online</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={requirePrepayment} onChange={(e) => setRequirePrepayment(e.target.checked)} />
            <span>Require Prepayment Before Printing</span>
          </label>
        </div>
      </form>

      {/* Printer Devices & Print Queue Foundation */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Printer className="h-4 w-4 text-emerald-600" />
            <span>Counter Printer Devices (Local Agent Ready)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Register your counter printers. Note: Direct hardware auto-spools require installing a future local desktop print agent; browser preview & manual print work out of the box.
          </p>
        </div>

        <form onSubmit={addPrinterDevice} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={printerName}
            onChange={(e) => setPrinterName(e.target.value)}
            placeholder="Counter 1 Laser"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={printerModel}
            onChange={(e) => setPrinterModel(e.target.value)}
            placeholder="Canon imageRUNNER 2425"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 px-2">
            <input type="checkbox" checked={supportsColor} onChange={(e) => setSupportsColor(e.target.checked)} />
            <span>Color Printer</span>
          </label>
          <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
            Register Printer
          </button>
        </form>

        <div className="space-y-2">
          {printers.map((p) => (
            <div key={p.id} className="rounded-lg border border-slate-200 px-4 py-3 flex items-center justify-between text-xs">
              <div>
                <p className="font-bold text-slate-900">{p.deviceName}</p>
                <p className="text-slate-500">
                  {p.model} · {p.supportsColor ? 'Color + B&W' : 'Monochrome'}
                </p>
              </div>
              <span className="font-mono-num text-[11px] font-semibold text-slate-600">{p.connectionStatus}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
