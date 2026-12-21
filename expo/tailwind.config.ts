import type { Config } from "tailwindcss";

import { radius } from "./lib/radius";

const { hairlineWidth } = require("nativewind/theme");

const semantic = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}", "./lib/**/*.{js,jsx,ts,tsx}"],
  // Must stay "class": with the default "media", NativeWind's web startup colorScheme.set throws → blank screen.
  // Switch schemes with colorScheme.set from nativewind; never change this flag.
  darkMode: "class",
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        background: semantic("background"),
        foreground: semantic("foreground"),
        card: { DEFAULT: semantic("card"), foreground: semantic("card-foreground") },
        primary: { DEFAULT: semantic("primary"), foreground: semantic("primary-foreground") },
        secondary: { DEFAULT: semantic("secondary"), foreground: semantic("secondary-foreground") },
        muted: { DEFAULT: semantic("muted"), foreground: semantic("muted-foreground") },
        destructive: { DEFAULT: semantic("destructive"), foreground: semantic("destructive-foreground") },
        border: semantic("border"),
        input: semantic("input"),
        // Sticker papers: fixed in both appearances, always with ink lettering.
        ink: "#1f1640",
        mint: { DEFAULT: "#c9f7dd", strong: "#6feba0", ink: "#24503a" },
        lime: "#d4f06a",
        peach: "#ffd6cc",
        lilac: "#ebe5ff",
        grape: "#5b34e8",
        // Waiting for an answer (lib/rsvp.ts), beside mint for going and peach for can't go.
        butter: "#ffe59a",
        // Date palettes a person can pick in Settings (lib/day-colors.ts).
        sky: "#cfe6ff",
        periwinkle: "#d9defd",
        aqua: "#bfecf2",
        azure: "#a6cdf5",
        moss: "#dde8b0",
        sage: "#c5d9c8",
        fern: "#a9dcab",
        fog: "#e4e7eb",
        stone: "#cbd0d8",
        ash: "#dedad3",
        slate: "#b6bec9",
        // The next-plan card on Home, one per date palette after grape; each carries white lettering.
        cobalt: "#1f5fd1",
        pine: "#1c7a4a",
        graphite: "#454d5a",
        // Dots for friends' busy days on Calendar (lib/availability.ts): readable on the page in both appearances.
        // Public holidays on Calendar (lib/holidays.ts): one yellow per colour set, tuned to sit with its papers; ink lettering.
        sun: { DEFAULT: "#ffd84d", cool: "#f4e08f", gold: "#f0d860", sand: "#e0cfa0" },
        coral: "#f2674a",
        teal: "#12a594",
        ocean: "#2f8fe0",
      },
      fontFamily: { sans: ["DMSans_400Regular"], strong: ["DMSans_500Medium"], display: ["DMSans_700Bold"] },
      // Spacing steps (Space and rhythm): gap-item, px-margin, mt-group, pt-pause, …; mirrored as `space` in lib/theme.ts.
      spacing: { inline: "4px", stack: "8px", item: "12px", inset: "16px", margin: "20px", group: "32px", pause: "48px", hero: "96px" },
      borderWidth: { hairline: hairlineWidth() },
      height: { hairline: hairlineWidth() },
      borderRadius: {
        control: `${radius.control}px`,
        card: `${radius.card}px`,
        hero: `${radius.hero}px`,
      },
    },
  },
  plugins: [],
} satisfies Config;
