import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { Person, toPerson, type PersonRow } from "@/lib/api-schemas/person";

const PROFILE_COLUMNS = "user_id, username, display_name, avatar_url";

export const Route = createFileRoute("/api/public/friends")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listFriends",
        summary: "The caller's friends and the friend requests waiting for their answer.",
        output: z.object({
          friends: z.array(Person),
          requests: z.array(z.object({ id: z.uuid(), from: Person })),
        }),
        handler: async ({ supabase, userId }) => {
          const { data: rows, error } = await supabase
            .from("friends")
            .select("id, user_id, friend_id, status, created_at")
            .in("status", ["accepted", "pending"])
            .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
            .order("created_at", { ascending: false })
            .order("id", { ascending: true });
          if (error) throw error;
          const accepted = (rows ?? []).filter((r) => r.status === "accepted");
          const incoming = (rows ?? []).filter((r) => r.status === "pending" && r.friend_id === userId);
          const ids = [
            ...new Set([
              ...accepted.map((r) => (r.user_id === userId ? r.friend_id : r.user_id)),
              ...incoming.map((r) => r.user_id),
            ]),
          ];
          const people = new Map<string, PersonRow>();
          if (ids.length > 0) {
            const { data: profiles, error: profileError } = await supabase
              .from("profiles")
              .select(PROFILE_COLUMNS)
              .in("user_id", ids);
            if (profileError) throw profileError;
            for (const p of profiles ?? []) people.set(p.user_id, p);
          }
          const friends = accepted
            .flatMap((r) => {
              const person = people.get(r.user_id === userId ? r.friend_id : r.user_id);
              return person ? [toPerson(person)] : [];
            })
            .sort((a, b) => a.name.localeCompare(b.name));
          const requests = incoming.flatMap((r) => {
            const person = people.get(r.user_id);
            return person ? [{ id: r.id, from: toPerson(person) }] : [];
          });
          return { friends, requests };
        },
      }),
      apiPost({
        name: "sendFriendRequest",
        summary: "Asks another person to be friends.",
        input: z.object({ userId: z.uuid() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          if (input.userId === userId) throw apiError(400, "You can't add yourself");
          const { data, error } = await supabase
            .from("friends")
            .insert({ user_id: userId, friend_id: input.userId })
            .select("id")
            .single();
          if (error) throw error;
          return { id: data.id };
        },
      }),
    ),
  },
});
