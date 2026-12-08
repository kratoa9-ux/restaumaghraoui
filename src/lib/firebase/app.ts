import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getFirebaseConfigStatus } from "./config.ts";

let cachedApp: FirebaseApp | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (cachedApp) return cachedApp;

  const status = getFirebaseConfigStatus();
  if (!status.configured || !status.config) {
    return null;
  }

  cachedApp = getApps().length > 0 ? getApp() : initializeApp(status.config);
  return cachedApp;
}

export function requireFirebaseApp(): FirebaseApp {
  const app = getFirebaseApp();
  if (!app) {
    const status = getFirebaseConfigStatus();
    throw new Error(status.error || "Firebase is not configured.");
  }
  return app;
}
