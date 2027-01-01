import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/plans/$id/confirm-date")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "confirmPlanDate",
        summary:
          "Settles a plan on one of its proposed dates and tells the guests.",
        input: z.object({ id: z.uuid(), optionId: z.uuid() }),
        output: z.object({ id: z.uuid(), date: z.string() }),
        handler: async ({ input, supabase, userId }) => {
          const { data: option, error: optionError } = await supabase
            .from("event_date_options")
            .select("proposed_date, end_date, start_time, end_time")
            .eq("id", input.optionId)
            .eq("event_id", input.id)
            .maybeSingle();
          if (optionError) throw optionError;
          if (!option) throw apiError(404, "Date option not found");
          const { data, error } = await supabase
            .from("events")
            .update({
              date: option.proposed_date,
              end_date:
                option.end_date && option.end_date > option.proposed_date
                  ? option.end_date
                  : null,
              // An option without a time of its own leaves the plan's time as it is.
              ...(option.start_time
                ? { time: option.start_time, end_time: option.end_time }
                : {}),
              date_confirmed: true,
            })
            .eq("id", input.id)
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0)
            throw apiError(403, "Only the organisers can confirm the date");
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
                  type: "date_confirmed",
                  event_id: input.id,
                  source_user_id: userId,
                })),
              );
            if (feedError)
              console.error(
                "confirmPlanDate: date not announced",
                feedError.message,
              );
          }
          return { id: input.id, date: option.proposed_date };
        },
      }),
    ),
  },
});
