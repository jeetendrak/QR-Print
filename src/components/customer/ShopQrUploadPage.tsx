import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Info,
  Lock,
  Printer,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { db, generateId, handleFirestoreError, isFirebaseConfigured, OperationType } from '../../lib/firebase';
import { resolveShopEntitlements } from '../../lib/plans';
import {
  calculateOrderPriceSummary,
  formatInr,
  getDefaultShopPricing,
  type PrintItemConfig,
} from '../../lib/pricing';
import { downloadOrderReceiptPdf, generateQrPngDataUrl } from '../../lib/qrExport';
import { BrandBadge } from '../BrandLogo';
import { navigateTo } from '../../lib/router';
import type {
  ColorMode,
  PaperOrientation,
  PaymentMode,
  PrintOrder,
  PrintSides,
  QRCodeRecord,
  Shop,
  ShopPricing,
  ShopService,
  ShopSubscription,
} from '../../types/qrprint';

interface UploadedFileDraft extends PrintItemConfig {
  localId: string;
  storageFileId: string;
  fileType: string;
  sizeBytes: number;
  expiresAtMs: number;
  status: 'UPLOADING' | 'READY' | 'ERROR';
  errorMsg?: string;
}

export function ShopQrUploadPage({ slug }: { slug: string }) {
  const { firebaseUser, profile, isAdmin, platformSettings, plans, getIdToken, signInWithGoogle } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [guestSessionId] = useState(() => {
    const raw =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
    return `gs_${raw}`;
  });
  const [idempotencyKey] = useState(() => `idem_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`);

  const [shop, setShop] = useState<Shop | null>(null);
  const [pricing, setPricing] = useState<ShopPricing | null>(null);
  const [services, setServices] = useState<ShopService[]>([]);
  const [subscription, setSubscription] = useState<ShopSubscription | null>(null);
  const [qrDisabled, setQrDisabled] = useState(false);
  const [loadingShop, setLoadingShop] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [accessMinutes, setAccessMinutes] = useState<number>(30);
  const [customMinutes, setCustomMinutes] = useState<string>('45');
  const [useCustomTimer, setUseCustomTimer] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [files, setFiles] = useState<UploadedFileDraft[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [orderInstructions, setOrderInstructions] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<{
    order: PrintOrder;
    trackingUrl: string;
    qrPng: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (profile) {
      if (!customerName) setCustomerName(profile.fullName || '');
      if (!customerEmail) setCustomerEmail(profile.email || '');
      if (!customerPhone && profile.mobile) setCustomerPhone(profile.mobile);
    }
  }, [profile, customerName, customerEmail, customerPhone]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Purge locally expired drafts visually if upload timer elapses before submit
  useEffect(() => {
    if (submittedOrder) return;
    setFiles((prev) =>
      prev.filter((f) => f.status !== 'READY' || f.expiresAtMs > nowMs)
    );
  }, [nowMs, submittedOrder]);

  useEffect(() => {
    const load = async () => {
      if (!isFirebaseConfigured || !db) {
        setLoadError('Database configuration is missing on this deployment. Add VITE_FIREBASE_* environment variables and redeploy.');
        setLoadingShop(false);
        return;
      }
      setLoadingShop(true);
      setLoadError(null);
      try {
        // 1. Public query matching firestore.rules allow list predicate
        let shopSnap = await getDocs(
          query(
            collection(db, 'shops'),
            where('slug', '==', slug),
            where('approvalStatus', '==', 'APPROVED'),
            where('status', '==', 'ACTIVE'),
            where('isPublic', '==', true)
          )
        );

        // 2. Owner fallback (allows owners to preview pending/private shops)
        if (shopSnap.empty && firebaseUser) {
          shopSnap = await getDocs(
            query(
              collection(db, 'shops'),
              where('slug', '==', slug),
              where('ownerId', '==', firebaseUser.uid)
            )
          );
        }

        // 3. Platform admin fallback
        if (shopSnap.empty && isAdmin) {
          shopSnap = await getDocs(query(collection(db, 'shops'), where('slug', '==', slug)));
        }

        if (shopSnap.empty) {
          setLoadError('Print shop not found, pending approval, or link is currently inactive.');
          setLoadingShop(false);
          return;
        }
        const shopDoc = shopSnap.docs[0].data() as Shop;
        setShop(shopDoc);

        // Check QR code query parameter if customer scanned a specific standee
        const params = new URLSearchParams(window.location.search);
        const qrParam = params.get('qr');
        try {
          const isOwnerOrAdmin = Boolean(isAdmin || (firebaseUser && firebaseUser.uid === shopDoc.ownerId));
          const qrQuery = isAdmin
            ? query(collection(db, 'qrCodes'), where('shopId', '==', shopDoc.id))
            : firebaseUser && firebaseUser.uid === shopDoc.ownerId
              ? query(collection(db, 'qrCodes'), where('shopId', '==', shopDoc.id), where('ownerId', '==', firebaseUser.uid))
              : query(collection(db, 'qrCodes'), where('shopId', '==', shopDoc.id), where('isActive', '==', true));
          const qrSnap = await getDocs(qrQuery);
          const qrList = qrSnap.docs.map((d) => d.data() as QRCodeRecord);
          if (qrParam) {
            const matchedQr = qrList.find((qItem) => qItem.id === qrParam);
            if (isOwnerOrAdmin) {
              if (matchedQr && !matchedQr.isActive) {
                setQrDisabled(true);
              }
            } else if (!matchedQr) {
              setQrDisabled(true);
            } else if (firebaseUser) {
              updateDoc(doc(db, 'qrCodes', matchedQr.id), {
                scanCount: increment(1),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          } else if (isOwnerOrAdmin && qrList.length > 0 && qrList.every((qItem) => !qItem.isActive)) {
            setQrDisabled(true);
          }
        } catch {
          // Do not block shop upload counter if optional QR metadata query fails
        }

        // Load pricing
        const priceSnap = await getDoc(doc(db, 'shopPricing', shopDoc.id));
        if (priceSnap.exists()) {
          setPricing(priceSnap.data() as ShopPricing);
        } else {
          setPricing({
            ...getDefaultShopPricing(shopDoc.id, shopDoc.ownerId),
            createdAt: '',
            updatedAt: '',
          });
        }

        // Load enabled services
        const svcSnap = await getDocs(
          query(collection(db, 'shopServices'), where('shopId', '==', shopDoc.id), where('isEnabled', '==', true))
        );
        setServices(svcSnap.docs.map((d) => d.data() as ShopService));

        // Load subscription if signed in (or owner)
        if (firebaseUser) {
          try {
            const subSnap = await getDoc(doc(db, 'subscriptions', `${shopDoc.id}_sub`));
            if (subSnap.exists()) setSubscription(subSnap.data() as ShopSubscription);
          } catch {
            // Public/guest may not read subscription doc
          }
        }
      } catch (err) {
        const info = handleFirestoreError(err, OperationType.GET, `shops/slug=${slug}`);
        setLoadError(info.error);
      } finally {
        setLoadingShop(false);
      }
    };
    void load();
  }, [slug, firebaseUser, isAdmin]);

  const effectiveAccessMinutes = useMemo(() => {
    const shopCap = shop?.maxFileExpiryMinutes || 120;
    const raw = useCustomTimer ? Number(customMinutes) || 30 : accessMinutes;
    return Math.max(5, Math.min(shopCap, raw));
  }, [accessMinutes, customMinutes, useCustomTimer, shop?.maxFileExpiryMinutes]);

  const entitlements = useMemo(
    () => resolveShopEntitlements(shop, subscription, plans),
    [shop, subscription, plans]
  );

  const countPdfPagesClient = async (file: File): Promise<number> => {
    if (!file.name.toLowerCase().endsWith('.pdf')) return 1;
    try {
      const buf = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
      return Math.max(1, pdfDoc.getPageCount());
    } catch {
      return 1;
    }
  };

  const handleSelectedFiles = useCallback(
    async (fileList: FileList | File[]) => {
      if (!shop) return;
      setSubmitError(null);
      const selected = Array.from(fileList);
      const token = await getIdToken();

      for (const file of selected) {
        const localId = generateId('draft');
        const ext = file.name.split('.').pop()?.toUpperCase() || 'FILE';
        const draftPlaceholder: UploadedFileDraft = {
          localId,
          storageFileId: '',
          fileName: file.name,
          fileType: ext,
          sizeBytes: file.size,
          pageCount: 1,
          copies: 1,
          colorMode: 'BW',
          paperSize: pricing?.supportedSizes?.[0] || 'A4',
          sides: 'SINGLE',
          orientation: 'PORTRAIT',
          pageSelection: 'All Pages',
          collation: true,
          stapling: false,
          binding: false,
          lamination: false,
          specialInstructions: '',
          expiresAtMs: Date.now() + effectiveAccessMinutes * 60 * 1000,
          status: 'UPLOADING',
        };
        setFiles((prev) => [...prev, draftPlaceholder]);

        try {
          const detectedPages = await countPdfPagesClient(file);
          const formData = new FormData();
          formData.append('file', file);
          formData.append('shopId', shop.id);
          formData.append('guestSessionId', guestSessionId);
          formData.append('accessMinutes', String(effectiveAccessMinutes));
          formData.append('pageCount', String(detectedPages));
          formData.append('maxSizeMb', String(platformSettings.maxUploadSizeMb || 25));
          formData.append('allowedFormats', (platformSettings.allowedFormats || ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png']).join(','));

          const headers: HeadersInit = {};
          if (token) headers.Authorization = `Bearer ${token}`;

          const res = await fetch('/api/files/upload', {
            method: 'POST',
            headers,
            body: formData,
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Upload rejected');
          }

          setFiles((prev) =>
            prev.map((item) =>
              item.localId === localId
                ? {
                    ...item,
                    storageFileId: data.fileId,
                    pageCount: Number(data.pageCount) || detectedPages,
                    expiresAtMs: new Date(data.expiresAt).getTime(),
                    status: 'READY',
                  }
                : item
            )
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Upload failed';
          setFiles((prev) =>
            prev.map((item) =>
              item.localId === localId ? { ...item, status: 'ERROR', errorMsg: msg } : item
            )
          );
        }
      }
    },
    [shop, pricing, effectiveAccessMinutes, guestSessionId, platformSettings, getIdToken]
  );

  const removeFile = async (draft: UploadedFileDraft) => {
    setFiles((prev) => prev.filter((f) => f.localId !== draft.localId));
    if (draft.storageFileId) {
      const token = await getIdToken();
      await fetch(`/api/files/${encodeURIComponent(draft.storageFileId)}`, {
        method: 'DELETE',
        headers: {
          'x-guest-session-id': guestSessionId,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      }).catch(() => {});
    }
  };

  const updateFileConfig = (localId: string, patch: Partial<UploadedFileDraft>) => {
    setFiles((prev) => prev.map((f) => (f.localId === localId ? { ...f, ...patch } : f)));
  };

  const applySettingsToAll = (source: UploadedFileDraft) => {
    setFiles((prev) =>
      prev.map((f) => ({
        ...f,
        copies: source.copies,
        colorMode: source.colorMode,
        paperSize: source.paperSize,
        sides: source.sides,
        orientation: source.orientation,
        collation: source.collation,
        stapling: source.stapling,
        binding: source.binding,
        lamination: source.lamination,
      }))
    );
  };

  const readyFiles = useMemo(() => files.filter((f) => f.status === 'READY'), [files]);

  const priceSummary = useMemo(() => {
    if (!pricing) return null;
    return calculateOrderPriceSummary(readyFiles, pricing);
  }, [readyFiles, pricing]);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop || !pricing || !priceSummary) return;
    if (readyFiles.length === 0) {
      setSubmitError('Please upload at least one valid document before submitting.');
      return;
    }
    if (!customerName.trim()) {
      setSubmitError('Please enter your name so the shop knows who to call for pickup.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    try {
      const filesPayload = readyFiles.map((f, idx) => ({
        storageFileId: f.storageFileId,
        fileName: f.fileName,
        fileType: f.fileType,
        fileSizeBytes: f.sizeBytes,
        pageCount: f.pageCount,
        copies: f.copies,
        colorMode: f.colorMode,
        paperSize: f.paperSize,
        sides: f.sides,
        orientation: f.orientation,
        pageSelection: f.pageSelection,
        collation: f.collation,
        stapling: f.stapling,
        binding: f.binding,
        lamination: f.lamination,
        specialInstructions: f.specialInstructions,
        estimatedLineInr: priceSummary.items[idx]?.lineTotalInr || 0,
      }));

      if (!firebaseUser) {
        // Guest order submission via Express server
        const res = await fetch('/api/orders/guest', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-guest-session-id': guestSessionId,
          },
          body: JSON.stringify({
            idempotencyKey,
            guestSessionId,
            shopId: shop.id,
            shopName: shop.shopName,
            shopSlug: shop.slug,
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim(),
            customerEmail: customerEmail.trim(),
            paymentMode,
            specialInstructions: orderInstructions.trim(),
            fileAccessMinutes: effectiveAccessMinutes,
            estimatedAmountInr: priceSummary.grandTotalInr,
            files: filesPayload,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not submit guest print order.');
        const guestOrder = data.order as PrintOrder;
        const trackingUrl = `${window.location.origin}/track/${guestOrder.trackingToken}`;
        const qrPng = await generateQrPngDataUrl(trackingUrl, 320);
        setSubmittedOrder({ order: guestOrder, trackingUrl, qrPng });
      } else {
        // Signed-in customer order stored directly in Firestore + files locked on backend
        const orderId = generateId('ord');
        const orderCode = `QRP-${orderId.slice(-5).toUpperCase()}`;
        const trackingToken = `${orderId}_${Math.random().toString(36).slice(2, 10)}`;
        const nowIso = new Date().toISOString();

        const totalPages = readyFiles.reduce((s, f) => s + f.pageCount * f.copies, 0);
        const totalCopies = readyFiles.reduce((s, f) => s + f.copies, 0);
        const totalBytes = readyFiles.reduce((s, f) => s + f.sizeBytes, 0);

        const orderRecord: PrintOrder = {
          id: orderId,
          orderCode,
          trackingToken,
          shopId: shop.id,
          shopName: shop.shopName,
          shopSlug: shop.slug,
          customerId: firebaseUser.uid,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim() || firebaseUser.email || '',
          customerPhone: customerPhone.trim(),
          isGuest: false,
          status: 'NEW',
          fileCount: readyFiles.length,
          totalPages,
          totalCopies,
          estimatedAmountInr: priceSummary.grandTotalInr,
          finalAmountInr: priceSummary.grandTotalInr,
          paymentMode,
          paymentStatus: 'UNPAID',
          specialInstructions: orderInstructions.trim(),
          fileAccessMinutes: effectiveAccessMinutes,
          statusHistory: [
            {
              status: 'NEW',
              changedBy: customerName.trim(),
              note: 'Order submitted via shop QR page.',
              timestamp: nowIso,
            },
          ],
          priceAdjustmentHistory: [],
        };

        await setDoc(doc(db, 'orders', orderId), {
          ...orderRecord,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        for (let i = 0; i < readyFiles.length; i++) {
          const rf = readyFiles[i];
          const ofId = generateId('of');
          await setDoc(doc(db, 'orderFiles', ofId), {
            id: ofId,
            orderId,
            shopId: shop.id,
            customerId: firebaseUser.uid,
            storageFileId: rf.storageFileId,
            fileName: rf.fileName,
            fileType: rf.fileType,
            fileSizeBytes: rf.sizeBytes,
            pageCount: rf.pageCount,
            copies: rf.copies,
            colorMode: rf.colorMode,
            paperSize: rf.paperSize,
            sides: rf.sides,
            orientation: rf.orientation,
            pageSelection: rf.pageSelection,
            collation: rf.collation,
            stapling: rf.stapling,
            binding: rf.binding,
            lamination: rf.lamination,
            specialInstructions: rf.specialInstructions,
            estimatedLineInr: priceSummary.items[i]?.lineTotalInr || 0,
            expiresAt: new Date(rf.expiresAtMs).toISOString(),
            deletionStatus: 'RETENTION_LOCKED',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // File access session record
        const sessId = generateId('sess');
        await setDoc(doc(db, 'fileAccessSessions', sessId), {
          id: sessId,
          shopId: shop.id,
          customerId: firebaseUser.uid,
          orderId,
          durationMinutes: effectiveAccessMinutes,
          expiresAt: new Date(Date.now() + effectiveAccessMinutes * 60000).toISOString(),
          retentionState: 'ORDER_ACTIVE',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Customer directory record for shop
        const custDocId = `${shop.id}_${firebaseUser.uid}`;
        const custSnap = await getDoc(doc(db, 'customers', custDocId));
        if (custSnap.exists()) {
          await updateDoc(doc(db, 'customers', custDocId), {
            name: customerName.trim(),
            email: customerEmail.trim() || firebaseUser.email || '',
            phone: customerPhone.trim(),
            totalOrders: increment(1),
            totalSpentInr: increment(priceSummary.grandTotalInr),
            lastOrderAt: nowIso,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'customers', custDocId), {
            id: custDocId,
            shopId: shop.id,
            userId: firebaseUser.uid,
            name: customerName.trim(),
            email: customerEmail.trim() || firebaseUser.email || '',
            phone: customerPhone.trim(),
            totalOrders: 1,
            totalSpentInr: priceSummary.grandTotalInr,
            isBlocked: false,
            lastOrderAt: nowIso,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Increment shop usage counters
        await updateDoc(doc(db, 'shops', shop.id), {
          monthlyOrderCount: increment(1),
          storageUsedBytes: increment(totalBytes),
          updatedAt: serverTimestamp(),
        });

        // Notify shop owner in-app
        const notifId = generateId('notif');
        await setDoc(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientUserId: shop.ownerId,
          shopId: shop.id,
          orderId,
          eventType: 'NEW_ORDER',
          channel: 'IN_APP',
          title: `New Print Order ${orderCode}`,
          message: `${customerName.trim()} submitted ${readyFiles.length} file(s) (${formatInr(priceSummary.grandTotalInr)}).`,
          deliveryStatus: 'DELIVERED',
          isRead: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Lock private files on backend
        const token = await getIdToken();
        await fetch('/api/files/lock-order', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'x-guest-session-id': guestSessionId,
          },
          body: JSON.stringify({
            fileIds: readyFiles.map((f) => f.storageFileId),
            orderId,
            shopId: shop.id,
            trackingToken,
            guestSessionId,
          }),
        });

        const trackingUrl = `${window.location.origin}/customer`;
        const qrPng = await generateQrPngDataUrl(trackingUrl, 320);
        setSubmittedOrder({ order: orderRecord, trackingUrl, qrPng });
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingShop) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-slate-500">
        Loading printing shop counter...
      </div>
    );
  }

  if (loadError || !shop) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <AlertCircle className="h-10 w-10 text-rose-600 mx-auto" />
        <h1 className="text-xl font-bold text-slate-900">Shop Unavailable</h1>
        <p className="text-sm text-slate-600">{loadError || 'This shop QR link could not be loaded.'}</p>
        <button
          type="button"
          onClick={() => navigateTo('/find-shops')}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          Find Another Print Shop
        </button>
      </div>
    );
  }

  if (shop.status !== 'ACTIVE' || shop.approvalStatus !== 'APPROVED' || qrDisabled) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <Lock className="h-10 w-10 text-amber-600 mx-auto" />
        <h1 className="text-xl font-bold text-slate-900">{shop.shopName} is currently not accepting QR uploads</h1>
        <p className="text-sm text-slate-600">
          {qrDisabled
            ? 'This counter QR code has been paused or regenerated by the shop owner.'
            : 'This shop is currently inactive or awaiting platform verification.'}
        </p>
        <button
          type="button"
          onClick={() => navigateTo('/find-shops')}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          Browse Active Shops Nearby
        </button>
      </div>
    );
  }

  if (submittedOrder) {
    const { order, trackingUrl, qrPng } = submittedOrder;
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Print Order Submitted</p>
              <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5">Order {order.orderCode}</h1>
              <p className="text-sm text-slate-600 mt-1">
                Sent directly to <strong>{shop.shopName}</strong>. Your files are safely locked for active printing.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
            <div className="sm:col-span-4 flex justify-center">
              <img src={qrPng} alt="Order Tracking QR" className="h-36 w-36 rounded-lg border border-slate-200 bg-white p-1.5" />
            </div>
            <div className="sm:col-span-8 space-y-3">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Estimated Total</span>
                  <span className="text-base font-extrabold text-slate-900 tabular-nums">
                    {formatInr(order.estimatedAmountInr)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Payment Mode</span>
                  <span className="text-sm font-bold text-slate-800">{order.paymentMode}</span>
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-600 block mb-1">Private Order Tracking Link</span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={trackingUrl}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-num text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(trackingUrl);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => downloadOrderReceiptPdf(order)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF Receipt</span>
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setSubmittedOrder(null);
                  setFiles([]);
                }}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Send More Files
              </button>
              <button
                type="button"
                onClick={() =>
                  navigateTo(
                    order.isGuest && order.trackingToken
                      ? `/track/${order.trackingToken}`
                      : '/customer'
                  )
                }
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                Track Live Status
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Shop Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-emerald-700">
            <span className="inline-flex items-center gap-1.5">
              <BrandBadge size={20} />
              Verified QRPrint Counter
            </span>
            <span>·</span>
            <span>{shop.isOpen === false ? 'Currently Closed (Pre-Queue)' : 'Open Now'}</span>
            <span>·</span>
            <span>{shop.city}</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">{shop.shopName}</h1>
          <p className="text-xs text-slate-600">
            {shop.address || shop.city} · Hours: {shop.openingHours || '9 AM – 9 PM'}
            {services.length > 0 ? ` · Services: ${services.map((s) => s.name).join(', ')}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!firebaseUser && (
            <button
              type="button"
              onClick={() => signInWithGoogle('CUSTOMER')}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Sign In with Google (Optional)
            </button>
          )}
          <button
            type="button"
            onClick={() => navigateTo('/track')}
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
          >
            Track Existing Order
          </button>
        </div>
      </div>

      {!entitlements.canAcceptNewOrders && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs font-medium text-amber-900">
          Notice: This shop has reached its monthly plan limit or subscription is paused. Please check with the counter staff before submitting urgent orders.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Upload + Per-File Config */}
        <div className="lg:col-span-8 space-y-5">
          {/* Temporary File Access Timer */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Clock className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-bold text-slate-900">Temporary Upload Access Duration</p>
                <p className="text-[11px] text-slate-500">
                  Unsubmitted files purge automatically when this timer expires. Submitted orders lock files safely until printed.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {[10, 30, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    setUseCustomTimer(false);
                    setAccessMinutes(mins);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                    !useCustomTimer && accessMinutes === mins
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {mins === 60 ? '1 hr' : `${mins}m`}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setUseCustomTimer(true)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                  useCustomTimer
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Custom
              </button>
              {useCustomTimer && (
                <input
                  type="number"
                  min={5}
                  max={shop.maxFileExpiryMinutes || 120}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  className="w-16 rounded-md border border-slate-300 px-2 py-1 text-xs font-mono-num"
                />
              )}
            </div>
          </div>

          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void handleSelectedFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-emerald-600 bg-emerald-50'
                : 'border-slate-300 bg-white hover:border-emerald-500 hover:bg-emerald-50/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={(platformSettings.allowedFormats || ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png'])
                .map((f) => `.${f}`)
                .join(',')}
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleSelectedFiles(e.target.files);
                  e.target.value = '';
                }
              }}
              className="hidden"
            />
            <div className="mx-auto h-12 w-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
              <Upload className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-slate-900">
              Tap to choose files or drag & drop here
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Supported: {(platformSettings.allowedFormats || ['PDF', 'DOCX', 'JPG', 'PNG']).join(', ').toUpperCase()} · Max {platformSettings.maxUploadSizeMb || 25} MB per file
            </p>
            <p className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium mt-2">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Encrypted private storage with automatic security inspection</span>
            </p>
          </div>

          {/* Uploaded File Cards with Independent Settings */}
          {files.length > 0 && (
            <div className="space-y-4">
              {files.map((item, idx) => {
                const secsLeft = Math.max(0, Math.floor((item.expiresAtMs - nowMs) / 1000));
                const minsLeft = Math.floor(secsLeft / 60);
                const remSecs = secsLeft % 60;
                const lineBreakdown = priceSummary?.items[readyFiles.findIndex((r) => r.localId === item.localId)];

                return (
                  <div key={item.localId} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900 break-all">
                            {idx + 1}. {item.fileName}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {item.fileType} · {(item.sizeBytes / 1024).toFixed(0)} KB · {item.pageCount} page{item.pageCount > 1 ? 's' : ''}
                            {item.status === 'READY' && (
                              <>
                                {' '}
                                · Session expires in {minsLeft}:{String(remSecs).padStart(2, '0')}
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {item.status === 'READY' && lineBreakdown && (
                          <span className="text-sm font-extrabold text-emerald-700 tabular-nums">
                            {formatInr(lineBreakdown.lineTotalInr)}
                          </span>
                        )}
                        {files.length > 1 && item.status === 'READY' && (
                          <button
                            type="button"
                            onClick={() => applySettingsToAll(item)}
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Apply to All Files
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeFile(item)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Remove file"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {item.status === 'UPLOADING' && (
                      <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                        Scanning & uploading securely...
                      </div>
                    )}

                    {item.status === 'ERROR' && (
                      <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                        {item.errorMsg || 'Upload failed security validation.'}
                      </div>
                    )}

                    {item.status === 'READY' && (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Copies</label>
                            <input
                              type="number"
                              min={pricing?.minCopies ?? 1}
                              max={pricing?.maxCopies ?? 1000}
                              value={item.copies}
                              onChange={(e) =>
                                updateFileConfig(item.localId, {
                                  copies: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono-num"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Color Mode</label>
                            <select
                              value={item.colorMode}
                              onChange={(e) =>
                                updateFileConfig(item.localId, { colorMode: e.target.value as ColorMode })
                              }
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            >
                              <option value="BW">Black & White</option>
                              <option value="COLOR">Full Color</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Paper Size</label>
                            <select
                              value={item.paperSize}
                              onChange={(e) => updateFileConfig(item.localId, { paperSize: e.target.value })}
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            >
                              {(pricing?.supportedSizes || ['A4', 'A3', 'A5', 'Legal', 'Letter']).map((sz) => (
                                <option key={sz} value={sz}>
                                  {sz}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Print Sides</label>
                            <select
                              value={item.sides}
                              onChange={(e) =>
                                updateFileConfig(item.localId, { sides: e.target.value as PrintSides })
                              }
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            >
                              <option value="SINGLE">Single-Sided (Simplex)</option>
                              <option value="DOUBLE">Double-Sided (Duplex)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Orientation</label>
                            <select
                              value={item.orientation}
                              onChange={(e) =>
                                updateFileConfig(item.localId, {
                                  orientation: e.target.value as PaperOrientation,
                                })
                              }
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            >
                              <option value="PORTRAIT">Portrait</option>
                              <option value="LANDSCAPE">Landscape</option>
                              <option value="AUTO">Auto</option>
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Page Selection (e.g. All Pages or 1-5, 8)
                            </label>
                            <input
                              type="text"
                              value={item.pageSelection}
                              onChange={(e) =>
                                updateFileConfig(item.localId, { pageSelection: e.target.value })
                              }
                              placeholder="All Pages"
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Sheet Summary</label>
                            <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-mono-num text-slate-600">
                              {lineBreakdown
                                ? `${lineBreakdown.totalImpressions} imp · ${lineBreakdown.totalPhysicalSheets} sheets`
                                : '—'}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.collation}
                              onChange={(e) =>
                                updateFileConfig(item.localId, { collation: e.target.checked })
                              }
                            />
                            <span>Collate Copies</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.stapling}
                              onChange={(e) =>
                                updateFileConfig(item.localId, { stapling: e.target.checked })
                              }
                            />
                            <span>Stapling (+{formatInr(pricing?.staplingFee ?? 5)})</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.binding}
                              onChange={(e) =>
                                updateFileConfig(item.localId, { binding: e.target.checked })
                              }
                            />
                            <span>Spiral Binding (+{formatInr(pricing?.bindingFee ?? 40)})</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.lamination}
                              onChange={(e) =>
                                updateFileConfig(item.localId, { lamination: e.target.checked })
                              }
                            />
                            <span>Lamination (+{formatInr(pricing?.laminationFee ?? 25)})</span>
                          </label>
                        </div>

                        <input
                          type="text"
                          value={item.specialInstructions}
                          onChange={(e) =>
                            updateFileConfig(item.localId, { specialInstructions: e.target.value })
                          }
                          placeholder="Optional note for this file (e.g. thick cover sheet, fit to page)"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs focus:bg-white focus:border-emerald-600 focus:outline-none"
                        />
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Price Breakdown & Checkout */}
        <div className="lg:col-span-4 space-y-4">
          <form onSubmit={handleSubmitOrder} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 sticky top-20">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Order Summary</h2>
              <span className="text-xs font-mono-num text-slate-500">{readyFiles.length} file(s)</span>
            </div>

            {priceSummary && readyFiles.length > 0 ? (
              <div className="rounded-xl bg-slate-50 p-4 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Printing ({priceSummary.totalImpressions} impressions / {priceSummary.totalPhysicalSheets} sheets)</span>
                  <span className="font-mono-num font-semibold">{formatInr(priceSummary.printSubtotalInr)}</span>
                </div>
                {priceSummary.addonsTotalInr > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Finishing Add-ons</span>
                    <span className="font-mono-num font-semibold">{formatInr(priceSummary.addonsTotalInr)}</span>
                  </div>
                )}
                {priceSummary.bulkDiscountInr > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Bulk Volume Discount</span>
                    <span className="font-mono-num font-semibold">-{formatInr(priceSummary.bulkDiscountInr)}</span>
                  </div>
                )}
                {priceSummary.minChargeAdjustmentInr > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Minimum Counter Charge</span>
                    <span className="font-mono-num font-semibold">{formatInr(priceSummary.minChargeAdjustmentInr)}</span>
                  </div>
                )}
                {priceSummary.taxInr > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>GST ({pricing?.taxPercent}%)</span>
                    <span className="font-mono-num font-semibold">{formatInr(priceSummary.taxInr)}</span>
                  </div>
                )}
                <div className="border-t border-slate-200 pt-2 flex justify-between items-baseline">
                  <span className="font-bold text-slate-900">Estimated Total</span>
                  <span className="text-xl font-extrabold text-emerald-700 tabular-nums">
                    {formatInr(priceSummary.grandTotalInr)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500 flex items-center gap-2">
                <Info className="h-4 w-4 shrink-0" />
                <span>Upload files to see your instant INR estimate.</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Your Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ananya Verma"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile (Optional)</label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@email.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Preference</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {shop.acceptCash !== false && <option value="CASH">Pay Cash at Counter</option>}
                  {shop.acceptUpi !== false && (
                    <option value="UPI">
                      UPI at Counter {shop.upiId ? `(${shop.upiId})` : ''}
                    </option>
                  )}
                  {shop.acceptOnline && <option value="ONLINE">Online Payment</option>}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Counter Instructions</label>
                <textarea
                  rows={2}
                  value={orderInstructions}
                  onChange={(e) => setOrderInstructions(e.target.value)}
                  placeholder="Call out my name when printed / pack inside folder..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            {submitError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || readyFiles.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>{submitting ? 'Sending to Shop...' : 'Submit Print Request'}</span>
            </button>

            <p className="text-[11px] text-slate-500 text-center flex items-center justify-center gap-1">
              <Sparkles className="h-3 w-3 text-emerald-600" />
              <span>{firebaseUser ? 'Saved to your Customer Portal' : 'Guest checkout · Instant tracking link'}</span>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
