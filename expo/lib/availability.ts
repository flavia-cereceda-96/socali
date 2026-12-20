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
