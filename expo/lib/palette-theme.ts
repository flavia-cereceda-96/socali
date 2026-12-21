import type { DatePalette } from "./day-colors";

/**
 * How the colour set a person picks recolours the whole app: its main colour (buttons, links, the chosen day,
 * the tab in use) and the quiet surfaces behind cards and fields, in both appearances. Classic changes nothing.
 */
export type ThemeTokens = {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  destructive: string;
  destructiveForeground: string;
  border: string;
  input: string;
};

type Scheme = "light" | "dark";

const surfaces = (surface: string, border: string) => ({ card: surface, secondary: surface, muted: surface, input: surface, border });
const night = (background: string, card: string, surface: string, border: string, primary: string) => ({
  background,
  card,
  secondary: surface,
  muted: surface,
  input: surface,
  border,
  primary,
  primaryForeground: background,
});

export const PALETTE_THEMES: Record<DatePalette, Record<Scheme, Partial<ThemeTokens>>> = {
  classic: { light: {}, dark: {} },
  blues: {
    light: { primary: "#1f5fd1", ...surfaces("#f0f5fc", "#e2eaf6") },
    dark: night("#0b1220", "#162036", "#1e2c48", "#2a3a5c", "#8fb8ff"),
  },
  greens: {
    light: { primary: "#1c7a4a", ...surfaces("#f0f8f3", "#e0eee5") },
    dark: night("#0a1811", "#14281e", "#1c3628", "#284836", "#6fdc9f"),
  },
  greys: {
    light: { primary: "#454d5a", ...surfaces("#f3f4f6", "#e5e7eb") },
    dark: night("#111317", "#1c1f25", "#272b33", "#373c46", "#c3cad4"),
  },
};

/** The app's colours for a palette: the base colours with the palette's own laid over them. */
export function paletteTheme<T extends ThemeTokens>(base: T, palette: DatePalette, scheme: Scheme): T {
  return { ...base, ...PALETTE_THEMES[palette][scheme] };
}

/** "#1f5fd1" as the "31 95 209" channels the stylesheet's colour variables hold. */
export function channels(hex: string): string {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16)).join(" ");
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** The stylesheet variables for a set of colours: `--primary-foreground: 255 255 255`, and so on. */
export function themeVariables(colors: ThemeTokens): Record<string, string> {
  return Object.fromEntries(Object.entries(colors).map(([name, hex]) => [`--${kebab(name)}`, channels(hex)]));
}

/** How readable one colour is on another, from 1 (the same) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r = 0, g = 0, b2 = 0] = channels(hex)
      .split(" ")
      .map((n) => Number(n) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
  };
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
