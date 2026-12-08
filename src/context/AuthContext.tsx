import {
  createContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { onAuthStateChanged, type User as FirebaseUser } from "firebase/auth";
import {
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import type { AuthSessionState, TenantMember, TenantRole } from "../types/auth";
import {
  OperationType,
  auth,
  db,
  getSafeFirebaseErrorMessage,
  handleFirestoreError,
  signInWithGooglePopup,
  signOutFirebase,
  testConnection,
} from "../lib/firebase/client";

export type AuthContextValue = {
  authReady: boolean;
  session: AuthSessionState;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => void;
};

const LOADING_SESSION: AuthSessionState = {
  status: "loading",
  user: null,
  platformRole: null,
  memberships: {},
  error: null,
};

const UNAUTHENTICATED_SESSION: AuthSessionState = {
  status: "unauthenticated",
  user: null,
  platformRole: null,
  memberships: {},
  error: null,
};

export const AuthContext = createContext<AuthContextValue | null>(null);

async function syncUserProfile(firebaseUser: FirebaseUser): Promise<void> {
  if (!firebaseUser.email || !firebaseUser.emailVerified) return;

  const userPath = `users/${firebaseUser.uid}`;
  const userRef = doc(db, "users", firebaseUser.uid);

  const safeDisplayName = (
    firebaseUser.displayName?.trim() ||
    firebaseUser.email.split("@")[0] ||
    "User"
  ).slice(0, 120);

  const safePhotoUrl = firebaseUser.photoURL?.trim().slice(0, 512);

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: firebaseUser.uid,
        email: firebaseUser.email.slice(0, 254),
        displayName: safeDisplayName,
        ...(safePhotoUrl ? { photoURL: safePhotoUrl } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName: safeDisplayName,
        ...(safePhotoUrl ? { photoURL: safePhotoUrl } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

/**
 * Resolves platform_owner strictly from:
 * 1) Verified email
 * 2) Server-issued custom claim (`platformRole === "platform_owner"`)
 * 3) Active `/platformAdmins/{uid}` registry document
 *
 * Zero hardcoded emails are permitted on client or rules.
 */
async function resolvePlatformRole(
  firebaseUser: FirebaseUser,
  forceRefreshToken: boolean
): Promise<"platform_owner" | null> {
  if (!firebaseUser.emailVerified) {
    return null;
  }

  const tokenResult = await firebaseUser.getIdTokenResult(forceRefreshToken);
  if (tokenResult.claims.platformRole !== "platform_owner") {
    return null;
  }

  const adminPath = `platformAdmins/${firebaseUser.uid}`;
  try {
    const snap = await getDoc(doc(db, "platformAdmins", firebaseUser.uid));
    if (snap.exists()) {
      const data = snap.data() as { role?: string; status?: string };
      if (data.role === "platform_owner" && data.status === "active") {
        return "platform_owner";
      }
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, adminPath);
  }
}

async function resolveActiveMemberships(
  firebaseUser: FirebaseUser
): Promise<Record<string, TenantMember>> {
  if (!firebaseUser.emailVerified) {
    return {};
  }

  const q = query(
    collectionGroup(db, "members"),
    where("uid", "==", firebaseUser.uid),
    where("status", "==", "active"),
    limit(25)
  );

  const memberSnap = await getDocs(q);
  const memberships: Record<string, TenantMember> = {};

  await Promise.all(
    memberSnap.docs.map(async (docSnap) => {
      const data = docSnap.data() as Partial<TenantMember>;
      const restaurantId =
        typeof data.restaurantId === "string" && data.restaurantId.trim()
          ? data.restaurantId.trim()
          : docSnap.ref.parent.parent?.id ?? "";
      const role = data.role;
      if (
        !restaurantId ||
        (role !== "restaurant_owner" && role !== "restaurant_staff")
      ) {
        return;
      }

      // Confirm parent restaurant exists and is active (suspended restaurants fail closed)
      try {
        const restSnap = await getDoc(doc(db, "restaurants", restaurantId));
        if (!restSnap.exists()) return;
        const restStatus = (restSnap.data() as { status?: string }).status;
        if (restStatus !== "active") return;

        memberships[restaurantId] = {
          uid: firebaseUser.uid,
          restaurantId,
          role: role as TenantRole,
          status: "active",
          email: String(data.email ?? firebaseUser.email ?? ""),
          displayName:
            typeof data.displayName === "string" ? data.displayName : undefined,
          createdAt: String(data.createdAt ?? ""),
          updatedAt: String(data.updatedAt ?? ""),
        };
      } catch {
        // Suspended or inaccessible tenant fails closed
      }
    })
  );

  return memberships;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<AuthSessionState>(LOADING_SESSION);
  const [refreshTick, setRefreshTick] = useState(0);
  const lastLoadedRefreshRef = useRef(0);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    let alive = true;
    const forceRefresh = refreshTick > lastLoadedRefreshRef.current;
    lastLoadedRefreshRef.current = refreshTick;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!alive) return;

      if (!firebaseUser) {
        setSession(UNAUTHENTICATED_SESSION);
        setAuthReady(true);
        return;
      }

      setSession((prev) => ({ ...prev, status: "loading", error: null }));

      try {
        await syncUserProfile(firebaseUser);
        const [platformRole, memberships] = await Promise.all([
          resolvePlatformRole(firebaseUser, forceRefresh),
          resolveActiveMemberships(firebaseUser),
        ]);

        if (!alive) return;
        setSession({
          status: "authenticated",
          user: {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: firebaseUser.displayName,
            emailVerified: firebaseUser.emailVerified,
          },
          platformRole,
          memberships,
          error: null,
        });
      } catch (err) {
        if (!alive) return;
        setSession({
          status: "authenticated",
          user: {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: firebaseUser.displayName,
            emailVerified: firebaseUser.emailVerified,
          },
          platformRole: null,
          memberships: {},
          error: getSafeFirebaseErrorMessage(err, "Failed to verify account profile."),
        });
      } finally {
        if (alive) setAuthReady(true);
      }
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, [refreshTick]);

  const signInWithGoogle = useCallback(async () => {
    setSession((prev) => ({ ...prev, error: null }));
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const message = getSafeFirebaseErrorMessage(
        err,
        "Google sign-in was cancelled or failed."
      );
      setSession((prev) => ({ ...prev, error: message }));
      throw new Error(message);
    }
  }, []);

  const signOut = useCallback(async () => {
    await signOutFirebase();
    setSession(UNAUTHENTICATED_SESSION);
  }, []);

  const refreshSession = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        session,
        signInWithGoogle,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
