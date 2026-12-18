import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { friendIdsOf } from "@/lib/api-people.server";
import { apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/plans/$id/invites")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "invitePeopleToPlan",
        summary: "Invites more of the caller's friends to a plan they organise.",
        input: z.object({ id: z.uuid(), userIds: z.array(z.uuid()).min(1).max(50) }),
        output: z.object({ invited: z.number().int() }),
        handler: async ({ input, supabase, userId }) => {
          // Only accepted friends who are not on the plan yet, whatever the phone sends.
          const friends = await friendIdsOf(supabase, userId);
          const { data: existing, error: existingError } = await supabase
            .from("event_participants")
            .select("user_id")
            .eq("event_id", input.id);
          if (existingError) throw existingError;
          const already = new Set((existing ?? []).map((p) => p.user_id));
          const invitees = [...new Set(input.userIds)].filter((id) => friends.has(id) && !already.has(id));
          if (invitees.length === 0) return { invited: 0 };
          const { error } = await supabase
            .from("event_participants")
            .insert(invitees.map((id) => ({ event_id: input.id, user_id: id, status: "pending", role: "attendee" })));
          if (error) throw error;
          const { error: feedError } = await supabase
            .from("activity_feed")
            .insert(invitees.map((id) => ({ user_id: id, type: "invitation", event_id: input.id, source_user_id: userId })));
          if (feedError) console.error("invitePeopleToPlan: invitations not announced", feedError.message);
          return { invited: invitees.length };
        },
      }),
    ),
  },
});
