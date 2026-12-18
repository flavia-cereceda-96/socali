// Which friends a person is due to catch up with. Days are local calendar days (YYYY-MM-DD).

/** A friend counts as "not seen in a while" once the last plan together is more than this many days back. */
export const CATCH_UP_AFTER_DAYS = 30;

const dayNumber = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Math.round(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1) / 86_400_000);
};

/**
 * Friends to catch up with, longest gap first: those whose last plan together was more than
 * `CATCH_UP_AFTER_DAYS` days ago, then those with no plan together yet. A friend who already shares a coming plan
 * is left out.
 */
export function catchUps(
  friendIds: string[],
  lastSeen: Map<string, string>,
  planned: Set<string>,
  today: string,
): { userId: string; lastSeen: string | null }[] {
  const now = dayNumber(today);
  return friendIds
    .filter((id) => !planned.has(id))
    .map((userId) => ({ userId, lastSeen: lastSeen.get(userId) ?? null }))
    .filter((f) => f.lastSeen === null || now - dayNumber(f.lastSeen) > CATCH_UP_AFTER_DAYS)
    .sort((a, b) => {
      if (a.lastSeen === null || b.lastSeen === null) {
        return Number(a.lastSeen === null) - Number(b.lastSeen === null) || a.userId.localeCompare(b.userId);
      }
      return a.lastSeen.localeCompare(b.lastSeen) || a.userId.localeCompare(b.userId);
    });
}
