import AsyncStorage from "@react-native-async-storage/async-storage";
import PostHog from "posthog-react-native";

import { getAnalyticsConfig } from "./api.gen";
import { isBackendAvailable } from "./lovable-api";

/**
 * Product analytics (PostHog, EU). The only events sent are the ones listed here, with only these properties:
 * no names, emails, usernames, plan titles, places, links, comments or photos ever go in. People are known by
 * their user ID alone. Taps, screens and session replay are not recorded.
 */
type Events = {
  app_opened: undefined;
  signup_completed: undefined;
  plan_created: { plan_number: number; invitee_count: number; is_multi_day: boolean };
  invite_sent: undefined;
  rsvp_submitted: { status: "confirmed" | "declined"; is_first_reply: boolean };
  // A plan's join link went out: through the share sheet, or copied. Nothing about the plan or the link is sent.
  plan_link_shared: undefined;
  // A plan was made with a poll: which questions, how many options in all, and its settings. Never the options themselves.
  poll_created: { has_day: boolean; has_time: boolean; has_idea: boolean; option_count: number; friends_can_add: boolean; has_deadline: boolean };
  // Someone sent their votes: the first time, or a change.
  poll_voted: { is_first_vote: boolean };
  // The organiser set the plan from the votes: how many voted, out of how many people.
  poll_plan_set: { voted_count: number; invited_count: number };
  // Something in Home's "Waiting for you" was dealt with: only which kind of action, never the plan or the person.
  home_action_done: { action: "vote" | "pick_winners" | "going" | "cant_go" | "friend_accepted" | "friend_declined" };
};

const HOST = "https://eu.i.posthog.com";
const TOKEN_KEY = "cali.analytics-token";

/** The project token comes from the server, so it can change without a new build; the last one is kept for offline starts. */
async function loadToken(): Promise<string | null> {
  if (isBackendAvailable()) {
    try {
      const { posthogToken } = await getAnalyticsConfig();
      if (posthogToken) await AsyncStorage.setItem(TOKEN_KEY, posthogToken).catch(() => {});
      else await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
      return posthogToken;
    } catch {
      // Offline or the server is down: fall back to the token kept from an earlier start.
    }
  }
  return AsyncStorage.getItem(TOKEN_KEY).catch(() => null);
}

let client: Promise<PostHog | null> | null = null;

function posthog(): Promise<PostHog | null> {
  client ??= loadToken()
    .then(async (token) => {
      if (!token) return null;
      const ph = new PostHog(token, {
        host: HOST,
        // Only the events above: no app lifecycle events, replay, surveys, flags or error reports.
        captureAppLifecycleEvents: false,
        enableSessionReplay: false,
        disableSurveys: true,
        preloadFeatureFlags: false,
        personProfiles: "identified_only",
        // No location is worked out from the phone's network address.
        disableGeoip: true,
      });
      // Who was signed in last time is read from the phone's storage first.
      await ph.ready();
      return ph;
    })
    .catch(() => null);
  // Without a token this start, the next call asks again.
  void client.then((ready) => {
    if (!ready) client = null;
  });
  return client;
}

// Calls run one after another, so an event sent right after signing in belongs to that person.
let queue: Promise<void> = Promise.resolve();
function run(work: (ph: PostHog) => void | Promise<void>): void {
  queue = queue
    .then(async () => {
      const ph = await posthog();
      if (ph) await work(ph);
    })
    .catch(() => {});
}

/** Ties what follows to this account, by its user ID only. Someone else's earlier use of this phone is cut off first. */
export function identifyUser(userId: string): void {
  run((ph) => {
    if (ph.getDistinctId() === userId) return;
    if (ph.getAnonymousId() !== ph.getDistinctId()) ph.reset();
    ph.identify(userId);
  });
}

/** After logging out: what follows no longer belongs to the account. */
export function resetAnalytics(): void {
  run((ph) => ph.reset());
}

export function track<E extends keyof Events>(event: E, ...properties: Events[E] extends undefined ? [] : [Events[E]]): void {
  run((ph) => ph.capture(event, properties[0]));
}

/** One invite_sent per person invited. */
export function trackInvites(count: number): void {
  for (let i = 0; i < count; i += 1) track("invite_sent");
}

/** After an answer is saved. The organiser's own attendance is not a reply to an invitation, so it is left out. */
export function trackRsvp(saved: { status: string; isFirstReply: boolean | null }): void {
  if (saved.isFirstReply === null) return;
  if (saved.status !== "confirmed" && saved.status !== "declined") return;
  track("rsvp_submitted", { status: saved.status, is_first_reply: saved.isFirstReply });
}
