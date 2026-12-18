import { useEffect, useRef, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  LogOut,
  QrCode,
  Store,
} from 'lucide-react';
import { BrandBadge, BrandLogo } from '../BrandLogo';
import { useAuth } from '../../contexts/AuthContext';
import {
  activeFirebaseDatabaseId,
  activeFirebaseProjectId,
  db,
  generateId,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from '../../lib/firebase';
import { getDefaultShopPricing } from '../../lib/pricing';
import {
  downloadPrintableQrPosterPdf,
  generateBrandedStandeePngDataUrl,
  generateQrPngDataUrl,
  getShopPublicUrl,
  triggerDownload,
} from '../../lib/qrExport';
import { navigateTo } from '../../lib/router';
import type { Shop } from '../../types/qrprint';

function slugifyShopName(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function clampNumber(raw: string, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function RegisterShopPage() {
  const {
    firebaseUser,
    profile,
    isAdmin,
    platformSettings,
    signInWithGoogle,
    logout,
    signingIn,
    authError,
    refreshAccountData,
    setActiveShopId,
  } = useAuth();

  const [step, setStep] = useState<'FORM' | 'SUCCESS'>('FORM');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const errorBannerRef = useRef<HTMLDivElement | null>(null);

  const [ownerName, setOwnerName] = useState(profile?.fullName || '');
  const [contactPhone, setContactPhone] = useState(profile?.mobile || '');
  const [shopName, setShopName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [category, setCategory] = useState('Xerox & Photocopy');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<string>('12.9716');
  const [lng, setLng] = useState<string>('77.5946');
  const [openingHours, setOpeningHours] = useState('09:00 AM - 09:00 PM');
  const [weeklyHolidays, setWeeklyHolidays] = useState('Sunday');
  const [upiId, setUpiId] = useState('');
  const [acceptCash, setAcceptCash] = useState(true);
  const [acceptUpi, setAcceptUpi] = useState(true);
  const [bwSingleA4, setBwSingleA4] = useState('2');
  const [bwDoubleA4, setBwDoubleA4] = useState('3');
  const [colorSingleA4, setColorSingleA4] = useState('10');
  const [colorDoubleA4, setColorDoubleA4] = useState('18');
  const [bindingFee, setBindingFee] = useState('40');

  const [createdShop, setCreatedShop] = useState<Shop | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (profile?.fullName && !ownerName) {
      setOwnerName(profile.fullName);
    } else if (firebaseUser?.displayName && !ownerName) {
      setOwnerName(firebaseUser.displayName);
    }
    if (profile?.mobile && !contactPhone) {
      setContactPhone(profile.mobile);
    }
  }, [profile, firebaseUser, ownerName, contactPhone]);

  useEffect(() => {
    if (!slugTouched && shopName) {
      setSlug(slugifyShopName(shopName));
    }
  }, [shopName, slugTouched]);

  const showError = (msg: string) => {
    setErrorMsg(msg);
    requestAnimationFrame(() => {
      errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const detectGps = () => {
    if (!navigator.geolocation) {
      showError('Browser geolocation is unavailable. Enter latitude and longitude manually.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setErrorMsg(null);
      },
      () => {
        showError('Location permission denied. You can still register with your city and PIN code.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isFirebaseConfigured || !db) {
      showError('Database connection is not configured for this deployment yet.');
      return;
    }

    if (!firebaseUser) {
      showError('Please sign in with Google first to link your shop owner account.');
      return;
    }

    const cleanOwnerName = ownerName.trim();
    const cleanPhone = contactPhone.trim();
    const cleanShopName = shopName.trim();
    const cleanSlug = slugifyShopName(slug || cleanShopName);
    const cleanCity = city.trim();
    const cleanPin = pinCode.trim();
    const cleanUpi = upiId.trim();

    if (cleanOwnerName.length < 1) {
      showError('Please enter the owner full name.');
      return;
    }
    if (cleanPhone.length > 20) {
      showError('Shop contact mobile must be 20 characters or fewer.');
      return;
    }
    if (cleanShopName.length < 2) {
      showError('Printing shop name must be at least 2 characters.');
      return;
    }
    if (!cleanSlug || cleanSlug.length < 2) {
      showError('Please enter a valid shop URL slug (at least 2 letters, numbers, or hyphens).');
      return;
    }
    if (!cleanCity) {
      showError('City is required so nearby customers can discover your shop.');
      return;
    }
    if (cleanPin.length > 12) {
      showError('PIN code must be 12 characters or fewer.');
      return;
    }
    if (cleanUpi.length > 100) {
      showError('UPI ID must be 100 characters or fewer.');
      return;
    }

    setSubmitting(true);
    const shopId = generateId('shop');
    const uniqueSlug = `${cleanSlug}-${shopId.slice(-4)}`;
    let currentOp: OperationType = OperationType.CREATE;
    let currentPath = `shops/${shopId}`;

    try {
      // Read live platform approval setting.
      // Fail safely: non-admin registrations remain PENDING unless
      // Firestore explicitly confirms that approval is disabled.
      let requireApproval = true;
      let defaultExpiryMinutes = platformSettings.defaultFileExpiryMinutes || 60;

      try {
        const liveSettingsSnap = await getDoc(doc(db, 'platformSettings', 'global'));

        if (liveSettingsSnap.exists()) {
          const data = liveSettingsSnap.data();

          if (typeof data.requireShopApproval === 'boolean') {
            requireApproval = data.requireShopApproval;
          }

          if (typeof data.defaultFileExpiryMinutes === 'number') {
            defaultExpiryMinutes = data.defaultFileExpiryMinutes;
          }
        }
      } catch (error) {
        // Keep approval enabled when live settings cannot be verified.
        console.warn(
          'Could not read live shop approval settings. Using safe PENDING approval.',
          error
        );
      }

      const approvalStatus = requireApproval && !isAdmin ? 'PENDING' : 'APPROVED';
      const safeBwSingle = clampNumber(bwSingleA4, 0.5, 500, 2);
      const safeBwDouble = clampNumber(bwDoubleA4, 0.5, 500, 3);
      const safeColorSingle = clampNumber(colorSingleA4, 1, 1000, 10);
      const safeColorDouble = clampNumber(colorDoubleA4, 1, 1000, 18);
      const safeBinding = clampNumber(bindingFee, 0, 5000, 40);
      const safeLat = clampNumber(lat, -90, 90, 12.9716);
      const safeLng = clampNumber(lng, -180, 180, 77.5946);
      const safeExpiry = Math.min(1440, Math.max(5, Number(defaultExpiryMinutes) || 60));

      const shopPayload: Omit<Shop, 'createdAt' | 'updatedAt'> = {
        id: shopId,
        ownerId: firebaseUser.uid,
        shopName: cleanShopName.slice(0, 120),
        slug: uniqueSlug,
        category: category.trim().slice(0, 60),
        description: `${cleanShopName} — Fast document printing, xerox & binding counter in ${cleanCity}.`.slice(0, 1000),
        contactPhone: cleanPhone.slice(0, 20),
        contactEmail: (firebaseUser.email || '').slice(0, 180),
        address: address.trim().slice(0, 300),
        city: cleanCity.slice(0, 80),
        state: stateName.trim().slice(0, 80),
        pinCode: cleanPin.slice(0, 12),
        lat: safeLat,
        lng: safeLng,
        openingHours: openingHours.trim().slice(0, 120),
        weeklyHolidays: weeklyHolidays.trim().slice(0, 120),
        isOpen: true,
        isPublic: true,
        approvalStatus,
        status: 'ACTIVE',
        requirePrepayment: false,
        acceptCash,
        acceptUpi,
        acceptOnline: true,
        upiId: cleanUpi.slice(0, 100),
        maxFileExpiryMinutes: safeExpiry,
        defaultCompletedRetentionHours: 24,
        planId: 'free',
        storageUsedBytes: 0,
        monthlyOrderCount: 0,
        ratingAvg: 5,
        ratingCount: 0,
      };

      currentOp = OperationType.CREATE;
      currentPath = `shops/${shopId}`;
      await setDoc(doc(db, 'shops', shopId), {
        ...shopPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const defaults = getDefaultShopPricing(shopId, firebaseUser.uid);
      currentPath = `shopPricing/${shopId}`;
      await setDoc(doc(db, 'shopPricing', shopId), {
        ...defaults,
        bwSingleA4: safeBwSingle,
        bwDoubleA4: safeBwDouble,
        colorSingleA4: safeColorSingle,
        colorDoubleA4: safeColorDouble,
        bindingFee: safeBinding,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const defaultServices = [
        { code: 'BW_PRINT', name: 'B&W Laser Print', baseRateInr: safeBwSingle, unit: 'per page' },
        { code: 'COLOR_PRINT', name: 'Color Print', baseRateInr: safeColorSingle, unit: 'per page' },
        { code: 'SPIRAL_BINDING', name: 'Spiral Binding', baseRateInr: safeBinding, unit: 'per book' },
        { code: 'LAMINATION', name: 'Document Lamination', baseRateInr: 25, unit: 'per sheet' },
      ];
      for (const svc of defaultServices) {
        const svcId = generateId('svc');
        currentPath = `shopServices/${svcId}`;
        await setDoc(doc(db, 'shopServices', svcId), {
          id: svcId,
          shopId,
          ownerId: firebaseUser.uid,
          name: svc.name,
          code: svc.code,
          description: `${svc.name} (${svc.unit})`,
          isEnabled: true,
          baseRateInr: svc.baseRateInr,
          unit: svc.unit,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const qrId = generateId('qr');
      currentPath = `qrCodes/${qrId}`;
      await setDoc(doc(db, 'qrCodes', qrId), {
        id: qrId,
        shopId,
        ownerId: firebaseUser.uid,
        label: 'Main Counter Standee',
        shopSlug: uniqueSlug,
        targetPath: `/shop/${uniqueSlug}`,
        isActive: true,
        scanCount: 0,
        conversionCount: 0,
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const subId = `${shopId}_sub`;
      currentPath = `subscriptions/${subId}`;
      await setDoc(doc(db, 'subscriptions', subId), {
        id: subId,
        shopId,
        ownerId: firebaseUser.uid,
        planId: 'free',
        planCode: 'FREE',
        billingCycle: 'FREE',
        status: 'ACTIVE',
        currentPeriodStart: new Date().toISOString(),
        currentPeriodEnd: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
        cancelAtPeriodEnd: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Ensure user profile exists before updating primaryShopId (never mutating role).
      const userRef = doc(db, 'users', firebaseUser.uid);
      currentPath = `users/${firebaseUser.uid}`;
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        currentOp = OperationType.UPDATE;
        await updateDoc(userRef, {
          fullName: cleanOwnerName.slice(0, 120) || profile?.fullName || 'Shop Owner',
          mobile: cleanPhone.slice(0, 20),
          primaryShopId: shopId,
          updatedAt: serverTimestamp(),
        });
      } else {
        currentOp = OperationType.CREATE;
        await setDoc(userRef, {
          uid: firebaseUser.uid,
          fullName: cleanOwnerName.slice(0, 120) || firebaseUser.displayName || 'Shop Owner',
          email: (firebaseUser.email || '').slice(0, 180),
          mobile: cleanPhone.slice(0, 20),
          role: isAdmin ? 'SUPER_ADMIN' : 'SHOP_OWNER',
          status: 'ACTIVE',
          primaryShopId: shopId,
          notifyEmail: true,
          notifyPush: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const png = await generateQrPngDataUrl(getShopPublicUrl(uniqueSlug), 640, true);
      setQrDataUrl(png);
      setCreatedShop(shopPayload);
      setActiveShopId(shopId);
      setStep('SUCCESS');
      await refreshAccountData();
    } catch (err) {
      const info = handleFirestoreError(err, currentOp, currentPath);
      const collectionLabel = currentPath.split('/')[0];
      const lowerErr = info.error.toLowerCase();
      if (lowerErr.includes('permission') && !firebaseUser.emailVerified) {
        showError(
          'Your Google account email is not verified. Please sign in with a verified Google account to register a shop.'
        );
      } else if (lowerErr.includes('permission')) {
        showError(
          `Could not complete registration (${collectionLabel}): Missing or insufficient permissions on project "${activeFirebaseProjectId}" (database "${activeFirebaseDatabaseId}"). Make sure the latest firestore.rules are published to that exact database.`
        );
      } else {
        showError(`Could not complete registration (${collectionLabel}): ${info.error}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'SUCCESS' && createdShop) {
    const publicUrl = getShopPublicUrl(createdShop.slug);
    return (
      <div className="bg-[#F6FBF9] min-h-[calc(100vh-4rem)]">
        <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-emerald-200 bg-white p-8 shadow-sm space-y-6">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">
                  {createdShop.shopName} is ready!
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  {createdShop.approvalStatus === 'PENDING'
                    ? 'Your shop has been registered and is queued for Super Admin approval before public listing.'
                    : 'Your shop is live! Place this permanent QR code on your counter so customers can start uploading files immediately.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center rounded-xl border border-emerald-200 bg-[#F6FBF9] p-6">
              <div className="sm:col-span-5 flex justify-center">
                <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm text-center w-full max-w-[230px] space-y-2.5">
                  <div className="flex justify-center">
                    <BrandLogo size="sm" />
                  </div>
                  <p className="text-xs font-bold text-[#0B1528] truncate">{createdShop.shopName}</p>
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={`Branded QR Code for ${createdShop.shopName}`}
                      className="mx-auto h-40 w-40 rounded-lg border border-emerald-100 bg-white p-1"
                    />
                  )}
                  <p className="text-[11px] font-bold text-emerald-700">Scan to Send Files for Print</p>
                  <div className="pt-1.5 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[10px] font-semibold text-slate-600">
                    <BrandBadge size={16} />
                    <span>Powered by QRPrint</span>
                  </div>
                </div>
              </div>
              <div className="sm:col-span-7 space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Permanent Shop Upload URL
                  </p>
                  <p className="mt-1 font-mono-num text-sm font-bold text-emerald-800 break-all">
                    {publicUrl}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => downloadPrintableQrPosterPdf(createdShop, 'Main Counter Standee')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download A4 Poster (PDF)</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const standee = await generateBrandedStandeePngDataUrl(
                        createdShop,
                        publicUrl,
                        'Main Counter Standee'
                      );
                      triggerDownload(standee, `${createdShop.slug}-qr-standee.png`);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download Standee (PNG)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerDownload(qrDataUrl, `${createdShop.slug}-qr.png`)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>Download QR Only</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigateTo(`/shop/${createdShop.slug}`)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <span>Preview Customer QR Upload Page</span>
                <ExternalLink className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/dashboard')}
                className="rounded-lg bg-[#0B1528] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Open Shop Dashboard
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F6FBF9] min-h-[calc(100vh-4rem)]">
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8 space-y-7">
        {/* Header */}
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
            <Store className="h-4 w-4" />
            <span>Shop Onboarding · Free Plan Included</span>
          </div>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1528]">
            Register Your Printing Shop
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Sign in with Google to verify ownership, then enter your shop details to generate your permanent counter QR code.
          </p>
        </div>

        {/* Two-step progress bar */}
        <div className="flex items-center gap-4 border-b border-emerald-200/70 pb-4 text-sm">
          <div className="flex items-center gap-2.5">
            <span
              className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${
                firebaseUser
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[#0B1528] text-white'
              }`}
            >
              {firebaseUser ? <Check className="h-4 w-4" /> : '1'}
            </span>
            <span className={firebaseUser ? 'font-semibold text-emerald-800' : 'font-bold text-[#0B1528]'}>
              Sign In
            </span>
          </div>

          <div className="h-px w-10 bg-emerald-200" aria-hidden="true" />

          <div className="flex items-center gap-2.5">
            <span
              className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${
                firebaseUser
                  ? 'bg-[#0B1528] text-white'
                  : 'border border-slate-300 bg-white text-slate-400'
              }`}
            >
              2
            </span>
            <span className={firebaseUser ? 'font-bold text-[#0B1528]' : 'font-medium text-slate-400'}>
              Shop Details & QR
            </span>
          </div>
        </div>

        {/* Step 1: Focused Google Sign-In Gate */}
        {!firebaseUser ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-emerald-200/80 bg-white p-8 sm:p-10 shadow-sm text-center space-y-6">
            <div className="mx-auto flex justify-center">
              <BrandBadge size={80} className="ring-2 ring-emerald-100" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-extrabold text-[#0B1528]">
                Step 1: Sign in to verify your owner account
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Continue with Google first so your shop, print rates, and customer orders are securely linked to you. Right after sign-in, your registration form will open ready to submit.
              </p>
            </div>

            {!isFirebaseConfigured && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-left text-xs text-amber-900">
                Sign-in is unavailable because Firebase environment variables are not configured on this deployment yet.
              </div>
            )}

            {authError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-left text-xs font-medium text-red-800">
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={signingIn || !isFirebaseConfigured}
              onClick={() => signInWithGoogle('SHOP_OWNER')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-xl bg-emerald-700 px-7 py-3.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <span>{signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}</span>
            </button>

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
              <span>Free starter plan included</span>
              <span>Instant counter QR standee</span>
              <span>No credit card needed</span>
            </div>
          </div>
        ) : (
          <>
            {errorMsg && (
              <div
                ref={errorBannerRef}
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
              >
                {errorMsg}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="space-y-6 rounded-2xl border border-emerald-100 bg-white p-6 sm:p-8 shadow-sm"
            >
              {/* Verified owner summary */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-[#F6FBF9] px-4 py-3">
                <div className="text-xs text-slate-600">
                  Signed in as{' '}
                  <span className="font-semibold text-[#0B1528]">{firebaseUser.email}</span>
                </div>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Switch account</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Owner Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Suresh Deshmukh"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Shop Contact Mobile
                  </label>
                  <input
                    type="tel"
                    maxLength={20}
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Printing Shop Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="Balaji Xerox & Print Hub"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Permanent Shop URL Slug *
                  </label>
                  <div className="flex rounded-lg border border-slate-300 overflow-hidden focus-within:border-emerald-700">
                    <span className="bg-slate-50 px-2.5 py-2 text-xs text-slate-500 border-r border-slate-200">
                      /shop/
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setSlug(slugifyShopName(e.target.value));
                      }}
                      placeholder="balaji-xerox-pune"
                      className="w-full px-3 py-2 text-sm focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Shop Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  >
                    {(
                      platformSettings.shopCategories || [
                        'Xerox & Photocopy',
                        'College & Campus Print Centre',
                        'Commercial & Offset Print',
                      ]
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Opening Hours
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={openingHours}
                    onChange={(e) => setOpeningHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              {/* Location */}
              <div className="border-t border-slate-100 pt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0B1528]">
                    Shop Address & Map Coordinates
                  </h2>
                  <button
                    type="button"
                    onClick={detectGps}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    <span>Detect Current GPS</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      City *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Pune"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      State
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="Maharashtra"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      PIN Code
                    </label>
                    <input
                      type="text"
                      maxLength={12}
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value)}
                      placeholder="411004"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Street Address & Landmark
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Shop 4, Ground Floor, FC Road, Near Engineering College Gate"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Weekly Holiday
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={weeklyHolidays}
                      onChange={(e) => setWeeklyHolidays(e.target.value)}
                      placeholder="Sunday"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Latitude
                    </label>
                    <input
                      type="text"
                      value={lat}
                      onChange={(e) => setLat(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Longitude
                    </label>
                    <input
                      type="text"
                      value={lng}
                      onChange={(e) => setLng(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Initial INR Rates & Payment */}
              <div className="border-t border-slate-100 pt-5 space-y-4">
                <h2 className="text-sm font-bold text-[#0B1528]">
                  Initial Counter Rates (INR ₹) & Payment Modes
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      B&W Single A4
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={bwSingleA4}
                      onChange={(e) => setBwSingleA4(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      B&W Double A4
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={bwDoubleA4}
                      onChange={(e) => setBwDoubleA4(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Color Single A4
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      value={colorSingleA4}
                      onChange={(e) => setColorSingleA4(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Color Double A4
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      value={colorDoubleA4}
                      onChange={(e) => setColorDoubleA4(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Spiral Binding
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={bindingFee}
                      onChange={(e) => setBindingFee(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={acceptCash}
                      onChange={(e) => setAcceptCash(e.target.checked)}
                      className="rounded text-emerald-700"
                    />
                    <span>Accept Cash at Counter</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={acceptUpi}
                      onChange={(e) => setAcceptUpi(e.target.checked)}
                      className="rounded text-emerald-700"
                    />
                    <span>Accept UPI Payment</span>
                  </label>
                  {acceptUpi && (
                    <input
                      type="text"
                      maxLength={100}
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="Shop UPI ID (e.g. balajiprint@okicici)"
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs w-64 focus:border-emerald-700 focus:outline-none"
                    />
                  )}
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-700 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {submitting ? 'Creating Shop & QR Code...' : 'Create Shop & Generate QR'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
