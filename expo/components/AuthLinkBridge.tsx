import * as Linking from "expo-linking";
import { router, useRootNavigationState } from "expo-router";
import { useEffect, useRef } from "react";

import { useToast } from "@/components/ui/Toast";
import { supabase } from "@/integrations/supabase/client";
import { goHomeAfterSignIn } from "@/lib/after-sign-in";
import { afterFailedLink, parseAuthLink } from "@/lib/auth-link";
import { success } from "@/lib/haptics";
import { useT } from "@/lib/i18n";
import { hasPendingLogin, savePendingProfile, takePendingLogin } from "@/lib/pending-profile";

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
      // A used link usually means the email is confirmed already, so try the other ways in before asking to log in.
      let recovered = false;
      if (!signedIn) {
        try {
          const { data } = await supabase.auth.getSession();
          const step = afterFailedLink(data.session != null, hasPendingLogin());
          if (step === "continue") signedIn = true;
          const typed = step === "sign-in" ? takePendingLogin() : null;
          if (typed) {
            const { error } = await supabase.auth.signInWithPassword(typed);
            signedIn = !error;
          }
          recovered = signedIn;
        } catch {
          signedIn = false;
        }
      }
      if (!signedIn) {
        router.replace("/login");
        toast.show({ message: t("That link was already used or has expired. If you confirmed your email, just log in. 👋") });
        return;
      }
      if (!recovered && link.kind !== "failed" && link.recovery) {
        router.replace("/forgot-password?step=password");
        return;
      }
      const saved = await savePendingProfile();
      success();
      goHomeAfterSignIn();
      if (!saved) toast.show({ message: t("Your photo or bio wasn't saved. Add it from your profile. 😕") });
    })();
  }, [url, ready, t, toast]);

  return null;
}
