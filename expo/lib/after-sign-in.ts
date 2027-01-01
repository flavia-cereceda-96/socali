import { router } from "expo-router";

import { takePendingInvite } from "./invite-link";

/** Where a freshly signed-in person lands: Home, with the invite they were answering opened on top of it. */
export function goHomeAfterSignIn(): void {
  const invite = takePendingInvite();
  if (!invite) {
    router.replace("/home");
    return;
  }
  openOverHome(invite);
}

/** Opens a screen with Home under it and nothing else, so Back always leads somewhere. */
export function openOverHome(route: string): void {
  if (router.canDismiss()) router.dismissAll();
  router.replace("/home");
  router.push(route as never);
}
