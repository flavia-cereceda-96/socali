/** What a plan's invite link tells the phone app, and where the caller stands with that plan. */
import { z } from "zod/v4";

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether the last part of an invite link has the shape of one; anything else is an old or mistyped link. */
export function isInviteToken(value: string): boolean {
  return TOKEN.test(value);
}

// none: not in the plan yet. pending: invited, no answer yet. organiser: it is the caller's own plan.
export const InviteAnswer = z.enum([
  "none",
  "pending",
  "confirmed",
  "declined",
  "organiser",
]);
export type InviteAnswer = z.infer<typeof InviteAnswer>;

/**
 * Where the caller stands with the plan behind a link. `participantStatus` is their invitation's status, or
 * undefined when they are not in the plan; someone not signed in is never in it.
 */
export function inviteAnswerOf(
  organiserId: string | null,
  userId: string | null,
  participantStatus: string | null | undefined,
): InviteAnswer {
  if (!userId) return "none";
  if (organiserId === userId) return "organiser";
  if (participantStatus == null) return "none";
  return participantStatus === "confirmed" || participantStatus === "declined"
    ? participantStatus
    : "pending";
}

export const Invite = z.object({
  planId: z.uuid(),
  title: z.string(),
  // The organiser's name, else their handle; null when neither is known.
  inviterName: z.string().nullable(),
  // Days as 2027-03-13; null while the date is still open.
  date: z.string().nullable(),
  endDate: z.string().nullable(),
  // 19:00, or null.
  time: z.string().nullable(),
  location: z.string().nullable(),
  // A number only: names are never shown to someone who isn't in the plan.
  goingCount: z.number().int(),
  myAnswer: InviteAnswer,
  // True while the group is still voting on the plan: the caller votes first and answers "going" later.
  pollOpen: z.boolean().optional(),
});
