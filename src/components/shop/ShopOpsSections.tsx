import { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { BrandBadge, BrandLogo } from '../BrandLogo';
import { useAuth } from '../../contexts/AuthContext';
import { db, formatTimestamp, generateId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatInr, getDefaultShopPricing } from '../../lib/pricing';
import {
  downloadPrintableQrPosterPdf,
  generateBrandedStandeePngDataUrl,
  generateQrPngDataUrl,
  generateQrSvgString,
  getShopPublicUrl,
  triggerDownload,
} from '../../lib/qrExport';
import type {
  DeletionAuditItem,
  OrderFileItem,
  QRCodeRecord,
  Shop,
  ShopCustomer,
  ShopPricing,
  ShopService,
} from '../../types/qrprint';

// 1. FILES & VERIFIED DELETION SECTION
export function ShopFilesSection({
  shop,
  files,
  audits,
  onRefresh,
}: {
  shop: Shop;
  files: OrderFileItem[];
  audits: DeletionAuditItem[];
  onRefresh: () => Promise<void>;
}) {
  const { getIdToken } = useAuth();
  const [purging, setPurging] = useState(false);
  const [purgeMsg, setPurgeMsg] = useState<string | null>(null);

  const runVerifiedPurge = async () => {
    setPurging(true);
    setPurgeMsg(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/files/purge-expired', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ shopId: shop.id }),
      });
      const data = await res.json();
      setPurgeMsg(`Verified cleanup ran: ${data.purgedCount ?? 0} expired file(s) permanently purged.`);
      await onRefresh();
    } catch {
      setPurgeMsg('Failed to run cleanup.');
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Files & Document Retention</h2>
          <p className="text-xs text-slate-500">
            Active order files stay locked until completed; expired files are deleted with verified disk checks.
          </p>
        </div>
        <button
          type="button"
          disabled={purging}
          onClick={runVerifiedPurge}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{purging ? 'Purging...' : 'Purge Expired Files Now'}</span>
        </button>
      </div>

      {purgeMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          {purgeMsg}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Document</th>
              <th className="px-4 py-3 font-semibold">Specs</th>
              <th className="px-4 py-3 font-semibold">Retention State</th>
              <th className="px-4 py-3 font-semibold">Uploaded</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {files.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                  No uploaded files recorded for {shop.shopName} yet.
                </td>
              </tr>
            ) : (
              files.map((f) => (
                <tr key={f.id}>
                  <td className="px-4 py-3 font-medium text-slate-900 flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate max-w-[220px]">{f.fileName}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {f.pageCount}p · {f.copies}x · {f.colorMode} · {f.paperSize}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {f.deletionStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">{formatTimestamp(f.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-bold text-slate-900">Verified Deletion Audit Trail</h3>
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {audits.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">No file deletions logged yet.</p>
          ) : (
            audits.slice(0, 15).map((a) => (
              <div key={a.id} className="px-4 py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-slate-800">{a.fileName}</span>
                  <span className="text-slate-500"> · {a.reason}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-emerald-700 font-semibold">
                    {a.verifiedOnDisk ? 'Verified Removed' : a.status}
                  </span>
                  <span className="text-slate-400">{formatTimestamp(a.timestamp)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// 2. CUSTOMERS DIRECTORY SECTION
export function ShopCustomersSection({
  customers,
  onRefresh,
}: {
  customers: ShopCustomer[];
  onRefresh: () => Promise<void>;
}) {
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteValue, setNoteValue] = useState('');

  const toggleBlock = async (cust: ShopCustomer) => {
    try {
      await updateDoc(doc(db, 'customers', cust.id), {
        isBlocked: !cust.isBlocked,
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${cust.id}`);
    }
  };

  const saveNote = async (cust: ShopCustomer) => {
    try {
      await updateDoc(doc(db, 'customers', cust.id), {
        internalNotes: noteValue.trim(),
        updatedAt: serverTimestamp(),
      });
      setEditingNoteId(null);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${cust.id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Shop Customers</h2>
        <p className="text-xs text-slate-500">Track repeat customers, add counter notes, or block abusive accounts.</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {customers.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">No registered customers have ordered yet.</p>
        ) : (
          customers.map((c) => (
            <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {c.name}{' '}
                  {c.isBlocked && <span className="text-xs font-semibold text-rose-600">(Blocked)</span>}
                </p>
                <p className="text-xs text-slate-500">
                  {c.email || 'No email'} · {c.phone || 'No phone'} · {c.totalOrders} orders · {formatInr(c.totalSpentInr || 0)}
                </p>
                {editingNoteId === c.id ? (
                  <div className="flex gap-2 mt-2">
                    <input
                      type="text"
                      value={noteValue}
                      onChange={(e) => setNoteValue(e.target.value)}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs w-64"
                      placeholder="Internal shop note..."
                    />
                    <button
                      type="button"
                      onClick={() => void saveNote(c)}
                      className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  c.internalNotes && <p className="text-xs text-slate-600 mt-1">Note: {c.internalNotes}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingNoteId(c.id);
                    setNoteValue(c.internalNotes || '');
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Edit Note
                </button>
                <button
                  type="button"
                  onClick={() => void toggleBlock(c)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    c.isBlocked
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>{c.isBlocked ? 'Unblock' : 'Block'}</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// 3. QR MANAGEMENT SECTION
export function ShopQrSection({
  shop,
  qrCodes,
  canAddQr,
  qrLimit,
  onRefresh,
  onRequestUpgrade,
}: {
  shop: Shop;
  qrCodes: QRCodeRecord[];
  canAddQr: boolean;
  qrLimit: number;
  onRefresh: () => Promise<void>;
  onRequestUpgrade: () => void;
}) {
  const { firebaseUser } = useAuth();
  const [label, setLabel] = useState('');
  const [creating, setCreating] = useState(false);

  const createQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !canAddQr) return;
    setCreating(true);
    const qrId = generateId('qr');
    try {
      await setDoc(doc(db, 'qrCodes', qrId), {
        id: qrId,
        shopId: shop.id,
        ownerId: shop.ownerId,
        label: label.trim() || `Counter QR #${qrCodes.length + 1}`,
        shopSlug: shop.slug,
        targetPath: `/shop/${shop.slug}?qr=${qrId}`,
        isActive: true,
        scanCount: 0,
        conversionCount: 0,
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setLabel('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `qrCodes/${qrId}`);
    } finally {
      setCreating(false);
    }
  };

  const toggleQrActive = async (qr: QRCodeRecord) => {
    await updateDoc(doc(db, 'qrCodes', qr.id), {
      isActive: !qr.isActive,
      updatedAt: serverTimestamp(),
    });
    await onRefresh();
  };

  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    void (async () => {
      const next: Record<string, string> = {};
      for (const qr of qrCodes) {
        const url = `${getShopPublicUrl(shop.slug)}?qr=${qr.id}`;
        next[qr.id] = await generateQrPngDataUrl(url, 360, true);
      }
      if (active) setPreviewUrls(next);
    })();
    return () => {
      active = false;
    };
  }, [qrCodes, shop.slug]);

  const downloadStandeePng = async (qr: QRCodeRecord) => {
    const url = `${getShopPublicUrl(shop.slug)}?qr=${qr.id}`;
    const standee = await generateBrandedStandeePngDataUrl(shop, url, qr.label);
    triggerDownload(standee, `${shop.slug}-${qr.label.toLowerCase().replace(/\s+/g, '-')}-standee.png`);
  };

  const downloadPng = async (qr: QRCodeRecord) => {
    const url = `${getShopPublicUrl(shop.slug)}?qr=${qr.id}`;
    const png = await generateQrPngDataUrl(url, 800, true);
    triggerDownload(png, `${shop.slug}-${qr.label.toLowerCase().replace(/\s+/g, '-')}.png`);
  };

  const downloadSvg = async (qr: QRCodeRecord) => {
    const url = `${getShopPublicUrl(shop.slug)}?qr=${qr.id}`;
    const svg = await generateQrSvgString(url, true);
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    triggerDownload(blob, `${shop.slug}-${qr.label.toLowerCase().replace(/\s+/g, '-')}.svg`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">QR Code Management</h2>
          <p className="text-xs text-slate-500">
            Using {qrCodes.length} of {qrLimit} QR code slot(s) · Permanent URL: /shop/{shop.slug}
          </p>
        </div>
        {!canAddQr && (
          <button
            type="button"
            onClick={onRequestUpgrade}
            className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Upgrade Plan for More QR Codes
          </button>
        )}
      </div>

      {canAddQr && (
        <form onSubmit={createQr} className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Counter / Standee label (e.g. Gate 2 Express Counter)"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{creating ? 'Generating...' : 'Create Counter QR'}</span>
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {qrCodes.map((qr) => (
          <div key={qr.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <QrCode className="h-4 w-4 text-emerald-600" />
                  <span>{qr.label}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Scans: {qr.scanCount ?? 0} · Status: {qr.isActive ? 'Active' : 'Paused'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void toggleQrActive(qr)}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer ${
                  qr.isActive
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                }`}
              >
                {qr.isActive ? 'Disable QR' : 'Enable QR'}
              </button>
            </div>

            {/* Branded printable standee preview */}
            <div className="rounded-xl border border-emerald-200 bg-[#F6FBF9] p-4 flex flex-col items-center text-center gap-2">
              <BrandLogo size="sm" />
              <p className="text-xs font-bold text-[#0B1528]">{shop.shopName} · {qr.label}</p>
              {previewUrls[qr.id] ? (
                <img
                  src={previewUrls[qr.id]}
                  alt={`Branded QR for ${qr.label}`}
                  className="h-40 w-40 rounded-lg border border-emerald-100 bg-white p-1.5 shadow-sm"
                />
              ) : (
                <div className="h-40 w-40 rounded-lg border border-emerald-100 bg-white flex items-center justify-center text-xs text-slate-400">
                  Generating QR...
                </div>
              )}
              <p className="text-[11px] font-bold text-emerald-700">Scan to Send Files for Print</p>
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-600 pt-1 border-t border-emerald-100/80 w-full justify-center">
                <BrandBadge size={16} />
                <span>Powered by QRPrint</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void downloadPrintableQrPosterPdf(shop, qr.label)}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>A4 Poster (PDF)</span>
              </button>
              <button
                type="button"
                onClick={() => void downloadStandeePng(qr)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Standee (PNG)</span>
              </button>
              <button
                type="button"
                onClick={() => void downloadPng(qr)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                QR PNG
              </button>
              <button
                type="button"
                onClick={() => void downloadSvg(qr)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                QR SVG
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 4. PRINTING SERVICES & PRICING ENGINE SECTIONS
export function ShopServicesSection({
  shop,
  services,
  onRefresh,
}: {
  shop: Shop;
  services: ShopService[];
  onRefresh: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [rate, setRate] = useState('5');
  const [unit, setUnit] = useState('per page');

  const addService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const svcId = generateId('svc');
    await setDoc(doc(db, 'shopServices', svcId), {
      id: svcId,
      shopId: shop.id,
      ownerId: shop.ownerId,
      name: name.trim(),
      code: name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30),
      description: `${name.trim()} (${unit})`,
      isEnabled: true,
      baseRateInr: Math.max(0, Number(rate) || 0),
      unit,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setName('');
    await onRefresh();
  };

  const toggleService = async (svc: ShopService) => {
    await updateDoc(doc(db, 'shopServices', svc.id), {
      isEnabled: !svc.isEnabled,
      updatedAt: serverTimestamp(),
    });
    await onRefresh();
  };

  const deleteService = async (svc: ShopService) => {
    await deleteDoc(doc(db, 'shopServices', svc.id));
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Printing Services</h2>
        <p className="text-xs text-slate-500">Enable or add custom counter services displayed on your public QR page.</p>
      </div>
      <form onSubmit={addService} className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Service name (e.g. Hard Bound Thesis)"
          className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          type="number"
          step="0.5"
          min="0"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          placeholder="Rate INR"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num"
        />
        <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
          Add Service
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {services.map((s) => (
          <div key={s.id} className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-900">{s.name}</p>
              <p className="text-xs text-slate-500">
                {formatInr(s.baseRateInr)} {s.unit || ''} · {s.isEnabled ? 'Enabled' : 'Disabled'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleService(s)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {s.isEnabled ? 'Disable' : 'Enable'}
              </button>
              <button
                type="button"
                onClick={() => void deleteService(s)}
                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ShopPricingSection({
  shop,
  pricing,
  onRefresh,
}: {
  shop: Shop;
  pricing: ShopPricing | null;
  onRefresh: () => Promise<void>;
}) {
  const base = pricing || { ...getDefaultShopPricing(shop.id, shop.ownerId), createdAt: '', updatedAt: '' };
  const [form, setForm] = useState(base);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await setDoc(doc(db, 'shopPricing', shop.id), {
        id: shop.id,
        shopId: shop.id,
        ownerId: shop.ownerId,
        bwSingleA4: Number(form.bwSingleA4) || 2,
        bwDoubleA4: Number(form.bwDoubleA4) || 3,
        colorSingleA4: Number(form.colorSingleA4) || 10,
        colorDoubleA4: Number(form.colorDoubleA4) || 18,
        a3Multiplier: Number(form.a3Multiplier) || 2,
        a5Multiplier: Number(form.a5Multiplier) || 0.75,
        legalMultiplier: Number(form.legalMultiplier) || 1.25,
        letterMultiplier: Number(form.letterMultiplier) || 1,
        staplingFee: Number(form.staplingFee) || 0,
        bindingFee: Number(form.bindingFee) || 0,
        laminationFee: Number(form.laminationFee) || 0,
        minOrderCharge: Number(form.minOrderCharge) || 0,
        taxPercent: Number(form.taxPercent) || 0,
        bulkDiscountPercent: Number(form.bulkDiscountPercent) || 0,
        bulkDiscountThresholdPages: Number(form.bulkDiscountThresholdPages) || 100,
        minCopies: Number(form.minCopies) || 1,
        maxCopies: Number(form.maxCopies) || 1000,
        supportedSizes: form.supportedSizes?.length ? form.supportedSizes : ['A4', 'A3', 'A5', 'Legal', 'Letter'],
        createdAt: pricing?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
      setSavedMsg('Shop INR pricing matrix saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `shopPricing/${shop.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Pricing Engine (INR ₹)</h2>
          <p className="text-xs text-slate-500">Double-sided rates apply per physical duplex sheet; single-sided per page impression.</p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{saving ? 'Saving...' : 'Save Pricing Matrix'}</span>
        </button>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{savedMsg}</span>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { key: 'bwSingleA4', label: 'B&W Single A4 (₹)' },
          { key: 'bwDoubleA4', label: 'B&W Double Sheet (₹)' },
          { key: 'colorSingleA4', label: 'Color Single A4 (₹)' },
          { key: 'colorDoubleA4', label: 'Color Double Sheet (₹)' },
          { key: 'a3Multiplier', label: 'A3 Size Multiplier' },
          { key: 'a5Multiplier', label: 'A5 Size Multiplier' },
          { key: 'legalMultiplier', label: 'Legal Size Multiplier' },
          { key: 'staplingFee', label: 'Stapling Fee (₹)' },
          { key: 'bindingFee', label: 'Spiral Binding (₹)' },
          { key: 'laminationFee', label: 'Lamination Fee (₹)' },
          { key: 'minOrderCharge', label: 'Min Order Charge (₹)' },
          { key: 'taxPercent', label: 'GST Tax (%)' },
          { key: 'bulkDiscountPercent', label: 'Bulk Discount (%)' },
          { key: 'bulkDiscountThresholdPages', label: 'Bulk Threshold (Pages)' },
          { key: 'maxCopies', label: 'Max Copies / File' },
        ].map((field) => (
          <div key={field.key}>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{field.label}</label>
            <input
              type="number"
              step="0.25"
              min="0"
              value={String((form as unknown as Record<string, number>)[field.key] ?? 0)}
              onChange={(e) => setForm((prev) => ({ ...prev, [field.key]: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
            />
          </div>
        ))}
      </div>
    </form>
  );
}
