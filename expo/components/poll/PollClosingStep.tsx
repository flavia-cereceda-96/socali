import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { DateField, Toggle } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { addDays, dayKey, parseDay, shortDate, weekdayNames, monthNames } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import { dayBeforeReminderPossible, firstProposedDay, type PollDraft } from "@/lib/polls";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** When voting closes, who is reminded, and whether friends can add their own options. */
export function PollClosingStep({ draft, onChange }: { draft: PollDraft; onChange: (next: PollDraft) => void }) {
  const t = useT();
  const colors = useThemeColors();
  const today = new Date();
  const todayKey = dayKey(today);
  const tomorrow = dayKey(addDays(today, 1));
  const first = firstProposedDay(draft);
  const quick = [
    { label: t("Tomorrow"), day: tomorrow },
    { label: t("In 3 days"), day: dayKey(addDays(today, 3)) },
    { label: t("In a week"), day: dayKey(addDays(today, 7)) },
  ];
  // "Pick a day" stays chosen while the day picked isn't one of the quick ones.
  const [picking, setPicking] = useState(() => !!draft.deadline && !quick.some((q) => q.day === draft.deadline));
  const tooLate = (day: string) => !!first && day > first;
  const setDeadline = (deadline: string | null) => onChange({ ...draft, deadline });
  const deadline = draft.deadline;
  const late = !!deadline && tooLate(deadline);

  const chip = (label: string, on: boolean, onPress: () => void, disabled = false) => (
    <Pressable
      key={label}
      accessibilityRole="radio"
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        "min-h-[44px] flex-row items-center gap-inline rounded-full px-inset",
        on ? "bg-primary" : "bg-primary/15 active:bg-primary/20",
        disabled && "opacity-40",
      )}
    >
      {on ? <SymbolView {...symbolProps("checkmark")} size={14} tintColor={colors.primaryForeground} /> : null}
      <Text className={cn("font-display text-[15px] leading-[20px]", on ? "text-primary-foreground" : "text-primary")}>{label}</Text>
    </Pressable>
  );

  const longDay = (key: string) => {
    const d = parseDay(key);
    return `${weekdayNames()[d.getDay()] ?? ""} ${d.getDate()} ${monthNames()[d.getMonth()] ?? ""}`;
  };

  return (
    <View>
      <Text accessibilityRole="header" className="font-display text-[24px] leading-[30px]">
        {t("When does voting close?")}
      </Text>
      <View accessibilityRole="radiogroup" className="mt-inset flex-row flex-wrap gap-stack">
        {quick.map((q) =>
          chip(q.label, !picking && deadline === q.day, () => {
            setPicking(false);
            setDeadline(q.day);
          }, tooLate(q.day)),
        )}
        {chip(t("Pick a day"), picking, () => {
          setPicking(true);
          if (!deadline || tooLate(deadline)) setDeadline(first && first < tomorrow ? todayKey : tomorrow);
        })}
        {chip(t("No deadline"), !picking && deadline === null, () => {
          setPicking(false);
          setDeadline(null);
        })}
      </View>
      {picking && deadline ? (
        <View className="mt-stack">
          <DateField label={t("Last day to vote")} value={parseDay(deadline)} onChange={(next) => setDeadline(dayKey(next))} />
        </View>
      ) : null}

      {deadline ? (
        <View className="mt-inset rounded-control bg-butter px-inset py-item">
          <Text className="font-display text-[17px] leading-[22px] text-ink">{t("Closes {day}", { day: longDay(deadline) })}</Text>
          <Text className="text-[13px] leading-[18px] text-ink">{t("Friends can vote until the end of that day.")}</Text>
        </View>
      ) : (
        <Text className="mt-inset text-[15px] leading-[20px] text-muted-foreground">
          {t("Voting stays open until you set the plan.")}
        </Text>
      )}
      {late && first ? (
        <Text accessibilityLiveRegion="polite" className="mt-stack text-[13px] leading-[18px] text-destructive">
          {t("Voting has to close by {day}, the first day you proposed.", { day: shortDate(first) })}
        </Text>
      ) : null}
      {deadline && deadline < todayKey ? (
        <Text accessibilityLiveRegion="polite" className="mt-stack text-[13px] leading-[18px] text-destructive">
          {t("The voting deadline can't be in the past.")}
        </Text>
      ) : null}

      {deadline ? (
        <View className="mt-group">
          <Text accessibilityRole="header" className="mb-stack font-display text-[17px] leading-[22px]">
            {t("Remind friends who haven't voted")}
          </Text>
          {dayBeforeReminderPossible(deadline, todayKey, tomorrow) ? (
            <Toggle
              label={t("The day before")}
              detail={shortDate(dayKey(addDays(parseDay(deadline), -1)))}
              value={draft.remindDayBefore}
              onChange={(on) => onChange({ ...draft, remindDayBefore: on })}
            />
          ) : null}
          <Toggle
            label={t("The morning it closes")}
            detail={shortDate(deadline)}
            value={draft.remindClosingDay}
            onChange={(on) => onChange({ ...draft, remindClosingDay: on })}
          />
        </View>
      ) : null}

      <View className="mt-group">
        <Text accessibilityRole="header" className="mb-stack font-display text-[17px] leading-[22px]">
          {t("Friends can add options")}
        </Text>
        <Toggle
          label={t("Days, times and ideas")}
          detail={t("One each per question. You can remove any.")}
          value={draft.guestsCanAdd}
          onChange={(on) => onChange({ ...draft, guestsCanAdd: on })}
        />
      </View>
    </View>
  );
}
