import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { isInviteToken } from "@/lib/api-schemas/invite";

const GONE = "This invite isn't available";

export const Route = createFileRoute("/api/public/invites/$token/join")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "joinInviteToVote",
        summary:
          "The signed-in caller joins the plan behind an invite link as still to answer, so they can vote on its poll. Someone already on the plan keeps their answer.",
        input: z.object({ token: z.string() }),
        output: z.object({ planId: z.uuid(), joined: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          if (!isInviteToken(input.token)) throw apiError(404, GONE);
          const { data: details, error: detailsError } = await supabase.rpc("get_invite_details", {
            _token: input.token,
          });
          if (detailsError) throw detailsError;
          const info = details?.[0];
          if (!info) throw apiError(404, GONE);
          if (info.inviter_id === userId) return { planId: info.event_id, joined: false };
          const { data: before, error: beforeError } = await supabase
            .from("event_participants")
            .select("status")
            .eq("event_id", info.event_id)
            .eq("user_id", userId)
            .maybeSingle();
          if (beforeError) throw beforeError;
          if (before) return { planId: info.event_id, joined: false };
          // The database function checks the link again and refuses people who blocked each other.
          const { error } = await supabase.rpc("join_event_via_invite", {
            _token: input.token,
            _status: "pending",
          });
          if (error) {
            if (error.code === "P0001") throw apiError(404, GONE);
            throw error;
          }
          return { planId: info.event_id, joined: true };
        },
      }),
    ),
  },
});
