import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { buildPlans } from "@/lib/api-plans.server";
import { LinkLabel, LinkUrl } from "@/lib/api-schemas/link";
import { toPerson } from "@/lib/api-schemas/person";
import {
  EVENT_COLUMNS,
  Plan,
  toPlan,
  type EventRow,
} from "@/lib/api-schemas/plan";
import { PollInput, hasPoll, pollProblem } from "@/lib/api-schemas/poll";

const MAX_PLANS = 100;

export const Route = createFileRoute("/api/public/plans")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listPlans",
        summary:
          "Plans the caller made or is invited to, soonest first; declined invitations are left out.",
        input: z.object({
          from: z.iso.date().optional(),
          to: z.iso.date().optional(),
        }),
        output: z.object({ plans: z.array(Plan) }),
        handler: async ({ input, supabase, userId }) => {
          // Row-level security already limits events to the caller's own and invited ones.
          let query = supabase.from("events").select(EVENT_COLUMNS);
          if (input.to) {
            query = query.lte("date", input.to);
            if (input.from)
              query = query.or(
                `date.gte.${input.from},end_date.gte.${input.from}`,
              );
          } else if (input.from) {
            query = query.or(
              `date.gte.${input.from},end_date.gte.${input.from},date.is.null`,
            );
          }
          const { data: events, error } = await query
            .order("date", { ascending: true, nullsFirst: false })
            .order("id", { ascending: true })
            .limit(MAX_PLANS);
          if (error) throw error;
          return {
            plans: await buildPlans(
              supabase,
              userId,
              (events ?? []) as EventRow[],
            ),
          };
        },
      }),
      apiPost({
        name: "createPlan",
        summary:
          "Creates a plan and invites the chosen friends. The day is set, or put to a vote with `poll.dates`; the time and what to do can be put to a vote too.",
        input: z.object({
          title: z.string().trim().min(1).max(120),
          emoji: z.string().trim().min(1).max(16).optional(),
          // Left out only when the day is put to a vote with `poll.dates`.
          date: z.iso.date().optional(),
          time: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
            .optional(),
          // When the plan ends, on a plan with a start time.
          endTime: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
            .optional(),
          // What the guests vote on: the day, the time, what to do, or any mix of them.
          poll: PollInput.optional(),
          location: z.string().trim().max(200).optional(),
          // The last day of a plan that runs over several days; left out for a plan on one day.
          endDate: z.iso.date().optional(),
          // A page for the plan, such as where to buy tickets, and the words shown for it.
          linkUrl: LinkUrl.optional(),
          linkLabel: LinkLabel.optional(),
          // Where the place is on the map, when it was picked from the place search.
          latitude: z.number().min(-90).max(90).optional(),
          longitude: z.number().min(-180).max(180).optional(),
          inviteUserIds: z.array(z.uuid()).max(50).optional(),
        }),
        // planNumber counts the caller's own plans, this one included; invitedCount is how many people were invited.
        output: Plan.extend({
          planNumber: z.number().int(),
          invitedCount: z.number().int(),
        }),
        handler: async ({ input, supabase, userId }) => {
          const poll = input.poll ?? {};
          // The earliest day it can be anywhere right now, so a deadline of "today" is never refused by the clock.
          const today = new Date(Date.now() - 12 * 3_600_000)
            .toISOString()
            .slice(0, 10);
          const problem = pollProblem(poll, today);
          if (problem) throw apiError(400, problem);
          const day = poll.dates ? null : (input.date ?? null);
          if (!poll.dates && !day)
            throw apiError(400, "Choose a day, or put the day to a vote");
          if (day && input.endDate && input.endDate < day)
            throw apiError(400, "The last day is before the first day");
          const time = poll.times ? null : (input.time ?? null);
          const located =
            input.location &&
            input.latitude !== undefined &&
            input.longitude !== undefined;
          // Only accepted friends can be invited, whatever the phone sends.
          const wanted = [...new Set(input.inviteUserIds ?? [])].filter(
            (id) => id !== userId,
          );
          let invitees: string[] = [];
          if (wanted.length > 0) {
            const { data: friendRows, error: friendError } = await supabase
              .from("friends")
              .select("user_id, friend_id")
              .eq("status", "accepted")
              .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
            if (friendError) throw friendError;
            const friendIds = new Set(
              (friendRows ?? []).map((f) =>
                f.user_id === userId ? f.friend_id : f.user_id,
              ),
            );
            invitees = wanted.filter((id) => friendIds.has(id));
          }

          const { data: event, error } = await supabase
            .from("events")
            .insert({
              title: input.title,
              ...(input.emoji ? { emoji: input.emoji } : {}),
              date: day,
              time,
              end_time: time && input.endTime ? input.endTime : null,
              location: input.location || null,
              end_date:
                day && input.endDate && input.endDate > day
                  ? input.endDate
                  : null,
              link_url: input.linkUrl ?? null,
              link_label: input.linkUrl ? input.linkLabel || null : null,
              latitude: located ? (input.latitude ?? null) : null,
              longitude: located ? (input.longitude ?? null) : null,
              date_confirmed: !poll.dates,
              time_confirmed: !poll.times,
              what_multi_choice: !poll.ideasPickOne,
              poll_deadline: poll.deadline ?? null,
              // While the poll is open the group votes and nobody can answer "going" yet.
              poll_status: hasPoll(poll) ? "open" : null,
              guests_can_add_options: hasPoll(poll) && !!poll.guestsCanAdd,
              poll_remind_day_before: poll.remindDayBefore ?? true,
              poll_remind_closing_day: poll.remindClosingDay ?? true,
              created_by: userId,
            })
            .select(EVENT_COLUMNS)
            .single();
          if (error) throw error;
          const row = event as EventRow;

          // The choices go in before anyone is invited, so the invitation never opens on an empty poll.
          // The organiser's own vote names options by their place in the lists sent; the saved options are matched
          // back by what they say, never by the order the database returns them in.
          const mine = poll.myVotes;
          const ticked = (places: number[] | undefined, at: number) =>
            (places ?? []).includes(at);
          const myDateIds: string[] = [];
          const myTimeIds: string[] = [];
          const myIdeaIds: string[] = [];
          if (poll.dates) {
            const options = poll.dates.map((o) => ({
              event_id: row.id,
              proposed_date: o.date,
              end_date: o.endDate && o.endDate > o.date ? o.endDate : null,
              suggested_by: userId,
            }));
            const { data: saved, error: optionError } = await supabase
              .from("event_date_options")
              .insert(options)
              .select("id, proposed_date, end_date");
            if (optionError) throw optionError;
            options.forEach((o, at) => {
              const match = (saved ?? []).find(
                (s) =>
                  s.proposed_date === o.proposed_date &&
                  (s.end_date ?? null) === o.end_date,
              );
              if (match && ticked(mine?.dates, at)) myDateIds.push(match.id);
            });
          }
          if (poll.times) {
            const options = poll.times.map((o) => ({
              event_id: row.id,
              start_time: o.time,
              end_time: o.endTime ?? null,
              suggested_by: userId,
            }));
            const { data: saved, error: optionError } = await supabase
              .from("event_time_options")
              .insert(options)
              .select("id, start_time, end_time");
            if (optionError) throw optionError;
            options.forEach((o, at) => {
              const match = (saved ?? []).find(
                (s) =>
                  s.start_time.slice(0, 5) === o.start_time &&
                  (s.end_time ? s.end_time.slice(0, 5) : null) === o.end_time,
              );
              if (match && ticked(mine?.times, at)) myTimeIds.push(match.id);
            });
          }
          if (poll.ideas) {
            // Ideas show oldest first, so each gets its own moment, in the order they were typed.
            const started = Date.now();
            const { data: saved, error: optionError } = await supabase
              .from("event_what_options")
              .insert(
                poll.ideas.map((title, i) => ({
                  event_id: row.id,
                  title,
                  suggested_by: userId,
                  created_at: new Date(started + i).toISOString(),
                })),
              )
              .select("id, title");
            if (optionError) throw optionError;
            poll.ideas.forEach((title, at) => {
              const match = (saved ?? []).find((s) => s.title === title);
              if (match && ticked(mine?.ideas, at)) myIdeaIds.push(match.id);
            });
          }

          // The organiser votes first: the poll opens with their vote already in. A vote that fails to save leaves
          // the plan made; Home then asks them to vote like anyone else.
          let iVoted = false;
          if (hasPoll(poll) && mine) {
            const { error: voteError } = await supabase.rpc("send_poll_votes", {
              _event_id: row.id,
              _date_ids: myDateIds,
              _time_ids: myTimeIds,
              _what_ids: myIdeaIds,
            });
            if (voteError)
              console.error(
                "createPlan: the organiser's vote was not saved",
                voteError.message,
              );
            else iVoted = true;
          }

          if (invitees.length > 0) {
            const { error: inviteError } = await supabase
              .from("event_participants")
              .insert(
                invitees.map((id) => ({
                  event_id: row.id,
                  user_id: id,
                  status: "pending",
                  role: "attendee",
                })),
              );
            if (inviteError) throw inviteError;
            // The invitation in each friend's activity, which also drives their notifications.
            const { error: feedError } = await supabase
              .from("activity_feed")
              .insert(
                invitees.map((id) => ({
                  user_id: id,
                  // With anything put to a vote, the invitation asks for a vote.
                  type: hasPoll(poll) ? "date_poll_invite" : "invitation",
                  event_id: row.id,
                  source_user_id: userId,
                })),
              );
            if (feedError)
              console.error(
                "createPlan: invitations not announced",
                feedError.message,
              );
          }

          const { data: me } = await supabase
            .from("profiles")
            .select("user_id, username, display_name, avatar_url")
            .eq("user_id", userId)
            .maybeSingle();
          const { count, error: countError } = await supabase
            .from("events")
            .select("id", { count: "exact", head: true })
            .eq("created_by", userId);
          if (countError)
            console.error("createPlan: plans not counted", countError.message);
          return {
            ...toPlan(
              row,
              userId,
              undefined,
              me && row.creator_rsvp === "confirmed" ? [toPerson(me)] : [],
              iVoted,
            ),
            planNumber: Math.max(count ?? 1, 1),
            invitedCount: invitees.length,
          };
        },
      }),
    ),
  },
});
