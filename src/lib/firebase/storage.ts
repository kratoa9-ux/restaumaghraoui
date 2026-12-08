import { getStorage, type FirebaseStorage } from "firebase/storage";
import { getFirebaseApp, requireFirebaseApp } from "./app.ts";

let cachedStorage: FirebaseStorage | null = null;

export function getFirebaseStorage(): FirebaseStorage | null {
  if (cachedStorage) return cachedStorage;
  const app = getFirebaseApp();
  if (!app) return null;
  cachedStorage = getStorage(app);
  return cachedStorage;
}

export function requireFirebaseStorage(): FirebaseStorage {
  const app = requireFirebaseApp();
  if (!cachedStorage) {
    cachedStorage = getStorage(app);
  }
  return cachedStorage;
}
