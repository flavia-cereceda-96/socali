/** Which appearance to open in: light unless the person turned dark mode on in Settings. */
export const appearanceFor = (stored: string | null): "light" | "dark" => (stored === "dark" ? "dark" : "light");
