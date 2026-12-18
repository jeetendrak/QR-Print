import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Eye,
  Layers,
  MapPin,
  Printer,
  Send,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { navigateTo } from '../../lib/router';
import { formatInr } from '../../lib/pricing';
import { QRPRINT_BADGE_LOGO } from '../BrandLogo';
import heroShopImg from '../../assets/images/qrprint_hero_shop_1797614859550.jpg';
import filesChaosImg from '../../assets/images/qrprint_files_chaos_1797614860237.jpg';
import stressedOperatorImg from '../../assets/images/qrprint_stressed_operator_1797614861375.jpg';
import qrStandeeImg from '../../assets/images/qrprint_qr_standee_1797614861653.jpg';
import customerScanImg from '../../assets/images/qrprint_customer_scan_1797614863248.jpg';
import dashboardLaptopImg from '../../assets/images/qrprint_dashboard_laptop_1797614862248.jpg';

function MintWaveDivider({ flip = false }: { flip?: boolean }) {
  return (
    <div
      className={`pointer-events-none select-none w-full overflow-hidden leading-none ${flip ? 'rotate-180' : ''}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 72"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="block w-full h-10 sm:h-14"
        preserveAspectRatio="none"
      >
        <path
          d="M0 44C220 8 440 74 720 42C1000 10 1220 56 1440 24V72H0V44Z"
          fill="#10B981"
          fillOpacity="0.16"
        />
        <path
          d="M0 54C260 22 500 72 780 46C1060 20 1260 58 1440 34V72H0V54Z"
          fill="#059669"
          fillOpacity="0.22"
        />
      </svg>
    </div>
  );
}

function StudioVisual({
  src,
  alt,
  aspectClass = 'aspect-[4/3]',
}: {
  src: string;
  alt: string;
  aspectClass?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${aspectClass} w-full rounded-3xl bg-gradient-to-br from-[#E2F3EC] to-[#D4EDE4] flex flex-col items-center justify-center p-6 text-center`}
      >
        <Printer className="h-10 w-10 text-emerald-700 mb-3" />
        <p className="text-sm font-semibold text-[#0B1528]">{alt}</p>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-3xl bg-[#EAF5F1] shadow-[0_20px_50px_-24px_rgba(4,120,87,0.22)] ${aspectClass}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
      <img
        src={QRPRINT_BADGE_LOGO}
        alt="QRPrint"
        className="pointer-events-none select-none absolute bottom-3 right-3 h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-white p-0.5 shadow-md ring-1 ring-emerald-200/80 object-cover"
      />
    </div>
  );
}

export function HomePage() {
  const { platformSettings, plans } = useAuth();

  return (
    <div className="bg-[#F6FBF9] text-[#0B1528]">
      {/* 1. Hero — Xerox & Printing Shop Storefront */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#E8F5F0] via-[#EEF8F4] to-[#F6FBF9]">
        <div className="mx-auto max-w-7xl px-4 pt-12 pb-10 sm:px-6 sm:pt-16 sm:pb-12 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5 space-y-6">
              <p className="text-xs font-semibold tracking-wide text-emerald-800">
                QRPrint · Print, copy, scan &amp; collect
              </p>

              <h1
                className="font-extrabold tracking-tight text-[#0B1528] leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
              >
                {platformSettings.heroHeadline && platformSettings.heroHeadline !== 'Turn counter chaos into one simple QR scan.' ? (
                  platformSettings.heroHeadline
                ) : (
                  <>
                    Do you own a{' '}
                    <span className="relative inline-block text-[#047857]">
                      <span className="relative z-10">Xerox or</span>
                      <span
                        className="absolute inset-x-0 bottom-1 h-3 bg-emerald-300/45 -rotate-1 rounded-sm"
                        aria-hidden="true"
                      />
                    </span>{' '}
                    <span className="relative inline-block text-[#047857]">
                      <span className="relative z-10">printing shop?</span>
                      <span
                        className="absolute inset-x-0 bottom-1 h-3 bg-emerald-300/45 rounded-sm"
                        aria-hidden="true"
                      />
                    </span>
                  </>
                )}
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-md">
                {platformSettings.heroSubheadline ||
                  'One permanent QR code for your counter. Customers upload files, choose print settings, and submit orders—without WhatsApp clutter or app downloads.'}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigateTo('/register-shop')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#047857] px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_25px_-10px_rgba(4,120,87,0.55)] hover:bg-[#065F46] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Register Your Shop Free</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/find-shops')}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-[#0B1528] shadow-sm hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MapPin className="h-4 w-4 text-[#047857]" />
                  <span>Find Nearby Shops</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-xs font-medium text-slate-600">
                <span>No customer login</span>
                <span aria-hidden="true" className="text-emerald-600">·</span>
                <span>Auto-expiring private files</span>
                <span aria-hidden="true" className="text-emerald-600">·</span>
                <button
                  type="button"
                  onClick={() => navigateTo('/track')}
                  className="font-semibold text-[#047857] hover:underline cursor-pointer"
                >
                  Track guest order
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <StudioVisual
                src={heroShopImg}
                alt="Modern Xerox and printing shop storefront with commercial copier"
                aspectClass="aspect-[16/9]"
              />
            </div>
          </div>
        </div>
        <MintWaveDivider />
      </section>

      {/* 2. Problem Story — Files Everywhere */}
      <section className="py-16 sm:py-20 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6 order-2 lg:order-1">
              <StudioVisual
                src={filesChaosImg}
                alt="Paper organizer tray receiving documents from chat, email, downloads, and laptops"
                aspectClass="aspect-[4/3]"
              />
            </div>
            <div className="lg:col-span-6 order-1 lg:order-2 space-y-5">
              <p className="text-xs font-semibold tracking-wide text-emerald-700">
                01. The daily counter problem
              </p>
              <h2
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1528] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                WhatsApp. Email. Downloads.{' '}
                <span className="relative inline-block text-[#047857]">
                  <span className="relative z-10">Files everywhere.</span>
                  <span
                    className="absolute inset-x-0 bottom-0.5 h-2.5 bg-emerald-300/40 rounded-sm"
                    aria-hidden="true"
                  />
                </span>
              </h2>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-lg">
                Customers send PDFs, Word docs, and phone photos from different platforms, formats, and devices—forcing your staff to hunt across chats before every single print.
              </p>
              <div className="pt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-slate-700">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-slate-400" />
                  Mixed chat threads
                </span>
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-slate-400" />
                  Unclear print counts
                </span>
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-slate-400" />
                  Files left on counter PCs
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Problem Story — More Confusion */}
      <section className="py-16 sm:py-20 bg-[#EEF8F4]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-semibold tracking-wide text-emerald-700">
                02. Why busy hours slow down
              </p>
              <h2
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1528] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                More customers. More files.{' '}
                <span className="relative inline-block text-[#047857]">
                  <span className="relative z-10">More confusion.</span>
                  <span
                    className="absolute inset-x-0 bottom-0.5 h-2.5 bg-emerald-300/45 rounded-sm"
                    aria-hidden="true"
                  />
                </span>
              </h2>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-md">
                Documents get lost, printed twice, or sent in the wrong format. Every reprint costs paper, toner, and time while walk-in queues grow longer.
              </p>
              <button
                type="button"
                onClick={() => navigateTo('/how-it-works')}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#0B1528] shadow-sm hover:bg-emerald-50 transition-colors cursor-pointer"
              >
                <span>See how QRPrint fixes it</span>
                <ArrowRight className="h-4 w-4 text-[#047857]" />
              </button>
            </div>
            <div className="lg:col-span-7">
              <StudioVisual
                src={stressedOperatorImg}
                alt="Print shop operator managing stacks of paper and confusing file requests"
                aspectClass="aspect-[4/3]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4. Solution — One QR Code */}
      <section className="py-16 sm:py-20 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <StudioVisual
                src={qrStandeeImg}
                alt="Counter QR code standee being scanned by a smartphone camera"
                aspectClass="aspect-[4/3]"
              />
            </div>
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-semibold tracking-wide text-emerald-700">
                03. The QRPrint way
              </p>
              <h2
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1528] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                One QR Code changes the way you{' '}
                <span className="relative inline-block text-[#047857]">
                  <span className="relative z-10">receive files.</span>
                  <span
                    className="absolute inset-x-0 bottom-0.5 h-2.5 bg-emerald-300/40 rounded-sm"
                    aria-hidden="true"
                  />
                </span>
              </h2>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-lg">
                Print your permanent counter standee once from the dashboard. Every customer opens your shop’s dedicated upload link with zero app install and zero phone number sharing.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="rounded-2xl bg-[#F2FBF7] p-5">
                  <p className="text-sm font-bold text-[#0B1528]">Print-ready A4 QR poster</p>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    Download your branded standee PDF straight after registering your shop.
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F2FBF7] p-5">
                  <p className="text-sm font-bold text-[#0B1528]">Auto-expiring private storage</p>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    Files lock during active printing and purge automatically once completed.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Customer Journey — Scan, Select & Submit */}
      <section className="py-16 sm:py-20 bg-[#EEF8F4]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-semibold tracking-wide text-emerald-700">
                04. Effortless for walk-in customers
              </p>
              <h2
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1528] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Your customers scan, select and submit{' '}
                <span className="relative inline-block text-[#047857]">
                  <span className="relative z-10">their files.</span>
                  <span
                    className="absolute inset-x-0 bottom-0.5 h-2.5 bg-emerald-300/45 rounded-sm"
                    aria-hidden="true"
                  />
                </span>
              </h2>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-md">
                A quick, guided upload flow for students, offices, and walk-ins—with live INR ₹ estimates and independent settings for each file.
              </p>
            </div>
            <div className="lg:col-span-7">
              <StudioVisual
                src={customerScanImg}
                alt="Smiling college student scanning a shop QR code on her smartphone"
                aspectClass="aspect-[4/3]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div className="rounded-2xl bg-white p-6 shadow-[0_12px_30px_-20px_rgba(11,21,40,0.2)] flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                <Upload className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-emerald-700 tabular-nums">01</p>
                <h3 className="text-base font-bold text-[#0B1528]">Choose Files</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Upload PDF, DOC, DOCX, JPG, or PNG files directly from any phone or laptop.
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-white p-6 shadow-[0_12px_30px_-20px_rgba(11,21,40,0.2)] flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                <ClipboardList className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-emerald-700 tabular-nums">02</p>
                <h3 className="text-base font-bold text-[#0B1528]">Select Print Options</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Pick B&amp;W or color, single or duplex, paper size, copies, binding, and expiry timer per file.
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-white p-6 shadow-[0_12px_30px_-20px_rgba(11,21,40,0.2)] flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                <Send className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-emerald-700 tabular-nums">03</p>
                <h3 className="text-base font-bold text-[#0B1528]">Submit &amp; Track</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Get a live order code and private tracking link immediately—no signup required.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Shop Owner Dashboard — All in One Place */}
      <section className="py-16 sm:py-20 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6 order-2 lg:order-1">
              <StudioVisual
                src={dashboardLaptopImg}
                alt="Laptop showing QRPrint print requests queue beside an office printer"
                aspectClass="aspect-[4/3]"
              />
            </div>
            <div className="lg:col-span-6 order-1 lg:order-2 space-y-5">
              <p className="text-xs font-semibold tracking-wide text-emerald-700">
                05. Organized shop counter queue
              </p>
              <h2
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1528] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                You receive, check and print —{' '}
                <span className="relative inline-block text-[#047857]">
                  <span className="relative z-10">all in one place.</span>
                  <span
                    className="absolute inset-x-0 bottom-0.5 h-2.5 bg-emerald-300/40 rounded-sm"
                    aria-hidden="true"
                  />
                </span>
              </h2>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-lg">
                Preview uploaded documents securely, confirm pricing, assign print operators, and mark orders Ready for Pickup—all from a single fast workspace.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="rounded-2xl bg-[#F2FBF7] p-4 text-center">
                  <Layers className="h-6 w-6 text-[#047857] mx-auto mb-2" />
                  <p className="text-xs font-bold text-[#0B1528]">All Requests in One Place</p>
                </div>
                <div className="rounded-2xl bg-[#F2FBF7] p-4 text-center">
                  <Eye className="h-6 w-6 text-[#047857] mx-auto mb-2" />
                  <p className="text-xs font-bold text-[#0B1528]">Preview Before Print</p>
                </div>
                <div className="rounded-2xl bg-[#F2FBF7] p-4 text-center">
                  <Printer className="h-6 w-6 text-[#047857] mx-auto mb-2" />
                  <p className="text-xs font-bold text-[#0B1528]">Print Faster</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Pricing Preview */}
      <section className="py-16 sm:py-20 bg-[#F6FBF9] border-t border-emerald-100/80">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold tracking-wide text-emerald-700">
                Simple freemium pricing
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#0B1528]">
                Start free. Upgrade as your counter grows.
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('/pricing')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#047857] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Compare all plans</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`rounded-2xl bg-white p-6 flex flex-col justify-between transition-shadow ${
                  plan.code === 'PROFESSIONAL'
                    ? 'ring-2 ring-[#047857] shadow-[0_18px_40px_-24px_rgba(4,120,87,0.4)]'
                    : 'shadow-[0_10px_28px_-22px_rgba(11,21,40,0.22)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#0B1528]">{plan.name}</h3>
                    {plan.code === 'PROFESSIONAL' && (
                      <span className="text-xs font-semibold text-[#047857]">Popular</span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 min-h-[2rem]">{plan.tagline}</p>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-[#0B1528] tabular-nums">
                      {formatInr(plan.monthlyPriceInr)}
                    </span>
                    <span className="text-xs text-slate-500">/month</span>
                  </div>
                  <ul className="mt-5 space-y-2 text-xs text-slate-600">
                    <li className="tabular-nums">{plan.monthlyOrderLimit.toLocaleString('en-IN')} orders / month</li>
                    <li className="tabular-nums">
                      {plan.storageLimitMb >= 1024 ? `${plan.storageLimitMb / 1024} GB` : `${plan.storageLimitMb} MB`} private storage
                    </li>
                    <li className="tabular-nums">{plan.qrLimit} QR code{plan.qrLimit > 1 ? 's' : ''}</li>
                    <li className="tabular-nums">{plan.staffLimit} staff member{plan.staffLimit === 1 ? '' : 's'}</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('/register-shop')}
                  className={`mt-6 w-full rounded-full px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    plan.code === 'PROFESSIONAL'
                      ? 'bg-[#047857] text-white hover:bg-[#065F46]'
                      : 'bg-[#EEF8F4] text-[#0B1528] hover:bg-emerald-100'
                  }`}
                >
                  {plan.monthlyPriceInr === 0 ? 'Start Free' : `Choose ${plan.name}`}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Closing Upgrade Banner */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#EEF8F4] to-[#E2F3EC]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="space-y-3 max-w-xl">
              <h2
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1528] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Upgrade your printing counter with{' '}
                <span className="text-[#047857]">QRPrint</span>.
              </h2>
              <p className="text-base text-slate-600">
                A simple, secure, and organized file collection workflow for every Xerox and printing business in India.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigateTo('/register-shop')}
                className="inline-flex items-center gap-2 rounded-full bg-[#065F46] px-7 py-3.5 text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(6,95,70,0.6)] hover:bg-[#044C38] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Get Started Free</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/find-shops')}
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-[#0B1528] shadow-sm hover:bg-emerald-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Find a Shop</span>
              </button>
            </div>
          </div>
        </div>
        <MintWaveDivider />
      </section>
    </div>
  );
}
