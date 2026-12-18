import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PublicNavbar } from './components/public/PublicNavbar';
import { PublicFooter } from './components/public/PublicFooter';
import { HomePage } from './components/public/HomePage';
import {
  ContactPage,
  FAQPage,
  FeaturesPage,
  ForShopsPage,
  HowItWorksPage,
  LegalPage,
  PricingPage,
} from './components/public/MarketingPages';
import { LoginPage } from './components/public/LoginPage';
import { RegisterShopPage } from './components/public/RegisterShopPage';
import { FindShopsPage } from './components/public/FindShopsPage';
import { ShopQrUploadPage } from './components/customer/ShopQrUploadPage';
import { OrderTrackingPage } from './components/customer/OrderTrackingPage';
import { CustomerPortalPage } from './components/customer/CustomerPortalPage';
import { ShopDashboardPage } from './components/shop/ShopDashboardPage';
import { SuperAdminPortalPage } from './components/admin/SuperAdminPortalPage';
import { useCurrentPath } from './lib/router';

function AppRoutes() {
  const path = useCurrentPath();
  const { authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-sm text-slate-500">
        Loading QRPrint workspace...
      </div>
    );
  }

  // Dedicated workspace layouts (no public marketing navbar/footer)
  if (path === '/dashboard' || path.startsWith('/dashboard/')) {
    return <ShopDashboardPage />;
  }
  if (path === '/admin' || path.startsWith('/admin/')) {
    return <SuperAdminPortalPage />;
  }

  // Dynamic routes
  let content = <HomePage />;
  if (path === '/') content = <HomePage />;
  else if (path === '/how-it-works') content = <HowItWorksPage />;
  else if (path === '/features') content = <FeaturesPage />;
  else if (path === '/for-shops') content = <ForShopsPage />;
  else if (path === '/find-shops') content = <FindShopsPage />;
  else if (path === '/pricing') content = <PricingPage />;
  else if (path === '/faq') content = <FAQPage />;
  else if (path === '/contact') content = <ContactPage />;
  else if (path === '/terms') content = <LegalPage type="terms" />;
  else if (path === '/privacy') content = <LegalPage type="privacy" />;
  else if (path === '/login') content = <LoginPage />;
  else if (path === '/register-shop') content = <RegisterShopPage />;
  else if (path === '/customer') content = <CustomerPortalPage />;
  else if (path === '/track') content = <OrderTrackingPage />;
  else if (path.startsWith('/track/')) {
    const token = decodeURIComponent(path.replace('/track/', '').split('/')[0]);
    content = <OrderTrackingPage initialToken={token} />;
  } else if (path.startsWith('/shop/')) {
    const slug = decodeURIComponent(path.replace('/shop/', '').split('/')[0]);
    content = <ShopQrUploadPage slug={slug} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <PublicNavbar />
      <main className="flex-1">{content}</main>
      <PublicFooter />
    </div>
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  return (
    <ErrorBoundary>
      <AuthProvider>
        <OfflineIndicator />
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-300 px-4 py-2.5 text-xs text-amber-950 text-center">
            <strong>Google Maps Quota / Key Limit Reached:</strong> The demo Maps API key has exceeded its temporary limit. Shop search and address discovery remain available in List view.
          </div>
        )}
        <AppRoutes />
      </AuthProvider>
    </ErrorBoundary>
  );
}
