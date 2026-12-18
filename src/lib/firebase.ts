import { initializeApp, getApps, getApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, type Firestore } from 'firebase/firestore';

type AppletFirebaseConfig = FirebaseOptions & {
  firestoreDatabaseId: string;
};

const REQUIRED_FIREBASE_PROJECT_ID = 'qr-print-007';
const REQUIRED_FIRESTORE_DATABASE_ID = 'ai-studio-eee27fc9-58d4-4a63-a771-ed90005c6db3';

const cleanEnv = (value: string | undefined): string =>
  typeof value === 'string' ? value.trim() : '';

const firebaseConfig: AppletFirebaseConfig = {
  apiKey: cleanEnv(import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: cleanEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: cleanEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: cleanEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: cleanEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: cleanEnv(import.meta.env.VITE_FIREBASE_APP_ID),
  measurementId: cleanEnv(import.meta.env.VITE_FIREBASE_MEASUREMENT_ID) || undefined,
  firestoreDatabaseId: cleanEnv(import.meta.env.VITE_FIREBASE_DATABASE_ID),
};

const firestoreDatabaseId = firebaseConfig.firestoreDatabaseId;
export const missingFirebaseEnvVars: string[] = [
  !firebaseConfig.apiKey ? 'VITE_FIREBASE_API_KEY' : '',
  !firebaseConfig.authDomain ? 'VITE_FIREBASE_AUTH_DOMAIN' : '',
  firebaseConfig.projectId !== REQUIRED_FIREBASE_PROJECT_ID
    ? 'VITE_FIREBASE_PROJECT_ID (must match qr-print-007)'
    : '',
  !firebaseConfig.appId ? 'VITE_FIREBASE_APP_ID' : '',
  firestoreDatabaseId !== REQUIRED_FIRESTORE_DATABASE_ID
    ? 'VITE_FIREBASE_DATABASE_ID (must match the configured QR-Print Firestore database)'
    : '',
].filter(Boolean);

export const isFirebaseConfigured: boolean = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId === REQUIRED_FIREBASE_PROJECT_ID &&
    firebaseConfig.appId &&
    firestoreDatabaseId === REQUIRED_FIRESTORE_DATABASE_ID
);

let app: FirebaseApp | null = null;
let initializedDb: Firestore | null = null;
let initializedAuth: Auth | null = null;
export let firebaseInitError: string | null = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    initializedDb = getFirestore(app, firestoreDatabaseId);
    initializedAuth = getAuth(app);
  } catch (err) {
    firebaseInitError = err instanceof Error ? err.message : String(err);
    console.error('Firebase initialization failed; running in UI-only fallback mode:', err);
    app = null;
    initializedDb = null;
    initializedAuth = null;
  }
}

export const db = initializedDb as Firestore;
export const auth = initializedAuth as Auth;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export const activeFirebaseProjectId: string = firebaseConfig.projectId || '';
export const activeFirebaseDatabaseId: string = firestoreDatabaseId;

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const currentUser = initializedAuth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error(
    'Firestore Error:',
    JSON.stringify({
      ...errInfo,
      projectId: activeFirebaseProjectId,
      databaseId: activeFirebaseDatabaseId,
    })
  );
  return errInfo;
}

export async function testFirebaseConnection(): Promise<boolean> {
  if (!isFirebaseConfigured || !initializedDb) {
    return false;
  }
  try {
    await getDocFromServer(doc(initializedDb, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore client is currently offline or unreachable.');
    }
    return false;
  }
}

export function formatTimestamp(value: unknown): string {
  if (!value) return 'â€”';
  if (typeof value === 'string') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return value;
  }
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Just now';
}

export function timestampToMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'string') {
    const t = Date.parse(value);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof value === 'object' && value !== null && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value && typeof (value as { seconds: number }).seconds === 'number') {
    return (value as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}${rand}`;
}
