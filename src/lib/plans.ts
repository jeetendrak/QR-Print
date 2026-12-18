import type { PlatformSetting, Shop, ShopSubscription, SubscriptionPlan } from '../types/qrprint';

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    code: 'FREE',
    name: 'Free Starter',
    tagline: 'Try QRPrint at your counter with zero upfront cost',
    monthlyPriceInr: 0,
    annualPriceInr: 0,
    trialDays: 0,
    gracePeriodDays: 3,
    monthlyOrderLimit: 50,
    storageLimitMb: 250,
    qrLimit: 1,
    staffLimit: 0,
    branchLimit: 1,
    customBranding: false,
    advancedAnalytics: false,
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'starter',
    code: 'STARTER',
    name: 'Starter',
    tagline: 'Built for single-counter neighborhood xerox shops',
    monthlyPriceInr: 299,
    annualPriceInr: 2990,
    trialDays: 14,
    gracePeriodDays: 5,
    monthlyOrderLimit: 500,
    storageLimitMb: 2048,
    qrLimit: 3,
    staffLimit: 2,
    branchLimit: 1,
    customBranding: true,
    advancedAnalytics: false,
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'professional',
    code: 'PROFESSIONAL',
    name: 'Professional',
    tagline: 'Ideal for busy campus and commercial print centres',
    monthlyPriceInr: 699,
    annualPriceInr: 6990,
    trialDays: 14,
    gracePeriodDays: 7,
    monthlyOrderLimit: 2500,
    storageLimitMb: 10240,
    qrLimit: 10,
    staffLimit: 8,
    branchLimit: 2,
    customBranding: true,
    advancedAnalytics: true,
    isActive: true,
    sortOrder: 3,
  },
  {
    id: 'business',
    code: 'BUSINESS',
    name: 'Business',
    tagline: 'High-volume multi-branch print operations & teams',
    monthlyPriceInr: 1499,
    annualPriceInr: 14990,
    trialDays: 14,
    gracePeriodDays: 10,
    monthlyOrderLimit: 15000,
    storageLimitMb: 51200,
    qrLimit: 50,
    staffLimit: 25,
    branchLimit: 10,
    customBranding: true,
    advancedAnalytics: true,
    isActive: true,
    sortOrder: 4,
  },
];

export const DEFAULT_PLATFORM_SETTINGS: PlatformSetting = {
  id: 'global',
  requireShopApproval: false,
  allowedFormats: ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png'],
  maxUploadSizeMb: 25,
  defaultFileExpiryMinutes: 30,
  shopCategories: [
    'Xerox & Photocopy',
    'College & Campus Print Centre',
    'Commercial & Offset Print',
    'Engineering & CAD Plotting',
    'Photo & Lamination Studio',
  ],
  heroHeadline: 'Turn counter chaos into one simple QR scan.',
  heroSubheadline:
    'Customers scan your shop QR code, upload PDFs or images with exact print instructions, and you print faster without WhatsApp clutter.',
  updatedAt: new Date().toISOString(),
};

export interface ShopEntitlementStatus {
  plan: SubscriptionPlan;
  subscriptionStatus: ShopSubscription['status'];
  ordersUsed: number;
  ordersRemaining: number;
  storageUsedMb: number;
  storageRemainingMb: number;
  canAcceptNewOrders: boolean;
  canAddQrCode: (currentQrCount: number) => boolean;
  canAddStaff: (currentStaffCount: number) => boolean;
  canAddBranch: (currentBranchCount: number) => boolean;
  hasCustomBranding: boolean;
  hasAdvancedAnalytics: boolean;
  upgradeReason: string | null;
}

/**
 * Centralized Entitlement & Usage Enforcement Engine.
 * Resolves the shop's active plan from its latest subscription (or shop.planId fallback)
 * and evaluates order, storage, QR, staff, and branch limits consistently.
 */
export function resolveShopEntitlements(
  shop: Shop | null,
  subscription: ShopSubscription | null,
  plans: SubscriptionPlan[]
): ShopEntitlementStatus {
  const catalog = plans.length > 0 ? plans : DEFAULT_SUBSCRIPTION_PLANS;
  const planId = subscription?.planId || shop?.planId || 'free';
  const matchedPlan =
    catalog.find((p) => p.id === planId || p.code.toUpperCase() === planId.toUpperCase()) ||
    catalog[0] ||
    DEFAULT_SUBSCRIPTION_PLANS[0];

  const subStatus: ShopSubscription['status'] = subscription?.status || 'ACTIVE';
  const isSubscriptionUsable = subStatus === 'ACTIVE' || subStatus === 'TRIAL' || subStatus === 'GRACE_PERIOD';

  const ordersUsed = shop?.monthlyOrderCount ?? 0;
  const ordersRemaining = Math.max(0, matchedPlan.monthlyOrderLimit - ordersUsed);
  const storageUsedMb = Math.round(((shop?.storageUsedBytes ?? 0) / (1024 * 1024)) * 10) / 10;
  const storageRemainingMb = Math.max(0, matchedPlan.storageLimitMb - storageUsedMb);

  let upgradeReason: string | null = null;
  if (!isSubscriptionUsable) {
    upgradeReason = `Subscription status is ${subStatus}. Renew or upgrade your plan to resume accepting print orders.`;
  } else if (ordersUsed >= matchedPlan.monthlyOrderLimit) {
    upgradeReason = `Monthly order limit reached (${ordersUsed}/${matchedPlan.monthlyOrderLimit}). Upgrade your plan to accept more orders.`;
  } else if (storageUsedMb >= matchedPlan.storageLimitMb) {
    upgradeReason = `Storage quota reached (${storageUsedMb} MB / ${matchedPlan.storageLimitMb} MB). Purge old files or upgrade your plan.`;
  }

  return {
    plan: matchedPlan,
    subscriptionStatus: subStatus,
    ordersUsed,
    ordersRemaining,
    storageUsedMb,
    storageRemainingMb,
    canAcceptNewOrders: isSubscriptionUsable && ordersUsed < matchedPlan.monthlyOrderLimit && storageUsedMb < matchedPlan.storageLimitMb,
    canAddQrCode: (currentCount: number) => isSubscriptionUsable && currentCount < matchedPlan.qrLimit,
    canAddStaff: (currentCount: number) => isSubscriptionUsable && currentCount < matchedPlan.staffLimit,
    canAddBranch: (currentCount: number) => isSubscriptionUsable && currentCount < (matchedPlan.branchLimit ?? 1),
    hasCustomBranding: Boolean(matchedPlan.customBranding),
    hasAdvancedAnalytics: Boolean(matchedPlan.advancedAnalytics),
    upgradeReason,
  };
}
