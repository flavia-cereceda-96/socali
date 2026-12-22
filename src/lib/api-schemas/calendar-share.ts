import { z } from "zod/v4";

/**
 * How two friends stand on sharing calendars. "requested": the caller asked and waits; "incoming": the friend asked
 * and waits for the caller; "sharing": both see each other's plans by name.
 */
export const CalendarShareState = z.enum(["none", "requested", "incoming", "sharing"]);

export type CalendarShareRow = { requester_id: string; recipient_id: string; status: string };

export function calendarShareState(
  row: CalendarShareRow | null | undefined,
  userId: string,
): z.infer<typeof CalendarShareState> {
  if (!row) return "none";
  if (row.status === "accepted") return "sharing";
  return row.requester_id === userId ? "requested" : "incoming";
}

/** A friend's plan as someone they share calendars with sees it: what and when, nothing about who else is going. */
export const SharedPlan = z.object({
  title: z.string(),
  emoji: z.string(),
  date: z.string(),
  endDate: z.string().nullable(),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
});
