/** One day laid out by the hour: the person's plans, the time they blocked, and the hours compared friends are busy. */

export const HOUR_HEIGHT = 56;
/** The day opens at 07:00 unless something starts earlier; it always runs to midnight. */
export const FIRST_HOUR = 7;
/** Every block is tall enough to tap and to hold its name, so a short one is drawn as if it ran this long. */
export const MIN_BLOCK_MINUTES = 48;

export type PlanKind = "friends" | "solo" | "pending" | "declined";

type PlanLike = {
  id: string;
  date: string | null;
  endDate: string | null;
  time: string | null;
  endTime: string | null;
  myStatus: string;
  goingCount: number;
};

/** "09:30" as minutes into the day; "24:00" is the end of the day. */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return Math.min(1440, (h ?? 0) * 60 + (m ?? 0));
}

/** Minutes into the day as "09:30". */
export function fromMinutes(minutes: number): string {
  const clamped = Math.max(0, Math.min(1439, minutes));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

/**
 * How a plan counts in the person's day: declined, not answered yet, with friends once someone else is going too,
 * or just them.
 */
export function planKind(plan: Pick<PlanLike, "myStatus" | "goingCount">): PlanKind {
  if (plan.myStatus === "declined") return "declined";
  if (plan.myStatus !== "confirmed") return "pending";
  return plan.goingCount > 1 ? "friends" : "solo";
}

/** When a timed plan runs on its day; one hour when it has no end, and never past midnight. */
export function planSpan(plan: Pick<PlanLike, "time" | "endTime">): { start: number; end: number } | null {
  if (!plan.time) return null;
  const start = toMinutes(plan.time);
  const end = plan.endTime && plan.endTime > plan.time ? toMinutes(plan.endTime) : Math.min(1440, start + 60);
  return { start, end: Math.max(end, start + 1) };
}

/**
 * Splits a day's plans into those with hours, those that take the whole day (no time, or a plan over several
 * days) and those the person declined, which stay out of the hours.
 */
export function splitDay<T extends PlanLike>(plans: T[]): {
  timed: { plan: T; kind: Exclude<PlanKind, "declined">; start: number; end: number }[];
  allDay: { plan: T; kind: Exclude<PlanKind, "declined"> }[];
  declined: T[];
} {
  const timed: { plan: T; kind: Exclude<PlanKind, "declined">; start: number; end: number }[] = [];
  const allDay: { plan: T; kind: Exclude<PlanKind, "declined"> }[] = [];
  const declined: T[] = [];
  for (const plan of plans) {
    const kind = planKind(plan);
    if (kind === "declined") {
      declined.push(plan);
      continue;
    }
    const severalDays = plan.date !== null && plan.endDate !== null && plan.endDate > plan.date;
    const span = severalDays ? null : planSpan(plan);
    if (span) timed.push({ plan, kind, ...span });
    else allDay.push({ plan, kind });
  }
  timed.sort((a, b) => a.start - b.start || a.end - b.end);
  return { timed, allDay, declined };
}

/** The hour the day view starts at: 07:00, or earlier when something begins before that. */
export function firstHour(starts: number[]): number {
  return Math.min(FIRST_HOUR, ...starts.map((start) => Math.floor(start / 60)));
}

/**
 * Puts blocks that overlap side by side. Each block gets a column and the number of columns its group needs, so
 * blocks that do not overlap anything keep the full width.
 */
export function layoutColumns<T extends { start: number; end: number }>(
  blocks: T[],
): (T & { column: number; columns: number })[] {
  const drawnEnd = (block: { start: number; end: number }) => Math.max(block.end, block.start + MIN_BLOCK_MINUTES);
  const sorted = [...blocks].sort((a, b) => a.start - b.start || drawnEnd(a) - drawnEnd(b));
  const out: (T & { column: number; columns: number })[] = [];
  let group: (T & { column: number; columns: number })[] = [];
  let groupEnd = -1;
  let columnEnds: number[] = [];
  const close = () => {
    for (const placed of group) placed.columns = columnEnds.length;
    out.push(...group);
    group = [];
    columnEnds = [];
  };
  for (const block of sorted) {
    if (group.length > 0 && block.start >= groupEnd) close();
    let column = columnEnds.findIndex((end) => end <= block.start);
    if (column < 0) column = columnEnds.length;
    columnEnds[column] = drawnEnd(block);
    groupEnd = Math.max(groupEnd, drawnEnd(block));
    group.push({ ...block, column, columns: 1 });
  }
  close();
  return out;
}

/** Where a block sits in the day view, in points from the top of the first hour. */
export function blockFrame(start: number, end: number, first: number): { top: number; height: number } {
  const drawn = Math.max(end, start + MIN_BLOCK_MINUTES);
  return {
    top: ((start - first * 60) / 60) * HOUR_HEIGHT,
    height: ((drawn - start) / 60) * HOUR_HEIGHT,
  };
}
