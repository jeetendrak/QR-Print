import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  CreditCard,
  ExternalLink,
  FileText,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Printer,
  QrCode,
  Settings,
  Sliders,
  Store,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { db, handleFirestoreError, OperationType, timestampToMs } from '../../lib/firebase';
import { resolveShopEntitlements } from '../../lib/plans';
import { formatInr } from '../../lib/pricing';
import { navigateTo } from '../../lib/router';
import { BrandLogo } from '../BrandLogo';
import { OrderStatusBadge } from '../StatusBadge';
import { ShopOrdersSection } from './ShopOrdersSection';
import {
  ShopCustomersSection,
  ShopFilesSection,
  ShopPricingSection,
  ShopQrSection,
  ShopServicesSection,
} from './ShopOpsSections';
import {
  ShopNotificationsSection,
  ShopProfileSection,
  ShopReportsSection,
  ShopSettingsSection,
  ShopStaffSection,
  ShopSubscriptionSection,
} from './ShopAdminSections';
import type {
  DeletionAuditItem,
  IntegrationStatus,
  NotificationRecord,
  OrderFileItem,
  PaymentRecord,
  PrintOrder,
  PrinterDevice,
  QRCodeRecord,
  ShopBranch,
  ShopCustomer,
  ShopPricing,
  ShopService,
  ShopStaff,
  ShopSubscription,
} from '../../types/qrprint';

type ShopSection =
  | 'DASHBOARD'
  | 'ORDERS'
  | 'FILES'
  | 'CUSTOMERS'
  | 'QR'
  | 'SERVICES'
  | 'PRICING'
  | 'STAFF'
  | 'REPORTS'
  | 'NOTIFICATIONS'
  | 'PROFILE'
  | 'SUBSCRIPTION'
  | 'SETTINGS';

export function ShopDashboardPage() {
  const {
    firebaseUser,
    myShops,
    activeShop,
    setActiveShopId,
    staffMemberships,
    plans,
    signInWithGoogle,
    logout,
    getIdToken,
  } = useAuth();

  const [section, setSection] = useState<ShopSection>('DASHBOARD');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [orders, setOrders] = useState<PrintOrder[]>([]);
  const [orderFiles, setOrderFiles] = useState<OrderFileItem[]>([]);
  const [customers, setCustomers] = useState<ShopCustomer[]>([]);
  const [qrCodes, setQrCodes] = useState<QRCodeRecord[]>([]);
  const [services, setServices] = useState<ShopService[]>([]);
  const [pricing, setPricing] = useState<ShopPricing | null>(null);
  const [staffList, setStaffList] = useState<ShopStaff[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [branches, setBranches] = useState<ShopBranch[]>([]);
  const [printers, setPrinters] = useState<PrinterDevice[]>([]);
  const [subscription, setSubscription] = useState<ShopSubscription | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [audits, setAudits] = useState<DeletionAuditItem[]>([]);
  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatus | null>(null);

  const isOwner = Boolean(activeShop && firebaseUser && activeShop.ownerId === firebaseUser.uid);
  const staffMembership = staffMemberships.find((s) => s.shopId === activeShop?.id);
  const isOperatorOnly = !isOwner && staffMembership?.role === 'PRINT_OPERATOR';

  const loadShopWorkspace = useCallback(async () => {
    if (!activeShop || !firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const token = await getIdToken();
      const [
        fsOrdersSnap,
        fsFilesSnap,
        custSnap,
        qrSnap,
        svcSnap,
        priceSnap,
        staffSnap,
        notifSnap,
        branchSnap,
        printerSnap,
        subSnap,
        paySnap,
        guestOrdersRes,
        auditRes,
        intRes,
      ] = await Promise.all([
        getDocs(query(collection(db, 'orders'), where('shopId', '==', activeShop.id))),
        getDocs(query(collection(db, 'orderFiles'), where('shopId', '==', activeShop.id))),
        getDocs(query(collection(db, 'customers'), where('shopId', '==', activeShop.id))),
        getDocs(
          activeShop.ownerId === firebaseUser.uid
            ? query(collection(db, 'qrCodes'), where('shopId', '==', activeShop.id), where('ownerId', '==', firebaseUser.uid))
            : query(collection(db, 'qrCodes'), where('shopId', '==', activeShop.id), where('isActive', '==', true))
        ),
        getDocs(
          activeShop.ownerId === firebaseUser.uid
            ? query(collection(db, 'shopServices'), where('shopId', '==', activeShop.id), where('ownerId', '==', firebaseUser.uid))
            : query(collection(db, 'shopServices'), where('shopId', '==', activeShop.id), where('isEnabled', '==', true))
        ),
        getDoc(doc(db, 'shopPricing', activeShop.id)),
        getDocs(query(collection(db, 'shopStaff'), where('shopId', '==', activeShop.id))).catch(() => null),
        getDocs(query(collection(db, 'notifications'), where('recipientUserId', '==', firebaseUser.uid))),
        getDocs(query(collection(db, 'shopBranches'), where('shopId', '==', activeShop.id))),
        getDocs(query(collection(db, 'printerDevices'), where('shopId', '==', activeShop.id))),
        getDoc(doc(db, 'subscriptions', `${activeShop.id}_sub`)).catch(() => null),
        getDocs(query(collection(db, 'payments'), where('shopId', '==', activeShop.id))).catch(() => null),
        fetch(`/api/shops/${encodeURIComponent(activeShop.id)}/guest-orders`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
          .then((r) => (r.ok ? r.json() : { orders: [] }))
          .catch(() => ({ orders: [] })),
        fetch(`/api/storage/deletion-audit?shopId=${encodeURIComponent(activeShop.id)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
          .then((r) => (r.ok ? r.json() : { entries: [] }))
          .catch(() => ({ entries: [] })),
        fetch('/api/integrations/status')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      const fsOrders = fsOrdersSnap.docs.map((d) => d.data() as PrintOrder);
      const guestOrders = (guestOrdersRes.orders || []) as PrintOrder[];
      const mergedOrders = [...guestOrders, ...fsOrders].sort(
        (a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt)
      );
      setOrders(mergedOrders);

      // Combine Firestore orderFiles + guest inline files for Files view
      const fsFiles = fsFilesSnap.docs.map((d) => d.data() as OrderFileItem);
      const guestFiles: OrderFileItem[] = [];
      guestOrders.forEach((go) => {
        const inline = (go as PrintOrder & { files?: OrderFileItem[] }).files || [];
        inline.forEach((f) =>
          guestFiles.push({
            ...f,
            orderId: go.id,
            shopId: go.shopId,
            customerId: go.customerId,
            deletionStatus: f.deletionStatus || 'RETENTION_LOCKED',
            createdAt: go.createdAt,
          })
        );
      });
      setOrderFiles([...guestFiles, ...fsFiles]);

      setCustomers(custSnap.docs.map((d) => d.data() as ShopCustomer));
      setQrCodes(qrSnap.docs.map((d) => d.data() as QRCodeRecord));
      setServices(svcSnap.docs.map((d) => d.data() as ShopService));
      setPricing(priceSnap.exists() ? (priceSnap.data() as ShopPricing) : null);
      if (staffSnap) setStaffList(staffSnap.docs.map((d) => d.data() as ShopStaff));
      setNotifications(notifSnap.docs.map((d) => d.data() as NotificationRecord).reverse());
      setBranches(branchSnap.docs.map((d) => d.data() as ShopBranch));
      setPrinters(printerSnap.docs.map((d) => d.data() as PrinterDevice));
      if (subSnap && subSnap.exists()) setSubscription(subSnap.data() as ShopSubscription);
      if (paySnap) setPayments(paySnap.docs.map((d) => d.data() as PaymentRecord));
      setAudits(auditRes.entries || []);
      setIntegrationStatus(intRes);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `shop_dashboard/${activeShop.id}`);
    } finally {
      setLoading(false);
    }
  }, [activeShop, firebaseUser, getIdToken]);

  useEffect(() => {
    void loadShopWorkspace();
  }, [loadShopWorkspace]);

  const entitlements = useMemo(
    () => resolveShopEntitlements(activeShop, subscription, plans),
    [activeShop, subscription, plans]
  );

  const kpis = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();

    const todayOrders = orders.filter((o) => timestampToMs(o.createdAt) >= todayMs).length;
    const pendingOrders = orders.filter((o) =>
      ['NEW', 'UNDER_REVIEW', 'AWAITING_CUSTOMER', 'ACCEPTED', 'PAYMENT_PENDING', 'PROCESSING'].includes(o.status)
    ).length;
    const completedOrders = orders.filter((o) => o.status === 'COMPLETED').length;
    const revenueInr = orders
      .filter((o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + (o.finalAmountInr ?? o.estimatedAmountInr ?? 0), 0);

    return { todayOrders, pendingOrders, completedOrders, revenueInr };
  }, [orders]);

  if (!firebaseUser) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <Store className="h-10 w-10 text-emerald-600 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-900">Shop Owner & Staff Dashboard</h1>
        <p className="text-sm text-slate-600">Sign in with your Google Shop Owner or Staff account to continue.</p>
        <button
          type="button"
          onClick={() => signInWithGoogle('SHOP_OWNER')}
          className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  if (!activeShop) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <Store className="h-10 w-10 text-emerald-600 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-900">No Shop Linked Yet</h1>
        <p className="text-sm text-slate-600">
          Your account ({firebaseUser.email}) does not own or belong to a registered printing shop yet.
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => navigateTo('/register-shop')}
            className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Register Your Printing Shop
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/customer')}
            className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-800 cursor-pointer"
          >
            Open Customer Portal
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: ShopSection; label: string; icon: typeof LayoutDashboard; restrictedForOperator?: boolean }> = [
    { id: 'DASHBOARD', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'ORDERS', label: `Print Requests (${kpis.pendingOrders})`, icon: Inbox },
    { id: 'FILES', label: 'Files', icon: FileText },
    { id: 'CUSTOMERS', label: 'Customers', icon: Users },
    { id: 'QR', label: 'QR Management', icon: QrCode },
    { id: 'SERVICES', label: 'Printing Services', icon: Printer },
    { id: 'PRICING', label: 'Pricing Engine', icon: Sliders, restrictedForOperator: true },
    { id: 'STAFF', label: 'Staff Management', icon: UserCog, restrictedForOperator: true },
    { id: 'REPORTS', label: 'Reports & Analytics', icon: BarChart3 },
    { id: 'NOTIFICATIONS', label: 'Notifications', icon: Bell },
    { id: 'PROFILE', label: 'Shop Profile', icon: Store, restrictedForOperator: true },
    { id: 'SUBSCRIPTION', label: 'Subscription', icon: CreditCard, restrictedForOperator: true },
    { id: 'SETTINGS', label: 'Settings', icon: Settings, restrictedForOperator: true },
  ];

  const visibleNav = navItems.filter((item) => !isOperatorOnly || !item.restrictedForOperator);

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar */}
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

        {myShops.length > 1 && (
          <div className="p-3 border-b border-slate-800">
            <select
              value={activeShop.id}
              onChange={(e) => setActiveShopId(e.target.value)}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
            >
              {myShops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shopName}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => navigateTo(`/shop/${activeShop.slug}`)}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-semibold text-emerald-400 hover:bg-slate-800 cursor-pointer"
          >
            <span>Public QR Upload Page</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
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

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSidebarOpen(true)} className="lg:hidden p-1.5 text-slate-700">
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-sm font-bold text-slate-900 truncate">{activeShop.shopName}</h1>
              <p className="text-[11px] text-slate-500">
                Plan: {entitlements.plan.name} · Orders: {orders.length}/{entitlements.plan.monthlyOrderLimit} ·{' '}
                {isOperatorOnly ? 'Print Operator' : isOwner ? 'Owner' : 'Shop Manager'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {activeShop.approvalStatus === 'PENDING' && (
              <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1">
                Awaiting Admin Approval
              </span>
            )}
            <button
              type="button"
              onClick={() => setSection('ORDERS')}
              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap cursor-pointer"
            >
              Open Print Queue ({kpis.pendingOrders})
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {entitlements.upgradeReason && !isOperatorOnly && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
              <span>{entitlements.upgradeReason}</span>
              <button
                type="button"
                onClick={() => setSection('SUBSCRIPTION')}
                className="rounded-lg bg-amber-900 px-3 py-1.5 font-semibold text-white cursor-pointer"
              >
                Upgrade Plan
              </button>
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              Loading shop workspace...
            </div>
          ) : (
            <>
              {section === 'DASHBOARD' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Today’s Orders</p>
                      <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{kpis.todayOrders}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Active / Pending Queue</p>
                      <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{kpis.pendingOrders}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Completed Prints</p>
                      <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{kpis.completedOrders}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Total Order Value</p>
                      <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{formatInr(kpis.revenueInr)}</p>
                    </div>
                  </div>

                  {/* Quick Recent Orders + Usage Meter */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-slate-900">Recent Print Requests</h2>
                        <button
                          type="button"
                          onClick={() => setSection('ORDERS')}
                          className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          View All
                        </button>
                      </div>
                      {orders.length === 0 ? (
                        <p className="text-xs text-slate-500 py-6 text-center">
                          Share your counter QR code to start receiving customer files!
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {orders.slice(0, 5).map((ord) => (
                            <div key={ord.id} className="py-3 flex items-center justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono-num text-xs font-bold text-slate-900">{ord.orderCode}</span>
                                  <OrderStatusBadge status={ord.status} />
                                </div>
                                <p className="text-xs text-slate-600 mt-0.5">
                                  {ord.customerName} · {ord.fileCount ?? 1} file(s)
                                </p>
                              </div>
                              <span className="font-bold text-sm text-slate-900 tabular-nums">
                                {formatInr(ord.finalAmountInr ?? ord.estimatedAmountInr)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                      <h2 className="text-base font-bold text-slate-900">Plan Quota Usage</h2>
                      <div className="space-y-3 text-xs">
                        <div>
                          <div className="flex justify-between font-medium mb-1">
                            <span>Monthly Orders</span>
                            <span className="tabular-nums">
                              {orders.length} / {entitlements.plan.monthlyOrderLimit}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-emerald-600"
                              style={{
                                width: `${Math.min(100, (orders.length / Math.max(1, entitlements.plan.monthlyOrderLimit)) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between font-medium mb-1">
                            <span>QR Codes</span>
                            <span className="tabular-nums">
                              {qrCodes.length} / {entitlements.plan.qrLimit}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-slate-900"
                              style={{
                                width: `${Math.min(100, (qrCodes.length / Math.max(1, entitlements.plan.qrLimit)) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between font-medium mb-1">
                            <span>Storage Used</span>
                            <span className="tabular-nums">
                              {entitlements.storageUsedMb} / {entitlements.plan.storageLimitMb} MB
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-teal-600"
                              style={{
                                width: `${Math.min(100, (entitlements.storageUsedMb / Math.max(1, entitlements.plan.storageLimitMb)) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                      {!isOperatorOnly && (
                        <button
                          type="button"
                          onClick={() => setSection('SUBSCRIPTION')}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          Manage Subscription
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {section === 'ORDERS' && (
                <ShopOrdersSection
                  shop={activeShop}
                  orders={orders}
                  orderFiles={orderFiles}
                  staffList={staffList}
                  onRefresh={loadShopWorkspace}
                />
              )}

              {section === 'FILES' && (
                <ShopFilesSection shop={activeShop} files={orderFiles} audits={audits} onRefresh={loadShopWorkspace} />
              )}

              {section === 'CUSTOMERS' && (
                <ShopCustomersSection customers={customers} onRefresh={loadShopWorkspace} />
              )}

              {section === 'QR' && (
                <ShopQrSection
                  shop={activeShop}
                  qrCodes={qrCodes}
                  canAddQr={entitlements.canAddQrCode(qrCodes.length)}
                  qrLimit={entitlements.plan.qrLimit}
                  onRefresh={loadShopWorkspace}
                  onRequestUpgrade={() => setSection('SUBSCRIPTION')}
                />
              )}

              {section === 'SERVICES' && (
                <ShopServicesSection shop={activeShop} services={services} onRefresh={loadShopWorkspace} />
              )}

              {section === 'PRICING' && !isOperatorOnly && (
                <ShopPricingSection shop={activeShop} pricing={pricing} onRefresh={loadShopWorkspace} />
              )}

              {section === 'STAFF' && !isOperatorOnly && (
                <ShopStaffSection
                  shop={activeShop}
                  staffList={staffList}
                  canAddStaff={entitlements.canAddStaff(staffList.length)}
                  staffLimit={entitlements.plan.staffLimit}
                  onRefresh={loadShopWorkspace}
                  onRequestUpgrade={() => setSection('SUBSCRIPTION')}
                />
              )}

              {section === 'REPORTS' && <ShopReportsSection shop={activeShop} orders={orders} />}

              {section === 'NOTIFICATIONS' && (
                <ShopNotificationsSection
                  notifications={notifications}
                  onMarkRead={async (n) => {
                    await updateDoc(doc(db, 'notifications', n.id), {
                      isRead: true,
                      updatedAt: serverTimestamp(),
                    });
                    await loadShopWorkspace();
                  }}
                />
              )}

              {section === 'PROFILE' && !isOperatorOnly && (
                <ShopProfileSection
                  shop={activeShop}
                  branches={branches}
                  canAddBranch={entitlements.canAddBranch(branches.length)}
                  onRefresh={loadShopWorkspace}
                />
              )}

              {section === 'SUBSCRIPTION' && !isOperatorOnly && (
                <ShopSubscriptionSection
                  shop={activeShop}
                  subscription={subscription}
                  entitlements={entitlements}
                  plans={plans}
                  payments={payments}
                  integrationStatus={integrationStatus}
                  onRefresh={loadShopWorkspace}
                />
              )}

              {section === 'SETTINGS' && !isOperatorOnly && (
                <ShopSettingsSection shop={activeShop} printers={printers} onRefresh={loadShopWorkspace} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
