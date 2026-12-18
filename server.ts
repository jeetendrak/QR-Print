import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import dotenv from 'dotenv';
import { initializeApp as initAdminApp, getApps as getAdminApps, getApp as getAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const NODE_ENV = process.env.NODE_ENV || 'development';
const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

// Read Firebase projectId & databaseId from env vars first, falling back to local firebase-applet-config.json
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '';
let firebaseDatabaseId = process.env.FIREBASE_DATABASE_ID || process.env.VITE_FIREBASE_DATABASE_ID || '';
if ((!firebaseProjectId || !firebaseDatabaseId) && fs.existsSync(firebaseConfigPath)) {
  try {
    const cfg = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
    if (!firebaseProjectId) firebaseProjectId = cfg.projectId || '';
    if (!firebaseDatabaseId) firebaseDatabaseId = cfg.firestoreDatabaseId || '';
  } catch (err) {
    console.error('Failed to parse firebase-applet-config.json:', err);
  }
}
if (!firebaseDatabaseId) firebaseDatabaseId = '(default)';

if (firebaseProjectId && firebaseProjectId !== 'remixed-project-id') {
  if (!getAdminApps().length) {
    initAdminApp({ projectId: firebaseProjectId });
  }
}

// Signing secret with in-memory fallback (never hardcoded or persisted)
const SIGNING_SECRET = process.env.FILE_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

// Private Storage Directories
const STORAGE_ROOT = path.resolve(process.cwd(), 'storage');
const UPLOADS_DIR = path.resolve(STORAGE_ROOT, 'uploads');
const FILES_META_PATH = path.resolve(STORAGE_ROOT, 'files-meta.json');
const GUEST_ORDERS_PATH = path.resolve(STORAGE_ROOT, 'guest-orders.json');
const WEBHOOK_EVENTS_PATH = path.resolve(STORAGE_ROOT, 'webhook-events.json');
const DELETION_AUDIT_PATH = path.resolve(STORAGE_ROOT, 'deletion-audit.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface StoredFileMeta {
  fileId: string;
  shopId: string;
  customerId: string;
  isGuest: boolean;
  originalName: string;
  safeDiskName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  sha256: string;
  retentionState: 'UPLOAD_SESSION' | 'ORDER_ACTIVE' | 'ORDER_COMPLETED' | 'DELETED';
  deletionStatus: 'ACTIVE' | 'RETENTION_LOCKED' | 'EXPIRED' | 'DELETED' | 'DELETION_FAILED';
  orderId: string | null;
  trackingToken: string | null;
  accessMinutes: number;
  expiresAtMs: number;
  retentionExpiresAtMs: number | null;
  createdAt: string;
  deletedAt: string | null;
  verifiedDeleted: boolean;
}

interface GuestOrderRecord {
  id: string;
  orderCode: string;
  trackingToken: string;
  idempotencyKey?: string;
  shopId: string;
  shopName: string;
  shopSlug: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  isGuest: true;
  status: string;
  fileCount: number;
  totalPages: number;
  totalCopies: number;
  estimatedAmountInr: number;
  finalAmountInr: number;
  paymentMode: 'CASH' | 'UPI' | 'ONLINE';
  paymentStatus: 'UNPAID' | 'PENDING' | 'PAID' | 'REFUNDED';
  specialInstructions: string;
  clarificationNote?: string;
  internalNotes?: string;
  assignedOperatorId?: string;
  assignedOperatorName?: string;
  fileAccessMinutes: number;
  files: Array<{
    id: string;
    storageFileId: string;
    fileName: string;
    fileType: string;
    fileSizeBytes: number;
    pageCount: number;
    copies: number;
    colorMode: 'BW' | 'COLOR';
    paperSize: string;
    sides: 'SINGLE' | 'DOUBLE';
    orientation: 'PORTRAIT' | 'LANDSCAPE' | 'AUTO';
    pageSelection: string;
    collation: boolean;
    stapling: boolean;
    binding: boolean;
    lamination: boolean;
    specialInstructions: string;
    estimatedLineInr: number;
  }>;
  statusHistory: Array<{
    status: string;
    changedBy: string;
    note: string;
    timestamp: string;
  }>;
  priceAdjustmentHistory: Array<{
    previousInr: number;
    newInr: number;
    reason: string;
    adjustedBy: string;
    timestamp: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

interface DeletionAuditEntry {
  id: string;
  fileId: string;
  shopId: string;
  fileName: string;
  reason: string;
  verifiedOnDisk: boolean;
  status: 'DELETED' | 'DELETION_FAILED';
  timestamp: string;
}

function readJsonStore<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStore<T>(filePath: string, data: T): void {
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

// ============================================================================
// SECURITY: RATE LIMITER & MAGIC-BYTE FILE VALIDATION
// ============================================================================
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const bucket = rateLimitBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

const DEFAULT_ALLOWED_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png']);

function validateFileBufferSecurity(buffer: Buffer, ext: string): { valid: boolean; reason?: string } {
  if (!buffer || buffer.length === 0) {
    return { valid: false, reason: 'Uploaded file is empty.' };
  }
  const head = buffer.subarray(0, 16);
  // Block executables & scripts
  if (head[0] === 0x4d && head[1] === 0x5a) {
    return { valid: false, reason: 'Executable files are blocked by security scanner.' };
  }
  if (head[0] === 0x7f && head[1] === 0x45 && head[2] === 0x4c && head[3] === 0x46) {
    return { valid: false, reason: 'Binary executable files are blocked.' };
  }
  const headAscii = buffer.subarray(0, Math.min(512, buffer.length)).toString('utf-8').toLowerCase();
  if (headAscii.startsWith('#!') || headAscii.includes('<script')) {
    return { valid: false, reason: 'Script content detected and blocked.' };
  }

  // Magic-byte verification per declared extension
  if (ext === 'pdf') {
    if (!buffer.subarray(0, 5).toString('ascii').startsWith('%PDF-')) {
      return { valid: false, reason: 'File header does not match a valid PDF document.' };
    }
  } else if (ext === 'png') {
    if (!(head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47)) {
      return { valid: false, reason: 'File header does not match a valid PNG image.' };
    }
  } else if (ext === 'jpg' || ext === 'jpeg') {
    if (!(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      return { valid: false, reason: 'File header does not match a valid JPEG image.' };
    }
  } else if (ext === 'docx') {
    if (!(head[0] === 0x50 && head[1] === 0x4b)) {
      return { valid: false, reason: 'File header does not match a valid DOCX archive.' };
    }
  } else if (ext === 'doc') {
    const isOle = head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0;
    const isRtf = headAscii.startsWith('{\\rtf');
    const isZip = head[0] === 0x50 && head[1] === 0x4b;
    if (!isOle && !isRtf && !isZip) {
      return { valid: false, reason: 'File header does not match a valid DOC document.' };
    }
  }
  return { valid: true };
}

function estimatePageCount(buffer: Buffer, ext: string): number {
  if (ext === 'pdf') {
    try {
      const text = buffer.toString('latin1');
      const matches = text.match(/\/Type\s*\/Page\b(?!s)/g);
      if (matches && matches.length > 0) return Math.min(matches.length, 5000);
    } catch {
      return 1;
    }
  }
  if (ext === 'doc' || ext === 'docx') {
    // Reasonable heuristic fallback when Word binary isn't rendered server-side
    return Math.max(1, Math.min(50, Math.round(buffer.length / 45000) || 1));
  }
  return 1;
}

function signUrlToken(fileId: string, expMs: number, disposition: 'inline' | 'attachment'): string {
  const payload = `${fileId}:${expMs}:${disposition}`;
  return crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('hex');
}

function verifyUrlToken(fileId: string, expMs: number, disposition: string, sig: string): boolean {
  if (!sig || !/^[a-f0-9]{64}$/.test(sig)) return false;
  if (Date.now() > expMs) return false;
  const expected = signUrlToken(fileId, expMs, disposition === 'attachment' ? 'attachment' : 'inline');
  return crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
}

// ============================================================================
// AUTH & RBAC HELPERS: VERIFY FIREBASE ID TOKEN + CALLER-SCOPED FIRESTORE CHECKS
// ============================================================================
interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

const SUPER_ADMIN_EMAIL = 'jeetendrakulkarni1@gmail.com';

const STRICT_MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

const SAFE_INLINE_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'png']);

function safeEqualStrings(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isValidResourceId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

function isValidGuestSessionId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{12,64}$/.test(id);
}

function extractGuestSessionId(req: Request): string {
  const fromHeader = String(req.headers['x-guest-session-id'] || '').trim();
  const fromBody = String((req.body && req.body.guestSessionId) || '').trim();
  const fromQuery = String((req.query && req.query.guestSessionId) || '').trim();
  const candidate = fromHeader || fromBody || fromQuery;
  return isValidGuestSessionId(candidate) ? candidate : '';
}

async function verifyBearerUser(req: Request): Promise<VerifiedAuthUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || !firebaseProjectId) return null;
  try {
    const decoded = await getAdminAuth(getAdminApp()).verifyIdToken(idToken);
    if (!decoded.uid || !decoded.email_verified) return null;
    return {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
      idToken,
    };
  } catch {
    return null;
  }
}

async function fetchFirestoreDocAsUser(
  collection: string,
  docId: string,
  idToken: string
): Promise<Record<string, { stringValue?: string }> | null> {
  if (!firebaseProjectId || !isValidResourceId(collection) || !/^[a-zA-Z0-9_-]{1,256}$/.test(docId)) {
    return null;
  }
  const dbSegment = encodeURIComponent(firebaseDatabaseId || '(default)');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseProjectId)}/databases/${dbSegment}/documents/${collection}/${encodeURIComponent(docId)}`;
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: Record<string, { stringValue?: string }> };
    return json.fields || null;
  } catch {
    return null;
  }
}

async function isPlatformAdmin(user: VerifiedAuthUser): Promise<boolean> {
  if (user.email.toLowerCase() === SUPER_ADMIN_EMAIL) return true;
  const adminDoc = await fetchFirestoreDocAsUser('admins', user.uid, user.idToken);
  return adminDoc?.status?.stringValue === 'ACTIVE';
}

async function isAuthorizedForShop(user: VerifiedAuthUser, shopId: string): Promise<boolean> {
  if (!isValidResourceId(shopId)) return false;
  if (await isPlatformAdmin(user)) return true;

  const shopDoc = await fetchFirestoreDocAsUser('shops', shopId, user.idToken);
  if (shopDoc?.ownerId?.stringValue === user.uid) return true;

  const staffDoc = await fetchFirestoreDocAsUser('shopStaff', `${shopId}_${user.uid}`, user.idToken);
  if (staffDoc?.status?.stringValue === 'ACTIVE') return true;

  return false;
}

// ============================================================================
// FILE CLEANUP & VERIFIED DELETION ENGINE
// ============================================================================
function purgeExpiredFilesNow(forceReason?: string): DeletionAuditEntry[] {
  const files = readJsonStore<Record<string, StoredFileMeta>>(FILES_META_PATH, {});
  const auditLogs = readJsonStore<DeletionAuditEntry[]>(DELETION_AUDIT_PATH, []);
  const now = Date.now();
  const newlyDeleted: DeletionAuditEntry[] = [];
  let changed = false;

  for (const fileId of Object.keys(files)) {
    const meta = files[fileId];
    if (meta.deletionStatus === 'DELETED') continue;

    const uploadExpired = meta.retentionState === 'UPLOAD_SESSION' && now >= meta.expiresAtMs;
    const completedExpired =
      meta.retentionState === 'ORDER_COMPLETED' &&
      meta.retentionExpiresAtMs !== null &&
      now >= meta.retentionExpiresAtMs;

    if (uploadExpired || completedExpired) {
      const resolvedPath = path.resolve(UPLOADS_DIR, meta.safeDiskName);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
        continue;
      }
      let verified = false;
      try {
        if (fs.existsSync(resolvedPath)) {
          fs.unlinkSync(resolvedPath);
        }
        verified = !fs.existsSync(resolvedPath);
      } catch {
        verified = false;
      }

      const entry: DeletionAuditEntry = {
        id: `del_${crypto.randomBytes(6).toString('hex')}`,
        fileId: meta.fileId,
        shopId: meta.shopId,
        fileName: meta.originalName,
        reason: forceReason || (uploadExpired ? 'UPLOAD_SESSION_EXPIRED' : 'COMPLETED_ORDER_RETENTION_EXPIRED'),
        verifiedOnDisk: verified,
        status: verified ? 'DELETED' : 'DELETION_FAILED',
        timestamp: new Date().toISOString(),
      };

      meta.deletionStatus = verified ? 'DELETED' : 'DELETION_FAILED';
      if (verified) {
        meta.retentionState = 'DELETED';
        meta.deletedAt = new Date().toISOString();
        meta.verifiedDeleted = true;
      }
      files[fileId] = meta;
      auditLogs.unshift(entry);
      newlyDeleted.push(entry);
      changed = true;
    }
  }

  if (changed) {
    writeJsonStore(FILES_META_PATH, files);
    writeJsonStore(DELETION_AUDIT_PATH, auditLogs.slice(0, 500));
  }
  return newlyDeleted;
}

// ============================================================================
// EXPRESS SERVER BOOTSTRAP
// ============================================================================
async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers (preserve iframe compatibility; no X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self)');
    next();
  });

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  // Multer memory storage so we can validate magic bytes before touching disk
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 50 * 1024 * 1024, // 50 MB max single file safety cap
      files: 20,
    },
  });

  // Periodic background expiry cleanup every 30 seconds
  const cleanupTimer = setInterval(() => {
    purgeExpiredFilesNow();
  }, 30000);
  cleanupTimer.unref();

  // --------------------------------------------------------------------------
  // 1. HEALTH & INTEGRATIONS STATUS
  // --------------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'QRPrint API',
      timestamp: new Date().toISOString(),
      timezone: 'Asia/Kolkata',
    });
  });

  app.get('/api/integrations/status', (_req, res) => {
    res.json({
      razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      razorpayKeyId: process.env.RAZORPAY_KEY_ID || null,
      razorpayWebhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
      resendConfigured: Boolean(process.env.RESEND_API_KEY),
      googleMapsConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY),
      whatsappConfigured: Boolean(process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
      smsConfigured: Boolean(process.env.SMS_PROVIDER_API_KEY),
      firebaseConfigured: Boolean(firebaseProjectId && firebaseProjectId !== 'remixed-project-id'),
    });
  });

  app.get('/api/docs', (_req, res) => {
    res.json({
      name: 'QRPrint Platform API',
      version: '1.0.0',
      authentication: 'Firebase ID Token via Authorization: Bearer <token> (for authenticated customer/shop/admin routes); unguessable HMAC tracking tokens for guest checkout.',
      endpoints: [
        { method: 'GET', path: '/api/health', auth: 'Public', description: 'Health check and server status.' },
        { method: 'GET', path: '/api/integrations/status', auth: 'Public', description: 'Check live configuration state of Razorpay, Resend, Maps, WhatsApp, and SMS.' },
        { method: 'POST', path: '/api/files/upload', auth: 'Guest or Firebase Bearer', description: 'Validates magic bytes, scans for executable payloads, counts PDF pages, and stores document privately with expiry timer.' },
        { method: 'POST', path: '/api/files/sign', auth: 'Firebase Bearer or Guest Tracking Token', description: 'Issues short-lived (120s) HMAC-signed preview/download URL.' },
        { method: 'GET', path: '/api/files/stream', auth: 'Signed HMAC URL', description: 'Streams private file with strict path confinement and expiry check.' },
        { method: 'POST', path: '/api/files/lock-order', auth: 'Guest or Firebase Bearer', description: 'Locks uploaded files in ORDER_ACTIVE retention so active print orders never lose files on timer expiry.' },
        { method: 'POST', path: '/api/files/release-order', auth: 'Firebase Bearer', description: 'Releases completed/cancelled order files to post-completion retention schedule.' },
        { method: 'POST', path: '/api/files/purge-expired', auth: 'Firebase Bearer', description: 'Runs verified disk deletion for expired files and writes deletion audit records.' },
        { method: 'GET', path: '/api/storage/deletion-audit', auth: 'Firebase Bearer', description: 'Returns verified file deletion audit trail.' },
        { method: 'POST', path: '/api/orders/guest', auth: 'Public (Rate Limited)', description: 'Idempotent guest order submission returning an unguessable trackingToken.' },
        { method: 'GET', path: '/api/orders/track/:trackingToken', auth: 'Tracking Token', description: 'Fetches guest order status, pricing, and file retention state.' },
        { method: 'POST', path: '/api/orders/track/:trackingToken/cancel', auth: 'Tracking Token', description: 'Allows guest customer to cancel an unprinted order.' },
        { method: 'GET', path: '/api/shops/:shopId/guest-orders', auth: 'Firebase Bearer', description: 'Fetches guest orders routed to a specific tenant shop.' },
        { method: 'PATCH', path: '/api/shops/:shopId/guest-orders/:orderId', auth: 'Firebase Bearer', description: 'Updates guest order lifecycle status, operator assignment, and confirmed price.' },
        { method: 'POST', path: '/api/payments/razorpay/create-order', auth: 'Firebase Bearer', description: 'Creates a real Razorpay order using server-side credentials.' },
        { method: 'POST', path: '/api/payments/razorpay/verify', auth: 'Firebase Bearer', description: 'Verifies Razorpay HMAC-SHA256 signature server-side.' },
        { method: 'POST', path: '/api/payments/razorpay/webhook', auth: 'Razorpay Webhook Signature', description: 'Idempotent Razorpay webhook handler.' },
        { method: 'POST', path: '/api/notifications/email', auth: 'Firebase Bearer', description: 'Dispatches transactional email via Resend REST API.' },
      ],
    });
  });

  // --------------------------------------------------------------------------
  // 2. SECURE DOCUMENT UPLOAD, MAGIC-BYTE SCAN & PRIVATE STORAGE
  // --------------------------------------------------------------------------
  app.post('/api/files/upload', rateLimit(60, 60000), upload.single('file'), async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file received.' });
        return;
      }

      const shopId = String(req.body.shopId || '').trim();
      if (!shopId || !/^[a-zA-Z0-9_-]{1,128}$/.test(shopId)) {
        res.status(400).json({ error: 'Valid shopId is required.' });
        return;
      }

      const authUser = await verifyBearerUser(req);
      const rawGuestSessionId = String(req.body.guestSessionId || '').trim();
      const guestSessionId = isValidGuestSessionId(rawGuestSessionId)
        ? rawGuestSessionId
        : `gs_${crypto.randomBytes(12).toString('hex')}`;
      const customerId = authUser ? authUser.uid : `guest_${guestSessionId}`;

      const originalName = path.basename(file.originalname || 'document.pdf').slice(0, 200);
      const ext = path.extname(originalName).replace('.', '').toLowerCase();
      // Never allow client-supplied formats outside the server's safe allowlist
      const customAllowed = String(req.body.allowedFormats || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => DEFAULT_ALLOWED_EXTENSIONS.has(s));
      const allowedSet = customAllowed.length > 0 ? new Set(customAllowed) : DEFAULT_ALLOWED_EXTENSIONS;

      if (!ext || !allowedSet.has(ext) || !STRICT_MIME_BY_EXT[ext]) {
        res.status(400).json({ error: `Unsupported file format (.${ext || 'unknown'}). Allowed: ${Array.from(allowedSet).join(', ').toUpperCase()}.` });
        return;
      }

      const maxMb = Math.min(50, Math.max(1, Number(req.body.maxSizeMb || 25)));
      if (file.size > maxMb * 1024 * 1024) {
        res.status(400).json({ error: `File exceeds shop maximum size limit (${maxMb} MB).` });
        return;
      }

      const scan = validateFileBufferSecurity(file.buffer, ext);
      if (!scan.valid) {
        res.status(400).json({ error: scan.reason || 'File failed security inspection.' });
        return;
      }

      const fileId = `fil_${crypto.randomBytes(10).toString('hex')}`;
      const safeDiskName = `${fileId}.${ext}`;
      const resolvedPath = path.resolve(UPLOADS_DIR, safeDiskName);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(403).json({ error: 'Invalid storage path.' });
        return;
      }

      fs.writeFileSync(resolvedPath, file.buffer);
      const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
      const clientPageCount = Number(req.body.pageCount || 0);
      const pageCount = clientPageCount > 0 ? Math.min(clientPageCount, 5000) : estimatePageCount(file.buffer, ext);

      const accessMinutes = Math.min(1440, Math.max(5, Number(req.body.accessMinutes || 30)));
      const nowMs = Date.now();
      const canonicalMime = STRICT_MIME_BY_EXT[ext];
      const meta: StoredFileMeta = {
        fileId,
        shopId,
        customerId,
        isGuest: !authUser,
        originalName,
        safeDiskName,
        extension: ext,
        mimeType: canonicalMime,
        sizeBytes: file.size,
        pageCount,
        sha256,
        retentionState: 'UPLOAD_SESSION',
        deletionStatus: 'ACTIVE',
        orderId: null,
        trackingToken: null,
        accessMinutes,
        expiresAtMs: nowMs + accessMinutes * 60 * 1000,
        retentionExpiresAtMs: null,
        createdAt: new Date(nowMs).toISOString(),
        deletedAt: null,
        verifiedDeleted: false,
      };

      const files = readJsonStore<Record<string, StoredFileMeta>>(FILES_META_PATH, {});
      files[fileId] = meta;
      writeJsonStore(FILES_META_PATH, files);

      res.status(201).json({
        fileId: meta.fileId,
        fileName: meta.originalName,
        fileType: meta.extension.toUpperCase(),
        sizeBytes: meta.sizeBytes,
        pageCount: meta.pageCount,
        expiresAt: new Date(meta.expiresAtMs).toISOString(),
        accessMinutes: meta.accessMinutes,
        deletionStatus: meta.deletionStatus,
        sha256: meta.sha256,
        ...(!authUser ? { guestSessionId } : {}),
      });
    } catch (err) {
      console.error('Upload error:', err);
      res.status(500).json({ error: 'Failed to process file upload safely.' });
    }
  });

  // Delete an unsubmitted upload immediately (customer removes file before order)
  app.delete('/api/files/:fileId', rateLimit(60, 60000), async (req, res) => {
    const fileId = String(req.params.fileId || '');
    const files = readJsonStore<Record<string, StoredFileMeta>>(FILES_META_PATH, {});
    const meta = files[fileId];
    if (!meta) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    const authUser = await verifyBearerUser(req);
    const guestSessionId = extractGuestSessionId(req);
    const ownsAsUser = Boolean(authUser && meta.customerId === authUser.uid);
    const ownsAsGuest = Boolean(guestSessionId && meta.isGuest && safeEqualStrings(meta.customerId, `guest_${guestSessionId}`));
    const canManageShop = authUser ? await isAuthorizedForShop(authUser, meta.shopId) : false;

    if (!ownsAsUser && !ownsAsGuest && !canManageShop) {
      res.status(403).json({ error: 'Not authorized to remove this file.' });
      return;
    }

    if (meta.retentionState === 'ORDER_ACTIVE') {
      res.status(409).json({ error: 'Cannot delete file while attached to an active print order.' });
      return;
    }

    const resolvedPath = path.resolve(UPLOADS_DIR, meta.safeDiskName);
    if (resolvedPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolvedPath)) {
      fs.unlinkSync(resolvedPath);
    }
    const verified = !fs.existsSync(resolvedPath);
    meta.deletionStatus = verified ? 'DELETED' : 'DELETION_FAILED';
    meta.retentionState = 'DELETED';
    meta.deletedAt = new Date().toISOString();
    meta.verifiedDeleted = verified;
    files[fileId] = meta;
    writeJsonStore(FILES_META_PATH, files);

    const audits = readJsonStore<DeletionAuditEntry[]>(DELETION_AUDIT_PATH, []);
    audits.unshift({
      id: `del_${crypto.randomBytes(6).toString('hex')}`,
      fileId: meta.fileId,
      shopId: meta.shopId,
      fileName: meta.originalName,
      reason: 'USER_REMOVED_BEFORE_SUBMIT',
      verifiedOnDisk: verified,
      status: verified ? 'DELETED' : 'DELETION_FAILED',
      timestamp: new Date().toISOString(),
    });
    writeJsonStore(DELETION_AUDIT_PATH, audits.slice(0, 500));

    res.json({ deleted: verified, fileId });
  });

  // Lock files when an order is submitted so upload-session expiry never destroys active order files
  app.post('/api/files/lock-order', rateLimit(60, 60000), async (req, res) => {
    const { fileIds, orderId, shopId, trackingToken } = req.body || {};
    if (!Array.isArray(fileIds) || !orderId || !shopId || !isValidResourceId(String(shopId))) {
      res.status(400).json({ error: 'fileIds, orderId, and valid shopId are required.' });
      return;
    }

    const authUser = await verifyBearerUser(req);
    const guestSessionId = extractGuestSessionId(req);
    if (!authUser && !guestSessionId) {
      res.status(401).json({ error: 'Authentication or valid upload session is required to lock files.' });
      return;
    }

    const files = readJsonStore<Record<string, StoredFileMeta>>(FILES_META_PATH, {});
    const updated: string[] = [];
    for (const id of fileIds.slice(0, 50)) {
      const meta = files[String(id)];
      if (!meta || meta.shopId !== shopId || meta.deletionStatus === 'DELETED') continue;
      if (meta.retentionState !== 'UPLOAD_SESSION') continue;

      const ownsAsUser = Boolean(authUser && meta.customerId === authUser.uid);
      const ownsAsGuest = Boolean(guestSessionId && meta.isGuest && safeEqualStrings(meta.customerId, `guest_${guestSessionId}`));
      if (!ownsAsUser && !ownsAsGuest) continue;

      meta.retentionState = 'ORDER_ACTIVE';
      meta.deletionStatus = 'RETENTION_LOCKED';
      meta.orderId = String(orderId).slice(0, 128);
      meta.trackingToken = trackingToken ? String(trackingToken).slice(0, 128) : null;
      files[meta.fileId] = meta;
      updated.push(meta.fileId);
    }
    writeJsonStore(FILES_META_PATH, files);
    res.json({ lockedCount: updated.length, fileIds: updated });
  });

  // Release active order files to completed retention timer when order completes/cancels
  app.post('/api/files/release-order', rateLimit(60, 60000), async (req, res) => {
    const authUser = await verifyBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { orderId, shopId, retentionHours } = req.body || {};
    if (!orderId || !shopId || !isValidResourceId(String(shopId))) {
      res.status(400).json({ error: 'orderId and valid shopId are required.' });
      return;
    }
    if (!(await isAuthorizedForShop(authUser, String(shopId)))) {
      res.status(403).json({ error: 'Not authorized to manage files for this shop.' });
      return;
    }
    const hours = Math.max(0, Math.min(720, Number(retentionHours ?? 24)));
    const files = readJsonStore<Record<string, StoredFileMeta>>(FILES_META_PATH, {});
    let released = 0;
    const releaseAtMs = Date.now() + hours * 60 * 60 * 1000;
    for (const key of Object.keys(files)) {
      const meta = files[key];
      if (meta.orderId === orderId && meta.shopId === shopId && meta.deletionStatus !== 'DELETED') {
        meta.retentionState = 'ORDER_COMPLETED';
        meta.deletionStatus = 'ACTIVE';
        meta.retentionExpiresAtMs = Math.max(meta.expiresAtMs, releaseAtMs);
        files[key] = meta;
        released += 1;
      }
    }
    writeJsonStore(FILES_META_PATH, files);
    const immediatePurges = purgeExpiredFilesNow('ORDER_COMPLETED_POLICY');
    res.json({ released, immediatePurges });
  });

  // Issue short-lived signed URL for file preview or download
  app.post('/api/files/sign', rateLimit(120, 60000), async (req, res) => {
    const { fileId, disposition = 'inline', trackingToken } = req.body || {};
    if (!fileId) {
      res.status(400).json({ error: 'fileId is required.' });
      return;
    }
    const files = readJsonStore<Record<string, StoredFileMeta>>(FILES_META_PATH, {});
    const meta = files[String(fileId)];
    if (!meta) {
      res.status(404).json({ error: 'File metadata not found.' });
      return;
    }
    if (meta.deletionStatus === 'DELETED') {
      res.status(410).json({ error: 'This file has expired and was permanently deleted.' });
      return;
    }

    const authUser = await verifyBearerUser(req);
    const guestSessionId = extractGuestSessionId(req);
    const validGuestToken = Boolean(
      typeof trackingToken === 'string' &&
      trackingToken.length >= 16 &&
      meta.trackingToken &&
      safeEqualStrings(trackingToken, meta.trackingToken)
    );
    const isSameUploadSession = Boolean(
      guestSessionId && meta.isGuest && safeEqualStrings(meta.customerId, `guest_${guestSessionId}`)
    );
    const ownsAsUser = Boolean(authUser && meta.customerId === authUser.uid);
    const authorizedShopOrAdmin = authUser && !ownsAsUser ? await isAuthorizedForShop(authUser, meta.shopId) : false;

    if (!ownsAsUser && !authorizedShopOrAdmin && !validGuestToken && !isSameUploadSession) {
      res.status(403).json({ error: 'Authorized shop member, owner, or valid tracking token required to access this file.' });
      return;
    }

    const mode: 'inline' | 'attachment' =
      disposition === 'attachment' || !SAFE_INLINE_EXTENSIONS.has(meta.extension)
        ? 'attachment'
        : 'inline';
    const expMs = Date.now() + 120 * 1000; // 2-minute short-lived URL
    const sig = signUrlToken(meta.fileId, expMs, mode);
    const url = `/api/files/stream?fileId=${encodeURIComponent(meta.fileId)}&exp=${expMs}&disposition=${mode}&sig=${sig}`;
    const canonicalMime = STRICT_MIME_BY_EXT[meta.extension] || 'application/octet-stream';
    res.json({ url, expiresInSeconds: 120, fileName: meta.originalName, mimeType: canonicalMime });
  });

  // Stream private file via verified short-lived signed URL
  app.get('/api/files/stream', (req, res) => {
    const fileId = String(req.query.fileId || '');
    const expMs = Number(req.query.exp || 0);
    const disposition = String(req.query.disposition || 'inline') === 'attachment' ? 'attachment' : 'inline';
    const sig = String(req.query.sig || '');

    if (!verifyUrlToken(fileId, expMs, disposition, sig)) {
      res.status(403).json({ error: 'Signed document URL is invalid or has expired.' });
      return;
    }

    const files = readJsonStore<Record<string, StoredFileMeta>>(FILES_META_PATH, {});
    const meta = files[fileId];
    if (!meta || meta.deletionStatus === 'DELETED') {
      res.status(410).json({ error: 'File no longer exists or has been purged.' });
      return;
    }

    const resolvedPath = path.resolve(UPLOADS_DIR, meta.safeDiskName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'File object missing from storage.' });
      return;
    }

    const canonicalMime = STRICT_MIME_BY_EXT[meta.extension] || 'application/octet-stream';
    const enforcedDisposition = SAFE_INLINE_EXTENSIONS.has(meta.extension) ? disposition : 'attachment';
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('Content-Type', canonicalMime);
    const safeName = meta.originalName.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Disposition', `${enforcedDisposition}; filename="${safeName}"`);
    fs.createReadStream(resolvedPath).pipe(res);
  });

  app.post('/api/files/purge-expired', rateLimit(30, 60000), async (req, res) => {
    const authUser = await verifyBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const shopId = req.body && req.body.shopId ? String(req.body.shopId) : null;
    if (shopId) {
      if (!(await isAuthorizedForShop(authUser, shopId))) {
        res.status(403).json({ error: 'Not authorized to purge files for this shop.' });
        return;
      }
      const purged = purgeExpiredFilesNow('MANUAL_VERIFIED_PURGE').filter((e) => e.shopId === shopId);
      res.json({ purgedCount: purged.length, entries: purged });
      return;
    }
    if (!(await isPlatformAdmin(authUser))) {
      res.status(403).json({ error: 'Platform admin access required for global purge.' });
      return;
    }
    const purged = purgeExpiredFilesNow('MANUAL_VERIFIED_PURGE');
    res.json({ purgedCount: purged.length, entries: purged });
  });

  app.get('/api/storage/deletion-audit', async (req, res) => {
    const authUser = await verifyBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const shopId = req.query.shopId ? String(req.query.shopId) : null;
    if (shopId) {
      if (!(await isAuthorizedForShop(authUser, shopId))) {
        res.status(403).json({ error: 'Not authorized to view deletion audit for this shop.' });
        return;
      }
    } else if (!(await isPlatformAdmin(authUser))) {
      res.status(403).json({ error: 'Platform admin access required for global deletion audit.' });
      return;
    }
    const audits = readJsonStore<DeletionAuditEntry[]>(DELETION_AUDIT_PATH, []);
    const filtered = shopId ? audits.filter((a) => a.shopId === shopId) : audits;
    res.json({ entries: filtered.slice(0, 100) });
  });

  // --------------------------------------------------------------------------
  // 3. GUEST ORDER SUBMISSION & TRACKING (NO LOGIN REQUIRED)
  // --------------------------------------------------------------------------
  app.post('/api/orders/guest', rateLimit(30, 60000), (req, res) => {
    const body = req.body || {};
    const {
      idempotencyKey,
      shopId,
      shopName,
      shopSlug,
      customerName,
      customerPhone = '',
      customerEmail = '',
      paymentMode = 'CASH',
      specialInstructions = '',
      fileAccessMinutes = 30,
      files = [],
      estimatedAmountInr = 0,
    } = body;

    const guestSessionId = extractGuestSessionId(req);
    if (!shopId || !isValidResourceId(String(shopId)) || !customerName || !Array.isArray(files) || files.length === 0) {
      res.status(400).json({ error: 'Valid shopId, customerName, and at least one uploaded file are required.' });
      return;
    }
    if (!guestSessionId) {
      res.status(401).json({ error: 'Valid upload session is required to submit a guest order.' });
      return;
    }

    const orders = readJsonStore<Record<string, GuestOrderRecord>>(GUEST_ORDERS_PATH, {});
    const storedFiles = readJsonStore<Record<string, StoredFileMeta>>(FILES_META_PATH, {});

    // Verify every referenced file belongs to this shop, this guest upload session, and is still unlocked
    for (const f of files as Array<{ storageFileId?: string }>) {
      const fid = String(f.storageFileId || '');
      const meta = storedFiles[fid];
      if (
        !meta ||
        meta.shopId !== shopId ||
        !meta.isGuest ||
        meta.retentionState !== 'UPLOAD_SESSION' ||
        meta.deletionStatus === 'DELETED' ||
        !safeEqualStrings(meta.customerId, `guest_${guestSessionId}`)
      ) {
        res.status(403).json({ error: 'One or more uploaded files could not be verified for this upload session.' });
        return;
      }
    }

    // Prevent duplicate submissions from double clicks (scoped to same guest session)
    if (idempotencyKey && String(idempotencyKey).length >= 8) {
      const existing = Object.values(orders).find(
        (o) =>
          o.idempotencyKey &&
          safeEqualStrings(o.idempotencyKey, String(idempotencyKey)) &&
          o.shopId === shopId &&
          safeEqualStrings(o.customerId, `guest_${guestSessionId}`)
      );
      if (existing) {
        res.status(200).json({ order: existing, deduplicated: true });
        return;
      }
    }

    const orderId = `gord_${crypto.randomBytes(8).toString('hex')}`;
    const trackingToken = crypto.randomBytes(24).toString('hex');
    const orderCode = `QRP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const nowIso = new Date().toISOString();

    const totalPages = files.reduce((sum: number, f: { pageCount?: number; copies?: number }) => sum + (Number(f.pageCount || 1) * Number(f.copies || 1)), 0);
    const totalCopies = files.reduce((sum: number, f: { copies?: number }) => sum + Number(f.copies || 1), 0);

    const record: GuestOrderRecord = {
      id: orderId,
      orderCode,
      trackingToken,
      idempotencyKey: idempotencyKey ? String(idempotencyKey) : undefined,
      shopId: String(shopId),
      shopName: String(shopName || 'QRPrint Shop'),
      shopSlug: String(shopSlug || ''),
      customerId: `guest_${guestSessionId}`,
      customerName: String(customerName).slice(0, 120),
      customerPhone: String(customerPhone).slice(0, 20),
      customerEmail: String(customerEmail).slice(0, 180),
      isGuest: true,
      status: 'NEW',
      fileCount: files.length,
      totalPages,
      totalCopies,
      estimatedAmountInr: Number(estimatedAmountInr || 0),
      finalAmountInr: Number(estimatedAmountInr || 0),
      paymentMode: ['CASH', 'UPI', 'ONLINE'].includes(paymentMode) ? paymentMode : 'CASH',
      paymentStatus: 'UNPAID',
      specialInstructions: String(specialInstructions).slice(0, 500),
      fileAccessMinutes: Number(fileAccessMinutes || 30),
      files: files.map((f: Record<string, unknown>) => ({
        id: `gf_${crypto.randomBytes(6).toString('hex')}`,
        storageFileId: String(f.storageFileId || ''),
        fileName: String(f.fileName || 'Document'),
        fileType: String(f.fileType || 'PDF'),
        fileSizeBytes: Number(f.fileSizeBytes || 0),
        pageCount: Number(f.pageCount || 1),
        copies: Number(f.copies || 1),
        colorMode: f.colorMode === 'COLOR' ? 'COLOR' : 'BW',
        paperSize: String(f.paperSize || 'A4'),
        sides: f.sides === 'DOUBLE' ? 'DOUBLE' : 'SINGLE',
        orientation: ['PORTRAIT', 'LANDSCAPE', 'AUTO'].includes(String(f.orientation)) ? (String(f.orientation) as 'PORTRAIT' | 'LANDSCAPE' | 'AUTO') : 'AUTO',
        pageSelection: String(f.pageSelection || 'All Pages'),
        collation: Boolean(f.collation),
        stapling: Boolean(f.stapling),
        binding: Boolean(f.binding),
        lamination: Boolean(f.lamination),
        specialInstructions: String(f.specialInstructions || ''),
        estimatedLineInr: Number(f.estimatedLineInr || 0),
      })),
      statusHistory: [
        {
          status: 'NEW',
          changedBy: String(customerName).slice(0, 120),
          note: 'Guest order submitted via shop QR portal.',
          timestamp: nowIso,
        },
      ],
      priceAdjustmentHistory: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    orders[orderId] = record;
    writeJsonStore(GUEST_ORDERS_PATH, orders);

    // Lock verified files to ORDER_ACTIVE
    for (const f of record.files) {
      if (f.storageFileId && storedFiles[f.storageFileId]) {
        storedFiles[f.storageFileId].retentionState = 'ORDER_ACTIVE';
        storedFiles[f.storageFileId].deletionStatus = 'RETENTION_LOCKED';
        storedFiles[f.storageFileId].orderId = orderId;
        storedFiles[f.storageFileId].trackingToken = trackingToken;
      }
    }
    writeJsonStore(FILES_META_PATH, storedFiles);

    res.status(201).json({ order: record });
  });

  app.get('/api/orders/track/:trackingToken', rateLimit(120, 60000), (req, res) => {
    const token = String(req.params.trackingToken || '').trim();
    if (!token || token.length < 32) {
      res.status(400).json({ error: 'Invalid tracking token.' });
      return;
    }
    const orders = readJsonStore<Record<string, GuestOrderRecord>>(GUEST_ORDERS_PATH, {});
    const found = Object.values(orders).find((o) => safeEqualStrings(o.trackingToken, token));
    if (!found) {
      res.status(404).json({ error: 'No order found for this tracking link.' });
      return;
    }
    const storedFiles = readJsonStore<Record<string, StoredFileMeta>>(FILES_META_PATH, {});
    const enrichedFiles = found.files.map((f) => ({
      ...f,
      deletionStatus: storedFiles[f.storageFileId]?.deletionStatus || 'ACTIVE',
      expiresAt: storedFiles[f.storageFileId] ? new Date(storedFiles[f.storageFileId].expiresAtMs).toISOString() : null,
    }));
    res.json({ order: { ...found, files: enrichedFiles } });
  });

  app.post('/api/orders/track/:trackingToken/cancel', rateLimit(30, 60000), (req, res) => {
    const token = String(req.params.trackingToken || '').trim();
    if (!token || token.length < 32) {
      res.status(400).json({ error: 'Invalid tracking token.' });
      return;
    }
    const orders = readJsonStore<Record<string, GuestOrderRecord>>(GUEST_ORDERS_PATH, {});
    const found = Object.values(orders).find((o) => safeEqualStrings(o.trackingToken, token));
    if (!found) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (['PROCESSING', 'READY_FOR_COLLECTION', 'COMPLETED', 'REJECTED', 'CANCELLED'].includes(found.status)) {
      res.status(409).json({ error: `Order cannot be cancelled once it is ${found.status}.` });
      return;
    }
    const nowIso = new Date().toISOString();
    found.status = 'CANCELLED';
    found.updatedAt = nowIso;
    found.statusHistory.push({
      status: 'CANCELLED',
      changedBy: found.customerName,
      note: 'Cancelled by guest customer via tracking link.',
      timestamp: nowIso,
    });
    orders[found.id] = found;
    writeJsonStore(GUEST_ORDERS_PATH, orders);

    // Release files for immediate expiry cleanup
    const storedFiles = readJsonStore<Record<string, StoredFileMeta>>(FILES_META_PATH, {});
    for (const f of found.files) {
      if (storedFiles[f.storageFileId]) {
        storedFiles[f.storageFileId].retentionState = 'ORDER_COMPLETED';
        storedFiles[f.storageFileId].retentionExpiresAtMs = Date.now();
      }
    }
    writeJsonStore(FILES_META_PATH, storedFiles);
    purgeExpiredFilesNow('GUEST_ORDER_CANCELLED');

    res.json({ order: found });
  });

  // Shop Dashboard endpoint for guest orders belonging to shopId
  app.get('/api/shops/:shopId/guest-orders', async (req, res) => {
    const authUser = await verifyBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const shopId = String(req.params.shopId || '');
    if (!(await isAuthorizedForShop(authUser, shopId))) {
      res.status(403).json({ error: 'Not authorized to view orders for this shop.' });
      return;
    }
    const orders = readJsonStore<Record<string, GuestOrderRecord>>(GUEST_ORDERS_PATH, {});
    const shopOrders = Object.values(orders)
      .filter((o) => o.shopId === shopId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ orders: shopOrders });
  });

  app.patch('/api/shops/:shopId/guest-orders/:orderId', async (req, res) => {
    const authUser = await verifyBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { shopId, orderId } = req.params;
    if (!(await isAuthorizedForShop(authUser, shopId))) {
      res.status(403).json({ error: 'Not authorized to update orders for this shop.' });
      return;
    }
    const orders = readJsonStore<Record<string, GuestOrderRecord>>(GUEST_ORDERS_PATH, {});
    const order = orders[orderId];
    if (!order || order.shopId !== shopId) {
      res.status(404).json({ error: 'Guest order not found for this shop.' });
      return;
    }
    if (['COMPLETED', 'REJECTED', 'CANCELLED'].includes(order.status)) {
      res.status(409).json({ error: 'Terminal order state cannot be modified.' });
      return;
    }

    const { status, note, finalAmountInr, priceReason, paymentStatus, assignedOperatorId, assignedOperatorName, clarificationNote, internalNotes } = req.body || {};
    const nowIso = new Date().toISOString();

    if (typeof finalAmountInr === 'number' && finalAmountInr >= 0 && finalAmountInr !== order.finalAmountInr) {
      order.priceAdjustmentHistory.push({
        previousInr: order.finalAmountInr,
        newInr: finalAmountInr,
        reason: String(priceReason || 'Shop confirmed/adjusted print pricing'),
        adjustedBy: authUser.email,
        timestamp: nowIso,
      });
      order.finalAmountInr = finalAmountInr;
    }
    if (status && status !== order.status) {
      order.status = status;
      order.statusHistory.push({
        status,
        changedBy: authUser.email,
        note: String(note || `Updated to ${status}`),
        timestamp: nowIso,
      });
    }
    if (paymentStatus) order.paymentStatus = paymentStatus;
    if (assignedOperatorId !== undefined) order.assignedOperatorId = assignedOperatorId;
    if (assignedOperatorName !== undefined) order.assignedOperatorName = assignedOperatorName;
    if (clarificationNote !== undefined) order.clarificationNote = clarificationNote;
    if (internalNotes !== undefined) order.internalNotes = internalNotes;
    order.updatedAt = nowIso;

    orders[orderId] = order;
    writeJsonStore(GUEST_ORDERS_PATH, orders);

    if (['COMPLETED', 'REJECTED', 'CANCELLED'].includes(order.status)) {
      const storedFiles = readJsonStore<Record<string, StoredFileMeta>>(FILES_META_PATH, {});
      const hours = Number(req.body.retentionHours ?? 24);
      const releaseMs = Date.now() + hours * 3600 * 1000;
      for (const f of order.files) {
        if (storedFiles[f.storageFileId]) {
          storedFiles[f.storageFileId].retentionState = 'ORDER_COMPLETED';
          storedFiles[f.storageFileId].retentionExpiresAtMs = Math.max(storedFiles[f.storageFileId].expiresAtMs, releaseMs);
        }
      }
      writeJsonStore(FILES_META_PATH, storedFiles);
    }

    res.json({ order });
  });

  // --------------------------------------------------------------------------
  // 4. RAZORPAY SERVER-SIDE PAYMENT & WEBHOOK VERIFICATION
  // --------------------------------------------------------------------------
  app.post('/api/payments/razorpay/create-order', rateLimit(30, 60000), async (req, res) => {
    const authUser = await verifyBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      res.status(503).json({
        integrationNotConfigured: true,
        error: 'Razorpay credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server.',
      });
      return;
    }

    const { amountInr, receipt, notes = {} } = req.body || {};
    const amountPaise = Math.round(Number(amountInr) * 100);
    if (!amountPaise || amountPaise < 100) {
      res.status(400).json({ error: 'Minimum payable amount is ₹1.00 (100 paise).' });
      return;
    }

    try {
      const authToken = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: String(receipt || `qrp_${Date.now()}`).slice(0, 40),
          notes,
        }),
      });
      const data = await rzpRes.json();
      if (!rzpRes.ok) {
        res.status(rzpRes.status).json({ error: data?.error?.description || 'Razorpay order creation failed.' });
        return;
      }
      res.json({ razorpayOrder: data, keyId });
    } catch (err) {
      console.error('Razorpay error:', err);
      res.status(500).json({ error: 'Failed to reach Razorpay API.' });
    }
  });

  app.post('/api/payments/razorpay/verify', rateLimit(30, 60000), async (req, res) => {
    const authUser = await verifyBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
      res.status(503).json({
        integrationNotConfigured: true,
        error: 'RAZORPAY_KEY_SECRET is not configured.',
      });
      return;
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      res.status(400).json({ error: 'Missing Razorpay verification parameters.' });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const sigBuf = Buffer.from(String(razorpay_signature));
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ verified: false, error: 'Payment signature verification failed.' });
      return;
    }

    const invoiceNumber = `INV-QRP-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    res.json({
      verified: true,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      invoiceNumber,
      verifiedAt: new Date().toISOString(),
    });
  });

  app.post('/api/payments/razorpay/webhook', (req, res) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      res.status(503).json({ error: 'RAZORPAY_WEBHOOK_SECRET not configured.' });
      return;
    }
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!rawBody || !signature) {
      res.status(400).json({ error: 'Missing webhook signature or payload.' });
      return;
    }

    const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const event = req.body || {};
    const eventId = String(req.headers['x-razorpay-event-id'] || event?.payload?.payment?.entity?.id || crypto.createHash('sha256').update(rawBody).digest('hex'));
    const processed = readJsonStore<Record<string, string>>(WEBHOOK_EVENTS_PATH, {});
    if (processed[eventId]) {
      res.status(200).json({ status: 'duplicate_ignored', eventId });
      return;
    }
    processed[eventId] = new Date().toISOString();
    writeJsonStore(WEBHOOK_EVENTS_PATH, processed);

    res.status(200).json({ status: 'processed', eventId, event: event.event || 'unknown' });
  });

  // --------------------------------------------------------------------------
  // 5. RESEND TRANSACTIONAL EMAIL NOTIFICATIONS
  // --------------------------------------------------------------------------
  app.post('/api/notifications/email', rateLimit(40, 60000), async (req, res) => {
    const authUser = await verifyBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const apiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'notifications@qrprint.in';
    const { to, subject, html, shopId } = req.body || {};

    if (!to || !subject || !html) {
      res.status(400).json({ error: 'to, subject, and html are required.' });
      return;
    }
    if (typeof to !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) {
      res.status(400).json({ error: 'Valid recipient email address is required.' });
      return;
    }
    const authorizedSender = shopId
      ? await isAuthorizedForShop(authUser, String(shopId))
      : await isPlatformAdmin(authUser);
    if (!authorizedSender) {
      res.status(403).json({ error: 'Not authorized to dispatch platform email notifications.' });
      return;
    }

    if (!apiKey) {
      res.json({
        deliveryStatus: 'SKIPPED_NO_CONFIG',
        message: 'RESEND_API_KEY not configured; notification recorded in-app.',
      });
      return;
    }

    try {
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: fromEmail, to, subject, html }),
      });
      if (!resendRes.ok) {
        const errData = await resendRes.json().catch(() => ({}));
        res.json({ deliveryStatus: 'FAILED', error: errData });
        return;
      }
      const data = await resendRes.json();
      res.json({ deliveryStatus: 'DELIVERED', id: data.id });
    } catch {
      res.json({ deliveryStatus: 'FAILED' });
    }
  });

  // --------------------------------------------------------------------------
  // 6. VITE DEV MIDDLEWARE OR PRODUCTION STATIC SERVING
  // --------------------------------------------------------------------------
  const httpServer = http.createServer(app);

  if (NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true' || Boolean(process.env.K_SERVICE);
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: disableHmr ? false : true,
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`QRPrint server listening on ${APP_URL} (port ${PORT}, mode=${NODE_ENV})`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
