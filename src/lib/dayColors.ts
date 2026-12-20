/**
 * Gives each distinct day in a list a colour slot, in the order the days first appear: plans on the same day share
 * a slot, and the next different day takes the next one, so neighbouring days never match.
 */
export function dayColorSlots(days: (string | null | undefined)[], slots: number): Record<string, number> {
  const bySlot: Record<string, number> = {};
  let next = 0;
  for (const day of days) {
    if (!day || bySlot[day] !== undefined) continue;
    bySlot[day] = next % slots;
    next++;
  }
  return bySlot;
}
