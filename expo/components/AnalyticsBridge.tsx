import { useEffect } from "react";
import { AppState } from "react-native";

import { supabase } from "@/integrations/supabase/client";
import { identifyUser, resetAnalytics, track } from "@/lib/analytics";

/**
 * Mounted once in the root layout: names the signed-in account to analytics after logging in and when a saved
 * session is restored, forgets it on logging out, and reports app_opened when a signed-in person opens the app
 * or brings it back from the background.
 */
export function AnalyticsBridge() {
  useEffect(() => {
    let userId: string | null = null;
    let wasInBackground = false;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? null;
      // Token refreshes repeat the same account.
      if (next === userId) return;
      const before = userId;
      userId = next;
      if (next) {
        identifyUser(next);
        track("app_opened");
      } else if (before) {
        resetAnalytics();
      }
    });
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "background") wasInBackground = true;
      else if (state === "active" && wasInBackground) {
        wasInBackground = false;
        if (userId) track("app_opened");
      }
    });
    return () => {
      data.subscription.unsubscribe();
      appState.remove();
    };
  }, []);
  return null;
}
