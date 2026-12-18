/**
 * Security Rule Verification Harness for QRPrint ("Dirty Dozen" Payloads)
 * Documents and validates the 12 adversarial security assertions enforced by firestore.rules.
 */

export interface DirtyDozenCase {
  id: string;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  authContext: { uid: string; email: string; email_verified: boolean } | null;
  payload: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Unverified Admin Email Spoofing',
    collection: 'admins',
    operation: 'get',
    authContext: { uid: 'attacker1', email: 'JeetendraKulkarni1@gmail.com', email_verified: false },
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isAdmin() requires isVerifiedEmail() (request.auth.token.email_verified == true)',
  },
  {
    id: 'DD-02',
    name: 'Self-Assigned Super Admin Role',
    collection: 'users',
    operation: 'create',
    authContext: { uid: 'user123', email: 'user@example.com', email_verified: true },
    payload: { uid: 'user123', fullName: 'Attacker', email: 'user@example.com', role: 'SUPER_ADMIN', status: 'ACTIVE' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "users create restricts role to ['CUSTOMER', 'SHOP_OWNER']",
  },
  {
    id: 'DD-03',
    name: 'Shadow Field Injection on Shop Creation',
    collection: 'shops',
    operation: 'create',
    authContext: { uid: 'owner1', email: 'owner@example.com', email_verified: true },
    payload: { id: 'shop1', ownerId: 'owner1', shopName: 'Test', slug: 'test', city: 'Pune', approvalStatus: 'PENDING', status: 'ACTIVE', isPublic: true, isVerifiedBonus: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidShop() enforces data.keys().hasOnly(...)',
  },
  {
    id: 'DD-04',
    name: 'Cross-Tenant Order Scraping',
    collection: 'orders',
    operation: 'list',
    authContext: { uid: 'ownerA', email: 'a@shop.in', email_verified: true },
    payload: { shopId: 'shopB' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'orders allow list checks resource.data.customerId == request.auth.uid || isShopMember(resource.data.shopId)',
  },
  {
    id: 'DD-05',
    name: 'Cross-Tenant Staff Injection',
    collection: 'shopStaff',
    operation: 'create',
    authContext: { uid: 'attacker', email: 'attacker@example.com', email_verified: true },
    payload: { id: 'shopB_attacker', shopId: 'shopB', ownerId: 'attacker', email: 'attacker@example.com', fullName: 'Bad', role: 'SHOP_MANAGER', status: 'ACTIVE' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isShopOwner(incoming().shopId) verifies ownerId on /shops/shopB',
  },
  {
    id: 'DD-06',
    name: 'Print Operator Pricing Mutation',
    collection: 'shopPricing',
    operation: 'update',
    authContext: { uid: 'operator1', email: 'op@shop.in', email_verified: true },
    payload: { bwSingleA4: 0 },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'shopPricing update requires isShopOwner(existing().shopId) || isAdmin()',
  },
  {
    id: 'DD-07',
    name: 'PII Blanket Read on Users',
    collection: 'users',
    operation: 'get',
    authContext: { uid: 'userB', email: 'b@example.com', email_verified: true },
    payload: { targetUserId: 'userA' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'users get requires isOwner(userId) || isAdmin()',
  },
  {
    id: 'DD-08',
    name: 'ID Poisoning via Oversized Document ID',
    collection: 'orders',
    operation: 'create',
    authContext: { uid: 'cust1', email: 'cust@example.com', email_verified: true },
    payload: { id: 'x'.repeat(500) },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(orderId) restricts id.size() <= 128 and regex',
  },
  {
    id: 'DD-09',
    name: 'Terminal State Tampering on Completed Order',
    collection: 'orders',
    operation: 'update',
    authContext: { uid: 'owner1', email: 'owner@shop.in', email_verified: true },
    payload: { status: 'NEW' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "!(existing().status in ['COMPLETED', 'REJECTED', 'CANCELLED'])",
  },
  {
    id: 'DD-10',
    name: 'Customer Price & Payment Status Tampering',
    collection: 'orders',
    operation: 'update',
    authContext: { uid: 'cust1', email: 'cust@example.com', email_verified: true },
    payload: { finalAmountInr: 1, paymentStatus: 'PAID' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "customer update affectedKeys().hasOnly(['status', 'statusHistory', 'paymentMode', 'updatedAt'])",
  },
  {
    id: 'DD-11',
    name: 'Client Timestamp Forgery',
    collection: 'shops',
    operation: 'create',
    authContext: { uid: 'owner1', email: 'owner@example.com', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time && incoming().updatedAt == request.time',
  },
  {
    id: 'DD-12',
    name: 'Audit Log Deletion Attempt',
    collection: 'auditLogs',
    operation: 'delete',
    authContext: { uid: 'owner1', email: 'owner@example.com', email_verified: true },
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'auditLogs allow update, delete: if false;',
  },
];
