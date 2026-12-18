import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

const Answer = z.enum(["confirmed", "declined"]);

export const Route = createFileRoute("/api/public/plans/$id/rsvp")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "respondToPlan",
        summary: "Records whether the caller is going to a plan.",
        input: z.object({ id: z.uuid(), status: Answer }),
        output: z.object({ id: z.uuid(), status: Answer }),
        handler: async ({ input, supabase, userId }) => {
          const { data: event, error } = await supabase
            .from("events")
            .select("id, created_by")
            .eq("id", input.id)
            .maybeSingle();
          if (error) throw error;
          if (!event) throw apiError(404, "Plan not found");

          if (event.created_by === userId) {
            const { error: updateError } = await supabase
              .from("events")
              .update({ creator_rsvp: input.status })
              .eq("id", input.id);
            if (updateError) throw updateError;
          } else {
            const { data: updated, error: updateError } = await supabase
              .from("event_participants")
              .update({ status: input.status })
              .eq("event_id", input.id)
              .eq("user_id", userId)
              .select("id");
            if (updateError) throw updateError;
            if (!updated || updated.length === 0) throw apiError(404, "Invitation not found");
          }
          return { id: input.id, status: input.status };
        },
      }),
    ),
  },
});
