import { getFirestore, type Firestore } from "firebase/firestore";
import { getFirebaseApp, requireFirebaseApp } from "./app.ts";

let cachedDb: Firestore | null = null;

export function getFirebaseFirestore(): Firestore | null {
  if (cachedDb) return cachedDb;
  const app = getFirebaseApp();
  if (!app) return null;
  cachedDb = getFirestore(app);
  return cachedDb;
}

export function requireFirebaseFirestore(): Firestore {
  const app = requireFirebaseApp();
  if (!cachedDb) {
    cachedDb = getFirestore(app);
  }
  return cachedDb;
}
