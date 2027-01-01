/** A plan's invite link opened inside the app: which step comes next, and the invite kept while someone logs in. */

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The invite screen for a link's last part, or null when it isn't one. */
export function inviteRoute(token: unknown): string | null {
  return typeof token === "string" && TOKEN.test(token) ? `/invite/event/${token.toLowerCase()}` : null;
}

export type InviteStep = "answer" | "log-in" | "open-plan";

/**
 * What the invite screen does. Someone signed in answers with one tap, no name asked; someone who already answered,
 * or who organises the plan, goes straight to it; someone signed out logs in first and comes back to the invite.
 */
export function inviteStep(myAnswer: string, signedIn: boolean): InviteStep {
  if (!signedIn) return "log-in";
  return myAnswer === "confirmed" || myAnswer === "declined" || myAnswer === "organiser" ? "open-plan" : "answer";
}

// Kept only while the app stays open, between tapping "Log in to answer" and being signed in.
let pending: string | null = null;

export function rememberInvite(token: unknown): void {
  pending = inviteRoute(token);
}

/** Hands the kept invite's screen over once and forgets it. */
export function takePendingInvite(): string | null {
  const mine = pending;
  pending = null;
  return mine;
}
