import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { DateField, Toggle } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { msg, useT } from "@/lib/i18n";
import { MAX_TIME_OPTIONS, TIME_CHIPS, clock, toggleTimeChip, type PollDraft, type TimeChip, type TimeDraft } from "@/lib/polls";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { timeRange } from "./VoteParts";

export const CHIP_NAMES: Record<TimeChip, string> = {
  brunch: msg("Brunch"),
  lunch: msg("Lunch"),
  afternoon: msg("Afternoon"),
  evening: msg("Evening"),
};

const at = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h ?? 0, m ?? 0);
};

/** What time could work: quick chips for the usual hours, and any other time. Start and end can be changed after. */
export function PollTimesStep({ draft, onChange }: { draft: PollDraft; onChange: (next: PollDraft) => void }) {
  const t = useT();
  const colors = useThemeColors();
  const [editing, setEditing] = useState<number | null>(null);
  const full = draft.times.length >= MAX_TIME_OPTIONS;
  const setTimes = (times: TimeDraft[]) => onChange({ ...draft, times });
  const update = (index: number, changes: Partial<TimeDraft>) =>
    setTimes(draft.times.map((o, i) => (i === index ? { ...o, ...changes } : o)));

  return (
    <View>
      <Text accessibilityRole="header" className="font-display text-[24px] leading-[30px]">
        {t("What time could work?")}
      </Text>
      <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{t("Tap to add. You can change any time after.")}</Text>

      <View className="mt-inset flex-row flex-wrap gap-stack">
        {TIME_CHIPS.map(({ chip }) => {
          const on = draft.times.some((o) => o.label === chip);
          return (
            <Pressable
              key={chip}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: full && !on }}
              disabled={full && !on}
              onPress={() => {
                tick();
                setEditing(null);
                setTimes(toggleTimeChip(draft.times, chip));
              }}
              className={cn(
                "min-h-[44px] flex-row items-center gap-inline rounded-full px-inset",
                on ? "bg-primary" : "bg-primary/15 active:bg-primary/20",
                full && !on && "opacity-40",
              )}
            >
              {on ? <SymbolView {...symbolProps("checkmark")} size={14} tintColor={colors.primaryForeground} /> : null}
              <Text className={cn("font-display text-[15px] leading-[20px]", on ? "text-primary-foreground" : "text-primary")}>{t(CHIP_NAMES[chip])}</Text>
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: full }}
          disabled={full}
          onPress={() => {
            setTimes([...draft.times, { label: null, start: "18:00", end: null }]);
            setEditing(draft.times.length);
          }}
          className={cn("min-h-[44px] items-center justify-center rounded-full bg-primary/15 px-inset active:bg-primary/20", full && "opacity-40")}
        >
          <Text className="font-display text-[15px] leading-[20px] text-primary">{t("+ Other time")}</Text>
        </Pressable>
      </View>

      <View className="mt-inset gap-stack">
        {draft.times.map((option, index) => {
          const name = option.label ? t(CHIP_NAMES[option.label]) : t("Other time");
          const range = timeRange(option.start, option.end);
          const open = editing === index;
          return (
            <View key={index} className="rounded-control bg-secondary">
              <View className="min-h-[52px] flex-row items-center gap-stack pl-inset">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("{name}, {range}. Change the time", { name, range })}
                  accessibilityState={{ expanded: open }}
                  onPress={() => setEditing(open ? null : index)}
                  className="min-h-[44px] flex-1 flex-row items-center gap-stack active:opacity-60"
                >
                  <Text className="flex-1 font-display text-[17px] leading-[22px]">{name}</Text>
                  <View className="rounded-full bg-background px-item py-[5px]">
                    <Text className="text-[15px] leading-[20px]">{range}</Text>
                  </View>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("Remove {title}", { title: `${name}, ${range}` })}
                  onPress={() => {
                    setEditing(null);
                    setTimes(draft.times.filter((_, i) => i !== index));
                  }}
                  className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
                >
                  <SymbolView {...symbolProps("xmark")} size={16} tintColor={colors.foreground} />
                </Pressable>
              </View>
              {open ? (
                <View className="gap-stack px-inset pb-item">
                  <DateField label={t("Starts")} mode="time" value={at(option.start)} onChange={(next) => update(index, { start: clock(next) })} />
                  <Toggle
                    label={t("Set an end time")}
                    value={option.end !== null}
                    onChange={(on) => update(index, { end: on ? clock(new Date(2000, 0, 1, (at(option.start).getHours() + 2) % 24, at(option.start).getMinutes())) : null })}
                  />
                  {option.end !== null ? (
                    <DateField label={t("Ends")} mode="time" value={at(option.end)} onChange={(next) => update(index, { end: clock(next) })} />
                  ) : null}
                  {option.end !== null && option.end < option.start ? (
                    <Text className="text-[13px] leading-[18px] text-muted-foreground">{t("Ends after midnight, the next day.")}</Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      {full ? (
        <Text accessibilityLiveRegion="polite" className="mt-stack text-[13px] leading-[18px] text-muted-foreground">
          {t("That's 6, the most a vote can have.")}
        </Text>
      ) : null}
    </View>
  );
}
