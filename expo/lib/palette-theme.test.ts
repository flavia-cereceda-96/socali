import { expect, test } from "bun:test";

import { DATE_PALETTE_NAMES } from "./day-colors";
import { channels, contrast, paletteTheme, themeVariables, type ThemeTokens } from "./palette-theme";

const light: ThemeTokens = {
  background: "#ffffff", foreground: "#1f1640", card: "#f4f2fa", cardForeground: "#1f1640", primary: "#5b34e8",
  primaryForeground: "#ffffff", secondary: "#f4f2fa", secondaryForeground: "#1f1640", muted: "#f4f2fa",
  mutedForeground: "#5e5873", destructive: "#b3261e", destructiveForeground: "#ffffff", border: "#ece8f5", input: "#f4f2fa",
};
const dark: ThemeTokens = {
  background: "#120c29", foreground: "#f4f2fa", card: "#1f1640", cardForeground: "#f4f2fa", primary: "#a792ff",
  primaryForeground: "#120c29", secondary: "#2a2050", secondaryForeground: "#f4f2fa", muted: "#2a2050",
  mutedForeground: "#b3acc9", destructive: "#ff7a70", destructiveForeground: "#120c29", border: "#332a5c", input: "#2a2050",
};

test("classic keeps the app's own colours; the other palettes change its main colour", () => {
  expect(paletteTheme(light, "classic", "light")).toEqual(light);
  expect(paletteTheme(light, "blues", "light").primary).toBe("#1f5fd1");
  expect(paletteTheme(light, "greens", "light").primary).toBe("#1c7a4a");
  expect(paletteTheme(light, "greys", "light").primary).toBe("#454d5a");
});

test("in every palette and appearance, text stays readable on buttons, on the page and on cards", () => {
  for (const name of DATE_PALETTE_NAMES) {
    for (const [scheme, base] of [["light", light], ["dark", dark]] as const) {
      const colors = paletteTheme(base, name, scheme);
      const where = `${name} ${scheme}`;
      expect({ where, ok: contrast(colors.primaryForeground, colors.primary) >= 4.5 }).toEqual({ where, ok: true });
      expect({ where, ok: contrast(colors.primary, colors.background) >= 4.5 }).toEqual({ where, ok: true });
      expect({ where, ok: contrast(colors.foreground, colors.card) >= 4.5 }).toEqual({ where, ok: true });
      expect({ where, ok: contrast(colors.mutedForeground, colors.secondary) >= 4.5 }).toEqual({ where, ok: true });
    }
  }
});

test("colours reach the stylesheet as channel variables", () => {
  expect(channels("#1f5fd1")).toBe("31 95 209");
  expect(themeVariables(light)["--primary-foreground"]).toBe("255 255 255");
  expect(themeVariables(light)["--muted-foreground"]).toBe("94 88 115");
});
