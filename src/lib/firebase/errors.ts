const KNOWN_CODE_MESSAGES: Record<string, string> = {
  "permission-denied": "You do not have permission to perform this action.",
  "functions/permission-denied": "You do not have permission to perform this action.",
  unauthenticated: "Please sign in with a verified Google account to continue.",
  "functions/unauthenticated": "Please sign in with a verified Google account to continue.",
  "failed-precondition":
    "This action cannot be completed right now. Please verify the restaurant or invitation status.",
  "functions/failed-precondition":
    "This action cannot be completed right now. Please verify the restaurant or invitation status.",
  "resource-exhausted":
    "Too many requests in a short time. Please wait a few minutes before trying again.",
  "functions/resource-exhausted":
    "Too many requests in a short time. Please wait a few minutes before trying again.",
  "not-found": "The requested record was not found.",
  "functions/not-found": "The requested record was not found.",
  "already-exists": "This record already exists.",
  "functions/already-exists": "This record already exists.",
  "invalid-argument": "One or more submitted fields are invalid.",
  "functions/invalid-argument": "One or more submitted fields are invalid.",
  "deadline-exceeded": "The request or invitation has expired.",
  "functions/deadline-exceeded": "The request or invitation has expired.",
  unavailable: "Service temporarily unavailable. Please check your connection and retry.",
  "functions/unavailable": "Service temporarily unavailable. Please check your connection and retry.",
  "auth/popup-closed-by-user": "Google sign-in popup was closed before finishing.",
  "auth/cancelled-popup-request": "Sign-in request was cancelled.",
  "auth/network-request-failed": "Network error while signing in. Please retry.",
};

function looksSensitive(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes("authinfo") ||
    lower.includes("providerinfo") ||
    lower.includes("userid") ||
    lower.includes("firestore error") ||
    msg.trim().startsWith("{")
  );
}

export function getSafeFirebaseErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (!error) return fallback;

  if (typeof error === "object") {
    const code = (error as { code?: unknown }).code;
    const message = (error as { message?: unknown }).message;

    if (typeof code === "string") {
      if (
        (code === "failed-precondition" || code === "functions/failed-precondition") &&
        typeof message === "string" &&
        /app check/i.test(message)
      ) {
        return "App verification (App Check) failed or is not configured for this environment.";
      }
      if (
        typeof message === "string" &&
        message.trim().length > 0 &&
        message.trim().length <= 180 &&
        !looksSensitive(message) &&
        !code.startsWith("auth/") &&
        code !== "permission-denied" &&
        code !== "functions/permission-denied"
      ) {
        return message.trim();
      }
      if (KNOWN_CODE_MESSAGES[code]) {
        return KNOWN_CODE_MESSAGES[code];
      }
    }

    if (
      error instanceof Error &&
      error.message.trim().length > 0 &&
      error.message.trim().length <= 180 &&
      !looksSensitive(error.message) &&
      !/firebase|firestore|permission_denied|missing or insufficient permissions/i.test(
        error.message
      )
    ) {
      return error.message.trim();
    }
  }

  return fallback;
}
