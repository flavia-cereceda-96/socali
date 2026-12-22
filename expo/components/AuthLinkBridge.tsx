import * as Linking from "expo-linking";
import { router, useRootNavigationState } from "expo-router";
import { useEffect, useRef } from "react";

import { useToast } from "@/components/ui/Toast";
import { supabase } from "@/integrations/supabase/client";
import { parseAuthLink } from "@/lib/auth-link";
import { success } from "@/lib/haptics";
import { useT } from "@/lib/i18n";
import { savePendingProfile } from "@/lib/pending-profile";

/**
 * Mounted once in the root layout: when the button in an account email opens the app, signs the person in and
 * takes them on, to Home after confirming a new account, or to choosing a new password after a reset email.
 */
export function AuthLinkBridge() {
  const t = useT();
  const toast = useToast();
  const url = Linking.useLinkingURL();
  const ready = useRootNavigationState()?.key != null;
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || !url || handled.current === url) return;
    const link = parseAuthLink(url);
    if (!link) return;
    handled.current = url;
    void (async () => {
      let signedIn = false;
      try {
        if (link.kind === "session") {
          const { error } = await supabase.auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken });
          signedIn = !error;
        } else if (link.kind === "code") {
          const { error } = await supabase.auth.exchangeCodeForSession(link.code);
          signedIn = !error;
        }
      } catch {
        signedIn = false;
      }
      if (!signedIn) {
        router.replace("/login");
        toast.show({ message: t("That link didn't work or has expired. Log in, or ask for a new email. 😕") });
        return;
      }
      if (link.kind !== "failed" && link.recovery) {
        router.replace("/forgot-password?step=password");
        return;
      }
      const saved = await savePendingProfile();
      success();
      router.replace("/home");
      if (!saved) toast.show({ message: t("Your photo or bio wasn't saved. Add it from your profile. 😕") });
    })();
  }, [url, ready, t, toast]);

  return null;
}
