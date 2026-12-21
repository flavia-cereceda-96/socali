import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import { updateMe } from "./api.gen";
import { countryForLocale, holidayCountry, reconcileHolidayCountry } from "./holidays";

const KEY = "cali.holidayCountry";

let current: string | null = null;
const listeners = new Set<() => void>();

const apply = (next: string | null) => {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
};

async function chosen(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Applies the country picked on this phone when the app opens. */
export async function loadHolidayCountry(): Promise<void> {
  apply(reconcileHolidayCountry({ chosen: await chosen(), account: null }).use);
}

/** The country this phone is set to, when the calendar has holidays for it: the suggestion before any pick. */
export function deviceCountry(): string | null {
  try {
    return countryForLocale(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return null;
  }
}

/** Sets whose public holidays the calendar shows (null for none), on this phone and, when signed in, the account. */
export function setHolidayCountry(country: string | null, signedIn: boolean): void {
  const next = holidayCountry(country)?.code ?? null;
  apply(next);
  void AsyncStorage.setItem(KEY, next ?? "none").catch(() => undefined);
  // A miss is retried the next time Home loads.
  if (signedIn) void updateMe({ holidayCountry: next }).catch(() => undefined);
}

/** Lines the phone up with the signed-in account: a pick on this phone is saved to it, no pick follows it. */
export async function syncHolidayCountryWithAccount(account: string | null): Promise<void> {
  const { use, saveToAccount } = reconcileHolidayCountry({ chosen: await chosen(), account });
  apply(use);
  if (saveToAccount) await updateMe({ holidayCountry: use }).catch(() => undefined);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const read = () => current;

/** The country whose public holidays the calendar shows, or null for none. */
export function useHolidayCountry(): string | null {
  return useSyncExternalStore(subscribe, read, read);
}
