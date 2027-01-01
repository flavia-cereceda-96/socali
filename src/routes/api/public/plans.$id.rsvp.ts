import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { STILL_VOTING, isStillVoting } from "@/lib/api-schemas/poll";
import { isFirstReply } from "@/lib/api-schemas/rsvp";

const Answer = z.enum(["confirmed", "declined"]);

export const Route = createFileRoute("/api/public/plans/$id/rsvp")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "respondToPlan",
        summary: "Records whether the caller is going to a plan.",
        input: z.object({ id: z.uuid(), status: Answer }),
        // isFirstReply: true for a guest's first answer, false for a changed one, null for the organiser's own attendance.
        output: z.object({ id: z.uuid(), status: Answer, isFirstReply: z.boolean().nullable() }),
        handler: async ({ input, supabase, userId }) => {
          const { data: event, error } = await supabase
            .from("events")
            .select("id, created_by, poll_status")
            .eq("id", input.id)
            .maybeSingle();
          if (error) throw error;
          if (!event) throw apiError(404, "Plan not found");

          let firstReply: boolean | null = null;
          if (event.created_by === userId) {
            const { error: updateError } = await supabase
              .from("events")
              .update({ creator_rsvp: input.status })
              .eq("id", input.id);
            if (updateError) throw updateError;
          } else {
            const { data: before, error: beforeError } = await supabase
              .from("event_participants")
              .select("status")
              .eq("event_id", input.id)
              .eq("user_id", userId)
              .maybeSingle();
            if (beforeError) throw beforeError;
            if (!before) throw apiError(404, "Invitation not found");
            // First the group votes, then people say if they're going. "Can't make it at all" is always possible.
            if (event.poll_status === "open" && input.status === "confirmed") throw apiError(409, STILL_VOTING);
            firstReply = isFirstReply(before.status);
            const { data: updated, error: updateError } = await supabase
              .from("event_participants")
              .update({ status: input.status })
              .eq("event_id", input.id)
              .eq("user_id", userId)
              .select("id");
            if (isStillVoting(updateError)) throw apiError(409, STILL_VOTING);
            if (updateError) throw updateError;
            if (!updated || updated.length === 0) throw apiError(404, "Invitation not found");
          }
          return { id: input.id, status: input.status, isFirstReply: firstReply };
        },
      }),
    ),
  },
});
