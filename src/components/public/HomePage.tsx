import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Printer,
  QrCode,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { navigateTo } from '../../lib/router';
import { formatInr } from '../../lib/pricing';
import heroShopImg from '../../assets/images/hero_qrprint_shop_1797604615551.jpg';
import customerScanImg from '../../assets/images/customer_qr_scan_1797604614197.jpg';
import ownerWorkspaceImg from '../../assets/images/shop_owner_workspace_1797604616870.jpg';

export function HomePage() {
  const { platformSettings, plans } = useAuth();

  const problemSteps = [
    {
      title: 'WhatsApp & USB Clutter',
      desc: 'Files arrive mixed across personal chats, emails, and pen drives with vague text messages like "print 4 copies color".',
    },
    {
      title: 'Lost & Repeated Prints',
      desc: 'Operators waste expensive paper reprinting wrong sizes or single-sided instead of duplex when instructions are unclear.',
    },
    {
      title: 'Privacy & Storage Risk',
      desc: 'Customer ID proofs, contracts, and exam notes remain sitting on counter PCs indefinitely without auto-deletion.',
    },
  ];

  const solutionSteps = [
    {
      icon: QrCode,
      step: '01',
      title: 'Scan Shop QR Code',
      desc: 'Customer points their phone camera at your counter standee and opens your branded upload page instantly.',
    },
    {
      icon: Upload,
      step: '02',
      title: 'Upload & Configure Each File',
      desc: 'Multi-file upload with independent B&W/Color, paper size, simplex/duplex, copies, binding, and expiry timer.',
    },
    {
      icon: Printer,
      step: '03',
      title: 'Review, Print & Collect',
      desc: 'Shop receives an organized queue with exact ₹ estimates, previews PDFs cleanly, prints, and marks Ready for Pickup.',
    },
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-b from-emerald-50/70 via-white to-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700">
                <QrCode className="h-4 w-4" />
                <span>QRPrint SaaS · Built for Indian Print Counters</span>
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl leading-[1.1]">
                {platformSettings.heroHeadline || 'Turn counter chaos into one simple QR scan.'}
              </h1>

              <p className="text-lg text-slate-600 leading-relaxed max-w-xl">
                {platformSettings.heroSubheadline ||
                  'Customers scan your permanent shop QR code, upload files with exact print preferences, and track their order—no WhatsApp clutter, no app download required.'}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigateTo('/register-shop')}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors cursor-pointer"
                >
                  <span>Register Your Shop Free</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/find-shops')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <MapPin className="h-4 w-4 text-emerald-600" />
                  <span>Find Nearby Shops</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/track')}
                  className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  <span>Track Guest Order</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  No customer login required
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Auto-expiring encrypted files
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Live INR ₹ price estimates
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-lg">
                <img
                  src={heroShopImg}
                  alt="Customer scanning QR code at a modern QRPrint counter"
                  className="h-72 sm:h-96 w-full object-cover"
                />
                <div className="bg-white px-5 py-4 border-t border-slate-100 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">Permanent Counter QR Standee</p>
                    <p className="text-xs text-slate-500">Print once · Never expires · Multi-file queue ready</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('/register-shop')}
                    className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Get Your QR
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why Old Print Counters Struggle */}
      <section className="py-16 bg-slate-50 border-b border-slate-200/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Stop losing files across WhatsApp, Gmail, and Downloads.
            </h2>
            <p className="mt-2 text-slate-600">
              More walk-in customers shouldn’t mean chaotic chats and wasted re-prints at your counter.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {problemSteps.map((item) => (
              <div key={item.title} className="rounded-xl border border-slate-200 bg-white p-6">
                <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3-Step Workflow with Visual Split */}
      <section className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
                <img
                  src={customerScanImg}
                  alt="Customer selecting print options on mobile after scanning QR code"
                  className="h-80 w-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-7 space-y-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Customer Journey</p>
                <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900">
                  Scan, customize per file, and print in under 30 seconds.
                </h2>
              </div>
              <div className="space-y-4">
                {solutionSteps.map((s) => {
                  const Icon = s.icon;
                  return (
                    <div key={s.step} className="flex items-start gap-4 rounded-xl border border-slate-200 p-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-xs font-mono-num font-semibold text-emerald-700">STEP {s.step}</div>
                        <h3 className="text-base font-bold text-slate-900">{s.title}</h3>
                        <p className="mt-1 text-sm text-slate-600">{s.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Shop Workflow Showcase */}
      <section className="py-16 bg-slate-900 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">Shop Owner Workspace</p>
              <h2 className="text-3xl font-bold">
                Receive, preview, assign, and print — all in one dashboard.
              </h2>
              <p className="text-slate-300 leading-relaxed">
                Every file arrives cleanly structured with page counts, paper size, simplex/duplex, finishing add-ons, and automatic INR estimates. Assign operators, confirm pricing, and notify customers when ready.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="rounded-xl border border-slate-800 bg-slate-800/50 p-4">
                  <FileText className="h-5 w-5 text-emerald-400 mb-2" />
                  <p className="text-sm font-semibold">Per-File Print Specs</p>
                  <p className="text-xs text-slate-400 mt-1">PDF in Color + Notes in B&W Duplex inside a single order.</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-800/50 p-4">
                  <Clock className="h-5 w-5 text-emerald-400 mb-2" />
                  <p className="text-sm font-semibold">Verified Auto-Deletion</p>
                  <p className="text-xs text-slate-400 mt-1">Active orders stay safe; expired files are purged with audit proof.</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-800/50 p-4">
                  <Users className="h-5 w-5 text-emerald-400 mb-2" />
                  <p className="text-sm font-semibold">Staff Role Controls</p>
                  <p className="text-xs text-slate-400 mt-1">Shop Managers & Print Operators with clear job assignments.</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-800/50 p-4">
                  <ShieldCheck className="h-5 w-5 text-emerald-400 mb-2" />
                  <p className="text-sm font-semibold">Private Signed Access</p>
                  <p className="text-xs text-slate-400 mt-1">No public file URLs. Magic-byte validation blocks executables.</p>
                </div>
              </div>
            </div>
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-slate-700 shadow-2xl">
                <img
                  src={ownerWorkspaceImg}
                  alt="Printing shop operator managing orders on QRPrint dashboard"
                  className="h-80 sm:h-96 w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Plans Preview */}
      <section className="py-16 bg-slate-50 border-t border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Simple Freemium Pricing</p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900">
                Start Free. Scale as your daily print volume grows.
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('/pricing')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <span>Compare all plans & annual savings</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`rounded-xl border bg-white p-6 flex flex-col justify-between ${
                  plan.code === 'PROFESSIONAL' ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">{plan.name}</h3>
                    {plan.code === 'PROFESSIONAL' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Sparkles className="h-3.5 w-3.5" /> Popular
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 min-h-[2rem]">{plan.tagline}</p>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                      {formatInr(plan.monthlyPriceInr)}
                    </span>
                    <span className="text-xs text-slate-500">/month</span>
                  </div>
                  <ul className="mt-5 space-y-2 text-xs text-slate-600">
                    <li>• {plan.monthlyOrderLimit.toLocaleString('en-IN')} orders / month</li>
                    <li>• {plan.storageLimitMb >= 1024 ? `${plan.storageLimitMb / 1024} GB` : `${plan.storageLimitMb} MB`} private storage</li>
                    <li>• {plan.qrLimit} QR code{plan.qrLimit > 1 ? 's' : ''}</li>
                    <li>• {plan.staffLimit} staff member{plan.staffLimit === 1 ? '' : 's'}</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('/register-shop')}
                  className={`mt-6 w-full rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    plan.code === 'PROFESSIONAL'
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'border border-slate-300 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {plan.monthlyPriceInr === 0 ? 'Start Free' : `Choose ${plan.name}`}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
