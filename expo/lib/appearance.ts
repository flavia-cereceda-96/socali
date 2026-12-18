import AsyncStorage from "@react-native-async-storage/async-storage";
import { colorScheme } from "nativewind";

import { appearanceFor } from "./appearance-choice";
import { useAppColorScheme } from "./theme";

const KEY = "cali.appearance";

/** Applies the saved appearance when the app opens. The phone's own light or dark setting is not followed. */
export async function loadAppearance(): Promise<void> {
  // Light at once, so a phone set to dark does not open the app dark while storage answers.
  colorScheme.set("light");
  try {
    const next = appearanceFor(await AsyncStorage.getItem(KEY));
    if (next === "dark") colorScheme.set("dark");
  } catch {
    // Storage could not be read: the app stays light.
  }
}

/** Switches dark mode on or off and remembers it on this device. */
export function setDarkMode(on: boolean): void {
  colorScheme.set(on ? "dark" : "light");
  void AsyncStorage.setItem(KEY, on ? "dark" : "light").catch(() => undefined);
}

export function useDarkMode(): boolean {
  return useAppColorScheme() === "dark";
}
