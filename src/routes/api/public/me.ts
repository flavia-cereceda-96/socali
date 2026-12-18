import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { Person, toPerson } from "@/lib/api-schemas/person";

export const Route = createFileRoute("/api/public/me")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMe",
        summary: "The caller's own profile and what is waiting for them.",
        output: z.object({
          me: Person,
          bio: z.string().nullable(),
          weekStartsOnSunday: z.boolean(),
          friendCount: z.number().int(),
          pendingFriendRequests: z.number().int(),
        }),
        handler: async ({ supabase, userId }) => {
          const { data: profile, error } = await supabase
            .from("profiles")
            .select("user_id, username, display_name, avatar_url, bio, week_starts_on")
            .eq("user_id", userId)
            .maybeSingle();
          if (error) throw error;
          if (!profile) throw apiError(404, "Profile not found");
          const { count: friendCount, error: friendError } = await supabase
            .from("friends")
            .select("id", { count: "exact", head: true })
            .eq("status", "accepted")
            .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
          if (friendError) throw friendError;
          const { count: pending, error: pendingError } = await supabase
            .from("friends")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending")
            .eq("friend_id", userId);
          if (pendingError) throw pendingError;
          return {
            me: toPerson(profile),
            bio: profile.bio,
            weekStartsOnSunday: profile.week_starts_on === "sunday",
            friendCount: friendCount ?? 0,
            pendingFriendRequests: pending ?? 0,
          };
        },
      }),
    ),
  },
});
