/**
 * Where a tapped notification leads. The server names a destination in the web app's addresses; this is the only
 * list of screens a notification may open, and anything else lands on Notifications.
 */
const ID = "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})";
const PLAN = new RegExp(`^/event/${ID}$`, "i");
const PERSON = new RegExp(`^/person/${ID}$`, "i");
const GROUP = new RegExp(`^/people/groups/${ID}$`, "i");

export function routeForPush(path: unknown): string {
  if (typeof path !== "string") return "/activity";
  const plan = PLAN.exec(path);
  if (plan) return `/plan/${plan[1]}`;
  const person = PERSON.exec(path);
  if (person) return `/person/${person[1]}`;
  const group = GROUP.exec(path);
  if (group) return `/group/${group[1]}`;
  if (path === "/people") return "/friends";
  if (path === "/calendar") return "/calendar";
  return "/activity";
}

/** The screen to open, or null when the notification was sent to another account than the one signed in. */
export function pushTarget(data: Record<string, unknown>, signedInUserId: string): string | null {
  if (data.recipientId !== signedInUserId) return null;
  const route = routeForPush(data.path);
  // A message that asks for a vote opens the vote itself.
  if (data.open === "vote" && route.startsWith("/plan/")) return route.replace("/plan/", "/vote/");
  return route;
}
