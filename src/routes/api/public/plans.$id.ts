import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { loadPeople, unknownPerson } from "@/lib/api-people.server";
import {
  apiDelete,
  apiError,
  apiGet,
  apiHandlers,
  apiPatch,
} from "@/lib/api-route";
import { LinkLabel, LinkUrl } from "@/lib/api-schemas/link";
import { Person } from "@/lib/api-schemas/person";
import {
  Plan,
  RsvpStatus,
  toPlan,
  type EventRow,
} from "@/lib/api-schemas/plan";

const Vote = z.enum(["yes", "no"]);
const vote = (value: string | undefined): z.infer<typeof Vote> | null =>
  value === "yes" || value === "no" ? value : null;
const rsvp = (value: string): z.infer<typeof RsvpStatus> =>
  value === "confirmed" || value === "declined" ? value : "pending";
const hhmm = (value: string | null) => (value ? value.slice(0, 5) : null);

const PlanDetail = z.object({
  plan: Plan,
  notes: z.string().nullable(),
  linkUrl: z.string().nullable(),
  // The words the organiser chose for the link; null shows the address itself.
  linkLabel: z.string().nullable(),
  // Where the place is on the map, when it was picked from the place search.
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  organiser: Person,
  // The organiser and co-organisers can edit the plan and invite people.
  canManage: z.boolean(),
  guests: z.array(
    z.object({
      person: Person,
      status: RsvpStatus,
      role: z.enum(["organiser", "co-organiser", "guest"]),
      // Asked to reply within the last hour, so not to be asked again yet. Organisers only.
      nudged: z.boolean().optional(),
    }),
  ),
  // People who answered the plan's link with a name only, without an account.
  outsideGuests: z
    .array(z.object({ id: z.uuid(), name: z.string(), going: z.boolean() }))
    .optional(),
  dateOptions: z.array(
    z.object({
      id: z.uuid(),
      date: z.string(),
      // The last day of an option over several days, such as a trip.
      endDate: z.string().nullable().optional(),
      startTime: z.string().nullable(),
      endTime: z.string().nullable(),
      yesCount: z.number().int(),
      myVote: Vote.nullable(),
    }),
  ),
  // The times put to a vote, while the time is still open.
  timeOptions: z
    .array(
      z.object({
        id: z.uuid(),
        startTime: z.string(),
        endTime: z.string().nullable(),
        yesCount: z.number().int(),
        myVote: Vote.nullable(),
      }),
    )
    .optional(),
  // deadline: the last day to vote, as 2027-03-13. closed: that day has passed. ideasPickOne: one idea per person.
  poll: z
    .object({
      deadline: z.string().nullable(),
      closed: z.boolean(),
      ideasPickOne: z.boolean(),
    })
    .optional(),
  ideas: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      link: z.string().nullable(),
      yesCount: z.number().int(),
      myVote: Vote.nullable(),
      chosen: z.boolean(),
    }),
  ),
});

export const Route = createFileRoute("/api/public/plans/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPlan",
        summary: "One plan with its guests, date poll and idea poll.",
        input: z.object({ id: z.uuid() }),
        output: PlanDetail,
        handler: async ({ input, supabase, userId }) => {
          // The reads that need only the plan's id go out together; each round trip to the database costs about
          // the same, so one after another they made the plan slow to open.
          const [eventRead, participantRead, optionRead, whatRead, timeRead] =
            await Promise.all([
              supabase
                .from("events")
                .select(
                  "id, title, emoji, date, end_date, time, end_time, location, date_confirmed, created_by, creator_rsvp, notes, link_url, link_label, latitude, longitude, confirmed_what_option_id, time_confirmed, what_multi_choice, poll_deadline",
                )
                .eq("id", input.id)
                .maybeSingle(),
              supabase
                .from("event_participants")
                .select("user_id, status, role")
                .eq("event_id", input.id),
              supabase
                .from("event_date_options")
                .select("id, proposed_date, end_date, start_time, end_time")
                .eq("event_id", input.id)
                .order("proposed_date", { ascending: true })
                .order("id", { ascending: true }),
              supabase
                .from("event_what_options")
                .select("id, title, link")
                .eq("event_id", input.id)
                .order("created_at", { ascending: true })
                .order("id", { ascending: true }),
              supabase
                .from("event_time_options")
                .select("id, start_time, end_time")
                .eq("event_id", input.id)
                .order("start_time", { ascending: true })
                .order("id", { ascending: true }),
            ]);
          const event = eventRead.data;
          if (eventRead.error) throw eventRead.error;
          if (!event) throw apiError(404, "Plan not found");
          if (participantRead.error) throw participantRead.error;
          if (whatRead.error) throw whatRead.error;
          // The date poll only shows while the day is still open.
          if (!event.date_confirmed && optionRead.error) throw optionRead.error;
          const parts = participantRead.data ?? [];
          const options = event.date_confirmed ? [] : (optionRead.data ?? []);
          const whatOptions = whatRead.data ?? [];
          const optionIds = options.map((o) => o.id);
          const whatIds = whatOptions.map((o) => o.id);
          // The time poll only shows while the time is still open.
          if (!event.time_confirmed && timeRead.error) throw timeRead.error;
          const timeChoices = event.time_confirmed ? [] : (timeRead.data ?? []);
          const timeIds = timeChoices.map((o) => o.id);

          const [
            people,
            voteRead,
            whatVoteRead,
            nudgeRead,
            outsideRead,
            timeVoteRead,
            linkVoteRead,
            closedRead,
          ] = await Promise.all([
            loadPeople(supabase, [
              event.created_by,
              ...parts.map((p) => p.user_id),
            ]),
            optionIds.length
              ? supabase
                  .from("event_date_votes")
                  .select("date_option_id, user_id, vote")
                  .in("date_option_id", optionIds)
              : { data: [], error: null },
            whatIds.length
              ? supabase
                  .from("event_what_votes")
                  .select("what_option_id, user_id, vote")
                  .in("what_option_id", whatIds)
              : { data: [], error: null },
            supabase.rpc("recently_nudged_guests", { _event_id: input.id }),
            supabase.rpc("plan_link_guests", { _event_id: input.id }),
            timeIds.length
              ? supabase
                  .from("event_time_votes")
                  .select("time_option_id, user_id, vote")
                  .in("time_option_id", timeIds)
              : { data: [], error: null },
            supabase.rpc("plan_link_guest_votes", { _event_id: input.id }),
            supabase.rpc("plan_polls_closed", { _event_id: input.id }),
          ]);
          if (timeVoteRead.error) throw timeVoteRead.error;
          if (closedRead.error) throw closedRead.error;
          const timeVotes = timeVoteRead.data ?? [];
          // Votes from people who answered the link by name count with everyone else's. Not knowing them must not
          // keep the plan from opening.
          const linkVotes = new Map(
            (linkVoteRead.data ?? []).map((v) => [
              `${v.kind}:${v.option_id}`,
              v.votes,
            ]),
          );
          const byLink = (kind: string, optionId: string) =>
            linkVotes.get(`${kind}:${optionId}`) ?? 0;
          // Not knowing who was nudged must not keep the plan from opening.
          const nudged = new Set(
            (nudgeRead.data ?? []).map((row) => row.nudged_user_id),
          );
          if (voteRead.error) throw voteRead.error;
          if (whatVoteRead.error) throw whatVoteRead.error;
          const votes = voteRead.data ?? [];
          const whatVotes = whatVoteRead.data ?? [];

          const mine = parts.find((p) => p.user_id === userId);
          const isMine = event.created_by === userId;
          const canManage = isMine || mine?.role === "co-admin";
          const organiser =
            people.get(event.created_by) ?? unknownPerson(event.created_by);

          const guests = [
            {
              person: organiser,
              status: rsvp(event.creator_rsvp),
              role: "organiser" as const,
            },
            ...parts.flatMap((p) => {
              const person = people.get(p.user_id);
              if (!person || p.user_id === event.created_by) return [];
              // Guests see who is going; who was invited and who declined is for the organisers.
              if (
                !canManage &&
                p.user_id !== userId &&
                p.status !== "confirmed"
              )
                return [];
              return [
                {
                  person,
                  status: rsvp(p.status),
                  role:
                    p.role === "co-admin"
                      ? ("co-organiser" as const)
                      : ("guest" as const),
                  ...(canManage ? { nudged: nudged.has(p.user_id) } : {}),
                },
              ];
            }),
          ];
          // Not knowing the outside guests must not keep the plan from opening. Like other guests, people who
          // aren't organising see who is going; who declined is for the organisers.
          const outsideGuests = (outsideRead.data ?? [])
            .filter((g) => canManage || g.status === "confirmed")
            .map((g) => ({
              id: g.id,
              name: g.name,
              going: g.status === "confirmed",
            }));
          const going = guests
            .filter((g) => g.status === "confirmed")
            .map((g) => g.person);

          const dateOptions: z.input<typeof PlanDetail>["dateOptions"] =
            options.map((o) => {
              const cast = votes.filter((v) => v.date_option_id === o.id);
              return {
                id: o.id,
                date: o.proposed_date,
                endDate:
                  o.end_date && o.end_date > o.proposed_date
                    ? o.end_date
                    : null,
                startTime: hhmm(o.start_time),
                endTime: hhmm(o.end_time),
                yesCount:
                  cast.filter((v) => v.vote === "yes").length +
                  byLink("date", o.id),
                myVote: vote(cast.find((v) => v.user_id === userId)?.vote),
              };
            });

          const ideas = whatOptions.map((o) => {
            const cast = whatVotes.filter((v) => v.what_option_id === o.id);
            return {
              id: o.id,
              title: o.title,
              link: o.link,
              yesCount:
                cast.filter((v) => v.vote === "yes").length +
                byLink("what", o.id),
              myVote: vote(cast.find((v) => v.user_id === userId)?.vote),
              chosen: event.confirmed_what_option_id === o.id,
            };
          });

          const timeOptions = timeChoices.map((o) => {
            const cast = timeVotes.filter((v) => v.time_option_id === o.id);
            return {
              id: o.id,
              startTime: o.start_time.slice(0, 5),
              endTime: hhmm(o.end_time),
              yesCount:
                cast.filter((v) => v.vote === "yes").length +
                byLink("time", o.id),
              myVote: vote(cast.find((v) => v.user_id === userId)?.vote),
            };
          });

          return {
            timeOptions,
            poll: {
              deadline: event.poll_deadline,
              closed: closedRead.data === true,
              ideasPickOne: !event.what_multi_choice,
            },
            plan: toPlan(event as EventRow, userId, mine?.status, going),
            notes: event.notes,
            linkUrl: event.link_url,
            linkLabel: event.link_label,
            latitude: event.latitude,
            longitude: event.longitude,
            organiser,
            canManage,
            guests,
            outsideGuests,
            dateOptions,
            ideas,
          };
        },
      }),
      apiPatch({
        name: "updatePlan",
        summary:
          "Changes a plan's name, days, time, place, link or notes; fields left out stay as they are.",
        input: z.object({
          id: z.uuid(),
          title: z.string().trim().min(1).max(120).optional(),
          date: z.iso.date().optional(),
          time: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
            .nullable()
            .optional(),
          // When the plan ends; null clears it.
          endTime: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
            .nullable()
            .optional(),
          location: z.string().trim().max(200).nullable().optional(),
          notes: z.string().trim().max(1000).nullable().optional(),
          // The last day of a plan over several days; null makes it a one-day plan again.
          endDate: z.iso.date().nullable().optional(),
          linkUrl: LinkUrl.nullable().optional(),
          linkLabel: LinkLabel.nullable().optional(),
          latitude: z.number().min(-90).max(90).nullable().optional(),
          longitude: z.number().min(-180).max(180).nullable().optional(),
        }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase }) => {
          if (input.endDate && input.date && input.endDate < input.date) {
            throw apiError(400, "The last day is before the first day");
          }
          const changes = {
            ...(input.endDate !== undefined
              ? {
                  end_date:
                    input.endDate && (!input.date || input.endDate > input.date)
                      ? input.endDate
                      : null,
                }
              : {}),
            ...(input.linkUrl !== undefined
              ? { link_url: input.linkUrl || null }
              : {}),
            ...(input.linkLabel !== undefined
              ? { link_label: input.linkLabel || null }
              : {}),
            ...(input.latitude !== undefined
              ? { latitude: input.latitude }
              : {}),
            ...(input.longitude !== undefined
              ? { longitude: input.longitude }
              : {}),
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.date !== undefined
              ? { date: input.date, date_confirmed: true }
              : {}),
            ...(input.time !== undefined ? { time: input.time } : {}),
            ...(input.endTime !== undefined
              ? { end_time: input.endTime }
              : input.time === null
                ? { end_time: null }
                : {}),
            ...(input.location !== undefined
              ? { location: input.location || null }
              : {}),
            ...(input.notes !== undefined
              ? { notes: input.notes || null }
              : {}),
          };
          if (Object.keys(changes).length === 0) return { id: input.id };
          // Row-level security lets only the organisers change a plan.
          const { data, error } = await supabase
            .from("events")
            .update(changes)
            .eq("id", input.id)
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0)
            throw apiError(403, "Only the organisers can change this plan");
          return { id: input.id };
        },
      }),
      apiDelete({
        name: "deletePlan",
        summary: "Deletes a plan the caller organised, for everyone invited.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          const { data: event, error: findError } = await supabase
            .from("events")
            .select("id, created_by")
            .eq("id", input.id)
            .maybeSingle();
          if (findError) throw findError;
          if (!event) throw apiError(404, "Plan not found");
          if (event.created_by !== userId)
            throw apiError(403, "Only the organiser can delete this plan");
          await supabase
            .from("event_what_options")
            .delete()
            .eq("event_id", input.id);
          await supabase
            .from("event_invite_links")
            .delete()
            .eq("event_id", input.id);
          const { error } = await supabase
            .from("events")
            .delete()
            .eq("id", input.id);
          if (error) throw error;
          return { id: input.id };
        },
      }),
    ),
  },
});
