import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { isVotingClosed } from "@/lib/api-schemas/poll";

const Ids = z.array(z.uuid()).max(20);

export const Route = createFileRoute("/api/public/plans/$id/votes")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sendPlanVotes",
        summary:
          "Sends all of the caller's votes on a plan's open poll at once, replacing earlier ones. Empty lists mean \"none of these\" and still count as having voted. A vote never counts as going.",
        input: z.object({
          id: z.uuid(),
          dateIds: Ids.optional(),
          timeIds: Ids.optional(),
          ideaIds: Ids.optional(),
        }),
        // firstVote: true the first time the caller votes on this plan, false when they change their votes.
        output: z.object({ id: z.uuid(), firstVote: z.boolean() }),
        handler: async ({ input, supabase }) => {
          // The database checks who may vote, whether voting is still open and "just one" for ideas.
          const { data, error } = await supabase.rpc("send_poll_votes", {
            _event_id: input.id,
            _date_ids: input.dateIds ?? [],
            _time_ids: input.timeIds ?? [],
            _what_ids: input.ideaIds ?? [],
          });
          if (isVotingClosed(error)) throw apiError(409, "Voting has closed");
          if (error) throw error;
          return { id: input.id, firstVote: data === true };
        },
      }),
    ),
  },
});
