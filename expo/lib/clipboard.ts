import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

// Copying arrives with the next version of the installed app: until then this module is missing there.
const available = Platform.OS === "web" || requireOptionalNativeModule("ExpoClipboard") !== null;

/* eslint-disable @typescript-eslint/no-require-imports */
const Clipboard = available ? (require("expo-clipboard") as typeof import("expo-clipboard")) : null;
/* eslint-enable @typescript-eslint/no-require-imports */

export const copyingAvailable = available;

/** Puts text on the phone's clipboard. Resolves false when it could not be copied. */
export async function copyText(text: string): Promise<boolean> {
  if (!Clipboard) return false;
  try {
    return await Clipboard.setStringAsync(text);
  } catch {
    return false;
  }
}
