/** What decides who may share a plan by link or remove a guest; kept apart from the routes so it can be tested. */

/** The part someone has on a plan, as the database stores it. */
export type PlanPart = { createdBy: string; myRole: string | null | undefined };

/** The organiser and co-organisers manage a plan: its link and its guest list. */
export function canManagePlan(plan: PlanPart, userId: string): boolean {
  return plan.createdBy === userId || plan.myRole === "co-admin";
}

export type RemoveRefusal = "organiser" | "co-organiser" | "not-on-plan";

/** Why a guest can't be removed, or null when they can. The organiser and co-organisers always stay. */
export function removalRefusal(
  plan: { createdBy: string },
  target: { userId: string; role: string | null | undefined },
): RemoveRefusal | null {
  if (target.userId === plan.createdBy) return "organiser";
  if (target.role === undefined || target.role === null) return "not-on-plan";
  if (target.role === "co-admin") return "co-organiser";
  return null;
}

/** The address people open to join a plan. */
export function planLinkUrl(siteUrl: string, token: string): string {
  return new URL(`/invite/event/${token}`, siteUrl).toString();
}
