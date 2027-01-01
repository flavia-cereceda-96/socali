import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/plans/$id/set")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setPlanFromPoll",
        summary:
          "The organisers settle a plan's poll in one step: one choice for each question that was voted on. Voting ends, the plan gets its day, time and idea, and everyone who hasn't declined is told once and asked if they're going.",
        input: z.object({
          id: z.uuid(),
          dateOptionId: z.uuid().optional(),
          timeOptionId: z.uuid().optional(),
          ideaId: z.uuid().optional(),
        }),
        // votedCount and invitedCount as they were when the plan was set: how many voted, out of how many people.
        output: z.object({
          id: z.uuid(),
          votedCount: z.number().int(),
          invitedCount: z.number().int(),
        }),
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc("set_plan_from_poll", {
            _event_id: input.id,
            ...(input.dateOptionId ? { _date_option_id: input.dateOptionId } : {}),
            ...(input.timeOptionId ? { _time_option_id: input.timeOptionId } : {}),
            ...(input.ideaId ? { _what_option_id: input.ideaId } : {}),
          });
          if (error) {
            // The database's own refusals: a missing choice, or no open vote.
            if (error.code === "P0001") throw apiError(409, error.message);
            throw error;
          }
          const counts = (data ?? {}) as { voted?: number; people?: number };
          return {
            id: input.id,
            votedCount: counts.voted ?? 0,
            invitedCount: counts.people ?? 0,
          };
        },
      }),
    ),
  },
});
