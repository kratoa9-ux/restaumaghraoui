import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  ReCaptchaEnterpriseProvider,
  initializeAppCheck,
  type AppCheck,
} from "firebase/app-check";
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
  type UserCredential,
} from "firebase/auth";
import { doc, getDocFromServer, getFirestore, type Firestore } from "firebase/firestore";
import { getFunctions, httpsCallable, type Functions } from "firebase/functions";
import { getStorage, type FirebaseStorage } from "firebase/storage";
import firebaseConfig from "../../../firebase-applet-config.json";
import {
  APP_CHECK_UNCONFIGURED_MESSAGE,
  getAppCheckConfigStatus,
} from "./config";
import { getSafeFirebaseErrorMessage } from "./errors";
export { getSafeFirebaseErrorMessage } from "./errors";

export const FIREBASE_APPLET_CONFIG = firebaseConfig;

export const app: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

const appCheckConfigStatus = getAppCheckConfigStatus(
  import.meta.env as { VITE_FIREBASE_APPCHECK_SITE_KEY?: string },
  firebaseConfig.recaptchaSiteKey
);

let initializedAppCheck: AppCheck | null = null;
let appCheckInitError: string | null = appCheckConfigStatus.error;

if (typeof window !== "undefined" && appCheckConfigStatus.configured && appCheckConfigStatus.siteKey) {
  try {
    initializedAppCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckConfigStatus.siteKey),
      isTokenAutoRefreshEnabled: true,
    });
    appCheckInitError = null;
  } catch (err) {
    initializedAppCheck = null;
    appCheckInitError = getSafeFirebaseErrorMessage(
      err,
      APP_CHECK_UNCONFIGURED_MESSAGE
    );
  }
}

export const appCheck: AppCheck | null = initializedAppCheck;

export function getAppCheckStatus(): { configured: boolean; error: string | null } {
  if (appCheckConfigStatus.configured && initializedAppCheck) {
    return { configured: true, error: null };
  }
  return {
    configured: false,
    error: appCheckInitError || APP_CHECK_UNCONFIGURED_MESSAGE,
  };
}

export function isAppCheckConfigured(): boolean {
  return getAppCheckStatus().configured;
}

export const db: Firestore = getFirestore(
  app,
  firebaseConfig.firestoreDatabaseId
);

export const auth: Auth = getAuth(app);

export const storage: FirebaseStorage = getStorage(app);

export const functions: Functions = getFunctions(app, "europe-west2");

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const code =
    error && typeof error === "object" && typeof (error as { code?: unknown }).code === "string"
      ? (error as { code: string }).code
      : "unknown";
  console.error("Firestore operation failed", {
    code,
    operationType,
    path,
  });
  throw new Error(getSafeFirebaseErrorMessage(error));
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export async function signInWithGooglePopup(): Promise<UserCredential> {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutFirebase(): Promise<void> {
  return firebaseSignOut(auth);
}

function createAppCheckCallable<Req, Res>(name: string) {
  const callable = httpsCallable<Req, Res>(functions, name);
  return async (data: Req) => {
    const status = getAppCheckStatus();
    if (!status.configured) {
      const err = new Error(
        status.error || APP_CHECK_UNCONFIGURED_MESSAGE
      ) as Error & { code: string };
      err.code = "functions/failed-precondition";
      throw err;
    }
    return callable(data);
  };
}

export const callCreateRestaurantTenant = createAppCheckCallable<
  { slug: string; name: string; ownerEmail: string; whatsappNumber?: string },
  { restaurantId: string; slug: string; ownerUid: string }
>("createRestaurantTenant");

export const callSetRestaurantStatus = createAppCheckCallable<
  { restaurantId: string; status?: "active" | "suspended"; isPublished?: boolean },
  { restaurantId: string; slug: string; status: "active" | "suspended"; isPublished: boolean }
>("setRestaurantStatus");

export const callInviteTenantMember = createAppCheckCallable<
  { restaurantId: string; email: string; role: "restaurant_owner" | "restaurant_staff" },
  { inviteId: string; restaurantId: string; email: string; role: string }
>("inviteTenantMember");

export const callAcceptTenantInvitation = createAppCheckCallable<
  { restaurantId: string; inviteId: string },
  { restaurantId: string; uid: string; status: string }
>("acceptTenantInvitation");

export const callUpdateTenantMemberRoleOrStatus = createAppCheckCallable<
  {
    restaurantId: string;
    memberUid: string;
    role: "restaurant_owner" | "restaurant_staff";
    status: "active" | "disabled";
  },
  { restaurantId: string; memberUid: string; role: string; status: string }
>("updateTenantMemberRoleOrStatus");

export const callRemoveTenantMember = createAppCheckCallable<
  { restaurantId: string; memberUid: string },
  { restaurantId: string; memberUid: string; removed: boolean }
>("removeTenantMember");

export const callCreateOrder = createAppCheckCallable<
  {
    restaurantId: string;
    items: Array<{ itemId: string; quantity: number }>;
    customer: { name: string; phone: string; address: string };
  },
  {
    orderId: string;
    orderRef: string;
    restaurantId: string;
    status: string;
    items: Array<{
      itemId: string;
      name: string;
      unitPrice: number;
      quantity: number;
      lineTotal: number;
    }>;
    subtotal: number;
    deliveryFee: number;
    total: number;
    orderMessage: string;
    whatsappUrl: string | null;
  }
>("createOrder");

export const callUpdateOrderStatus = createAppCheckCallable<
  { restaurantId: string; orderId: string; status: string },
  { restaurantId: string; orderId: string; status: string }
>("updateOrderStatus");

