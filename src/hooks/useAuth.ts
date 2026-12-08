import { useContext } from "react";
import { AuthContext, type AuthContextValue } from "../context/AuthContext";
import { INITIAL_PHASE1_AUTH_SESSION } from "../lib/auth/routeGuardLogic";

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      authReady: true,
      session: INITIAL_PHASE1_AUTH_SESSION,
      signInWithGoogle: async () => {
        throw new Error("AuthProvider is not mounted.");
      },
      signOut: async () => {},
      refreshSession: () => {},
    };
  }
  return ctx;
}
