# QRPrint Security Specification & Invariants

## 1. Data Invariants
1. A `Shop` cannot exist without a valid verified `ownerId` matching `request.auth.uid` on creation, and `ownerId` is immutable by non-admins.
2. Only `SUPER_ADMIN` (bootstrapped via verified email `JeetendraKulkarni1@gmail.com` or `admins/{uid}` doc with `status == 'ACTIVE'`) may approve, suspend, or alter shop `approvalStatus`, `planId`, or `subscriptionPlans`.
3. `ShopStaff`, `ShopService`, `ShopPricing`, `QRCode`, `ShopBranch`, and `PrinterDevice` documents must belong to an existing `Shop` whose `ownerId == request.auth.uid` (or authorized manager for operational entities).
4. `Order` and `OrderFile` records are strictly isolated by `shopId` and `customerId`. Shop A's owner or staff cannot read, list, or mutate Shop B's `orders`, `orderFiles`, `customers`, `printJobs`, or `payments`.
5. `Users` documents contain PII (`email`, `mobile`) and are strictly readable only by the document owner (`uid == request.auth.uid`) or `isAdmin()`. Users cannot self-assign `SUPER_ADMIN` role or alter `status` to bypass suspension.
6. `Order` status transitions cannot mutate once in a terminal state (`COMPLETED`, `REJECTED`, `CANCELLED`) except by `isAdmin()`.
7. All `createdAt` / `updatedAt` timestamps on Firestore writes are validated against `request.time`.
8. `auditLogs` are append-only (`allow update, delete: if false`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Spoofing**: User with `email: "JeetendraKulkarni1@gmail.com"` and `email_verified: false` attempts to read `/admins` or approve a shop -> `PERMISSION_DENIED`.
2. **Self-Assigned Super Admin**: Authenticated user attempts `setDoc('/users/{uid}', { ..., role: 'SUPER_ADMIN' })` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Shop Creation**: User creates a shop with `{ ..., approvalStatus: 'APPROVED', status: 'ACTIVE', isVerifiedBonus: true }` -> `PERMISSION_DENIED` (`hasOnly` + forced initial pending/active rules).
4. **Cross-Tenant Order Scraping**: Shop Owner A runs `list` on `/orders` without `where('shopId', '==', shopAId)` or queries Shop B's `shopId` -> `PERMISSION_DENIED`.
5. **Cross-Tenant Staff Injection**: Malicious user creates `/shopStaff/{shopB_attacker}` claiming `ownerId: attackerUid` while Shop B belongs to another owner -> `PERMISSION_DENIED` (Master Gate checks `get(/shops/{shopB}).data.ownerId == request.auth.uid`).
6. **Print Operator Privilege Escalation**: Print Operator attempts to update `/shopPricing/{shopId}` or `/subscriptions/{subId}` -> `PERMISSION_DENIED`.
7. **PII Blanket Read**: Authenticated User B attempts `get('/users/{userA}')` or `list('/users')` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Attacker attempts to create `/orders/{2KB_junk_string}` -> `PERMISSION_DENIED` (`isValidId` length <= 128 and regex).
9. **Terminal State Tampering**: Customer or Operator attempts to revert an order with `status: 'COMPLETED'` back to `'NEW'` -> `PERMISSION_DENIED`.
10. **Customer Price Tampering**: Customer updates `/orders/{orderId}` attempting to set `finalAmountInr: 1` or `paymentStatus: 'PAID'` -> `PERMISSION_DENIED` (`affectedKeys().hasOnly(['status', 'updatedAt'])` for customer cancellation only).
11. **Timestamp Forgery**: Client submits `createdAt` in the past/future instead of `request.time` -> `PERMISSION_DENIED`.
12. **Audit Log Deletion**: Shop Owner attempts to delete `/auditLogs/{logId}` to hide activity -> `PERMISSION_DENIED`.
