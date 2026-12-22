import { es } from "./locales/es";
import { de } from "./locales/de";
import { fr } from "./locales/fr";
import { nl } from "./locales/nl";

/** The languages the app is written in, each under its own name. English is the text in the code itself. */
export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "nl", name: "Nederlands" },
  { code: "de", name: "Deutsch" },
] as const;

export type Language = (typeof LANGUAGES)[number]["code"];

const DICTIONARIES: Record<Language, Record<string, string>> = { en: {}, es, fr, nl, de };

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && LANGUAGES.some((l) => l.code === value);
}

/** The app language for a locale such as "es-MX"; English when the app is not written in it. */
export function languageForLocale(locale: string | null | undefined): Language {
  const code = (locale ?? "").toLowerCase().split(/[-_]/)[0];
  return isLanguage(code) ? code : "en";
}

/**
 * Which language the app opens in, and whether the account should be told. A language picked on this phone wins;
 * without one, a language the account already chose elsewhere (anything but the default English) is followed, and
 * otherwise the phone's own language is used.
 */
export function reconcileLanguage(input: {
  chosen: string | null | undefined;
  deviceLocale: string | null | undefined;
  account?: string | null | undefined;
}): { use: Language; saveToAccount: boolean } {
  const account = isLanguage(input.account) ? input.account : undefined;
  const use = isLanguage(input.chosen)
    ? input.chosen
    : account && account !== "en"
      ? account
      : languageForLocale(input.deviceLocale);
  return { use, saveToAccount: input.account !== undefined && use !== account };
}

/** The text in a language, with `{name}` places filled in. A text with no translation stays English. */
export function translate(language: Language, text: string, values?: Record<string, string | number>): string {
  const found = DICTIONARIES[language][text] ?? text;
  return values ? found.replace(/\{(\w+)\}/g, (whole, key: string) => String(values[key] ?? whole)) : found;
}

let current: Language = "en";
const listeners = new Set<() => void>();

export const getLanguage = (): Language => current;
export function applyLanguage(language: Language): void {
  if (language === current) return;
  current = language;
  for (const listener of listeners) listener();
}
export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The text in the app's current language. Inside a component, take it from `useT()` so the screen follows a change. */
export const t = (text: string, values?: Record<string, string | number>): string => translate(current, text, values);
export type Translate = typeof t;

/** Marks a text kept in a list outside a component, so it is translated where it is shown: `t(item.label)`. */
export const msg = (text: string): string => text;
