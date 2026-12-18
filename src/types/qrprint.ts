export type UserRole = 'SUPER_ADMIN' | 'SHOP_OWNER' | 'SHOP_MANAGER' | 'PRINT_OPERATOR' | 'CUSTOMER';

export type OrderStatus =
  | 'NEW'
  | 'UNDER_REVIEW'
  | 'AWAITING_CUSTOMER'
  | 'ACCEPTED'
  | 'PAYMENT_PENDING'
  | 'PROCESSING'
  | 'READY_FOR_COLLECTION'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export type PaymentMode = 'CASH' | 'UPI' | 'ONLINE';
export type PaymentStatus = 'UNPAID' | 'PENDING' | 'PAID' | 'REFUNDED';
export type ColorMode = 'BW' | 'COLOR';
export type PrintSides = 'SINGLE' | 'DOUBLE';
export type PaperOrientation = 'PORTRAIT' | 'LANDSCAPE' | 'AUTO';
export type DeletionStatus = 'ACTIVE' | 'RETENTION_LOCKED' | 'EXPIRED' | 'DELETED' | 'DELETION_FAILED';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  mobile?: string;
  role: UserRole;
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETION_REQUESTED';
  primaryShopId?: string;
  fcmToken?: string;
  notifyEmail?: boolean;
  notifyPush?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRecord {
  uid: string;
  email: string;
  fullName?: string;
  adminRole: 'SUPER_ADMIN' | 'SUPPORT_ADMIN' | 'FINANCE_ADMIN';
  permissions?: string[];
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Shop {
  id: string;
  ownerId: string;
  shopName: string;
  slug: string;
  category?: string;
  description?: string;
  contactPhone?: string;
  contactEmail?: string;
  address?: string;
  city: string;
  state?: string;
  pinCode?: string;
  lat?: number;
  lng?: number;
  logoUrl?: string;
  coverUrl?: string;
  openingHours?: string;
  weeklyHolidays?: string;
  isOpen?: boolean;
  isPublic: boolean;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE' | 'DELETION_REQUESTED';
  requirePrepayment?: boolean;
  acceptCash?: boolean;
  acceptUpi?: boolean;
  acceptOnline?: boolean;
  upiId?: string;
  maxFileExpiryMinutes?: number;
  defaultCompletedRetentionHours?: number;
  planId?: string;
  storageUsedBytes?: number;
  monthlyOrderCount?: number;
  ratingAvg?: number;
  ratingCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShopStaff {
  id: string;
  shopId: string;
  ownerId: string;
  userId?: string;
  email: string;
  fullName: string;
  role: 'SHOP_MANAGER' | 'PRINT_OPERATOR';
  permissions?: string[];
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED';
  ordersCompleted?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShopService {
  id: string;
  shopId: string;
  ownerId: string;
  name: string;
  code?: string;
  description?: string;
  isEnabled: boolean;
  baseRateInr: number;
  unit?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShopPricing {
  id: string;
  shopId: string;
  ownerId: string;
  bwSingleA4: number;
  bwDoubleA4?: number;
  colorSingleA4: number;
  colorDoubleA4?: number;
  a3Multiplier?: number;
  a5Multiplier?: number;
  legalMultiplier?: number;
  letterMultiplier?: number;
  staplingFee?: number;
  bindingFee?: number;
  laminationFee?: number;
  minOrderCharge?: number;
  taxPercent?: number;
  bulkDiscountPercent?: number;
  bulkDiscountThresholdPages?: number;
  minCopies?: number;
  maxCopies?: number;
  supportedSizes?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QRCodeRecord {
  id: string;
  shopId: string;
  ownerId: string;
  label: string;
  shopSlug?: string;
  targetPath: string;
  isActive: boolean;
  scanCount?: number;
  conversionCount?: number;
  version?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShopCustomer {
  id: string;
  shopId: string;
  userId?: string;
  name: string;
  email?: string;
  phone?: string;
  totalOrders: number;
  totalSpentInr?: number;
  isBlocked: boolean;
  internalNotes?: string;
  lastOrderAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  changedBy: string;
  note: string;
  timestamp: string;
}

export interface PriceAdjustmentEntry {
  previousInr: number;
  newInr: number;
  reason: string;
  adjustedBy: string;
  timestamp: string;
}

export interface PrintOrder {
  id: string;
  orderCode: string;
  trackingToken?: string;
  shopId: string;
  shopName?: string;
  shopSlug?: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  isGuest?: boolean;
  status: OrderStatus;
  assignedOperatorId?: string;
  assignedOperatorName?: string;
  fileCount?: number;
  totalPages?: number;
  totalCopies?: number;
  estimatedAmountInr: number;
  finalAmountInr?: number;
  paymentMode?: PaymentMode;
  paymentStatus?: PaymentStatus;
  specialInstructions?: string;
  clarificationNote?: string;
  internalNotes?: string;
  fileAccessMinutes?: number;
  statusHistory?: StatusHistoryEntry[];
  priceAdjustmentHistory?: PriceAdjustmentEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderFileItem {
  id: string;
  orderId: string;
  shopId: string;
  customerId: string;
  storageFileId: string;
  fileName: string;
  fileType?: string;
  fileSizeBytes?: number;
  pageCount: number;
  copies: number;
  colorMode?: ColorMode;
  paperSize?: string;
  sides?: PrintSides;
  orientation?: PaperOrientation;
  pageSelection?: string;
  collation?: boolean;
  stapling?: boolean;
  binding?: boolean;
  lamination?: boolean;
  specialInstructions?: string;
  estimatedLineInr?: number;
  expiresAt?: string;
  deletionStatus: DeletionStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationRecord {
  id: string;
  recipientUserId: string;
  shopId?: string;
  orderId?: string;
  eventType: string;
  channel: 'IN_APP' | 'EMAIL' | 'PUSH' | 'SMS' | 'WHATSAPP';
  title: string;
  message: string;
  deliveryStatus?: 'DELIVERED' | 'QUEUED' | 'FAILED' | 'SKIPPED_NO_CONFIG';
  isRead: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  tagline?: string;
  monthlyPriceInr: number;
  annualPriceInr: number;
  trialDays?: number;
  gracePeriodDays?: number;
  monthlyOrderLimit: number;
  storageLimitMb: number;
  qrLimit: number;
  staffLimit: number;
  branchLimit?: number;
  customBranding?: boolean;
  advancedAnalytics?: boolean;
  isActive: boolean;
  sortOrder?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShopSubscription {
  id: string;
  shopId: string;
  ownerId: string;
  planId: string;
  planCode: string;
  billingCycle: 'MONTHLY' | 'ANNUAL' | 'FREE';
  status: 'ACTIVE' | 'TRIAL' | 'GRACE_PERIOD' | 'EXPIRED' | 'CANCELLED';
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  cancelAtPeriodEnd?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  paymentCategory: 'SAAS_SUBSCRIPTION' | 'PRINT_ORDER';
  shopId: string;
  userId: string;
  orderId?: string;
  subscriptionId?: string;
  amountInr: number;
  currency: string;
  method: 'RAZORPAY' | 'UPI' | 'CASH' | 'MANUAL';
  status: 'CREATED' | 'VERIFIED' | 'FAILED' | 'REFUNDED';
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  invoiceNumber?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewRecord {
  id: string;
  shopId: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShopFollower {
  id: string;
  shopId: string;
  shopName?: string;
  shopSlug?: string;
  customerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorEmail?: string;
  actorRole?: string;
  shopId?: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  createdAt?: unknown;
}

export interface PlatformSetting {
  id: string;
  requireShopApproval: boolean;
  allowedFormats: string[];
  maxUploadSizeMb: number;
  defaultFileExpiryMinutes?: number;
  shopCategories?: string[];
  heroHeadline?: string;
  heroSubheadline?: string;
  updatedAt?: unknown;
}

export interface ShopBranch {
  id: string;
  shopId: string;
  ownerId: string;
  branchName: string;
  address?: string;
  city?: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrinterDevice {
  id: string;
  shopId: string;
  ownerId: string;
  deviceName: string;
  model?: string;
  supportsColor?: boolean;
  supportsDuplex?: boolean;
  connectionStatus: 'AGENT_NOT_LINKED' | 'ONLINE' | 'OFFLINE' | 'ERROR';
  availability: 'IDLE' | 'PRINTING' | 'PAUSED' | 'MAINTENANCE';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrintJob {
  id: string;
  shopId: string;
  orderId: string;
  fileId: string;
  printerDeviceId?: string;
  assignedOperatorId?: string;
  priority: 'NORMAL' | 'HIGH' | 'URGENT';
  executionStatus: 'QUEUED' | 'DISPATCHED' | 'PRINTING' | 'COMPLETED' | 'FAILED';
  errorMessage?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeletionAuditItem {
  id: string;
  fileId: string;
  shopId: string;
  fileName: string;
  reason: string;
  verifiedOnDisk: boolean;
  status: 'DELETED' | 'DELETION_FAILED';
  timestamp: string;
}

export interface IntegrationStatus {
  razorpayConfigured: boolean;
  razorpayKeyId: string | null;
  razorpayWebhookConfigured: boolean;
  resendConfigured: boolean;
  googleMapsConfigured: boolean;
  whatsappConfigured: boolean;
  smsConfigured: boolean;
  firebaseConfigured: boolean;
}
