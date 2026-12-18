import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Person, toPerson } from "@/lib/api-schemas/person";

export const Route = createFileRoute("/api/public/people")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "searchPeople",
        summary: "People matching a username who are not yet the caller's friends and have no open request.",
        input: z.object({ query: z.string().trim().min(1).max(100) }),
        output: z.object({ people: z.array(Person) }),
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase.rpc("search_profiles", { _query: input.query });
          if (error) throw error;
          const { data: relations, error: relationError } = await supabase
            .from("friends")
            .select("user_id, friend_id")
            .in("status", ["accepted", "pending"])
            .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
          if (relationError) throw relationError;
          const known = new Set((relations ?? []).map((r) => (r.user_id === userId ? r.friend_id : r.user_id)));
          const lower = input.query.toLowerCase();
          const rank = (username: string) => {
            const u = username.toLowerCase();
            return u === lower ? 0 : u.startsWith(lower) ? 1 : 2;
          };
          const people = (data ?? [])
            .filter((p) => !known.has(p.user_id))
            .map(toPerson)
            .sort((a, b) => rank(a.username) - rank(b.username))
            .slice(0, 10);
          return { people };
        },
      }),
    ),
  },
});
