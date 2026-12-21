import { useDatePalette } from "@/lib/date-palette";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { countryName, HOLIDAY_PAPERS, searchCountries } from "@/lib/holidays";
import { useLanguage, useT } from "@/lib/i18n";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const FOUND = 6;

/**
 * Where the person lives, for the public holidays on their calendar: the country chosen, with a way to turn
 * holidays off, over a search for another country.
 */
export function HolidayCountryPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (country: string | null) => void;
}) {
  const t = useT();
  const holidayPaper = HOLIDAY_PAPERS[useDatePalette()];
  const language = useLanguage();
  const colors = useThemeColors();
  const [query, setQuery] = useState("");
  const typed = query.trim().length > 0;
  const found = useMemo(() => searchCountries(query, language).slice(0, FOUND), [query, language]);
  const chosen = countryName(value, language);

  return (
    <View>
      <View className="min-h-[52px] flex-row items-center gap-item">
        <View className={cn("h-[12px] w-[12px] rounded-full", value ? holidayPaper.paper : "bg-muted")} />
        <Text className="flex-1 text-[17px] leading-[22px]">{value ? chosen : t("No country chosen")}</Text>
        {value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("Don't show holidays")}
            onPress={() => {
              tick();
              onChange(null);
            }}
            className="min-h-[44px] justify-center active:opacity-60"
          >
            <Text className="text-[15px] leading-[20px] text-primary">{t("Don't show holidays")}</Text>
          </Pressable>
        ) : null}
      </View>

      <View className="min-h-[44px] flex-row items-center gap-stack rounded-control bg-input px-inset">
        <SymbolView {...symbolProps("magnifyingglass")} size={18} tintColor={colors.mutedForeground} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          accessibilityLabel={t("Search for a country")}
          placeholder={t("Search for a country")}
          placeholderTextColor={colors.mutedForeground}
          autoCorrect={false}
          returnKeyType="search"
          className="min-h-[44px] flex-1 py-3 text-base text-foreground"
        />
        {typed ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("Clear search")}
            onPress={() => setQuery("")}
            hitSlop={8}
            className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
          >
            <SymbolView {...symbolProps("xmark.circle")} size={18} tintColor={colors.mutedForeground} />
          </Pressable>
        ) : null}
      </View>

      {typed ? (
        <View className="mt-stack">
          {found.map((country) => (
            <Pressable
              key={country.code}
              accessibilityRole="button"
              accessibilityState={{ selected: country.code === value }}
              accessibilityLabel={country[language]}
              onPress={() => {
                tick();
                onChange(country.code);
                setQuery("");
              }}
              className="min-h-[48px] flex-row items-center gap-item active:opacity-60"
            >
              <Text className="flex-1 text-[17px] leading-[22px]" numberOfLines={1}>
                {country[language]}
              </Text>
              {country.code === value ? (
                <SymbolView {...symbolProps("checkmark")} size={16} tintColor={colors.primary} />
              ) : null}
            </Pressable>
          ))}
          {found.length === 0 ? (
            <Text className="py-item text-[15px] leading-[20px] text-muted-foreground">
              {t("No country matches “{query}”.", { query: query.trim() })}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
