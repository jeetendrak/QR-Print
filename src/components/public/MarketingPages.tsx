import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileCheck2,
  HelpCircle,
  Lock,
  Mail,
  MapPin,
  Printer,
  QrCode,
  Shield,
  Sliders,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { formatInr } from '../../lib/pricing';
import { navigateTo } from '../../lib/router';

export function HowItWorksPage() {
  const steps = [
    {
      num: '01',
      title: 'Shop Registers & Places Counter QR',
      detail:
        'A xerox or print shop completes onboarding in 2 minutes, configures ₹ rates per paper size & mode, and downloads an A4 branded QR counter poster.',
    },
    {
      num: '02',
      title: 'Customer Scans QR Without Login',
      detail:
        'Walk-in customers scan the shop QR with any camera app. Guest uploads work with zero sign-up—or customers sign in with Google to save order history.',
    },
    {
      num: '03',
      title: 'Multi-File Upload With Independent Settings',
      detail:
        'Customers upload PDF, DOCX, JPG, or PNG files, choose B&W or Color, A4/A3/A5/Legal/Letter, Single/Double sided, copies, stapling/binding/lamination, and an upload timer.',
    },
    {
      num: '04',
      title: 'Shop Previews, Assigns Staff & Prints',
      detail:
        'Active order files are automatically protected from early expiry. Operators preview files via signed URLs, adjust pricing if needed, print, and mark Ready for Pickup.',
    },
    {
      num: '05',
      title: 'Auto-Purge After Completion',
      detail:
        'Once printed & collected, files stay locked only for the shop’s configured retention window before verified disk removal.',
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8 space-y-12">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Workflow</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold text-slate-900">How QRPrint Works</h1>
        <p className="mt-3 text-slate-600 text-lg">
          Designed for high-speed Indian photocopy counters where seconds matter during rush hour.
        </p>
      </div>

      <div className="space-y-4">
        {steps.map((step) => (
          <div key={step.num} className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row gap-5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 font-mono-num text-lg font-bold text-emerald-700">
              {step.num}
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{step.title}</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{step.detail}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-emerald-900 p-8 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <h3 className="text-xl font-bold">Ready to try it at your counter?</h3>
          <p className="text-sm text-emerald-100 mt-1">Start on the Free plan with 50 monthly orders and instant QR generation.</p>
        </div>
        <button
          type="button"
          onClick={() => navigateTo('/register-shop')}
          className="rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-emerald-900 hover:bg-emerald-50 shrink-0 cursor-pointer"
        >
          Register Shop Free
        </button>
      </div>
    </div>
  );
}

export function FeaturesPage() {
  const features = [
    { icon: QrCode, title: 'Permanent Branded QR Codes', desc: 'Generate PNG, SVG, and printable A4 PDF counter standees with scan-to-order conversion analytics.' },
    { icon: Sliders, title: 'Per-File Print Options', desc: 'Each file inside one order gets independent B&W/Color, paper size, duplex, orientation, page range, and finishing specs.' },
    { icon: FileCheck2, title: 'Dynamic INR Pricing Engine', desc: 'Accurately distinguishes printed impressions vs duplex physical sheets, paper multipliers, bulk discounts, and GST.' },
    { icon: Clock, title: 'Expiry & Active Order Lock', desc: 'Upload timers automatically lock when an order is submitted so shop operators never lose active jobs.' },
    { icon: Lock, title: 'Magic-Byte Security Scanner', desc: 'Private disk storage, executable blocking, short-lived HMAC signed URLs, and verified disk deletion logs.' },
    { icon: Users, title: 'Shop Manager & Operator RBAC', desc: 'Invite team members, assign orders to specific operators, and restrict access to billing & pricing.' },
    { icon: MapPin, title: 'Google Maps Shop Discovery', desc: 'Customers locate nearby verified print shops by GPS, city, or PIN code and open directions immediately.' },
    { icon: Printer, title: 'Print Job & Device Foundation', desc: 'Register counter printers and manage print queue priorities alongside future local print-agent readiness.' },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 space-y-12">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Platform Capabilities</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold text-slate-900">Built for Real Print Operations</h1>
        <p className="mt-3 text-slate-600 text-lg">
          Every workflow detail from customer upload to verified file deletion and GST-ready subscription billing.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => {
          const Icon = f.icon;
          return (
            <div key={f.title} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="h-10 w-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900">{f.title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{f.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ForShopsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8 space-y-10">
      <div className="space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">For Printing & Xerox Businesses</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
          Serve 3x more walk-in customers without WhatsApp fatigue.
        </h1>
        <p className="text-lg text-slate-600">
          Keep your personal phone number private, eliminate wrong print jobs, and get instant price transparency before you even hit Print.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">Why Shop Owners Switch to QRPrint</h2>
          <ul className="space-y-2.5 text-sm text-slate-600">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
              <span>Customers enter copies, color, and page ranges themselves—zero counter miscommunication.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
              <span>Accept Cash at Counter, UPI QR, or Online payment—require prepayment if desired.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
              <span>Show up on QRPrint’s public Nearby Shops map to capture new local demand.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
              <span>Automatic post-print file purging keeps your counter PCs clean and customer documents safe.</span>
            </li>
          </ul>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Instant Shop Onboarding</h2>
            <p className="mt-2 text-sm text-slate-600">
              Sign in with Google, enter your shop name, city, and base rates, and immediately download your printable A4 QR counter standee.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('/register-shop')}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <span>Create Your Shop Counter</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function PricingPage() {
  const { plans } = useAuth();
  const [annual, setAnnual] = useState(false);

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-12">
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Transparent INR Pricing</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">Plans for Every Print Counter</h1>
        <p className="text-slate-600">
          Start free and upgrade anytime via Razorpay as your order volume and team grow.
        </p>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setAnnual(false)}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              !annual ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setAnnual(true)}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              annual ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Annual (Save ~17%)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => {
          const price = annual ? plan.annualPriceInr : plan.monthlyPriceInr;
          return (
            <div
              key={plan.id}
              className={`rounded-2xl border bg-white p-6 flex flex-col justify-between ${
                plan.code === 'PROFESSIONAL' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{plan.name}</h2>
                  {plan.code === 'PROFESSIONAL' && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                      <Sparkles className="h-3.5 w-3.5" /> Best Value
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500 min-h-[2rem]">{plan.tagline}</p>

                <div className="mt-5 flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold text-slate-900 tabular-nums">{formatInr(price)}</span>
                  <span className="text-xs text-slate-500">/{annual ? 'year' : 'month'}</span>
                </div>

                <ul className="mt-6 space-y-2.5 text-sm text-slate-700">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{plan.monthlyOrderLimit.toLocaleString('en-IN')} orders / month</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{plan.storageLimitMb >= 1024 ? `${plan.storageLimitMb / 1024} GB` : `${plan.storageLimitMb} MB`} private storage</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{plan.qrLimit} QR code{plan.qrLimit > 1 ? 's' : ''}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{plan.staffLimit} staff account{plan.staffLimit === 1 ? '' : 's'}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{plan.branchLimit ?? 1} shop branch{(plan.branchLimit ?? 1) > 1 ? 'es' : ''}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className={`h-4 w-4 shrink-0 ${plan.customBranding ? 'text-emerald-600' : 'text-slate-300'}`} />
                    <span className={plan.customBranding ? '' : 'text-slate-400 line-through'}>Custom shop branding</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className={`h-4 w-4 shrink-0 ${plan.advancedAnalytics ? 'text-emerald-600' : 'text-slate-300'}`} />
                    <span className={plan.advancedAnalytics ? '' : 'text-slate-400 line-through'}>Advanced analytics & CSV</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => navigateTo('/register-shop')}
                className={`mt-8 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  plan.code === 'PROFESSIONAL'
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {price === 0 ? 'Start Free' : 'Get Started'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FAQPage() {
  const faqs = [
    {
      q: 'Do walk-in customers need to create an account or install an app?',
      a: 'No. Customers simply scan your QR code, upload files, select print options, and get a private tracking link right away. Optional Google login lets frequent customers save order history and follow shops.',
    },
    {
      q: 'What happens if the customer sets a 10-minute file timer before submitting?',
      a: 'Before an order is placed, unsubmitted temporary files auto-delete when the countdown hits zero. Once the customer submits the order, files automatically lock into Active Order Retention so the shop never loses an active print job.',
    },
    {
      q: 'How does double-sided vs single-sided pricing work?',
      a: 'QRPrint’s pricing engine separately tracks page impressions and physical sheets consumed (ceiling of pages/2 for duplex), applying your shop’s configured double-sided and single-sided rates accurately.',
    },
    {
      q: 'Can my print shop operators view my billing or change my pricing?',
      a: 'No. Print Operators only see assigned print jobs, order statuses, and file previews. Pricing configuration, staff management, and subscription billing are restricted to the Shop Owner.',
    },
    {
      q: 'Can a single customer upload multiple files with different print settings?',
      a: 'Yes! One file can be Color A3 single-sided with lamination, while another file in the same order is B&W A4 double-sided with stapling.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Help Center</p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Frequently Asked Questions</h1>
      </div>
      <div className="space-y-4">
        {faqs.map((item) => (
          <div key={item.q} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900 flex items-start gap-2.5">
              <HelpCircle className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <span>{item.q}</span>
            </h2>
            <p className="mt-2 pl-7 text-sm text-slate-600 leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-12 gap-10">
      <div className="md:col-span-5 space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Contact Us</p>
        <h1 className="text-3xl font-extrabold text-slate-900">Get in touch with QRPrint</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Questions about onboarding multi-branch print shops, Razorpay setup, or enterprise plans? Send us a note.
        </p>
        <div className="pt-2 space-y-2 text-sm text-slate-700">
          <p className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-emerald-600" />
            <span>support@qrprint.in</span>
          </p>
          <p className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-emerald-600" />
            <span>Bengaluru & Pune, India (IST)</span>
          </p>
        </div>
      </div>
      <div className="md:col-span-7 rounded-2xl border border-slate-200 bg-white p-6">
        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
            <h2 className="text-lg font-bold text-slate-900">Inquiry Recorded</h2>
            <p className="text-sm text-slate-600">Thank you, {name || 'partner'}. Our team will reply to {email || 'your email'} within 1 business day.</p>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmitted(true);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rajesh Sharma"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="shop@example.in"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us about your printing shop or inquiry..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Send Message
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function LegalPage({ type }: { type: 'terms' | 'privacy' }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-6">
      <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold uppercase tracking-wider">
        <Shield className="h-4 w-4" />
        <span>Legal & Data Protection</span>
      </div>
      <h1 className="text-3xl font-extrabold text-slate-900">
        {type === 'terms' ? 'Terms & Conditions' : 'Privacy Policy & Document Retention'}
      </h1>
      {type === 'terms' ? (
        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <p>QRPrint provides multi-tenant print order management and temporary document relay services for independent printing and photocopy businesses in India.</p>
          <p><strong>1. Document Responsibility:</strong> Customers retain full responsibility for uploaded content and must not upload illegal, infringing, or executable payloads. Magic-byte inspection automatically rejects scripts and binaries.</p>
          <p><strong>2. Pricing & Orders:</strong> Estimates displayed during QR upload use the shop’s configured rates. Shops confirm final charges before or during order processing.</p>
          <p><strong>3. SaaS Subscriptions:</strong> Shop subscription tiers regulate monthly order quotas, storage quotas, QR code counts, and staff seats. Upgrades take effect immediately upon payment verification.</p>
        </div>
      ) : (
        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <p><strong>1. Private Document Isolation:</strong> All uploaded PDFs, Office files, and images are stored privately on the server and accessed exclusively via short-lived (120-second) HMAC-signed URLs authorized for the customer’s session and the receiving shop.</p>
          <p><strong>2. Auto-Expiry & Verified Deletion:</strong> Unsubmitted upload-session files purge automatically when the selected timer expires. Submitted order files remain safely locked while printing is in progress, then expire automatically after completion with verified disk deletion audit records.</p>
          <p><strong>3. User Data Rights:</strong> Signed-in customers may download an archive of their account/order metadata or submit an account deletion request at any time from the Customer Portal.</p>
        </div>
      )}
    </div>
  );
}
