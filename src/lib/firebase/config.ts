export const FIREBASE_ENV_KEYS = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_STORAGE_BUCKET",
  "VITE_FIREBASE_MESSAGING_SENDER_ID",
  "VITE_FIREBASE_APP_ID",
] as const;

export type FirebaseEnvKey = (typeof FIREBASE_ENV_KEYS)[number];

export type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
};

export type FirebaseConfigStatus = {
  configured: boolean;
  missingKeys: FirebaseEnvKey[];
  config: FirebaseWebConfig | null;
  error: string | null;
};

type EnvMap = Partial<Record<FirebaseEnvKey, string | undefined>>;

function readDefaultEnv(): EnvMap {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return metaEnv ?? {};
}

export function getFirebaseConfigStatus(env: EnvMap = readDefaultEnv()): FirebaseConfigStatus {
  const missingKeys: FirebaseEnvKey[] = [];

  for (const key of FIREBASE_ENV_KEYS) {
    const val = env[key];
    if (typeof val !== "string" || val.trim().length === 0) {
      missingKeys.push(key);
    }
  }

  if (missingKeys.length > 0) {
    return {
      configured: false,
      missingKeys,
      config: null,
      error: `Firebase is not configured. Missing environment variable(s): ${missingKeys.join(", ")}.`,
    };
  }

  return {
    configured: true,
    missingKeys: [],
    config: {
      apiKey: env.VITE_FIREBASE_API_KEY!.trim(),
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN!.trim(),
      projectId: env.VITE_FIREBASE_PROJECT_ID!.trim(),
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET!.trim(),
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID!.trim(),
      appId: env.VITE_FIREBASE_APP_ID!.trim(),
    },
    error: null,
  };
}

export function isFirebaseConfigured(env?: EnvMap): boolean {
  return getFirebaseConfigStatus(env).configured;
}

export type AppCheckConfigStatus = {
  configured: boolean;
  siteKey: string | null;
  source: "env" | "applet_config" | "none";
  error: string | null;
};

type AppCheckEnvMap = {
  VITE_FIREBASE_APPCHECK_SITE_KEY?: string | undefined;
};

export const APP_CHECK_UNCONFIGURED_MESSAGE =
  "Firebase App Check is not configured (missing VITE_FIREBASE_APPCHECK_SITE_KEY). Live server actions require reCAPTCHA Enterprise App Check verification.";

export function getAppCheckConfigStatus(
  env: AppCheckEnvMap = readDefaultEnv() as AppCheckEnvMap,
  fallbackSiteKey?: string | null
): AppCheckConfigStatus {
  const envKey =
    typeof env.VITE_FIREBASE_APPCHECK_SITE_KEY === "string"
      ? env.VITE_FIREBASE_APPCHECK_SITE_KEY.trim()
      : "";
  if (envKey.length > 0) {
    return {
      configured: true,
      siteKey: envKey,
      source: "env",
      error: null,
    };
  }

  const appletKey =
    typeof fallbackSiteKey === "string" ? fallbackSiteKey.trim() : "";
  if (appletKey.length > 0) {
    return {
      configured: true,
      siteKey: appletKey,
      source: "applet_config",
      error: null,
    };
  }

  return {
    configured: false,
    siteKey: null,
    source: "none",
    error: APP_CHECK_UNCONFIGURED_MESSAGE,
  };
}

