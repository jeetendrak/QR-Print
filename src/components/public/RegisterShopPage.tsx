import { useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { CheckCircle2, Compass, Download, ExternalLink, QrCode, Store } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { db, generateId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { getDefaultShopPricing } from '../../lib/pricing';
import {
  downloadPrintableQrPosterPdf,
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

export function RegisterShopPage() {
  const { firebaseUser, profile, platformSettings, signInWithGoogle, signingIn, refreshAccountData } = useAuth();

  const [step, setStep] = useState<'FORM' | 'SUCCESS'>('FORM');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    if (profile?.fullName && !ownerName) setOwnerName(profile.fullName);
    if (profile?.mobile && !contactPhone) setContactPhone(profile.mobile);
  }, [profile, ownerName, contactPhone]);

  useEffect(() => {
    if (!slugTouched && shopName) {
      setSlug(slugifyShopName(shopName));
    }
  }, [shopName, slugTouched]);

  const detectGps = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Browser geolocation is unavailable. Enter latitude and longitude manually.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setErrorMsg(null);
      },
      () => {
        setErrorMsg('Location permission denied. You can still register with your city and PIN code.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!firebaseUser) {
      setErrorMsg('Please sign in with Google first to link your shop owner account.');
      return;
    }

    const cleanSlug = slugifyShopName(slug || shopName);
    if (!cleanSlug || cleanSlug.length < 2) {
      setErrorMsg('Please enter a valid shop URL slug (letters, numbers, and hyphens).');
      return;
    }
    if (!city.trim()) {
      setErrorMsg('City is required so nearby customers can discover your shop.');
      return;
    }

    setSubmitting(true);
    const shopId = generateId('shop');
    const uniqueSlug = `${cleanSlug}-${shopId.slice(-4)}`;
    const approvalStatus = platformSettings.requireShopApproval ? 'PENDING' : 'APPROVED';

    try {
      const shopPayload: Omit<Shop, 'createdAt' | 'updatedAt'> = {
        id: shopId,
        ownerId: firebaseUser.uid,
        shopName: shopName.trim(),
        slug: uniqueSlug,
        category,
        description: `${shopName.trim()} — Fast document printing, xerox & binding counter in ${city.trim()}.`,
        contactPhone: contactPhone.trim(),
        contactEmail: firebaseUser.email || '',
        address: address.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pinCode: pinCode.trim(),
        lat: Number(lat) || 12.9716,
        lng: Number(lng) || 77.5946,
        openingHours: openingHours.trim(),
        weeklyHolidays: weeklyHolidays.trim(),
        isOpen: true,
        isPublic: true,
        approvalStatus,
        status: 'ACTIVE',
        requirePrepayment: false,
        acceptCash,
        acceptUpi,
        acceptOnline: true,
        upiId: upiId.trim(),
        maxFileExpiryMinutes: platformSettings.defaultFileExpiryMinutes || 60,
        defaultCompletedRetentionHours: 24,
        planId: 'free',
        storageUsedBytes: 0,
        monthlyOrderCount: 0,
        ratingAvg: 5,
        ratingCount: 0,
      };

      await setDoc(doc(db, 'shops', shopId), {
        ...shopPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const defaults = getDefaultShopPricing(shopId, firebaseUser.uid);
      await setDoc(doc(db, 'shopPricing', shopId), {
        ...defaults,
        bwSingleA4: Math.max(0.5, Number(bwSingleA4) || 2),
        bwDoubleA4: Math.max(0.5, Number(bwDoubleA4) || 3),
        colorSingleA4: Math.max(1, Number(colorSingleA4) || 10),
        colorDoubleA4: Math.max(1, Number(colorDoubleA4) || 18),
        bindingFee: Math.max(0, Number(bindingFee) || 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const defaultServices = [
        { code: 'BW_PRINT', name: 'B&W Laser Print', baseRateInr: Number(bwSingleA4) || 2, unit: 'per page' },
        { code: 'COLOR_PRINT', name: 'Color Print', baseRateInr: Number(colorSingleA4) || 10, unit: 'per page' },
        { code: 'SPIRAL_BINDING', name: 'Spiral Binding', baseRateInr: Number(bindingFee) || 40, unit: 'per book' },
        { code: 'LAMINATION', name: 'Document Lamination', baseRateInr: 25, unit: 'per sheet' },
      ];
      for (const svc of defaultServices) {
        const svcId = generateId('svc');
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

      // Update user primaryShopId safely (respecting immutable role rule)
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        fullName: ownerName.trim() || profile?.fullName || 'Shop Owner',
        mobile: contactPhone.trim(),
        primaryShopId: shopId,
        updatedAt: serverTimestamp(),
      });

      const png = await generateQrPngDataUrl(getShopPublicUrl(uniqueSlug), 520);
      setQrDataUrl(png);
      setCreatedShop(shopPayload);
      setStep('SUCCESS');
      await refreshAccountData();
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.CREATE, `shops/${shopId}`);
      setErrorMsg(`Could not complete registration: ${info.error}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'SUCCESS' && createdShop) {
    const publicUrl = getShopPublicUrl(createdShop.slug);
    return (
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

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center rounded-xl border border-slate-200 bg-slate-50 p-6">
            <div className="sm:col-span-5 flex justify-center">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR Code for ${createdShop.shopName}`}
                  className="h-48 w-48 rounded-lg border border-slate-200 bg-white p-2"
                />
              )}
            </div>
            <div className="sm:col-span-7 space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Permanent Shop Upload URL</p>
                <p className="mt-1 font-mono-num text-sm font-bold text-emerald-800 break-all">{publicUrl}</p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => downloadPrintableQrPosterPdf(createdShop, 'Main Counter Standee')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Printable A4 Poster (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownload(qrDataUrl, `${createdShop.slug}-qr.png`)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>Download PNG</span>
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
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Open Shop Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8 space-y-8">
      <div className="max-w-2xl">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
          <Store className="h-4 w-4" />
          <span>Shop Onboarding · Free Plan Included</span>
        </div>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Register Your Printing Shop</h1>
        <p className="mt-2 text-sm text-slate-600">
          Set up your shop profile, base INR rates, and get your permanent QR counter standee in minutes.
        </p>
      </div>

      {!firebaseUser && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Step 1: Verify Owner Account</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Sign in with Google so you have exclusive owner permissions over your shop’s orders and earnings.
            </p>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => signInWithGoogle('SHOP_OWNER')}
            className="rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 shrink-0 cursor-pointer"
          >
            {signingIn ? 'Signing in...' : 'Continue with Google'}
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{errorMsg}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Owner Full Name *</label>
            <input
              type="text"
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Suresh Deshmukh"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Shop Contact Mobile</label>
            <input
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Printing Shop Name *</label>
            <input
              type="text"
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="Balaji Xerox & Print Hub"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Permanent Shop URL Slug *</label>
            <div className="flex rounded-lg border border-slate-300 overflow-hidden focus-within:border-emerald-600">
              <span className="bg-slate-50 px-2.5 py-2 text-xs text-slate-500 border-r border-slate-200">/shop/</span>
              <input
                type="text"
                required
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
            <label className="block text-xs font-semibold text-slate-700 mb-1">Shop Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            >
              {(platformSettings.shopCategories || ['Xerox & Photocopy', 'College & Campus Print Centre', 'Commercial & Offset Print']).map(
                (cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Opening Hours</label>
            <input
              type="text"
              value={openingHours}
              onChange={(e) => setOpeningHours(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Location */}
        <div className="border-t border-slate-100 pt-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Shop Address & Map Coordinates</h2>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Pune"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
              <input
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="Maharashtra"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">PIN Code</label>
              <input
                type="text"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                placeholder="411004"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Street Address & Landmark</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop 4, Ground Floor, FC Road, Near Engineering College Gate"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Weekly Holiday</label>
              <input
                type="text"
                value={weeklyHolidays}
                onChange={(e) => setWeeklyHolidays(e.target.value)}
                placeholder="Sunday"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Latitude</label>
              <input
                type="text"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Longitude</label>
              <input
                type="text"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Initial INR Rates & Payment */}
        <div className="border-t border-slate-100 pt-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Initial Counter Rates (INR ₹) & Payment Modes</h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">B&W Single A4</label>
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
              <label className="block text-xs font-medium text-slate-600 mb-1">B&W Double A4</label>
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
              <label className="block text-xs font-medium text-slate-600 mb-1">Color Single A4</label>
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
              <label className="block text-xs font-medium text-slate-600 mb-1">Color Double A4</label>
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
              <label className="block text-xs font-medium text-slate-600 mb-1">Spiral Binding</label>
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
              <input type="checkbox" checked={acceptCash} onChange={(e) => setAcceptCash(e.target.checked)} className="rounded text-emerald-600" />
              <span>Accept Cash at Counter</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input type="checkbox" checked={acceptUpi} onChange={(e) => setAcceptUpi(e.target.checked)} className="rounded text-emerald-600" />
              <span>Accept UPI Payment</span>
            </label>
            {acceptUpi && (
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="Shop UPI ID (e.g. balajiprint@okicici)"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs w-64 focus:border-emerald-600 focus:outline-none"
              />
            )}
          </div>
        </div>

        <div className="pt-3 flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={submitting || !firebaseUser}
            className="rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting ? 'Creating Shop & QR Code...' : 'Create Shop & Generate QR'}
          </button>
        </div>
      </form>
    </div>
  );
}
