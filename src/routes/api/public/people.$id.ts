import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { Person, toPerson } from "@/lib/api-schemas/person";

export const Route = createFileRoute("/api/public/people/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPerson",
        summary: "Another person's profile and how the caller is connected to them.",
        input: z.object({ id: z.uuid() }),
        output: z.object({
          person: Person,
          bio: z.string().nullable(),
          inviteTo: z.string().nullable(),
          // "requested": the caller asked and waits; "incoming": they asked and wait for the caller.
          relation: z.enum(["self", "friends", "requested", "incoming", "none"]),
          requestId: z.uuid().nullable(),
        }),
        handler: async ({ input, supabase, userId }) => {
          const [{ data: profile, error }, { data: links, error: linkError }] = await Promise.all([
            supabase
              .from("profiles")
              .select("user_id, username, display_name, avatar_url, bio, invite_to")
              .eq("user_id", input.id)
              .maybeSingle(),
            supabase
              .from("friends")
              .select("id, status, user_id")
              .in("status", ["accepted", "pending"])
              .or(
                `and(user_id.eq.${userId},friend_id.eq.${input.id}),and(user_id.eq.${input.id},friend_id.eq.${userId})`,
              ),
          ]);
          if (error) throw error;
          if (!profile) throw apiError(404, "Person not found");
          if (linkError) throw linkError;
          const rows = links ?? [];
          const incoming = rows.find((r) => r.status === "pending" && r.user_id === input.id);
          const relation =
            input.id === userId
              ? ("self" as const)
              : rows.some((r) => r.status === "accepted")
                ? ("friends" as const)
                : incoming
                  ? ("incoming" as const)
                  : rows.some((r) => r.status === "pending")
                    ? ("requested" as const)
                    : ("none" as const);
          return {
            person: toPerson(profile),
            bio: profile.bio,
            inviteTo: profile.invite_to,
            relation,
            requestId: relation === "incoming" && incoming ? incoming.id : null,
          };
        },
      }),
      apiDelete({
        name: "removeFriend",
        summary: "Ends the friendship with a person, or withdraws a request the caller sent them.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          const { error } = await supabase
            .from("friends")
            .delete()
            .or(
              `and(user_id.eq.${userId},friend_id.eq.${input.id}),and(user_id.eq.${input.id},friend_id.eq.${userId})`,
            );
          if (error) throw error;
          return { id: input.id };
        },
      }),
    ),
  },
});
