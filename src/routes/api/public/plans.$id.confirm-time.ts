import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/plans/$id/confirm-time")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "confirmPlanTime",
        summary:
          "Settles a plan on one of its proposed times and tells the guests.",
        input: z.object({ id: z.uuid(), optionId: z.uuid() }),
        output: z.object({ id: z.uuid(), time: z.string() }),
        handler: async ({ input, supabase, userId }) => {
          const { data: option, error: optionError } = await supabase
            .from("event_time_options")
            .select("start_time, end_time")
            .eq("id", input.optionId)
            .eq("event_id", input.id)
            .maybeSingle();
          if (optionError) throw optionError;
          if (!option) throw apiError(404, "Time option not found");
          // Row-level security lets only the organisers change a plan.
          const { data, error } = await supabase
            .from("events")
            .update({
              time: option.start_time,
              end_time: option.end_time,
              time_confirmed: true,
            })
            .eq("id", input.id)
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0)
            throw apiError(403, "Only the organisers can confirm the time");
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
                  type: "time_confirmed",
                  event_id: input.id,
                  source_user_id: userId,
                })),
              );
            if (feedError)
              console.error(
                "confirmPlanTime: time not announced",
                feedError.message,
              );
          }
          return { id: input.id, time: option.start_time.slice(0, 5) };
        },
      }),
    ),
  },
});
