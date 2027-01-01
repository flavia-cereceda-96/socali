/** Friends' busy days on Calendar: a dot per busy friend on a day, and nothing about the plan behind it. */

/** How many friends can be compared at once; each gets a dot colour of their own. */
export const MAX_COMPARED = 3;

/** One dot colour per compared friend, readable on the page in both appearances. */
export const FRIEND_DOTS = ["bg-coral", "bg-teal", "bg-ocean"] as const;

/** The dot colour of the friend at this place among those compared. */
export const friendDot = (place: number): string => FRIEND_DOTS[place % FRIEND_DOTS.length] ?? FRIEND_DOTS[0];

/**
 * Which of the compared friends are busy on each day, as their places in `chosen` in that order. Answers about
 * anyone no longer compared are left out.
 */
export function busyByDay(chosen: string[], busy: { userId: string; days: string[] }[]): Map<string, number[]> {
  const byDay = new Map<string, number[]>();
  chosen.forEach((userId, place) => {
    const days = busy.find((entry) => entry.userId === userId)?.days ?? [];
    for (const day of new Set(days)) byDay.set(day, [...(byDay.get(day) ?? []), place]);
  });
  return byDay;
}

/** The outline of a friend's dot on a day they are busy for only some hours, in their own colour. */
export const FRIEND_RINGS = ["border-coral", "border-teal", "border-ocean"] as const;
export const friendRing = (place: number): string => FRIEND_RINGS[place % FRIEND_RINGS.length] ?? FRIEND_RINGS[0];

/** Hours someone is busy on a day; no hours means the whole day. */
export type BusyHours = { date: string; start: string | null; end: string | null };
type FriendBusy = { userId: string; busy: BusyHours[] };

/**
 * The mark each compared friend leaves on each day, by their place in `chosen`: `whole` when they are busy all
 * day, otherwise they are busy for some hours only. Answers about anyone no longer compared are left out.
 */
export function busyMarks(chosen: string[], busy: FriendBusy[]): Map<string, { place: number; whole: boolean }[]> {
  const byDay = new Map<string, { place: number; whole: boolean }[]>();
  chosen.forEach((userId, place) => {
    const days = new Map<string, boolean>();
    for (const block of busy.find((entry) => entry.userId === userId)?.busy ?? []) {
      days.set(block.date, (days.get(block.date) ?? false) || block.start === null || block.end === null);
    }
    for (const [day, whole] of days) byDay.set(day, [...(byDay.get(day) ?? []), { place, whole }]);
  });
  return byDay;
}

/**
 * What the compared friends are doing on one day: who is busy all day, and the hours of everyone else who is busy.
 * A friend who is busy all day has no hours listed on top.
 */
export function busyOnDay(
  chosen: string[],
  busy: FriendBusy[],
  day: string,
): { whole: number[]; hours: { place: number; start: string; end: string }[] } {
  const whole: number[] = [];
  const hours: { place: number; start: string; end: string }[] = [];
  chosen.forEach((userId, place) => {
    const blocks = (busy.find((entry) => entry.userId === userId)?.busy ?? []).filter((block) => block.date === day);
    if (blocks.some((block) => block.start === null || block.end === null)) {
      whole.push(place);
      return;
    }
    for (const block of blocks) if (block.start && block.end) hours.push({ place, start: block.start, end: block.end });
  });
  return { whole, hours };
}
