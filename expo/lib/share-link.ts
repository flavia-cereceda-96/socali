import { Platform, Share } from "react-native";

export type ShareOutcome = "shared" | "dismissed" | "failed";

/**
 * Opens the phone's share sheet with a line of text and a link. "dismissed" is the person closing the sheet,
 * which is not an error; "failed" is the sheet not opening at all.
 */
export async function shareLink(text: string, url: string): Promise<ShareOutcome> {
  try {
    // iPhone takes the link on its own, so apps can show it as a link; elsewhere it travels in the text.
    const result = await Share.share(Platform.OS === "ios" ? { message: text, url } : { message: `${text}\n${url}` });
    return result.action === Share.sharedAction ? "shared" : "dismissed";
  } catch (error) {
    return error instanceof Error && error.name === "AbortError" ? "dismissed" : "failed";
  }
}
