import * as Notifications from "expo-notifications";
import { router, useRootNavigationState } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";

import { pushSupported, registerThisDevice } from "@/lib/push";
import { pushTarget } from "@/lib/push-route";
import { useSession } from "@/lib/supabase-auth";

if (pushSupported) {
  // A notification that arrives while the app is open still shows, as a banner.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** What the server sent with the notification, wherever this platform keeps it. */
function payloadOf(response: Notifications.NotificationResponse): Record<string, unknown> {
  const request = response.notification.request;
  const trigger = request.trigger as { payload?: Record<string, unknown>; remoteMessage?: { data?: Record<string, unknown> } } | null;
  return { ...(request.content.data ?? {}), ...(trigger?.remoteMessage?.data ?? {}), ...(trigger?.payload ?? {}) };
}

/**
 * Mounted once in the root layout, signed in or not: keeps this phone registered for the signed-in account and opens
 * the screen a tapped notification is about. A tap that opened the app waits here until someone is signed in.
 */
export function PushBridge() {
  const { session } = useSession();
  const userId = session?.user.id;
  const ready = useRootNavigationState()?.key != null;
  const waiting = useRef<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (!pushSupported || !userId) return;
    // The system can hand out a new address at any time, so check in at sign-in and on every return to the app.
    const sync = () => void registerThisDevice().catch(() => {});
    sync();
    const sub = AppState.addEventListener("change", (state) => state === "active" && sync());
    return () => sub.remove();
  }, [userId]);

  useEffect(() => {
    if (!pushSupported) return;
    const take = (response: Notifications.NotificationResponse | null) => {
      if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      waiting.current = payloadOf(response);
      Notifications.clearLastNotificationResponse();
    };
    take(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      take(response);
      open.current();
    });
    return () => sub.remove();
  }, []);

  const open = useRef(() => {});
  open.current = () => {
    if (!ready || !userId || !waiting.current) return;
    const route = pushTarget(waiting.current, userId);
    waiting.current = null;
    if (route) router.push(route as never);
  };
  useEffect(() => {
    open.current();
  }, [ready, userId]);

  return null;
}
