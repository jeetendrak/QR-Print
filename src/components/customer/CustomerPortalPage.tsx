import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bell,
  Download,
  ExternalLink,
  Heart,
  LogOut,
  Package,
  RefreshCw,
  ShieldAlert,
  User,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { db, formatTimestamp, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatInr } from '../../lib/pricing';
import { downloadOrderReceiptPdf } from '../../lib/qrExport';
import { navigateTo } from '../../lib/router';
import { OrderStatusBadge } from '../StatusBadge';
import type { NotificationRecord, PrintOrder, ShopFollower } from '../../types/qrprint';

type CustomerTab = 'ORDERS' | 'SHOPS' | 'NOTIFICATIONS' | 'SETTINGS';

export function CustomerPortalPage() {
  const { firebaseUser, profile, signInWithGoogle, logout, refreshAccountData } = useAuth();
  const [tab, setTab] = useState<CustomerTab>('ORDERS');
  const [orders, setOrders] = useState<PrintOrder[]>([]);
  const [followers, setFollowers] = useState<ShopFollower[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [mobile, setMobile] = useState(profile?.mobile || '');
  const [notifyEmail, setNotifyEmail] = useState(profile?.notifyEmail ?? true);
  const [notifyPush, setNotifyPush] = useState(profile?.notifyPush ?? true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setMobile(profile.mobile || '');
      setNotifyEmail(profile.notifyEmail ?? true);
      setNotifyPush(profile.notifyPush ?? true);
    }
  }, [profile]);

  const loadCustomerData = useCallback(async () => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ordSnap, folSnap, notifSnap] = await Promise.all([
        getDocs(query(collection(db, 'orders'), where('customerId', '==', firebaseUser.uid))),
        getDocs(query(collection(db, 'shopFollowers'), where('customerId', '==', firebaseUser.uid))),
        getDocs(query(collection(db, 'notifications'), where('recipientUserId', '==', firebaseUser.uid))),
      ]);
      setOrders(ordSnap.docs.map((d) => d.data() as PrintOrder).reverse());
      setFollowers(folSnap.docs.map((d) => d.data() as ShopFollower));
      setNotifications(notifSnap.docs.map((d) => d.data() as NotificationRecord).reverse());
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'customer_portal');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadCustomerData();
  }, [loadCustomerData]);

  const cancelOrder = async (order: PrintOrder) => {
    try {
      const nowIso = new Date().toISOString();
      const history = [
        ...(order.statusHistory || []),
        {
          status: 'CANCELLED' as const,
          changedBy: profile?.fullName || 'Customer',
          note: 'Cancelled by customer from Customer Portal.',
          timestamp: nowIso,
        },
      ];
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'CANCELLED',
        statusHistory: history,
        updatedAt: serverTimestamp(),
      });
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: 'CANCELLED', statusHistory: history } : o))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const unfollowShop = async (fol: ShopFollower) => {
    try {
      await deleteDoc(doc(db, 'shopFollowers', fol.id));
      setFollowers((prev) => prev.filter((f) => f.id !== fol.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `shopFollowers/${fol.id}`);
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        fullName: fullName.trim() || 'Customer',
        mobile: mobile.trim(),
        notifyEmail,
        notifyPush,
        updatedAt: serverTimestamp(),
      });
      await refreshAccountData();
      setProfileMsg('Profile and notification preferences saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
      setProfileMsg('Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const downloadDataExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile,
      orders,
      followedShops: followers,
      notifications,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qrprint-account-export-${firebaseUser?.uid.slice(0, 6)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const requestAccountDeletion = async () => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        status: 'DELETION_REQUESTED',
        updatedAt: serverTimestamp(),
      });
      await refreshAccountData();
      setProfileMsg('Account deletion request logged for Super Admin processing.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    }
  };

  if (!firebaseUser) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <User className="h-10 w-10 text-emerald-600 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-900">Customer Portal</h1>
        <p className="text-sm text-slate-600">
          Sign in with Google to view your print order history, follow favorite shops, and reorder in one tap.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => signInWithGoogle('CUSTOMER')}
            className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            Sign In with Google
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/track')}
            className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            Track Guest Order Instead
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Customer Portal</p>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5">
            Welcome, {profile?.fullName || firebaseUser.displayName}
          </h1>
          <p className="text-xs text-slate-500">{firebaseUser.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigateTo('/find-shops')}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            Find Nearby Print Shops
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'ORDERS', label: `My Orders (${orders.length})`, icon: Package },
          { id: 'SHOPS', label: `Followed Shops (${followers.length})`, icon: Heart },
          { id: 'NOTIFICATIONS', label: `Notifications (${notifications.length})`, icon: Bell },
          { id: 'SETTINGS', label: 'Profile & Privacy', icon: User },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as CustomerTab)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold border cursor-pointer ${
                tab === item.id
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading your QRPrint activity...
        </div>
      ) : (
        <>
          {tab === 'ORDERS' && (
            <div className="space-y-3">
              {orders.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3">
                  <Package className="h-8 w-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">No print orders yet</p>
                  <button
                    type="button"
                    onClick={() => navigateTo('/find-shops')}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Find a Shop & Send Files
                  </button>
                </div>
              ) : (
                orders.map((ord) => {
                  const canCancel = !['PROCESSING', 'READY_FOR_COLLECTION', 'COMPLETED', 'REJECTED', 'CANCELLED'].includes(ord.status);
                  return (
                    <div key={ord.id} className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono-num text-sm font-bold text-slate-900">{ord.orderCode}</span>
                          <OrderStatusBadge status={ord.status} />
                        </div>
                        <p className="text-xs text-slate-600">
                          {ord.shopName} · {ord.fileCount ?? 1} file(s) · {ord.totalPages ?? 1} pages · {formatTimestamp(ord.createdAt)}
                        </p>
                        {ord.clarificationNote && (
                          <p className="text-xs text-amber-800 bg-amber-50 rounded-md px-2.5 py-1 inline-block mt-1">
                            Shop note: {ord.clarificationNote}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-extrabold text-slate-900 tabular-nums mr-2">
                          {formatInr(ord.finalAmountInr ?? ord.estimatedAmountInr)}
                        </span>
                        <button
                          type="button"
                          onClick={() => downloadOrderReceiptPdf(ord)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Receipt</span>
                        </button>
                        {ord.shopSlug && (
                          <button
                            type="button"
                            onClick={() => navigateTo(`/shop/${ord.shopSlug}`)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Reorder</span>
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => void cancelOrder(ord)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Cancel</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'SHOPS' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {followers.length === 0 ? (
                <div className="col-span-full rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  You are not following any shops yet. Discover shops from Find Nearby Shops.
                </div>
              ) : (
                followers.map((fol) => (
                  <div key={fol.id} className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">{fol.shopName || fol.shopId}</h2>
                      <p className="text-xs text-slate-500 mt-0.5">/shop/{fol.shopSlug}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      {fol.shopSlug && (
                        <button
                          type="button"
                          onClick={() => navigateTo(`/shop/${fol.shopSlug}`)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          <span>Send Files</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void unfollowShop(fol)}
                        className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Unfollow
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'NOTIFICATIONS' && (
            <div className="space-y-2.5">
              {notifications.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  No notifications yet.
                </div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="rounded-xl border border-slate-200 bg-white p-4 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{n.title}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">{formatTimestamp(n.createdAt)}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'SETTINGS' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={saveProfile} className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">Account & Notification Preferences</h2>
                {profileMsg && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    {profileMsg}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-2 pt-1 text-xs text-slate-700">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={notifyEmail} onChange={(e) => setNotifyEmail(e.target.checked)} />
                    <span>Receive email alerts when print orders are ready</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={notifyPush} onChange={(e) => setNotifyPush(e.target.checked)} />
                    <span>Enable browser notifications</span>
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Preferences'}
                </button>
              </form>

              <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">Privacy & Account Data</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Download a complete JSON export of your profile and print order history, or request permanent account deletion.
                </p>
                <button
                  type="button"
                  onClick={downloadDataExport}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download My Account Data (JSON)</span>
                </button>
                <div className="border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={profile?.status === 'DELETION_REQUESTED'}
                    onClick={requestAccountDeletion}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>
                      {profile?.status === 'DELETION_REQUESTED'
                        ? 'Deletion Request Pending Admin Review'
                        : 'Request Account Deletion'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
