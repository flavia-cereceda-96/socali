import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { SegmentedControl } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { countFreeFriends, countFreeFriendsByDay } from "@/lib/api.gen";
import { addDays, dayKey, monthTitle, rangeLabel, weekdayLetters } from "@/lib/dates";
import { tick } from "@/lib/haptics";
import { useT } from "@/lib/i18n";
import { MAX_DAY_OPTIONS, freeLegend, freeLevel, toggleDay, type DayDraft, type PollDraft } from "@/lib/polls";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const LEVEL_PAPER = { most: "bg-mint-strong", half: "bg-butter", few: "bg-peach" } as const;
const optionKey = (d: DayDraft) => `${d.first}|${d.last ?? ""}`;

/**
 * Which days could work: a month where each day shows how many invited friends are free. Any day can be chosen,
 * also one where few are free. For a trip, the first and the last day are tapped.
 */
export function PollDaysStep({
  draft,
  onChange,
  invited,
  sample,
}: {
  draft: PollDraft;
  onChange: (next: PollDraft) => void;
  invited: string[];
  sample: boolean;
}) {
  const t = useT();
  const colors = useThemeColors();
  const today = new Date();
  const todayKey = dayKey(today);
  const [month, setMonth] = useState(() => ({ year: today.getFullYear(), month: today.getMonth() }));
  // Several days: the first day tapped, waiting for the last.
  const [start, setStart] = useState<string | null>(null);
  const [byDay, setByDay] = useState<Record<string, number>>({});
  const [byOption, setByOption] = useState<Record<string, number>>({});
  const counting = invited.length > 0 && !sample;
  const total = invited.length;

  const first = new Date(month.year, month.month, 1);
  const daysInMonth = new Date(month.year, month.month + 1, 0).getDate();
  // Weeks start on Monday.
  const lead = (first.getDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => dayKey(new Date(month.year, month.month, i + 1))),
  ];
  const letters = weekdayLetters();
  const weekdays = [1, 2, 3, 4, 5, 6, 0].map((d) => letters[d] ?? "");

  // How many invited friends are free on each day of the month shown. Numbers only.
  const friendKey = invited.join(",");
  useEffect(() => {
    if (!counting) return;
    let current = true;
    const from = dayKey(new Date(month.year, month.month, 1));
    const to = dayKey(new Date(month.year, month.month, daysInMonth));
    countFreeFriendsByDay({ friendIds: invited.slice(0, 50), from, to })
      .then((counted) => {
        if (current) setByDay((known) => ({ ...known, ...Object.fromEntries(counted.days.map((d) => [d.date, d.free])) }));
      })
      // Not knowing who is free never stops the poll from being made.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [counting, friendKey, month.year, month.month]);

  // The chosen options: a friend counts as free only when free on every day of the option.
  const optionsKey = draft.days.map(optionKey).join(",");
  useEffect(() => {
    if (!counting || draft.days.length === 0) return;
    let current = true;
    countFreeFriends({
      friendIds: invited.slice(0, 50),
      options: draft.days.map((d) => ({ date: d.first, ...(d.last && d.last > d.first ? { endDate: d.last } : {}) })),
    })
      .then((counted) => {
        if (current) setByOption(Object.fromEntries(draft.days.map((d, i) => [optionKey(d), counted.options[i]?.free ?? 0])));
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [counting, friendKey, optionsKey]);

  const chosen = (key: string) => draft.days.some((d) => key >= d.first && key <= (d.last ?? d.first));
  const full = draft.days.length >= MAX_DAY_OPTIONS;

  const tap = (key: string) => {
    tick();
    if (!draft.severalDays) {
      onChange({ ...draft, days: toggleDay(draft.days, { first: key, last: null }) });
      return;
    }
    // A tap on a day of an option that is already there takes that option away.
    const covering = draft.days.find((d) => key >= d.first && key <= (d.last ?? d.first));
    if (!start && covering) {
      onChange({ ...draft, days: draft.days.filter((d) => d !== covering) });
      return;
    }
    if (!start || key < start) {
      setStart(key);
      return;
    }
    onChange({ ...draft, days: toggleDay(draft.days, { first: start, last: key > start ? key : null }) });
    setStart(null);
  };

  const move = (by: number) => {
    const next = new Date(month.year, month.month + by, 1);
    setMonth({ year: next.getFullYear(), month: next.getMonth() });
  };
  const canGoBack = month.year > today.getFullYear() || month.month > today.getMonth();
  const legend = freeLegend(total);

  return (
    <View>
      <Text accessibilityRole="header" className="font-display text-[24px] leading-[30px]">
        {t("Which days could work?")}
      </Text>
      <View className="mt-item">
        <SegmentedControl
          options={[
            { label: t("One day"), value: "one" },
            { label: t("Several days"), value: "several" },
          ]}
          value={draft.severalDays ? "several" : "one"}
          onChange={(value) => {
            setStart(null);
            // Days and trips don't mix in one vote: switching starts the list again.
            onChange({ ...draft, severalDays: value === "several", days: [] });
          }}
        />
      </View>

      <View className="mt-inset flex-row items-center">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Previous month")}
          accessibilityState={{ disabled: !canGoBack }}
          disabled={!canGoBack}
          onPress={() => move(-1)}
          className={cn("h-[44px] w-[44px] items-center justify-center rounded-full bg-secondary active:bg-muted", !canGoBack && "opacity-40")}
        >
          <SymbolView {...symbolProps("chevron.left")} size={18} tintColor={colors.foreground} />
        </Pressable>
        <Text accessibilityRole="header" className="flex-1 text-center font-display text-[17px] leading-[22px]">
          {monthTitle(month.year, month.month)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Next month")}
          onPress={() => move(1)}
          className="h-[44px] w-[44px] items-center justify-center rounded-full bg-secondary active:bg-muted"
        >
          <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={colors.foreground} />
        </Pressable>
      </View>

      <View className="mt-stack flex-row">
        {weekdays.map((letter, i) => (
          <Text key={i} className="flex-1 text-center text-[12px] leading-[16px] text-muted-foreground">
            {letter}
          </Text>
        ))}
      </View>
      <View className="mt-inline flex-row flex-wrap">
        {cells.map((key, i) => {
          if (!key) return <View key={`gap-${i}`} style={{ width: `${100 / 7}%` }} />;
          const past = key < todayKey;
          const on = chosen(key) || key === start;
          const free = counting ? byDay[key] : undefined;
          const level = free === undefined ? null : freeLevel(free, total);
          const day = Number(key.slice(8));
          return (
            <View key={key} style={{ width: `${100 / 7}%` }} className="p-[2px]">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: on, disabled: past || (full && !on && !start) }}
                accessibilityLabel={[
                  rangeLabel(key, null),
                  free !== undefined ? t("{free} of {total} friends free", { free, total }) : null,
                  on ? t("chosen") : null,
                ]
                  .filter(Boolean)
                  .join(", ")}
                disabled={past || (full && !on && !start)}
                onPress={() => tap(key)}
                className={cn(
                  "min-h-[46px] items-center justify-center rounded-[12px]",
                  on ? "bg-primary" : level ? LEVEL_PAPER[level] : "bg-secondary",
                  past && "opacity-30",
                )}
              >
                <Text
                  className={cn("font-display text-[15px] leading-[18px]", on ? "text-primary-foreground" : level ? "text-ink" : "text-foreground")}
                >
                  {day}
                </Text>
                {free !== undefined ? (
                  <Text className={cn("text-[11px] leading-[13px]", on ? "text-primary-foreground" : "text-ink")}>{free}</Text>
                ) : null}
              </Pressable>
            </View>
          );
        })}
      </View>

      {counting ? (
        <View className="mt-stack flex-row flex-wrap gap-item">
          {(
            [
              ["bg-mint-strong", legend.most[0] === legend.most[1] ? t("{n} free", { n: legend.most[1] }) : t("{from}–{to} free", { from: legend.most[0], to: legend.most[1] })],
              legend.half ? ["bg-butter", legend.half[0] === legend.half[1] ? String(legend.half[0]) : `${legend.half[0]}–${legend.half[1]}`] : null,
              legend.few !== null ? ["bg-peach", t("{n} or fewer", { n: legend.few })] : null,
            ] as ([string, string] | null)[]
          ).map((entry) =>
            entry ? (
              <View key={entry[0]} className="flex-row items-center gap-inline">
                <View className={cn("h-[12px] w-[12px] rounded-[4px]", entry[0])} />
                <Text className="text-[12px] leading-[16px] text-muted-foreground">{entry[1]}</Text>
              </View>
            ) : null,
          )}
        </View>
      ) : (
        <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">{t("Invite friends to see who's free.")}</Text>
      )}

      <View className="mt-inset gap-stack">
        {draft.days.map((option) => {
          const label = rangeLabel(option.first, option.last);
          const free = counting ? byOption[optionKey(option)] : undefined;
          const level = free === undefined ? null : freeLevel(free, total);
          return (
            <View key={optionKey(option)} className="min-h-[52px] flex-row items-center gap-stack rounded-control bg-secondary pl-inset">
              <Text className="flex-1 font-display text-[17px] leading-[22px]">{label}</Text>
              {free !== undefined && level ? (
                <View className={cn("rounded-full px-stack py-[3px]", LEVEL_PAPER[level])}>
                  <Text className="text-[12px] leading-[16px] text-ink">
                    {free === total ? t("All {total} free", { total }) : t("{free} of {total} free", { free, total })}
                  </Text>
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Remove {title}", { title: label })}
                onPress={() => onChange({ ...draft, days: draft.days.filter((d) => d !== option) })}
                className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
              >
                <SymbolView {...symbolProps("xmark")} size={16} tintColor={colors.foreground} />
              </Pressable>
            </View>
          );
        })}
      </View>
      <Text accessibilityLiveRegion="polite" className="mt-stack text-[13px] leading-[18px] text-muted-foreground">
        {full
          ? t("That's 6, the most a vote can have.")
          : draft.severalDays
            ? start
              ? t("Now tap the last day.")
              : draft.days.length > 0
                ? t("Tap the first and the last day to add another one.")
                : t("Tap the first and the last day.")
            : draft.days.length > 0
              ? t("Tap another day to add it.")
              : t("Tap the days that could work.")}
      </Text>
    </View>
  );
}
