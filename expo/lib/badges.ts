import { useSyncExternalStore } from "react";

// Friend requests waiting for an answer, shown as the Friends tab's badge. Screens set it whenever they load it.
let pendingFriendRequests = 0;
const listeners = new Set<() => void>();

export function setPendingFriendRequests(count: number) {
  if (count === pendingFriendRequests) return;
  pendingFriendRequests = count;
  listeners.forEach((listener) => listener());
}

export function usePendingFriendRequests(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => pendingFriendRequests,
    () => pendingFriendRequests,
  );
}

// Notifications not yet read, shown on Home's bell. Screens set it whenever they load it.
let unreadActivity = 0;

export function setUnreadActivity(count: number) {
  if (count === unreadActivity) return;
  unreadActivity = count;
  listeners.forEach((listener) => listener());
}

export function useUnreadActivity(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => unreadActivity,
    () => unreadActivity,
  );
}
