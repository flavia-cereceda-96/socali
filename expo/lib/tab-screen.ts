import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";

import { space } from "./theme";

/**
 * Padding for a tab screen's scroll content. iPhone's tab bar insets the scroll view itself; Android needs the
 * status bar inset, and Quick view also clears its floating bar.
 */
export function useTabScreenPadding() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  return {
    paddingTop: (Platform.OS === "ios" ? 0 : insets.top) + space.inset,
    paddingBottom: clearance + space.group,
  };
}
