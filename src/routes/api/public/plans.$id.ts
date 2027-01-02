import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { friendIdsOf, loadPeople, unknownPerson } from "@/lib/api-people.server";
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
  pollQuestions,
  toPlan,
  type EventRow,
} from "@/lib/api-schemas/plan";
import { freeCount, nextReminderDay } from "@/lib/api-schemas/poll";

const Vote = z.enum(["yes", "no"]);
const PollQuestion = z.enum(["day", "time", "idea"]);
const vote = (value: string | undefined): z.infer<typeof Vote> | null =>
  value === "yes" || value === "no" ? value : null;
const rsvp = (value: string): z.infer<typeof RsvpStatus> =>
  value === "confirmed" || value === "declined" ? value : "pending";
const hhmm = (value: string | null) => (value ? value.slice(0, 5) : null);

// Who put an option there, and whether the caller may take it away.
const OptionOwner = {
  addedBy: z.enum(["organiser", "me", "friend"]).optional(),
  canRemove: z.boolean().optional(),
};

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
      // After the vote is settled, organisers only: true when this person voted for everything that was chosen,
      // false when they voted for something else; left out when they didn't vote.
      votedForThis: z.boolean().optional(),
    }),
  ),
  // People who answered the plan's link with a name only, without an account.
  outsideGuests: z
    .array(
      z.object({
        id: z.uuid(),
        name: z.string(),
        going: z.boolean(),
        // pending: voted by link and still to say if they're going.
        status: RsvpStatus.optional(),
      }),
    )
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
      // While the vote is open: how many of the caller's friends on this plan are free on every day of the
      // option. A number only, never who. Left out when none of them is a friend.
      friendsFree: z.number().int().optional(),
      ...OptionOwner,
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
        ...OptionOwner,
      }),
    )
    .optional(),
  // deadline: the last day to vote, as 2027-03-13. closed: that day has passed. ideasPickOne: one idea per person.
  poll: z
    .object({
      deadline: z.string().nullable(),
      closed: z.boolean(),
      ideasPickOne: z.boolean(),
      // open: the group votes and nobody can say "going" yet. set: the organisers settled it. null: no poll.
      status: z.enum(["open", "set"]).nullable().optional(),
      // The questions that are, or were, put to a vote.
      questions: z.array(z.enum(["day", "time", "idea"])).optional(),
      guestsCanAdd: z.boolean().optional(),
      remindDayBefore: z.boolean().optional(),
      remindClosingDay: z.boolean().optional(),
      // The day Cali next reminds people who haven't voted; null when no reminder is left.
      nextReminder: z.string().nullable().optional(),
      iVoted: z.boolean().optional(),
      // "5 of 8 voted": guests who haven't declined, link guests who voted, and the organiser once they voted.
      votedCount: z.number().int().optional(),
      peopleCount: z.number().int().optional(),
      // People with an account who voted and haven't declined.
      voters: z.array(Person).optional(),
      // Organisers only: people with an account who still have to vote.
      missing: z.array(Person).optional(),
      // Organisers only: what each voter chose, without names, to see for how many a combination works.
      ballots: z
        .array(
          z.object({
            dateIds: z.array(z.uuid()),
            timeIds: z.array(z.uuid()),
            ideaIds: z.array(z.uuid()),
          }),
        )
        .optional(),
      // Questions the caller skipped when they voted; they can still answer them until voting closes.
      myMissing: z.array(PollQuestion).optional(),
      // How many voters answered "None of these", per question.
      noneCounts: z
        .object({ day: z.number().int(), time: z.number().int(), idea: z.number().int() })
        .optional(),
      // How many voters still have a question to vote on.
      partialCount: z.number().int().optional(),
      // Organisers only: who voted on some questions, and which ones are still open for them.
      partialVoters: z
        .array(z.object({ name: z.string(), missing: z.array(PollQuestion) }))
        .optional(),
      // After the vote is settled: whether the caller voted for what was chosen. null for a question that
      // wasn't voted on.
      myVotes: z
        .object({
          day: z.boolean().nullable(),
          time: z.boolean().nullable(),
          idea: z.boolean().nullable(),
        })
        .optional(),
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
      ...OptionOwner,
    }),
  ),
});

type Progress = {
  myMissing?: unknown;
  partial?: number;
  none?: { date?: number; time?: number; what?: number };
  partialVoters?: { userId?: string | null; guestId?: string | null; missing?: unknown }[];
  voted?: number;
  people?: number;
  iVoted?: boolean;
  voterIds?: string[];
  missingIds?: string[];
  ballots?: { d?: string[]; t?: string[]; w?: string[] }[];
};

export const Route = createFileRoute("/api/public/plans/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPlan",
        summary: "One plan with its guests and its poll on the day, the time and what to do.",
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
                  "id, title, emoji, date, end_date, time, end_time, location, date_confirmed, created_by, creator_rsvp, notes, link_url, link_label, latitude, longitude, confirmed_what_option_id, time_confirmed, what_multi_choice, poll_deadline, poll_status, guests_can_add_options, poll_remind_day_before, poll_remind_closing_day, repeat, series_id, poll_asks_what",
                )
                .eq("id", input.id)
                .maybeSingle(),
              supabase
                .from("event_participants")
                .select("user_id, status, role")
                .eq("event_id", input.id),
              supabase
                .from("event_date_options")
                .select(
                  "id, proposed_date, end_date, start_time, end_time, suggested_by, suggested_by_guest",
                )
                .eq("event_id", input.id)
                .order("proposed_date", { ascending: true })
                .order("id", { ascending: true }),
              supabase
                .from("event_what_options")
                .select("id, title, link, suggested_by, suggested_by_guest")
                .eq("event_id", input.id)
                .order("created_at", { ascending: true })
                .order("id", { ascending: true }),
              supabase
                .from("event_time_options")
                .select("id, start_time, end_time, suggested_by, suggested_by_guest")
                .eq("event_id", input.id)
                .order("start_time", { ascending: true })
                .order("id", { ascending: true }),
            ]);
          const event = eventRead.data;
          if (eventRead.error) throw eventRead.error;
          if (!event) throw apiError(404, "Plan not found");
          if (participantRead.error) throw participantRead.error;
          if (whatRead.error) throw whatRead.error;
          const status: "open" | "set" | null =
            event.poll_status === "open"
              ? "open"
              : event.poll_status === "set"
                ? "set"
                : null;
          const open = status === "open";
          // The date poll only shows while the day is still open.
          if (!event.date_confirmed && optionRead.error) throw optionRead.error;
          const parts = participantRead.data ?? [];
          const allDates = optionRead.data ?? [];
          const options = event.date_confirmed ? [] : allDates;
          const whatOptions = whatRead.data ?? [];
          // The time poll only shows while the time is still open.
          if (!event.time_confirmed && timeRead.error) throw timeRead.error;
          const allTimes = timeRead.data ?? [];
          const timeChoices = event.time_confirmed ? [] : allTimes;
          // Once a poll is settled, the votes on the chosen options still say who voted for what was picked.
          const optionIds = (status === "set" ? allDates : options).map((o) => o.id);
          const timeIds = (status === "set" ? allTimes : timeChoices).map((o) => o.id);
          const whatIds = whatOptions.map((o) => o.id);

          const [
            people,
            voteRead,
            whatVoteRead,
            nudgeRead,
            outsideRead,
            timeVoteRead,
            countRead,
            closedRead,
            progressRead,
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
            // One count for everyone: link votes included, votes of people who declined a poll left out.
            supabase.rpc("plan_poll_votes", { _event_id: input.id }),
            supabase.rpc("plan_polls_closed", { _event_id: input.id }),
            status
              ? supabase.rpc("plan_poll_progress", { _event_id: input.id })
              : { data: null, error: null },
          ]);
          if (timeVoteRead.error) throw timeVoteRead.error;
          if (closedRead.error) throw closedRead.error;
          if (countRead.error) throw countRead.error;
          if (progressRead.error) throw progressRead.error;
          const closed = closedRead.data === true;
          const timeVotes = timeVoteRead.data ?? [];
          const counts = new Map(
            (countRead.data ?? []).map((v) => [
              `${v.kind}:${v.option_id}`,
              v.votes,
            ]),
          );
          const yes = (kind: string, optionId: string) =>
            counts.get(`${kind}:${optionId}`) ?? 0;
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

          const progress = (progressRead.data ?? {}) as Progress;
          const voterIds = progress.voterIds ?? [];

          // What was chosen, once the poll is settled: the option that matches the plan's day and time.
          const chosenDate =
            status === "set" && event.date
              ? allDates.find(
                  (o) =>
                    o.proposed_date === event.date &&
                    (o.end_date && o.end_date > o.proposed_date
                      ? o.end_date
                      : null) === (event.end_date ?? null),
                )
              : undefined;
          const chosenTime =
            status === "set" && event.time
              ? allTimes.find(
                  (o) =>
                    o.start_time === event.time &&
                    (o.end_time ?? null) === (event.end_time ?? null),
                )
              : undefined;
          const chosenIdea =
            status === "set" ? event.confirmed_what_option_id : null;
          const votedFor = (who: string) => ({
            day: allDates.length
              ? !!chosenDate &&
                votes.some(
                  (v) =>
                    v.user_id === who &&
                    v.date_option_id === chosenDate.id &&
                    v.vote === "yes",
                )
              : null,
            time: allTimes.length
              ? !!chosenTime &&
                timeVotes.some(
                  (v) =>
                    v.user_id === who &&
                    v.time_option_id === chosenTime.id &&
                    v.vote === "yes",
                )
              : null,
            idea: whatOptions.length
              ? !!chosenIdea &&
                whatVotes.some(
                  (v) =>
                    v.user_id === who &&
                    v.what_option_id === chosenIdea &&
                    v.vote === "yes",
                )
              : null,
          });
          const forThis = (who: string) => {
            if (status !== "set" || !canManage || !voterIds.includes(who))
              return {};
            const v = votedFor(who);
            return {
              votedForThis:
                v.day !== false && v.time !== false && v.idea !== false,
            };
          };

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
                  ...forThis(p.user_id),
                },
              ];
            }),
          ];
          // Not knowing the outside guests must not keep the plan from opening. Like other guests, people who
          // aren't organising see who is going; who declined or hasn't answered is for the organisers.
          const outsideGuests = (outsideRead.data ?? [])
            .filter((g) => canManage || g.status === "confirmed")
            .map((g) => ({
              id: g.id,
              name: g.name,
              going: g.status === "confirmed",
              status: rsvp(g.status),
            }));
          const going = guests
            .filter((g) => g.status === "confirmed")
            .map((g) => g.person);

          // Who added an option, and whether the caller may remove it: organisers any, people their own while
          // voting runs. A question always keeps one option.
          const owner = (
            o: { suggested_by: string | null; suggested_by_guest: string | null },
            total: number,
          ) => {
            const addedBy = o.suggested_by_guest
              ? ("friend" as const)
              : !o.suggested_by || o.suggested_by === event.created_by
                ? ("organiser" as const)
                : o.suggested_by === userId
                  ? ("me" as const)
                  : ("friend" as const);
            return {
              addedBy,
              canRemove:
                open &&
                total > 1 &&
                (canManage || (addedBy === "me" && !closed)),
            };
          };

          // For the vote: how many of the caller's friends on this plan are free per option. The database function
          // checks each friendship itself and hands back days only; not knowing must not keep the plan from opening.
          const friendsFree = new Map<string, number>();
          if (open && options.length > 0) {
            try {
              const friends = await friendIdsOf(supabase, userId);
              const onPlan = [
                ...new Set([
                  event.created_by,
                  ...parts.map((p) => p.user_id),
                  ...voterIds,
                ]),
              ].filter((id) => id !== userId && friends.has(id));
              const first = options[0]?.proposed_date;
              const last = options
                .map((o) => o.end_date ?? o.proposed_date)
                .sort()
                .at(-1);
              if (
                onPlan.length > 0 &&
                first &&
                last &&
                (Date.parse(last) - Date.parse(first)) / 86_400_000 <= 100
              ) {
                const { data: busyRows } = await supabase.rpc(
                  "friend_busy_days",
                  { _friend_ids: onPlan.slice(0, 50), _from: first, _to: last },
                );
                const busy = new Map<string, Set<string>>();
                for (const row of busyRows ?? []) {
                  const days = busy.get(row.user_id) ?? new Set<string>();
                  days.add(row.day);
                  busy.set(row.user_id, days);
                }
                for (const o of options)
                  friendsFree.set(
                    o.id,
                    freeCount(
                      {
                        date: o.proposed_date,
                        ...(o.end_date ? { endDate: o.end_date } : {}),
                      },
                      onPlan,
                      busy,
                    ),
                  );
              }
            } catch (error) {
              console.error("getPlan: free friends not counted", error);
            }
          }

          const dateOptions: z.input<typeof PlanDetail>["dateOptions"] =
            options.map((o) => ({
              id: o.id,
              date: o.proposed_date,
              endDate:
                o.end_date && o.end_date > o.proposed_date ? o.end_date : null,
              startTime: hhmm(o.start_time),
              endTime: hhmm(o.end_time),
              yesCount: yes("date", o.id),
              ...(friendsFree.has(o.id)
                ? { friendsFree: friendsFree.get(o.id) ?? 0 }
                : {}),
              myVote: vote(
                votes.find(
                  (v) => v.date_option_id === o.id && v.user_id === userId,
                )?.vote,
              ),
              ...owner(o, options.length),
            }));

          const ideas = whatOptions.map((o) => ({
            id: o.id,
            title: o.title,
            link: o.link,
            yesCount: yes("what", o.id),
            myVote: vote(
              whatVotes.find(
                (v) => v.what_option_id === o.id && v.user_id === userId,
              )?.vote,
            ),
            chosen: event.confirmed_what_option_id === o.id,
            ...owner(o, whatOptions.length),
          }));

          const timeOptions = timeChoices.map((o) => ({
            id: o.id,
            startTime: o.start_time.slice(0, 5),
            endTime: hhmm(o.end_time),
            yesCount: yes("time", o.id),
            myVote: vote(
              timeVotes.find(
                (v) => v.time_option_id === o.id && v.user_id === userId,
              )?.vote,
            ),
            ...owner(o, timeChoices.length),
          }));

          const questions: ("day" | "time" | "idea")[] = !status
            ? []
            : open
              ? [
                  ...(!event.date_confirmed ? (["day"] as const) : []),
                  ...(!event.time_confirmed ? (["time"] as const) : []),
                  // A vote can ask what to do before anyone has added an idea.
                  ...(!event.confirmed_what_option_id &&
                  (whatOptions.length || event.poll_asks_what)
                    ? (["idea"] as const)
                    : []),
                ]
              : [
                  ...(allDates.length ? (["day"] as const) : []),
                  ...(allTimes.length ? (["time"] as const) : []),
                  ...(whatOptions.length ? (["idea"] as const) : []),
                ];
          const person = (id: string) => {
            const found = people.get(id);
            return found ? [found] : [];
          };
          // The earliest day it can be anywhere, so a reminder that is still to come somewhere is never hidden.
          const today = new Date(Date.now() - 12 * 3_600_000)
            .toISOString()
            .slice(0, 10);

          return {
            timeOptions,
            poll: {
              deadline: event.poll_deadline,
              closed,
              ideasPickOne: !event.what_multi_choice,
              status,
              questions,
              ...(status
                ? {
                    guestsCanAdd: event.guests_can_add_options,
                    remindDayBefore: event.poll_remind_day_before,
                    remindClosingDay: event.poll_remind_closing_day,
                    nextReminder: open
                      ? nextReminderDay(
                          event.poll_deadline,
                          event.poll_remind_day_before,
                          event.poll_remind_closing_day,
                          today,
                        )
                      : null,
                    iVoted: progress.iVoted === true,
                    votedCount: progress.voted ?? 0,
                    peopleCount: progress.people ?? 0,
                    voters: voterIds.flatMap(person),
                    ...(open
                      ? {
                          myMissing: pollQuestions(progress.myMissing),
                          noneCounts: {
                            day: progress.none?.date ?? 0,
                            time: progress.none?.time ?? 0,
                            idea: progress.none?.what ?? 0,
                          },
                          partialCount: progress.partial ?? 0,
                        }
                      : {}),
                    ...(canManage && open
                      ? {
                          partialVoters: (progress.partialVoters ?? []).flatMap((v) => {
                            const name = v.userId
                              ? people.get(v.userId)?.name
                              : (outsideRead.data ?? []).find((g) => g.id === v.guestId)?.name;
                            return name ? [{ name, missing: pollQuestions(v.missing) }] : [];
                          }),
                        }
                      : {}),
                    ...(canManage
                      ? {
                          missing: (progress.missingIds ?? []).flatMap(person),
                          ballots: (progress.ballots ?? []).map((b) => ({
                            dateIds: b.d ?? [],
                            timeIds: b.t ?? [],
                            ideaIds: b.w ?? [],
                          })),
                        }
                      : {}),
                    ...(status === "set" ? { myVotes: votedFor(userId) } : {}),
                  }
                : {}),
            },
            plan: toPlan(
              event as EventRow,
              userId,
              mine?.status,
              going,
              progress.iVoted === true,
              open ? { missing: pollQuestions(progress.myMissing) } : {},
            ),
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
          // While the group votes, the day and the time come out of the vote, not out of an edit.
          if (
            input.date !== undefined ||
            input.endDate !== undefined ||
            input.time !== undefined ||
            input.endTime !== undefined
          ) {
            const { data: current, error: currentError } = await supabase
              .from("events")
              .select("poll_status")
              .eq("id", input.id)
              .maybeSingle();
            if (currentError) throw currentError;
            if (current?.poll_status === "open")
              throw apiError(
                409,
                "The group is still voting on this plan. Set the plan from the votes to fix the day and time.",
              );
          }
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
