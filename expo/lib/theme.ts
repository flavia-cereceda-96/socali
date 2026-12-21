import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

import { useDatePalette } from "./date-palette";
import type { DatePalette } from "./day-colors";
import { paletteTheme, themeVariables, type ThemeTokens } from "./palette-theme";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#ffffff",
    foreground: "#1f1640",
    card: "#f4f2fa",
    cardForeground: "#1f1640",
    primary: "#5b34e8",
    primaryForeground: "#ffffff",
    secondary: "#f4f2fa",
    secondaryForeground: "#1f1640",
    muted: "#f4f2fa",
    mutedForeground: "#5e5873",
    destructive: "#b3261e",
    destructiveForeground: "#ffffff",
    border: "#ece8f5",
    input: "#f4f2fa",
  },
  dark: {
    background: "#120c29",
    foreground: "#f4f2fa",
    card: "#1f1640",
    cardForeground: "#f4f2fa",
    primary: "#a792ff",
    primaryForeground: "#120c29",
    secondary: "#2a2050",
    secondaryForeground: "#f4f2fa",
    muted: "#2a2050",
    mutedForeground: "#b3acc9",
    destructive: "#ff7a70",
    destructiveForeground: "#120c29",
    border: "#332a5c",
    input: "#2a2050",
  },
} as const;

// Cali's idea: plans are paper stickers on a white door; they stick, tilt a little, and carry faces.
// Sticker papers keep their colour in both appearances, with ink lettering on them.
export const sticker = {
  ink: "#1f1640",
  purple: "#5b34e8",
  mint: "#c9f7dd",
  mintStrong: "#6feba0",
  lime: "#d4f06a",
  peach: "#ffd6cc",
  lilac: "#ebe5ff",
  white: "#ffffff",
} as const;

// Depth under a sticker: one soft, low shadow.
export const depth = {
  sticker: { boxShadow: "0 10px 24px rgba(31, 22, 64, 0.16)" },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = ThemeTokens;

/** The app's colours in one appearance, recoloured by the colour set the person picked (lib/palette-theme.ts). */
export const themeColors = (scheme: ColorScheme, colorSet: DatePalette): ThemeColors =>
  paletteTheme<ThemeTokens>(palette[scheme], colorSet, scheme);

/** The same colours as stylesheet variables, laid over global.css at the root so every class follows the pick. */
export const themeVars = (scheme: ColorScheme, colorSet: DatePalette) => themeVariables(themeColors(scheme, colorSet));

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return themeColors(useAppColorScheme(), useDatePalette());
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

/** The navigator's colours for an appearance and the person's colour set. */
export function navigationTheme(scheme: ColorScheme, colorSet: DatePalette = "classic"): Theme {
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  const colors = themeColors(scheme, colorSet);
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light"),
  dark: navigationTheme("dark"),
};
