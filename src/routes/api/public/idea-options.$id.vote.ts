import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { isVotingClosed } from "@/lib/api-schemas/poll";

// The database refuses a vote once the deadline day has passed.
const refused = (error: { code?: string; message?: string }) =>
  isVotingClosed(error) ? apiError(409, "Voting has closed") : error;

const Vote = z.enum(["yes", "no"]).nullable();

export const Route = createFileRoute("/api/public/idea-options/$id/vote")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "voteOnPlanIdea",
        summary:
          "Sets or clears the caller's vote on one idea for what to do on a plan. On a plan where each person picks one idea, a yes takes away their yes for the other ideas.",
        input: z.object({ id: z.uuid(), vote: Vote }),
        output: z.object({ id: z.uuid(), vote: Vote }),
        handler: async ({ input, supabase, userId }) => {
          const { data: existing, error: findError } = await supabase
            .from("event_what_votes")
            .select("id")
            .eq("what_option_id", input.id)
            .eq("user_id", userId)
            .maybeSingle();
          if (findError) throw findError;
          if (input.vote === null) {
            if (existing) {
              const { error } = await supabase
                .from("event_what_votes")
                .delete()
                .eq("id", existing.id);
              if (error) throw refused(error);
            }
          } else if (existing) {
            const { error } = await supabase
              .from("event_what_votes")
              .update({ vote: input.vote })
              .eq("id", existing.id);
            if (error) throw refused(error);
          } else {
            const { error } = await supabase
              .from("event_what_votes")
              .insert({
                what_option_id: input.id,
                user_id: userId,
                vote: input.vote,
              });
            if (error) throw refused(error);
          }
          return { id: input.id, vote: input.vote };
        },
      }),
    ),
  },
});
