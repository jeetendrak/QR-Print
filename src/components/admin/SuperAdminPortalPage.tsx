import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  CheckCircle2,
  Code2,
  CreditCard,
  Download,
  FileCheck,
  FolderTree,
  Globe,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../contexts/AuthContext';
import { db, formatTimestamp, generateId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { DEFAULT_SUBSCRIPTION_PLANS } from '../../lib/plans';
import { formatInr } from '../../lib/pricing';
import { exportRowsToCsv } from '../../lib/qrExport';
import { navigateTo } from '../../lib/router';
import { BrandLogo } from '../BrandLogo';
import { OrderStatusBadge } from '../StatusBadge';
import type {
  AdminRecord,
  AuditLogRecord,
  DeletionAuditItem,
  IntegrationStatus,
  NotificationRecord,
  PaymentRecord,
  PrintOrder,
  Shop,
  ShopSubscription,
  SubscriptionPlan,
  UserProfile,
} from '../../types/qrprint';

type AdminSection =
  | 'OVERVIEW'
  | 'SHOPS'
  | 'CUSTOMERS'
  | 'ADMINS'
  | 'ORDERS'
  | 'PLANS'
  | 'SUBSCRIPTIONS'
  | 'PAYMENTS'
  | 'STORAGE'
  | 'CATEGORIES'
  | 'NOTIFICATIONS'
  | 'REPORTS'
  | 'CONTENT'
  | 'INTEGRATIONS'
  | 'SETTINGS'
  | 'AUDIT';

export function SuperAdminPortalPage() {
  const {
    firebaseUser,
    isAdmin,
    platformSettings,
    signInWithGoogle,
    logout,
    refreshAccountData,
    getIdToken,
  } = useAuth();

  const [section, setSection] = useState<AdminSection>('OVERVIEW');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [shops, setShops] = useState<Shop[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [orders, setOrders] = useState<PrintOrder[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subscriptions, setSubscriptions] = useState<ShopSubscription[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [deletionAudits, setDeletionAudits] = useState<DeletionAuditItem[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [apiDocs, setApiDocs] = useState<{ endpoints?: Array<{ method: string; path: string; auth: string; description: string }> } | null>(null);

  const [shopSearch, setShopSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');

  // Settings / Content states
  const [requireApproval, setRequireApproval] = useState(platformSettings.requireShopApproval);
  const [maxUploadMb, setMaxUploadMb] = useState(String(platformSettings.maxUploadSizeMb || 25));
  const [defaultExpiryMins, setDefaultExpiryMins] = useState(String(platformSettings.defaultFileExpiryMinutes || 30));
  const [allowedFormatsText, setAllowedFormatsText] = useState((platformSettings.allowedFormats || []).join(', '));
  const [categoriesText, setCategoriesText] = useState((platformSettings.shopCategories || []).join(', '));
  const [heroHeadline, setHeroHeadline] = useState(platformSettings.heroHeadline || '');
  const [heroSubheadline, setHeroSubheadline] = useState(platformSettings.heroSubheadline || '');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // New Plan Form
  const [planName, setPlanName] = useState('');
  const [planCode, setPlanCode] = useState('');
  const [planMonthly, setPlanMonthly] = useState('499');
  const [planAnnual, setPlanAnnual] = useState('4990');
  const [planOrders, setPlanOrders] = useState('1000');
  const [planStorageMb, setPlanStorageMb] = useState('5120');
  const [planQr, setPlanQr] = useState('5');
  const [planStaff, setPlanStaff] = useState('4');

  // New Admin Form
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'SUPER_ADMIN' | 'SUPPORT_ADMIN' | 'FINANCE_ADMIN'>('SUPPORT_ADMIN');

  const logAdminAction = useCallback(
    async (action: string, targetType: string, targetId: string, details: string) => {
      if (!firebaseUser) return;
      const logId = generateId('aud');
      await setDoc(doc(db, 'auditLogs', logId), {
        id: logId,
        actorId: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        actorRole: 'SUPER_ADMIN',
        action,
        targetType,
        targetId,
        details,
        createdAt: serverTimestamp(),
      });
    },
    [firebaseUser]
  );

  const loadAdminWorkspace = useCallback(async () => {
    if (!firebaseUser || !isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const token = await getIdToken();
      const [
        shopSnap,
        userSnap,
        adminSnap,
        orderSnap,
        planSnap,
        subSnap,
        paySnap,
        notifSnap,
        auditSnap,
        delAuditRes,
        intRes,
        docsRes,
      ] = await Promise.all([
        getDocs(collection(db, 'shops')),
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'admins')),
        getDocs(collection(db, 'orders')),
        getDocs(collection(db, 'subscriptionPlans')),
        getDocs(collection(db, 'subscriptions')),
        getDocs(collection(db, 'payments')),
        getDocs(collection(db, 'notifications')),
        getDocs(collection(db, 'auditLogs')),
        fetch('/api/storage/deletion-audit', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
          .then((r) => (r.ok ? r.json() : { entries: [] }))
          .catch(() => ({ entries: [] })),
        fetch('/api/integrations/status')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch('/api/docs')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      setShops(shopSnap.docs.map((d) => d.data() as Shop));
      setUsers(userSnap.docs.map((d) => d.data() as UserProfile));
      setAdmins(adminSnap.docs.map((d) => d.data() as AdminRecord));
      setOrders(orderSnap.docs.map((d) => d.data() as PrintOrder));
      setPlans(
        planSnap.empty
          ? DEFAULT_SUBSCRIPTION_PLANS
          : planSnap.docs.map((d) => d.data() as SubscriptionPlan).sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99))
      );
      setSubscriptions(subSnap.docs.map((d) => d.data() as ShopSubscription));
      setPayments(paySnap.docs.map((d) => d.data() as PaymentRecord));
      setNotifications(notifSnap.docs.map((d) => d.data() as NotificationRecord).slice(0, 50));
      setAuditLogs(auditSnap.docs.map((d) => d.data() as AuditLogRecord).slice(0, 100));
      setDeletionAudits(delAuditRes.entries || []);
      setIntegrations(intRes);
      setApiDocs(docsRes);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admin_portal');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, isAdmin, getIdToken]);

  useEffect(() => {
    void loadAdminWorkspace();
  }, [loadAdminWorkspace]);

  const kpis = useMemo(() => {
    const activeShops = shops.filter((s) => s.status === 'ACTIVE' && s.approvalStatus === 'APPROVED').length;
    const pendingShops = shops.filter((s) => s.approvalStatus === 'PENDING').length;
    const totalRevenueInr = payments
      .filter((p) => p.status === 'VERIFIED')
      .reduce((s, p) => s + (p.amountInr || 0), 0);
    return {
      totalShops: shops.length,
      activeShops,
      pendingShops,
      totalUsers: users.length,
      totalOrders: orders.length,
      totalRevenueInr,
    };
  }, [shops, users, orders, payments]);

  const savePlatformSettings = async (message: string) => {
    try {
      const allowedFormats = allowedFormatsText
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const shopCategories = categoriesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await setDoc(doc(db, 'platformSettings', 'global'), {
        id: 'global',
        requireShopApproval: requireApproval,
        allowedFormats: allowedFormats.length > 0 ? allowedFormats : ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png'],
        maxUploadSizeMb: Math.max(1, Math.min(500, Number(maxUploadMb) || 25)),
        defaultFileExpiryMinutes: Math.max(5, Math.min(1440, Number(defaultExpiryMins) || 30)),
        shopCategories: shopCategories.length > 0 ? shopCategories : ['Xerox & Photocopy'],
        heroHeadline: heroHeadline.trim(),
        heroSubheadline: heroSubheadline.trim(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAction('UPDATE_PLATFORM_SETTINGS', 'PlatformSetting', 'global', message);
      await refreshAccountData();
      setStatusBanner(message);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'platformSettings/global');
    }
  };

  const seedDefaultPlans = async () => {
    for (const p of DEFAULT_SUBSCRIPTION_PLANS) {
      await setDoc(doc(db, 'subscriptionPlans', p.id), {
        ...p,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await logAdminAction('SEED_PLANS', 'SubscriptionPlan', 'all', 'Seeded default freemium plans');
    await loadAdminWorkspace();
    setStatusBanner('Default Free, Starter, Professional, and Business plans saved to Firestore.');
  };

  if (!firebaseUser) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <ShieldCheck className="h-10 w-10 text-emerald-600 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-900">QRPrint Super Admin Portal</h1>
        <p className="text-sm text-slate-600">Sign in with an authorized platform administrator Google account.</p>
        <button
          type="button"
          onClick={() => signInWithGoogle('CUSTOMER')}
          className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <ShieldAlert className="h-10 w-10 text-rose-600 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-900">Admin Access Restricted</h1>
        <p className="text-sm text-slate-600">
          Your signed-in email ({firebaseUser.email}) does not hold an active QRPrint platform administrator role.
        </p>
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
        >
          Return to Home
        </button>
      </div>
    );
  }

  const navItems: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'OVERVIEW', label: 'Overview', icon: LayoutDashboard },
    { id: 'SHOPS', label: `Shops (${shops.length})`, icon: Store },
    { id: 'CUSTOMERS', label: `Customers (${users.length})`, icon: Users },
    { id: 'ADMINS', label: 'Platform Staff', icon: UserCog },
    { id: 'ORDERS', label: `Orders (${orders.length})`, icon: Package },
    { id: 'PLANS', label: 'Subscription Plans', icon: FileCheck },
    { id: 'SUBSCRIPTIONS', label: 'Subscriptions', icon: Activity },
    { id: 'PAYMENTS', label: 'Payments', icon: CreditCard },
    { id: 'STORAGE', label: 'Storage & Audit', icon: HardDrive },
    { id: 'CATEGORIES', label: 'Categories', icon: FolderTree },
    { id: 'NOTIFICATIONS', label: 'Notifications', icon: Bell },
    { id: 'REPORTS', label: 'Reports & CSV', icon: BarChart3 },
    { id: 'CONTENT', label: 'Website Content', icon: Globe },
    { id: 'INTEGRATIONS', label: 'Integrations & API', icon: Code2 },
    { id: 'SETTINGS', label: 'Platform Settings', icon: Settings },
    { id: 'AUDIT', label: 'Audit Logs', icon: ShieldCheck },
  ];

  const chartData = shops.slice(0, 8).map((s) => ({
    name: s.shopName.slice(0, 14),
    orders: s.monthlyOrderCount ?? 0,
  }));

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-950 text-slate-200 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
          <button type="button" onClick={() => navigateTo('/')} className="cursor-pointer">
            <BrandLogo dark />
          </button>
          <button type="button" onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  section === item.id ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSidebarOpen(true)} className="lg:hidden p-1.5 text-slate-700">
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-sm font-bold text-slate-900">QRPrint Super Admin</h1>
              <p className="text-[11px] text-slate-500">{firebaseUser.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadAdminWorkspace()}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Refresh Data
          </button>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {statusBanner && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                {statusBanner}
              </span>
              <button type="button" onClick={() => setStatusBanner(null)} className="font-bold">
                ×
              </button>
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              Loading platform metrics...
            </div>
          ) : (
            <>
              {section === 'OVERVIEW' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs text-slate-500">Total Shops</p>
                      <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{kpis.totalShops}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs text-slate-500">Active Approved</p>
                      <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{kpis.activeShops}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs text-slate-500">Pending Approval</p>
                      <p className="text-2xl font-extrabold text-amber-600 mt-1 tabular-nums">{kpis.pendingShops}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs text-slate-500">Registered Users</p>
                      <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{kpis.totalUsers}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs text-slate-500">Verified Payments</p>
                      <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{formatInr(kpis.totalRevenueInr)}</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <h2 className="text-sm font-bold text-slate-900 mb-4">Top Shops by Monthly Orders</h2>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="orders" fill="#059669" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}

              {section === 'SHOPS' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-extrabold text-slate-900">Registered Printing Shops</h2>
                    <input
                      type="text"
                      value={shopSearch}
                      onChange={(e) => setShopSearch(e.target.value)}
                      placeholder="Filter shops by name or city..."
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs w-64"
                    />
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                    {shops
                      .filter(
                        (s) =>
                          !shopSearch.trim() ||
                          s.shopName.toLowerCase().includes(shopSearch.toLowerCase()) ||
                          s.city.toLowerCase().includes(shopSearch.toLowerCase())
                      )
                      .map((s) => (
                        <div key={s.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {s.shopName} <span className="text-xs font-normal text-slate-500">(/shop/{s.slug})</span>
                            </p>
                            <p className="text-xs text-slate-600">
                              {s.city} · Approval: <strong>{s.approvalStatus}</strong> · Status: <strong>{s.status}</strong> · Plan: <strong>{s.planId || 'free'}</strong>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {s.approvalStatus !== 'APPROVED' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await updateDoc(doc(db, 'shops', s.id), { approvalStatus: 'APPROVED', updatedAt: serverTimestamp() });
                                  await logAdminAction('APPROVE_SHOP', 'Shop', s.id, `Approved ${s.shopName}`);
                                  await loadAdminWorkspace();
                                }}
                                className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                const next = s.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
                                await updateDoc(doc(db, 'shops', s.id), { status: next, updatedAt: serverTimestamp() });
                                await logAdminAction('TOGGLE_SHOP_STATUS', 'Shop', s.id, `Set ${s.shopName} to ${next}`);
                                await loadAdminWorkspace();
                              }}
                              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              {s.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                            </button>
                            <select
                              value={s.planId || 'free'}
                              onChange={async (e) => {
                                const nextPlan = e.target.value;
                                await updateDoc(doc(db, 'shops', s.id), { planId: nextPlan, updatedAt: serverTimestamp() });
                                await setDoc(
                                  doc(db, 'subscriptions', `${s.id}_sub`),
                                  {
                                    id: `${s.id}_sub`,
                                    shopId: s.id,
                                    ownerId: s.ownerId,
                                    planId: nextPlan,
                                    planCode: nextPlan.toUpperCase(),
                                    billingCycle: nextPlan === 'free' ? 'FREE' : 'MONTHLY',
                                    status: 'ACTIVE',
                                    createdAt: serverTimestamp(),
                                    updatedAt: serverTimestamp(),
                                  },
                                  { merge: true }
                                );
                                await logAdminAction('CHANGE_SHOP_PLAN', 'Shop', s.id, `Assigned ${nextPlan}`);
                                await loadAdminWorkspace();
                              }}
                              className="rounded-md border border-slate-300 px-2 py-1 text-xs"
                            >
                              {plans.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteDoc(doc(db, 'shops', s.id));
                                await logAdminAction('DELETE_SHOP', 'Shop', s.id, `Deleted ${s.shopName}`);
                                await loadAdminWorkspace();
                              }}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {section === 'CUSTOMERS' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-extrabold text-slate-900">Platform Users & Customers</h2>
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search name or email..."
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs w-64"
                    />
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                    {users
                      .filter(
                        (u) =>
                          !userSearch.trim() ||
                          u.fullName.toLowerCase().includes(userSearch.toLowerCase()) ||
                          u.email.toLowerCase().includes(userSearch.toLowerCase())
                      )
                      .map((u) => (
                        <div key={u.uid} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <p className="text-sm font-bold text-slate-900">{u.fullName}</p>
                            <p className="text-slate-600">
                              {u.email} · Role: {u.role} · Status: <strong>{u.status}</strong>
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const next = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
                                await updateDoc(doc(db, 'users', u.uid), { status: next, updatedAt: serverTimestamp() });
                                await logAdminAction('TOGGLE_USER_STATUS', 'User', u.uid, `Set ${u.email} to ${next}`);
                                await loadAdminWorkspace();
                              }}
                              className="rounded-md border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 cursor-pointer"
                            >
                              {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                            </button>
                            {u.status === 'DELETION_REQUESTED' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteDoc(doc(db, 'users', u.uid));
                                  await logAdminAction('PROCESS_USER_DELETION', 'User', u.uid, `Deleted ${u.email}`);
                                  await loadAdminWorkspace();
                                }}
                                className="rounded-md bg-rose-600 px-2.5 py-1 font-semibold text-white cursor-pointer"
                              >
                                Approve Deletion
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {section === 'ADMINS' && (
                <div className="space-y-4">
                  <h2 className="text-xl font-extrabold text-slate-900">Platform Staff & Admins</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newAdminUid.trim() || !newAdminEmail.trim()) return;
                      await setDoc(doc(db, 'admins', newAdminUid.trim()), {
                        uid: newAdminUid.trim(),
                        email: newAdminEmail.trim(),
                        fullName: newAdminEmail.split('@')[0],
                        adminRole: newAdminRole,
                        permissions: ['ALL'],
                        status: 'ACTIVE',
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp(),
                      });
                      setNewAdminUid('');
                      setNewAdminEmail('');
                      await loadAdminWorkspace();
                    }}
                    className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3"
                  >
                    <input
                      type="text"
                      required
                      value={newAdminUid}
                      onChange={(e) => setNewAdminUid(e.target.value)}
                      placeholder="Firebase User UID"
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      type="email"
                      required
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      placeholder="Admin Google Email"
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <select
                      value={newAdminRole}
                      onChange={(e) => setNewAdminRole(e.target.value as 'SUPER_ADMIN' | 'SUPPORT_ADMIN' | 'FINANCE_ADMIN')}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="SUPPORT_ADMIN">Support Admin</option>
                      <option value="FINANCE_ADMIN">Finance Admin</option>
                      <option value="SUPER_ADMIN">Super Admin</option>
                    </select>
                    <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                      Grant Admin Role
                    </button>
                  </form>
                  <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                    {admins.map((a) => (
                      <div key={a.uid} className="p-4 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-bold text-slate-900">{a.email}</p>
                          <p className="text-slate-500">UID: {a.uid} · Role: {a.adminRole} · {a.status}</p>
                        </div>
                        {a.uid !== firebaseUser.uid && (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteDoc(doc(db, 'admins', a.uid));
                              await loadAdminWorkspace();
                            }}
                            className="text-rose-600 font-semibold cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {section === 'ORDERS' && (
                <div className="space-y-4">
                  <h2 className="text-xl font-extrabold text-slate-900">Platform Orders ({orders.length})</h2>
                  <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                    {orders.map((o) => (
                      <div key={o.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-bold text-slate-900">{o.orderCode}</span>
                            <OrderStatusBadge status={o.status} />
                          </div>
                          <p className="text-slate-600 mt-0.5">
                            {o.shopName} · Customer: {o.customerName} · {formatTimestamp(o.createdAt)}
                          </p>
                        </div>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatInr(o.finalAmountInr ?? o.estimatedAmountInr)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {section === 'PLANS' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-extrabold text-slate-900">Configurable Subscription Plans</h2>
                    <button
                      type="button"
                      onClick={() => void seedDefaultPlans()}
                      className="rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 cursor-pointer"
                    >
                      Seed Default Plans to Firestore
                    </button>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const id = planCode.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || generateId('plan');
                      await setDoc(doc(db, 'subscriptionPlans', id), {
                        id,
                        code: (planCode || id).toUpperCase(),
                        name: planName.trim(),
                        tagline: 'Custom admin plan tier',
                        monthlyPriceInr: Math.max(0, Number(planMonthly) || 0),
                        annualPriceInr: Math.max(0, Number(planAnnual) || 0),
                        trialDays: 14,
                        gracePeriodDays: 5,
                        monthlyOrderLimit: Math.max(1, Number(planOrders) || 500),
                        storageLimitMb: Math.max(1, Number(planStorageMb) || 2048),
                        qrLimit: Math.max(1, Number(planQr) || 3),
                        staffLimit: Math.max(0, Number(planStaff) || 2),
                        branchLimit: 2,
                        customBranding: true,
                        advancedAnalytics: true,
                        isActive: true,
                        sortOrder: plans.length + 1,
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp(),
                      });
                      setPlanName('');
                      setPlanCode('');
                      await loadAdminWorkspace();
                    }}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Create or Update Plan Tier
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label htmlFor="plan-name" className="block text-xs font-semibold text-slate-700 mb-1">
                          Plan Name *
                        </label>
                        <input
                          id="plan-name"
                          type="text"
                          required
                          value={planName}
                          onChange={(e) => setPlanName(e.target.value)}
                          placeholder="e.g. Growth Plan"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="plan-code" className="block text-xs font-semibold text-slate-700 mb-1">
                          Plan Code *
                        </label>
                        <input
                          id="plan-code"
                          type="text"
                          required
                          value={planCode}
                          onChange={(e) => setPlanCode(e.target.value)}
                          placeholder="e.g. PRO"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase focus:border-emerald-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="plan-monthly" className="block text-xs font-semibold text-slate-700 mb-1">
                          Monthly Price (INR ₹)
                        </label>
                        <input
                          id="plan-monthly"
                          type="number"
                          min="0"
                          value={planMonthly}
                          onChange={(e) => setPlanMonthly(e.target.value)}
                          placeholder="499"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num focus:border-emerald-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="plan-annual" className="block text-xs font-semibold text-slate-700 mb-1">
                          Annual Price (INR ₹)
                        </label>
                        <input
                          id="plan-annual"
                          type="number"
                          min="0"
                          value={planAnnual}
                          onChange={(e) => setPlanAnnual(e.target.value)}
                          placeholder="4990"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num focus:border-emerald-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="plan-orders" className="block text-xs font-semibold text-slate-700 mb-1">
                          Monthly Order Limit
                        </label>
                        <input
                          id="plan-orders"
                          type="number"
                          min="1"
                          value={planOrders}
                          onChange={(e) => setPlanOrders(e.target.value)}
                          placeholder="1000"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num focus:border-emerald-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="plan-storage" className="block text-xs font-semibold text-slate-700 mb-1">
                          Storage Limit (MB)
                        </label>
                        <input
                          id="plan-storage"
                          type="number"
                          min="1"
                          value={planStorageMb}
                          onChange={(e) => setPlanStorageMb(e.target.value)}
                          placeholder="5120"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num focus:border-emerald-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="plan-qr" className="block text-xs font-semibold text-slate-700 mb-1">
                          QR Code Limit
                        </label>
                        <input
                          id="plan-qr"
                          type="number"
                          min="1"
                          value={planQr}
                          onChange={(e) => setPlanQr(e.target.value)}
                          placeholder="5"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num focus:border-emerald-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="plan-staff" className="block text-xs font-semibold text-slate-700 mb-1">
                          Staff Member Limit
                        </label>
                        <input
                          id="plan-staff"
                          type="number"
                          min="0"
                          value={planStaff}
                          onChange={(e) => setPlanStaff(e.target.value)}
                          placeholder="4"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num focus:border-emerald-700 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end pt-1 border-t border-slate-100">
                      <button
                        type="submit"
                        className="rounded-lg bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors cursor-pointer"
                      >
                        Save Plan
                      </button>
                    </div>
                  </form>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {plans.map((p) => (
                      <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between text-xs">
                        <div>
                          <p className="text-sm font-bold text-slate-900">{p.name} ({p.code})</p>
                          <p className="text-slate-600">
                            {formatInr(p.monthlyPriceInr)}/mo · {p.monthlyOrderLimit} orders · {p.storageLimitMb} MB · {p.qrLimit} QR · {p.staffLimit} staff
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDoc(doc(db, 'subscriptionPlans', p.id));
                            await loadAdminWorkspace();
                          }}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {section === 'SUBSCRIPTIONS' && (
                <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                  {subscriptions.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-500">No active subscriptions.</p>
                  ) : (
                    subscriptions.map((sub) => (
                      <div key={sub.id} className="p-4 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-bold text-slate-900">Shop: {sub.shopId}</p>
                          <p className="text-slate-500">Plan: {sub.planCode} · Cycle: {sub.billingCycle}</p>
                        </div>
                        <span className="font-semibold text-emerald-700">{sub.status}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {section === 'PAYMENTS' && (
                <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                  {payments.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-500">No payment records logged yet.</p>
                  ) : (
                    payments.map((pay) => (
                      <div key={pay.id} className="p-4 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-mono-num font-bold text-slate-900">{pay.invoiceNumber || pay.id}</p>
                          <p className="text-slate-500">{pay.paymentCategory} · {pay.method} · {pay.status}</p>
                        </div>
                        <span className="font-bold text-slate-900 tabular-nums">{formatInr(pay.amountInr)}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {section === 'STORAGE' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-extrabold text-slate-900">Global Storage & Verified Deletion Audit</h2>
                    <button
                      type="button"
                      onClick={async () => {
                        const token = await getIdToken();
                        await fetch('/api/files/purge-expired', {
                          method: 'POST',
                          headers: token ? { Authorization: `Bearer ${token}` } : {},
                        });
                        await loadAdminWorkspace();
                        setStatusBanner('Platform-wide expired storage purge executed.');
                      }}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      Run Global Purge Now
                    </button>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                    {deletionAudits.length === 0 ? (
                      <p className="p-8 text-center text-xs text-slate-500">No file deletions logged yet.</p>
                    ) : (
                      deletionAudits.map((a) => (
                        <div key={a.id} className="p-3.5 flex items-center justify-between text-xs">
                          <span>
                            <strong>{a.fileName}</strong> · Shop: {a.shopId} · {a.reason}
                          </span>
                          <span className="text-emerald-700 font-semibold">
                            {a.verifiedOnDisk ? 'Verified Removed' : a.status}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {section === 'CATEGORIES' && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                  <h2 className="text-lg font-bold text-slate-900">Shop Categories</h2>
                  <textarea
                    rows={3}
                    value={categoriesText}
                    onChange={(e) => setCategoriesText(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void savePlatformSettings('Shop categories updated.')}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Save Categories
                  </button>
                </div>
              )}

              {section === 'NOTIFICATIONS' && (
                <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-500">No notifications logged.</p>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="p-4 text-xs">
                        <p className="font-bold text-slate-900">{n.title}</p>
                        <p className="text-slate-600">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {section === 'REPORTS' && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                  <h2 className="text-lg font-bold text-slate-900">Platform CSV Reports</h2>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        exportRowsToCsv(
                          'qrprint-shops-export.csv',
                          ['Shop ID', 'Shop Name', 'Slug', 'City', 'Approval', 'Status', 'Plan', 'Monthly Orders'],
                          shops.map((s) => [
                            s.id,
                            s.shopName,
                            s.slug,
                            s.city,
                            s.approvalStatus,
                            s.status,
                            s.planId || 'free',
                            s.monthlyOrderCount ?? 0,
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> Export All Shops CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportRowsToCsv(
                          'qrprint-orders-export.csv',
                          ['Order Code', 'Shop', 'Customer', 'Status', 'Amount INR'],
                          orders.map((o) => [
                            o.orderCode,
                            o.shopName || o.shopId,
                            o.customerName,
                            o.status,
                            o.finalAmountInr ?? o.estimatedAmountInr,
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> Export All Orders CSV
                    </button>
                  </div>
                </div>
              )}

              {section === 'CONTENT' && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                  <h2 className="text-lg font-bold text-slate-900">Public Website Hero Content</h2>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Hero Headline</label>
                    <input
                      type="text"
                      value={heroHeadline}
                      onChange={(e) => setHeroHeadline(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Hero Subheadline</label>
                    <textarea
                      rows={3}
                      value={heroSubheadline}
                      onChange={(e) => setHeroSubheadline(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void savePlatformSettings('Website hero content updated.')}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Publish Content
                  </button>
                </div>
              )}

              {section === 'INTEGRATIONS' && (
                <div className="space-y-6">
                  <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                    <h2 className="text-lg font-bold text-slate-900">Live Integration Status</h2>
                    {integrations && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        {[
                          { label: 'Firebase Auth & DB', ok: integrations.firebaseConfigured },
                          { label: 'Google Maps API', ok: integrations.googleMapsConfigured },
                          { label: 'Razorpay Checkout', ok: integrations.razorpayConfigured },
                          { label: 'Razorpay Webhooks', ok: integrations.razorpayWebhookConfigured },
                          { label: 'Resend Email API', ok: integrations.resendConfigured },
                          { label: 'WhatsApp Business', ok: integrations.whatsappConfigured },
                          { label: 'SMS Gateway', ok: integrations.smsConfigured },
                        ].map((item) => (
                          <div key={item.label} className="rounded-lg border border-slate-200 p-3">
                            <p className="font-semibold text-slate-800">{item.label}</p>
                            <p className={`mt-1 font-bold ${item.ok ? 'text-emerald-700' : 'text-amber-700'}`}>
                              {item.ok ? 'Configured' : 'Not Configured'}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                    <h3 className="text-base font-bold text-slate-900">Platform API Reference (/api/docs)</h3>
                    <div className="divide-y divide-slate-100 text-xs">
                      {(apiDocs?.endpoints || []).map((ep) => (
                        <div key={`${ep.method}-${ep.path}`} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <span className="font-mono-num font-bold text-emerald-700 mr-2">{ep.method}</span>
                            <span className="font-mono-num font-semibold text-slate-900">{ep.path}</span>
                            <p className="text-slate-500 mt-0.5">{ep.description}</p>
                          </div>
                          <span className="text-[11px] font-medium text-slate-500 shrink-0">{ep.auth}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {section === 'SETTINGS' && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                  <h2 className="text-lg font-bold text-slate-900">Global Platform Settings</h2>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <input
                      type="checkbox"
                      checked={requireApproval}
                      onChange={(e) => setRequireApproval(e.target.checked)}
                    />
                    <span>Require Super Admin manual approval before newly registered shops go live</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Max Upload Size (MB)</label>
                      <input
                        type="number"
                        value={maxUploadMb}
                        onChange={(e) => setMaxUploadMb(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Default Upload Timer (Minutes)</label>
                      <input
                        type="number"
                        value={defaultExpiryMins}
                        onChange={(e) => setDefaultExpiryMins(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Allowed Extensions (comma separated)</label>
                      <input
                        type="text"
                        value={allowedFormatsText}
                        onChange={(e) => setAllowedFormatsText(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void savePlatformSettings('Global platform settings saved.')}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Save Global Settings
                  </button>
                </div>
              )}

              {section === 'AUDIT' && (
                <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                  {auditLogs.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-500">No admin audit logs recorded yet.</p>
                  ) : (
                    auditLogs.map((log) => (
                      <div key={log.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-mono-num font-bold text-slate-900">{log.action}</span>
                          <span className="text-slate-600"> · {log.details}</span>
                          <p className="text-[11px] text-slate-400">By: {log.actorEmail || log.actorId}</p>
                        </div>
                        <span className="text-slate-400">{formatTimestamp(log.createdAt)}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
