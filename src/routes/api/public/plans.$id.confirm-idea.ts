import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/plans/$id/confirm-idea")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "confirmPlanIdea",
        summary:
          "Settles what a plan will be on one of its ideas and tells the guests.",
        input: z.object({ id: z.uuid(), optionId: z.uuid() }),
        output: z.object({ id: z.uuid(), optionId: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          const { data: option, error: optionError } = await supabase
            .from("event_what_options")
            .select("id")
            .eq("id", input.optionId)
            .eq("event_id", input.id)
            .maybeSingle();
          if (optionError) throw optionError;
          if (!option) throw apiError(404, "Idea not found");
          // Row-level security lets only the organisers change a plan.
          const { data, error } = await supabase
            .from("events")
            .update({ confirmed_what_option_id: option.id })
            .eq("id", input.id)
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0)
            throw apiError(403, "Only the organisers can choose what to do");
          const { data: participants } = await supabase
            .from("event_participants")
            .select("user_id")
            .eq("event_id", input.id);
          const others = (participants ?? [])
            .map((p) => p.user_id)
            .filter((id) => id !== userId);
          if (others.length > 0) {
            const { error: feedError } = await supabase
              .from("activity_feed")
              .insert(
                others.map((id) => ({
                  user_id: id,
                  type: "what_confirmed",
                  event_id: input.id,
                  source_user_id: userId,
                })),
              );
            if (feedError)
              console.error(
                "confirmPlanIdea: choice not announced",
                feedError.message,
              );
          }
          return { id: input.id, optionId: option.id };
        },
      }),
    ),
  },
});
