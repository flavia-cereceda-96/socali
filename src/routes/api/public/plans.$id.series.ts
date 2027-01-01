import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/plans/$id/series")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "stopPlanRepeat",
        summary:
          "Stops a repeating plan from this date on: every later date is removed for everyone, this date and earlier ones stay as plans that no longer repeat. Organiser only.",
        input: z.object({ id: z.uuid() }),
        // How many later dates were removed.
        output: z.object({ removed: z.number().int() }),
        handler: async ({ input, supabase }) => {
          // The database checks that the caller organised the plan.
          const { data, error } = await supabase.rpc("stop_plan_series", { _event_id: input.id });
          if (error) throw error;
          return { removed: typeof data === "number" ? data : 0 };
        },
      }),
    ),
  },
});
