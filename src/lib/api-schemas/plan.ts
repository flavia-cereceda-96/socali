import { z } from "zod/v4";

import { Person } from "./person";
import { isRepeat, Repeat } from "./repeat";

export const RsvpStatus = z.enum(["confirmed", "declined", "pending"]);

// A plan as the phone app shows it. Dates are local calendar days (YYYY-MM-DD), times HH:MM.
export const Plan = z.object({
  id: z.uuid(),
  title: z.string(),
  emoji: z.string(),
  date: z.string().nullable(),
  endDate: z.string().nullable(),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
  location: z.string().nullable(),
  dateConfirmed: z.boolean(),
  isMine: z.boolean(),
  myStatus: RsvpStatus,
  going: z.array(Person),
  goingCount: z.number().int(),
  // open: the group is voting and nobody can say "going" yet. set: the organisers settled the vote. null: no poll.
  pollStatus: z.enum(["open", "set"]).nullable().optional(),
  // Whether the caller has sent their votes on an open poll.
  pollVoted: z.boolean().optional(),
  // Questions the caller skipped when they voted and can still answer; empty or left out when none.
  pollMissing: z.array(z.enum(["day", "time", "idea"])).optional(),
  // The last day to vote, as 2027-03-13.
  pollDeadline: z.string().nullable().optional(),
  // Who made the plan, as Home names them: "{name} wants your vote".
  organizerName: z.string().optional(),
  // Only on the caller's own open polls: how many have voted, out of how many people, and whether every invited
  // person has (false while nobody is invited).
  pollVotedCount: z.number().int().optional(),
  pollPeopleCount: z.number().int().optional(),
  pollEveryoneVoted: z.boolean().optional(),
  // How the plan repeats, on each of its dates; null or left out for a plan that doesn't. Every date is its own plan.
  repeat: Repeat.nullable().optional(),
  // The same on every date of one repeating plan.
  seriesId: z.uuid().nullable().optional(),
});

export type PlanExtras = {
  organizerName?: string | undefined;
  progress?: { voted: number; people: number; everyone: boolean } | undefined;
  missing?: ("day" | "time" | "idea")[] | undefined;
};

/** The phone's names for the questions the database calls date, time and what. */
export function pollQuestions(kinds: unknown): ("day" | "time" | "idea")[] {
  const list = Array.isArray(kinds) ? kinds : [];
  return [
    ...(list.includes("date") ? (["day"] as const) : []),
    ...(list.includes("time") ? (["time"] as const) : []),
    ...(list.includes("what") ? (["idea"] as const) : []),
  ];
}

export type EventRow = {
  id: string;
  title: string;
  emoji: string;
  date: string | null;
  end_date: string | null;
  time: string | null;
  end_time: string | null;
  location: string | null;
  date_confirmed: boolean;
  created_by: string;
  creator_rsvp: string;
  poll_status?: string | null;
  poll_deadline?: string | null;
  repeat?: string | null;
  series_id?: string | null;
};

export const EVENT_COLUMNS =
  "id, title, emoji, date, end_date, time, end_time, location, date_confirmed, created_by, creator_rsvp, poll_status, poll_deadline, repeat, series_id";

const status = (value: string | undefined): z.infer<typeof RsvpStatus> =>
  value === "confirmed" || value === "declined" ? value : "pending";

const hhmm = (value: string | null) => (value ? value.slice(0, 5) : null);

/** Builds the phone's plan from an event row, what the caller answered and who is going. */
export function toPlan(
  row: EventRow,
  userId: string,
  myParticipantStatus: string | undefined,
  going: z.input<typeof Person>[],
  pollVoted = false,
  extras: PlanExtras = {},
): z.input<typeof Plan> {
  const isMine = row.created_by === userId;
  return {
    id: row.id,
    title: row.title,
    emoji: row.emoji,
    date: row.date,
    endDate: row.end_date,
    time: hhmm(row.time),
    endTime: hhmm(row.end_time),
    location: row.location,
    dateConfirmed: row.date_confirmed,
    isMine,
    myStatus: status(isMine ? row.creator_rsvp : myParticipantStatus),
    going,
    goingCount: going.length,
    pollStatus:
      row.poll_status === "open" || row.poll_status === "set"
        ? row.poll_status
        : null,
    pollVoted,
    pollDeadline: row.poll_deadline ?? null,
    repeat: isRepeat(row.repeat) ? row.repeat : null,
    seriesId: row.series_id ?? null,
    ...(extras.missing?.length ? { pollMissing: extras.missing } : {}),
    ...(extras.organizerName ? { organizerName: extras.organizerName } : {}),
    ...(extras.progress
      ? {
          pollVotedCount: extras.progress.voted,
          pollPeopleCount: extras.progress.people,
          pollEveryoneVoted: extras.progress.everyone,
        }
      : {}),
  };
}
