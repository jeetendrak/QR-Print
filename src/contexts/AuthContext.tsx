import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  firebaseInitError,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
  missingFirebaseEnvVars,
  OperationType,
  testFirebaseConnection,
} from '../lib/firebase';
import type { AdminRecord, PlatformSetting, Shop, ShopStaff, SubscriptionPlan, UserProfile } from '../types/qrprint';
import { DEFAULT_PLATFORM_SETTINGS, DEFAULT_SUBSCRIPTION_PLANS } from '../lib/plans';

export const BOOTSTRAP_ADMIN_EMAIL = 'JeetendraKulkarni1@gmail.com';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  adminRecord: AdminRecord | null;
  isAdmin: boolean;
  myShops: Shop[];
  staffMemberships: ShopStaff[];
  activeShop: Shop | null;
  setActiveShopId: (shopId: string) => void;
  platformSettings: PlatformSetting;
  plans: SubscriptionPlan[];
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: (preferredRole?: 'CUSTOMER' | 'SHOP_OWNER') => Promise<UserProfile | null>;
  logout: () => Promise<void>;
  refreshAccountData: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [myShops, setMyShops] = useState<Shop[]>([]);
  const [staffMemberships, setStaffMemberships] = useState<ShopStaff[]>([]);
  const [activeShopId, setActiveShopIdState] = useState<string>(() => {
    try {
      return localStorage.getItem('qrprint_active_shop_id') || '';
    } catch {
      return '';
    }
  });
  const [platformSettings, setPlatformSettings] = useState<PlatformSetting>(DEFAULT_PLATFORM_SETTINGS);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(DEFAULT_SUBSCRIPTION_PLANS);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const setActiveShopId = useCallback((shopId: string) => {
    setActiveShopIdState(shopId);
    try {
      localStorage.setItem('qrprint_active_shop_id', shopId);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const loadPublicConfig = useCallback(async () => {
    if (!isFirebaseConfigured || !db) return;
    try {
      const settingsSnap = await getDoc(doc(db, 'platformSettings', 'global'));
      if (settingsSnap.exists()) {
        setPlatformSettings({ ...DEFAULT_PLATFORM_SETTINGS, ...(settingsSnap.data() as PlatformSetting) });
      }
      const plansSnap = await getDocs(query(collection(db, 'subscriptionPlans'), where('isActive', '==', true)));
      if (!plansSnap.empty) {
        const loaded = plansSnap.docs
          .map((d) => d.data() as SubscriptionPlan)
          .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
        setPlans(loaded);
      }
    } catch {
      // Fall back to defaults cleanly if unconfigured or offline
    }
  }, []);

  const syncUserWorkspace = useCallback(
    async (user: User, preferredRole: 'CUSTOMER' | 'SHOP_OWNER' = 'CUSTOMER'): Promise<UserProfile | null> => {
      const uid = user.uid;
      const email = user.email || '';
      const isBootstrapAdmin = email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

      let loadedProfile: UserProfile | null = null;
      try {
        const userRef = doc(db, 'users', uid);
        const userSnap = await getDoc(userRef);

        if (!userSnap.exists()) {
          const initialRole = isBootstrapAdmin ? 'SUPER_ADMIN' : preferredRole;
          const newProfile: UserProfile = {
            uid,
            fullName: user.displayName || email.split('@')[0] || 'QRPrint User',
            email,
            role: initialRole,
            status: 'ACTIVE',
            notifyEmail: true,
            notifyPush: true,
          };
          await setDoc(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          loadedProfile = newProfile;
        } else {
          loadedProfile = userSnap.data() as UserProfile;
        }

        // Check admin record
        let adminRec: AdminRecord | null = null;
        if (isBootstrapAdmin) {
          const admRef = doc(db, 'admins', uid);
          const admSnap = await getDoc(admRef);
          if (!admSnap.exists()) {
            adminRec = {
              uid,
              email,
              fullName: loadedProfile.fullName,
              adminRole: 'SUPER_ADMIN',
              permissions: ['ALL'],
              status: 'ACTIVE',
            };
            await setDoc(admRef, {
              ...adminRec,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            adminRec = admSnap.data() as AdminRecord;
          }
        } else {
          try {
            const admSnap = await getDoc(doc(db, 'admins', uid));
            if (admSnap.exists() && admSnap.data().status === 'ACTIVE') {
              adminRec = admSnap.data() as AdminRecord;
            }
          } catch {
            adminRec = null;
          }
        }
        setAdminRecord(adminRec);

        // Claim pending staff invites matching verified email
        if (email) {
          const inviteQuery = query(collection(db, 'shopStaff'), where('email', '==', email));
          const staffSnap = await getDocs(inviteQuery);
          const memberships: ShopStaff[] = [];
          for (const d of staffSnap.docs) {
            const rec = d.data() as ShopStaff;
            const deterministicId = `${rec.shopId}_${uid}`;
            if (d.id !== deterministicId && rec.status === 'INVITED') {
              await setDoc(doc(db, 'shopStaff', deterministicId), {
                id: deterministicId,
                shopId: rec.shopId,
                ownerId: rec.ownerId,
                userId: uid,
                email,
                fullName: loadedProfile.fullName || rec.fullName,
                role: rec.role,
                permissions: rec.permissions || [],
                status: 'ACTIVE',
                ordersCompleted: rec.ordersCompleted || 0,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              await updateDoc(doc(db, 'shopStaff', d.id), {
                userId: uid,
                status: 'ACTIVE',
                updatedAt: serverTimestamp(),
              });
            } else {
              memberships.push(rec);
            }
          }
          // Re-query by userId to get active deterministic records
          const activeStaffSnap = await getDocs(query(collection(db, 'shopStaff'), where('userId', '==', uid)));
          const activeStaff = activeStaffSnap.docs
            .map((d) => d.data() as ShopStaff)
            .filter((s) => s.status === 'ACTIVE');
          setStaffMemberships(activeStaff);

          // Load shops owned or joined as staff
          const ownedSnap = await getDocs(query(collection(db, 'shops'), where('ownerId', '==', uid)));
          const shopMap = new Map<string, Shop>();
          ownedSnap.docs.forEach((d) => shopMap.set(d.id, d.data() as Shop));

          for (const m of activeStaff) {
            if (!shopMap.has(m.shopId)) {
              try {
                const sSnap = await getDoc(doc(db, 'shops', m.shopId));
                if (sSnap.exists()) {
                  shopMap.set(sSnap.id, sSnap.data() as Shop);
                }
              } catch {
                // Skip inaccessible shop
              }
            }
          }

          const resolvedShops = Array.from(shopMap.values());
          setMyShops(resolvedShops);
          if (resolvedShops.length > 0) {
            const existsInList = resolvedShops.some((s) => s.id === activeShopId);
            if (!existsInList) {
              setActiveShopId(resolvedShops[0].id);
            }
          }
        }

        setProfile(loadedProfile);
        return loadedProfile;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
        return loadedProfile;
      }
    },
    [activeShopId, setActiveShopId]
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    void testFirebaseConnection();
    void loadPublicConfig();

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await syncUserWorkspace(user);
      } else {
        setProfile(null);
        setAdminRecord(null);
        setMyShops([]);
        setStaffMemberships([]);
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, [loadPublicConfig, syncUserWorkspace]);

  const signInWithGoogle = useCallback(
    async (preferredRole: 'CUSTOMER' | 'SHOP_OWNER' = 'CUSTOMER'): Promise<UserProfile | null> => {
      if (!isFirebaseConfigured || !auth) {
        if (firebaseInitError) {
          setAuthError(`Firebase failed to initialize: ${firebaseInitError}`);
        } else {
          const missingList =
            missingFirebaseEnvVars.length > 0
              ? missingFirebaseEnvVars.join(', ')
              : 'VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID';
          setAuthError(
            `Sign-in is not configured on this deployment yet. Missing environment variables: ${missingList}. Add them in your hosting provider's Environment Variables (e.g. Vercel → Settings → Environment Variables) and redeploy.`
          );
        }
        return null;
      }
      setSigningIn(true);
      setAuthError(null);
      try {
        const result = await signInWithPopup(auth, googleProvider);
        const synced = await syncUserWorkspace(result.user, preferredRole);
        return synced;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.';
        setAuthError(msg);
        return null;
      } finally {
        setSigningIn(false);
      }
    },
    [syncUserWorkspace]
  );

  const logout = useCallback(async () => {
    if (!isFirebaseConfigured || !auth) return;
    await signOut(auth);
    setProfile(null);
    setAdminRecord(null);
    setMyShops([]);
    setStaffMemberships([]);
  }, []);

  const refreshAccountData = useCallback(async () => {
    await loadPublicConfig();
    if (isFirebaseConfigured && auth?.currentUser) {
      await syncUserWorkspace(auth.currentUser);
    }
  }, [loadPublicConfig, syncUserWorkspace]);

  const getIdToken = useCallback(async () => {
    if (!isFirebaseConfigured || !auth?.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  const activeShop = myShops.find((s) => s.id === activeShopId) || myShops[0] || null;
  const isAdmin =
    Boolean(adminRecord && adminRecord.status === 'ACTIVE') ||
    firebaseUser?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        adminRecord,
        isAdmin,
        myShops,
        staffMemberships,
        activeShop,
        setActiveShopId,
        platformSettings,
        plans,
        authReady,
        signingIn,
        authError,
        signInWithGoogle,
        logout,
        refreshAccountData,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
