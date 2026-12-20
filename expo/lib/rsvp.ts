/** Who is going, who can't and who hasn't answered: the colours, the order and the counts the plan screen shows. */
export type Rsvp = "confirmed" | "declined" | "pending";

/** Sticker papers, always with ink lettering: green for going, red for can't go, yellow for no answer yet. */
export const RSVP_PAPER: Record<Rsvp, string> = { confirmed: "bg-mint-strong", declined: "bg-peach", pending: "bg-butter" };

const ORDER: Record<Rsvp, number> = { confirmed: 0, pending: 1, declined: 2 };
const known = (status: string): Rsvp => (status === "confirmed" || status === "declined" ? status : "pending");

type Guest = { status: string; role: string; nudged?: boolean | undefined; person: { userId: string } };

export function rsvpOf(guest: { status: string }): Rsvp {
  return known(guest.status);
}

/** How many people gave each answer. */
export function rsvpCounts(guests: { status: string }[]): Record<Rsvp, number> {
  const counts: Record<Rsvp, number> = { confirmed: 0, declined: 0, pending: 0 };
  for (const guest of guests) counts[known(guest.status)] += 1;
  return counts;
}

/** The organiser first, then going, no answer yet and can't go; people with the same answer keep their order. */
export function byRsvp<G extends Guest>(guests: G[]): G[] {
  const rank = (g: G) => (g.role === "organiser" ? -1 : ORDER[known(g.status)]);
  return guests.map((guest, at) => ({ guest, at })).sort((a, b) => rank(a.guest) - rank(b.guest) || a.at - b.at).map((x) => x.guest);
}

/** Guests an organiser can ask to reply now: no answer yet, not the organiser, and not asked in the last hour. */
export function nudgeable<G extends Guest>(guests: G[]): G[] {
  return guests.filter((g) => g.role !== "organiser" && known(g.status) === "pending" && !g.nudged);
}
