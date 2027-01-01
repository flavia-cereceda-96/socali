import type { SupabaseClient } from "@supabase/supabase-js";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { apiDelete, apiError, apiGet, apiHandlers, apiPatch } from "@/lib/api-route";
import { CountryCode } from "@/lib/api-schemas/holidays";
import { Person, toPerson, type PersonRow } from "@/lib/api-schemas/person";

const Me = z.object({
  me: Person,
  displayName: z.string().nullable(),
  email: z.string(),
  bio: z.string().nullable(),
  inviteTo: z.string().nullable(),
  weekStartsOnSunday: z.boolean(),
  emailNotifications: z.boolean(),
  pushNotifications: z.boolean(),
  /** Two-letter code of the language the person chose; text, so a language added later reaches older builds. */
  language: z.string(),
  /** The time zone reminders are timed in, such as "America/New_York". */
  timeZone: z.string(),
  /** The two-letter country whose public holidays the person sees on their calendar; null shows none. */
  holidayCountry: z.string().nullable(),
  friendCount: z.number().int(),
  /** Friend requests the caller sent that are still waiting, and plans they made: the getting-started steps read both. */
  sentFriendRequests: z.number().int(),
  plansMade: z.number().int(),
  pendingFriendRequests: z.number().int(),
  unreadActivity: z.number().int(),
  /** The newest friend requests waiting for the caller's answer, for Home; `pendingFriendRequests` counts them all. */
  friendRequests: z.array(z.object({ id: z.uuid(), from: Person })).optional(),
});

const REQUESTS_SHOWN = 20;

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

async function loadMe(supabase: SupabaseClient<Database>, userId: string): Promise<z.input<typeof Me>> {
  // One round trip's wait for all four, not four: Home and Calendar both open with this.
  const [profileRead, friendRead, pendingRead, unreadRead, sentRead, madeRead, requestRead] = await Promise.all([
    supabase
      .from("profiles")
      .select("user_id, username, display_name, avatar_url, bio, invite_to, email, email_notifications, push_notifications, week_starts_on, preferred_language, notification_timezone, holiday_country")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("friends")
      .select("id", { count: "exact", head: true })
      .eq("status", "accepted")
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`),
    supabase.from("friends").select("id", { count: "exact", head: true }).eq("status", "pending").eq("friend_id", userId),
    supabase
      .from("activity_feed")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("is_read", false),
    supabase.from("friends").select("id", { count: "exact", head: true }).eq("status", "pending").eq("user_id", userId),
    supabase.from("events").select("id", { count: "exact", head: true }).eq("created_by", userId),
    supabase
      .from("friends")
      .select("id, user_id")
      .eq("status", "pending")
      .eq("friend_id", userId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .limit(REQUESTS_SHOWN),
  ]);
  const profile = profileRead.data;
  if (profileRead.error) throw profileRead.error;
  if (!profile) throw apiError(404, "Profile not found");
  if (friendRead.error) throw friendRead.error;
  if (pendingRead.error) throw pendingRead.error;
  if (unreadRead.error) throw unreadRead.error;
  if (sentRead.error) throw sentRead.error;
  if (madeRead.error) throw madeRead.error;
  if (requestRead.error) throw requestRead.error;
  const askers = new Map<string, PersonRow>();
  if ((requestRead.data ?? []).length > 0) {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("user_id, username, display_name, avatar_url")
      .in("user_id", (requestRead.data ?? []).map((r) => r.user_id));
    if (error) throw error;
    for (const p of profiles ?? []) askers.set(p.user_id, p);
  }
  const friendCount = friendRead.count;
  const pending = pendingRead.count;
  const unread = unreadRead.count;
  return {
    me: toPerson(profile),
    displayName: profile.display_name,
    email: profile.email,
    bio: profile.bio,
    inviteTo: profile.invite_to,
    weekStartsOnSunday: profile.week_starts_on === "sunday",
    emailNotifications: profile.email_notifications ?? false,
    pushNotifications: profile.push_notifications === true,
    language: profile.preferred_language,
    timeZone: profile.notification_timezone,
    holidayCountry: profile.holiday_country,
    friendCount: friendCount ?? 0,
    sentFriendRequests: sentRead.count ?? 0,
    plansMade: madeRead.count ?? 0,
    pendingFriendRequests: pending ?? 0,
    unreadActivity: unread ?? 0,
    friendRequests: (requestRead.data ?? []).flatMap((r) => {
      const person = askers.get(r.user_id);
      return person ? [{ id: r.id, from: toPerson(person) }] : [];
    }),
  };
}

export const Route = createFileRoute("/api/public/me")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMe",
        summary: "The caller's own profile and what is waiting for them.",
        output: Me,
        handler: ({ supabase, userId }) => loadMe(supabase, userId),
      }),
      apiPatch({
        name: "updateMe",
        summary: "Changes the caller's profile and preferences; fields left out stay as they are.",
        input: z.object({
          displayName: z.string().trim().max(40).nullable().optional(),
          username: z
            .string()
            .trim()
            .toLowerCase()
            .min(2)
            .max(30)
            .regex(/^[a-z0-9_-]+$/)
            .optional(),
          bio: z.string().trim().max(200).nullable().optional(),
          inviteTo: z.string().trim().max(200).nullable().optional(),
          weekStartsOnSunday: z.boolean().optional(),
          emailNotifications: z.boolean().optional(),
          pushNotifications: z.boolean().optional(),
          language: z.enum(["en", "es", "fr", "nl", "de"]).optional(),
          // The phone's own time zone, so 9:00 AM reminders arrive at 9:00 AM where the person is.
          timeZone: z.string().max(64).refine(isTimeZone, "Unknown time zone").optional(),
          // Where the person lives, for public holidays on their calendar; null turns them off.
          holidayCountry: CountryCode.nullable().optional(),
        }),
        output: Me,
        handler: async ({ input, supabase, userId }) => {
          const changes = {
            ...(input.displayName !== undefined ? { display_name: input.displayName || null } : {}),
            ...(input.username !== undefined ? { username: input.username } : {}),
            ...(input.bio !== undefined ? { bio: input.bio || null } : {}),
            ...(input.inviteTo !== undefined ? { invite_to: input.inviteTo || null } : {}),
            ...(input.weekStartsOnSunday !== undefined
              ? { week_starts_on: input.weekStartsOnSunday ? "sunday" : "monday" }
              : {}),
            ...(input.emailNotifications !== undefined ? { email_notifications: input.emailNotifications } : {}),
            ...(input.pushNotifications !== undefined ? { push_notifications: input.pushNotifications } : {}),
            ...(input.language !== undefined ? { preferred_language: input.language } : {}),
            ...(input.timeZone !== undefined ? { notification_timezone: input.timeZone } : {}),
            ...(input.holidayCountry !== undefined ? { holiday_country: input.holidayCountry } : {}),
          };
          if (Object.keys(changes).length > 0) {
            const { error } = await supabase.from("profiles").update(changes).eq("user_id", userId);
            if (error) throw error;
          }
          return loadMe(supabase, userId);
        },
      }),
      apiDelete({
        name: "deleteMyAccount",
        summary: "Permanently deletes the caller's account, plans, groups and photos.",
        input: z.object({ confirmation: z.literal("DELETE") }),
        output: z.object({ deleted: z.literal(true) }),
        handler: async ({ userId }) => {
          const { purgeAccount } = await import("@/lib/deleteAccount.server");
          try {
            await purgeAccount(userId);
          } catch (cause) {
            console.error("deleteMyAccount failed", cause instanceof Error ? cause.message : cause);
            throw apiError(500, "Your account could not be deleted");
          }
          return { deleted: true as const };
        },
      }),
    ),
  },
});
