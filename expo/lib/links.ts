/** A plan's link: a web address and the words shown for it, both typed by whoever makes the plan. */

/** The address as it is saved: "tickets.example.com/abc" becomes "https://tickets.example.com/abc". Null when it is not a web address. */
export function normalizeLink(typed: string): string | null {
  const text = typed.trim();
  if (!text) return null;
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  return /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(withScheme) && withScheme.length <= 500 ? withScheme : null;
}

/** What the link reads as on the plan: the chosen words, or the site's name when none were given. */
export function linkTitle(label: string | null | undefined, url: string): string {
  const words = label?.trim();
  if (words) return words;
  return url.replace(/^https?:\/\/(www\.)?/i, "").split(/[/?#]/)[0] ?? url;
}
