import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, expect, test } from "bun:test";

import { dayLabel, dayTag, lastSeenLabel, monthInSentence, monthTitle } from "./dates";
import { applyLanguage, languageForLocale, reconcileLanguage, translate } from "./i18n-core";
import { es } from "./locales/es";
import { de } from "./locales/de";
import { fr } from "./locales/fr";
import { nl } from "./locales/nl";

afterEach(() => applyLanguage("en"));

test("text is shown in the chosen language, with names filled in", () => {
  expect(translate("es", "Sign out")).toBe("Cerrar sesión");
  expect(translate("fr", "Sign out")).toBe("Se déconnecter");
  expect(translate("en", "Sign out")).toBe("Sign out");
  expect(translate("es", "You joined {name} 🎉", { name: "Brunch club" })).toBe("Te uniste a Brunch club 🎉");
});

test("a phone in a language the app has opens in it; any other opens in English", () => {
  expect(languageForLocale("es-MX")).toBe("es");
  expect(languageForLocale("fr_CA")).toBe("fr");
  expect(languageForLocale("de-DE")).toBe("de");
  expect(languageForLocale("nl-NL")).toBe("nl");
  expect(languageForLocale("pt-BR")).toBe("en");
  expect(languageForLocale(null)).toBe("en");
});

test("the language picked on this phone wins and is saved to the account", () => {
  expect(reconcileLanguage({ chosen: "fr", deviceLocale: "en-US", account: "en" })).toEqual({ use: "fr", saveToAccount: true });
  expect(reconcileLanguage({ chosen: "es", deviceLocale: "en-US", account: "es" })).toEqual({ use: "es", saveToAccount: false });
});

test("with no pick on this phone, a language chosen on the account is followed, else the phone's own", () => {
  expect(reconcileLanguage({ chosen: null, deviceLocale: "en-US", account: "es" })).toEqual({ use: "es", saveToAccount: false });
  expect(reconcileLanguage({ chosen: null, deviceLocale: "fr-FR", account: "en" })).toEqual({ use: "fr", saveToAccount: true });
  // Signed out: nothing to save.
  expect(reconcileLanguage({ chosen: null, deviceLocale: "es-ES" })).toEqual({ use: "es", saveToAccount: false });
});

test("dates follow the chosen language", () => {
  const today = new Date(2026, 11, 18);
  applyLanguage("es");
  expect(dayLabel("2026-12-18", today)).toBe("Hoy");
  expect(dayLabel("2026-12-20", today)).toBe("Dom 20 dic");
  expect(dayTag("2026-12-26")).toBe("SÁB");
  expect(monthInSentence(today)).toBe("diciembre");
  expect(monthTitle(2026, 11)).toBe("Diciembre 2026");
  expect(lastSeenLabel("2026-11-13", today)).toBe("Os visteis hace 5 semanas");
  applyLanguage("fr");
  expect(dayLabel("2026-12-19", today)).toBe("Demain");
  expect(dayTag("2026-12-20")).toBe("DIM");
  expect(dayTag("2027-02-10")).toBe("MER");
  expect(monthInSentence(new Date(2027, 1, 10))).toBe("février");
});

/** Every text the screens pass to `t()` or `msg()`. */
function textsInCode(): string[] {
  const root = join(import.meta.dir, "..");
  const texts = new Set<string>();
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "locales") walk(path);
      } else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith(".test.ts")) {
        for (const match of readFileSync(path, "utf8").matchAll(/(?<![\w.])(?:t|msg)\(\s*("(?:[^"\\]|\\.)*")/g)) {
          texts.add(JSON.parse(match[1] ?? '""') as string);
        }
      }
    }
  };
  for (const dir of ["app", "components", "lib"]) walk(join(root, dir));
  return [...texts];
}

test("every text on screen has a Spanish, French, Dutch and German version, with the same names to fill in", () => {
  const texts = textsInCode();
  expect(texts.length).toBeGreaterThan(300);
  const places = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();
  for (const [name, words] of [["Spanish", es], ["French", fr], ["Dutch", nl], ["German", de]] as const) {
    expect({ language: name, missing: texts.filter((text) => !words[text]) }).toEqual({ language: name, missing: [] });
    expect({ language: name, wrong: texts.filter((text) => places(words[text] ?? "") !== places(text)) }).toEqual({ language: name, wrong: [] });
  }
});

test("the app reads in Dutch and German, dates included", () => {
  expect(translate("nl", "Sign out")).toBe("Uitloggen");
  expect(translate("de", "Sign out")).toBe("Abmelden");
  applyLanguage("nl");
  expect(dayTag("2026-12-26")).toBe("ZA");
  expect(monthTitle(2026, 11)).toBe("December 2026");
  applyLanguage("de");
  expect(dayTag("2026-12-26")).toBe("SA");
  expect(monthInSentence(new Date(2026, 11, 1))).toBe("Dezember");
});
