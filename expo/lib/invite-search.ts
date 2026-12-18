/** Who the New plan search offers: friends and groups whose name (or @username) matches what was typed. */

type FriendLike = { userId: string; name: string; username: string };
type GroupLike = { id: string; name: string };

/** Lower case, without accents or a leading @, so "elise", "Élise" and "@elise" all match. */
function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/^@/, "");
}

/** 0 when the text starts with the query, 1 when one of its later words does, 2 when it only contains it; null for no match. */
function rank(text: string, query: string): number | null {
  const value = plain(text);
  if (value.startsWith(query)) return 0;
  if (value.split(/\s+/).some((word) => word.startsWith(query))) return 1;
  return value.includes(query) ? 2 : null;
}

function best(texts: string[], query: string): number | null {
  const ranks = texts.map((text) => rank(text, query)).filter((r): r is number => r !== null);
  return ranks.length > 0 ? Math.min(...ranks) : null;
}

/**
 * Friends and groups matching `query`, the closest matches first. An empty query matches everyone, in the order
 * given, so the field can offer a few suggestions before anything is typed.
 */
export function searchInvitees<F extends FriendLike, G extends GroupLike>(
  query: string,
  friends: F[],
  groups: G[],
): { friends: F[]; groups: G[] } {
  const q = plain(query);
  if (!q) return { friends, groups };
  const sorted = <T,>(items: T[], texts: (item: T) => string[]) =>
    items
      .map((item, index) => ({ item, index, rank: best(texts(item), q) }))
      .filter((entry): entry is { item: T; index: number; rank: number } => entry.rank !== null)
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map((entry) => entry.item);
  return {
    friends: sorted(friends, (f) => [f.name, f.username]),
    groups: sorted(groups, (g) => [g.name]),
  };
}
