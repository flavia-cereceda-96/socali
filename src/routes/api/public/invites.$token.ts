import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  Invite,
  inviteAnswerOf,
  isInviteToken,
} from "@/lib/api-schemas/invite";
import { isFirstReply } from "@/lib/api-schemas/rsvp";

const Answer = z.enum(["confirmed", "declined"]);
const GONE = "This invite isn't available";

export const Route = createFileRoute("/api/public/invites/$token")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getInvite",
        summary:
          "What a plan's invite link shows when it opens in the phone app, and whether the caller already answered.",
        // Open on purpose: it returns what the invite web page shows anyone with the link, a count and no guest names.
        public: true,
        // Any text: an old or mistyped link reads as not found.
        input: z.object({ token: z.string() }),
        output: Invite,
        handler: async ({ input, supabase, userId }) => {
          if (!isInviteToken(input.token)) throw apiError(404, GONE);
          const { data, error } = await supabase.rpc("get_invite_details", {
            _token: input.token,
          });
          if (error) throw error;
          const info = data?.[0];
          if (!info) throw apiError(404, GONE);

          let status: string | undefined;
          if (userId && info.inviter_id !== userId) {
            const { data: mine, error: mineError } = await supabase
              .from("event_participants")
              .select("status")
              .eq("event_id", info.event_id)
              .eq("user_id", userId)
              .maybeSingle();
            if (mineError) throw mineError;
            status = mine?.status;
          }
          const dated = !!info.event_date && info.date_confirmed !== false;
          // Whether the group is still voting: then the link leads to the vote, not to "I'm in".
          const { data: polls } = await supabase.rpc("get_invite_polls", {
            _token: input.token,
          });
          const pollStatus = (polls as { status?: string | null } | null)
            ?.status;
          return {
            pollOpen: pollStatus === "open",
            planId: info.event_id,
            title: info.title,
            inviterName:
              info.inviter_display_name?.trim() ||
              (info.inviter_username ? `@${info.inviter_username}` : null),
            date: dated ? info.event_date : null,
            endDate:
              dated &&
              info.event_end_date &&
              info.event_end_date > info.event_date
                ? info.event_end_date
                : null,
            time: dated && info.event_time ? info.event_time.slice(0, 5) : null,
            location: info.location?.trim() || null,
            goingCount: Math.max(0, info.going_count ?? 0),
            myAnswer: inviteAnswerOf(info.inviter_id, userId, status),
          };
        },
      }),
      apiPost({
        name: "answerInvite",
        summary:
          "The signed-in caller joins the plan behind an invite link with their answer. No name is asked: the account is the guest. While the group is still voting, \"confirmed\" joins them as still to answer.",
        input: z.object({ token: z.string(), status: Answer }),
        // isFirstReply: true for a first answer, false for a changed one.
        output: z.object({
          planId: z.uuid(),
          status: Answer,
          isFirstReply: z.boolean(),
        }),
        handler: async ({ input, supabase, userId }) => {
          if (!isInviteToken(input.token)) throw apiError(404, GONE);
          const { data: details, error: detailsError } = await supabase.rpc(
            "get_invite_details",
            {
              _token: input.token,
            },
          );
          if (detailsError) throw detailsError;
          const info = details?.[0];
          if (!info) throw apiError(404, GONE);
          if (info.inviter_id === userId)
            throw apiError(409, "This is your own plan");

          const { data: before, error: beforeError } = await supabase
            .from("event_participants")
            .select("status")
            .eq("event_id", info.event_id)
            .eq("user_id", userId)
            .maybeSingle();
          if (beforeError) throw beforeError;

          // The database function checks the link again and refuses people who blocked each other.
          const { error } = await supabase.rpc("join_event_via_invite", {
            _token: input.token,
            _status: input.status,
          });
          if (error) {
            // P0001 is the function's own refusal (link turned off meanwhile, or a block); it stays neutral.
            if (error.code === "P0001") throw apiError(404, GONE);
            throw error;
          }
          return {
            planId: info.event_id,
            status: input.status,
            isFirstReply: before ? isFirstReply(before.status) : true,
          };
        },
      }),
    ),
  },
});
