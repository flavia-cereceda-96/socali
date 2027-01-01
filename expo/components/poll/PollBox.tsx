import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { rangeLabel, shortDate } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import type { Translate } from "@/lib/i18n-core";
import { cleanIdeas, type PollDraft } from "@/lib/polls";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

import { timeRange } from "./VoteParts";

/** "A, B or C". */
const either = (t: Translate, items: string[]) =>
  items.length <= 1 ? (items[0] ?? "") : t("{list} or {last}", { list: items.slice(0, -1).join(", "), last: items[items.length - 1] ?? "" });

/** On New plan, before a poll is set up: what a poll does and the way in. */
export function PollPrompt({ onStart }: { onStart: () => void }) {
  const t = useT();
  const colors = useThemeColors();
  const [info, setInfo] = useState(false);
  return (
    <View className="rounded-card bg-primary/10 p-inset">
      <View className="flex-row items-center">
        <Text accessibilityRole="header" className="flex-1 font-display text-[17px] leading-[22px]">
          {t("Need a poll?")}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("What a poll does")}
          accessibilityState={{ expanded: info }}
          onPress={() => setInfo(!info)}
          className="-my-[11px] min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60"
        >
          <SymbolView {...symbolProps("info.circle")} size={20} tintColor={colors.primary} />
        </Pressable>
      </View>
      <Text className="mt-inline text-[15px] leading-[20px]">{t("Not sure yet? Let friends vote on the day, the time or what to do.")}</Text>
      {info ? (
        <Text accessibilityLiveRegion="polite" className="mt-stack text-[15px] leading-[20px] text-muted-foreground">
          {t("Friends tick what works for them, and you pick the winners. After that everyone says if they're going.")}
        </Text>
      ) : null}
      <Button className="mt-item" onPress={onStart}>
        {t("Set up a poll")}
      </Button>
    </View>
  );
}

/** On New plan, once a poll is set up: what friends will vote on, in place of the fields being voted on. */
export function PollSummary({ draft, onEdit }: { draft: PollDraft; onEdit: () => void }) {
  const t = useT();
  const rows: [string, string][] = [
    ...(draft.parts.includes("date")
      ? ([[t("The day"), either(t, draft.days.map((d) => rangeLabel(d.first, d.last)))]] as [string, string][])
      : []),
    ...(draft.parts.includes("time")
      ? ([[t("The time"), either(t, draft.times.map((o) => timeRange(o.start, o.end)))]] as [string, string][])
      : []),
    ...(draft.parts.includes("what") ? ([[t("What to do"), either(t, cleanIdeas(draft.ideas))]] as [string, string][]) : []),
    [t("Closes"), draft.deadline ? shortDate(draft.deadline) : t("When you set the plan")],
    ...(draft.guestsCanAdd ? ([[t("Options"), t("Friends can add their own")]] as [string, string][]) : []),
  ];
  return (
    <View className="rounded-card bg-primary/10 p-inset">
      <View className="flex-row items-center">
        <Text accessibilityRole="header" className="flex-1 font-display text-[17px] leading-[22px]">
          {t("Friends will vote on")}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Edit the poll")}
          onPress={onEdit}
          className="-my-[11px] min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60"
        >
          <Text className="font-display text-[15px] leading-[20px] text-primary">{t("Edit")}</Text>
        </Pressable>
      </View>
      <View className="mt-stack gap-stack">
        {rows.map(([label, value]) => (
          <View key={label} className="flex-row gap-item">
            <Text className="w-[88px] text-[13px] leading-[20px] text-muted-foreground">{label}</Text>
            <Text className="flex-1 text-[15px] leading-[20px]">{value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
