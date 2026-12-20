import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { dayKey, monthTitle, weekdayLetters, weekdayNames } from "@/lib/dates";
import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

export type YearMonth = { year: number; month: number };


export function addMonths({ year, month }: YearMonth, by: number): YearMonth {
  const d = new Date(year, month + by, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/**
 * A month of days to pick from, past and future alike; days with plans carry a dot. With `friendDots`, a row under
 * each day holds one dot per friend who is busy that day.
 */
export function MonthView({
  month,
  onMonthChange,
  marked,
  selected,
  onSelect,
  weekStartsOnSunday,
  friendDots,
  busyNames,
}: {
  month: YearMonth;
  onMonthChange: (month: YearMonth) => void;
  marked: ReadonlySet<string>;
  selected: string;
  onSelect: (key: string) => void;
  weekStartsOnSunday: boolean;
  /** Dot colour classes for the friends busy on a day; leave out when no friend is compared. */
  friendDots?: ReadonlyMap<string, readonly string[]>;
  /** The names of the friends busy on a day, read out with the day. */
  busyNames?: ReadonlyMap<string, string>;
}) {
  const t = useT();
  const colors = useThemeColors();
  const first = weekStartsOnSunday ? 0 : 1;
  const today = dayKey(new Date());
  const lead = (new Date(month.year, month.month, 1).getDay() - first + 7) % 7;
  const count = new Date(month.year, month.month + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: count }, (_, i) => new Date(month.year, month.month, i + 1)),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  const arrow = (symbol: "chevron.left" | "chevron.right", label: string, by: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tick();
        onMonthChange(addMonths(month, by));
      }}
      className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:bg-secondary"
    >
      <SymbolView {...symbolProps(symbol)} size={20} tintColor={colors.foreground} />
    </Pressable>
  );

  return (
    <View>
      <View className="flex-row items-center">
        <Text accessibilityRole="header" className="flex-1 font-display text-[22px] leading-[28px]">
          {monthTitle(month.year, month.month)}
        </Text>
        {arrow("chevron.left", t("Previous month"), -1)}
        {arrow("chevron.right", t("Next month"), 1)}
      </View>
      <View className="mt-stack flex-row">
        {weekdayLetters().map((_, i) => (
          <View key={i} className="flex-1 items-center" accessibilityLabel={weekdayNames()[(first + i) % 7]}>
            <Text className="text-[13px] text-muted-foreground">{weekdayLetters()[(first + i) % 7]}</Text>
          </View>
        ))}
      </View>
      {weeks.map((week, w) => (
        <View key={w} className="flex-row">
          {week.map((date, d) => {
            if (!date) return <View key={d} className="min-h-[48px] flex-1" />;
            const key = dayKey(date);
            const isSelected = key === selected;
            const hasPlans = marked.has(key);
            const busy = busyNames?.get(key);
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${weekdayNames()[date.getDay()]} ${date.getDate()}${hasPlans ? t(", has plans") : ""}${
                  busy ? t(", {names} busy", { names: busy }) : ""
                }${
                  key === today ? t(", today") : ""
                }`}
                onPress={() => {
                  tick();
                  onSelect(key);
                }}
                className="min-h-[48px] flex-1 items-center justify-center"
              >
                <View
                  className={cn(
                    "h-[40px] w-[40px] items-center justify-center rounded-full",
                    isSelected && "bg-primary",
                  )}
                >
                  <Text
                    className={cn(
                      "text-[17px] leading-[22px]",
                      key === today && "font-display text-primary",
                      isSelected && "font-display text-primary-foreground",
                    )}
                  >
                    {date.getDate()}
                  </Text>
                  <View
                    className={cn(
                      "h-[5px] w-[5px] rounded-full",
                      hasPlans ? (isSelected ? "bg-primary-foreground" : "bg-primary") : "bg-transparent",
                    )}
                  />
                </View>
                {friendDots ? (
                  <View className="h-[6px] flex-row items-center gap-[3px]">
                    {(friendDots.get(key) ?? []).map((dot) => (
                      <View key={dot} className={cn("h-[6px] w-[6px] rounded-full", dot)} />
                    ))}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
