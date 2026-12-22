import { Host } from "@expo/ui";
import type { ComponentProps } from "react";

import { useAppColorScheme, useThemeColors } from "@/lib/theme";

type NativeHostProps = ComponentProps<typeof Host>;

/** Expo UI's Host tinted with the app's primary color (SwiftUI tint, Material palette, web stand-ins). */
export function NativeHost({
  seedColor,
  colorScheme,
  ignoreSafeArea,
  ...props
}: NativeHostProps) {
  const colors = useThemeColors();
  const scheme = useAppColorScheme();
  return (
    <Host
      seedColor={seedColor ?? colors.primary}
      colorScheme={colorScheme ?? scheme}
      // A control sized to its content sits in the page's flow. Without this it shifts and shrinks as it scrolls
      // under the title bar or the keyboard, and lands on top of the row next to it.
      ignoreSafeArea={ignoreSafeArea ?? (props.matchContents ? "all" : undefined)}
      {...props}
    />
  );
}
