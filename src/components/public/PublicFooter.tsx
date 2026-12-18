import { BrandLogo } from '../BrandLogo';
import { navigateTo } from '../../lib/router';

export function PublicFooter() {
  return (
    <footer className="border-t border-slate-200 bg-slate-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="space-y-3">
            <BrandLogo dark />
            <p className="text-sm text-slate-400 leading-relaxed">
              Multi-tenant QR print workflow platform built for xerox centres, campus print shops, and commercial printing counters across India.
            </p>
            <p className="text-xs text-slate-500">qrprint.in · Currency: INR (₹) · IST</p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200 mb-3">Platform</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => navigateTo('/how-it-works')} className="hover:text-emerald-400 cursor-pointer">
                  How It Works
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigateTo('/features')} className="hover:text-emerald-400 cursor-pointer">
                  Features
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigateTo('/for-shops')} className="hover:text-emerald-400 cursor-pointer">
                  For Printing Shops
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigateTo('/find-shops')} className="hover:text-emerald-400 cursor-pointer">
                  Find Nearby Shops
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigateTo('/pricing')} className="hover:text-emerald-400 cursor-pointer">
                  Pricing Plans
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200 mb-3">Portals</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => navigateTo('/register-shop')} className="hover:text-emerald-400 cursor-pointer">
                  Register Your Shop
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigateTo('/login')} className="hover:text-emerald-400 cursor-pointer">
                  Shop Owner & Staff Login
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigateTo('/track')} className="hover:text-emerald-400 cursor-pointer">
                  Track Guest Order
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigateTo('/customer')} className="hover:text-emerald-400 cursor-pointer">
                  Customer Portal
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200 mb-3">Support & Legal</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => navigateTo('/faq')} className="hover:text-emerald-400 cursor-pointer">
                  FAQ
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigateTo('/contact')} className="hover:text-emerald-400 cursor-pointer">
                  Contact Support
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigateTo('/terms')} className="hover:text-emerald-400 cursor-pointer">
                  Terms & Conditions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigateTo('/privacy')} className="hover:text-emerald-400 cursor-pointer">
                  Privacy Policy & Auto-Delete
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-slate-800 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} QRPrint. All rights reserved.</span>
          <span className="inline-flex items-center gap-2 font-semibold text-slate-200">
            <img
              src="/assets/aistudio/QRPrint_Scanning_Logo_46e4504f.png"
              alt="QRPrint"
              className="h-6 w-6 rounded-full bg-white object-cover"
            />
            <span>Powered by QRPrint</span>
          </span>
          <span className="text-slate-500">Encrypted uploads · Auto-expiry purge · Multi-tenant</span>
        </div>
      </div>
    </footer>
  );
}
