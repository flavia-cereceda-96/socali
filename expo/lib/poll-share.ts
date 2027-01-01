import { shortDate } from "./dates";
import { t } from "./i18n-core";

/**
 * The line that goes to the clipboard with a poll's link, written for a group chat: it asks for a vote, says no
 * app is needed, and names the closing day when the poll has one.
 */
export function pollShareWords(name: string, deadline: string | null | undefined): string {
  return deadline
    ? t("Help pick {name}! 🗳️ Tap the link and tick what works for you. No app needed. Voting closes {day}.", {
        name,
        day: shortDate(deadline),
      })
    : t("Help pick {name}! 🗳️ Tap the link and tick what works for you. No app needed.", { name });
}
