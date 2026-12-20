import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/plans/$id/nudges")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "nudgePlanGuests",
        summary: "Asks guests who have not answered a plan to reply; leave userIds out to ask all of them.",
        input: z.object({ id: z.uuid(), userIds: z.array(z.uuid()).min(1).max(100).optional() }),
        // The guests who were asked just now; someone asked within the last hour is left out.
        output: z.object({ nudged: z.array(z.uuid()) }),
        handler: async ({ input, supabase }) => {
          // The database decides who may nudge and who can be nudged, whatever the phone sends.
          const { data, error } = await supabase.rpc("nudge_plan_guests", {
            _event_id: input.id,
            ...(input.userIds ? { _user_ids: input.userIds } : {}),
          });
          if (error) throw error;
          return { nudged: (data ?? []).map((row) => row.nudged_user_id) };
        },
      }),
    ),
  },
});
