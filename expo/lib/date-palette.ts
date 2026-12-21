import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import { DATE_PALETTES, datePaletteFor, type DatePalette } from "./day-colors";

const KEY = "cali.datePalette";

let current: DatePalette = "classic";
const listeners = new Set<() => void>();

const apply = (next: DatePalette) => {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
};

/** Applies the saved date colours when the app opens. */
export async function loadDatePalette(): Promise<void> {
  try {
    apply(datePaletteFor(await AsyncStorage.getItem(KEY)));
  } catch {
    // Storage could not be read: the dates stay classic.
  }
}

/** Switches the date colours at once and remembers the choice on this device. */
export function setDatePalette(next: DatePalette): void {
  apply(next);
  void AsyncStorage.setItem(KEY, next).catch(() => undefined);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const read = () => current;

export function useDatePalette(): DatePalette {
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * The four papers of the person's colour set, for stickers that are not dates: avatars without a photo, group
 * icons, the numbers on Profile. Every paper carries ink lettering.
 */
export function usePapers(): readonly [string, string, string, string] {
  return DATE_PALETTES[useDatePalette()];
}
