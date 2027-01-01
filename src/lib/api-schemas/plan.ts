import { z } from "zod/v4";

import { Person } from "./person";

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
  // The last day to vote, as 2027-03-13.
  pollDeadline: z.string().nullable().optional(),
});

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
};

export const EVENT_COLUMNS =
  "id, title, emoji, date, end_date, time, end_time, location, date_confirmed, created_by, creator_rsvp, poll_status, poll_deadline";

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
  };
}
