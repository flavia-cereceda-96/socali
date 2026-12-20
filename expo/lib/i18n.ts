import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import { updateMe } from "./api.gen";
import { applyLanguage, getLanguage, isLanguage, reconcileLanguage, subscribeLanguage, t, type Language, type Translate } from "./i18n-core";

export { LANGUAGES, getLanguage, msg, t, type Language } from "./i18n-core";

const KEY = "cali.language";

/** The phone's own language, as a locale such as "es-MX". */
function deviceLocale(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return null;
  }
}

async function chosenLanguage(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Applies the language picked on this phone when the app opens, or the phone's own language before any pick. */
export async function loadLanguage(): Promise<void> {
  applyLanguage(reconcileLanguage({ chosen: await chosenLanguage(), deviceLocale: deviceLocale() }).use);
}

/** Switches the app's language, remembers it on this phone and, when signed in, on the account. */
export function setLanguage(language: Language, signedIn: boolean): void {
  applyLanguage(language);
  void AsyncStorage.setItem(KEY, language).catch(() => undefined);
  // The account's copy decides the language of emails and notifications; a miss is retried at the next sign-in.
  if (signedIn) void updateMe({ language }).catch(() => undefined);
}

/**
 * Lines the phone up with the signed-in account: a language picked on this phone is saved to the account, and a
 * phone with no pick follows what the account chose elsewhere.
 */
export async function syncLanguageWithAccount(account: string): Promise<void> {
  const { use, saveToAccount } = reconcileLanguage({ chosen: await chosenLanguage(), deviceLocale: deviceLocale(), account });
  applyLanguage(use);
  if (saveToAccount) await updateMe({ language: use }).catch(() => undefined);
}

/** The app's language; the screen draws again when it changes. */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage);
}

/** The translate function for a component: `const t = useT()`, then `t("Sign out")`. */
export function useT(): Translate {
  useLanguage();
  return t;
}

export { isLanguage };
