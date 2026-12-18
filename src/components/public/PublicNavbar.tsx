import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { PWAInstallButton } from '../PWAInstallButton';
import { useAuth } from '../../contexts/AuthContext';
import { navigateTo, useCurrentPath } from '../../lib/router';

export function PublicNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const currentPath = useCurrentPath();
  const { firebaseUser, isAdmin, myShops } = useAuth();

  const navLinks = [
    { label: 'How It Works', path: '/how-it-works' },
    { label: 'Features', path: '/features' },
    { label: 'For Shops', path: '/for-shops' },
    { label: 'Find Shops', path: '/find-shops' },
    { label: 'Pricing', path: '/pricing' },
  ];

  const handleLink = (path: string) => {
    setMobileOpen(false);
    navigateTo(path);
  };

  const dashboardRoute = isAdmin
    ? '/admin'
    : myShops.length > 0
      ? '/dashboard'
      : '/customer';

  return (
    <header className="sticky top-0 z-40 border-b border-emerald-100/80 bg-[#F6FBF9]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => handleLink('/')}
          className="shrink-0 cursor-pointer text-left focus:outline-none"
        >
          <BrandLogo />
        </button>

        <nav className="hidden lg:flex items-center gap-6">
          {navLinks.map((item) => {
            const active = currentPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => handleLink(item.path)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-emerald-700 font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3 shrink-0">
          <PWAInstallButton compact />
          {firebaseUser ? (
            <button
              type="button"
              onClick={() => handleLink(dashboardRoute)}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAdmin ? 'Admin Portal' : myShops.length > 0 ? 'Shop Dashboard' : 'My Orders'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleLink('/login')}
                className="px-3 py-2 text-sm font-semibold text-slate-700 hover:text-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => handleLink('/register-shop')}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Register Shop
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="lg:hidden rounded-lg p-2 text-slate-700 hover:bg-slate-100 cursor-pointer"
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
          {navLinks.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => handleLink(item.path)}
              className={`block w-full rounded-lg px-3 py-2 text-left text-sm font-medium cursor-pointer ${
                currentPath === item.path ? 'bg-emerald-50 text-emerald-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleLink('/track')}
            className="block w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Track Guest Order
          </button>
          <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => handleLink(dashboardRoute)}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                Open Dashboard
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleLink('/login')}
                  className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 cursor-pointer"
                >
                  Login with Google
                </button>
                <button
                  type="button"
                  onClick={() => handleLink('/register-shop')}
                  className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  Register Your Shop
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
