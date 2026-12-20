/** The sticker papers a plan's day block can take; all carry ink lettering in both appearances. */
export const DAY_PAPERS = ["bg-mint", "bg-lilac", "bg-lime", "bg-peach"] as const;

/**
 * Gives each distinct day in a list a colour slot, in the order the days first appear: plans on the same day share
 * a slot, and the next different day takes the next one, so neighbouring days never match.
 */
export function dayColorSlots(days: (string | null | undefined)[], slots: number = DAY_PAPERS.length): Record<string, number> {
  const bySlot: Record<string, number> = {};
  let next = 0;
  for (const day of days) {
    if (!day || bySlot[day] !== undefined) continue;
    bySlot[day] = next % slots;
    next++;
  }
  return bySlot;
}

/** The paper class for each day in a list of plans. */
export function dayPapers(plans: { date: string | null }[]): Record<string, string> {
  const papers: Record<string, string> = {};
  for (const [day, slot] of Object.entries(dayColorSlots(plans.map((p) => p.date)))) {
    papers[day] = DAY_PAPERS[slot] ?? DAY_PAPERS[0];
  }
  return papers;
}
