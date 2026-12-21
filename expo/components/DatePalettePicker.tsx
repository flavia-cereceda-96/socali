import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { setDatePalette, useDatePalette } from "@/lib/date-palette";
import { DATE_PALETTES, DATE_PALETTE_NAMES, type DatePalette } from "@/lib/day-colors";
import { tick } from "@/lib/haptics";
import { msg, useT } from "@/lib/i18n";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const LABELS: Record<DatePalette, string> = {
  classic: msg("Classic"),
  blues: msg("Blues"),
  greens: msg("Greens"),
  greys: msg("Greys"),
};

/** The colour set of the whole app: its buttons and links, its surfaces and the dates of plans, one row per palette with its four papers; the choice applies at once. */
export function DatePalettePicker() {
  const t = useT();
  const colors = useThemeColors();
  const chosen = useDatePalette();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t("Colors")}>
      {DATE_PALETTE_NAMES.map((name) => (
        <Pressable
          key={name}
          accessibilityRole="radio"
          accessibilityState={{ checked: name === chosen }}
          aria-checked={name === chosen}
          accessibilityLabel={t(LABELS[name])}
          onPress={() => {
            tick();
            setDatePalette(name);
          }}
          className="min-h-[52px] flex-row items-center gap-item active:opacity-60"
        >
          <Text className="flex-1 text-[17px] leading-[22px]">{t(LABELS[name])}</Text>
          <View className="flex-row gap-inline">
            {DATE_PALETTES[name].map((paper) => (
              <View key={paper} className={cn("h-[24px] w-[24px] rounded-full", paper)} />
            ))}
          </View>
          <View className="w-[20px] items-center">
            {name === chosen ? <SymbolView {...symbolProps("checkmark")} size={16} tintColor={colors.primary} /> : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}
