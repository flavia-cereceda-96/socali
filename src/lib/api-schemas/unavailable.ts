import { z } from "zod/v4";

import { isRepeat, Repeat } from "./repeat";

/** A time of day as 09:30. */
export const ClockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const MAX_LABEL = 60;
/** How many blocks one day can hold. */
export const MAX_BLOCKS_PER_DAY = 12;

/**
 * Time a person marked as unavailable: a whole day when it has no hours. The label is private: only its owner
 * ever receives it.
 */
export const UnavailableBlock = z.object({
  id: z.uuid(),
  date: z.iso.date(),
  start: z.string().nullable(),
  end: z.string().nullable(),
  label: z.string().nullable(),
  // How the block repeats; left out or null for one that doesn't. A repeating block comes once per day it falls
  // on, each with the same id and its own `date`.
  repeat: Repeat.nullable().optional(),
  // The last day it repeats on, when it has one.
  repeatUntil: z.string().nullable().optional(),
});

export const UnavailableInput = z.object({
  date: z.iso.date(),
  start: ClockTime.optional(),
  end: ClockTime.optional(),
  label: z.string().trim().max(MAX_LABEL).optional(),
  // Repeats from `date` on, until `repeatUntil` when given.
  repeat: Repeat.optional(),
  repeatUntil: z.iso.date().optional(),
});

/** What is wrong with a block's hours, or null: hours come as a pair and end after they start. */
export function unavailableProblem(input: { start?: string | undefined; end?: string | undefined }): string | null {
  if ((input.start === undefined) !== (input.end === undefined)) return "Give both a start and an end, or neither";
  if (input.start !== undefined && input.end !== undefined && input.end <= input.start)
    return "The end must be after the start";
  return null;
}

const hhmm = (value: string | null) => (value ? value.slice(0, 5) : null);

export type UnavailableRow = {
  id: string;
  day: string;
  start_time: string | null;
  end_time: string | null;
  label: string | null;
  repeat?: string | null;
  repeat_until?: string | null;
};

export const UNAVAILABLE_COLUMNS = "id, day, start_time, end_time, label, repeat, repeat_until";

export const toUnavailable = (row: UnavailableRow): z.input<typeof UnavailableBlock> => ({
  id: row.id,
  date: row.day,
  start: hhmm(row.start_time),
  end: hhmm(row.end_time),
  label: row.label,
  repeat: isRepeat(row.repeat) ? row.repeat : null,
  repeatUntil: row.repeat_until ?? null,
});

/** The hours someone is busy on a day, as friends see them: when, and never what. No hours means the whole day. */
export const BusyHours = z.object({
  date: z.iso.date(),
  start: z.string().nullable(),
  end: z.string().nullable(),
});

/** Busy hours from the database's answer; an end at midnight is written 24:00. */
export const toBusyHours = (row: {
  day: string;
  start_time: string | null;
  end_time: string | null;
}): z.input<typeof BusyHours> => ({ date: row.day, start: hhmm(row.start_time), end: hhmm(row.end_time) });
