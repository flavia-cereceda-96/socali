import { useDatePalette } from "@/lib/date-palette";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { dayKey, monthNames, monthTitle, weekdayLetters, weekdayNames } from "@/lib/dates";
import { tick } from "@/lib/haptics";
import { HOLIDAY_PAPERS } from "@/lib/holidays";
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
 * A month of days to pick from, past and future alike; days with plans carry a dot. Tapping the month's title swaps
 * the days for a year and its twelve months, to jump straight to any month. With `friendDots`, a row under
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
  blocked,
  busyNames,
  holidays,
  longWeekends,
  papers,
}: {
  month: YearMonth;
  onMonthChange: (month: YearMonth) => void;
  marked: ReadonlySet<string>;
  selected: string;
  onSelect: (key: string) => void;
  weekStartsOnSunday: boolean;
  /**
   * Classes of the dot for each friend busy on a day: filled when busy all day, an outline when busy for some
   * hours only. Leave out when no friend is compared.
   */
  friendDots?: ReadonlyMap<string, readonly string[]>;
  /** Days the person marked as unavailable as a whole; drawn on a quiet ground and read out with the day. */
  blocked?: ReadonlySet<string>;
  /** The names of the friends busy on a day, read out with the day. */
  busyNames?: ReadonlyMap<string, string>;
  /** The public holidays of the month, by day; each takes the holiday paper and is read out with the day. */
  holidays?: ReadonlyMap<string, string>;
  /** Every day of a long weekend; the whole stretch is joined by a band of the holiday paper. */
  longWeekends?: ReadonlySet<string>;
  /** The paper of each day with plans, from the person's colour set; such a day is drawn on its paper. */
  papers?: ReadonlyMap<string, string>;
}) {
  const t = useT();
  const holidayPaper = HOLIDAY_PAPERS[useDatePalette()];
  const colors = useThemeColors();
  const first = weekStartsOnSunday ? 0 : 1;
  const today = dayKey(new Date());
  const now = new Date();
  // The month chooser: closed, or open on the year whose months are listed.
  const [choosingYear, setChoosingYear] = useState<number | null>(null);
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
        if (choosingYear !== null) setChoosingYear(choosingYear + by);
        else onMonthChange(addMonths(month, by));
      }}
      className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:bg-secondary"
    >
      <SymbolView {...symbolProps(symbol)} size={20} tintColor={colors.foreground} />
    </Pressable>
  );

  return (
    <View>
      <View className="flex-row items-center">
        <View className="flex-1 flex-row">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: choosingYear !== null }}
            accessibilityLabel={`${monthTitle(month.year, month.month)}. ${t("Choose a month")}`}
            onPress={() => {
              tick();
              setChoosingYear(choosingYear === null ? month.year : null);
            }}
            className="min-h-[44px] flex-row items-center gap-inline active:opacity-60"
          >
            <Text className="font-display text-[22px] leading-[28px]">
              {choosingYear === null ? monthTitle(month.year, month.month) : String(choosingYear)}
            </Text>
            <SymbolView
              {...symbolProps(choosingYear === null ? "chevron.down" : "chevron.up")}
              size={16}
              tintColor={colors.foreground}
            />
          </Pressable>
        </View>
        {arrow("chevron.left", choosingYear === null ? t("Previous month") : t("Previous year"), -1)}
        {arrow("chevron.right", choosingYear === null ? t("Next month") : t("Next year"), 1)}
      </View>
      {choosingYear !== null ? (
        <View className="mt-stack flex-row flex-wrap">
          {monthNames().map((name, index) => {
            const shown = choosingYear === month.year && index === month.month;
            const current = choosingYear === now.getFullYear() && index === now.getMonth();
            return (
              <View key={index} className="w-1/3 p-inline">
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: shown }}
                  accessibilityLabel={monthTitle(choosingYear, index)}
                  onPress={() => {
                    tick();
                    onMonthChange({ year: choosingYear, month: index });
                    setChoosingYear(null);
                  }}
                  className={cn(
                    "min-h-[48px] items-center justify-center rounded-control active:opacity-60",
                    shown ? "bg-primary" : "bg-secondary",
                  )}
                >
                  <Text
                    className={cn(
                      "text-[17px] leading-[22px]",
                      current && "font-display text-primary",
                      shown && "font-display text-primary-foreground",
                    )}
                  >
                    {name}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : (
        <>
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
            const holiday = holidays?.get(key);
            // A holiday keeps its own paper; any other day with plans takes the paper of its date.
            const paper = holiday ? holidayPaper.paper : hasPlans ? papers?.get(key) : undefined;
            const isBlocked = blocked?.has(key) ?? false;
            // A long weekend is one band across its days, rounded where it starts, ends or meets the edge of the week.
            const inWeekend = longWeekends?.has(key) ?? false;
            const before = week[d - 1];
            const after = week[d + 1];
            const bandStarts = !before || !longWeekends?.has(dayKey(before));
            const bandEnds = !after || !longWeekends?.has(dayKey(after));
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${weekdayNames()[date.getDay()]} ${date.getDate()}${hasPlans ? t(", has plans") : ""}${
                  busy ? t(", {names} busy", { names: busy }) : ""
                }${isBlocked ? t(", unavailable") : ""}${holiday ? `, ${holiday}` : ""}${inWeekend ? t(", long weekend") : ""}${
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
                    "h-[40px] items-center self-stretch",
                    inWeekend && holidayPaper.band,
                    inWeekend && bandStarts && "rounded-l-full",
                    inWeekend && bandEnds && "rounded-r-full",
                  )}
                >
                <View
                  className={cn(
                    "h-[40px] w-[40px] items-center justify-center rounded-full",
                    paper ?? (isBlocked ? "bg-secondary" : undefined),
                    isSelected && "bg-primary",
                  )}
                >
                  <Text
                    className={cn(
                      "text-[17px] leading-[22px]",
                      // Papers are the same in both appearances, so their lettering is always ink.
                      paper && "text-ink",
                      !paper && isBlocked && "text-muted-foreground line-through",
                      key === today && (paper ? "font-display" : "font-display text-primary"),
                      isSelected && "font-display text-primary-foreground",
                    )}
                  >
                    {date.getDate()}
                  </Text>
                  <View
                    className={cn(
                      "h-[5px] w-[5px] rounded-full",
                      hasPlans && (holiday || !paper || isSelected)
                        ? isSelected
                          ? "bg-primary-foreground"
                          : holiday
                            ? "bg-ink"
                            : "bg-primary"
                        : "bg-transparent",
                    )}
                  />
                </View>
                </View>
                {friendDots ? (
                  <View className="h-[7px] flex-row items-center gap-[3px]">
                    {(friendDots.get(key) ?? []).map((dot) => (
                      <View key={dot} className={cn("h-[7px] w-[7px] rounded-full", dot)} />
                    ))}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
        </>
      )}
    </View>
  );
}
