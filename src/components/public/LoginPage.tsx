import { useEffect } from 'react';
import { ArrowRight, Lock, MapPin, QrCode, ShieldCheck, Store, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { BrandBadge } from '../BrandLogo';
import { navigateTo } from '../../lib/router';

export function LoginPage() {
  const { firebaseUser, isAdmin, myShops, signingIn, authError, signInWithGoogle } = useAuth();

  useEffect(() => {
    if (!firebaseUser) return;
    if (isAdmin) {
      navigateTo('/admin');
    } else if (myShops.length > 0) {
      navigateTo('/dashboard');
    }
  }, [firebaseUser, isAdmin, myShops]);

  const handleLogin = async (preferredRole: 'CUSTOMER' | 'SHOP_OWNER') => {
    const res = await signInWithGoogle(preferredRole);
    if (!res) return;
    if (preferredRole === 'SHOP_OWNER') {
      // Wait for shops or route to register-shop if none owned yet
      navigateTo(myShops.length > 0 ? '/dashboard' : '/register-shop');
    } else if (isAdmin) {
      navigateTo('/admin');
    } else {
      navigateTo('/customer');
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
        <div className="lg:col-span-6 space-y-5">
          <div className="flex items-center gap-3">
            <BrandBadge size={52} className="ring-2 ring-emerald-100" />
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
              <Lock className="h-4 w-4" />
              <span>Secure Portal Access</span>
            </div>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
            Sign in to QRPrint
          </h1>
          <p className="text-slate-600 leading-relaxed">
            One secure Google sign-in connects your printing shop workspace, staff operator queue, or customer print history.
          </p>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Sending files as a walk-in guest?</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              You don’t need an account to print! Find a nearby print shop or open your tracking link directly.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigateTo('/find-shops')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                <span>Find Shops Near Me</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/track')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5 text-emerald-600" />
                <span>Track Guest Order</span>
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
          {authError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
              {authError}
            </div>
          )}

          {firebaseUser ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-xs font-semibold text-emerald-800">Signed in as</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">{firebaseUser.email}</p>
              </div>
              <div className="grid grid-cols-1 gap-3">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => navigateTo('/admin')}
                    className="flex items-center justify-between rounded-xl border border-slate-900 bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      Open Super Admin Portal
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                {myShops.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => navigateTo('/dashboard')}
                    className="flex items-center justify-between rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Store className="h-4 w-4" />
                      Open Shop Dashboard ({myShops[0].shopName})
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateTo('/register-shop')}
                    className="flex items-center justify-between rounded-xl border border-emerald-600 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Store className="h-4 w-4" />
                      Register a Printing Shop
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigateTo('/customer')}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <User className="h-4 w-4 text-slate-600" />
                    Open Customer Orders Portal
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Choose how you want to continue</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Verified Google authentication protects multi-tenant shop data and customer privacy.
                </p>
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => handleLogin('SHOP_OWNER')}
                className="w-full flex items-center justify-between rounded-xl bg-emerald-600 px-5 py-4 text-left text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-sm font-bold flex items-center gap-2">
                    <Store className="h-4 w-4" />
                    <span>Shop Owner & Staff Sign In</span>
                  </div>
                  <div className="text-xs text-emerald-100 mt-0.5">
                    Manage print requests, counter QR codes, staff & pricing
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => handleLogin('CUSTOMER')}
                className="w-full flex items-center justify-between rounded-xl border border-slate-300 bg-white px-5 py-4 text-left text-slate-900 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-sm font-bold flex items-center gap-2">
                    <User className="h-4 w-4 text-emerald-600" />
                    <span>Customer Sign In</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    View past orders, reorder quickly & follow favorite print shops
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>

              <p className="text-[11px] text-slate-500 pt-2">
                {signingIn ? 'Opening Google Sign-In popup...' : 'Platform administrators sign in using the same verified Google flow.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
