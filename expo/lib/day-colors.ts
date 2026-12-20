/**
 * The colour sets a person can pick for their dates. Every paper carries ink lettering in both appearances; the
 * classes are written out in full so the stylesheet includes them.
 */
export const DATE_PALETTES = {
  classic: ["bg-mint", "bg-lilac", "bg-lime", "bg-peach"],
  blues: ["bg-sky", "bg-periwinkle", "bg-aqua", "bg-azure"],
  greens: ["bg-mint", "bg-moss", "bg-sage", "bg-fern"],
  greys: ["bg-fog", "bg-stone", "bg-ash", "bg-slate"],
} as const;

export type DatePalette = keyof typeof DATE_PALETTES;

/**
 * The next-plan card on Home in each palette: a deep card with white lettering and a light tag with ink lettering
 * for its date.
 */
export const NEXT_PLAN_PAPERS: Record<DatePalette, { card: string; tag: string }> = {
  classic: { card: "bg-grape", tag: "bg-mint-strong" },
  blues: { card: "bg-cobalt", tag: "bg-sky" },
  greens: { card: "bg-pine", tag: "bg-mint-strong" },
  greys: { card: "bg-graphite", tag: "bg-fog" },
};

export const DATE_PALETTE_NAMES = Object.keys(DATE_PALETTES) as DatePalette[];

/** The palette to use for a saved choice: classic until the person picks another one. */
export const datePaletteFor = (stored: string | null | undefined): DatePalette =>
  stored && stored in DATE_PALETTES ? (stored as DatePalette) : "classic";

/**
 * Gives each distinct day in a list a colour slot, in the order the days first appear: plans on the same day share
 * a slot, and the next different day takes the next one, so neighbouring days never match.
 */
export function dayColorSlots(days: (string | null | undefined)[], slots: number = DATE_PALETTES.classic.length): Record<string, number> {
  const bySlot: Record<string, number> = {};
  let next = 0;
  for (const day of days) {
    if (!day || bySlot[day] !== undefined) continue;
    bySlot[day] = next % slots;
    next++;
  }
  return bySlot;
}

/** The paper class for each day in a list of plans, from the person's palette. */
export function dayPapers(plans: { date: string | null }[], palette: DatePalette = "classic"): Record<string, string> {
  const set = DATE_PALETTES[palette];
  const papers: Record<string, string> = {};
  for (const [day, slot] of Object.entries(dayColorSlots(plans.map((p) => p.date), set.length))) {
    papers[day] = set[slot] ?? set[0];
  }
  return papers;
}
