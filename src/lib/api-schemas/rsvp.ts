/**
 * True the first time a guest answers an invitation, false when they change an answer they already gave.
 * Takes the invitation's status from before the new answer was saved.
 */
export function isFirstReply(previousStatus: string): boolean {
  return !["confirmed", "declined", "maybe"].includes(previousStatus);
}
