import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { isVotingClosed } from "@/lib/api-schemas/poll";

const Ids = z.array(z.uuid()).max(20);
const DB_KIND = { day: "date", time: "time", idea: "what" } as const;

export const Route = createFileRoute("/api/public/plans/$id/votes")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sendPlanVotes",
        summary:
          "Sends all of the caller's votes on a plan's open poll at once, replacing earlier ones. `answered` names the questions the person answered, \"none of these\" included; a question left out stays open for them. Without `answered`, a question with no picks stays open unless nothing was picked anywhere. A vote never counts as going.",
        input: z.object({
          id: z.uuid(),
          dateIds: Ids.optional(),
          timeIds: Ids.optional(),
          ideaIds: Ids.optional(),
          answered: z.array(z.enum(["day", "time", "idea"])).max(3).optional(),
        }),
        // firstVote: true the first time the caller votes on this plan, false when they change their votes.
        output: z.object({ id: z.uuid(), firstVote: z.boolean() }),
        handler: async ({ input, supabase }) => {
          // The database checks who may vote, whether voting is still open and "just one" for ideas.
          const { data, error } = await supabase.rpc("send_poll_answers", {
            _event_id: input.id,
            _date_ids: input.dateIds ?? [],
            _time_ids: input.timeIds ?? [],
            _what_ids: input.ideaIds ?? [],
            ...(input.answered ? { _answered: input.answered.map((q) => DB_KIND[q]) } : {}),
          });
          if (isVotingClosed(error)) throw apiError(409, "Voting has closed");
          if (error) throw error;
          return { id: input.id, firstVote: data === true };
        },
      }),
    ),
  },
});
