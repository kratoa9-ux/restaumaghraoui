import { getAuth, type Auth } from "firebase/auth";
import { getFirebaseApp, requireFirebaseApp } from "./app.ts";

let cachedAuth: Auth | null = null;

export function getFirebaseAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  const app = getFirebaseApp();
  if (!app) return null;
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export function requireFirebaseAuth(): Auth {
  const app = requireFirebaseApp();
  if (!cachedAuth) {
    cachedAuth = getAuth(app);
  }
  return cachedAuth;
}
